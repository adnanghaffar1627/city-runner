/* ═══════════════════════════════════════════════════════
   CITY RUNNER — game.js  (v2)
   Changes vs v1:
     • Double jump (2 jumps, lower 2nd arc, sparkle burst)
     • Play/Pause button always accessible during play
     • Coin collection bug fixed (road-level Y, wider radius)
     • Detailed city background: moon, silhouette, neon buildings,
       rooftop antennas, billboards, crosswalks, puddle reflections
     • Richer SFX: double-jump, landing thud, louder coins
     • Mobile perf: alpha:false canvas, particle cap, integer coords,
       window skip at high speed, pre-cached gradients
   ═══════════════════════════════════════════════════════ */

'use strict';

// ═══════════════════════════════════════════════════════
//  CONSTANTS
// ═══════════════════════════════════════════════════════

const VW = 400;
const VH = 700;

const LANE_COUNT = 5;
const ROAD_W     = 300;
const ROAD_X     = 50;
const LANE_W     = ROAD_W / LANE_COUNT;   // 60

const laneX = i => ROAD_X + (i + 0.5) * LANE_W;

const PLAYER_Y = VH - 120;
const PLAYER_W = 34;
const PLAYER_H = 50;

const BASE_SPEED  = 280;
const SPEED_INC   = 22;
const LEVEL_SCORE = 600;

const MAX_PARTICLES = 80;   // perf cap

// ── City themes ──────────────────────────────────────
const CITIES = [
  { id:'karachi', name:'Karachi', emoji:'🏙️', req:0,
    skyA:'#04041a', skyB:'#110e2a', roadCol:'#15152a',
    buildA:'#1a2050', buildB:'#0d1535', buildNeon:'#7b2fff',
    lampCol:'#ffd700', fogCol:'rgba(10,5,30,' },
  { id:'lahore',  name:'Lahore',  emoji:'🕌', req:500,
    skyA:'#150800', skyB:'#271000', roadCol:'#181008',
    buildA:'#3d1f00', buildB:'#2a1500', buildNeon:'#ff6600',
    lampCol:'#ff9900', fogCol:'rgba(35,15,0,' },
  { id:'doha',    name:'Doha',    emoji:'🌃', req:1500,
    skyA:'#001520', skyB:'#002535', roadCol:'#08141e',
    buildA:'#003355', buildB:'#00243d', buildNeon:'#00e5ff',
    lampCol:'#00ccff', fogCol:'rgba(0,25,45,' },
  { id:'dubai',   name:'Dubai',   emoji:'🌇', req:3000,
    skyA:'#08001a', skyB:'#16002e', roadCol:'#0e0018',
    buildA:'#2d0050', buildB:'#1a0035', buildNeon:'#ff00cc',
    lampCol:'#cc88ff', fogCol:'rgba(18,0,38,' },
];

const CHARS = [
  { id:'runner', name:'Runner', info:'Balanced',          cost:0,    color:'#00b4d8', color2:'#0077b6', color3:'#023e8a' },
  { id:'rider',  name:'Rider',  info:'Extra Jump Height', cost:800,  color:'#f72585', color2:'#b5179e', color3:'#7209b7' },
  { id:'vip',    name:'VIP',    info:'Bonus Coins +20%',  cost:2500, color:'#ffd700', color2:'#f0a500', color3:'#e85d04' },
];

// ═══════════════════════════════════════════════════════
//  PERSISTENCE
// ═══════════════════════════════════════════════════════

let save = {
  coins:0, highScore:0, scores:[],
  unlockedChars:['runner'], unlockedCities:['karachi'],
  selectedChar:'runner', selectedCity:'karachi',
};
function loadSave() { try { const r=localStorage.getItem('cityrunner_v3'); if(r) Object.assign(save,JSON.parse(r)); } catch(_){} }
function writeSave() { localStorage.setItem('cityrunner_v3',JSON.stringify(save)); }
loadSave();

let selectedCharIdx = Math.max(0, CHARS .findIndex(c=>c.id===save.selectedChar));
let selectedCityIdx = Math.max(0, CITIES.findIndex(c=>c.id===save.selectedCity));

// ═══════════════════════════════════════════════════════
//  CANVAS  +  SCALING
//  alpha:false tells the compositor the canvas is opaque
//  — biggest single perf win on mobile
// ═══════════════════════════════════════════════════════

const canvas = document.getElementById('gameCanvas');
const ctx    = canvas.getContext('2d', { alpha: false });
ctx.imageSmoothingEnabled = false;
let scale = 1;

function resizeCanvas() {
  const app = document.getElementById('app');
  const aw  = app.clientWidth, ah = app.clientHeight;
  scale = Math.min(aw / VW, ah / VH);
  canvas.width  = VW;
  canvas.height = VH;
  canvas.style.width    = (VW * scale) + 'px';
  canvas.style.height   = (VH * scale) + 'px';
  canvas.style.position = 'absolute';
  canvas.style.top      = ((ah - VH * scale) / 2) + 'px';
  canvas.style.left     = ((aw - VW * scale) / 2) + 'px';
  _skyGrd = null;   // invalidate cached gradient on resize
}
window.addEventListener('resize', resizeCanvas);

// ═══════════════════════════════════════════════════════
//  AUDIO  (Web Audio API — procedural SFX)
// ═══════════════════════════════════════════════════════

let audioCtx;
function getAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playTone(freq, dur, type='sine', vol=0.15, slide=0) {
  try {
    const a = getAudio(), o = a.createOscillator(), g = a.createGain();
    o.connect(g); g.connect(a.destination);
    o.type = type;
    o.frequency.setValueAtTime(freq, a.currentTime);
    if (slide) o.frequency.linearRampToValueAtTime(freq + slide, a.currentTime + dur);
    g.gain.setValueAtTime(vol, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
    o.start(a.currentTime); o.stop(a.currentTime + dur);
  } catch(_) {}
}

// Jump — rising chirp
const sndJump = () => {
  playTone(300, 0.07, 'triangle', 0.12, 140);
  setTimeout(() => playTone(480, 0.09, 'triangle', 0.09, 60), 60);
};

// Double jump — higher sparkly arpeggio
const sndDoubleJump = () => {
  playTone(660, 0.05, 'sine', 0.14);
  setTimeout(() => playTone(880, 0.05, 'sine', 0.12), 55);
  setTimeout(() => playTone(1100, 0.08, 'sine', 0.10), 110);
};

// Landing thud
const sndLand = () => {
  playTone(80, 0.12, 'triangle', 0.18, -30);
};

// Coin — bright two-tone jingle
const sndCoin = () => {
  playTone(1047, 0.06, 'sine', 0.14);
  setTimeout(() => playTone(1319, 0.09, 'sine', 0.12), 55);
};

const sndHit      = () => playTone(130, 0.32, 'sawtooth', 0.22, -40);
const sndPowerup  = () => [523,659,784,1047].forEach((f,i)=>setTimeout(()=>playTone(f,.14,'sine',.13),i*75));
const sndGameover = () => [440,392,349,294,247].forEach((f,i)=>setTimeout(()=>playTone(f,.2,'triangle',.15),i*120));
const sndLevelup  = () => [523,659,784,1047,1319].forEach((f,i)=>setTimeout(()=>playTone(f,.15,'sine',.15),i*85));

// ═══════════════════════════════════════════════════════
//  ENTITY CLASSES
// ═══════════════════════════════════════════════════════

class Player {
  constructor(charIdx) {
    this.char       = CHARS[charIdx];
    this.lane       = 2;
    this.x          = laneX(2);
    this.targetX    = this.x;
    this.y          = PLAYER_Y;    // fixed road-level Y (never changes)
    this.jumping    = false;
    this.jumpH      = 0;           // visual lift above road
    this._jumpT     = 0;
    this._jumpCount = 0;           // 0=grounded 1=first jump 2=double jump
    this._wasJumping = false;      // for landing detection
    this.lives      = 3;
    this.invincible = 0;
    this.shield     = 0;
    this.speedBoost = 0;
    this.magnet     = 0;
    this.trail      = [];
  }

  get cx() { return this.x; }
  get cy() { return this.y - this.jumpH; }   // visual centre (for drawing only)
  get w()  { return PLAYER_W; }
  get h()  { return PLAYER_H - (this.jumping ? 8 : 0); }

  moveLeft()  { if (this.lane > 0)              { this.lane--; this.targetX = laneX(this.lane); } }
  moveRight() { if (this.lane < LANE_COUNT - 1) { this.lane++; this.targetX = laneX(this.lane); } }

  jump() {
    if (!this.jumping) {
      // ── First jump ──
      this.jumping     = true;
      this.jumpH       = 0;
      this._jumpT      = 0;
      this._jumpCount  = 1;
      sndJump();
    } else if (this._jumpCount === 1) {
      // ── Double jump: restart arc from current height ──
      this._jumpCount = 2;
      this._jumpT     = 0;
      sndDoubleJump();
      // Sparkle burst at player position
      if (typeof spawnParticles === 'function') {
        spawnParticles(this.cx, this.cy, '#ffffff', 6, true);
        spawnParticles(this.cx, this.cy, this.char.color, 4, true);
      }
    }
  }

  update(dt) {
    // Smooth lateral slide — dt*20 gives snappy-but-smooth lane changes
    this.x += (this.targetX - this.x) * Math.min(1, dt * 20);

    // Jump arc
    this._wasJumping = this.jumping;
    if (this.jumping) {
      this._jumpT += dt;
      // Rider gets more hang-time and height on both jumps
      const isRider = this.char.id === 'rider';
      const jDur = this._jumpCount === 2 ? (isRider ? 0.70 : 0.55)
                                         : (isRider ? 1.00 : 0.75);
      const jMax = this._jumpCount === 2 ? (isRider ? 65  : 50)
                                         : (isRider ? 90  : 70);
      const t = this._jumpT / jDur;
      if (t >= 1) {
        this.jumping     = false;
        this.jumpH       = 0;
        this._jumpCount  = 0;
        // Landing thud only when returning to ground
        sndLand();
        spawnParticles(this.cx, this.y + this.h / 2, '#aaaaaa', 4, true);
      } else {
        this.jumpH = jMax * Math.sin(t * Math.PI);
      }
    }

    // Power-up countdowns
    if (this.invincible > 0) this.invincible -= dt;
    if (this.shield     > 0) this.shield     -= dt;
    if (this.speedBoost > 0) this.speedBoost -= dt;
    if (this.magnet     > 0) this.magnet     -= dt;

    // Ghost trail (speed boost only)
    if (this.speedBoost > 0) {
      this.trail.push({ x: this.cx, y: this.cy, a: 0.55, w: this.w, h: this.h });
      if (this.trail.length > 7) this.trail.shift();
    } else {
      this.trail = [];
    }
    this.trail.forEach(t => (t.a -= 0.12));
  }

  hit() {
    if (this.invincible > 0) return false;
    if (this.shield > 0) { this.shield = 0; this.invincible = 1.5; return false; }
    this.lives--;
    this.invincible = 2.0;
    sndHit();
    return true;
  }

  addLife() { this.lives = Math.min(5, this.lives + 1); }
}

// ─────────────────────────────────────────────────────

class Obstacle {
  constructor(lane, type, speed) {
    this.lane = lane; this.type = type; this.speed = speed;
    this.y = -110; this._t = 0;
    const sz = { car:[36,54], bus:[50,90], police:[36,58], barrier:[56,18], truck:[46,80] };
    [this.w, this.h] = sz[type] || [36,54];
    this.x    = laneX(lane);
    this.col  = { car:'#e63946', bus:'#f4a261', police:'#2196F3', barrier:'#f4c430', truck:'#8d99ae' }[type] || '#e63946';
    this.col2 = { car:'#c1121f', bus:'#e76f51', police:'#1565C0', barrier:'#d4a017', truck:'#6c757d' }[type] || '#c1121f';
  }
  get cx() { return this.x; }
  get cy() { return this.y; }
  update(dt, speed) { this.y += speed * dt; this._t += dt; }
  offscreen()       { return this.y > VH + 120; }
  hits(p) {
    if (p.jumping && p.jumpH > 30 && this.type === 'barrier') return false;
    const xShrink = (p.jumping && p.jumpH > 20) ? 14 : 0;
    return Math.abs(p.cx - this.cx) < (p.w / 2 + this.w / 2 - 8 - xShrink) &&
           Math.abs(p.cy - this.cy) < (p.h / 2 + this.h / 2 - 6);
  }
}

// ─────────────────────────────────────────────────────

class Coin {
  constructor(lane, y) {
    this.lane = lane;
    this.x    = laneX(lane);
    this.y    = y;
    this.r    = 10;
    this.collected = false;
    this._t   = Math.random() * Math.PI * 2;
  }
  update(dt, speed) { this.y += speed * dt; this._t += dt * 3; }
  offscreen()       { return this.y > VH + 30; }

  // ── BUG FIX: use p.y (fixed road level) not p.cy (visual jump position).
  //    Previously, jumping made the player's visual Y rise, increasing the
  //    distance to road-level coins past the collection threshold.
  hits(p) {
    if (this.collected) return false;
    const extra = p.magnet > 0 ? 110 : 0;
    // X: must be within lane-width + coin radius + magnet range
    const dx = Math.abs(p.cx - this.x);
    // Y: coin must be near the player's fixed road Y (not visual jump Y)
    const dy = Math.abs(p.y - this.y);
    return dx < (p.w / 2 + this.r + 6 + extra) && dy < (42 + extra);
  }

  magnetPull(p, dt) {
    if (p.magnet <= 0 || this.collected) return;
    // Pull toward road-level position, not visual jump position
    const dx = p.cx - this.x, dy = p.y - this.y;
    const d  = Math.hypot(dx, dy);
    if (d < 160 && d > 0.5) {
      this.x += (dx / d) * 280 * dt;
      this.y += (dy / d) * 280 * dt;
    }
  }
}

// ─────────────────────────────────────────────────────

class PowerUp {
  constructor(lane, y, type) {
    this.lane = lane; this.x = laneX(lane); this.y = y;
    this.type = type; this.r = 14; this.collected = false; this._t = 0;
    this.col  = { shield:'#00b4d8', speed:'#f0a500', magnet:'#b5179e' }[type];
    this.icon = { shield:'🛡️', speed:'⚡', magnet:'🧲' }[type];
  }
  update(dt, speed) { this.y += speed * dt; this._t += dt * 2; }
  offscreen()       { return this.y > VH + 30; }
  hits(p) {
    if (this.collected) return false;
    return Math.hypot(p.cx - this.x, p.y - this.y) < (this.r + p.w / 2 + 8);
  }
}

// ─────────────────────────────────────────────────────

class Particle {
  constructor(x, y, vx, vy, col, r, life) {
    this.x=x; this.y=y; this.vx=vx; this.vy=vy;
    this.col=col; this.r=r; this.life=life; this.maxLife=life;
  }
  update(dt) {
    this.x    += this.vx * dt;
    this.y    += this.vy * dt;
    this.vy   += 180 * dt;
    this.life -= dt;
    this.r    *= 0.96;
  }
  dead() { return this.life <= 0 || this.r < 0.4; }
  draw(c) {
    c.globalAlpha = (this.life / this.maxLife) * 0.88;
    c.fillStyle   = this.col;
    c.beginPath();
    c.arc(~~this.x, ~~this.y, this.r, 0, 6.2832);
    c.fill();
  }
}

// ─────────────────────────────────────────────────────
//  BUILDING — now with neon edge, antenna, optional billboard

class Building {
  constructor(side, cityId) {
    this.side   = side;
    this.cityId = cityId;
    this.w  = 30 + Math.random() * 65;
    this.h  = 70 + Math.random() * 170;
    this.y  = -this.h - Math.random() * 220;
    this.x  = side === 'left'
      ? -(this.w - 40) - Math.random() * 25
      : VW - 40 + Math.random() * 25;
    this._t         = Math.random() * 10;
    this._neonPhase = Math.random() * Math.PI * 2;
    this._hasAntenna  = Math.random() > 0.55;
    this._hasBillboard = Math.random() > 0.72;
    this._billboardColor = ['#ff006e','#00e5ff','#f0a500','#39ff14'][Math.floor(Math.random()*4)];

    // Pre-generate windows
    this.windows = [];
    const cols = Math.floor(this.w / 13), rows = Math.floor(this.h / 17);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (Math.random() > 0.28) {
          this.windows.push({
            c, r,
            on:      Math.random() > 0.30,
            flicker: Math.random() < 0.06,
            warm:    Math.random() > 0.5,   // warm vs cool window tint
          });
        }
      }
    }
  }

  update(dt, speed) { this.y += speed * 0.33 * dt; this._t += dt; }
  offscreen()       { return this.y > VH + 20; }

  draw(ctx, speed) {
    const city = CITIES.find(c => c.id === this.cityId);
    const bx = ~~this.x, by = ~~this.y, bw = ~~this.w, bh = ~~this.h;

    // Body
    ctx.fillStyle = city.buildA;
    ctx.fillRect(bx, by, bw, bh);

    // Subtle vertical gradient on face
    const bodyGrd = ctx.createLinearGradient(bx, by, bx + bw, by);
    bodyGrd.addColorStop(0, 'rgba(255,255,255,0.04)');
    bodyGrd.addColorStop(0.5, 'rgba(255,255,255,0.00)');
    bodyGrd.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = bodyGrd;
    ctx.fillRect(bx, by, bw, bh);

    // Neon edge trim (pulses)
    const neonAlpha = 0.35 + 0.25 * Math.sin(this._t * 1.8 + this._neonPhase);
    ctx.fillStyle   = city.buildNeon + Math.floor(neonAlpha * 255).toString(16).padStart(2,'0');
    ctx.fillRect(bx,      by, 2, bh);   // left edge
    ctx.fillRect(bx+bw-2, by, 2, bh);   // right edge
    ctx.fillRect(bx, by, bw, 2);         // top cap

    // Windows — skip expensive loop at high speed for performance
    if (speed < 560) {
      this.windows.forEach(w => {
        const wx = bx + 3 + w.c * 12;
        const wy = by + 5 + w.r * 16;
        const flick = w.flicker && Math.sin(this._t * 6 + w.c * 1.3) > 0.65;
        if (w.on && !flick) {
          ctx.fillStyle = w.warm ? 'rgba(255,240,140,0.82)' : 'rgba(190,230,255,0.78)';
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
        }
        ctx.fillRect(wx, wy, 7, 9);
      });
    }

    // Rooftop antenna
    if (this._hasAntenna) {
      const ax = bx + bw / 2;
      ctx.strokeStyle = '#555'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(~~ax, by);
      ctx.lineTo(~~ax, by - 14);
      ctx.stroke();
      // Blinking light at tip
      const blink = Math.sin(this._t * 3 + this._neonPhase) > 0;
      ctx.fillStyle = blink ? 'rgba(255,50,50,0.9)' : 'rgba(255,50,50,0.15)';
      ctx.beginPath(); ctx.arc(~~ax, by - 14, 2.5, 0, 6.2832); ctx.fill();
    }

    // Billboard (large neon rectangle near top)
    if (this._hasBillboard && bh > 90) {
      const bbw = bw - 8, bbh = 14;
      const bbx = bx + 4, bby = by + 12;
      ctx.fillStyle = this._billboardColor + '44';
      ctx.fillRect(bbx, bby, bbw, bbh);
      ctx.strokeStyle = this._billboardColor;
      ctx.lineWidth   = 1;
      ctx.strokeRect(bbx, bby, bbw, bbh);
      // Horizontal scan line on billboard
      const scanY = bby + ((this._t * 20) % bbh);
      ctx.fillStyle = this._billboardColor + '66';
      ctx.fillRect(bbx, ~~scanY, bbw, 2);
    }
  }
}

// ─────────────────────────────────────────────────────

class StreetLamp {
  constructor(side) {
    this.side = side;
    this.x    = side === 'left' ? ROAD_X - 14 : ROAD_X + ROAD_W + 14;
    this.y    = -20 - Math.random() * 300;
    this._t   = 0;
  }
  update(dt, speed) { this.y += speed * 0.52 * dt; this._t += dt; }
  offscreen()       { return this.y > VH + 30; }

  draw(ctx, lampCol) {
    const arm = this.side === 'left' ? 10 : -10;
    const lx  = ~~(this.x + arm), ly = ~~this.y;

    ctx.strokeStyle = '#3a3a4a'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(~~this.x, ~~(this.y + 32));
    ctx.lineTo(~~this.x, ly);
    ctx.lineTo(lx, ly);
    ctx.stroke();

    // Cone of light on road surface
    ctx.fillStyle = lampCol + '18';
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx - 18, ly + 55);
    ctx.lineTo(lx + 18, ly + 55);
    ctx.closePath();
    ctx.fill();

    // Glow halo
    const grd = ctx.createRadialGradient(lx, ly, 0, lx, ly, 22);
    grd.addColorStop(0, lampCol + 'dd');
    grd.addColorStop(1, 'transparent');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(lx, ly, 22, 0, 6.2832); ctx.fill();

    // Bulb dot
    ctx.fillStyle = lampCol;
    ctx.beginPath(); ctx.arc(lx, ly, 4, 0, 6.2832); ctx.fill();
  }
}

// ═══════════════════════════════════════════════════════
//  GAME STATE
// ═══════════════════════════════════════════════════════

let G           = {};
let gameRunning = false;
let gamePaused  = false;
let raf         = null;

// Cached sky gradient (only rebuilt when canvas resizes)
let _skyGrd = null;

function initGame(charIdx, cityIdx) {
  G = {
    player:      new Player(charIdx),
    obstacles:   [], coins:[], powerups:[], particles:[],
    buildings:   [], lamps:[],
    score:0, coinCount:0, coinFrac:0, level:1, speed:BASE_SPEED,
    dist:0, roadOffset:0, cloudOffset:0,
    spawnTimer:0, coinTimer:0, puTimer:0,
    lampTimer:0, buildTimer:0, crosswalkOffset:0,
    cityIdx, lastTime:null, rewardLife:false,
  };
  _skyGrd = null;

  // Pre-fill scenery
  for (let i = 0; i < 7; i++) {
    G.buildings.push(new Building('left',  CITIES[cityIdx].id));
    G.buildings.push(new Building('right', CITIES[cityIdx].id));
  }
  G.buildings.forEach(b => { if (b.y > -b.h) b.y = -b.h - Math.random() * VH; });
  for (let i = 0; i < 5; i++) {
    G.lamps.push(new StreetLamp('left'));
    G.lamps.push(new StreetLamp('right'));
  }
  G.lamps.forEach(l => (l.y = -20 - Math.random() * VH));
}

// ═══════════════════════════════════════════════════════
//  SPAWNING
// ═══════════════════════════════════════════════════════

function spawnObstacle() {
  const types   = ['car','car','car','bus','police','barrier','truck'];
  const type    = types[~~(Math.random() * types.length)];
  const blocked = G.obstacles.filter(o => Math.abs(o.y - (-60)) < 120).map(o => o.lane);
  let lane = ~~(Math.random() * LANE_COUNT), tries = 0;
  while (blocked.includes(lane) && tries++ < 12) lane = ~~(Math.random() * LANE_COUNT);
  G.obstacles.push(new Obstacle(lane, type, G.speed));
  if (G.level >= 3 && Math.random() < 0.3) {
    const l2 = (lane + 2) % LANE_COUNT;
    if (!blocked.includes(l2)) G.obstacles.push(new Obstacle(l2, types[~~(Math.random()*3)], G.speed));
  }
}

function spawnCoins() {
  const pat = ~~(Math.random() * 4);
  if (pat === 0) {
    const s = ~~(Math.random() * 2);
    for (let i = 0; i < 3 + ~~(Math.random() * 2); i++) {
      const lane = s + i < LANE_COUNT ? s + i : LANE_COUNT - 1 - i;
      G.coins.push(new Coin(lane, -80 - i * 42));
    }
  } else if (pat === 1) {
    const lane = ~~(Math.random() * LANE_COUNT);
    for (let i = 0; i < 6; i++) G.coins.push(new Coin(lane, -60 - i * 48));
  } else if (pat === 2) {
    for (let i = 0; i < 5; i++) G.coins.push(new Coin(i%2===0?1:3, -55 - i * 52));
  } else {
    for (let i = 0; i < 4; i++) G.coins.push(new Coin(~~(Math.random()*LANE_COUNT), -60-Math.random()*90));
  }
}

function spawnPowerUp() {
  const types = ['shield','speed','magnet'];
  G.powerups.push(new PowerUp(~~(Math.random()*LANE_COUNT), -80, types[~~(Math.random()*3)]));
}

// ═══════════════════════════════════════════════════════
//  UPDATE
// ═══════════════════════════════════════════════════════

function update(dt) {
  const p = G.player;
  G.speed        = BASE_SPEED + (G.level-1)*SPEED_INC + (p.speedBoost>0?80:0);
  G.score       += dt * G.speed * 0.06;
  G.dist        += dt * G.speed;
  G.roadOffset   = (G.roadOffset   + G.speed * dt) % 80;
  G.cloudOffset  = (G.cloudOffset  + 28 * dt) % VW;
  G.crosswalkOffset = (G.crosswalkOffset + G.speed * dt) % 200;

  const newLevel = ~~(G.score / LEVEL_SCORE) + 1;
  if (newLevel > G.level) { G.level = newLevel; showLevelUp(newLevel); sndLevelup(); }

  p.update(dt);

  // Spawn timers
  const si = Math.max(0.65, 1.8 - (G.level-1)*0.08);
  G.spawnTimer += dt; if (G.spawnTimer > si)                      { G.spawnTimer=0; spawnObstacle(); }
  G.coinTimer  += dt; if (G.coinTimer  > 2.0 - G.level*0.04)     { G.coinTimer=0;  spawnCoins(); }
  G.puTimer    += dt; if (G.puTimer    > 7.5 - G.level*0.18)     { G.puTimer=0;    if(Math.random()<0.5) spawnPowerUp(); }
  G.buildTimer += dt; if (G.buildTimer > 2.2)                     { G.buildTimer=0; G.buildings.push(new Building('left',CITIES[G.cityIdx].id),new Building('right',CITIES[G.cityIdx].id)); }
  G.lampTimer  += dt; if (G.lampTimer  > 2.8)                     { G.lampTimer=0;  G.lamps.push(new StreetLamp('left'),new StreetLamp('right')); }

  // Obstacles
  G.obstacles.forEach(o => o.update(dt, G.speed));
  G.obstacles.forEach(o => {
    if (!o.hits(p)) return;
    if (p.hit()) {
      spawnParticles(p.cx, p.cy, '#ff4757', 12);
      if (p.lives <= 0) gameOver();
    } else {
      spawnParticles(p.cx, p.cy, '#00b4d8', 8);
      o.y = p.cy + 90;
    }
  });
  G.obstacles = G.obstacles.filter(o => !o.offscreen());

  // Coins  — magnetPull first, then test collection
  G.coins.forEach(c => { c.update(dt, G.speed); c.magnetPull(p, dt); });
  G.coins.forEach(c => {
    if (c.collected || !c.hits(p)) return;
    c.collected = true;
    G.coinFrac += p.char.id === 'vip' ? 1.2 : 1;
    const whole = Math.floor(G.coinFrac);
    G.coinCount += whole;
    G.coinFrac  -= whole;
    sndCoin();
    spawnParticles(c.x, c.y, '#ffd700', 5);
  });
  G.coins = G.coins.filter(c => !c.collected && !c.offscreen());

  // Power-ups
  G.powerups.forEach(pu => pu.update(dt, G.speed));
  G.powerups.forEach(pu => {
    if (pu.collected || !pu.hits(p)) return;
    pu.collected = true;
    if      (pu.type==='shield') p.shield     = 8;
    else if (pu.type==='speed')  p.speedBoost = 6;
    else if (pu.type==='magnet') p.magnet     = 10;
    sndPowerup();
    spawnParticles(pu.x, pu.y, pu.col, 10);
  });
  G.powerups = G.powerups.filter(pu => !pu.collected && !pu.offscreen());

  // Scenery
  G.buildings.forEach(b => b.update(dt, G.speed));
  G.buildings = G.buildings.filter(b => !b.offscreen());
  G.lamps.forEach(l => l.update(dt, G.speed));
  G.lamps = G.lamps.filter(l => !l.offscreen());

  G.particles.forEach(pa => pa.update(dt));
  G.particles = G.particles.filter(pa => !pa.dead());

  updateHUD();
}

/** Spawn burst of particles; smallBurst=true gives quicker fading sparks */
function spawnParticles(x, y, col, n, smallBurst = false) {
  if (G.particles.length >= MAX_PARTICLES) return;
  n = Math.min(n, MAX_PARTICLES - G.particles.length);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.2832;
    const v = smallBurst ? 60 + Math.random()*80 : 80 + Math.random()*120;
    const r = smallBurst ? 2 + Math.random()*2   : 3 + Math.random()*4;
    const life = smallBurst ? 0.3 + Math.random()*0.2 : 0.5 + Math.random()*0.3;
    G.particles.push(new Particle(x, y, Math.cos(a)*v, Math.sin(a)*v - (smallBurst?60:80), col, r, life));
  }
}

// ═══════════════════════════════════════════════════════
//  RENDERING
// ═══════════════════════════════════════════════════════

function drawBackground() {
  const city = CITIES[G.cityIdx];

  // ── Sky gradient (cached between frames) ──
  if (!_skyGrd) {
    _skyGrd = ctx.createLinearGradient(0, 0, 0, VH * 0.58);
    _skyGrd.addColorStop(0,   city.skyA);
    _skyGrd.addColorStop(0.5, city.skyB);
    _skyGrd.addColorStop(1,   city.roadCol);
  }
  ctx.fillStyle = _skyGrd;
  ctx.fillRect(0, 0, VW, VH);

  // ── Moon / distant glow ──
  const moonX = 320, moonY = 55;
  const mGrd = ctx.createRadialGradient(moonX, moonY, 0, moonX, moonY, 55);
  mGrd.addColorStop(0,   'rgba(255,250,220,0.95)');
  mGrd.addColorStop(0.18,'rgba(255,240,180,0.60)');
  mGrd.addColorStop(0.45,'rgba(200,180,255,0.18)');
  mGrd.addColorStop(1,   'transparent');
  ctx.fillStyle = mGrd;
  ctx.beginPath(); ctx.arc(moonX, moonY, 55, 0, 6.2832); ctx.fill();
  ctx.fillStyle = 'rgba(255,252,235,0.92)';
  ctx.beginPath(); ctx.arc(moonX, moonY, 14, 0, 6.2832); ctx.fill();
  // Moon crater
  ctx.fillStyle = 'rgba(200,195,180,0.35)';
  ctx.beginPath(); ctx.arc(moonX+5, moonY-3, 4, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.arc(moonX-4, moonY+4, 2.5, 0, 6.2832); ctx.fill();

  // ── Stars (varying sizes, slow drift) ──
  const off = G.cloudOffset;
  for (let i = 0; i < 70; i++) {
    const sx  = ((i * 137.5 + off * 0.05) % VW + VW) % VW;
    const sy  = (i * 71.3) % (VH * 0.42);
    const sz  = i % 5 === 0 ? 1.5 : i % 3 === 0 ? 1.2 : 0.9;
    const twinkle = 0.35 + 0.55 * Math.abs(Math.sin(i * 0.7 + off * 0.004));
    ctx.globalAlpha = twinkle;
    ctx.fillStyle   = i % 7 === 0 ? '#c8e0ff' : '#ffffff';
    ctx.fillRect(~~sx, ~~sy, sz, sz);
  }
  ctx.globalAlpha = 1;

  // ── Distant city silhouette (far layer, ultra-slow) ──
  const silOff = (G.cloudOffset * 0.18) % VW;
  ctx.fillStyle = 'rgba(30,20,60,0.55)';
  const silH = [40,65,55,80,48,70,90,45,60,75,50,85,40,65,72,55,68,42,58,76];
  const silW = VW / silH.length;
  for (let i = 0; i < silH.length + 1; i++) {
    const h   = silH[i % silH.length];
    const bx  = ~~(((i * silW - silOff % (VW + silW)) + VW + silW) % (VW + silW) - silW + 0);
    const bby = ~~(VH * 0.38 - h);
    ctx.fillRect(bx, bby, ~~silW - 1, h + 10);
  }
}

function drawBuildings() {
  const cityId = CITIES[G.cityIdx].id;
  G.buildings.forEach(b => b.draw(ctx, G.speed));
}

function drawLamps() {
  const lampCol = CITIES[G.cityIdx].lampCol;
  G.lamps.forEach(l => l.draw(ctx, lampCol));
}

function drawRoad() {
  const city = CITIES[G.cityIdx];

  // ── Sidewalks ──
  ctx.fillStyle = '#252535';
  ctx.fillRect(0,              VH * 0.14, ROAD_X,               VH);
  ctx.fillRect(ROAD_X + ROAD_W, VH * 0.14, VW - ROAD_X - ROAD_W, VH);

  // Sidewalk tile grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth   = 1;
  ctx.setLineDash([]);
  for (let y = (G.roadOffset % 24); y < VH; y += 24) {
    ctx.beginPath();
    ctx.moveTo(0, ~~y); ctx.lineTo(ROAD_X, ~~y);
    ctx.moveTo(ROAD_X + ROAD_W, ~~y); ctx.lineTo(VW, ~~y);
    ctx.stroke();
  }

  // ── Road surface ──
  ctx.fillStyle = city.roadCol;
  ctx.fillRect(ROAD_X, 0, ROAD_W, VH);

  // Subtle road centre shading
  const roadShade = ctx.createLinearGradient(ROAD_X, 0, ROAD_X + ROAD_W, 0);
  roadShade.addColorStop(0,   'rgba(0,0,0,0.15)');
  roadShade.addColorStop(0.1, 'rgba(0,0,0,0.00)');
  roadShade.addColorStop(0.9, 'rgba(0,0,0,0.00)');
  roadShade.addColorStop(1,   'rgba(0,0,0,0.15)');
  ctx.fillStyle = roadShade;
  ctx.fillRect(ROAD_X, 0, ROAD_W, VH);

  // ── Crosswalk stripes (scroll with road) ──
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let y = (G.crosswalkOffset % 200) - 30; y < VH + 30; y += 200) {
    for (let s = 0; s < 6; s++) {
      ctx.fillRect(ROAD_X + 2, ~~(y + s * 8), ROAD_W - 4, 5);
    }
  }

  // ── Road edges (yellow kerb) ──
  ctx.fillStyle = '#f4c430';
  ctx.fillRect(ROAD_X,              0, 3, VH);
  ctx.fillRect(ROAD_X + ROAD_W - 3, 0, 3, VH);

  // ── Dashed lane dividers ──
  ctx.strokeStyle    = 'rgba(255,255,255,0.16)';
  ctx.lineWidth      = 1.5;
  ctx.setLineDash([22, 22]);
  ctx.lineDashOffset = -G.roadOffset;
  for (let i = 1; i < LANE_COUNT; i++) {
    const lx = ~~(ROAD_X + i * LANE_W);
    ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, VH); ctx.stroke();
  }
  ctx.setLineDash([]);

  // ── Road puddle reflections (random, speed-dependent shimmer) ──
  if (G.speed < 520) {
    ctx.fillStyle = 'rgba(100,120,200,0.07)';
    for (let i = 0; i < 4; i++) {
      const px = ROAD_X + 15 + (i * 73) % (ROAD_W - 30);
      const py = (200 + i * 157 + G.roadOffset * 0.3) % VH;
      ctx.beginPath();
      ctx.ellipse(~~px, ~~py, 18 + i*4, 5, 0, 0, 6.2832);
      ctx.fill();
    }
  }

  // ── Depth fog at top ──
  const fog = ctx.createLinearGradient(0, 0, 0, VH * 0.26);
  fog.addColorStop(0, city.fogCol + '0.97)');
  fog.addColorStop(1, city.fogCol + '0)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, VW, VH * 0.26);
}

function drawObstacles() {
  G.obstacles.forEach(o => {
    const x = ~~(o.cx - o.w/2), y = ~~(o.cy - o.h/2);
    ctx.save();
    if (o.type === 'barrier') {
      ctx.fillStyle = o.col; ctx.fillRect(x, y, o.w, o.h);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let i = 0; i < o.w; i += 12) ctx.fillRect(x+i, y, i%24<12?6:0, o.h);
      ctx.strokeStyle='#000'; ctx.lineWidth=1.5; ctx.strokeRect(x,y,o.w,o.h);
    } else {
      ctx.fillStyle = o.col; ctx.beginPath(); ctx.roundRect(x,y,o.w,o.h,5); ctx.fill();
      const rw=o.w-10, rh=o.h*0.45;
      ctx.fillStyle = o.col2; ctx.beginPath(); ctx.roundRect(x+5,y+o.h*0.2,rw,rh,4); ctx.fill();
      ctx.fillStyle = 'rgba(120,220,255,0.68)';
      ctx.fillRect(x+7,y+o.h*0.22,rw-4,rh*0.38);
      ctx.fillRect(x+7,y+o.h*0.20+rh*0.58,rw-4,rh*0.38);
      ctx.fillStyle = '#111';
      [[x+5,y+8],[x+o.w-5,y+8],[x+5,y+o.h-8],[x+o.w-5,y+o.h-8]]
        .forEach(([wx,wy])=>{ ctx.beginPath(); ctx.ellipse(wx,wy,5,5,0,0,6.2832); ctx.fill(); });
      if (o.type === 'police') {
        const fl = Math.sin(o._t*9)>0;
        ctx.fillStyle = fl?'#ff0000':'#0000ff'; ctx.fillRect(x+4,y+2,o.w/2-4,7);
        ctx.fillStyle = fl?'#0000ff':'#ff0000'; ctx.fillRect(x+o.w/2,y+2,o.w/2-4,7);
        ctx.globalAlpha=0.22; ctx.fillStyle=fl?'#ff0000':'#0000ff';
        ctx.beginPath(); ctx.arc(o.cx,o.cy,32,0,6.2832); ctx.fill();
        ctx.globalAlpha=1;
      }
    }
    ctx.restore();
  });
}

function drawCoins() {
  G.coins.forEach(c => {
    const pulse = 0.88 + Math.sin(c._t) * 0.12;
    ctx.save();
    ctx.translate(~~c.x, ~~c.y);
    // Outer glow
    const grd = ctx.createRadialGradient(0,0,0,0,0,20);
    grd.addColorStop(0,'rgba(255,220,0,0.45)'); grd.addColorStop(1,'transparent');
    ctx.fillStyle=grd; ctx.beginPath(); ctx.arc(0,0,20,0,6.2832); ctx.fill();
    ctx.scale(pulse,pulse);
    ctx.fillStyle='#ffd700'; ctx.beginPath(); ctx.arc(0,0,c.r,0,6.2832); ctx.fill();
    ctx.fillStyle='#e09000'; ctx.beginPath(); ctx.arc(0,0,c.r-3,0,6.2832); ctx.fill();
    ctx.fillStyle='rgba(255,255,210,0.75)'; ctx.beginPath(); ctx.arc(-2,-2,3,0,6.2832); ctx.fill();
    ctx.restore();
  });
}

function drawPowerUps() {
  G.powerups.forEach(pu => {
    const bob = Math.sin(pu._t) * 4;
    ctx.save();
    ctx.translate(~~pu.x, ~~(pu.y + bob));
    const grd = ctx.createRadialGradient(0,0,0,0,0,28);
    grd.addColorStop(0, pu.col+'55'); grd.addColorStop(1,'transparent');
    ctx.fillStyle=grd; ctx.beginPath(); ctx.arc(0,0,28,0,6.2832); ctx.fill();
    ctx.fillStyle=pu.col; ctx.beginPath(); ctx.roundRect(-14,-14,28,28,8); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.roundRect(-13,-13,14,13,7); ctx.fill();
    ctx.font='16px serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText(pu.icon,0,1);
    ctx.restore();
  });
}

function drawPlayer() {
  const p   = G.player;
  const flash = p.invincible > 0 && Math.floor(p.invincible * 12) % 2 === 0;
  if (flash) return;

  ctx.save();

  // Speed ghost trail
  if (p.speedBoost > 0) {
    p.trail.forEach((t, i) => {
      ctx.globalAlpha = t.a * (i / p.trail.length) * 0.45;
      ctx.fillStyle   = '#f0a500';
      ctx.beginPath(); ctx.roundRect(~~(t.x-t.w/2), ~~(t.y-t.h/2), t.w, t.h, 4); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  // Double-jump glow ring still visible mid-air
  if (p.jumping && p._jumpCount === 2) {
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = p.char.color;
    ctx.lineWidth   = 3;
    ctx.beginPath(); ctx.arc(~~p.cx, ~~p.cy, 26, 0, 6.2832); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  ctx.translate(~~p.cx, ~~p.cy);

  // Shield bubble
  if (p.shield > 0) {
    const sp = 0.65 + Math.sin(Date.now() * 0.008) * 0.3;
    ctx.globalAlpha = sp * 0.45;
    const sg = ctx.createRadialGradient(0,0,0,0,0,36);
    sg.addColorStop(0,'rgba(0,180,216,0.6)'); sg.addColorStop(1,'transparent');
    ctx.fillStyle=sg; ctx.beginPath(); ctx.arc(0,0,36,0,6.2832); ctx.fill();
    ctx.globalAlpha = sp;
    ctx.strokeStyle='#00b4d8'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,0,29,0,6.2832); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const c = p.char, hw = p.w/2, hh = p.h/2;

  if (c.id === 'runner') {
    ctx.fillStyle=c.color; ctx.beginPath(); ctx.roundRect(-hw,-hh,p.w,p.h,5); ctx.fill();
    ctx.fillStyle=c.color2; ctx.beginPath(); ctx.roundRect(-hw+4,-hh+8,p.w-8,p.h*0.45,4); ctx.fill();
    ctx.fillStyle='rgba(120,240,255,0.78)'; ctx.fillRect(-hw+6,-hh+10,p.w-12,p.h*0.18);
    ctx.fillStyle='#111';
    [-hw+4,hw-4].forEach(wx=>{
      ctx.beginPath(); ctx.ellipse(wx,-hh+5,4,4,0,0,6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(wx,hh-5,4,4,0,0,6.2832); ctx.fill();
    });
    ctx.fillStyle='rgba(255,255,180,0.9)';
    ctx.fillRect(-hw+4,hh-10,8,6); ctx.fillRect(hw-12,hh-10,8,6);
  } else if (c.id === 'rider') {
    ctx.fillStyle=c.color2; ctx.beginPath(); ctx.roundRect(-8,-hh,16,p.h,8); ctx.fill();
    ctx.fillStyle=c.color; ctx.beginPath(); ctx.ellipse(0,-hh+10,10,12,0,0,6.2832); ctx.fill();
    ctx.fillStyle='#222';
    ctx.beginPath(); ctx.ellipse(0,-hh+6,hw,5,0,0,6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0,hh-6,hw,5,0,0,6.2832); ctx.fill();
    if (p.speedBoost>0||p._jumpCount===2){
      ctx.fillStyle=p._jumpCount===2?'#ffffff':'#f72585';
      ctx.beginPath(); ctx.moveTo(-6,-hh-4); ctx.lineTo(0,-hh-22); ctx.lineTo(6,-hh-4); ctx.fill();
    }
  } else {
    ctx.fillStyle=c.color; ctx.beginPath(); ctx.roundRect(-hw,-hh,p.w,p.h,6); ctx.fill();
    ctx.fillStyle=c.color2; ctx.beginPath(); ctx.roundRect(-hw+3,-hh+7,p.w-6,p.h*0.45,4); ctx.fill();
    ctx.fillStyle='rgba(255,255,180,0.88)'; ctx.fillRect(-hw+5,-hh+9,p.w-10,p.h*0.18);
    ctx.fillStyle='#333';
    [-hw+4,hw-4].forEach(wx=>{
      ctx.beginPath(); ctx.ellipse(wx,-hh+5,4,4,0,0,6.2832); ctx.fill();
      ctx.beginPath(); ctx.ellipse(wx,hh-5,4,4,0,0,6.2832); ctx.fill();
    });
    ctx.fillStyle='rgba(255,255,0,0.6)';
    for (let i=0;i<3;i++) ctx.fillRect(-5+i*5,0,3,3);
  }
  ctx.restore();
}

function drawParticles() {
  G.particles.forEach(p => p.draw(ctx));
  ctx.globalAlpha = 1;
}

function render() {
  drawBackground();
  drawBuildings();
  drawLamps();
  drawRoad();
  drawCoins();
  drawPowerUps();
  drawObstacles();
  drawPlayer();
  drawParticles();
}

// ═══════════════════════════════════════════════════════
//  HUD
// ═══════════════════════════════════════════════════════

function updateHUD() {
  document.getElementById('hudScore').textContent = ~~G.score;
  document.getElementById('hudCoins').textContent = G.coinCount;
  document.getElementById('hudLevel').textContent = 'LEVEL '+G.level+' — '+CITIES[G.cityIdx].name.toUpperCase();

  // Hearts
  let hearts = '';
  for (let i = 0; i < 3; i++) hearts += `<span style="opacity:${i<G.player.lives?1:.18};font-size:18px">❤️</span>`;
  document.getElementById('hudLives').innerHTML = hearts;

  // Double-jump indicator
  const djEl = document.getElementById('djIndicator');
  if (djEl) {
    djEl.textContent = G.player._jumpCount === 2 ? '2✕' : G.player.jumping ? '↑' : '';
    djEl.style.opacity = G.player.jumping ? '1' : '0.4';
  }

  // Power-up bars
  const bar  = document.getElementById('powerupBar');
  const defs = [
    {key:'shield',col:'#00b4d8',icon:'🛡️',max:8},
    {key:'speedBoost',col:'#f0a500',icon:'⚡',max:6},
    {key:'magnet',col:'#b5179e',icon:'🧲',max:10},
  ];
  bar.innerHTML = '';
  defs.forEach(({key,col,icon,max})=>{
    const t = G.player[key]; if (t<=0) return;
    bar.innerHTML += `<div class="pu-item"><span style="font-size:12px">${icon}</span><div class="pu-timer"><div class="pu-fill" style="width:${(t/max)*100}%;background:${col}"></div></div></div>`;
  });
}

// ═══════════════════════════════════════════════════════
//  LEVEL-UP ANIMATION
// ═══════════════════════════════════════════════════════

function showLevelUp(level) {
  const el = document.getElementById('lvlupOverlay');
  document.getElementById('lvlupSub').textContent = 'Level '+level+' — Speed Increased!';
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  setTimeout(() => el.classList.remove('show'), 1900);
}

// ═══════════════════════════════════════════════════════
//  GAME LOOP
// ═══════════════════════════════════════════════════════

function gameLoop(ts) {
  if (!gameRunning) return;
  if (gamePaused)   { raf = requestAnimationFrame(gameLoop); return; }
  if (!G.lastTime)    G.lastTime = ts;
  const dt = Math.min((ts - G.lastTime) / 1000, 0.05);
  G.lastTime = ts;
  update(dt);
  render();
  raf = requestAnimationFrame(gameLoop);
}

// ═══════════════════════════════════════════════════════
//  GAME OVER
// ═══════════════════════════════════════════════════════

function gameOver() {
  gameRunning = false;
  cancelAnimationFrame(raf);
  const score = ~~G.score, isNew = score > save.highScore;
  if (isNew) save.highScore = score;
  save.coins += G.coinCount;
  save.scores.push({score, name:'Player', date:Date.now()});
  save.scores.sort((a,b)=>b.score-a.score);
  save.scores = save.scores.slice(0,10);
  writeSave();
  CITIES.forEach(c=>{ if(save.coins>=c.req  && !save.unlockedCities.includes(c.id)){ save.unlockedCities.push(c.id); writeSave(); }});
  CHARS .forEach(c=>{ if(save.coins>=c.cost && !save.unlockedChars .includes(c.id)){ save.unlockedChars .push(c.id); writeSave(); }});
  sndGameover();
  document.getElementById('hud').style.display        = 'none';
  document.getElementById('pauseBtn').style.display   = 'none';
  document.getElementById('gameCanvas').style.display = 'none';
  document.getElementById('goScore').textContent = score;
  document.getElementById('goCoins').textContent = G.coinCount;
  document.getElementById('goLevel').textContent = G.level;
  document.getElementById('goBest' ).textContent = 'Best: '+save.highScore;
  document.getElementById('newBest').style.display = isNew ? 'block' : 'none';
  G.rewardLife = false;
  showInterstitial(() => showScreen('gameOverScreen'));
}

// ═══════════════════════════════════════════════════════
//  ADS
// ═══════════════════════════════════════════════════════

let intCallback = null;

function showInterstitial(cb) {
  intCallback = cb;
  const el = document.getElementById('intAd');
  const btn = document.getElementById('intCloseBtn');
  el.classList.add('show'); btn.style.display = 'none';
  let t = 5;
  document.getElementById('intTimer').textContent = 'Close in '+t+'s…';
  const iv = setInterval(()=>{
    if (--t <= 0) { clearInterval(iv); document.getElementById('intTimer').textContent=''; btn.style.display='block'; }
    else document.getElementById('intTimer').textContent = 'Close in '+t+'s…';
  }, 1000);
}
function closeInterstitial() {
  document.getElementById('intAd').classList.remove('show');
  if (intCallback) { intCallback(); intCallback = null; }
}
function watchRewardedAd() {
  if (G.rewardLife) { alert('Already used once per game.'); return; }
  G.rewardLife = true;
  const btn = document.querySelector('button.btn-reward');
  if (btn) { btn.textContent='⏳ Loading Ad…'; btn.disabled=true; }
  setTimeout(()=>{
    alert('✅ Rewarded Ad Complete!\n+1 Life added.\n\n[Replace with real AdMob Rewarded Ad SDK]');
    save.coins += 50; writeSave();
    document.getElementById('menuCoins').textContent = save.coins;
    if (btn) btn.textContent = '✓ Extra Life Earned!';
  }, 1500);
}

// ═══════════════════════════════════════════════════════
//  INPUT
// ═══════════════════════════════════════════════════════

let touchStartX=0, touchStartY=0, touchStartT=0;

window.addEventListener('keydown', e => {
  if (!gameRunning || gamePaused) return;
  if (e.key==='ArrowLeft' ||e.key==='a'||e.key==='A') G.player.moveLeft();
  if (e.key==='ArrowRight'||e.key==='d'||e.key==='D') G.player.moveRight();
  if (e.key==='ArrowUp'   ||e.key==='w'||e.key==='W'||e.key===' ') G.player.jump();
  if (e.key==='Escape'    ||e.key==='p'||e.key==='P') togglePause();
});

document.getElementById('app').addEventListener('touchstart', e => {
  const t = e.touches[0];
  touchStartX = t.clientX; touchStartY = t.clientY; touchStartT = Date.now();
}, { passive: true });

document.getElementById('app').addEventListener('touchend', e => {
  if (!gameRunning || gamePaused) return;
  const t  = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;
  const dt = Date.now() - touchStartT;
  if (dt > 350) return;
  if (Math.abs(dx) < 18 && Math.abs(dy) < 18) { G.player.jump(); return; }
  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx  >  28) G.player.moveRight();
    if (dx  < -28) G.player.moveLeft();
  } else {
    if (dy < -28) G.player.jump();
  }
}, { passive: true });

// ═══════════════════════════════════════════════════════
//  SCREEN MANAGEMENT
// ═══════════════════════════════════════════════════════

const SCREENS = ['menuScreen','charScreen','cityScreen','leaderboardScreen','gameOverScreen'];

function showScreen(id) {
  SCREENS.forEach(s => document.getElementById(s).classList.add('hidden'));
  document.getElementById('hud').style.display        = 'none';
  document.getElementById('pauseBtn').style.display   = 'none';
  document.getElementById('gameCanvas').style.display = 'none';
  switch (id) {
    case 'menuScreen':
      document.getElementById('menuScreen').classList.remove('hidden');
      document.getElementById('menuCoins').textContent = save.coins;
      document.getElementById('menuBest' ).textContent = save.highScore;
      drawMenuBg();
      break;
    case 'charScreen':
      document.getElementById('charScreen').classList.remove('hidden');
      renderCharGrid(); break;
    case 'cityScreen':
      document.getElementById('cityScreen').classList.remove('hidden');
      renderCityGrid(); break;
    case 'leaderboardScreen':
      document.getElementById('leaderboardScreen').classList.remove('hidden');
      renderLeaderboard(); break;
    case 'gameOverScreen':
      document.getElementById('gameOverScreen').classList.remove('hidden'); break;
  }
}

function togglePause() {
  if (!gameRunning) return;
  gamePaused = !gamePaused;
  document.getElementById('pauseScreen').className = gamePaused ? 'show' : '';
  document.getElementById('pauseBtn').textContent  = gamePaused ? '▶' : '⏸';
  document.getElementById('pauseBtn').title        = gamePaused ? 'Resume' : 'Pause';
  if (!gamePaused) G.lastTime = null;
}

function quitToMenu() {
  gameRunning=false; gamePaused=false;
  cancelAnimationFrame(raf);
  document.getElementById('pauseScreen').className    = '';
  document.getElementById('hud').style.display        = 'none';
  document.getElementById('pauseBtn').style.display   = 'none';
  document.getElementById('gameCanvas').style.display = 'none';
  showScreen('menuScreen');
}

// ═══════════════════════════════════════════════════════
//  START GAME
// ═══════════════════════════════════════════════════════

function startGame() {
  SCREENS.forEach(s => document.getElementById(s).classList.add('hidden'));
  resizeCanvas();
  document.getElementById('gameCanvas').style.display = 'block';
  document.getElementById('hud').style.display        = 'block';
  document.getElementById('pauseBtn').style.display   = 'flex';
  gamePaused=false; gameRunning=true;
  initGame(selectedCharIdx, selectedCityIdx);
  G.lastTime = null;
  raf = requestAnimationFrame(gameLoop);
}

// ═══════════════════════════════════════════════════════
//  CHARACTER GRID
// ═══════════════════════════════════════════════════════

function renderCharGrid() {
  const grid = document.getElementById('charGrid');
  grid.innerHTML = '';
  CHARS.forEach((c,i) => {
    const unlocked = save.unlockedChars.includes(c.id), sel = i===selectedCharIdx;
    const div = document.createElement('div');
    div.className = 'char-card'+(sel?' selected':'')+(unlocked?'':' locked');
    const mc = document.createElement('canvas'); mc.width=64; mc.height=64; mc.className='char-canvas';
    drawCharPreview(mc.getContext('2d'), c); div.appendChild(mc);
    const ne = document.createElement('div'); ne.className='char-name'; ne.textContent=c.name; div.appendChild(ne);
    const ie = document.createElement('div'); ie.className='char-info'; ie.textContent=unlocked?c.info:'🔒 '+c.cost+' coins'; div.appendChild(ie);
    if (!unlocked && save.coins >= c.cost) {
      const btn = document.createElement('button');
      btn.className='btn btn-primary btn-sm'; btn.style.cssText='margin-top:6px;font-size:11px;padding:5px 12px';
      btn.textContent='Unlock'; btn.onclick = e => { e.stopPropagation(); unlockChar(i); }; div.appendChild(btn);
    }
    div.onclick = () => { if(!unlocked) return; selectedCharIdx=i; save.selectedChar=c.id; writeSave(); renderCharGrid(); document.getElementById('charDesc').textContent=c.name+' — '+c.info; };
    grid.appendChild(div);
  });
  const cur = CHARS[selectedCharIdx];
  document.getElementById('charDesc').textContent = cur.name+' — '+cur.info;
}

function unlockChar(i) {
  const c = CHARS[i];
  if (save.coins >= c.cost && !save.unlockedChars.includes(c.id)) {
    save.coins -= c.cost; save.unlockedChars.push(c.id); writeSave(); renderCharGrid();
    document.getElementById('menuCoins').textContent = save.coins;
  }
}

function drawCharPreview(ctx2, c) {
  ctx2.clearRect(0,0,64,64); ctx2.save(); ctx2.translate(32,32);
  if (c.id==='runner') {
    ctx2.fillStyle=c.color; ctx2.beginPath(); ctx2.roundRect(-14,-20,28,40,5); ctx2.fill();
    ctx2.fillStyle=c.color2; ctx2.beginPath(); ctx2.roundRect(-10,-14,20,16,4); ctx2.fill();
    ctx2.fillStyle='rgba(120,240,255,0.8)'; ctx2.fillRect(-8,-12,16,6);
  } else if (c.id==='rider') {
    ctx2.fillStyle=c.color2; ctx2.beginPath(); ctx2.roundRect(-6,-22,12,44,8); ctx2.fill();
    ctx2.fillStyle=c.color;  ctx2.beginPath(); ctx2.ellipse(0,-14,9,11,0,0,6.2832); ctx2.fill();
    ctx2.fillStyle='#222';
    ctx2.beginPath(); ctx2.ellipse(0,-22,14,5,0,0,6.2832); ctx2.fill();
    ctx2.beginPath(); ctx2.ellipse(0, 22,14,5,0,0,6.2832); ctx2.fill();
  } else {
    ctx2.fillStyle=c.color;  ctx2.beginPath(); ctx2.roundRect(-14,-20,28,40,6); ctx2.fill();
    ctx2.fillStyle=c.color2; ctx2.beginPath(); ctx2.roundRect(-11,-13,22,16,4); ctx2.fill();
    ctx2.fillStyle='rgba(255,255,180,0.9)'; ctx2.fillRect(-9,-11,18,6);
  }
  ctx2.restore();
}

// ═══════════════════════════════════════════════════════
//  CITY GRID
// ═══════════════════════════════════════════════════════

function renderCityGrid() {
  const grid = document.getElementById('cityGrid'); grid.innerHTML='';
  CITIES.forEach((c,i) => {
    const unlocked = save.unlockedCities.includes(c.id)||save.coins>=c.req;
    if (unlocked && !save.unlockedCities.includes(c.id)) { save.unlockedCities.push(c.id); writeSave(); }
    const div = document.createElement('div');
    div.style.background=`linear-gradient(135deg,${c.skyA},${c.buildA})`;
    div.className='city-card'+(i===selectedCityIdx?' selected':'')+(unlocked?'':' locked');
    div.innerHTML=`<span class="city-emoji">${c.emoji}</span>${c.name}${unlocked?'':`<div class="city-req">🪙 ${c.req}</div>`}`;
    div.onclick=()=>{ if(!unlocked) return; selectedCityIdx=i; save.selectedCity=c.id; writeSave(); renderCityGrid(); document.getElementById('cityDesc').textContent='Now running in '+c.name+'!'; };
    grid.appendChild(div);
  });
  document.getElementById('cityDesc').textContent='Currently: '+CITIES[selectedCityIdx].name;
}

// ═══════════════════════════════════════════════════════
//  LEADERBOARD
// ═══════════════════════════════════════════════════════

function renderLeaderboard() {
  const list = document.getElementById('lbList');
  if (!save.scores.length) { list.innerHTML='<div style="color:#666;text-align:center;padding:30px">No scores yet.</div>'; return; }
  const cls=['r1','r2','r3'], em=['🥇','🥈','🥉'];
  list.innerHTML = save.scores.map((s,i)=>`
    <div class="lb-entry">
      <div class="lb-rank ${cls[i]||''}">${i<3?em[i]:i+1}</div>
      <div class="lb-name">${s.name||'Player'}</div>
      <div class="lb-score">${s.score.toLocaleString()}</div>
    </div>`).join('');
}

// ═══════════════════════════════════════════════════════
//  ANIMATED MENU BACKGROUND
// ═══════════════════════════════════════════════════════

let menuRaf=null, menuT=0;
function drawMenuBg() {
  const c=document.getElementById('menuBg'), app=document.getElementById('app');
  c.width=app.clientWidth; c.height=app.clientHeight;
  const c2=c.getContext('2d');
  cancelAnimationFrame(menuRaf);
  function frame(ts) {
    menuT=ts/1000;
    const w=c.width, h=c.height;
    const g=c2.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#04041a'); g.addColorStop(1,'#0a0820');
    c2.fillStyle=g; c2.fillRect(0,0,w,h);
    // Stars
    for(let i=0;i<90;i++){
      const sx=(i*137.5)%w, sy=(i*71.3)%(h*0.55);
      c2.globalAlpha=0.25+0.65*Math.abs(Math.sin(menuT*1.8+i));
      c2.fillStyle=i%5===0?'#c8dfff':'#fff'; c2.fillRect(~~sx,~~sy,i%4===0?1.5:0.8,i%4===0?1.5:0.8);
    }
    c2.globalAlpha=1;
    // Moon
    const mg=c2.createRadialGradient(w-60,45,0,w-60,45,40);
    mg.addColorStop(0,'rgba(255,250,220,0.9)'); mg.addColorStop(0.3,'rgba(255,240,180,0.4)'); mg.addColorStop(1,'transparent');
    c2.fillStyle=mg; c2.beginPath(); c2.arc(w-60,45,40,0,6.2832); c2.fill();
    c2.fillStyle='rgba(255,252,235,0.9)'; c2.beginPath(); c2.arc(w-60,45,11,0,6.2832); c2.fill();
    // Buildings
    const bw=42, bc=Math.ceil(w/bw)+2;
    for(let i=0;i<bc;i++){
      const bx=~~(((i*bw*1.35+menuT*18)%(w+bw*2))-bw);
      const bh=70+(i*47)%130;
      c2.fillStyle=`hsl(${225+i*13},38%,${7+i%4*2}%)`;
      c2.fillRect(bx,h-bh-38,bw-3,bh);
      // Neon edge
      c2.fillStyle=`hsla(${260+i*20},80%,60%,0.5)`;
      c2.fillRect(bx,h-bh-38,2,bh);
      // Windows
      c2.fillStyle='rgba(255,240,100,0.55)';
      for(let r=0;r<~~(bh/15);r++) for(let cc=0;cc<2;cc++)
        if((i+r+cc)%3!==0) c2.fillRect(bx+5+cc*15,h-bh-33+r*14,7,8);
    }
    // Road
    c2.fillStyle='#0e0e1c'; c2.fillRect(0,h-38,w,38);
    c2.strokeStyle='rgba(240,165,0,0.28)'; c2.lineWidth=2;
    c2.setLineDash([22,22]); c2.lineDashOffset=-(menuT*65)%44;
    c2.beginPath(); c2.moveTo(0,h-19); c2.lineTo(w,h-19); c2.stroke();
    c2.setLineDash([]);
    // Moving car
    const cx=(menuT*95%(w+90))-45;
    c2.fillStyle='#e63946'; c2.beginPath(); c2.roundRect(~~cx,h-60,36,20,4); c2.fill();
    c2.fillStyle='rgba(120,220,255,0.78)'; c2.fillRect(~~cx+4,h-56,28,7);
    menuRaf=requestAnimationFrame(frame);
  }
  menuRaf=requestAnimationFrame(frame);
}

// ═══════════════════════════════════════════════════════
//  INIT
// ═══════════════════════════════════════════════════════
resizeCanvas();
showScreen('menuScreen');

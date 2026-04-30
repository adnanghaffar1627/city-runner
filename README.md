# City Runner 🏙️

A complete mobile-ready 5-lane endless runner built with vanilla HTML5,
CSS, and JavaScript — no frameworks, no build step, no external assets.

---

## How to run

```bash
# Option 1 — open directly (works in modern browsers)
open city-runner/index.html

# Option 2 — local dev server (recommended, avoids CORS on some browsers)
npx serve city-runner
# or
python -m http.server 8080 --directory city-runner
# then visit http://localhost:8080
```

---

## Project structure

```
city-runner/
├── index.html   — HTML shell: all screens, HUD, ad placeholders
├── style.css    — Mobile-first CSS (neon night-city theme)
├── game.js      — All game logic, rendering, input, persistence
├── assets/      — Drop-in sprites & audio (see assets/README.md)
└── README.md    — This file
```

---

## Gameplay

| Control        | Action          |
|----------------|-----------------|
| Swipe left/right | Change lane   |
| Swipe up / Tap   | Jump          |
| ← → Arrow keys  | Change lane    |
| ↑ / W / Space   | Jump           |
| P / Esc         | Pause          |

**Lives** — 3 lives with 2-second invincibility frames after each hit.  
**Barriers** — can be jumped over (requires > 30 px of air).  
**Police cars** — faster, strobe lights, avoid at all costs.

---

## Features

### Gameplay
- 5-lane endless runner, auto-forward movement
- Smooth lane-switching with momentum interpolation
- Parabolic jump arc (Rider character gets extra height)
- 3 lives + invincibility frames on hit
- Respawn in-place with flashing effect

### Obstacles
| Type     | Notes                                    |
|----------|------------------------------------------|
| Car      | Standard, most common                    |
| Bus      | Tall, wider hitbox                       |
| Police   | Faster, animated red/blue strobe         |
| Barrier  | Flat — jumpable                          |
| Truck    | Large, slow                              |

### Pickups & Power-ups
| Item       | Effect                              | Duration |
|------------|-------------------------------------|----------|
| 🪙 Coin    | +1 (VIP: +1.2)                     | instant  |
| 🛡️ Shield  | Absorbs one hit                     | 8 s      |
| ⚡ Speed   | +80 px/s, orange ghost trail        | 6 s      |
| 🧲 Magnet  | Attracts coins within 130 px        | 10 s     |

Coins spawn in four patterns: horizontal row, lane column, zigzag, scatter.

### Progression
- **Score** grows with speed × time
- **Level up** every 600 score points — speed +22 px/s, obstacle rate increases
- **Cities** unlock at cumulative coin milestones:

| City    | Coins needed | Theme                          |
|---------|-------------|-------------------------------|
| Karachi | 0 (default) | Deep-blue night, gold lamps   |
| Lahore  | 500         | Warm amber, orange lamps      |
| Doha    | 1 500       | Teal ocean night, cyan lamps  |
| Dubai   | 3 000       | Purple luxury, violet lamps   |

### Characters
| Character | Cost      | Perk                |
|-----------|-----------|---------------------|
| Runner    | Free      | Balanced            |
| Rider     | 800 coins | Extra jump height   |
| VIP       | 2 500 coins | +20% coin bonus   |

Characters are unlocked via the Character Select screen once you have
enough coins. All progression persists in `localStorage`.

### Screens
- **Main Menu** — animated scrolling city skyline, coin total, best score
- **Character Select** — live canvas previews, inline unlock button
- **City Select** — colour-coded cards, coin unlock gates
- **Leaderboard** — top 10 local scores, gold/silver/bronze medals
- **Game Over** — score summary, new-best highlight, rewarded ad button

---

## Ads integration

All three AdMob formats have placeholder hooks in `index.html` / `game.js`:

| Format        | Location in code                                  |
|---------------|---------------------------------------------------|
| Banner (top)  | `#adTop` div — swap inner content for AdMob unit  |
| Banner (bottom)| `#adBottom` div                                  |
| Interstitial  | `showInterstitial()` in `game.js` — fires on every game over |
| Rewarded      | `watchRewardedAd()` in `game.js` — grants +1 life |

**To go live with AdMob:**
1. Add the AdSense/AdMob SDK `<script>` tag to `<head>` in `index.html`
2. Replace the `.int-box` HTML with an `<ins class="adsbygoogle">` tag
3. Replace the `watchRewardedAd()` body with your rewarded-ad unit trigger
4. Replace the `.ad-banner` divs with real `ins` tags

---

## Sounds

All SFX are generated at runtime using the Web Audio API oscillator —
zero external files needed. To use recorded audio instead, drop MP3/OGG
files into `assets/` and replace the `sndXxx` calls in `game.js`
with `new Audio('assets/sfx_xxx.mp3').play()`.

---

## Browser support

Requires: Canvas 2D, Web Audio API, `roundRect` (Chrome 99+, Firefox 112+,
Safari 15.4+). Runs in any modern mobile or desktop browser.
No build tools, no dependencies.

# assets/

All game visuals and audio are generated procedurally at runtime using
the Canvas 2D API and Web Audio API — no external asset files are required
to run the game.

This folder is reserved for optional drop-in replacements:

## Sprites  (PNG / WebP, transparent background)
| File                  | Size (px) | Used for                        |
|-----------------------|-----------|---------------------------------|
| char_runner.png       | 64×64     | Runner character sprite         |
| char_rider.png        | 64×64     | Rider character sprite          |
| char_vip.png          | 64×64     | VIP character sprite            |
| obstacle_car.png      | 36×54     | Standard car obstacle           |
| obstacle_bus.png      | 50×90     | Bus obstacle                    |
| obstacle_police.png   | 36×58     | Police car obstacle             |
| obstacle_barrier.png  | 56×18     | Road barrier obstacle           |
| obstacle_truck.png    | 46×80     | Truck obstacle                  |
| powerup_shield.png    | 28×28     | Shield power-up icon            |
| powerup_speed.png     | 28×28     | Speed boost power-up icon       |
| powerup_magnet.png    | 28×28     | Coin magnet power-up icon       |
| coin.png              | 20×20     | Coin pickup                     |
| icon_192.png          | 192×192   | PWA / home-screen icon          |
| icon_512.png          | 512×512   | PWA splash icon                 |

## Audio  (MP3 / OGG)
| File            | Used for               |
|-----------------|------------------------|
| sfx_coin.mp3    | Coin collected         |
| sfx_jump.mp3    | Player jump            |
| sfx_hit.mp3     | Player hit / hurt      |
| sfx_powerup.mp3 | Power-up collected     |
| sfx_gameover.mp3| Game over jingle       |
| sfx_levelup.mp3 | Level-up fanfare       |
| music_menu.mp3  | Menu background loop   |
| music_game.mp3  | In-game background loop|

## How to wire in sprites / audio
To replace the procedural drawings with real sprites, load them in
`game.js` using `new Image()` and draw with `ctx.drawImage()` instead
of the shape-drawing calls in the `draw*` functions.

For audio, replace the `playTone()` calls with `new Audio(src).play()`.

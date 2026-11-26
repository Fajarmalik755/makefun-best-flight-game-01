# Kestrel Ridge Run

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/Fajarmalik755/makefun-best-flight-game-01/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/Fajarmalik755/makefun-best-flight-game-01/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

Competition: [Make the best flight game](https://make.fun/bounty/best-flight-game-20261126-0057)

Fly the Kestrel K-7 over the fictional Awan Valley: take off from Awan Valley Intl, thread the rings down the valley, and bring her home in one piece. Three sorties with different goals — Ridge Rings, Valley Landing, Storm Run — with fuel, damage, wind gusts and a storm time trial.

## How to play

Serve `game/` with any static HTTP server and open `game/index.html` in a desktop browser. No build step, no network: every script, sound and image is drawn or synthesised in code.

- **↑ / W** pitch up · **↓ / S** pitch down
- **→ / D** throttle up · **← / A** throttle down
- **Shift** boost · **Space** airbrake · **P** pause · **R** restart · **M** mute
- Mouse works on every button.

## Files

- `game/index.html` — page, canvas and HUD
- `game/main.js` — bootstrap, game loop, camera, rendering
- `game/aircraft.js` — the Kestrel K-7 flight model and drawing
- `game/terrain.js` — procedural Awan Valley terrain, runways, rings
- `game/missions.js` — the three missions, scoring and ratings
- `game/hud.js` — instruments, minimap and overlay screens
- `game/audio.js` — synthesised WebAudio sounds and music
- `game/input.js` — keyboard and mouse input
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output directory and writes `dossier.json`

All art is drawn in code and all sound is synthesised with WebAudio. Original names, original valley, original aircraft.

# KAPUAS DAWN MARKET GP 1979 — 8 racers · 3 laps · 12 turns · 6 items · rising-tide bridge shortcut · market carts on lap 3

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Halimcuk/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Halimcuk/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Becak-motor karts race the floating-market docks of the Kapuas river at 04:47 in 1979, before the first trade boat leaves. Eight racers (you plus seven AI rivals) run 3 laps over 12 named turns — Pasar Pisang, Kelotok Hairpin, Durian Row, Sunrise Chicane and more — picking up 6 items: Durian Spike, Chili Boost, Umbrella Shield, Banana Net, River Horn and Iced Tea. The track changes every lap: on lap 2 the rising tide lifts a bamboo bridge shortcut, and on lap 3 the market opens and trader carts roll across the dock as moving obstacles. Drift boost in three tiers, slipstream tows, muddy riverbanks, live position and lap counter, minimap, standings, lap timer with best lap, countdown grid start, finish podium with full results, pause/restart/mute, and procedural WebAudio sound. All art is drawn in canvas; no network, no external assets.

Controls: WASD or arrow keys to drive, Space to use your item, Shift + steer to drift (release for boost), P pause, M mute, R restart, Enter to start. Mouse clicks the on-screen buttons.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` through any static file server. To hand the entry in exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` to the output directory and writes `dossier.json`. Run the race-rules tests with `node tests.mjs`.

---

Built for [make.fun](https://make.fun/bounty/best-kart-racer-game-20261222-1600) · referral `jcrs26fr`

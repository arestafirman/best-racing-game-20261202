[![Make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/arestafirman/best-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/arestafirman/best-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Neon Rain — Meridian Ring Night Loop

A top-down 2D night street race in the rain, built for the
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000)
bounty on [make.fun](https://make.fun).

Six cars, one figure-eight street circuit — hairpin, S-curves, a tight
chicane and a lit overpass where the track crosses itself. Three laps,
slick puddles, rubber-band rivals, drift tyre marks, spray, headlight
cones in the rain, and a full HUD: lap, position, speed, best lap and a
live minimap.

## Play

Serve `game/` with any static server and open it in a desktop browser:

```sh
node serve.ts
# http://localhost:8080/
```

Drive with Arrow keys or WASD (Up accelerate, Down brake/reverse,
Left/Right steer). `M` mutes, `P` pauses, `R` restarts after the race.

## Layout

- `game/index.html` — the page; loads the scripts below in order.
- `game/src/config.js` — tuning constants and the six-car roster.
- `game/src/random.js` — seeded RNG for deterministic staging.
- `game/src/track.js` — the figure-eight centreline (Catmull-Rom),
  lap progress, puddle zones.
- `game/src/physics.js` — arcade car physics with drift and puddle grip.
- `game/src/car.js` — car entities and six distinct body silhouettes.
- `game/src/rivals.js` — rival AI: racing line, corner braking,
  rubber-banding.
- `game/src/render.js` — night city, neon track, bridge, gantry, rain.
- `game/src/hud.js` — HUD, minimap, countdown lights, results screen.
- `game/src/audio.js` — synthetic WebAudio engine, skid and beeps.
- `game/src/input.js` — keyboard input.
- `game/src/shots.js` — staged screenshots (`?shot=race|drift|finish|results&seed=N`).
- `game/src/main.js` — race state machine and main loop.
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json`.
- `screenshots/` — four renders of the game (1280×800 JPEG).
- `shots.json` — what each screenshot shows.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

All art, sound and names are original. No network requests, no
external assets, no copied code.

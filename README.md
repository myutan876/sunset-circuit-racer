# Sunset Circuit GP

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/myutan876/sunset-circuit-racer/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/myutan876/sunset-circuit-racer/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

An original top-down 2D circuit racer that runs offline in a desktop
browser from static files — no network, no libraries, just vanilla Canvas.

## The game

Three laps around the Sunset Circuit, a paperclip-shaped track with a fast
right-hand sweeper, a tight hairpin, an S through the top straight and a
second hairpin down the left side. You start at the back of a four-car grid
and fight Mara, Juno and Kite to the chequered flag.

- **Brake early, win late** — the hairpins punish late braking, and the
  grass is slow. Drifting through a corner looks fast and feels fast, but
  it scrubs speed, so the quick way round is a clean line.
- **A field that stays close** — three AI rivals with different pace and
  different lines, plus gentle contact physics, so the race is decided on
  the last lap.
- **Feel without sound** — skid marks, drift smoke, speed lines and a
  countdown start. Sound is synthesized live with WebAudio (engine hum,
  beeps, a finish fanfare) and there are no audio files.
- **A race you can read at a glance** — lap counter, position, race time,
  best lap, a big speed readout and a live minimap, all kept off the road.

## How to play

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake (hold at a stop to reverse) |
| ← → / A D | Steer |
| Mouse | Menus, car choice |
| M | Mute |
| Esc | Back to the title screen |

Pick one of three cars on the title screen — Ember Comet, Azure Dart or
Lime Bolt — then hit **START RACE**.

## Play it

Serve `game/` with any static server and open `index.html`:

```sh
node serve.ts
# then open http://localhost:8080/
```

## Layout

```
main.ts            hand-in program: copies game/ + screenshots/ to /output
                   and writes dossier.json (Node 22, standard library only)
serve.ts           tiny static server for local playtesting
game/
  index.html       page + HUD shell
  style.css        page chrome and HUD styling
  src/
    config.js      track shape, cars, tuning
    track.js       spline centreline, lap progress, off-road checks
    car.js         car physics, drift, collisions, AI driver
    race.js        race state machine, laps, positions, timing
    render.js      canvas drawing: track, cars, smoke, skids, minimap
    input.js       keyboard + mouse
    audio.js       synthesized WebAudio sound
    main.js        bootstrap, game loop, menus, HUD wiring
screenshots/      renders of the game itself
vendor/
  makefun-game.ts  the kit's dossier library, unchanged
```

## Entry

Built for the make.fun bounty **best-racing-game-20261202-2000**
("Make the best racing game"). Everything — code, art, names and sounds —
is original to this entry.

# ⚙ Tideclock Reef

[![bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/hyj970/maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/hyj970/maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A clockwork turtle dives a sunken, ticking reef maze. The reef is fogged:
**the map fills in as you dive**. Find the **tide key** hidden off the beaten
path, gather pearls, dodge the patrolling crabs (a snap costs 10 seconds),
and escape through the golden **Tidegate EXIT**, whose beacon glows through
the fog. Every run is **timed and counted** — time, steps, pearls, charted
percentage and score are always on screen.

![Tideclock Reef gameplay](screenshots/1-cover.jpg)

## How to play

- **WASD / arrow keys** — swim corridor to corridor
- **Mouse click** a corridor — the turtle pathfinds there (hover previews the route)
- **SPACE** — sonar ping: the map blooms around you (only 3 per reef)
- **P** pause · **R** new reef · **M** mute
- Three reefs of growing size (19×13 → 23×15 → 27×17), each procedurally
  generated from a seed with braided loops, an off-path key, 9 pearls and
  crabs that drift toward the smell of clockwork.
- Score rewards pearls, the key, charting the map and a fast escape;
  time, steps and crab snaps drag it down.

## Run it

Static files, no build step, no network: serve `game/` with any static HTTP
server and open `index.html` in a desktop browser.

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

`main.ts` (Node 22) hands the entry in: it copies `game/` and `screenshots/`
to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via
`vendor/makefun-game.ts`.

## Layout

- `game/index.html` — page shell
- `game/src/maze.js` — seeded maze generation, BFS, pathfinding
- `game/src/main.js` — game state, rendering, input, HUD, reef map
- `game/src/audio.js` — WebAudio synth (no audio files)
- `screenshots/` — real renders of the game

MIT licensed. All art is drawn in code; all sound is synthesized.

<sub>Entered on [make.fun](https://make.fun/?ref=4j4xc18h&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>

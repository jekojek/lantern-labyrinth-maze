# lantern-labyrinth-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/jekojek/lantern-labyrinth-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/jekojek/lantern-labyrinth-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Labyrinth** — a timed maze game in five depths. Your lantern lights
only the corridors near you, but every step inks the map beside the board.
Fetch the brass keys, reach the glowing exit, and mind the dead ends: each
wrong turn is chalked and counted. Deeper mazes add spike traps (+3s), a
patrolling sentry that sends you back to the entrance (+5s), and portal
vaults that can halve your route. Flares burn lantern oil to reveal the map;
gems and oil flasks reward the detour. Every run is timed, stepped and scored
against par.

Controls: **WASD / arrow keys** walk, **click** a mapped corridor to walk
there, **Space** burns a flare, **Shift** sprints, **R** restarts, **P**
pauses, **M** mutes. Same seed, same labyrinth (`?seed=...`).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand in the entry exactly as the grader runs it:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=xesesfrd&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>

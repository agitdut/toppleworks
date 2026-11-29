# toppleworks

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/agitdut/toppleworks/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/agitdut/toppleworks/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Toppleworks is a 2D physics sandbox you play in a desktop browser. Build towers, bridges and wheeled carts from wooden planks, stone blocks, bouncy balls, wheels and ropes — then knock them down with a heavy wrecker ball, or take on three challenges: topple the red target tower, bridge the pit to roll the cargo ball into the drop zone, and race a cart you built yourself into the flag zone. The physics is a small verlet engine written from scratch (particles + distance constraints, breakable planks, dust, screen shake and synthesized WebAudio thuds), so every collapse feels heavy and fair. Free Play is always there when you just want to build something tall and watch it fall.

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 in desktop Chrome. No build step, no network requests — every file the game loads lives under `game/`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=git&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>

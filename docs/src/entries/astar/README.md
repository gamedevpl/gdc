<div align="center">

# A* Pathfinding

**Paint & erase 3D maze walls by dragging, move the Goal, or walk the numbers to 0.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/astar/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/astar/?lang=pl) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7712035543835479335) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/astar/">
  <img src="../../../thumbs/astar.jpg" alt="A* Pathfinding — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click & drag directly across tiles to paint or erase stone walls live while distance numbers recalculate instantly. Use Clear to design from scratch, Shift+Click to move Goal (0), or walk with WASD.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click & Drag` | Paint/Erase Walls |
| `Right-Drag` | Orbit |
| `Shift+Click` | Move Goal |
| `WASD` | Walk |
| `Space` | Auto-Solve |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`maze-renderer.js`](./maze-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

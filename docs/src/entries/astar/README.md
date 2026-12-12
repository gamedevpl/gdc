<div align="center">

# A*, BFS and Dijkstra

**Compare expanded tiles.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/astar/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/astar/?lang=pl) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7712035543835479335) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/astar/">
  <img src="../../../thumbs/astar.jpg" alt="A*, BFS and Dijkstra" width="760">
</a>

*Lesson #01 · All three methods agree on cost here. The heuristic changes expansion order.*

</div>

## How it works

Draw walls and switch searches. Tiles show cost g from the start. Point to a tile to see the estimate h and priority f = g + h.

## Algorithm

A* orders the frontier by g + h. Manhattan distance estimates the remaining cost. Dijkstra sets h to zero and BFS visits in FIFO order.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click & Drag` | Paint/Erase Walls |
| `Shift+Click` | Move Goal |
| `WASD` | Walk |
| `Space` | Auto-Solve |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |
| `T` | Cycle A*, BFS and Dijkstra on the current grid |

## Simplifications

Four neighbours and unit costs. The open list uses a linear scan.

## Tuned for the demo

Four unit-cost moves, no diagonals. Equal f scores prefer larger g.

## Production considerations

Choose a consistent heuristic and profile a heap on large maps.

## What you learned

All three methods agree on cost here. The heuristic changes expansion order.

## Sources

- [Amit Patel, Introduction to A*](https://www.redblobgames.com/pathfinding/a-star/introduction.html)
- [Shared grid search](../../grid-search.js)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`maze-renderer.js`](./maze-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

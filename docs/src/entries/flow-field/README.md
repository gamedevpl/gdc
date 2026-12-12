<div align="center">

# Flow fields on a dynamic grid

**Watch how the crowd routes around walls.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/flow-field/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/flow-field/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/flow-field/">
  <img src="../../../thumbs/flow-field.jpg" alt="Flow fields on a dynamic grid" width="760">
</a>

*Lesson #10 · One distance field serves many starts that share a destination.*

</div>

## How it works

Move the goal and watch the arrows. Compare one BFS with the sum of separate A* node expansions from agent positions at the last rebuild.

## Algorithm

Reverse BFS computes distance from one goal. Units follow a local gradient. A separate set of A* runs provides reference counts.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Left-Drag` | Paint/Erase Walls |
| `Shift+Click / Space` | Move Goal |
| `T` | Flow/Naive |
| `V` | Maze |
| `X` | Arrows |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Four-way BFS feeds steering. A* counts are a snapshot at field rebuild time.

## Tuned for the demo

The crowd has 96 agents. Counts are recorded on rebuild and exclude agents on blocked tiles.

## Production considerations

Measure rebuild frequency, local avoidance and changing goals independently.

## What you learned

One distance field serves many starts that share a destination.

## Sources

- [Amit Patel, Flow Field Pathfinding](https://www.redblobgames.com/pathfinding/tower-defense/)
- [Shared grid search](../../grid-search.js)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`flow-renderer.js`](./flow-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

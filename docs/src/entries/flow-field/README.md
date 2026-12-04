<div align="center">

# Flow Field & Dynamic NavMesh

**How RTS games move 96+ units around walls you paint LIVE using ONE O(grid) vector field instead of 96 A* runs.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/flow-field/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/flow-field/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/flow-field/">
  <img src="../../../thumbs/flow-field.jpg" alt="Flow Field & Dynamic NavMesh — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click & drag across tiles to paint or erase 3D Obsidian Walls LIVE, and Shift+Click (or press Space) to move the Golden Goal Spire! Watch 96 Hover-Bots reroute like liquid along the 1× BFS Flow Arrows — then press [T] for Naive mode to see them jam dead-stuck.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Drag LPM` | Paint/Erase Walls |
| `Right-Drag` | Orbit |
| `Shift+Click / Space` | Move Goal |
| `T` | Flow/Naive |
| `V` | Maze |
| `X` | Arrows |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`flow-renderer.js`](./flow-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

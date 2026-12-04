<div align="center">

# Jump Point Search (JPS) vs A*

**How JPS skips symmetric open-space tiles and leaps straight to forced-neighbor corners, finding the exact A* shortest path 10× faster.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/jump-point-search/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/jump-point-search/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/jump-point-search/">
  <img src="../../../thumbs/jump-point-search.jpg" alt="Jump Point Search (JPS) vs A* — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click any open tile on the 18×12 plaza to race the pathfinder in slow motion (or press [V] to swap wall layouts)! With JPS ON [T], violet laser rays jump across empty space and expand only ~20 forced-neighbor Jump Points. Switch [T] to Classic A* to watch the search flood 150+ tiles for the exact same route.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Move Goal & Replay Wave |
| `V` | Swap Walls |
| `T` | JPS / Classic A* |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

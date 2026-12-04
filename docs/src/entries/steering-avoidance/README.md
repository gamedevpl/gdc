<div align="center">

# Steering & Obstacle Avoidance

**How AI hovercraft carve effortlessly through tight canyon pillars using 3 raycast whisker feelers instead of crashing head-first.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/steering-avoidance/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/steering-avoidance/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/steering-avoidance/">
  <img src="../../../thumbs/steering-avoidance.jpg" alt="Steering & Obstacle Avoidance — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click anywhere in the canyon (or press [V] Flip Beacon) to send 6 hover-skiffs racing across the sandstone pillars! Watch their 3 cyan raycast whiskers flash amber on contact and push them laterally around rocks — toggle [T] to Blind Seek-Only to watch the whole squadron slam head-first into pillars.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Move Beacon |
| `V` | Flip Across Canyon |
| `T` | Whiskers / Blind Seek |
| `X` | Toggle Rays |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`skiff-mesh.js`](../../skiff-mesh.js) — Shared procedural 3D character / prop mesh generator.

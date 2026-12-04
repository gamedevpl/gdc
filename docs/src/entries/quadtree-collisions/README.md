<div align="center">

# Quadtree & Spatial Hashing

**How games handle 100+ live collisions at 120 FPS: recursively splitting crowded quadrants instead of O(n²) every-pair checks.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/quadtree-collisions/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/quadtree-collisions/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/quadtree-collisions/">
  <img src="../../../thumbs/quadtree-collisions.jpg" alt="Quadtree & Spatial Hashing — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click anywhere (or press [V] for a Crowd Vortex) to pull 96 plasma drones into a dense cluster and watch the cyan Quadtree cells subdivide deeper on the fly while empty corners cost 0 checks! Toggle [T] to Brute-Force O(n²) to unleash the shocking crimson all-pairs web (4,560 checks every single frame!).

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click / Hold` | Crowd Vortex |
| `T` | Quadtree / O(n²) |
| `V` | Vortex Pulse |
| `X` | Toggle Grid |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`quad-mesh.js`](../../quad-mesh.js) — Shared procedural 3D character / prop mesh generator.

<div align="center">

# Boids & Flocking (3 Rules)

**How 72 fish swim as one synchronized school with zero leader — just Separation, Alignment & Cohesion.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/boids-flocking/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/boids-flocking/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/boids-flocking/">
  <img src="../../../thumbs/boids-flocking.jpg" alt="Boids & Flocking (3 Rules) — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click the reef or drive with WASD to steer the Predator Shark through 72 live 3D boids! Toggle Separation [T], Alignment [L], and Cohesion [K] individually and watch the Gold Inspector Boid's live force vectors — turn Separation OFF to see the school collapse into a clump.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Click` | Steer Shark |
| `T` | Separation |
| `L` | Alignment |
| `K` | Cohesion |
| `F` | Shark Auto |
| `V` | Preset |
| `X` | Vectors |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`reef-renderer.js`](./reef-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

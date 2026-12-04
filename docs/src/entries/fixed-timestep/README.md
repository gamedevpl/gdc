<div align="center">

# Fixed Timestep vs Frame-Rate dt Bugs

**Why tying physics directly to frame delta-time lets players tunnel through walls at 15 FPS or jump half as high at 144 FPS.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/fixed-timestep/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/fixed-timestep/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/fixed-timestep/">
  <img src="../../../thumbs/fixed-timestep.jpg" alt="Fixed Timestep vs Frame-Rate dt Bugs — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Compare both lanes side-by-side while cycling frame rate with [V] (15 / 30 / 60 / 144 FPS) and jumping with Space! With Fixed 1/60s Accumulator ON [T], jump arcs and thin-wall collisions stay 100% identical at every FPS. Turn [T] OFF for Raw Frame dt and watch 15 FPS overshoot right through the laser wall!

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space` | Sync Jump |
| `V` | Cycle 15/30/60/144 FPS |
| `T` | Fixed dt / Raw Frame dt |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

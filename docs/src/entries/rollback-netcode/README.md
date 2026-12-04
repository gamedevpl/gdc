<div align="center">

# Rollback Netcode (GGPO) vs Delay

**Why fighting games feel responsive at 120ms ping by predicting remote inputs and rewinding 4 frames in 1 millisecond when corrected.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/rollback-netcode/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/rollback-netcode/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/rollback-netcode/">
  <img src="../../../thumbs/rollback-netcode.jpg" alt="Rollback Netcode (GGPO) vs Delay — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Throw strikes with Space / Click (A/D to step, [V] cycles 60 / 120 / 200ms RTT)! With GGPO Rollback ON [T], your attack launches on Frame 0 (0ms input lag!) while delayed remote packets flash a ghost silhouette and rewind cleanly on the frame tape. Switch [T] to Delay-Based to feel sluggish 120ms underwater controls.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Step |
| `Space / Click` | Strike |
| `V` | Cycle Ping |
| `T` | GGPO Rollback / Delay-Based |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

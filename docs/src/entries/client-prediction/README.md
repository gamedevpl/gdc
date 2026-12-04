<div align="center">

# Client-Side Prediction & Reconciliation

**Why online movement feels 0ms instant at 200ms ping — and how servers replay buffered inputs after a rubber-band desync.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/client-prediction/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/client-prediction/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/client-prediction/">
  <img src="../../../thumbs/client-prediction.jpg" alt="Client-Side Prediction & Reconciliation — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Steer the hover-skiff with WASD (or watch auto-slalom) while the cyan Server Ghost trails -200ms behind along your buffered input trail! Press [V] Inject Desync to watch Reconciliation snap and replay every unacked input. Switch [T] to Server-Wait OFF to feel unbearable 200ms input lag.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Steer |
| `V` | Inject Desync (Reconcile!) |
| `T` | Prediction / Server-Wait |
| `X` | Cycle Ping ms |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`skiff-mesh.js`](../../skiff-mesh.js) — Shared procedural 3D character / prop mesh generator.

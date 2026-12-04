<div align="center">

# Lag Compensation & Server Rewind

**Why sniper shots land at 180ms ping AND why you sometimes die 'behind a wall': the server rewinds hitboxes back in time.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/lag-compensation/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/lag-compensation/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/lag-compensation/">
  <img src="../../../thumbs/lag-compensation.jpg" alt="Lag Compensation & Server Rewind — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Aim with Mouse / A-D and fire with Click / Space at the sprinting Solid Runner (what YOUR screen sees) while the translucent cyan ghost shows where the Server knows he ALREADY is +180ms ahead! Hit Behind-Wall Test [V] to see why Lag Comp ON [T] rewinds time for a fair hit — and why OFF [T] misses dead-center shots.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Mouse / A-D` | Aim |
| `Click / Space` | Fire |
| `V` | Behind-Wall Test |
| `T` | Rewind ON/OFF |
| `X` | Ping ms |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

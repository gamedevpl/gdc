<div align="center">

# Fog of War & RTS Vision

**How strategy games separate Unexplored Fog, Explored Shroud memory & raycasted Live Vision behind solid stone ridges.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/fog-of-war/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/fog-of-war/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/fog-of-war/">
  <img src="../../../thumbs/fog-of-war.jpg" alt="Fog of War & RTS Vision — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Move your Hover-Scout with WASD or Click anywhere to clear the pitch-black Fog of War around stone mountain ridges! Explored tiles drop into cool-slate Shroud (remembering outposts while hiding live enemy raiders). Press [V] for an Orbital Radar Ping, or [T] for Map-Hack to expose all 5 hidden ambushers.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Click` | Move Scout |
| `V` | Radar Scan Ping |
| `T` | Fog of War / Map-Hack |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`skiff-mesh.js`](../../skiff-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`quad-mesh.js`](../../quad-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`cull-mesh.js`](../../cull-mesh.js) — Shared procedural 3D character / prop mesh generator.

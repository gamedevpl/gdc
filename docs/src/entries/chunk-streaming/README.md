<div align="center">

# Chunk Streaming & Hysteresis

**How open-world games stream terrain smoothly without hitching or thrashing when you step back and forth across a chunk border.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/chunk-streaming/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/chunk-streaming/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/chunk-streaming/">
  <img src="../../../thumbs/chunk-streaming.jpg" alt="Chunk Streaming & Hysteresis — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Fly the Scout across the 9×9 voxel world (WASD / Click) or hit [V] Border-Oscillate Test! With Async + Hysteresis ON [T], chunks load inside the emerald inner ring and stay cached until you leave the amber outer ring — zero reloads, flat 8.3ms frame times. Turn [T] OFF for Sync No-Hysteresis thrashing and 48ms crimson hitches.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Click` | Fly Scout |
| `V` | Border Thrash Test |
| `T` | Async + Hysteresis / Sync Thrash |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

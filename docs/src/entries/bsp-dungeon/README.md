<div align="center">

# Procedural Dungeon (BSP + MST)

**How roguelikes generate thousands of 3D dungeons and NEVER trap the player away from the exit.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/bsp-dungeon/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/bsp-dungeon/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/bsp-dungeon/">
  <img src="../../../thumbs/bsp-dungeon.jpg" alt="Procedural Dungeon (BSP + MST) — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Press Space or Click to roll new seeds, and walk with WASD (or watch the Delver auto-walk the verified path). Toggle [T] between BSP + Spanning Tree (0 overlapping rooms, 100% Flood-Fill solvable) vs Pure Random (ugly overlaps & unreachable red exit islands!).

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space / Click` | New Seed |
| `WASD` | Explore |
| `T` | BSP+MST / Random |
| `X` | BSP Splits & Graph |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`dungeon-renderer.js`](./dungeon-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

<div align="center">

# Frustum & Occlusion Culling

**The #1 trick behind 60+ FPS open worlds: your GPU deletes everything outside the 62° camera cone and behind solid walls.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/frustum-culling/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/frustum-culling/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/l_eRN3RZUNM) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/frustum-culling/">
  <img src="../../../thumbs/frustum-culling.jpg" alt="Frustum & Occlusion Culling — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Pan the 3D Harbor Camera with A/D or Mouse (or click [V] Wall Occlusion Test) across 35 buildings & trees! Everything outside the cyan 62° frustum OR tucked behind the Stone Castle Wall gets skipped (~75% less GPU work). Switch Culling OFF [T] to watch the GPU waste draw calls on the entire unseen town.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D or Mouse` | Pan Camera |
| `V` | Wall Occlusion Test |
| `T` | Culling ON/OFF |
| `X` | Culled Ghosts |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`cull-mesh.js`](../../cull-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`wfc-mesh.js`](../../wfc-mesh.js) — Shared procedural 3D character / prop mesh generator.

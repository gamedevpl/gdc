<div align="center">

# Level of Detail (LOD) & Impostors

**How open worlds draw vast valleys at 144 FPS: swapping distant 964-tri castles down to 148 tris, 24 tris, and 2-tri billboards.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/lod-billboards/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/lod-billboards/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/hOUrDx42y3M) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/lod-billboards/">
  <img src="../../../thumbs/lod-billboards.jpg" alt="Level of Detail (LOD) & Impostors — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Drive the 3D camera down the Alpine Valley with W/S (or click [V] to frame all 4 tiers at once) and watch the real Blender LOD meshes swap live across concentric distance rings — cutting ~75% of all GPU triangles! Toggle [T] LOD OFF to draw every distant keep at full LOD0 detail.

## Controls & what to try

| Input | Action |
| --- | --- |
| `W/S / Click` | Drive Camera |
| `V` | Show All 4 Tiers |
| `T` | LOD ON/OFF |
| `X` | Color-Code Tiers |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lod-mesh.js`](../../lod-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`cull-mesh.js`](../../cull-mesh.js) — Shared procedural 3D character / prop mesh generator.

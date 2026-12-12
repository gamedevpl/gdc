<div align="center">

# Level of Detail (LOD) & Impostors

**Watch the valley triangle count.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/lod-billboards/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/lod-billboards/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/hOUrDx42y3M) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/lod-billboards/">
  <img src="../../../thumbs/lod-billboards.jpg" alt="Level of Detail (LOD) &amp; Impostors" width="760">
</a>

*Lesson #25 · Distant substitutes reduce triangle count. Frame-time effects need profiling.*

</div>

## How it works

Move the camera. Watch detailed models give way to simpler meshes and billboards. The counter estimates triangles from selected assets.

## Algorithm

Distance selects a mesh tier or billboard. The HUD sums triangle estimates for the selected tiers.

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

## Simplifications

Mesh counts are model estimates across four detail tiers.

## Tuned for the demo

Frame all four levels with the overview control.

## Production considerations

Choose thresholds by screen size and inspect popping and overdraw.

## What you learned

Distant substitutes reduce triangle count. Frame-time effects need profiling.

## Sources

- [Three.js, LOD](https://threejs.org/docs/pages/LOD.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lod-mesh.js`](../../lod-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`cull-mesh.js`](../../cull-mesh.js) — Shared procedural 3D character / prop mesh generator.

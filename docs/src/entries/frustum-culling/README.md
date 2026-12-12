<div align="center">

# Frustum & Occlusion Culling

**Compare visible object counts.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/frustum-culling/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/frustum-culling/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/l_eRN3RZUNM) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/frustum-culling/">
  <img src="../../../thumbs/frustum-culling.jpg" alt="Frustum &amp; Occlusion Culling" width="760">
</a>

*Lesson #18 · Culling shortens a draw list. Materials also affect GPU cost.*

</div>

## How it works

Rotate the camera and compare counts in the view cone and behind the wall. Ghost meshes reveal rejected objects.

## Algorithm

A view-cone check rejects objects beyond the camera bounds. An additional obstruction test handles the wall.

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

## Simplifications

One wall approximates occlusion. The ghost overlay adds diagnostic geometry.

## Tuned for the demo

Use the 62-degree view cone and compare the wall-test angle.

## Production considerations

Profile GPU time with debug drawing disabled.

## What you learned

Culling shortens a draw list. Materials also affect GPU cost.

## Sources

- [Three.js, Frustum](https://threejs.org/docs/pages/Frustum.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`cull-mesh.js`](../../cull-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`wfc-mesh.js`](../../wfc-mesh.js) — Shared procedural 3D character / prop mesh generator.

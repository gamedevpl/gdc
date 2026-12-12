<div align="center">

# Soft-Body Punch

**Watch deformation in slow motion.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/soft-body-punch/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/soft-body-punch/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/soft-body-punch/">
  <img src="../../../../media/soft-body-punch.gif" alt="Soft-Body Punch" width="760">
</a>

*Lesson #47 · A numerical mesh reveals relative motion between simulated layers.*

</div>

## How it works

Tap the model. Compare a canned animation with a finite-element simulation. Try X-ray and slow motion. This is an illustrative game model. The live CPU mesh has about 19,000 tetrahedra. The optional WebGPU solver uses about 150,000. Use X for X-ray, V for slow motion and T for the rigid reference.

## Algorithm

A tetrahedral mesh integrates deformation under constraints. The CPU path uses XPBD and the optional GPU path uses vertex block descent.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Jab |
| `Right / Shift+Click` | Hook |
| `A / D` | Hooks |
| `W` | Uppercut |
| `T` | Soft |
| `X` | X-Ray |
| `C` | Slice (K/L, GPU only) |
| `F` | Trails (GPU only) |
| `E` | GPU/CPU |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Tissue parameters and mesh resolution are illustrative. No clinical validation is implied.

## Tuned for the demo

The 12 mm CPU mesh and 6 mm GPU mesh use different resolutions. Cross-section and stress trails require the GPU path.

## Production considerations

Check convergence, energy stability and the CPU fallback independently.

## What you learned

A numerical mesh reveals relative motion between simulated layers.

## Sources

- [Macklin, Müller and Chentanez, XPBD](https://matthias-research.github.io/pages/publications/XPBD.pdf)
- Chen et al., *Vertex Block Descent*, ACM Transactions on Graphics, 2024.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`face-data.js`](./face-data.js) — Packed surface skin, skull, jaw, and paint weight buffers.
- [`face-renderer-wgpu.js`](./face-renderer-wgpu.js) — Zero-copy WebGPU renderer with Marching-Tetrahedra anatomical cross-section, peak-stress memory & trails.
- [`face-renderer.js`](./face-renderer.js) — WebGL2 renderer for the CPU soft-body fallback path.
- [`fem-data.js`](./fem-data.js) — Tetrahedral mesh topology & anatomical tissue material tags.
- [`fem-hi.bin.gz`](./fem-hi.bin.gz) — Compressed high-resolution 6 mm tetrahedral mesh data for the WebGPU solver.
- [`fem-wgpu.js`](./fem-wgpu.js) — WebGPU 6 mm (~150k tetrahedra) 8-color Vertex Block Descent GPU compute solver.
- [`fem.js`](./fem.js) — CPU 12 mm (~19k tetrahedra) Neo-Hookean finite-element soft-body solver fallback.

<div align="center">

# Soft-Body Punch

**Box a big man's face on a head that is solved, not animated: a live finite-element mesh of skin, fat, muscle, bone, jaw joint, neck and brain.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/soft-body-punch/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/soft-body-punch/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/soft-body-punch/">
  <img src="../../../../media/soft-body-punch.gif" alt="Soft-Body Punch live WebGPU 150k-tetrahedra finite-element deformation in slow motion" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click the face to jab where you aim, right-click or Shift+click for a hook from that side, W for an uppercut. With WebGPU the head runs at 6 mm (~150,000 live tetrahedra via GPU Vertex Block Descent), falling back to a 12 mm (~19,000 tets) CPU solver elsewhere: Neo-Hookean skin, fat, muscle, brain and CSF fluid; rigid skull and jaw hanging in cartilage, muscle and tooth contact; seven neck vertebrae on discs. Nothing is keyframed — the dent, jowl wave, jaw shift, head swing and brain lag all come out of the solver. Use [C] for a live anatomical cross-section (K/L to sweep), [F] for peak-stress & 3D motion trails, [X] for X-ray, and [T] for a rigid canned-flinch prop.

> **WebGPU + CPU Fallback:** Runs a live 6 mm (~150,000 tetrahedra) GPU Vertex Block Descent solver when WebGPU is available, with an instant 12 mm (~19,000 tets) CPU fallback via `E` or on WebGL2-only browsers.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Jab |
| `Right / Shift+Click` | Hook |
| `A / D` | Hooks |
| `W` | Uppercut |
| `T` | Soft |
| `X` | X-Ray |
| `C` | Slice (K/L) |
| `F` | Trails |
| `E` | GPU/CPU |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`face-data.js`](./face-data.js) — Packed surface skin, skull, jaw, and paint weight buffers.
- [`face-renderer-wgpu.js`](./face-renderer-wgpu.js) — Zero-copy WebGPU renderer with Marching-Tetrahedra anatomical cross-section, peak-stress memory & trails.
- [`face-renderer.js`](./face-renderer.js) — WebGL2 renderer for the CPU soft-body fallback path.
- [`fem-data.js`](./fem-data.js) — Tetrahedral mesh topology & anatomical tissue material tags.
- [`fem-hi.bin.gz`](./fem-hi.bin.gz) — Compressed high-resolution 6 mm tetrahedral mesh data for the WebGPU solver.
- [`fem-wgpu.js`](./fem-wgpu.js) — WebGPU 6 mm (~150k tetrahedra) 8-color Vertex Block Descent GPU compute solver.
- [`fem.js`](./fem.js) — CPU 12 mm (~19k tetrahedra) Neo-Hookean finite-element soft-body solver fallback.

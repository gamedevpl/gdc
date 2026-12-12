<div align="center">

# Chunk Streaming & Hysteresis

**Compare reloads along a boundary.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/chunk-streaming/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/chunk-streaming/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/chunk-streaming/">
  <img src="../../../thumbs/chunk-streaming.jpg" alt="Chunk Streaming &amp; Hysteresis" width="760">
</a>

*Lesson #46 · Two radii reduce repeated loads. A separate queue controls work per tick.*

</div>

## How it works

Run the border test. Compare reloads when the eviction radius changes. Independently adjust the per-tick loading budget. The chart shows page frame intervals.

## Algorithm

Load when a chunk enters the inner ring and evict outside the outer ring. A separate queue can service the closest request first.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Click` | Fly Scout |
| `V` | Border Thrash Test |
| `T` | Toggle separate load and eviction radii |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |
| Queue | Limit admissions to one chunk per update |

## Simplifications

A 9×9 grid models residency in memory without real disk I/O. Frame intervals cover the page. The chart samples requestAnimationFrame intervals before the simulation step is clamped.

## Tuned for the demo

Compare radii of 2.10 and 2.85 chunks with a single threshold. The optional queue admits one load per update.

## Production considerations

Profile storage, decompression and upload separately.

## What you learned

Two radii reduce repeated loads. A separate queue controls work per tick.

## Sources

- [Epic Games, World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine)
- [MDN, requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

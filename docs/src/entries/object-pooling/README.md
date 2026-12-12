<div align="center">

# Object pooling and new allocations

**Compare object creation after startup.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/object-pooling/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/object-pooling/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/object-pooling/">
  <img src="../../../thumbs/object-pooling.jpg" alt="Object pooling and new allocations" width="760">
</a>

*Lesson #27 · The pool reuses objects. Frame intervals cover the page and cannot identify GC.*

</div>

## How it works

Increase the load and switch modes. Count new orb objects after pool setup. The chart measures page frame intervals. It cannot identify garbage collection.

## Algorithm

A free slot receives either a preallocated object or a new object. Expiry returns the former to the pool or drops the latter reference.

## Controls & what to try

| Input | Action |
| --- | --- |
| `T` | Pooled or newly allocated orbs |
| `V` | Bullet Storm 2.2× |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

140 preallocated slots. Only new orb objects after setup are counted. The chart samples requestAnimationFrame intervals before the simulation step is clamped.

## Tuned for the demo

Each mode starts a fresh count with 140 slots. Compare normal and increased emission rates.

## Production considerations

Use an allocation profiler and a frame trace to attribute pauses.

## What you learned

The pool reuses objects. Frame intervals cover the page and cannot identify GC.

## Sources

- [Robert Nystrom, Object Pool](https://gameprogrammingpatterns.com/object-pool.html)
- [MDN, requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`quad-mesh.js`](../../quad-mesh.js) — Shared procedural 3D character / prop mesh generator.

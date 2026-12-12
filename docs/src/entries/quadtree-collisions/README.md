<div align="center">

# Quadtree and pair testing

**Compare the number of pair tests.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/quadtree-collisions/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/quadtree-collisions/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/quadtree-collisions/">
  <img src="../../../thumbs/quadtree-collisions.jpg" alt="Quadtree and pair testing" width="760">
</a>

*Lesson #19 · Spatial subdivision prunes candidate pairs. Building the tree has a cost too.*

</div>

## How it works

Cluster the drones. Watch density affect the number of candidate pairs. The ratio compares test counts.

## Algorithm

A quadtree recursively partitions space and reduces candidate pairs before detailed overlap tests.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click / Hold` | Crowd Vortex |
| `T` | Quadtree / O(n²) |
| `V` | Vortex Pulse |
| `X` | Toggle Grid |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

One arena uses a fixed population. The counter excludes index construction.

## Tuned for the demo

Move the same population of 96 agents between a crowd and a distributed layout.

## Production considerations

Profile rebuilds and dense clusters and verify contacts against brute force.

## What you learned

Spatial subdivision prunes candidate pairs. Building the tree has a cost too.

## Sources

- [Robert Nystrom, Spatial Partition](https://gameprogrammingpatterns.com/spatial-partition.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`quad-mesh.js`](../../quad-mesh.js) — Shared procedural 3D character / prop mesh generator.

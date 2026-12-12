<div align="center">

# NavMesh & Funnel String-Pulling

**Compare lengths through the same portals.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/navmesh-funnel/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/navmesh-funnel/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/navmesh-funnel/">
  <img src="../../../thumbs/navmesh-funnel.jpg" alt="NavMesh &amp; Funnel String-Pulling" width="760">
</a>

*Lesson #40 · The funnel shortens the route inside a selected polygon corridor.*

</div>

## How it works

Click any spot in the stone courtyard (or press [V] to swap corners) to watch NavMesh triangle routing live! With Funnel String-Pulling ON [T], the path pulls taut like a golden thread across green portal edges right around pillars. Toggle [T] OFF to watch naive centroid-to-centroid zig-zagging add 30% wasted distance.

## Algorithm

A polygon path gives a corridor of portals. The funnel tightens its left and right limits and emits turns where an edge crosses the opposite limit.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Set Goal |
| `V` | Swap Corner Route |
| `X` | Toggle NavMesh |
| `T` | Funnel Smooth / Raw Centroids |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A point agent follows a triangulated courtyard path.

## Tuned for the demo

Compare the same corridor against the centroid polyline.

## Production considerations

Account for agent radius and validate narrow portals.

## What you learned

The funnel shortens the route inside a selected polygon corridor.

## Sources

- [Mikko Mononen, Simple Stupid Funnel Algorithm](https://digestingduck.blogspot.com/2010/03/simple-stupid-funnel-algorithm.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

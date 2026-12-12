<div align="center">

# Steering & Obstacle Avoidance

**Watch reactions to obstacles.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/steering-avoidance/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/steering-avoidance/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/steering-avoidance/">
  <img src="../../../thumbs/steering-avoidance.jpg" alt="Steering &amp; Obstacle Avoidance" width="760">
</a>

*Lesson #29 · Local sensors steer around obstacles without planning a complete route.*

</div>

## How it works

Click anywhere in the canyon (or press [V] Flip Beacon) to send 6 hover-skiffs racing across the sandstone pillars! Watch their 3 cyan raycast whiskers flash amber on contact and push them laterally around rocks — toggle [T] to Blind Seek-Only to watch the whole squadron slam head-first into pillars.

## Algorithm

Probe intersections influence the desired velocity. Local adjustments redirect motion around nearby geometry.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Move Beacon |
| `V` | Flip Across Canyon |
| `T` | Whiskers / Blind Seek |
| `X` | Toggle Rays |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Three short probes approximate the vehicle footprint.

## Tuned for the demo

Compare one group of six agents on the pillar course.

## Production considerations

Combine local steering with a global planner for concave obstacles.

## What you learned

Local sensors steer around obstacles without planning a complete route.

## Sources

- [Craig Reynolds, Steering Behaviors for Autonomous Characters](https://www.red3d.com/cwr/steer/)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`skiff-mesh.js`](../../skiff-mesh.js) — Shared procedural 3D character / prop mesh generator.

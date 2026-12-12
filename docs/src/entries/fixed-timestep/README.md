<div align="center">

# Physics steps and collision detection

**At 15 Hz compare point and segment tests.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/fixed-timestep/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/fixed-timestep/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/fixed-timestep/">
  <img src="../../../thumbs/fixed-timestep.jpg" alt="Physics steps and collision detection" width="760">
</a>

*Lesson #33 · A large step can skip a thin wall. A swept test detects crossing between samples.*

</div>

## How it works

Both lanes use identical equations. Compare a fixed step with the emulated frame interval. Change collision sampling or shift the start by 15 cm.

## Algorithm

A 60 Hz accumulator consumes elapsed time in fixed steps. Variable mode advances once per emulated frame. Both use a shared point or segment wall test.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space` | Sync Jump |
| `V` | Cycle 15/30/60/144 FPS |
| `T` | Fixed dt / Raw Frame dt |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |
| `C` | Toggle swept collision on both tracks |
| Start | Shift both launch points by 15 cm |

## Simplifications

A point runner moves right. The display rate is emulated. Both lanes share semi-implicit Euler.

## Tuned for the demo

Try 15 Hz at both launch positions, separated by 15 cm. The test wall is 22 cm wide.

## Production considerations

Bound catch-up work and use shape sweeps for fast moving bodies.

## What you learned

A large step can skip a thin wall. A swept test detects crossing between samples.

## Sources

- [Glenn Fiedler, Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/)
- [Box2D, simulation and continuous collision](https://box2d.org/documentation/md_simulation.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

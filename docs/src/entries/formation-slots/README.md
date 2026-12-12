<div align="center">

# Formation Movement & Squad Slots

**Watch formation width at the gate.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/formation-slots/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/formation-slots/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/formation-slots/">
  <img src="../../../thumbs/formation-slots.jpg" alt="Formation Movement &amp; Squad Slots" width="760">
</a>

*Lesson #41 · Compressing a formation helps groups through a bottleneck.*

</div>

## How it works

Click either side of the fortress gate to march 10 knights across (press [V] to cycle Wedge / Phalanx / Line)! With Formation Slots ON [T], units follow virtual anchor slots that compress cleanly through the narrow stone choke and fan back out. Turn [T] OFF for Single-Point Blob pathing and watch them deadlock.

## Algorithm

The group follows an anchor and moves toward assigned offsets. Clearance constrains formation width.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | March Squad |
| `V` | Cycle Wedge / Phalanx / Line |
| `T` | Formation Slots / Single-Point Blob |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A single gate and preset slot layouts simplify assignment.

## Tuned for the demo

Try three shapes with ten group members and a single gate.

## Production considerations

Test crossing flows and avoid frequent slot swaps.

## What you learned

Compressing a formation helps groups through a bottleneck.

## Sources

- [Craig Reynolds, Steering Behaviors for Autonomous Characters](https://www.red3d.com/cwr/steer/)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

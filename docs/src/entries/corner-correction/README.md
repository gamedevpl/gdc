<div align="center">

# Corner Correction & Ceiling Nudge

**Watch the jump near a corner.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/corner-correction/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/corner-correction/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/corner-correction/">
  <img src="../../../thumbs/corner-correction.jpg" alt="Corner Correction &amp; Ceiling Nudge" width="760">
</a>

*Lesson #31 · A small lateral correction can rescue a near miss at a corner.*

</div>

## How it works

Jump upward through the narrow stone chimney with A/D + Space (or press [V] Corner Graze Test right under the overhang edge)! With Corner Nudge ON [T], twin head probes detect the edge graze and slip you smoothly past the brick lip. Turn [T] OFF for Strict Collision to bonk dead-stop on a 2-pixel corner.

## Algorithm

Overhead probes identify a mostly clear path. A bounded horizontal shift can avoid the corner.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Move |
| `Space` | Jump |
| `V` | Corner Graze Test |
| `T` | Corner Nudge / Strict Bonk |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Two probes and a bounded offset model forgiveness.

## Tuned for the demo

Replay the scripted graze before trying another approach.

## Production considerations

Check the destination volume and avoid crossing thin walls.

## What you learned

A small lateral correction can rescue a near miss at a corner.

## Sources

- [Maddy Thorson, Celeste & TowerFall Physics](https://www.mattmakesgames.com/articles/celeste_and_towerfall_physics/index.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

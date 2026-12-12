<div align="center">

# Influence Maps & Tactical Flanking

**Observe decisions on the influence map.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/influence-maps/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/influence-maps/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/influence-maps/">
  <img src="../../../thumbs/influence-maps.jpg" alt="Influence Maps &amp; Tactical Flanking" width="760">
</a>

*Lesson #37 · Combined tile costs can change group route selection.*

</div>

## How it works

Click or press A/D to aim your turret across the courtyard (watch the 3D floor heatmap update live: red threat cone, green wall cover, gold flanks)! With Influence Maps ON [T], 4 raiders score every tile to hug walls and flank behind you. Turn [T] OFF for naive straight-line charging straight into your fire cone.

## Algorithm

Weighted layers assign costs to locations. Agents select positions using the combined field.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click / A/D` | Aim Turret |
| `V` | Sweep 90° |
| `X` | Toggle Heatmap |
| `T` | Influence AI / Naive Charge |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A few hand-weighted layers encode risk and cover.

## Tuned for the demo

Rotate the field through the same angle and compare the selected paths.

## Production considerations

Normalize layer scales and test changes in terrain.

## What you learned

Combined tile costs can change group route selection.

## Sources

- Ian Millington, *AI for Games*, third edition, CRC Press, 2019.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

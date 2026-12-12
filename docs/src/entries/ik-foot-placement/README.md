<div align="center">

# Inverse Kinematics (IK) Foot Placement

**Freeze a pose and compare foot positions.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/ik-foot-placement/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/ik-foot-placement/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/zf_NC2MWcvc) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/ik-foot-placement/">
  <img src="../../../thumbs/ik-foot-placement.jpg" alt="Inverse Kinematics (IK) Foot Placement" width="760">
</a>

*Lesson #23 · Pelvis adjustment helps both feet reach different steps.*

</div>

## How it works

Climb the temple stairs with A/D or hit [V] Freeze on Steps and flip [T] back and forth! With Foot IK ON, Law-of-Cosines joint angles lock both boots flush onto two different stair heights while dropping the pelvis. Turn IK OFF to see rigid canned animation clip deep into stone and float in mid-air.

## Algorithm

Foot samples provide ankle targets. Pelvis height is adjusted before solving the two leg segments.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D / Click` | Climb Stairs |
| `V` | Freeze Straddling Steps |
| `T` | Foot IK ON/OFF |
| `X` | Raycasts |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A two-link leg follows sampled stair heights.

## Tuned for the demo

Freeze a pose across two different stair heights.

## Production considerations

Clamp joint limits and blend planting with the original animation.

## What you learned

Pelvis adjustment helps both feet reach different steps.

## Sources

- [Unity, Two Bone IK Constraint](https://docs.unity3d.com/Packages/com.unity.animation.rigging@1.2/manual/constraints/TwoBoneIKConstraint.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`ik-mesh.js`](../../ik-mesh.js) — Shared procedural 3D character / prop mesh generator.

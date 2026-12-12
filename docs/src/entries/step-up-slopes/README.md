<div align="center">

# Character Controller: Step-Up & Slopes

**Compare motion over a step and slope.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/step-up-slopes/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/step-up-slopes/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/step-up-slopes/">
  <img src="../../../thumbs/step-up-slopes.jpg" alt="Character Controller: Step-Up &amp; Slopes" width="760">
</a>

*Lesson #30 · Step height and slope limits determine which surfaces are traversable.*

</div>

## How it works

Run across the 3-zone physics gauntlet with A/D (or press [V] for the 58° Cliff Test)! With Smart Controller ON [T], dual knee/shin rays auto-step up the 28cm curb, climb the 26° ramp smoothly, and slide cleanly off the 58° hazard cliff (>45° cap). Turn it OFF [T] to snag dead-stop on a tiny curb and horse-glitch straight up cliffs.

## Algorithm

The controller separates climbing a short step from walking a slope and rejects grades above its limit.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Run Course |
| `V` | 58° Cliff Test |
| `T` | Smart Controller / Naive Capsule |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A fixed obstacle course uses preset angles and step height.

## Tuned for the demo

The course includes a 28 cm step, a 26-degree incline and a 58-degree slope.

## Production considerations

Test seams and moving platforms with the actual collision shape.

## What you learned

Step height and slope limits determine which surfaces are traversable.

## Sources

- [Unity, Character Controller](https://docs.unity3d.com/Manual/class-CharacterController.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

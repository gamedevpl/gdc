<div align="center">

# GOAP — Goal-Oriented Action Planning

**Change the world and inspect the plan.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/goap-planner/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/goap-planner/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/goap-planner/">
  <img src="../../../thumbs/goap-planner.jpg" alt="GOAP — Goal-Oriented Action Planning" width="760">
</a>

*Lesson #36 · When a precondition fails, a planner can find another sequence to the goal.*

</div>

## How it works

Watch the live GOAP plan chain in the top-right HUD ([Get Ammo] → [Take Cover] → [Flank Fire]) — then Click the Ammo Crate or press [V] to blow it up! With GOAP ON [T], the soldier replans in 1 tick ([Grab Grenade] → [Rush Flank]). Switch [T] to Rigid Script to watch hardcoded AI freeze at the rubble.

## Algorithm

A planner searches for a low-cost action sequence with matching preconditions and effects. Removing an available resource invalidates the plan.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click Crate / V` | Destroy or Restore Ammo |
| `T` | GOAP Planner / Rigid Script |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The action graph is small and costs are fixed.

## Tuned for the demo

Change the supply state midway through the example plan.

## Production considerations

Bound search work and invalidate plans when relevant facts change.

## What you learned

When a precondition fails, a planner can find another sequence to the goal.

## Sources

- Jeff Orkin, *Three States and a Plan. The A.I. of F.E.A.R.*, GDC 2006.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

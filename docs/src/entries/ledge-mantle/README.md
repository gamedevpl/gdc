<div align="center">

# Ledge Grab & Auto-Mantle

**Compare reaching a ledge.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/ledge-mantle/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/ledge-mantle/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/ledge-mantle/">
  <img src="../../../thumbs/ledge-mantle.jpg" alt="Ledge Grab &amp; Auto-Mantle" width="760">
</a>

*Lesson #34 · Detecting both a ledge and clearance permits a climb.*

</div>

## How it works

Leap across the stepped temple canyon with A/D + Space (or press [V] Short-Jump Test right into the 30cm-short grab window)! With Auto-Mantle ON [T], dual chest-hit / head-clear probes catch the glowing green grab volume and vault smoothly up. Turn [T] OFF to bump face-first into the stone lip and plummet.

## Algorithm

Lower and upper probes detect a reachable ledge and clear space for the climb.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Run |
| `Space` | Jump |
| `V` | Short-Jump Mantle Test |
| `T` | Auto-Mantle / Strict Capsule |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Two probes sample a small set of platform shapes.

## Tuned for the demo

The short-jump test approaches a ledge from just below it.

## Production considerations

Check destination clearance and moving ledges.

## What you learned

Detecting both a ledge and clearance permits a climb.

## Sources

- [Unity, Character Controller](https://docs.unity3d.com/Manual/class-CharacterController.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

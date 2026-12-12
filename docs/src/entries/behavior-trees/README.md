<div align="center">

# Behavior tree and state machine

**Add an alarm and compare priorities.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/behavior-trees/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/behavior-trees/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/behavior-trees/">
  <img src="../../../thumbs/behavior-trees.jpg" alt="Behavior tree and state machine" width="760">
</a>

*Lesson #26 · The same policy can use a selector or state transitions. Compare graph growth.*

</div>

## How it works

Enable the alarm and compare the transition graph with the selector. Reduce health to 22% in each mode and see what takes priority.

## Algorithm

A selector takes the first eligible action. The flat FSM checks prioritized outgoing guards from its current state. Both use identical observations.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Move Intruder |
| `V` | Damage Guard (22% HP) |
| `T` | Behavior tree / finite state machine |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |
| `X` | Add or remove alarm priority |

## Simplifications

This flat FSM explicitly lists directed transitions. Hierarchical FSMs can share rules.

## Tuned for the demo

Healing starts below 40% and continues to 98%. Alarm adds a fourth state and takes precedence over pursuit.

## Production considerations

Test both decision policies with identical input traces.

## What you learned

The same policy can use a selector or state transitions. Compare graph growth.

## Sources

- [Robert Nystrom, State](https://gameprogrammingpatterns.com/state.html)
- Michele Colledanchise and Petter Ögren, *Behavior Trees in Robotics and AI*, CRC Press, 2018.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`hitbox-mesh.js`](../../hitbox-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`utility-mesh.js`](../../utility-mesh.js) — Shared procedural 3D character / prop mesh generator.

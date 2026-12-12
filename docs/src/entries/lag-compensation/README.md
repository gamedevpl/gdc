<div align="center">

# Lag Compensation & Server Rewind

**Compare positions at different times.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/lag-compensation/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/lag-compensation/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/lag-compensation/">
  <img src="../../../thumbs/lag-compensation.jpg" alt="Lag Compensation &amp; Server Rewind" width="760">
</a>

*Lesson #15 · Lag compensation evaluates a game event against a historical state.*

</div>

## How it works

Aim with Mouse / A-D and fire with Click / Space at the sprinting Solid Runner (what YOUR screen sees) while the translucent cyan ghost shows where the Server knows he ALREADY is +180ms ahead! Hit Behind-Wall Test [V] to see why Lag Comp ON [T] rewinds time for a fair hit — and why OFF [T] misses dead-center shots.

## Algorithm

A history of avatar positions supplies a past snapshot for evaluating an input at its estimated time.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Mouse / A-D` | Aim |
| `Click / Space` | Fire |
| `V` | Behind-Wall Test |
| `T` | Rewind ON/OFF |
| `X` | Ping ms |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A local clock emulates network transit and a short history.

## Tuned for the demo

Cycle the emulated delay and replay the corner case.

## Production considerations

Bound rewind duration and test both participants’ perspectives.

## What you learned

Lag compensation evaluates a game event against a historical state.

## Sources

- [Gabriel Gambetta, Lag Compensation](https://www.gabrielgambetta.com/lag-compensation.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

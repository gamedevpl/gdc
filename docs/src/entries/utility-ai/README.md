<div align="center">

# Utility AI and hysteresis

**Compare decisions with similar needs.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/utility-ai/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/utility-ai/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/utility-ai/">
  <img src="../../../thumbs/utility-ai.jpg" alt="Utility AI and hysteresis" width="760">
</a>

*Lesson #20 · A retention bonus discourages frequent switches near a tie.*

</div>

## How it works

Raise the needs. Toggle the current action bonus without changing the needs. Watch when another score wins.

## Algorithm

Scores for hunger, fatigue and danger compete with resting. A conditional bonus favours continuing the current action.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click / V` | Send Wolf Raid |
| `T` | Enable or disable the action retention bonus |
| `X` | Spike Needs |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Hand-tuned curves use bonuses of 0.18 or 0.14 for the active choice.

## Tuned for the demo

Compare identical needs and toggle the bonus without changing the state.

## Production considerations

Trace scores and check that urgent events can interrupt a choice.

## What you learned

A retention bonus discourages frequent switches near a tie.

## Sources

- Ian Millington, *AI for Games*, third edition, CRC Press, 2019.
- Dave Mark and Kevin Dill, *Improving AI Decision Modeling Through Utility Theory*, GDC 2010.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`utility-mesh.js`](../../utility-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`wfc-mesh.js`](../../wfc-mesh.js) — Shared procedural 3D character / prop mesh generator.

<div align="center">

# Recoil Patterns & Dynamic Spread

**Compare results across arcade variants.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/recoil-patterns/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/recoil-patterns/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/recoil-patterns/">
  <img src="../../../thumbs/recoil-patterns.jpg" alt="Recoil Patterns &amp; Dynamic Spread" width="760">
</a>

*Lesson #35 · A repeating game pattern offers different learning opportunities from randomness.*

</div>

## How it works

Fire 14-round bursts at the illuminated range target with Space / Click (or press [V])! With Learned Spray Pattern ON [T] and Counter-Pull [X], pulling inverse to the deterministic 7-curve stacks 90%+ hits into the bullseye. Toggle [T] to Pure Random RNG Bloom to see bullets scatter uncontrollably even when compensating.

## Algorithm

The arcade model contrasts scripted and randomized input responses. An independent switch enables automated assistance.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space / Click / V` | Fire 14-Round Burst |
| `X` | Counter-Pull |
| `T` | Spray Pattern / Pure RNG |
| `R` | Clear |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A scripted arcade sequence includes optional automated correction.

## Tuned for the demo

The sample sequence has fourteen events.

## Production considerations

Evaluate accessibility options independently with player input.

## What you learned

A repeating game pattern offers different learning opportunities from randomness.

## Sources

- Steve Swink, *Game Feel. A Game Designer’s Guide to Virtual Sensation*, Morgan Kaufmann, 2008.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

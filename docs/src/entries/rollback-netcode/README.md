<div align="center">

# Rollback Netcode (GGPO) vs Delay

**Compare response and correction at the same ping.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/rollback-netcode/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/rollback-netcode/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/rollback-netcode/">
  <img src="../../../thumbs/rollback-netcode.jpg" alt="Rollback Netcode (GGPO) vs Delay" width="760">
</a>

*Lesson #43 · Rollback revises prior state through resimulation.*

</div>

## How it works

Throw strikes with Space / Click (A/D to step, [V] cycles 60 / 120 / 200ms RTT)! With GGPO Rollback ON [T], your attack launches on Frame 0 (0ms input lag!) while delayed remote packets flash a ghost silhouette and rewind cleanly on the frame tape. Switch [T] to Delay-Based to feel sluggish 120ms underwater controls.

## Algorithm

The local game predicts missing input, restores a saved frame on a mismatch and replays the intervening frames.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Step |
| `Space / Click` | Strike |
| `V` | Cycle Ping |
| `T` | GGPO Rollback / Delay-Based |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Two local participants use emulated input delays.

## Tuned for the demo

Cycle the simulated ping between 60, 120 and 200 ms.

## Production considerations

Keep gameplay deterministic and avoid replaying side effects twice.

## What you learned

Rollback revises prior state through resimulation.

## Sources

- [GGPO, Rollback Networking SDK](https://github.com/pond3r/ggpo)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

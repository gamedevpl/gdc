<div align="center">

# Client-Side Prediction & Reconciliation

**Compare client and server motion.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/client-prediction/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/client-prediction/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/client-prediction/">
  <img src="../../../thumbs/client-prediction.jpg" alt="Client-Side Prediction &amp; Reconciliation" width="760">
</a>

*Lesson #24 · Prediction displays movement before server acknowledgement.*

</div>

## How it works

Steer the hover-skiff with WASD (or watch auto-slalom) while the cyan Server Ghost trails -200ms behind along your buffered input trail! Press [V] Inject Desync to watch Reconciliation snap and replay every unacked input. Switch [T] to Server-Wait OFF to feel unbearable 200ms input lag.

## Algorithm

A local input history predicts motion. On correction, an authoritative state is installed and outstanding inputs replayed.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Steer |
| `V` | Inject Desync (Reconcile!) |
| `T` | Prediction / Server-Wait |
| `X` | Cycle Ping ms |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The local simulation emulates packet delay and corrected state.

## Tuned for the demo

Trigger the same desynchronization at different emulated ping settings.

## Production considerations

Replay unacknowledged inputs and track correction magnitude.

## What you learned

Prediction displays movement before server acknowledgement.

## Sources

- [Gabriel Gambetta, Client-Side Prediction and Server Reconciliation](https://www.gabrielgambetta.com/client-side-prediction-server-reconciliation.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`skiff-mesh.js`](../../skiff-mesh.js) — Shared procedural 3D character / prop mesh generator.

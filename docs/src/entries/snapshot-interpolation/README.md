<div align="center">

# Snapshot Interpolation & Jitter Buffer

**Watch smoothness during packet loss.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/snapshot-interpolation/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/snapshot-interpolation/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/snapshot-interpolation/">
  <img src="../../../thumbs/snapshot-interpolation.jpg" alt="Snapshot Interpolation &amp; Jitter Buffer" width="760">
</a>

*Lesson #44 · Buffering smooths irregular updates at the cost of presentation delay.*

</div>

## How it works

Watch 20 Hz server packet orbs arrive over a noisy connection (hit [V] for a 5-second Jitter Storm with packet drops!). With the 100ms Interpolation Buffer ON [T], the client smoothly blends buffered snapshots A → B at 60 FPS. Turn [T] OFF for Raw Packet Snapping and watch the target freeze and violently teleport.

## Algorithm

Snapshots bracket a delayed presentation timestamp. Interpolation blends their positions using elapsed time.

## Controls & what to try

| Input | Action |
| --- | --- |
| `T` | 100ms Interp Buffer / Raw Packet Snap |
| `V` | Jitter Storm |
| `X` | Toggle Packet Orbs |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A local timeline emulates 20 Hz snapshots and jitter.

## Tuned for the demo

The nominal buffer is 100 ms. Introduce jitter using the storm control.

## Production considerations

Tune the buffer to observed jitter and plan for underruns.

## What you learned

Buffering smooths irregular updates at the cost of presentation delay.

## Sources

- [Glenn Fiedler, Snapshot Interpolation](https://gafferongames.com/post/snapshot_interpolation/)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

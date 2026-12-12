<div align="center">

# Variable Jump & Apex Hang-Time

**Compare short and long jumps.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/variable-jump/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/variable-jump/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/variable-jump/">
  <img src="../../../thumbs/variable-jump.jpg" alt="Variable Jump &amp; Apex Hang-Time" width="760">
</a>

*Lesson #32 · Hold duration and phase-dependent gravity shape the arc.*

</div>

## How it works

Tap Space for a crisp short hop under the low spikes, or hold Space for a high vault across the gap (press [V] to toggle Short/Full auto-demo)! With Mario/Celeste Curve ON [T], watch the 3D trail shift cyan (rise) → gold (0.45× Apex Hang-Time) → coral (1.9× Snappy Fall). Turn [T] OFF for floaty symmetric moon-gravity.

## Algorithm

Early release alters upward motion. The apex and descent use different gravity multipliers.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Run |
| `Tap/Hold Space` | Short/Full Jump |
| `V` | Compare Hop/Vault |
| `T` | Smart Curve / Symmetric |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The preset combines early release and variable gravity.

## Tuned for the demo

Compare short and full inputs with the same launch point.

## Production considerations

Tune rise time, apex and fall separately across input devices.

## What you learned

Hold duration and phase-dependent gravity shape the arc.

## Sources

- [Maddy Thorson, Celeste & TowerFall Physics](https://www.mattmakesgames.com/articles/celeste_and_towerfall_physics/index.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

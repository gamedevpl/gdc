<div align="center">

# Camera Deadzone & Look-Ahead

**Watch the background during reversals.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/camera-deadzone/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/camera-deadzone/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/camera-deadzone/">
  <img src="../../../thumbs/camera-deadzone.jpg" alt="Camera Deadzone &amp; Look-Ahead" width="760">
</a>

*Lesson #07 · A dead zone filters small motions and look-ahead reveals the route.*

</div>

## How it works

Run with A/D, Jump with Space, and Dash with Shift across the canyon temple gauntlet. Compare Smart Cam (Deadzone box + Look-Ahead tether) vs Rigid Locked (0 deadzone — press Wiggle Test V to feel the jitter!).

## Algorithm

The camera follows only displacement beyond a tracking box and offsets its target in the direction of motion.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Run |
| `Space / Click` | Jump |
| `Shift` | Sand Dash |
| `T` | Smart/Rigid |
| `L` | Look-Ahead |
| `X` | Overlay |
| `V` | Wiggle |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

One side view and preset tracking bounds.

## Tuned for the demo

Use the wiggle test at a fixed camera scale before changing look-ahead.

## Production considerations

Test rapid reversals, edges and ultrawide displays.

## What you learned

A dead zone filters small motions and look-ahead reveals the route.

## Sources

- [Unity Cinemachine, Framing Transposer](https://docs.unity3d.com/Packages/com.unity.cinemachine@2.9/manual/CinemachineBodyFramingTransposer.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`canyon-renderer.js`](./canyon-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

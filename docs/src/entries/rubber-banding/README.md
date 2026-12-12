<div align="center">

# Rubber Banding

**Watch the gap between cars.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/rubber-banding/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/rubber-banding/?lang=pl) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7712763365185047841) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/rubber-banding/">
  <img src="../../../thumbs/rubber-banding.jpg" alt="Rubber Banding" width="760">
</a>

*Lesson #03 · Pace adjustments based on the gap change the chance of catching up.*

</div>

## How it works

Drive the 3D Figure-8 overpass circuit with WASD / Arrows and Space for Nitro (C toggles Follow vs Overview). Stay on the dark tarmac — grinding barriers slows you down, and cars collide cleanly on the same bridge level.

## Algorithm

The race controller adjusts opponent pace using relative progress along a closed track.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Arrows` | Drive |
| `Space` | Nitro |
| `C` | Follow/Figure-8 Cam |
| `X` | Spinout |
| `M/B` | Audio |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` | Pause / resume |

## Simplifications

One circuit and a small set of rivals.

## Tuned for the demo

Use the figure-eight layout and the same slowdown event to compare gaps.

## Production considerations

Check lap times across player skill levels and cap adjustments.

## What you learned

Pace adjustments based on the gap change the chance of catching up.

## Sources

- Ian Millington, *AI for Games*, third edition, CRC Press, 2019.
- Robin Hunicke, *The Case for Dynamic Difficulty Adjustment in Games*, ACE 2005.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`track-renderer.js`](./track-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.
- [`track-sim.js`](./track-sim.js) — Figure-8 race physics, spline track layout, and rival rubber-banding simulation.

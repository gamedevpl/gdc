<div align="center">

# Coyote Time & Buffering

**Test a jump just past the edge.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/coyote-time/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/coyote-time/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/RsNwNSZVkN4) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/coyote-time/">
  <img src="../../../thumbs/coyote-time.jpg" alt="Coyote Time &amp; Buffering" width="760">
</a>

*Lesson #04 · Coyote time tolerates late input. A buffer remembers early input.*

</div>

## How it works

Run across 6 floating islands with A/D (or Arrows) and jump with Space (hold for higher jumps). Switch between Forgiving (115 ms Coyote Ledge + 125 ms Jump Buffer) and Strict (0 ms) while watching the live millisecond timing bar.

## Algorithm

A grace timer starts at the edge and an input buffer records a jump request before landing.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D or Arrows` | Run |
| `Space / W / Click` | Jump |
| `T` | Strict/Fair |
| `C` | Cam |
| `M/B` | Audio |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` | Pause / resume |

## Simplifications

The forgiving preset couples a 115 ms grace period with a 125 ms buffer.

## Tuned for the demo

Compare the bundled grace periods against zero tolerance.

## Production considerations

Tune the two windows separately across frame rates.

## What you learned

Coyote time tolerates late input. A buffer remembers early input.

## Sources

- [Maddy Thorson, Celeste & TowerFall Physics](https://www.mattmakesgames.com/articles/celeste_and_towerfall_physics/index.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`platform-renderer.js`](./platform-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

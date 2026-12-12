<div align="center">

# AI Director (L4D Pacing)

**Track intensity and rest periods.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/ai-director/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/ai-director/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/67Ys3lmQm24) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/ai-director/">
  <img src="../../../thumbs/ai-director.jpg" alt="AI Director (L4D Pacing)" width="760">
</a>

*Lesson #12 · Feedback can space out intense events over time.*

</div>

## How it works

Kite across the stormy helipad with WASD and fire your shotgun with Space / Click (or watch auto-survival!). Watch the live L4D Intensity Curve: when stress peaks, the AI Director cuts spawns to 0 (Relax) and drops Medkits — turn it OFF [T] for relentless unfair spawns.

## Algorithm

An intensity score drives a phase controller that alternates pressure and recovery.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Kite |
| `Space / Click` | Shotgun |
| `T` | AI Director / Constant Spawn |
| `V` | Trigger Peak Wave |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A scalar proxy represents player stress.

## Tuned for the demo

The peak-wave control applies a repeatable disturbance to the current phase.

## Production considerations

Validate pacing against playtests and support varied party sizes.

## What you learned

Feedback can space out intense events over time.

## Sources

- [Michael Booth, The AI Systems of Left 4 Dead](https://cdn.akamai.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`rooftop-renderer.js`](./rooftop-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

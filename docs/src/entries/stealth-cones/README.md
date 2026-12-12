<div align="center">

# Stealth Vision Cones (? → !)

**Watch suspicion build.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/stealth-cones/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/stealth-cones/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/stealth-cones/">
  <img src="../../../thumbs/stealth-cones.jpg" alt="Stealth Vision Cones (? → !)" width="760">
</a>

*Lesson #08 · Reaction time and field of view jointly determine detection.*

</div>

## How it works

Sneak around marble pillars with WASD + Shift (Crouch = silent & 2.2× slower spotting), steal all 3 Emerald Relics, and toss Brass Coins (E / Space / Click) to lure guards. Compare Game Stealth (65° + ? → !) vs Realistic Human Vision (140° · 0 ms instant spot — press Peek Test V!).

## Algorithm

Range and angular checks filter candidates. Sight and suspicion timers handle delayed reactions.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Shift` | Crouch (Silent) |
| `E / Space / Click` | Toss Coin |
| `T` | 65°/140° |
| `V` | Peek Test |
| `X` | X-Ray |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Vision presets and a crouch multiplier approximate perception.

## Tuned for the demo

Compare the preset cone and crouch rates on the same route between pillars.

## Production considerations

Expose suspicion to players and test partial cover.

## What you learned

Reaction time and field of view jointly determine detection.

## Sources

- Ian Millington, *AI for Games*, third edition, CRC Press, 2019.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`museum-renderer.js`](./museum-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

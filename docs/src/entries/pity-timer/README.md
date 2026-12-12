<div align="center">

# Pity Timer & Pseudo-Random Drops

**Compare dry streaks.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/pity-timer/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/pity-timer/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/pity-timer/">
  <img src="../../../thumbs/pity-timer.jpg" alt="Pity Timer &amp; Pseudo-Random Drops" width="760">
</a>

*Lesson #14 · A cap limits dry streaks. Changing probabilities also changes the mean.*

</div>

## How it works

Both chests share random draws. Compare reward frequency and dry streaks across caps. The right side averages about 14.1% with cap 12.

## Algorithm

The probability of a reward increases with the dry count. At the cap it reaches one. The long-run rate is one divided by the expected waiting time.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space / Click` | Open Both |
| `V` | Race 50× |
| `T` | Cycle Pity Cap (12 / 8 / 16) |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The base side uses 10%. The increasing hazard curve has its own mean for each cap.

## Tuned for the demo

Compare caps 8, 12 and 16. The 12-attempt curve averages about 14.1% versus the 10% baseline.

## Production considerations

Compute expected waiting time and disclose the complete distribution.

## What you learned

A cap limits dry streaks. Changing probabilities also changes the mean.

## Sources

- Sheldon Ross, *A First Course in Probability*, chapters on discrete random variables and expectation.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`vault-renderer.js`](./vault-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

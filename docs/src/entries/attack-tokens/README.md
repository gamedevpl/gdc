<div align="center">

# Attack Tokens

**Watch how many opponents act together.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/attack-tokens/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/attack-tokens/?lang=pl) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7712387575897476385) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/attack-tokens/">
  <img src="../../../thumbs/attack-tokens.jpg" alt="Attack Tokens" width="760">
</a>

*Lesson #02 · Tokens limit how many group members can act concurrently.*

</div>

## How it works

Move with WASD, press Space or Left-Click for a 3-hit combo, hold Right-Click / E when you see '! PARRY NOW !' for a Perfect Parry, and Shift to Dodge Roll. Try 1 Token vs Tokens OFF.

## Algorithm

A group coordinator grants permission to start actions until the shared token budget is exhausted.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Space / Click` | 3-Hit Combo |
| `Right-Click / E` | Block & Parry |
| `Shift` | Dodge |
| `M/B` | Audio |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` | Pause / resume |

## Simplifications

A single shared pool with zero meaning unlimited.

## Tuned for the demo

Try the unlimited, one-token and two-token presets with the same group.

## Production considerations

Define a fair waiting order and return tokens on cancellation.

## What you learned

Tokens limit how many group members can act concurrently.

## Sources

- [Robert Nystrom, Game Programming Patterns](https://gameprogrammingpatterns.com/contents.html)
- Michael Dawe et al., *Behavior Selection Algorithms*, Game AI Pro, chapter 4.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`arena-renderer.js`](./arena-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

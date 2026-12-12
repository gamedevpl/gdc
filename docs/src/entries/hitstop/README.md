<div align="center">

# Hitstop & Game Juice

**Compare the impact pause and flash.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/hitstop/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/hitstop/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/WS8PTV8YxUg) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7713227660360535329) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/hitstop/">
  <img src="../../../thumbs/hitstop.jpg" alt="Hitstop &amp; Game Juice" width="760">
</a>

*Lesson #05 · A brief pause highlights contact. A flash is a separate cue.*

</div>

## How it works

Stride around the forge with WASD and swing your Runed Warhammer with Space or Click (3rd hit = Overhead Anvil Crush!). Toggle Full Juice vs Raw (0 ms), cycle Hitstop (0 / 60 / 115 ms), and watch the live 60 FPS Frame Strip freeze in gold.

## Algorithm

The game temporarily holds action progress on impact while visual feedback remains separately configurable.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Space / Click` | 3-Hit Hammer Combo |
| `Shift` | Dash Slam |
| `T` | Juice |
| `H` | Hitstop ms |
| `K` | Flash/Kick |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The pause uses a few fixed durations.

## Tuned for the demo

Compare 0, 60 and 115 ms holds and switch the flash independently.

## Production considerations

Keep input buffering and interface updates responsive during pauses.

## What you learned

A brief pause highlights contact. A flash is a separate cue.

## Sources

- Steve Swink, *Game Feel. A Game Designer’s Guide to Virtual Sensation*, Morgan Kaufmann, 2008.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`forge-renderer.js`](./forge-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

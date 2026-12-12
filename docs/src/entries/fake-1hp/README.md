<div align="center">

# Fake 1 HP & Death's Door

**Compare the bar with actual HP.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/fake-1hp/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/fake-1hp/?lang=pl) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7713169501717531937) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/fake-1hp/">
  <img src="../../../thumbs/fake-1hp.jpg" alt="Fake 1 HP &amp; Death's Door" width="760">
</a>

*Lesson #06 · A nonlinear bar changes perceived risk. A last-point reprieve changes survival.*

</div>

## How it works

Weave through drone lasers with WASD + Shift Dash and shoot back with Space / Click. Watch the X-Ray HUD: the bottom 20% of your red bar secretly holds 50% of your REAL HP, lethal hits clamp to 1 HP, and enemy cones flare to ±27°!

## Algorithm

A piecewise health mapping and a survival condition adjust the displayed and simulated health separately.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Space / Click` | Shoot |
| `Shift` | Dash |
| `T` | Fake 1 HP / Honest |
| `X` | X-Ray |
| `H` | Big Hit |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The preset bundles display mapping, a reprieve and altered opponent behaviour.

## Tuned for the demo

Inspect the lowest fifth of the display alongside the underlying value.

## Production considerations

Test the display and assistance independently with players.

## What you learned

A nonlinear bar changes perceived risk. A last-point reprieve changes survival.

## Sources

- Steve Swink, *Game Feel. A Game Designer’s Guide to Virtual Sensation*, Morgan Kaufmann, 2008.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`cyber-renderer.js`](./cyber-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

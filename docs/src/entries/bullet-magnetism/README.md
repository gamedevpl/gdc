<div align="center">

# Bullet Magnetism & Aim Assist

**Compare the demo counters.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/bullet-magnetism/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/bullet-magnetism/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/bullet-magnetism/">
  <img src="../../../thumbs/bullet-magnetism.jpg" alt="Bullet Magnetism &amp; Aim Assist" width="760">
</a>

*Lesson #11 · Game assistance changes the outcome of the same player input.*

</div>

## How it works

Watch the auto-demo fire deliberate +5.2° off-target shots (or aim with Mouse / A-D and fire with Click / Space)! With Magnetism ON [T] the plasma arc visibly curves into a headshot — toggle Raw 0° [T] or press Near-Miss Test [V] to watch identical shots whiz past.

## Algorithm

A bounded game assistance rule modifies the outcome of an input within a tolerance window.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Mouse / A-D` | Aim |
| `Click / Space` | Fire |
| `V` | Near-Miss (+5.2°) Test |
| `T` | Magnetism / Raw 0° |
| `X` | Cones |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A preset arcade scene uses a scripted input offset.

## Tuned for the demo

Use the same automatic trial with assistance enabled and disabled.

## Production considerations

Offer adjustable assistance and test different input devices.

## What you learned

Game assistance changes the outcome of the same player input.

## Sources

- Steve Swink, *Game Feel. A Game Designer’s Guide to Virtual Sensation*, Morgan Kaufmann, 2008.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`range-renderer.js`](./range-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

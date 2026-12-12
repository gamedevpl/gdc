<div align="center">

# First-Shot Miss & Off-Screen AI

**Compare offscreen character behaviour.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/offscreen-courtesy/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/offscreen-courtesy/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/offscreen-courtesy/">
  <img src="../../../thumbs/offscreen-courtesy.jpg" alt="First-Shot Miss &amp; Off-Screen AI" width="760">
</a>

*Lesson #38 · Offscreen rules can give the player extra reaction time.*

</div>

## How it works

Rotate your 72° camera FOV cone with A/D or Click (press [V] for an Ambush Volley)! With Fair Courtesy ON [T], enemies outside your view hold fire with amber warning barks, and every gunner's first shot whizzes wide as a bright tracer so you can react. Switch [T] to Realistic Aim to get insta-deleted from off-screen.

## Algorithm

View membership and a warning state gate whether an offscreen game actor can act.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D / Click` | Aim Camera FOV |
| `V` | Ambush Volley |
| `T` | Fair Courtesy / Realistic Aim |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The assistance preset bundles visibility and warning cues.

## Tuned for the demo

The scene uses a 72-degree view and a repeatable encounter.

## Production considerations

Test each cue separately across camera layouts.

## What you learned

Offscreen rules can give the player extra reaction time.

## Sources

- Steve Swink, *Game Feel. A Game Designer’s Guide to Virtual Sensation*, Morgan Kaufmann, 2008.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

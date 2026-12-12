<div align="center">

# Fog of War & RTS Vision

**Compare visibility and map memory.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/fog-of-war/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/fog-of-war/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/fog-of-war/">
  <img src="../../../thumbs/fog-of-war.jpg" alt="Fog of War &amp; RTS Vision" width="760">
</a>

*Lesson #28 · Explored terrain can be outside the current field of view.*

</div>

## How it works

Move your Hover-Scout with WASD or Click anywhere to clear the pitch-black Fog of War around stone mountain ridges! Explored tiles drop into cool-slate Shroud (remembering outposts while hiding live enemy raiders). Press [V] for an Orbital Radar Ping, or [T] for Map-Hack to expose all 5 hidden ambushers.

## Algorithm

A current visibility mask updates a persistent exploration mask. Hidden units and explored terrain use separate display rules.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Click` | Move Scout |
| `V` | Radar Scan Ping |
| `T` | Fog of War / Map-Hack |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

One scout explores a tile grid with a local visibility mask.

## Tuned for the demo

Use the scout radius and temporary radar reveal on the same ridge.

## Production considerations

Store exploration per team and define what a reveal may update.

## What you learned

Explored terrain can be outside the current field of view.

## Sources

- Jice, *Comparative study of field of view algorithms for 2D grid based worlds*, 2009.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`skiff-mesh.js`](../../skiff-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`quad-mesh.js`](../../quad-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`cull-mesh.js`](../../cull-mesh.js) — Shared procedural 3D character / prop mesh generator.

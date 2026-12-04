<div align="center">

# First-Shot Miss & Off-Screen AI

**Why BioShock and Doom enemies deliberately miss their first warning shot and wait politely when standing behind your camera.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/offscreen-courtesy/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/offscreen-courtesy/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/offscreen-courtesy/">
  <img src="../../../thumbs/offscreen-courtesy.jpg" alt="First-Shot Miss & Off-Screen AI — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Rotate your 72° camera FOV cone with A/D or Click (press [V] for an Ambush Volley)! With Fair Courtesy ON [T], enemies outside your view hold fire with amber warning barks, and every gunner's first shot whizzes wide as a bright tracer so you can react. Switch [T] to Realistic Aim to get insta-deleted from off-screen.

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

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

<div align="center">

# Utility AI (Sims / NPC Needs)

**How NPCs balance Hunger, Sleep & Wolf Danger smoothly using Utility Curves + Hysteresis instead of thrashing in if/else loops.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/utility-ai/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/utility-ai/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/utility-ai/">
  <img src="../../../thumbs/utility-ai.jpg" alt="Utility AI (Sims / NPC Needs) — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Watch the woodland camper weigh live 0–1 utility bars for Food, Sleep & Flee, committing cleanly until each need is satisfied — Click anywhere or press [V] to unleash the Timber Wolf! Toggle [T] to Naive if/else (zero hysteresis) to watch the camper hilariously thrash back-and-forth mid-camp when Hunger and Fatigue tie.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click / V` | Send Wolf Raid |
| `T` | Utility AI / Naive if-else |
| `X` | Spike Needs |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`utility-mesh.js`](../../utility-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`wfc-mesh.js`](../../wfc-mesh.js) — Shared procedural 3D character / prop mesh generator.

<div align="center">

# Influence Maps & Tactical Flanking

**How enemy squads read a live 3D threat-and-cover heatmap to hug stone walls and pinch you from the flanks instead of running into bullets.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/influence-maps/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/influence-maps/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/influence-maps/">
  <img src="../../../thumbs/influence-maps.jpg" alt="Influence Maps & Tactical Flanking — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click or press A/D to aim your turret across the courtyard (watch the 3D floor heatmap update live: red threat cone, green wall cover, gold flanks)! With Influence Maps ON [T], 4 raiders score every tile to hug walls and flank behind you. Turn [T] OFF for naive straight-line charging straight into your fire cone.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click / A/D` | Aim Turret |
| `V` | Sweep 90° |
| `X` | Toggle Heatmap |
| `T` | Influence AI / Naive Charge |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

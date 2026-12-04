<div align="center">

# NavMesh & Funnel String-Pulling

**Why 3D game characters glide tight around pillar corners instead of zig-zagging clumsily from triangle center to triangle center.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/navmesh-funnel/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/navmesh-funnel/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/navmesh-funnel/">
  <img src="../../../thumbs/navmesh-funnel.jpg" alt="NavMesh & Funnel String-Pulling — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click any spot in the stone courtyard (or press [V] to swap corners) to watch NavMesh triangle routing live! With Funnel String-Pulling ON [T], the path pulls taut like a golden thread across green portal edges right around pillars. Toggle [T] OFF to watch naive centroid-to-centroid zig-zagging add 30% wasted distance.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Set Goal |
| `V` | Swap Corner Route |
| `X` | Toggle NavMesh |
| `T` | Funnel Smooth / Raw Centroids |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

<div align="center">

# Formation Movement & Squad Slots

**How RTS squads hold Wedge/Phalanx formations, squeeze cleanly through narrow castle gates, and fan back out instead of jamming.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/formation-slots/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/formation-slots/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/formation-slots/">
  <img src="../../../thumbs/formation-slots.jpg" alt="Formation Movement & Squad Slots — playable 3D WebGL2 mini-game" width="760">
</a>

*Pathfinding & Crowds · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click either side of the fortress gate to march 10 knights across (press [V] to cycle Wedge / Phalanx / Line)! With Formation Slots ON [T], units follow virtual anchor slots that compress cleanly through the narrow stone choke and fan back out. Turn [T] OFF for Single-Point Blob pathing and watch them deadlock.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | March Squad |
| `V` | Cycle Wedge / Phalanx / Line |
| `T` | Formation Slots / Single-Point Blob |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

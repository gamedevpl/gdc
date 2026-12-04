<div align="center">

# Structural Support & Collapse Graph

**How building games compute structural stability from grounded foundations via BFS so knocking out one pillar collapses the roof.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/structural-collapse/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/structural-collapse/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/structural-collapse/">
  <img src="../../../thumbs/structural-collapse.jpg" alt="Structural Support & Collapse Graph — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Click any stone block on the watchtower bridge (or press [V] Smash Pillar) to test structural integrity! With Support Graph ON [T], a live BFS from grounded foundations recolors load hops (cyan → gold → red) and detaches unsupported wings cleanly. Toggle [T] OFF to see absurd floating Minecraft blocks hanging in mid-air.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Smash Block |
| `V` | Knock Load-Bearing Pillar |
| `T` | Support Graph / Floating Blocks |
| `R` | Rebuild |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.

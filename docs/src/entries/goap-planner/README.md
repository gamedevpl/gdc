<div align="center">

# GOAP — Goal-Oriented Action Planning

**How F.E.A.R. soldiers dynamically chain actions together — and instantly invent a backup plan when you blow up their ammo crate.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/goap-planner/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/goap-planner/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/goap-planner/">
  <img src="../../../thumbs/goap-planner.jpg" alt="GOAP — Goal-Oriented Action Planning — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Watch the live GOAP plan chain in the top-right HUD ([Get Ammo] → [Take Cover] → [Flank Fire]) — then Click the Ammo Crate or press [V] to blow it up! With GOAP ON [T], the soldier replans in 1 tick ([Grab Grenade] → [Rush Flank]). Switch [T] to Rigid Script to watch hardcoded AI freeze at the rubble.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click Crate / V` | Destroy or Restore Ammo |
| `T` | GOAP Planner / Rigid Script |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

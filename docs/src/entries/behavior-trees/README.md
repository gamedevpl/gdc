<div align="center">

# Behavior Trees vs Spaghetti FSM

**Why modern game AI uses clean priority Selector trees that interrupt & recover gracefully instead of fragile state-machine spaghetti.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/behavior-trees/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/behavior-trees/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/behavior-trees/">
  <img src="../../../thumbs/behavior-trees.jpg" alt="Behavior Trees vs Spaghetti FSM — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Watch the live Behavior Tree graph in the top-right HUD light up in sync with the 3D Vault Guard (Root Selector → 1. Heal → 2. Chase → 3. Patrol)! Click to move the Intruder or press [V] to drop the Guard to 22% HP — Branch #1 cleanly preempts Chase, heals up, and resumes. Switch [T] to Broken FSM to trigger a missing-edge deadlock!

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Move Intruder |
| `V` | Damage Guard (22% HP) |
| `T` | Behavior Tree / Broken FSM |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`hitbox-mesh.js`](../../hitbox-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`utility-mesh.js`](../../utility-mesh.js) — Shared procedural 3D character / prop mesh generator.

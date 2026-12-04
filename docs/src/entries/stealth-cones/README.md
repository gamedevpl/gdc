<div align="center">

# Stealth Vision Cones (? → !)

**Why stealth guards are blind on purpose: 65° raycasted cones, ? → ! meters & distraction coins.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/stealth-cones/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/stealth-cones/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/stealth-cones/">
  <img src="../../../thumbs/stealth-cones.jpg" alt="Stealth Vision Cones (? → !) — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Sneak around marble pillars with WASD + Shift (Crouch = silent & 2.2× slower spotting), steal all 3 Emerald Relics, and toss Brass Coins (E / Space / Click) to lure guards. Compare Game Stealth (65° + ? → !) vs Realistic Human Vision (140° · 0 ms instant spot — press Peek Test V!).

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Shift` | Crouch (Silent) |
| `E / Space / Click` | Toss Coin |
| `T` | 65°/140° |
| `V` | Peek Test |
| `X` | X-Ray |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`museum-renderer.js`](./museum-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

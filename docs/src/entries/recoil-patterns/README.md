<div align="center">

# Recoil Patterns & Dynamic Spread

**Why competitive shooters use learnable spray patterns players can counter-pull instead of pure random bullet bloom.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/recoil-patterns/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/recoil-patterns/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/recoil-patterns/">
  <img src="../../../thumbs/recoil-patterns.jpg" alt="Recoil Patterns & Dynamic Spread — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Fire 14-round bursts at the illuminated range target with Space / Click (or press [V])! With Learned Spray Pattern ON [T] and Counter-Pull [X], pulling inverse to the deterministic 7-curve stacks 90%+ hits into the bullseye. Toggle [T] to Pure Random RNG Bloom to see bullets scatter uncontrollably even when compensating.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space / Click / V` | Fire 14-Round Burst |
| `X` | Counter-Pull |
| `T` | Spray Pattern / Pure RNG |
| `R` | Clear |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

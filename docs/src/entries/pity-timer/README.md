<div align="center">

# Pity Timer & Pseudo-Random Drops

**Why '10% drop rate' in RPGs & Dota secretly climbs on every miss so you never suffer a 30-pull dry streak.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/pity-timer/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/pity-timer/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/pity-timer/">
  <img src="../../../thumbs/pity-timer.jpg" alt="Pity Timer & Pseudo-Random Drops — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Watch BOTH royal chests roll side-by-side off the exact same RNG stream! Left (True 10% RNG) stacks a towering crimson dry-streak tower (20+ misses), while Right (Hidden Pity + PRD) fills its golden charge ring and guarantees a Legendary by pull #12. Click / Space to Open Both, or [V] for a 50× Race!

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space / Click` | Open Both |
| `V` | Race 50× |
| `T` | Cycle Pity Cap (12 / 8 / 16) |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`vault-renderer.js`](./vault-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

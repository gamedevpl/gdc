<div align="center">

# Attack Tokens

**Fight 5 skeletons with 3-hit combos, parries & dodge rolls: fair with 1 token, chaos with OFF.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/attack-tokens/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/attack-tokens/?lang=pl) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7712387575897476385) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/attack-tokens/">
  <img src="../../../thumbs/attack-tokens.jpg" alt="Attack Tokens — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Move with WASD, press Space or Left-Click for a 3-hit combo, hold Right-Click / E when you see '! PARRY NOW !' for a Perfect Parry, and Shift to Dodge Roll. Try 1 Token vs Tokens OFF.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Space / Click` | 3-Hit Combo |
| `Right-Click / E` | Block & Parry |
| `Shift` | Dodge |
| `M/B` | Audio |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` | Pause / resume |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`arena-renderer.js`](./arena-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

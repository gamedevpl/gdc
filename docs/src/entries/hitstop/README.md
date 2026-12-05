<div align="center">

# Hitstop & Game Juice

**Smash stone golems with a giant warhammer and feel why a 60 ms freeze makes hits 10× heavier.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/hitstop/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/hitstop/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/WS8PTV8YxUg) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7713227660360535329) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/hitstop/">
  <img src="../../../thumbs/hitstop.jpg" alt="Hitstop & Game Juice — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Stride around the forge with WASD and swing your Runed Warhammer with Space or Click (3rd hit = Overhead Anvil Crush!). Toggle Full Juice vs Raw (0 ms), cycle Hitstop (0 / 60 / 115 ms), and watch the live 60 FPS Frame Strip freeze in gold.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Space / Click` | 3-Hit Hammer Combo |
| `Shift` | Dash Slam |
| `T` | Juice |
| `H` | Hitstop ms |
| `K` | Flash/Kick |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`forge-renderer.js`](./forge-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

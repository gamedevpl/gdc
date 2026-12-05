<div align="center">

# Rubber Banding

**Drive the GP circuit in Follow-Cam and feel AI speed stretch like a rubber band.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/rubber-banding/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/rubber-banding/?lang=pl) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7712763365185047841) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/rubber-banding/">
  <img src="../../../thumbs/rubber-banding.jpg" alt="Rubber Banding — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Drive the 3D Figure-8 overpass circuit with WASD / Arrows and Space for Nitro (C toggles Follow vs Overview). Stay on the dark tarmac — grinding barriers slows you down, and cars collide cleanly on the same bridge level.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Arrows` | Drive |
| `Space` | Nitro |
| `C` | Follow/Figure-8 Cam |
| `X` | Spinout |
| `M/B` | Audio |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` | Pause / resume |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`track-renderer.js`](./track-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.
- [`track-sim.js`](./track-sim.js) — Figure-8 race physics, spline track layout, and rival rubber-banding simulation.

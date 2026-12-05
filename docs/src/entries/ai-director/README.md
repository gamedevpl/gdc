<div align="center">

# AI Director (L4D Pacing)

**Why you always barely survive zombie waves: Build-Up → Peak → Relax intensity curves & mercy medkits.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/ai-director/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/ai-director/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/67Ys3lmQm24) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/ai-director/">
  <img src="../../../thumbs/ai-director.jpg" alt="AI Director (L4D Pacing) — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Kite across the stormy helipad with WASD and fire your shotgun with Space / Click (or watch auto-survival!). Watch the live L4D Intensity Curve: when stress peaks, the AI Director cuts spawns to 0 (Relax) and drops Medkits — turn it OFF [T] for relentless unfair spawns.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Kite |
| `Space / Click` | Shotgun |
| `T` | AI Director / Constant Spawn |
| `V` | Trigger Peak Wave |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`rooftop-renderer.js`](./rooftop-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

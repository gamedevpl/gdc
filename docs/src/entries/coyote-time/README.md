<div align="center">

# Coyote Time & Buffering

**Leap floating sky-islands and feel how 115ms invisible ledges & jump buffers make jumps feel fair.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/coyote-time/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/coyote-time/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/RsNwNSZVkN4) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/coyote-time/">
  <img src="../../../thumbs/coyote-time.jpg" alt="Coyote Time & Buffering — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Run across 6 floating islands with A/D (or Arrows) and jump with Space (hold for higher jumps). Switch between Forgiving (115 ms Coyote Ledge + 125 ms Jump Buffer) and Strict (0 ms) while watching the live millisecond timing bar.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D or Arrows` | Run |
| `Space / W / Click` | Jump |
| `T` | Strict/Fair |
| `C` | Cam |
| `M/B` | Audio |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` | Pause / resume |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`platform-renderer.js`](./platform-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

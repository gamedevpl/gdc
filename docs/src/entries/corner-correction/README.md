<div align="center">

# Corner Correction & Ceiling Nudge

**How Celeste and Mario secretly slide your head a few pixels sideways around a ceiling corner instead of bonking you into a pit.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/corner-correction/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/corner-correction/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/corner-correction/">
  <img src="../../../thumbs/corner-correction.jpg" alt="Corner Correction & Ceiling Nudge — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Jump upward through the narrow stone chimney with A/D + Space (or press [V] Corner Graze Test right under the overhang edge)! With Corner Nudge ON [T], twin head probes detect the edge graze and slip you smoothly past the brick lip. Turn [T] OFF for Strict Collision to bonk dead-stop on a 2-pixel corner.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Move |
| `Space` | Jump |
| `V` | Corner Graze Test |
| `T` | Corner Nudge / Strict Bonk |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

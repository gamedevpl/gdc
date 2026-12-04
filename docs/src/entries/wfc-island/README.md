<div align="center">

# Wave Function Collapse (WFC)

**How games like Townscaper & Bad North build seamless islands tile-by-tile using lowest-entropy constraint propagation.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/wfc-island/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/wfc-island/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/wfc-island/">
  <img src="../../../thumbs/wfc-island.jpg" alt="Wave Function Collapse (WFC) — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Watch the 8×8 archipelago collapse step-by-step from lowest entropy outward with zero broken coastlines — click ANY tile to pin a Town Village or Ocean block and watch neighbors re-solve live! Toggle [T] to Pure Random placement to see broken cliff-into-ocean edges light up in crimson.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click Tile` | Pin Town/Ocean |
| `Space` | New Island |
| `V` | Step 1 |
| `T` | WFC / Random |
| `X` | Entropy |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`wfc-mesh.js`](../../wfc-mesh.js) — Shared procedural 3D character / prop mesh generator.

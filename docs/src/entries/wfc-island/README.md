<div align="center">

# Wave Function Collapse (WFC)

**Check adjacent tile edges.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/wfc-island/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/wfc-island/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/wfc-island/">
  <img src="../../../thumbs/wfc-island.jpg" alt="Wave Function Collapse (WFC)" width="760">
</a>

*Lesson #16 · Propagation narrows neighbouring possibilities after a tile is chosen.*

</div>

## How it works

Watch the 8×8 archipelago collapse step-by-step from lowest entropy outward with zero broken coastlines — click ANY tile to pin a Town Village or Ocean block and watch neighbors re-solve live! Toggle [T] to Pure Random placement to see broken cliff-into-ocean edges light up in crimson.

## Algorithm

Select a low-entropy unresolved tile, collapse it and propagate compatible options through neighbouring cells.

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

## Simplifications

An 8×8 grid uses a small authored tile vocabulary.

## Tuned for the demo

Pin a shoreline constraint and compare seeds on the 64-cell island.

## Production considerations

Handle contradictions explicitly and test impossible pins.

## What you learned

Propagation narrows neighbouring possibilities after a tile is chosen.

## Sources

- [Maxim Gumin, WaveFunctionCollapse](https://github.com/mxgmn/WaveFunctionCollapse)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`wfc-mesh.js`](../../wfc-mesh.js) — Shared procedural 3D character / prop mesh generator.

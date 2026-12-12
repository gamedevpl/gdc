<div align="center">

# Jump Point Search (JPS) vs A*

**Compare route costs and node counts.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/jump-point-search/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/jump-point-search/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/jump-point-search/">
  <img src="../../../thumbs/jump-point-search.jpg" alt="Jump Point Search (JPS) vs A*" width="760">
</a>

*Lesson #42 · JPS skips symmetric expansions. Scanning intermediate cells still takes work.*

</div>

## How it works

Switch goal or layout. Compare route costs and node expansions for JPS and A*. Cells scanned within a jump are excluded from the count.

## Algorithm

JPS prunes symmetric directions and scans to jump points. The reference A* uses octile distance and the same movement rules.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Move Goal & Replay Wave |
| `V` | Swap Walls |
| `T` | JPS / Classic A* |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Uniform terrain uses eight directions and prohibits cutting corners.

## Tuned for the demo

Two 18×12 layouts share orthogonal and diagonal costs. Compare cost first, then expansions.

## Production considerations

Count scanned cells and compare elapsed times on representative maps.

## What you learned

JPS skips symmetric expansions. Scanning intermediate cells still takes work.

## Sources

- [Harabor and Grastien, Online Graph Pruning for Pathfinding on Grid Maps](https://ojs.aaai.org/index.php/AAAI/article/view/7994)
- [Shared grid search](../../grid-search.js)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

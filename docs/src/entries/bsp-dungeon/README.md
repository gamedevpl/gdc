<div align="center">

# BSP dungeon and corridor tree

**Check whether the exit is reachable.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/bsp-dungeon/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/bsp-dungeon/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/bsp-dungeon/">
  <img src="../../../thumbs/bsp-dungeon.jpg" alt="BSP dungeon and corridor tree" width="760">
</a>

*Lesson #13 · Connecting sibling partitions builds a connected tree without guaranteeing minimum length.*

</div>

## How it works

Generate a layout and follow BSP splits. Corridors connect sibling subtrees. Compare exit reachability with random room placement.

## Algorithm

Recursive binary splits reserve room regions. A connecting corridor joins representative rooms from each sibling pair.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space / Click` | New Seed |
| `WASD` | Explore |
| `T` | BSP tree / Random |
| `X` | BSP Splits & Graph |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Recursive room connections form a spanning tree without optimizing total weight.

## Tuned for the demo

Change the seed and compare connectivity on the same grid dimensions.

## Production considerations

Run reachability checks over seeds and add alternate routes deliberately.

## What you learned

Connecting sibling partitions builds a connected tree without guaranteeing minimum length.

## Sources

- Noor Shaker, Julian Togelius and Mark J. Nelson (eds.), *Procedural Content Generation in Games*, Springer, 2016.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`dungeon-renderer.js`](./dungeon-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

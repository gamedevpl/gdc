<div align="center">

# Sound Propagation & Acoustics

**Compare sound reach at the door.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/sound-propagation/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/sound-propagation/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/sound-propagation/">
  <img src="../../../thumbs/sound-propagation.jpg" alt="Sound Propagation &amp; Acoustics" width="760">
</a>

*Lesson #39 · Traversal costs can model attenuation around doors and walls.*

</div>

## How it works

Move with WASD and Click or press Space to emit noise inside the 3-room vault (press [V] to slam the heavy door shut)! With Corridor Acoustics ON [T], weighted BFS sound waves flow around walls and fade on the red carpet while thick stone shields Guard A. Turn [T] OFF for a naive radius circle that leaks straight through masonry.

## Algorithm

A grid flood accumulates propagation costs through connected spaces. Door state and material change the effective reach.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Click / Space` | Make Noise |
| `V` | Open/Close Door |
| `T` | Corridor Acoustics / Naive Radius |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A grid approximates audibility for AI without a physical wave solver.

## Tuned for the demo

Open and close the same door while keeping the noise source fixed.

## Production considerations

Calibrate material weights and account for changing doors.

## What you learned

Traversal costs can model attenuation around doors and walls.

## Sources

- [Amit Patel, Introduction to A*](https://www.redblobgames.com/pathfinding/a-star/introduction.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

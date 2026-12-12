<div align="center">

# Structural Support & Collapse Graph

**Check bridge support after removing a pillar.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/structural-collapse/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/structural-collapse/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/structural-collapse/">
  <img src="../../../thumbs/structural-collapse.jpg" alt="Structural Support &amp; Collapse Graph" width="760">
</a>

*Lesson #45 · The graph describes connectivity to foundations. Load capacity needs a separate model.*

</div>

## How it works

Click any stone block on the watchtower bridge (or press [V] Smash Pillar) to test structural integrity! With Support Graph ON [T], a live BFS from grounded foundations recolors load hops (cyan → gold → red) and detaches unsupported wings cleanly. Toggle [T] OFF to see absurd floating Minecraft blocks hanging in mid-air.

## Algorithm

A breadth-first traversal from foundations labels support distance. Disconnected components can then collapse.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` | Smash Block |
| `V` | Knock Load-Bearing Pillar |
| `T` | Support Graph / Floating Blocks |
| `R` | Rebuild |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

Hop distance is a game rule rather than a stress calculation.

## Tuned for the demo

Remove the same support block and observe which neighbours lose their connection.

## Production considerations

Test disconnected islands and update only affected components.

## What you learned

The graph describes connectivity to foundations. Load capacity needs a separate model.

## Sources

- [Amit Patel, Introduction to A*](https://www.redblobgames.com/pathfinding/a-star/introduction.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.

<div align="center">

# Boids & Flocking (3 Rules)

**Watch spacing and heading.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/boids-flocking/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/boids-flocking/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/boids-flocking/">
  <img src="../../../thumbs/boids-flocking.jpg" alt="Boids &amp; Flocking (3 Rules)" width="760">
</a>

*Lesson #09 · Separation maintains spacing. Alignment matches headings.*

</div>

## How it works

Click the reef or drive with WASD to steer the Predator Shark through 72 live 3D boids! Toggle Separation [T], Alignment [L], and Cohesion [K] individually and watch the Gold Inspector Boid's live force vectors — turn Separation OFF to see the school collapse into a clump.

## Algorithm

Each update combines short-range separation, alignment with nearby velocities and attraction toward nearby positions.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Click` | Steer Shark |
| `T` | Separation |
| `L` | Alignment |
| `K` | Cohesion |
| `F` | Shark Auto |
| `V` | Preset |
| `X` | Vectors |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

A finite school uses local steering and a predator stimulus.

## Tuned for the demo

The school contains 72 agents. Toggle each of the three contributions independently.

## Production considerations

Bound neighbour queries and test density extremes.

## What you learned

Separation maintains spacing. Alignment matches headings.

## Sources

- [Craig Reynolds, Boids](https://www.red3d.com/cwr/boids/)
- Craig Reynolds, *Flocks, Herds, and Schools. A Distributed Behavioral Model*, SIGGRAPH 1987.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`reef-renderer.js`](./reef-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

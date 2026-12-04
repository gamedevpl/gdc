<div align="center">

# Character Controller: Step-Up & Slopes

**Why heroes glide effortlessly over 28cm curbs yet slide cleanly off 58° cliffs instead of mountain-goating up walls.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/step-up-slopes/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/step-up-slopes/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/step-up-slopes/">
  <img src="../../../thumbs/step-up-slopes.jpg" alt="Character Controller: Step-Up & Slopes — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Run across the 3-zone physics gauntlet with A/D (or press [V] for the 58° Cliff Test)! With Smart Controller ON [T], dual knee/shin rays auto-step up the 28cm curb, climb the 26° ramp smoothly, and slide cleanly off the 58° hazard cliff (>45° cap). Turn it OFF [T] to snag dead-stop on a tiny curb and horse-glitch straight up cliffs.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Run Course |
| `V` | 58° Cliff Test |
| `T` | Smart Controller / Naive Capsule |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

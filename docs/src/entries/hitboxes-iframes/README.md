<div align="center">

# Hitboxes, Hurtboxes & I-Frames

**Watch collision volumes during a roll.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/hitboxes-iframes/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/hitboxes-iframes/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/hitboxes-iframes/">
  <img src="../../../thumbs/hitboxes-iframes.jpg" alt="Hitboxes, Hurtboxes &amp; I-Frames" width="760">
</a>

*Lesson #17 · An invulnerability window can suppress damage despite overlap.*

</div>

## How it works

Move with WASD and press Space (or Click) to Dodge Roll straight through the Boss's sweeping crimson halberd (press [V] for 0.28× Slow-Mo Frame Study!). In Fair Mode [T], rolling turns your green hurtbox radiant GOLD (280ms I-Frames = 0 DMG!). Switch to Jank Mode [T] to watch an oversized hitbox phantom-hit you through empty air.

## Algorithm

An overlap test is combined with a time-dependent vulnerability flag.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Space / Click` | Dodge Roll |
| `V` | Slow-Mo 0.28× |
| `T` | Fair / Jank |
| `X` | X-Ray Boxes |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The roll uses a preset invulnerability duration.

## Tuned for the demo

Compare the 280 ms roll window in slow motion with the alternative rules.

## Production considerations

Align the visual cue with simulation ticks and test timing boundaries.

## What you learned

An invulnerability window can suppress damage despite overlap.

## Sources

- Steve Swink, *Game Feel. A Game Designer’s Guide to Virtual Sensation*, Morgan Kaufmann, 2008.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`hitbox-mesh.js`](../../hitbox-mesh.js) — Shared procedural 3D character / prop mesh generator.

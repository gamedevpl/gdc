<div align="center">

# Hitboxes, Hurtboxes & I-Frames

**Why rolling straight through a giant boss halberd feels fair: fitted hitboxes & 280ms of golden Invincibility Frames vs bloated jank boxes.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/hitboxes-iframes/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/hitboxes-iframes/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/hitboxes-iframes/">
  <img src="../../../thumbs/hitboxes-iframes.jpg" alt="Hitboxes, Hurtboxes & I-Frames — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Move with WASD and press Space (or Click) to Dodge Roll straight through the Boss's sweeping crimson halberd (press [V] for 0.28× Slow-Mo Frame Study!). In Fair Mode [T], rolling turns your green hurtbox radiant GOLD (280ms I-Frames = 0 DMG!). Switch to Jank Mode [T] to watch an oversized hitbox phantom-hit you through empty air.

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

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`hitbox-mesh.js`](../../hitbox-mesh.js) — Shared procedural 3D character / prop mesh generator.

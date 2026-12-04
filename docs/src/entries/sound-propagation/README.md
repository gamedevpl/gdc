<div align="center">

# Sound Propagation & Acoustics

**How stealth games route noise waves through doorways and dampen steps on carpet instead of alerting guards behind solid brick walls.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/sound-propagation/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/sound-propagation/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/sound-propagation/">
  <img src="../../../thumbs/sound-propagation.jpg" alt="Sound Propagation & Acoustics — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Move with WASD and Click or press Space to emit noise inside the 3-room vault (press [V] to slam the heavy door shut)! With Corridor Acoustics ON [T], weighted BFS sound waves flow around walls and fade on the red carpet while thick stone shields Guard A. Turn [T] OFF for a naive radius circle that leaks straight through masonry.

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

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

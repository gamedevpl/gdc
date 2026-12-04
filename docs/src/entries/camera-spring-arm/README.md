<div align="center">

# Camera Spring Arm & Wall Occlusion

**Why 3rd-person cameras never clip behind dungeon walls or hide your hero behind marble pillars.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/camera-spring-arm/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/camera-spring-arm/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/camera-spring-arm/">
  <img src="../../../thumbs/camera-spring-arm.jpg" alt="Camera Spring Arm & Wall Occlusion — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Walk the explorer through the cutaway temple hall with WASD (or watch auto-patrol) and watch the floating 3D camera rig + live mini-screen! With Spring Arm ON [T], raycasts smoothly retract the camera inside the walls and fade blocking pillars — switch to Rigid [T] or hit Wall-Hug [V] to see it clip straight outside the stone wall.

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD / Click` | Walk |
| `V` | Wall-Hug Test |
| `T` | Spring Arm / Rigid |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`utility-mesh.js`](../../utility-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`cull-mesh.js`](../../cull-mesh.js) — Shared procedural 3D character / prop mesh generator.

<div align="center">

# Camera Spring Arm & Wall Occlusion

**Watch camera arm length.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/camera-spring-arm/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/camera-spring-arm/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/camera-spring-arm/">
  <img src="../../../thumbs/camera-spring-arm.jpg" alt="Camera Spring Arm &amp; Wall Occlusion" width="760">
</a>

*Lesson #22 · Retracting the arm keeps a character visible near a wall.*

</div>

## How it works

Walk the explorer through the cutaway temple hall with WASD (or watch auto-patrol) and watch the floating 3D camera rig + live mini-screen! With Spring Arm ON [T], raycasts smoothly retract the camera inside the walls and fade blocking pillars — switch to Rigid [T] or hit Wall-Hug [V] to see it clip straight outside the stone wall.

## Algorithm

A trace to the desired camera position limits extension when the segment hits an obstruction.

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

## Simplifications

A simplified trace models obstruction and fading.

## Tuned for the demo

Run the wall test with the same arm length and change the camera rule.

## Production considerations

Test camera volume, corners and recovery after occlusion.

## What you learned

Retracting the arm keeps a character visible near a wall.

## Sources

- [Godot, SpringArm3D](https://docs.godotengine.org/en/stable/classes/class_springarm3d.html)

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`utility-mesh.js`](../../utility-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`cull-mesh.js`](../../cull-mesh.js) — Shared procedural 3D character / prop mesh generator.

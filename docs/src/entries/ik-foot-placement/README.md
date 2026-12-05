<div align="center">

# Inverse Kinematics (IK) Foot Placement

**How 2-Bone analytical IK raycasts down to every stone stair tread, drops the pelvis, and bends knees so boots never clip or float.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/ik-foot-placement/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/ik-foot-placement/?lang=pl) · [YouTube Short ↗](https://www.youtube.com/shorts/zf_NC2MWcvc) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/ik-foot-placement/">
  <img src="../../../thumbs/ik-foot-placement.jpg" alt="Inverse Kinematics (IK) Foot Placement — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Climb the temple stairs with A/D or hit [V] Freeze on Steps and flip [T] back and forth! With Foot IK ON, Law-of-Cosines joint angles lock both boots flush onto two different stair heights while dropping the pelvis. Turn IK OFF to see rigid canned animation clip deep into stone and float in mid-air.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D / Click` | Climb Stairs |
| `V` | Freeze Straddling Steps |
| `T` | Foot IK ON/OFF |
| `X` | Raycasts |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`ik-mesh.js`](../../ik-mesh.js) — Shared procedural 3D character / prop mesh generator.

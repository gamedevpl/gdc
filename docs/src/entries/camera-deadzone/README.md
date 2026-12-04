<div align="center">

# Camera Deadzone & Look-Ahead

**Sprint past spinning temple traps and feel why game cameras use Deadzone boxes & Look-Ahead.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/camera-deadzone/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/camera-deadzone/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/camera-deadzone/">
  <img src="../../../thumbs/camera-deadzone.jpg" alt="Camera Deadzone & Look-Ahead — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Run with A/D, Jump with Space, and Dash with Shift across the canyon temple gauntlet. Compare Smart Cam (Deadzone box + Look-Ahead tether) vs Rigid Locked (0 deadzone — press Wiggle Test V to feel the jitter!).

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Run |
| `Space / Click` | Jump |
| `Shift` | Sand Dash |
| `T` | Smart/Rigid |
| `L` | Look-Ahead |
| `X` | Overlay |
| `V` | Wiggle |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`canyon-renderer.js`](./canyon-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

<div align="center">

# Bullet Magnetism & Aim Assist

**Why shots in Halo & Destiny hit when you miss: ±7.5° mid-air bullet curving & reticle friction.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/bullet-magnetism/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/bullet-magnetism/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/bullet-magnetism/">
  <img src="../../../thumbs/bullet-magnetism.jpg" alt="Bullet Magnetism & Aim Assist — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Watch the auto-demo fire deliberate +5.2° off-target shots (or aim with Mouse / A-D and fire with Click / Space)! With Magnetism ON [T] the plasma arc visibly curves into a headshot — toggle Raw 0° [T] or press Near-Miss Test [V] to watch identical shots whiz past.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Mouse / A-D` | Aim |
| `Click / Space` | Fire |
| `V` | Near-Miss (+5.2°) Test |
| `T` | Magnetism / Raw 0° |
| `X` | Cones |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`range-renderer.js`](./range-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

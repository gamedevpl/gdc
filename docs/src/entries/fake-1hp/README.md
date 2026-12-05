<div align="center">

# Fake 1 HP & Death's Door

**Why you always survive on 1 pixel of red health: hidden HP, 1 HP clamps & mercy aim scatter.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/fake-1hp/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/fake-1hp/?lang=pl) · [TikTok ↗](https://www.tiktok.com/@plgamedev/video/7713169501717531937) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/fake-1hp/">
  <img src="../../../thumbs/fake-1hp.jpg" alt="Fake 1 HP & Death's Door — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Weave through drone lasers with WASD + Shift Dash and shoot back with Space / Click. Watch the X-Ray HUD: the bottom 20% of your red bar secretly holds 50% of your REAL HP, lethal hits clamp to 1 HP, and enemy cones flare to ±27°!

## Controls & what to try

| Input | Action |
| --- | --- |
| `WASD` | Move |
| `Space / Click` | Shoot |
| `Shift` | Dash |
| `T` | Fake 1 HP / Honest |
| `X` | X-Ray |
| `H` | Big Hit |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`cyber-renderer.js`](./cyber-renderer.js) — Dedicated 3D WebGL2 diorama renderer for this mini-game.

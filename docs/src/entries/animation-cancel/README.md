<div align="center">

# Frame Data & Animation Cancel

**Why great action games feel snappy: Startup → Active → Recovery frames, and slicing off 400ms of Recovery with a Dodge-Cancel.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/animation-cancel/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/animation-cancel/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/animation-cancel/">
  <img src="../../../thumbs/animation-cancel.jpg" alt="Frame Data & Animation Cancel — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Press Space (or Click) to swing a Heavy Katana Slash against the Counter Automaton and watch the live 60 FPS Frame Strip (Amber Startup → Red Active → Blue Recovery). With Dodge-Cancel ON [T], hit Shift right on impact to slice off the vulnerable Blue Recovery and dodge the counter-club — turn it OFF [T] to get locked and punished!

## Controls & what to try

| Input | Action |
| --- | --- |
| `Space / Click` | Heavy Slash |
| `Shift` | Dodge-Cancel |
| `V` | Slow-Mo 0.32× |
| `T` | Cancel ON/OFF |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`cancel-mesh.js`](../../cancel-mesh.js) — Shared procedural 3D character / prop mesh generator.

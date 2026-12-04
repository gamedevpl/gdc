<div align="center">

# Object Pooling vs GC Freeze Spikes

**Why bullet-hell games recycle a pre-allocated Object Pool instead of new/delete so Garbage Collection never freezes your frame rate.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/object-pooling/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/object-pooling/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/object-pooling/">
  <img src="../../../thumbs/object-pooling.jpg" alt="Object Pooling vs GC Freeze Spikes — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Watch the turret fire 140 plasma orbs while recycled shots zip back into the golden Pool Rack on the right (0 heap allocations, flat 8.3ms oscilloscope)! Toggle [T] to new/delete mode (or hit [V] Bullet Storm) and watch heap garbage climb to 100% — triggering real 195ms Stop-The-World crimson GC freezes!

## Controls & what to try

| Input | Action |
| --- | --- |
| `T` | Object Pool / new-delete GC |
| `V` | Bullet Storm 2.5× |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.
- [`quad-mesh.js`](../../quad-mesh.js) — Shared procedural 3D character / prop mesh generator.

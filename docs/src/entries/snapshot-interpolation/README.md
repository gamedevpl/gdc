<div align="center">

# Snapshot Interpolation & Jitter Buffer

**How multiplayer clients turn choppy 20 Hz server packets with network jitter into silky-smooth 60 FPS remote movement.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/snapshot-interpolation/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/snapshot-interpolation/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/snapshot-interpolation/">
  <img src="../../../thumbs/snapshot-interpolation.jpg" alt="Snapshot Interpolation & Jitter Buffer — playable 3D WebGL2 mini-game" width="760">
</a>

*World & Systems · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Watch 20 Hz server packet orbs arrive over a noisy connection (hit [V] for a 5-second Jitter Storm with packet drops!). With the 100ms Interpolation Buffer ON [T], the client smoothly blends buffered snapshots A → B at 60 FPS. Turn [T] OFF for Raw Packet Snapping and watch the target freeze and violently teleport.

## Controls & what to try

| Input | Action |
| --- | --- |
| `T` | 100ms Interp Buffer / Raw Packet Snap |
| `V` | Jitter Storm |
| `X` | Toggle Packet Orbs |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

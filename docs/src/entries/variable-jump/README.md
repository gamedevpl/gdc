<div align="center">

# Variable Jump & Apex Hang-Time

**Why Mario and Hollow Knight cut upward speed on release, float slightly at the peak, and fall 1.9× faster instead of using textbook parabolas.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/variable-jump/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/variable-jump/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/variable-jump/">
  <img src="../../../thumbs/variable-jump.jpg" alt="Variable Jump & Apex Hang-Time — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Tap Space for a crisp short hop under the low spikes, or hold Space for a high vault across the gap (press [V] to toggle Short/Full auto-demo)! With Mario/Celeste Curve ON [T], watch the 3D trail shift cyan (rise) → gold (0.45× Apex Hang-Time) → coral (1.9× Snappy Fall). Turn [T] OFF for floaty symmetric moon-gravity.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Run |
| `Tap/Hold Space` | Short/Full Jump |
| `V` | Compare Hop/Vault |
| `T` | Smart Curve / Symmetric |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

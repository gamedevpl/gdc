<div align="center">

# Ledge Grab & Auto-Mantle

**How modern platformers and shooters turn frustrating 30cm-short jumps into heroic automatic ledge vaults using chest-vs-head probes.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/ledge-mantle/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/ledge-mantle/?lang=pl) · [All 47 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/ledge-mantle/">
  <img src="../../../thumbs/ledge-mantle.jpg" alt="Ledge Grab & Auto-Mantle — playable 3D WebGL2 mini-game" width="760">
</a>

*Game Feel & Camera · Press `T` while playing to flip the mechanic **ON vs OFF** and feel the difference immediately.*

</div>

---

## The hidden game-design trick

Leap across the stepped temple canyon with A/D + Space (or press [V] Short-Jump Test right into the 30cm-short grab window)! With Auto-Mantle ON [T], dual chest-hit / head-clear probes catch the glowing green grab volume and vault smoothly up. Turn [T] OFF to bump face-first into the stone lip and plummet.

## Controls & what to try

| Input | Action |
| --- | --- |
| `A/D` | Run |
| `Space` | Jump |
| `V` | Short-Jump Mantle Test |
| `T` | Auto-Mantle / Strict Capsule |
| `R` | Reset |
| `Right-Drag` / `Scroll` | Orbit 3D diorama / zoom |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Source files

- [`index.js`](./index.js) — Main playable mini-game simulation, game-feel toggle (`T`), HUD & input handler.
- [`lag-mesh.js`](../../lag-mesh.js) — Shared procedural 3D character / prop mesh generator.

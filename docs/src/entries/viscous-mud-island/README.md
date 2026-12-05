<div align="center">

# Viscous Mud, Lava & Living Deltas

**Sculpt earth, water, and magma on a live 256×256 WebGPU volcanic island — and flip viscous mud + angle-of-repose ON vs OFF to see why naive grid erosion ruins rivers and villages.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/viscous-mud-island/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/viscous-mud-island/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/viscous-mud-island/">
  <img src="../../../../media/viscous-mud-island.gif" alt="Viscous Mud, Lava and Living Deltas live 256x256 WebGPU geophysical simulation" width="760">
</a>

*World Simulation & Systems · Press `T` while playing to flip **Viscous Mud + Repose ON vs Raw Grid Erosion OFF** and watch rivers, deltas, and settlements transform immediately.*

</div>

---

## The hidden game-design trick

A naive heightfield erosion pass moves soil strictly along the 4 cardinal grid axes whenever water flows. Within seconds, rivers slice into narrow, razor-sharp, stair-stepped canyons while neighboring cells stay frozen as spiky cliffs — undermining settlements instead of building playable terrain.

Éric Chahi's trick for *From Dust* (GDC Europe 2010) was to insert an intermediate **viscous, 100%-sediment honey-like mud layer** paired with **angle-of-repose thermal relaxation**:

- **Viscous Mud + Repose ON (`[T]`):** Fast water mobilizes erodible soil into thick viscous mud that spreads isotropically (8-neighbor honey flow) across gentle slopes and settles into broad, flat, fertile deltas. Steep banks slump smoothly to a natural talus angle (`~32°`). Autonomous settlers (inspired by *Populous*, 1989) wander down onto these calm flat terraces above sea level and grow huts → houses → castles.
- **Raw Grid Erosion OFF (`[T]`):** Mud viscosity and repose relaxation drop to zero. Water cuts jagged, axis-aligned slot canyons straight into soil, the Canyon/Angularity Index spikes, fertile flat deltas collapse, and settlements perched on undermined banks wash away.
- **Lava + Water = Solid Basalt Rock:** Molten lava flows as a high-yield viscous fluid that burns vegetation — and whenever it contacts water, it quenches into **permanent dark basalt rock** with a billowing steam burst, creating real volcanic dams that divert future rivers.

> **WebGPU + CPU Fallback:** Runs a live 256×256 (`65,536` cells) double-buffered WebGPU compute simulation + zero-copy terrain & stratigraphy cross-section renderer when `navigator.gpu` is available, with an instant 48×48 (`2,304` cells) CPU + WebGL2 fallback via `[E]` or on WebGL2-only browsers.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Left-Drag` on island | Sculpt with active God-Breath brush (`Shift+Drag` erodes / removes) |
| `Right-Drag` / `Scroll` | Orbit 3D island diorama / zoom |
| `1` / `2` / `3` / `4` or `F` | Select brush: Earth · Water Spring · Lava · Flatten |
| `T` | Toggle **Viscous Mud + Repose ON** vs **Raw Grid Erosion OFF** |
| `V` | Trigger **Volcanic Eruption + Monsoon Wave** (watch lava cool into basalt dams!) |
| `X` | Toggle **Flow / Sediment / Thermal X-Ray** lens |
| `C` (`K` / `L`) | Toggle **Live Geological Cross-Section Slice** & sweep cut plane |
| `E` | Switch **WebGPU 256×256** ↔ **CPU 48×48** fallback |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `R` · `M` / `B` | Pause · Reset · SFX / ambient audio |

## Tuned for the demo

Values marked `[H]` in the source are tuned for interactive diorama legibility rather than real-world geological timescales:

- `SEA_LEVEL = 0.72` — elevates the surrounding ocean shelf so shallow coastal deltas and turquoise coves stay readable from the default diorama camera.
- `VOLCANO_POS = [-2.75, -2.45]` & `SPRING_POS = [2.65, -2.65]` — places the magma cone and highland spring on opposing flanks so erupted lava naturally intercepts the river valley.
- `CPU_N = 48` — keeps the WebGL2 fallback responsive at 60 fps (`2,304` cells) alongside the `256×256` (`65,536`-cell) WebGPU solver.
- `BRUSH_RADIUS = [1.35, 1.20, 1.05, 1.55]` — sized to sculpt whole riverbends, levees, and lava tongues in a single drag.
- `DEMO_LOOP_SEC = 45.0` — cycles a silent scripted demo (spring pouring → levee & delta terrace → lava-meets-water basalt dam → calm settlement growth) until the player interacts.

## Sources

- **Éric Chahi (2010), GDC Europe 2010 — *From Dust* Design & Tech Recaps:** real-time layered geophysical sandbox using viscous 100%-sediment mud, angle-of-repose relaxation, and lava-to-rock cooling to keep dynamic landscapes organic and playable.
- **Bastien Bel & Guillaume Vimont (2011), SIGGRAPH 2011 Talk Abstract — *Real-Time Geophysical Simulation in From Dust*:** GPU heightfield representation combining bedrock, erodible soil, water shallow-flow pipes, sediment transport, and molten lava solidification.
- **Bullfrog Productions (1989), *Populous* Manual:** god-game terraforming feedback loop where flattening safe land above sea level automatically attracts autonomous followers to establish and upgrade settlements (huts → houses → castles).

## Source files

- [`sim-wgpu.js`](./sim-wgpu.js) — 256×256 WebGPU compute simulation (virtual-pipe shallow water, viscous mud, repose relaxation, lava-to-basalt cooling, 32×32 async readback) + zero-copy terrain, geological cross-section cap, instanced props, and terrain-hugging brush ring renderer.
- [`index.js`](./index.js) — Entry controller, 48×48 CPU + WebGL2 fallback simulation & renderer, autonomous settlers & delta settlements, terrain ray-picking, silent auto-demo, bilingual EN/PL HUD & input handler.

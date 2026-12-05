<div align="center">

# Viscous Mud, Lava & Living Deltas

**Sculpt earth, water, and magma on a live 256×256 WebGPU volcanic island — and compare Viscous Mud ON vs Rigid Stone OFF to see why naive grid erosion ruins rivers and villages.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/viscous-mud-island/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/viscous-mud-island/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/viscous-mud-island/">
  <img src="../../../thumbs/viscous-mud-island.jpg" alt="Viscous Mud, Lava and Living Deltas live 256x256 WebGPU geophysical simulation" width="760">
</a>

*World Simulation & Systems · Complete the 3-step island sequence or jump to Step 3 and hit **Replay Carve (Mud vs Stone)** / `[T]` to watch rivers, deltas, and Canyon Score transform immediately.*

</div>

---

## The hidden game-design trick

A naive heightfield erosion pass moves soil strictly along the 4 cardinal grid axes whenever water flows. Within seconds, rivers slice into narrow, razor-sharp, stair-stepped canyons while neighboring cells stay frozen as spiky cliffs — undermining settlements instead of building playable terrain.

Éric Chahi's *From Dust* (GDC Europe 2010 recaps) solved this feel problem by introducing an intermediate **viscous sediment ("mud") phase** alongside slope relaxation so rivers widen into organic, playable valleys instead of grid-locked ruts:

- **Viscous Mud ON (`[T]`):** Fast water mobilizes erodible soil into viscous mud that spreads isotropically (8-neighbor diffusion) across gentle slopes and settles into broad, fertile deltas. Steep banks slump smoothly via a demo-tuned angle-of-repose relaxation (`[H]`). Autonomous settlers (inspired by *Populous*, 1989) wander onto calm terraces above sea level and grow huts → houses → towers.
- **Rigid Stone OFF (`[T]`):** Mud viscosity and repose relaxation drop to zero. Water cuts jagged, axis-aligned slot canyons straight into soil, the live **Canyon Score** spikes, flat deltas shrink, and settlements perched on undermined banks collapse.
- **Lava + Water = Solid Basalt Rock:** Molten lava flows slowly as a high-yield viscous fluid that burns vegetation — and whenever it contacts water, it quenches into **permanent dark basalt rock** with a billowing steam burst, creating volcanic dams that divert future rivers.

> **WebGPU + Automatic CPU Fallback:** Runs a live 256×256 (`65,536` cells) double-buffered WebGPU compute simulation + zero-copy terrain & stratigraphy cross-section renderer when `navigator.gpu` is available, with an instant 48×48 (`2,304` cells) CPU + WebGL2 fallback via `[E]`, on WebGL2-only browsers, or automatically if the WebGPU device is lost.

## 3-step guided progression

1. **Step 1 — Block the Lava!** Left-drag on the golden ridge (`QUEST1_POS`) with **Sculpt Mud** to raise a real mud barrier across the volcano gully before magma reaches the coastal village. Progress measures actual solid height gain on the ridge.
2. **Step 2 — Carve a River!** Left-drag on the turquoise highland plateau (`QUEST2_POS`) with **Pour Water** so a river flows down into the bay valley, greening the slopes and growing a new valley cottage alongside the coastal village. Progress measures real water and wet sediment reaching the valley path.
3. **Step 3 — Compare Mud vs Stone & Free Sandbox:** Click **Replay Carve (Mud vs Stone)** to reset the test slope, flip `Viscous Mud ON` ↔ `Rigid Stone OFF`, and run a 3.5-second automated river carve while watching the live **Canyon Score** chip (`Mud: Soft Delta` vs `Stone: Sharp Canyon`).

## Controls & what to try

| Input | Action |
| --- | --- |
| `Left-Drag` on island | Sculpt with active brush (`Shift+Drag` erodes / drains / cools) |
| `Right-Drag` / `Scroll` | Orbit 3D island diorama / zoom |
| `1` / `2` / `3` or `F` | Select or cycle brush: **Mud** · **Water** · **Lava** |
| `T` | Toggle **Viscous Mud: ON** vs **Rigid Stone: OFF** |
| **Replay Carve (Mud vs Stone)** | Step 3 button: reset slope, flip Mud ↔ Stone, run 3.5s automated river carve |
| `C` (`K` / `L`) | Toggle **Live Geological Cross-Section Slice** & sweep cut plane |
| `V` | Trigger **Monsoon & Surge** (watch lava cool into fresh basalt dams!) |
| `X` | Toggle **Flow / Sediment / Thermal X-Ray** lens |
| `E` | Switch **WebGPU 256×256** ↔ **CPU 48×48** fallback |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `R` · `M` / `B` | Pause · Reset · SFX / ambient audio |

## Tuned for the demo (`[H]`)

Values marked `[H]` in `sim-wgpu.js` and `index.js` — including our specific 5-layer simulation split (`rock`, `soil`, `mud`, `water`, `lava`) and all numerical rates below — are **demo-tuned** for interactive diorama clarity rather than taken as exact constants from *From Dust*:

- `SEA_LEVEL = 0.72` — elevates the surrounding ocean shelf so shallow coastal deltas and turquoise coves stay readable from the default diorama camera.
- `VOLCANO_POS = [-2.75, -2.45]` & `SPRING_POS = [2.65, -2.65]` — places the magma cone and highland spring on opposing flanks so lava and rivers frame the central valley.
- `QUEST1_POS = [-1.05, 0.15]` & `QUEST2_POS = [2.15, -1.35]` — ridge dam target and highland river source for Steps 1–2, paired with raised coastal village foundations.
- `talus = dx * 0.62`, `mudRate`, `mudThresh = 0.014`, and raw-grid incision rates — tuned so **Viscous Mud ON** yields smooth meandering deltas while **Rigid Stone OFF** carves sharp canyons within a 3.5-second pass.
- `CPU_N = 48` — keeps the WebGL2 fallback responsive at 60 fps (`2,304` cells) alongside the `256×256` (`65,536`-cell) WebGPU solver.
- `BRUSH_RADIUS = [1.38, 1.25, 1.05]` & `REPLAY_DUR = 3.5` — sized to sculpt whole riverbends, mud dams, and lava tongues in a single drag, and run a crisp 3.5-second A/B river carve replay.

## Sources

- **Éric Chahi (2010), GDC Europe 2010 — *From Dust* Design & Tech Recaps (Destructoid / Game Developer):** real-time dynamic earth, water, and lava sandbox using viscous sediment ("mud") behavior and lava cooling into solid rock to keep shifting landscapes organic and playable.
- **Bastien Bel & Guillaume Vimont (2011), SIGGRAPH 2011 Talk Abstract — *Real-Time Geophysical Simulation in From Dust*:** real-time GPU heightfield geophysical simulation architecture for *From Dust* (our specific 5-layer state split and numerical coefficients in this entry are demo-tuned `[H]`).
- **Bullfrog Productions (1989), *Populous* Manual:** god-game terraforming feedback loop where shaping calm, safe land above sea level automatically attracts autonomous followers to found and upgrade settlements.

## Source files

- [`sim-wgpu.js`](./sim-wgpu.js) — 256×256 WebGPU compute simulation (virtual-pipe shallow water, viscous mud, demo-tuned repose relaxation, lava-to-basalt cooling, 32×32 async readback with device-loss guards) + zero-copy terrain, geological cross-section cap, instanced props, and terrain-hugging brush/guide rings.
- [`index.js`](./index.js) — Entry controller, graceful WebGPU `device.lost` / `uncapturederror` CPU fallback, 48×48 CPU + WebGL2 simulation & renderer, outcome-based 3-step progression, 3.5s `Replay Carve (Mud vs Stone)` A/B comparison, autonomous settlers & coastal settlements, terrain ray-picking, and bilingual EN/PL HUD.

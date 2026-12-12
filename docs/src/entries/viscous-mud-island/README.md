<div align="center">

# Viscous Mud Sediment: Smooth Rivers & Basalt Dams

**Compare replays on the same slope.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/viscous-mud-island/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/viscous-mud-island/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/viscous-mud-island/">
  <img src="../../../thumbs/viscous-mud-island.jpg" alt="Viscous Mud Sediment: Smooth Rivers &amp; Basalt Dams" width="760">
</a>

*Lesson #48 · Sediment transport changes the slope. Higher canyon scores indicate sharper edges.*

</div>

## How it works

Run the same 3.5-second water stroke twice with **Replay Carve**. Each run resets the slope and the settlements, then switches the sediment model. Compare the resulting channel and the canyon score.

- **Viscous mud on** allows sediment to spread to neighbouring cells and steep banks to relax.
- **Viscous mud off** leaves a stronger imprint of the four grid directions on erosion.
- **Lava meeting water** produces solid basalt in this model. The resulting dam can divert the flow.

The WebGPU simulation uses a 256×256 grid. The CPU fallback uses a 48×48 grid rendered in WebGL2. Use the same backend for both runs.

## 3-step guided progression

1. **Step 1 — Block the Lava!** Left-drag on the golden ridge (`QUEST1_POS`) with **Sculpt Mud** to raise a real mud barrier across the volcano gully before magma reaches the coastal village. Progress measures actual solid height gain on the ridge.
2. **Step 2 — Carve a River!** Left-drag on the turquoise highland plateau (`QUEST2_POS`) with **Pour Water** so a river flows down into the bay valley, greening the slopes and growing a new valley cottage alongside the coastal village. Progress measures real water and wet sediment reaching the valley path.
3. **Step 3 — Compare Mud vs Stone & Free Sandbox:** Click **Replay Carve (Mud vs Stone)** to reset the test slope, flip `Viscous Mud ON` ↔ `Viscous Mud OFF`, and run a 3.5-second automated river carve while watching the live **Canyon Score** chip (`Mud: Soft Delta` vs `Stone: Sharp Canyon`).

## Algorithm

Neighbour flux transfers fluid and sediment. A recorded stroke is replayed with both material settings. Settlement slope thresholds are identical.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Left-Drag` on island | Sculpt with active brush (`Shift+Drag` erodes / drains / cools) |
| `Right-Drag` / `Scroll` | Orbit 3D island diorama / zoom |
| `1` / `2` / `3` or `F` | Select or cycle brush: **Mud** · **Water** · **Lava** |
| `T` | Toggle **Viscous Mud: ON** vs **Viscous Mud: OFF** |
| **Replay Carve (Mud vs Stone)** | Step 3 button: reset slope, flip Mud ↔ Stone, run 3.5s automated river carve |
| `C` (`K` / `L`) | Toggle **Live Geological Cross-Section Slice** & sweep cut plane |
| `V` | Trigger **Monsoon & Surge** (watch lava cool into fresh basalt dams!) |
| `X` | Toggle **Flow / Sediment / Thermal X-Ray** lens |
| `E` | Switch **WebGPU 256×256** ↔ **CPU 48×48** fallback |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `R` · `M` / `B` | Pause · Reset · SFX / ambient audio |

## Simplifications

The canyon score combines grid derivatives. CPU and GPU resolutions differ.

## Tuned for the demo

Replay the 3.5-second stroke on one backend. Both modes use 210 ticks at 60 Hz with the same input sequence and settlement rules. The score combines slope and curvature proxies.

- `SEA_LEVEL = 0.72` — elevates the surrounding ocean shelf so shallow coastal deltas and turquoise coves stay readable from the default diorama camera.
- `VOLCANO_POS = [-2.75, -2.45]` & `SPRING_POS = [2.65, -2.65]` — places the magma cone and highland spring on opposing flanks so lava and rivers frame the central valley.
- `QUEST1_POS = [-1.05, 0.15]` & `QUEST2_POS = [2.15, -1.35]` — ridge dam target and highland river source for Steps 1–2, paired with raised coastal village foundations.
- `talus = dx * 0.62`, `mudRate`, `mudThresh = 0.014`, and raw-grid incision rates — tuned so **Viscous Mud ON** yields smooth meandering deltas while **Viscous Mud OFF** carves sharp canyons within a 3.5-second pass.
- `CPU_N = 48` — reduces the workload of the WebGL2 fallback (`2,304` cells) alongside the `256×256` (`65,536`-cell) WebGPU solver.
- `BRUSH_RADIUS = [1.38, 1.25, 1.05]` & `REPLAY_DUR = 3.5` — sized to sculpt whole riverbends, mud dams, and lava tongues in a single drag, and run a crisp 3.5-second A/B river carve replay.

## Production considerations

Compare one resolution at a time and test mass balance across boundaries.

## What you learned

Sediment transport changes the slope. Higher canyon scores indicate sharper edges.

## Sources

- Mei, Decaudin and Hu, *Fast Hydraulic Erosion Simulation and Visualization on GPU*, Pacific Graphics 2007.
- **Éric Chahi (2010), GDC Europe 2010 — *From Dust* Design & Tech Recaps (Destructoid / Game Developer):** real-time dynamic earth, water, and lava sandbox using viscous sediment ("mud") behavior to keep shifting landscapes organic and playable.
- **Bastien Bel & Guillaume Vimont (2011), SIGGRAPH 2011 Talk Abstract — *Real-Time Geophysical Simulation in From Dust*:** real-time GPU heightfield geophysical simulation architecture for *From Dust* (our specific 5-layer state split and numerical coefficients in this entry are demo-tuned `[H]`).
- **Bullfrog Productions (1989), *Populous* Manual:** god-game terraforming feedback loop where shaping calm, safe land above sea level automatically attracts autonomous followers to found and upgrade settlements.

## Source files

- [`sim-wgpu.js`](./sim-wgpu.js) — 256×256 WebGPU compute simulation (virtual-pipe shallow water, viscous mud, demo-tuned repose relaxation, lava-to-basalt cooling, 32×32 async readback with device-loss guards) + zero-copy terrain, geological cross-section cap, instanced props, and terrain-hugging brush/guide rings.
- [`index.js`](./index.js) — Simulation, controls and scene feedback.

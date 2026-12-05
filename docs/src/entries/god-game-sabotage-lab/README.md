<div align="center">

# God-Game Sabotage Lab

**A playable sculpted 3D twin-island god-game paired with a live 3-Breaker Sabotage Board — flatten sunlit hills, then break core genre rules mid-game and feel the world collapse into storm and chaos.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/god-game-sabotage-lab/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/god-game-sabotage-lab/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/god-game-sabotage-lab/">
  <img src="../../../thumbs/god-game-sabotage-lab.jpg" alt="God-Game Sabotage Lab — playable 3D WebGL2 sunlit island god-game and 3-breaker sabotage board" width="760">
</a>

*World & Systems · Play through the 3-step progression (`Flatten Hill → Pull a Breaker → Restore/Break ALL [T]`) or toggle `[1]`, `[2]`, and `[3]` freely to watch Genre Health drop from **100% to 0%**.*

</div>

---

## The hidden game-design trick

A god game only feels like a god game when terrain sculpting, resource scarcity, and unhurried autonomous flow reinforce each other. Follow the 3-step guided progression on the sculpted twin-lobe island (Blue Kingdom on the west, warm stone bridge across the turquoise inlet, Red Rival Highlands on the east):

1. **Step 1 — Flatten the Glowing Hill:** Drag across the golden-highlighted hillside beside Blue town with the floating golden God-Hand. Flattening the terrace pops up a cozy Blue cottage, spawns a cheering villager, and sends golden mana orbs soaring into the Blue Temple Keep (`+14` mana `[H]`).
2. **Step 2 — Pull a Red Sabotage Breaker:** Flip `Sabotage: Infinite Mana` (triggers an immediate 3-bolt lightning volley across the central/Red ridge and turns every click into free crater chaos) or `Sabotage: Wait-Timers 💎` (freezes every villager in place and locks Blue cottages behind parody mobile countdown popups).
3. **Step 3 — Restore / Break ALL `[T]` (Free 3-Breaker Sandbox):** Unlock all three breakers (`[1]`, `[2]`, `[3]`), swap between `Tool: Flatten` and `Tool: Bolt ⚡` (`12` mana `[H]`), and flip `[T]` to contrast the golden-hour turquoise kingdom against the dark stormy slate-indigo sabotage state.

### The 3 live sabotage breakers

1. **`[1]` Flatness Economy (`Flatness ✓` / `✗`):**
   - **Healthy:** Dragging smoothly flattens rolling emerald slopes into buildable terraces; flattening open ground on the West island grows new Blue cottages (up to `6` `[H]`) and feeds the Temple Keep.
   - **Sabotaged:** Jagged slate spikes erupt directly beneath cottages (tilting them at absurd angles), terraforming does nothing (`FLATNESS IGNORED!`), and tilted cottages pop up directly on jagged cliffs.
2. **`[2]` Mana Scarcity (`Mana Cap ✓` / `Mana ∞ ✗`):**
   - **Healthy:** Mana trickles passively from settled Blue cottages (`0.9 + 0.45 × cottages` per second, capped at `48` `[H]`), and each Lightning Bolt costs `12` mana `[H]`.
   - **Sabotaged:** Instantly unleashes a 3-bolt dramatic lightning volley onto the central/Red ridge, removes mana cost completely, and turns every click or drag into zero-cost chain-lightning craters and scorched earth. Restoring `[2]` smoothly heals craters and scorch.
3. **`[3]` Wait-Timers (`Wait-Timers ✓` / `Wait-Timers 💎`):**
   - **Healthy:** Villagers stroll autonomously around both islands and across the stone bridge while cottages send golden mana orbs to the Blue Temple Keep.
   - **Sabotaged:** Passive mana flow halts, every villager freezes solid in place, and floating in-canvas parody paywall timers (`04:59 → 14:59 → 29:59 → 59:59` `[H]`, explicitly tagged `PARODY · NO REAL PAYMENT` — strictly inside the 2D canvas, never DOM or real currency) lock Blue cottages; clicking one shakes the popup and shows `💎 PARODY: NEED 500 FAKE GEMS!`.
4. **`[T]` Master Switch (`Break ALL [T]` / `Restore ALL [T]`):** Flips all three breakers at once and shifts the sky, horizon fog, and endless ocean smoothly between sunlit turquoise (`Genre Health: 100%`) and stormy slate-indigo (`Genre Health: 0%`).

## Controls & what to try

| Input | Action |
| --- | --- |
| `Left-Drag` / `Click` (island) | Flatten terrain (`Tool: Flatten`) or cast Lightning Bolt (`Tool: Bolt ⚡`, `12` mana `[H]`; free chain-lightning when `[2]` is sabotaged) |
| `Drag` (outside island) / `Scroll` | Orbit 3D diorama camera / zoom |
| `1` · `2` · `3` | Toggle `[1] Flatness Economy`, `[2] Mana Scarcity`, `[3] Wait-Timers` |
| `T` | Master Switch — `Break ALL` / `Restore ALL` |
| `Click` parody timer pill (`[3]` sabotaged) | Shake the in-canvas `PARODY · NO REAL PAYMENT` timer and trigger the fake-gems toast |
| `R` | Reset island & restore all 3 breakers (handled by shared `app.js` shell) |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Tuned for the demo `[H]`

All numeric economy, pacing, and sabotage parameters below match the `// [H]` constants in [`index.js`](./index.js) so a full flatten → sabotage → restore contrast plays cleanly in ~2 minutes:

- **Mana pool & trickle `[H]`:** `MANA_START = 18`, `MANA_MAX = 48`, passive trickle `MANA_REGEN_BASE = 0.9/s` + `MANA_REGEN_PER_COTTAGE = 0.45/s` per Blue cottage; golden mana orbs launch every `MANA_ORB_INTERVAL_SEC = 1.25 s`.
- **Growth rewards & bolt cost `[H]`:** `MANA_BONUS_STEP1 = 14` on flattening the target hill, `MANA_BONUS_COTTAGE = 8` per bonus sculpted cottage, `COST_BOLT = 12` per healthy Lightning Bolt.
- **Sculpting & village caps `[H]`:** `FLATTEN_BRUSH_RADIUS = 2.05` world units, `BLUE_COTTAGE_CAP = 6` cottages on the West island, `BONUS_COTTAGE_COOLDOWN_SEC = 1.6 s`, `IGNORE_FLATNESS_SPAWN_CD_SEC = 1.4 s`, `VILLAGER_SPEED = 1.05` units/s.
- **Infinite-Mana chaos & healing `[H]`:** Automatic 3-bolt ridge volley (`AUTO_VOLLEY_TARGETS` at delays `0.0 s`, `0.14 s`, `0.28 s`), click cooldown `BOLT_CLICK_COOLDOWN_SEC = 0.24 s`, drag repeat `BOLT_DRAG_COOLDOWN_SEC = 0.28 s`; restoring Mana Cap heals craters at `CRATER_HEAL_RATE = 0.42/s` and scorch at `SCORCH_HEAL_RATE = 0.48/s`.
- **Parody Wait-Timers & progression `[H]`:** Escalating in-canvas countdowns `WAIT_TIMER_ESCALATIONS_SEC = [299, 899, 1799, 3599]` (`04:59 → 14:59 → 29:59 → 59:59`); Step 2 auto-unlocks the full Step 3 board after `STEP2_AUTO_ADVANCE_SEC = 2.0 s`.

## Sources

- **Populous manual** (Bullfrog / Electronic Arts, 1989) — terrain flatness as the core economic lever and settled-population mana scarcity.
- **Peter Molyneux, GDC 2011** (*"Classic Game Postmortem: Populous"*) — indirect player agency, living miniature worlds, and why sculpting land matters.
- **Ernest Adams, GDC 2008** (*"What's Next for God Games"*) — core god-game pillars separating divine indirect play from busywork.
- **Wired 2014** (coverage of free-to-play god-game revival backlash) — how wait timers and premium-currency walls break god-game flow into chore loops.

## Source files

- [`index.js`](./index.js) — 26×22 sculpted twin-lobe island mesh, height-aware ray picking, 3-step progression, 3-breaker sabotage simulation, auto-volley lightning, in-canvas parody timers & mission pill overlay.
- [`studio-gl.js`](../../studio-gl.js) — Shared WebGL2 PCF-shadow, instanced mesh rendering, dynamic sky/fog/ocean mood tinting & 3D FX studio renderer.
- [`god-diorama.js`](../../god-diorama.js) & [`god-mesh.js`](../../god-mesh.js) — Shared Blender 5.2.3 LTS baked diorama meshes (cottages, castles, pines, villagers, golden God-Hand) and sculpted island/ocean geometry builders.

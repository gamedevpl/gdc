<div align="center">

# God-Game Sabotage Lab: Flatness, Mana & Wait-Timers

**Change one rule at a time and observe outcomes.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/god-game-sabotage-lab/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/god-game-sabotage-lab/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/god-game-sabotage-lab/">
  <img src="../../../thumbs/god-game-sabotage-lab.jpg" alt="God-Game Sabotage Lab: Flatness, Mana &amp; Wait-Timers" width="760">
</a>

*Lesson #51 · Cost, terrain and time constrain different choices. Free powers still require player action.*

</div>

## How it works

Flatten the marked hill to grow a settlement. Test one rule at a time. Disabling mana selects the bolt tool without casting. Each click uses the same bolt in either mode. Enable the timer parody to pause development and restore the rules to resume.

## Algorithm

The terrain brush modifies elevation. Three independent switches change building rules, resource spending or waiting behaviour.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Left-Drag` / `Click` (island) | Flatten terrain (`Tool: Flatten`) or cast Lightning Bolt (`Tool: Bolt ⚡`, `12` mana `[H]`; free single bolt when `[2]` is sabotaged) |
| `Drag` (outside island) / `Scroll` | Orbit 3D diorama camera / zoom |
| `1` · `2` · `3` | Toggle `[1] Flatness Economy`, `[2] Mana Scarcity`, `[3] Wait-Timers` |
| `T` | Master Switch — `Break ALL` / `Restore ALL` |
| `Click` parody timer pill (`[3]` sabotaged) | Shake the in-canvas `PARODY · NO REAL PAYMENT` timer and trigger the fake-gems toast |
| `R` | Reset island & restore all 3 breakers (handled by shared `app.js` shell) |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Simplifications

The timer parody and terrain presets exaggerate effects for visibility.

## Tuned for the demo

Mana starts at 18 with a cap of 48. A bolt costs 12 or zero and requires an explicit action.

- **Mana pool & trickle `[H]`:** `MANA_START = 18`, `MANA_MAX = 48`, passive trickle `MANA_REGEN_BASE = 0.9/s` + `MANA_REGEN_PER_COTTAGE = 0.45/s` per Blue cottage; golden mana orbs launch every `MANA_ORB_INTERVAL_SEC = 1.25 s`.
- **Growth rewards & bolt cost `[H]`:** `MANA_BONUS_STEP1 = 14` on flattening the target hill, `MANA_BONUS_COTTAGE = 8` per bonus sculpted cottage, `COST_BOLT = 12` per healthy Lightning Bolt.
- **Sculpting & village caps `[H]`:** `FLATTEN_BRUSH_RADIUS = 2.05` world units, `BLUE_COTTAGE_CAP = 6` cottages on the West island, `BONUS_COTTAGE_COOLDOWN_SEC = 1.6 s`, `IGNORE_FLATNESS_SPAWN_CD_SEC = 1.4 s`, `VILLAGER_SPEED = 1.05` units/s.
- **Parody Wait-Timers & progression `[H]`:** Escalating in-canvas countdowns `WAIT_TIMER_ESCALATIONS_SEC = [299, 899, 1799, 3599]` (`04:59 → 14:59 → 29:59 → 59:59`); Step 2 auto-unlocks the full Step 3 board after `STEP2_AUTO_ADVANCE_SEC = 2.0 s`.

## Production considerations

Measure choices and idle time in playtests before drawing genre-wide conclusions.

## What you learned

Cost, terrain and time constrain different choices. Free powers still require player action.

## Sources

- Ernest Adams and Joris Dormans, *Game Mechanics. Advanced Game Design*, New Riders, 2012.
- **Populous manual** (Bullfrog / Electronic Arts, 1989) — terrain flatness as the core economic lever and settled-population mana scarcity.
- **Peter Molyneux, GDC 2011** (*"Classic Game Postmortem: Populous"*) — indirect player agency, living miniature worlds, and why sculpting land matters.
- **Ernest Adams, GDC 2008** (*"What's Next for God Games"*) — core god-game pillars separating divine indirect play from busywork.
- **Wired 2014** (coverage of free-to-play god-game revival backlash) — how wait timers and premium-currency walls break god-game flow into chore loops.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`studio-gl.js`](../../studio-gl.js) — Shared WebGL2 PCF-shadow, instanced mesh rendering, dynamic sky/fog/ocean mood tinting & 3D FX studio renderer.
- [`god-diorama.js`](../../god-diorama.js) & [`god-mesh.js`](../../god-mesh.js) — Shared Blender 5.2.3 LTS baked diorama meshes (cottages, castles, pines, villagers, golden God-Hand) and sculpted island/ocean geometry builders.

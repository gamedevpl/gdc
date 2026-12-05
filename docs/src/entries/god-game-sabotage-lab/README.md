<div align="center">

# God-Game Sabotage Lab

**A playable 2-minute 3D terraced island god-game paired with a live 4-Switch Designer's Sabotage Console — break any pillar mid-game and feel the genre collapse.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/god-game-sabotage-lab/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/god-game-sabotage-lab/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/god-game-sabotage-lab/">
  <img src="../../../thumbs/god-game-sabotage-lab.jpg" alt="God-Game Sabotage Lab — playable 3D WebGL2 mini god-game and 4-pillar sabotage board" width="760">
</a>

*World & Systems · Toggle `[1]` `[2]` `[3]` `[4]` individually or press `T` to sabotage all four pillars at once and watch Genre Health drop from **100% to 0%**.*

</div>

---

## The hidden game-design trick

A god game only feels like a god game when four interlocking design pillars hold each other up. Sculpt the 20×20 terraced island directly (`Left-Drag` raises, `Right-Drag` or `Shift+Drag` lowers), steer your Blue Tribe across the land bridge against the Red Rival Tribe with an Influence Beacon (`[F]`), and unleash Earthquakes (`[Q]`), Volcanoes (`[W]`), and Armageddon (`[E]`). Then flip any of the four live switches on the Designer's Sabotage Board:

1. **`[1]` Flatness = Economy:**
   - **ON:** A `5×5` flat plateau raises a Castle (high population & mana weight), `3×3` raises a House, rough terrain yields only a Hut. Sculpting land *is* the economic loop.
   - **SABOTAGED:** Followers build identical tiny huts anywhere regardless of slope — your terraforming tool collapses into decorative busywork (`Terrain Meaning → 0%`).
2. **`[2]` Mana from Settled:**
   - **ON:** Mana trickles exclusively from settled buildings (`0.12 × Σ weights` `[H]`) and powers sit on an escalating price ladder (`Raise 1 · Quake 6 · Volcano 18 · Armageddon 50` `[H]`).
   - **SABOTAGED:** Infinite free miracles! Unrestrained eruptions fire volcanoes every `1.5 s` `[H]`, turning the island into cratered basalt chaos (`Decision Tension → 0%`).
3. **`[3]` Indirect Will:**
   - **ON:** Followers roam autonomously via a lowest-visit "map-step" curiosity counter (climbing/descending within `±1` terrace), settle promising ground, and gently bias toward your Influence Beacon (`[F]`).
   - **SABOTAGED:** Autonomy dies — Blue followers freeze idle inside bright green RTS selection rings until you click and micromanage them one by one (`Living World → 0%`).
4. **`[4]` Clean Trickle (No Chores):**
   - **ON:** Mana flows passively and buildings complete in crisp `4–12 s` `[H]` bursts.
   - **SABOTAGED (The Chore Curse):** Passive mana stalls behind floating pink tap-to-collect bubbles over every house, while new builds stall behind escalating countdown walls (`15s → 1m → 4m` `[H]`) (`Flow vs Chores → 0%`).
5. **`[T]` Sabotage ALL / Restore ALL:** Instant one-key contrast between the 4-pillar harmonious god game (`Genre Health: 100%`) and the cursed Frankenstein failure state (`Genre Health: 0%`).

## Controls & what to try

| Input | Action |
| --- | --- |
| `Left-Drag` (island) | Raise terraced terrain (`1` mana `[H]`) |
| `Right-Drag` / `Shift+Drag` (island) | Lower terraced terrain (`1` mana `[H]`) |
| `Drag` (outside island) / `Scroll` | Orbit 3D island camera / zoom |
| `1` · `2` · `3` · `4` | Sabotage / Restore individual Pillars 1–4 |
| `T` | Master Switch — Sabotage ALL / Restore ALL |
| `F` | Place Influence Beacon / Bounty |
| `Q` · `W` · `E` | Earthquake (`6` `[H]`) · Volcano (`18` `[H]`) · Armageddon (`50` `[H]`) |
| `V` | Toggle Auto-God demo |
| `Click` pink bubble / green unit | Collect Chore Bubble (Pillar 4 OFF) / Select RTS unit (Pillar 3 OFF) |
| `R` | Reset island & restore all 4 pillars |
| `[` / `]` | Jump to previous / next GDC mini-game |
| `P` · `M` / `B` | Pause · SFX / ambient audio |

## Tuned for the demo `[H]`

All numeric pacing and economy parameters below are heuristic demo tunings chosen so a full raise → castle → quake → volcano → armageddon arc plays cleanly in ~2 minutes:

- **Mana trickle rate `[H]`:** `0.12 × Σ(settlement weights)` per second (weights: Hut `0.7`, House `2.2`, Castle `5.0`; max mana pool `65`).
- **Power price ladder `[H]`:** Sculpt `1`, Earthquake `6`, Volcano `18`, Armageddon `50`.
- **Clean construction durations `[H]`:** Hut `4.0 s`, House `7.5 s`, Castle `11.5 s`.
- **Chore Curse timers & bubbles `[H]`:** Escalating build timers `15 s → 60 s (1m) → 240 s (4m)`; pink tap-to-collect bubbles pop every `3.4 s` per settled Blue house.
- **Free-miracle chaos rate `[H]`:** `1.5 s` interval between eruptions when Pillar 2 (`Mana from Settled`) is sabotaged.
- **Tribe caps `[H]`:** Population support per building `2 / 4 / 7` (Hut / House / Castle), capped at `14` active roaming followers and `11` settlements per tribe.

## Sources

- **Populous manual** (Bullfrog / Electronic Arts, 1989) — terraced flatness-to-settlement sizing (`5×5` castle footprint), settled-population mana economy, and miracle escalation to Armageddon.
- **Peter Molyneux, GDC 2011** (*"Classic Game Postmortem: Populous"*) — the "map-step" curiosity counter for autonomous follower exploration and indirect player agency.
- **Ernest Adams, GDC 2008** (*"What's Next for God Games"*) — core god-game pillars distinguishing indirect divine influence from direct RTS micromanagement.
- **Majesty** (Cyberlore Studios, 2000) — bounty/flag indirect steering instead of direct unit selection orders.
- **Wired 2014** (coverage of free-to-play god-game revival backlash) — how tap-to-collect belief bubbles and multi-minute/multi-hour wait timers break god-game flow into chore loops.

## Source files

- [`index.js`](./index.js) — 20×20 terraced island mesh builder, height-aware ray picking, autonomous map-step tribe simulation, 4-pillar sabotage console, auto-demo choreography & HUD overlay.
- [`studio-gl.js`](../../studio-gl.js) — Shared WebGL2 PCF-shadow & dynamic 3D FX studio renderer.
- [`utility-mesh.js`](../../utility-mesh.js) — Shared procedural articulated follower mesh.
- [`wfc-mesh.js`](../../wfc-mesh.js) — Shared procedural pine tree prop mesh.

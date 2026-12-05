<div align="center">

# Parallel God Universes

**Twin-Island Mirror Hand — watch the exact same god gestures play out simultaneously across two identical sculpted 3D islands: an escalating Populous-style Mana Price Ladder (`Quake → Swamp → Volcano → Armageddon`) vs Free Infinite Powers.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/parallel-god-universes/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/parallel-god-universes/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

*Economy & Systems Design · Press `T` to swap which island obeys the **Mana Price Ladder** and which gets **Free ∞ Powers** — proving the outcome is caused by the rule, not the island.*

</div>

---

## The hidden game-design trick

God games live or die by the **invisible constraints** that give omnipotence pacing, tension, and a climax. Instead of toggling a single world ON and OFF, this diorama places **two identical sculpted 3D islands side-by-side** and mirrors every hover and divine cast onto both worlds at the exact same millisecond via a synchronized **Twin Golden God Hand**:

- **Designed Island (Mana Price Ladder):** Mana regenerates passively from **living settled towns** (`0.65 × livingTowns` per second `[H]`, max `60` `[H]`). Miracles sit on an escalating 4-rung price ladder — **Quake (`10`) → Swamp (`18`) → Volcano (`30`) → Armageddon (`52`)** (`[H]`). Because high-impact powers cost real time and surviving settlements, you cannot spam Volcanoes blindly; instead, living towns pulse golden mana orbs upward until you earn an incandescent **Armageddon** finale.
- **Broken Twin Island (Free ∞ Powers):** Every power costs `0` mana with zero gating. Without scarcity, the exact same mirrored clicks unleash cascading free eruptions that reduce the twin island into a smoking molten crater wasteland (`70%+` ruined) in seconds — leaving nothing left to decide or build toward.

## 3-Step Guided Playable Progression

1. **Step 1/3 — Cast 3 Powers (Watch the Cost!):** Starts on **Volcano (`30` mana)** with `34` starting mana (`[H]`). Click 1 erupts on both islands; Clicks 2 and 3 are gated with `OUT OF MANA — WAIT FOR TOWNS!` on the Designed island while the Free ∞ twin turns into a smoking wasteland.
2. **Step 2/3 — Charge Up & Unleash ARMAGEDDON (`52` Mana):** Keeps the craters intact and unlocks **Armageddon (`52`)**. Watch living towns pulse golden mana orbs into the sky as the bar charges from `34 → 52` in ~4–5 seconds (or click living towns to inspire `+5` bonus mana `[H]`). At `52/60`, click either island to trigger the incandescent golden sky flash, champion lightning pillars, and decisive endgame clash.
3. **Step 3/3 — Swap Sides `[T]` · Full Ladder Sandbox:** Unlock all 4 escalating powers (`Quake 10`, `Swamp 18`, `Volcano 30`, `Armageddon 52`) and press **`T`** to flip which island has Mana Limits vs Free ∞ Powers.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` on either island | Mirror-cast active power onto BOTH islands (or click a living town on the Designed island during Step 2 to inspire `+5` mana) |
| `T` | Swap Sides — flip which island obeys the **Mana Price Ladder** vs **Free ∞ Powers** |
| `1` / `2` / `3` / `4` | Select ladder power: `1` **Quake (`10`)**, `2` **Swamp (`18`)**, `3` **Volcano (`30`)**, `4` **Armageddon (`52`)** |
| `Space` | Mirror-cast active power at the current twin-hand cursor position |
| `Drag` / `Scroll` | Orbit 3D twin-island diorama / zoom |
| `R` · `P` · `M` / `B` | Reset · Pause · SFX / ambient audio |

## Tuned for the demo

All demo-scaled economy and ladder numbers are marked `[H]` in [`index.js`](./index.js) so the pacing arc from scarcity to Armageddon plays out in seconds rather than a 30-minute match:

- **Settled-follower mana economy `[H]`:** Start mana `34`, max `60`, passive regeneration `0.65 × livingTowns` per second (with 6 starter towns = `3.9/s`, charging `34 → 52` in ~4.6 s). Clicking a living town during Step 2 inspires `+5` bonus mana (`[H]`).
- **4-rung escalating price ladder `[H]`:**
  - **Quake (`10`)** — fractures a local fault patch with seismic upheaval.
  - **Swamp (`18`)** — sinks terrain into a bubbling dark bog that slows and swallows rival raiders.
  - **Volcano (`30`)** — raises a molten volcanic cone with glowing lava fissures and ember plumes.
  - **Armageddon (`52`)** — ignites an incandescent golden sky, summons golden champion bolts, and rallies followers into a decisive clash.
- **Step 1 contrast `[H]`:** `3` Volcano casts (`STEP1_CAST_GOAL = 3`) with `34` starting mana ensure Click 1 fires on both islands while Clicks 2 and 3 demonstrate the mana gate vs cascading free eruptions.

## Sources

- **Peter Molyneux (2011),** *Classic Game Postmortem: Populous*, Game Developers Conference (GDC 2011) — on why tying mana strictly to settled followers and pricing miracles on an escalating ladder turned god-power toys into a strategic game, and how Armageddon resolved endgame stalemates.
- **Bullfrog Productions / Electronic Arts (1989),** *Populous* Instruction Manual — settlement mana generation, escalating miracle ladder (`Quake`, `Swamp`, `Volcano`, `Armageddon`), and endgame resolution.
- **Ernest Adams (2008),** *What's Next for God Games?*, Game Developers Conference (GDC 2008) — indirect control, agency loops, and why constraint gives divine power meaning.

## Source files

- [`index.js`](./index.js) — Twin `18×18` sculpted WebGL2 heightfields with Blender 5.2.3 LTS instanced cottages, castles, pines, villagers & golden hands (`studio-gl.js?v=29`, `god-diorama.js?v=29`), 4-rung Mana Price Ladder vs Free ∞ economy, 3-step guided progression, incandescent Armageddon sky & clash FX, and `[T]` side-swap sandbox.

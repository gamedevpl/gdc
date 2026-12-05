<div align="center">

# Parallel God Universes

**Twin-Island Mirror Hand — watch the exact same god gestures play out simultaneously across two identical 3D islands: Mana Price Ladder vs Infinite Chaos, and Passive Trickle vs Chore Bubbles & Wait Timers.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/parallel-god-universes/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/parallel-god-universes/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

*Economy & Systems Design · Press `T` while playing to flip between **Scenario A (Mana Ladder vs Infinite Powers)** and **Scenario B (Passive Trickle vs Chore Bubbles & Timers)**.*

</div>

---

## The hidden game-design trick

God games live or die by the **invisible constraints** that give omnipotence meaning. Instead of flipping a single world ON and OFF, this diorama puts **two identical 14×14 terraced islands side-by-side** and mirrors every hover, sculpt, and miracle onto both worlds at the exact same millisecond via a synchronized **Ghost Hand**:

1. **Scenario A — Mana Ladder vs Infinite Powers (`[T]` default):**
   - **Left Island (Designed Loop):** Mana regenerates strictly from **settled houses** (`0.12 × Σ weights` — hut `0.5`, house `1`, castle `2`; wandering followers pay `0`). Powers sit on a visible price ladder (`Raise 1 · Quake 6 · Swamp 8 · Knight 14 · Volcano 20 · Flood 28 · Armageddon 60`). Both you and the rival god must flatten land, grow villages, save mana, and choose *when* to strike — culminating in **Armageddon** at 60 mana, which empties every house into a final clash.
   - **Right Island (Broken Loop — Infinite Powers):** Every power costs `0` with zero gating. Without scarcity, every mirrored gesture and rival reaction collapses into relentless Volcano and Earthquake spam every `1.2 s`, turning the island into a blackened volcanic crater (`~85–90% Ruined`, `0` meaningful decisions) within 6–8 seconds.

2. **Scenario B — Passive Trickle vs Chore Bubbles & Wait Timers (`[T]`):**
   - **Left Island (Designed Loop):** Settled houses passively trickle mana while construction finishes briskly (`2–4 s`), keeping player attention focused on terrain sculpting and tactical miracles (`~92% Decisions · ~8% Waiting`).
   - **Right Island (Broken Loop — Chore Bubbles + Growing Timers):** Houses stop generating passive mana and instead spawn **floating pink currency bubbles** that cap out until manually clicked, while upgrades freeze behind **exponentially growing countdown timers** (`4s → 18s → 1m 20s → 6m` scaled for demo). Clicking the pink bubbles on the right island lets you feel how chore collection and wait gates hijack `~85%` of the loop away from strategic play.

## Controls & what to try

| Input | Action |
| --- | --- |
| `T` | Switch Scenario (`Mana vs Infinite` ↔ `Trickle vs Chore Timers`) |
| `Click` on either island | Cast selected power mirrored onto BOTH islands (or click pink chore bubbles on the Right island in Scenario B to pop them) |
| `1 / 2 / 3 / 4` (or `E`) | Select power: `1` Raise Land (`1`), `2` Earthquake (`6`), `3` Volcano (`20`), `4` Flood (`28`) / Armageddon (`60`) |
| `V` | Trigger synchronized God Action Wave (or **Armageddon** when `60` mana is ready) |
| `X` | Toggle `2×` simulation speed to watch universe divergence faster |
| `Space` | Mirror-cast selected power at current cursor cell |
| `Drag` / `Scroll` | Orbit 3D twin-island diorama / zoom |
| `R` · `P` · `M` / `B` | Reset · Pause · SFX / ambient audio |

## Tuned for the demo

All demo-scaled numbers are marked `[H]` in [`index.js`](./index.js) so the economic divergence plays out in seconds rather than a 30-minute match:

- **Settled-house mana rate `[H]`:** `0.12 × Σ weights` per second (`hut = 0.5`, `house = 1.0`, `castle = 2.0`, wandering followers = `0`), starting at `16` mana so early sculpting works immediately while Armageddon (`60`) arrives around `30–36 s`.
- **Price ladder `[H]`:** `Raise 1 · Quake 6 · Swamp 8 · Knight 14 · Volcano 20 · Flood 28 · Armageddon 60` — compressed from the original *Populous* mana bar into readable integer rungs.
- **Infinite-power chaos cadence `[H]`:** `1.15 s` (~1.2 s) rival volcano/quake cycle on the Right island in Scenario A so the crater contrast lands in `6–8 s`.
- **Chore bubble & escalating timer curve `[H]`:** Bubble respawn `1.6–2.5 s` (capped at 1 per house until tapped) and escalating scaffolding timers `4 s → 18 s → 1 m 20 s → 6 m` (compressed from multi-hour real-world mobile timers so the lock-out is legible immediately).
- **Auto-demo loop `[H]`:** Begins at `t = 0.6 s` and resets cleanly every `38 s`, remaining silent until first user interaction.

## Sources

- **Peter Molyneux (2011),** *Classic Game Postmortem: Populous*, Game Developers Conference (GDC 2011) — on why tying mana strictly to settled followers and pricing miracles on a ladder turned god-power toys into a real game, and how Armageddon resolved endgame stalemates.
- **Bullfrog Productions / Electronic Arts (1989),** *Populous* Instruction Manual — settlement tiers (hut, house, castle), flat-land terraforming, papal/knight conversion, and the divine power ladder.
- **Ernest Adams (2008),** *What's Next for God Games?*, Game Developers Conference (GDC 2008) — indirect control, agency loops, and what distinguishes god games from direct RTS micromanagement.
- **Wired (2014),** coverage of *Godus* mobile monetization — analysis of belief-orb tap chores and exponentially escalating construction timers displacing terraforming decisions.
- **The Average Gamer (2013),** early-access critique of belief-bubble harvesting and timer friction in modern god-game revivals.

## Source files

- [`index.js`](./index.js) — Twin `14×14` terraced heightfields, synchronized Mirrored Ghost Hand, Scenario A & B economies, wandering followers/knights, 3D miracle FX, and side-by-side comparison HUD with live mini pie charts.

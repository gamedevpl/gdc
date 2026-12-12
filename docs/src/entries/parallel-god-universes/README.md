<div align="center">

# Mana costs on twin islands

**Compare surviving settlements and the percentage of land ruined after each attempt.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/parallel-god-universes/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/parallel-god-universes/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

*Lesson #50 · Identical effects per use isolate the impact of mana cost.*

</div>

## How it works

Trigger three eruptions in quick succession. The first targets the centre, then two cottages. Both sides start with six towns. The first impact is identical. A later impact may be blocked by the mana cost. Wait for 52 mana or inspire a surviving settlement. In the sandbox choose any location and swap sides to repeat.

## Algorithm

Both islands run the same effect per successful cast. The paid side checks its balance and regenerates mana from surviving settlements. The damage percentage counts original land vertices that are scorched, covered in lava or swamp, or submerged. It is a snapshot and can change as the ground recovers.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` on either island | Mirror-cast active power onto BOTH islands (or click a living town on the Designed island during Step 2 to inspire `+5` mana) |
| `T` | Swap Sides — flip which island obeys the **Mana Price Ladder** vs **Free ∞ Powers** |
| `1` / `2` / `3` / `4` | Select ladder power: `1` **Quake (`10`)**, `2` **Swamp (`18`)**, `3` **Volcano (`30`)**, `4` **Armageddon (`52`)** |
| `Space` | Cast at the guided target or at the cursor in sandbox mode |
| `Drag` / `Scroll` | Orbit 3D twin-island diorama / zoom |
| `R` · `P` · `M` / `B` | Reset · Pause · SFX / ambient audio |

## Simplifications

The first three targets are fixed on both islands. Regeneration depends on living towns. The town bonus is a separate action during the charging step.

## Tuned for the demo

Start at 34. A volcano costs 30 or zero. Try three rapid casts and then repeat after waiting. The next step carries the balance forward.

- **4-rung escalating price ladder `[H]`:**
  - **Quake (`10`)** — fractures a local fault patch with seismic upheaval.
  - **Swamp (`18`)** — sinks terrain into a bubbling dark bog that slows and swallows rival raiders.
  - **Volcano (`30`)** — raises a molten volcanic cone with glowing lava fissures and ember plumes.
  - **Armageddon (`52`)** — ignites an incandescent golden sky, summons golden champion bolts, and rallies followers into a decisive clash.

## Production considerations

Compare identical action sequences and report the time between inputs.

## What you learned

Identical effects per use isolate the impact of mana cost.

## Sources

- Ernest Adams and Joris Dormans, *Game Mechanics. Advanced Game Design*, New Riders, 2012.
- **Peter Molyneux (2011),** *Classic Game Postmortem: Populous*, Game Developers Conference (GDC 2011) — on why tying mana strictly to settled followers and pricing miracles on an escalating ladder turned god-power toys into a strategic game, and how Armageddon resolved endgame stalemates.
- **Bullfrog Productions / Electronic Arts (1989),** *Populous* Instruction Manual — settlement mana generation, escalating miracle ladder (`Quake`, `Swamp`, `Volcano`, `Armageddon`), and endgame resolution.
- **Ernest Adams (2008),** *What's Next for God Games?*, Game Developers Conference (GDC 2008) — indirect control, agency loops, and why constraint gives divine power meaning.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.

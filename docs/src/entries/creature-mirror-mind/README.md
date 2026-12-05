<div align="center">

# The Mirror Beast (Decision-Tree Learning + God Hand + Alignment Mirror)

**How a creature learns general rules from 2 slaps instead of breaking like a Pavlovian weight — while a weighted 3D God Hand and living island mirror your habits.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/creature-mirror-mind/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/creature-mirror-mind/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/creature-mirror-mind/">
  <img src="../../../thumbs/creature-mirror-mind.jpg" alt="The Mirror Beast — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip **ID3 Opinions ON vs One Global Weight OFF** and watch 2 slaps collapse the beast.*

</div>

---

## The hidden game-design trick

In *Black & White* (2001), Richard Evans famously described the **"Apple Problem"**: when you slap your creature after it attacks a village, *why* did you punish it? Because the village was friendly, because its walls were weak, or because of its tribe?

1. **ID3-Style Decision-Tree Opinions (`[T]` ON):** Instead of storing one scalar weight for "attack", the beast stores attribute-tagged episodes over `["owner", "defence", "tribe"]` and induces a variance-reduction regression tree with optimistic exploration (`PRIOR = +0.30` plus novelty `0.25 / (1 + visits)`). After slap #1 on `F1 (friendly, weak, A)`, the beast still wonders whether the rule is `friendly` or `weak` — and tries `F2 (friendly, medium, B)`. After slap #2, `owner = friendly` is the only shared attribute, so the tree generalizes `owner=friendly → -1.00`, skipping even unseen `F3` while continuing to raid weak/medium enemies (`E1`, `E2`).
2. **One Global Weight Failure (`[T]` OFF):** With a single Pavlovian weight (`attackWeight = 1.0`, updated by `fb × 0.60`), two slaps drop it to `-0.20`. The live Mind Graph collapses into one red dead node (`ATTACK: -0.20 (BROKEN)`), and the beast curls up on the grass refusing to attack anything at all.
3. **Expressivity vs. Feedback Cost (`1` / `2` / `3`):** Restricting the model to 1 attribute (`owner`) generalizes after just 1 slap, but leaves the beast blind to strong enemy battlements (`E3`). Adding `defence` and `tribe` gives sharper distinctions at the cost of extra lessons.
4. **Physical Weighted God Hand & Imitation:** The floating 3D hand tracks your pointer with critically-damped spring physics (`omega = 16`, `zeta = 0.90`), velocity banking, stroke caresses, sideways slap recoil, and spring-pendulum carry physics when you grab and toss boulders or food crates. Drop food into a friendly village and the beast learns by observation to protect friendly towns; throw a boulder at your own village and the **Alignment Mirror** darkens the sky, island, beast, and hand while the beast mirrors your cruelty.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` (Beast / Friendly town) | Stroke / Pet (`+0.6`) |
| `Shift+Click` or `H` | Physical Slap (`-1.0`) |
| `G` | Stroke Beast (`+0.6`) |
| `Drag` Boulder or Food Crate | Carry with pendulum lag & toss onto any village (Imitation!) |
| `T` | Toggle **Opinions (ID3 Tree)** vs **One Global Weight (Broken)** |
| `V` | Replay 5-lesson Auto-Teacher + 6-village Test Round |
| `F` | Toggle Live Diegetic Mind Graph overlay |
| `1` / `2` / `3` | Restrict attributes (`1=Owner`, `2=+Defence`, `3=+Tribe`) |
| `X` | Toggle Noisy Feedback (~32% sign-flip corruption) |
| `R` | Reset |
| `Left-Drag` (open ground) / `Scroll` | Orbit 3D island / zoom |

## Tuned for the demo

The core architecture follows Richard Evans' symbolic decision-tree induction over object attributes, while the numerical rates are tuned (`[H]` markers in [`index.js`](./index.js)) so every failure mode and generalization is legible within a 45-second loop:

- `PRIOR = +0.30` and novelty bonus `0.25 / (1 + visits)`: guarantees deterministic exploration of unseen classes without getting stuck on the first positive raid.
- `STROKE_FB = +0.60`, `SLAP_FB = -1.00`, `LIGHT_SLAP_FB = -0.40`, `GLOBAL_LR = 0.60`: tuned so two slaps in OFF mode drive `attackWeight` from `1.00 → +0.40 → -0.20`, reproducing the exact Pavlovian refusal state immediately.
- `NOISE_FLIP_PROB = 0.32`: strong enough to make noisy-teacher instability visible within a few lessons.
- `HAND_OMEGA = 16.0`, `HAND_ZETA = 0.90`, `PICKUP_RADIUS = 1.35`, `GRAVITY = 15.5`: tuned for snappy, weighted cursor feel and readable pendulum toss arcs across the 18-unit island clearing.
- `AUTO_START_DELAY = 0.60 s` and ~45 s cycle cadence: gives viewers time to read each tree split, "Apple Problem" thought bubble, and the 6-village Test Round summary.

## Sources

- **Richard Evans (2001)**, *"Varieties of Learning"*, in *AI Game Programming Wisdom* / `gameai.com` — original technical write-up of *Black & White*'s attribute-based ID3 decision-tree learning, the "Apple Problem", optimistic exploration, and why single-weight reinforcement fails to generalize across object attributes.
- **GpGiki / Lionhead AI Interview Excerpts** — Richard Evans' commentary on observation/imitation learning, keeping the attribute space small so players do not need hundreds of lessons, and making creature reasoning legible.
- **Peter Molyneux, GameSpot Q&A (2000–2001)** — design notes on the physical weighted God Hand as an expressive cursor without traditional UI menus, and the world Alignment Mirror reflecting player cruelty or benevolence.
- **PC Gamer (2022)**, retrospective on *Black & White*'s Creature AI and tactile God Hand — historical context on why the creature's belief trees and physical gestures remain a landmark in interactive AI design.

## Source files

- [`index.js`](./index.js) — ID3 regression-tree learner, Pavlovian `[T]` breaker, critically-damped 3D God Hand, spring-pendulum tossable props, Alignment Mirror lighting/terrain, and live Diegetic Mind Graph overlay.
- [`utility-mesh.js`](../../utility-mesh.js) — Shared procedural 3D Beast & villager meshes.
- [`wfc-mesh.js`](../../wfc-mesh.js) — Shared procedural 3D cottage & pine tree meshes.

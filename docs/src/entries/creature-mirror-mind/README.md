<div align="center">

# The Mirror Beast (Decision-Tree Learning + God Hand + Alignment Mirror)

**How a creature generalizes rules across attributes (`owner` + `defence`) from 2 slaps instead of breaking like a single global weight — while a weighted 3D God Hand and living island mirror your habits.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/creature-mirror-mind/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/creature-mirror-mind/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/creature-mirror-mind/">
  <img src="../../../thumbs/creature-mirror-mind.jpg" alt="The Mirror Beast — playable 3D WebGL2 mini-game" width="760">
</a>

*Enemy & Race AI · Press `T` while playing to flip **2-Attribute Tree AI ON vs Single Global Weight OFF** and watch 2 honest slaps collapse the beast.*

</div>

---

## The hidden game-design trick

In *Black & White* (2001), Richard Evans solved a fundamental creature-training problem: if you punish a creature for attacking your own village, storing a single global penalty teaches it to stop attacking *everything* — including enemy raiders. Instead, the creature induces a small decision tree over object attributes so a handful of lessons generalize cleanly to unseen targets.

1. **2-Attribute Decision-Tree Opinions (`[T]` ON):** The sculpted island holds **4 landmarks** spanning `owner ∈ {friendly, enemy}` and `defence ∈ {weak, strong}`:
   - **Your Village** (left-front, `friendly`, `weak`) — Blue Cottages & grazing sheep
   - **Your Outpost** (left-back, `friendly`, `strong`) — an **unseen** Blue Keep that tests generalization
   - **Raider Camp** (right-front, `enemy`, `weak`) — Crimson cottage camp
   - **Raider Fort** (right-back, `enemy`, `strong`) — Crimson Castle with craggy rocks

   Each slap or pet logs an attribute-tagged episode `{ owner, defence, score }` and rebuilds a variance-reduction decision tree with an optimistic prior (`PRIOR_OPINION = +0.35`) for unseen classes. After **2 slaps** at **Your Village**, the tree generalizes `owner = friendly → −0.65`, immediately skipping even your **unseen Blue Outpost** while marching to raid the **Weak Raider Camp**. Praise it there with **2 pets** (`+0.85`) to lock in `owner = enemy → +0.85`. In Sandbox, slapping the creature at the **Raider Fort** splits the enemy branch on `defence` so it skips the strong fort while continuing to raid the weak camp.
2. **Single Global Weight Failure (`[T]` OFF):** Flipping `[T]` OFF switches the creature to one scalar weight starting at `GLOBAL_WEIGHT_INIT = +0.85`. Each slap subtracts `GLOBAL_SLAP_DELTA = 0.50`, so **2 honest slaps** (`+0.85 → +0.35 → −0.15`) drive it below zero: unable to tell friend from foe, the beast curls up on the central stone plaza and refuses to raid even the Raiders.
3. **Physical Weighted God Hand & Alignment Mirror:** The floating 3D Golden God Hand tracks your cursor via a critically-damped spring (`HAND_OMEGA = 15.5`, `HAND_ZETA = 0.88`), sweeping sideways with hitstop (`0.068 s`) and micro camera-shake on slaps and stroking gently on pets. Repeated praise shifts `alignment` positive, brightening the island and blooming the beast's golden halo; repeated slaps shift `alignment` dark, dimming the sky/meadow and growing crimson horns.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` Creature | Slap in Step 1, Pet in Step 2, or apply active `Pet (+)` / `Slap (−)` tool in Step 3 |
| `Shift+Click` Creature | Slap (`−0.65` in Tree ON, `−0.50` in OFF mode) |
| `G` / `Pet (+)` | Pet Creature (`+0.85` in Tree ON, `+0.45` in OFF mode) |
| `H` / `Slap (−)` | Slap Creature |
| `T` / `Tree AI: ON/OFF [T]` | Toggle **2-Attribute Tree AI** vs **Single Global Weight** |
| `Click` a Landmark (Step 3) | Beckon the beast — click your unseen **Blue Outpost** to watch it politely refuse, or send it to **Raider Fort** and slap to teach `defence = strong → −0.65` |
| `R` | Reset (provided by the shared app bar) |
| `Left-Drag` (open ground) / `Scroll` | Orbit 3D island / zoom |

## Tuned for the demo

The attribute-split decision-tree architecture follows Richard Evans' *Black & White* AI design, while the numerical rates are demo-tuned (`[H]` markers in [`index.js`](./index.js)) so every generalization and failure mode plays out cleanly inside a 3-step loop:

- `PRIOR_OPINION = 0.35` — optimistic initial opinion for unseen attribute branches before feedback.
- `SLAP_SCORE = -0.65`, `PET_SCORE = 0.85` — episode feedback scores in 2-attribute Tree AI mode (`owner = friendly → −0.65`, `owner = enemy → +0.85`).
- `GLOBAL_WEIGHT_INIT = 0.85`, `GLOBAL_SLAP_DELTA = 0.50`, `GLOBAL_PET_DELTA = 0.45` — unrigged OFF-mode scalar weight so 2 honest slaps drop `+0.85 → +0.35 → −0.15` and paralyze all raiding.
- `ALIGN_SLAP_DELTA = 0.22`, `ALIGN_PET_DELTA = 0.28` — Alignment Mirror shifts controlling the sky/meadow tint, golden halo, and crimson horns.
- `CLICK_RADIUS = 2.65`, `CREATURE_SCALE = 1.68`, `CREATURE_SPEED = 3.25` — generous click picking and readable beast silhouette across the island.
- `HAND_OMEGA = 15.5`, `HAND_ZETA = 0.88`, `HITSTOP_SLAP = 0.068` — weighted critically-damped God Hand spring feel and punchy slap freeze-frame.
- `SLAPS_FOR_STEP1 = 2`, `PETS_FOR_STEP2 = 2` — 2-lesson cadence for Step 1 (generalize `owner = friendly`) and Step 2 (lock in `owner = enemy` & bloom halo).

## Sources

- **Richard Evans (2001)**, *"AI in Games: From Black & White to Infinity and Beyond"*, `gameai.com` — original technical account of *Black & White*'s attribute-based decision-tree learning, generalization from small numbers of player lessons, and why single-weight punishment breaks creature behavior.
- **PC Gamer (2022)**, retrospective on *Black & White*'s physical God Hand and creature training — design commentary on tactile petting/slapping gestures, alignment feedback, and making creature beliefs readable without heavy UI.

## Source files

- [`index.js`](./index.js) — 2-attribute (`owner` + `defence`) variance-reduction decision tree, unrigged `[T]` global-weight breaker, critically-damped 3D God Hand, Alignment Mirror lighting/terrain, and 3-step training arc.
- [`god-diorama.js`](../../god-diorama.js) & [`god-mesh.js`](../../god-mesh.js) — Blender 5.2.3 LTS sculpted miniature meshes (`beastBody`, `beastHead`, `beastTail`, `halo`, `horns`, `godHand`, cottages, castles, pines, sheep, villagers) and sculpted island/ocean builders.
- [`studio-gl.js`](../../studio-gl.js) — Shared WebGL2 PCF-shadow renderer, linear PBR + ACES shading, FX rings/billboards, and HUD mission pill helpers.

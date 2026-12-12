<div align="center">

# Creature training and decision trees

**Switch training targets and inspect the split.**

[**Play Live Mini-Game ↗**](https://gamedevpl.github.io/gdc/creature-mirror-mind/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/creature-mirror-mind/?lang=pl) · [All 51 GDC mini-games](../../../../README.md) · [FX Lab](https://github.com/gamedevpl/fx-lab)

<br>

<a href="https://gamedevpl.github.io/gdc/creature-mirror-mind/">
  <img src="../../../thumbs/creature-mirror-mind.jpg" alt="Creature training and decision trees" width="760">
</a>

*Lesson #49 · The tree splits examples when a feature reduces score variance.*

</div>

## How it works

Try two negative examples at the village. The tree has one mean until contrasting labels support a split. Reward the opposing camp and inspect the owner branches. For a second experiment, reset, skip, select Teach and give different ratings to the village and outpost. Their owner matches, so defence can now distinguish them. Switching to global mode starts a separate scalar trial. Returning restores the player’s tree.

## Algorithm

A regression tree chooses a binary feature only if it reduces weighted variance. A leaf averages observations. The scalar mode applies one shared update instead.

## Controls & what to try

| Input | Action |
| --- | --- |
| `Click` Creature | Slap in Step 1, Pet in Step 2, or apply active `Pet (+)` / `Slap (−)` tool in Step 3 |
| `Shift+Click` Creature | Slap (`−0.65` in Tree ON, `−0.50` in OFF mode) |
| `G` / `Pet (+)` | Pet Creature (`+0.85` in Tree ON, `+0.45` in OFF mode) |
| `H` / `Slap (−)` | Slap Creature |
| `T` / `Tree AI: ON/OFF [T]` | Toggle **2-Attribute Tree AI** vs **Single Global Weight** |
| Click a landmark | Observe acceptance or refusal under the current opinion |
| `R` | Reset (provided by the shared app bar) |
| `Left-Drag` (open ground) / `Scroll` | Orbit 3D island / zoom |
| Teach | Lock a training target, including a target the creature currently avoids |

## Simplifications

A small regression tree has two binary attributes and an optimistic prior. The diagram reports a mean for each leaf and its sample count. Ties are resolved by attribute order.

## Tuned for the demo

The prior is 0.35. Tree feedback is −0.65 or +0.85. Skipping adds zero observations. Global mode starts at 0.85.

- `PRIOR_OPINION = 0.35` — optimistic initial opinion for unseen attribute branches before feedback.
- `ALIGN_SLAP_DELTA = 0.22`, `ALIGN_PET_DELTA = 0.28` — Alignment Mirror shifts controlling the sky/meadow tint, golden halo, and crimson horns.
- `CLICK_RADIUS = 2.65`, `CREATURE_SCALE = 1.68`, `CREATURE_SPEED = 3.25` — generous click picking and readable beast silhouette across the island.
- `HAND_OMEGA = 15.5`, `HAND_ZETA = 0.88`, `HITSTOP_SLAP = 0.068` — weighted critically-damped God Hand spring feel and punchy slap freeze-frame.

## Production considerations

Test unseen combinations and report uncertainty with small samples.

## What you learned

The tree splits examples when a feature reduces score variance.

## Sources

- [Scikit-learn, Decision Trees](https://scikit-learn.org/stable/modules/tree.html)
- **Richard Evans (2001)**, *"AI in Games: From Black & White to Infinity and Beyond"*, `gameai.com` — original technical account of *Black & White*'s attribute-based decision-tree learning, generalization from small numbers of player lessons, and why single-weight punishment breaks creature behavior.
- **PC Gamer (2022)**, retrospective on *Black & White*'s physical God Hand and creature training — design commentary on tactile petting/slapping gestures, alignment feedback, and making creature beliefs readable without heavy UI.

## Source files

- [`index.js`](./index.js) — Simulation, controls and scene feedback.
- [`god-diorama.js`](../../god-diorama.js) & [`god-mesh.js`](../../god-mesh.js) — Blender 5.2.3 LTS sculpted miniature meshes (`beastBody`, `beastHead`, `beastTail`, `halo`, `horns`, `godHand`, cottages, castles, pines, sheep, villagers) and sculpted island/ocean builders.
- [`studio-gl.js`](../../studio-gl.js) — Shared WebGL2 PCF-shadow renderer, linear PBR + ACES shading, FX rings/billboards, and HUD mission pill helpers.

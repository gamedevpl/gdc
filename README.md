<div align="center">

# Game Design Codex (GDC)

**55 playable 3D WebGL2 & WebGPU mini-games that expose the hidden tricks behind video games — zero dependencies, zero build step.**

[**Play Live Codex ↗**](https://gamedevpl.github.io/gdc/) · [gamedev.pl](https://www.gamedev.pl) · [FX Lab](https://github.com/gamedevpl/fx-lab) · [YouTube](https://www.youtube.com/@gamedev_pl)

![Stars](https://img.shields.io/github/stars/gamedevpl/gdc?style=flat-square)
![License](https://img.shields.io/github/license/gamedevpl/gdc?style=flat-square)
![Entries](https://img.shields.io/badge/playable%20mini--games-55-00e4ac?style=flat-square)
![Stack](https://img.shields.io/badge/WebGL2_%2B_WebGPU-vanilla_JS-f59e0b?style=flat-square)

<br>

<a href="https://gamedevpl.github.io/gdc/">
  <img src="./docs/thumbs/og.jpg" alt="Game Design Codex — 55 playable 3D game mechanics in WebGL2 and WebGPU" width="820">
</a>

*Follow the highlighted controls or the on-screen missions. Compare results and inspect the implementation of each experiment.*

</div>

---

## New in #55 · Quadtree Racing

[![Quadtree Racing](./docs/thumbs/quadtree-racing.jpg)](https://gamedevpl.github.io/gdc/quadtree-racing/)

Drive the same bend with two different grids. Compare how far the turquoise car strays from the centre as it reads one steering arrow and target speed at a time.

## #54 · Winter Command

[![Winter Command](./docs/thumbs/winter-command.jpg)](https://gamedevpl.github.io/gdc/winter-command/)

The campaign opens with a fight for the western trench in F2. Mark it for a rocket salvo, order an assault and hold F2 for 15 seconds. In the next battle, defend F2 while taking the village in G5. Hold both for 20 seconds to unlock the full front. In the finale, control five sectors in D–I at 15:00, including at least three in D–G.

[Play Winter Command](https://gamedevpl.github.io/gdc/winter-command/) · [Controls and simulation notes](./docs/src/entries/winter-command/)

## #53 · Knight Arena

<p align="center">
  <a href="https://gamedevpl.github.io/gdc/sword-control/">
    <img src="./docs/thumbs/sword-control.jpg" width="640" alt="A knight faces a tusked boar warrior in the arena at sunset">
  </a>
</p>

Move with WASD and steer the knight’s arm with the mouse. Watch a hit interrupt the arm’s response, then see how the knight regains balance. Replay the same inputs with Classic or Active physics, change equipment or save a hand gesture.

[Interactive demo](https://gamedevpl.github.io/gdc/sword-control/?demo=1) · [Practice](https://gamedevpl.github.io/gdc/sword-control/?duel=0&guard=0) · [Play a duel](https://gamedevpl.github.io/gdc/sword-control/?duel=1) · [Code and experiments](./docs/src/entries/sword-control/)

---

## #52 · Wave Function Collapse and 3D autotiling

<p align="center">
  <a href="https://gamedevpl.github.io/gdc/wfc-autotiling/?scene=lagoon&amp;night=1">
    <img src="./docs/src/entries/wfc-autotiling/lagoon.jpg" width="640" alt="The night ferry approaches a garden bridge under the clock tower">
  </a>
</p>

Cut a passage through a wall, join the towers and plant a garden on the new span. The neighbouring rooms determine where the arches go. Wave Function Collapse keeps the roofs aligned. Put a quay in the channel and watch the ferry find its way around it.

[Build in the harbour](https://gamedevpl.github.io/gdc/wfc-autotiling/) · [Take the night ferry](https://gamedevpl.github.io/gdc/wfc-autotiling/?scene=lagoon&night=1) · [Code and experiments](./docs/src/entries/wfc-autotiling/)

---

## Play & toggle the trick live

Choose a scene and follow its three steps, or skip ahead to explore. Use the controls shown in each scene. The label by the controls explains what the numbers represent.

| Label | Meaning |
| --- | --- |
| LIVE | Algorithm counters or whole-page frame intervals. Frame intervals do not identify garbage collection. |
| SIMULATED | Values from a simplified game or network model. |
| ESTIMATED | Model-based quantities such as geometric complexity or a terrain score. |
| DEMO | Authored parameters used to illustrate a design choice. |

Each entry links to an English guide with the algorithm, assumptions, adjustable parameters, technical references and production considerations.

<p align="center">
  <a href="https://gamedevpl.github.io/gdc/">
    <img src="./media/hero.gif" alt="Game Design Codex live 3D demos: Hitstop & Game Juice, Rubber Banding, Boids & Flocking, and Flow Field" width="800">
  </a>
</p>

---

## Featured: Live WebGPU Soft-Body Punch (150k tetrahedra)

Explore a deformable head with about 150,000 tetrahedra on WebGPU or about 20,000 in the CPU fallback. Toggle X-ray view (`X`), try a cross-section on WebGPU (`C`) and adjust slow motion (`V`).

<p align="center">
  <a href="https://gamedevpl.github.io/gdc/soft-body-punch/">
    <img src="./media/soft-body-punch.gif" alt="Soft-Body Punch live WebGPU finite-element deformation in slow motion" width="620">
  </a>
</p>

<p align="center">
  <a href="https://gamedevpl.github.io/gdc/soft-body-punch/"><b>Play Soft-Body Punch ↗</b></a> · <a href="./docs/src/entries/soft-body-punch/"><b>Code &amp; solver notes</b></a>
</p>

---

## All 55 playable entries

Click any card to play it in your browser — no login, no install — or open **Code & notes** for a plain-English breakdown of the trick and controls.

<!-- catalog:start -->

### Game Feel & Camera (15)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/sword-control/"><img src="./docs/thumbs/sword-control.jpg" width="260" alt="Knight Arena"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/sword-control/">#53 · Knight Arena</a></b><br>
      <sub>Watch the path of the weapon in both modes.</sub><br>
      <sub><a href="./docs/src/entries/sword-control/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/recoil-patterns/"><img src="./docs/thumbs/recoil-patterns.jpg" width="260" alt="Recoil Patterns &amp; Dynamic Spread"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/recoil-patterns/">#35 · Recoil Patterns &amp; Dynamic Spread</a></b><br>
      <sub>Compare results across arcade variants.</sub><br>
      <sub><a href="./docs/src/entries/recoil-patterns/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/ledge-mantle/"><img src="./docs/thumbs/ledge-mantle.jpg" width="260" alt="Ledge Grab &amp; Auto-Mantle"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/ledge-mantle/">#34 · Ledge Grab &amp; Auto-Mantle</a></b><br>
      <sub>Compare reaching a ledge.</sub><br>
      <sub><a href="./docs/src/entries/ledge-mantle/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/variable-jump/"><img src="./docs/thumbs/variable-jump.jpg" width="260" alt="Variable Jump &amp; Apex Hang-Time"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/variable-jump/">#32 · Variable Jump &amp; Apex Hang-Time</a></b><br>
      <sub>Compare short and long jumps.</sub><br>
      <sub><a href="./docs/src/entries/variable-jump/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/corner-correction/"><img src="./docs/thumbs/corner-correction.jpg" width="260" alt="Corner Correction &amp; Ceiling Nudge"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/corner-correction/">#31 · Corner Correction &amp; Ceiling Nudge</a></b><br>
      <sub>Watch the jump near a corner.</sub><br>
      <sub><a href="./docs/src/entries/corner-correction/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/step-up-slopes/"><img src="./docs/thumbs/step-up-slopes.jpg" width="260" alt="Character Controller: Step-Up &amp; Slopes"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/step-up-slopes/">#30 · Character Controller: Step-Up &amp; Slopes</a></b><br>
      <sub>Compare motion over a step and slope.</sub><br>
      <sub><a href="./docs/src/entries/step-up-slopes/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/ik-foot-placement/"><img src="./docs/thumbs/ik-foot-placement.jpg" width="260" alt="Inverse Kinematics (IK) Foot Placement"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/ik-foot-placement/">#23 · Inverse Kinematics (IK) Foot Placement</a></b><br>
      <sub>Freeze a pose and compare foot positions.</sub><br>
      <sub><a href="./docs/src/entries/ik-foot-placement/">Code &amp; notes</a> · <a href="https://www.youtube.com/shorts/zf_NC2MWcvc">Short ↗</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/camera-spring-arm/"><img src="./docs/thumbs/camera-spring-arm.jpg" width="260" alt="Camera Spring Arm &amp; Wall Occlusion"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/camera-spring-arm/">#22 · Camera Spring Arm &amp; Wall Occlusion</a></b><br>
      <sub>Watch camera arm length.</sub><br>
      <sub><a href="./docs/src/entries/camera-spring-arm/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/animation-cancel/"><img src="./docs/thumbs/animation-cancel.jpg" width="260" alt="Frame Data &amp; Animation Cancel"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/animation-cancel/">#21 · Frame Data &amp; Animation Cancel</a></b><br>
      <sub>Compare the recovery phase.</sub><br>
      <sub><a href="./docs/src/entries/animation-cancel/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/hitboxes-iframes/"><img src="./docs/thumbs/hitboxes-iframes.jpg" width="260" alt="Hitboxes, Hurtboxes &amp; I-Frames"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/hitboxes-iframes/">#17 · Hitboxes, Hurtboxes &amp; I-Frames</a></b><br>
      <sub>Watch collision volumes during a roll.</sub><br>
      <sub><a href="./docs/src/entries/hitboxes-iframes/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/bullet-magnetism/"><img src="./docs/thumbs/bullet-magnetism.jpg" width="260" alt="Bullet Magnetism &amp; Aim Assist"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/bullet-magnetism/">#11 · Bullet Magnetism &amp; Aim Assist</a></b><br>
      <sub>Compare the demo counters.</sub><br>
      <sub><a href="./docs/src/entries/bullet-magnetism/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/camera-deadzone/"><img src="./docs/thumbs/camera-deadzone.jpg" width="260" alt="Camera Deadzone &amp; Look-Ahead"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/camera-deadzone/">#07 · Camera Deadzone &amp; Look-Ahead</a></b><br>
      <sub>Watch the background during reversals.</sub><br>
      <sub><a href="./docs/src/entries/camera-deadzone/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/fake-1hp/"><img src="./docs/thumbs/fake-1hp.jpg" width="260" alt="Fake 1 HP &amp; Death's Door"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/fake-1hp/">#06 · Fake 1 HP &amp; Death's Door</a></b><br>
      <sub>Compare the bar with actual HP.</sub><br>
      <sub><a href="./docs/src/entries/fake-1hp/">Code &amp; notes</a> · <a href="https://www.tiktok.com/@plgamedev/video/7713169501717531937">TikTok ↗</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/hitstop/"><img src="./docs/thumbs/hitstop.jpg" width="260" alt="Hitstop &amp; Game Juice"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/hitstop/">#05 · Hitstop &amp; Game Juice</a></b><br>
      <sub>Compare the impact pause and flash.</sub><br>
      <sub><a href="./docs/src/entries/hitstop/">Code &amp; notes</a> · <a href="https://www.youtube.com/shorts/WS8PTV8YxUg">Short ↗</a> · <a href="https://www.tiktok.com/@plgamedev/video/7713227660360535329">TikTok ↗</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/coyote-time/"><img src="./docs/thumbs/coyote-time.jpg" width="260" alt="Coyote Time &amp; Buffering"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/coyote-time/">#04 · Coyote Time &amp; Buffering</a></b><br>
      <sub>Test a jump just past the edge.</sub><br>
      <sub><a href="./docs/src/entries/coyote-time/">Code &amp; notes</a> · <a href="https://www.youtube.com/shorts/RsNwNSZVkN4">Short ↗</a></sub>
    </td>
  </tr>
</table>

### Enemy & Race AI (12)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/quadtree-racing/"><img src="./docs/thumbs/quadtree-racing.jpg" width="260" alt="Quadtree Racing"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/quadtree-racing/">#55 · Quadtree Racing</a></b><br>
      <sub>Run the first bend with large cells, then switch to Quadtree.</sub><br>
      <sub><a href="./docs/src/entries/quadtree-racing/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/creature-mirror-mind/"><img src="./docs/thumbs/creature-mirror-mind.jpg" width="260" alt="Creature training and decision trees"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/creature-mirror-mind/">#49 · Creature training and decision trees</a></b><br>
      <sub>Switch training targets and inspect the split.</sub><br>
      <sub><a href="./docs/src/entries/creature-mirror-mind/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/sound-propagation/"><img src="./docs/thumbs/sound-propagation.jpg" width="260" alt="Sound Propagation &amp; Acoustics"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/sound-propagation/">#39 · Sound Propagation &amp; Acoustics</a></b><br>
      <sub>Compare sound reach at the door.</sub><br>
      <sub><a href="./docs/src/entries/sound-propagation/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/offscreen-courtesy/"><img src="./docs/thumbs/offscreen-courtesy.jpg" width="260" alt="First-Shot Miss &amp; Off-Screen AI"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/offscreen-courtesy/">#38 · First-Shot Miss &amp; Off-Screen AI</a></b><br>
      <sub>Compare offscreen character behaviour.</sub><br>
      <sub><a href="./docs/src/entries/offscreen-courtesy/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/influence-maps/"><img src="./docs/thumbs/influence-maps.jpg" width="260" alt="Influence Maps &amp; Tactical Flanking"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/influence-maps/">#37 · Influence Maps &amp; Tactical Flanking</a></b><br>
      <sub>Observe decisions on the influence map.</sub><br>
      <sub><a href="./docs/src/entries/influence-maps/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/goap-planner/"><img src="./docs/thumbs/goap-planner.jpg" width="260" alt="GOAP — Goal-Oriented Action Planning"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/goap-planner/">#36 · GOAP — Goal-Oriented Action Planning</a></b><br>
      <sub>Change the world and inspect the plan.</sub><br>
      <sub><a href="./docs/src/entries/goap-planner/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/behavior-trees/"><img src="./docs/thumbs/behavior-trees.jpg" width="260" alt="Behavior tree and state machine"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/behavior-trees/">#26 · Behavior tree and state machine</a></b><br>
      <sub>Add an alarm and compare priorities.</sub><br>
      <sub><a href="./docs/src/entries/behavior-trees/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/utility-ai/"><img src="./docs/thumbs/utility-ai.jpg" width="260" alt="Utility AI and hysteresis"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/utility-ai/">#20 · Utility AI and hysteresis</a></b><br>
      <sub>Compare decisions with similar needs.</sub><br>
      <sub><a href="./docs/src/entries/utility-ai/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/ai-director/"><img src="./docs/thumbs/ai-director.jpg" width="260" alt="AI Director (L4D Pacing)"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/ai-director/">#12 · AI Director (L4D Pacing)</a></b><br>
      <sub>Track intensity and rest periods.</sub><br>
      <sub><a href="./docs/src/entries/ai-director/">Code &amp; notes</a> · <a href="https://www.youtube.com/shorts/67Ys3lmQm24">Short ↗</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/stealth-cones/"><img src="./docs/thumbs/stealth-cones.jpg" width="260" alt="Stealth Vision Cones (? → !)"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/stealth-cones/">#08 · Stealth Vision Cones (? → !)</a></b><br>
      <sub>Watch suspicion build.</sub><br>
      <sub><a href="./docs/src/entries/stealth-cones/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/rubber-banding/"><img src="./docs/thumbs/rubber-banding.jpg" width="260" alt="Rubber Banding"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/rubber-banding/">#03 · Rubber Banding</a></b><br>
      <sub>Watch the gap between cars.</sub><br>
      <sub><a href="./docs/src/entries/rubber-banding/">Code &amp; notes</a> · <a href="https://www.tiktok.com/@plgamedev/video/7712763365185047841">TikTok ↗</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/attack-tokens/"><img src="./docs/thumbs/attack-tokens.jpg" width="260" alt="Attack Tokens"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/attack-tokens/">#02 · Attack Tokens</a></b><br>
      <sub>Watch how many opponents act together.</sub><br>
      <sub><a href="./docs/src/entries/attack-tokens/">Code &amp; notes</a> · <a href="https://www.tiktok.com/@plgamedev/video/7712387575897476385">TikTok ↗</a></sub>
    </td>
  </tr>
</table>

### Pathfinding & Crowds (9)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/jump-point-search/"><img src="./docs/thumbs/jump-point-search.jpg" width="260" alt="Jump Point Search (JPS) vs A*"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/jump-point-search/">#42 · Jump Point Search (JPS) vs A*</a></b><br>
      <sub>Compare route costs and node counts.</sub><br>
      <sub><a href="./docs/src/entries/jump-point-search/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/formation-slots/"><img src="./docs/thumbs/formation-slots.jpg" width="260" alt="Formation Movement &amp; Squad Slots"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/formation-slots/">#41 · Formation Movement &amp; Squad Slots</a></b><br>
      <sub>Watch formation width at the gate.</sub><br>
      <sub><a href="./docs/src/entries/formation-slots/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/navmesh-funnel/"><img src="./docs/thumbs/navmesh-funnel.jpg" width="260" alt="NavMesh &amp; Funnel String-Pulling"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/navmesh-funnel/">#40 · NavMesh &amp; Funnel String-Pulling</a></b><br>
      <sub>Compare lengths through the same portals.</sub><br>
      <sub><a href="./docs/src/entries/navmesh-funnel/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/steering-avoidance/"><img src="./docs/thumbs/steering-avoidance.jpg" width="260" alt="Steering &amp; Obstacle Avoidance"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/steering-avoidance/">#29 · Steering &amp; Obstacle Avoidance</a></b><br>
      <sub>Watch reactions to obstacles.</sub><br>
      <sub><a href="./docs/src/entries/steering-avoidance/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/fog-of-war/"><img src="./docs/thumbs/fog-of-war.jpg" width="260" alt="Fog of War &amp; RTS Vision"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/fog-of-war/">#28 · Fog of War &amp; RTS Vision</a></b><br>
      <sub>Compare visibility and map memory.</sub><br>
      <sub><a href="./docs/src/entries/fog-of-war/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/quadtree-collisions/"><img src="./docs/thumbs/quadtree-collisions.jpg" width="260" alt="Quadtree and pair testing"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/quadtree-collisions/">#19 · Quadtree and pair testing</a></b><br>
      <sub>Compare the number of pair tests.</sub><br>
      <sub><a href="./docs/src/entries/quadtree-collisions/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/flow-field/"><img src="./docs/thumbs/flow-field.jpg" width="260" alt="Flow fields on a dynamic grid"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/flow-field/">#10 · Flow fields on a dynamic grid</a></b><br>
      <sub>Watch how the crowd routes around walls.</sub><br>
      <sub><a href="./docs/src/entries/flow-field/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/boids-flocking/"><img src="./docs/thumbs/boids-flocking.jpg" width="260" alt="Boids &amp; Flocking (3 Rules)"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/boids-flocking/">#09 · Boids &amp; Flocking (3 Rules)</a></b><br>
      <sub>Watch spacing and heading.</sub><br>
      <sub><a href="./docs/src/entries/boids-flocking/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/astar/"><img src="./docs/thumbs/astar.jpg" width="260" alt="A*, BFS and Dijkstra"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/astar/">#01 · A*, BFS and Dijkstra</a></b><br>
      <sub>Compare expanded tiles.</sub><br>
      <sub><a href="./docs/src/entries/astar/">Code &amp; notes</a> · <a href="https://www.tiktok.com/@plgamedev/video/7712035543835479335">TikTok ↗</a></sub>
    </td>
  </tr>
</table>

### World & Systems (3)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/winter-command/"><img src="./docs/thumbs/winter-command.jpg" width="260" alt="Winter Command"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/winter-command/">#54 · Winter Command</a></b><br>
      <sub>Order an assault in F2, then call the infantry back to cover.</sub><br>
      <sub><a href="./docs/src/entries/winter-command/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/chunk-streaming/"><img src="./docs/thumbs/chunk-streaming.jpg" width="260" alt="Chunk Streaming &amp; Hysteresis"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/chunk-streaming/">#46 · Chunk Streaming &amp; Hysteresis</a></b><br>
      <sub>Compare reloads along a boundary.</sub><br>
      <sub><a href="./docs/src/entries/chunk-streaming/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/object-pooling/"><img src="./docs/thumbs/object-pooling.jpg" width="260" alt="Object pooling and new allocations"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/object-pooling/">#27 · Object pooling and new allocations</a></b><br>
      <sub>Compare object creation after startup.</sub><br>
      <sub><a href="./docs/src/entries/object-pooling/">Code &amp; notes</a></sub>
    </td>
  </tr>
</table>

### Physics (3)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/soft-body-punch/"><img src="./docs/thumbs/soft-body-punch.jpg" width="260" alt="Soft-Body Punch"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/soft-body-punch/">#47 · Soft-Body Punch</a></b><br>
      <sub>Watch deformation in slow motion.</sub><br>
      <sub><a href="./docs/src/entries/soft-body-punch/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/structural-collapse/"><img src="./docs/thumbs/structural-collapse.jpg" width="260" alt="Structural Support &amp; Collapse Graph"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/structural-collapse/">#45 · Structural Support &amp; Collapse Graph</a></b><br>
      <sub>Check bridge support after removing a pillar.</sub><br>
      <sub><a href="./docs/src/entries/structural-collapse/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/fixed-timestep/"><img src="./docs/thumbs/fixed-timestep.jpg" width="260" alt="Physics steps and collision detection"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/fixed-timestep/">#33 · Physics steps and collision detection</a></b><br>
      <sub>At 15 Hz compare point and segment tests.</sub><br>
      <sub><a href="./docs/src/entries/fixed-timestep/">Code &amp; notes</a></sub>
    </td>
  </tr>
</table>

### Rendering (2)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/lod-billboards/"><img src="./docs/thumbs/lod-billboards.jpg" width="260" alt="Level of Detail (LOD) &amp; Impostors"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/lod-billboards/">#25 · Level of Detail (LOD) &amp; Impostors</a></b><br>
      <sub>Watch the valley triangle count.</sub><br>
      <sub><a href="./docs/src/entries/lod-billboards/">Code &amp; notes</a> · <a href="https://www.youtube.com/shorts/hOUrDx42y3M">Short ↗</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/frustum-culling/"><img src="./docs/thumbs/frustum-culling.jpg" width="260" alt="Frustum &amp; Occlusion Culling"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/frustum-culling/">#18 · Frustum &amp; Occlusion Culling</a></b><br>
      <sub>Compare visible object counts.</sub><br>
      <sub><a href="./docs/src/entries/frustum-culling/">Code &amp; notes</a> · <a href="https://www.youtube.com/shorts/l_eRN3RZUNM">Short ↗</a></sub>
    </td>
  </tr>
</table>

### Networking (4)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/snapshot-interpolation/"><img src="./docs/thumbs/snapshot-interpolation.jpg" width="260" alt="Snapshot Interpolation &amp; Jitter Buffer"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/snapshot-interpolation/">#44 · Snapshot Interpolation &amp; Jitter Buffer</a></b><br>
      <sub>Watch smoothness during packet loss.</sub><br>
      <sub><a href="./docs/src/entries/snapshot-interpolation/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/rollback-netcode/"><img src="./docs/thumbs/rollback-netcode.jpg" width="260" alt="Rollback Netcode (GGPO) vs Delay"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/rollback-netcode/">#43 · Rollback Netcode (GGPO) vs Delay</a></b><br>
      <sub>Compare response and correction at the same ping.</sub><br>
      <sub><a href="./docs/src/entries/rollback-netcode/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/client-prediction/"><img src="./docs/thumbs/client-prediction.jpg" width="260" alt="Client-Side Prediction &amp; Reconciliation"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/client-prediction/">#24 · Client-Side Prediction &amp; Reconciliation</a></b><br>
      <sub>Compare client and server motion.</sub><br>
      <sub><a href="./docs/src/entries/client-prediction/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/lag-compensation/"><img src="./docs/thumbs/lag-compensation.jpg" width="260" alt="Lag Compensation &amp; Server Rewind"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/lag-compensation/">#15 · Lag Compensation &amp; Server Rewind</a></b><br>
      <sub>Compare positions at different times.</sub><br>
      <sub><a href="./docs/src/entries/lag-compensation/">Code &amp; notes</a></sub>
    </td>
  </tr>
</table>

### Economy (3)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/god-game-sabotage-lab/"><img src="./docs/thumbs/god-game-sabotage-lab.jpg" width="260" alt="God-Game Sabotage Lab: Flatness, Mana &amp; Wait-Timers"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/god-game-sabotage-lab/">#51 · God-Game Sabotage Lab: Flatness, Mana &amp; Wait-Timers</a></b><br>
      <sub>Change one rule at a time and observe outcomes.</sub><br>
      <sub><a href="./docs/src/entries/god-game-sabotage-lab/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/parallel-god-universes/"><img src="./docs/thumbs/parallel-god-universes.jpg" width="260" alt="Mana costs on twin islands"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/parallel-god-universes/">#50 · Mana costs on twin islands</a></b><br>
      <sub>Compare surviving settlements and the percentage of land ruined after each attempt.</sub><br>
      <sub><a href="./docs/src/entries/parallel-god-universes/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/pity-timer/"><img src="./docs/thumbs/pity-timer.jpg" width="260" alt="Pity Timer &amp; Pseudo-Random Drops"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/pity-timer/">#14 · Pity Timer &amp; Pseudo-Random Drops</a></b><br>
      <sub>Compare dry streaks.</sub><br>
      <sub><a href="./docs/src/entries/pity-timer/">Code &amp; notes</a></sub>
    </td>
  </tr>
</table>

### Procedural worlds (4)

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/wfc-autotiling/"><img src="./docs/thumbs/wfc-autotiling.jpg" width="260" alt="WFC + 3D Autotiling"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/wfc-autotiling/">#52 · WFC + 3D Autotiling</a></b><br>
      <sub>Connect two towers over a canal. Look for red marks where the roof ridges break.</sub><br>
      <sub><a href="./docs/src/entries/wfc-autotiling/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/viscous-mud-island/"><img src="./docs/thumbs/viscous-mud-island.jpg" width="260" alt="Viscous Mud Sediment: Smooth Rivers &amp; Basalt Dams"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/viscous-mud-island/">#48 · Viscous Mud Sediment: Smooth Rivers &amp; Basalt Dams</a></b><br>
      <sub>Compare replays on the same slope.</sub><br>
      <sub><a href="./docs/src/entries/viscous-mud-island/">Code &amp; notes</a></sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/wfc-island/"><img src="./docs/thumbs/wfc-island.jpg" width="260" alt="Wave Function Collapse (WFC)"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/wfc-island/">#16 · Wave Function Collapse (WFC)</a></b><br>
      <sub>Check adjacent tile edges.</sub><br>
      <sub><a href="./docs/src/entries/wfc-island/">Code &amp; notes</a></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://gamedevpl.github.io/gdc/bsp-dungeon/"><img src="./docs/thumbs/bsp-dungeon.jpg" width="260" alt="BSP dungeon and corridor tree"></a><br>
      <b><a href="https://gamedevpl.github.io/gdc/bsp-dungeon/">#13 · BSP dungeon and corridor tree</a></b><br>
      <sub>Check whether the exit is reachable.</sub><br>
      <sub><a href="./docs/src/entries/bsp-dungeon/">Code &amp; notes</a></sub>
    </td>
  </tr>
</table>

<!-- catalog:end -->

---

## Controls

| Input | Action |
| --- | --- |
| **`WASD` / Arrows** | Move, drive, run, or steer |
| **`Space` / Left-Click** | Primary action (jump, attack, fire, nitro, paint walls, smash blocks) |
| **`T`** | Scene-specific comparison where available. Check the displayed controls. |
| **`X`** / **`V`** | Scene-specific controls such as overlays or test scenarios |
| **`[` / `]`** | Previous / next diorama across all 55 |
| **Right-Drag / Scroll** | Orbit 3D diorama / zoom |
| **`P`** · **`R`** · **`M`/`B`** | Pause · reset · SFX / ambient audio |

---

## Running locally

Plain ES modules and raw WebGL2 inside `docs/` — no build step required:

```sh
python3 -m http.server 8092 --directory docs
```

Then open <http://localhost:8092/>. Append `?hud=0` for clean recording capture or `?lang=pl` for Polish.

---

## More interactive labs from [gamedev.pl](https://www.gamedev.pl)

- **[FX Lab](https://github.com/gamedevpl/fx-lab)** — 34 interactive WebGL2 & WebGPU graphics-effect sandboxes (including the 28 Game Art Styles Switcher)
- **[Lumen Lab](https://github.com/gamedevpl/silnik3d-od-zera/tree/main/docs/lumen-lab)** — 40 years of light and shadow in one single WebGL2 scene
- **[Neon Canal (Demko)](https://github.com/gamedevpl/silnik3d-od-zera/tree/main/demko)** — 3D C++ / WebAssembly / Metal neon racer
- **[Silnik 3D w C++ od zera](https://github.com/gamedevpl/silnik3d-od-zera)** — building a 3D C++ & OpenGL engine from an empty folder

## License

MIT — see [LICENSE](./LICENSE).


## Maintaining the lessons

Edit `docs/src/catalog.js` and `docs/src/lessons.js` together. The catalog cards above are generated from these files. Step definitions pair an action with an observable scene field. Run `node scripts/sync-catalog.mjs` after changing the catalog. GitHub Pages serves the committed files directly.

- `node scripts/sync-catalog.mjs --check` verifies route metadata and entry counts.
- To refresh the social preview, capture [the cover](./scripts/cover.html) at 1200 × 630 CSS pixels and save it as `docs/thumbs/og.jpg`. Bump its image query in `docs/index.html`.
- `node --test tests/*.test.mjs` runs deterministic search, autotiling, constraint and picking checks.
- With Python Playwright and Chromium available, run `python tests/catalog.py` for all routes and `python tests/labs.py` for the controlled experiments.

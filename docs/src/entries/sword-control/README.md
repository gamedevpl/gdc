<div align="center">

# Knight Arena

[Play lesson #53](https://gamedevpl.github.io/gdc/sword-control/) · [Wersja PL](https://gamedevpl.github.io/gdc/sword-control/?lang=pl) · [Interactive demo](https://gamedevpl.github.io/gdc/sword-control/?demo=1) · [Practice](https://gamedevpl.github.io/gdc/sword-control/?duel=0&guard=0) · [All 53 GDC mini-games](../../../../README.md)

<img src="../../../thumbs/sword-control.jpg" width="760" alt="A bearded warrior in an open helmet faces a tusked boar warrior in the courtyard">

</div>

The player wears a light cuirass, leather trousers and an open helmet. The rival starts with a hatchet and a free off hand. The [character meshes](./fighters.js) attach to the same skeleton as the replay. The boar warrior has a bristled mane, a snout, tusks, cloven hooves and a short tail.

The warrior has two independent inputs. One moves the body, the other steers the arm. Where they meet the opponent depends on the motion of both characters, their equipment and which parts of their armour remain attached.

This is an original experiment inspired by the [control schemes in Die by the Sword](https://retrogamer.biz/wp-content/uploads/2016/03/die_by_the_sword_manual.pdf#page=12), [Jamie Fristrom's account of the prototype and animation system](https://media.gdcvault.com/GD_Mag_Archives/GDM_January_1999.pdf#page=45) and the [character and equipment selection in Limb from Limb](https://www.mogelpower.de/manuals/Die_by_the_Sword_Limb_from_Limb_Handbuch.pdf#page=6). The characters, scenery, animations, mapping of the pointer, timing, damage rules and AI are specific to this lab.

The [manual calls the control scheme VSIM, or Virtual SIMulation](https://retrogamer.biz/wp-content/uploads/2016/03/die_by_the_sword_manual.pdf#page=37). The arena interprets the published controls in a new simulation. It includes a variation on the [two-arm keyboard mode](https://retrogamer.biz/wp-content/uploads/2016/03/die_by_the_sword_manual.pdf#page=43). The game uses its own dynamics and a short recorder in place of a separate move editor.

## Start here

Select **Armoury** to change the default longsword and shield, and the arrows beside **Opponents** to pick one, two or three boars. All selected opponents start together. One boar takes the lead while the others circle, adjust their routes around the ruins and take over as the leader recovers. The count at the top shows how many are still standing. Defeat the last one to win. **Practice** keeps a single training partner.

Choose **Fight** to start. Open **Controls and lesson** to pause the simulation, read the guide, change input mode or switch to **Practice**. Close it with Escape or **Close**. **Armoury** holds the two loadouts, with advanced options under **Physics and controls**. **Watch demo** opens a recording. In demos and replays, expand **Analysis** for event markers, inspection, gesture capture and equipment comparisons.

## Try the movement controls

In **Practice**, hold Space until the knees bend. Release it and tap again in mid-air for one flip. With the UIO layout, try turning with A/D, stepping with Q/E or changing the arm position in flight. With the QWE layout, turn with the left and right arrows and sidestep with J/L. Open [Jump and flip](https://gamedevpl.github.io/gdc/sword-control/?demo=jump) for a half-speed example. **Takeoff** and **Flip** seek to the recorded inputs. [Upside down](https://gamedevpl.github.io/gdc/sword-control/?demo=jump&moment=flip) pauses halfway through the rotation. In QWE, try holding E and switching to Q during the flip. Hold the down arrow as you start the flip to rotate backwards.

The [movement table](https://retrogamer.biz/wp-content/uploads/2016/03/die_by_the_sword_manual.pdf#page=12) and [camera controls](https://retrogamer.biz/wp-content/uploads/2016/03/die_by_the_sword_manual.pdf#page=23) informed the bindings. The [original defaults to Arcade](https://retrogamer.biz/wp-content/uploads/2016/03/die_by_the_sword_manual.pdf#page=35). This lab starts in VSIM + IK. On a keyboard you turn manually unless you enable **Auto-face**. The touch pad uses auto-facing by default. The arena has four stone columns and two low platforms. Jump onto a platform and walk off the edge. Press R to watch from above.

## Read a swing

The trail widens as swing power rises. Its width uses the same scale for every swing. The gold section marks the strongest part of that swing and the diamond marks the first sample at maximum power. **Inspect** and **Replay** also show how many milliseconds into the swing it peaked. **MAX** is a relative score from 0 to 100. It tracks tip movement relative to the hips, including body turns and flips with the arm held still. The score also accounts for the distance travelled, arm strength and equipment. Walking or jumping without rotation or arm input leaves MAX at zero. In **Inspect** or **Replay**, a cyan ring and a second score show where and how strongly the swing made contact. The two markers can be separated in space and time. **MAX** in the replay controls seeks to the strongest recorded swing. **Contact** seeks to the first collision.

The [original manual](https://retrogamer.biz/wp-content/uploads/2016/03/die_by_the_sword_manual.pdf#page=13) describes health bars and a damage display. This lab keeps the silhouettes visible throughout a duel. **Inspect** (V) reveals health, damage numbers and the opponent's current action on a wide screen. The overall health counter can still end a round by knockout. Even at minimum local durability, losing the head requires a sufficiently strong, uninterrupted swing in the current exchange.

## Compare balance and contact

Open [Sword · edge](https://gamedevpl.github.io/gdc/sword-control/?demo=edge&moment=balance) and switch the demo menu to [Sword · flat](https://gamedevpl.github.io/gdc/sword-control/?demo=flat&moment=balance). The other pair compares [Hatchet · edge](https://gamedevpl.github.io/gdc/sword-control/?demo=blade&moment=balance) with [Hatchet · poll](https://gamedevpl.github.io/gdc/sword-control/?demo=back&moment=balance). Each pair shares one input recording apart from the roll of the model. Select **Contact** for the first collision or **Balance** to pause during the catch. Switching between these four recordings at the balance frame preserves that pause. The gold ring follows the first foot to move. Cyan marks the other foot. Inspect adds the predicted position over the floor.

In **Active physics**, a sufficiently large disturbance interrupts the current action for either character. The rig shifts its weight, plants one foot and moves the other, then draws the second foot under the body. A blocked step or a larger displacement can make the knees buckle. Light contact can leave the character in control. A disturbance in flight waits until landing. **Classic** keeps the simpler response.

The game gives different contact classes distinct sounds and effects. Flat and blunt contacts cause less local damage, can force a longer recovery and cannot detach a part. The large axe has two edges. The simulation uses simplified collision shapes and game-specific scores.

## Watch a reaction

Select **Demo** or open the demo link and press **Play**. The simulation runs at half speed. Pause at **Contact**. Look for the purple arm on the silhouette. Advance by one second or drag the timeline to see the shield fall. The gold **Force** bar reports the remaining strength of that limb. Purple **Signal** shows how much control the character has over it at this instant. Either knight can encounter the same effects.

In **Practice**, leave the rival's shield off, select **Arcade** and press Enter once. Wait three seconds. Compare the hand while it hangs loose and after the signal returns. The strength penalty lasts for the rest of the round. These values model fictional motor impairments in a game. There is no anatomical targeting or clinical injury prediction.

The demo menu includes the four comparisons above and ten more recordings. Press **Play** to watch. In the combat recordings, use **Contact** to pause at the first contact.

| Recording | What to watch or listen for |
| --- | --- |
| [Boar counter](https://gamedevpl.github.io/gdc/sword-control/?demo=counter) | Watch the clash and four hits, or [pause on the knockout](https://gamedevpl.github.io/gdc/sword-control/?demo=counter&moment=ko). Both players' inputs are recorded. **MAX**, the trail and **Save gesture** follow the boar. The simulation computes the impacts and fall. A knockout at 100/100 power counts as a critical hit with no damage bonus. |
| [Four cuts and a flip](https://gamedevpl.github.io/gdc/sword-control/?demo=combo) | Follow the disarm and the reversal. [Pause upside down](https://gamedevpl.github.io/gdc/sword-control/?demo=combo&moment=flip) at the fourth contact, or choose **Save MP4** for the complete sequence. |
| [Pressure](https://gamedevpl.github.io/gdc/sword-control/?demo=press) | The arm continues to receive input. The blade slides along the contact surface while the hit counter stays at zero. |
| [Jump and flip](https://gamedevpl.github.io/gdc/sword-control/?demo=jump) | Follow the knees, the takeoff, the mid-air turn and the landing. During the flip the steering target moves to the right, then back towards centre. Arm controls stay relative to the rotating body. Active physics carries the previous arm velocity into the next frame and the elbow bends near the floor. |
| [Flip with fixed arm input](https://gamedevpl.github.io/gdc/sword-control/?demo=spin&moment=peak) | The arm target stays fixed. The gold diamond marks MAX from the flip alone. [View the full trail](https://gamedevpl.github.io/gdc/sword-control/?demo=spin&moment=trail) and press **MAX** to return to the peak. |
| [One leg](https://gamedevpl.github.io/gdc/sword-control/?demo=hop) | The boar warrior keeps hopping after coming to a stop. Follow the remaining hoof and the bend of the knee on landing. |
| [Steel on steel](https://gamedevpl.github.io/gdc/sword-control/?demo=steel) | A high ring as the two blades meet. |
| [Steel on shield](https://gamedevpl.github.io/gdc/sword-control/?demo=shield) | A shorter metallic knock over a dull thump. |
| [Shield on shield](https://gamedevpl.github.io/gdc/sword-control/?demo=shields) | Both fighters give ground. The low clank plays once while the shields stay pressed together. |
| [Duel](https://gamedevpl.github.io/gdc/sword-control/?demo=1) | Compare a temporary loss of control with the eventual loss of the arm. |

## Play a round

1. Open **Armoury**. Choose a long or short sword, hatchet or battle axe for each side. Toggle shields independently and choose a boarling, boar warrior or great boar as the rival. Use the gold arrows to cycle through equipment and select a shield to toggle it. Both fighters automatically share the large axe between their hands when the other hand is free. Independent hand input releases the grip. A free arm follows the stride, swing and changes in balance. **Confirm** saves the selection before a duel. **Cancel** returns to the previous state.
2. Select **Fight**, press Enter or use Start on a gamepad. Movement, jumping and clicking on the arena leave the opening screen in place. The opponent can give ground, circle, feint, recover and take a route around a column. In **VSIM + IK** (called Freehand with Classic physics), move the mouse across the scene without pressing a button. Hold the left mouse button to block. In Arcade, click high, in the middle or low to choose a preset movement.
3. Watch the two small silhouettes above the arena. Gold and orange show local damage. A dark segment is gone. Losing an arm drops the attached item and removes it from contact tests. A knight with one leg keeps hopping in place, and losing the weapon arm leaves the other arm available for a shove. Losing the head or both arms ends the round, as does running out of health.
4. **Replay** records the current round's input at 120 Hz and plays it back at half speed. Scrub or use **Contact** and **+1 s** to inspect the first collision and its aftermath. Choose **Change gear**, alter one option, then choose **Compare**. The first-contact comparison shows which fighter and which part were involved. Return to the game to recover the original fight. Starting a new round clears the recording.

With active physics, the boar carrying a hatchet and no shield can switch to a [counter sequence](./counter.js) after a clash, a stumble or a missed swing. The boar chooses a route from the fighters' positions and can attempt up to four swings. Each follow-up requires a fresh, substantial hit. Blocking, stepping away or knocking the boar off balance can end the sequence. The [counter demo](https://gamedevpl.github.io/gdc/sword-control/?demo=counter) records both fighters' inputs. Normal replays record the player's inputs and reproduce the rival's decisions during simulation.

## Save a finish

After a round, the **Opponents** arrows set the count for the next duel. **Replay** and **Save MP4** below the menu keep the original lineup. Space and taps on the floor leave the result intact. Choose **Rematch** or wait 1.25 seconds and press Enter or the gamepad Start button. Opening **Armoury** and cancelling preserves the recording.

After a win or a loss, choose **Replay** to watch the finish at half speed. The slider still covers the full round. **Finish** jumps back to four seconds before the result, or the start of a shorter fight. Pause to see the trail and contact markers. Try the [finish demo](https://gamedevpl.github.io/gdc/sword-control/?demo=finish).

Choose **Save MP4** from the result screen or the replay. Preview the clip, then choose **Download MP4** before starting a new round. The clip includes the landing even when you start the export immediately. Rendering stays on your device and requires WebGL2 and WebCodecs with H.264 and AAC encoding. If encoding is unavailable you can still replay the round.

## More experiments

- In the demo, select **Change gear**, switch from **Active physics** to **Classic** and replay. Classic keeps the IK reference pose and uses the original, smaller limb damage limits. Active physics makes the body follow through, lose balance, take a recovery step and fall under gravity.
- In a manual recording, stop the timeline after a gesture and select **Save move**. This keeps up to one second of both arm inputs, reach and block. Press **L** (or **Y** on a 3×3 layout) while moving to repeat the gesture with different footwork. Saving another gesture replaces it. Reloading clears it.
- In Arcade, give the rival a shield and click at the centre of the arena. Replay it with the rival's shield removed. Watch the shield outline and the state of the arm.
- Compare a boarling and a great boar using the same recording. Their heads, torso and individual limb volumes follow their different proportions.
- In Practice, switch off the rival's shield. Hold a steady arm position, then compare the same recording with **Moving rival** enabled. The simulation measures relative motion at the point of contact. The practice partner keeps its general health and can still lose limbs or be knocked out by the other round-ending conditions.

## Controls

Open **Controls** to choose a keyboard layout. The browser remembers a manual selection. An explicit link takes priority. **Auto** starts with UIO on a Mac with a mouse or trackpad and with the numpad elsewhere. A [numpad key event](https://developer.mozilla.org/en-US/docs/Web/API/UI_Events/Keyboard_event_code_values) switches Auto to the numpad for this session. The lab cannot tell whether a physical keypad is attached before you use it. A physical numpad works in every layout.

| Layout | Top / middle / bottom rows | Forward and back | Turn | Sidestep |
| --- | --- | --- | --- | --- |
| [QWE](https://gamedevpl.github.io/gdc/sword-control/?keys=left) | Q W E / A S D / Z X C | ↑ ↓ | ← → | J L or comma and period |
| [UIO](https://gamedevpl.github.io/gdc/sword-control/?keys=right) | U I O / J K L / M , . | W S | A D | Q E |
| [789](https://gamedevpl.github.io/gdc/sword-control/?keys=digits) | 7 8 9 / U I O / J K L | W S | A D | Q E |
| [Numpad](https://gamedevpl.github.io/gdc/sword-control/?keys=pad) | 7 8 9 / 4 5 6 / 1 2 3 | W S | A D | Q E |

In the diagram, each row follows the corresponding numpad row, including the downward direction on both 5 and 2. In Arcade the middle row selects three motions and the bottom row selects three blocks. With **Both arms** enabled, the left column starts control of the left arm.

Use Space to jump, N to extend, Shift to block, H to select the other arm, slash to stow, the semicolon key for replay and Y for a saved gesture on all three compact layouts. In QWE, I crouches, K also extends and O switches between practice and a duel. In UIO, M belongs to the grid. Use the SFX button for sound.

The full table below uses the numpad layout.

| Input | Effect |
| --- | --- |
| Hold [ or ] | Roll the model by 90° or 180°. Release to return. Replay and Save move include roll. |
| Mouse, arrows or numpad 1–9 | Freehand arm control. Releasing the direction keys returns the arm to its resting pose. |
| Hold H and move the mouse or use a direction key | Position the second arm. Combine with block to move the shield. |
| Both arms in Armoury | Start with 1, 4 or 7 for the left arm. Other directions start with the right. Keep one key down during a change of direction to keep the same arm. The mouse can guide the right arm while the keypad drives the left. |
| Relative mouse in Armoury | Click in the arena to capture the cursor. Escape releases it. If capture is unavailable, mouse deltas work within the canvas. |
| Right click or numpad / | Stow or draw the equipped item. |
| W / S | Move forward or back |
| A / D | Turn in place or while moving. With optional Auto-face, circle the rival instead. |
| Q / E | Step sideways. Double-tap W, S, Q or E for a quick step. |
| F / R | Toggle follow view behind the knight / toggle overhead view |
| Space or J | Hold to crouch, release to jump. Press again in mid-air for a flip. Hold S when starting the flip to rotate backwards. |
| Caps Lock or C | Toggle crouch with Caps Lock or hold C. Neither triggers a jump on release. |
| Z or numpad 0 | Extend the arm in Freehand |
| Left mouse in Freehand, Shift or numpad Enter | Hold to block |
| Arcade | Click at the desired height. Enter plays the middle motion. Numpad 4–6 select low, middle or high motions. Numpad 1–3 hold the corresponding blocks. |
| T / X | Switch control mode / switch between practice and a duel |
| G / K / L | Armoury / replay / repeat the saved gesture. Escape leaves the panel. |
| V or numpad + | Inspect health, contact volumes, peak and contact scores, motion trail and arm position. In Freehand the cross marks the target and the dot shows the resulting direction after physical deflection. |
| Twin-stick gamepad | Left stick moves. D-pad left/right turns. Right stick guides the arm. Left and right shoulders block and extend. Start begins the round. A triggers an Arcade attack, B crouches and jumps, X selects the other arm, Y toggles stow. |
| Two-axis joystick | Stick guides the arm. Buttons 1–5 control crouch, stow, start, block and reach. Use the keyboard for movement if the device has no directional buttons. Mapping depends on the browser. |
| Right drag / wheel | Orbit / zoom with a free cursor |
| P / Shift+R | Pause the whole lab / reset with current equipment |
| Touch | Move with the left pad and drag on the scene with another finger. Hold Block for defence. Hold Jump to crouch, release to jump and tap in the air to flip. Tap the arena at different heights in Arcade. |

Copy link preserves the starting options, including the equipment. It omits the recording. The URL accepts `keys=auto`, `keys=left`, `keys=right`, `keys=digits` or `keys=pad`, as well as `duel=0`, `free=1` (manual turning), `free=0` (auto-face), `arcade=1`, `trace=1`, `weapon=short`, `enemy=axe`, `shield=0`, `guard=0`, `build=squire`, `moving=1`, `active=0`, `dual=1`, `relative=1` and `demo=1`. See [equipment.js](./equipment.js) for the full selection.

## Implementation

- The [round menu](./lobby.js) uses [Cinzel](./vendor/cinzel/LICENSE) served locally from the Fontsource variable package. The lesson card and control dialog belong to [the arena menu](./menu.js).

- [Input and camera](./index.js) map the pointer to two normalized coordinates inside the available play area. A damped spring drives the arm. Arcade supplies a timed sequence to the same spring.
- [Input mappings](./input.js) turn analog, mouse and keyboard gestures into commands. [Active physics](./motors.js) drives up to 16 mass points per character toward IK targets at 120 Hz. Damped position controllers, segment length constraints and floor contact produce the final pose. Interruption reduces the drive of the affected limb, letting gravity take over. Support feet stay planted between steps. Chest displacement feeds back into the next step. At the end of the round, the losing character’s drives switch off. The solver approximates joints with distances and omits body self-collision, so overlaps are possible.
- [Balance](./balance.js) estimates support from the feet, a weighted position of three torso and head nodes and their motion. It selects a foot and a destination constrained by the terrain. The landing interpolates between joint targets and the solver pins the supporting foot. [Contact surfaces](./faces.js) share an orientation with the rendered geometry. The axe uses several capsules. The sword uses a single capsule with a directional surface test.
- [Terrain](./terrain.js) supplies the obstacle footprints used for rendering, movement, collision and route selection. [Swing tracking](./swing.js) samples the predicted pose before collision correction. It subtracts translation, restarts on a reversal and freezes the peak at the first contact.
- [Simulation](./model.js) advances at 120 Hz. The [contact solver](./contacts.js) subdivides each step by relative travel. It projects the grip and tip out of body capsules, the opposing segment and shield discs, then feeds the corrected pose back to the arm. Physical resistance continues during the damage cooldown. A new impact requires separation. Moving shields can displace both characters. A projected yellow marker in Inspect follows the point of contact.
- The mesh and collision volumes share a skeleton. Rounded segments and upright shield discs approximate the visible shapes. Closely packed parts may still overlap slightly, especially around a moving rim or between two limbs.
- [Replay](./replay.js) feeds the saved commands to a fresh simulation. Replaying a different setup can change subsequent AI movement, collision timing and the outcome. Rewinding re-simulates from the start.
- [Video export](./export.js) runs an independent copy of the input recording. A separate camera renders 1280 × 720 at 30 fps without the interface. An offline mix uses the simulation events and the game's own samples. The browser loads [mp4-muxer 5.2.2](https://www.npmjs.com/package/mp4-muxer/v/5.2.2) only for export ([MIT license](./vendor/mp4-muxer.LICENSE)).
- [Geometry](./geometry.js) builds the original arena and places both characters. Detached pieces preserve the pose at separation and tumble until they settle. They are scenery from that point on. [WebGL2](./renderer.js) handles lighting, shadows and trails. [HUD](./hud.js) and [menus](./panels.js) adapt to the available space.
- [Sound design](../../../../scripts/render-knight-sfx.mjs) mixes [five original ElevenLabs Sound Effects v2 takes](../../../../media/knight-arena/) into a single [bite, crunch and tear](../../../assets/sfx/knight_chomp.mp3). The bite starts on contact. A fibrous pull comes in after 195 ms, followed by a short rip and a final snap at 486 ms. This replaces the regular impact. A helmet uses a lower pitch. First ground contact triggers the separate [procedural armour clatter](../../../assets/sfx/knight_scatter.mp3). Scrubbing is silent. Run `node scripts/render-knight-sfx.mjs` with FFmpeg on the path to rebuild both samples offline.

## Further reading

[Stable Proportional-Derivative Controllers](https://sites.cc.gatech.edu/home/turk/my_papers/stable_pd.pdf) discusses stable tracking of reference poses. [NaturalMotion’s account of Euphoria](https://mcvuk.com/development-news/ecstatic-movement-naturalmotion-on-euphoria/) describes responsive character behaviours. [PRIMAL, ICCV 2025](https://openaccess.thecvf.com/content/ICCV2025/papers/Zhang_PRIMAL_Physically_Reactive_and_Interactive_Motor_Model_for_Avatar_Learning_ICCV_2025_paper.pdf) covers learned physical reactions. This browser lab uses its own deterministic controller, with no Euphoria runtime, motion dataset or trained policy.

## Development

Serve the repository with `python3 -m http.server 8092 --directory docs` and open [the local lab](http://localhost:8092/sword-control/). Run `node --test tests/sword-control.test.mjs` for deterministic checks. Browser exercises live in [tests/labs.py](../../../../tests/labs.py). To render a round, download the MP4 and check the streams with FFmpeg and ffprobe, run `python3 tests/arena_mp4.py` with Playwright WebKit or add `--browser chrome` to use an installed Chrome.

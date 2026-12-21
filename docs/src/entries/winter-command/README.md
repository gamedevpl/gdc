# Winter Command · Przełamanie · #54

[Open the lab](https://gamedevpl.github.io/gdc/winter-command/) · [All 55 GDC mini-games](https://gamedevpl.github.io/gdc/)

![Winter Front through the reconnaissance drone](../../../thumbs/winter-command.jpg)

**Three battles, each starting at 05:45.** Press **Start** to watch the opening or **Plan while paused** to issue orders first. P or Space toggles pause. Press Home to see all 108 sectors on the six by four kilometre map.

| Stage | Objective | Opening move |
| --- | --- | --- |
| 1 · Trench | Capture F2 and hold it for 15 consecutive seconds. | Aim rockets at the marked western trench, confirm with Enter and press 2 to assault. A third platoon follows the first two. |
| 2 · Village | Start with F2, take G5 and hold both for 20 consecutive seconds. | Scout west of G5 with V. Fire on the approaching column, then order the assault. |
| 3 · Full front | Control at least five sectors in D–I at 15:00, including three in D–G. | Check the map and deploy reserves to gaps in the line. |

Each win unlocks the next battle. In the first two stages, losing a required sector resets the hold timer. Complete the hold by 15:00. **Resume battle** restores orders, camera, drone losses, battery levels and replacement flights from this browser. Restarting clears the current battle save and keeps unlocked stages.

### Przełamanie / Breakthrough

During the first guided rocket strike, tapping inside the marked 18 m radius locks the salvo to the trench. Outside the circle and after the tutorial strike, the mark stays where you put it. A tank can suppress defenders but only infantry hold a sector. The red force probes one approach, attacks another and chooses where to commit its reserve as the front changes.

### Armour and air defence

Press **3** or the truck icon to open reserves. The upper row sends a tank, mobile SAM or supply truck from HQ. The count on each button is the reserve still available. The readout shows travel time, deployed tanks, remaining infantry AT rounds and deployed SAMs in the selected sector.

- **Tanks** prioritise hostile armour and switch to explosive rounds against exposed infantry. The front plate is stronger than the sides and rear. In the village mission the first tank leads the G5 column.
- **Carriers** wait for their squad to clear the ramp, advance in turns and cover the infantry with bursts. Assault lets them move farther. Penetrating hits can make them reverse, slow them down, disable a gun or leave a wreck. Dismounted soldiers survive the loss of their carrier unless hit separately.
- **Infantry** carry two anti-tank rockets per eight-person section. The operator needs a clear shot and a moment to aim. Smoke, suppression or a casualty can break the shot. A deployed supply truck brings up to six artillery rounds and repairs surviving vehicles in its sector.
- **SAM** starts near G2 in the first battle and H5 in the other two. One more is available from HQ. Press **Home** to see the outer radar ring and inner engagement ring. Radar reports approximate aircraft positions only. The battery reloads for 32 seconds. Support platoons can engage low helicopters at short range.
- **Air attacks** can turn away under fire or go down before release. Bombs already dropped keep falling. Enemy launchers also defend their surroundings and can cut an FPV link. Scout them before committing aircraft or project electronic warfare into the target sector.

| Order | Availability | Effect |
| --- | --- | --- |
| Smoke | Every 65 s | A moving screen obscures both sides for 32 s. |
| Fortify | Every 74 s | Keep infantry in place on defence for 12 s to build a barricade and lay five mines. Explosions can clear the position. |
| Jam | Every 90 s | Select a sector with deployed infantry or within friendly radar reach. For 42 s the jammer disrupts enemy targeting and shields friendly aircraft and drones. Losing its transmitter ends the effect early. |

In **G5**, zoom in on the western farmhouse to see the firing positions. The roof opens for inspection. A strike on the eastern bridge can hold up approaching convoys for up to 36 seconds. A supply truck at the crossing shortens the repair. During the snowstorm and at dusk, press **T** or tap the eye for a thermal view. Thermal optics see through smoke. Troops still need a clear line of sight.

At the end, the graph tracks sectors held in D–I and the subset in D–G. Casualty and wreck counts cover both sides. Replay the orders from the opening or just the final minute. The camera remains free. The replay stays in memory until reset. It records player commands, so camera motion and frame timing can differ.

**REC** saves up to 15 seconds of the camera view with the game’s stereo mix on supported browsers. It includes thermal optics on WebGPU and WebGL2 and leaves out the command panel. Unmute the game before recording to hear the action.

Use `?battle=storm` for Burza or `?battle=classic` for the original scenario. For headless campaign tests use `new Operation({ stage: 1 })` with stage 1, 2 or 3. Use `new Operation({ storm: true })` for Burza and `new Operation()` for classic. The simulation uses one-second decisions and continuous movement and shot times. A module worker predicts dismount routes and reconstructs replays. The live simulation computes missing or invalidated routes itself. Run `node --test tests/winter-*.test.mjs` from the repository root.

### Burza

Press **C** to toggle automatic observation. While active, the [director](director.js) moves the drone **and selects the sector** at the next attack or engagement. It issues no orders. Movement, aiming or giving an order returns control to you. Tap a report to visit a specific fight.

Press **F** for all six support options. Each has a separate timer. After choosing a weapon, mark the ground and confirm with Enter or the burst icon.

| New support | Time from confirmation | Effect |
| --- | --- | --- |
| Rocket salvo | 12–16 s | Four waves of three walk across the target. Each rocket lands separately. Cancelling after the first hit stops the remaining rounds and keeps the reload timer. |
| Attack helicopter | 11–13 s and 18–20 s | A narrow run, a banked turn and a second run from the opposite direction. |
| FPV | 8 s | Tracks the closest **spotted** enemy vehicle or launcher within 52 m of the mark. With no lock it hits the mark. A moving target may leave the area checked for friendly fire. |

**Against vehicles.** Shells and rockets land where the reticle shows, even if the column drives away. Mark a stop or lead a moving column by the displayed delay. The FPV can track a single moving vehicle. Blast damage starts at the edge of the hull and adds up across rounds. Look for a brief **!** on a damaged vehicle, a slashed circle on a disabled turret and **×** on a wreck. Troops already in the trench survive hits on their empty transports unless the blast reaches them.

**Counter the launchers.** An incoming warning alone gives no firing position. Scout the battery or move observers within sight. When a spotted launcher prepares rockets, tap its report to see its position. If the FPV is ready, check the mark and press Enter. Destroying a launcher permanently silences that site. Rockets already airborne still land. The three sites are in D2, E5 and D7. Watch for secondary explosions near burning vehicles and ammunition.

In Burza, troops on the move stop and face the nearest visible opponent within seven metres. Sentries holding a post react out to ten metres and can interrupt a long-range firing pause once their rifle is ready. In F2, shelling alone can only shift control partway. If defenders still hold their trench, two opposing infantry must reach its floor to complete the capture. Smoke, obstructions, suppression and weapon recovery still matter. The two sides use staggered positions when entering the same trench. The classic simulation retains its original targeting rules. Stationary troops near an exposed grenade interrupt their fire and duck before impact. After the final run or a cancellation, helicopters, strike aircraft and scouts continue flying until they pass the map boundary.

A nearby soldier can pull a pinned squadmate back if both are caught in the same blast and have a clear path behind them. Look for the drag mark in the snow. A new burst can also stop a pair before they cross a breach. A pinned runner can sidestep into cover if the terrain shields the new position from the shooter. As the runner recovers, a teammate can stop and return fire. A deployed machine gun can cover a nearby post. Infantry check the first ten metres of each shot for friendly troops, including anyone crossing between rounds.

Convoys brake for the vehicle ahead and look for a clear verge around parked hulls. On short approaches they adjust their unloading point so later platoons can dismount. A sector left with machine guns alone reports **Infantry needed**. Send a line platoon to hold it.

Both sides can fire three-round mortar missions from deployed pairs. Escorts can attack parked armour, and the enemy can divert a garrison to contest a weak position. The first capture of each scoring sector replenishes up to three artillery rounds, capped at 24. An assault ordered after a nearby strike waits through the last wave, including the helicopter's return pass.

### Fog of war

The map shows the terrain. Shaded areas are outside estimated observation range. **Zooming in by itself reveals nothing.** A SPOT feed needs a nearby friendly post, escort vehicle or headquarters. A camera handover, a downed drone or an overhead map inset cannot spot targets.

- Crews and dismounted troops report individual sightings by radio. Facing, distance, weather, smoke and cover matter. The red number counts only the infantry in sight. A **?** stays at the last known position for up to 50 seconds. Rechecking an empty position clears the mark.
- Live helmet, vehicle, observation post and FPV feeds can spot targets in their field of view, including a live picture-in-picture feed. Thermal optics can pick up heat through smoke. A solid wall still hides the target. Craters and collapsed buildings appear on the map when observed and stay there after contact is lost.
- For distant ground, press **V**, click the spot and press **Enter**. Unless intercepted, the scout arrives after 7 seconds and watches a 240 m radius for 65 seconds, even on the staff map. Press **V** again to return to its feed.
- You can fire blind. A question mark cannot guide a laser or lock an FPV. Aim ahead of a suspected movement or send a scout first.

### Command from the drone

- Tap a sector and use the chevrons (2) to assault it on foot. Sections move in succession through the centre and into enemy positions. Machine guns provide cover. Suppression can slow the attack and the sector's loss limit can trigger withdrawal. The shield (1) orders the infantry back to its defensive positions. Either order calls up a platoon if the sector is empty.
- Tap an assigned sector to show orders on the ground. The shield holds. The straight amber arrow advances one sector toward enemy headquarters. Curved arrows turn onto the adjacent flanks. The double arrow falls back one sector toward home and takes up a defensive position. By default the whole sector moves together, including attached machine guns. When two line platoons are assigned, tap the small infantry badge marked 1 before a direction to send just the strongest platoon. Units return to their vehicles before moving. The arrival timer includes boarding.
- Select the source or destination and use the curved undo arrow above the rail (Z) to cancel the most recent active order. Soldiers still boarding return to their posts. A column already on the road has to drive back. Cancelling a reinforcement returns it to reserve after the return trip. A completed movement requires a new order.
- Watch for red rings around reported enemy positions. The blue counter shows people on the ground, with ↑ for reinforcements or ↓ for those returning to the carriers. Crossing the perimeter of an enemy-held position interrupts the trip. The platoon dismounts there to fight. Use a flank order to approach from a different sector. Your positions can also intercept enemy columns.
- Mint and coral shading show control. A dashed marker means troops are on their way. The marker below the selected sector moves from red to mint as control changes. The counters beside the clock track both objectives. Enemy reinforcements respond to exposed positions.
- Drag the terrain or use WASD to move. Wheel, pinch or +/− changes the field of view. In a live feed Q/E turns the camera at the aircraft. Right-drag also tilts it. The ground aim moves more slowly at long zoom. **Home** shows the staff map, where Q/E rotates the map around its centre.
- In Breakthrough, a held sector or one with a deployed group has its own feed. Click a turquoise quadcopter on the map to return to its saved framing. **HQ** observes the area around headquarters. An amber countdown means a replacement is on its way. Home and the other feeds remain available. Revisiting a lost channel gives radio contacts until it recovers.
- **V** marks a reconnaissance patrol. Pick a point and press Enter. Press V again to view the patrol. Its **ISR** feed covers a 240 m radius for 65 seconds after a seven-second approach. Boxes indicate vehicles and lightning marks launchers. **FPV** is a separate single attack. A cyan bracket shows which target it can track within 52 m. Without a confirmed contact at launch it attacks the marked point.
- Open the truck (3) for reserves. Each row of numbers shows committed and available strength. Send a platoon or a machine gun team, recall a group, cycle a deadline and loss limit, or withdraw the sector. A returning group becomes available when it reaches headquarters.
- Select the gun (F), choose 1, 3 or 6 rounds, then tap the ground. Tap again to correct the mark. The circles show the potential hit area of each shell. A red warning checks friendly positions now and estimates where they will be when each shell lands. Future orders, route changes and delays can change the outcome. Confirm with the burst icon or Enter. Escape or a right click cancels an unconfirmed mark.
- The first round lands after 22 simulation seconds. A round follows every second. The battery carries 24 rounds and reloads for 36 seconds after the last impact. Use the × next to the countdown above the rail to cancel a mission. Only unused rounds return to stock.
- The same support rail includes an aircraft and a scout drone. The aircraft makes a four-impact pass starting after 16 seconds. Each bomb leaves its rack 2.85 seconds before impact. Aborting turns the aircraft away but released bombs still land. You can run missions together. Each has a separate × to call it off.
- Red reticles mark incoming attacks. Warning time varies by weapon. The mark stays fixed even if the troops move.
- Below 135 m the drone automatically climbs away from hostile fire. The camera keeps the same target in frame and looks down from a shallower angle. The amber readout shows the lens magnification. Crossfire can bring it down before it climbs clear. The next drone streams immediately from headquarters and flies back to your last view. You can still issue ground orders and mark targets during the return.
- P or Space pauses the clock. You can still move the camera and issue orders. Cycle 1×, 5× and 15× beside the clock. R restarts. M toggles sound except in Helmet Cam, where it orders smoke. The speaker button works in every view. The question mark opens the guide.

### Break through at F2 in Burza

Choose **Plan while paused** at 05:45. Press F, let the view settle and choose six shells. Mark the western trench beside the road, confirm with Enter and press 2. Resume. The report counts down to the last impact. Tap it to inspect the action. Tap a second report to jump to a counterattack, a threatened sector or an approaching column spotted by your troops or drone. Use Home to check the rest of the front.

- [Assault](assault.js) waits for nearby artillery and airstrikes before committing fresh sections. Cancelling a strike releases the wait. Support directed at a distant road leaves the assault alone. Calling in fire after the charge starts does **not** make troops on the move turn back.
- Even a shell that kills nobody can keep a section down. Amber marks show suppressed troops. Look for teams moving in bounds while the others cover them. Each team carries a grenade and checks the arc and friendly positions before throwing. Troops holding a position react to a visible rush. Bombardment delays that response.
- In Storm, a visible opponent within seven metres takes priority. Watch the breach teams at a crowded entrance. Between bursts one runner can take a side step if there is space without losing cover. A partner engaging the enemy can then cover the next bound. The Classic scenario retains its earlier targeting rules.
- Watch the captured sector. A weakened force may trigger a counterattack. A nearby enemy garrison may abandon its position and drive to the threatened sector, leaving a gap elsewhere.
- For a repeatable comparison, call six rounds at (2589, 783) and order an assault on F2. Run again with only the assault. The [simulation tests](../../../../tests/winter-command.test.mjs) check both outcomes. Small differences in aim and timing can change the fight.

### First win in Burza

Pause at 05:45. Mark the western trench in F2 near (2589, 783) for a rocket salvo and order an assault. Press Home and order **defence** in G4, H2 and I7. From the truck, send one machine gun team to G5 and one to F2. Resume.

Watch the west side of **G5** after taking F2. In this opening two relief columns approach the junction in the final minutes. Pause at 12:35. Put rockets on the western road near (3048, 2026) and six shells on the southwestern approach near (3030, 2168). Resume and check both the junction and the trench through 15:00. If you changed the opening, shift the marks to where the columns are stopping.

### First win in the classic battle

Pause at 05:45. Select G5 and send one machine gun team (+8) from the truck. Close the panel, then select G4, G3 and H9 in that order, pressing 2 in each. Resume and watch both counters until 15:00. Orders issued later can change the outcome. Shells can weaken a defence, but only infantry can take the ground.

### Hold the breach

For a second route, pause at 05:45 and try the six-round F2 assault above. On the map, order **defence** in G4, H2 and I7. From the truck, send a machine gun team to G5 and another to F2. Resume. Compare the final minutes at F2 with and without that second team. The sector can change hands after a successful assault.

### Experiment

Pause at 05:45. Tap G5, then use a curved arrow to move the force onto a flank. The original force continues to contest the sector while it boards. Watch for the count to drop as people actually reach their ramps. Compare abandoning the crossroads with holding there and sending a fresh platoon to the adjacent sector. Use the magnifier at F2 to see the sections entering the parapets.

[Operation](operation.js) owns a one-second simulation clock. [Positions](positions.js) interpolates movement, including suppression and reversals. [Contact](contact-fire.js) resolves visibility and combat. [Battery](battery.js) shares a fixed, world-space pattern with the [drone overlay](recon.js). The renderer changes detail with altitude but never starts a second battle.

[Routes](routes.js) connects the road network to arbitrary sectors. Advance checks hostile positions and recent fire when choosing a route around a contested sector. A column encountering a roadblock can deploy early. Vehicles slow into turns and steer toward the road ahead. Flank orders add an approach around the side of the destination. Columns can take artillery fire anywhere along a route. Infantry can engage dismounted forces in nearby sectors within visual and weapon range. [Traffic](traffic.js) samples carrier avoidance five times per second. [Movement](movement.js) interpolates turns and resolves the space occupied by walkers in ten steps per second. [Sight](sight.js) tests visibility, smoke, the muzzle and shot paths. Casualties are resolved at impact. [Navigation](navigation.js) builds a local grid from the terrain, parked carriers, standing trees, buildings and fieldworks. It uses separate clearances for footpaths and fire. [Trenches](trench.js) share a floor with the heightfield, infantry and fallen bodies. Cover can be lost when a strike breaks a wall or fells a tree.

[Armour](armour.js) models turret traverse and infantry launchers. [Manoeuvre](manoeuvre.js) checks the projected hull path against terrain, vehicles and soldiers. [Air defence](air-defence.js) uses the same aircraft trajectories as the renderer and keeps radar returns separate from ground reconnaissance. Sight lines, smoke, the position of the target at impact and armour damage determine the result. Penetrations can slow a convoy or disable a turret. [Support](support.js) handles air missions, reconnaissance and enemy strikes. [Orders](orders.js) tracks which platoons received each order so cancellation leaves other reinforcements alone.

The model simplifies radio contact, traffic, sight and damage. Paths plan around obstacles at the time of the order. Runners yield at predicted crossings. Troops can still bunch up at bottlenecks and do not continuously avoid moving vehicles or other soldiers. The tactical map ages out reports. The close feed shows the actual field of view. A strike can hit passengers, break fieldworks, topple trees and leave craters. [Bursts](bursts.js) ties fire, sparks, snow and drifting smoke to the impact clock. [Wreckage](wreckage.js) animates detached wheels and the turret on ballistic paths. They bounce and settle on the local ground without simulating further collisions. Smoke and fire persist after the flash. Direct hits can leave a wreck, damage a ramp or wheels, breach a trench or collapse a building. [Damage](damage.js) models the ground cut and rubble. Fallen logs are approximated as a line of low obstacles. Foot contact and sight use a height grid. There are no building interiors, structural stress solver or detailed crew and component simulation.

### Listen to a salvo

At 1×, aim three shells at F2 and keep the drone close to the impact area. The battery fires first, then the shells pass overhead. Each hit has a sharp attack, a low thump and a longer stereo return. Listen for falling debris or a steel strike when a visible vehicle takes damage. Switch to a helmet (5) or an armoured vehicle (6) to hear how the perspective changes. On the staff map the distant rumble carries farther than individual rifles.

[Artillery audio](artillery-audio.js) uses the mission clock and the same incoming path as the renderer. Travel time is capped at 1.65 seconds at normal speed. Fast-forward shortens the delay and skips flybys. A blind mission plays at the ordered coordinates without confirming hits. The [mixer](audio.js) reserves channels for heavy fire and briefly lowers background gunfire at impact.

[Small arms](infantry-audio.js) follow individual shots. At the edge of a forest, the sound blends short reflections between trunks with a longer return from the open valley. The mix samples tree cover at the shooter and the listener and accounts for fallen trees. At longer distances rifle fire loses its high end and shifts to a separate distant recording.

At 1×, nearby impacts use the obstruction grid and the resolved hit. Listen for snow, exposed earth, splintering wood, masonry, steel and a muted thud against clothing and equipment. Wounds and lethal hits share a muted impact. A nearby wounded squadmate can call for help. Unobserved hits give no audio confirmation. The terrain and reflection model is approximate, particularly around mixed cover.

Try Helmet Cam with headphones at 1×. Blue carbines have a sharp crack and red rifles a lower, hollow report. Machine guns, vehicle autocannons and distant reports also have separate sets for each side. The [player](sound-bank.js) cycles through shuffled variations and avoids repeating the previous take across cycles. Artillery mixes a passing shell, a local impact, debris and a stereo return from the ridge.

The [soundscape](soundscape.js) layers gusts and scattered distant fire over the valley ambience. Snowfall and a shifting crosswind affect the brightness of distant sounds. In close view, listen for spent brass and the action cycling. After sustained fire a pause can trigger a magazine change. This is audio timing only and does not change firing rules. Nearby friendlies call out contact, incoming shells, wounds and reloads in the selected UI language. New calls are suppressed in fast-forward and inside armour.

### Run locally

Serve the repository's `docs/` with a static HTTP server and open `/winter-command/?lang=en` or `?lang=pl` in a WebGL2 browser. No build is required.

```sh
node --test tests/winter-*.test.mjs
node scripts/sync-catalog.mjs --check
```

The battlefield, articulated figures and spatial sound system build on [Winter in FX Lab](https://github.com/gamedevpl/fx-lab/tree/main/docs/effects/winter) by Grzegorz Tańczyk (MIT). The rotors and FPV motors use local Web Audio synthesis. The original winter sound pack and the 22 individual ElevenLabs cues provide ambience and fallback sounds. Six [MP3 banks](audio-banks.js) add 184 edited variations (3.7 MB). The effects use ElevenLabs Sound Effects v2, and the 25 Polish and English voice lines use Eleven v3 stock voices. Playback makes no requests to FX Lab or ElevenLabs.

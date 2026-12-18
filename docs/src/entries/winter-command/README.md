# Winter Front · #54

[Open the lab](https://gamedevpl.github.io/gdc/winter-command/) · [All 54 GDC mini-games](https://gamedevpl.github.io/gdc/)

![Winter Front through the reconnaissance drone](../../../thumbs/winter-command.jpg)

**Hold five sectors in D–I at 15:00, including at least three in D–G.** The 12 × 9 grid covers six by four kilometres. All 108 sectors take orders. The 54 in columns D through I count toward the objective. Occupation requires dismounted infantry. The opening advances the simulation to 05:45. Reset for the first convoys at 00:00.

### Command from the drone

- Tap a sector and use the chevrons (2) to assault it on foot. Sections move in succession through the centre and into enemy positions. Machine guns provide cover. Suppression can slow the attack and the sector's loss limit can trigger withdrawal. The shield (1) orders the infantry back to its defensive positions. Either order calls up a platoon if the sector is empty.
- Tap an assigned sector to show orders on the ground. The shield holds. The straight amber arrow advances one sector toward enemy headquarters. Curved arrows turn onto the adjacent flanks. The double arrow falls back one sector toward home and takes up a defensive position. By default the whole sector moves together, including attached machine guns. When two line platoons are assigned, tap the small infantry badge marked 1 before a direction to send just the strongest platoon. Units return to their vehicles before moving. The arrival timer includes boarding.
- Select the source or destination and use the curved undo arrow above the rail (Z) to cancel the most recent active order. Soldiers still boarding return to their posts. A column already on the road has to drive back. Cancelling a reinforcement returns it to reserve after the return trip. A completed movement requires a new order.
- Watch for red rings around reported enemy positions. A drone close-up or a nearby friendly patrol reveals enemy strengths. A question mark shows a last report for up to 50 seconds. The blue counter shows people on the ground, with ↑ for reinforcements or ↓ for those returning to the carriers. Crossing the perimeter of an enemy-held position interrupts the trip. The platoon dismounts there to fight. Use a flank order to approach from a different sector. Your positions can also intercept enemy columns.
- Mint and coral shading show control. A dashed marker means troops are on their way. The marker below the selected sector moves from red to mint as control changes. The counters beside the clock track both objectives. Enemy reinforcements respond to exposed positions.
- Drag the terrain or use WASD to fly. Wheel, pinch or use +/− to change altitude. Right-drag or use Q/E to turn. Use the magnifier to inspect it. Home or the folded map shows the entire front. The full view rotates on portrait screens.
- Open the truck (3) for reserves. Each row of numbers shows committed and available strength. Send a platoon or a machine gun team, recall a group, cycle a deadline and loss limit, or withdraw the sector. A returning group becomes available when it reaches headquarters.
- Select the gun (F), choose 1, 3 or 6 rounds, then tap the ground. Tap again to correct the mark. The circles show the potential hit area of each shell. A red warning checks friendly positions now and estimates where they will be when each shell lands. Future orders, route changes and delays can change the outcome. Confirm with the burst icon or Enter. Escape or a right click cancels an unconfirmed mark.
- The first round lands after 22 simulation seconds. A round follows every second. The battery carries 24 rounds and reloads for 36 seconds after the last impact. Use the × next to the countdown above the rail to cancel a mission. Only unused rounds return to stock.
- The same support rail includes an aircraft and a scout drone. The aircraft makes a fixed four-impact pass starting after 16 seconds. The drone arrives after seven seconds and reveals enemy groups within 240 metres of the mark for 65 seconds. You can run all three missions together. Each has a separate × to call it off.
- Red reticles mark incoming enemy artillery or airstrikes. The enemy targets a reported contact, with 21 seconds of warning. The mark stays fixed even if the troops move.
- Below 135 m the drone automatically climbs away from hostile fire. The camera keeps the same target in frame and looks down from a shallower angle. The amber readout shows the lens magnification. Crossfire can bring it down before it climbs clear. The next drone streams immediately from headquarters and flies back to your last view. You can still issue ground orders and mark targets during the return.
- P or Space pauses the clock. You can still move the camera and issue orders. Cycle 1×, 5× and 15× beside the clock. R restarts and M toggles sound. The question mark opens the guide.

### First win

Pause at 05:45. Select G5 and send one machine gun team (+8) from the truck. Close the panel, then select G4, G3 and H9 in that order, pressing 2 in each. Resume and watch both counters until 15:00. Orders issued later can change the outcome. Shells can weaken a defence, but only infantry can take the ground.

### Experiment

Pause at 05:45. Tap G5, then use a curved arrow to move the force onto a flank. The original force continues to contest the sector while it boards. Watch for the count to drop as people actually reach their ramps. Compare abandoning the crossroads with holding there and sending a fresh platoon to the adjacent sector. Use the magnifier at F2 to see the sections entering the parapets.

[Operation](operation.js) owns a one-second simulation clock. [Positions](positions.js) interpolates movement, including suppression and reversals. [Contact](contact-fire.js) resolves visibility and combat. [Battery](battery.js) shares a fixed, world-space pattern with the [drone overlay](recon.js). The renderer changes detail with altitude but never starts a second battle.

[Routes](routes.js) connects the road network to arbitrary sectors. Advance checks hostile positions and recent fire when choosing a route around a contested sector. A column encountering a roadblock can deploy early. Vehicles slow into turns and steer toward the road ahead. Flank orders add an approach around the side of the destination. Columns can take artillery fire anywhere along a route. Infantry can engage dismounted forces in nearby sectors within visual and weapon range. [Traffic](traffic.js) samples carrier avoidance five times per second. [Movement](movement.js) interpolates turns and resolves the space occupied by walkers in ten steps per second. [Sight](sight.js) tests visibility, smoke, the muzzle and shot paths. Casualties are resolved at impact. [Navigation](navigation.js) builds a local grid from the terrain, parked carriers, standing trees, buildings and fieldworks. It uses separate clearances for footpaths and fire. [Trenches](trench.js) share a floor with the heightfield, infantry and fallen bodies. Cover can be lost when a strike breaks a wall or fells a tree.

[Armour](armour.js) models turret traverse and infantry launchers. Sight lines, smoke, the position of the target at impact and armour damage determine the result. Penetrations can slow a convoy or disable a turret. [Support](support.js) handles air missions, reconnaissance and enemy strikes. [Orders](orders.js) tracks which platoons received each order so cancellation leaves other reinforcements alone.

The model simplifies radio contact, traffic, sight and damage. Paths plan around obstacles at the time of the order. Runners yield at predicted crossings. Troops can still bunch up at bottlenecks and do not continuously avoid moving vehicles or other soldiers. The tactical map ages out reports. The close feed shows the actual field of view. A strike can hit passengers, break fieldworks, topple trees and leave craters. [Bursts](bursts.js) ties fire, sparks, snow and drifting smoke to the impact clock. Direct hits can leave a wreck, damage a ramp or wheels, breach a trench or collapse a building. [Damage](damage.js) models the ground cut and rubble. Fallen logs are approximated as a line of low obstacles. Foot contact and sight use a height grid. There are no building interiors, structural stress solver or detailed crew and component simulation.

### Run locally

Serve the repository's `docs/` with a static HTTP server and open `/winter-command/?lang=en` or `?lang=pl` in a WebGL2 browser. No build is required.

```sh
node --test tests/winter-command.test.mjs
node scripts/sync-catalog.mjs --check
```

The battlefield, articulated figures and spatial sound system build on [Winter in FX Lab](https://github.com/gamedevpl/fx-lab/tree/main/docs/effects/winter) by Grzegorz Tańczyk (MIT). The seven local effects are from the project's ElevenLabs winter sound pack. No runtime requests to FX Lab or ElevenLabs are required.

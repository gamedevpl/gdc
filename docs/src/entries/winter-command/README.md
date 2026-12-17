# Winter Front · #54

[Open the lab](https://gamedevpl.github.io/gdc/winter-command/) · [All 54 GDC mini-games](https://gamedevpl.github.io/gdc/)

![Winter Front through the reconnaissance drone](../../../thumbs/winter-command.jpg)

**Hold any five sectors between the yellow lines at 15:00.** The 12 × 9 grid covers six by four kilometres. All 108 sectors take orders. The 54 in columns D through I count toward the objective. Occupation requires dismounted infantry. The opening advances the simulation to 05:45. Reset for the first convoys at 00:00.

### Command from the drone

- Tap any cell in the tactical view. Give a defend order with the shield (1) or a capture order with the chevrons (2). An empty destination calls up one available infantry platoon. Repeating the order changes its stance. Sections advance in turns or fall back behind cover.
- Tap an assigned sector to show orders on the ground. The shield holds. The straight amber arrow advances one sector toward enemy headquarters. Curved arrows turn onto the adjacent flanks. The double arrow falls back one sector toward home and takes up a defensive position. The whole sector moves together, including attached machine guns. Units return to their vehicles before moving. The arrival timer includes boarding.
- Watch for red rings around enemy positions. Crossing the perimeter of an enemy-held position interrupts the trip. The platoon dismounts there to fight. Use a flank order to approach from a different sector. Your positions can also intercept enemy columns.
- Mint and coral shading show control. A dashed marker means troops are on their way. Watch the counter beside the clock. Enemy reinforcements respond to exposed positions.
- Drag the terrain or use WASD to fly. Wheel, pinch or use +/− to change altitude. Right-drag or use Q/E to turn. Use the magnifier to inspect it. Home or the folded map shows the entire front. The full view rotates on portrait screens.
- Open the truck (3) for reserves. Each row of numbers shows committed and available strength. Send a platoon or a machine gun team, recall a group, cycle a deadline and loss limit, or withdraw the sector. A returning group becomes available when it reaches headquarters.
- Select the gun (F), choose 1, 3 or 6 rounds, then tap the ground. Tap again to correct the mark. The circles show the potential hit area of each shell. A red warning checks **current** friendly positions. Confirm with the burst icon or Enter. Escape or a right click cancels an unconfirmed mark.
- The first round lands 35 simulation seconds later. Each subsequent round takes one more second. One battery serves all sectors with 12 rounds and a 90-second reload after the last impact. The battery cannot track a moving convoy.
- Below 135 m the drone automatically climbs away from hostile fire. The camera keeps the same target in frame and looks down from a shallower angle. The amber readout shows the lens magnification. Crossfire can bring it down before it climbs clear. The next drone streams immediately from headquarters and flies back to your last view. You can still issue ground orders and mark targets during the return.
- P or Space pauses the clock. You can still move the camera and issue orders. Cycle 1×, 5× and 15× beside the clock. R restarts and M toggles sound. The question mark opens the guide.

### Experiment

Pause at 05:45. Tap G5, then use a curved arrow to move the force onto a flank. Compare abandoning the crossroads with holding there and sending a fresh platoon to the adjacent sector. Use the magnifier at F2 to see the sections entering the parapets.

[Operation](operation.js) owns a one-second simulation clock. [Positions](positions.js) interpolates movement, including suppression and reversals. [Contact](contact-fire.js) resolves visibility and combat. [Battery](battery.js) shares a fixed, world-space pattern with the [drone overlay](recon.js). The renderer changes detail with altitude but never starts a second battle.

[Routes](routes.js) connects the road network to arbitrary sectors. Direct orders prefer ploughed roads. Flank orders add an approach around the side of the destination. Columns can take artillery fire anywhere along a route. Infantry firefights resolve at occupied destinations. [Navigation](navigation.js) builds a local grid from the terrain, parked carriers, standing trees, buildings and fieldworks. It uses separate clearances for footpaths and fire. [Trenches](trench.js) share a floor with the heightfield, infantry and fallen bodies. Cover can be lost when a strike breaks a wall or fells a tree.

The model simplifies radio contact, traffic, sight and damage. Paths plan around obstacles at the time of the order. Runners yield at predicted crossings. Troops can still bunch up at bottlenecks and do not continuously avoid moving vehicles or other soldiers. Both sides are visible in the feed. A strike can hit passengers, break fieldworks, topple trees and leave craters. [Bursts](bursts.js) ties fire, sparks, snow and drifting smoke to the impact clock. House interiors and a full vehicle damage model are outside this experiment.

### Run locally

Serve the repository's `docs/` with a static HTTP server and open `/winter-command/?lang=en` or `?lang=pl` in a WebGL2 browser. No build is required.

```sh
node --test tests/winter-command.test.mjs
node scripts/sync-catalog.mjs --check
```

The battlefield, articulated figures and spatial sound system build on [Winter in FX Lab](https://github.com/gamedevpl/fx-lab/tree/main/docs/effects/winter) by Grzegorz Tańczyk (MIT). The seven local effects are from the project's ElevenLabs winter sound pack. No runtime requests to FX Lab or ElevenLabs are required.

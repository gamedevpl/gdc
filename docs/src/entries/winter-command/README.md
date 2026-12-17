# Winter Front · #54

[Open the lab](https://gamedevpl.github.io/gdc/winter-command/) · [All 54 GDC mini-games](https://gamedevpl.github.io/gdc/)

![Winter Front through the reconnaissance drone](../../../thumbs/winter-command.jpg)

**Hold two of three sectors at 15:00.** The opening advances the same simulation to 05:45 at the crossroads. Reset to start with the first convoys at 00:00. The map covers six by four kilometres. Travel, dismounting and taking cover all cost mission time.

### Command from the drone

- Drag or use WASD to fly. Wheel, pinch or use +/− to change altitude. Right-drag or use Q/E to turn. Tap the terrain for a closer look. Home or the folded map shows the entire front. The full view rotates on portrait screens.
- At altitude, tap a sector badge to alternate between holding and advancing. Mint marks your forces, coral marks the opposition. A plus before a count indicates an incoming group. The diamonds by the clock show sector ownership.
- On the lower rail, select the trenches (A), crossroads (B) or settlement (C) with its silhouette or 1–3. The shield orders a return to cover. The chevrons send sections forward in turns while others cover their movement.
- Open the truck for reserves. Each row of numbers shows committed and available strength. Send a platoon or a machine gun team, recall a group, cycle a deadline and loss limit, or withdraw the sector. A returning group becomes available when it reaches headquarters.
- Select the gun (F), choose 1, 3 or 6 rounds, then tap the ground. Tap again to correct the mark. The circles show the potential hit area of each shell. A red warning checks **current** friendly positions. Confirm with the burst icon or Enter. Escape or a right click cancels an unconfirmed mark.
- The first round lands 35 simulation seconds later. Each subsequent round takes one more second. One battery serves all sectors with 12 rounds and a 90-second reload after the last impact. The battery cannot track a moving convoy.
- Below 135 m the drone automatically climbs away from hostile fire. The camera keeps the same target in frame and looks down from a shallower angle. The amber readout shows the lens magnification. Crossfire can bring it down before it climbs clear. The next drone streams immediately from headquarters and flies back to your last view. You can still issue ground orders and mark targets during the return.
- P or Space pauses the clock. You can still move the camera and issue orders. Cycle 1×, 5× and 15× beside the clock. R restarts and M toggles sound. The question mark opens the guide.

### Experiment

Pause at the crossroads and mark an approach. Compare one shell at a chokepoint with a six-round spread. Try advancing just before the first impact. Check whether the pinned teams are able to move, and which sections reach the crossing during the reload.

[Operation](operation.js) owns a one-second simulation clock. [Positions](positions.js) interpolates movement, including suppression and reversals. [Contact](contact-fire.js) resolves visibility and combat. [Battery](battery.js) shares a fixed, world-space pattern with the [drone overlay](recon.js). The renderer changes detail with altitude but never starts a second battle.

The model simplifies radio contact, road traffic, sight and damage. Both sides are visible in the feed. A strike can hit passengers, break fieldworks and leave craters. House interiors and a full vehicle damage model are outside this experiment.

### Run locally

Serve the repository's `docs/` with a static HTTP server and open `/winter-command/?lang=en` or `?lang=pl` in a WebGL2 browser. No build is required.

```sh
node --test tests/winter-command.test.mjs
node scripts/sync-catalog.mjs --check
```

The battlefield, articulated figures and spatial sound system build on [Winter in FX Lab](https://github.com/gamedevpl/fx-lab/tree/main/docs/effects/winter) by Grzegorz Tańczyk (MIT). The seven local effects are from the project's ElevenLabs winter sound pack. No runtime requests to FX Lab or ElevenLabs are required.

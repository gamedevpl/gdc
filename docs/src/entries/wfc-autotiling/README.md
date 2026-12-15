<div align="center">

# WFC + 3D Autotiling

**What keeps two towers connected when you cut a passage through a wall?**

[Play the harbour ↗](https://gamedevpl.github.io/gdc/wfc-autotiling/) · [Wersja PL ↗](https://gamedevpl.github.io/gdc/wfc-autotiling/?lang=pl) · [All 52 GDC mini-games](../../../../README.md)

<img src="../../../thumbs/wfc-autotiling.jpg" alt="A narrow stone arch joins two blocks of waterfront houses" width="760">

*Lesson #52 · Procedural worlds*

</div>

## Take the night ferry

Open [Lagoon at night](https://gamedevpl.github.io/gdc/wfc-autotiling/?scene=lagoon&night=1) or [Laguna po polsku](https://gamedevpl.github.io/gdc/wfc-autotiling/?scene=lagoon&night=1&lang=pl). The ferry runs underneath a garden on a skybridge. Toggle **Day** to inspect the arch.

<img src="./lagoon.jpg" alt="A ferry approaching the lit gallery and clock tower in the lagoon" width="760">

1. Select **Ferry** to see the six steps of the route from above. Pick any two water cells to replace it. The dashed line previews the path.
2. Select **Build** and place a quay in the channel just in front of the gallery. The ferry can go around it. Block every crossing and the service stops. Reopen one and it resumes.
3. Use **Garden** on two adjacent roofs at the same height. A path replaces their shared railing. Grow one taller and the path closes. Tap again with Garden to return to a pitched roof.
4. Raise an isolated tower to ten storeys above the quay for a clock face. Switch to **Night** to light the windows, lanterns and clock.

Use the **chain icon** beside the town name to copy a link to the current layout. The URL holds the occupied floors, gardens, random seed, ferry endpoints, scene and lighting. Opening it starts a fresh edit history in WFC mode. There is no server-side save. Reset takes you back to the snapshot in the link you opened.

## Build a second skybridge

Open [Arcades](https://gamedevpl.github.io/gdc/wfc-autotiling/?scene=arcades) or open the town selector at the top left and choose **Arcades**. Select **Link** in the bottom toolbar and click a window two storeys above the gallery on the left tower. Click the right tower. The new gallery spans the canal, and the roof of the original gallery becomes a terrace between them.

<img src="./arcades.jpg" alt="Two high towers connected by a covered gallery above the water" width="760">

- **Cut** removes the specific storey under the pointer. Cut a window out of a wide wall and watch the rooms above it stay in place. Enlarge the opening to turn a single arch into a longer span.
- **Slice** exposes one horizontal layer, including hidden rooms. Coloured cells belong to this layer. White corner markers show another floor immediately above. Use **Down** and **Up** to move between layers, **Cut** to remove a cell and **Build** to fill it again.
- **Map** shows all 625 sites. Tap a location to focus the camera there. Drag to orbit, use the wheel to zoom, or pan with the arrow keys.

## Compare the same buildings with and without WFC

Return to **Harbour** and choose **No WFC** in the Codex panel at the bottom left. On a phone, tap **Info** to expand the panel. Independent choices produce five roof breaks on the starting layout. Rotate to find the red seams behind the towers. Choose **WFC + 3D** to see how compatible choices spread across those same buildings.

Choose **Step**. A ring marks the storey being decided. Grey storeys still have multiple possibilities. On the first decision in the harbour the solver picks one of five wall finishes and propagation removes 17 options elsewhere. Press Step again to inspect the next decision.

## Two jobs in one town

**3D autotiling determines which parts fit the shape.** Each column contains a quay bit and up to 16 independently occupied floors. Six occupancy bits describe each floor. In the block view the mask reads from left to right as above, below, −X, −Z, +X and +Z. A neighbour hides the shared façade. Equal-height peaks join their ridges. An exposed tall peak can carry a cupola.

**A cut changes both sides of the gap.** The lower surface becomes a terrace. A row of suspended floors between jambs gets a continuous curved soffit with its rise limited by the clearance underneath. Short overhangs can receive timber brackets. Shared corners and bilinear interpolation make neighbouring pieces meet across a warped quadrilateral grid.

Two opposite banks can also create a low footbridge over one empty water cell. A manually built link consists of ordinary editable floors. The first click chooses the level, and the second building must have a room at that level. For diagonally offset towers the editor previews a right-angle path, preferring the route with more free space. Undo removes the entire edit at once.

**Wave Function Collapse selects compatible variants.** A wall starts with five possible paint families. A pitched roof combines those families with two roof profiles. A garden fixes the roof shape, leaving the five finishes available. The solver keeps one bit per possible module.

- Occupied floors in a column agree on paint, including across a gap. Horizontally touching rooms must differ in colour.
- Joined ridges must agree on material and rise. Clay rises 0.38 units and copper 0.255.
- Gardens interrupt ridge constraints. At equal heights a four-way mask connects their paths. A taller wall against a garden receives a doorway.
- Equal weights make ordering by option count equivalent to ordering by Shannon entropy. A seeded hash breaks ties. A queue propagates reductions until no domain changes. Bitsets grouped by domain size keep the next choice cheap on larger boards.

The **Pruned** count sums eliminations during propagation. It excludes options discarded directly by the random choice. **Breaks** counts each mismatched shared ridge once. In No WFC mode the same masks apply and each column independently picks its paint and roof. The solver runs synchronously. Step and the animated replay read its actual decision history.

## Controls

The five tools along the bottom act on the town. Choose **Cut** to reveal **Lower by one**, or **Ferry** to edit a route. The sun or moon, map, layers and pause icons control the view and time. On phones these sit just above the tools. Press Escape or tap the water to dismiss an open panel without placing a block.

| Input | Effect |
| --- | --- |
| Click or tap | Apply the selected tool. Build lays a quay, then adds floors |
| Right click, Shift-click or Lower by one (`E`) | Lower a column, or remove the selected cell in Slice |
| Cut (`F`) or Alt-click | Remove the floor under the pointer |
| Link (`L`) | Pick a floor, then the destination building. Tap the source again to cancel |
| Garden | Plant or remove a roof garden. It follows the column as it grows |
| Ferry | Choose two points on water. Clear route removes the service |
| Night / Day | Switch lighting in the rendered town |
| Town selector | Pick Harbour, Arcades, Lagoon or an empty map. Undo restores the previous layout |
| Slice (`Q`) | Enter or leave the floor plan. Use `K` and `H` to go up and down |
| Map (`G`) | Zoom out to select a new centre |
| Drag / wheel / middle drag | Orbit / zoom / pan |
| `X` / `T` | Toggle blocks / switch WFC off or on |
| `C` / Space | Advance one decision / reroll on the same layout |
| `V` / `J` | Undo / redo, up to 120 edits |
| Empty map / `R` | Empty the map / restore the starting scene |
| `P` · `M` · `B` | Pause animation · effects · ambient sound |

## Scope and implementation

This original harbour takes its interaction cue from Oskar Stålberg’s [Townscaper presentation and Q&A](https://www.youtube.com/watch?v=NOJYZYqY6_M). The lab uses its own procedural architecture and a small set of explicit compatibility rules. See [Maxim Gumin’s WaveFunctionCollapse](https://github.com/mxgmn/WaveFunctionCollapse) for the observation and propagation algorithm, and [lesson #16](../wfc-island/) for terrain generation.

A flood fill follows shared faces from the quays. It rejects edits that would leave a completely detached group of rooms. It does not calculate stresses or impose a structural span limit. The whole town is solved after each edit. Large layouts simplify façade details. Five colours cover up to four horizontal neighbours, and either profile can continue across an entire connected roof. Adding pinned modules or more restrictive rules would call for contradiction recovery.

Ferries reuse the four-way A* search from the Codex. The boat needs open water and two clear storeys. A decorative footbridge has enough clearance at the centre. Route length counts cell transitions on the warped grid. The boat rounds bends inside each turn cell and makes a half turn at either end. The simulation supports one route per town.

- [model.js](./model.js) computes occupancy, support, spans, domains, propagation and measurements.
- [ferry.js](./ferry.js) plans the passage and moves the boat.
- [town-link.js](./town-link.js) encodes and validates the layout in the URL fragment.
- [geometry.js](./geometry.js) constructs the harbour from procedural triangles.
- [picking.js](./picking.js) intersects the view ray with each storey or the selected editing plane.
- [renderer.js](./renderer.js) draws the shadow map, planar reflection, town and water.
- [index.js](./index.js) connects editing, replay and the bilingual Codex controls.
- [controls.js](./controls.js) groups editing tools, the town picker and the WFC lesson.
- [Tests](../../../../tests/autotiling.test.mjs) cover masks, compatibility, support, openings, recorded counts and picking.

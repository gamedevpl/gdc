# Quadtree Racing · #55

[Play](https://gamedevpl.github.io/gdc/quadtree-racing/) · [All 55 GDC mini-games](https://gamedevpl.github.io/gdc/)

Select **Large cells** and watch the turquoise car through the first right-hander. Note the largest distance from the track centre. Select **Quadtree** to repeat the run from the same start. Turn **Follow car** off for a full circuit view. **Arrows** hides the field while the drivers continue sampling it.

[Field generation and driving](field.js) sample a closed curve, estimate curvature, then propagate a braking limit backwards. Each leaf holds a heading with a correction toward the centre and a target speed. The car reads one leaf per 1/120 s tick and has limited steering and acceleration. The distance meter samples every five ticks. One map unit equals 2/9 metre. The 64-unit baseline and 16–32-unit adaptive cells trade storage for precision. Orange arrows on the verge guide the car back toward the road. Cells centred outside the 42-unit half-width cap the target at 71 km/h. The three drivers share the field and ignore each other.

[Rendering](index.js) uses the shared WebGL2 studio. The [night scene](night.js) adds street lighting and tyre smoke driven by steering, braking and lateral slip. The smoke is visual only. Teal arrows indicate high target speeds and orange arrows indicate low speeds.

Inspired by Imphenzia’s demonstration of grid-based driving in Performa Cars. This circuit and simulation were built for the Codex.

**Skid** starts the selected grid on the opening straight and applies one lateral velocity impulse. Both the front wheels and the axle display use the steering angle of a bicycle model. A speed controller compares the current cell target with the car speed and compensates for drag. The bars show its actual throttle and brake inputs. The car gets no extra steering assistance during recovery. The demonstration models a straight with clear runoff and does not guarantee recovery from arbitrary positions between adjacent bends.

## Editing the flow field

Choose **Edit map**, select a road or shoulder cell, and drag the arrow or use the direction slider. Set the target speed in km/h. **Paint speed** copies the selected speed along a stroke without changing headings. Use **+** to zoom toward the selection, then **Pan** to move around. Purple cells have overrides.

**Save** applies the map to all drivers. **Save & drive here** starts the turquoise car at the selected cell with the original heading and speed so you can watch the controller react. Resume if the lab is paused. The browser stores edits separately for each grid. Reset restarts the simulation. To clear edits, choose **Restore entire map** and save.

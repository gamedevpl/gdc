# Quadtree Racing · #55

[Play](https://gamedevpl.github.io/gdc/quadtree-racing/) · [All 55 GDC mini-games](https://gamedevpl.github.io/gdc/)

Select **Large cells** and watch the yellow car through the first right-hander. Note the largest distance from the track centre. Select **Quadtree** to repeat the run from the same start. Turn **Follow car** off for a full circuit view. **Arrows** hides the field while the drivers continue sampling it.

[Field generation and driving](field.js) sample a closed curve, estimate curvature, then propagate a braking limit backwards. Each leaf holds a heading with a correction toward the centre and a target speed. The car reads one leaf per 1/120 s tick and has limited steering and acceleration. The distance meter samples every five ticks. One map unit equals 2/9 metre. The 64-unit baseline and 16–32-unit adaptive cells trade storage for precision. Some cells on the boundary have their centres outside the road and their arrows are hidden. The three drivers share the field and ignore each other.

[Rendering](index.js) uses the shared WebGL2 studio. Teal arrows indicate high target speeds and orange arrows indicate low speeds.

Inspired by Imphenzia’s demonstration of grid-based driving in Performa Cars. This circuit and simulation were built for the Codex.

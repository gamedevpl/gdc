import { SIZE, elevation } from './model.js';
import { point, STRIDE } from './geometry.js';

// Intersect the actual sloping roofs, façades and bridges. In coordinates
// sheared along the pointer ray it is vertical above (0,0), so only a 2D
// barycentric test and the interpolated height are needed per triangle.
export function pickFloor(world, eye, mesh) {
  if (!world || !eye) return { i: -1, level: 0 };
  const dx = (eye[0] - world[0]) / eye[1],
    dz = (eye[2] - world[2]) / eye[1];
  const v = mesh.vertices;
  let hit,
    height = 0;
  for (const { i, start, end, levels, center, height: top } of mesh.ranges) {
    // Reject whole columns before visiting any decorative geometry.
    const x = center[0] - world[0],
      z = center[2] - world[2];
    if (
      top < height ||
      x < Math.min(0, top * dx) - 1.65 ||
      x > Math.max(0, top * dx) + 1.65 ||
      z < Math.min(0, top * dz) - 1.65 ||
      z > Math.max(0, top * dz) + 1.65
    )
      continue;
    for (let k = start; k < end; k += 3 * STRIDE) {
      const j = k + STRIDE,
        l = j + STRIDE;
      const ay = v[k + 1],
        by = v[j + 1],
        cy = v[l + 1];
      if (ay < height && by < height && cy < height) continue;
      const ax = v[k] - world[0] - ay * dx,
        bx = v[j] - world[0] - by * dx,
        cx = v[l] - world[0] - cy * dx;
      if ((ax > 0 && bx > 0 && cx > 0) || (ax < 0 && bx < 0 && cx < 0)) continue;
      const az = v[k + 2] - world[2] - ay * dz,
        bz = v[j + 2] - world[2] - by * dz,
        cz = v[l + 2] - world[2] - cy * dz;
      const a = bx * cz - bz * cx,
        b = cx * az - cz * ax,
        c = ax * bz - az * bx;
      if (a * b < 0 || b * c < 0 || a * c < 0 || Math.abs(a + b + c) < 1e-10) continue;
      const y = (a * ay + b * by + c * cy) / (a + b + c);
      if (y >= height) {
        height = y;
        hit = { i, level: levels.find((range) => k < range.end).level };
      }
    }
  }
  if (hit) return hit;

  return pickPlane(world, eye, 0);
}

// A floor plan uses a plane even over empty space, so the floor underneath
// cannot intercept a click aimed at a hole.
export function pickPlane(ground, eye, level) {
  if (!ground || !eye) return { i: -1, level };
  const u = elevation(level) / eye[1];
  const world = ground.map((v, k) => v + (eye[k] - v) * u);
  for (let i = 0; i < SIZE * SIZE; i++) {
    let inside = true;
    for (let d = 0; d < 4; d++) {
      const [x, , z] = point(i, -0.5, 0, 0.5, d),
        [u, , w] = point(i, 0.5, 0, 0.5, d);
      if ((u - x) * (world[2] - z) > (w - z) * (world[0] - x)) {
        inside = false;
        break;
      }
    }
    if (inside) return { i, level };
  }
  return { i: -1, level: 0 };
}

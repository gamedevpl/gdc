import { keys, sectors } from "./routes.js";
import { mulberry32 } from "./gl-utils.js";

const { abs, min, max, sin, cos } = Math;
// Sector buildings are present in headless simulation too.
const rng = mulberry32(718);
const lots = {
  F2: [],
  G5: [
    [-114, -29],
    [-81, -17],
    [-31, 36],
    [95, 54],
    [141, 26],
    [-148, -47],
    [-123, 91],
    [-164, 85],
    [130, -89],
  ],
  E8: [
    [-94, 48],
    [-112, -37],
    [37, -26],
    [53, 52],
    [73, -57],
    [104, -32],
    [-132, 81],
    [-96, 84],
    [97, 36],
  ],
};
export const hamlets = Object.fromEntries(keys.map((k) => [k, []]));
for (const [key, sites] of Object.entries(lots)) {
  const [cx, cz] = sectors[key].at;
  hamlets[key] = sites.map(([x, z]) => {
    const w = 12 + 8 * rng(),
      d = 7 + 4 * rng(),
      h = 3.65 + 2.7 * rng(),
      yaw = rng() * 0.49 - 0.2;
    return { x: x + cx, z: z + cz, w, d, h, yaw, c: cos(yaw), s: sin(yaw) };
  });
}

function local([x, z], o) {
  const dx = x - o.x,
    dz = z - o.z;
  return [dx * o.c - dz * o.s, dx * o.s + dz * o.c];
}

export function across(a, b, o, margin = 0) {
  const [u, v] = local(a, o),
    [x, z] = local(b, o);
  let lo = 0,
    hi = 1;
  for (const [p, d, r] of [
    [u, x - u, o.w / 2 + margin],
    [v, z - v, o.d / 2 + margin],
  ]) {
    if (abs(d) < 1e-8) {
      if (abs(p) > r) return false;
      continue;
    }
    const left = (-r - p) / d,
      right = (r - p) / d;
    lo = max(lo, min(left, right));
    hi = min(hi, max(left, right));
    if (lo > hi) return false;
  }
  return true;
}

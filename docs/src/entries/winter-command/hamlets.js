import { keys, sectors } from "./routes.js";
import { mulberry32 } from "./gl-utils.js";

const { abs, hypot, min, max, sin, cos } = Math;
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
function world(u, v, o) {
  return [o.x + u * o.c + v * o.s, o.z - u * o.s + v * o.c];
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
const clear = (key, a, b) => !hamlets[key].some((o) => across(a, b, o, 0.59));
const length = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
function outside(key, p) {
  for (const o of hamlets[key]) {
    let [u, v] = local(p, o);
    const w = o.w / 2 + 0.92,
      d = o.d / 2 + 0.92;
    if (abs(u) > w || abs(v) > d) continue;
    if (w - abs(u) < d - abs(v)) u = u > 0 ? w : -w;
    else v = v > 0 ? d : -d;
    p = world(u, v, o);
  }
  return p;
}
const corners = {};
for (const [key, lots] of Object.entries(hamlets)) {
  const points = lots.flatMap((o) =>
    [-1, 1].flatMap((a) => [-1, 1].map((b) => world(a * (o.w / 2 + 1), b * (o.d / 2 + 1), o))),
  );
  corners[key] = points.map((p) => ({
    p,
    links: points.map((q, i) => (p !== q && clear(key, p, q) ? i : -1)).filter((i) => i >= 0),
  }));
}
// Dijkstra over visible corners, with an extra clearance for shoulders.
export function detour(key, from, end) {
  const goal = outside(key, end);
  if (clear(key, from, goal)) return [goal];
  const graph = corners[key];
  const cost = graph.map(({ p }) => (clear(key, from, p) ? length(from, p) : Infinity));
  const previous = graph.map(() => -1),
    closed = new Set();
  let best = Infinity,
    finish = -1;
  for (;;) {
    let i = -1;
    for (let j = 0; j < graph.length; j++) if (!closed.has(j) && cost[j] < best && (i < 0 || cost[j] < cost[i])) i = j;
    if (i < 0) break;
    closed.add(i);
    const { p, links } = graph[i];
    const total = cost[i] + length(p, goal);
    if (total < best && clear(key, p, goal)) {
      best = total;
      finish = i;
    }
    for (const j of links) {
      const d = cost[i] + length(p, graph[j].p);
      if (d < cost[j]) {
        cost[j] = d;
        previous[j] = i;
      }
    }
  }
  const points = [goal];
  for (let i = finish; i >= 0; i = previous[i]) points.unshift(graph[i].p);
  return points;
}

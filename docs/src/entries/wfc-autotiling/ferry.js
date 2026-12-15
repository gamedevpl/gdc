import { gridSearch } from '../../grid-search.js';
import { SIZE, sides, solid } from './model.js';
import { point } from './geometry.js';

// Keep the quay and first two storeys clear for the cabin and its wake.
// Low decorative footbridges leave a navigable opening at their centre.
export const openChannel = (world, i) => i >= 0 && i < world.length && !(world[i] & solid(3));
const dirs = sides.map(([x, z]) => [x, z, 1]);
const cell = (i) => ({ c: i % SIZE, r: Math.floor(i / SIZE) });
export function route(world, docks) {
  if (!docks || docks[0] === docks[1] || !docks.every((i) => openChannel(world, i))) return [];
  return gridSearch({
    cols: SIZE,
    rows: SIZE,
    start: cell(docks[0]),
    goal: cell(docks[1]),
    dirs,
    isWalkable: (x, z) => x >= 0 && x < SIZE && z >= 0 && z < SIZE && openChannel(world, x + z * SIZE),
    heuristic: (x, z, u, v) => Math.abs(x - u) + Math.abs(z - v),
    cellToWorld: (x, z) => x + z * SIZE,
  }).path;
}

const mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const position = (i) => point(i, 0, 0, 0);
// Round each turn inside its own water cell. A quadratic curve joins the
// inbound and outbound straight runs with matching tangent and speed.
function sample(path, t) {
  const corner = Math.round(t);
  const u = t - corner;
  const b = position(path[corner]);
  const radius = 0.27;
  if (Math.abs(u) >= radius || corner === 0 || corner === path.length - 1) {
    if (!u) return b;
    return mix(b, position(path[corner + Math.sign(u)]), Math.abs(u));
  }
  const a = mix(b, position(path[corner - 1]), radius);
  const c = mix(b, position(path[corner + 1]), radius);
  const f = 0.5 + u / (2 * radius);
  return mix(mix(a, b, f), mix(b, c, f), f);
}

// One second per edge, then a short turn in the basin at each end.
export function ferryPose(path, seconds) {
  const end = path.length - 1;
  if (end < 1) return null;
  const trip = end + 1;
  const phase = seconds % (trip * 2);
  const back = phase >= trip;
  const distance = Math.min(end, phase % trip);
  const t = back ? end - distance : distance;
  const [x, , z] = sample(path, t);
  const a = sample(path, Math.max(0, t - 0.01));
  const b = sample(path, Math.min(end, t + 0.01));
  const turn = Math.max(0, (phase % trip) - end);
  const angle = Math.atan2(b[2] - a[2], b[0] - a[0]) + Math.PI * (Number(back) + turn * turn * (3 - 2 * turn));
  return [x, z, Math.cos(angle), Math.sin(angle)];
}

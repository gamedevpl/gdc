import { add, sub, mul, dot, unit } from './math.js';

export const arenaRadius = 5.38;
// The posts and jumpable plinths share footprints with the render mesh.
export const ruins = [
  [-2.68, 0.62, 0.42, 2.5],
  [2.68, -0.62, 0.42, 2.5],
  [-0.52, -3.18, 0.88, 0.46],
  [0.52, 3.18, 0.88, 0.46],
  [-3.45, -2.36, 0.54, 1.15],
  [3.45, 2.36, 0.54, 1.15],
].map(([x, z, r, h]) => ({ pos: [x, 0, z], r, h, top: [x, h, z] }));

export function surfaceHeight(p) {
  for (const o of ruins) if (Math.hypot(p[0] - o.pos[0], p[2] - o.pos[2]) < o.r) return o.h;
  return 0;
}

export function constrainArena(a, position) {
  const rad = Math.hypot(...position);
  let p = rad > arenaRadius ? mul(position, arenaRadius / rad) : position;
  for (const o of ruins) {
    if (o.h <= a.floor + a.lift) continue;
    const d = sub(p, o.pos),
      gap = Math.hypot(...d);
    if (gap < o.r + 0.32) p = add(o.pos, gap ? mul(d, (o.r + 0.32) / gap) : [o.r + 0.32, 0, 0]);
  }
  return p;
}

export function support(a) {
  // Keep the landing surface until the trailing edge of the footprint
  // clears it, otherwise the wall correction can launch a walking actor.
  let height = 0;
  for (const o of ruins) {
    if (o.h > 0.8) continue;
    const edge = o.r + (a.floor === o.h ? 0.32 : 0.12);
    if (Math.hypot(a.pos[0] - o.pos[0], a.pos[2] - o.pos[2]) < edge) height = o.h;
  }
  if (height === a.floor || height > a.floor + a.lift) return;
  // Preserve world height when jumping over an edge or stepping off it.
  a.lift = Math.max(0, a.lift + a.floor - height);
  a.floor = height;
  if (a.rig) a.rig.plant = {};
}

// Pick a side once per obstruction. Re-evaluating the side each frame
// can leave a moving NPC oscillating directly behind a post.
export function detour(b, a, side, time, velocity) {
  const to = sub(a.pos, b.pos);
  const length = Math.hypot(...to) || 1;
  const f = mul(to, 1 / length);
  const right = [-f[2], 0, f[0]];
  let nearest = Infinity,
    obstacle = null,
    offset;
  for (const o of ruins) {
    const d = sub(o.pos, b.pos);
    const along = dot(d, f),
      lateral = dot(d, right);
    // Require a little more clearance before ending a detour than before
    // starting one. Otherwise a grazing path toggles direction every tick.
    const extra = b.around === o ? 0.25 : 0;
    if (
      along < 0.1 - extra ||
      along > Math.min(length - 0.28, 2.6) + extra ||
      Math.abs(lateral) > o.r + 0.37 + extra
    )
      continue;
    if (along < nearest) {
      nearest = along;
      obstacle = o;
      offset = lateral;
    }
  }
  if (!obstacle) {
    b.around = null;
    return null;
  }
  if (b.around !== obstacle) {
    b.around = obstacle;
    b.routeSide = Math.abs(offset) > 0.05 ? -Math.sign(offset) : side;
    b.reconsider = time + 1.85;
  } else if (time >= b.reconsider) {
    // When both players keep circling the same stone, meet the player
    // coming the other way instead of following indefinitely.
    if (dot(velocity, right) * b.routeSide < -0.8) b.routeSide *= -1;
    b.reconsider = time + 1.85;
  }
  const corner = unit((nearest - obstacle.r - 0.25) / 1.35);
  return { x: b.routeSide * (1.9 - 0.83 * corner), z: 0.32 + 1.6 * corner };
}

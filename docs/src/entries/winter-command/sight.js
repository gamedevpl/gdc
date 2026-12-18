import { pose, response } from "./rig.js";
import { weapon } from "./trooper.js";
const { hypot, min, max } = Math;
// Let a runner plant a boot on a fallen tree. High walls still block
// the path. Sample on both sides of the stride to avoid a single-frame hop.
function stepOver(a, field) {
  if (!field.combined || !a.pace || a.ramp || a.prone) return 0;
  let amount = 0;
  for (let i = -2; i <= 2; i++) {
    const x = a.x + Math.cos(a.dir) * 0.32 * i,
      z = a.z - Math.sin(a.dir) * 0.32 * i;
    const top = field.top(x, z);
    if (!top) continue;
    const rise = top - field.height(x, z);
    if (rise > 0.29 && rise < 0.56) amount = max(amount, (1 - 0.32 * Math.abs(i)) * rise);
  }
  return amount;
}
export function grounded(a, field) {
  return {
    ...a,
    base: field.height(a.x, a.z) + 0.712 * a.ramp,
    vault: stepOver(a, field),
    floor: (x, z) => field.foot(x, z),
    clearance: (x, z) => field.top(x, z),
  };
}
export function muzzle(a, field, time) {
  const actor = grounded(a, field);
  return weapon(pose(actor, a.shock, time), actor, response(a.shock, time)).tip;
}
export function eye(a, field) {
  return [
    a.x,
    field.height(a.x, a.z) + (1.48 - 0.39 * (a.kneel || 0)) * (1 - (a.prone || 0)) + 0.39 * (a.prone || 0),
    a.z,
  ];
}
export function cloud(p, time) {
  const t = time - p.at;
  return { x: p.x + t * 0.62, z: p.z + t * 0.28, r: max(0, min(t * 3, 11, (p.until - time) * 2)) };
}

export function smokeBetween(from, to, field) {
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  const c = field.combined;
  if (c) {
    if (c.snow > 0.1 && dx * dx + dz * dz > (410 - 245 * c.snow) ** 2) return true;
    for (const p of c.smoke) {
      const smoke = cloud(p, field.now),
        r = smoke.r;
      const x = smoke.x - from[0],
        z = smoke.z - from[2];
      const u = max(0, min(1, (dx * x + dz * z) / max(0.001, dx * dx + dz * dz)));
      if (hypot(x - dx * u, z - dz * u) < r && from[1] + (to[1] - from[1]) * u < field.height(smoke.x, smoke.z) + r)
        return true;
    }
  }
  for (let i = field.impacts.length - 1; i >= 0; i--) {
    const hit = field.impacts[i],
      age = field.now - hit.time;
    if (age > 25) break;
    if (!(age > 0.35)) continue;
    for (const p of hit.points) {
      const x = p.x + age * 2.85 - from[0],
        z = p.z + age * 1.35 - from[2];
      const t = max(0, min(1, (dx * x + dz * z) / max(0.001, dx * dx + dz * dz)));
      if (
        hypot(x - dx * t, z - dz * t) < min(4 + age * 1.22, 18, (25 - age) * 1.8) &&
        from[1] + (to[1] - from[1]) * t < field.height(p.x, p.z) + min(24, 3 + age * 3.4)
      )
        return true;
    }
  }
  return false;
}
// Test the actual segment leaving the barrel, including the last metre.
export function obstruction(from, to, field, step = 0.19) {
  const dx = to[0] - from[0],
    dz = to[2] - from[2],
    dy = to[1] - from[1];
  const n = Math.ceil(hypot(dx, dz) / step);
  for (let i = 1; i < n; i++) {
    const u = i / n,
      x = from[0] + u * dx,
      z = from[2] + u * dz,
      y = from[1] + u * dy;
    if (field.top(x, z) > y - 0.018 || ((step < 0.3 || i % 3 === 0) && field.height(x, z) > y - 0.045))
      return [x, y, z];
  }
  return null;
}
export function visible(a, b, field) {
  const from = eye(a, field),
    to = eye(b, field);
  return !smokeBetween(from, to, field) && !obstruction(from, to, field, 0.46);
}
export function shielded(actor, x, z, field) {
  const dx = x - actor.x,
    dz = z - actor.z,
    d = hypot(dx, dz);
  const floor = field.height(actor.x, actor.z);
  for (let r = 0.52; r < min(d, 3.8); r += 0.36) {
    const u = actor.x + (dx * r) / d,
      v = actor.z + (dz * r) / d;
    if (max(field.top(u, v), field.height(u, v)) > floor + 0.41) return true;
  }
  return false;
}
export function blastShield(a, x, z, field) {
  return !!obstruction([x, field.height(x, z) + 0.62, z], [a.x, field.height(a.x, a.z) + 0.85, a.z], field, 0.24);
}

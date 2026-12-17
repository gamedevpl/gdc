import { pose, response } from "./rig.js";
import { weapon } from "./trooper.js";
const { hypot, min, max } = Math;
export function grounded(a, field) {
  return {
    ...a,
    base: field.height(a.x, a.z) + 0.712 * a.ramp,
    floor: (x, z) => field.foot(x, z),
    clearance: (x, z) => field.top(x, z),
  };
}
export function muzzle(a, field, time) {
  const actor = grounded(a, field);
  return weapon(pose(actor, a.shock, time), actor, response(a.shock, time)).tip;
}
export function eye(a, field) {
  return [a.x, field.height(a.x, a.z) + 1.48 - 0.39 * (a.kneel || 0), a.z];
}
export function smokeBetween(from, to, field) {
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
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

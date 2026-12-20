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

function smokePlumes(field) {
  const c = field.combined;
  const smokeLen = c ? c.smoke.length : 0;
  const impLen = field.impacts.length;
  const now = field.now;
  const cached = field._smokeCache;
  if (cached && cached.now === now && cached.impLen === impLen && cached.smokeLen === smokeLen) return cached.list;
  const list = [];
  if (c) {
    for (let i = 0; i < smokeLen; i++) {
      const smoke = cloud(c.smoke[i], now);
      if (smoke.r > 0)
        list.push({
          x: smoke.x,
          z: smoke.z,
          r: smoke.r,
          r2: smoke.r * smoke.r,
          topY: field.height(smoke.x, smoke.z) + smoke.r,
        });
    }
  }
  for (let i = impLen - 1; i >= 0; i--) {
    const hit = field.impacts[i],
      age = now - hit.time;
    if (age > 25) break;
    if (!(age > 0.35)) continue;
    const r = min(4 + age * 1.22, 18, (25 - age) * 1.8);
    if (r <= 0) continue;
    const r2 = r * r;
    const lift = min(24, 3 + age * 3.4);
    const ox = age * 2.85,
      oz = age * 1.35;
    for (const p of hit.points) {
      list.push({ x: p.x + ox, z: p.z + oz, r, r2, topY: field.height(p.x, p.z) + lift });
    }
  }
  field._smokeCache = { now, impLen, smokeLen, list };
  return list;
}

export function smokeBetween(from, to, field) {
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  const seg2 = dx * dx + dz * dz;
  const c = field.combined;
  if (c && c.snow > 0.1 && seg2 > (410 - 245 * c.snow) ** 2) return true;
  const list = smokePlumes(field);
  if (!list.length) return false;
  const invSeg = 1 / max(0.001, seg2);
  const dy = to[1] - from[1];
  const fx = from[0],
    fy = from[1],
    fz = from[2];
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const x = s.x - fx,
      z = s.z - fz;
    let u = (dx * x + dz * z) * invSeg;
    if (u < 0) u = 0;
    else if (u > 1) u = 1;
    const rx = x - dx * u,
      rz = z - dz * u;
    if (rx * rx + rz * rz < s.r2 && fy + dy * u < s.topY) return true;
  }
  return false;
}
// Test the actual segment leaving the barrel, including the last metre.
export function obstruction(from, to, field, step = 0.19) {
  const dx = to[0] - from[0],
    dz = to[2] - from[2],
    dy = to[1] - from[1];
  const n = Math.ceil(hypot(dx, dz) / step);
  if (n <= 1) return null;
  const invN = 1 / n,
    sx = dx * invN,
    sz = dz * invN,
    sy = dy * invN;
  const checkEvery = step < 0.3;
  const hasRaster = typeof field.raster === "function";
  let lastTileX = NaN,
    lastTileZ = NaN,
    tileData = null;
  let x = from[0],
    z = from[2],
    y = from[1];
  for (let i = 1; i < n; i++) {
    x += sx;
    z += sz;
    y += sy;
    let top = 0;
    if (hasRaster) {
      const tx = Math.floor(x * 0.0625),
        tz = Math.floor(z * 0.0625);
      if (tx !== lastTileX || tz !== lastTileZ) {
        lastTileX = tx;
        lastTileZ = tz;
        tileData = field.raster(x, z);
      }
      if (!tileData.empty) {
        const ci = Math.floor(x * 2.5) - 40 * tx + 40 * (Math.floor(z * 2.5) - 40 * tz);
        top = tileData.tops[ci];
      }
    } else top = field.top(x, z);
    if (top > y - 0.018 || ((checkEvery || i % 3 === 0) && field.height(x, z) > y - 0.045)) return [x, y, z];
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

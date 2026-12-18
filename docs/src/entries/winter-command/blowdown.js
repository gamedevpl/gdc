import { pine } from "./geometry.js";
import { batch } from "./primitives.js";
import { mulberry32 } from "./gl-utils.js";
const { cos, sin, atan2, hypot, sqrt, min, max } = Math;

export function blastDamage(trees, impacts) {
  const fallen = [];
  const bins = new Map(),
    key = (x, z) => Math.floor(x / 32) + 65536 * Math.floor(z / 32);
  for (const hit of impacts)
    for (const p of hit.points)
      for (const dx of [-10, 10])
        for (const dz of [-10, 10]) {
          const k = key(p.x + dx, p.z + dz);
          if (!bins.has(k)) bins.set(k, []);
          const bin = bins.get(k);
          if (bin.at(-1) !== hit) bin.push(hit);
        }
  const standing = trees.filter((tree) => {
    const [x, y, z, h] = tree;
    const nearby = bins.get(key(x, z));
    if (!nearby) return true;
    for (const { points, time } of nearby)
      for (const p of points) {
        if (Math.abs(x - p.x) > 10) continue;
        const d = hypot(x - p.x, z - p.z);
        if (d > 10 - 0.14 * h) continue;
        const angle = atan2(z - p.z, x - p.x) + 0.15 * sin(z + x);
        const crown = batch();
        pine(crown.add, mulberry32((x * 313 + z * 681) | 0), () => y, x, z, h);
        fallen.push({ tree, crown: crown.data, angle, start: time + d * 0.031 });
        return false;
      }
    return true;
  });
  return { standing, fallen };
}

// Rotate the original boughs around a point at the base. The first
// impact sets the direction even when a later shell hits the same tree.
export function topple(fallen, time, height) {
  const out = batch();
  for (const {
    tree: [x, y, z, h],
    angle,
    crown,
    start,
  } of fallen) {
    const dx = cos(angle),
      dz = sin(angle);
    const t = max(0, (time - start) / (0.46 * sqrt(h)));
    const ground = height(x + h * dx, z + h * dz);
    const rest = atan2(h, ground - y + h * 0.08);
    const a =
      rest * min(1, t * (0.27 + 0.73 * t)) - (t > 1 ? 0.09 * Math.abs(sin(11 * (t - 1))) * Math.exp(-6 * (t - 1)) : 0);
    const c = cos(a),
      s = sin(a);
    out.add("round", x, y + 0.18, z, 0.29, 0.69, 0.29, 0x44332b);
    // Each instance stores three basis vectors and a translation.
    function rotate(buf, i, j, k, ox = 0, oy = 0, oz = 0) {
      const u = buf[i] - ox,
        v = buf[j] - oy,
        w = buf[k] - oz;
      const along = dx * u + dz * w;
      const delta = along * (c - 1) + v * s;
      buf[i] += dx * delta;
      buf[j] = oy + v * c - along * s;
      buf[k] += dz * delta;
    }
    for (const [name, source] of Object.entries(crown)) {
      const values = (out.data[name] ??= []);
      const first = values.length;
      values.push(...source);
      for (let i = first; i < values.length; i += 16) {
        for (let j = i; j < i + 12; j += 4) rotate(values, j, j + 1, j + 2);
        rotate(values, i + 3, i + 7, i + 11, x, y + 0.31, z);
      }
    }
  }
  return out.data;
}

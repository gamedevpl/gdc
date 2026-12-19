import { batch } from "./primitives.js";
import { worldGeometry, height } from "./landscape.js";
import { blastDamage } from "./blowdown.js";
import { mulberry32 } from "./gl-utils.js";

const { abs, hypot, sin, cos, min, max } = Math;
export function depression(x, z, points) {
  let depth = 0;
  for (const p of points) {
    if (abs(p.x - x) > 5 || abs(p.z - z) > 5) continue;
    const r = hypot(x - p.x, z - p.z) / (3.42 + 0.45 * sin(p.x * 17));
    if (r < 1.38) depth += 0.22 * max(0, 1 - abs(r - 1) * 2.65) ** 2 - 1.42 * max(0, 1 - r * r) ** 2;
  }
  return max(-2.2, depth);
}
// The same one-metre triangles are used by the mesh and the feet.
export function surface(points) {
  if (!points.length) return height;
  // A line of sight can sample the same two tiles hundreds of times.
  const bins = new Map(),
    id = (x, z) => Math.floor(x / 32) + Math.floor(z / 32) * 65536;
  for (const p of points)
    for (const dx of [-7, 7])
      for (const dz of [-7, 7]) {
        const k = id(p.x + dx, p.z + dz);
        if (!bins.has(k)) bins.set(k, []);
        const bin = bins.get(k);
        if (bin.at(-1) !== p) bin.push(p);
      }
  let key, local;
  return (x, z) => {
    const base = height(x, z);
    const k = id(x, z);
    if (k !== key) {
      key = k;
      local = bins.get(k);
    }
    if (!local) return base;
    for (const p of local)
      if (abs(p.x - x) < 7 && abs(p.z - z) < 7) {
        const i = Math.floor(x),
          j = Math.floor(z),
          u = x - i,
          v = z - j;
        const d = (a, b) => depression(i + a, j + b, local);
        return (
          base +
          (u + v < 1
            ? d(0, 0) * (1 - u - v) + d(1, 0) * u + d(0, 1) * v
            : d(1, 1) * (u + v - 1) + d(1, 0) * (1 - v) + d(0, 1) * (1 - u))
        );
      }
    return base;
  };
}
export function debris(impacts, floor) {
  const scene = worldGeometry(),
    broken = new Set(),
    scraps = batch(),
    blocks = [];
  const forest = impacts.length ? blastDamage(scene.trees, impacts) : { standing: scene.trees, fallen: [] };
  if (!impacts.length) return { broken, blocks, scraps: scraps.data, forest };
  const points = impacts.flatMap((e) => e.points);
  function ruin(x, z, w, d, yaw, h, color, form = "box") {
    const y = floor(x, z);
    scraps.add(form, x, y + h * 0.42, z, w, h, d, color, yaw, 0.12 * sin(z), 0.14 * cos(x));
    blocks.push({ x, z, c: cos(yaw), s: -sin(yaw), w: w * 0.5, d: d * 0.5, top: y + h, type: "rubble" });
  }
  for (const [x, z, w, d, house] of scene.lots) {
    const { yaw } = house,
      c = cos(yaw),
      s = sin(yaw);
    if (
      !points.some(
        (p) => abs((p.x - x) * c - (p.z - z) * s) < w * 0.5 + 2 && abs((p.z - z) * c + (p.x - x) * s) < d * 0.5 + 2,
      )
    )
      continue;
    broken.add(house);
    const rng = mulberry32(house.first);
    for (let i = 0; i < 78; i++) {
      const u = (rng() - 0.5) * w,
        v = (rng() - 0.5) * d;
      const high = i % 8 === 0;
      ruin(
        x + c * u + s * v,
        z - s * u + c * v,
        high ? 2.45 : 0.4 + rng() * 1.32,
        0.42 + rng() * 0.52,
        yaw + rng() * 0.9,
        high ? 0.83 + rng() : 0.18 + 0.29 * rng(),
        [0x695447, 0x563e32, 0x4c4946, 0x4a3831][i % 4],
      );
    }
  }
  for (const {
    tree: [x, , z, h],
    angle,
  } of forest.fallen) {
    for (let u = 0.6; u < h * 0.86; u += 1.2) {
      const a = x + cos(angle) * u,
        b = z + sin(angle) * u;
      blocks.push({
        x: a,
        z: b,
        c: cos(angle),
        s: sin(angle),
        w: 0.6,
        d: 0.17,
        top: floor(a, b) + 0.46 - (0.18 * u) / h,
        type: "log",
      });
    }
  }
  for (const { x, z } of points) {
    for (let j = 0; j < 12; j++) {
      const u = x + cos(j * 2.39) * (3.1 + (j % 4) * 0.68),
        v = z + sin(j * 2.39) * (3.1 + (j % 4) * 0.68);
      ruin(u, v, 0.28 + 0.1 * (j % 4), 0.35, j, 0.16 + 0.065 * (j % 4), j % 3 ? 0x503b2b : 0x736251, "plate");
    }
  }
  return { broken, blocks, scraps: scraps.data, forest };
}
export function standingBuildings(scene, damage) {
  if (!damage.broken.size) return scene.objects;
  const box = scene.objects.box.slice();
  const gable = scene.objects.gable?.slice();
  const drift = scene.objects.drift?.slice();
  for (const h of damage.broken) {
    box.fill(0, h.first, h.end);
    if (gable && h.gableFirst != null) gable.fill(0, h.gableFirst, h.gableEnd);
    if (drift && h.driftFirst != null) drift.fill(0, h.driftFirst, h.driftEnd);
  }
  return { ...scene.objects, box, ...(gable && { gable }), ...(drift && { drift }) };
}

import { hamlets } from "./hamlets.js";
import { convoyPoint } from "./routes.js";
const { cos, sin, abs, hypot } = Math;

// The western farm and the eastern crossing are on the same road into G5.
export const farm = hamlets.G5[2];
export const crossing = { x: 3470, z: 2010 - (250 * 100) / 870, yaw: Math.atan2(100, 870) };
export function farmPoint(u, v) {
  return [farm.x + farm.c * u + farm.s * v, farm.z - farm.s * u + farm.c * v];
}
export const isFarm = (h) => h?.x === farm.x && h.z === farm.z;
export function farmParts(height) {
  const parts = [];
  function wall(u, v, w, d, h, bottom = 0, color = 0x79604a) {
    const [x, z] = farmPoint(u, v);
    parts.push({
      x,
      z,
      c: farm.c,
      s: -farm.s,
      w: w * 0.5,
      d: d * 0.5,
      top: height(farm.x, farm.z) + h + bottom,
      h,
      color,
    });
  }
  for (const s of [-1, 1]) {
    // Doorways on both ends. Firing slits face north and south.
    for (const n of [-1, 1]) {
      wall(s * farm.w * 0.5, n * (farm.d + 2.6) * 0.25, 0.4, (farm.d - 2.6) * 0.5, 3.8);
      wall(n * (farm.w + 3.4) * 0.25, s * farm.d * 0.5, (farm.w - 3.4) * 0.5, 0.4, 3.8);
    }
    wall(s * farm.w * 0.5, 0, 0.4, 2.6, 1.3, 2.5);
    wall(0, s * farm.d * 0.5, 3.4, 0.4, 0.82, 0, 0x635348);
    wall(0, s * farm.d * 0.5, 3.4, 0.4, 1.61, 2.19);
    wall(s * 2.35, s * 1.8, 1.6, 0.83, 1.12, 0, 0x685239);
  }
  return parts;
}
export function drawCrossroads(mesh, field, cam, op, onScreen) {
  const block = (shape, x, y, z, w, h, d, color, yaw, roll = 0, pitch = 0) =>
    mesh.add(shape, x, y, z, w, h, d, color, yaw, roll, pitch, 4);
  const { height } = field;
  const { x, z, yaw } = crossing;
  const at = op.time + op.fraction;
  if (onScreen(crossing, height(x, z), 112)) {
    const grade = (u, v) => height(x + cos(yaw) * u + sin(yaw) * v, z - sin(yaw) * u + cos(yaw) * v);
    const slope = (grade(11, 0) - grade(-11, 0)) / 22;
    const bank = (grade(0, 6) - grade(0, -6)) / 12;
    const centre = (grade(11, 0) + grade(-11, 0)) * 0.5;
    const beam = (u, v, h, w, d, t, col, tilt = 0) => {
      const a = x + cos(yaw) * u + sin(yaw) * v,
        b = z - sin(yaw) * u + cos(yaw) * v;
      if (abs(v) > 6.2) {
        block("pad", a, height(a, b) + h, b, w, t, d, col, yaw + sin(2.15 * v) * 0.36, tilt, 0.17 * cos(v));
      } else {
        const base = centre + u * slope + v * bank;
        block("box", a, base + h, b, w * Math.hypot(1, slope), t, d, col, yaw, Math.atan(slope), -Math.atan(bank));
      }
    };
    const broken = op.combined.bridgeUntil > at;
    for (let i = -21; i <= 21; i++) {
      if (abs(i) < 2) continue;
      const v = i * 4;
      for (const s of [-1, 1]) {
        const u = s * (5.6 + 0.64 * sin(3 * i + s)) + 1.6 * sin(0.08 * v) + 0.07 * v;
        if (abs(i) > 15 && i % 2) continue;
        if (sin(i * 3.47 + s) > 0.1) {
          beam(u, v, 0.01, 1.28 + 0.47 * sin(i), 2.3 + 1.23 * cos(i), 0.55, 0xb7c7d2, 0.17 * sin(i));
          beam(u + 0.5, v - 1, 0.04, 0.68, 1.06, 0.47, 0x939fa1, -0.28);
        }
        if (i % 3 === 0) beam(u + s * 0.39, v + 0.4, 0.12, 0.87, 1.28, 0.55, 0x746e66, 0.26);
      }
    }
    for (const s of [-1, 1])
      for (const n of [-1, 1]) {
        const len = broken ? 7.3 : 11.4;
        beam(n * (11.35 - len * 0.5), s * 5.87, -0.25, len, 0.49, 0.79, 0x474038);
      }
    for (let i = -16; i <= 16; i++) {
      if (broken && abs(i) < 6) continue;
      beam(i * 0.69, 0, 0.115, 0.677, 12.4, 0.26, i % 3 ? 0x735b42 : 0x8c7557);
      if (cam.span < 160)
        for (const s of [-1, 1]) {
          beam(i * 0.69, s * 5.36, 0.25, 0.676, 1.24 + 0.4 * sin(i * 1.57), 0.085, 0xc0cacf);
          beam(i * 0.69, s * 1.2, 0.25, 0.674, 0.47, 0.02, 0x524236);
          beam(i * 0.69, s * 4.53, 0.252, 0.093, 0.093, 0.046, 0x43332a);
        }
      if (i % 4 === 0) for (const s of [-1, 1]) beam(i * 0.69, s * 6, 0.55, 0.31, 0.31, 1.24, 0x504539);
    }
    for (const s of [-1, 1])
      for (const n of [-1, 1]) {
        const len = broken ? 7.3 : 11.4;
        beam(n * (11.35 - len * 0.5), s * 6, 1.12, len, 0.23, 0.26, 0x604d37);
        beam(n * (11.35 - len * 0.5), s * 6, 1.31, len, 0.29, 0.15, 0xc8d1d1);
      }
  }
  if (!onScreen(farm, height(farm.x, farm.z), 36) || field.farmLost) return;
  for (const p of field.rooms) {
    block("box", p.x, p.top - p.h * 0.5, p.z, p.w * 2, p.h, p.d * 2, p.color, farm.yaw);
    if (p.top > height(farm.x, farm.z) + 3)
      block("pad", p.x, p.top, p.z, p.w * 2 + 0.1, 0.18, p.d * 2 + 0.1, 0xd3dbdf, farm.yaw);
  }
  if (cam.span < 170) {
    const y = height(farm.x, farm.z);
    const timber = (u, v, h, w, d, t, col) => {
      const [x, z] = farmPoint(u, v);
      block("box", x, y + h, z, w, t, d, col, farm.yaw);
    };
    for (const s of [-1, 1]) {
      const edge = s * farm.d * 0.5;
      for (const n of [-1, 1]) {
        const w = (farm.w - 3.4) * 0.5;
        for (let i = 0; i < 14; i++) {
          const tint = [0x865f4a, 0x886553, 0x705345][i % 3];
          timber(n * (farm.w + 3.4) * 0.25, edge, i * 0.266 + 0.14, w, 0.25, 0.46, tint);
        }
        timber(n * 1.71, edge, 1.95, 0.16, 0.58, 2.77, 0x4f3d33);
        timber(n * 1.7, edge, 2.3, 0.27, 0.68, 0.21, 0xc1bdab);
        timber(s * farm.w * 0.5, n * 1.36, 1.32, 0.56, 0.18, 2.69, 0x443329);
        timber(s * farm.w * 0.5, n * farm.d * 0.5, 1.82, 0.54, 0.56, 3.83, 0x4e3d32);
        timber(s * 2.35 + n * 0.56, s * 1.8, 0.56, 0.077, 0.89, 1.17, 0x373432);
      }
      timber(0, edge, 0.85, 3.74, 0.65, 0.16, 0x98806a);
      timber(0, edge, 2.32, 3.76, 0.66, 0.23, 0x543d2a);
      timber(s * farm.w * 0.5, 0, 2.63, 0.69, 3.33, 0.21, 0x6a4830);
      timber(s * 2.35, s * 1.8, 0.56, 1.66, 0.86, 0.084, 0x423626);
      for (const n of [-1, 1]) timber(n * farm.w * 0.25, edge, 0.21, farm.w * 0.5, 0.53, 0.42, 0x544841);
    }
  }
  // Peel back the roof on inspection, keeping the walls and firing slits.
  const cover = Math.min(1, Math.max(0, (cam.span - 66) / 32));
  const y = height(farm.x, farm.z);
  for (const s of [-1, 1]) {
    const [u, v] = farmPoint(0, s * farm.d * 0.25);
    if (cover > 0)
      block("box", u, y + 4.4, v, farm.w + 1, 0.49, farm.d * 0.59 * cover, 0xbecbce, farm.yaw, 0, s * 0.38);
  }
}

export function crossingHold(op, g) {
  if (op.combined.bridgeUntil <= op.time || !g.to || g.members || g.back || !g.strength) return false;
  const p = convoyPoint(g, 1);
  const x = p.x - crossing.x,
    z = p.z - crossing.z;
  if (hypot(x, z) > 38 || abs(x * sin(crossing.yaw) + z * cos(crossing.yaw)) > 8) return false;
  if (g.role === "truck") op.combined.bridgeUntil = Math.min(op.combined.bridgeUntil, op.time + 9);
  return true;
}

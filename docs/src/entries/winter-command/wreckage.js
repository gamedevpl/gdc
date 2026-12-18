import { APC, fittings } from "./carrier.js";
import { batch } from "./primitives.js";
const { sin, cos, min, max, PI, exp } = Math;

// Keep the turret, its optics and the barrel on a single rigid transform.
// The trajectory is sampled by age, independent of the drone or frame rate.
const pieces = new WeakMap();
function piecesFor(p) {
  if (pieces.has(p)) return pieces.get(p);
  const list = [];
  for (const [x, y, z, up, speed, angle, rest] of [
    [0.34, 2.38, 0, 9.3, 4.7, p.kick, 0.34],
    [2.18, 0.603, 1.14, 6.6, 7.3, PI / 2 - p.yaw + 0.37, 0.28],
    [-2.26, 0.603, -1.14, 7.2, 6.4, -PI / 2 - p.yaw - 0.27, 0.28],
  ]) {
    const local = batch();
    const parts = fittings(local.add, { age: -1, offset: 0, x: 0, bearing: p.bearing });
    if (z) parts.wheel(x, Math.sign(z));
    else parts.turret();
    const startX = p.x + cos(p.yaw) * x + sin(p.yaw) * z,
      startZ = p.z - sin(p.yaw) * x + cos(p.yaw) * z;
    list.push({ local: local.data, x, y, z, up, speed, angle, rest, startX, startZ });
  }
  pieces.set(p, list);
  return list;
}
// Trace the arc against walls rather than displacing it with the ground
// below. Resting pieces keep their impact position when the camera moves.
export function flightLimit(piece, field, flight) {
  if (piece.limit != null) return piece.limit;
  const { startX: x, startZ: z, y, up, speed, angle } = piece;
  const base = field.height(x, z);
  for (let t = 0.18; t < flight; t += 0.04) {
    const a = x + Math.cos(angle) * speed * t,
      b = z + Math.sin(angle) * speed * t;
    if (field.top(a, b) > base + y + t * (up - 4.905 * t) - 0.15) return (piece.limit = t - 0.04);
  }
  return (piece.limit = Infinity);
}
export function flyingParts(mesh, p, age, height, field) {
  for (const piece of piecesFor(p)) {
    const { local, x, y, z, up, speed, angle, rest, startX, startZ } = piece;
    const flight = (up + Math.sqrt(up * up + 19.62 * (y - rest))) / 9.81;
    const after = max(0, age - flight),
      t = min(flight, age);
    const travel =
      speed * min(field ? flightLimit(piece, field, flight) : Infinity, t + 0.43 * (1 - exp(-after * 1.72)));
    const wx = startX + cos(angle) * travel,
      wz = startZ + sin(angle) * travel;
    const bounce = after < 0.52 ? 4.905 * after * (0.52 - after) : 0;
    const wy = height(wx, wz) + max(rest, y + t * (up - 4.905 * t)) + bounce;
    const yaw = p.yaw + (t + 0.33 * (1 - exp(-after * 3))) * (z ? 3.5 : 2.1);
    const spin = (z ? Math.sign(z) * PI * 2.5 : PI * 2) * min(1, age / (flight + 0.42));
    const c = cos(yaw),
      s = sin(yaw),
      a = cos(spin),
      b = sin(spin);
    for (const [name, data] of Object.entries(local)) {
      const out = (mesh.data[name] ??= []);
      for (let i = 0; i < data.length; i += 16) {
        const u = data[i + 3] - x,
          v = data[i + 7] - y,
          w = data[i + 11] - APC[2] - z;
        const pos = [wx + c * u + s * (b * v + a * w), wy + a * v - b * w, wz - s * u + c * (b * v + a * w)];
        for (let j = 0; j < 3; j++) {
          const k = i + j * 4,
            dx = data[k],
            dy = data[k + 1],
            dz = data[k + 2];
          out.push(c * dx + s * (b * dy + a * dz), a * dy - b * dz, -s * dx + c * (b * dy + a * dz), pos[j]);
        }
        out.push(data[i + 12] * 0.63, data[i + 13] * 0.63, data[i + 14] * 0.63, data[i + 15]);
      }
    }
  }
}

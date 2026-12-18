import { axles, fittings } from "./carrier.js";
const { min, max, sin, cos, hypot, atan2, PI } = Math;
const clamp = (v, n) => max(-n, min(n, v));

// Eight contact patches under the chassis. Fit pitch and roll to the
// ground plane, then let each hub travel relative to that plane.
export function chassis(p, height) {
  const c = cos(p.yaw),
    s = sin(p.yaw),
    centre = height(p.x, p.z);
  const samples = [];
  let sum = 0,
    roll = 0,
    pitch = 0,
    length = 0;
  for (const x of axles)
    for (const side of [-1, 1]) {
      const z = side * 1.14;
      const dh = clamp(height(p.x + c * x + s * z, p.z - s * x + c * z) - centre, 0.86);
      samples.push({ x, side, z, dh });
      sum += dh;
      pitch += x * dh;
      roll += z * dh;
      length += x * x;
    }
  const heave = sum / 8,
    bank = clamp(roll / (8 * 1.14 ** 2), 0.23) + clamp((p.turn ?? 0) * p.speed * 0.008, 0.055);
  const slope = clamp(pitch / length, 0.29) + clamp((p.accel ?? 0) * 0.003, 0.045);
  const hubs = {};
  for (const { x, side, z, dh } of samples) hubs[x + ":" + side] = clamp(dh - heave - slope * x - bank * z, 0.34);
  return { pitch: atan2(slope, 1), tilt: bank, jolt: heave, hubs };
}

export function runningGear(path, t) {
  if (!path || path.length < 2) return {};
  const n = path.length - 1,
    i = min(n - 1, max(0, Math.floor(t * n)));
  const a = path[i],
    b = path[i + 1];
  const turn = atan2(sin(b.yaw - a.yaw), cos(b.yaw - a.yaw)) * n;
  const speed = hypot(a.x - b.x, a.z - b.z) * n;
  return { turn, accel: (speed - (a.velocity ?? speed)) * n, steer: clamp(atan2(turn * 3, max(1, speed)), 0.46) };
}
const paint = 0x5d6958,
  dark = 0x29302c,
  rubber = 0x202426,
  snow = 0xc0caca;
export function tank(mesh, state, pixels) {
  const { box, part } = fittings(mesh.add, state),
    a = state.bearing;
  const detail = pixels > 54;
  box(0, 0.84, 0, 6.35, 0.95, 2.4, dark);
  box(-0.12, 1.31, 0, 6.15, 0.62, 2.91, paint);
  box(2.69, 1.49, 0, 1.08, 0.32, 2.84, paint, 0, -0.37);
  for (const s of [-1, 1]) {
    box(0, 0.56, s * 1.24, 5.92, 1.03, 0.54, rubber);
    box(0.02, 1.08, s * 1.39, 6.16, 0.54, 0.3, paint);
    if (pixels < 15) continue;
    for (let i = 0; i < 7; i++) {
      const x = -2.51 + 0.83 * i;
      part("round", x, 0.53, s * 1.52, 0.8, 0.084, 0.8, dark, 0, 0, PI / 2);
      part("round", x, 0.53, s * 1.57, 0.58, 0.068, 0.58, paint, 0, 0, PI / 2);
      box(x, 1.23, s * 1.53, 0.76, 0.53, 0.19, 0x69705a, 0, 0, -s * 0.13);
      if (detail) part("round", x, 0.53, s * 1.61, 0.23, 0.078, 0.23, dark, 0, 0, PI / 2);
    }
    if (detail)
      for (let i = 0; i < 27; i++)
        box(-2.93 + (i * 0.22 + (state.travel % 0.22)), 0.12, s * 1.26, 0.158, 0.15, 0.61, 0x3c3933);
    box(-1.87, 1.64, s * 0.99, 1.49, 0.12, 0.43, snow);
    box(3.12, 1.21, s * 0.96, 0.14, 0.12, 0.21, 0xffdb94, 0, 0, 0, 3);
  }
  if (state.sections.size) return;
  part("plate", 0.02, 1.79, 0, 2.99, 0.64, 2.48, paint, a);
  const top = (x, y, z, w, h, d, color, angle = 0) =>
    box(0.34 + x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a), w, h, d, color, a + angle);
  top(-0.3, 2.12, 0, 2.49, 0.45, 1.97, paint);
  top(-0.65, 2.365, 0, 0.39, 0.043, 1.96, state.band);
  top(1.67, 2.28, 0, 2.68, 0.17, 0.17, 0x434c41);
  top(2.89, 2.28, 0, 0.29, 0.23, 0.23, dark);
  if (!detail) return;
  top(0.61, 2.24, 0, 0.76, 0.43, 0.69, dark);
  top(-1.63, 2.06, 0, 0.38, 0.42, 1.96, 0x77755e);
  top(-0.87, 3.04, 0.71, 0.032, 1.69, 0.032, dark);
  for (const s of [-1, 1]) {
    top(0.14, 2.4, s * 0.51, 0.6, 0.15, 0.48, dark);
    top(0.12, 2.51, s * 0.51, 0.49, 0.12, 0.41, paint);
    for (let i = 0; i < 5; i++) top(-1.2 + 0.49 * i, 2.04, s * 1.01, 0.44, 0.36, 0.19, 0x757b68);
  }
}

export function truck(mesh, state, pixels) {
  const { box, part } = fittings(mesh.add, state);
  box(0, 0.73, 0, 6.4, 0.53, 2.22, dark);
  box(-1.04, 1.51, 0, 4.16, 1.37, 2.36, paint);
  box(-1.06, 2.36, 0, 4.18, 0.54, 2.26, 0x867f63);
  box(-1.06, 2.67, 0, 4.22, 0.13, 2.19, snow);
  box(2.08, 1.63, 0, 2.01, 1.87, 2.33, 0x6d7457);
  // Rubber surrounds sit just behind the glass and retain a dark edge in sunlight.
  box(3.09, 2.03, 0, 0.084, 0.79, 2.135, rubber, 0, 0, 0, 9);
  box(3.1, 2.03, 0, 0.086, 0.71, 2.04, 0x273b42, 0, 0, 0, 16);
  box(3.15, 2.03, 0, 0.03, 0.73, 0.067, dark);
  box(3.13, 1.26, 0, 0.13, 0.51, 1.32, dark);
  box(2.08, 2.58, 0, 2.13, 0.14, 2.37, snow);
  box(2.08, 2.66, 0, 0.56, 0.05, 2.28, state.band);
  for (const s of [-1, 1]) {
    box(2.18, 2.04, s * 1.17, 1.505, 0.79, 0.07, rubber, 0, 0, 0, 9);
    box(2.18, 2.04, s * 1.18, 1.41, 0.7, 0.08, 0x34444b, 0, 0, 0, 16);
    box(3.13, 1.24, s * 0.89, 0.13, 0.16, 0.28, 0xffe6ba, 0, 0, 0, 3);
    for (const x of [-2.26, -0.77, 2.18]) {
      const y = 0.6 + (state.hubs?.[x + ":" + s] ?? 0);
      part("tyre", x, y, s * 1.13, 1.18, 0.49, 1.18, rubber, 0, 0, PI / 2, 9);
      if (pixels > 22) part("round", x, y, s * 1.39, 0.69, 0.085, 0.69, paint, 0, 0, PI / 2);
    }
    if (pixels > 25) {
      for (let n = 0; n < 6; n++) box(-2.86 + n * 0.73, 1.99, s * 1.18, 0.057, 1.29, 0.047, dark);
      box(-1.1, 1.26, s * 1.2, 4.11, 0.095, 0.065, dark);
      box(2.92, 2.06, s * 1.31, 0.17, 0.33, 0.15, dark);
      box(-3.16, 1.14, s * 0.86, 0.11, 0.14, 0.24, 0xb63821);
    }
  }
}

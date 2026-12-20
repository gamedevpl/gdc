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
  snow = 0xc0caca,
  steel = 0x3b4240;
export function tank(mesh, state, pixels) {
  const { box, part } = fittings(mesh.add, state),
    a = state.bearing;
  const detail = pixels > 44;
  box(0, 0.84, 0, 6.35, 0.95, 2.4, dark, 0, 0, 0, 10);
  box(-0.12, 1.31, 0, 6.15, 0.62, 2.91, paint);
  // Sloped upper glacis + lower splash guard + driver armoured vision hood.
  box(2.69, 1.49, 0, 1.08, 0.32, 2.84, paint, 0, -0.37);
  box(2.96, 1.02, 0, 0.56, 0.24, 2.66, dark, 0, 0.42, 0, 10);
  box(2.14, 1.69, 0, 0.52, 0.14, 0.64, paint);
  part("lens", 2.38, 1.71, 0, 0.08, 0.08, 0.28, 0x335a6b, 0, 0, 0, 12);
  if (detail) {
    // Glacis ERA explosive reactive armour bricks & twin front tow shackles.
    for (let i = -3; i <= 3; i++) box(2.58, 1.63, i * 0.36, 0.34, 0.12, 0.31, 0x6b745d, 0, -0.37);
    // Rear engine deck cooling louver grilles & twin external fuel drums.
    for (let i = 0; i < 4; i++) box(-2.32 + i * 0.34, 1.65, 0, 0.22, 0.07, 1.78, dark, 0, 0, 0, 10);
    for (const s of [-1, 1]) {
      box(3.26, 1.36, s * 0.72, 0.22, 0.14, 0.16, steel, 0, 0, 0, 10);
      part("round", -3.22, 1.38, s * 0.66, 0.44, 0.94, 0.44, paint, 0, 0, PI / 2);
      part("round", -3.22, 1.38, s * 0.66, 0.46, 0.08, 0.46, dark, 0, 0, PI / 2, 10);
      box(-3.04, 1.54, s * 0.66, 0.34, 0.08, 0.12, dark, 0, 0, 0, 10);
    }
  }
  for (const s of [-1, 1]) {
    box(0, 0.56, s * 1.24, 5.92, 1.03, 0.54, rubber, 0, 0, 0, 9);
    box(0.02, 1.08, s * 1.39, 6.16, 0.54, 0.3, paint);
    if (pixels < 15) continue;
    for (let i = 0; i < 7; i++) {
      const x = -2.51 + 0.83 * i;
      part("tyre", x, 0.53, s * 1.48, 0.82, 0.14, 0.82, rubber, 0, 0, PI / 2, 9);
      part("rim", x, 0.53, s * 1.54, 0.6, 0.09, 0.6, paint, 0, 0, PI / 2);
      box(x, 1.23, s * 1.53, 0.76, 0.53, 0.19, 0x69705a, 0, 0, -s * 0.13);
      if (detail) {
        part("nut", x, 0.53, s * 1.6, 0.23, 0.08, 0.23, dark, 0, 0, PI / 2, 10);
        // Individual reactive skirt plate clamps & bolts.
        box(x, 1.48, s * 1.58, 0.68, 0.07, 0.06, dark, 0, 0, 0, 10);
      }
    }
    if (detail) {
      // Rear drive sprocket + front idler teeth & track shoes.
      part("rim", -2.92, 0.76, s * 1.46, 0.68, 0.18, 0.68, steel, 0, 0, PI / 2, 10);
      part("rim", 2.94, 0.78, s * 1.46, 0.62, 0.16, 0.62, steel, 0, 0, PI / 2, 10);
      for (let i = 0; i < 27; i++)
        box(-2.93 + (i * 0.22 + (state.travel % 0.22)), 0.12, s * 1.26, 0.158, 0.15, 0.61, 0x3c3933, 0, 0, 0, 10);
    }
    box(-1.87, 1.64, s * 0.99, 1.49, 0.12, 0.43, snow);
    box(3.12, 1.21, s * 0.96, 0.14, 0.12, 0.21, 0xffdb94, 0, 0, 0, 3);
    box(-3.1, 1.18, s * 1.18, 0.12, 0.12, 0.18, 0xb83520, 0, 0, 0, 3);
  }
  if (state.sections.size) return;
  part("plate", 0.02, 1.79, 0, 2.99, 0.64, 2.48, paint, a);
  const top = (x, y, z, w, h, d, color, angle = 0, rz = 0, rx = 0, kind = 2, shape = "box") =>
    part(shape, 0.34 + x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a), w, h, d, color, a + angle, rz, rx, kind);
  top(-0.3, 2.12, 0, 2.49, 0.45, 1.97, paint);
  top(-0.65, 2.365, 0, 0.39, 0.043, 1.96, state.band);
  // Cylindrical smoothbore 125mm gun tube, thermal sleeve, bore evacuator & muzzle reference sensor.
  top(1.88, 2.24, 0, 0.165, 3.25, 0.165, 0x434c41, 0, -PI / 2, 0, 10, "round");
  top(1.92, 2.24, 0, 0.26, 0.64, 0.26, 0x525c4e, 0, -PI / 2, 0, 2, "round");
  top(3.45, 2.24, 0, 0.22, 0.24, 0.22, dark, 0, -PI / 2, 0, 10, "round");
  if (!detail) return;
  // Armoured gun mantlet, gunner optic sight hood & rear turret bustle stowage rack.
  top(0.61, 2.24, 0, 0.78, 0.44, 0.72, dark, 0, 0, 0, 10);
  top(0.68, 2.46, -0.44, 0.34, 0.22, 0.26, paint);
  top(0.84, 2.47, -0.44, 0.06, 0.12, 0.16, 0x3b6e82, 0, 0, 0, 12, "lens");
  top(-1.65, 2.08, 0, 0.42, 0.42, 1.96, 0x77755e, 0, 0, 0, 5);
  top(-1.88, 2.18, 0, 0.06, 0.34, 1.98, dark, 0, 0, 0, 10);
  // Whip radio antenna & commander cupola with pintle roof HMG.
  top(-0.87, 3.04, 0.71, 0.032, 1.72, 0.032, dark, 0, 0, 0, 10);
  top(0.12, 2.52, 0.52, 0.62, 0.2, 0.62, paint, 0, 0, 0, 2, "round");
  top(0.38, 2.74, 0.56, 0.08, 0.32, 0.08, dark, 0, 0, 0, 10, "round");
  top(0.74, 2.86, 0.56, 0.065, 0.96, 0.065, dark, 0, -PI / 2, 0, 10, "round");
  top(0.36, 2.84, 0.38, 0.24, 0.18, 0.14, 0x4b5443);
  for (const s of [-1, 1]) {
    top(0.14, 2.4, s * 0.51, 0.6, 0.15, 0.48, dark, 0, 0, 0, 10);
    top(0.12, 2.51, s * 0.51, 0.49, 0.12, 0.41, paint);
    // Turret cheek ERA wedge blocks & twin 4-barrel smoke grenade launchers.
    for (let i = 0; i < 5; i++) top(-1.2 + 0.49 * i, 2.04, s * 1.01, 0.44, 0.36, 0.19, 0x757b68);
    for (let g = 0; g < 4; g++)
      top(0.56 + g * 0.12, 2.18, s * 1.12, 0.082, 0.32, 0.082, dark, s * 0.22, -0.58, 0, 10, "round");
  }
}

export function truck(mesh, state, pixels) {
  const { box, part } = fittings(mesh.add, state);
  const detail = pixels > 24;
  box(0, 0.73, 0, 6.4, 0.53, 2.22, dark, 0, 0, 0, 10);
  // Heavy front bumper with bumperettes & tow shackles.
  box(3.26, 0.78, 0, 0.24, 0.3, 2.38, steel, 0, 0, 0, 10);
  box(-1.04, 1.51, 0, 4.16, 1.37, 2.36, paint);
  if (state.radar != null) {
    // Separate the rotating array, mast and twin elevated launcher banks.
    const a = state.radar;
    box(-1.04, 2.19, 0, 4.17, 0.14, 2.38, dark);
    part("round", 0.33, 3.12, 0, 0.22, 1.89, 0.22, steel);
    box(0.33, 4.03, 0, 0.24, 0.95, 2.34, paint, a);
    box(0.33 + 0.13 * cos(a), 4.03, -0.13 * sin(a), 0.05, 0.76, 2.12, 0x263e48, a);
    box(0.33, 4.54, 0, 0.24, 0.06, 2.34, snow, a);
    for (const s of [-1, 1]) {
      box(-1.74, 2.54, 0.72 * s, 0.95, 0.65, 0.57, steel);
      for (let k = 0; k < 2; k++) {
        const z = (0.48 + k * 0.43) * s;
        part("round", -1.58, 2.99, z, 0.4, 2.76, 0.4, 0x77815c, 0, -1.09);
        part("round", -0.36, 3.63, z, 0.41, 0.12, 0.41, dark, 0, -1.09);
        part("round", -2.72, 2.40, z, 0.41, 0.14, 0.41, steel, 0, -1.09);
      }
    }
  } else {
    part("pad", -1.06, 2.38, 0, 4.2, 0.66, 2.28, 0x867f63, 0, 0, 0, 5);
    box(-1.06, 2.69, 0, 4.18, 0.11, 1.98, snow);
  }
  box(2.08, 1.63, 0, 2.01, 1.87, 2.33, 0x6d7457);
  // Rubber surrounds sit just behind the glass and retain a dark edge in sunlight.
  // Keep exact 3 kind=16 glazing boxes (1 windscreen + 2 side cab windows).
  box(3.09, 2.03, 0, 0.084, 0.79, 2.135, rubber, 0, 0, 0, 9);
  box(3.1, 2.03, 0, 0.086, 0.71, 2.04, 0x273b42, 0, 0, 0, 16);
  box(3.15, 2.03, 0, 0.03, 0.73, 0.067, dark, 0, 0, 0, 10);
  box(3.13, 1.26, 0, 0.13, 0.51, 1.32, dark, 0, 0, 0, 10);
  box(2.08, 2.58, 0, 2.13, 0.14, 2.37, snow);
  box(2.08, 2.66, 0, 0.56, 0.05, 2.28, state.band);
  if (detail) {
    // Radiator louver bars, wiper blades, vertical exhaust stack, fuel tank & under-chassis spare wheel.
    for (let r = 0; r < 4; r++) box(3.19, 1.08 + r * 0.11, 0, 0.04, 0.045, 1.24, steel, 0, 0, 0, 10);
    for (const s of [-0.45, 0.45]) box(3.16, 1.88, s, 0.02, 0.42, 0.025, dark, 0, 0, 0.52, 10);
    part("round", 1.04, 1.88, -1.16, 0.11, 1.85, 0.11, steel, 0, 0, 0, 10);
    part("round", 0.44, 0.78, 1.05, 0.46, 0.92, 0.46, dark, 0, PI / 2, 0, 10);
    part("tyre", 0.36, 0.76, -1.04, 1.04, 0.38, 1.04, rubber, 0, 0, PI / 2, 9);
    // Rear tailgate latch chains & cargo bed plank ribs.
    box(-3.14, 1.56, 0, 0.08, 0.94, 2.24, 0x56614f);
    for (const s of [-0.95, 0.95]) box(-3.19, 1.55, s, 0.06, 0.72, 0.08, dark, 0, 0, 0, 10);
  }
  for (const s of [-1, 1]) {
    box(2.18, 2.04, s * 1.17, 1.505, 0.79, 0.07, rubber, 0, 0, 0, 9);
    box(2.18, 2.04, s * 1.18, 1.41, 0.7, 0.08, 0x34444b, 0, 0, 0, 16);
    box(3.13, 1.24, s * 0.89, 0.13, 0.16, 0.28, 0xffe6ba, 0, 0, 0, 3);
    for (const x of [-2.26, -0.77, 2.18]) {
      const y = 0.6 + (state.hubs?.[x + ":" + s] ?? 0);
      part("tyre", x, y, s * 1.13, 1.18, 0.49, 1.18, rubber, 0, 0, PI / 2, 9);
      if (pixels > 22) {
        part("rim", x, y, s * 1.36, 0.72, 0.11, 0.72, paint, 0, 0, PI / 2);
        part("nut", x, y, s * 1.41, 0.28, 0.09, 0.28, dark, 0, 0, PI / 2, 10);
      }
    }
    if (detail) {
      for (let n = 0; n < 6; n++) box(-2.86 + n * 0.73, 1.99, s * 1.18, 0.057, 1.29, 0.047, dark, 0, 0, 0, 10);
      box(-1.1, 1.26, s * 1.2, 4.11, 0.095, 0.065, dark, 0, 0, 0, 10);
      box(2.92, 2.06, s * 1.31, 0.17, 0.33, 0.15, dark, 0, 0, 0, 10);
      // Cab entry step, door handle, front tow hook & rear rubber mudflap.
      box(2.12, 0.72, s * 1.24, 0.62, 0.06, 0.18, steel, 0, 0, 0, 10);
      box(1.74, 1.48, s * 1.19, 0.18, 0.05, 0.06, dark, 0, 0, 0, 10);
      box(3.38, 0.78, s * 0.64, 0.18, 0.14, 0.14, steel, 0, 0, 0, 10);
      box(-3.04, 0.58, s * 1.12, 0.06, 0.48, 0.44, rubber, 0, 0, 0, 9);
      box(-3.16, 1.14, s * 0.86, 0.11, 0.14, 0.24, 0xb63821, 0, 0, 0, 3);
    }
  }
}

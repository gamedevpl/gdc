import { smoothstep } from "./gl-utils.js";

const { sin, cos, abs, exp, PI } = Math;

const TAU = 2 * PI;

export const APC = [-0.95, 0, 1.05];
// Hinge at the rear edge of the deck. Both the mesh and the gait use
// the upper face of the lowered ramp, measured along the road.
export const gate = { x: -3.32, y: 0.65, angle: 2.026, length: 1.52, deck: 0.712, clearance: 1.94 };
export function rampSurface(state, x, z, ground) {
  const along = state.x + gate.x - x,
    side = Math.abs(z - APC[2]);
  if (side > 0.91 || along < -4.87 || state.sections?.size) return ground;
  if (along <= 0) return gate.deck;
  const angle = gate.angle * state.ramp;
  if (angle <= Math.PI / 2 || along > gate.length * sin(angle) - 0.06 * cos(angle)) return ground;
  return Math.max(ground, gate.y + (0.06 + along * cos(angle)) / sin(angle));
}
// Each axle has two independently removable hull bays. Picking, collision
// and rendering all consult the same set of missing sections.
export const axles = [-2.26, -0.77, 0.76, 2.18];
export function bay(x, z) {
  return Math.max(0, Math.min(3, Math.floor((x + 3) / 1.5))) * 2 + (z < 0 ? 0 : 1);
}
export const BAY_COUNT = axles.length * 2;
// The same assemblies are rendered on the carrier and released as rigid bodies.
const paint = 0x657051,
  trim = 0x444c3c,
  dark = 0x1b2428,
  plate = 0x88906c;
export function fittings(add, state) {
  const { age, offset, sections } = state;
  const damage = smoothstep(0.03, 0.31, age);
  const bounce = (age > 0 ? 0.27 * exp(-age * 4) * sin(age * 18) : 0) + (state.jolt || 0);
  const tilt = state.tilt || 0;
  let turning = false;
  let hub = null;
  function part(shape, x, y, z, w, h, d, c, ry = 0, rz = 0, rx = 0, kind = 2, bayX = x) {
    if (hub) {
      const dx = x - hub.x,
        dz = z - hub.z;
      x = hub.x + dx * cos(hub.yaw) + dz * sin(hub.yaw);
      z = hub.z - dx * sin(hub.yaw) + dz * cos(hub.yaw);
      y += hub.lift;
      ry += hub.yaw;
    }
    if (turning && state.bearing) {
      const a = state.bearing,
        u = x - 0.34;
      x = 0.34 + u * cos(a) + z * sin(a);
      z = z * cos(a) - u * sin(a);
      ry += a;
    }
    if (sections?.size) {
      const section = bay(bayX, z);
      if (sections.has(section)) return;
      const ax = section >> 1;
      const sag = state.lost.has(axles[ax] + ":" + (z < 0 ? -1 : 1)) ? 0.27 : 0.055;
      y -= sag + 0.09 * sin(ax * 13 + z);
      rz += 0.08 * sin(ax * 6.8 + z * 2);
      rx += 0.074 * cos(ax * 11);
      if (kind === 11 || kind === 16) kind = 2;
      if (kind === 2) c = y > 1.3 ? 0x383432 : 0x282728;
    }
    if (kind === 3 && age >= 0) c = 0x302a22;
    // The fractional part seeds the finish in object space, even after ejection.
    const seed = kind === 9 ? 0.5 : 0.5 + 0.4 * sin(17 * x + 13 * z + 5 * w);
    add(
      shape,
      x + state.x,
      y + bounce - 0.16 * damage + z * tilt,
      z + APC[2],
      w,
      h,
      d,
      c,
      ry,
      rz + damage * 0.028,
      rx - tilt,
      kind + seed,
    );
  }
  const box = (...args) => part("box", ...args);
  function wheel(x, s) {
    const roll = -(state.travel ?? offset) / 0.61;
    function disc(shape, r, z, width, c, kind = 2) {
      part(shape, x, 0.603, s * z, r, width, r, c, 0, roll, PI / 2, kind);
    }
    disc("tyre", 1.148, 1.14, 0.531, 0x292d30, 9);
    disc("rim", 0.938, 1.376, 0.043, 0x333739, 9);
    disc("rim", 0.793, 1.398, 0.047, 0x454947, 9);
    disc("rim", 0.722, 1.434, 0.086, plate);
    disc("round", 0.658, 1.418, 0.062, trim);
    disc("round", 0.465, 1.448, 0.061, paint);
    disc("round", 0.294, 1.484, 0.067, trim);
    disc("round", 0.236, 1.522, 0.036, paint);
    disc("round", 0.706, 0.88, 0.064, trim);
    for (let j = 0; j < 24; j++) {
      const a = (j * TAU) / 24 + roll;
      // Opposite tread halves leave a V in the snow. The outer shoulders
      // also support the detached assembly when only one side touches.
      for (const side of [-1, 1]) {
        box(
          x + 0.562 * cos(a),
          0.603 + 0.562 * sin(a),
          s * 1.14 + side * 0.126,
          0.093,
          0.091,
          0.282,
          0x343737,
          0,
          a,
          0.33 * side,
          9,
        );
      }
      if (j % 2) continue;
      function stud(dist, z, width, h, c, kind) {
        part("nut", x + dist * cos(a), 0.603 + dist * sin(a), s * z, width, h, width, c, 0, a, PI / 2, kind);
      }
      stud(0.266, 1.45, 0.082, 0.022, dark, 9);
      stud(0.185, 1.486, 0.045, 0.036, 0x939181, 10);
    }
  }
  function panel(i, s) {
    const x = -2.76 + i * 0.81;
    const bent = state.dents?.has(i + ":" + s);
    const color = i === 2 ? (state.band ?? 0x349bb0) : paint;
    if (bent) {
      box(x, 1.55, 1.285 * s, 0.78, 0.51, 0.051, trim);
      part("buckle", x, 1.55, s * 1.345, 0.775, 0.5, 0.153, color, s < 0 ? PI : 0);
      for (const sign of [-1, 1]) box(x + 0.37 * sign, 1.55, 1.323 * s, 0.032, 0.5, 0.051, trim);
      box(x - 0.094, 1.56, 1.333 * s, 0.191, 0.021, 0.022, dark, 0, s * 0.38, 0, 10, x);
    } else box(x, 1.55, 1.297 * s, 0.78, 0.51, 0.1, color);
    box(x, 1.9, 1.17 * s, 0.78, 0.39, 0.09, i === 2 ? (state.band ?? 0x42b1be) : plate, 0, 0, -s * 0.59);
    box(x, 1.815, 1.316 * s, 0.749, 0.024, 0.061, trim);
    for (const p of [-0.304, 0.304]) {
      for (const h of [1.393, 1.723]) {
        part("round", x + p, h, 1.351 * s, 0.077, 0.014, 0.077, trim, 0, 0, PI / 2, 10, x);
        part("nut", x + p, h, 1.37 * s, 0.052, 0.034, 0.052, 0x747762, 0, p, PI / 2, 10, x);
      }
      box(x + p, 1.898, 1.233 * s, 0.043, 0.178, 0.034, trim, 0, 0, -s * 0.59, 10, x);
    }
    if (i === 1 || i === 5) {
      box(x, 1.592, s * 1.354, 0.354, 0.058, 0.032, dark);
      for (const p of [-0.138, 0.138]) box(x + p, 1.58, s * 1.388, 0.033, 0.068, 0.084, trim);
      part("round", x, 1.56, s * 1.42, 0.031, 0.298, 0.031, 0x878675, 0, PI / 2, 0, 10);
    }
    if (i === 4)
      for (const q of [-1, 1]) box(x + 0.06, 1.545 + 0.091 * q, 1.354 * s, 0.3, 0.06, 0.025, 0xe5e3d3, 0, -q * 0.61);
  }
  function suspension(x, s) {
    // Hinged wishbones and a damper go with the wheel when it tears loose.
    for (const dir of [-1, 1]) {
      box(x + 0.201 * dir, 0.617, 0.986 * s, 0.471, 0.071, 0.084, trim, 0, -dir * 0.31, 0, 10, x);
      part("round", x + 0.387 * dir, 0.545, s * 0.997, 0.129, 0.15, 0.129, dark, 0, 0, PI / 2, 10, x);
    }
    part("round", x, 0.899, s * 1.033, 0.099, 0.6, 0.099, plate, 0, 0.19, 0, 10);
    for (let i = 0; i < 6; i++)
      part("round", x - 0.011 * i, 0.861 + i * 0.048, s * 1.033, 0.177, 0.024, 0.177, trim, 0, 0.19, 0, 10, x);
  }
  function turret() {
    turning = true;
    part("round", 0.33, 2.13, 0, 1.69, 0.2, 1.69, dark);
    part("plate", 0.34, 2.34, 0, 1.86, 0.42, 1.72, paint);
    part("round", 0.19, 2.554, 0, 0.91, 0.044, 0.91, dark);
    part("round", 0.19, 2.61, 0, 0.81, 0.083, 0.81, plate);
    part("rim", 0.19, 2.638, 0, 0.787, 0.037, 0.787, paint);
    for (let i = 0; i < 12; i++) {
      const a = (i * TAU) / 12;
      part("nut", 0.19 + 0.362 * cos(a), 2.665, 0.362 * sin(a), 0.042, 0.029, 0.042, trim, a, 0, 0, 10);
    }
    for (const s of [-1, 1]) {
      const z = s * 0.762;
      box(0.274, 2.347, z, 0.813, 0.235, 0.09, trim, 0, 0, s * 0.269);
      box(0.274, 2.368, z + s * 0.038, 0.741, 0.181, 0.078, paint, 0, 0, s * 0.269);
      for (const x of [-0.052, 0.604])
        part("nut", x, 2.356, z + s * 0.082, 0.055, 0.034, 0.055, trim, 0, 0, PI / 2, 10);
      // Recessed observation slit and armoured brow.
      box(0.671, 2.372, s * 0.509, 0.27, 0.12, 0.064, dark, s * 0.78, 0, s * 0.21);
      box(0.69, 2.384, s * 0.53, 0.218, 0.065, 0.028, 0x385160, s * 0.78, 0, s * 0.21, 11);
      box(0.667, 2.441, s * 0.51, 0.277, 0.025, 0.136, plate, s * 0.78);
    }
    // Hatch hinges, grab handle and a hooded periscope.
    for (const s of [-1, 1]) {
      box(-0.18, 2.64, 0.19 * s, 0.146, 0.094, 0.113, trim);
      box(0.14, 2.692, 0.121 * s, 0.034, 0.084, 0.034, dark);
      for (let j = 0; j < 3; j++) box(0.26 + j * 0.155, 2.39, 0.83 * s, 0.084, 0.095, 0.075, trim, 0, 0, s * 0.25);
    }
    box(0.14, 2.73, 0, 0.043, 0.039, 0.278, dark);
    box(0.52, 2.674, -0.44, 0.44, 0.32, 0.366, trim);
    box(0.748, 2.692, -0.44, 0.05, 0.15, 0.273, 0x3c7885, 0, 0, 0, 11);
    for (const z of [-0.55, -0.33]) box(0.77, 2.695, z, 0.053, 0.172, 0.022, dark, 0, 0, 0, 10);
    box(0.57, 2.843, -0.44, 0.536, 0.038, 0.395, plate);
    box(1.15, 2.43, 0, 0.61, 0.32, 0.36, trim, 0, 0.045);
    const tube = (x, d, len, c) =>
      part("round", x, 2.49 + 0.06 * (x - 2.05), 0, d, len, d, c, 0, -PI / 2 + 0.06, 0, 10);
    tube(2.05, 0.14, 1.9, dark);
    tube(1.56, 0.225, 0.33, trim);
    for (let j = 0; j < 5; j++) tube(1.465 + j * 0.048, 0.237, 0.023, 0x424846);
    tube(2.77, 0.172, 0.078, trim);
    tube(3.04, 0.198, 0.33, trim);
    tube(3.209, 0.125, 0.02, 0x101213);
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        box(2.966 + i * 0.069, 2.551, s * 0.095, 0.038, 0.074, 0.012, 0x13181a, 0, 0.06, 0, 10);
    turning = false;
  }
  function gear(x, s) {
    if (state.hubs)
      hub = {
        x,
        z: s * 1.14,
        lift: state.hubs[x + ":" + s] ?? 0,
        yaw: x > 0 ? (state.steer || 0) * (x > 1 ? 1 : 0.54) : 0,
      };
    suspension(x, s);
    wheel(x, s);
    hub = null;
  }
  return { part, box, wheel, panel, turret, suspension, gear };
}

// An eight-wheel carrier. Local +X is the nose, +Z the near side.
export function carrier(mesh, state) {
  const { age, ramp, sections } = state;
  const cut = sections?.size || 0;
  if (cut === BAY_COUNT) return;
  const { part, box, panel, turret, gear } = fittings(mesh.add, state);
  if (cut) {
    // Torn deck, a hollow troop compartment, broken ribs and exposed gearbox.
    for (let i = 0; i < 4; i++)
      for (const s of [-1, 1]) {
        const x = -2.25 + i * 1.5;
        box(x, 0.84, s * 0.63, 1.49, 0.47, 1.23, trim);
        box(x, 1.34, s * 1.16, 1.52, 0.79, 0.18, paint);
        box(x, 1.23, s * 0.28, 1.5, 0.15, 0.13, trim);
        box(x + 0.56, 1.34, s * 0.69, 0.105, 0.85, 1.23, trim);
        box(x, 1.82, s * 0.61, 1.43, 0.17, 1.13, paint, 0, 0.13 * s);
        for (let j = 0; j < 4; j++) {
          const a = i * 19 + j * 7 + s;
          box(
            x - 0.58 + 0.36 * j,
            1.94 + 0.08 * cos(a),
            s * (0.47 + 0.31 * sin(a)),
            0.26,
            0.065,
            0.69,
            trim,
            a,
            0.61 * sin(a),
            0.3,
          );
        }
        if (i === 3) for (let j = 0; j < 5; j++) box(x - 0.54 + j * 0.25, 1.31, s * 0.47, 0.21, 0.53, 0.73, dark);
      }
  } else {
    // Hollow troop bay, two side sponsons and a solid front bulkhead.
    box(-0.12, 0.555, 0, 5.97, 0.27, 2.1, trim);
    box(-0.86, gate.deck - 0.06, 0, 4.87, 0.12, 1.85, 0x353934, 0, 0, 0, 10);
    box(2.19, 1.215, 0, 1.35, 1.13, 2.54, paint);
    box(-0.445, 1.985, 0, 5.59, 0.09, 2.22, paint);
    box(1.94, 1.824, 0, 0.79, 0.34, 2.22, paint);
    for (const s of [-1, 1]) {
      box(-0.18, 1.235, 1.101 * s, 6.08, 1.1, 0.358, paint);
      box(-0.42, 1.85, 1.002 * s, 5.5, 0.22, 0.21, trim);
      box(-3.2, 1.32, 1.05 * s, 0.21, 1.44, 0.285, trim);
      // Recessed tail lamps, rear handholds and the pivots of the gate.
      box(-3.327, 1.364, 1.055 * s, 0.041, 1.186, 0.182, paint);
      box(-3.357, 1.633, 1.056 * s, 0.033, 0.246, 0.136, dark, 0, 0, 0, 10);
      for (const h of [1.58, 1.68])
        part("round", -3.382, h, 1.056 * s, 0.086, 0.036, 0.086, h < 1.6 ? 0x9e1912 : 0xb95019, 0, PI / 2, 0, 3);
      for (const h of [0.913, 1.296]) box(-3.386, h, 1.055 * s, 0.089, 0.034, 0.045, trim, 0, 0, 0, 10);
      part("round", -3.429, 1.104, 1.055 * s, 0.029, 0.412, 0.029, plate, 0, 0, 0, 10);
      part("round", -3.345, 0.65, 0.902 * s, 0.167, 0.285, 0.167, trim, 0, 0, PI / 2, 10);
      part("nut", -3.345, 0.65, 1.061 * s, 0.115, 0.05, 0.115, plate, 0, 0, PI / 2, 10);
      box(-3.31, 1.33, 0.921 * s, 0.065, 1.29, 0.062, dark, 0, 0, 0, 10);
      box(-3.25, 0.618, 0.992 * s, 0.18, 0.196, 0.38, dark, 0, 0, 0, 10);
      for (let j = 0; j < 4; j++) {
        const x = -2.89 + 1.12 * j;
        box(x, 1.29, 0.894 * s, 0.06, 1.21, 0.06, 0x494941, 0, 0, 0, 10);
        box(x, 1.808, 0.85 * s, 0.28, 0.05, 0.058, 0xff963d, 0, 0, 0, 3);
      }
    }
    part("round", -3.14, 0.86, 1.21, 0.153, 0.29, 0.153, 0x353433, 0, PI / 2, 0, 10);
    part("round", -3.297, 0.86, 1.21, 0.108, 0.031, 0.108, 0x141619, 0, PI / 2, 0, 10);
    box(-3.17, 1.997, 0, 0.21, 0.115, 1.93, trim);
    box(-3.275, 1.928, 0, 0.047, 0.045, 1.817, dark, 0, 0, 0, 10);
    box(2.65, 1.56, 0, 1.37, 0.34, 2.5, plate, 0, -0.55);
    box(2.93, 1.05, 0, 0.7, 0.41, 2.33, trim, 0, 0.5);
  }
  if (!cut || (!sections.has(0) && !sections.has(1))) {
    const door = ramp * gate.angle;
    // The inside stays dry. The cleats turn with the ramp around its hinge.
    const rampPart = (along, rise, z, w, h, d, c) =>
      box(
        gate.x + rise * cos(door) - along * sin(door),
        gate.y + rise * sin(door) + along * cos(door),
        z,
        w,
        h,
        d,
        c,
        0,
        door,
        0,
        10,
      );
    rampPart(gate.length / 2, 0, 0, 0.12, gate.length, 1.78, trim);
    // Stiffeners and a recessed service cover on the outside of the door.
    rampPart(0.843, -0.069, 0, 0.029, 0.824, 0.872, dark);
    rampPart(0.843, -0.081, 0, 0.028, 0.774, 0.823, paint);
    for (const s of [-1, 1]) {
      rampPart(0.754, -0.078, 0.692 * s, 0.049, 1.308, 0.094, trim);
      rampPart(0.866, -0.113, 0.132 * s, 0.072, 0.041, 0.046, trim);
      for (const h of [0.501, 1.165]) rampPart(h, -0.105, 0.357 * s, 0.029, 0.044, 0.044, plate);
    }
    rampPart(0.866, -0.145, 0, 0.04, 0.045, 0.311, plate);
    for (const s of [-1, 1]) {
      rampPart(0.76, 0.074, 0.83 * s, 0.054, 1.52, 0.083, plate);
      rampPart(0.76, 0.064, 0.117 * s, 0.023, 1.51, 0.031, plate);
      for (let i = 0; i < 7; i++) {
        const along = 0.12 + i * 0.209;
        rampPart(along, 0.069, 0.452 * s, 0.035, 0.065, 0.51, dark);
        rampPart(along, 0.087, 0.452 * s, 0.008, 0.024, 0.501, 0x777b72);
        rampPart(along, 0.103, 0.828 * s, 0.021, 0.033, 0.035, trim);
      }
    }
  }
  if (!cut) box(3.21, 1.08, 0, 0.21, 0.23, 2.57, dark);
  for (const s of [-1, 1]) {
    for (const x of axles) {
      if (state.lost?.has(x + ":" + s)) {
        part("round", x, 0.65, s * 1.14, 0.42, 0.49, 0.42, 0x35312d, 0, 0, PI / 2);
        continue;
      }
      gear(x, s);
    }
    if (!cut) box(-0.09, 1.225, s * 1.29, 6.26, 0.105, 0.36, trim);
    for (let i = 0; i < 7; i++) {
      const x = -2.76 + i * 0.81;
      if (state.panels?.has(i + ":" + s)) {
        box(x, 1.53, 1.284 * s, 0.78, 0.51, 0.07, 0x262528);
        continue;
      }
      panel(i, s);
    }
    for (let i = 0; i < 3; i++) {
      box(-2.63 + i * 0.7, 2.15, s * 0.85, 0.65, 0.38, 0.46, trim);
      box(-2.63 + i * 0.7, 2.35, s * 0.85, 0.68, 0.054, 0.49, plate);
      box(-2.63 + i * 0.7, 2.2, s * 0.85, 0.08, 0.42, 0.49, dark);
    }
    box(1.86, 2.08, 0.64 * s, 0.57, 0.21, 0.58, trim, 0, -0.14);
    box(2.15, 2.11, 0.64 * s, 0.065, 0.132, 0.52, 0x182b33, 0, -0.14, 0, 11);
    box(3, 1.5, 0.92 * s, 0.23, 0.22, 0.38, trim, 0, -0.38);
    box(3.14, 1.52, 0.92 * s, 0.08, 0.115, 0.27, 0xffd789, 0, -0.36, 0, 3);
    box(3.124, 1.612, 0.92 * s, 0.122, 0.025, 0.366, trim, 0, -0.38, 0, 10);
    for (const d of [-0.072, 0.072]) box(3.191, 1.504, 0.92 * s + d, 0.017, 0.155, 0.017, dark, 0, -0.36, 0, 10);
    if (!cut) part("round", -2.85, 3.05, s * 0.6, 0.034, 2.07, 0.034, dark, 0, 0.065);
    part("round", -2.8, 2.28, s * 0.6, 0.13, 0.51, 0.13, dark);
    part("round", -1.36, 2.09, s * 0.31, 0.58, 0.14, 0.58, dark);
    part("round", -1.36, 2.19, s * 0.31, 0.45, 0.09, 0.45, paint);
    part("rim", -1.36, 2.214, s * 0.31, 0.46, 0.046, 0.46, trim);
    for (const p of [-0.072, 0.072]) box(-1.36 + p, 2.259, s * 0.31, 0.029, 0.065, 0.033, dark);
    box(-1.36, 2.296, s * 0.31, 0.177, 0.024, 0.033, dark);
    for (let k = 0; k < 4; k++) box(2.184, 2.122, s * (0.42 + 0.145 * k), 0.034, 0.168, 0.022, dark, 0, -0.14);
  }
  for (let i = 0; i < 11; i++) box(-2.63 + 0.073 * i, 2.06, 0, 0.045, 0.05, 1, dark);
  if (cut) return;
  if (age >= 0) {
    part("round", 0.33, 2.09, 0, 1.64, 0.08, 1.64, 0x141519);
    for (let i = 0; i < 21; i++) {
      const a = i * 2.4;
      box(
        0.3 + 0.81 * cos(a),
        2.13 + 0.14 * sin(i),
        0.66 * sin(a),
        0.12,
        0.28 + 0.28 * abs(cos(i)),
        0.31,
        dark,
        a,
        sin(a * 6),
        cos(i),
      );
    }
  } else {
    turret();
  }
  // Tie-down rails, grab handles, stowage straps and towing brackets.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = -2.77 + j * 0.49;
      box(x, 2.41, s * 1.03, 0.04, 0.16, 0.04, dark);
      box(x + 0.14, 2.49, s * 1.03, 0.32, 0.034, 0.04, dark);
      box(x + 0.28, 2.41, s * 1.03, 0.04, 0.16, 0.04, dark);
    }
    for (const z of [0.48, 0.84]) box(3.34, 0.99, s * z, 0.16, 0.21, 0.08, trim);
    box(0.11, 2.135, 1.04 * s, 1.62, 0.043, 0.044, dark);
    for (const x of [-0.67, 0.88]) box(x, 2.085, 1.04 * s, 0.042, 0.14, 0.042, dark);
    box(1.84, 1.38, 1.37 * s, 0.86, 0.065, 0.03, trim);
  }
}

// Keep hull proportions, ramp hinge, turret centre and muzzle identical
// at drone height. Drop the fasteners and individual tyre treads first.
export function patrolCarrier(mesh, state, pixels) {
  const { box, part } = fittings(mesh.add, state);
  const mid = pixels >= 11;
  box(0, 1.15, 0, 6.35, 1.16, 2.7, paint);
  box(-0.47, 1.87, 0, 5.51, 0.61, 2.24, paint);
  box(2.69, 1.66, 0, 1.38, 0.35, 2.57, paint, 0, -0.52);
  box(-1.72, 2.19, 0, 0.54, 0.08, 2.34, state.band);
  if (mid) {
    for (const s of [-1, 1]) {
      box(-0.13, 1.34, s * 1.34, 6.28, 0.19, 0.28, trim);
      box(2.66, 1.85, s * 0.66, 0.53, 0.092, 0.47, 0x243337, 0, -0.5, 0, 11);
      box(3.21, 1.3, s * 0.92, 0.17, 0.13, 0.21, 0xffe6ba, 0, 0, 0, 3);
      box(-3.2, 1.37, s * 1.07, 0.08, 0.23, 0.17, 0xab4436);
      for (const x of axles) {
        if (state.lost?.has(x + ":" + s)) continue;
        part("round", x, 0.603, s * 1.14, 1.15, 0.54, 1.15, 0x23292a, 0, 0, PI / 2, 9);
        part("round", x, 0.603, s * 1.43, 0.68, 0.09, 0.68, paint, 0, 0, PI / 2);
        box(x, 1.81, s * 1.16, 0.91, 0.39, 0.093, x === 0.78 ? state.band : trim, 0, 0, -s * 0.55);
      }
      for (const x of [-2.7, -2.16, -1.15]) box(x, 2.24, s * 0.73, 0.43, 0.13, 0.55, trim);
    }
    const a = gate.angle * state.ramp;
    box(gate.x - 0.76 * sin(a), gate.y + 0.76 * cos(a), 0, 0.14, gate.length, 1.86, paint, 0, a);
    for (let i = 0; i < 5; i++) box(1.34 + i * 0.19, 2.19, 0.43, 0.105, 0.05, 0.79, dark);
  } else {
    for (const s of [-1, 1]) box(0, 0.52, s * 1.15, 5.68, 0.98, 0.46, dark);
  }
  if (state.sections.size) return;
  const a = state.bearing;
  part("plate", 0.34, 2.34, 0, 1.86, 0.42, 1.72, paint, a);
  part("round", 0.34, 2.6, 0, 0.86, 0.12, 0.86, trim);
  box(0.34 + 1.68 * cos(a), 2.49, -1.68 * sin(a), 2.38, 0.17, 0.17, dark, a, 0.06, 0, 10);
  box(0.34 + 2.7 * cos(a), 2.55, -2.7 * sin(a), 0.34, 0.23, 0.23, trim, a, 0.06, 0, 10);
}

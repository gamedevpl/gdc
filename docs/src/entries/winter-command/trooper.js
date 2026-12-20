import { redSoldier } from "./actor-id.js";
import { cross3, lerp, smoothstep } from "./gl-utils.js";
import { sub, plus, unit, length, midpoint } from "./simulation.js";

const { cos, sin, max, min } = Math;

const cloth = 0x938360,
  boots = 0x38342e,
  pack = 0x6a6447,
  tape = 0x328dcc,
  dark = 0x252928;
const web = 0x4f4b39,
  flap = 0x857a55,
  hardware = 0x464c48;
const winterCover = (id) => (redSoldier(id) ? 0xb9ad96 : 0x637466);
const camouflage = (id) => 6 + ((id * 0.618) % 1);

export function looseKit(add, joint, pos, id) {
  const fabric = camouflage(id);
  if (joint === 2) {
    add("helmet", ...pos, 0.362, 0.184, 0.343, winterCover(id), 0, 0, 0, fabric);
    add("round", pos[0], pos[1] - 0.053, pos[2], 0.368, 0.027, 0.349, tape);
  } else add("pad", ...pos, 0.244, 0.501, 0.412, pack, 0, 0, 0, fabric);
}

export function drawTrooper(
  mesh,
  j,
  down = false,
  flinch = 0,
  actor = null,
  id = actor?.id || 0,
  sling = null,
  stripe = tape,
) {
  const { add, beam } = mesh;
  const up = unit(sub(j[1], j[0])),
    forward = unit(cross3(up, sub(j[12], j[6]))),
    right = cross3(forward, up);
  const local = (origin, u, v, w) => plus(plus(plus(origin, forward, u), up, v), right, w);
  const chest = (...args) => local(j[1], ...args);
  // Keep the print fixed to the garment, including when a body rolls.
  const fabric = camouflage(id);
  function part(shape, pos, w, h, d, c, kind = 0, x = forward, y = up, z = right) {
    (mesh.data[shape] ??= []).push(
      x[0] * w,
      x[1] * w,
      x[2] * w,
      pos[0],
      y[0] * h,
      y[1] * h,
      y[2] * h,
      pos[1],
      z[0] * d,
      z[1] * d,
      z[2] * d,
      pos[2],
      (c >> 16) / 255,
      ((c >> 8) & 255) / 255,
      (c & 255) / 255,
      kind,
    );
  }
  // Refer twist to the shoulders. A vertical leg has no world-space
  // azimuth, so deriving its roll from the gait would spin the print.
  function sleeve(a, b, w, d) {
    const delta = sub(b, a),
      y = unit(delta);
    let tangent = cross3(y, right);
    if (length(tangent) < 0.05) tangent = cross3(y, up);
    const x = unit(tangent);
    part("sleeve", midpoint(a, b), w, length(delta), d, cloth, fabric, x, y, cross3(x, y));
  }
  function band(a, b, t, len, width, color) {
    const axis = sub(b, a);
    beam(plus(a, axis, t - len), plus(a, axis, t + len), width, width, color, 0, "round");
  }
  for (const k of [3, 9]) {
    const [hip, knee, ankle, shoulder, elbow, hand] = j.slice(k, k + 6);
    const side = k === 3 ? -1 : 1;
    sleeve(hip, knee, 0.239, 0.216);
    sleeve(knee, ankle, 0.193, 0.182);
    part("pad", plus(midpoint(hip, knee), right, 0.089 * side), 0.133, 0.152, 0.057, pack, fabric);
    band(hip, knee, 0.826, 0.047, 0.192, web);
    band(knee, ankle, 0.142, 0.043, 0.194, web);
    part("pad", knee, 0.178, 0.182, 0.171, web);
    part("pad", plus(knee, forward, 0.068), 0.094, 0.171, 0.16, 0x6e6c57);
    part("pad", plus(knee, forward, 0.108), 0.026, 0.108, 0.122, 0x505045);
    for (const dy of [-0.022, 0.022]) part("pad", local(knee, 0.121, dy, 0), 0.009, 0.013, 0.087, 0x686955);
    const cuff = plus(ankle, sub(knee, ankle), 0.31);
    beam(ankle, cuff, 0.167, 0.177, boots, 0, "pad");
    band(ankle, knee, 0.27, 0.043, 0.168, web);
    if (actor) {
      const [x, y, z] = ankle,
        dx = cos(actor.dir),
        dz = -sin(actor.dir);
      const slope = actor.floor(x + 0.115 * dx, z + 0.115 * dz) - actor.floor(x - 0.115 * dx, z - 0.115 * dz);
      const angle = Math.atan(max(-0.59, min(0.59, slope / 0.23)));
      // Sole and toe box rotate about the ankle as the foot meets the ramp.
      function boot(u, v, w, h, d, c) {
        const dist = u * cos(angle) - v * sin(angle);
        add("pad", x + dist * dx, y + v * cos(angle) + u * sin(angle), z + dist * dz, w, h, d, c, actor.dir, angle);
      }
      boot(0.054, -0.08, 0.322, 0.047, 0.171, 0x222522);
      boot(0.052, -0.015, 0.307, 0.126, 0.159, boots);
      boot(0.029, 0.031, 0.147, 0.079, 0.152, web);
      for (const u of [0.062, 0.089]) boot(u, 0.061, 0.014, 0.017, 0.106, 0x69604a);
    } else part("pad", plus(ankle, forward, 0.055), 0.32, 0.169, 0.171, boots);
    sleeve(shoulder, elbow, 0.187, 0.178);
    part("pad", shoulder, 0.21, 0.195, 0.195, cloth, fabric);
    part("pad", plus(shoulder, up, -0.025), 0.165, 0.125, 0.145, pack, fabric);
    part("pad", elbow, 0.155, 0.162, 0.158, pack, fabric);
    sleeve(elbow, hand, 0.166, 0.151);
    band(shoulder, elbow, 0.38, 0.166, 0.208, stripe);
    band(elbow, hand, 0.832, 0.079, 0.14, web);
    part("pad", hand, 0.123, 0.119, 0.114, boots);
    part("pad", plus(hand, right, side * 0.048), 0.104, 0.077, 0.034, web);
    part("pad", plus(hand, up, 0.048), 0.083, 0.053, 0.08, boots);
    part("pad", plus(plus(hand, forward, 0.045), up, -0.012), 0.058, 0.068, 0.095, dark);
  }

  // Contoured hip-to-torso joinery, tactical cummerbund, shoulder PTT radio & fleece neck collar.
  part("pad", j[0], 0.335, 0.285, 0.425, pack, fabric);
  for (const s of [-1, 1]) part("pad", local(j[0], 0.04, -0.02, s * 0.215), 0.16, 0.16, 0.085, web);
  part("pad", midpoint(j[0], j[1]), 0.375, 0.655, 0.448, cloth, fabric);
  part("pad", chest(0.016, -0.233, 0), 0.398, 0.395, 0.478, pack, fabric);
  part("pad", chest(0, -0.441, 0), 0.404, 0.084, 0.468, web);
  part("box", chest(0.197, -0.44, 0), 0.025, 0.066, 0.094, hardware, 10);
  // Chest PTT tactical radio handset + shoulder cord on left strap.
  part("box", chest(0.205, -0.085, -0.145), 0.042, 0.095, 0.058, dark, 10);
  part("round", chest(0.224, -0.075, -0.145), 0.024, 0.028, 0.024, hardware, 10);
  part("pad", chest(0.01, 0.065, 0), 0.235, 0.135, 0.24, 0x3b4039, fabric);
  if (down < 2) {
    part("pad", chest(-0.255, -0.17, 0), 0.244, 0.501, 0.412, pack, fabric);
    part("pad", chest(-0.354, -0.209, 0), 0.091, 0.262, 0.312, flap, fabric);
    part("pad", chest(-0.29, 0.013, 0), 0.228, 0.134, 0.411, pack, fabric);
    part("pad", chest(-0.29, 0.079, 0), 0.19, 0.018, 0.124, stripe, 15);
    part("pad", chest(-0.406, -0.164, 0), 0.017, 0.125, 0.15, stripe, 15);
    for (const s of [-1, 1]) {
      part("pad", chest(-0.281, -0.219, 0.201 * s), 0.16, 0.258, 0.081, web);
      part("pad", chest(-0.28, -0.132, 0.212 * s), 0.176, 0.062, 0.088, flap);
      part("box", chest(-0.399, -0.14, 0.093 * s), 0.02, 0.37, 0.036, web);
      part("box", chest(-0.413, -0.118, 0.093 * s), 0.018, 0.044, 0.052, hardware);
    }
    part("box", chest(-0.285, -0.224, 0), 0.223, 0.041, 0.461, web);
    part("round", chest(-0.264, 0.113, -0.137), 0.026, 0.16, 0.026, dark);
    part("round", chest(-0.264, 0.236, -0.137), 0.011, 0.22, 0.011, boots);
  }
  for (const z of [-0.126, 0, 0.126]) {
    part("pad", chest(0.229, -0.277, z), 0.087, 0.173, 0.115, web);
    part("pad", chest(0.237, -0.226, z), 0.091, 0.077, 0.12, flap, fabric);
    part("box", chest(0.274, -0.269, z), 0.021, 0.067, 0.028, pack);
  }
  for (const z of [-0.147, 0.147]) {
    part("pad", chest(0.106, -0.044, z), 0.167, 0.191, 0.076, web);
    part("pad", chest(0.196, -0.132, z), 0.056, 0.173, 0.084, flap);
    part("box", chest(0.227, -0.102, z), 0.025, 0.041, 0.063, hardware);
  }

  part("pad", chest(0.014, 0.007, 0), 0.302, 0.152, 0.323, web);

  // Counter the forward lean at the neck. During a flinch the chin
  // tucks back down. Released bodies inherit the shoulder frame.
  const level = actor ? (0.68 - 0.35 * flinch) * Math.atan2(-forward[1], up[1]) : 0;
  const levelled = plus(
    forward.map((a) => a * cos(level)),
    up,
    sin(level),
  );
  const vertical = cross3(right, levelled);
  const glance = actor ? ((actor.scan || 0) + 0.147 * sin(actor.phase * 0.39 + id)) * (1 - flinch) : 0;
  const gaze = plus(
    levelled.map((a) => a * cos(glance)),
    right,
    sin(glance),
  );
  const ear = cross3(gaze, vertical);
  const headPoint = (u, v, w) => plus(plus(plus(j[2], gaze, u), vertical, v), ear, w);
  function head(shape, u, v, w, a, b, c, color, kind = 0) {
    part(shape, headPoint(u, v, w), a, b, c, color, kind, gaze, vertical, ear);
  }

  head("ball", 0, -0.006, 0, 0.268, 0.319, 0.254, 0x4f4938);
  head("ball", 0.062, -0.037, 0, 0.184, 0.174, 0.216, 0xad7550);
  head("pad", 0.069, -0.095, 0, 0.212, 0.111, 0.218, id % 3 === 0 ? 0x494d3f : 0x655b46, fabric);
  head("pad", 0.14, -0.066, 0, 0.089, 0.092, 0.146, web);
  head("pad", 0.011, -0.145, 0, 0.291, 0.077, 0.282, pack, fabric);
  if (down < 2) {
    head("helmet", -0.012, 0.119, 0, 0.362, 0.184, 0.343, winterCover(id), fabric);
    head("round", -0.012, 0.032, 0, 0.359, 0.027, 0.342, web);
    head("round", -0.012, 0.075, 0, 0.372, 0.052, 0.352, stripe, 15);
    head("pad", 0.16, 0.083, 0, 0.034, 0.077, 0.092, web);
    head("box", 0.176, 0.084, 0, 0.024, 0.048, 0.064, hardware, 10);
    // Flipped-up dual NVG optic tubes + rear helmet counterweight battery pack.
    head("box", 0.192, 0.122, 0, 0.055, 0.036, 0.095, dark, 10);
    for (const s of [-1, 1]) {
      head("round", 0.188, 0.164, 0.042 * s, 0.042, 0.082, 0.042, dark, 10);
      head("lens", 0.198, 0.198, 0.042 * s, 0.034, 0.018, 0.034, 0x2b6d5a, 12);
    }
    head("pad", -0.175, 0.046, 0, 0.052, 0.086, 0.125, web);
    head("box", -0.198, 0.056, 0, 0.018, 0.034, 0.052, hardware, 10);
    for (const s of [-1, 1]) {
      head("pad", -0.032, -0.018, 0.138 * s, 0.117, 0.141, 0.06, dark);
      head("pad", -0.036, -0.02, 0.155 * s, 0.093, 0.113, 0.055, pack);
      head("pad", 0.01, 0.026, 0.162 * s, 0.17, 0.029, 0.024, web);
      head("box", 0.071, -0.001, 0.118 * s, 0.121, 0.043, 0.025, dark);
    }
    beam(headPoint(-0.015, -0.033, 0.143), headPoint(0.171, -0.084, 0.086), 0.012, 0.013, dark);
    head("pad", 0.171, -0.084, 0.086, 0.043, 0.028, 0.027, dark);
  }

  head("pad", 0.124, -0.006, 0, 0.089, 0.097, 0.257, 0x151d21);
  for (const s of [-1, 1]) head("lens", 0.151, -0.003, 0.052 * s, 0.057, 0.076, 0.133, 0x44738a, 12);
  if (down && sling == null) return null;
  const { stock, grip, guard, barrel, tip } = weapon(j, actor, flinch, sling);
  beam(stock, grip, 0.096, 0.076, dark);
  beam(plus(grip, up, 0.034), plus(guard, up, 0.034), 0.094, 0.074, hardware);
  beam(grip, guard, 0.085, 0.071, dark);
  beam(grip, plus(grip, up, -0.142), 0.065, 0.054, boots);
  const mag = plus(grip, forward, 0.099);
  beam(mag, plus(plus(mag, up, -0.186), forward, 0.044), 0.086, 0.055, dark);
  part("box", plus(grip, up, 0.086), 0.16, 0.043, 0.061, dark);
  part("pad", plus(grip, up, 0.126), 0.088, 0.074, 0.064, hardware);
  // Reflective red-dot optic lens & tactical rail laser module for close-up inspection.
  part("lens", plus(plus(grip, up, 0.126), forward, 0.044), 0.022, 0.046, 0.046, 0x3b6e82, 12);
  part("box", plus(plus(guard, up, 0.048), right, 0.042), 0.095, 0.032, 0.036, web);
  beam(guard, tip, 0.037, 0.037, dark, 0, "round");
  beam(guard, barrel(0.145), 0.076, 0.071, web, 0, "pad");
  beam(barrel(0.08), plus(barrel(0.08), up, -0.092), 0.036, 0.034, dark, 0, "round");
  for (const t of [0.038, 0.068, 0.098, 0.128]) beam(barrel(t), barrel(t + 0.011), 0.081, 0.077, dark);
  beam(barrel(0.14), plus(barrel(0.14), up, 0.078), 0.026, 0.026, dark);
  beam(barrel(0.306), tip, 0.054, 0.054, hardware, 0, "round");
  beam(tip, barrel(0.376), 0.032, 0.032, 0x0d1010, 0, "round");
  return tip;
}

export function weapon(j, actor, flinch, sling = null) {
  const up = unit(sub(j[1], j[0])),
    forward = unit(cross3(up, sub(j[12], j[6]))),
    right = cross3(forward, up);
  const chest = (u, v, w) => plus(plus(plus(j[1], forward, u), up, v), right, w);
  // A glancing impact leaves the rifle on the sling. Guide it back to
  // the hands as the kneeling pose takes over from the fallen rig.
  const brace = max(smoothstep(0.06, 0.68, flinch), actor?.stumble || 0, actor?.aid || 0, actor?.throwing || 0);
  const hang = (a, b) => a.map((v, k) => lerp(v, b[k], sling || 0));
  const stock = hang(chest(0.022, -0.051, 0.105), chest(0.029, 0.053, 0.249));
  const grip = hang(j[14], chest(0.124, -0.194, 0.289));
  const aid = actor?.aid || 0;
  const low = plus(plus(plus(grip, forward, 0.174), up, -0.135), right, 0.21 * aid);
  const guard = hang(
    j[8].map((v, k) => lerp(v, low[k], brace)),
    chest(0.187, -0.394, 0.31),
  );
  const axis =
    actor?.sight && brace < 0.1
      ? unit(sub(actor.sight, guard))
      : unit(
          hang(
            plus(plus(forward, up, -brace * 0.75 - (actor?.lowReady || 0) * (1 - brace) * 0.51), right, 0.87 * aid),
            plus(
              forward.map((a) => a * 0.3),
              up,
              -0.95,
            ),
          ),
        );
  const barrel = (t) => plus(guard, axis, t);
  const tip = barrel(0.373);

  return { stock, grip, guard, barrel, tip };
}

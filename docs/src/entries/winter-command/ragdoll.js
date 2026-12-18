import { smoothstep } from "./gl-utils.js";
import { STEP, length, sub, plus } from "./simulation.js";
import { bay, gate, rampSurface, APC } from "./carrier.js";

const { abs, max, min, sin, PI } = Math;

const boneLinks = [
  [0, 1],
  [1, 2],
  [0, 2],
  [3, 9],
  [6, 12],
  [3, 12],
  [6, 9],
  [3, 6],
  [9, 12],
  [3, 1],
  [9, 1],
  [6, 0],
  [12, 0],
  [6, 2],
  [12, 2],
  [4, 10, 0.23],
  [5, 11, 0.12],
  [7, 13, 0.11],
];
for (const k of [3, 9])
  boneLinks.push(
    [0, k],
    [k, k + 1],
    [k + 1, k + 2],
    [1, k + 3],
    [k + 3, k + 4],
    [k + 4, k + 5],
    [k, k + 2, 0.014],
    [k + 3, k + 5, 0.011],
    [1, k + 4, 0.039],
    [k + 1, 1, 0.037],
    [k + 5, 0, 0.018],
  );

export function release(joints, velocity) {
  return {
    damage: 1,
    velocity,
    joints: joints.map((p) => p.slice()),
    previous: joints.map((p) => p.slice()),
    awake: 0,
    links: boneLinks.map(([a, b, stiffness = 1]) => [a, b, length(sub(joints[a], joints[b])), stiffness]),
  };
}

export function kick(body, dx, dz, force, spin) {
  body.awake = 2.3;
  body.air = 0;
  body.impulse = [dx, 0, dz];
  const center = body.joints[0];
  body.previous = body.joints.map(([x, y, z], i) => {
    const axial = y - center[1],
      twist = (i % 2 ? 1 : -1) * 0.28;
    const speed = (3.85 + 1.77 * axial + twist) * force;
    return [
      x - STEP * (dx * speed + spin * (z - center[2]) + (body.velocity?.[0] || 0)),
      y - STEP * (force * (4.4 - 0.5 * axial) + twist),
      z - STEP * (dz * speed - spin * (x - center[0]) + (body.velocity?.[2] || 0)),
    ];
  });
  body.velocity = null;
}
const radii = [0.184, 0.207, 0.158, 0.13, 0.097, 0.083, 0.118, 0.074, 0.059, 0.13, 0.097, 0.083, 0.118, 0.074, 0.059];
export function fall(body, floor, state) {
  if (body.awake <= 0) return;
  body.awake -= STEP;
  const { joints, previous, links } = body;
  for (let i = 0; i < joints.length; i++) {
    const p = joints[i],
      prev = previous[i];
    for (let k = 0; k < 3; k++) {
      const delta = (p[k] - prev[k]) * 0.996;
      prev[k] = p[k];
      p[k] += delta;
    }
    p[1] -= 9.81 * STEP * STEP;
  }
  // For the first landing, reach down on the falling side and tuck the
  // head. The arm constraints distribute the contact impulse to the torso.
  body.air += STEP;
  // Fold the knees in flight, then reach out along the direction of fall.
  // Counter-move the pelvis/chest to keep these internal forces balanced.
  if (body.air < 0.5) {
    const tuck = sin(body.air * PI * 2);
    for (const i of [4, 10]) {
      joints[i][1] += 0.0017 * tuck;
      joints[0][1] -= 0.0017 * tuck;
    }
  }
  if (body.air < 1.6 && joints[1][1] < previous[1][1]) {
    const gap = joints[1][1] - floor(joints[1][0], joints[1][2]);
    const brace = smoothstep(0.18, 0.42, gap) * (1 - smoothstep(0.58, 1.04, gap));
    for (const i of [8, 14]) {
      const hand = joints[i],
        chest = joints[1];
      const goal = plus(chest, body.impulse, 0.28);
      goal[1] = floor(hand[0], hand[2]) + 0.06;
      for (let k = 0; k < 3; k++) {
        const d = (goal[k] - hand[k]) * 0.017 * brace;
        hand[k] += d;
        chest[k] -= d * 0.25;
      }
    }
    joints[2][1] += 0.002 * brace;
  }
  for (let pass = 0; pass < 6; pass++) {
    for (const [a, b, len, stiff] of links) {
      const p = joints[a],
        q = joints[b],
        dx = q[0] - p[0],
        dy = q[1] - p[1],
        dz = q[2] - p[2];
      const factor = 0.5 * stiff * (1 - len / max(0.0001, Math.hypot(dx, dy, dz)));
      p[0] += dx * factor;
      p[1] += dy * factor;
      p[2] += dz * factor;
      q[0] -= dx * factor;
      q[1] -= dy * factor;
      q[2] -= dz * factor;
    }
    if (pass !== 2 && pass !== 5) continue;
    for (let i = 0; i < joints.length; i++) {
      const p = joints[i],
        prev = previous[i],
        r = radii[i];
      state.wallContact?.(p, prev, r);
      let ground = floor(p[0], p[2]) + r;
      const dx = p[0] - state.x,
        dz = p[2] - APC[2],
        ax = 3.16 + r - abs(dx),
        az = 1.36 + r - abs(dz);
      const bayOpen = !state.sections?.size && state.ramp > 0.08;
      if (bayOpen && dx < 1.46 && abs(dz) < 0.92 && p[1] < gate.clearance && p[1] > 0.3) {
        ground = max(ground, rampSurface(state, p[0], p[2], ground - r) + r);
        if (dx > gate.x) {
          p[1] = min(gate.clearance - r - (state.age >= 0 ? 0.16 : 0), p[1]);
          p[2] = APC[2] + min(0.91 - r, max(-0.91 + r, dz));
          p[0] = min(state.x + 1.46 - r, p[0]);
          if (state.ramp < 0.7) p[0] = max(state.x + gate.x + r, p[0]);
        }
      } else if (ax > 0 && az > 0 && !state.sections?.has(bay(dx, dz))) {
        const roof = state.sections?.size ? 1.54 : state.age >= 0 ? 1.9 : 2.04;
        if (p[1] > roof - 0.14) ground = max(ground, roof + r);
        else {
          const k = ax < az ? 0 : 2,
            shift = k === 0 ? (dx < 0 ? -ax : ax) : dz < 0 ? -az : az;
          p[k] += shift;
          prev[k] += shift;
        }
      }
      if (p[1] < ground) {
        const impact = max(0, prev[1] - p[1]);
        p[1] = ground;
        prev[1] = ground - impact * 0.1;
        for (const k of [0, 2]) prev[k] += (p[k] - prev[k]) * 0.28;
      }
    }
  }
}

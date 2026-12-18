// The walking rig and the ragdoll share the same world-space joint layout.
// A shot can therefore release the exact pose that was under the pointer.
import { cross3, lerp, smoothstep } from "./gl-utils.js";
import { casualty } from "./assistance.js";
import { sub, plus, unit, length } from "./simulation.js";

const { sin, cos, max, min, PI, hypot } = Math;

// Index 0 is the pelvis, 1 the chest, 2 the head. Each side has a hip,
// knee, ankle, shoulder, elbow and wrist. Knees use a two-link solution.
// Two rigid links with a preferred bend direction. Project the pole onto
// the joint plane so the knee follows the foot even on the trench slope.
export function solveJoint(start, end, pole, a, b) {
  const chord = sub(end, start),
    d = max(0.00001, length(chord)),
    axis = unit(chord);
  const x = (d * d + a * a - b * b) / (2 * d);
  const radius = Math.sqrt(max(0, a * a - x * x));
  const bend = unit(cross3(axis, cross3(pole, axis)));
  return plus(plus(start, axis, x), bend, radius);
}
// A pressure wave interrupts the action. The torso recoils first, then the
// supporting foot catches the weight. Hands stay up until the threat passes.
export function response(reaction, t) {
  if (!reaction || t < reaction.start) return 0;
  const age = t - reaction.start;
  return reaction.force * smoothstep(0, 0.14, age) * (1 - smoothstep(reaction.hold, reaction.hold + 0.83, age));
}

export function pose(actor, reaction = null, t = 0) {
  const { x, z, base, phase, dir, pace, floor, duck = 0, stumble = 0, aid = 0 } = actor;
  const age = reaction ? t - reaction.start : 99;
  // A glancing impact bends the spine away from the impulse, plants a
  // recovery foot and draws both hands in before the gait resumes.
  const recoil = age >= 0 && age < 1.6 ? (1 - Math.exp(-29 * age)) * Math.exp(-2.6 * age) * reaction.force : 0;
  const flinch = response(reaction, t) * (1 - aid);
  const brace = smoothstep(0.06, 0.68, flinch);
  const catchStep = flinch * smoothstep(0.07, 0.31, age);
  const stagger = sin(PI * smoothstep(0.06, 0.31, age)) * flinch;
  const airborne = smoothstep(0.05, 0.46, actor.drop || 0);
  const kneel = max(actor.kneel, stumble, flinch * 0.63, (actor.land || 0) * 0.62, airborne * 0.32);
  const run = pace * (actor.stepWeight ?? 1) * (1 - kneel);
  const push = reaction?.axis || [0, 0, 0];
  const turn = flinch * 0.47 * (push[2] * cos(dir) + push[0] * sin(dir));
  const fwd = [cos(dir + turn), 0, -sin(dir + turn)],
    side = [sin(dir + turn), 0, cos(dir + turn)];
  const p = (u, v, w) => [x + u * fwd[0] + w * side[0], base + v, z + u * fwd[2] + w * side[2]];
  const away = push[0] * side[0] + push[2] * side[2];
  const feet = [];
  let waist =
    lerp(lerp(0.884, 0.539, kneel) + 0.039 * run * cos(phase * 2), 0.461 + 0.022 * run * cos(phase * 2), duck) +
    0.012 * sin(phase * 0.45);
  waist -= stumble * 0.192 + aid * 0.172 + flinch * lerp(0.058, 0.17, actor.kneel);
  for (const s of [-1, 1]) {
    const f = (phase / (2 * PI) + (s === 1 ? 0.5 : 0)) % 1;
    // Match stance velocity to forward travel to reduce foot sliding.
    const step = actor.stride ?? 0.392;
    const stride = step * (f < 0.5 ? 1 - 4 * f : -1 + 2 * smoothstep(0.5, 1, f));
    const lift = f < 0.5 ? 0 : sin(2 * PI * (f - 0.5)) ** 1.25;
    const footX = -0.12 * stumble + lerp(stride * run + s * 0.105 * (1 - run), s > 0 ? 0.37 : -0.46, kneel);
    const stepping = s === (away < 0 ? -1 : 1);
    // Plant the leading foot before the trailing boot closes the gap.
    const lateral = actor.sideStep || 0;
    const reach = sin(Math.abs(lateral) * PI);
    const liftSide = max(0, sin(2 * PI * lateral * s));
    const foot = plus(p(footX, 0, (0.136 + reach * 0.23) * s), push, catchStep * (stepping ? 0.34 : 0.045));
    // Shorten the stride into a rising bank and tuck both knees in flight.
    // Pull a boot back from the side of a high obstacle before placing it.
    if (actor.clearance && !actor.ramp) {
      for (let j = 0; j < 4 && actor.clearance(foot[0], foot[2]) > base + 0.37; j++) {
        foot[0] = lerp(foot[0], x, 0.34);
        foot[2] = lerp(foot[2], z, 0.34);
      }
    }
    let surface = floor(foot[0], foot[2]);
    for (let i = 0; i < 6 && surface > base + 0.29; i++) {
      const pull = smoothstep(0.29, 0.62, surface - base) * 0.51;
      foot[0] = lerp(foot[0], x, pull);
      foot[2] = lerp(foot[2], z, pull);
      surface = floor(foot[0], foot[2]);
    }
    surface = max(surface, base - 0.184 + 0.26 * airborne);
    foot[1] = surface + 0.103 + 0.235 * run * lift + 0.14 * liftSide + (stepping ? 0.114 * stagger : 0);
    const span = hypot(
      foot[0] - x - 0.101 * s * side[0] - push[0] * (0.14 * recoil + 0.165 * catchStep),
      foot[2] - z - 0.101 * s * side[2] - push[2] * (0.14 * recoil + 0.165 * catchStep),
    );
    waist = min(waist, foot[1] - base + Math.sqrt(max(0.15, 0.88 ** 2 - span ** 2)));
    feet.push(foot);
  }
  if (actor.vault) {
    const lift = actor.vault;
    for (const foot of feet) {
      const high = actor.clearance(foot[0], foot[2]);
      foot[1] = max(foot[1] + 0.65 * lift, high < base + 0.6 ? high + 0.103 : base);
    }
    waist += lift * 0.48;
  }
  const shot = actor.kick || 0;
  const lean =
    -shot * 0.034 +
    0.44 * (actor.vault || 0) +
    0.82 * stumble +
    0.65 * aid +
    lerp(0.075 + 0.122 * run + 0.251 * flinch + 0.021 * cos(phase * 0.5) * (1 - run), 0.59, duck);
  const lowReady = (actor.lowReady || 0) * (1 - brace);
  const sway =
    (actor.leanOut || 0) * (1 - brace) +
    0.089 * sin(phase) * run +
    0.023 * sin(phase * 0.66) * (1 - run) +
    0.129 * stumble;
  const pelvis = plus(p(0, waist, 0), push, 0.14 * recoil + 0.165 * catchStep);
  const torso = unit(
    plus(
      [lean * fwd[0] + side[0] * sway, 0.52, lean * fwd[2] + side[2] * sway],
      push,
      0.35 * recoil - 0.056 * catchStep,
    ),
  );
  const chest = plus(pelvis, torso, 0.525),
    neck = plus(chest, torso, 0.178);
  const j = [pelvis, chest, plus(plus(neck, fwd, 0.071 + 0.086 * flinch), torso, -0.068 * brace)];
  for (const s of [-1, 1]) {
    const hip = plus(pelvis, side, 0.101 * s),
      ankle = feet[s === 1 ? 1 : 0];
    const knee = solveJoint(hip, ankle, plus(fwd, side, 0.12 * s), 0.445, 0.445);
    const twist = s * (0.052 * run * sin(phase) + 0.022 * cos(phase * 0.58));
    const shoulder = plus(plus(plus(chest, side, 0.205 * s), fwd, twist), torso, -0.046);
    const guard = duck * (s > 0 ? 0.085 : 0.16);
    const grip = plus(
      plus(
        plus(chest, fwd, (s > 0 ? 0.258 : 0.465) - shot * 0.041 - guard - lowReady * (s > 0 ? 0.023 : 0.076)),
        side,
        0.045 + s * 0.021,
      ),
      torso,
      -0.107 +
        shot * (s < 0 ? 0.032 : 0.009) -
        lowReady * (s > 0 ? 0.094 : 0.21) -
        0.034 * duck +
        0.027 * run * cos(phase * 2),
    );
    const protect =
      s < 0
        ? plus(plus(j[2], side, -0.16), torso, 0.035)
        : plus(plus(plus(chest, torso, -0.25), fwd, 0.208), side, 0.19);
    const wrist = grip.map((v, k) => lerp(v, protect[k], brace));
    // The nearest hand checks the fall. During assistance it reaches
    // towards the other soldier's actual shoulder, within arm's length.
    if (s < 0 && (stumble > 0 || aid > 0)) {
      const plant = p(0.68, 0, -0.24);
      plant[1] = max(base - 0.12, floor(plant[0], plant[2])) + 0.057;
      const goal = aid > stumble && actor.reach ? [actor.reach[0], base + 0.46, actor.reach[2]] : plant;
      const delta = sub(goal, shoulder);
      const touch = plus(shoulder, delta, min(1, 0.575 / max(0.001, length(delta))));
      for (let k = 0; k < 3; k++) wrist[k] = lerp(wrist[k], touch[k], max(stumble, aid));
    }
    if (s < 0 && actor.signal) {
      const high = plus(plus(shoulder, side, -0.26), torso, 0.42);
      for (let k = 0; k < 3; k++) wrist[k] = lerp(wrist[k], high[k], actor.signal);
    }
    if (s < 0 && actor.throwing) {
      const angle = 2.24 - actor.swing * 1.95;
      const goal = plus(plus(shoulder, torso, 0.525 * sin(angle)), fwd, 0.525 * cos(angle));
      for (let k = 0; k < 3; k++) wrist[k] = lerp(wrist[k], goal[k], actor.throwing * (1 - brace));
    }
    const elbow = solveJoint(shoulder, wrist, plus([0, -1, 0], side, s * 0.48), 0.301, 0.28);
    j.push(hip, knee, ankle, shoulder, elbow, wrist);
  }
  if (actor.pull?.patient) return casualty(j, actor, t);
  if (actor.prone > 0 && !actor.pull) {
    // Alternate elbow support and the opposite knee. Follow the local floor.
    const low = (u, h, w) => {
      const v = p(u, 0, w);
      v[1] = max(base - 0.18, min(base + 0.33, floor(v[0], v[2]))) + h;
      return v;
    };
    const prone = [low(-0.23, 0.22, 0), low(0.26, 0.26, 0), low(0.48, 0.39, 0)];
    for (const s of [-1, 1]) {
      const push = sin(phase) * s * run * (1 - actor.wounded);
      prone.push(
        low(-0.23, 0.2, s * 0.1),
        low(-0.58 + 0.14 * push, 0.12, s * (0.22 + 0.11 * push)),
        low(-0.97 + 0.16 * push, 0.1, s * 0.14),
        low(0.23, 0.27, s * 0.19),
        low(0.41 + 0.1 * push, 0.09, s * 0.28),
        low(0.61 + 0.09 * push, 0.22, s * 0.09),
      );
    }
    for (let i = 0; i < j.length; i++)
      for (let axis = 0; axis < 3; axis++) j[i][axis] = lerp(j[i][axis], prone[i][axis], actor.prone);
  }
  return j;
}

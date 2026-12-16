import { clamp, cross3, lerp } from '../../gl-utils.js';
import { dot, sub } from './math.js';
import { destabilize, rebalance, correctiveFoot } from './balance.js';
import { limits } from './equipment.js';

// Game units only. Structural integrity persists, motor interruption fades.
// Simulation never uses anatomical hit maps or random critical rolls.
export const limbs = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
export const capacity = { ...limits, leftArm: 39, rightArm: 39, leftLeg: 42, rightLeg: 42 };
export function enableBody(a) {
  a.parts = { ...capacity };
  a.motor = Object.fromEntries(limbs.map((id) => [id, { strength: 1, signal: 1, delay: 0, load: 0 }]));
  a.rig = {
    nodes: {},
    balance: 1,
    offset: [0, 0],
    pending: null,
    reaction: null,
    count: 0,
    plant: {},
    kick: 0,
    blocked: 0,
  };
}

export function effort(a, id) {
  const m = a.motor?.[id];
  return !a.parts[id] ? 0 : m ? m.strength * m.signal : 1;
}

export function damageMotor(a, id, units) {
  const m = a.motor?.[id];
  if (!m) return;
  m.strength = a.parts[id] ? 0.15 + (0.85 * a.parts[id]) / capacity[id] : 0;
  m.load += units / 25;
  if (m.load >= 0.72) {
    m.delay = clamp(0.65 + m.load * 0.64, 0.6, 1.8);
    m.signal = 0;
    m.load = 0;
  }
  if (!a.parts[id]) m.signal = 0;
  a.affected = id;
  return m.signal ? 'weak' : 'offline';
}

export function recovery(a, dt) {
  if (!a.rig) return;
  const r = a.rig;
  for (const id of limbs) {
    const m = a.motor[id];
    m.load = Math.max(0, m.load - dt * 0.42);
    m.delay = Math.max(0, m.delay - dt);
    if (!m.delay && a.parts[id]) m.signal = Math.min(1, m.signal + dt * 2.15);
  }
  r.settling = Math.max(0, (r.settling ?? 0) - dt);
  r.blocked = Math.max(0, r.blocked - dt);
  r.kick *= Math.exp(-dt * 12);
  if (r.pending || r.reaction) {
    rebalance(a, dt, (id) => effort(a, id));
    if (r.reaction) return;
  }
  const legs = effort(a, 'leftLeg') + effort(a, 'rightLeg');
  const target = clamp(legs * 0.65 + 0.35, 0, 1);
  r.balance = lerp(
    r.balance,
    target * (1 - clamp(Math.hypot(...r.offset) * 2, 0, 0.7)),
    1 - Math.exp(-dt * 5),
  );
  r.offset[0] *= Math.exp(-dt * 5.2);
  r.offset[1] *= Math.exp(-dt * 5.2);
}

const nodeByPart = {
  head: 'head',
  body: 'chest',
  rightArm: 'hand',
  leftArm: 'fist',
  rightLeg: 'rightLegKnee',
  leftLeg: 'leftLegKnee',
};
export function impulse(a, part, direction, magnitude) {
  if (!a.rig) return;
  const r = a.rig;
  const push = (key, amount) => {
    const n = r.nodes[key];
    if (!n) return;
    for (let j = 0; j < 3; j++) n.v[j] += direction[j] * amount;
  };
  destabilize(a, direction, magnitude);
  push(nodeByPart[part], magnitude);
  push('chest', magnitude * 0.65);
  push('hip', magnitude * 0.23);
  r.offset[0] = clamp(r.offset[0] + direction[0] * magnitude * 0.04, -0.29, 0.29);
  r.offset[1] = clamp(r.offset[1] + direction[2] * magnitude * 0.04, -0.29, 0.29);
  r.balance = Math.max(0, r.balance - 0.051 * magnitude);
}

export function deflect(a) {
  if (!a.rig) return;
  const r = a.rig;
  r.blocked = 0.095;
  r.kick = 0.15;
  a.vx *= -0.42;
  a.vy *= -0.42;
  for (const id of ['hand', 'elbow', 'tip']) {
    const n = r.nodes[id];
    if (n) n.v = n.v.map((v) => v * -0.58);
  }
}

// The leading foot leaves the floor while the support foot retains its world
// position. If the root gets too far away the foot is released for a new step.
export function plant(a, id, desired, stance) {
  if (!a.rig) return desired;
  const correction = correctiveFoot(a, id, desired);
  if (correction) return correction;
  const feet = a.rig.plant;
  if (!stance || a.lift > 0 || !a.health || effort(a, id) < 0.25) {
    delete feet[id];
    return desired;
  }
  const old = feet[id];
  if (!old || Math.hypot(old[0] - desired[0], old[2] - desired[2]) > 0.29) feet[id] = desired;
  return feet[id];
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
function constrain(a, b, length) {
  const d = distance(a.p, b.p);
  if (d < 1e-8) return;
  const s = (d - length) / d / (a.inv + b.inv);
  for (let j = 0; j < 3; j++) {
    const dx = (b.p[j] - a.p[j]) * s;
    a.p[j] += dx * a.inv;
    b.p[j] -= dx * b.inv;
  }
}

// The rear hand is anchored on the extension of the hand-tip line.
// Share correction between all three masses so the handle can move with
// the second arm instead of stretching it when the leading wrist recoils.
function constrainGrip(fist, hand, tip, ratio) {
  const h = 1 + ratio;
  const weight = fist.inv + h * h * hand.inv + ratio * ratio * tip.inv;
  for (let j = 0; j < 3; j++) {
    const delta = (fist.p[j] - h * hand.p[j] + ratio * tip.p[j]) / weight;
    fist.p[j] -= delta * fist.inv;
    hand.p[j] += delta * h * hand.inv;
    tip.p[j] -= delta * ratio * tip.inv;
  }
}

// A fixed-step active ragdoll. Track the IK reference with damped motors,
// project segment lengths, then derive velocity from the corrected positions.
// Normalised inverse masses are for this character rig only.
export function driveBody(a, ref, dt, length, rate) {
  const r = a.rig;
  const points = r.nodes;
  const links = [];
  const active = [];
  const alive = !!a.health;
  const support = alive ? 0.54 + 0.46 * r.balance : 0;
  // Remove part of the torso's rotational velocity from arm motor
  // feed-forward. Keep the player's own steering input at full response.
  const spin = dt && a.flip && a.pose ? -dot(a.pose.bodyUp, ref.bodyForward) / dt : 0;
  function point(key, goal, inv, radius, freq, power = 1, lag = 0) {
    const n = (points[key] ??= { p: [...goal], v: [0, 0, 0], goal, inv, radius });
    if (!dt) return n;
    n.inv = inv;
    active.push(n);
    n.prev = n.p;
    n.p = [...n.p];
    const omega = alive ? freq * power * (r.reaction && key.endsWith('Foot') ? 1 : support) : 0;
    const k = omega * omega,
      damp = 1.77 * omega;
    const den = 1 + damp * dt + k * dt * dt;
    const orbit = spin && lag ? cross3(sub(goal, ref.shoulder), ref.right) : null;
    for (let j = 0; j < 3; j++) {
      const error = goal[j] - n.p[j];
      const rotation = orbit ? orbit[j] * spin * lag : 0;
      const feed = clamp((goal[j] - n.goal[j]) / dt - rotation, -26, 26) * 0.69;
      const gravity = alive && !power && (key === 'hand' || key === 'fist') ? 19 : 10;
      const force = k * error + damp * feed - (j === 1 ? gravity * (1 - power * Number(alive)) : 0);
      n.p[j] += dt * clamp((n.v[j] + dt * force) / den, -30, 30);
    }
    n.goal = goal;
    return n;
  }
  function link(a, b, len) {
    links.push([a, b, len]);
  }
  const hip = point('hip', ref.hip, 0.28, 0.197, 46);
  const chest = point('chest', ref.chest, 0.33, 0.23, 34);
  const left = point('left', ref.left, 0.53, 0.145, 40);
  const shoulder = point('shoulder', ref.shoulder, 0.53, 0.145, 40);
  const width = 0.275 * a.size;
  const spine = 0.42 + (a.size - 1) * 0.52;
  link(hip, chest, spine);
  link(left, shoulder, width * 2);
  for (const s of [left, shoulder]) {
    link(chest, s, width);
    link(hip, s, Math.hypot(spine, width));
  }
  if (a.parts.head) {
    const head = point('head', ref.head, 0.75, 0.218, 36);
    link(head, chest, 0.355 + (a.size - 1) * 0.05);
    link(head, hip, spine + 0.342);
  }
  const arm = 0.375 + 0.08 * (a.size - 1);
  if (a.parts.rightArm) {
    const power = effort(a, 'rightArm') * (r.blocked ? 0.1 : 1) * (1 - (r.reaction?.lean ?? 0) * 0.62);
    const elbow = point('elbow', ref.elbow, 0.93, 0.11, 54, power, 0.26);
    const hand = point('hand', ref.hand, 1, 0.115, 63, power, 0.42);
    link(shoulder, elbow, arm);
    link(elbow, hand, arm);
    if (ref.armed) {
      const tip = point('tip', ref.tip, 2.25, 0.04, 66 * rate, power, 0.52);
      link(hand, tip, length);
    }
  }
  if (a.parts.leftArm) {
    const power = effort(a, 'leftArm') * (1 - (r.reaction?.lean ?? 0) * 0.47);
    const elbow = point('leftElbow', ref.leftElbow, 0.98, 0.11, 53, power);
    const fist = point('fist', ref.fist, 1, 0.115, 59, power);
    link(left, elbow, 0.391);
    link(elbow, fist, 0.391);
  }
  for (const [id, leg] of Object.entries(ref.legs)) {
    const factor = effort(a, id);
    const root = point(id + 'Root', leg.hip, 0.51, 0.15, 54);
    const knee = point(id + 'Knee', leg.knee, 0.91, 0.135, 48, factor);
    const planted = r.plant[id] && alive;
    const foot = point(id + 'Foot', leg.foot, planted ? 0.12 : 1, 0.107, planted ? 110 : 52, factor);
    if (dt && planted && r.reaction && factor > 0.25) {
      foot.inv = 0;
      foot.p = [...leg.foot];
    }
    const len = 0.45 + (a.size - 1) * 0.52;
    link(hip, root, 0.146);
    link(root, chest, Math.hypot(0.146, spine));
    link(root, knee, len);
    link(knee, foot, len);
  }
  if (ref.legs.leftLeg && ref.legs.rightLeg) link(points.leftLegRoot, points.rightLegRoot, 0.292);
  if (dt) {
    // The tight bend at the bottom of a flip has several competing
    // length and floor constraints. Iterate further while airborne.
    const passes = a.flip && ref.armed ? 22 : ref.grip ? 12 : 7;
    for (let i = 0; i < passes; i++) {
      for (const [u, v, len] of links) constrain(u, v, len);
      if (ref.grip) constrainGrip(points.fist, points.hand, points.tip, ref.grip / length);
      for (const n of active) n.p[1] = Math.max(a.floor + n.radius, n.p[1]);
    }
    for (const n of active) {
      const floor = n.p[1] <= a.floor + n.radius + 0.001;
      for (let j = 0; j < 3; j++) {
        n.v[j] = ((n.p[j] - n.prev[j]) / dt) * (floor ? 0.62 : alive ? 0.991 : 0.976);
      }
    }
  }
  for (const name of [
    'head',
    'hip',
    'chest',
    'shoulder',
    'left',
    'elbow',
    'hand',
    'leftElbow',
    'fist',
    'tip',
  ]) {
    if (points[name]) ref[name] = points[name].p;
  }
  for (const [id, leg] of Object.entries(ref.legs)) {
    leg.hip = points[id + 'Root'].p;
    leg.knee = points[id + 'Knee'].p;
    leg.foot = points[id + 'Foot'].p;
  }
  return ref;
}

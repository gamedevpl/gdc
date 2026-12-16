import { clamp, smoothstep } from '../../gl-utils.js';
import { add, sub, dot, mix, mul, unit } from './math.js';
import { constrainArena } from './terrain.js';

const legs = ['leftLeg', 'rightLeg'];
const projectGround = (v) => [v[0], 0, v[2]];
const baseY = (a) => a.floor + 0.107;
const floorPoint = (a, v) => [v[0], baseY(a), v[2]];

// Project the moving rig onto the support line. Compare a short prediction
// with the closest supported point. The weights belong to the game rig.
function predict(a, push, available) {
  const { hip, chest, head } = a.rig.nodes;
  const centre = mix(hip.p, mix(chest.p, head?.p ?? chest.p, 0.21), 0.56);
  const velocity = mix(hip.v, chest.v, 0.46);
  const drift = mul(projectGround(velocity), 0.044);
  const predicted = add(add(centre, drift), push);
  const [u, v = u] = available.map((id) => a.pose.legs[id].foot);
  const baseline = projectGround(sub(v, u));
  const nearest = add(
    u,
    mul(baseline, unit(dot(sub(predicted, u), baseline) / Math.max(0.0001, dot(baseline, baseline)))),
  );
  const error = projectGround(sub(predicted, nearest));
  return { predicted: floorPoint(a, predicted), error };
}

export function destabilize(a, direction, magnitude) {
  const r = a.rig;
  if (!r || !a.health || magnitude < 2.45) return;
  const flat = projectGround(direction);
  const speed = Math.hypot(...flat);
  const axis = speed > 0.15 ? mul(flat, 1 / speed) : mul(a.pose.forward, -1);
  // A landing can consume a mid-air disturbance. A second impact before
  // the catch foot lands can force a deeper recovery.
  const push = mul(axis, (magnitude * (0.068 + 0.027 * speed)) / a.size);
  r.pending = r.pending ? add(r.pending, push) : push;
}

function begin(a, support) {
  const r = a.rig;
  const push = r.pending;
  r.pending = null;
  const feet = legs.filter((id) => a.parts[id] && a.pose.legs[id]);
  if (!feet.length) return;
  const available = feet.filter((id) => support(id) > 0.25 && a.pose.legs[id].foot[1] < baseY(a) + 0.11);
  const { predicted, error } = predict(a, push, available.length ? available : feet);
  const reach = Math.hypot(...error);
  const load = (reach * 0.68 + Math.hypot(...push) * 0.55) * (1 - 0.24 * a.crouch);
  if (load < 0.248) return;
  const tendency = add(error, push);
  const direction = mul(tendency, 1 / (Math.hypot(...tendency) || 1));
  const points = Object.fromEntries(feet.map((id) => [id, [...a.pose.legs[id].foot]]));
  // Leave the rear support planted. Prefer a leg already in flight if
  // both can bear weight, otherwise keep the stronger support.
  const priority = (id) =>
    dot(sub(points[id], a.pos), direction) +
    Math.max(0, points[id][1] - baseY(a)) * 3 +
    (1 - support(id)) * 0.45;
  const lead = feet.sort((i, j) => priority(j) - priority(i))[0];
  const trail = feet[1];
  const travel = clamp(0.17 + load * 0.44, 0.27, 0.54);
  const target = constrainArena(a, add(a.pos, mul(direction, travel)));
  const blocked = Math.hypot(...sub(target, a.pos)) < travel * 0.53;
  const buckle =
    blocked || load > 0.786 || (r.reaction && r.reaction.t < 0.62) || (!available.length && !a.hopPhase);
  const step = {
    start: [...a.pos],
    target,
    predicted,
    direction,
    lead,
    trail,
    points,
    duration: buckle ? 1.04 : clamp(0.42 + load * 0.24, 0.49, 0.68),
    buckle: !!buckle,
    t: 0,
    offset: [0, 0, 0],
    lean: 0,
    dip: 0,
    landed: false,
  };
  r.reaction = step;
  r.settling = step.duration + 0.25;
  r.count = (r.count ?? 0) + 1;
  r.plant = {};
  a.stagger = 0;
  a.strafe = a.advance = 0;
  a.vx *= 0.2;
  a.vy *= 0.2;
}

export function rebalance(a, dt, support) {
  const r = a.rig;
  if (!a.health) {
    r.pending = r.reaction = null;
    return;
  }
  if (a.lift || a.flip) {
    r.reaction = null;
    return;
  }
  if (r.pending) begin(a, support);
  const s = r.reaction;
  if (!s) return;
  const prev = s.t;
  s.t = Math.min(1, s.t + dt / s.duration);
  const t = s.t;
  const move = (x) => smoothstep(0, s.buckle ? 0.58 : 0.76, x);
  s.offset = mul(sub(s.target, s.start), move(t) - move(prev));
  s.lean = smoothstep(0, 0.19, t) * (1 - smoothstep(0.33, 0.9, t));
  s.dip = s.buckle ? smoothstep(0.04, 0.36, t) * (1 - smoothstep(0.56, 1, t)) : s.lean * 0.32;
  s.phase = s.buckle && t < 0.69 ? 'buckle' : t < 0.5 ? 'step' : 'rise';
  r.balance = 1 - Math.max(s.lean * 0.68, s.dip * 0.92);
  r.offset = [s.direction[0] * s.lean * 0.31, s.direction[2] * s.lean * 0.31];
  if (t === 1) {
    r.reaction = null;
    r.plant = {};
  }
}

export function correctiveFoot(a, id, desired) {
  const r = a.rig,
    s = r.reaction;
  if (!s?.points[id]) return null;
  const leading = id === s.lead;
  const t = leading
    ? unit(s.t / (s.buckle ? 0.36 : 0.49))
    : unit((s.t - (s.buckle ? 0.56 : 0.49)) / (s.buckle ? 0.42 : 0.43));
  const point = s.points[id];
  const moving = t > 0 && t < 1;
  const end = add(s.target, sub(desired, a.pos));
  end[1] = baseY(a);
  const foot = mix(point, end, smoothstep(0, 1, t));
  if (moving) {
    delete r.plant[id];
    foot[1] += (leading ? 0.24 : 0.155) * Math.sin(Math.PI * t);
  } else {
    foot[1] = baseY(a);
    r.plant[id] = foot;
  }
  if (leading && t >= 1) s.landed = true;
  return foot;
}

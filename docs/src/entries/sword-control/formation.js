import { clamp } from '../../gl-utils.js';
import { add, sub, mul, distance, dot } from './math.js';
import { arenaRadius, ruins } from './terrain.js';
import { weapons } from './equipment.js';

const angle = (v) => Math.atan2(v[0], -v[2]);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Pick the member with room to approach. Keep the others on their current
// sides until a handover, so they don't trade places through each other.
function assign(g, living) {
  const pos = g.player.pos;
  const previous = g.formation?.lead;
  const cost = (p) => {
    const b = p.rival;
    return (
      distance(pos, b.pos) +
      (p === previous ? 4 : 0) +
      (b.stunned || b.rig?.reaction ? 6 : 0) +
      (!b.parts.rightArm ? 2 : 0) +
      (g.time - (p.lastLead ?? -10) < 4 ? 1.15 : 0)
    );
  };
  const lead = living.reduce((best, p) => (cost(p) < cost(best) ? p : best));
  const bearing = angle(sub(lead.rival.pos, pos));
  const others = living.filter((p) => p !== lead);
  const side = (p) => wrap(angle(sub(p.rival.pos, pos)) - bearing);
  if (others.length === 2) others.sort((a, b) => side(a) - side(b));
  const slots = new Map(
    others.map((p, i) => [p, others.length === 2 ? (i ? 1 : -1) : Math.sign(side(p)) || 1]),
  );
  lead.lastLead = g.time;
  if (previous && lead !== previous) {
    lead.phase = 0.35;
    lead.plan = null;
    lead.resolved = lead.deflected = false;
  }
  return { lead, slots, since: g.time };
}

// Choose a clear part of the ring ahead of the player's movement. Check
// neighbouring angles as well so a column or wall doesn't pin a flanker.
function destination(a, base, side, radius, spread) {
  const drift = add(mul(a.pose.forward, a.advance * 0.28), mul(a.pose.right, a.strafe * 0.28));
  const centre = add(a.pos, drift);
  let best,
    lowest = Infinity;
  for (const offset of [0, 0.35, -0.35, 0.7, -0.7, 1.05]) {
    const theta = base + side * (spread + offset);
    const target = add(centre, [Math.sin(theta) * radius, 0, -Math.cos(theta) * radius]);
    let penalty = Math.abs(offset) + 4 * Math.max(0, Math.hypot(...target) - arenaRadius + 0.18);
    for (const o of ruins) penalty += 6 * Math.max(0, o.r + 0.48 - distance(target, o.pos));
    if (penalty < lowest) {
      lowest = penalty;
      best = target;
    }
    if (!penalty) break;
  }
  return best;
}

function steer(a, p, target, side, living) {
  const b = p.rival;
  const delta = sub(b.pos, a.pos);
  const gap = Math.hypot(...delta);
  const goal = sub(target, a.pos);
  const arc = wrap(angle(goal) - angle(delta));
  // Follow the arc instead of taking a chord through the player.
  const lateral = -clamp(arc * gap * 2.35, -2.36, 2.36);
  const front = clamp((gap - Math.hypot(...goal)) * 3.5, -1.7, 2.55);
  const { right, forward } = b.pose;
  let x = lateral,
    z = front;
  for (const other of living) {
    if (other === p) continue;
    const d = sub(b.pos, other.rival.pos);
    const len = Math.hypot(...d);
    const avoid = (Math.max(0, 1.52 - len) * 4.3) / Math.max(0.1, len);
    x += dot(d, right) * avoid;
    z += dot(d, forward) * avoid;
  }
  // Slide along the near side of a post rather than walking into it.
  for (const o of ruins) {
    const d = sub(o.pos, b.pos);
    const len = Math.hypot(...d);
    if (len < 1e-6 || len > o.r + 1.06) continue;
    const nx = dot(d, right) / len,
      nz = dot(d, forward) / len;
    const into = x * nx + z * nz;
    if (into <= 0) continue;
    const tangent = Math.abs(x * nz - z * nx) > 0.2 ? Math.sign(x * nz - z * nx) : -side;
    const amount = into * clamp((o.r + 1.06 - len) * 1.8, 0, 1);
    x += amount * (tangent * nz - nx);
    z += amount * (-tangent * nx - nz);
  }
  const speed = Math.max(1, Math.hypot(x, z) / 2.65);
  return { x: x / speed, z: z / speed, side, close: Math.abs(arc) < 0.32 };
}

// Decide once per simulation tick from the same pre-move positions for all
// members. No wall clock, random choices or camera state enter a replay.
export function formation(g, living) {
  if (living.length < 2) {
    g.formation = null;
    return;
  }
  const old = g.formation;
  const lead = old?.lead;
  const elapsed = g.time - (old?.since ?? 0);
  if (
    !old ||
    !living.includes(lead) ||
    (!lead.combo &&
      elapsed > 0.62 &&
      (lead.phase >= 1.86 || lead.rival.rig?.reaction || (elapsed > 3.1 && lead.phase < 1.38)))
  ) {
    g.formation = assign(g, living);
  }
  const { lead: current, slots, since } = g.formation;
  const base = angle(sub(current.rival.pos, g.player.pos));
  const moves = new Map();
  for (const p of living) {
    if (p === current) continue;
    const side = slots.get(p);
    const spread = living.length === 2 ? 2.37 : 1.96;
    const wave = Math.sin((g.time - since) * 2.65 + side * 1.4);
    const radius = weapons[p.rival.weapon].length + 1.05 + wave * 0.19;
    const goal = destination(g.player, base, side, radius, spread + 0.16 * wave);
    moves.set(p, steer(g.player, p, goal, side, living));
  }
  return moves;
}

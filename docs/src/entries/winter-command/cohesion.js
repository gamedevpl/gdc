import { locate } from "./positions.js";
import { obstruction } from "./sight.js";
const { min, max, hypot, atan2 } = Math;

// Casualties, suppression and endurance belong to people, not a sector bonus.
export function wound(op, t, at) {
  const m = t.m;
  m.injury = { at, until: at + 22, care: 0 };
  m.aim = null;
  m.halt = true;
  m.shock = { start: at, axis: [0, 0, 0], force: 0.91, hold: 3 };
  m.pinUntil = at + 3;
  op.combined.stats.wounded++;
}

function treat(op, field, g, troops, t) {
  const now = op.time,
    injury = t.m.injury;
  if (now >= injury.until) {
    t.m.injury = null;
    t.m.limpUntil = now + 28;
    return;
  }
  t.m.halt = true;
  t.m.aim = null;
  if (now - injury.at < 2) return;
  let helper,
    best = 1.65;
  for (const b of troops) {
    if (b === t || b.m.injury || b.m.halt || b.m.pinUntil > now || b.m.tending === now || b.m.throwAt > now - 1)
      continue;
    const d = hypot(t.a.x - b.a.x, t.a.z - b.a.z);
    if (
      d > best ||
      obstruction(
        [t.a.x, field.height(t.a.x, t.a.z) + 0.6, t.a.z],
        [b.a.x, field.height(b.a.x, b.a.z) + 0.6, b.a.z],
        field,
        0.2,
      )
    )
      continue;
    helper = b;
    best = d;
  }
  if (!helper) return;
  const { m, a } = helper;
  m.tending = now;
  m.aidPoint = [t.a.x, 0, t.a.z];
  m.halt = true;
  m.aim = null;
  m.watch = { at: now, from: a.dir, dir: atan2(a.z - t.a.z, t.a.x - a.x) };
  if (++injury.care >= 3) {
    injury.until = now + 1;
    op.combined.stats.treated++;
    if (g.side === "blue") op.event("treated", g.to);
  }
}

// The fours share a leader and recover together when the pressure lifts.
export function cohesion(op, g, field) {
  if (!g.members || !g.strength || !g.to || g.back) return;
  const now = op.time;
  const troops = [];
  let pinned = 0;
  for (const [i, m] of g.members.entries()) {
    if (g.dead.includes(i)) continue;
    const a = locate(g, i, now);
    if (!a?.ready) continue;
    troops.push({ i, m, a });
    if (m.halt || m.injury || m.shaken > now) pinned++;
  }
  const losses = max(0, (g.lastCount ?? g.strength) - g.strength);
  g.lastCount = g.strength;
  const stress = pinned / max(1, troops.length);
  g.morale = max(0, min(1, (g.morale ?? 1) + 0.018 - 0.059 * stress - 0.071 * losses));
  if (g.morale < 0.2 && !(g.rallyUntil > now)) {
    g.rallyUntil = now + 6;
    g.morale = 0.35;
    if (g.side === "blue") op.event("regroup", g.to);
    op.combined.stats.regroups++;
  }
  for (const t of troops) if (t.m.injury) treat(op, field, g, troops, t);
  let leader = -1;
  for (const { i, m, a } of troops) {
    const moving = !a.settled && !m.halt;
    m.effort = max(0, min(1, (m.effort || 0) + (moving ? 0.009 : -0.026)));
    if (m.injury || m.tending === now) continue;
    if (leader !== m.home && !m.halt) {
      leader = m.home;
      if ((moving && m.threat?.at >= now - 2) || g.rallyUntil === now) m.signalAt = now;
    }
    const threatened = now - m.threat?.at < 3;
    if (g.rallyUntil > now && !a.settled && i % 4 !== 0) m.yielding = true;
    if (threatened && !a.settled && !(m.lowUntil > now) && (m.halt || g.morale < 0.58)) {
      m.lowFrom = now;
      m.lowUntil = now + 3 + (m.id % 3);
      op.combined.stats.crawls++;
    }
    m.strideRate = m.lowUntil > now ? 0.34 : m.limpUntil > now ? 0.59 : 1 - 0.26 * max(0, m.effort - 0.45);
  }
}

import { lastImpact } from "./ordnance.js";
import { sectors } from "./routes.js";
import { rally, breach } from "./posts.js";
import { relocate, post } from "./positions.js";

const { hypot, max, ceil } = Math;
const gap = (a, b) => hypot(a.x - b.x, a.z - b.z);
const free = (t) => !t.g.back && t.g.role === "line";
const pinned = (m, now) => m.halt || m.shaken > now;

// Fire missions belong to points, not whole cells. A strike on a distant road
// should not stop an unrelated assault on the opposite side of the sector.
export function liftAt(op, key) {
  const [x, z] = sectors[key].at;
  let end = 0;
  for (const job of [op.air, op.shell, op.rockets, op.heli, op.fpv]) {
    if (job?.points.some((p) => hypot(p.x - x, p.z - z) < 139)) end = max(end, lastImpact(job));
  }
  return end;
}
function strength(side, now) {
  let active = 0,
    suppressed = 0;
  for (const t of side)
    if (free(t)) {
      if (pinned(t.m, now)) suppressed++;
      else active++;
    }
  return { active, suppressed };
}

// Defenders probe after breaking an assault, press a weakened flank, then
// disengage to their posts if the counterattack runs out of momentum.
function counterattack(op, key, blue, red) {
  const o = op.orders[key],
    now = op.time;
  if (o.counterUntil > now) {
    if (blue.active + blue.suppressed && red.active >= max(5, blue.active * 0.58)) return true;
    o.counterUntil = now;
  }
  if (!blue.active || red.active < 10) {
    o.contactSince = null;
    return false;
  }
  o.contactSince ??= now;
  // Wait for a sustained contact. A half-open ramp isn't a broken line.
  if (now - o.contactSince < 46 || now < (o.counterUntil ?? 0) + 60) return false;
  const exposed = red.active > blue.active * 1.32 || (blue.suppressed >= 6 && red.active >= blue.active);
  if (!exposed || (o.stance === "push" && blue.active > red.active * 0.78)) return false;
  o.counterUntil = now + 50;
  op.event("counter", key);
  return true;
}
function groups(side) {
  const teams = new Map();
  for (const t of side) {
    if (!free(t)) continue;
    const id = t.g.id * 32 + t.m.home;
    if (!teams.has(id)) teams.set(id, []);
    teams.get(id).push(t);
  }
  return teams.values();
}

// Advance by section with staggered starts. Later waves
// use the observed opening left by suppressive fire or shelling.
function bound(op, side, other, push, rapid) {
  const now = op.time;
  const committed = side.some((t) => t.m.post >= rally);
  if (!push && !committed) return;
  if (push && committed && now % (rapid ? 2 : 3)) return;
  const reserved = new Set(side.map((t) => t.m.post));
  let best;
  for (const team of groups(side)) {
    const { g, m } = team[0];
    const current = max(...team.map((t) => t.m.post));
    if (!push) {
      const retreat = team.filter((t) => t.m.post >= rally);
      if (retreat.length) relocate(retreat, m.home, now, op.impacts);
      continue;
    }
    const ready = team.filter((t) => t.a.settled || now - g.arrived - t.m.start - t.m.delay >= 8);
    if (current >= rally) {
      const late = ready.filter((t) => t.m.post < current);
      if (late.length) relocate(late, current, now, op.impacts);
    }
    if (current >= breach) continue;
    const first = current < rally;
    const able = ready.filter((t) => !t.m.halt && (first || t.a.settled));
    if (!able.length || (!first && able.length < ceil(team.length / 2))) continue;
    for (let i = 0; i < 12; i++) {
      const index = (first ? rally : breach) + i;
      if (reserved.has(index)) continue;
      const goal = post(g.to, g.side, index);
      let risk = 0;
      for (const enemy of other) {
        const d = gap(goal, enemy.a);
        risk += max(0, 18 - d) * (pinned(enemy.m, now) ? -0.42 : 1);
      }
      const cost = gap(goal, able[0].a) + risk * 1.35 - able.length * 5 + (first ? 0 : rapid ? -9 : 16);
      if (!best || cost < best.cost) best = { team: ready, index, cost };
    }
  }
  if (best) relocate(best.team, best.index, now, op.impacts);
}

// Only real defenders can be suppressed. No direct bonus to control or
// damage for pressing the attack key or for spending ammunition.
export function assault(op, key, left, right) {
  const o = op.orders[key],
    now = op.time;
  const blue = strength(left, now),
    red = strength(right, now);
  const push = o.stance === "push",
    lift = push ? liftAt(op, key) : 0;
  const wait = lift > now;
  const counter = counterattack(op, key, blue, red);
  const opening = red.suppressed >= max(3, red.active * 0.36);
  // Keep the approach to the ramp and home cover live while fire is pending.
  if (!wait) bound(op, left, right, push, opening);
  bound(op, right, left, counter, blue.suppressed > 4);
  const line = left.filter(free);
  const inside = line.filter((t) => t.m.post >= breach && t.a.settled).length;
  const moving = line.filter((t) => t.a.pace > 0).length;
  o.activity = {
    at: now,
    inside,
    moving,
    counter,
    pinned: blue.suppressed,
    suppressed: red.suppressed,
    ready: line.length,
  };
  return { attack: push && !wait, counter };
}

// One grenade per fire team, launched only from a standstill. Evaluate
// the whole arc and avoid landing near our own troops.
export function throwGrenade(op, key, side, other, field) {
  const now = op.time,
    order = op.orders[key];
  if (!other.length || now < order.nextThrow) return;
  let best;
  for (const t of side) {
    if (
      !free(t) ||
      t.m.halt ||
      t.m.braceUntil > now ||
      !t.a.settled ||
      t.m.post < rally ||
      t.g.spent?.includes(t.m.home)
    )
      continue;
    for (const enemy of other) {
      const d = gap(t.a, enemy.a);
      if (d < 9 || d > 33 || enemy.a.pace || side.some((b) => gap(b.a, enemy.a) < 8)) continue;
      const score = other.reduce((s, b) => s + max(0, 8 - gap(b.a, enemy.a)), 0) - 0.16 * d;
      if (best && best.score >= score) continue;
      const from = [t.a.x, field.height(t.a.x, t.a.z) + 1.4, t.a.z];
      const x = enemy.a.x + 1.6 * Math.sin(t.m.id + now),
        z = enemy.a.z + 1.6 * Math.cos(t.m.id - now);
      const to = [x, field.height(x, z) + 0.1, z];
      const flight = 1.6 + d / 45;
      const bomb = { key, side: t.g.side, from, to, at: now + 0.18, flight };
      if (side.some((b) => hypot(x - b.a.x, z - b.a.z) < 7)) continue;
      let blocked = false;
      for (let j = 1; j < 16; j++) {
        const [u, h, v] = arc(bomb, j / 16);
        if (h <= max(field.height(u, v), field.top(u, v))) {
          blocked = true;
          break;
        }
      }
      if (!blocked) best = { score, bomb, t };
    }
  }
  if (!best) return;
  const { bomb, t } = best;
  (t.g.spent ??= []).push(t.m.home);
  order.nextThrow = now + 5;
  t.m.next = now + 2;
  t.m.throwAt = bomb.at;
  t.m.aim = null;
  t.m.watch = { at: now, dir: Math.atan2(t.a.z - bomb.to[2], bomb.to[0] - t.a.x), from: t.a.dir };
  op.grenades.push(bomb);
  op.pending.push({ at: bomb.at + bomb.flight, grenade: bomb });
}
export function arc({ from, to, flight }, u) {
  return from.map((a, i) => a + (to[i] - a) * u + (i === 1 ? 4.905 * flight * flight * u * (1 - u) : 0));
}

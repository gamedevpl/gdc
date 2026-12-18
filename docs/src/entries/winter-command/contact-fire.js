import { hitArmour, launch } from "./armour.js";
import { rally, breach } from "./posts.js";
import { groundFor } from "./navigation.js";
import { visible, shielded, blastShield, muzzle, obstruction, smokeBetween } from "./sight.js";
export { visible } from "./sight.js";
import { sectors, distance, convoyPoint } from "./routes.js";
import { exposed, blastRadius } from "./battery.js";
import { makeRoom, locate, positionAt, relocate, post } from "./positions.js";

const { abs, cos, sin, atan2, max, min, hypot, floor } = Math;
function roll(key) {
  let x = Math.imul(key ^ (key >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function down(op, g, i, actor, axis, blast, at = op.time) {
  if (g.dead.includes(i)) return;
  g.dead.push(i);
  g.strength--;
  if (actor) op.falls.push({ actor, side: g.side, at, axis, blast });
}
function react(member, now, a, x, z, force, hold) {
  if (member.shock && member.shock.start + member.shock.hold > now && member.shock.force > force) return;
  const dir = atan2(a.z - z, a.x - x);
  member.shock = { start: now + 0.03 + roll(a.id) * 0.19, axis: [cos(dir), 0, sin(dir)], force, hold };
  member.halt = true;
  member.aim = null;
}

function ready(g, now) {
  const troops = [];
  for (const [i, m] of g.members.entries()) {
    const a = locate(g, i, now);
    if (a?.ready) troops.push({ g, i, m, a });
  }
  return troops;
}
function gunfire(op, side, other, key, field) {
  const now = op.time;
  if (!other.length) return;
  for (const { g, m, a, i } of side) {
    const seed = now * 99991 + m.id * 8713,
      mg = g.role === "support";
    if (m.halt || now < m.next || (g.back && a.pace)) continue;
    const firing = roll(seed) < (a.pace ? 0.022 : mg ? 0.32 : 0.155);
    const scan = a.settled && (m.id + now) % 5 === 0;
    if (!firing && !scan) continue;
    let target,
      score = 0;
    for (const b of other) {
      const d = hypot(a.x - b.a.x, a.z - b.a.z);
      if (d > (mg ? 390 : 290)) continue;
      const exposure = b.m.halt ? 0.45 : b.a.pace ? 1.29 : 1;
      const value = (exposure * (0.33 + roll(seed + 19 * b.m.id))) / (62 + d + abs(a.z - b.a.z) * 0.65);
      if (value > score && visible(a, b.a, field)) {
        target = b;
        score = value;
      }
    }
    if (!target) continue;
    const b = target.a,
      angle = atan2(a.z - b.z, b.x - a.x);
    if (a.settled) m.watch = { at: now, dir: angle, from: a.dir };
    if (!firing || cos(a.dir - angle) < (a.pace ? 0.92 : -0.45)) continue;
    const point = [b.x, field.height(b.x, b.z) + 1.4 - b.kneel * 0.35, b.z];
    m.aim = { at: now, dir: angle, from: a.dir, target: point };
    m.next = now + (mg ? 2 : 3) + floor(roll(seed + 2) * 3);
    const at = now + 0.34 + roll(seed + 4) * 0.105;
    for (let n = 0; n < (mg ? 4 : 2); n++)
      op.pending.push({ at: at + n * 0.089, seed: seed + 901 * n, id: m.id, target: b.id, key, mg, n });
  }
}
function findActor(op, id, at) {
  const red = id >= 512;
  const g = op[red ? "red" : "blue"][floor((id % 512) / 32)],
    i = id % 32;
  if (!g?.to || !g.members || (g.back && !g.boarding)) return;
  const a = locate(g, i, at);
  if (a) return { a, g, i, m: g.members[i] };
}
function shoot(op, job, field) {
  const { at, id, target, mg, seed, n, key } = job;
  const t = findActor(op, id, at),
    b = findActor(op, target, at);
  if (!t || !b || !t.m.aim || t.m.halt || t.m.pinUntil > at) return;
  const a = t.a,
    foe = b.a,
    d = hypot(foe.x - a.x, foe.z - a.z);
  if (cos(a.dir - atan2(a.z - foe.z, foe.x - a.x)) < 0.88) return;
  const from = muzzle(a, field, at);
  const shield = shielded(foe, a.x, a.z, field);
  const exposure = (foe.pace ? 1.45 : 1) * (shield ? 0.74 : 1) * (b.m.halt ? 0.36 : 1);
  const chance = (mg ? 0.027 : 0.018) * exposure * min(2.8, 145 / max(1, d));
  const aim = roll(seed + 33) < chance;
  const scatter = aim ? 0 : 1.04 + roll(seed + 3) * 5.5;
  const x = foe.x + scatter * sin(seed),
    z = foe.z + scatter * cos(seed);
  const goal = [x, field.height(x, z) + (aim ? 1.38 - 0.36 * foe.kneel : 0.045), z];
  if (smokeBetween(from, goal, field)) return;
  const stop = obstruction(from, goal, field);
  const to = stop ?? goal;
  const flight = 0.028 + hypot(...to.map((p, j) => p - from[j])) / 740;
  const e = { key, from, to, at, mg, id, target, n, flight, lethal: false };
  op.fire.push(e);
  op.pending.push({ at: at + flight, impact: e, seed, aim: aim && !stop });
}
function land(op, job, field) {
  const { impact: e, at, seed, aim } = job;
  const t = findActor(op, e.target, at);
  const [x, , z] = e.to;
  if (aim && t && hypot(t.a.x - x, t.a.z - z) < 0.62) {
    e.lethal = true;
    const angle = atan2(z - e.from[2], x - e.from[0]);
    down(op, t.g, t.i, t.a, [cos(angle), sin(angle)], false, at);
  }
  const red = e.vehicle ? e.side === "red" : e.id >= 512;
  for (const g of op[red ? "blue" : "red"]) {
    if (!g.to || !g.members || (g.back && !g.boarding) || distance(sectors[g.to].at, [x, z]) > 650) continue;
    for (const [i, m] of g.members.entries()) {
      const point = positionAt(g, i, at);
      if (!point) continue;
      const r = hypot(x - point.x, z - point.z);
      if (r > (e.mg ? 6 : 3.75)) continue;
      const a = locate(g, i, at);
      if (!a?.ready || blastShield(a, x, z, field)) continue;
      const hold = 0.78 + roll(seed + i) * 1.76;
      const halted = m.halt;
      react(m, at, a, x, z, min(0.94, 1.08 - 0.13 * r), hold);
      m.pinUntil = at + hold;
      // The current stride has already been resolved. Stop on the next step.
      m.halt = halted;
    }
  }
}
export function resolveFire(op, until) {
  const field = groundFor(op.impacts);
  while (op.pending.length) {
    let at = 0;
    for (let i = 1; i < op.pending.length; i++) if (op.pending[i].at < op.pending[at].at) at = i;
    if (op.pending[at].at > until + 1e-8) break;
    const [job] = op.pending.splice(at, 1);
    if (job.armour) hitArmour(op, job);
    else if (job.launch) launch(op, job, field);
    else if (job.impact) land(op, job, field);
    else shoot(op, job, field);
  }
}

export function artillery(op, key, point) {
  const { x, z } = point;
  const field = groundFor(op.impacts);
  let hits = 0,
    friendly = 0;
  for (const g of op.forces) {
    if (!g.strength) continue;
    if (g.to)
      for (let car = 0; car < Math.ceil(g.seats / 8); car++) {
        if (g.lostCars?.includes(car)) continue;
        const p = convoyPoint(g, 0, car),
          d = hypot(x - p.x, z - p.z);
        if (d > 10) continue;
        (g.driveDamage ??= {})[car] = {
          ...g.driveDamage?.[car],
          at: op.time,
          engine: d < 7,
          ramp: d < 5,
          wheels: d < 8,
        };
        if (d >= 4.2 && d < 8) g.maxSpeed = Math.min(g.maxSpeed ?? Infinity, d < 7 ? 5.5 : 7.5);
        if (d < 4.2) {
          (g.lostCars ??= []).push(car);
          const wreck = { ...p, at: op.time, side: g.side };
          op.wrecks.push(wreck);
          field.wreck(wreck);
        }
      }
    for (let i = 0; i < g.seats; i++) {
      if (g.dead.includes(i)) continue;
      const { actor: a, x: u, z: v } = exposed(g, i, op.time);
      const d = hypot(u - x, v - z);
      if (d >= 36) continue;
      const blocked = a && blastShield(a, x, z, field);
      const risk = a
        ? (blocked ? 0.13 : 1) * (a.settled ? 0.82 : 1) * max(0, (blastRadius - d) / 12)
        : max(0, 0.84 * (1 - d / blastRadius));
      const seed = op.time * 9781 + g.id * 32 + i + (g.side === "red" ? 512 : 0);
      if (roll(seed) < risk || (!a && g.to && g.lostCars?.includes(floor(i / 8)))) {
        const dir = atan2(v - z, u - x);
        down(op, g, i, a, [cos(dir), sin(dir)], true);
        if (g.side === "blue") friendly++;
        else hits++;
      } else if (a?.ready && !blocked)
        react(g.members[i], op.time, a, x, z, min(1, 1.4 - d / 32), 3.8 + roll(a.id) * 6);
    }
    if (!g.strength && g.back) g.back = false;
  }
  op.impacts.push({ key, time: op.time, points: [point], hits, friendly });
  field.refresh();
  op.event("impact", key, hits);
}

// Commit successive fire teams on foot. Each move follows the same
// ground paths and ramp clearances as the original dismount.
function maneuver(left, right, now, push, impacts) {
  const teams = new Map(),
    reserved = new Set();
  for (const t of left) {
    if (t.g.back || t.g.role !== "line" || t.g.dead.includes(t.i)) continue;
    const id = t.g.id * 32 + t.m.home;
    if (!teams.has(id)) teams.set(id, []);
    teams.get(id).push(t);
    if (t.m.post >= rally) reserved.add(t.m.post);
  }
  const options = [];
  for (const team of teams.values()) {
    const { g, m } = team[0];
    const current = Math.max(...team.map((t) => t.m.post));
    if (!push) {
      const retreat = team.filter((t) => t.m.post >= rally);
      if (retreat.length) relocate(retreat, m.home, now, impacts);
      continue;
    }
    const ready = team.filter((t) => t.a.settled || now - g.arrived - t.m.start - t.m.delay >= 8);
    if (current >= rally) {
      const late = ready.filter((t) => t.m.post < current);
      if (late.length) relocate(late, current, now, impacts);
    }
    if (current >= breach) continue;
    const first = current < rally;
    const available = ready.filter((t) => !t.m.halt && (first || t.a.settled));
    if (!available.length || (!first && available.length < Math.ceil(team.length / 2))) continue;
    const { a } = available[0];
    for (let i = 0; i < 12; i++) {
      const index = (first ? rally : breach) + i;
      if (reserved.has(index)) continue;
      const goal = post(g.to, g.side, index);
      let risk = 0;
      for (const enemy of right) {
        const d = hypot(goal.x - enemy.a.x, goal.z - enemy.a.z);
        risk += max(0, 12 - d) * (enemy.m.halt ? 0.35 : 1);
      }
      const cost = hypot(goal.x - a.x, goal.z - a.z) + risk * 2 - available.length * 5 + (first ? 0 : 19);
      options.push({ cost, team: ready, index });
    }
  }
  const best = options.sort((a, b) => a.cost - b.cost)[0];
  if (best) relocate(best.team, best.index, now, impacts);
}

// Reinforce the most exposed flank. A section pinned in place cannot move up.
function reinforce(key, side, other, now, impacts) {
  if (!side.length || !other.length) return;
  const [x, z] = sectors[key].at;
  const teams = new Map(),
    sideName = side[0].g.side;
  for (const t of side) {
    if (t.g.back || t.g.dead.includes(t.i)) continue;
    if (!teams.has(t.m.post)) teams.set(t.m.post, []);
    teams.get(t.m.post).push(t);
  }
  const options = [];
  for (let n = 0; n < 12; n++) {
    if (teams.has(n)) continue;
    const pos = post(key, sideName, n);
    const pressure = other.reduce((s, t) => s + max(0, 1 - hypot(pos.x - t.a.x, pos.z - t.a.z) / 140), 0);
    options.push({ n, pos, priority: hypot(pos.x - x, pos.z - z) - 2 * pressure });
  }
  options.sort((a, b) => a.priority - b.priority);
  let move,
    best = 0;
  for (const { n, pos } of options) {
    for (const team of teams.values()) {
      if (team.some((t) => !t.a.settled || t.m.halt || t.g.role === "support" || now - t.m.shifted < 40)) continue;
      const a = team[0].a;
      const gain = hypot(a.x - x, a.z - z) - hypot(pos.x - x, pos.z - z);
      const cost = hypot(a.x - pos.x, a.z - pos.z);
      const value = gain - 0.45 * cost + team.length;
      if (gain > 14 && value > best) {
        best = value;
        move = { team, n };
      }
    }
    if (move) break;
  }
  if (move) relocate(move.team, move.n, now, impacts);
}

// Ground is held by dismounted infantry. Reserves count only after they close the distance.
export function contact(op, key, blue, red) {
  const now = op.time;
  const field = groundFor(op.impacts);
  const units = (groups) => groups.flatMap((g) => ready(g, now));
  const left = units(blue),
    right = units(red);
  makeRoom(left, now);
  makeRoom(right, now);
  const adjacent = (side, local) =>
    op[side]
      .filter(
        (g) =>
          g.to &&
          g.to !== key &&
          g.members &&
          g.strength &&
          (!g.back || g.boarding) &&
          distance(sectors[key].at, sectors[g.to].at) < 730,
      )
      .flatMap((g) => ready(g, now))
      .concat(local);
  if (left.length) gunfire(op, left, adjacent("red", right), key, field);
  if (right.length) gunfire(op, right, adjacent("blue", left), key, field);
  const push = op.orders[key].stance === "push";
  const assaulting = left.some((t) => t.m.post >= rally);
  if (push ? !assaulting || now % 3 === 0 : assaulting) maneuver(left, right, now, push, op.impacts);
  if (now % 7 === 0) reinforce(key, right, left, now, op.impacts);
  const [x, z] = sectors[key].at;
  function presence(troops) {
    let strength = 0;
    for (const { a, m, g, i } of troops) {
      if (g.role !== "line" || g.dead.includes(i)) continue;
      const d = hypot(a.x - x, a.z - z);
      if (d >= 160) continue;
      strength += (m.halt ? 0.32 : 1) * (a.pace ? 0.52 : 1) * min(1, (160 - d) / 94);
    }
    return strength;
  }
  return [presence(left), presence(right)];
}

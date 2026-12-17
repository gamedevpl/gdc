import { groundFor } from "./navigation.js";
import { height } from "./landscape.js";
import { sectors } from "./routes.js";
import { exposed, blastRadius } from "./battery.js";
import { makeRoom, locate, relocate, post } from "./positions.js";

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

// Ground folds block the same sight lines that the drone sees.
export function visible(a, b, field) {
  const d = hypot(a.x - b.x, a.z - b.z);
  const from = height(a.x, a.z) + 1.4,
    to = height(b.x, b.z) + 1.36 - b.kneel * 0.42;
  const n = Math.ceil(d / 0.48);
  for (let i = 1; i < n; i++) {
    const u = i / n,
      x = a.x + (b.x - a.x) * u,
      z = a.z + (b.z - a.z) * u;
    const h = from + (to - from) * u;
    if ((i % 3 === 0 && height(x, z) > h - 0.09) || field.top(x, z) > h) return false;
  }
  return true;
}
function ready(g, now, trails, field) {
  const troops = [];
  for (const [i, m] of g.members.entries()) {
    const a = locate(g, i, now);
    if (a && !a.duck) {
      if (m.last && hypot(m.last.x - a.x, m.last.z - a.z) > 0.33) trails.push([m.last.x, m.last.z, a.x, a.z, now]);
      m.last = { x: a.x, z: a.z };
    }
    if (a?.ready) {
      a.cover = false;
      if (a.settled || m.halt) {
        const y = height(a.x, a.z);
        for (const d of [0.65, 1.05, 1.45, 1.85, 2.25, 2.65]) {
          const x = a.x + cos(a.dir) * d,
            z = a.z - sin(a.dir) * d;
          if (Math.max(field.top(x, z), height(x, z)) > y + 0.42) {
            a.cover = true;
            break;
          }
        }
      }
      troops.push({ g, i, m, a });
    }
  }
  return troops;
}
function gunfire(op, side, other, key, field) {
  const now = op.time;
  if (!other.length) return;
  for (const shooter of side) {
    const { g, m, a } = shooter;
    const seed = now * 99991 + m.id * 8713;
    const mg = g.role === "support";
    if (!g.strength || g.dead.includes(shooter.i) || m.halt || now < m.next) continue;
    const firing = roll(seed) <= (a.pace ? 0.018 : mg ? 0.31 : 0.138);
    const scan = a.settled && (m.id + now) % 5 === 0;
    if (!firing && !scan) continue;
    let target,
      score = 0;
    for (const b of other) {
      if (b.g.dead.includes(b.i)) continue;
      const d = hypot(a.x - b.a.x, a.z - b.a.z);
      if (d > (mg ? 390 : 290)) continue;
      const exposure = b.m.halt ? 0.45 : b.a.cover ? 0.78 : b.a.pace ? 1.29 : 1;
      const value = (exposure * (0.33 + roll(seed + 19 * b.m.id))) / (62 + d + abs(a.z - b.a.z) * 0.65);
      if (value > score && visible(a, b.a, field)) {
        target = b;
        score = value;
      }
    }
    if (!target) continue;
    const { a: b } = target;
    const angle = atan2(a.z - b.z, b.x - a.x);
    if (a.settled) m.watch = { at: now, dir: angle, from: a.dir };
    if (!firing || (a.pace && cos(a.dir - angle) < 0.85)) continue;
    m.aim = { at: now, dir: angle, from: a.dir };
    m.next = now + (mg ? 2 : 3) + floor(roll(seed + 2) * 3);
    const d = hypot(a.x - b.x, a.z - b.z);
    const exposed = b.pace ? 1.65 : b.cover ? 0.67 : 1.04;
    const chance = (mg ? 0.079 : 0.021) * exposed * min(2.8, 145 / d) * (target.m.halt ? 0.31 : 1);
    const lethal = roll(seed + 33) < chance;
    const scatter = lethal ? 0 : 1.1 + roll(seed + 3) * 5.5;
    const x = b.x + scatter * sin(seed),
      z = b.z + scatter * cos(seed);
    const at = now + 0.25 + roll(seed + 4) * 0.26;
    const from = [a.x + cos(angle), height(a.x, a.z) + 1.24, a.z - sin(angle)];
    const to = [x, height(x, z) + (lethal ? 0.83 : 0.035), z];
    op.fire.push({ key, from, to, at, mg, id: m.id, target: b.id, lethal });
    if (lethal) down(op, target.g, target.i, b, [cos(angle), -sin(angle)], false, at + 0.285);
    for (const hit of other) {
      const r = hypot(x - hit.a.x, z - hit.a.z);
      if (r > (mg ? 6 : 3.75) || hit.g.dead.includes(hit.i)) continue;
      const hold = 0.78 + roll(seed + hit.i) * 1.76;
      react(hit.m, at, hit.a, x, z, min(0.94, 1.08 - 0.13 * r), hold);
    }
  }
}

export function artillery(op, key, point) {
  const { x, z } = point;
  let hits = 0,
    friendly = 0;
  for (const g of op.forces) {
    if (!g.strength) continue;
    for (let i = 0; i < g.seats; i++) {
      if (g.dead.includes(i)) continue;
      const { actor: a, x: u, z: v } = exposed(g, i, op.time);
      const d = hypot(u - x, v - z);
      if (d >= 36) continue;
      const risk = a ? (a.settled ? 0.82 : 1) * max(0, (blastRadius - d) / 12) : max(0, 0.84 * (1 - d / blastRadius));
      const seed = op.time * 9781 + g.id * 32 + i + (g.side === "red" ? 512 : 0);
      if (roll(seed) < risk) {
        const dir = atan2(v - z, u - x);
        down(op, g, i, a, [cos(dir), sin(dir)], true);
        if (g.side === "blue") friendly++;
        else hits++;
      } else if (a?.ready) react(g.members[i], op.time, a, x, z, min(1, 1.4 - d / 32), 3.8 + roll(a.id) * 6);
    }
    if (!g.strength && g.back) g.back = false;
  }
  op.impacts.push({ key, time: op.time, points: [point], hits, friendly });
  op.event("impact", key, hits);
}

// Keep the machine guns and half the line covering the approach. Each
// bound needs an intact fire team and a vacant piece of forward cover.
function maneuver(left, right, now, push, impacts) {
  const teams = new Map();
  for (const t of left) {
    if (t.g.role !== "line" || t.g.dead.includes(t.i)) continue;
    if (!teams.has(t.m.post)) teams.set(t.m.post, []);
    teams.get(t.m.post).push(t);
  }
  if (!push) {
    for (const [postId, team] of teams) if (postId >= 60) relocate(team, team[0].m.home, now, impacts);
    return;
  }
  const moving = [...teams.keys()].filter((n) => n >= 60).length;
  if (moving >= Math.ceil(teams.size / 2)) return;
  const choices = [];
  for (const [n, team] of teams) {
    if (n >= 60 || team.some((t) => t.m.halt || !t.a.settled)) continue;
    const { g, a } = team[0];
    for (let p = 60; p < 66; p++) {
      if (teams.has(p)) continue;
      const goal = post(g.to, g.side, p);
      const threat = right.reduce((v, t) => v + max(0, 40 - hypot(goal.x - t.a.x, goal.z - t.a.z)), 0);
      const cost = hypot(a.x - goal.x, a.z - goal.z) + 2 * threat - team.length * 4;
      choices.push({ cost, team, p });
    }
  }
  const best = choices.sort((a, b) => a.cost - b.cost)[0];
  if (best) relocate(best.team, best.p, now, impacts);
}

// Reinforce the most exposed flank. A section pinned in place cannot move up.
function reinforce(key, side, other, now, impacts) {
  if (!side.length || !other.length) return;
  const [x, z] = sectors[key].at;
  const teams = new Map(),
    sideName = side[0].g.side;
  for (const t of side) {
    if (t.g.dead.includes(t.i)) continue;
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
  const units = (groups) => groups.flatMap((g) => ready(g, now, op.trails, field));
  const left = units(blue),
    right = units(red);
  makeRoom(left, now);
  makeRoom(right, now);
  const pair = now % 2 ? [left, right] : [right, left];
  gunfire(op, ...pair, key, field);
  gunfire(op, pair[1], pair[0], key, field);
  const push = op.orders[key].stance === "push";
  if (!push || now % 7 === 0) maneuver(left, right, now, push, op.impacts);
  if (now % 7 === 0) reinforce(key, right, left, now, op.impacts);
  const [x, z] = sectors[key].at;
  function presence(troops) {
    let strength = 0;
    for (const { a, m, g, i } of troops) {
      if (g.role !== "line" || g.dead.includes(i)) continue;
      const d = hypot(a.x - x, a.z - z);
      if (d >= 124) continue;
      strength += (m.halt ? 0.21 : 1) * (a.pace ? 0.47 : 1) * min(1, (124 - d) / 76);
    }
    return strength;
  }
  return [presence(left), presence(right)];
}

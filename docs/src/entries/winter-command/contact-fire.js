import { platoonIndex, redSoldier } from "./actor-id.js";
import { wound } from "./cohesion.js";
import { rally } from "./posts.js";
import { onTrenchFloor } from "./trench.js";
import { strikeBattery } from "./launchers.js";
import { blastHull, hitArmour, launch } from "./armour.js";
import { assault, throwGrenade } from "./assault.js";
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
// Acquire the nearest visible threat before rolling for distant harassment.
// A runner can stop mid-bound, turn and shoulder the rifle in the same tick.
function immediateThreat(a, other, field, closeRange) {
  let nearest,
    range2 = closeRange * closeRange;
  for (const b of other) {
    const dx = a.x - b.a.x;
    if (abs(dx) >= closeRange) continue;
    const dz = a.z - b.a.z,
      d2 = dx * dx + dz * dz;
    if (d2 >= range2 || !visible(a, b.a, field)) continue;
    nearest = b;
    range2 = d2;
  }
  return nearest;
}
// As the pinned runner recovers, a teammate covers the next bound.
// A deployed support gun can also answer a call from a defending post.
// Keep local threats, visibility and the normal burst cooldown authoritative.
function coveringPairs(side, other, field, now) {
  const assignments = new Map(),
    helped = new Set();
  for (const { m, g, a } of side) {
    if (
      g.role !== "line" ||
      g.back ||
      !m.halt ||
      m.threat?.id == null ||
      now - m.threat.at > 2 ||
      helped.has(floor(m.id / 4))
    )
      continue;
    const crossing = m.post >= rally && !a.settled && m.shock.start + m.shock.hold <= now + 1 && !(m.shaken > now);
    if (!crossing && !a.settled) continue;
    const source = other.find((t) => t.a.id === m.threat.id);
    if (!source || source.m.halt) continue;
    let partner,
      best = 90;
    for (const b of side) {
      const p = b.m;
      const mg = b.g.role === "support" && b.a.settled && !b.g.back;
      if (!mg && !(crossing && b.g === g && p.home === m.home && p.post >= rally)) continue;
      if (
        assignments.has(p) ||
        p.halt ||
        p.next > now ||
        p.shaken > now ||
        p.braceUntil > now ||
        p.throwAt > now - 2 ||
        p.pinUntil > now ||
        p.yielding
      )
        continue;
      const gap = hypot(a.x - b.a.x, a.z - b.a.z);
      if (gap > best || (!mg && gap > 16)) continue;
      const dx = source.a.x - b.a.x,
        dz = b.a.z - source.a.z;
      if (hypot(dx, dz) > (mg ? 390 : 290) || cos(b.a.dir - atan2(dz, dx)) < 0.45 || !visible(b.a, source.a, field))
        continue;
      partner = p;
      best = gap;
    }
    if (partner) {
      assignments.set(partner, source);
      helped.add(floor(m.id / 4));
    }
  }
  return assignments;
}
function gunfire(op, side, other, key, field, covering) {
  const now = op.time;
  if (!other.length) return;
  const pairs = op.storm ? coveringPairs(side, other, field, now) : null;
  for (const { g, m, a, i } of side) {
    const seed = now * 99991 + m.id * 8713,
      mg = g.role === "support";
    if (m.injury || m.tending === now || m.halt || m.braceUntil > now || (g.back && a.pace)) continue;
    // A sentry can watch an approach while runners concentrate on the next step.
    const holding = op.storm && a.settled && !covering && !g.back;
    const close = op.storm && !g.back && immediateThreat(a, other, field, holding ? 10 : 7);
    if (close) {
      // After splitting, bound along the route while the partner fires.
      const bound =
        now - m.shiftAt === 2 &&
        m.aim?.at === now - 1 &&
        hypot(a.x - close.a.x, a.z - close.a.z) > 4.5 &&
        side.some(
          (b) =>
            b.m !== m &&
            !b.m.halt &&
            b.m.aim?.close &&
            (b.m.aim.at === now || (b.m.aim.at === now - 2 && b.m.next <= now)) &&
            hypot(a.x - b.a.x, a.z - b.a.z) < 3.5,
        );
      if (bound) continue;
      // A long-range pause is not a reload. Break it on first contact,
      // but never interrupt a burst, a throw or recovery from a hit.
      if (holding && !m.aim?.close && !(m.lastShot > now - 1) && !(m.throwAt > now - 2) && !(m.pinUntil > now))
        m.next = now;
      if (!a.settled) m.yielding = true;
      m.watch = { at: now, dir: atan2(a.z - close.a.z, close.a.x - a.x), from: a.dir };
      if (m.aim && !m.aim.close) m.aim = null;
    }
    if (now < m.next) continue;
    const coveringTarget = !close && pairs?.get(m);
    const chance = a.pace ? 0.022 : mg ? 0.32 : 0.155;
    // A section holding cover also reacts to a rush through its own line.
    const sample = roll(seed);
    const rushed =
      !close &&
      sample >= chance &&
      sample < chance * 2.4 &&
      a.settled &&
      !covering &&
      !(m.shaken > now - 28) &&
      other.some(
        (b) =>
          b.a.pace &&
          hypot(a.x - b.a.x, a.z - b.a.z) < 70 &&
          cos(a.dir - atan2(a.z - b.a.z, b.a.x - a.x)) > 0.5 &&
          visible(a, b.a, field),
      );
    // A dazed unit still faces the threat but needs time to return fire.
    const firing = close
      ? !(m.shaken > now) || sample < (holding ? 0.46 : 0.24)
      : !!coveringTarget || rushed || sample < chance * (m.shaken > now ? 0.13 : covering && a.settled ? 2 : 1);
    const scan = a.settled && (m.id + now) % 5 === 0;
    if (!firing && !scan) continue;

    let target = close || coveringTarget,
      score = 0;
    if (!target)
      for (const b of other) {
        const d = hypot(a.x - b.a.x, a.z - b.a.z);
        if (d > (mg ? 390 : 290)) continue;
        // Keep the guns on advancing contacts while a rear guard boards.
        const withdrawing = op.storm && mg && b.g.back;
        const exposure = withdrawing ? 0.1 : b.m.halt ? 0.45 : b.a.pace ? 1.29 : 1;
        const value = (exposure * (0.33 + roll(seed + 19 * b.m.id))) / (62 + d + abs(a.z - b.a.z) * 0.65);
        if (value > score && visible(a, b.a, field)) {
          target = b;
          score = value;
        }
      }
    if (!target) continue;
    const b = target.a,
      angle = atan2(a.z - b.z, b.x - a.x);
    if (coveringTarget && !a.settled) m.yielding = true;
    if (a.settled || coveringTarget) m.watch = { at: now, dir: angle, from: a.dir };
    if (!firing || (!close && !coveringTarget && cos(a.dir - angle) < (a.pace ? 0.92 : -0.45))) continue;
    const point = [b.x, field.height(b.x, b.z) + (1.4 - b.kneel * 0.35) * (1 - b.prone) + 0.34 * b.prone, b.z];
    m.aim = { at: now, dir: angle, from: a.dir, target: point, close: !!close, covering: !!coveringTarget };
    m.next = now + (close ? 2 : (mg ? 2 : 3) + floor(roll(seed + 2) * 3));
    const turn = close ? Math.acos(cos(a.dir - angle)) / 5.3 : 0;
    const at = now + max(0.34, turn + 0.04) + roll(seed + 4) * (close ? 0.075 : 0.105);
    const lethalRounds = mg ? 4 : 2;
    const totalRounds = mg ? 7 : 4;
    for (let n = 0; n < totalRounds; n++)
      op.pending.push({
        at: at + n * 0.089,
        seed: seed + 901 * n,
        id: m.id,
        target: b.id,
        key,
        mg,
        n,
        close: !!close,
        suppressive: n >= lethalRounds,
      });
  }
  // Extra active harassing/suppressive bursts so front-line trenches sustain realistic continuous firefights
  // without perturbing deterministic lethal/pinning simulation timelines.
  for (const { g, m, a } of side) {
    if (m.injury || m.tending === now || m.halt || m.braceUntil > now || m.pinUntil > now || g.back) continue;
    if (m.aim?.at === now || (m.suppressNext ?? 0) > now) continue;
    const mg = g.role === "support";
    const sSeed = now * 73856093 + m.id * 19349663;
    const boost = op.stage > 0 ? 0.12 : 0;
    const sChance = a.pace ? 0.11 + boost * 0.5 : mg ? 0.56 + boost : 0.38 + boost;
    if (roll(sSeed) >= sChance * (m.shaken > now ? 0.35 : 1)) continue;
    let foe = null,
      bestD2 = (mg ? 260 : 175) ** 2,
      checks = 0;
    for (let bi = 0; bi < other.length; bi++) {
      const b = other[bi];
      const dx = b.a.x - a.x,
        dz = a.z - b.a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > bestD2 || d2 < 64) continue;
      if (cos(a.dir - atan2(dz, dx)) < 0.72) continue;
      if (++checks > 5) break;
      if (!visible(a, b.a, field)) continue;
      foe = b;
      bestD2 = d2;
    }
    if (!foe) continue;
    m.suppressNext = now + (op.stage > 0 ? (mg ? 2 : 3) : (mg ? 2 : 3)) + floor(roll(sSeed + 7) * 2);
    const at = now + 0.14 + roll(sSeed + 11) * 0.36;
    const rounds = mg ? 3 : 2;
    for (let n = 0; n < rounds; n++) {
      op.pending.push({
        at: at + n * 0.095,
        seed: sSeed + 503 * n,
        id: m.id,
        target: foe.a.id,
        key,
        mg,
        n,
        close: false,
        suppressive: true,
      });
    }
  }
}
function findActor(op, id, at) {
  const red = redSoldier(id);
  const g = op[red ? "red" : "blue"][platoonIndex(id)],
    i = id % 32;
  if (!g?.to || !g.members || (g.back && !g.boarding)) return;
  const a = locate(g, i, at);
  if (a) return { a, g, i, m: g.members[i] };
}
// Recheck at muzzle time. A runner can cross the rifle between rounds.
function friendlyInWay(op, shooter, from, to, at, field) {
  const [x, y, z] = from,
    dx = to[0] - x,
    dz = to[2] - z,
    d = hypot(dx, dz);
  if (d < 0.01) return false;
  for (const g of op[shooter.g.side]) {
    if (!g.to || !g.members || !g.strength || (g.back && !g.boarding) || distance(sectors[g.to].at, [x, z]) > 360)
      continue;
    for (let i = 0; i < g.members.length; i++) {
      if (g === shooter.g && i === shooter.i) continue;
      const p = positionAt(g, i, at);
      if (!p || abs(p.x - x) > 10.4 || abs(p.z - z) > 10.4) continue;
      const ahead = ((p.x - x) * dx + (p.z - z) * dz) / d;
      if (ahead < 0 || ahead >= min(10, d) || abs((p.x - x) * dz - (p.z - z) * dx) > 0.32 * d) continue;
      const a = locate(g, i, at);
      const base = field.height(p.x, p.z) + 0.712 * a.ramp;
      const h = y + ((to[1] - y) * ahead) / d - base;
      if (h >= 0 && h < (1.62 - 0.39 * a.kneel) * (1 - a.prone) + 0.54 * a.prone) return true;
    }
  }
  return false;
}
function shoot(op, job, field) {
  const { at, id, target, mg, seed, n, key, suppressive } = job;
  const t = findActor(op, id, at),
    b = findActor(op, target, at);
  if (!t || !b || (!suppressive && !t.m.aim) || t.m.halt || t.m.pinUntil > at) return;
  const a = t.a,
    foe = b.a,
    d = hypot(foe.x - a.x, foe.z - a.z);
  if (cos(a.dir - atan2(a.z - foe.z, foe.x - a.x)) < (suppressive ? 0.7 : 0.88)) return;
  const from = muzzle(a, field, at);
  let aim = false,
    close = false;
  if (!suppressive) {
    const shield = shielded(foe, a.x, a.z, field);
    const exposure = (foe.pace ? 1.45 : 1) * (shield ? 0.74 : 1) * (b.m.halt ? 0.36 : 1);
    close = job.close && d < 15;
    // A rifle already on target doesn't suddenly lose its accuracy when a
    // runner crosses the distance for interrupting a march.
    const aimed = (mg ? 0.027 : 0.018) * min(2.8, 145 / max(1, d));
    const chance = exposure * (op.storm ? max(aimed, 0.3 - d * 0.017) : aimed);
    // The first round while swinging the rifle onto a flank goes wide.
    const swinging = close && n === 0 && cos(t.m.aim.dir - t.m.aim.from) < Math.SQRT1_2;
    aim = !swinging && roll(seed + 33) < chance;
  }
  const scatter = aim
    ? 0
    : close
      ? min(d * 0.32, 0.54 + roll(seed + 3) * 0.8)
      : suppressive
        ? 0.95 + roll(seed + 3) * 4.4
        : 1.04 + roll(seed + 3) * 5.5;
  const x = foe.x + scatter * sin(seed),
    z = foe.z + scatter * cos(seed);
  const goal = [
    x,
    field.height(x, z) + (aim ? (1.38 - 0.36 * foe.kneel) * (1 - foe.prone) + 0.32 * foe.prone : 0.045 + (suppressive ? roll(seed + 13) * 0.65 : 0)),
    z,
  ];
  if (smokeBetween(from, goal, field)) return;
  const stop = obstruction(from, goal, field, suppressive ? 0.65 : 0.19);
  const to = stop ?? goal;
  // Suppressive bursts must not pass through friendly troops either.
  if (op.storm && friendlyInWay(op, t, from, to, at, field)) {
    if (!suppressive) t.m.maskedAt = at;
    return;
  }
  const flight = 0.028 + hypot(...to.map((p, j) => p - from[j])) / 740;
  const e = { key, from, to, at, mg, id, target, n, flight, close, lethal: false, ...(suppressive && { suppressive: true }) };
  if (!suppressive) t.m.lastShot = at;
  op.fire.push(e);
  op.pending.push({ at: at + flight, impact: e, seed, aim: aim && !stop });
}
function land(op, job, field) {
  const { impact: e, at, seed, aim } = job;
  const t = findActor(op, e.target, at);
  const [x, , z] = e.to;
  if (aim && t && hypot(t.a.x - x, t.a.z - z) < 0.62) {
    if (op.combined && !t.m.injury && !t.g.back && !e.vehicle && roll(seed + 41) < 0.26) {
      wound(op, t, at);
      e.wounded = true;
    } else {
      e.lethal = true;
      const angle = atan2(z - e.from[2], x - e.from[0]);
      down(op, t.g, t.i, t.a, [cos(angle), sin(angle)], false, at);
    }
  }
  if (!e.lethal && op.storm && e.to[1] < field.height(x, z) + 0.29) {
    const scars = op.scuffs;
    if (scars.length >= 1800) scars.splice(0, 240);
    scars.push({ x, z, at, dir: atan2(z - e.from[2], x - e.from[0]), mg: e.mg });
  }
  // Suppressive tracer rounds kick up snow/cover scuffs without altering deterministic suppression timelines.
  if (e.suppressive) return;
  const red = e.vehicle ? e.side === "red" : redSoldier(e.id);
  for (const g of op[red ? "blue" : "red"]) {
    if (!g.to || !g.members || (g.back && !g.boarding) || distance(sectors[g.to].at, [x, z]) > 360) continue;
    for (const [i, m] of g.members.entries()) {
      const point = positionAt(g, i, at);
      if (!point) continue;
      const r = hypot(x - point.x, z - point.z);
      if (r > (e.he ? 8 : e.mg ? 6 : 3.75)) continue;
      const a = locate(g, i, at);
      if (!a?.ready || blastShield(a, x, z, field)) continue;
      if (e.he && r < 2.7 && roll(seed + i * 7) < 0.55 * (1 - r / 2.7)) {
        const angle = atan2(a.z - z, a.x - x);
        down(op, g, i, a, [cos(angle), sin(angle)], true, at);
        continue;
      }
      const hold = (e.he ? 2 : 0.78) + roll(seed + i) * 1.76;
      const halted = m.halt;
      if (op.storm) m.threat = { at, id: e.vehicle ? null : e.id, x: e.from[0], z: e.from[2] };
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
    if (job.salvo) {
      const { salvo, point } = job;
      if (
        (salvo === op.rockets || salvo === op.incoming || op.storm?.strikes.includes(salvo)) &&
        salvo.points.includes(point)
      ) {
        salvo.started = true;
        const e = artillery(op, salvo.key, point, 0.82, salvo.red ? "enemy" : "rockets", job.at);
        e.weapon = "rockets";
        e.red = !!salvo.red;
      }
    } else if (job.grenade) detonate(op, job.grenade, job.at, field);
    else if (job.armour) hitArmour(op, job, down);
    else if (job.launch) launch(op, job, field);
    else if (job.impact) land(op, job, field);
    else shoot(op, job, field);
  }
}

export function artillery(op, key, point, power = 1, source = null, at = op.time) {
  const { x, z } = point;
  const field = groundFor(op.impacts);
  let hits = 0,
    friendly = 0;
  const armour = [];
  for (const g of op.forces) {
    if (!g.strength && !(g.to && g.arrived != null)) continue;
    const destroyed = new Set();
    if (g.to)
      for (let car = 0; car < Math.ceil(g.seats / 8); car++) {
        const result = blastHull(op, g, car, at, key, point, power, field);
        if (!result) continue;
        armour.push({ side: g.side, group: g.id, car, result });
        if (result === "wreck") destroyed.add(car);
      }
    for (let i = 0; i < g.seats; i++) {
      if (g.dead.includes(i)) continue;
      const { actor: a, x: u, z: v } = exposed(g, i, at, at - op.time);
      const d = hypot(u - x, v - z);
      if (d >= 58 * power) continue;
      const blocked = a && blastShield(a, x, z, field);
      const risk = a
        ? (blocked ? 0.13 : 1) * (a.settled ? 0.82 : 1) * max(0, (blastRadius * power - d) / 12)
        : max(0, 0.84 * (1 - d / (blastRadius * power)));
      const seed = Math.ceil(at) * 9781 + g.id * 32 + i + (g.side === "red" ? 512 : 0);
      if (roll(seed) < risk || (!a && destroyed.has(floor(i / 8)))) {
        const dir = atan2(v - z, u - x);
        down(op, g, i, a, [cos(dir), sin(dir)], true, at);
        if (g.side === "blue") friendly++;
        else hits++;
      } else if (a?.ready) {
        const m = g.members[i];
        // Blast protection reduces casualties, but the concussion still
        // interrupts fire. Overlapping rounds extend recovery locally.
        const shock = (power - d / 58) * (blocked ? 0.69 : 1);
        const repeat = m.shaken > at;
        const hold = 1.2 + shock * (5 + roll(a.id) * 5);
        if (d < 36 * power) {
          const halted = m.halt;
          react(m, at, a, x, z, min(1, 0.32 + shock), hold);
          // Mid-tick strikes cannot rewind a stride already on screen.
          if (at > op.time) m.halt = halted;
          m.pinUntil = max(m.pinUntil ?? 0, at + hold);
        }
        const until = at + shock * 28 + (repeat ? 8 : 0);
        m.shaken = min(at + 43, max(m.shaken || 0, until, repeat ? m.shaken + shock * 10 : 0));
        m.aim = null;
      }
    }
    if (!g.strength && g.back) g.back = false;
  }
  if (op.storm) strikeBattery(op, point, power);
  const event = { key, time: at, points: [point], hits, friendly };
  if (armour.length) event.armour = armour;
  if (source) event.source = source;
  if (power !== 1) event.power = power;
  // Fragments can hit exposed troops without excavating a full shell crater.
  if (power < 0.7 && op.storm) op.blasts.push(event);
  else {
    op.impacts.push(event);
    field.refresh();
  }
  op.event("impact", key, hits);
  return event;
}

// The last part of the arc gives nearby troops a chance to take cover.
// Runners clear the danger area instead of freezing mid-stride.
function incomingGrenade(op, key, troops, field) {
  for (const bomb of op.grenades) {
    const until = bomb.at + bomb.flight,
      left = until - op.time;
    if (bomb.key !== key || left <= 0.35 || left > 1.35) continue;
    const [x, , z] = bomb.to;
    for (const { a, m, g } of troops) {
      if (
        a.pace ||
        m.halt ||
        g.back ||
        m.braceUntil === until ||
        hypot(x - a.x, z - a.z) > 7.5 ||
        blastShield(a, x, z, field)
      )
        continue;
      m.braceAt = op.time + 0.04 + roll(m.id + op.time) * 0.18;
      m.braceUntil = until;
      m.pinUntil = max(m.pinUntil ?? 0, until);
      m.aim = null;
      m.watch = { at: op.time, from: a.dir, dir: atan2(a.z - z, x - a.x) };
    }
  }
}

function detonate(op, bomb, at, field) {
  const [x, , z] = bomb.to;
  for (const g of op.forces) {
    if (!g.members || !g.strength || !g.to || (g.back && !g.boarding)) continue;
    if (distance(sectors[g.to].at, [x, z]) > 490) continue;
    for (let i = 0; i < g.seats; i++) {
      const a = locate(g, i, at);
      if (!a?.ready) continue;
      const d = hypot(a.x - x, a.z - z);
      if (d > 15) continue;
      const covered = blastShield(a, x, z, field);
      const m = g.members[i];
      const braced = m.braceUntil === at && a.kneel > 0.84;
      if (!covered && d < 6 && roll(a.id * 671 + floor(at * 103)) < 1 - d / 6) {
        const dir = atan2(a.z - z, a.x - x);
        down(op, g, i, a, [cos(dir), sin(dir)], true, at);
      } else {
        const halt = m.halt;
        react(m, at, a, x, z, covered ? 0.38 : braced ? 0.71 : 0.93, covered ? 1.6 : braced ? 3.8 : 4.6);
        m.halt = halt;
        m.pinUntil = at + 1;
        m.shaken = max(m.shaken || 0, at + (covered ? 3 : 8));
      }
    }
  }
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
  if (op.grenades.length) {
    incomingGrenade(op, key, left, field);
    incomingGrenade(op, key, right, field);
  }
  const { attack, counter } = assault(op, key, left, right);
  if (!counter && now % 7 === 0) reinforce(key, right, left, now, op.impacts);
  // On defence, fill the holes left by a withdrawing platoon.
  const order = op.orders[key];
  if (op.storm && order.stance === "hold" && order.lastWithdrawal && now % 7 === 0)
    reinforce(key, left, right, now, op.impacts);
  if (attack) throwGrenade(op, key, left, right, field);
  if (counter) throwGrenade(op, key, right, left, field);
  if (left.length) gunfire(op, left, adjacent("red", right), key, field, attack);
  if (right.length) gunfire(op, right, adjacent("blue", left), key, field, counter);
  const [x, z] = sectors[key].at;
  function presence(troops) {
    let strength = 0;
    for (const { a, m, g, i } of troops) {
      if (g.role !== "line" || g.dead.includes(i) || m.injury) continue;
      const d = hypot(a.x - x, a.z - z);
      if (d >= 160) continue;
      strength += (m.shaken > now ? 0.12 : m.halt ? 0.32 : 1) * (a.pace ? 0.52 : 1) * min(1, (160 - d) / 94);
    }
    return strength;
  }
  // Shelling can turn control, but a pair must enter a defended trench to take it.
  function guards(holders, challengers, side) {
    if (!op.storm || key !== "F2") return false;
    const inside = ({ a, g, m }) => !m.injury && !g.back && g.role === "line" && onTrenchFloor(a.x, a.z, side);
    return holders.some((t) => t.a.settled && inside(t)) && challengers.filter(inside).length < 2;
  }
  return {
    blue: presence(left),
    red: presence(right),
    holdsWest: guards(right, left, -1),
    holdsEast: guards(left, right, 1),
  };
}

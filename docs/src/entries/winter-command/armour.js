import { convoyPoint, cellAt, sectors } from "./routes.js";
import { obstruction, smokeBetween, eye } from "./sight.js";
import { locate } from "./positions.js";
import { groundFor } from "./navigation.js";

const { hypot, abs, cos, sin, atan2, min, max } = Math;
const turn = (a) => atan2(sin(a), cos(a));
const identifier = (g, i) => 1024 + (g.side === "red" ? 256 : 0) + 4 * g.id + i;
export function mountAngle(mount, fraction) {
  return mount ? mount.old + (mount.aim - mount.old) * min(1, fraction / 0.48) : 0;
}
export function hullPitch(p, height) {
  const c = cos(p.yaw),
    s = sin(p.yaw);
  return atan2(height(p.x + 2 * c, p.z - 2 * s) - height(p.x - 2 * c, p.z + 2 * s), 4);
}
// The barrel and the first visible tracer use the same local transform.
export function barrel(p, yaw, height, muzzleHeight = 2.56) {
  const a = hullPitch(p, height),
    x = 0.34 + 2.87 * cos(yaw),
    z = -2.87 * sin(yaw);
  const u = x * cos(a) - muzzleHeight * sin(a);
  return [
    p.x + cos(p.yaw) * u + sin(p.yaw) * z,
    height(p.x, p.z) + x * sin(a) + muzzleHeight * cos(a),
    p.z - sin(p.yaw) * u + cos(p.yaw) * z,
  ];
}
function unobstructed(a, b, field) {
  return !smokeBetween(a, b, field) && !obstruction(a, b, field, 0.54);
}
function pick(origin, enemies, field, range, priority = false) {
  let nearest = range,
    best;
  for (const v of enemies) {
    const d = hypot(origin[0] - v.p.x, origin[2] - v.p.z);
    const weight = priority && v.g.role === "tank" ? 0.52 : 1;
    if (d < 9 || d >= range || d * weight >= nearest || v.g.driveDamage[v.i]?.disabled) continue;
    if (unobstructed(origin, v.top, field)) {
      nearest = d * weight;
      best = v;
    }
  }
  return best;
}
// An intact turret can pin a visible team after the last hostile gun falls.
function footTarget(op, g, top, field) {
  for (const enemy of op[g.side === "red" ? "blue" : "red"]) {
    if (!enemy.to || !enemy.members || !enemy.strength || enemy.back) continue;
    const [x, z] = sectors[enemy.to].at;
    if (hypot(x - top[0], z - top[2]) > 420) continue;
    for (let i = 0; i < enemy.seats; i += 4) {
      const a = locate(enemy, (i + (op.time % 4)) % enemy.seats, op.time);
      if (!a?.ready || hypot(top[0] - a.x, top[2] - a.z) > 230) continue;
      if (unobstructed(top, eye(a, field), field)) return { p: a, g: enemy, foot: true };
    }
  }
}
function fire(op, field, g, id, from, target, at, rocket) {
  const { g: foe, i } = target;
  const live = op.stage > 0 && op.time >= 345;
  const lead = live && !target.foot ? hypot(from[0] - target.p.x, from[2] - target.p.z) / (rocket ? 170 : 590) : 0;
  const p = target.foot ? target.p : convoyPoint(foe, at + lead - op.time, i);
  const to = target.foot ? eye(p, field) : [p.x, field.height(p.x, p.z) + 2.32, p.z];
  if (!unobstructed(from, to, field)) return;
  const flight = hypot(...from.map((x, i) => to[i] - x)) / (rocket ? 170 : 590);
  const shot = {
    from,
    to,
    flight,
    id,
    at,
    side: g.side,
    vehicle: true,
    cannon: g.role === "tank",
    rocket,
    target: target.foot ? p.id : identifier(foe, i),
    key: cellAt([p.x, p.z]),
    hit: false,
  };
  op.fire.push(shot);
  if (target.foot) {
    const seed = op.stage ? id * 73 + Math.floor(at * 100) : id + op.time;
    shot.he = live && shot.cannon;
    const aim = live && sin(seed * 19.17) > (shot.he ? 0.68 : 0.987);
    if (live && !aim) {
      const spread = shot.he ? 2.4 : 1.35;
      to[0] += spread * cos(seed);
      to[2] += spread * sin(seed);
      to[1] = field.height(to[0], to[2]) + 0.12;
    }
    op.pending.push({ at: at + flight, impact: shot, seed, aim });
  } else op.pending.push({ at: at + flight, armour: shot, group: foe.id, car: i });
  return true;
}
// Game damage bands: frontal plate, exposed flank and rear engine.
export function penetration(p, heavy, e) {
  const dx = e.from[0] - p.x, dz = e.from[2] - p.z;
  const aspect = (dx * cos(p.yaw) - dz * sin(p.yaw)) / max(1, hypot(dx, dz));
  if (e.cannon) return heavy ? (aspect > 0.6 ? 5 : 8) : 9;
  if (e.rocket) return heavy ? (aspect > 0.6 ? 4 : 8) : 7;
  if (heavy && aspect > -0.3) return 0;
  return sin(e.at * 71 + e.id * 11 + e.target * 67) > (heavy ? 0.91 : 0.76) ? 1 : 0;
}
export function hitArmour(op, { at, armour: e, group, car }, down) {
  const g = op[e.side === "blue" ? "red" : "blue"][group];
  if (!g?.to || g.lostCars.includes(car) || car * 8 >= g.seats) return;
  const p = convoyPoint(g, at - op.time, car);
  const dx = p.x - e.to[0],
    dz = p.z - e.to[2];
  if (abs(dx * cos(p.yaw) - dz * sin(p.yaw)) > 3.25 || abs(dx * sin(p.yaw) + dz * cos(p.yaw)) > 1.5) return;
  e.hit = true;
  if (op.stage && at >= 345) {
    const amount = penetration(p, g.role === "tank", e);
    if (!amount) return;
    e.breach = damageHull(op, g, car, at, e.key, amount);
    if (g.driveDamage[car].hits >= 14) {
      const field = groundFor(op.impacts);
      wreckHull(op, g, car, p, at, field, e.from[0], e.from[2]);
      // Passengers still inside share the vehicle's fate, dismounts fight on.
      for (let i = car * 8; i < min(g.seats, car * 8 + 8); i++)
        if (!locate(g, i, at)) down(op, g, i, null, null, true, at);
      e.breach = true;
    }
    return;
  }
  // Original skirmish damage table.
  if (!e.cannon && !e.rocket && sin(e.at * 71 + e.id * 11 + e.target * 67) < 0.7) return;
  e.breach = damageHull(op, g, car, at, e.key, e.cannon ? 8 : e.rocket ? 5 : 1);
}

// Penetrations and blast fragments accumulate on the same hull.
function damageHull(op, g, car, at, key, amount) {
  const state = ((g.driveDamage ??= {})[car] ??= {});
  state.hits = (state.hits || 0) + amount;
  state.at = at;
  if (state.hits >= 5) {
    state.engine = true;
    g.maxSpeed = min(g.maxSpeed ?? 10, 6);
  }
  if (state.hits >= 10 && !state.disabled) {
    state.disabled = true;
    state.burnAt = at;
    // A turret may have scheduled a burst for later in this tick.
    const id = identifier(g, car);
    const cancelled = new Set(op.fire.filter((e) => e.vehicle && !e.rocket && e.id === id && e.at > at));
    if (cancelled.size) {
      op.fire = op.fire.filter((e) => !cancelled.has(e));
      op.pending = op.pending.filter((j) => !cancelled.has(j.armour ?? j.impact));
    }

    op.event("disabled", key);
    return true;
  }
  return false;
}

export function blastHull(op, g, car, at, key, { x, z }, power, field) {
  if (g.lostCars?.includes(car)) return;
  const p = convoyPoint(g, at - op.time, car);
  const c = cos(p.yaw),
    s = sin(p.yaw);
  const u = (x - p.x) * c - (z - p.z) * s;
  const v = (x - p.x) * s + (z - p.z) * c;
  const range = hypot(max(0, abs(u) - 3.25), max(0, abs(v) - 1.5)) / power;
  if (range >= 14) return;
  const amount = range < 3.45 ? 14 : range < 6.6 ? 7 : range < 10 ? 4 : 2;
  damageHull(op, g, car, at, key, amount);
  const state = g.driveDamage[car];
  if (range < 10) state.wheels = true;
  if (range < 5 && u < 0) state.ramp = true;
  if (state.wheels) g.maxSpeed = min(g.maxSpeed ?? 10, state.engine ? 5.5 : 7.5);
  if (state.hits < 14) return state.disabled ? "disabled" : "damaged";
  return wreckHull(op, g, car, p, at, field, x, z);
}
function wreckHull(op, g, car, p, at, field, x, z) {
  (g.lostCars ??= []).push(car);
  if (op.stage && g.members && field.parked?.has(g)) {
    field.leave(g);
    field.park(g);
  }
  const wreck = {
    ...p,
    role: g.role,
    at,
    side: g.side,
    group: g.id,
    serial: g.id * 4 + car,
    kick: atan2(p.z - z, p.x - x) + 0.32,
    bearing: mountAngle(g.mounts?.[car], at - op.time),
  };
  op.wrecks.push(wreck);
  field.wreck(wreck);
  return "wreck";
}
function launcher(op, field, g, enemies) {
  if (!g.members?.length || g.back || op.time < (g.nextRocket ?? 0) || !enemies.length) return;
  const live = op.stage > 0 && op.time >= 345;
  for (let i = 0; i < g.seats; i += 8) {
    const m = g.members[i];
    if (op.stage && (m.atRounds === 0 || m.pinUntil > op.time || m.tending === op.time)) continue;
    if (m.injury || m.halt || (m.aim && op.time < m.aim.at + 1) || g.dead.includes(i)) continue;
    const a = locate(g, i, op.time);
    if (!a?.ready || (!a.settled && (!live || a.pace || a.ramp))) continue;
    const from = eye(a, field);
    const enemy = pick(from, enemies, field, live ? 270 : 245, live);
    if (!enemy) continue;
    const dir = atan2(a.z - enemy.p.z, enemy.p.x - a.x);
    m.watch = { at: op.time, dir, from: a.dir };
    if (cos(dir - a.dir) < 0.5) continue;
    m.aim = { at: op.time, dir, from: a.dir, target: enemy.top };
    m.next = op.time + 4;
    m.launch = op.time;
    g.nextRocket = op.time + (live ? 9 : op.stage > 0 ? 16 : 32);
    op.pending.push({ at: op.time + 0.52, launch: true, side: g.side, unit: g.id, i, group: enemy.g.id, car: enemy.i });
    return;
  }
}
export function launch(op, job, field) {
  const g = op[job.side][job.unit],
    foe = op[job.side === "red" ? "blue" : "red"][job.group];
  if (!g?.to || !g.members) return;
  const a = locate(g, job.i, job.at);
  if (
    !a?.ready ||
    g.back ||
    g.members[job.i].halt ||
    !g.members[job.i].aim ||
    !foe.to ||
    foe.lostCars.includes(job.car)
  )
    return;
  const origin = eye(a, field);
  origin[0] += 0.78 * cos(a.dir);
  origin[2] -= 0.78 * sin(a.dir);
  const p = convoyPoint(foe, job.at - op.time, job.car);
  if (fire(op, field, g, a.id, origin, { g: foe, p, i: job.car }, job.at, true) && op.stage) {
    const m = g.members[job.i];
    m.atRounds = (m.atRounds ?? 2) - 1;
  }
}
export function armourFire(op) {
  const field = groundFor(op.impacts);
  const live = op.stage > 0 && op.time >= 345;
  const cars = { blue: [], red: [] };
  for (const g of op.forces) {
    if (!g.to || !g.strength || g.wait) continue;
    for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
      if (g.lostCars.includes(i)) continue;
      const p = convoyPoint(g, 0, i);
      cars[g.side].push({ g, i, p, top: [p.x, field.height(p.x, p.z) + 2.45, p.z] });
    }
  }
  for (const side of ["red", "blue"]) {
    const enemies = cars[side === "blue" ? "red" : "blue"];
    for (const { g, i, p, top } of cars[side]) {
      const mount = ((g.mounts ??= [])[i] ??= { aim: 0, next: 0 });
      mount.old = mount.aim;
      if (g.role === "truck" || g.role === "flak" || g.driveDamage[i]?.disabled || op.time < mount.next) continue;
      const tank = g.role === "tank";
      let target = pick(top, enemies, field, tank ? (live ? 580 : 460) : 330, live && tank);
      if (!target || (live && !tank && target.g.role === "tank")) {
        const foot = i === 0 || op.stage > 0 ? footTarget(op, g, top, field) : null;
        target = foot ?? target;
      }
      const delta = turn((target ? atan2(p.z - target.p.z, target.p.x - p.x) - p.yaw : 0) - mount.old);
      mount.aim += min(0.88, max(-0.88, delta));
      if (!target || abs(delta) > 0.88) continue;
      const id = identifier(g, i),
        at = op.time + 0.5 + 0.06 * (id % 6);
      const hull = convoyPoint(g, at - op.time, i);
      const aim = atan2(hull.z - target.p.z, target.p.x - hull.x) - hull.yaw;
      if (abs(turn(aim - mount.aim)) > 0.28) continue;
      mount.aim += turn(aim - mount.aim);
      const from = barrel(hull, mount.aim, field.height, g.role === "tank" ? 2.28 : 2.56);
      fire(op, field, g, id, from, target, at, false);
      // Campaign autocannons (BTR 30mm) fire rapid 2-3 round bursts for high-intensity mechanized combat.
      if (op.stage > 0 && g.role !== "tank") {
        fire(op, field, g, id, from, target, at + 0.14, false);
        if ((id + op.time) % 2 === 0) fire(op, field, g, id, from, target, at + 0.28, false);
      }
      mount.next = op.time + (live && tank ? 6 : op.stage > 0 ? 2 + ((id + op.time) % 2) : 4 + ((id + op.time) % 3));
    }
    for (const g of op[side])
      if (g.to && g.strength && (op.time + g.id) % (live ? 2 : op.stage > 0 ? 3 : 5) === 0) launcher(op, field, g, enemies);
  }
}

// A neutral or disputed cell can still contain an active roadblock.
export function roadContact(op, g) {
  const p = convoyPoint(g, 1);
  const field = groundFor(op.impacts);
  const origin = [p.x, field.height(p.x, p.z) + 2.48, p.z];
  for (const other of op[g.side === "blue" ? "red" : "blue"]) {
    if (!other.to || !other.strength || other.wait || (other.back && !other.boarding)) continue;
    function ahead(x, z, d, h) {
      const u = x - p.x,
        v = z - p.z;
      return (
        hypot(u, v) < d &&
        u * cos(p.yaw) - v * sin(p.yaw) > 2 &&
        unobstructed(origin, [x, field.height(x, z) + h, z], field)
      );
    }
    for (let i = 0; i < Math.ceil(other.seats / 8); i++) {
      if (other.lostCars.includes(i)) continue;
      const b = convoyPoint(other, 1, i);
      if (ahead(b.x, b.z, 138, 2.4)) return cellAt([(p.x + b.x) / 2, (p.z + b.z) / 2]);
    }
    if (!other.members) continue;
    const [x, z] = sectors[other.to].at;
    if (hypot(p.x - x, p.z - z) > 330) continue;
    for (let i = 0; i < other.seats; i += 2) {
      const a = locate(other, i, op.time);
      if (a?.ready && ahead(a.x, a.z, 64, 1.42)) return cellAt([a.x, a.z]);
    }
  }
  return null;
}

import { defendAirspace, transmitter } from "./air-defence.js";
import { crossing } from "./crossroads.js";
import { sectors, convoyPoint, distance, front, routes, speed, duration } from "./routes.js";
import { stock } from "./battery.js";
import { locate } from "./positions.js";
import { worldGeometry } from "./landscape.js";
import { exitFlight } from "./storm.js";
const { hypot, min, max } = Math;
export const vehicleOnly = (g) => g.role === "tank" || g.role === "truck" || g.role === "flak";
export const fieldOrders = ["screen", "dig", "jam"];
export function theatre() {
  return {
    actions: [],
    history: [],
    smoke: [],
    works: [],
    mines: [],
    burns: [],
    log: [],
    tracks: [],
    intercepts: [],
    airTracks: [],
    airWrecks: [],
    pendingWorks: [],
    next: { screen: 0, dig: 0, jam: 0 },
    cursor: 0,
    bridgeUntil: 0,

    snow: 0,
    light: 1,
    stats: {
      tows: 0,
      bailouts: 0,
      recovered: 0,
      wounded: 0,
      treated: 0,
      regroups: 0,
      crawls: 0,
      repairs: 0,
      intercepts: 0,
      deliveries: 0,
      mineHits: 0,
    },
  };
}

function post(op, key) {
  const available = op.blue.filter((g) => g.to === key && g.members && g.strength && !g.back && g.role === "line");
  for (const g of available)
    for (const [i, m] of g.members.entries()) {
      if (m.halt || m.injury) continue;
      const a = locate(g, i, op.time);
      if (a?.ready && a.settled) return a;
    }
}
export function canOrder(op, type, key) {
  const c = op.combined;
  if (!c || !op.running || !op.orders[key] || !fieldOrders.includes(type) || c.next[type] > op.time) return false;
  if (type === "dig") return op.orders[key].stance === "hold" && !!post(op, key) && op.time + 12 < duration;
  if (type === "jam" && op.stage) return !!transmitter(op, key);
  if (type === "jam") return op.blue.some((g) => g.to === key && g.strength && g.members && !g.back);
  return true;
}
export function fieldOrder(op, type, key) {
  if (!canOrder(op, type, key)) return false;
  const c = op.combined,
    at = op.time,
    [x, z] = sectors[key].at;
  if (type === "screen") {
    // The smoke drifts across the western edge of the approach.
    for (let i = -2; i <= 2; i++) c.smoke.push({ key, x: x - 18, z: z + i * 14, at, until: at + 32 });
  } else if (type === "dig") {
    c.pendingWorks.push({ key, at: at + 12 });
  } else c.jammer = { key, x, z, at, until: at + 42, source: transmitter(op, key)?.id };
  c.next[type] = at + { screen: 65, dig: 74, jam: 90 }[type];
  op.event(type, key);
  return true;
}
// Commit the reserve against the thinner flank after seeing the response
// to the probe. Never send a wave that cannot arrive in this battle.
export function campaignTarget(op, fallback) {
  const c = op.combined;
  const reachable = (k) => op.time + routes[k].red.length / speed + 45 < duration;
  const candidates = front.filter((k) => reachable(k) && op.status(k).line > 0);
  const score = (k) => {
    const s = op.status(k);
    return s.front + 0.6 * s.inbound - 1.6 * s.enemy + (s.owner === "blue" ? -12 : 0);
  };
  if (!c.operation || c.operation.stage === "reserve") {
    const primary = candidates.sort((a, b) => score(a) - score(b))[0] ?? fallback;
    const other = candidates.filter((k) => k !== primary && distance(sectors[primary].at, sectors[k].at) > 700);
    const probe =
      other[0] ??
      front
        .filter((k) => k !== primary && reachable(k) && distance(sectors[primary].at, sectors[k].at) > 500)
        .sort((a, b) => score(a) - score(b))[0] ??
      fallback;
    c.operation = { primary, probe, stage: "probe", initial: op.status(probe).line };
    return probe;
  }
  const plan = c.operation;
  if (plan.stage === "probe") {
    plan.stage = "attack";
    if (op.status(plan.probe).line < plan.initial && reachable(plan.probe)) plan.primary = plan.probe;
    return reachable(plan.primary) ? plan.primary : fallback;
  }
  plan.stage = "reserve";
  const weak = candidates
    .filter((k) => k !== plan.primary && distance(sectors[k].at, sectors[plan.primary].at) < 1350)
    .sort((a, b) => score(a) - score(b))[0];
  return weak ?? fallback;
}

function build(op, field, key) {
  const a = post(op, key);
  if (!a || op.orders[key].stance !== "hold") {
    op.event("worksLost", key);
    return;
  }
  const c = op.combined;
  const wall = { x: a.x - 1.6, z: a.z, w: 0.39, d: 2.2, c: 1, s: 0, key, at: op.time, type: "barricade" };
  wall.top = field.height(wall.x, wall.z) + 0.85;
  c.works.push(wall);
  field.invalidate([wall]);
  for (let i = -2; i <= 2; i++) c.mines.push({ x: a.x - 26, z: a.z + 6 * i, key, at: op.time });
  op.event("dug", key);
}

// Short, straight winch recovery. A crew must have a clear corridor, and
// cannot pull a vehicle through a building, another hull or its own squad.
export function winch(op, field, truck, g, i) {
  const anchor = convoyPoint(truck),
    p = convoyPoint(g, 0, i);
  const dx = anchor.x - p.x,
    dz = anchor.z - p.z,
    len = hypot(dx, dz);
  if (!g.drive?.frames[i] || len < 12 || len > 62 || op.combined.cable) return false;
  const u = dx / len,
    v = dz / len;
  for (let n = 4; n < len - 4; n += 0.6) if (field.blocked(p.x + u * n, p.z + v * n)) return false;
  for (const other of op.forces)
    if (other.to === g.to && other.members) {
      for (let j = 0; j < other.members.length; j++) {
        const a = locate(other, j, op.time);
        if (a && hypot(a.x - p.x - u * 2, a.z - p.z - v * 2) < 5) return false;
      }
    }
  const end = { ...p, x: p.x + u * 1.6, z: p.z + v * 1.6 };
  g.drive.frames[i] = [p, end];
  op.combined.cable = { id: g.id, i, truck: truck.id, at: op.time };
  op.combined.stats.tows++;
  return true;
}
function finishTow(op, field) {
  const c = op.combined,
    cable = c.cable;
  if (!cable || cable.at === op.time) return;
  const g = op.blue[cable.id];
  if (g.to && g.members && !g.back && g.drive?.frames[cable.i]) {
    g.drive.frames[cable.i] = [g.drive.frames[cable.i].at(-1)];
    field.leave(g);
    field.park(g);
  }
  c.cable = null;
}
function logistics(op, truck, field) {
  const c = op.combined,
    now = op.time;
  if (truck.driveDamage[0]?.disabled || truck.lostCars.length) return;
  if (!truck.delivered) {
    truck.delivered = true;
    op.ammo = min(stock - (op.shell?.points.length || 0), op.ammo + 6);
    c.stats.deliveries++;
    op.event("delivered", truck.to);
  }
  for (const g of op.blue) {
    if (g.to !== truck.to || g === truck || !g.members || g.back || !g.strength) continue;
    g.morale = min(1, (g.morale ?? 1) + 0.01);
    if ((now - truck.arrived) % 16 !== 0) continue;
    for (const [i, d] of Object.entries(g.driveDamage)) {
      if (!d.hits || g.lostCars.includes(+i) || now - d.at < 8) continue;
      if (d.disabled) winch(op, field, truck, g, +i);
      d.hits = max(0, d.hits - 4);
      if (d.hits < 10) d.disabled = false;
      if (d.hits < 5) d.engine = false;
      if (!d.hits) d.wheels = d.ramp = false;
      g.maxSpeed = Object.values(g.driveDamage).some((v) => v.engine || v.wheels) ? 6 : null;
      c.stats.repairs++;
      op.event("repaired", g.to);
      return;
    }
  }
}

function airDefence(op) {
  const c = op.combined,
    now = op.time;
  c.intercepts = c.intercepts.filter((b) => now - b.at < 4);
  if (op.stage) return defendAirspace(op);
  const jobs = [op.incoming, ...op.storm.strikes, op.fpv, op.heli, op.scout].filter(
    (j) => j && ["air", "heli", "fpv", "scout"].includes(j.kind),
  );
  for (const j of jobs) {
    if (j.at - now !== 3 || j.screened) continue;
    const enemy = !!j.red || j === op.incoming;
    const jam = enemy && c.jammer?.until > now && j.key === c.jammer.key;
    // A deployed support platoon or a surviving enemy battery protects its own sector.
    const battery = enemy
      ? op.blue.find(
          (g) => g.role === "support" && g.to === j.key && g.members && !g.back && g.strength && !(g.aaReady > now),
        )
      : op.storm.sites.find((s) => s.key === j.key && s.destroyed == null && !(s.aaReady > now));
    if (!jam && !battery) continue;
    const p = battery ? (enemy ? convoyPoint(battery) : battery) : c.jammer;
    j.screened = true;
    if (battery) battery.aaReady = now + 37;
    c.intercepts.push({ at: now, x: p.x, z: p.z, tx: j.x, tz: j.z, side: enemy ? "blue" : "red", key: j.key });
    c.stats.intercepts++;
    if (j.kind === "heli" || j.kind === "air" || j.kind === "scout") {
      exitFlight(op, j, now);
    }
    for (const name of ["incoming", "fpv", "heli", "scout"]) if (op[name] === j) op[name] = null;
    op.storm.strikes = op.storm.strikes.filter((x) => x !== j);
    op.event(enemy ? "intercepted" : "denied", j.key);
  }
}

function battlefield(op, field, blast) {
  const c = op.combined,
    now = op.time;
  for (; c.cursor < op.impacts.length; c.cursor++) {
    const e = op.impacts[c.cursor];
    for (const p of e.points) {
      if (hypot(p.x - crossing.x, p.z - crossing.z) < 10) {
        c.bridgeUntil = now + 36;
        op.event("bridge", "G5");
      }
      for (const wall of c.works)
        if (!wall.broken && hypot(wall.x - p.x, wall.z - p.z) < 7) {
          wall.broken = true;
          field.invalidate([wall]);
        }
      for (const mine of c.mines) if (!mine.spent && hypot(mine.x - p.x, mine.z - p.z) < 8) mine.spent = true;
      for (const [x, z, w, d, h] of worldGeometry().lots) {
        if (
          !field.damage.broken.has(h) ||
          hypot(p.x - x, p.z - z) > hypot(w, d) * 0.5 + 3 ||
          c.burns.some((b) => b.x === x && b.z === z)
        )
          continue;
        c.burns.push({ x, z, w, d, yaw: h.yaw, at: e.time, key: e.key, until: e.time + 84 });
      }
    }
  }
  // Heat can ignite one downwind neighbour. The resulting collapse uses
  // the same terrain and collision update as a direct hit.
  for (const b of c.burns) {
    if (b.spread || now - b.at < 19) continue;
    b.spread = true;
    const lot = worldGeometry().lots.find(
      ([x, z]) => x > b.x && hypot(x - b.x, z - b.z) < 24 && !c.burns.some((q) => q.x === x && q.z === z),
    );
    if (lot) blast(op, b.key, { x: lot[0], z: lot[1] }, 0.71, "fire");
  }
  for (const g of op.forces) {
    if (!g.to || g.back || g.wait || !g.strength) continue;
    if (g.members) {
      if (g.role === "truck") logistics(op, g, field);
      if (g.side === "red")
        for (const mine of c.mines) {
          if (mine.spent || mine.key !== g.to) continue;
          for (const [i, m] of g.members.entries()) {
            const a = locate(g, i, now);
            if (!a?.ready || hypot(mine.x - a.x, mine.z - a.z) > 3.4) continue;
            if (i % 4 === 0 && !m.halt) {
              mine.spent = true;
              break;
            }
            mine.spent = true;
            c.stats.mineHits++;
            blast(op, mine.key, { x: mine.x, z: mine.z }, 0.39, "mine");
            break;
          }
        }
      continue;
    }
    for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
      if (g.lostCars.includes(i)) continue;
      const p = convoyPoint(g, 0, i);
      if (now % 2 === 0 && p.travel > 0) c.tracks.push([p.x, p.z, p.yaw, now, g.side, g.id, i]);
      if (g.side === "red")
        for (const mine of c.mines)
          if (!mine.spent && hypot(mine.x - p.x, mine.z - p.z) < 5.4) {
            mine.spent = true;
            c.stats.mineHits++;
            blast(op, mine.key, { x: mine.x, z: mine.z }, 0.74, "mine");
          }
    }
  }
  if (c.tracks.length > 4800) c.tracks.splice(0, 480);
}
export function fieldTick(op, field, blast) {
  const c = op.combined,
    now = op.time;
  field.combined = c;
  finishTow(op, field);
  c.snow = max(0, min(1, (now - 422) / 58, (603 - now) / 65));
  c.light = 1 - 0.72 * min(1, max(0, (now - 625) / 230));
  c.smoke = c.smoke.filter((p) => p.until > now);
  c.pendingWorks = c.pendingWorks.filter((p) => {
    if (p.at > now) return true;
    build(op, field, p.key);
    return false;
  });
  airDefence(op);
  battlefield(op, field, blast);
}

export function recordTick(op) {
  const c = op.combined;
  if (op.time % 5 === 0) c.history.push({ t: op.time, held: op.owned, advanced: op.advanced, losses: op.falls.length });
  for (const event of op.events)
    if (
      event.time === op.time &&
      [
        "bridge",
        "bailout",
        "blue",
        "lostSector",
        "withdraw",
        "regroup",
        "delivered",
        "dug",
        "repaired",
        "intercepted",
        "denied",
        "disrupted",
        "shotDown",
        "airLoss",
      ].includes(event.type)
    ) {
      c.log.push({ ...event });
    }
}

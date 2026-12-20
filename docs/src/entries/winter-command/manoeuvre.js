import { convoyPoint, sectors } from "./routes.js";
import { hullOverlap, parkHere } from "./traffic.js";
import { pathTime, positionAt } from "./positions.js";

const { abs, sin, cos, atan2, hypot, min, max } = Math;

// Keep the interpolated combat leg separate from the convoy's route progress.
export function settleArmour(op, field) {
  for (const g of op.forces) {
    if (!g.bounding) continue;
    g.bounding = false;
    if (!g.to || g.back || !g.members) continue;
    parkHere(g);
    field.leave(g);
    field.park(g);
  }
}

function clear(p, q, field, people, hulls, car, sign) {
  const c = cos(q.yaw),
    s = sin(q.yaw);
  for (const other of hulls) {
    if (other === car || abs(q.x - other.end.x) > 11 || abs(q.z - other.end.z) > 11) continue;
    for (const v of [other.start, other.end]) if (hullOverlap(q, v) > min(0, hullOverlap(p, v))) return false;
  }
  for (const a of people) {
    if (abs(q.x - a.x) > 6 || abs(q.z - a.z) > 6) continue;
    const dx = a.x - q.x,
      dz = a.z - q.z;
    if (abs(dx * c - dz * s) < 4.1 && abs(dx * s + dz * c) < 2.25) return false;
  }
  // Sample the swept leading edge, including the two corners.
  const h = field.height(p.x, p.z);
  for (const w of [-1.46, -0.7, 0, 0.7, 1.46]) {
    const x = q.x + sign * c * 3.98 + w * s,
      z = q.z - sign * s * 3.98 + w * c;
    if (field.blocked(x, z) || abs(field.height(x, z) - h) > 1.35) return false;
  }
  return true;
}

function bound(op, field, people, hulls, car) {
  const { g, i, start: p } = car;
  const tank = g.role === "tank",
    now = op.time;
  if (!g.members || g.back || !g.drive?.frames[i] || (!tank && g.role !== "line" && g.role !== "support")) return;
  const damage = g.driveDamage[i];
  if (damage?.disabled || now - g.arrived < (tank ? 2 : 14 + i * 2)) return;
  if (!tank && !g.bounds?.[i]) {
    for (let k = i * 8; k < min(g.members.length, i * 8 + 8); k++)
      if (!g.dead.includes(k) && pathTime(g, g.members[k], now) < 1.45) return;
  }
  const b = ((g.bounds ??= [])[i] ??= { x: p.x, z: p.z, speed: 0, at: now });
  if (now < b.wait) return;
  const [x, z] = sectors[g.to].at;
  const heading = atan2(b.z - z, x - b.x);
  const c = cos(heading),
    s = sin(heading);
  const advance = (p.x - b.x) * c - (p.z - b.z) * s;
  const lateral = (p.x - b.x) * s + (p.z - b.z) * c;
  const push = g.side === "red" ? op.orders[g.to].owner !== "red" : op.orders[g.to].stance === "push";
  // A tank leads. Carriers bound by sections with the next gun covering.
  const limit = tank ? (push ? 128 : 92) : g.role === "support" ? 24 : push ? 62 : 34;
  const goal = min(limit, max(0, hypot(x - b.x, z - b.z) - (tank ? 55 : 69) - 5 * i));
  const retreat = damage && now - damage.at < 7;
  const error = (retreat ? -9 : goal) - advance;
  const covering = !tank && (Math.floor(now / 9) + g.id + i) % 3 === 0;
  const signed = retreat ? -1 : 1;
  if (signed * error < 1 || (!retreat && covering)) {
    b.speed = 0;
    return;
  }
  const lane = (tank ? 14 : 6) * ((g.id + i) % 2 ? -1 : 1);
  const course = heading - signed * atan2(lane - lateral, 26);
  const diff = atan2(sin(course - p.yaw), cos(course - p.yaw));
  if (abs(diff) > 1.45) return;
  const speed = min(abs(error), damage?.engine ? 1.1 : retreat ? 2 : tank ? 3.6 : 2.6, b.speed + 1.2);
  for (const turn of [max(-0.18, min(0.18, diff)), 0, 0.19, -0.19]) {
    const path = [p];
    for (let j = 1; j <= 4; j++) {
      const prev = path.at(-1),
        yaw = p.yaw + (turn * j) / 4,
        d = (signed * speed) / 4;
      const q = { x: prev.x + cos(yaw) * d, z: prev.z - sin(yaw) * d, yaw, travel: prev.travel + d };
      if (!clear(p, q, field, people, hulls, car, signed)) break;
      path.push(q);
    }
    if (path.length !== 5) continue;
    car.end = path.at(-1);
    g.drive.frames[i] = path;
    g.bounding = true;
    b.speed = speed;
    if (now % 2 === 0) op.combined.tracks.push([p.x, p.z, p.yaw, now, g.side, g.id, i]);
    return;
  }
  b.speed = 0;
  b.wait = now + 3;
}

export function manoeuvre(op, field) {
  const hulls = [],
    people = [];
  for (const g of op.forces) {
    if (!g.to || !g.strength || g.wait) continue;
    for (let i = 0; i < Math.ceil(g.seats / 8); i++)
      if (!g.lostCars.includes(i)) hulls.push({ g, i, start: convoyPoint(g, 0, i), end: convoyPoint(g, 1, i) });
    for (let j = 0; j < (g.members?.length ?? 0); j++) {
      const a = positionAt(g, j, op.time);
      if (a) people.push(a);
    }
  }
  for (const car of hulls) bound(op, field, people, hulls, car);
}

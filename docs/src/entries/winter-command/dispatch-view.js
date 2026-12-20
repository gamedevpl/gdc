import { sectors, convoyPoint } from "./routes.js";
import { locate } from "./positions.js";
import { intel } from "./intelligence.js";
import { liftAt } from "./assault.js";

// Reports describe observed action. An unspotted column is never a camera target.
export function spottedColumn(op, drone, key) {
  return spottedColumns(op, drone, key)[0];
}
export function spottedColumns(op, drone, key) {
  const spotted = [];
  const [x, z] = sectors[key].at;
  for (const [id, r] of drone?.reports ?? []) {
    if (r.landed || !drone.live?.has(id) || op.red[id]?.back || r.key !== key) continue;
    if (Math.hypot(r.x - x, r.z - z) < 280) spotted.push(r);
  }
  return spotted;
}
export function report(op, key, drone) {
  const s = op.status(key),
    a = s.activity;
  const wait = s.stance === "push" ? liftAt(op, key) - op.time : 0;
  if (s.lastWithdrawal && op.time - s.lastWithdrawal.time < 12 && !s.front) return { stage: "retreat" };
  if (!s.front) return s.eta ? { stage: "travel", n: s.eta } : s.departing ? { stage: "retreat" } : null;
  if (!s.line && s.support) return { stage: "needInfantry" };
  if (wait > 0) return { stage: "waiting", n: wait };
  if (!s.present || !a || a.at !== op.time || !a.ready) return { stage: "deploy" };
  const contact = !drone?.sight || intel(drone, key).current;
  if (contact && a.counter) return { stage: "counter" };
  if (a.pinned >= Math.max(3, (a.ready - a.pinned) * 0.7)) return { stage: "pinned", n: a.pinned };
  const columns = spottedColumns(op, drone, key);
  if (columns.length) return columns.length > 1 ? { stage: "column", n: columns.length } : { stage: "column" };
  if (!contact) return { stage: s.owner === "blue" ? "secured" : s.stance === "push" ? "advance" : "hold" };
  if (!s.enemy) return { stage: s.owner === "blue" ? "secured" : "secure" };
  const suppressed = drone?.sight ? Math.min(a.suppressed, intel(drone, key).count) : a.suppressed;
  if (s.stance === "push") {
    if (suppressed >= 3) return { stage: "rush", n: suppressed };
    if (a.inside) return { stage: "breach", n: a.inside };
    return { stage: a.moving ? "advance" : "cover", n: a.moving };
  }
  if (suppressed >= 3) return { stage: "opening" };
  return { stage: "hold" };
}

export function focus(op, drone, key, detail) {
  const center = sectors[key].at;
  const target = [op.incoming, op.fpv, op.heli, op.rockets, op.shell, op.air, ...(op.storm?.strikes ?? [])].find(
    (j) => j?.key === key,
  );
  if (target)
    return drone.fly(
      [target.x, target.z],
      detail ? (target.kind === "heli" ? 132 : target.kind === "rockets" ? 108 : target.kind === "fpv" ? 32 : 48) : 146,
    );
  const columns = spottedColumns(op, drone, key),
    column = columns[0];
  if (detail && columns.length > 1) {
    const last = columns.at(-1),
      span = Math.hypot(column.x - last.x, column.z - last.z);
    return drone.fly([0.5 * (column.x + last.x), 0.5 * (column.z + last.z)], Math.max(74, span * 1.35));
  }
  if (detail && column) return drone.fly([column.x, column.z], 74);
  const local = op.blue.filter((g) => g.to === key && g.strength && !g.back);
  const inbound = local.find((g) => !g.members);
  if (inbound && !local.some((g) => g.members)) {
    const p = convoyPoint(inbound);
    return drone.fly([p.x, p.z], detail ? 25 : 94, inbound);
  }
  if (!detail) return drone.fly(center, 185);
  const t = op.time + op.fraction;
  const hit = op.impacts.findLast((e) => e.key === key && t - e.time < 6);
  if (hit) {
    const p = hit.points[0];
    return drone.fly([p.x, p.z], 39);
  }
  const troops = (groups) =>
    groups.flatMap((g) => g.members?.map((_, i) => locate(g, i, t)).filter((a) => a?.ready) ?? []);
  const ours = troops(local);
  const foes = [...(drone.reports ?? [])].filter(([id, r]) => r.key === key && drone.live.has(id)).map(([, r]) => r);
  let spot = ours[0] ?? foes[0],
    best = Infinity;
  for (const a of ours)
    for (const b of foes) {
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      const cost = d - (a.pace ? 5 : 0) - (a.sight ? 8 : 0);
      if (cost < best) {
        best = cost;
        const u = Math.min(0.5, 8 / d);
        spot = { x: a.x + u * (b.x - a.x), z: a.z + u * (b.z - a.z) };
      }
    }
  drone.fly(spot ? [spot.x, spot.z] : center, spot ? 30 : 82);
}

import { roadPoint, convoyPoint, Road, distance, perimeter, sectors } from "./routes.js";
import { locate } from "./positions.js";
import { groundFor } from "./navigation.js";
const { abs, min, max, cos, sin, hypot } = Math;
const clamp = (v, d) => min(d, max(-d, v));
const cuts = 5;
const id = (g, i) => g.id * 4 + i + (g.side === "red" ? 256 : 0);
export function releaseRoad(g, fraction = 0) {
  if (!g.to) return;
  g.departing = Array.from({ length: Math.ceil(g.seats / 8) }, (_, i) => convoyPoint(g, fraction, i));
}
// Use the same sampled transforms for ramp placement, cover and rendering.
export function traffic(op) {
  const field = groundFor(op.impacts);
  field.refresh();
  const moving = [],
    fixed = op.wrecks.slice();
  const walkers = [];
  for (const g of op.forces) {
    if (!g.to || !g.strength) continue;
    const old = g.drive;
    if (g.members && (!g.back || g.boarding)) {
      walkers.push(g);
      for (let i = 0; i < Math.ceil(g.seats / 8); i++) if (!g.lostCars?.includes(i)) fixed.push(convoyPoint(g, 0, i));
      continue;
    }
    const frames = [];
    for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
      if (g.lostCars?.includes(i)) continue;
      const start = g.departing?.[i] ?? old?.frames[i]?.at(-1) ?? roadPoint(g, 0, i);
      const path = (frames[i] = [start]);
      const k = id(g, i);
      const end = roadPoint(g, 1, i);
      moving.push({ g, k, i, path, start, end, p: start });
    }
    g.drive = { at: g.position, to: g.to, frames };
    g.departing = null;
  }
  if (!moving.length) return;
  const feet = [];
  for (const g of walkers) {
    if (!moving.some((v) => distance(sectors[g.to].at, [v.p.x, v.p.z]) < 450)) continue;
    for (let i = 0; i < g.seats; i++) {
      const a = locate(g, i, op.time);
      if (a && moving.some((v) => hypot(v.p.x - a.x, v.p.z - a.z) < 22)) feet.push(a);
    }
  }
  for (let j = 1; j <= cuts; j++) {
    for (const v of moving) {
      const { g, i, k, path, p } = v;
      if (g.wait) {
        path.push(p);
        continue;
      }
      const q = roadPoint(g, j / cuts, i);
      const dx = q.x - p.x,
        dz = q.z - p.z,
        dist = hypot(dx, dz);
      const yaw = p.yaw + clamp(Math.atan2(sin(q.yaw - p.yaw), cos(q.yaw - p.yaw)), 0.38);
      const c = cos(yaw),
        s = -sin(yaw);
      const limit = (g.driveDamage?.[i] ? 10 : 12) / cuts;
      const advance = min(limit, dist) / max(0.001, dist);
      let x = p.x + advance * dx,
        z = p.z + advance * dz;
      const clearances = [];
      const local = (u, w) => [c * (u - x) + s * (w - z), c * (w - z) - s * (u - x)];
      function avoid(u, w, length, radius, hard) {
        const [a, b] = local(u, w);
        const across = radius - abs(b),
          along = length - abs(a);
        if (across <= 0 || along <= 0) return;
        const side = b === 0 ? (k % 2 ? 1 : -1) : Math.sign(b);
        if (along < across && hard) {
          const brake = along * Math.sign(a);
          x -= c * brake;
          z -= s * brake;
        } else {
          const shift = side * min(across, hard ? 2 : 1.04);
          x += s * shift;
          z -= c * shift;
        }
      }
      // Look past the nose before steering around a trunk or a building.
      if (!g.wait) {
        const obstacles = new Set();
        for (const u of [-5, 5])
          for (const w of [-5, 5])
            for (const o of field.near(x + u, z + w)) {
              if (obstacles.has(o) || (o.type !== "tree" && !o.house) || field.damage.broken.has(o.house)) continue;
              if (abs(o.x - x) > o.w + o.d + 8 || abs(o.z - z) > o.w + o.d + 8) continue;
              obstacles.add(o);
              if (o.type === "tree") {
                if (field.impacts.some((hit) => hit.points.some((pt) => hypot(pt.x - o.x, pt.z - o.z) < o.radius)))
                  continue;
                clearances.push([o.x, o.z, 1.93, true]);
                if (local(o.x, o.z)[0] > 0) avoid(o.x, o.z, 6.8, 2.4, false);
              } else {
                const a = o.c * (x - o.x) + o.s * (z - o.z),
                  b = o.c * (z - o.z) - o.s * (x - o.x);
                const da = o.w + 3.75 - abs(a),
                  db = o.d + 3.75 - abs(b);
                if (da > 0 && db > 0) {
                  const m = da < db ? Math.sign(a) * da : 0,
                    n = da >= db ? Math.sign(b) * db : 0;
                  x += m * o.c - n * o.s;
                  z += m * o.s + n * o.c;
                }
              }
            }
      }
      for (const a of feet)
        if (hypot(a.x - x, a.z - z) < 10) {
          clearances.push([a.x, a.z, 2.1, true]);
          avoid(a.x, a.z, 6, 2.3, false);
        }
      for (const other of fixed)
        if (abs(other.x - x) < 12 && abs(other.z - z) < 12) {
          clearances.push([other.x, other.z, 6.35]);
          avoid(other.x, other.z, 9.7, 6.45, false);
        }
      for (const b of moving) {
        if (v === b || abs(b.p.x - x) > 9 || abs(b.p.z - z) > 9) continue;
        const parallel = abs(cos(yaw - b.p.yaw)) > 0.92;
        clearances.push([b.p.x, b.p.z, parallel ? 4.7 : 6.42]);
        if (!parallel) avoid(b.p.x, b.p.z, 8.5, 6.6, false);
        avoid(b.p.x, b.p.z, parallel ? 7 : 6.25, parallel ? 3.5 : 5.95, true);
      }
      const pace = min(1, limit / max(0.001, hypot(x - p.x, z - p.z)));
      v.p = { x: p.x + (x - p.x) * pace, z: p.z + (z - p.z) * pace, yaw };
      // Reserve a free arc even when following the leader would cut a bend.
      if (clearances.length) {
        const penalty = (u, w) => {
          let error = 0;
          for (const [a, b, r, trunk] of clearances) {
            const along = trunk ? clamp((a - u) * c + (b - w) * s, 2.45) : 0;
            const d = hypot(a - u - along * c, b - w - along * s);
            if (d < r) error += 1000 * (r - d) + 300;
          }
          return error;
        };
        if (penalty(v.p.x, v.p.z)) {
          let best = Infinity;
          for (let a = 0; a < 25; a++) {
            const u = p.x + (a === 24 ? 0 : limit * cos((a * Math.PI) / 12));
            const w = p.z + (a === 24 ? 0 : limit * sin((a * Math.PI) / 12));
            const cost =
              penalty(u, w) +
              hypot(x - u, z - w) +
              hypot(v.end.x - u, v.end.z - w) * 0.75 +
              (a === 24 && dist > 4 ? 7 : 0);
            if (cost < best) {
              best = cost;
              v.p = { x: u, z: w, yaw };
            }
          }
        }
      }
      path.push(v.p);
    }
  }
}
export function parkHere(g) {
  const frames = g.drive?.frames;
  if (frames) g.drive = { at: g.position, to: g.to, frames: frames.map((path) => [path.at(-1)]) };
}
export function approach(op, g, key, heading, i) {
  const [x, z] = sectors[key].at;
  const sign = heading === "leftFlank" ? 1 : -1;
  const start = convoyPoint(g);
  const field = groundFor(op.impacts);
  const threats = Object.keys(op.orders)
    .filter((k) => op.orders[k].owner === "red" && k !== key && k !== g.to)
    .map((k) => sectors[k].at);
  let best = Infinity,
    plan = [];
  for (const side of [1, -1])
    for (const width of [112, 184, 257]) {
      const offset = (width + 14 * i) * side;
      const via = [
        [x + offset, z - sign * 155],
        [x + offset * 0.67, z + sign * 64],
      ];
      const route = new Road([[start.x, start.z], ...via, [x, z]]);
      let score = route.length + (side < 0 ? 35 : 0);
      for (let d = 0; d < route.length; d += 14) {
        const p = route.at(d);
        if (threats.some((q) => distance(p, q) < perimeter + 14)) score += 170;
        const [a, b] = p;
        if (
          field.near(a, b).some((o) => (o.house || o.type === "tree") && hypot(o.x - a, o.z - b) < (o.house ? 13 : 5))
        )
          score += 35;
      }
      if (score < best) {
        best = score;
        plan = via;
      }
    }
  return plan;
}

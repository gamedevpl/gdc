import { redSoldier } from "./actor-id.js";
import { roadPoint, convoyPoint, Road, distance, perimeter, sectors } from "./routes.js";
import { locate } from "./positions.js";
import { groundFor } from "./navigation.js";
const { abs, min, max, cos, sin, hypot } = Math;
const clamp = (v, d) => min(d, max(-d, v));
const cuts = 5;
const angle = (a) => Math.atan2(sin(a), cos(a));

// Follow the lane with a fixed turning radius. A reversing order can
// point the waypoint straight behind the rear bumper for several ticks.
function steer(v, q, limit) {
  const { p } = v,
    dx = q.x - p.x,
    dz = q.z - p.z,
    dist = hypot(dx, dz);
  if (dist < 0.015) return p;
  // Aim down the next stretch instead of chasing a point under the hull.
  const forward = dx * cos(q.yaw) - dz * sin(q.yaw);
  const look = max(0, 7 - forward);
  if (forward < -0.15 && abs(angle(q.yaw - p.yaw)) < 1.28) return p;
  const bearing = Math.atan2(look * sin(q.yaw) - dz, dx + look * cos(q.yaw));
  let error = angle(bearing - p.yaw);
  if (abs(error) > 2.58) {
    // All vehicles take the same side of a hairpin on the same road.
    v.turn ||= -1;
    error = v.turn * abs(error);
  } else v.turn = 0;
  const arc = abs(error) > 0.26;
  const run = min(
    dist,
    arc ? 6.4 / cuts : limit,
    look > 0 && !arc ? max(0.1, forward + abs(dx * sin(q.yaw) + dz * cos(q.yaw)) * 0.09) : limit,
  );
  const delta = clamp(error, run / 6.2);
  const yaw = p.yaw + delta;
  const mid = p.yaw + delta * 0.5;
  if (arc || dist > limit + 0.01 || abs(angle(Math.atan2(-dz, dx) - p.yaw)) > 0.33)
    return { x: p.x + run * cos(mid), z: p.z - run * sin(mid), yaw };
  return { x: q.x, z: q.z, yaw: p.yaw + clamp(angle(q.yaw - p.yaw), run / 6.2) };
}
// Signed overlap along the separating axes of the two hulls.
export function hullOverlap(p, q) {
  const x = q.x - p.x,
    z = q.z - p.z;
  const a = abs(cos(p.yaw - q.yaw)),
    b = abs(sin(p.yaw - q.yaw));
  const along = 3.25 * (1 + a) + 1.5 * b,
    across = 1.5 * (1 + a) + 3.25 * b;
  const axis = (yaw) => min(along - abs(x * cos(yaw) - z * sin(yaw)), across - abs(x * sin(yaw) + z * cos(yaw)));
  return min(axis(p.yaw), axis(q.yaw));
}
function fallen(field, tree) {
  const pts = field.impactBins?.get(Math.floor(tree.x / 16) + Math.floor(tree.z / 16) * 65536);
  if (!pts) return false;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (abs(p.x - tree.x) < tree.radius && hypot(p.x - tree.x, p.z - tree.z) < tree.radius) return true;
  }
  return false;
}
// Choose a verge before the nose reaches a parked column.
function passingLane(q, fixed, field, detour) {
  const c = cos(q.yaw),
    s = sin(q.yaw);
  const blocks = [];
  let urgency = 0;
  function obstacle(p, width) {
    const dx = p.x - q.x,
      dz = p.z - q.z;
    if (abs(dx) > 40 || abs(dz) > 40) return;
    const ahead = dx * c - dz * s,
      side = dx * s + dz * c;
    if (ahead < -24 || ahead > 36 || abs(side) > 14) return;
    const weight = min(1, (ahead + 24) / 14, (36 - ahead) / 22);
    blocks.push({ side, width, weight });
    if (abs(side) < width) urgency = max(urgency, weight);
  }
  for (const p of fixed) obstacle(p, 5.6);
  if (!urgency && !detour) return;
  const seen = new Set();
  for (const d of [0, 14, 28])
    for (const w of [-7, 7]) {
      for (const o of field.near(q.x + d * c + w * s, q.z - d * s + w * c)) {
        if (o.type !== "tree" || seen.has(o)) continue;
        seen.add(o);
        if (!fallen(field, o)) obstacle(o, 2.4);
      }
    }
  if (!urgency) return;
  let offset = 0,
    best = Infinity;
  for (let n = 0; n <= 12; n++)
    for (const side of [-n, n]) {
      let cost = n;
      for (const b of blocks) cost += max(0, b.width - abs(b.side - side)) * b.weight * 9;
      if (cost < best) {
        best = cost;
        offset = side;
      }
    }
  const shift = offset * urgency * urgency * (3 - 2 * urgency);
  q.x += s * shift;
  q.z += c * shift;
}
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
      moving.push({ g, k, i, path, start, end, p: start, turn: 0, stop: start.stop });
    }
    g.drive = { at: g.position, to: g.to, frames };
    g.departing = null;
  }
  if (!moving.length) return;
  const feet = [];
  for (const g of walkers) {
    const [sx, sz] = sectors[g.to].at;
    if (!moving.some((v) => abs(sx - v.p.x) < 450 && abs(sz - v.p.z) < 450 && distance(sectors[g.to].at, [v.p.x, v.p.z]) < 450)) continue;
    for (let i = 0; i < g.seats; i++) {
      const a = locate(g, i, op.time);
      if (a && moving.some((v) => abs(v.p.x - a.x) < 22 && abs(v.p.z - a.z) < 22 && hypot(v.p.x - a.x, v.p.z - a.z) < 22))
        feet.push(a);
    }
  }
  for (const v of moving) {
    v.nearFixed = fixed.filter(
      (o) =>
        (abs(o.x - v.start.x) < 65 && abs(o.z - v.start.z) < 65) ||
        (abs(o.x - v.end.x) < 55 && abs(o.z - v.end.z) < 55),
    );
    v.nearFeet = feet.filter((a) => abs(a.x - v.start.x) < 36 && abs(a.z - v.start.z) < 36);
    v.nearMoving = moving.filter((b) => b !== v && abs(b.start.x - v.start.x) < 54 && abs(b.start.z - v.start.z) < 54);
  }
  for (let j = 1; j <= cuts; j++) {
    for (const v of moving) {
      const { g, i, k, path, p } = v;
      if (g.wait || g.bridgeHold) {
        path.push(p);
        continue;
      }
      const q = roadPoint(g, j / cuts, i);
      // Once alongside the unloading spot, brake rather than looping
      // around a blocked verge to reach an exact parking coordinate.
      if (
        !g.back &&
        g.route &&
        !v.stop &&
        g.route.length - g.position < 48 &&
        (q.x - p.x) * cos(p.yaw) - (q.z - p.z) * sin(p.yaw) < -1
      ) {
        const bay = roadPoint({ ...g, position: g.route.length }, 0, i);
        v.stop = hypot(bay.x - p.x, bay.z - p.z) < 18;
      }
      if (v.stop) {
        v.p = { ...p, stop: true };
        path.push(v.p);
        continue;
      }
      passingLane(q, v.nearFixed, field, g.route);
      let limit = (g.driveDamage?.[i]?.wheels || g.driveDamage?.[i]?.engine ? 10 : 12) / cuts;
      // A following driver brakes before reaching the preceding bumper.
      for (const other of v.nearMoving) {
        if (other.g !== g || other.i >= i || cos(p.yaw - other.p.yaw) < 0.9) continue;
        const u = other.p.x - p.x,
          w = other.p.z - p.z;
        if (abs(u * sin(p.yaw) + w * cos(p.yaw)) > 3.1) continue;
        const ahead = u * cos(p.yaw) - w * sin(p.yaw);
        if (ahead > 0 && ahead < 13) limit = min(limit, max(0, (ahead - 9) * 0.58));
      }
      if (op.combined && op.time >= 345) {
        const velocity = p.velocity ?? 10;
        const traction = 1 - 0.32 * op.combined.snow;
        const grade = abs(field.height(p.x + cos(p.yaw) * 2, p.z - sin(p.yaw) * 2) - field.height(p.x, p.z));
        const grip = g.role === "tank" ? 0.85 : traction;
        const bend = abs(angle(q.yaw - p.yaw));
        limit = min(limit, (velocity + 1.24 * grip) / cuts, max(2.5, 12 - 6 * bend - (6 * grade) / grip) / cuts);
      }
      let { x, z, yaw } = steer(v, q, limit);
      const c = cos(yaw),
        s = -sin(yaw);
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
                if (fallen(field, o)) continue;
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
      for (const a of v.nearFeet)
        if (abs(a.x - x) < 10 && abs(a.z - z) < 10 && hypot(a.x - x, a.z - z) < 10) {
          clearances.push([a.x, a.z, 2.1, true]);
          avoid(a.x, a.z, 6, 2.3, false);
        }
      for (const other of v.nearFixed)
        if (abs(other.x - x) < 12 && abs(other.z - z) < 12) {
          clearances.push([other.x, other.z, 6.35, false, other]);
          avoid(other.x, other.z, 9.7, 6.45, false);
        }
      for (const b of v.nearMoving) {
        if (abs(b.p.x - x) > 9 || abs(b.p.z - z) > 9) continue;
        const parallel = abs(cos(yaw - b.p.yaw)) > 0.92;
        clearances.push([b.p.x, b.p.z, parallel ? 4.7 : 6.42, false, b.p]);
        if (!parallel) avoid(b.p.x, b.p.z, 8.5, 6.6, false);
        avoid(b.p.x, b.p.z, parallel ? 7 : 6.25, parallel ? 3.5 : 5.95, true);
      }
      // Avoidance chooses a target, never a lateral translation. Test
      // reachable arcs including a short braking step and a full stop.
      const dx = x - p.x,
        dz = z - p.z;
      const desired = Math.atan2(-dz, dx);
      const error = angle(desired - p.yaw);
      const run = min(limit, hypot(dx, dz), abs(error) > 0.26 ? 6.4 / cuts : limit);
      const follow = (distance, turn) => {
        const delta = clamp(turn, distance / 6.2),
          mid = p.yaw + delta * 0.5;
        return { x: p.x + distance * cos(mid), z: p.z - distance * sin(mid), yaw: p.yaw + delta };
      };
      const sideSlip = abs(dx * sin((yaw + p.yaw) / 2) + dz * cos((yaw + p.yaw) / 2));
      v.p =
        sideSlip < 0.34 &&
        hypot(dx, dz) <= limit &&
        dx * cos(p.yaw) - dz * sin(p.yaw) >= 0 &&
        abs(yaw - p.yaw) <= run / 6 + 0.001
          ? { x, z, yaw }
          : follow(run, 2 * error);
      if (clearances.length) {
        const penalty = (q, look = 0) => {
          let cost = 0;
          const c = cos(q.yaw),
            s = -sin(q.yaw);
          for (const [a, b, r, trunk, hull] of clearances) {
            if (hull && abs(q.x - a) < 8 && abs(q.z - b) < 8) {
              const overlap = hullOverlap(q, hull);
              if (overlap > 0) cost += 10000 + 20000 * overlap;
            }
            const along = trunk ? max(-2.45, min(2.45 + look, (a - q.x) * c + (b - q.z) * s)) : 0;
            const d = hypot(a - q.x - along * c, b - q.z - along * s);
            if (d < r) cost += 1000 * (r - d) + 300;
          }
          return cost;
        };
        const backUp = (lock, steps) => {
          const turn = lock * 0.108;
          const mid = p.yaw + turn * 0.5;
          const back = { x: p.x - 0.58 * cos(mid), z: p.z + 0.58 * sin(mid), yaw: p.yaw + turn };
          if (penalty(back) > penalty(p)) return false;
          v.p = { ...back, reverse: steps - 1, lock };
          return true;
        };
        const look = min(5, max(0, hypot(q.x - p.x, q.z - p.z) - 4));
        if (!(p.reverse > 0 && backUp(p.lock, p.reverse)) && penalty(v.p, look)) {
          let best = Infinity;
          for (const d of [run, run * 0.55, run * 0.18, 0]) {
            for (const turn of [2 * error, 0, -1, 1]) {
              const q = follow(d, turn);
              const cost =
                penalty(q) +
                penalty(q, look) * 0.022 +
                hypot(x - q.x, z - q.z) +
                hypot(v.end.x - q.x, v.end.z - q.z) * 0.75;
              if (cost < best) {
                best = cost;
                v.p = q;
              }
              if (!d) break;
            }
          }
          // Check the tail and hold opposite lock for a short reverse.
          if (hypot(v.p.x - p.x, v.p.z - p.z) < 0.03 && run > 0.24) {
            const lock = angle(Math.atan2(p.z - q.z, q.x - p.x) - p.yaw) > 0 ? 1 : -1;
            backUp(lock, 4) || backUp(-lock, 4);
          }
        }
      }
      if (op.combined) v.p.velocity = hypot(v.p.x - p.x, v.p.z - p.z) * cuts;
      v.p.travel = (p.travel ?? 0) + (v.p.lock ? -1 : 1) * hypot(v.p.x - p.x, v.p.z - p.z);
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

// Keep the first leg clear of a fight even before ownership changes.
// A platoon can always move away from a threat already inside the cordon.
export function advancePath(op, g, key, index) {
  const car = convoyPoint(g),
    origin = [car.x, car.z],
    target = sectors[key].at;
  const field = groundFor(op.impacts);
  const threats = [];
  function avoid(x, z, radius) {
    const point = [x, z];
    if (distance(point, target) < 95) return;
    const r = min(radius, distance(origin, point) - 6);
    if (r > 0) threats.push({ point, r });
  }
  for (const enemy of op.red) {
    if (!enemy.to || !enemy.strength || (enemy.back && !enemy.boarding)) continue;
    const known =
      op.orders[enemy.to].owner === "red" ||
      enemy.to === g.to ||
      op.blue.some((b) => b.strength && b.members && b.to === enemy.to && !b.back);
    if (!known || !enemy.members) continue;
    const [x, z] = sectors[enemy.to].at;
    avoid(x, z, 155);
    for (let i = 0; i < Math.ceil(enemy.seats / 8); i++) {
      if (enemy.lostCars?.includes(i)) continue;
      const p = convoyPoint(enemy, 0, i);
      avoid(p.x, p.z, 168);
    }
  }
  for (const e of op.fire) {
    if (e.suppressive || (e.vehicle ? e.side !== "red" : !redSoldier(e.id))) continue;
    if (hypot(e.from[0] - car.x, e.from[2] - car.z) > 900) continue;
    avoid(e.from[0], e.from[2], 115);
    for (const t of [0.33, 0.66, 0.9])
      avoid(e.from[0] + t * (e.to[0] - e.from[0]), e.from[2] + t * (e.to[2] - e.from[2]), 62);
  }
  for (const p of op.shell?.points ?? []) avoid(p.x, p.z, 60);
  const candidates = [[]];
  const [x, z] = origin,
    [tx, tz] = target;
  const span = tx - x;
  for (const dir of [-1, 1])
    for (const radius of [185, 245, 315]) {
      const offset = dir * (radius + index * 17);
      candidates.push([
        [x + 25, z + offset * 0.72],
        [x + span * 0.27, z + offset],
        [tx - span * 0.25, tz + offset],
        [tx - span * 0.09, tz + offset * 0.55],
      ]);
    }
  let best = Infinity,
    plan = null;
  for (const via of candidates) {
    if (via.some(([u, v]) => u < 15 || v < 15 || u > 5985 || v > 3985)) continue;
    const road = new Road([origin, ...via, target]);
    let score = road.length;
    for (let d = 0; d < road.length && score < best; d += 10) {
      const p = road.at(d);
      if (threats.some(({ point, r }) => distance(point, p) < r)) {
        score = Infinity;
        break;
      }
      const [u, v] = p;
      if (field.near(u, v).some((o) => (o.house || o.type === "tree") && hypot(o.x - u, o.z - v) < (o.house ? 13 : 5)))
        score += 19;
    }
    if (score < best) {
      best = score;
      plan = via;
    }
  }
  return plan;
}

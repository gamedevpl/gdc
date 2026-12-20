import { redSoldier } from "./actor-id.js";
import { assist } from "./assistance.js";
import { breach } from "./posts.js";
import { wallContact } from "./trench.js";
import { planned, locate } from "./positions.js";
import { walkTo, groundFor } from "./navigation.js";
import { grounded, shielded } from "./sight.js";
import { pose } from "./rig.js";
const { hypot, abs, min, max, sin, cos, atan2 } = Math;
const grid = (x, z) => Math.floor(x) * 8192 + Math.floor(z);
const limit = (v, d) => max(-d, min(d, v));
// Between bursts, let one of two exposed runners step off the shared
// firing line. Reserve the landing, keep the same route and avoid walls.
function sidestep(still, field, old, dir, threat, masked) {
  const close = [];
  const k = grid(old.x, old.z);
  for (let dx = -2; dx <= 2; dx++)
    for (let dz = -2; dz <= 2; dz++) {
      const bucket = still.get(k + 8192 * dx + dz);
      if (bucket) for (const q of bucket) if (q !== old) close.push(q);
    }
  const friendly = (q) => redSoldier(old.id) === redSoldier(q.id);
  if (!threat && !masked && !close.some((q) => friendly(q) && hypot(old.x - q.x, old.z - q.z) < 0.82)) return;
  const frontX = threat?.x ?? old.x + 5 * cos(dir),
    frontZ = threat?.z ?? old.z - 5 * sin(dir);
  const covered = shielded(old, frontX, frontZ, field);
  if (covered && threat) return;
  let best,
    score = 1.14;
  for (const side of [-1, 1]) {
    const dx = side * sin(dir),
      dz = side * cos(dir);
    for (let j = 1; j <= 5; j++) {
      const x = old.x + dx * j * 0.26,
        z = old.z + dz * j * 0.26;
      if (field.blocked(x, z) || abs(field.height(x, z) - field.height(old.x, old.z)) > 0.38) break;
      const gap = close.reduce((d, q) => min(d, hypot(x - q.x, z - q.z)), 2);
      if (gap < 0.61) break;
      if (j < 3 || gap < 1.14) continue;
      const shelter = shielded({ x, z }, frontX, frontZ, field);
      if ((covered || threat) && !shelter) continue;
      const value = gap + (shelter ? 0.65 : 0);
      if (value > score) {
        best = { x, z, side, id: old.id };
        score = value;
      }
    }
  }
  return best;
}
// Integrate turns and shoulder clearance between order ticks. A stopped
// soldier also occupies space, including during loading and withdrawal.
export function movement(op) {
  const now = op.time,
    field = groundFor(op.impacts);
  const entries = [],
    still = new Map();
  function add(bucket, q) {
    const k = grid(q.x, q.z);
    if (!bucket.has(k)) bucket.set(k, []);
    bucket.get(k).push(q);
  }
  for (const g of op.forces) {
    if (!g.members || !g.to || !g.strength || (g.back && !g.boarding)) continue;
    const deadSet = g.dead.length ? new Set(g.dead) : null;
    const locCache = new Array(g.members.length);
    for (let j = 0; j < g.members.length; j++) {
      locCache[j] = deadSet?.has(j) ? null : locate(g, j, now);
    }
    for (let i = 0; i < g.members.length; i++) {
      if (deadSet?.has(i)) continue;
      const m = g.members[i];
      const old = locCache[i];
      let dest = planned(g, i, now + 0.999);
      if (
        !g.back &&
        old &&
        dest &&
        !m.halt &&
        hypot(old.x - dest.x, old.z - dest.z) > (dest.settled ? 1.35 : 6.25) &&
        !(now - m.repath < 5)
      ) {
        const start = [old.x, old.z],
          age = now - g.arrived - m.start - m.delay;
        m.repath = now;
        const next = m.path.findIndex((v) => v.end > age + 1.5);
        const goal = m.path[next]?.p ?? m.path.at(-1).p;
        const busy = [];
        for (let j = 0; j < locCache.length; j++) {
          if (j === i) continue;
          // Members already handled this tick may have new paths.
          const a = j < i ? locate(g, j, now) : locCache[j];
          if (a && a.settled) {
            const dx = old.x - a.x,
              dz = old.z - a.z;
            if (dx * dx + dz * dz < 196) busy.push(a);
          }
        }
        const local =
          busy.length && g.to !== "F2"
            ? {
                height: field.height,
                blocked: (x, z) => field.blocked(x, z) || busy.some((a) => hypot(a.x - x, a.z - z) < 0.88),
              }
            : field;
        const route = walkTo(local, start, goal);
        if (hypot(route.at(-1)[0] - goal[0], route.at(-1)[1] - goal[1]) < 1.6) {
          if (next >= 0) route.push(...m.path.slice(next + 1).map((item) => item.p));
          let cut = 1;
          for (let j = 2; j < m.path.length && m.path[j].end < age; j++)
            if (
              hypot(m.path[j].p[0] - old.x, m.path[j].p[1] - old.z) <
              hypot(m.path[cut].p[0] - old.x, m.path[cut].p[1] - old.z)
            )
              cut = j;
          const path = m.path.slice(0, cut + 1),
            anchor = path[cut];
          const prefix = walkTo(field, anchor.p, start);
          prefix.forEach((p, i) => path.push({ p, end: anchor.end + ((age - anchor.end) * (i + 1)) / prefix.length }));
          if (hypot(path.at(-1).p[0] - old.x, path.at(-1).p[1] - old.z) < 0.1) {
            for (const p of route) {
              const prev = path.at(-1);
              path.push({ p, end: prev.end + hypot(p[0] - prev.p[0], p[1] - prev.p[1]) / 3.87 });
            }
            m.homePoint ??= m.path[m.approach - 1].p;
            m.path = path;
            m.walk = path.at(-1).end;
            m.approach = path.length;
          }
          dest = planned(g, i, now + 0.999);
        }
      }
      if (!dest && !old) continue;
      const standing = old && dest && !g.back && (m.halt || m.yielding || (old.x === dest.x && old.z === dest.z));
      const steps = standing ? 2 : 10;
      const motion = (m.motion = { at: now, steps, frames: [] });
      if (standing) add(still, old);
      const e = { g, i, m, old, standing, motion };
      entries.push(e);
    }
  }
  if (op.storm) assist(entries, field, now, (q) => add(still, q), op.trails);
  for (const { g, i, m, old, standing, motion } of entries) {
    if (!standing || motion.pull) continue;
    let dir = old.dir;
    // A hit freezes forward progress. A short shuffle can still put a
    // runner behind real cover without displacing a sentry from his post.
    const incoming = m.halt && !old.settled && m.threat && now - m.threat.at < 1;
    const threat =
      incoming && !m.injury && m.tending !== now && m.shock && m.shock.start + m.shock.hold > now + 0.6
        ? m.threat
        : null;
    const masked = now - m.maskedAt < 1 && !old.settled;
    const split = !m.halt && m.yielding && m.aim?.at === now - 1 && (masked || (m.post >= breach && m.aim.close));
    if ((threat || split) && !(now - m.shiftAt < 4)) {
      const step = threat
        ? sidestep(still, field, old, dir, threat)
        : hypot(m.aim.target[0] - old.x, m.aim.target[2] - old.z) > 4.5 &&
          sidestep(still, field, old, m.aim.dir, null, masked);
      if (step) {
        motion.side = step.side;
        motion.cover = !!threat;
        motion.steps = 10;
        m.shiftAt = now;
        add(still, step);
        for (let j = 0; j <= 10; j++) {
          const u = 0.5 - 0.5 * cos((Math.PI * j) / 10);
          motion.frames[j] = { x: old.x + (step.x - old.x) * u, z: old.z + (step.z - old.z) * u, dir };
        }
        continue;
      }
    }
    for (let k = 0; k <= 2; k++) {
      const a = planned(g, i, now + k * 0.5);
      if (!a) continue;
      if (k) dir += limit(atan2(sin(a.dir - dir), cos(a.dir - dir)), 2.65);
      motion.frames[k] = { x: old.x, z: old.z, dir };
    }
  }
  const walkers = entries.filter((e) => !e.standing);
  for (let j = 0; j <= 10 && walkers.length; j++) {
    const moving = new Map();
    for (const e of walkers) {
      const { g, i, m, motion } = e,
        at = now + j * 0.1;
      const a = j ? planned(g, i, at) : e.old;
      if (!a) continue;
      const prev = motion.frames[j - 1];
      let { x, z, dir } = a;
      if (prev) {
        dir = prev.dir + limit(atan2(sin(dir - prev.dir), cos(dir - prev.dir)), 0.51);
        if (a.ramp === 0) {
          for (const bucket of [still, moving]) {
            const k = grid(x, z);
            for (let dx = -1; dx <= 1; dx++)
              for (let dz = -1; dz <= 1; dz++) {
                const items = bucket.get(k + 8192 * dx + dz);
                if (!items) continue;
                for (let bi = 0; bi < items.length; bi++) {
                  const b = items[bi];
                  const u = x - b.x,
                    v = z - b.z;
                  if (u * u + v * v >= 0.4761) continue;
                  const heading = atan2(v, u),
                    side = sin(heading + dir) > 0 ? 1 : -1;
                  for (const turn of [0, side * 0.88, -side * 0.88, side * 1.57, -side * 1.57]) {
                    const tx = b.x + 0.69 * cos(heading + turn),
                      tz = b.z + 0.69 * sin(heading + turn);
                    if (!field.blocked(tx, tz)) {
                      x = tx;
                      z = tz;
                      break;
                    }
                  }
                }
              }
          }
          const pdx = x - prev.x,
            pdz = z - prev.z;
          const stepD2 = pdx * pdx + pdz * pdz;
          if (stepD2 > 0.222784) {
            const pace = 0.472 / Math.sqrt(stepD2);
            x = prev.x + pdx * pace;
            z = prev.z + pdz * pace;
          }
          if (field.blocked(x, z) && !field.blocked(a.x, a.z)) {
            const adx = a.x - prev.x,
              adz = a.z - prev.z;
            if (adx * adx + adz * adz < 0.224676) {
              x = a.x;
              z = a.z;
            }
          }
        }
      }
      if (prev && a.ramp === 0 && ((!m.halt && !m.yielding) || g.back)) {
        const near = [];
        let tooClose = false;
        const k = grid(x, z);
        for (const bucket of [still, moving])
          for (let u = -1; u <= 1; u++)
            for (let v = -1; v <= 1; v++) {
              const cells = bucket.get(k + u * 8192 + v);
              if (!cells) continue;
              for (let bi = 0; bi < cells.length; bi++) {
                const b = cells[bi];
                const dx = b.x - x,
                  dz = b.z - z,
                  d2 = dx * dx + dz * dz;
                if (d2 < 1.3689) {
                  near.push(b);
                  if (d2 < 0.3025) tooClose = true;
                }
              }
            }
        const unsafe = (u, v) => {
          if (field.blocked(u, v)) return true;
          if (g.to !== "F2") return false;
          const q = [u, 0, v];
          wallContact(q, [prev.x, 0, prev.z], 0.22);
          return q[0] !== u && !field.hasImpactNear(u, v, 5);
        };
        if (tooClose || unsafe(x, z)) {
          let best = Infinity;
          x = prev.x;
          z = prev.z;
          for (let n = 0; n < 17; n++) {
            const u = prev.x + (n === 16 ? 0 : 0.46 * cos((n * Math.PI) / 8)),
              v = prev.z + (n === 16 ? 0 : 0.46 * sin((n * Math.PI) / 8));
            if (unsafe(u, v)) continue;
            const cost =
              near.reduce((s, b) => s + max(0, 0.61 - hypot(u - b.x, v - b.z)) * 60, 0) + hypot(a.x - u, a.z - v);
            if (cost < best) {
              x = u;
              z = v;
              best = cost;
            }
          }
        }
      }
      const q = (motion.frames[j] = { x, z, dir });
      add(moving, q);
      if (j && prev && a.pace && a.ramp === 0) {
        const step = Math.floor(a.phase / Math.PI);
        if (step !== m.step) {
          m.step = step;

          const actor = grounded({ ...a, ...q }, field);
          const joints = pose(actor, a.shock, at),
            foot = joints[step % 2 ? 11 : 5];
          op.trails.push([foot[0], foot[2], dir, step % 2, at, m.id]);
        }
      }
    }
  }
}

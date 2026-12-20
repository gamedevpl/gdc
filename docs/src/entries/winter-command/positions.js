import { soldierId } from "./actor-id.js";
import { farmPoint } from "./crossroads.js";
import { trenchSlot, trenchPath, nearTrench } from "./trench.js";
import { groundFor, walkTo } from "./navigation.js";
import { convoyPoint, distance } from "./routes.js";
import { smoothstep, clamp } from "./gl-utils.js";

import { post, breach } from "./posts.js";
export { post, facing } from "./posts.js";
const { cos, sin, atan2, PI, min, max, floor } = Math;
function route(g, i, field, claimed) {
  const vehicle = convoyPoint(g, 0, floor(i / 8)),
    c = cos(vehicle.yaw),
    s = sin(vehicle.yaw);
  const seat = i % 8,
    index = g.slot * 6 + floor(i / 4);
  const site = post(g.to, g.side, index),
    j = i % 4,
    seed = i + g.id * 41;
  const lane = (j - 1.5) * 2.12 + 0.36 * sin(seed * 4.8);
  const behind = site.sign * (0.08 + 1.12 * (j % 2) + 0.32 * sin(seed));
  const [gx, gz] =
    g.to === "F2" && index < 12
      ? trenchSlot(site.sign, index, j)
      : [site.x + sin(site.yaw) * lane + behind, site.z + cos(site.yaw) * lane];
  // Split around the hull. The section bound for the leftmost post
  // takes the left verge even when both posts lie on the same flank.
  const partner = post(g.to, g.side, index ^ 1);
  const side = (site.x - partner.x) * s + (site.z - partner.z) * c >= 0 ? 1 : -1;
  const relative = (u, v) => [vehicle.x + c * u + s * v, vehicle.z - s * u + c * v];
  const exit = side * (seat % 2 ? 0.13 : 0.48);
  const path = [];
  let walk = 0;
  function step(p, speed, pause = 0) {
    const from = path.at(-1);
    if (from) walk += distance(from.p, p) / speed;
    path.push({ p, end: walk });
    if (pause) {
      walk += pause;
      path.push({ p, end: walk });
    }
  }
  function to(p, speed, pause = 0) {
    if (path.length < 2) return step(p, speed, pause);
    const from = path.at(-1).p;
    const points = g.to === "F2" ? trenchPath(from, p) : [p];
    for (const goal of points) {
      const route = walkTo(field, path.at(-1).p, goal, goal === points.at(-1) && !pause ? claimed : null);
      for (const v of route) step(v, speed, v === route.at(-1) && goal === points.at(-1) ? pause : 0);
    }
  }
  const pace = 3.63 + 0.59 * sin(5.4 * seed);
  to(relative(-2.44, exit), 1);
  to(relative(-5.28, exit), 2.15);
  to(relative(-5.38 - 0.23 * j, (2.75 + 0.48 * j) * side), 2.9);
  to(relative(4.5, side * (3.25 + j * 0.65)), pace);
  // One pair covers the other from the verge, then bounds past it.
  const [ax, az] = path.at(-1).p;
  const stride = distance([ax, az], [gx, gz]);
  const bounds = Math.ceil(stride / 27);
  for (let n = 1; n < bounds; n++) {
    const u = n / bounds;
    const middle = [ax + (gx - ax) * u, az + (gz - az) * u + sin(PI * u) * side * (5 + (index % 4) * 3)];
    if (g.to === "F2" && nearTrench(...middle, 7)) continue;
    to(middle, pace, 1.3 + ((n + j) % 2) * 2.4);
  }
  if (field.combined && !field.farmLost && g.to === "G5" && index === 0) {
    // One fireteam covers each approach from inside the farmhouse.
    to(farmPoint(site.sign * 10, 0), pace);
    to(farmPoint(site.sign * (0.7 + 1.2 * (j % 2)), j < 2 ? -2.8 : 2.8), pace);
  } else to([gx, gz], pace);
  claimed.push(path.at(-1).p);
  const id = soldierId(g, i);
  return {
    id,
    path,
    walk,
    start: g.evacuate ? 0.78 + seat * 0.39 : 1.04 + seat * 0.56 + (floor(i / 8) * 1.37 + g.slot * 3.47),
    sign: site.sign,
    post: index,
    home: index,
    approach: path.length,
  };
}
export function dismount(g, impacts = [], claimed = []) {
  const field = groundFor(impacts);
  g.members = Array.from({ length: g.seats }, (_, i) => ({ ...route(g, i, field, claimed), delay: 0, halt: false }));
}
const progress = (m, age, f) =>
  min(m.walk, age - m.start - m.delay + (m.halt || m.yielding ? 0 : f * (m.strideRate ?? 1)));
// Use the path back to the ramp for both the ETA and departure. The
// outward path includes stops and may have crossed the sector several times.
export function boardingPlan(g, now, fraction, impacts) {
  const field = groundFor(impacts);
  let boarding = 1;
  const members = g.members.map((m, i) => {
    if (g.dead.includes(i)) return null;
    const current = locate(g, i, now + fraction);
    const leg = { turnFrom: current?.dir, returnFrom: progress(m, now - g.arrived, fraction), returnPath: null };
    if (current && leg.returnFrom > 2.65) {
      const end = [current.x, current.z];
      const car = floor(i / 8);
      let path = m.path.slice(0, 2);
      if (g.bounds?.[car]) {
        const p = convoyPoint(g, fraction, car);
        path = path.map((node, j) => {
          const u = j ? 5.28 : 2.44;
          return { ...node, p: [p.x - u * cos(p.yaw), p.z + u * sin(p.yaw)] };
        });
      }
      const ramp = path[1];
      for (const q of g.to === "F2" ? trenchPath(ramp.p, end) : [end]) {
        for (const p of walkTo(field, path.at(-1).p, q)) {
          const last = path.at(-1);
          path.push({ p, end: last.end + distance(last.p, p) / 3.96 });
        }
      }
      if (distance(path.at(-1).p, end) < 0.01) {
        leg.returnFrom = path.at(-1).end + 0.35 * (i % 8);
        path.push({ p: end, end: leg.returnFrom });
        leg.returnPath = path;
      }
    }
    boarding = max(boarding, Math.ceil(leg.returnFrom + fraction + 1));
    return leg;
  });
  return { boarding, members };
}
export function recall(g, now, fraction = 0, impacts = [], returnTrip = boardingPlan(g, now, fraction, impacts)) {
  if (g.bounding) {
    g.drive.frames = g.drive.frames.map((_, i) => [convoyPoint(g, fraction, i)]);
    g.bounding = false;
    const field = groundFor(impacts);
    field.leave(g);
    field.park(g);
  }
  g.boarding = returnTrip.boarding;
  for (const [i, m] of g.members.entries()) {
    if (!returnTrip.members[i]) continue;
    Object.assign(m, returnTrip.members[i]);
    m.motion = null;
    m.halt = m.yielding = false;
    m.aim = m.watch = null;
  }
  g.recall = now + fraction;
}

export function advanceTeam(g, now) {
  for (const m of g.members) {
    // Drop a completed foray. A later withdrawal must not retrace it.
    if (
      m.post === m.home &&
      m.path.length > m.approach &&
      distance(m.path.at(-1).p, m.path[m.approach - 1].p) < 0.01 &&
      progress(m, now - g.arrived, 0) >= m.walk
    ) {
      m.path.length = m.approach;
      m.walk = m.path.at(-1).end;
      m.delay = now - g.arrived - m.start - m.walk;
    }
    if (m.halt || m.yielding) m.delay++;
    else if (m.strideRate && !g.back) m.delay += 1 - m.strideRate;
    m.yielding = false;
    m.halt = !!m.shock && now < m.shock.start + m.shock.hold;
  }
}
export function pathTime(g, m, time) {
  if (g.back) return m.returnFrom - (time - g.recall);
  const now = floor(time);
  return progress(m, now - g.arrived, time - now);
}
function rotateAngle(a, b, u) {
  return u === 0 ? a : a + atan2(sin(b - a), cos(b - a)) * u;
}
function pathTangent(path, j, idle, back) {
  if (j < 1 || j >= path.length) return idle;
  const p = path[j - 1].p,
    q = path[j].p;
  const dx = q[0] - p[0],
    dz = q[1] - p[1];
  return dx * dx + dz * dz < 1e-6 ? idle : atan2(-dz, dx) + (back ? PI : 0);
}
// Last path segment per member, kept outside the member so saves and replays
// stay identical to a live run.
const segmentHint = new WeakMap();
export function planned(g, i, time) {
  const m = g.members?.[i];
  if (!m || (g.dead.length && g.dead.includes(i))) return null;
  const t = pathTime(g, m, time);
  if (t < 0) return null;
  const path = g.back && m.returnPath ? m.returnPath : m.path;
  const len = path.length;
  let k;
  if (t >= m.walk && !g.back && path[len - 2].end < t) {
    k = len - 1;
  } else {
    const h = segmentHint.get(m);
    if (h >= 1 && h < len && path[h - 1].end < t && path[h].end >= t) {
      k = h;
    } else if (h + 1 < len && path[h].end < t && path[h + 1].end >= t) {
      k = h + 1;
    } else {
      let lo = 1,
        hi = len - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (path[mid].end < t) lo = mid + 1;
        else hi = mid;
      }
      k = lo;
    }
    segmentHint.set(m, k);
  }
  const prevNode = path[k - 1],
    currNode = path[k];
  const ax = prevNode.p[0],
    az = prevNode.p[1],
    start = prevNode.end;
  const bx = currNode.p[0],
    bz = currNode.p[1],
    end = currNode.end;
  const u = clamp((t - start) / max(0.001, end - start), 0, 1);
  const x = ax + (bx - ax) * u,
    z = az + (bz - az) * u;
  const settled = !g.back && t >= m.walk,
    resting = ax === bx && az === bz;
  const moving = !settled && !resting && (!(m.halt || m.yielding) || g.back);
  const look = m.sign > 0 ? PI : 0;
  const idle = look + 0.29 * sin(m.id * 4 + time * 0.41) + 0.29 * sin(m.id * 17);
  // Ease through both ends of a turn, including stops, short nav steps
  // and reversing along a path. A pinned runner keeps facing the same way.
  let dir = pathTangent(path, k, idle, g.back);
  if (t < start + 0.24 && k > 1)
    dir = rotateAngle(pathTangent(path, k - 1, idle, g.back), dir, smoothstep(start - 0.24, start + 0.24, t));
  if (t > end - 0.24 && k + 1 < len)
    dir = rotateAngle(dir, pathTangent(path, k + 1, idle, g.back), smoothstep(end - 0.24, end + 0.24, t));
  const stop = g.back ? 0 : smoothstep(m.walk - 0.27, m.walk, t);
  dir = rotateAngle(dir, idle, stop);
  if (g.back && Number.isFinite(m.turnFrom)) dir = rotateAngle(m.turnFrom, dir, smoothstep(0, 0.41, time - g.recall));
  if (!moving && m.watch && !g.back && time - m.watch.at < 6) {
    const age = time - m.watch.at;
    const watch = rotateAngle(m.watch.from, m.watch.dir, smoothstep(0, 0.68, age));
    dir = rotateAngle(dir, watch, 1 - smoothstep(4, 6, age));
  }
  const aimAge = m.aim ? time - m.aim.at : Infinity;
  const aim = !g.back && !moving && aimAge < 3.6 ? 1 - smoothstep(2.4, 3.6, aimAge) : 0;
  if (aim) {
    const facing = rotateAngle(m.aim.from, m.aim.dir, smoothstep(0, 0.24, aimAge));
    dir = rotateAngle(dir, facing, aim);
  }
  const pace = moving ? 1 - stop : 0;
  const phase = (g.back ? 2 * m.returnFrom - t : t) * 12.7 + i + (settled ? 0.59 * sin(time * 1.75 + i) : 0);
  const ramp = clamp((4.7 - (2.44 + t * 2.15)) / 1.38, 0, 1);
  const cover =
    m.braceUntil && !g.back
      ? smoothstep(0, 0.27, time - m.braceAt) * (1 - smoothstep(0, 0.32, time - m.braceUntil))
      : 0;
  const duck = max(cover, 1 - smoothstep(0.15, 1.14, t));
  const brace = m.halt ? 1 : resting ? smoothstep(0, 0.27, min(t - start, end - t)) : stop;
  // Offset each lookout's brief rise above cover.
  const scan = sin(time * 0.95 + m.id * 37);
  const observe = settled && !m.halt ? smoothstep(0.62, 0.97, scan) : 0;
  let kneel = brace * ((1 - aim) * (0.88 + 0.1 * sin(time * 1.28 + m.id) - 0.55 * observe) + 0.22 * aim);
  // Use one stance for muzzle, line of sight, animation and casualties.
  let shoulder = 0;
  if (m.aim?.close && !moving && !m.halt && !g.back) {
    const reload = smoothstep(1, 1.31, aimAge) * (1 - smoothstep(1.7, 2, aimAge));
    kneel = max(kneel, 0.95 * reload);
    shoulder = 0.19 * reload * sin(m.id * 13 + time * 0.8);
  }
  // Alternate which guard scans, relaxes the rifle or leans to look out.
  const alert = m.watch ? smoothstep(0, 0.27, time - m.watch.at) * (1 - smoothstep(3, 8, time - m.watch.at)) : 0;
  const rest = stop * (1 - aim * smoothstep(0, 0.19, aimAge)) * (1 - alert) * (1 - observe) * (m.halt ? 0 : 1);
  kneel = max(kneel, cover);
  const lowReady = !rest
    ? 0
    : rest * smoothstep(-0.7, 0.73, sin(time * (0.39 + 0.074 * sin(m.id * 29)) + m.id * 4.137));
  const wounded =
    m.injury && !g.back
      ? smoothstep(0, 0.35, time - m.injury.at) * (1 - smoothstep(-0.6, 0, time - m.injury.until))
      : 0;
  const crawl =
    !g.back && m.lowUntil > time
      ? smoothstep(0, 0.45, time - m.lowFrom) * (1 - smoothstep(-0.55, 0, time - m.lowUntil))
      : 0;
  const now = floor(time);
  const aid = m.tending === now && !g.back ? sin(PI * (time - now)) : 0;
  return {
    id: m.id,
    prone: max(crawl, wounded),
    wounded,
    aid,
    reach: aid ? m.aidPoint : null,
    signal: !aim && !g.back && m.signalAt === now ? sin(PI * (time - now)) : 0,
    lowReady,
    // Settle the stock before the next round in a burst.
    kick:
      m.lastShot == null
        ? 0
        : smoothstep(0, 0.024, time - m.lastShot) * (1 - smoothstep(0.024, 0.088, time - m.lastShot)),
    throwing:
      m.throwAt == null ? 0 : smoothstep(-0.18, 0, time - m.throwAt) * (1 - smoothstep(0.03, 0.46, time - m.throwAt)),
    swing: m.throwAt == null ? 0 : smoothstep(-0.12, 0.14, time - m.throwAt),
    leanOut: shoulder + rest * sin(17 * m.id + 0.63 * time) * 0.132,
    x,
    z,
    dir,
    duck,
    pace,
    kneel,
    scan: (1 - aim) * (0.17 + 0.16 * observe + 0.35 * rest) * sin(m.id * 13 + 1.3 * time),
    phase,
    stride: clamp(((Math.hypot(bx - ax, bz - az) / max(0.001, end - start)) * PI) / 25.4, 0.22, 0.46),
    settled,
    ready: t > 2.65,
    shock: m.shock,
    sight: m.aim && aimAge >= 0.21 && aimAge < 1 ? m.aim.target : null,
    post: m.post,
    ramp,
  };
}

// Reuse the resolved motion for proximity queries. A full pose is only
// necessary for neighbours inside the suppression radius.
export function positionAt(g, i, time) {
  const m = g.members?.[i];
  if (!m || g.dead.includes(i) || pathTime(g, m, time) < 0) return null;
  return interpolate(m.motion, time, null) ?? planned(g, i, time);
}
export function locate(g, i, time) {
  const a = planned(g, i, time);
  return a && interpolate(g.members[i].motion, time, a);
}
function interpolate(motion, time, a) {
  if (!motion || time < motion.at || time > motion.at + 1) return a;
  const t = (time - motion.at) * motion.steps,
    lo = Math.floor(t),
    u = t - lo;
  const first = motion.frames[lo],
    last = motion.frames[Math.ceil(t)];
  if (first && last) {
    const x = first.x + u * (last.x - first.x),
      z = first.z + u * (last.z - first.z);
    if (!a) return { x, z };
    // Match stride to the resolved step. A blocked runner plants both feet.
    if (a.pace && !a.ramp && !motion.pull) {
      const prev = motion.frames[max(0, lo - 1)] ?? first;
      const next = motion.frames[min(motion.steps, lo + 1)] ?? last;
      const speed =
        (Math.hypot(next.x - prev.x, next.z - prev.z) * motion.steps) / (lo === 0 || lo === motion.steps ? 1 : 2);
      a.stepWeight = smoothstep(0.05, 1.55, speed);
      a.stride = clamp((speed * PI) / 25.4, 0.15, 0.46);
    }
    if (motion.pull) {
      const { at, dx, dz, patient } = motion.pull,
        t = time - at;
      const w = smoothstep(0, 0.32, t) * (1 - smoothstep(1.69, 2, t));
      a.pull = motion.pull;
      a.stumble = patient ? w : 0;
      a.aid = patient ? 0 : w;
      if (!patient) {
        a.reach = [x - dx * 0.57 - dz * 0.17, 0, z - dz * 0.57 + dx * 0.17];
        a.kneel *= 1 - 0.62 * w;
        a.phase += t * 9.4;
        a.pace = 0.66 * w;
      }
    }
    if (motion.side) a.sideStep = motion.side * (time - motion.at);
    a.x = x;
    a.z = z;
    a.dir = first.dir + u * Math.atan2(sin(last.dir - first.dir), cos(last.dir - first.dir));
  }
  return a;
}
export function cancelReturn(g, now, impacts = []) {
  const field = groundFor(impacts);
  for (const [i, m] of g.members.entries()) {
    const a = locate(g, i, now);
    const t = m.returnFrom - (now - g.recall);
    if (m.returnPath) {
      const target = m.path.at(-1);
      // The route out may now cross fallen trees or a parked vehicle.
      m.path = m.returnPath;
      if (distance(m.path.at(-1).p, target.p) > 0.001) {
        for (const p of walkTo(field, m.path.at(-1).p, target.p)) {
          const last = m.path.at(-1);
          m.path.push({ p, end: last.end + distance(last.p, p) / 3.9 });
        }
      }
      m.approach = m.path.length;
      m.walk = m.path.at(-1).end;
      m.returnPath = null;
    }
    m.delay = now - g.arrived - m.start - t;
    m.motion = null;
    if (a) m.watch = { at: now, from: a.dir, dir: a.dir };
  }
}
// A rear section can move into an abandoned position without replaying the dismount.
export function relocate(troops, index, now, impacts = []) {
  const field = groundFor(impacts),
    claimed = [];
  for (const { g, i, m } of troops) {
    m.homePoint ??= m.path.at(-1).p;
    const site = post(g.to, g.side, index);
    const lane = ((i % 4) - 1.5) * 2.1;
    const goal =
      index === m.home
        ? m.homePoint
        : g.to === "F2" && (index < 12 || index >= breach)
          ? trenchSlot(site.sign, index >= breach ? index - breach : index, i % 4, index >= breach)
          : [site.x + sin(site.yaw) * lane + site.sign * (i % 2), site.z + cos(site.yaw) * lane];
    // A counter-order can arrive in the middle of a bound. Retain the
    // travelled portion for recall, without jumping to the old destination.
    const t = progress(m, now - g.arrived, 0);
    if (t < m.walk) {
      if (m.path.length <= m.approach || t <= m.path[m.approach - 1].end) m.interrupted = true;
      const a = locate(g, i, now);
      while (m.path.at(-1).end >= t) m.path.pop();
      m.path.push({ p: [a.x, a.z], end: t });
      m.walk = t;
    }
    const start = m.path.at(-1).p;
    m.delay = now - g.arrived - m.start - m.walk;
    m.walk += 0.3 + (i % 4) * 0.69;
    m.path.push({ p: start, end: m.walk });
    for (const q of g.to === "F2" ? trenchPath(start, goal) : [goal])
      for (const p of walkTo(field, m.path.at(-1).p, q, q === goal ? claimed : null)) {
        m.walk += distance(m.path.at(-1).p, p) / 3.9;
        m.path.push({ p, end: m.walk });
      }
    claimed.push(m.path.at(-1).p);
    m.aim = m.watch = null;
    if (index === m.home && m.interrupted) {
      m.approach = m.path.length;
      m.interrupted = false;
    }
    m.post = index;
    m.shifted = now;
  }
}

// Predict the next second at a crossing. One runner gives way only
// when stopping actually leaves the other's path clear.
export function makeRoom(team, now) {
  const moving = team.filter((t) => t.a.pace > 0.3 && t.a.ramp === 0);
  if (moving.length < 2) return;
  const path = (t) => (t.preview ??= [0.2, 0.4, 0.6, 0.8, 0.99].map((dt) => locate(t.g, t.i, now + dt)));
  const gap = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
  for (let i = 0; i < moving.length; i++) {
    const first = moving[i];
    for (let j = i + 1; j < moving.length; j++) {
      const second = moving[j];
      if (first.m.yielding || second.m.yielding || gap(first.a, second.a) > 81) continue;
      const left = path(first),
        right = path(second);
      if (!left.some((p, k) => gap(p, right[k]) < 0.64 ** 2)) continue;
      for (const [runner, other] of [
        [second, left],
        [first, right],
      ]) {
        if (now - runner.m.lastWait < 3 || other.some((p) => gap(p, runner.a) < 0.82 ** 2)) continue;
        runner.m.yielding = true;
        runner.m.lastWait = now;
        break;
      }
    }
  }
}

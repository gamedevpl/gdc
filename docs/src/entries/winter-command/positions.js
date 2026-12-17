import { detour } from "./hamlets.js";
import { sectors, convoyPoint, distance } from "./routes.js";
import { smoothstep, clamp } from "./gl-utils.js";

const { cos, sin, atan2, PI, min, max, floor } = Math;
const sites = {
  // Positions relative to the junction, in metres. Leave the carriageway clear.
  G5: {
    blue: [
      [15, -14],
      [44, 23],
      [66, -34],
      [29, 55],
      [82, -9],
      [74, 71],
      [41, -76],
      [87, 32],
      [114, -56],
      [99, 8],
      [124, 78],
      [74, -103],
    ],
    red: [
      [-52, 8],
      [-82, -31],
      [-49, 49],
      [-112, 35],
      [-101, -11],
      [-63, -70],
      [-72, 91],
      [-124, -52],
      [-119, 72],
      [-152, 4],
      [-14, -99],
      [-104, 119],
    ],
  },
  E8: {
    blue: [
      [24, 17],
      [72, -19],
      [19, -56],
      [62, 29],
      [90, 63],
      [49, -88],
    ],
    red: [
      [-56, -35],
      [-72, 22],
      [-86, -70],
      [-30, 65],
      [-123, 12],
      [-82, 97],
    ],
  },
};
const forward = [
  [-9, -25],
  [-14, 16],
  [-6, 46],
  [-6, -58],
  [-23, -77],
  [-19, 79],
];
export const facing = (side) => (side === "blue" ? 1 : -1);
export function post(key, side, index) {
  const [x, z] = sectors[key].at,
    sign = facing(side);
  const place = index >= 60 ? forward[index - 60] : sites[key]?.[side][index];
  let [u, v] = place || [
    sign * (65 + index * 5 + sin(index * 7) * 24),
    (index % 2 ? 1 : -1) * (26 + index * 5 + 13 * cos(index)),
  ];
  if (key === "F2" && index < 12) {
    v = [-18, 25, -49, 55, 77, -88, -36, 42, -69, 95, 13, -104][index];
    u = sign * (21 + 5.25 * sin(v * 0.097 + sign) + 2 * sin(v * 0.177));
  }
  if (!place && key !== "F2") {
    // Keep outlying sections in loose knots along the field boundaries.
    const sectorSeed = sectors[key].col * 11 + sectors[key].row * 7 + sign;
    const a = sectorSeed + index * 2.39;
    u = sign * (26 + Math.abs(46 * sin(a)) + 8 * (index % 4) + 5 * floor(index / 6));
    v = sin(a * 0.71) * 76 + cos(7 * a) * 18;
  }
  return { x: x + u, z: z + v, sign, yaw: 0.5 * sin(4 * index + sign), type: (index + (sign > 0 ? 1 : 0)) % 4 };
}

function route(g, i) {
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
  const gx = site.x + sin(site.yaw) * lane + behind,
    gz = site.z + cos(site.yaw) * lane;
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
    if (path.length < 4) return step(p, speed, pause);
    const points = detour(g.to, path.at(-1).p, p);
    for (const v of points) step(v, speed, v === points.at(-1) ? pause : 0);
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
    to(
      [ax + (gx - ax) * u, az + (gz - az) * u + sin(PI * u) * side * (5 + (index % 4) * 3)],
      pace,
      1.3 + ((n + j) % 2) * 2.4,
    );
  }
  to([gx, gz], pace);
  const id = g.id * 32 + i + (g.side === "red" ? 512 : 0);
  return {
    id,
    path,
    walk,
    start: 1.04 + seat * 0.56 + (floor(i / 8) * 1.37 + g.slot * 3.47),
    sign: site.sign,
    post: index,
    home: index,
    approach: path.length,
  };
}
export function dismount(g) {
  g.members = Array.from({ length: g.seats }, (_, i) => ({ ...route(g, i), delay: 0, halt: false }));
}
const progress = (m, age, f) => min(m.walk, age - m.start - m.delay + (m.halt ? 0 : f));
export function boardingTime(g, now) {
  if (!g.members) return 0;
  return Math.ceil(
    1 + Math.max(0, ...g.members.map((m, i) => (g.dead.includes(i) ? 0 : progress(m, now - g.arrived, 0)))),
  );
}
export function recall(g, now) {
  g.boarding = boardingTime(g, now);
  for (const [i, m] of g.members.entries()) {
    if (g.dead.includes(i)) continue;
    m.halt = false;
    m.returnFrom = progress(m, now - g.arrived, 0);
  }

  g.recall = now;
}

export function advanceTeam(g, now) {
  for (const m of g.members) {
    // Drop a completed foray. A later withdrawal must not retrace it.
    if (m.post === m.home && m.path.length > m.approach && progress(m, now - g.arrived, 0) >= m.walk) {
      m.path.length = m.approach;
      m.walk = m.path.at(-1).end;
      m.delay = now - g.arrived - m.start - m.walk;
    }
    if (m.halt) m.delay++;
    m.halt = !!m.shock && now < m.shock.start + m.shock.hold;
  }
}
export function locate(g, i, time) {
  const m = g.members?.[i];
  if (!m || g.dead.includes(i)) return null;
  const now = floor(time),
    f = time - now;
  const t = g.back ? m.returnFrom - (time - g.recall) : progress(m, now - g.arrived, f);
  if (t < 0) return null;
  const path = m.path;
  let k = 1;
  while (k + 1 < path.length && path[k].end < t) k++;
  const {
      p: [ax, az],
      end: start,
    } = path[k - 1],
    {
      p: [bx, bz],
      end,
    } = path[k];
  const u = clamp((t - start) / max(0.001, end - start), 0, 1);
  const x = ax + (bx - ax) * u,
    z = az + (bz - az) * u;
  const settled = t >= m.walk,
    resting = ax === bx && az === bz;
  const moving = !settled && !resting && (!m.halt || g.back);
  const aimed = m.aim && time - m.aim.at < 1.6;
  const look = m.sign > 0 ? PI : 0;
  let dir = moving
    ? atan2(az - bz, bx - ax) + (g.back ? PI : 0)
    : aimed
      ? m.aim.dir
      : look + 0.18 * sin(m.id * 4 + time * 0.41);
  // Look into the next turn before changing direction at a waypoint.
  if (moving && k + 1 < path.length && !aimed) {
    const next = path[k + 1].p;
    const target = next[0] === bx && next[1] === bz ? look : atan2(bz - next[1], next[0] - bx);
    const turn = target + (g.back ? PI : 0) - dir;
    dir += atan2(sin(turn), cos(turn)) * smoothstep(max(start, end - 0.33), end, t);
  }
  const duck = 1 - smoothstep(0.15, 1.14, t);
  const pace = moving ? 1 : 0;
  const brace = settled || m.halt ? 1 : resting ? smoothstep(0, 0.27, min(t - start, end - t)) : 0;
  const kneel = moving ? 0 : aimed ? 0.26 : brace * (0.87 + 0.13 * sin(time * 1.28 + m.id));
  return {
    id: m.id,
    x,
    z,
    dir,
    duck,
    pace,
    kneel,
    phase: t * 12.7 + i,
    stride: clamp(((Math.hypot(bx - ax, bz - az) / max(0.001, end - start)) * PI) / 25.4, 0.22, 0.46),
    settled,
    ready: t > 2.65 && !g.back,
    shock: m.shock,
    post: m.post,
    ramp: clamp((4.7 - (2.44 + t * 2.15)) / 1.38, 0, 1),
  };
}

// A rear section can move into an abandoned position without replaying the dismount.
export function relocate(troops, index, now) {
  for (const { g, i, m } of troops) {
    const site = post(g.to, g.side, index);
    const lane = ((i % 4) - 1.5) * 2.1;
    const goal =
      index === m.home
        ? m.path[m.approach - 1].p
        : [site.x + sin(site.yaw) * lane + site.sign * (i % 2), site.z + cos(site.yaw) * lane];
    // A counter-order can arrive in the middle of a bound. Retain the
    // travelled portion for recall, without jumping to the old destination.
    const t = progress(m, now - g.arrived, 0);
    if (t < m.walk) {
      const a = locate(g, i, now);
      while (m.path.at(-1).end >= t) m.path.pop();
      m.path.push({ p: [a.x, a.z], end: t });
      m.walk = t;
    }
    const start = m.path.at(-1).p;
    m.delay = now - g.arrived - m.start - m.walk;
    m.walk += 0.3 + (i % 4) * 0.69;
    m.path.push({ p: start, end: m.walk });
    for (const p of detour(g.to, start, goal)) {
      m.walk += distance(m.path.at(-1).p, p) / 3.9;
      m.path.push({ p, end: m.walk });
    }
    m.post = index;
    m.shifted = now;
  }
}

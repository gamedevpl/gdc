// The operational clock is in seconds, all map coordinates are metres.
const { cos, sin } = Math;
export const duration = 15 * 60;
export const hq = [5510, 1960];
export const west = [310, 1890];
const sites = {
  F2: {
    at: [2620, 780],
    east: [
      [4790, 1800],
      [4230, 910],
      [3560, 680],
    ],
    west: [
      [920, 1750],
      [1440, 820],
      [1990, 690],
    ],
  },
  G5: {
    at: [3220, 2010],
    east: [
      [4800, 2060],
      [4090, 1910],
    ],
    west: [
      [1050, 2020],
      [1840, 1840],
      [2470, 2090],
    ],
  },
  E8: {
    at: [2340, 3160],
    east: [
      [4780, 2210],
      [4090, 3020],
      [3220, 3260],
    ],
    west: [
      [990, 2390],
      [1350, 3030],
    ],
  },
};

export const landmarks = Object.keys(sites);
export const cols = 12,
  rows = 9,
  cellWidth = 6000 / cols,
  cellHeight = 4000 / rows;
export const idAt = (col, row) => String.fromCharCode(65 + col) + (row + 1);
export function cellAt([x, z]) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || x < 0 || x > 6000 || z < 0 || z > 4000) return null;
  return idAt(Math.min(cols - 1, Math.floor(x / cellWidth)), Math.min(rows - 1, Math.floor(z / cellHeight)));
}
export const sectors = Object.fromEntries(
  Array.from({ length: cols * rows }, (_, i) => {
    const col = i % cols,
      row = Math.floor(i / cols),
      k = idAt(col, row);
    const center = [(col + 0.5) * cellWidth, (row + 0.5) * cellHeight];
    // A few objectives sit at physical landmarks rather than the cell centre.
    const at = sites[k]?.at ?? center;
    return [k, { at, center, col, row, front: col >= 3 && col <= 8 }];
  }),
);
export const keys = Object.keys(sectors);
export const front = keys.filter((k) => sectors[k].front);
export const goal = 5;
export const headings = { advance: [-1, 0], fallback: [1, 0], rightFlank: [0, -1], leftFlank: [0, 1] };
export function neighbor(key, heading) {
  if (!Object.hasOwn(headings, heading) || !Object.hasOwn(sectors, key)) return null;
  const { row, col } = sectors[key],
    [dx, dz] = headings[heading];
  const k = idAt(col + dx, row + dz);
  return Object.hasOwn(sectors, k) ? k : null;
}
export const perimeter = 165;
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const roads = landmarks.flatMap((k) => {
  const s = sites[k];
  return [
    [hq, ...s.east, s.at],
    [west, ...s.west, s.at],
  ];
});
roads.push(
  [sectors.F2.at, [3030, 1360], sectors.G5.at, [2870, 2780], sectors.E8.at],
  [
    [3600, -800],
    [3560, 680],
    [4090, 1910],
    [4090, 3020],
    [4540, 4900],
  ],
  [
    [1840, 1840],
    [2180, 1100],
    [1990, 690],
    [1900, -1000],
  ],
  [
    [1050, 2020],
    [1240, 2600],
    [990, 2390],
    [730, 3300],
    [300, 4100],
  ],
);

export class Road {
  constructor(points) {
    this.points = points.filter((p, i) => !i || distance(p, points[i - 1]) > 0.001);
    this.length = 0;
    this.ends = this.points.map((p, i) => (this.length += i ? distance(p, this.points[i - 1]) : 0));
  }
  at(d) {
    if (d <= 0) return this.points[0];
    for (let i = 1; i < this.points.length; i++) {
      if (d > this.ends[i]) continue;
      const f = (d - this.ends[i - 1]) / (this.ends[i] - this.ends[i - 1]);
      return this.points[i].map((x, k) => x * f + this.points[i - 1][k] * (1 - f));
    }
    return this.points.at(-1);
  }
  prefix(d) {
    return [...this.points.filter((_, i) => this.ends[i] < d), this.at(d)];
  }
}
// A column can leave the road at any junction. Prefer ploughed roads
// to snowfields, but never force a route through one of the settlements.
const nodes = [...new Map(roads.flat().map((p) => [String(p), p])).values()];
function itineraries(base) {
  const best = new Map([[String(base), { cost: 0, points: [base] }]]);
  for (let i = 0; i < nodes.length; i++) {
    let changed = false;
    for (const road of roads)
      for (let j = 1; j < road.length; j++) {
        const a = road[j - 1],
          b = road[j];
        for (const [u, v] of [
          [a, b],
          [b, a],
        ]) {
          const start = best.get(String(u)),
            cost = (start?.cost ?? Infinity) + distance(u, v);
          if (cost < (best.get(String(v))?.cost ?? Infinity)) {
            best.set(String(v), { cost, points: [...start.points, v] });
            changed = true;
          }
        }
      }
    if (!changed) break;
  }
  return nodes.map((p) => best.get(String(p))).filter(Boolean);
}
const paths = { blue: itineraries(hq), red: itineraries(west) };
function fromBase(k, side) {
  const goal = sectors[k].at;
  let min = Infinity,
    plan;
  for (const { points, cost } of paths[side]) {
    const total = cost + distance(points.at(-1), goal) * 1.62;
    if (total < min) {
      plan = points;
      min = total;
    }
  }
  return new Road([...plan, goal]);
}
export const routes = Object.fromEntries(keys.map((k) => [k, { blue: fromBase(k, "blue"), red: fromBase(k, "red") }]));
export const speed = 10;
export const travelSpeed = (g) => g.maxSpeed ?? speed;
export const routeOf = (g) => g.route ?? routes[g.to][g.side];
export const eta = (g) =>
  (g.wait || 0) +
  (g.boarding || 0) +
  Math.ceil((g.back ? g.position : routeOf(g).length - g.position) / travelSpeed(g));
export const location = (g) => (g.to ? routeOf(g).at(g.position) : hq);
function closing(g, d) {
  const end = routeOf(g).length;
  return Math.max(0, 1 - (end - d) / Math.max(1, Math.min(420, end - (g.start ?? 0))));
}
export function parking(g, d, index = 0) {
  const approach = closing(g, d);
  const stop = g.side === "red" ? 133 : 96,
    seed = g.id * 13 + index * 5 + (g.side === "red" ? 47 : 0);
  return Math.min((routeOf(g).length - (g.start ?? 0)) * 0.55, stop + 4 * sin(seed)) * approach * approach;
}
export function leadGap(g, d, index = 0) {
  // A transfer changes the platoon's slot. Ease into its new parking
  // position over the approach, keeping the lead vehicle on its route.
  const tail = index * 17 + (g.wait || 0) * speed;
  const slot = (g.slot || 0) * 55;
  if (g.route && slot) {
    // When intercepted on a short approach the usual braking curve can
    // put the unloading bay behind the convoy. Slow down over the full leg.
    const span = Math.min(420, g.route.length - (g.start ?? 0));
    const park = parking(g, g.route.length, index);
    if (slot + 2 * park > span) return tail + Math.min(span * 0.9, slot + park) * closing(g, d);
  }
  return tail + slot * (g.route ? closing(g, d) : 1) + parking(g, d, index);
}
// The head vehicle of each group stops on its own side of the objective.
export function convoyPoint(g, fraction = 0, index = 0) {
  const drive = g.drive;
  if (!drive || drive.at !== g.position || drive.to !== g.to || !drive.frames[index])
    return roadPoint(g, fraction, index);
  const path = drive.frames[index],
    t = Math.min(1, Math.max(0, fraction)) * (path.length - 1);
  const a = path[Math.floor(t)],
    b = path[Math.ceil(t)],
    u = t % 1;
  return {
    travel: (a.travel ?? 0) + ((b.travel ?? 0) - (a.travel ?? 0)) * u,
    x: a.x + (b.x - a.x) * u,
    z: a.z + (b.z - a.z) * u,
    yaw: a.yaw + Math.atan2(sin(b.yaw - a.yaw), cos(b.yaw - a.yaw)) * u,
  };
}
export function roadPoint(g, fraction = 0, index = 0) {
  if (!g.to) return { x: hq[0] + 34 + index * 14, z: hq[1] - 65 + g.id * 15, yaw: Math.PI };
  const r = routeOf(g);
  const returning = g.back && !g.boarding;
  const d = g.wait ? 0 : Math.min(r.length, Math.max(0, g.position + (returning ? -1 : 1) * fraction * travelSpeed(g)));
  const approach = closing(g, d);
  const seed = g.id * 13 + index * 5 + (g.side === "red" ? 47 : 0);
  const gap = leadGap(g, d, index);
  const p = Math.max(0, d - gap);
  const tail = Math.max(0, gap - d);
  const [x, z] = r.at(p),
    a = r.at(Math.max(0, p - 12)),
    b = r.at(p + 12);
  const yaw = Math.atan2(a[1] - b[1], b[0] - a[0]);
  // Pull up at different angles along the verge. Rejoin the carriageway
  // only once the rear ramp has shut and the vehicle is reversing out.
  const park = approach ** 5;
  const turn = returning ? Math.min(1, Math.max(0, (g.turnAt - d) / 38)) : 0;
  const lane = (3 + park * (0.7 + 1.6 * sin(seed * 4.77))) * cos(turn * Math.PI);
  // Each road has a separate staging lane behind the depot. A straight
  // queue avoids crossing other lines as the first vehicles pull out.
  if (!g.route && !returning && p < 120) {
    const u = p / 120,
      merge = u * u * (3 - 2 * u);
    const gate = r.at(0),
      branch = r.at(64);
    const forward = g.side === "blue" ? -1 : 1;
    const startYaw = g.side === "blue" ? Math.PI : 0;
    const curb = branch[1] + forward * 3;
    return {
      x: (gate[0] + forward * (p - tail)) * (1 - merge) + (x + sin(yaw) * lane) * merge,
      z: curb * (1 - merge) + (z + cos(yaw) * lane) * merge,
      yaw: startYaw + Math.atan2(sin(yaw - startYaw), cos(yaw - startYaw)) * merge,
    };
  }
  const back = tail;
  return {
    x: x - cos(yaw) * back + sin(yaw) * lane,
    z: z + sin(yaw) * back + cos(yaw) * lane,
    yaw: yaw + (returning ? Math.PI : 0) + 0.23 * park * cos(seed * 1.41),
  };
}

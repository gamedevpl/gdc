// The operational clock is in seconds, all map coordinates are metres.
const { cos, sin } = Math;
export const duration = 15 * 60;
export const hq = [5510, 1960];
export const west = [310, 1890];
export const sectors = {
  A: {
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
  B: {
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
  C: {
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
export const keys = Object.keys(sectors);
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function road(points) {
  let length = 0;
  const ends = points.map((p, i) => (length += i ? distance(p, points[i - 1]) : 0));
  return {
    points,
    length,
    at(d) {
      if (d <= 0) return points[0];
      for (let i = 1; i < points.length; i++) {
        if (d > ends[i]) continue;
        const f = (d - ends[i - 1]) / (ends[i] - ends[i - 1]);
        return points[i].map((x, k) => x * f + points[i - 1][k] * (1 - f));
      }
      return points.at(-1);
    },
  };
}
export const routes = Object.fromEntries(
  keys.map((k) => {
    const s = sectors[k];
    return [k, { blue: road([hq, ...s.east, s.at]), red: road([west, ...s.west, s.at]) }];
  }),
);
export const speed = 10;
export const eta = (g) =>
  (g.boarding || 0) + Math.ceil((g.back ? g.position : routes[g.to][g.side].length - g.position) / speed);
export const location = (g) => (g.to ? routes[g.to][g.side].at(g.position) : hq);
// The head vehicle of each group stops on its own side of the objective.
export function convoyPoint(g, fraction = 0, index = 0) {
  if (!g.to) return { x: hq[0] + 34 + index * 14, z: hq[1] - 65 + g.id * 15, yaw: Math.PI };
  const r = routes[g.to][g.side];
  const returning = g.back && !g.boarding;
  const d = Math.min(r.length, Math.max(0, g.position + (returning ? -1 : 1) * fraction * speed));
  const stop = g.side === "red" ? 133 : 96;
  const approach = Math.max(0, 1 - (r.length - d) / 420);
  const offset = (g.slot || 0) * 55 + index * 17;
  const seed = g.id * 13 + index * 5 + (g.side === "red" ? 47 : 0);
  const gap = offset + (stop + 4 * sin(seed)) * approach * approach;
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
  const back = tail;
  return {
    x: x - cos(yaw) * back + sin(yaw) * lane,
    z: z + sin(yaw) * back + cos(yaw) * lane,
    yaw: yaw + turn * Math.PI + 0.23 * park * cos(seed * 1.41),
  };
}

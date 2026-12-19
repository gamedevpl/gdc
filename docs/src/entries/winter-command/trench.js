import { sectors, distance } from "./routes.js";
import { smoothstep, mulberry32 } from "./gl-utils.js";
const { abs, sin, cos, min, max, hypot } = Math;
const [cx, cz] = sectors.F2.at;
const ends = [
  [-115, -10],
  [10, 117],
];
const bays = [-18, 27, -50, 58, 77, -88, -36, 43, -69, 96, 15, -104];
const gates = [-97, -79, -60, -43, -27, 21, 35, 50, 67, 86, 105];
const sides = [-1, 1];
const curve = (s, t) => cx + s * (21 + 5.25 * sin(t * 0.097 + s) + 2 * sin(t * 0.177));
const point = (s, t, u = 0) => [curve(s, t) + u, cz + t];
const gap = (t) => gates.some((g) => abs(t - g) < 1.55);
const open = (t) => gap(t) || !ends.some(([a, b]) => t >= a && t <= b);
export function trenchPost(sign, index) {
  const t = bays[index],
    [x, z] = point(sign, t);
  return { x, z, sign, yaw: Math.atan2(curve(sign, t + 0.5) - curve(sign, t - 0.5), 1), type: 0 };
}
export function trenchSlot(sign, index, seat, assault = false) {
  // Attackers clear the bay from between the defenders' firing steps.
  const t = bays[index] + (seat - 1.5) * 1.8 + (assault ? 0.9 : 0);
  return point(sign, t, sign * ((seat % 2) * 0.46 - 0.31));
}
// The road through the centre and the tops of the banks are outside the cut.
export function onTrenchFloor(x, z, side) {
  const t = z - cz;
  return ends.some(([a, b]) => t >= a && t <= b) && abs(x - curve(side, t)) <= 1.65;
}
export function nearTrench(x, z, padding = 0) {
  return (
    abs(x - cx) < 34 + padding &&
    abs(z - cz) < 119 + padding &&
    sides.some((s) => abs(x - curve(s, z - cz)) < 3.6 + padding)
  );
}
// Make the cut in the same heightfield that contacts, feet and bodies sample.
// Keep the earth floor continuous through the entrances.
export function excavate(x, z, base, original) {
  const t = z - cz;
  const blend = smoothstep(7, 13, abs(t)) * (1 - smoothstep(113, 121, abs(t)));
  if (!blend) return original;
  const s = x < cx ? -1 : 1,
    mid = curve(s, t);
  const flat = 0.25 * (base(curve(s, t - 3), z - 3) + base(curve(s, t + 3), z + 3)) + 0.5 * base(mid, z) - 0.29;
  return original + (flat - original) * blend * (1 - smoothstep(2.35, 6.7, abs(x - mid)));
}

// Route through cuts in the bank. Sample curved corridors rather than
// sending a section along a chord through the timber lining.
function crossing(s, from, to) {
  const ta = from[1] - cz,
    tb = to[1] - cz;
  const u = from[0] - curve(s, ta),
    v = to[0] - curve(s, tb);
  const strip = (d) => (abs(d) < 1.4 ? 0 : Math.sign(d));
  const a = strip(u),
    b = strip(v);
  const path = [];
  function follow(start, end, side) {
    const count = Math.ceil(abs(end[1] - start[1]) / 2);
    for (let j = 1; j < count; j++) {
      const f = j / count,
        t = start[1] - cz + (end[1] - start[1]) * f;
      const x = start[0] + (end[0] - start[0]) * f;
      const diff = x - curve(s, t);
      if (side === 0) path.push(point(s, t, min(0.67, max(-0.67, diff))));
      else if (!open(t) && side * diff < 4.4) path.push(point(s, t, side * 4.4));
    }
    path.push(end);
  }
  if (a === b) {
    if (a !== 0 && (min(abs(u), abs(v)) > 19 || max(ta, tb) < -117 || min(ta, tb) > 119)) return [to];
    follow(from, to, a);
  } else {
    const ideal = a === 0 ? ta : b === 0 ? tb : ta + ((tb - ta) * abs(u)) / (abs(u) + abs(v));
    const cut = open(ideal)
      ? ideal
      : [-117, -8, 8, 119, ...gates].reduce((p, t) => (abs(t - ideal) < abs(p - ideal) ? t : p));
    const enter = point(s, cut, a * 4.4),
      exit = point(s, cut, b * 4.4);
    follow(from, enter, a);
    path.push(exit);
    follow(exit, to, b);
  }
  return path;
}
export function trenchPath(from, to) {
  const line = from[0] < to[0] ? sides : [1, -1];
  let points = [from, to];
  for (const s of line) {
    const next = [from];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      if (Math.max(s * (a[0] - cx), s * (b[0] - cx)) < 9) {
        next.push(b);
        continue;
      }
      for (const p of crossing(s, a, b)) if (distance(next.at(-1), p) > 0.001) next.push(p);
    }
    points = next;
  }
  return points.slice(1);
}

// Keep falling bodies on their side of the revetment.
export function wallContact(p, prior, r) {
  if (!nearTrench(p[0], p[2], 0.5)) return;
  const t = p[2] - cz;
  if (open(t)) return;
  const s = p[0] < cx ? -1 : 1,
    x = curve(s, t),
    u = p[0] - x;
  if (abs(u) < 1.42 - r || abs(u) > 3.52 + r) return;
  const side = Math.sign(u);
  const d = side * (prior[0] - curve(s, prior[2] - cz));
  p[0] = x + side * (d < 2.4 ? 1.42 - r : 3.52 + r);
  prior[0] = p[0];
}

export function earthworks(mesh, height) {
  const { add, beam } = mesh;
  const rand = mulberry32(838),
    pick = (a) => a[Math.floor(rand() * a.length)];
  const timber = [0x4e3b2e, 0x775944, 0x584738, 0x5e493a];
  const bags = [0xa49474, 0x81775e, 0x938265, 0x766e5b];
  for (const s of sides)
    for (const [start, end] of ends) {
      for (let t = start; t < end; t++) {
        if (gap(t + 0.5)) continue;
        const x = curve(s, t),
          next = curve(s, t + 1),
          yaw = Math.atan2(next - x, 1);
        const z = cz + t,
          mid = (next + x) / 2,
          slope = height(next, z + 1) - height(x, z);
        const y = height(mid, z + 0.5),
          span = hypot(1, next - x);
        for (const edge of sides) {
          const at = (u, h) => [curve(s, t + u) + edge * 1.72, height(curve(s, t + u), z + u) + h, z + u];
          for (let j = 0; j < 4; j++)
            beam(at(-0.03, 0.095 + j * 0.214), at(1.03, 0.095 + j * 0.214), 0.19, 0.224, pick(timber), 18, "round");
          if (t % 2 === 0 || gap(t - 0.5))
            beam(at(0, -0.24), at(0, 0.92 + rand() * 0.16), 0.19, 0.21, pick(timber), 18, "round");
          const shoulder = mid + edge * 2.59,
            base = height(shoulder, z + 0.5);
          add(
            "bank",
            shoulder,
            (base + y) * 0.5 - 0.17,
            z + 0.5,
            1.81,
            1.76 + rand() * 0.18,
            span + 0.56,
            0x594531,
            yaw + (edge < 0 ? Math.PI : 0),
            0,
            -slope * edge,
            1.1,
          );
          const outward = mid + edge * 3.1;
          add(
            "bank",
            outward,
            height(outward, z + 0.5) + 0.37,
            z + 0.5,
            1.36,
            0.63 + rand() * 0.32,
            span + 0.49,
            0x685439,
            yaw + 0.13 * rand() + (edge < 0 ? Math.PI : 0),
            0.16,
            -slope * edge,
            1.17,
          );
          for (let row = 0; row < 2; row++) {
            const f = 0.37 + 0.22 * row + 0.08 * rand();
            const bag = at(f, 0.75 + row * 0.23 + rand() * 0.058);
            add(
              "pad",
              bag[0] + edge * (0.24 + 0.14 * rand()),
              bag[1],
              bag[2],
              0.61 + rand() * 0.12,
              0.308,
              span * (1.02 + rand() * 0.09),
              pick(bags),
              yaw + rand() * 0.12 - 0.06,
              rand() * 0.14 - 0.07,
              -slope / span,
              1.64,
            );
          }
        }
      }
    }
}

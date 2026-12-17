import { hamlets } from "./hamlets.js";
import { clamp, mulberry32, smoothstep } from "./gl-utils.js";
import { keys, routes, sectors, hq, west } from "./routes.js";
import { works } from "./fieldworks.js";
import { batch } from "./primitives.js";
const { sin, cos, hypot, floor, max, min, PI } = Math;
const river = (z) => 1720 + 190 * sin(0.003 * z) + 65 * sin(0.0106 * z) + 31 * cos(0.017 * z);
const stride = 20,
  cols = 500,
  rows = 400;
const samples = new Float32Array((cols + 1) * (rows + 1));
for (let j = 0; j <= rows; j++)
  for (let i = 0; i <= cols; i++) {
    const x = i * stride - 2000,
      z = j * stride - 2000;
    const valley = smoothstep(55, 650, Math.abs(x - river(z)));
    const ridge =
      sin(x * 0.004 + z * 0.003) +
      0.57 * cos(x * 0.011 - z * 0.006) +
      0.22 * sin(z * 0.029 + x * 0.015) +
      0.08 * cos(z * 0.051 - x * 0.022);
    const mass = 59 + 22 * sin(x * 0.0033 - z * 0.00072) + 19 * sin(z * 0.0031);
    const hill = mass + ridge * (10 + 14 * smoothstep(0, 2300, Math.abs(z - 2000)));
    samples[j * (cols + 1) + i] = valley * hill;
  }
function baseHeight(x, z) {
  const a = clamp((x + 2000) / stride, 0, cols - 0.001),
    b = clamp((z + 2000) / stride, 0, rows - 0.001);
  const u = floor(a),
    v = floor(b),
    f = a - u,
    g = b - v,
    i = v * (cols + 1) + u;
  const x0 = samples[i],
    x1 = samples[i + 1],
    y0 = samples[i + cols + 1],
    y1 = samples[i + cols + 2];
  return f + g < 1 ? x0 + f * (x1 - x0) + g * (y0 - x0) : y1 + (1 - f) * (y0 - y1) + (1 - g) * (x1 - y1);
}
// Only shell-torn fields need sub-metre relief. A one-metre grid stitches
// to the same triangles as the twenty-metre map at the edge of each tile.
const patches = new Map(),
  craters = [];
const tileAt = (x, z) => floor(z / stride) * cols + floor(x / stride);
function sculpt() {
  const random = mulberry32(331);
  for (const key of keys) {
    const [cx, cz] = sectors[key].at;
    for (let i = 0; i < 60; i++) {
      const radius = 1.36 + random() ** 1.5 * 4.68;
      const x = cx + (random() - 0.5) * (i < 15 ? 83 : 335),
        z = cz + (random() - 0.5) * (i < 15 ? 79 : 269);
      if (nearRoad(x, z, 5 + radius)) continue;
      craters.push([x, z, radius]);
      const margin = radius * 1.72;
      for (let j = floor((z - margin) / stride); j <= floor((z + margin) / stride); j++)
        for (let i = floor((x - margin) / stride); i <= floor((x + margin) / stride); i++) {
          const tile = j * cols + i;
          const values = patches.get(tile) || new Float32Array(21 * 21);
          for (let b = 0; b <= stride; b++)
            for (let a = 0; a <= stride; a++) {
              const px = i * stride + a,
                pz = j * stride + b;
              const irregular = 0.082 * sin(px * 7.71 + pz * 13.4) + 0.107 * sin(0.66 * px + 1.3 * pz);
              const d = hypot(px - x, pz - z) / radius;
              const pit = 1 - smoothstep(0.03, 0.94, d + irregular);
              const lip = 1 - smoothstep(0.03, 0.48, Math.abs(d - 0.97 + irregular));
              values[b * 21 + a] += min(2.35, radius * 0.61) * (0.26 * lip * (1 + irregular * 2.7) - pit);
            }
          patches.set(tile, values);
        }
    }
  }
}
function offset(x, z) {
  const values = patches.get(tileAt(x, z));
  if (!values) return 0;
  const i = (floor(x) % stride) + 21 * (floor(z) % stride),
    a = x - floor(x),
    b = z - floor(z);
  return a + b < 1
    ? values[i] * (1 - a - b) + values[i + 1] * a + values[i + 21] * b
    : values[i + 22] * (a + b - 1) + values[i + 1] * (1 - b) + values[i + 21] * (1 - a);
}
export function height(x, z) {
  return baseHeight(x, z) + offset(x, z);
}
export function relief() {
  const vertices = [],
    indices = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const x = i * stride - 2000,
        z = j * stride - 2000,
        k = j * (cols + 1) + i;
      const vx = i === 0 ? -22000 : i === cols ? 28000 : x;
      const vz = j === 0 ? -22000 : j === rows ? 26000 : z;
      vertices.push(
        vx,
        samples[k],
        vz,
        (height(x - stride, z) - height(x + stride, z)) / 40,
        1,
        (height(x, z - stride) - height(x, z + stride)) / 40,
      );
      if (i < cols && j < rows && !patches.has(tileAt(x, z)))
        indices.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
    }
  for (const [tile, values] of patches) {
    const x = (tile % cols) * stride,
      z = floor(tile / cols) * stride;
    for (let j = 0; j <= stride; j++)
      for (let i = 0; i <= stride; i++) {
        const k = vertices.length / 6,
          a = x + i,
          b = z + j;
        const dx = height(a - 1, b) - height(a + 1, b),
          dz = height(a, b - 1) - height(a, b + 1);
        const scale = (1 + min(1, Math.abs(values[j * 21 + i]) * 2.4)) / hypot(dx, 2, dz);
        vertices.push(a, height(a, b), b, dx * scale, 2 * scale, dz * scale);
        if (i < stride && j < stride) indices.push(k, k + 21, k + 1, k + 1, k + 21, k + 22);
      }
  }
  return { vertices, indices };
}

const roads = keys.flatMap((k) => [routes[k].blue.points, routes[k].red.points]);
roads.push(
  [sectors.A.at, [3030, 1360], sectors.B.at, [2870, 2780], sectors.C.at],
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
const segments = roads.flatMap((r) =>
  r.slice(1).map(([x, z], i) => {
    const [a, b] = r[i],
      l = hypot(x - a, z - b);
    return [a, b, (x - a) / l, (z - b) / l, l];
  }),
);
export function nearbyRoads(x, z) {
  const ranked = segments.map(([a, b, c, s, l]) => {
    const f = clamp((x - a) * c + (z - b) * s, 0, l);
    return { d: hypot(x - a - c * f, z - b - s * f), r: [a, b, c * l, s * l] };
  });
  return ranked
    .sort((a, b) => a.d - b.d)
    .slice(0, 8)
    .flatMap((p) => p.r);
}
function nearRoad(x, z, width) {
  return segments.some(([a, b, c, s, l]) => {
    const dx = x - a,
      dz = z - b,
      t = dx * c + dz * s;
    return t >= -width && t <= l + width && Math.abs(dx * s - dz * c) < width;
  });
}
sculpt();
function line(ctx, points, color, w) {
  ctx.beginPath();
  for (const p of points) ctx.lineTo(...p);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}
function farm(c, rng) {
  c.fillStyle = "#c4ced0";
  c.fillRect(-2400, -2100, 11000, 8800);
  c.save();
  c.translate(2900, 1970);
  c.rotate(-0.27);
  for (let z = -5800; z < 5800; ) {
    const h = 140 + rng() * 370;
    for (let x = -6700; x < 6700; ) {
      const w = 145 + rng() * 620;
      c.fillStyle = ["#e1e2dd", "#bfc9cc", "#ced3d3", "#c9d0ce", "#cdd2d3", "#d4d7d4", "#b4c0c3"][floor(rng() * 7)];
      c.fillRect(x + 5, z + 3, w - 7, h - 6);
      c.fillStyle = "#655d4d0e";
      if (rng() < 0.73) for (let k = 4; k < h - 5; k += 9) c.fillRect(x + 5, z + k, w - 7, 3);
      c.fillStyle = "#4a535246";
      if (rng() < 0.54) c.fillRect(x + 4, z + 1, w - 11, 4);
      for (let k = 0; k < 4; k++) {
        c.fillStyle = "#ebf6f818";
        c.fillRect(x + rng() * w * 0.26, z + rng() * h, w * 0.66, 4 + rng() * 12);
      }
      x += w;
    }
    z += h;
  }
  c.restore();
}
export function landscape() {
  const rng = mulberry32(753),
    texture = document.createElement("canvas");
  texture.width = 4096;
  texture.height = 3072;
  const c = texture.getContext("2d");
  c.scale(0.5, 0.5);
  c.translate(1096, 1072);
  farm(c, rng);
  const trees = [],
    houses = [],
    smoke = [],
    objects = batch();
  const { add, beam } = objects;

  for (let i = 0; i < 190; i++) {
    const x = rng() * 8500 - 1250,
      z = rng() * 6500 - 1250;
    const grad = c.createRadialGradient(x, z, 0, x, z, 100 + rng() * 640);
    grad.addColorStop(0, i % 3 ? "#faffff8f" : "#4f5c6445");
    grad.addColorStop(1, "#e1eff200");
    c.fillStyle = grad;
    c.fillRect(x - 800, z - 800, 1600, 1600);
  }
  const water = [];
  for (let z = -1800; z < 6200; z += 7) water.push([river(z), z]);
  for (const [w, color] of [
    [110, "#91a7ab"],
    [89, "#dbe1e3"],
    [70, "#768f99"],
    [58, "#536e7b"],
    [45, "#607c89"],
  ])
    line(c, water, color, w);
  for (let i = 0; i < 1200; i++) {
    const z = rng() * 5600 - 800,
      x = river(z) + rng() * 63 - 31;
    c.fillStyle = "#e1eff45c";
    c.fillRect(x, z, rng() * 8, rng() * 6);
  }
  for (const p of roads)
    for (const [w, color] of [
      [34, "#c4c6bf"],
      [24, "#b2aea1"],
      [16, "#837d73"],
      [12, "#989287"],
      [6, "#a9a69c"],
    ])
      line(c, p, color, w);
  for (const [a, b, dx, dz, l] of segments) {
    for (let t = 18; t < l; t += 51) {
      const x = a + dx * t,
        z = b + dz * t;
      if (Math.abs(x - river(z)) < 35) {
        const yaw = Math.atan2(-dz, dx);
        add("box", x, -0.55, z, 56, 1.3, 18, 0x645d51, yaw);
        for (const s of [-1, 1]) add("box", x - dz * s * 8, 1, z + dx * s * 8, 56, 1.45, 0.55, 0x675e55, yaw);
      } else {
        const u = x - dz * 11,
          v = z + dx * 11;
        add("box", u, height(u, v) + 1.4, v, 0.36, 3.8, 0.34, 0x554f41);
        add("box", u, height(u, v) + 3.3, v, 0.47, 0.4, 0.45, 0xf4f9ef);
      }
    }
  }
  // Thousands of conifers share the same positions at every flight altitude.
  function fir(x, z, h) {
    if (nearRoad(x, z, 17) || Math.abs(x - river(z)) < 47) return;
    const y = height(x, z);
    trees.push([x, y, z, h]);
    c.fillStyle = "#3448455b";
    c.beginPath();
    c.arc(x, z, h * 0.42, 0, 2 * PI);
    c.fill();
    c.fillStyle = "#3543584c";
    c.beginPath();
    c.ellipse(x + h * 0.45, z + h * 0.26, h * 0.92, h * 0.21, 0.55, 0, 2 * PI);
    c.fill();
  }
  const belts = [
    [180, 560, 1220, 690],
    [2490, 50, 780, 380],
    [4720, 440, 960, 525],
    [6020, 1100, 640, 890],
    [2130, 1520, 545, 260],
    [3350, 1390, 635, 230],
    [1480, 2580, 440, 500],
    [3500, 2570, 670, 350],
    [5660, 3370, 1100, 840],
    [1000, 3780, 1160, 455],
    [3970, 3980, 820, 510],
    [-510, 2430, 640, 1200],
    [2960, 4900, 2350, 710],
    [4080, -600, 1050, 910],
  ];
  for (const [a, b, w, d] of belts) {
    for (let i = 0; i < 100; i++) {
      const angle = rng() * 6.28,
        dist = Math.sqrt(rng()) * (0.85 + 0.22 * sin(angle * 5));
      const cx = a + cos(angle) * w * dist,
        cz = b + sin(angle) * d * dist;
      const r = 50 + rng() * 140;
      const shade = c.createRadialGradient(cx, cz, 0, cx, cz, r);
      shade.addColorStop(0, "#253b3c9b");
      shade.addColorStop(1, "#46585600");
      c.fillStyle = shade;
      c.fillRect(cx - r, cz - r, r * 2, r * 2);
      for (let j = 0; j < 14; j++) {
        const t = rng() * 6.28,
          q = Math.sqrt(rng()) * r;
        fir(cx + cos(t) * q, cz + sin(t) * q, 11 + rng() * 19);
      }
    }
  }
  for (let z = -500; z < 4650; z += 6) fir(river(z) + (rng() < 0.5 ? 1 : -1) * (55 + rng() * 75), z, 8 + rng() * 13);
  for (let i = 0; i < 180; i++) {
    const x = rng() * 7100 - 500,
      z = rng() * 5100 - 500,
      dir = (rng() < 0.5 ? 0 : PI / 2) - 0.27;
    for (let j = 0; j < 15; j++) {
      const d = rng() * 280;
      fir(x + cos(dir) * d + rng() * 14, z + sin(dir) * d + rng() * 14, 8 + rng() * 14);
    }
  }
  const scatter = mulberry32(5974);
  const villages = [
    [...hq, 65],
    [...west, 56],
    [...sectors.C.at, 93],
    [...sectors.B.at, 0],
    [4090, 3020, 28],
    [1160, 2740, 23],
    [3820, 720, 16],
    [1320, 1040, 20],
    [5150, 1640, 22],
    [3810, 2740, 18],
  ];
  for (const [cx, cz, n] of villages) {
    const angle = rng() * 0.75 - 0.38;
    const sector = keys.find((k) => sectors[k].at[0] === cx);
    const lots = hamlets[sector] || [];
    for (let i = 0; i < n + lots.length; i++) {
      const u = ((i % 10) - 5) * 43 + rng() * 10,
        v = (floor(i / 10) - floor(n / 20)) * 57 + rng() * 9;
      let x = cx + u * cos(angle) - v * sin(angle),
        z = cz + u * sin(angle) + v * cos(angle);
      if (i < n && (nearRoad(x, z, 27) || Math.abs(x - river(z)) < 75 || hypot(cx - x, cz - z) < (sector ? 165 : 68)))
        continue;
      let w = 12 + rng() * 13,
        d = 8 + rng() * 6,
        h = 4 + rng() * 5,
        yaw = -angle + (scatter() < 0.4 ? PI / 2 : 0) + 0.34 * (scatter() - 0.5);
      if (i >= n) ({ x, z, w, d, h, yaw } = lots[i - n]);
      const y = height(x, z);
      const roof = scatter() < 0.25 ? 0x604840 : scatter() < 0.4 ? 0x87969a : 0xbfcaca;
      const yard = x + 15;
      if (i % 4) {
        for (let j = 0; j < 4; j++) fir(x - 19 + scatter() * 7, z + scatter() * 25 - 4, 9 + scatter() * 13);
        for (let j = 0; j < 10; j++) {
          const a = yard - 25 + j * 3,
            b = z + 18,
            h0 = height(a, b);
          add("box", a, h0 + 0.65, b, 0.25, 1.6, 0.25, 0x645139);
          add("box", a, h0 + 0.89, b, 3.2, 0.51, 0.18, 0x9a8b75);
        }
      }
      if (!sector && scatter() < 0.5) {
        const bx = x + 15,
          bz = z - 14;
        add("box", bx, height(bx, bz) + 1, bz, 7, 4.2, 5, 0x79675c, yaw);
        add("box", bx, height(bx, bz) + 3.3, bz, 7.8, 0.56, 6, 0xb5bdc2, yaw, 0, 0.13);
      }
      line(
        c,
        [
          [x, z],
          [x + 10, z + 16],
          [x + 36, z + 24],
        ],
        "#958e812f",
        5,
      );
      const color = [0x806854, 0x886553, 0x5c6461, 0x867869][i % 4];
      houses.push([x, z, hypot(w, d) * 0.51]);
      for (let j = 0; j < 7; j++) {
        add("box", x, y + h + 0.15 + j * 0.37, z, w, 0.46, d * (1 - j / 7), color, yaw);
      }
      add("box", x, y + 0.17, z, w + 0.47, 1.3, d + 0.47, 0x645c54, yaw);
      add("box", x, y + h + 2.85, z, w + 1.75, 0.41, 0.58, roof, yaw);
      add("box", x, y + h * 0.38 - 1, z, w, h * 1.24 + 2, d, color, yaw);
      for (const s of [-1, 1]) {
        add(
          "box",
          x + sin(yaw) * d * 0.25 * s,
          y + h + 1.55,
          z + cos(yaw) * d * 0.25 * s,
          w + 1.7,
          0.74,
          d * 0.61,
          roof,
          yaw,
          0,
          s * 0.44,
        );
        const wall = (u, v, w0, h0, d0, tint) =>
          add(
            "box",
            x + cos(yaw) * u + sin(yaw) * (d + 0.38) * s * 0.5,
            y + v,
            z - sin(yaw) * u + cos(yaw) * (d + 0.38) * s * 0.5,
            w0,
            h0,
            d0,
            tint,
            yaw,
          );
        wall(w * 0.15, 1.55, 1.5, 3.8, 0.31, 0x53463b);
        wall(w * 0.15, 3.53, 2.1, 0.24, 1.4, roof);
        wall(0, h - 0.08, w + 1, 0.34, 0.45, 0x46433c);
        for (const k of [-0.3, 0, 0.3]) {
          wall(w * k, 2.01, 2.4, 0.22, 0.52, 0xc0c1ba);
          wall(w * k, 3.14, 0.12, 2.35, 0.17, 0x9a8f79);
          wall(w * k, 3.14, 2.2, 0.12, 0.17, 0x9a8f79);
          add(
            "box",
            x + cos(yaw) * w * k + sin(yaw) * d * 0.5 * s,
            y + 3.1,
            z - sin(yaw) * w * k + cos(yaw) * d * 0.5 * s,
            2.1,
            2.3,
            0.27,
            i % 3 ? 0x2a373a : 0xfbb760,
            yaw,
          );
        }
      }
      const chimneyX = x + cos(yaw) * w * 0.27,
        chimneyZ = z - sin(yaw) * w * 0.27;
      add("box", chimneyX, y + h + 2, chimneyZ, 1.48, 5, 1.5, 0x5a4f49, yaw);
      if (i % 11 === 2) smoke.push([chimneyX, y + h + 4, chimneyZ, 6]);
      c.fillStyle = "#41505772";
      c.fillRect(x - w * 0.5, z - d * 0.5, w + 10, d + 7);
    }
  }
  // Revetments, parapets and dugouts at the northern sector.
  const [a, b] = sectors.A.at;
  for (const side of [-1, 1]) {
    const curve = (t) => a + side * (21 + 5.25 * sin(t * 0.097 + side) + 2 * sin(t * 0.177));
    for (let i = 0; i < 90; i++) {
      const t = -115 + i * 2.6,
        x = curve(t),
        z = b + t,
        y = height(x, z);
      if (Math.abs(t) < 10) continue;
      const dx = curve(t + 1.3) - curve(t - 1.3),
        yaw = Math.atan2(dx, 2.6),
        span = hypot(dx, 2.6);
      add("box", x, y + 0.03, z, 3.6, 0.24, span + 0.5, 0x544538, yaw);
      for (const s of [-1, 1]) {
        const u = x + s * cos(yaw) * 1.8,
          v = z - s * sin(yaw) * 1.8;
        add("box", u, y + 0.1, v, 0.36, 1.65, span + 0.64, 0x625040, yaw);
        add("round", u, y + 0.3, v, 0.26, 1.7, 0.26, 0x775e44);
        add("pad", u + s * 0.6, y + 0.37, v, 2.35, 1.67, span + 0.74, 0x95836b, yaw);
        add("pad", u + s * 0.73, y + 1.05, v, 2.06, 0.53, span + 0.71, 0xd1d7d2, yaw);
        for (let j = 0; j < 3; j++) {
          add(
            "pad",
            u + sin(yaw) * (j - 1) * 0.86,
            y + 1.04 + scatter() * 0.31,
            v + cos(yaw) * (j - 1) * 0.86,
            0.68,
            0.38,
            0.95,
            0xa9a48a,
            yaw + scatter() * 0.16,
          );
        }
      }
      if (i % 19 === 4) {
        const x0 = x + side * 6.4;
        add("box", x0, y + 0.34, z, 8.7, 2.47, 6.65, 0x544d42, yaw);
        add("box", x0, y + 1.8, z, 9.3, 0.58, 7.38, 0xc3cbc7, yaw);
        add("box", x0 - side * 4.29 * cos(yaw), y + 1, z + side * 4.29 * sin(yaw), 0.4, 0.51, 3.9, 0x171e20, yaw);
      }
    }
  }
  for (const key of keys) {
    const [cx, cz] = sectors[key].at;
    for (let i = 0; i < 58; i++) {
      const x = cx + scatter() * 310 - 155,
        z = cz + scatter() * 287 - 144;
      if (nearRoad(x, z, 16)) continue;
      if (i % 3 === 0) fir(x, z, 9 + scatter() * 13);
      else
        for (let j = 0; j < 12; j++) {
          const a = x + scatter() * 5,
            b = z + scatter() * 6,
            v = height(a, b);
          beam([a, v, b], [a + scatter() - 0.5, v + 0.5 + scatter() * 2, b + scatter() - 0.5], 0.15, 0.12, 0x675644);
        }
    }
  }
  for (let i = 0; i < 160; i++) {
    const x = 1750 + rng() * 1720,
      z = 200 + rng() * 3500;
    if (nearRoad(x, z, 21)) continue;
    c.fillStyle = "#4a3e344a";
    c.beginPath();
    c.arc(x, z, 6 + rng() * 16, 0, PI * 2);
    c.fill();
  }
  const cover = batch();
  works(cover, trees, craters, height, nearRoad);
  const forest = batch();
  const clear = trees.filter(
    ([x, , z, h]) => !houses.some(([a, b, r]) => Math.abs(a - x) < 25 && Math.hypot(x - a, z - b) < r + 0.16 * h),
  );
  for (const [x, y, z, h] of clear) {
    const color = h > 22 ? 0x284344 : 0x385350;
    forest.add("cone", x, y + h * 0.48, z, h * 0.59, h * 0.98, h * 0.59, color);
    forest.add("cone", x, y + h * 0.7, z, h * 0.44, h * 0.71, h * 0.44, 0x819896);
  }
  return { texture, cover: cover.data, objects: objects.data, forest: forest.data, trees: clear, smoke };
}

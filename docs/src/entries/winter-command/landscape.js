import { excavate, earthworks, nearTrench } from "./trench.js";
import { hamlets } from "./hamlets.js";
import { clamp, mulberry32, smoothstep } from "./gl-utils.js";
import { landmarks as keys, roads, sectors, hq, west } from "./routes.js";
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
export function baseHeight(x, z) {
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
// The metre grid stays resident. Each hit replaces only the tiles within
// reach of its rim and the one-metre stencil used to compute normals.
export function relief() {
  const margin = 2000 / stride,
    base = (cols + 1) * (rows + 1),
    tileSize = (stride + 1) ** 2;
  const slots = new Map();
  const vertices = new Float32Array(6 * (base + tileSize * patches.size));
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const x = i * stride - 2000,
        z = j * stride - 2000,
        k = j * (cols + 1) + i;
      vertices[k * 6] = i === 0 ? -22000 : i === cols ? 28000 : x;
      vertices[k * 6 + 1] = samples[k];
      vertices[k * 6 + 2] = j === 0 ? -22000 : j === rows ? 26000 : z;
      vertices[k * 6 + 3] = (height(x - stride, z) - height(x + stride, z)) / 40;
      vertices[k * 6 + 4] = 1;
      vertices[k * 6 + 5] = (height(x, z - stride) - height(x, z + stride)) / 40;
    }
  function fill(tile, sample, out) {
    const row = floor((tile + margin) / cols),
      z = row * stride,
      x = (tile - row * cols) * stride;
    const dirt = scars.get(tile) ?? patches.get(tile);
    for (let j = 0; j <= stride; j++)
      for (let i = 0; i <= stride; i++) {
        const a = x + i,
          b = z + j,
          n = j * 21 + i;
        const dx = sample(a - 1, b) - sample(a + 1, b),
          dz = sample(a, b - 1) - sample(a, b + 1);
        // Spread loose earth past the lip without changing walkable height.
        let stain = Math.abs(dirt?.[n] ?? 0) * 2.4;
        if (dirt && stain < 1 && i > 0 && j > 0 && i < stride && j < stride) {
          const neighbour = max(
            Math.abs(dirt[n - 1]),
            Math.abs(dirt[n + 1]),
            Math.abs(dirt[n - 21]),
            Math.abs(dirt[n + 21]),
          );
          stain = max(stain, min(0.7, neighbour) * (0.58 + 0.33 * sin(a * 12.7 + b * 17.3)));
        }
        const scale = (1 + min(1, stain)) / hypot(dx, 2, dz);
        out[6 * n] = a;
        out[6 * n + 1] = sample(a, b);
        out[6 * n + 2] = b;
        out[6 * n + 3] = dx * scale;
        out[6 * n + 4] = 2 * scale;
        out[6 * n + 5] = dz * scale;
      }
  }
  for (const tile of patches.keys()) {
    const start = base + slots.size * tileSize;
    slots.set(tile, start);
    fill(tile, height, vertices.subarray(start * 6, (start + tileSize) * 6));
  }
  let previous = null,
    region,
    indices;
  const changed = new Set();
  let extra = 96;
  const capacity = () => vertices.length + extra * tileSize * 6;
  function update(impacts, sample, write, resize) {
    if ((impacts.at(-1) ?? null) === previous) return;
    const first = previous ? impacts.indexOf(previous) : -1;
    if (previous && first < 0) {
      for (const tile of changed) {
        const start = slots.get(tile);
        if (patches.has(tile)) write(start * 6, vertices.subarray(start * 6, (start + tileSize) * 6));
        else slots.delete(tile);
      }
      changed.clear();
      region = null;
    }
    const dirty = new Set();
    for (let k = first + 1; k < impacts.length; k++)
      for (const p of impacts[k].points) {
        for (let j = floor((p.z - 7) / stride); j <= floor((p.z + 7) / stride); j++)
          for (let i = floor((p.x - 7) / stride); i <= floor((p.x + 7) / stride); i++) dirty.add(j * cols + i);
      }
    for (const tile of dirty) {
      if (!slots.has(tile)) {
        slots.set(tile, base + slots.size * tileSize);
        region = null;
      }
    }
    // Impacts from either army can exhaust the initially reserved tiles.
    // Restore every existing crater after reallocating the GPU buffer.
    const needed = slots.size - patches.size;
    if (needed > extra) {
      while (needed > extra) extra *= 2;
      if (resize) {
        resize(capacity(), vertices);
        for (const tile of changed) dirty.add(tile);
      }
    }
    for (const tile of dirty) {
      const data = new Float32Array(tileSize * 6);
      fill(tile, sample, data);
      write(slots.get(tile) * 6, data);
      changed.add(tile);
    }
    previous = impacts.at(-1) ?? null;
  }
  function select(area) {
    if (region === area) return null;
    region = area;
    const start = (x, n) => clamp(floor((x + 2000) / stride), 0, n - 1);
    const i0 = start(area.x - area.radius, cols),
      i1 = start(area.x + area.radius, cols);
    const j0 = start(area.z - area.radius, rows),
      j1 = start(area.z + area.radius, rows);
    const count = 6 * ((i1 - i0 + 1) * (j1 - j0 + 1) + slots.size * stride * stride);
    if (!indices || indices.length < count) indices = new Uint32Array(count);
    let pos = 0;
    function quad(k, width) {
      indices[pos++] = k;
      indices[pos++] = k + width;
      indices[pos++] = k + 1;
      indices[pos++] = k + 1;
      indices[pos++] = k + width;
      indices[pos++] = k + width + 1;
    }
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const key = (j - margin) * cols + i - margin;
        const fine = slots.get(key);
        if (fine === undefined) quad(j * (cols + 1) + i, cols + 1);
        else for (let v = 0; v < stride; v++) for (let u = 0; u < stride; u++) quad(fine + v * 21 + u, 21);
      }
    return indices.subarray(0, pos);
  }
  return {
    vertices,
    get capacity() {
      return capacity();
    },
    update,
    select,
  };
}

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
export function nearRoad(x, z, width) {
  return segments.some(([a, b, c, s, l]) => {
    const dx = x - a,
      dz = z - b,
      t = dx * c + dz * s;
    return t >= -width && t <= l + width && Math.abs(dx * s - dz * c) < width;
  });
}
sculpt();
// Add fine terrain tiles under both northern firing lines. The ground
// mesh and the collision queries interpolate the same vertices.
const [tx, tz] = sectors.F2.at;
const scars = new Map();
for (let z = tz - 140; z < tz + 140; z += stride)
  for (let x = tx - 40; x < tx + 40; x += stride) {
    const tile = tileAt(x, z),
      values = patches.get(tile) ?? new Float32Array(21 * 21);
    scars.set(tile, values.slice());
    for (let j = 0; j <= stride; j++)
      for (let i = 0; i <= stride; i++) {
        const base = baseHeight(x + i, z + j);
        values[j * 21 + i] = excavate(x + i, z + j, baseHeight, base + values[j * 21 + i]) - base;
      }
    patches.set(tile, values);
  }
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
  const scene = worldGeometry();
  for (const [x, z, r] of scene.shade) {
    const shade = c.createRadialGradient(x, z, 0, x, z, r);
    shade.addColorStop(0, "#253b3c9b");
    shade.addColorStop(1, "#46585600");
    c.fillStyle = shade;
    c.fillRect(x - r, z - r, r * 2, r * 2);
  }
  for (const [x, , z, h] of scene.trees) {
    c.fillStyle = "#3448455b";
    c.beginPath();
    c.arc(x, z, h * 0.42, 0, 2 * PI);
    c.fill();
    c.fillStyle = "#3543584c";
    c.beginPath();
    c.ellipse(x + h * 0.45, z + h * 0.26, h * 0.92, h * 0.21, 0.55, 0, 2 * PI);
    c.fill();
  }
  for (const [x, z, w, d] of scene.lots) {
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
    c.fillStyle = "#41505772";
    c.fillRect(x - w * 0.5, z - d * 0.5, w + 10, d + 7);
  }
  // Blend the churned fields into the surrounding snow at map scale.
  // Keep the scatter independent of the simulation and the forest layout.
  const scatter = mulberry32(35021);
  for (const [x, z, r] of scene.dirt) {
    c.save();
    c.translate(x, z);
    c.rotate(scatter() * PI);
    c.scale(1.13, 0.53 + 0.34 * scatter());
    for (let i = 0; i < 32; i++) {
      const a = scatter() * 2 * PI,
        d = r * scatter();
      const u = d * cos(a),
        v = d * sin(a);
      const size = r * (0.09 + 0.48 * scatter());
      const stain = c.createRadialGradient(u, v, 0, u, v, size);
      stain.addColorStop(0, "#503c2c52");
      stain.addColorStop(1, "#68574500");
      c.fillStyle = stain;
      c.fillRect(u - size, v - size, 2 * size, 2 * size);
    }
    c.restore();
  }
  return { ...scene, texture };
}

// Keep geometry independent of canvas creation and texture random draws.
let world;
export function worldGeometry() {
  if (world) return world;
  const rng = mulberry32(3618778562);
  const trees = [],
    houses = [],
    lotsOnMap = [],
    dirt = [],
    shade = [],
    smoke = [],
    objects = batch();
  const { add, beam } = objects;
  for (const [a, b, dx, dz, l] of segments) {
    let prevPole = null;
    const roadYaw = Math.atan2(-dz, dx);
    for (let t = 18; t < l; t += 51) {
      const x = a + dx * t,
        z = b + dz * t;
      if (Math.abs(x - river(z)) < 35) {
        prevPole = null;
        add("box", x, -0.55, z, 56, 1.3, 18, 0x645d51, roadYaw);
        for (const s of [-1, 1]) add("box", x - dz * s * 8, 1, z + dx * s * 8, 56, 1.45, 0.55, 0x675e55, roadYaw);
      } else {
        const u = x - dz * 11,
          v = z + dx * 11,
          gy = height(u, v);
        // Round weathered timber utility pole keeping the exact original lower-trunk collision box for navigation.js.
        add("bark", u, gy + 1.4, v, 0.36, 3.8, 0.34, 0x4b4136, 0, 0, 0, 18);
        add("bark", u, gy + 3.95, v, 0.25, 2.2, 0.25, 0x4b4136, 0, 0, 0, 18);
        add("box", u, gy + 4.78, v, 0.14, 0.16, 1.72, 0x493d32, roadYaw, 0, 0, 1.2);
        for (const s of [-1, 1]) {
          beam([u, gy + 4.12, v], [u - dz * s * 0.62, gy + 4.74, v + dx * s * 0.62], 0.045, 0.045, 0x3b3f42);
          add("round", u - dz * s * 0.68, gy + 4.93, v + dx * s * 0.68, 0.09, 0.17, 0.09, 0xcfdad9, 0, 0, 0, 11);
        }
        add("round", u, gy + 4.93, v, 0.09, 0.17, 0.09, 0xcfdad9, 0, 0, 0, 11);
        if (prevPole && hypot(u - prevPole[0], v - prevPole[2]) < 62) {
          for (const s of [-0.68, 0.68]) {
            const p0 = [prevPole[0] - dz * s, prevPole[1] + 4.96, prevPole[2] + dx * s];
            const p2 = [u - dz * s, gy + 4.96, v + dx * s];
            const mx = (p0[0] + p2[0]) * 0.5,
              mz = (p0[2] + p2[2]) * 0.5;
            const my = Math.max((p0[1] + p2[1]) * 0.5 - 0.72, height(mx, mz) + 3.6);
            const mid = [mx, my, mz];
            const clear = (a, b) =>
              Math.min(a[1], b[1]) > height((a[0] + b[0]) * 0.5, (a[2] + b[2]) * 0.5) + 2.25;
            if (clear(p0, mid) && clear(mid, p2)) {
              beam(p0, mid, 0.022, 0.022, 0x1c2226);
              beam(mid, p2, 0.022, 0.022, 0x1c2226);
            }
          }
        }
        prevPole = [u, gy, v];
      }
    }
  }
  // Thousands of conifers share the same positions at every flight altitude.
  function fir(x, z, h) {
    if (nearRoad(x, z, 17) || Math.abs(x - river(z)) < 47) return;
    const y = height(x, z);
    trees.push([x, y, z, h]);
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
      shade.push([cx, cz, r]);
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
    [...sectors.E8.at, 93],
    [...sectors.G5.at, 0],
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
          add("box", a, h0 + 0.65, b, 0.25, 1.6, 0.25, 0x645139, 0, 0, 0, 18);
          add("box", a, h0 + 0.89, b, 3.2, 0.51, 0.18, 0x9a8b75, 0, 0, 0, 17.1);
        }
      }
      if (!sector && scatter() < 0.5) {
        const bx = x + 15,
          bz = z - 14;
        add("box", bx, height(bx, bz) + 1, bz, 7, 4.2, 5, 0x79675c, yaw, 0, 0, 17.1);
        add("box", bx, height(bx, bz) + 3.3, bz, 7.8, 0.56, 6, 0xb5bdc2, yaw, 0, 0.13, 17.6);
      }
      const building = {
        x,
        z,
        w,
        d,
        yaw,
        first: objects.data.box.length,
        gableFirst: (objects.data.gable ??= []).length,
        driftFirst: (objects.data.drift ??= []).length,
      };
      lotsOnMap.push([x, z, w, d, building]);
      const color = [0x806854, 0x886553, 0x5c6461, 0x867869][i % 4];
      const shutter = [0x3d5159, 0x435342, 0x5c423b, 0x4b545c][i % 4];
      houses.push([x, z, hypot(w, d) * 0.51]);
      // Crisp pitched triangular gable matched exactly to the 0.44 rad roof slope.
      const gableH = 0.2354 * d + 0.26;
      add("gable", x, y + h + 1.53, z, w, gableH, d, color, yaw, 0, 0, 17.1);
      add("box", x, y + 0.17, z, w + 0.47, 1.3, d + 0.47, 0x645c54, yaw, 0, 0, 17.3);
      add("box", x, y + h + 2.85, z, w + 1.75, 0.41, 0.58, roof, yaw, 0, 0, 17.6);
      add("box", x, y + h * 0.38 - 1, z, w, h * 1.24 + 2, d, color, yaw, 0, 0, 17.1);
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
          17.6,
        );
        // Exposed dark timber fascia eave boards along roof edges.
        add(
          "box",
          x + sin(yaw) * (d * 0.54) * s,
          y + h + 1.48 - 0.118 * d,
          z + cos(yaw) * (d * 0.54) * s,
          w + 1.74,
          0.26,
          0.16,
          0x3e352c,
          yaw,
          0,
          0,
          18,
        );
        const wall = (u, v, w0, h0, d0, tint, matKind = 17.1) =>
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
            0,
            0,
            matKind,
          );
        wall(w * 0.15, 1.55, 1.5, 3.8, 0.31, 0x53463b, 18);
        wall(w * 0.15, 3.53, 2.1, 0.24, 1.4, roof, 17.6);
        wall(0, h - 0.08, w + 1, 0.34, 0.45, 0x46433c, 18);
        for (const k of [-0.3, 0, 0.3]) {
          wall(w * k, 2.01, 2.4, 0.22, 0.52, 0xc0c1ba, 17.3);
          wall(w * k, 4.32, 2.55, 0.22, 0.44, 0x504439, 18);
          wall(w * k, 3.14, 0.12, 2.35, 0.17, 0x9a8f79, 0);
          wall(w * k, 3.14, 2.2, 0.12, 0.17, 0x9a8f79, 0);
          // Painted wooden village shutters strictly above navigation.js clearance band.
          for (const side of [-1, 1]) {
            const su = w * k + side * 1.36;
            const sx = x + cos(yaw) * su + sin(yaw) * (d + 0.38) * s * 0.5;
            const sz = z - sin(yaw) * su + cos(yaw) * (d + 0.38) * s * 0.5;
            if (y + 3.1 - 1.1 > height(sx, sz) + 1.94) wall(su, 3.1, 0.54, 2.2, 0.14, shutter, 17.8);
          }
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
            0,
            0,
            16,
          );
        }
      }
      const chimneyX = x + cos(yaw) * w * 0.27,
        chimneyZ = z - sin(yaw) * w * 0.27;
      add("box", chimneyX, y + h + 2, chimneyZ, 1.48, 5, 1.5, 0x5a4f49, yaw, 0, 0, 17.3);
      add("box", chimneyX, y + h + 4.54, chimneyZ, 1.76, 0.26, 1.78, 0x6f665e, yaw, 0, 0, 17.3);
      add("box", chimneyX, y + h + 4.92, chimneyZ, 1.15, 0.14, 1.15, 0x2b3135, yaw, 0, 0, 10);
      building.end = objects.data.box.length;
      building.gableEnd = objects.data.gable.length;
      // Wind-drifted snow eaves perched high on roof ridge (tracked for clean house collapse).
      add("drift", x, y + h + 2.96, z, w + 0.9, 0.46, 1.45, 0xdbe5ec, yaw, 0, 0, 20);
      building.driftEnd = objects.data.drift.length;
      if (i % 11 === 2) smoke.push([chimneyX, y + h + 4, chimneyZ, 6]);
    }
  }
  const cover = batch();
  earthworks(cover, height);
  for (const key of keys) {
    const [cx, cz] = sectors[key].at;
    for (let i = 0; i < 58; i++) {
      const x = cx + scatter() * 310 - 155,
        z = cz + scatter() * 287 - 144;
      if (nearRoad(x, z, 16) || nearTrench(x, z, 6)) continue;
      if (i % 3 === 0) fir(x, z, 9 + scatter() * 13);
      else
        for (let j = 0; j < 12; j++) {
          const a = x + scatter() * 5,
            b = z + scatter() * 6,
            v = height(a, b);
          beam([a, v, b], [a + scatter() - 0.5, v + 0.5 + scatter() * 2, b + scatter() - 0.5], 0.15, 0.12, 0x584838, 18, "bark");
        }
    }
  }
  for (let i = 0; i < 160; i++) {
    const x = 1750 + rng() * 1720,
      z = 200 + rng() * 3500;
    if (nearRoad(x, z, 21)) continue;
    dirt.push([x, z, 6 + rng() * 16]);
  }
  works(cover, trees, craters, height, nearRoad);
  const clear = trees.filter(
    ([x, , z, h]) =>
      !nearTrench(x, z, h * 0.09) &&
      !houses.some(([a, b, r]) => Math.abs(a - x) < 25 && Math.hypot(x - a, z - b) < r + 0.16 * h),
  );
  return (world = {
    lots: lotsOnMap,
    dirt,
    shade,
    craters,
    cover: cover.data,
    objects: objects.data,
    trees: clear,
    smoke,
  });
}
export function distantPine(forest, x, y, z, h) {
  const yaw = (x * 0.37 + z * 0.71) % 6.28;
  const color = h > 22 ? 0x223b39 : 0x2b4540;
  forest.add("bark", x, y + h * 0.24, z, h * 0.055, h * 0.54, h * 0.055, 0x453529, yaw, 0, 0, 18);
  forest.add("cone", x, y + h * 0.54, z, h * 0.56, h * 0.88, h * 0.56, color, yaw, 0, 0, 13.42);
  forest.add("cone", x, y + h * 0.72, z, h * 0.38, h * 0.58, h * 0.38, 0x2f4b44, yaw + 1.1, 0, 0, 13.55);
}
export function forestMesh(trees) {
  const forest = batch();
  for (const [x, y, z, h] of trees) distantPine(forest, x, y, z, h);
  return forest.data;
}

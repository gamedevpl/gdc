// One unit mesh per primitive. The instance stream holds three scaled axes,
// a translation and a material. All dimensions in the scene are in metres.
import { norm3, cross3 } from "./gl-utils.js";

const { sin, cos, abs, hypot, PI } = Math;

const TAU = 2 * PI;
// Profile is a series of (height, radius) pairs. Flat normals keep the
// chamfered rims and stamped steel panels legible from far away.
function lathe(n, profile) {
  const vertices = [],
    indices = [];
  function point(i, j) {
    const a = ((i + 0.5) * TAU) / n,
      [y, r] = profile[j];
    return [sin(a) * r, y, cos(a) * r];
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < profile.length - 1; j++) {
      const a = point(i, j),
        b = point(i + 1, j),
        c = point(i + 1, j + 1),
        d = point(i, j + 1);
      const u = c.map((v, k) => v - a[k]),
        v = d.map((v, k) => v - b[k]);
      const normal = norm3(...cross3(u, v)),
        k = vertices.length / 6;
      for (const p of [a, b, c, d]) vertices.push(...p, ...normal);
      if (profile[j][1]) indices.push(k, k + 1, k + 2);
      if (profile[j + 1][1]) indices.push(k, k + 2, k + 3);
    }
  return { vertices, indices };
}
function cylinder(n, r, top = r) {
  return lathe(n, [
    [-0.5, 0],
    [-0.5, r],
    [0.5, top],
    [0.5, 0],
  ]);
}
// Shared rings for smooth surfaces. The section exponent rounds off a
// rectangle (padded webbing) or keeps it circular (cloth and rubber).
function mould(n, profile, exponent = 1) {
  const vertices = [],
    indices = [];
  const signed = (x, e) => Math.sign(x) * abs(x) ** e;
  for (let j = 0; j < profile.length; j++) {
    const [y, r] = profile[j],
      [y0, r0] = profile[j - 1] || profile[j],
      [y1, r1] = profile[j + 1] || profile[j];
    for (let i = 0; i < n; i++) {
      const s = sin((i * TAU) / n),
        c = cos((i * TAU) / n);
      const x = signed(s, exponent),
        z = signed(c, exponent);
      const nx = signed(s, 2 - exponent),
        nz = signed(c, 2 - exponent);
      const normal = r ? norm3(nx * (y1 - y0), r0 - r1, nz * (y1 - y0)) : [0, j ? 1 : -1, 0];
      vertices.push(x * r, y, z * r, ...normal);
      if (!j) continue;
      const a = (j - 1) * n + i,
        b = (j - 1) * n + ((i + 1) % n);
      if (r0) indices.push(a, b, b + n);
      if (r) indices.push(a, b + n, a + n);
    }
  }
  return { vertices, indices };
}

// A drooping fir spray. Each side shoot has a rounded ridge that can
// catch snow, a ragged tip and a shaded underside. +X points outwards.
function bough() {
  const vertices = [],
    indices = [];
  function shoot(a, b, span) {
    const base = vertices.length / 6;
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      len = hypot(dx, dz);
    for (const [t, r] of [
      [0, 0.5],
      [0.4, 1],
      [0.79, 0.56],
      [1, 0],
    ]) {
      const x = a[0] + t * dx,
        y = a[1] + t * (b[1] - a[1]) - 0.074 * sin(t * PI),
        z = a[2] + t * dz;
      for (let j = 0; j < 5; j++) {
        const s = sin((j * TAU) / 5),
          c = cos((j * TAU) / 5);
        const normal = norm3((dz / len) * s + 0.12, c * 1.9, (-dx / len) * s);
        vertices.push(x + (dz / len) * s * span * r, y + c * span * 1.31 * r, z - (dx / len) * s * span * r, ...normal);
      }
    }
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 5; j++) {
        const p = base + i * 5 + j,
          q = base + i * 5 + ((j + 1) % 5);
        indices.push(p, p + 5, q);
        if (i < 2) indices.push(q, p + 5, q + 5);
      }
  }

  shoot([-0.5, 0.2, 0], [0.5, -0.13, 0], 0.146);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const u = i * 0.17,
        f = sin(i * 51 + s * 17);
      shoot(
        [-0.447 + u, 0.17 - u * 0.57, 0],
        [-0.166 + u + 0.059 * f, -0.34 + 0.09 * f, s * (0.42 - 0.33 * u + 0.047 * f)],
        0.117 - 0.053 * u,
      );
    }
  return { vertices, indices };
}

// Buckle the exposed face of a retained plate between its four fasteners.
// The back and edges remain rigid. Fracture reuses this very same mesh.
function buckle() {
  const vertices = [],
    indices = [];
  const surface = (x, y) =>
    0.012 -
    0.313 * Math.exp(-32 * ((x + 0.086) ** 2 + (y - 0.043) ** 2)) +
    0.227 * sin(18 * x + 5 * y) * Math.exp(-16 * (y - 0.55 * x) ** 2) * (1 - 4 * x * x);
  for (let j = 0; j <= 10; j++)
    for (let i = 0; i <= 14; i++) {
      const x = i / 14 - 0.5,
        y = j / 10 - 0.5;
      vertices.push(
        x,
        y,
        surface(x, y),
        ...norm3(surface(x - 0.01, y) - surface(x + 0.01, y), surface(x, y - 0.01) - surface(x, y + 0.01), 0.02),
      );
      if (i < 14 && j < 10) {
        const k = j * 15 + i;
        indices.push(k, k + 1, k + 15, k + 15, k + 1, k + 16);
      }
    }
  return { vertices, indices };
}

function bank() {
  const mesh = mould(
    14,
    [
      [-0.5, 0],
      [-0.41, 0.54],
      [-0.12, 0.51],
      [0.12, 0.415],
      [0.37, 0.3],
      [0.49, 0.18],
      [0.5, 0],
    ],
    0.68,
  );
  for (let i = 0; i < mesh.vertices.length; i += 6) {
    const [x, y, z] = mesh.vertices.slice(i, i + 3);
    const u = Math.max(0, y + 0.22);
    mesh.vertices[i] -= 0.38 * u;
    mesh.vertices[i + 1] += u * (0.072 * sin(17 * x + 12 * z) + 0.039 * cos(19 * z - 25 * x));
    mesh.vertices[i + 2] *= 1 + 0.64 * u;
    const nx = mesh.vertices[i + 3];
    if (u) mesh.vertices[i + 4] += 0.38 * nx;
  }
  return mesh;
}
// Root chord centred on the origin, taper and sweep towards local +Z.
function wing() {
  const shape = cylinder(4, Math.SQRT1_2);
  const v = shape.vertices;
  for (let i = 0; i < v.length; i += 6) {
    const t = v[i + 2] + 0.5,
      sx = -0.55 - 0.76 * v[i],
      sy = -0.65 * v[i + 1];
    v[i] += sx * t;
    v[i + 1] += sy * t;
    v[i + 2] = t;
    const nx = v[i + 3] / (1 - 0.76 * t),
      ny = v[i + 4] / (1 - 0.65 * t);
    v.splice(i + 3, 3, ...norm3(nx, ny, v[i + 5] - sx * nx - sy * ny));
  }
  return shape;
}
// A rounded cross-section prevents a single highlight lighting the entire roof.
function canopy(exponent) {
  const profile = Array.from({ length: 17 }, (_, i) => {
    const a = (i * PI) / 16,
      c = cos(a);
    return [-0.5 * Math.sign(c) * abs(c) ** exponent, i === 16 ? 0 : 0.5 * sin(a) ** exponent];
  });
  return mould(32, profile, exponent);
}
export function primitives(ground) {
  return {
    ground,
    wing: wing(),
    buckle: buckle(),
    bough: bough(),
    box: cylinder(4, Math.SQRT1_2),
    round: cylinder(16, 0.5),
    plate: cylinder(8, 0.54, 0.42),
    cone: cylinder(7, 0.5, 0.015),
    // The skewed top follows the cut. The broad toe disappears into the field.
    bank: bank(),
    pad: mould(
      12,
      [
        [-0.5, 0],
        [-0.485, 0.37],
        [-0.38, 0.49],
        [0.34, 0.49],
        [0.475, 0.4],
        [0.5, 0],
      ],
      0.54,
    ),
    canopy: canopy(1),
    windscreen: canopy(0.67),
    lens: mould(16, [
      [-0.5, 0],
      [-0.38, 0.33],
      [0, 0.5],
      [0.38, 0.33],
      [0.5, 0],
    ]),
    helmet: mould(
      20,
      [
        [-0.5, 0],
        [-0.5, 0.43],
        [-0.465, 0.5],
        [-0.32, 0.488],
        [0.05, 0.45],
        [0.26, 0.36],
        [0.43, 0.22],
        [0.5, 0],
      ],
      0.91,
    ),
    // The local Y axis follows the limb, with a tucked cuff at the far end.
    sleeve: mould(10, [
      [-0.5, 0],
      [-0.465, 0.42],
      [-0.29, 0.49],
      [-0.135, 0.46],
      [-0.09, 0.49],
      [0.17, 0.423],
      [0.23, 0.455],
      [0.29, 0.39],
      [0.37, 0.437],
      [0.47, 0.36],
      [0.5, 0],
    ]),
    rim: lathe(32, [
      [-0.5, 0.465],
      [-0.38, 0.498],
      [0.36, 0.498],
      [0.5, 0.461],
      [0.42, 0.405],
      [-0.41, 0.4],
      [-0.5, 0.465],
    ]),
    nut: cylinder(6, 0.5),
    tyre: mould(36, [
      [-0.5, 0],
      [-0.5, 0.36],
      [-0.47, 0.437],
      [-0.39, 0.485],
      [-0.29, 0.5],
      [0.29, 0.5],
      [0.39, 0.485],
      [0.47, 0.437],
      [0.5, 0.36],
      [0.5, 0],
    ]),
    ball: lathe(8, [
      [-0.5, 0],
      [-0.34, 0.4],
      [0, 0.52],
      [0.34, 0.4],
      [0.5, 0],
    ]),
  };
}

export function batch() {
  const data = {};
  // Optional yaw, local roll and local pitch. Kind 1 receives a snow cap,
  // 2 is APC paint, 3 emissive, 4 earth, 5 canvas, 6 camouflage, 7 flare,
  // 8 debris, 9 rubber, 10 bare steel, 11 optics, 12 goggles, 13 fir, 16 flat glass.
  function add(shape, x, y, z, w, h, d, col, ry = 0, rz = 0, rx = 0, kind = 0) {
    const a = cos(ry),
      b = sin(ry),
      c = cos(rz),
      s = sin(rz),
      f = cos(rx),
      g = sin(rx);
    (data[shape] ??= []).push(
      a * c * w,
      s * w,
      -b * c * w,
      x,
      (b * g - a * s * f) * h,
      c * f * h,
      (a * g + b * s * f) * h,
      y,
      (b * f + a * s * g) * d,
      -c * g * d,
      (a * f - b * s * g) * d,
      z,
      (col >> 16) / 255,
      ((col >> 8) & 255) / 255,
      (col & 255) / 255,
      kind,
    );
  }
  function beam(p, q, w, d, col, kind = 0, shape = "box") {
    const x = q[0] - p[0],
      y = q[1] - p[1],
      z = q[2] - p[2];
    add(
      shape,
      p[0] + x / 2,
      p[1] + y / 2,
      p[2] + z / 2,
      w,
      hypot(x, y, z),
      d,
      col,
      Math.atan2(-z, x),
      -Math.atan2(hypot(x, z), y),
      0,
      kind,
    );
  }
  return { data, add, beam };
}

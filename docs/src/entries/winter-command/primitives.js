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

// A drooping fir spray with dense layered side shoots for close-up fidelity.
// Each side shoot has a rounded ridge that catches snow and a shaded underside. +X points outwards.
function bough() {
  const vertices = [],
    indices = [];
  const seg = 6;
  function shoot(a, b, span, droop = 0.074) {
    const base = vertices.length / 6;
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      len = hypot(dx, dz) || 1;
    const rings = [
      [0, 0.46],
      [0.3, 0.98],
      [0.68, 0.76],
      [1, 0],
    ];
    for (const [t, r] of rings) {
      const x = a[0] + t * dx,
        y = a[1] + t * (b[1] - a[1]) - droop * sin(t * PI),
        z = a[2] + t * dz;
      for (let j = 0; j < seg; j++) {
        const s = sin((j * TAU) / seg),
          c = cos((j * TAU) / seg);
        const rag = 1 + 0.14 * sin(j * 3.1 + t * 9.3);
        const normal = norm3((dz / len) * s + 0.12, c * 1.9, (-dx / len) * s);
        vertices.push(
          x + (dz / len) * s * span * r * rag,
          y + c * span * 1.24 * r,
          z - (dx / len) * s * span * r * rag,
          ...normal,
        );
      }
    }
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < seg; j++) {
        const p = base + i * seg + j,
          q = base + i * seg + ((j + 1) % seg);
        indices.push(p, p + seg, q);
        if (i < rings.length - 2) indices.push(q, p + seg, q + seg);
      }
  }

  shoot([-0.5, 0.21, 0], [0.52, -0.15, 0], 0.148, 0.08);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const u = i * 0.165,
        f = sin(i * 51 + s * 17);
      const sx = -0.45 + u,
        sy = 0.18 - u * 0.48;
      const ex = -0.13 + u + 0.062 * f,
        ey = -0.32 + 0.085 * f - u * 0.08,
        ez = s * (0.47 - 0.34 * u + 0.05 * f);
      shoot([sx, sy, 0], [ex, ey, ez], 0.115 - 0.052 * u, 0.062);
      if (i < 2) {
        // Fine forward twig offshoot for lush conifer silhouette up close.
        const mx = (sx + ex) * 0.55,
          my = (sy + ey) * 0.52,
          mz = ez * 0.52;
        shoot([mx, my, mz], [ex + 0.14, ey - 0.06, ez * 0.88 + s * 0.08], 0.068 - 0.02 * u, 0.04);
      }
    }
  }
  return { vertices, indices };
}

// Organic flared pine trunk with gnarled bark profile and buttress roots.
function bark() {
  const vertices = [],
    indices = [];
  const seg = 16;
  const rings = [
    [-0.5, 0.78],
    [-0.43, 0.58],
    [-0.28, 0.48],
    [0.0, 0.42],
    [0.25, 0.33],
    [0.42, 0.21],
    [0.5, 0.08],
  ];
  for (let j = 0; j < rings.length; j++) {
    const [y, r] = rings[j],
      [y0, r0] = rings[j - 1] || rings[j],
      [y1, r1] = rings[j + 1] || rings[j];
    const flare = j < 2 ? 0.22 * (2 - j) : 0;
    for (let i = 0; i < seg; i++) {
      const a = (i * TAU) / seg;
      const root = 1 + flare * (0.5 + 0.5 * sin(a * 5 + 0.7)) + 0.055 * sin(a * 7 + y * 11);
      const px = sin(a) * r * root,
        pz = cos(a) * r * root;
      const normal = norm3(sin(a) * (y1 - y0), r0 - r1, cos(a) * (y1 - y0));
      vertices.push(px, y, pz, ...normal);
      if (!j) continue;
      const k0 = (j - 1) * seg + i,
        k1 = (j - 1) * seg + ((i + 1) % seg);
      indices.push(k0, k1, k1 + seg, k0, k1 + seg, k0 + seg);
    }
  }
  return { vertices, indices };
}

// Wind-sculpted snowdrift or ground scree mound with feathered base.
function drift() {
  const mesh = mould(
    20,
    [
      [-0.5, 0],
      [-0.45, 0.52],
      [-0.2, 0.47],
      [0.12, 0.36],
      [0.36, 0.21],
      [0.48, 0.09],
      [0.5, 0],
    ],
    0.85,
  );
  for (let i = 0; i < mesh.vertices.length; i += 6) {
    const x = mesh.vertices[i],
      y = mesh.vertices[i + 1],
      z = mesh.vertices[i + 2];
    const top = Math.max(0, y + 0.42);
    mesh.vertices[i] = x + 0.16 * top * top;
    mesh.vertices[i + 1] = y + top * (0.06 * sin(x * 9.5 + z * 7.2) + 0.04 * cos(z * 11 - x * 6));
  }
  return mesh;
}

// Cluster of curved winter grass/sedge blades poking through snowdrifts.
function tuft() {
  const vertices = [],
    indices = [];
  for (let b = 0; b < 9; b++) {
    const a = b * 2.39996 + 0.3,
      ca = cos(a),
      sa = sin(a);
    const lean = 0.22 + (b % 3) * 0.11,
      h = 0.72 + (b % 4) * 0.1;
    const ox = ca * 0.14 * (b % 3),
      oz = sa * 0.14 * (b % 3);
    const w0 = 0.052;
    const base = vertices.length / 6;
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      const w = w0 * (1 - t * 0.88);
      const bend = lean * t * t;
      const cx = ox + ca * bend,
        cy = -0.5 + h * t,
        cz = oz + sa * bend;
      const nx = -sa,
        nz = ca;
      const n = norm3(ca * 0.3, 0.92, sa * 0.3);
      vertices.push(cx - nx * w, cy, cz - nz * w, ...n);
      vertices.push(cx + nx * w, cy, cz + nz * w, ...n);
    }
    for (let k = 0; k < 3; k++) {
      const p = base + k * 2;
      indices.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  return { vertices, indices };
}

// Multi-tier organic ragged conifer silhouette for mid/far forest (replaces rigid 7-sided cone).
function pineCone() {
  const seg = 12;
  const profile = [
    [-0.5, 0],
    [-0.45, 0.5],
    [-0.31, 0.39],
    [-0.23, 0.44],
    [-0.06, 0.32],
    [0.03, 0.36],
    [0.21, 0.22],
    [0.3, 0.24],
    [0.45, 0.08],
    [0.5, 0],
  ];
  const mesh = mould(seg, profile, 0.96);
  for (let i = 0; i < mesh.vertices.length; i += 6) {
    const x = mesh.vertices[i],
      y = mesh.vertices[i + 1],
      z = mesh.vertices[i + 2];
    const ang = Math.atan2(x, z);
    const jag = 1 + 0.11 * sin(ang * 5 + y * 13) + 0.07 * cos(ang * 7 - y * 9);
    mesh.vertices[i] = x * jag;
    mesh.vertices[i + 2] = z * jag;
    // Keep upward shoulder normals snow-catching rather than dipping negative under tier lips.
    if (y > -0.44 && mesh.vertices[i + 4] < 0.12) {
      const [nx, ny, nz] = norm3(mesh.vertices[i + 3], 0.28, mesh.vertices[i + 5]);
      mesh.vertices[i + 3] = nx;
      mesh.vertices[i + 4] = ny;
      mesh.vertices[i + 5] = nz;
    }
  }
  return mesh;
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
function gable() {
  const vertices = [],
    indices = [];
  const pushFace = (pts, n) => {
    const k = vertices.length / 6;
    for (const p of pts) vertices.push(...p, ...n);
    for (let i = 1; i < pts.length - 1; i++) indices.push(k, k + i, k + i + 1);
  };
  const nl = norm3(0, 0.5, -1),
    nr = norm3(0, 0.5, 1);
  // Triangular end walls at -X and +X
  pushFace(
    [
      [-0.5, -0.5, -0.5],
      [-0.5, -0.5, 0.5],
      [-0.5, 0.5, 0],
    ],
    [-1, 0, 0],
  );
  pushFace(
    [
      [0.5, -0.5, 0.5],
      [0.5, -0.5, -0.5],
      [0.5, 0.5, 0],
    ],
    [1, 0, 0],
  );
  // Sloped roof sides & bottom cap
  pushFace(
    [
      [-0.5, -0.5, -0.5],
      [-0.5, 0.5, 0],
      [0.5, 0.5, 0],
      [0.5, -0.5, -0.5],
    ],
    nl,
  );
  pushFace(
    [
      [-0.5, 0.5, 0],
      [-0.5, -0.5, 0.5],
      [0.5, -0.5, 0.5],
      [0.5, 0.5, 0],
    ],
    nr,
  );
  pushFace(
    [
      [-0.5, -0.5, 0.5],
      [-0.5, -0.5, -0.5],
      [0.5, -0.5, -0.5],
      [0.5, -0.5, 0.5],
    ],
    [0, -1, 0],
  );
  return { vertices, indices };
}
// Concertina barbed-wire coil along local X with helical steel turns.
function wire() {
  const vertices = [],
    indices = [];
  const steps = 48,
    sides = 5,
    turns = 3.5,
    tube = 0.028;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const th = t * turns * TAU;
    const cx = t - 0.5 + 0.03 * sin(th * 2);
    const rad = 0.44 + 0.04 * sin(t * 9.5);
    const cy = cos(th) * rad,
      cz = sin(th) * rad;
    const tx = 1,
      ty = -sin(th) * turns * TAU * rad,
      tz = cos(th) * turns * TAU * rad;
    const tl = hypot(tx, ty, tz) || 1;
    const T = [tx / tl, ty / tl, tz / tl];
    const R = norm3(0, cos(th), sin(th));
    const B = norm3(...cross3(T, R));
    for (let j = 0; j < sides; j++) {
      const a = (j * TAU) / sides;
      const nx = R[0] * cos(a) + B[0] * sin(a);
      const ny = R[1] * cos(a) + B[1] * sin(a);
      const nz = R[2] * cos(a) + B[2] * sin(a);
      vertices.push(cx + nx * tube, cy + ny * tube, cz + nz * tube, nx, ny, nz);
    }
    if (i < steps) {
      const a0 = i * sides,
        b0 = (i + 1) * sides;
      for (let j = 0; j < sides; j++) {
        const j1 = (j + 1) % sides;
        indices.push(a0 + j, b0 + j, b0 + j1, a0 + j, b0 + j1, a0 + j1);
      }
    }
  }
  return { vertices, indices };
}
// Fluted cut tree stump with buttress roots and splintered crown.
function stump() {
  const vertices = [],
    indices = [];
  const seg = 16;
  const rings = [
    [-0.5, 0.62],
    [-0.25, 0.46],
    [0.05, 0.36],
    [0.32, 0.34],
    [0.45, 0.33],
    [0.47, 0.0],
  ];
  for (let j = 0; j < rings.length; j++) {
    const [y0, r0] = rings[j];
    for (let i = 0; i < seg; i++) {
      const a = (i * TAU) / seg;
      const rootFlare = j < 2 ? 1 + 0.28 * cos(a * 5 + 0.7) + 0.12 * sin(a * 3) : 1 + 0.08 * sin(a * 7 + j);
      const jag = j >= 4 ? 0.055 * sin(a * 5) + 0.035 * cos(a * 9) : 0;
      const r = r0 * rootFlare;
      const y = y0 + jag;
      const normal = j === rings.length - 1 ? [0, 1, 0] : norm3(sin(a), j < 2 ? 0.25 : 0.06, cos(a));
      vertices.push(sin(a) * r, y, cos(a) * r, ...normal);
      if (j > 0) {
        const p = (j - 1) * seg + i,
          q = (j - 1) * seg + ((i + 1) % seg);
        indices.push(p, q, q + seg);
        if (r0 > 0) indices.push(p, q + seg, p + seg);
      }
    }
  }
  return { vertices, indices };
}
export function primitives(ground) {
  return {
    ground,
    wing: wing(),
    buckle: buckle(),
    bough: bough(),
    bark: bark(),
    drift: drift(),
    tuft: tuft(),
    gable: gable(),
    wire: wire(),
    stump: stump(),
    box: cylinder(4, Math.SQRT1_2),
    round: cylinder(24, 0.5),
    plate: cylinder(12, 0.54, 0.42),
    cone: pineCone(),
    // The skewed top follows the cut. The broad toe disappears into the field.
    bank: bank(),
    pad: mould(
      18,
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
    lens: mould(20, [
      [-0.5, 0],
      [-0.38, 0.33],
      [0, 0.5],
      [0.38, 0.33],
      [0.5, 0],
    ]),
    helmet: mould(
      28,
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
    sleeve: mould(16, [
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
    ball: mould(16, [
      [-0.5, 0],
      [-0.42, 0.28],
      [-0.24, 0.44],
      [0, 0.5],
      [0.24, 0.44],
      [0.42, 0.28],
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

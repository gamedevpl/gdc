import { at, bit, siteKey, SIZE, elevation, hash, neighbours, sides, QUAY, FLOOR, maskAt } from './model.js';

// Every building, window and prop uses the same warped quad as its column.
// Edges interpolate the two shared corner points, even across a bend.
const corners = Array.from({ length: (SIZE + 1) ** 2 }, (_, i) => {
  const x = (i % (SIZE + 1)) - SIZE / 2,
    z = Math.floor(i / (SIZE + 1)) - SIZE / 2;
  if (Math.abs(x) <= 5.5 && Math.abs(z) <= 5.5) i = (z + 5.5) * 12 + x + 5.5;
  else i += 144;
  const jitter = (k) => (hash(k) / 4294967296 - 0.5) * 0.22;
  return [x + Math.sin(0.85 * z) * 0.27 + jitter(i), z + Math.cos(x * 0.8) * 0.29 + jitter(i + 200)];
});
export function point(i, x, y, z, d = 0) {
  const [a, b] = sides[d];
  const u = 0.5 + x * b + z * a,
    v = 0.5 + z * b - x * a;
  const k = i + Math.floor(i / SIZE);
  const at = (c) =>
    (1 - v) * ((1 - u) * corners[k][c] + u * corners[k + 1][c]) +
    v * ((1 - u) * corners[k + SIZE + 1][c] + u * corners[k + SIZE + 2][c]);
  return [at(0), y, at(1)];
}

// Interleaved position, RGB, column ID, decision index and night emission.
export const STRIDE = 9;

const ivory = 0xfff0cc,
  stone = 0xd8b897,
  timber = 0x874732,
  dark = 0x293443;
const plaster = [0xffedc4, 0xffb444, 0x62c5ae, 0xf26844, 0xffadb0];
const shutters = [0x197e83, 0x26608c, 0x225d6e, 0x4c4259, 0xa53c46];

export function buildScene(model, blocks = false, slice = 0, passage = []) {
  const { world, heights, columns, bridges } = model;
  const compact = model.tiles.length > 440 || heights.filter(Boolean).length > 260;
  // A typed staging buffer avoids boxed arrays for a large town.
  let buffer = new Float32Array(65536);
  let used = 0;
  const ranges = [];
  const lights = [];
  let key,
    i,
    d,
    tag,
    resolved = -1;
  const p = (x, y, z) => (i === -1 ? [x, y, z] : point(i, x, y, z, d));
  let emission = 0;
  function glow(x, y, z, radius) {
    lights.push(...p(x, y, z), radius);
  }
  function lamp(x, y, z) {
    box(x, y, z, 0.039, 0.405, 0.042, dark);
    emission = 1;
    box(x, y + 0.4, z, 0.117, 0.134, 0.117, 0xffcd6d);
    emission = 0;
    glow(x, y + 0.467, z, 1.2);
    box(x, y + 0.534, z, 0.16, 0.032, 0.16, dark);
  }
  function vertex(v, c, shade) {
    if (used + STRIDE > buffer.length) {
      const next = new Float32Array(buffer.length * 2);
      next.set(buffer);
      buffer = next;
    }
    const offset = used;
    buffer[offset] = v[0];
    buffer[offset + 1] = v[1];
    buffer[offset + 2] = v[2];
    buffer[offset + 3] = ((c >> 16) / 255) * shade;
    buffer[offset + 4] = (((c >> 8) & 255) / 255) * shade;
    buffer[offset + 5] = ((c & 255) / 255) * shade;
    buffer[offset + 6] = tag;
    buffer[offset + 7] = resolved ?? -1;
    buffer[offset + 8] = emission;
    used += STRIDE;
  }
  function tri(a, b, c, col, s = 1) {
    vertex(a, col, s);
    vertex(b, col, s);
    vertex(c, col, s);
  }
  function quad(a, b, c, e, col, s = 1) {
    tri(a, b, c, col, s);
    tri(a, c, e, col, s);
  }
  function box(x, y, z, w, h, l, c) {
    const a = x - w / 2,
      b = x + w / 2,
      f = z + l / 2,
      r = z - l / 2,
      t = y + h;
    const A = p(a, y, f),
      B = p(b, y, f),
      C = p(b, y, r),
      D = p(a, y, r);
    const E = p(a, t, f),
      F = p(b, t, f),
      G = p(b, t, r),
      H = p(a, t, r);
    quad(A, B, F, E, c);
    quad(B, C, G, F, c);
    quad(C, D, H, G, c);
    quad(D, A, E, H, c);
    quad(E, F, G, H, c);
    quad(A, B, C, D, c, 0.8);
  }
  function panel(x, y, z, w, h, c) {
    quad(p(x - w / 2, y, z), p(x + w / 2, y, z), p(x + w / 2, y + h, z), p(x - w / 2, y + h, z), c);
  }
  // Ring profile as [height, radius] pairs. Used for foliage, cupolas and lamps.
  function lathe(x, y, z, profile, color, n = 9) {
    const ring = (k, j) => {
      const [h, r] = profile[k],
        angle = (2 * Math.PI * j) / n;
      return p(x + Math.cos(angle) * r, y + h, z + Math.sin(angle) * r);
    };
    for (let k = 1; k < profile.length; k++)
      for (let j = 0; j < n; j++)
        quad(ring(k - 1, j), ring(k - 1, j + 1), ring(k, j + 1), ring(k, j), color, 1 - 0.035 * (j % 3));
  }

  function tree(x, y, z, s) {
    box(x, y, z, 0.048, 0.3 * s, 0.05, timber);
    lathe(
      x,
      y,
      z,
      [
        [0.13 * s, 0],
        [0.22 * s, 0.12 * s],
        [0.44 * s, 0.14 * s],
        [0.75 * s, 0.09 * s],
        [1.02 * s, 0],
      ],
      0x27825b,
      7,
    );
    lathe(
      x - 0.03 * s,
      y,
      z,
      [
        [0.35 * s, 0.105 * s],
        [0.64 * s, 0.1 * s],
        [1.07 * s, 0],
      ],
      0x65a743,
      7,
    );
  }
  function shrub(x, y, z, s) {
    lathe(
      x,
      y,
      z,
      [
        [0, 0.7 * s],
        [0.58 * s, s],
        [1.35 * s, 0.7 * s],
        [1.6 * s, 0],
      ],
      0x80b73b,
      7,
    );
    for (let j = 0; j < 4; j++)
      box(
        x + (j - 1.5) * 0.05,
        y + s * (1 + (j % 2) * 0.3),
        z + s * 0.64,
        0.049,
        0.048,
        0.061,
        j % 2 ? 0xff6345 : 0xffe599,
      );
  }

  function quay() {
    d = 0;
    const mask = maskAt(world, i, 1);
    const open = heights[i] === 1;
    quad(p(-0.5, QUAY, 0.5), p(0.5, QUAY, 0.5), p(0.5, QUAY, -0.5), p(-0.5, QUAY, -0.5), 0xf3d7ab);
    for (d = 0; d < 4; d++) {
      if (mask & (1 << d)) continue;
      panel(0, -0.05, 0.5, 1, 0.28, 0x776575);
      for (let j = 0; j < 4; j++)
        panel((j - 1.5) / 4, 0.065, 0.502, 0.244, 0.124, (j + key) % 3 ? 0xb28972 : 0xc4977d);
      box(0, 0.19, 0.5, 1, 0.06, 0.09, ivory);
      box(0, 0.004, 0.52, 1, 0.002, 0.07, 0xabf9ec);
      if (open && (key + d) % 3 !== 1) {
        for (const x of [-0.39, 0.39]) {
          box(x, -0.04, 0.56, 0.06, 0.38, 0.07, timber);
          box(x, 0.31, 0.56, 0.069, 0.035, 0.077, ivory);
        }
        if ((key + d) % 4 === 0 && !passage.includes(neighbours[i][d])) {
          for (let j = 0; j < 5; j++)
            box(0, 0.17, 0.59 + j * 0.085, 0.61, 0.038, 0.079, j % 2 ? 0xcf8852 : 0xe6a45e);
          for (const x of [-0.26, 0.26]) box(x, -0.01, 0.92, 0.05, 0.255, 0.05, timber);
        }
      }
    }
    d = 0;
    if (!open || compact) return;
    if (mask !== 15) lamp(0.351, QUAY, 0.36);
    if (hash(key) % 5 === 0) {
      box(0, 0.24, 0, 0.68, 0.04, 0.68, stone);
      lathe(
        0,
        0.28,
        0,
        [
          [0, 0.2],
          [0.16, 0.245],
          [0.22, 0.245],
          [0.22, 0],
        ],
        0xb9573a,
      );
      box(0, 0.46, 0, 0.078, 0.43, 0.075, timber);
      lathe(
        0,
        0.7,
        0,
        [
          [0, 0.07],
          [0.13, 0.27],
          [0.33, 0.32],
          [0.49, 0.2],
          [0.54, 0],
        ],
        0x5b9e39,
      );
      lathe(
        0.11,
        0.88,
        -0.02,
        [
          [0, 0.14],
          [0.17, 0.23],
          [0.35, 0],
        ],
        0x94bb3b,
      );
      for (let j = 0; j < 7; j++)
        box(Math.cos(j) * 0.3, 0.9 + 0.045 * (j % 3), Math.sin(j) * 0.3, 0.07, 0.07, 0.07, 0xff920e);
    } else if (hash(key) % 3 !== 1) {
      box(-0.1, QUAY, -0.06, 0.55, 0.06, 0.48, stone);
      box(-0.1, QUAY + 0.06, -0.06, 0.49, 0.01, 0.43, 0x9cad44);
      tree(-0.17, 0.3, -0.13, 0.77 + (hash(key + 1) % 5) * 0.1);
      tree(0.012, 0.3, -0.025, 0.55);
      shrub(-0.18, 0.3, 0.065, 0.128);
    } else {
      box(0.26, QUAY, -0.18, 0.16, 0.13, 0.16, 0xc5653e);
      shrub(0.26, 0.35, -0.18, 0.14);
      for (const x of [-0.27, 0.12]) box(x, QUAY, 0.17, 0.047, 0.12, 0.16, timber);
      box(-0.075, 0.35, 0.17, 0.53, 0.045, 0.18, 0xd78c47);
    }
  }

  function windowBay(x, y, paint, style) {
    const trim = shutters[paint];
    panel(x, y - 0.025, 0.504, 0.258, 0.387, ivory);
    emission = litWindow(x, y);
    if (emission) glow(x, y + 0.15, 0.54, 0.79);
    panel(x, y, 0.508, 0.192, 0.33, dark);
    panel(x, y + 0.17, 0.511, 0.178, 0.14, 0x3c6981);
    emission = 0;
    panel(x, y + 0.143, 0.514, 0.194, 0.019, ivory);
    panel(x, y, 0.515, 0.017, 0.33, ivory);
    box(x, y - 0.046, 0.522, 0.29, 0.041, 0.092, ivory);
    if (style !== 1)
      for (const side of [-1, 1]) {
        panel(x + side * 0.151, y - 0.006, 0.511, 0.085, 0.344, trim);
        for (const off of [0.06, 0.26]) panel(x + side * 0.151, y + off, 0.514, 0.085, 0.017, dark);
      }
    if (style === 2) {
      box(x, y - 0.052, 0.555, 0.31, 0.083, 0.11, 0xac4830);
      box(x, y + 0.024, 0.555, 0.334, 0.045, 0.12, 0x719c42);
      for (let j = 0; j < 5; j++)
        box(x + (j - 2) * 0.054, y + 0.056 + 0.025 * (j % 2), 0.59, 0.05, 0.04, 0.055, j % 2 ? 0xff375a : 0xffbd38);
    }
  }
  function litWindow(x, y) {
    const n = hash(key * 301 + d * 173 + Math.round(y * 100) + Math.round(x * 37));
    return n % 6 === 0 ? 0 : 0.72 + (n % 23) * 0.013;
  }
  function facade(t) {
    const y = elevation(t.level - 1),
      paint = t.paint,
      k = hash(key * 79 + d * 123 + t.level * 7);
    panel(0, y, 0.5, 1, FLOOR, plaster[paint]);
    box(0, y, 0.501, 1, 0.044, 0.036, paint === 0 ? stone : ivory);
    const landing = bridges.some((b) => b.i === neighbours[i][d] && b.axis === d % 2);
    if (isClock(t)) {
      clockFace(y);
    } else if ((landing && t.level === 3) || columns[neighbours[i][d]]?.[t.level - 1]?.garden) {
      panel(0, y, 0.509, 0.39, 0.61, ivory);
      panel(0, y, 0.514, 0.305, 0.566, shutters[paint]);
      emission = 0.86;
      panel(0, y + 0.045, 0.517, 0.246, 0.465, dark);
      emission = 0;
      panel(0, y + 0.37, 0.52, 0.246, 0.019, ivory);
      panel(0, y + 0.045, 0.52, 0.02, 0.465, ivory);
      box(0.091, y + 0.255, 0.532, 0.026, 0.031, 0.026, 0xffc448);
    } else if (t.level === 2) {
      panel(-0.19, y, 0.506, 0.36, 0.592, ivory);
      panel(-0.19, y, 0.511, 0.278, 0.537, shutters[paint]);
      emission = 0.87;
      panel(-0.19, y + 0.34, 0.514, 0.216, 0.145, dark);
      emission = 0;
      panel(-0.19, y + 0.055, 0.514, 0.216, 0.233, 0x394857);
      box(-0.101, y + 0.247, 0.533, 0.026, 0.031, 0.028, 0xffc448);
      windowBay(0.216, y + 0.211, paint, 1);
      box(0, y + 0.61, 0.544, 0.81, 0.046, 0.16, ivory);
      if (!landing && k % 3 === 0)
        for (let j = 0; j < 9; j++) {
          const a = (j - 4.5) * 0.1;
          quad(
            p(a, y + 0.68, 0.503),
            p(a + 0.1, y + 0.68, 0.503),
            p(a + 0.1, y + 0.538, 0.764),
            p(a, y + 0.538, 0.764),
            j % 2 ? 0xeb5031 : ivory,
          );
          panel(a + 0.05, y + 0.484, 0.764, 0.1, 0.054, j % 2 ? 0xdf472e : ivory);
        }
    } else {
      windowBay(-0.23, y + 0.22, paint, k % 3);
      windowBay(0.23, y + 0.22, paint, (k >> 5) & 1);
      if (k % 5 === 1) {
        box(0, y + 0.08, 0.58, 0.9, 0.049, 0.2, ivory);
        for (let j = 0; j < 10; j++) box((j - 4.5) * 0.093, y + 0.12, 0.662, 0.017, 0.176, 0.02, dark);
        box(0, y + 0.294, 0.662, 0.89, 0.025, 0.025, timber);
      }
    }
    if (t.top) {
      box(0, y + 0.712, 0.512, 1, 0.045, 0.064, ivory);
      box(0, y + 0.757, 0.518, 1, 0.029, 0.081, timber);
    }
  }

  function isClock(t) {
    return t.level >= 11 && t.pitched && !(t.mask & 15);
  }
  function clockFace(y) {
    glow(0, y + 0.38, 0.6, 1.58);
    // The dial follows the same tilted quad as the wall beneath it.
    const dial = (a, r, depth) => p(Math.sin(a) * r, y + 0.38 + Math.cos(a) * r, depth);
    box(0, y + 0.028, 0.52, 1.05, 0.064, 0.095, ivory);
    for (const x of [-0.421, 0.421]) box(x, y + 0.092, 0.513, 0.067, 0.61, 0.082, ivory);
    for (let k = 0; k < 24; k++) {
      const a = (k * Math.PI) / 12;
      const b = a + Math.PI / 12;
      quad(dial(a, 0.314, 0.502), dial(b, 0.314, 0.502), dial(b, 0.274, 0.548), dial(a, 0.274, 0.548), 0xcf862b);
      tri(dial(a, 0.274, 0.548), dial(b, 0.274, 0.548), dial(a, 0, 0.548), dark);
      emission = 1;
      tri(dial(a, 0.246, 0.552), dial(b, 0.246, 0.552), dial(a, 0, 0.552), ivory);
      emission = 0;
      if (k % 2 === 0)
        quad(
          dial(a - 0.05, 0.23, 0.557),
          dial(a + 0.05, 0.23, 0.557),
          dial(a + 0.04, 0.185, 0.557),
          dial(a - 0.04, 0.185, 0.557),
          dark,
        );
    }
    for (const a of [-0.98, 1.047]) {
      const l = a < 0 ? 0.139 : 0.193;
      quad(
        dial(a - 1.57, 0.019, 0.563),
        dial(a + 1.57, 0.019, 0.563),
        dial(a + 0.05, l, 0.563),
        dial(a - 0.05, l, 0.563),
        dark,
      );
    }
  }

  function garden(t) {
    const y = elevation(t.level);
    d = 0;
    box(0, y - 0.02, 0, 1, 0.06, 1, ivory);
    box(0, y + 0.04, 0, 0.995, 0.013, 0.995, 0x8bb842);
    box(0, y + 0.053, 0, 0.324, 0.009, 0.324, 0xffd697);
    for (d = 0; d < 4; d++) {
      const next = 1 << d;
      if (t.paths & next || world[neighbours[i][d]] & bit(t.level + 1)) {
        box(0, y + 0.053, 0.331, 0.324, 0.009, 0.338, 0xffd697);
        continue;
      }
      box(0, y + 0.045, 0.46, 1, 0.086, 0.08, stone);
      box(0, y + 0.24, 0.46, 1, 0.04, 0.087, ivory);
      if (compact) continue;
      for (let k = -3; k <= 3; k++) box(k * 0.146, y + 0.13, 0.46, 0.044, 0.11, 0.046, ivory);
      shrub(-0.02, y + 0.085, 0.36, 0.16);
      for (const x of [-0.28, 0.22, 0.29]) {
        const h = 0.18 + (hash(key * 13 + d * 2 + Math.floor(x * 29)) % 5) * 0.08;
        box(x, y + 0.15 - h, 0.524, 0.08, h, 0.054, 0x55954a);
        box(x, y + 0.128 - h, 0.564, 0.064, 0.066, 0.06, x > 0 ? 0xff6244 : 0xe85a94);
      }
    }
    d = 0;
    if (compact) return;
    tree(-0.27, y + 0.05, -0.25, 0.75 + (hash(key) % 4) * 0.145);
    if (key % 3) tree(-0.285, y + 0.05, 0.236, 0.56);
    shrub(0.27, y + 0.05, -0.254, 0.153);
    lamp(0.305, y + 0.05, 0.285);
  }

  function roof(t) {
    const y = elevation(t.level),
      clay = !t.copper;
    const tiles = clay ? 0xe4512d : 0x237387,
      ridge = clay ? 0xff9960 : 0x56b6b0;
    const rise = clay ? 0.38 : 0.255;
    const tower = !t.ridges && !(t.mask & 15) && t.level >= 4;
    const apex = p(0, y + rise, 0);
    // Short horizontal courses follow the varying pitch of the two materials.
    const courses = compact ? 1 : clay ? 6 : 4;
    function slates(a, b, c, e) {
      const along = (u, v, f) => u.map((coord, j) => coord + (v[j] - coord) * f);
      for (let j = 0; j < courses; j++) {
        const f = j / courses,
          g = (j + 1) / courses;
        quad(along(a, c, f), along(b, e, f), along(b, e, g), along(a, c, g), tiles, j % 2 ? 0.966 : 1);
      }
    }
    for (d = 0; d < 4; d++) {
      const joined = t.ridges & (1 << d);
      const a = p(-0.5, y, 0.5),
        b = p(0.5, y, 0.5);
      if (joined) {
        const peak = p(0, y + rise, 0.5);
        slates(a, a, peak, apex);
        slates(b, b, peak, apex);
        box(0, y + rise - 0.013, 0.25, 0.055, 0.042, 0.5, ridge);
      } else {
        slates(a, b, apex, apex);
        if (t.mask & (1 << d)) box(0, y, 0.488, 1, 0.069, 0.03, timber);
        if (!(t.mask & (1 << d))) {
          box(0, y - 0.012, 0.512, 1.08, 0.044, 0.07, tiles);
          box(0, y + 0.03, 0.514, 1.085, 0.019, 0.07, ridge);
        }
      }
      // Hip cap, mitred at the apex.
      if (!joined && !(t.ridges & (1 << (d + 3) % 4)))
        quad(
          p(-0.5, y + 0.012, 0.47),
          p(-0.47, y + 0.012, 0.5),
          p(0.013, y + rise + 0.015, 0.012),
          p(-0.012, y + rise + 0.015, -0.013),
          ridge,
        );
    }
    d = 0;
    if (compact) return;
    if (tower) {
      lathe(
        0,
        y,
        0,
        [
          [0.1, 0.35],
          [0.22, 0.36],
          [0.24, 0.32],
          [0.55, 0.32],
          [0.57, 0.37],
          [0.61, 0.37],
        ],
        ivory,
        12,
      );
      emission = 1;
      for (d = 0; d < 4; d++) panel(0, y + 0.294, 0.323, 0.124, 0.223, dark);
      emission = 0;
      d = 0;
      lathe(
        0,
        y,
        0,
        [
          [0.606, 0.405],
          [0.66, 0.4],
          [0.84, 0.337],
          [0.99, 0.179],
          [1.08, 0.043],
          [1.16, 0],
        ],
        tiles,
        12,
      );
      lathe(
        0,
        y,
        0,
        [
          [1.04, 0.026],
          [1.1, 0.067],
          [1.18, 0.018],
          [1.55, 0.014],
        ],
        0xffb32e,
      );
      tri(p(0, y + 1.54, 0), p(0.42, y + 1.448, 0), p(0, y + 1.358, 0), 0xff4728);
    } else if (hash(key) % 3 !== 0) {
      box(-0.243, y + 0.04, -0.168, 0.14, 0.344, 0.133, ivory);
      box(-0.243, y + 0.38, -0.168, 0.178, 0.055, 0.168, timber);
      box(-0.243, y + 0.435, -0.168, 0.1, 0.01, 0.097, dark);
    }
  }

  function bridge(axis) {
    d = axis;
    // The soffit follows a sampled semicircle. Its endpoints meet the two
    // facing quays, with a continuous deck and thin contrasting voussoirs.
    const top = QUAY + FLOOR;
    const arc = (j, x, r) =>
      p(x, 0.19 + 0.685 * r * Math.sin((j * Math.PI) / 16), 0.5 * r * Math.cos((j * Math.PI) / 16));
    for (let j = 0; j < 16; j++) {
      quad(arc(j, -0.248, 1), arc(j, 0.248, 1), arc(j + 1, 0.248, 1), arc(j + 1, -0.248, 1), 0x935d48);
      for (const sign of [-1, 1]) {
        const x = sign * 0.25;
        quad(
          arc(j, x, 1),
          arc(j + 1, x, 1),
          p(x, top, 0.5 * Math.cos(((j + 1) * Math.PI) / 16)),
          p(x, top, 0.5 * Math.cos((j * Math.PI) / 16)),
          0xe1b178,
        );
        quad(
          arc(j, x * 1.012, 1),
          arc(j + 1, x * 1.012, 1),
          arc(j + 1, x * 1.012, 1.119),
          arc(j, x * 1.012, 1.119),
          j % 2 ? ivory : 0xffdb9c,
        );
      }
    }
    box(0, top - 0.036, 0, 0.57, 0.067, 1, ivory);
    for (const x of [-0.255, 0.255]) {
      for (let j = -4; j <= 4; j++) box(x, top, 0.109 * j, 0.025, 0.2, 0.025, dark);
      box(x, top + 0.19, 0, 0.044, 0.038, 1, 0x974628);
    }
  }

  // Suspended floors get glazed galleries and a continuous masonry soffit.
  function gallery(t) {
    const y = elevation(t.level - 1);
    panel(0, y, 0.5, 1, FLOOR, plaster[t.paint]);
    box(0, y, 0.51, 1, 0.082, 0.075, ivory);
    box(0, y + 0.655, 0.507, 1, 0.056, 0.05, ivory);
    for (const x of [-0.3, 0, 0.3]) {
      panel(x, y + 0.128, 0.506, 0.27, 0.469, ivory);
      emission = 0.8 + (x + 0.3) * 0.23;
      glow(x, y + 0.35, 0.55, 0.87);
      panel(x, y + 0.159, 0.511, 0.213, 0.393, 0x214962);
      panel(x, y + 0.375, 0.513, 0.206, 0.167, 0x5199ab);
      emission = 0;
      panel(x, y + 0.347, 0.515, 0.224, 0.022, ivory);
      panel(x, y + 0.157, 0.516, 0.016, 0.397, ivory);
      box(x, y + 0.1, 0.524, 0.27, 0.044, 0.094, stone);
    }
    for (const x of [-0.455, 0.455]) box(x, y + 0.062, 0.515, 0.04, 0.62, 0.053, ivory);
  }

  function underside(t) {
    const y = elevation(t.level - 1);
    d = 0;
    box(0, y - 0.069, 0, 1, 0.069, 1, stone);
    if (!t.arch) {
      // Short projecting bays are carried on timber corbels.
      for (d = 0; d < 4; d++) {
        const j = neighbours[i][d];
        if (!(t.mask & (1 << d)) || !(world[j] & bit(t.level - 1))) continue;
        for (const x of [-0.33, 0.33]) {
          box(x, y - 0.122, 0.16, 0.065, 0.055, 0.68, timber);
          const beam = (s, h, z) => p(x + s * 0.033, y - h, z);
          for (const s of [-1, 1]) tri(beam(s, 0.145, -0.12), beam(s, 0.145, 0.5), beam(s, 0.46, 0.5), timber);
          quad(beam(-1, 0.145, -0.12), beam(1, 0.145, -0.12), beam(1, 0.46, 0.5), beam(-1, 0.46, 0.5), timber);
        }
      }
      return;
    }
    const { segment, length, axis, rise } = t.arch;
    d = axis;
    const slices = length === 1 ? 16 : 8;
    const curve = (k, x, trim = 0) => {
      const u = (segment + k / slices) / length;
      const arc = Math.sqrt(Math.max(0, 4 * u * (1 - u)));
      return p(x, y - 0.158 - rise * (1 - arc) + trim, k / slices - 0.5);
    };
    for (let k = 0; k < slices; k++) {
      quad(curve(k, -0.5), curve(k, 0.5), curve(k + 1, 0.5), curve(k + 1, -0.5), 0xa6755c);
      for (const s of [-1, 1]) {
        const x = s * 0.5;
        quad(
          curve(k, x),
          curve(k + 1, x),
          p(x, y - 0.065, (k + 1) / slices - 0.5),
          p(x, y - 0.065, k / slices - 0.5),
          0xd79c6a,
        );
        const outer = x * 1.012;
        quad(
          curve(k, outer),
          curve(k + 1, outer),
          curve(k + 1, outer, 0.079),
          curve(k, outer, 0.079),
          k % 2 ? ivory : 0xffce8d,
        );
        if (k === slices / 2 && length > 1) {
          box(s * 0.526, y - 0.08, 0, 0.075, 0.09, 0.19, timber);
          emission = 1;
          glow(s * 0.56, y - 0.15, 0, 0.94);
          box(s * 0.55, y - 0.21, 0, 0.061, 0.12, 0.064, 0xffc653);
          emission = 0;
          box(s * 0.55, y - 0.24, 0, 0.08, 0.032, 0.082, dark);
        }
      }
    }
  }

  // At high density, keep silhouettes, openings and roof joints but reduce
  // the mesh cost of individual windows and balconies.
  function simpleFacade(t) {
    const y = elevation(t.level - 1);
    panel(0, y, 0.5, 1, FLOOR, plaster[t.paint]);
    panel(0, y, 0.505, 1, 0.05, ivory);
    for (const x of [-0.23, 0.23]) {
      panel(x, y + 0.17, 0.51, 0.28, 0.4, ivory);
      emission = litWindow(x, y);
      panel(x, y + 0.2, 0.516, 0.21, 0.34, 0x29455c);
      emission = 0;
    }
  }

  for (i = 0; i < heights.length; i++) {
    tag = i;
    key = siteKey(i);
    resolved = -1;
    d = 0;
    const start = used;
    const levels = [];
    for (let l = 1; l <= heights[i] && (!slice || l <= slice); l++) {
      if (!(world[i] & bit(l))) continue;
      const t = columns[i][l];
      d = 0;
      if (slice) {
        const y = elevation(l - 1);
        if (l === slice) {
          box(0, y, 0, 0.98, FLOOR - 0.045, 0.98, dark);
          box(0, elevation(l) - 0.045, 0, 0.92, 0.045, 0.92, plaster[t.paint]);
          // White corner posts indicate another occupied floor above the cut.
          if (t.mask & 32)
            for (const x of [-0.38, 0.38])
              for (const z of [-0.38, 0.38]) box(x, elevation(l), z, 0.09, 0.019, 0.09, ivory);
        } else {
          box(0, y, 0, 0.967, elevation(l) - y - 0.017, 0.967, l === 1 ? 0x78969b : 0x75859a);
        }
      } else if (blocks) {
        box(
          0,
          elevation(l - 1),
          0,
          0.968,
          elevation(l) - elevation(l - 1) - 0.022,
          0.968,
          l === 1 ? stone : plaster[t.paint],
        );
      } else if (l === 1) {
        quay();
      } else {
        resolved = t.resolved;
        const suspended = !(t.mask & 16);
        if (suspended) underside(t);
        for (d = 0; d < 4; d++) {
          if (t.mask & (1 << d)) continue;
          if (compact) simpleFacade(t);
          else if (suspended) gallery(t);
          else facade(t);
        }
        d = 0;
        if (t.garden) garden(t);
        else if (t.top) roof(t);
        else if (!(t.mask & 32)) {
          // A walkable terrace beneath a gap. Keep the opening clear.
          box(0, elevation(l) - 0.055, 0, 1, 0.055, 1, ivory);
          for (let j = -2; j <= 2; j++) box(j * 0.193, elevation(l), 0, 0.185, 0.009, 0.966, stone);
        }
      }
      levels.push({ level: l, end: used });
    }
    if (!blocks && !slice && !heights[i]) {
      const span = bridges.find((b) => b.i === i);
      if (span) {
        bridge(span.axis);
        levels.push({ level: 0, end: used });
      }
    }
    if (used !== start)
      ranges.push({ i, start, end: used, levels, center: point(i, 0, 0, 0), height: elevation(heights[i]) + 1.7 });
  }
  // Bright seam caps share the roof's depth test, so a hidden break
  // cannot appear on the façade of a closer building.
  resolved = -1;
  if (!blocks && !slice)
    for (const seam of model.seams) {
      ({ i, d } = seam);
      tag = i;
      const y = elevation(seam.level);
      for (const sign of [-1, 1]) {
        for (const [w, h, c] of [
          [0.06, 0.046, 0xfffadc],
          [0.035, 0.057, 0xff0030],
        ]) {
          const a = p(sign * 0.46, y + h + 0.031, 0.5 - w),
            b = p(sign * 0.46, y + h + 0.031, 0.5 + w);
          quad(a, b, p(0, y + h + 0.38, 0.5 + w), p(0, y + h + 0.38, 0.5 - w), c);
        }
      }
    }
  // Moor small sailing boats clear of the waterfront. Negative IDs let
  // the vertex shader rock them independently of the town.
  if (!blocks && !slice)
    for (const berth of [at(-4, 3), at(1, 2), at(4, -3), at(-5, -1), at(-7, 1), at(6, 3)]) {
      if (heights[berth] || passage.includes(berth) || neighbours[berth].some((j) => heights[j])) continue;
      i = berth;
      tag = -1 - i;
      d = siteKey(i) % 2 === 0 ? 1 : 0;
      for (let k = 0; k < 8; k++) {
        const hull = (a, b, h) =>
          p(Math.cos((a * Math.PI) / 4) * 0.43 * b, h, Math.sin((a * Math.PI) / 4) * 0.155 * b);
        quad(hull(k, 0.75, -0.035), hull(k + 1, 0.75, -0.035), hull(k + 1, 1, 0.135), hull(k, 1, 0.135), 0x973b27);
        quad(hull(k, 1, 0.105), hull(k + 1, 1, 0.105), hull(k + 1, 1.05, 0.146), hull(k, 1.05, 0.146), ivory);
        tri(hull(k, 1, 0.134), hull(k + 1, 1, 0.134), p(0, 0.134, 0), 0xfcaa49);
      }
      box(0.04, 0.12, 0, 0.022, 0.78, 0.024, timber);
      tri(p(0.017, 0.84, 0), p(0.017, 0.205, 0), p(-0.36, 0.205, 0.048), 0xfff6d5);
      tri(p(0.071, 0.737, 0), p(0.071, 0.206, 0), p(0.35, 0.206, 0.051), i % 2 ? 0xff6631 : ivory);
      tri(p(0.04, 0.918, 0), p(-0.17, 0.864, 0), p(0.04, 0.822, 0), 0xfd3f24);
    }
  // The ferry mesh lives in boat space. The shader steers it through the
  // channel independently from the town's static shadows and reflection.
  const staticCount = used / STRIDE;
  if (passage.length && !blocks && !slice) {
    i = -1;
    tag = -1000;
    const hull = (k, h, scale) => {
      const a = (k * Math.PI) / 8;
      return p(0.43 * Math.cos(a) * scale, h, 0.177 * Math.sin(a) * scale);
    };
    for (let k = 0; k < 16; k++) {
      quad(hull(k, -0.042, 0.73), hull(k + 1, -0.042, 0.73), hull(k + 1, 0.143, 1), hull(k, 0.143, 1), 0xc53521);
      quad(hull(k, 0.11, 1), hull(k + 1, 0.11, 1), hull(k + 1, 0.146, 1.03), hull(k, 0.146, 1.03), ivory);
      tri(hull(k, 0.146, 1.03), hull(k + 1, 0.146, 1.03), p(0, 0.146, 0), 0xe78931);
    }
    box(-0.018, 0.146, 0, 0.49, 0.144, 0.245, ivory);
    emission = 1;
    for (const x of [-0.17, -0.055, 0.06, 0.157]) box(x, 0.19, 0, 0.082, 0.08, 0.253, 0x285979);
    box(0.231, 0.187, 0, 0.01, 0.083, 0.198, 0x285979);
    emission = 0;
    box(-0.018, 0.289, 0, 0.545, 0.047, 0.292, 0xf44321);
    box(-0.128, 0.336, 0, 0.082, 0.078, 0.073, dark);
    box(-0.128, 0.367, 0, 0.087, 0.02, 0.079, ivory);
  }
  return { vertices: buffer.subarray(0, used), ranges, staticCount, lights: new Float32Array(lights) };
}

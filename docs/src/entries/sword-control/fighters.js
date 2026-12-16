import { cross3, norm3, clamp } from '../../gl-utils.js';
import { add, sub, mul, mix, dot } from './math.js';

const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1],
  O = [0, 0, 0];
const iron = 1,
  bronze = 4,
  skin = 5,
  hide = 6,
  hair = 7,
  eye = 8,
  mail = 9;
const flesh = 0xeaa16e,
  tan = 0x774632,
  coal = 0x21161b,
  brass = 0xcb8a46,
  bone = 0xffe6b7;
const saddle = 0x84472b,
  dark = 0x392327,
  ocean = 0x00515a,
  scarf = 0x008990,
  red = 0xb32c1c;
const sides = [-1, 1];
const unit = (v) => norm3(...v);

// The patterns are built once in local space. The second axis follows the
// segment, the other two keep the face and costume turned with the body.
const humanPatterns = new Map(),
  boarPatterns = new Map();
function place(m, pattern, wild, at, up, right, width = 1, height = width, depth = width) {
  const patterns = wild ? boarPatterns : humanPatterns;
  if (!patterns.has(pattern)) {
    const mesh = new m.constructor();
    pattern(mesh, wild);
    patterns.set(pattern, mesh.data.slice(0, mesh.size));
  }
  const src = patterns.get(pattern);
  if (m.size + src.length > m.data.length) {
    const data = new Float32Array(Math.max(m.size + src.length, m.data.length * 2));
    data.set(m.data);
    m.data = data;
  }
  const axis = unit(up);
  const front = unit(
    cross3(axis, Math.abs(dot(axis, right)) > 0.994 ? (Math.abs(axis[2]) < 0.9 ? Z : Y) : right),
  );
  const across = cross3(front, axis);
  const dst = m.data;
  for (let i = 0, k = m.size; i < src.length; i += 7, k += 7) {
    const x = src[i] * width,
      y = src[i + 1] * height,
      z = src[i + 2] * depth;
    for (let d = 0; d < 3; d++) dst[k + d] = at[d] + across[d] * x + axis[d] * y + front[d] * z;
    // Mail uses the colour slots for local texture coordinates. Links
    // stay attached to the sleeve when the arm swings.
    const woven = src[i + 6] === mail;
    dst[k + 3] = woven ? x : src[i + 3];
    dst[k + 4] = woven ? y : src[i + 4];
    dst[k + 5] = woven ? z : src[i + 5];
    dst[k + 6] = src[i + 6];
  }
  m.size += src.length;
}
function rings(m, rows, color, material = hide, n = 12, p = O) {
  m.profile(p, X, Z, rows, color, material, n);
}
function oval(m, p, x, y, z, c, mat = skin, n = 8) {
  rings(
    m,
    [
      [-y, x * 0.29, z * 0.29],
      [-y * 0.4, x * 0.92, z * 0.89],
      [y * 0.23, x, z],
      [y * 0.8, x * 0.69, z * 0.63],
      [y, x * 0.2, z * 0.22],
    ],
    c,
    mat,
    n,
    p,
  );
}
// Split ridges bring out the individual locks against the silhouette.
function lock(m, a, b, tip, w, colour, highlight, mat = hair) {
  const u = Math.abs(a[0]) > 0.09 && a[2] < 0.09 ? Z : X;
  const l = add(a, mul(u, w)),
    r = sub(a, mul(u, w));
  m.tri(l, b, tip, highlight, mat);
  m.tri(b, r, tip, colour, mat);
  m.tri(l, r, b, colour, mat);
  m.tri(l, tip, r, colour, mat);
}
function face(m) {
  const base = flesh,
    beard = 0x402022,
    hi = 0x693522;
  rings(
    m,
    [
      [-0.128, 0.074, 0.08, 0.033],
      [-0.086, 0.112, 0.112, 0.019],
      [-0.024, 0.129, 0.135, 0.009],
      [0.023, 0.128, 0.124, 0.006],
      [0.073, 0.129, 0.141, 0],
      [0.112, 0.105, 0.118],
      [0.142, 0.054, 0.072],
    ],
    base,
    skin,
    16,
  );
  // Angular bridge, cheek planes and upper lids. The gaze stays visible in profile.
  const nose = [0, -0.041, 0.187];
  for (const s of sides) {
    const p = (x, y, z) => [x * s, y, z];
    m.tri(p(0, 0.044, 0.147), p(0.021, -0.054, 0.151), nose, s > 0 ? base : 0xd28861, skin);
    m.tri(p(0, 0.044, 0.147), p(0.024, 0.016, 0.132), p(0.021, -0.054, 0.151), base, skin);
    m.tri(nose, p(0.023, -0.053, 0.149), p(0, -0.057, 0.145), 0x903d2b, skin);
    m.quad(
      p(0.018, -0.015, 0.15),
      p(0.097, -0.003, 0.106),
      p(0.108, -0.038, 0.1),
      p(0.041, -0.06, 0.139),
      base,
      skin,
    );
    const socket = 0x703931;
    m.quad(
      p(0.013, 0.031, 0.14),
      p(0.11, 0.055, 0.094),
      p(0.1, -0.011, 0.108),
      p(0.019, -0.015, 0.151),
      socket,
      skin,
    );
    m.quad(
      p(0.02, 0.012, 0.155),
      p(0.086, 0.023, 0.129),
      p(0.071, 0.002, 0.138),
      p(0.031, -0.003, 0.154),
      0xffefd7,
      eye,
    );
    const cx = 0.048;
    m.tube(p(cx, 0.016, 0.149), p(cx, -0.005, 0.149), 0.012, 0.011, 0x24767a, eye, 9);
    m.tube(p(cx, 0.016, 0.158), p(cx, -0.003, 0.158), 0.006, 0.006, 0x100e13, eye, 7);
    m.gem(p(cx - 0.003, 0.011, 0.165), 0.0035, 0xffffff, eye);
    m.quad(
      p(0.011, 0.031, 0.159),
      p(0.084, 0.046, 0.131),
      p(0.103, 0.04, 0.113),
      p(0.018, 0.012, 0.16),
      coal,
      hair,
    );
    m.tri(p(0.015, 0.012, 0.16), p(0.093, 0.029, 0.127), p(0.102, 0.043, 0.115), beard, hair);
  }
  rings(
    m,
    [
      [-0.19, 0.042, 0.053, 0.085],
      [-0.14, 0.097, 0.097, 0.051],
      [-0.095, 0.125, 0.129, 0.024],
      [-0.062, 0.121, 0.133, 0.018],
    ],
    beard,
    hair,
  );
  m.quad(
    [-0.044, -0.087, 0.165],
    [0.044, -0.087, 0.165],
    [0.034, -0.094, 0.164],
    [-0.034, -0.094, 0.164],
    0x201012,
    hair,
  );
  for (const s of sides) {
    const p = (x, y, z) => [x * s, y, z];
    lock(m, p(0.095, -0.047, 0.098), p(0.114, -0.106, 0.108), p(0.072, -0.166, 0.098), 0.033, beard, hi);
    m.quad(
      p(0.114, 0.007, 0.063),
      p(0.102, -0.043, 0.114),
      p(0.049, -0.098, 0.147),
      p(0.122, -0.098, 0.077),
      beard,
      hair,
    );
    lock(m, p(0.032, -0.06, 0.155), p(0.039, -0.074, 0.183), p(0.098, -0.122, 0.141), 0.037, beard, hi);
    lock(m, p(0.053, -0.113, 0.138), p(0.054, -0.138, 0.159), p(0.064, -0.19, 0.12), 0.046, beard, hi);
  }
  lock(m, [0, -0.11, 0.162], [0, -0.158, 0.183], [0, -0.205, 0.122], 0.047, beard, hi);
  rings(
    m,
    [
      [0.061, 0.147, 0.161],
      [0.104, 0.146, 0.159],
      [0.157, 0.112, 0.128],
      [0.185, 0.061, 0.075],
      [0.192, 0.02, 0.031],
    ],
    0x586579,
    iron,
    14,
  );
  rings(
    m,
    [
      [0.055, 0.15, 0.166, 0.003],
      [0.074, 0.152, 0.168, 0.002],
    ],
    0x2d3b49,
    iron,
    14,
  );
  rings(
    m,
    [
      [0.069, 0.153, 0.169, 0.003],
      [0.076, 0.152, 0.169, 0.003],
    ],
    0xb3b4ac,
    iron,
    14,
  );
  const crest = [
    [0, 0.072, 0.171],
    [0, 0.128, 0.145],
    [0, 0.181, 0.078],
    [0, 0.196, 0],
    [0, 0.18, -0.087],
    [0, 0.101, -0.162],
  ];
  for (let i = 1; i < crest.length; i++) m.tube(crest[i - 1], crest[i], 0.009, 0.009, 0x8292a3, iron, 6);
  for (let j = 0; j < 15; j++) {
    const point = (k, t) => {
      const angle = 0.788 + ((2 * Math.PI - 1.576) * k) / 15;
      return [
        (0.143 + 0.009 * t) * Math.sin(angle),
        0.061 - 0.233 * t,
        (0.156 - 0.015 * t) * Math.cos(angle) - 0.008 * t,
      ];
    };
    m.quad(point(j, 0), point(j, 1), point(j + 1, 1), point(j + 1, 0), 0x6a7281, mail);
    if (j % 3 === 0) m.gem(point(j, 0.05), 0.007, 0xe5cc8a, bronze);
  }
  for (const s of sides) {
    const p = (x, y, z) => [x * s, y, z];
    m.tube(p(0.102, 0.063, 0.114), p(0.108, -0.163, 0.095), 0.005, 0.006, 0x475465, iron, 5);
  }
}
function boarFace(m) {
  const hideColour = 0x875039,
    mane = 0x341e20;
  // A continuous wedge from forehead to the dark pad. Each section
  // has its own slope so that the brow stays distinct in silhouette.
  const shape = [
    [-0.18, 0.075, 0.062, 0.015],
    [-0.103, 0.144, 0.139, 0.014],
    [0.014, 0.166, 0.167, 0.008],
    [0.138, 0.146, 0.146, 0.001],
    [0.218, 0.123, 0.114, -0.015],
    [0.319, 0.093, 0.083, -0.044],
    [0.435, 0.078, 0.065, -0.073],
    [0.459, 0.081, 0.064, -0.074],
    [0.48, 0.071, 0.054, -0.074],
  ];
  const pt = ([z, w, h, y], k) => [w * Math.sin((Math.PI * k) / 6), y + h * Math.cos((Math.PI * k) / 6), z];
  for (let j = 1; j < shape.length; j++)
    for (let i = 0; i < 12; i++) {
      const a = shape[j - 1],
        b = shape[j];
      const c =
        j === 8
          ? 0x39242a
          : j === 7
            ? 0x8c4835
            : i === 0 || i === 11
              ? 0xb2704a
              : i <= 2 || i >= 9
                ? 0x935335
                : i === 5 || i === 6
                  ? 0x4c3028
                  : hideColour;
      m.quad(pt(a, i), pt(a, i + 1), pt(b, i + 1), pt(b, i), c, hair);
      if (j === 8) m.tri(pt(b, i), pt(b, i + 1), [0, -0.074, 0.486], 0x3c2528, hair);
    }
  for (const s of sides) {
    const p = (x, y, z) => [x * s, y, z];
    oval(m, p(0.035, -0.074, 0.481), 0.019, 0.031, 0.009, 0x120e13, hair);
    m.quad(
      p(0.118, -0.083, 0.197),
      p(0.102, -0.079, 0.304),
      p(0.077, -0.103, 0.425),
      p(0.095, -0.099, 0.309),
      coal,
      hair,
    );
    m.tri(p(0.128, -0.081, 0.203), p(0.095, -0.103, 0.302), p(0.092, -0.125, 0.257), 0xcc9264, hair);
    oval(m, p(0.134, 0.048, 0.133), 0.037, 0.035, 0.057, 0x34211d, hair);
    oval(m, p(0.153, 0.049, 0.153), 0.016, 0.014, 0.026, 0xf19c32, eye);
    oval(m, p(0.159, 0.048, 0.166), 0.009, 0.013, 0.012, 0x241217, eye);
    m.gem(p(0.164, 0.055, 0.174), 0.004, 0xffe6ba, eye);
    m.quad(
      p(0.084, 0.109, 0.204),
      p(0.169, 0.117, 0.037),
      p(0.176, 0.079, 0.13),
      p(0.128, 0.057, 0.206),
      0x603322,
      hair,
    );
    m.tri(p(0.128, 0.057, 0.206), p(0.176, 0.079, 0.13), p(0.152, 0.065, 0.185), mane, hair);
    const tip = p(0.231, 0.16, -0.098),
      l = p(0.106, 0.122, 0.018),
      r = p(0.149, 0.042, -0.028),
      k = p(0.191, 0.096, 0.008);
    m.tri(l, tip, k, hideColour, hair);
    m.tri(tip, r, k, mane, hair);
    m.tri(r, l, k, mane, hair);
    m.tri(p(0.133, 0.107, 0.026), p(0.22, 0.15, -0.079), p(0.164, 0.077, 0.016), 0xae624c, skin);
    m.tri(tip, p(0.104, 0.129, -0.09), l, mane, hair);
    m.tri(tip, p(0.104, 0.129, -0.09), r, mane, hair);
    const tusk = [
      p(0.062, -0.115, 0.328),
      p(0.107, -0.101, 0.36),
      p(0.144, -0.071, 0.357),
      p(0.158, -0.029, 0.325),
      p(0.15, 0.006, 0.287),
    ];
    const radius = [0.029, 0.032, 0.024, 0.014, 0.001];
    for (let i = 1; i < tusk.length; i++)
      m.tube(tusk[i - 1], tusk[i], radius[i - 1], radius[i], i === 1 ? 0xd4a263 : bone, hide, 8);
    m.tube(p(0.09, -0.061, 0.318), p(0.128, -0.097, 0.332), 0.015, 0.001, bone, hide, 6);
    for (let i = 0; i < 5; i++) {
      const y = 0.061 - i * 0.028;
      lock(
        m,
        p(0.136, y, 0.093),
        p(0.176, y - 0.034, 0.055),
        p(0.173 + 0.014 * Math.sin(i * 3), y - 0.098, -0.103),
        0.055,
        0x522d22,
        i % 2 ? hideColour : 0x62382a,
      );
    }
  }
  // Narrow, stiff strip of upright guard hairs, swept down the neck.
  for (let j = 0; j < 14; j++) {
    const z = 0.148 - 0.026 * j;
    const h = 0.173 - 0.05 * Math.pow(j / 13, 2);
    for (const s of sides) {
      const x = s * (0.021 + 0.014 * Math.sin(j));
      lock(
        m,
        [x, h - 0.06, z],
        [x * 1.82, h + 0.037, z - 0.014],
        [
          x * 2.35,
          h + 0.101 - 0.069 * (j / 13) ** 2 + 0.017 * Math.cos(3.21 * j),
          z - 0.025 - (0.071 * j) / 13,
        ],
        0.036,
        mane,
        j % 3 ? 0x62331f : 0x8e4828,
      );
    }
  }
}
function bristles(m, at, r, d, h, n, dir = -1) {
  for (let i = 0; i < n; i++) {
    const a = (2 * i * Math.PI) / n;
    const p = (b, t, z) => add(at, [Math.sin(b) * r * t, z, Math.cos(b) * d * t]);
    const l = p(a - 4.1 / n, 0.9, 0.012),
      rgt = p(a + 4.1 / n, 0.9, 0.012),
      k = p(a, 1.04, dir * h * 0.33);
    const end = p(a - 0.065, 1.08 + Math.sin(i * 3) * 0.07, dir * h * (0.89 + 0.19 * Math.cos(i * 2.7)));
    m.tri(l, k, end, i % 2 ? 0x5c3126 : 0x462423, hair);
    m.tri(k, rgt, end, i % 3 ? 0x935337 : 0x6a3726, hair);
    m.tri(l, rgt, k, 0x75412b, hair);
  }
}
function boarBack(m) {
  oval(m, [0, 0.051, -0.129], 0.291, 0.209, 0.191, 0x40252a, hair, 12);
  for (let i = -6; i <= 6; i++) {
    const u = i / 6,
      r = 1 - u * u;
    for (let j = 0; j < 4; j++) {
      const y = 0.09 + 0.122 * r - 0.104 * j;
      const z = -0.158 - 0.03 * r - 0.044 * Math.sin(j);
      lock(
        m,
        [u * 0.233, y, z],
        [u * 0.278, y + 0.089, z - 0.102],
        [u * 0.305, y + 0.117 - 0.081 * j + 0.043 * Math.cos(i * 3.1), z - 0.227 + 0.027 * j],
        0.056,
        i % 2 ? 0x24171d : 0x3c2020,
        i % 3 ? 0x643828 : 0x83492b,
      );
    }
  }
}
function haunch(m) {
  oval(m, [0, 0.031, -0.084], 0.284, 0.192, 0.243, 0x583128, hair, 12);
  for (const s of sides) {
    oval(m, [s * 0.119, -0.033, -0.126], 0.187, 0.207, 0.232, 0x85482d, hair, 10);
    for (let j = 0; j < 6; j++) {
      const x = s * (0.096 + 0.033 * j),
        z = -0.347 + 0.0039 * j * j;
      lock(
        m,
        [x, 0.036, z],
        [x, -0.017, z - 0.019],
        [x + s * 0.021, -0.085 - 0.04 * Math.sin(j * 2.8), z + 0.007],
        0.024,
        0x5a3023,
        0x83482c,
      );
    }
  }
  rings(
    m,
    [
      [0.068, 0.278, 0.258, -0.054],
      [0.145, 0.245, 0.224, -0.048],
    ],
    dark,
  );
  rings(
    m,
    [
      [0.088, 0.28, 0.266, -0.054],
      [0.115, 0.273, 0.254, -0.054],
    ],
    red,
  );
  for (const s of sides)
    m.quad(
      [0, 0.09, 0.22],
      [s * 0.136, 0.081, 0.18],
      [s * 0.092, -0.163, 0.226],
      [0, -0.226, 0.233],
      s === 1 ? 0xa82c1e : 0x7d231a,
      hide,
    );
}
function boarLeg(m) {
  rings(
    m,
    [
      [-0.141, 0.112, 0.12],
      [0.08, 0.165, 0.169],
      [0.377, 0.149, 0.158],
      [0.7, 0.117, 0.123],
      [1.09, 0.092, 0.091],
    ],
    0x77402d,
    hair,
    10,
  );
  bristles(m, [0, 0.38, 0], 0.15, 0.164, 0.365, 13, 1);
  rings(
    m,
    [
      [0.78, 0.116, 0.121],
      [0.856, 0.109, 0.112],
    ],
    red,
  );
}
function hock(m) {
  rings(
    m,
    [
      [-0.14, 0.082, 0.084],
      [0.11, 0.105, 0.113],
      [0.48, 0.088, 0.112],
      [0.87, 0.066, 0.085],
      [1.16, 0.061, 0.067],
    ],
    0x543027,
    hair,
    9,
  );
  bristles(m, [0, 0.34, 0], 0.098, 0.108, 0.41, 12, 1);
}
function pastern(m) {
  rings(
    m,
    [
      [-0.19, 0.062],
      [0.24, 0.058],
      [0.78, 0.066],
      [1.14, 0.083],
    ],
    0x432725,
    hair,
    9,
  );
  for (const t of [0.22, 0.42])
    rings(
      m,
      [
        [t, 0.067],
        [t + 0.101, 0.069],
      ],
      0x9b6244,
    );
  bristles(m, [0, 0.59, 0], 0.076, 0.079, 0.355, 10, 1);
}
function hoof(m) {
  for (const s of sides) {
    const p = [s * 0.061, 0, 0.052];
    rings(
      m,
      [
        [-0.106, 0.053, 0.14, 0.006],
        [-0.079, 0.056, 0.142, 0.006],
        [-0.008, 0.046, 0.105, -0.016],
        [0.036, 0.033, 0.062, -0.058],
      ],
      0x211c23,
      hide,
      8,
      p,
    );
    rings(
      m,
      [
        [-0.105, 0.054, 0.144, 0.006],
        [-0.088, 0.056, 0.145, 0.006],
      ],
      0x594946,
      hide,
      8,
      p,
    );
    m.tube([s * 0.041, 0.053, -0.058], [s * 0.056, -0.004, -0.114], 0.031, 0.003, 0x251a19, hide, 7);
  }
}
function tail(m, p, time) {
  const back = unit(cross3(unit(sub(p.chest, p.hip)), p.right));
  const up = unit(sub(p.chest, p.hip));
  const swish = 0.093 * Math.sin(time * 6.2) + 0.023 * Math.sin(time * 13);
  const at = (x, y, z) => add(p.hip, add(mul(p.right, x), add(mul(up, y), mul(back, z))));
  let prev = at(0, 0.028, -0.255);
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    const next = at(
      0.069 * Math.sin(t * 5) + t * swish,
      0.022 + 0.058 * Math.sin(t * 4.3) - 0.099 * t,
      -0.342 - 0.162 * Math.sin(2.5 * t),
    );
    m.tube(prev, next, 0.023 - 0.007 * t, 0.021 - 0.007 * t, 0xc17b4d, hair, 7);
    prev = next;
  }
  m.tube(prev, add(prev, mul(up, -0.091)), 0.036, 0.003, 0x30171c, hair, 8);
}
function torso(m, wild) {
  if (wild) {
    boarBack(m);
    // The oxblood waist wrap follows the rounded belly, above the haunches.
    rings(
      m,
      [
        [-0.419, 0.232, 0.191, 0.005],
        [-0.305, 0.257, 0.206, 0.024],
        [-0.219, 0.263, 0.21, 0.03],
        [-0.054, 0.269, 0.187, 0.016],
        [0.045, 0.262, 0.174],
        [0.139, 0.137, 0.126],
      ],
      0x313233,
      hide,
    );
    rings(
      m,
      [
        [-0.369, 0.26, 0.218, 0.019],
        [-0.301, 0.263, 0.222, 0.022],
      ],
      0x9f291c,
      hide,
    );
    rings(
      m,
      [
        [-0.317, 0.267, 0.226, 0.023],
        [-0.306, 0.266, 0.225, 0.023],
      ],
      0xe35829,
      hide,
    );
    // A dull steel gorget and an uneven lining of fur.
    rings(
      m,
      [
        [-0.049, 0.276, 0.207, 0.007],
        [0.013, 0.29, 0.198],
        [0.137, 0.146, 0.133],
      ],
      0x434751,
      iron,
    );
    rings(
      m,
      [
        [-0.05, 0.281, 0.21, 0.008],
        [-0.038, 0.282, 0.209, 0.008],
      ],
      0x9f815c,
      bronze,
    );
    for (const s of sides) {
      m.tri(
        [0, -0.139, 0.247],
        [s * 0.21, 0.014, 0.138],
        [0, 0.089, 0.172],
        s > 0 ? 0x646976 : 0x515660,
        iron,
      );
      m.tube([0, -0.136, 0.248], [s * 0.17, -0.021, 0.17], 0.007, 0.005, 0xa5997e, bronze, 5);
    }
    for (let i = -1; i <= 1; i++) m.gem([i * 0.036, -0.018, 0.216], 0.012, brass, bronze);
  } else {
    rings(
      m,
      [
        [-0.434, 0.176, 0.143],
        [-0.275, 0.183, 0.134],
        [-0.137, 0.216, 0.152],
        [-0.032, 0.267, 0.175],
        [0.049, 0.253, 0.162],
        [0.113, 0.138, 0.119],
      ],
      0x182637,
      hide,
    );
    rings(
      m,
      [
        [-0.09, 0.256, 0.175],
        [-0.009, 0.287, 0.19],
        [0.123, 0.174, 0.144],
      ],
      0x737981,
      mail,
    );
    // One diagonal leather strap, interrupted at the neck by the mail collar.
    for (const sign of sides) {
      const path = [
        [0.172, 0.092, 0.122],
        [0.137, 0.017, 0.168],
        [0.064, -0.085, 0.183],
        [-0.044, -0.177, 0.16],
        [-0.127, -0.289, 0.112],
        [-0.153, -0.349, 0.115],
      ];
      const pt = (i, d) => [
        path[i][0] + d * 0.023,
        path[i][1] - d * 0.012,
        sign * (path[i][2] - 0.012 * d * Math.sign(path[i][0])),
      ];
      for (let j = 1; j < path.length; j++)
        m.quad(pt(j - 1, -1), pt(j - 1, 1), pt(j, 1), pt(j, -1), saddle, hide);
      m.gem(pt(2, 0), 0.021, brass, bronze);
    }
    rings(
      m,
      [
        [0.064, 0.214, 0.181],
        [0.104, 0.198, 0.155],
        [0.191, 0.125, 0.133],
        [0.246, 0.112, 0.12],
      ],
      0x797e88,
      mail,
    );
    rings(
      m,
      [
        [0.045, 0.23, 0.184],
        [0.062, 0.224, 0.183],
      ],
      0x00646c,
    );
    m.tube([-0.144, 0.047, 0.119], [-0.148, 0.047, 0.153], 0.032, 0.026, brass, bronze, 10);
  }
  if (wild) return;
  rings(
    m,
    [
      [-0.403, 0.202, 0.16],
      [-0.318, 0.193, 0.153],
    ],
    0x65331e,
  );
  rings(
    m,
    [
      [-0.398, 0.205, 0.164],
      [-0.383, 0.205, 0.165],
    ],
    0x9f6037,
  );
  m.tube([0, -0.359, 0.153], [0, -0.359, 0.185], 0.061, 0.059, brass, bronze, 12);
  m.tube([0, -0.359, 0.185], [0, -0.359, 0.19], 0.042, 0.042, dark, hide, 12);
  m.gem([0, -0.359, 0.194], 0.018, 0xf0ac4a, bronze);
  for (const s of sides) {
    for (let j = 1; j < 5; j++)
      m.gem([s * 0.201 * Math.sin(j * 0.35), -0.353, 0.166 * Math.cos(j * 0.35)], 0.008, brass, bronze);
  }
}
function waist(m) {
  rings(
    m,
    [
      [-0.121, 0.182, 0.125],
      [-0.058, 0.222, 0.158],
      [0.051, 0.193, 0.145],
    ],
    0x4e2c21,
  );
}
function thigh(m) {
  const c = 0x9f542a;
  rings(
    m,
    [
      [-0.055, 0.075],
      [0.13, 0.124, 0.135],
      [0.38, 0.126, 0.133],
      [0.68, 0.105, 0.122, 0.009],
      [0.93, 0.083, 0.086],
      [1.06, 0.072, 0.076],
    ],
    c,
    hide,
    10,
  );
  for (let j = 0; j < 3; j++) {
    const t = 0.61 + 0.106 * j;
    rings(
      m,
      [
        [t, 0.111 - 0.008 * j, 0.131 - 0.009 * j, 0.01],
        [t + 0.053, 0.107 - 0.008 * j, 0.124 - 0.009 * j, 0.003],
      ],
      j === 1 ? 0x743c1f : 0x98562c,
      hide,
      10,
    );
  }
  rings(
    m,
    [
      [0.28, 0.132, 0.146],
      [0.36, 0.133, 0.146],
    ],
    0x382121,
  );
  for (let s of sides)
    m.tube([0.123 * s, 0.17, 0], [0.095 * s, 0.84, 0.025], 0.006, 0.004, 0xb17950, hide, 5);
}
function shin(m) {
  rings(
    m,
    [
      [-0.12, 0.071],
      [0.01, 0.087, 0.09],
      [0.29, 0.097, 0.111, -0.02],
      [0.64, 0.073, 0.085, -0.009],
      [0.93, 0.063, 0.071],
      [1.04, 0.063],
    ],
    0x955129,
    hide,
    10,
  );
  rings(
    m,
    [
      [0.21, 0.107, 0.116, -0.014],
      [0.44, 0.093, 0.113, -0.019],
      [0.91, 0.068, 0.084],
      [1.05, 0.076, 0.08],
    ],
    dark,
    hide,
    10,
  );
  rings(
    m,
    [
      [0.17, 0.109, 0.131, -0.011],
      [0.284, 0.096, 0.124, -0.012],
    ],
    0x25212a,
    hide,
    10,
  );
  rings(
    m,
    [
      [0.173, 0.112, 0.132, -0.011],
      [0.212, 0.11, 0.129, -0.011],
    ],
    0x473337,
    hide,
    10,
  );
}
function boot(m) {
  rings(
    m,
    [
      [-0.107, 0.091, 0.169, 0.054],
      [-0.071, 0.094, 0.174, 0.059],
    ],
    0x1e151b,
    hide,
    10,
  );
  rings(
    m,
    [
      [-0.071, 0.094, 0.174, 0.059],
      [-0.028, 0.09, 0.169, 0.055],
      [0.017, 0.084, 0.126, 0.014],
      [0.071, 0.073, 0.081, -0.009],
    ],
    0x28212a,
    hide,
    10,
  );
  rings(
    m,
    [
      [0.004, 0.088, 0.13, 0.02],
      [0.039, 0.091, 0.109, 0.023],
    ],
    dark,
  );
}
function upper(m, wild) {
  const k = wild ? 1.13 : 1;
  rings(
    m,
    [
      [-0.15, 0.07 * k],
      [0.055, 0.108 * k, 0.114 * k],
      [0.263, 0.104 * k],
      [0.49, 0.092 * k, 0.103 * k],
      [0.77, 0.079 * k, 0.091 * k],
      [1.07, 0.062 * k],
    ],
    wild ? tan : flesh,
    skin,
    10,
  );
  if (wild) {
    bristles(m, [0, 0.02, 0], 0.142, 0.151, 0.323, 14, 1);
    for (const t of [0.28, 0.38])
      rings(
        m,
        [
          [t, 0.138],
          [t + 0.052, 0.136],
        ],
        red,
        hide,
        9,
      );
  } else {
    rings(
      m,
      [
        [-0.194, 0.047],
        [0.004, 0.12],
        [0.34, 0.116],
        [0.456, 0.102],
      ],
      0x727882,
      mail,
    );
    rings(
      m,
      [
        [0.389, 0.117],
        [0.45, 0.113],
      ],
      0x6c7985,
      mail,
    );
    rings(
      m,
      [
        [0.453, 0.108],
        [0.48, 0.108],
      ],
      0x273440,
      iron,
    );
  }
}
function shoulder(m) {
  rings(
    m,
    [
      [-0.084, 0.146, 0.15],
      [-0.01, 0.15, 0.16],
      [0.09, 0.106, 0.112],
      [0.113, 0.047, 0.06],
    ],
    0x8394a2,
    iron,
  );
  rings(
    m,
    [
      [-0.086, 0.151, 0.155],
      [-0.065, 0.153, 0.163],
    ],
    0x354158,
    iron,
  );
  for (const s of sides) m.gem([s * 0.087, -0.034, 0.122], 0.015, brass, bronze);
}
function forearm(m, wild) {
  rings(
    m,
    [
      [-0.102, 0.044],
      [0.015, 0.079],
      [0.26, 0.092],
      [0.82, 0.057],
      [1.04, 0.052],
    ],
    wild ? tan : flesh,
    skin,
    9,
  );
  rings(
    m,
    [
      [0.25, 0.098],
      [0.62, 0.08],
      [0.852, 0.068],
    ],
    wild ? 0x3a2521 : 0x506273,
    wild ? hide : iron,
  );
  for (const t of [0.224, 0.33, 0.71, 0.813]) {
    const r = t < 0.5 ? 0.104 : 0.081;
    rings(
      m,
      [
        [t, r],
        [t + 0.061, r - 0.003],
      ],
      wild ? 0x8c5634 : t === 0.224 || t === 0.813 ? 0xb6b8b2 : 0x233145,
      wild ? hide : iron,
      9,
    );
  }
}
function fist(m, wild) {
  const c = wild ? tan : dark;
  oval(m, O, 0.068, 0.087, 0.076, c, wild ? skin : hide);
  for (let i = 0; i < 4; i++) {
    const y = -0.06 + i * 0.038;
    m.tube(
      [-0.055, y, 0.032],
      [0.034, y, 0.052],
      0.021,
      0.024,
      wild ? 0x8c4c33 : saddle,
      wild ? skin : hide,
      6,
    );
  }
  m.tube([0.054, 0.056, 0.031], [0.025, 0.016, 0.079], 0.032, 0.026, c, wild ? skin : hide, 7);
}
function strand(m, p, a, time, side) {
  let edge;
  for (let i = 0; i < 10; i++) {
    const u = i / 9;
    const wave = Math.sin(time * 7 - u * 6 + side);
    const depth = -0.132 - u * (0.22 + 0.24 * a.run + 0.23 * a.tuck) + wave * 0.04 * u;
    const x = -0.07 + side * (0.06 + u * 0.098) + 0.086 * wave * u;
    const y = 0.134 - u * 0.54 + 0.083 * u * Math.cos(5 * time - 7 * u) + 0.24 * u * a.run;
    const q = add(p.chest, add(mul(p.across, x), add(mul(p.bodyUp, y), mul(p.bodyForward, depth))));
    const w = mul(p.across, (0.055 + 0.013 * wave) * (i === 9 ? 0.36 : 1));
    const next = [sub(q, w), add(q, w)];
    if (edge) m.quad(edge[0], edge[1], next[1], next[0], side > 0 ? scarf : ocean, hide);
    edge = next;
  }
}
export function fighter(m, a, t, wild, only) {
  const source = a.pose,
    right = source.right;
  // Shift weight inside the collision volumes. Keep the hands, feet and all
  // contacts fixed. The IK rig takes over during flips and recovery.
  const alive = !only && a.health && !a.rig?.reaction && !a.flip;
  const rock = alive ? Math.sin(3.54 * t + (wild ? 1.9 : 0)) * (1 - a.run * 0.65) : 0;
  const push = alive ? clamp(-a.vx * 0.008, -0.055, 0.055) : 0;
  const offset = (point, x, y, z) =>
    add(point, add(mul(right, x), add(mul(source.bodyUp, y), mul(source.bodyForward, z))));
  const p = alive
    ? {
        ...source,
        hip: offset(source.hip, 0.024 * rock, -0.015 + 0.013 * rock, -0.026),
        chest: offset(source.chest, -0.013 * rock, 0.016 * rock, wild ? 0.038 : 0),
        head: offset(source.head, -0.027 * rock, 0.027 * rock - 0.013, (wild ? 0.054 : 0.012) + push),
        left: offset(source.left, -0.015 * rock, 0.017 * rock, wild ? 0.042 : 0),
        shoulder: offset(source.shoulder, -0.015 * rock, -0.017 * rock, wild ? 0.042 : 0),
      }
    : source;
  const scale = 1 + ((a.size ?? 1) - 1) * 0.52;
  const sway = only ? 0 : Math.sin(4.35 * t + (wild ? 1.7 : 0));
  const spine = sub(p.chest, p.hip);
  const local = (part, origin, up, across = right, s = 1) =>
    place(m, part, wild, origin, up, across, scale * s);
  const segment = (part, from, to, across = right) => {
    const line = sub(to, from);
    place(m, part, wild, from, line, across, scale, Math.hypot(...line));
  };
  if (!only) {
    local(wild ? haunch : waist, p.hip, spine, unit(mix(right, p.across, 0.27)));
    if (wild) tail(m, p, t);
    place(
      m,
      torso,
      wild,
      p.chest,
      spine,
      p.across,
      scale * (wild ? 1.07 : 1),
      Math.hypot(...spine) / 0.42,
      scale * (wild ? 1.06 : 1) * (1 + 0.03 * sway),
    );
    // The detached head travels independently of the falling torso.
    if (a.parts.head) {
      m.tube(
        add(p.chest, mul(spine, 0.09)),
        mix(p.chest, p.head, 0.78),
        0.133 * scale,
        0.086 * scale,
        wild ? tan : flesh,
        skin,
        10,
      );
    }
    if (!wild && a.health) strand(m, p, a, t, -1);
  }
  if (only ? only === 'head' : a.parts.head) {
    const live = !only && a.health;
    const resting = live ? 0.093 * Math.sin(t * 2.7) + (wild ? 0.042 : -0.036) + 0.067 * a.x : 0;
    // Once the motors release, use the actual shoulder line and neck direction.
    const fallen = !only && !a.health;
    const facing = fallen ? unit(sub(p.shoulder, p.left)) : add(right, mul(p.bodyForward, resting));
    const tilt = live ? 0.045 * sway + 0.07 * clamp(a.vx / 5, -1, 1) : 0;
    const axis = fallen
      ? unit(sub(p.head, p.chest))
      : unit(
          add(
            p.bodyUp,
            add(mul(right, tilt), mul(p.bodyForward, (wild ? 0.068 : 0.052) + 0.059 * rock + push * 1.6)),
          ),
        );
    const head = wild ? add(p.head, add(mul(p.bodyForward, 0.04), mul(p.bodyUp, -0.063))) : p.head;
    local(wild ? boarFace : face, head, axis, facing, wild ? 1.06 : 0.93);
  }
  for (const s of sides) {
    const leg = s > 0 ? 'rightLeg' : 'leftLeg',
      arm = s > 0 ? 'rightArm' : 'leftArm';
    if (only ? only === leg : a.parts[leg]) {
      const { hip, knee, foot } = p.legs[leg];
      const up = a.flip || a.down || only ? sub(knee, foot) : Y;
      if (wild) {
        const ankle = add(mix(knee, foot, 0.54), mul(p.bodyForward, -0.108 * scale));
        segment(boarLeg, hip, knee);
        segment(hock, knee, ankle);
        segment(pastern, ankle, foot);
      } else {
        segment(thigh, hip, knee);
        segment(shin, knee, foot);
      }
      local(wild ? hoof : boot, foot, up, add(right, mul(p.bodyForward, -s * 0.174)));
    }
    if (only ? only === arm : a.parts[arm]) {
      const [joint, elbow, hand] = s > 0 ? [p.shoulder, p.elbow, p.hand] : [p.left, p.leftElbow, p.fist];
      segment(upper, joint, elbow, p.across);
      segment(forearm, elbow, hand);
      if (!wild) {
        const lift = unit(sub(elbow, joint));
        const cap = unit(add(unit(spine), mul(lift, 0.39)));
        local(shoulder, add(joint, mul(cap, 0.027 * scale)), cap, p.across);
      }
      const gripping = s > 0 ? p.armed : p.grip;
      local(fist, hand, gripping ? p.dir : sub(elbow, hand), right);
    }
  }
}

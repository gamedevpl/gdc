import { cross3, norm3, clamp, smoothstep } from '../../gl-utils.js';
import { fighter } from './fighters.js';
import { edgeAxis } from './faces.js';
import { ruins } from './terrain.js';
import { weapons } from './equipment.js';
import { add, sub, mul, mix } from './model.js';

const UP = [0, 1, 0],
  X = [1, 0, 0],
  Z = [0, 0, 1];
const TAU = Math.PI * 2;
const steel = 1,
  glow = 2,
  stone = 3,
  brass = 4;
const gold = 0xefa742,
  lightGold = 0xffdb82,
  dark = 0x192138,
  leather = 0x522d2c;
const shift = (p, y) => [p[0], p[1] + y, p[2]];

// Flat shading derives a normal per triangle. Negative material values are
// reserved for the translucent pass, where their magnitude is opacity.
export class Batch {
  constructor() {
    this.data = new Float32Array(65536);
    this.size = 0;
  }
  tri(a, b, c, color, mat = 0) {
    if (this.size + 21 > this.data.length) {
      const buf = new Float32Array(this.data.length * 2);
      buf.set(this.data);
      this.data = buf;
    }
    const r = (color >> 16) / 255,
      g = ((color >> 8) & 255) / 255,
      blue = (color & 255) / 255;
    let n = this.size;
    for (const p of [a, b, c]) {
      this.data[n++] = p[0];
      this.data[n++] = p[1];
      this.data[n++] = p[2];
      this.data[n++] = r;
      this.data[n++] = g;
      this.data[n++] = blue;
      this.data[n++] = mat;
    }
    this.size = n;
  }
  quad(a, b, c, d, color, mat) {
    this.tri(a, b, c, color, mat);
    this.tri(c, d, a, color, mat);
  }
  // Loft a series of elliptical rings. Each row is [height,width,depth,offset].
  profile(o, right, front, rows, color, mat = 0, n = 10) {
    let last;
    for (let j = 0; j < rows.length; j++) {
      const row = rows[j];
      const h = row[0],
        w = row[1],
        d = row[2] ?? w,
        offset = row[3] ?? 0;
      const ring = [];
      const centre = shift(add(o, mul(front, offset)), h);
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n;
        ring.push(add(centre, add(mul(right, w * Math.sin(a)), mul(front, d * Math.cos(a)))));
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (last) this.quad(last[i], last[j], ring[j], ring[i], color, mat);
        else this.tri(centre, ring[i], ring[j], color, mat);
      }
      last = ring;
    }
    for (let i = 2; i < n; i++) this.tri(last[0], last[i - 1], last[i], color, mat);
  }
  tube(a, b, r, s, color, mat = 0, n = 8) {
    const dir = norm3(...sub(b, a));
    const x = norm3(...cross3(dir, Math.abs(dir[1]) > 0.9 ? Z : UP)),
      z = cross3(dir, x);
    let p, q;
    for (let i = 0; i <= n; i++) {
      const arm = add(mul(x, Math.sin((i * TAU) / n)), mul(z, Math.cos((i * TAU) / n)));
      const c = add(a, mul(arm, r)),
        d = add(b, mul(arm, s));
      if (i) {
        this.quad(p, q, d, c, color, mat);
        this.tri(a, p, c, color, mat);
        this.tri(b, q, d, color, mat);
      }
      p = c;
      q = d;
    }
  }
  gem(p, r, c, mat = 0) {
    this.profile(
      p,
      X,
      Z,
      [
        [-r, 0],
        [0, r],
        [r, 0],
      ],
      c,
      mat,
      6,
    );
  }
}

function sword(m, { dir, hand, base, tip, roll, bodyUp }, red) {
  const wing = edgeAxis(dir, roll, bodyUp);
  const normal = cross3(dir, wing);
  const at = (x) => add(hand, mul(dir, x));
  const pommel = at(-0.226);
  m.tube(pommel, base, 0.035, 0.038, leather);
  m.gem(pommel, 0.072, gold, brass);
  const end = mix(base, tip, 0.84);
  const tint = red ? 0xff5933 : 0x5effff;
  for (const side of [-1, 1]) {
    const edge = mul(wing, side);
    const guard = add(base, mul(edge, 0.202));
    m.tube(base, guard, 0.048, 0.023, gold, brass, 6);
    m.tube(guard, add(guard, mul(dir, 0.068)), 0.032, 0.01, lightGold, brass);
    const start = add(base, mul(edge, 0.079)),
      stop = add(end, mul(edge, 0.042));
    for (const face of [-1, 1]) {
      const ridge = mul(normal, face);
      const near = add(base, mul(ridge, 0.032)),
        far = add(end, mul(ridge, 0.019));
      m.quad(near, start, stop, far, side === face ? 0xd4e7fd : 0x829fc5, steel);
      m.tri(far, stop, tip, 0xfbffff, steel);
    }
    m.tube(start, stop, 0.011, 0.007, tint, glow, 4);
    m.tube(stop, tip, 0.007, 0.002, tint, glow, 4);
    m.gem(add(base, mul(normal, 0.06 * side)), 0.047, tint, glow);
  }
}

function axe(m, { dir, hand, base, tip, roll, bodyUp }, red, gear) {
  const edge = edgeAxis(dir, roll, bodyUp);
  const normal = cross3(dir, edge);
  const at = (x) => add(hand, mul(dir, x));
  const color = red ? 0xff5424 : 0x58ffff;
  const darkSteel = red ? 0x643343 : 0x3e6084;
  const heel = gear.grip ? -gear.grip - 0.14 : -0.24;
  m.tube(at(heel), tip, 0.041, 0.035, leather, 0, 9);
  for (const x of [heel + 0.01, 0.12, gear.start - 0.08, gear.length - 0.06]) {
    m.tube(at(x), at(x + 0.055), 0.051, 0.055, gold, brass);
  }
  m.gem(at(heel), 0.072, gold, brass);
  m.tube(base, tip, 0.085, 0.075, darkSteel, steel);
  const hub = mix(base, tip, 0.52);
  if (!gear.double) {
    const cap = add(hub, mul(edge, -0.154));
    m.tube(hub, cap, 0.076, 0.065, darkSteel, steel, 8);
    m.tube(cap, add(hub, mul(edge, -0.197)), 0.083, 0.081, gold, brass, 8);
  }
  // A pair of bevelled crescents on the large axe, a single one on the small axe.
  for (const side of gear.double ? [1, -1] : [1]) {
    const point = (x, y, z) =>
      add(hub, add(mul(dir, x * gear.axe), add(mul(edge, y * side * gear.axe), mul(normal, z))));
    for (const face of [-1, 1]) {
      const root = point(0, 0, 0.065 * face);
      const rim = (u, d) => point(u * (0.81 - d * 0.19), 1.01 - u * u * 0.22 - d * 0.15, 0.028 * face * d);
      const shoulder = (u) => point(0.37 * u, 0.27, 0.055 * face);
      for (let j = 0; j < 10; j++) {
        const a = j / 5 - 1,
          b = (j + 1) / 5 - 1;
        m.tri(root, shoulder(a), shoulder(b), gold, brass);
        m.quad(shoulder(a), shoulder(b), rim(b, 1), rim(a, 1), darkSteel, steel);
        m.quad(rim(a, 1), rim(b, 1), rim(b, 0), rim(a, 0), 0xe5f1ff, steel);
        m.tube(rim(a, 0), rim(b, 0), 0.012, 0.012, color, glow, 4);
      }
      m.tri(shoulder(0), rim(-0.65, 1), rim(0.65, 1), gold, brass);
      m.gem(root, 0.051, color, glow);
    }
    for (const sign of [-1, 1]) {
      m.tri(
        point(0.37 * sign, 0.27, 0.055),
        point(0.37 * sign, 0.27, -0.055),
        point(0.81 * sign, 0.79, 0),
        gold,
        brass,
      );
    }
  }
}

function shield(m, { p, n, r, up = UP }, red) {
  const u = cross3(n, up);
  const at = (d) => add(p, mul(n, d));
  const point = (angle, radius, depth) =>
    add(at(depth), add(mul(u, Math.cos(angle) * radius), mul(up, Math.sin(angle) * radius)));
  const band = (a, b, x, y, c, mat = 0) => m.tube(at(a), at(b), x * r, y * r, c, mat, 20);
  band(-0.062, 0.026, 1, 1, leather);
  band(-0.034, 0.044, 1.015, 1, gold, brass);
  band(0.044, 0.075, 0.92, 0.89, red ? 0x911835 : 0x034e70);
  band(0.075, 0.085, 0.68, 0.67, lightGold, brass);
  band(0.085, 0.096, 0.64, 0.59, red ? 0x55182c : 0x142a50);
  for (let i = 0; i < 12; i++) {
    const a = (TAU * i) / 12;
    m.gem(point(a, 0.344, 0.076), 0.021, lightGold, brass);
    const v = point(a, i % 3 ? 0.195 : 0.283, 0.104);
    for (const s of [-1, 1]) {
      m.tri(point(a, 0.067, 0.132), point(a + s * 0.37, 0.12, 0.099), v, s === 1 ? lightGold : gold, brass);
    }
  }
  band(0.097, 0.168, 0.27, 0.138, gold, brass);
  m.gem(at(0.167), 0.052, red ? 0xff5d2f : 0x66ffff, glow);
  band(-0.066, -0.072, 0.79, 0.78, dark, steel);
  band(-0.072, -0.085, 0.55, 0.49, leather);
}

function item(m, p, red, key) {
  const gear = weapons[key];
  if (gear.axe) axe(m, p, red, gear);
  else sword(m, p, red);
}

function armorMesh(m, a, time, red, only = null) {
  const p = a.pose;
  const r = p.across,
    f = p.front;
  fighter(m, a, time, red, only);
  if (!only && a.stowed && a.health) {
    const hand = add(shift(p.hip, 0.14), mul(r, -0.26));
    const gear = weapons[a.weapon];
    const y = clamp((hand[1] - 0.14) / gear.length, 0, 0.8);
    const dir = sub(mul(f, -Math.sqrt(1 - y * y)), mul(UP, y));
    item(
      m,
      { hand, dir, base: add(hand, mul(dir, gear.start)), tip: add(hand, mul(dir, gear.length)) },
      red,
      a.weapon,
    );
  }
  if (only ? only === 'weapon' : p.armed) item(m, p, red, a.weapon);
  if (only ? only === 'shield' : p.shield) shield(m, p.shield, red);
}

// Transform only vertices generated for a single rigid object. Resolve its
// lowest point against the paving even while rotating over the last bounce.
function tumble(m, offset, centre, p, pitch, yaw, roll, settle = 0) {
  const v = m.data;
  const ca = Math.cos(pitch),
    sa = Math.sin(pitch),
    cb = Math.cos(yaw),
    sb = Math.sin(yaw);
  const cc = Math.cos(roll),
    sc = Math.sin(roll);
  let min = Infinity;
  for (let i = offset; i < m.size; i += 7) {
    const x = v[i] - centre[0],
      y = v[i + 1] - centre[1],
      z = v[i + 2] - centre[2];
    const y1 = y * ca - z * sa,
      z1 = y * sa + z * ca,
      x1 = x * cc - y1 * sc;
    v[i] = p[0] + x1 * cb + z1 * sb;
    v[i + 1] = p[1] + x * sc + y1 * cc;
    v[i + 2] = p[2] + z1 * cb - x1 * sb;
    min = Math.min(min, v[i + 1]);
  }
  const push = min < 0.018 ? 0.018 - min : (0.018 - min) * settle;
  if (push) for (let i = offset + 1; i < m.size; i += 7) v[i] += push;
}

export function knight(m, a, time, red) {
  const offset = m.size;
  armorMesh(m, a, time, red);
  if (a.down && !a.rig) {
    const to = add(a.pos, mul(a.pose.forward, -0.62 * a.down));
    const centre = a.pose.hip;
    to[1] = centre[1] * (1 - a.down);
    tumble(
      m,
      offset,
      centre,
      to,
      1.49 * a.down * Math.cos(a.yaw),
      0,
      1.49 * a.down * Math.sin(a.yaw),
      a.down,
    );
  }
}

export function debris(m, g) {
  for (const piece of g.pieces) {
    const offset = m.size;
    armorMesh(m, piece, 0, piece.red, piece.part);
    let pitch = piece.angle,
      roll = pitch * 0.71;
    let settle = piece.landed ? 1 : 0;
    // Rotate dropped equipment onto the nearer flat face after first contact.
    // Pitch cancels the normal's Z component, then roll cancels X.
    if (piece.bounced && (piece.part === 'weapon' || piece.part === 'shield')) {
      const { dir, roll: twist, bodyUp, shield } = piece.pose;
      const [x, y, z] = piece.part === 'shield' ? shield.n : cross3(dir, edgeAxis(dir, twist, bodyUp));
      settle = smoothstep(0, 0.16, g.time - piece.bouncedAt);
      const nearest = (from, to) => from + Math.atan(Math.tan(to - from));
      const flat = nearest(pitch, Math.atan2(-z, y));
      const side = nearest(roll, Math.atan2(x, y * Math.cos(flat) - z * Math.sin(flat)));
      pitch += (flat - pitch) * settle;
      roll += (side - roll) * settle;
    }
    tumble(m, offset, piece.centre, piece.p, pitch, piece.turn, roll, settle);
  }
}
function polar(angle, r, y) {
  return [r * Math.sin(angle), y, r * Math.cos(angle)];
}

function ring(m, r, w, col, mat = brass) {
  for (let i = 0; i < 128; i++) {
    const a = (TAU * i) / 128,
      b = a + TAU / 128;
    m.quad(polar(a, r, 0.004), polar(b, r, 0.004), polar(b, r + w, 0.004), polar(a, r + w, 0.004), col, mat);
  }
}

function tower(m, x, z, y, w) {
  const part = (rows, c, mat = 0) => m.profile([x, y, z], X, Z, rows, c, mat, 8);
  part(
    [
      [-18, w],
      [0, w],
      [0.5, w * 1.17],
      [1, w * 1.16],
    ],
    0x625771,
  );
  part(
    [
      [1, w * 1.26],
      [1.37, w],
      [1.5, w],
      [1.6 + w * 2.7, 0.05],
    ],
    0x372e50,
  );
  part(
    [
      [1.5 + w * 2.7, 0.082],
      [2.5 + w * 2.7, 0],
    ],
    gold,
  );
  for (let j = 0; j < 8; j++) {
    const a = (TAU * (j + 0.5)) / 8;
    const point = (s, h) => add([x, y, z], polar(a + s, w * 0.935, h));
    m.quad(
      point(-0.085, -1.34),
      point(0.085, -1.34),
      point(0.085, -0.58),
      point(-0.085, -0.58),
      0xffbd66,
      glow,
    );
  }
}

// Carved drum courses, gold collars and inset compass roses. Materials
// 10–14 mark scenery that can fade between the camera and a fighter.
export function obstacles() {
  const m = new Batch();
  for (const { pos, r, h, top } of ruins) {
    const profile = (rows, c, mat = stone) => m.profile(pos, X, Z, rows, c, mat + 10, 12);
    const plinth = h < 0.8;
    profile(
      [
        [0, r + 0.12],
        [0.08, r + 0.12],
        [0.16, r + 0.04],
        [0.19, r],
      ],
      0x62556b,
    );
    const count = plinth ? 1 : h > 2 ? 5 : 2;
    const height = (h - 0.29) / count;
    for (let i = 0; i < count; i++) {
      const y = 0.18 + i * height;
      profile(
        [
          [y, r - 0.04],
          [y + 0.028, r],
          [y + height - 0.02, r],
          [y + height, r - 0.04],
        ],
        i % 2 ? 0x806c79 : 0x8e7c89,
      );
    }
    for (const y of [0.15, h - 0.13])
      profile(
        [
          [y, r + 0.035],
          [y + 0.045, r + 0.035],
        ],
        gold,
        brass,
      );
    profile(
      [
        [h - 0.1, r + 0.04],
        [h - 0.045, r + 0.06],
        [h, r],
      ],
      0xb49887,
    );
    if (!plinth) {
      for (let j = 0; j < 6; j++) {
        const angle = ((j + 0.5) * TAU) / 6;
        const p = (u, v, d = 0) => add(pos, polar(angle + u, r + 0.012 + d, v));
        const y = h * 0.53;
        m.quad(p(-0.27, y), p(0, y + 0.34), p(0.27, y), p(0, y - 0.34), 0x3c2d4d, 10);
        m.quad(p(-0.17, y, 0.01), p(0, y + 0.23, 0.01), p(0.17, y, 0.01), p(0, y - 0.23, 0.01), gold, 14);
        m.quad(p(-0.1, y, 0.02), p(0, y + 0.15, 0.02), p(0.1, y, 0.02), p(0, y - 0.15, 0.02), 0x40f9ed, 12);
      }
    }
    const p = (a, k) => add(top, polar(a, r * k, 0.008));
    for (let i = 0; i < 12; i++) {
      const t = (i * TAU) / 12;
      m.quad(p(t, 0.77), p(t, 0.88), p(t + TAU / 12, 0.88), p(t + TAU / 12, 0.77), gold, 14);
      m.tri(p(t - 0.35, 0.15), p(t, 0.72), p(t + 0.35, 0.15), i % 2 ? dark : gold, 14);
    }
  }
  return m;
}
export function courtyard() {
  const m = new Batch();
  // Slate rings with staggered joints.
  for (let k = 0; k < 11; k++) {
    const n = 8 * (k + 1),
      w = TAU / n;
    for (let i = 0; i < n; i++) {
      const a = i * w + 0.26 * k,
        b = a + w - 0.008 / (k + 1);
      const c = [0x73677a, 0x787086, 0x807589, 0x72687f, 0x746e84][(k * 23 + i * 11) % 5];
      const r = k * 0.748,
        s = r + 0.736;
      m.quad(polar(a, r, 0), polar(b, r, 0), polar(b, s, 0), polar(a, s, 0), c, stone);
    }
  }
  m.profile(
    [0, 0, 0],
    X,
    Z,
    [
      [-3, 7.7],
      [-0.018, 8.29],
    ],
    0x342d48,
    0,
    64,
  );
  for (const r of [0.49, 1.48, 2.25, 2.83, 3, 4.5, 4.67, 6]) ring(m, r, 0.026, 0xd39850);
  ring(m, 2.9, 0.05, 0xf5c371);
  ring(m, 4.45, 0.05, 0xd39850);
  ring(m, 5.63, 0.075, gold);
  for (let i = 0; i < 32; i++) {
    const a = (TAU * i) / 32;
    const p = (u, r) => polar(a + u, r, 0.006);
    m.quad(p(0, 2.34), p(0.074, 2.56), p(0, 2.78), p(-0.074, 2.56), i % 4 ? 0x46415b : gold);
    if (i % 2) continue;
    const len = i % 4 ? 1.06 : 1.425;
    m.tri(p(0, 0.11), p(0.176, 0.44), p(0, len), 0xffc270, brass);
    m.tri(p(0, 0.11), p(-0.176, 0.44), p(0, len), 0x935835, brass);
    m.tri(p(-0.046, 4.4), p(0.046, 4.4), p(0, 3.98), 0xedaa5e, brass);
  }

  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24,
      b = a + TAU / 24;
    const sector = (r, y, h, col) => {
      const p = polar(a, r, y),
        q = polar(b, r, y);
      m.quad(p, q, shift(q, h), shift(p, h), col);
      m.quad(shift(p, h), shift(q, h), polar(b, r + 0.46, y + h), polar(a, r + 0.46, y + h), 0x8f7a7b);
    };
    sector(7.7, -0.38, 0.95, 0x39314c);
    sector(7.64, 0.52, 0.11, 0x91786e);
    const post = polar(a, 7.91, 0);
    const pier = (rows, c, mat = 0) => m.profile(post, X, Z, rows, c, mat, 8);
    pier(
      [
        [-0.1, 0.42],
        [0.79, 0.396],
        [0.92, 0.454],
        [1, 0.44],
      ],
      0x554561,
    );
    if (i % 2 === 0) {
      pier(
        [
          [1, 0.339],
          [1.23, 0.225],
          [1.25, 0.25],
          [1.5, 0.465],
        ],
        0x322636,
      );
      pier(
        [
          [1.45, 0.472],
          [1.537, 0.48],
        ],
        gold,
        brass,
      );
    } else {
      pier(
        [
          [1, 0.26],
          [4.8, 0.22],
          [4.97, 0.28],
          [5.3, 0],
        ],
        0x41354e,
      );
      pier(
        [
          [1.1, 0.31],
          [1.21, 0.31],
        ],
        gold,
        brass,
      );
      pier(
        [
          [4.32, 0.31],
          [4.43, 0.31],
        ],
        gold,
        brass,
      );
    }
    const mid = polar(a, 18 + (i % 3) * 1.6, 0);
    tower(m, mid[0], mid[2], 0.2 + Math.sin(i * 12.23) * 2, 1.18);
    const far = polar(a + 0.15, 29, 0);
    tower(m, far[0], far[2], 3.4 + Math.sin(i * 7.32) * 3.2, 1.58);
    m.quad(polar(a, 22, -7), polar(b, 22, -7), polar(b, 22, 0.55), polar(a, 22, 0.55), 0x564f6b);
    for (let j = 0; j < 6; j++) {
      const h = a + ((b - a) * j) / 6;
      m.quad(
        polar(h, 21.99, 0.5),
        polar(h + 0.024, 21.99, 0.5),
        polar(h + 0.024, 21.99, 1.13),
        polar(h, 21.99, 1.13),
        0x564f6b,
      );
    }
  }
  for (let i = 0; i < 95; i++) {
    const a = (i * TAU) / 95;
    const c = polar(a, 44, 0);
    const height = 5 + 4 * Math.sin(a * 7) + 4 * Math.abs(Math.sin(i * 33.1));
    m.profile(
      c,
      X,
      Z,
      [
        [-21, 12],
        [height * 0.61, 4],
        [height, 0.1],
      ],
      0x756184,
      0,
      6,
    );
  }
  return m;
}

export function atmosphere(m, t) {
  for (let i = 0; i < 24; i++) {
    const a = (TAU * i) / 24;
    if (i % 2 === 0) {
      const o = polar(a, 7.91, 1.52);
      for (let j = 0; j < 6; j++) {
        const flame = t * 7 + i + j * 5;
        const p = add(o, polar(j * 5, 0.18, 0));
        m.tube(
          p,
          add(p, [0.1 * Math.sin(flame), 0.36 + 0.19 * Math.sin(flame * 1.6), 0.07]),
          0.132,
          0.005,
          j % 2 ? 0xff651a : 0xffca4e,
          glow,
          5,
        );
      }
    } else {
      const flag = (u, v) =>
        polar(
          a + 0.078 * u,
          7.46 - 0.13 * v * Math.sin(6 * v + u + t * 2.4 + i),
          4.34 - v * (2.37 + 0.58 * (1 - Math.abs(u)) * Math.max(0, v * 4 - 3)),
        );
      const diamond = (v) => Math.max(0, 0.62 - Math.abs(v - 0.4) * 2.48);
      for (let j = 0; j < 20; j++) {
        const a = j / 20,
          b = (j + 1) / 20;
        const row = (v) => [-1, -0.9, -diamond(v), diamond(v), 0.9, 1].map((u) => flag(u, v));
        const first = row(a),
          last = row(b);
        for (let k = 0; k < 5; k++) {
          const color = k === 2 ? lightGold : k === 0 || k === 4 ? gold : i % 4 === 1 ? 0x9b1838 : 0x00536c;
          m.quad(first[k], first[k + 1], last[k + 1], last[k], color);
        }
      }
    }
  }
  for (let i = 0; i < 90; i++) {
    const a = i * 14.19;
    const p = polar(a + t * 0.055, 3 + Math.sin(i * 113) * 3, (i * 2.45 + t * 0.4) % 4);
    m.tri(p, add(p, [0.029, 0.006, 0]), add(p, [0.021, 0.021, 0.029]), 0xffbd5a, glow);
  }
}

export function effects(m, g) {
  if (!g.locked) {
    const p = g.player.pose.local;
    const y = g.player.floor + 0.02;
    m.tri(p(-0.14, y, 0.46), p(0.14, y, 0.46), p(0, y, 0.71), 0x6bffff, -0.96);
  }
  for (const a of g.actors) {
    const color = a === g.player ? 0x43faff : 0xff5e29;
    for (let i = 1; i < a.trail.length; i++) {
      const p = a.trail[i - 1],
        q = a.trail[i];
      const alpha = Math.min(1, q.speed / 13) * (1 - (g.time - p.time) / 0.16);
      if (alpha < 0.05) continue;
      const edge = (point, t) => mix(point.base, point.tip, t);
      m.quad(edge(p, 0.22), edge(q, 0.22), q.tip, p.tip, color, -0.37 * alpha);
      m.quad(edge(p, 0.944), edge(q, 0.944), q.tip, p.tip, color, -0.87 * alpha);
    }
  }
  for (const s of g.particles) {
    const start = sub(s.p, mul(s.v, 0.044));
    m.tri(s.p, shift(start, 0.02), add(start, [0.02, -0.017, 0.02]), 0xffcf57, -Math.min(0.99, s.life * 7));
  }
}

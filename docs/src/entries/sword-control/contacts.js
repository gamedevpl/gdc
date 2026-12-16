import { clamp, norm3 } from '../../gl-utils.js';
import { add, sub, mul, mix, dot, distance, up, unit, closest } from './math.js';
import { ruins } from './terrain.js';
import { contactFace, edgeAxis, headShapes } from './faces.js';
import { weapons } from './equipment.js';

// When a shield turns with a flip, include the tilt in its projected
// extent. Only horizontal separation is allowed to move the actors.
function tiltedOverlap(a, b, delta) {
  function extent(disc, axis) {
    const d = Math.abs(dot(disc.n, axis));
    return disc.r * Math.sqrt(Math.max(0, 1 - d * d)) + 0.106 * d;
  }
  let depth = Infinity,
    normal;
  for (const axis of [up, a.n, b.n, norm3(...delta), [1, 0, 0], [0, 0, 1]]) {
    const gap = dot(delta, axis);
    const overlap = extent(a, axis) + extent(b, axis) - Math.abs(gap);
    if (overlap <= 0) return null;
    const horizontal = Math.hypot(axis[0], axis[2]);
    if (horizontal > 1e-6 && overlap / horizontal < depth) {
      depth = overlap / horizontal;
      normal = mul([axis[0], 0, axis[2]], (gap < 0 ? -1 : 1) / horizontal);
    }
  }
  return { normal, depth, point: mix(a.p, b.p, 0.5) };
}

// For upright shields test the overlapping horizontal chords against
// the faces and edges of both discs, including the raised rims.
export function shieldOverlap(a, b) {
  if (!a || !b) return null;
  const delta = sub(a.p, b.p);
  if (Math.abs(a.n[1]) + Math.abs(b.n[1]) > 1e-6) return tiltedOverlap(a, b, delta);
  const height = Math.abs(delta[1]);
  if (height >= a.r + b.r) return null;
  const chord = Math.sqrt(1 - (height / (a.r + b.r)) ** 2);
  const edge = (n) => [n[2], 0, -n[0]];
  const u = edge(a.n),
    v = edge(b.n);
  let depth = Infinity,
    normal;
  for (const axis of [a.n, b.n, u, v]) {
    const gap = dot(delta, axis);
    const reach =
      chord * (a.r * Math.abs(dot(u, axis)) + b.r * Math.abs(dot(v, axis))) +
      0.106 * (Math.abs(dot(a.n, axis)) + Math.abs(dot(b.n, axis)));
    const overlap = reach - Math.abs(gap);
    if (overlap <= 0) return null;
    if (overlap < depth) {
      depth = overlap;
      normal = mul(axis, gap < 0 ? -1 : 1);
    }
  }
  return { normal, depth, point: mix(a.p, b.p, 0.5) };
}

// Closest point on a segment to a filled disc. If the nearest point on
// the plane lies outside the rim, minimise the distance along the segment.
function disc(base, tip, shield, radius) {
  if (!shield) return;
  const { p, n, r } = shield;
  const line = sub(tip, base);
  const depth = dot(sub(base, p), n),
    span = dot(line, n);
  const width = radius + 0.082;
  if (Math.abs(depth) > width && Math.abs(depth + span) > width && depth * (depth + span) > 0) return;
  let s = Math.abs(span) > 1e-8 ? unit(-depth / span) : closest(base, tip, p, p).s;
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 10; i++) {
    const pt = mix(base, tip, s);
    const h = depth + span * s;
    const radial = sub(sub(pt, p), mul(n, h));
    const length = Math.hypot(...radial);
    const delta = length > r ? add(mul(n, h), mul(radial, 1 - r / length)) : mul(n, h);
    const derivative = dot(line, delta);
    if (i === 9 || Math.abs(derivative) < 1e-7 || (!s && derivative > 0) || (s === 1 && derivative < 0)) {
      const gap = Math.hypot(...delta);
      if (gap >= width) return;
      return {
        point: pt,
        s,
        normal: gap > 1e-7 ? mul(delta, 1 / gap) : mul(n, depth < 0 ? -1 : 1),
        depth: width - gap,
      };
    }
    if (derivative > 0) hi = s;
    else lo = s;
    s = (lo + hi) * 0.5;
  }
}

function capsule(base, tip, p, q, radius) {
  const c = closest(base, tip, p, q);
  if (c.gap >= radius) return;
  return { point: c.p, s: c.s, t: c.t, depth: radius - c.gap, normal: norm3(...sub(c.p, mix(p, q, c.t))) };
}

// A free prediction is needed for impact speed. Positions corrected by
// the solver become the next tick's starting pose, including at rest.
function motion(actor, old) {
  const p = actor.pose;
  const start = p.armed === old.armed ? old : p;
  const gear = weapons[actor.weapon];
  let travel = p.armed ? Math.max(distance(p.hand, start.hand), distance(p.tip, start.tip)) : 0;
  if (p.shield && start.shield)
    travel = Math.max(
      travel,
      distance(p.shield.p, start.shield.p) + p.shield.r * distance(p.shield.n, start.shield.n),
    );
  travel = Math.max(travel, distance(p.chest, start.chest));
  return {
    actor,
    t: 0,
    p,
    start,
    gear,
    travel: travel + (gear.axe ?? 0) * Math.abs(p.roll - start.roll),
    hand: start.hand,
    tip: start.tip,
    base: start.base,
    dh: sub(p.hand, start.hand),
    dtip: sub(p.tip, start.tip),
    zones: p.zones.map((zone, i) => ({
      zone,
      from: start.zones[i]?.part === zone.part ? start.zones[i] : zone,
    })),
    moved: false,
    contact: null,
  };
}

function interpolate(m, t, steps) {
  const { p, start } = m;
  m.t = t;
  if (p.armed) {
    m.hand = add(m.hand, mul(m.dh, 1 / steps));
    m.tip = add(m.tip, mul(m.dtip, 1 / steps));
    if (m.moved) m.tip = add(m.hand, mul(norm3(...sub(m.tip, m.hand)), m.gear.length));
    m.base = mix(m.hand, m.tip, m.gear.start / m.gear.length);
  }
  for (const z of m.zones) {
    z.a = mix(z.from.p, z.zone.p, t);
    z.b = mix(z.from.q, z.zone.q, t);
  }
  const shield = p.shield;
  const old = start.shield;
  m.shield =
    shield && old ? { ...shield, p: mix(old.p, shield.p, t), n: norm3(...mix(old.n, shield.n, t)) } : shield;
}

// Resolve a contact by turning the rigid segment about the grip. Allow
// the wrist to yield when the normal is nearly parallel to the segment.
function project(m, s, n, depth) {
  const length = m.gear.length;
  const dir = norm3(...sub(m.tip, m.hand));
  const arm = (m.gear.start + (length - m.gear.start) * s) / length;
  const tangent = sub(n, mul(dir, dot(n, dir)));
  const impulse = (depth + 0.0002) / (0.16 + arm * arm * dot(tangent, tangent));
  m.hand = add(m.hand, mul(n, 0.16 * impulse));
  const reach = distance(m.hand, m.p.shoulder);
  const limit = 0.75 + 0.16 * (m.actor.size - 1);
  if (reach > limit) m.hand = mix(m.p.shoulder, m.hand, limit / reach);
  const turned = norm3(...add(dir, mul(tangent, (arm * impulse) / length)));
  m.tip = add(m.hand, mul(turned, length));
  m.base = add(m.hand, mul(turned, m.gear.start));
  m.moved = true;
}

function relative(m, s) {
  return sub(mix(m.p.base, m.p.tip, s), mix(m.start.base, m.start.tip, s));
}

// Clip the segment against a horizontal disc swept up to the stone top.
// Check the height interval first so an overhead motion clears a plinth.
function stone(m) {
  if (!m.p.armed) return false;
  for (const o of ruins) {
    if (Math.hypot(m.tip[0] - o.pos[0], m.tip[2] - o.pos[2]) > o.r + m.gear.length + 0.2) continue;
    for (const shape of shapes(m)) {
      const { a, b, r } = shape;
      const radius = o.r + r,
        ceiling = o.h + r;
      if (Math.min(a[1], b[1]) >= ceiling) continue;
      const dx = b[0] - a[0],
        dz = b[2] - a[2],
        dy = b[1] - a[1];
      const x = a[0] - o.pos[0],
        z = a[2] - o.pos[2];
      let s = unit(-(x * dx + z * dz) / (dx * dx + dz * dz || 1));
      if (a[1] + s * dy > ceiling) s = unit((ceiling - a[1]) / dy);
      const gap = Math.hypot(x + s * dx, z + s * dz);
      if (gap >= radius) continue;
      const point = mix(a, b, s);
      const over = ceiling - point[1];
      const top = over < radius - gap && point[1] > o.h - 0.1;
      const normal = top ? [0, 1, 0] : norm3(x + s * dx, 0, z + s * dz);
      if (!m.contact)
        m.contact = { stone: true, ...surfaceContact(m, { s, point, normal }, shape, [0, 0, 0]) };
      project(m, axisParameter(shape, s), normal, top ? Math.max(0.001, over) : radius - gap);
      return true;
    }
  }
  return false;
}

function shapes(m) {
  if (m.ref === m.tip) return m.shapes;
  m.ref = m.tip;
  m.dir = norm3(...sub(m.tip, m.hand));
  const pole = m.start.bodyUp === m.p.bodyUp ? m.p.bodyUp : norm3(...mix(m.start.bodyUp, m.p.bodyUp, m.t));
  m.axis = edgeAxis(m.dir, m.start.roll + (m.p.roll - m.start.roll) * m.t, pole);
  return (m.shapes = m.gear.axe
    ? headShapes(m.base, m.tip, m.axis, m.gear)
    : [{ a: m.base, b: m.tip, r: m.p.radius }]);
}
function axisParameter(shape, t) {
  return shape.radial ? 0.52 : t;
}
function surfaceContact(m, c, shape, offset) {
  const u = c.s,
    s = axisParameter(shape, u);
  let velocity = relative(m, s);
  if (shape.offset) {
    const turn = sub(
      edgeAxis(m.p.dir, m.p.roll, m.p.bodyUp),
      edgeAxis(m.start.dir, m.start.roll, m.start.bodyUp),
    );
    velocity = add(velocity, mul(turn, shape.offset * (shape.radial ? u : 1)));
  }
  velocity = sub(velocity, offset);
  const face = contactFace(m.axis, m.dir, c.normal, velocity, shape);
  return { ...c, s, relative: velocity, face };
}

function surface(m, b, bodyOnly = false) {
  if (!m.p.armed) return false;
  let shield = false;
  if (!bodyOnly && b.shield)
    for (const shape of shapes(m)) {
      const c = disc(shape.a, shape.b, b.shield, shape.r);
      if (!c) continue;
      if (!m.contact) {
        const offset = sub(b.shield.p, b.start.shield?.p ?? b.shield.p);
        m.contact = { ...surfaceContact(m, c, shape, offset), shield: true };
      }
      project(m, axisParameter(shape, c.s), c.normal, c.depth);
      shield = true;
      break;
    }
  // The rim and the supporting arm may both obstruct the same motion.
  // Keep the first event, but satisfy both constraints on each pass.
  let best, c, patch;
  const patches = shapes(m);
  for (const z of b.zones) {
    const end = z.zone.q === b.p.hand && b.moved ? b.hand : z.b;
    for (const shape of patches) {
      const test = capsule(shape.a, shape.b, z.a, end, shape.r + z.zone.r);
      if (test && (!c || test.depth > c.depth)) {
        c = test;
        best = z;
        patch = shape;
      }
    }
  }
  if (!c) return !!shield;
  if (!m.contact) {
    const { zone, from } = best;
    const offset = sub(mix(zone.p, zone.q, c.t), mix(from.p, from.q, c.t));
    m.contact = { ...surfaceContact(m, c, patch, offset), zone: zone.part };
  }
  project(m, axisParameter(patch, c.s), c.normal, c.depth);
  return true;
}

function commit(m, dt) {
  if (!m.moved) return;
  const { actor: a, p } = m;
  // Keep the entire chain connected and prevent a hidden free pose
  // from building up velocity against an obstruction.
  const dir = norm3(...sub(m.tip, m.hand));
  const length = m.gear.length;
  const tip = add(m.hand, mul(dir, length));
  function bendFrom(root, joint, wrist, reach) {
    const axis = norm3(...sub(wrist, root));
    const pole = sub(joint, root);
    const bend = norm3(...sub(pole, mul(axis, dot(axis, pole))));
    const radius = Math.sqrt(Math.max(0, reach ** 2 - distance(root, wrist) ** 2 * 0.25));
    return add(mix(root, wrist, 0.5), mul(bend, radius));
  }
  const joints = [
    ['hand', m.hand],
    ['tip', tip],
    ['elbow', bendFrom(p.shoulder, p.elbow, m.hand, 0.375 + 0.08 * (a.size - 1))],
  ];
  if (p.grip) {
    const fist = sub(m.hand, mul(dir, p.grip));
    joints.push(['fist', fist], ['leftElbow', bendFrom(p.left, p.leftElbow, fist, 0.391)]);
  }
  for (const [key, value] of joints) {
    const node = a.rig?.nodes[key];
    if (node) node.v = mul(sub(value, m.start[key]), 0.95 / dt);
    // Capsule endpoints and motor nodes reference these same arrays.
    for (let j = 0; j < 3; j++) p[key][j] = value[j];
  }
  p.dir = dir;
  p.base = add(m.hand, mul(dir, m.gear.start));
}

// Subdivide relative travel to limit tunnelling during fast crossings.
export function solveContacts(a, b, prevA, prevB, dt) {
  const left = motion(a, prevA),
    right = motion(b, prevB);
  const steps = Math.max(1, Math.ceil((left.travel + right.travel) / 0.07));
  let steel = null;
  for (let i = 1; i <= steps; i++) {
    interpolate(left, i / steps, steps);
    interpolate(right, i / steps, steps);
    for (let pass = 0; pass < 10; pass++) {
      const wallA = stone(left),
        wallB = stone(right);
      let moved = wallA || wallB;
      if (a.pose.armed && b.pose.armed) {
        let touch, patchA, patchB;
        for (const u of shapes(left))
          for (const v of shapes(right)) {
            const c = capsule(u.a, u.b, v.a, v.b, Math.max(0.12, u.r + v.r));
            if (c && (!touch || c.depth > touch.depth)) {
              touch = c;
              patchA = u;
              patchB = v;
            }
          }
        if (touch) {
          const { s, t, point, normal, depth } = touch;
          if (!steel && !left.contact && !right.contact) {
            const u = surfaceContact(left, touch, patchA, [0, 0, 0]);
            const v = surfaceContact(right, { s: t, normal: mul(normal, -1) }, patchB, [0, 0, 0]);
            steel = { point, speed: Math.hypot(...sub(u.relative, v.relative)) / dt };
          }
          project(left, axisParameter(patchA, s), normal, depth * 0.5);
          project(right, axisParameter(patchB, t), mul(normal, -1), depth * 0.5);
          moved = true;
        }
      }
      // When wedged between a moving shield and a limb, finish on the
      // outside of the body instead of oscillating between both surfaces.
      const l = surface(left, right, pass >= 7);
      const r = surface(right, left, pass >= 7);
      if (!moved && !l && !r) break;
    }
  }
  commit(left, dt);
  commit(right, dt);
  return { steel, left: left.contact, right: right.contact };
}

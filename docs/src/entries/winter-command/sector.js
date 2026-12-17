import { groundFor } from "./navigation.js";
import { wallContact } from "./trench.js";
import { bursts } from "./bursts.js";
import { locate } from "./positions.js";
import { release, kick, fall } from "./ragdoll.js";
import { STEP } from "./simulation.js";
import { carrier, APC } from "./carrier.js";
import { batch } from "./primitives.js";
import { drawTrooper } from "./trooper.js";
import { pose, response } from "./rig.js";
import { height } from "./landscape.js";
import { convoyPoint } from "./drone.js";

import { smoothstep } from "./gl-utils.js";
const { sin, cos, hypot, ceil, min, max } = Math;
const empty = new Set();

export function columns(op) {
  const groups = [];
  for (const g of op.forces)
    if (g.strength || (g.arrived != null && g.to)) {
      const arrived = g.to && (!g.back || g.boarding) && g.arrived != null;
      const age = arrived ? op.time + op.fraction - g.arrived : -1;
      const cars = [];
      for (let i = 0; i < ceil((g.to ? g.seats : g.strength) / 8); i++) cars.push(convoyPoint(g, op.fraction, i));
      groups.push({ g, cars, age, moving: !!g.strength && !!g.to && !arrived });
    }
  return groups;
}
const tape = (side) => (side === "blue" ? 0x358eb3 : 0xb94f35);

function vehicle(mesh, p, detail, side, ramp, travel) {
  const { x, z, yaw } = p,
    c = cos(yaw),
    s = sin(yaw),
    base = height(x, z);
  const pitch = Math.atan2(height(x + 2 * c, z - 2 * s) - height(x - 2 * c, z + 2 * s), 4);
  if (!detail) {
    mesh.add("box", x, base + 1.01, z, 6.45, 1.81, 2.88, 0x414b3f, yaw, pitch);
    mesh.add("plate", x + c, base + 2.25, z - s, 1.7, 0.77, 1.76, 0x33403b, yaw, pitch);
    mesh.add("box", x - c, base + 1.97, z + s, 1, 0.12, 2.75, tape(side), yaw, pitch);
    for (const dir of [-1, 1])
      mesh.add("box", x + s * 1.35 * dir, base + 0.46, z + c * 1.35 * dir, 5.9, 1, 0.41, 0x1e2929, yaw, pitch);
    return;
  }
  const local = batch();
  carrier(local, { band: tape(side), x: 0, age: -1, offset: 0, travel, ramp, sections: empty, lost: empty });
  local.add("box", -1.72, 2.057, APC[2], 0.54, 0.08, 2.39, tape(side));
  const a = cos(pitch),
    b = sin(pitch);
  for (const [name, data] of Object.entries(local.data)) {
    const out = (mesh.data[name] ??= []);
    for (let i = 0; i < data.length; i += 16) {
      const u = data[i + 3],
        v = data[i + 7],
        w = data[i + 11] - APC[2];
      const t = a * u - b * v;
      const pos = [x + c * t + s * w, base + b * u + a * v, z - s * t + c * w];
      for (let k = 0; k < 3; k++) {
        const j = i + k * 4,
          dx = data[j],
          dy = data[j + 1],
          dz = data[j + 2],
          h = a * dx - b * dy;
        out.push(c * h + s * dz, b * dx + a * dy, -s * h + c * dz, pos[k]);
      }
      out.push(data[i + 12], data[i + 13], data[i + 14], data[i + 15]);
    }
  }
}
function grounded(a) {
  const floor = height;
  return { ...a, base: floor(a.x, a.z) + 0.712 * a.ramp, floor };
}
export function soldier(column, i) {
  const { age, g } = column;
  if (age < 0) return null;
  const a = locate(g, i, g.arrived + age);
  return a && grounded(a);
}
// Only integrate a casualty once, even if the drone leaves and returns.
const bodies = new WeakMap();
function fallen(record, age, field) {
  let body = bodies.get(record);
  const a = grounded(record.actor);
  if (!body) {
    body = release(pose(a, a.shock, record.at), [a.pace * cos(a.dir), 0, -a.pace * sin(a.dir)]);
    kick(body, ...record.axis, record.blast ? 0.67 : 0.16, sin(a.id) * 1.3);
    body.steps = 0;
    bodies.set(record, body);
  }
  // A casualty can land across a low wall or slide against its side.
  function collide(p, prev, r) {
    const top = field.top(p[0], p[2]);
    if (!top || p[1] - r >= top) return;
    if (prev[1] >= top - 0.06) {
      p[1] = top + r;
      prev[1] = p[1];
      return;
    }
    if (field.top(prev[0], prev[2]) < p[1] - r) {
      p[0] = prev[0];
      p[2] = prev[2];
    } else wallContact(p, prev, r);
  }
  while (body.awake > 0 && body.steps * STEP < age) {
    fall(body, height, { x: -Infinity, wallContact: collide });
    body.steps++;
  }
  return body.joints;
}

// A change in level of detail never changes position or simulates a second battle.
export function forces(op, cam, groups) {
  const mesh = batch(),
    near = cam.span < 240,
    range = cam.span * (cam.ratio + 0.85) + 110;
  const time = op.time + op.fraction;
  let closest,
    nearest = Infinity;
  const hulls = [],
    decks = [],
    marks = [],
    lights = [],
    shots = [];
  const hullPoints = groups.flatMap((c) => c.cars);
  const dist = (p) => hypot(p.x - cam.x, p.z - cam.z);
  hullPoints.sort((a, b) => dist(a) - dist(b));
  for (let i = 0; i < 8; i++) {
    const p = hullPoints[i] || { x: -9000, z: -9000, yaw: 0 };
    hulls.push(p.x, p.z, cos(p.yaw), -sin(p.yaw));
    decks.push(height(p.x, p.z));
  }
  const showTroops = cam.span < 450;
  for (const column of groups) {
    const { g, cars, age, moving } = column;
    if (hypot(cars[0].x - cam.x, cars[0].z - cam.z) > range + 750) continue;
    for (const p of cars) {
      const d = hypot(p.x - cam.x, p.z - cam.z);
      if (moving && d < nearest) {
        closest = p;
        nearest = d;
      }
      if (d > range) continue;
      vehicle(
        mesh,
        p,
        cam.span < 103 && d < range * 0.78,
        g.side,
        smoothstep(0, 0.92, age) * (g.back ? smoothstep(0, 1, g.boarding - op.fraction) : 1),
        g.position + (moving ? (g.back ? -1 : 1) * op.fraction * 10 : 0),
      );
    }
    if (age <= 0 || cam.span > 1100) continue;
    for (let i = 0; i < g.seats; i++) {
      const a = soldier(column, i);
      if (!a) continue;
      const { x, base: y, z, dir, id } = a;
      if (hypot(x - cam.x, z - cam.z) > range) continue;
      if (near && cam.span < 64 && hypot(x - cam.x, z - cam.z) < cam.span * (cam.ratio * 0.5 + 1.4) + 2) {
        drawTrooper(mesh, pose(a, a.shock, time), false, response(a.shock, time), a, id, null, tape(g.side));
      } else if (showTroops) {
        const j = pose(a, a.shock, time),
          cloth = g.side === "blue" ? 0x485240 : 0x746451;
        mesh.beam(j[0], j[1], 0.46, 0.52, cloth);
        for (const n of [3, 6, 9, 12]) {
          mesh.beam(j[n], j[n + 1], 0.205, 0.2, cloth);
          mesh.beam(j[n + 1], j[n + 2], 0.155, 0.17, 0x34362f);
        }
        mesh.add("ball", ...j[2], 0.42, 0.4, 0.42, 0x554f43);
        mesh.add("round", j[2][0], j[2][1] + 0.06, j[2][2], 0.43, 0.09, 0.43, tape(g.side));
        mesh.add(
          "box",
          j[1][0] + 0.48 * cos(dir),
          j[1][1] - 0.08,
          j[1][2] - 0.48 * sin(dir),
          1.13,
          0.14,
          0.117,
          0x232524,
          dir,
        );
      } else mesh.add("box", x, y + 0.58, z, 0.69, 1.16, 0.65, 0x343934, dir);
    }
  }
  for (const record of op.falls) {
    const { actor: a, at, side } = record;
    if (cam.span > 360 || dist(a) > cam.span * (cam.ratio * 0.5 + 1.2) + 5) continue;
    if (time < at) {
      const standing = grounded(a);
      drawTrooper(
        mesh,
        pose(standing, a.shock, time),
        false,
        response(a.shock, time),
        standing,
        a.id,
        null,
        tape(side),
      );
    } else if (cam.span < 63 || time - at < 2.5) {
      const j = fallen(record, time - at, groundFor(op.impacts));
      drawTrooper(mesh, j, true, 0, null, a.id, null, tape(side));
    } else {
      mesh.add("pad", a.x, height(a.x, a.z) + 0.15, a.z, 1.63, 0.37, 0.57, 0x443f34, a.dir);
    }
  }
  for (const e of op.fire) {
    const { from, to, at } = e;
    const age = time - at;
    if (age < 0 || age > 0.91) continue;
    const point = (t) => from.map((v, i) => v + (to[i] - v) * t);
    for (let i = 0; i < (e.mg ? 5 : 2); i++) {
      const t = age - i * 0.113;
      if (t < 0 || t > 0.37) continue;
      if (i === 0) shots.push({ pos: from, age: t, at: at + "-" + e.id });
      if (t < 0.073) {
        mesh.add("ball", ...from, 0.24, 0.18, 0.21, 0xffbb60, 0, 0, 0, 7);
        if (lights.length < 16) lights.push(...from, 1.2);
      }
      const u = t / 0.285,
        thick = min(0.14, 0.021 + cam.span * 0.00055);
      if (u < 1) mesh.beam(point(max(0, u - 0.074)), point(u), thick, thick, 0xffb851, 7);
    }
  }
  if (cam.attacker && cam.exposure && !cam.inbound) {
    const source = convoyPoint(cam.attacker, op.fraction),
      view = cam.view;
    const cycle = time * 0.86,
      f = cycle - Math.floor(cycle);
    if (f < 0.21 && sin(Math.floor(cycle) * 71.43) > -0.4) {
      const a = [source.x + cos(source.yaw) * 1.1, height(source.x, source.z) + 2.72, source.z - sin(source.yaw) * 1.1];
      const target = view.center.map(
        (v, i) => v + view.basis[6 + i] * cam.range + view.basis[i] * cam.span * 0.1 * sin(time * 1.35),
      );
      const interpolate = (t) => a.map((v, i) => v + (target[i] - v) * t);
      mesh.beam(interpolate(max(0, f * 4.7 - 0.09)), interpolate(f * 4.7), 0.046, 0.046, 0xff8630, 7);
      shots.unshift({ pos: a, age: f * 0.2, at: "drone" + Math.floor(cycle) });
    }
  }
  const sprites = bursts(cam, mesh, op.impacts, time, lights);
  const plumes = [],
    shadows = [];
  for (const e of op.impacts) {
    for (const [i, p] of e.points.entries()) {
      const { x, z } = p,
        y = height(x, z),
        age = time - e.time - i * 0.28;
      if (age < 0) continue;
      if (dist(p) < 425 && marks.length < 48) marks.push(x, z, 3.42 + 0.45 * sin(x * 17));
      if (age > 0.15 && age < 9 && dist(p) < range && shadows.length < 24) {
        const opacity = 0.73 * smoothstep(0.15, 1.1, age) * (1 - smoothstep(3, 9, age));
        shadows.push(x + age * 2.85, z + age * 1.35, 5 + age * 2.3, opacity);
      }
      if (age >= 1.7 && age < 32 && dist(p) < range && plumes.length < 16) plumes.push(x, y, z, age);

      if (dist(p) < range) {
        for (let j = 0; j < 90; j++) {
          const a = j * 2.39 + x,
            size = 0.045 + 0.38 * ((1 + cos(a * 233)) * 0.5) ** 4;
          const radius = 3.12 + sin(a * 128) * 0.72 + (1 + cos(a * 461)) * 2.36;
          const t = min(1, age / (0.56 + 0.86 * (0.5 + 0.5 * cos(a * 71))));
          const u = x + cos(a) * radius * t,
            v = z + sin(a) * radius * t;
          const lift = t * (1 - t) * (9 + 21 * (1 + sin(a * 53)));
          mesh.add(
            j % 3 ? "plate" : "box",
            u,
            height(u, v) + lift + 0.04 * size,
            v,
            size * 1.41,
            size * 0.88,
            size,
            j % 3 ? 0x4e3f36 : 0x735b45,
            a + 0.73 * t,
            sin(a * 17 + t * 8),
            cos(a * 11 + t * 4),
          );
        }
      }
    }
  }
  while (shadows.length < 24) shadows.push(0, 0, 1, 0);
  while (plumes.length < 16) plumes.push(0, 0, 0, -1);
  while (lights.length < 16) lights.push(0, 0, 0, 0);
  return {
    plumes,
    sprites,
    shadows,
    clock: time,
    mesh: mesh.data,
    shots,
    closest,
    hulls,
    decks,
    marks,
    lights,
    trails: op.trails,
    tick: op.time,
    impacts: op.impacts,
  };
}

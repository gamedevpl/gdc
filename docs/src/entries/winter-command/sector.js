import { batteryTime, shellPath } from "./artillery-audio.js";
import { footprint, visible } from "./camera.js";
import { chassis, runningGear, tank, truck } from "./motor-pool.js";
import { drawBattery } from "./launchers.js";
import { airCombat } from "./air-cavalry.js";
import { arc } from "./assault.js";
import { flyingParts } from "./wreckage.js";
import { grounded, eye as eyePoint } from "./sight.js";
import { groundFor } from "./navigation.js";
import { wallContact } from "./trench.js";
import { bursts } from "./bursts.js";
import { locate } from "./positions.js";
import { release, kick, fall } from "./ragdoll.js";
import { STEP } from "./simulation.js";
import { drawCrossroads } from "./crossroads.js";
import { fieldEffects } from "./battlefield-fx.js";
import { drawStrike } from "./strike-aircraft.js";
import { flights, sorties } from "./support.js";
import { liveRadar } from "./air-defence.js";
import { mountAngle, hullPitch } from "./armour.js";
import { carrier, patrolCarrier, APC } from "./carrier.js";
import { batch } from "./primitives.js";
import { drawTrooper } from "./trooper.js";
import { pose, response } from "./rig.js";
import { convoyPoint } from "./routes.js";

import { smoothstep } from "./gl-utils.js";
const { sin, cos, hypot, ceil, min, max } = Math;
const empty = new Set();

function roadSpeed(path, fraction) {
  if (!path || path.length < 2) return 0;
  const steps = path.length - 1,
    i = min(steps - 1, Math.floor(max(0, fraction) * steps));
  return Math.abs((path[i + 1].travel ?? 0) - (path[i].travel ?? 0)) * steps;
}
export function columns(op) {
  const groups = [];
  for (const g of op.forces)
    if (g.strength || (g.arrived != null && g.to)) {
      const arrived = g.to && (!g.back || g.boarding) && g.arrived != null;
      const age = arrived ? op.time + op.fraction - g.arrived : -1;
      const cars = [];
      for (let i = 0; i < ceil((g.to ? g.seats : g.strength) / 8); i++)
        if (!g.lostCars?.includes(i))
          cars.push({
            ...convoyPoint(g, op.fraction, i),
            role: g.role,
            radar: liveRadar(g) ? (op.time + op.fraction) * 1.75 : 0,
            rampClose: g.bounds?.[i]?.at,
            ...(op.combined ? runningGear(g.drive?.frames[i], op.fraction) : {}),
            bearing: mountAngle(g.mounts?.[i], op.fraction),
            damage: g.driveDamage?.[i],
            serial: g.id * 4 + i,
            speed: roadSpeed(g.drive?.frames[i], op.fraction),
            motor: g.side + g.id + "-" + i,
          });
      if (!cars.length) cars.push({ ...convoyPoint(g), absent: true });
      groups.push({ g, cars, age, field: groundFor(op.impacts), moving: !!g.strength && !!g.to && !arrived });
    }
  return groups;
}
const tape = (side) => (side === "blue" ? 0x299ed8 : 0xe44c32);

function vehicle(mesh, p, pixels, side, ramp, travel, height, detailed) {
  const { x, z, yaw } = p,
    c = cos(yaw),
    s = sin(yaw),
    base = height(x, z);
  const suspension = p.speed > 0 && p.turn != null && pixels > 12 ? chassis(p, height) : null;
  const pitch = suspension?.pitch ?? hullPitch(p, height);
  const local = batch();
  const wreck = p.at != null;
  const detail = detailed ?? pixels > 54 + 5 * sin((p.serial ?? 0) * 17);
  const model = p.role === "tank" ? tank : p.role === "truck" || p.role === "flak" ? truck : detail ? carrier : patrolCarrier;
  model(
    local,
    {
      radar: p.role === "flak" ? p.radar ?? 0 : null,
      bearing: p.bearing || 0,
      band: wreck ? 0x3f3530 : tape(side),
      x: 0,
      age: wreck ? 3 : -1,
      offset: 0,
      travel,
      ramp: p.damage?.ramp ? 0.57 * ramp : ramp,
      sections: wreck ? new Set([1, 4, 6]) : empty,
      lost: wreck || p.damage?.wheels ? new Set(["2.18:1", "-2.26:-1"]) : empty,
      dents: p.damage ? new Set(["1:1", "3:-1"]) : empty,
      hubs: suspension?.hubs,
      steer: p.steer,
      jolt:
        suspension?.jolt ??
        (wreck ? 0 : min(1, p.speed / 7) * (0.018 * sin(travel * 1.52) + 0.014 * cos(travel * 0.77))),
      tilt: suspension?.tilt ?? (wreck ? -0.115 : min(1, p.speed / 7) * 0.009 * sin(travel * 0.91)),
    },
    pixels,
  );
  if (detail && !wreck && model !== tank && model !== truck)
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
      const tint = wreck ? 0.32 : p.damage?.disabled ? 0.55 : p.damage?.engine ? 0.76 : p.damage?.hits ? 0.91 : 1;
      out.push(data[i + 12] * tint, data[i + 13] * tint, data[i + 14] * tint, data[i + 15]);
    }
  }
}

export function soldier(column, i) {
  const { age, g } = column;
  if (age < 0) return null;
  const a = locate(g, i, g.arrived + age);
  return a && grounded(a, column.field ?? groundFor([]));
}
// Only integrate a casualty once, even if the drone leaves and returns.
const bodies = new WeakMap();
const levels = new WeakMap();
function level(cam, id, pixels, threshold) {
  if (!levels.has(cam)) levels.set(cam, new Map());
  const history = levels.get(cam);
  const high = pixels > threshold * (history.get(id) ? 0.87 : 1);
  history.set(id, high);
  return high;
}
function fallen(record, age, field) {
  let body = bodies.get(record);
  const a = grounded(record.actor, field);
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
    fall(body, field.height, { x: -Infinity, wallContact: collide });
    body.steps++;
  }
  return body.joints;
}

// A change in level of detail never changes position or simulates a second battle.
export function forces(op, cam, groups) {
  const field = op.sight?.field ?? groundFor(op.impacts);
  field.refresh();
  const height = field.height;
  const mesh = batch(),
    near = cam.span < 240,
    range = footprint(cam, 190, 32) + 100;
  const time = op.time + op.fraction;
  let closest,
    nearest = Infinity;
  const hulls = [],
    decks = [],
    marks = [],
    lights = [],
    allies = [],
    shots = [];
  const hullPoints = [...op.wrecks, ...groups.flatMap((c) => c.cars.filter((p) => !p.absent))];
  const view = cam.view;
  const eye = view.persp ? view.eye : null;
  const dist = (p) => (eye ? hypot(p.x - eye[0], p.z - eye[2]) : hypot(p.x - cam.x, p.z - cam.z));
  hullPoints.sort((a, b) => dist(a) - dist(b));
  for (let i = 0; i < 8; i++) {
    const p = hullPoints[i] || { x: -9000, z: -9000, yaw: 0 };
    hulls.push(p.x, p.z, cos(p.yaw), -sin(p.yaw));
    decks.push(height(p.x, p.z));
  }
  const scale = cam.persp ? Math.max(14, cam.height / Math.max(14, cam.span)) : cam.height / cam.span;
  const pixels = 6.7 * scale;
  const showTroops = cam.persp || scale > 0.95 || cam.span < 740;
  const onScreen = (a, y, pad) => visible(view, a, y, pad);
  const nearHullCount = hullPoints.slice(0, 8).reduce((n, p, i) => (onScreen(p, height(p.x, p.z), 12) ? i + 1 : n), 0);
  const fires = [],
    flashes = [],
    breath = [];
  for (const p of op.wrecks)
    if (dist(p) < range && onScreen(p, height(p.x, p.z), 26)) {
      vehicle(mesh, p, pixels, p.side, 0, 0, height);
      if (pixels > 16 && p.role !== "tank" && p.role !== "truck" && p.role !== "flak")
        flyingParts(mesh, p, time - p.at, height, op.combined ? field : null);
      if (time - p.at < 77) fires.push({ ...p, wreck: true });
    }
  const engines = [];
  for (const column of groups) {
    const { g, cars, age, moving } = column;
    if (cars.length && !column.members && dist(cars[0]) > range + 750) continue;
    for (const p of cars) {
      if (p.absent) continue;
      const d = dist(p);
      if (p.speed > 0.2 && d < 850) engines.push(p);
      if (moving && d < nearest) {
        closest = p;
        nearest = d;
      }
      if (d > range || !onScreen(p, height(p.x, p.z), 12)) continue;
      if (cam.excludeVehicleMotor && p.motor === cam.excludeVehicleMotor) continue;
      if (p.damage?.disabled && time - p.damage.burnAt < 77) fires.push({ ...p, at: p.damage.burnAt });
      if (!moving && g.members?.length && age >= 0 && age < 0.7)
        shots.push({
          pos: [p.x, height(p.x, p.z) + 1, p.z],
          age: age - 0.5,
          id: "ramp" + p.motor,
          at: g.arrived,
          sample: "ramp",
        });
      vehicle(
        mesh,
        p,
        cam.persp && d < 165 ? Math.max(pixels, 96) : pixels,
        g.side,
        smoothstep(0, 0.92, age) * (g.back ? smoothstep(0, 1, g.boarding - op.fraction)
          : p.rampClose != null ? 1 - smoothstep(0, 0.74, time - p.rampClose) : 1),
        p.travel ?? 0,
        height,
        cam.persp && d < 165 ? true : op.combined ? level(cam, p.motor, pixels, 47 + sin(p.serial * 17) * 4) : undefined,
      );
      // Cold diesel exhaust wisps & misty headlamp cones up close on live vehicles.
      if (!p.damage?.disabled && d < 125) {
        const cy = height(p.x, p.z);
        const fx = cos(p.yaw),
          fz = -sin(p.yaw);
        const exPhase = (time * 1.35 + p.serial * 0.37) % 1;
        const exX = p.x - fx * 2.45 + fz * 0.85 + exPhase * 0.9;
        const exZ = p.z - fz * 2.45 - fx * 0.85 + exPhase * 0.45;
        breath.push([
          exX,
          cy + 1.55 + exPhase * 1.05,
          exZ,
          0.18 + exPhase * 0.42,
          0.24 * (1 - exPhase) * smoothstep(0, 0.2, exPhase),
          p.serial * 31 + 91,
          0.74,
        ]);
        const lowLight = (op.combined?.snow ?? 0) > 0.18 || (op.combined?.light ?? 1) < 0.82;
        if (lowLight && (cam.persp || cam.span < 160) && d < 95) {
          for (const side of [-0.9, 0.9]) {
            for (let b = 1; b <= 2; b++) {
              const step = 2.6 + b * 2.5;
              breath.push([
                p.x + fx * step - fz * side,
                cy + 1.18 - b * 0.14,
                p.z + fz * step + fx * side,
                0.55 + b * 0.48,
                0.085 * (1.2 - (op.combined?.light ?? 1) * 0.55 + (op.combined?.snow ?? 0) * 0.4),
                p.serial * 17 + b,
                1.0,
              ]);
            }
          }
        }
      }
    }
    if (age <= 0 || (!cam.persp && cam.span > 1250)) continue;
    for (let i = 0; i < g.seats; i++) {
      if (column.members && !column.members.has(i)) continue;
      const a = soldier(column, i);
      if (!a) continue;
      const { x, base: y, z, dir, id } = a;
      const dTroop = dist(a);
      // The helmet wearer is invisible in first person but still has a voice.
      if (g.side === "blue" && dTroop < 46)
        allies.push({ id, point: eyePoint(a, field), injured: !!g.members[i].injury });
      if (cam.excludeTrooperId != null && a.id === cam.excludeTrooperId) continue;
      if (dTroop > range || !onScreen(a, y, 5)) continue;
      const m = g.members[i];
      const at = m.launch;
      if (m.aaLaunch && time - m.aaLaunch.at < 1.6 && !g.back) {
        const { x: tx, z: tz, y: ty } = m.aaLaunch;
        const u = 0.72 / hypot(tx - x, ty - y, tz - z);
        const tube = (k) => [x + k * (tx - x) * u, y + 1.35 + k * (ty - y + 50) * u, z + k * (tz - z) * u];
        mesh.beam(tube(-1), tube(1), 0.17, 0.17, 0x514f37, 2, "round");
      } else if (at != null && time - at < 2.1 && !g.back) {
        const y0 = y + 1.38 - 0.38 * a.kneel;
        const sx = -sin(dir) * 0.18,
          sz = -cos(dir) * 0.18;
        mesh.beam(
          [x + sx - 0.44 * cos(dir), y0, z + sz + 0.44 * sin(dir)],
          [x + sx + 0.68 * cos(dir), y0, z + sz - 0.68 * sin(dir)],
          0.096,
          0.096,
          0x525638,
          2,
          "round",
        );
      } else if (op.stage && i % 8 === 0 && m.atRounds !== 0 && !a.prone && !a.ramp) {
        const u = cos(dir), v = sin(dir), h = y + 1.06 - 0.36 * a.kneel;
        const tube = (k) => [x - 0.21 * u + k * v, h + 0.86 * k, z + 0.21 * v + k * u];
        mesh.beam(tube(-0.49), tube(0.49), 0.14, 0.14, 0x6e7446, 2, "round");
        mesh.beam(tube(0.43), tube(0.51), 0.17, 0.17, 0x242722, 2, "round");
      }
      if (
        (cam.persp && dTroop < 110) ||
        (near &&
          (cam.span < 88 ||
            (op.combined ? level(cam, id, scale, 5.75 + sin(id * 17) * 0.7) : scale > 6.1 + sin(id * 17) * 0.8)))
      ) {
        const jPose = pose(a, a.shock, time);
        drawTrooper(mesh, jPose, false, response(a.shock, time), a, id, null, tape(g.side));
        // Subtle cold winter breath mist rising from nearby soldiers.
        if (dTroop < 26) {
          const cycle = (time * 0.31 + (id % 19) * 0.17) % 1;
          if (cycle < 0.34) {
            const u = cycle / 0.34;
            const bx = jPose[2][0] + cos(dir) * (0.14 + u * 0.24) + u * 0.14;
            const by = jPose[2][1] - 0.04 + u * 0.22;
            const bz = jPose[2][2] - sin(dir) * (0.14 + u * 0.24) + u * 0.06;
            breath.push([bx, by, bz, 0.065 + u * 0.13, 0.22 * (1 - u) * smoothstep(0, 0.18, u), id + 503, 0.95]);
          }
        }
      } else if (showTroops) {
        const j = pose(a, a.shock, time),
          cloth = g.side === "blue" ? 0x485240 : 0x746451;
        mesh.beam(j[0], j[1], 0.46, 0.52, cloth);
        for (const n of [3, 6, 9, 12]) {
          mesh.beam(j[n], j[n + 1], 0.205, 0.2, cloth);
          mesh.beam(j[n + 1], j[n + 2], 0.155, 0.17, 0x34362f);
        }
        mesh.add("ball", ...j[2], 0.42, 0.4, 0.42, 0x554f43);
        mesh.add("round", j[2][0], j[2][1] + 0.06, j[2][2], 0.43, 0.135, 0.43, tape(g.side), 0, 0, 0, 15);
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
      } else {
        mesh.add("pad", x, y + 0.8, z, 0.54, 1.12, 0.54, 0x414739, dir);
        mesh.add("ball", x, y + 1.48, z, 0.44, 0.42, 0.44, tape(g.side));
      }
    }
  }
  for (const record of op.falls) {
    const { actor: a, at, side } = record;
    if (cam.span > 360 || !onScreen(a, height(a.x, a.z), 9)) continue;
    if (time < at) {
      const standing = grounded(a, field);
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
    } else if (cam.span < 75 + sin(a.id * 17) * 12 || time - at < 2.5) {
      const j = fallen(record, time - at, field);
      drawTrooper(mesh, j, true, 0, null, a.id, null, tape(side));
    } else {
      const j = fallen(record, time - at, field);
      mesh.beam(j[0], j[1], 0.48, 0.41, 0x443f34, 0, "pad");
      mesh.add("ball", ...j[2], 0.37, 0.32, 0.38, 0x454738);
      for (const k of [3, 6, 9, 12]) mesh.beam(j[k], j[k + 2], 0.175, 0.18, 0x353931, 0, "pad");
    }
  }
  for (const b of op.grenades) {
    const t = time - b.at;
    if (t < 0) continue;
    if (t < b.flight) {
      const u = t / b.flight;
      mesh.add("ball", ...arc(b, u), 0.16, 0.19, 0.16, 0x353825, u * 14, 0, u * 9);
      mesh.beam(arc(b, max(0, u - 0.04)), arc(b, u), 0.032, 0.032, 0xf6dca5, 8);
    } else {
      const [x, y, z] = b.to;
      flashes.push({ time: b.at + b.flight, size: 0.89, y, points: [{ x, z }] });
      shots.push({ pos: b.to, age: t - b.flight, at: b.at, id: "grenade" + b.side + b.key, sample: "cannon" });
    }
  }
  const trails = breath;
  for (const e of op.fire) {
    const { from, to, at } = e;
    const age = time - at;
    if (age < 0 || age > e.flight + (e.breach || e.rocket ? 2.45 : 0.9)) continue;
    const point = (t) => from.map((v, i) => v + (to[i] - v) * t);
    shots.push({
      to: e.to,
      flight: e.flight,
      contact: e,
      vehicle: e.vehicle,
      cannon: e.cannon,
      rocket: e.rocket,
      pos: from,
      age,
      at: at + "-" + e.id,
      mg: e.mg,
      suppressive: e.suppressive,
      id: e.id,
    });
    if (age < (e.close ? 0.081 : 0.059)) {
      const k = e.vehicle ? 0.54 : e.close ? 0.26 : 0.19;
      mesh.add("ball", ...from, k, k, k, 0xffc46b, 0, 0, 0, 7);
      if (lights.length < 16) lights.push(...from, e.vehicle ? 3.2 : e.close ? 2.1 : 1.45);
    }
    // Ejected glinting brass casing right beside close-up firing squadmates in perspective view.
    if (cam.persp && !e.vehicle && age > 0.02 && age < 0.34 && eye && hypot(from[0] - eye[0], from[2] - eye[2]) < 24) {
      const dx = to[0] - from[0],
        dz = to[2] - from[2],
        dl = hypot(dx, dz) || 1;
      const rx = -dz / dl,
        rz = dx / dl;
      const bt = age - 0.02;
      const bx = from[0] - (dx / dl) * 0.35 + rx * (0.2 + bt * 1.8);
      const by = from[1] + bt * 1.15 - 4.9 * bt * bt;
      const bz = from[2] - (dz / dl) * 0.35 + rz * (0.2 + bt * 1.8);
      if (by > height(bx, bz)) mesh.add("round", bx, by, bz, 0.016, 0.048, 0.016, 0xe8bd52, bt * 19, bt * 24, 0, 7);
    }
    const dustAge = age - e.flight;
    if (
      !e.vehicle &&
      !e.lethal &&
      !e.wounded &&
      dustAge >= 0 &&
      dustAge < 0.71 &&
      (cam.persp || cam.span < 213) &&
      onScreen({ x: to[0], z: to[2] }, to[1], 3)
    ) {
      const snow = to[1] - height(to[0], to[2]) < 0.29;
      const dir = Math.atan2(to[2] - from[2], to[0] - from[0]);
      const seed = Math.floor(at * 571) + (Number(e.id) || 0) * 29;
      // Crisp grazing tracer ricochet & spark burst on frozen ground / sandbag strikes.
      if (dustAge < 0.16 && (seed & 3) === 0) {
        const rAng = dir + 0.36 * sin(seed * 3.1);
        const rLen = 2.6 + 1.8 * (0.5 + 0.5 * cos(seed));
        const rEnd = [to[0] + cos(rAng) * rLen, to[1] + 1.1 + 0.8 * Math.abs(sin(seed)), to[2] + sin(rAng) * rLen];
        const rT = dustAge / 0.16;
        const p0 = [to[0] + (rEnd[0] - to[0]) * max(0, rT - 0.38), to[1] + (rEnd[1] - to[1]) * max(0, rT - 0.38), to[2] + (rEnd[2] - to[2]) * max(0, rT - 0.38)];
        const p1 = [to[0] + (rEnd[0] - to[0]) * rT, to[1] + (rEnd[1] - to[1]) * rT, to[2] + (rEnd[2] - to[2]) * rT];
        mesh.beam(p0, p1, 0.026, 0.026, 0xffe49e, 7);
        if (lights.length < 16 && dustAge < 0.06) lights.push(...to, 1.5);
      }
      for (let j = 0; j < 10; j++) {
        const a = dir + sin(j * 26.7 + seed) * (snow ? 1.52 : 3.1);
        const t = dustAge,
          speed = 0.62 + 0.38 * cos(seed + j * 5.61);
        const dist = t * (1.9 + speed) * speed;
        const h = t * (0.96 + speed * (e.mg ? 4.71 : 3.42) - t * 4.86);
        if (h < -0.08) continue;
        const pos = [to[0] + dist * cos(a), to[1] + h, to[2] + dist * sin(a)];
        const f = 1 - smoothstep(0.12, 0.7, t);
        trails.push([...pos, (0.078 + 0.29 * t) * (0.68 + speed), f * 0.81, j + seed, snow ? 0.9 : 0.25]);
        if (j < 5 && t < 0.39)
          mesh.add("plate", ...pos, 0.041, 0.067, 0.039, snow ? 0x827260 : 0x9f8052, j, t * 12, seed, 8);
      }
    }
    const u = age / e.flight,
      thick = e.vehicle ? min(0.28, 0.071 + cam.span * 0.0008) : min(0.14, 0.021 + cam.span * 0.00055);
    if (e.he && u >= 1) {
      flashes.push({ time: at + e.flight, size: 1.15, y: to[1], points: [{ x: to[0], z: to[2] }] });
      shots.push({ pos: to, age: age - e.flight, at: at + e.flight, id: "he" + e.id, sample: "blast" });
    }
    if (e.rocket && u < 1.8)
      for (let k = 0; k < 22; k++) {
        const t = age - e.flight * k / 22;
        if (t >= 0 && t < 0.74) trails.push([...point(k / 22), 0.26 + 0.81 * t, 0.62 - 0.8 * t, k, 0.76]);
      }
    if (e.vehicle && e.hit && u >= 1) {
      const [x, y, z] = to;
      if (e.rocket || e.breach)
        flashes.push({ time: at + e.flight, size: e.breach ? 1.5 : 0.85, y, points: [{ x, z }] });
      if (dustAge < 0.14 && (!op.sight || op.sight.sees({ x, z }, 2.3)))
        shots.push({ pos: to, age: dustAge, at: at + e.flight, id: "armour" + e.id, sample: e.breach ? "hull" : "metal" });
      // Metallic ricochet sparks flying off impacted armour up close.
      if (dustAge < 0.28 && (cam.persp || cam.span < 220)) {
        const s0 = Math.floor(at * 97) + (Number(e.id) || 0) * 13;
        for (let k = 0; k < 5; k++) {
          const sa = s0 + k * 1.37;
          const sp = 5.5 + 3.5 * ((k * 7) % 3);
          const p0 = [x + cos(sa) * sp * max(0, dustAge - 0.04), y + max(0, (3.2 + k) * max(0, dustAge - 0.04) - 4.9 * dustAge * dustAge), z + sin(sa) * sp * max(0, dustAge - 0.04)];
          const p1 = [x + cos(sa) * sp * dustAge, y + max(0, (3.2 + k) * dustAge - 4.9 * dustAge * dustAge), z + sin(sa) * sp * dustAge];
          mesh.beam(p0, p1, 0.035, 0.035, 0xffd570, 7);
        }
      }
    }
    if (e.vehicle && u >= 1 && age - e.flight < 0.13 && e.hit) {
      mesh.add("ball", ...to, 0.79, 0.72, 0.79, 0xffc465, 0, 0, 0, 7);
      if (lights.length < 16) lights.push(...to, 3.8);
    }
    // Keep a brief streak and a puff at the strike, even at low frame rates.
    if (e.close && age < e.flight + 0.115) {
      const tip = min(1, u),
        fade = 1 - max(0, age - e.flight) / 0.115;
      mesh.beam(point(max(0, tip - 0.45 * fade)), point(tip), thick * fade, thick * fade, 0xffd385, 7);
    } else if (u < 1) mesh.beam(point(max(0, u - 0.13)), point(u), thick, thick, 0xffb851, 7);
  }
  if (cam.attacker && cam.exposure && !cam.inbound &&
      (!op.sight || op.sight.motors.has("red" + cam.attacker.id + "-0"))) {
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
  const jobs = sorties(op),
    aircraft = flights(op, time, jobs);
  if (op.storm) {
    for (const site of op.storm.sites) {
      if (!onScreen(site, height(site.x, site.z), 55)) continue;
      drawBattery(site, op.incoming, mesh, height, time, trails, shots);
      if (site.destroyed != null && time - site.destroyed < 77)
        fires.push({ ...site, at: site.destroyed, wreck: true });
    }
    airCombat(op, mesh, aircraft, height, time, shots, trails, onScreen, lights);
    for (const e of op.blasts) {
      const p = e.points[0];
      flashes.push(e);
      shots.push({
        id: e.source + p.x,
        at: e.time,
        pos: [p.x, height(p.x, p.z) + 0.68, p.z],
        age: time - e.time,
        sample: e.source === "mortar" ? "blast" : "hull",
        heavy: true,
      });
    }
  }
  for (const plane of aircraft) {
    if (!plane.scout || !onScreen(plane, plane.y, 12)) continue;
    const { x, y, z, yaw } = plane;
    const part = (u, v, r, w, d, col = 0x465964) =>
      mesh.add("pad", x + cos(yaw) * u + sin(yaw) * v, y + r, z - sin(yaw) * u + cos(yaw) * v, w, 0.22, d, col, yaw);
    part(0, 0, 0, 2.1, 0.48);
    part(0, 0, 0.18, 0.39, 4.55);
    part(-0.91, 0, 0.08, 0.28, 1.55);
    for (const side of [-1, 1]) part(0, side * 1.94, 0.2, 0.4, 0.32, 0x33b6e4);
    mesh.add("ball", x + cos(yaw) * 0.69, y - 0.21, z - sin(yaw) * 0.69, 0.44, 0.38, 0.42, 0x152023, yaw, 0, 0, 11);
  }
  for (const job of jobs) if (job.kind === "air") drawStrike(mesh, job, time, height, onScreen, trails, lights, shots);
  for (const job of [op.incoming, op.shell, op.air]) {
    if (!job || job.kind === "heli" || job.kind === "rockets") continue;
    const isShell = job.kind === "shell";
    const sign = job.red ? -1 : 1;
    // Distant howitzer battery firing thump from the rear line right when the salvo is launched.
    if (isShell) {
      const batPos = [job.red ? 180 : 5820, 35, job.z];
      for (let i = 0; i < job.points.length; i++) {
        const at = batteryTime(job, i);
        const age = time - at;
        if (age >= 0 && age < 1.6)
          shots.push({ pos: batPos, age, id: "battery:" + sign + ":" + i, at, sample: "battery", round: i });
      }
    }
    for (const [i, p] of job.points.entries()) {
      const dt = job.at + i - time;
      if (dt <= 0 || dt > 3.2) continue;
      const dTo = dist(p);
      if (dTo > Math.max(range, 1450)) continue;
      const gY = height(p.x, p.z);
      const point = (t) => shellPath([p.x, gY, p.z], sign, t);
      if (isShell && dt <= 0.85) {
        const head = point(dt);
        if (onScreen(p, gY, 160) || onScreen({ x: head[0], z: head[2] }, head[1], 80)) {
          // Compact dark steel 155mm shell on terminal descent + subtle transonic vapor wisp (no white sky lasers).
          const tail = point(dt + 0.009);
          const nose = point(Math.max(0, dt - 0.002));
          const wShell = cam.persp ? 0.17 : Math.min(0.42, Math.max(0.16, cam.span * 0.001));
          mesh.beam(tail, head, wShell, wShell, 0x2c3236, 2, "round");
          mesh.beam(head, nose, wShell * 0.82, wShell * 0.82, 0x8e7c56, 10, "cone");
          for (let j = 1; j <= 4; j++) {
            const tp = point(dt + j * 0.028);
            trails.push([tp[0], tp[1], tp[2], 0.14 + j * 0.09, 0.16 * (1 - j / 5), i * 97 + j, 0.74]);
          }
        }
      }
      if (dt <= 2.2) {
        shots.push({
          pos: [p.x, gY + 6, p.z],
          age: 2.2 - dt,
          id: "incoming" + job.key + job.at + i,
          at: job.at + i,
          sample: "incoming",
          kind: job.kind,
          sign,
        });
      }
    }
  }
  if (op.combined) drawCrossroads(mesh, op.terrainImpacts ? groundFor(op.terrainImpacts) : field, cam, op, onScreen);
  if (op.combined) fieldEffects(op, cam, mesh, time, height, onScreen, trails, fires, flashes, shots);
  const sprites = bursts(
    cam,
    mesh,
    flashes.length ? [...op.impacts, ...flashes] : op.impacts,
    time,
    lights,
    fires,
    height,
    trails,
    op.combined?.snow ?? 0,
  );
  const shadows = [];
  // The fragment shader can shade sixteen scars. Sort smoothly by distance with a gentle
  // viewport bias so rotating the camera never teleports visible craters in and out.
  const scars = (op.terrainImpacts ?? op.impacts)
    .flatMap((e) => e.points)
    .filter((p) => dist(p) < 520 || (dist(p) < range && onScreen(p, height(p.x, p.z), 36)));
  const score = (p) => dist(p) + (onScreen(p, height(p.x, p.z), 36) ? 0 : 160);
  scars.sort((a, b) => score(a) - score(b));
  for (const p of scars.slice(0, 16)) marks.push(p.x, p.z, 3.42 + 0.45 * sin(p.x * 17));
  for (let k = op.impacts.length - 1; k >= 0; k--) {
    const e = op.impacts[k];
    if (time - e.time > 14) break;
    for (const [i, p] of e.points.entries()) {
      const dImp = dist(p);
      if (dImp > Math.max(range, 425)) continue;
      const { x, z } = p,
        y = height(x, z),
        age = time - e.time - i * 0.28;
      if (age < 0 || age > 9.2) continue;
      if (age > 0.15 && age < 9 && dImp < range && shadows.length < 24 && onScreen(p, y, 56)) {
        const opacity = 0.55 * smoothstep(0.15, 1.1, age) * (1 - smoothstep(2, 9, age));
        shadows.push(x + age * 2.85, z + age * 1.35, 5 + age * 1.72, opacity);
      }

      // Dynamic ballistic dirt clods fly outward on detonation and settle into the cached crater rim.
      if (age < 2.2 && dImp < range && onScreen(p, y, 24)) {
        const chunks = scale < 0.9 ? 14 : scale < 4 ? 26 : 44;
        for (let j = 0; j < chunks; j++) {
          const a = j * 2.39 + x,
            size = 0.045 + 0.38 * ((1 + cos(a * 233)) * 0.5) ** 4;
          const radius = 2.86 + sin(a * 128) * 1.28 + ((1 + cos(a * 13.7281)) * 0.5) ** 1.68 * 10.56;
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

  while (lights.length < 16) lights.push(0, 0, 0, 0);
  return {
    aircraft,
    fires: fires.sort((a, b) => dist(a) - dist(b)),

    sprites,
    shadows,
    clock: time,
    mesh: mesh.data,
    shots,
    allies,
    closest,
    engines: engines.sort((a, b) => dist(a) - dist(b)).slice(0, 4),
    hullCount: nearHullCount,
    hulls,
    decks,
    marks,
    lights,
    trails: op.trails,
    tracks: op.combined?.tracks,
    snow: op.combined?.snow,
    light: op.combined?.light,
    scuffs: op.scuffs,
    tick: op.time,
    impacts: op.terrainImpacts ?? op.impacts,
    visibleImpacts: op.impacts,
    sight: op.sight,
  };
}

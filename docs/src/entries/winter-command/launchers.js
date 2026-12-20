import { cellAt } from "./routes.js";
import { groundFor } from "./navigation.js";
import { offset } from "./ordnance.js";
import { smoothstep } from "./gl-utils.js";
const { sin, cos, hypot, atan2 } = Math;

export function batteries(op) {
  const field = groundFor(op.impacts);
  return [
    [1736, 848],
    [2070, 1890],
    [1680, 3034],
  ].map(([x, z], id) => {
    // Find a clearing big enough for a parked truck and its deployed rack.
    for (let i = 0; i < 60; i++) {
      const u = x + Math.sin(i * 2.4) * i,
        v = z + Math.cos(i * 2.4) * i;
      let clear = true;
      for (let dx = -6; dx <= 6 && clear; dx++)
        for (let dz = -4; dz <= 4; dz++)
          if (field.blocked(u + dx, v + dz)) {
            clear = false;
            break;
          }
      if (clear) {
        x = u;
        z = v;
        break;
      }
    }
    const p = { id, x, z, key: cellAt([x, z]), yaw: 0.1 * sin(3 * id), destroyed: null, reported: false };
    field.wreck(p);
    return p;
  });
}
export function attachBattery(op, job) {
  const sites = op.storm.sites.filter((p) => p.destroyed == null);
  const score = (p) => Math.abs(p.z - job.z) + (p.id === op.storm.lastBattery ? 1200 : 0);
  const site = sites.sort((a, b) => score(a) - score(b))[0];
  if (!site) return false;
  site.reported = true;
  op.storm.lastBattery = site.id;
  job.site = site;
  return true;
}
export function strikeBattery(op, point, power) {
  for (const p of op.storm.sites) {
    if (p.destroyed != null || hypot(point.x - p.x, point.z - p.z) > Math.max(3, 8 * power)) continue;
    p.destroyed = op.time;
    const job = op.incoming;
    let stopped = 0;
    if (job?.site === p) {
      // A round already airborne completes its flight.
      const fired = job.points.filter((_, i) => job.at + offset("rockets", i) - 3 < op.time);
      stopped = job.points.length - fired.length;
      if (fired.length) job.points = fired;
      else op.incoming = null;
    }
    op.event("launcher", p.key, stopped);
    for (let i = 0; i < 3; i++)
      op.storm.secondary.push({
        key: p.key,
        x: p.x + cos(i * 4) * (2 + i),
        z: p.z + sin(i * 4) * (2 + i),
        at: op.time + i + 1,
      });
  }
}
export function drawBattery(p, job, mesh, height, time, smoke, shots) {
  const destroyed = p.destroyed != null,
    active = job?.site === p && !destroyed;
  const { x, z, yaw } = p,
    y = height(x, z),
    c = cos(yaw),
    s = sin(yaw);
  const paint = destroyed ? 0x282420 : 0x626046,
    black = 0x262524;
  const at = (u, v, w) => [x + c * u + s * w, y + v, z - s * u + c * w];
  const box = (u, v, w, l, h, d, col = paint, kind = 2) =>
    mesh.add("box", ...at(u, v, w), l, h, d, destroyed ? black : col, yaw, 0, 0, destroyed ? 2 : kind);
  box(0, 0.98, 0, 8.75, 0.48, 2.52, 0x353834);
  box(3.19, 1.96, 0, 2.3, 1.76, 2.52);
  box(3.47, 2.4, 0, 1.86, 0.75, 2.555, black);
  box(3.48, 2.41, 0, 1.87, 0.66, 2.58, 0x192a30, 16);
  box(4.427, 2.41, 0, 0.07, 0.69, 0.085);
  for (const s of [-1, 1]) box(4.344, 2.41, s * 1.268, 0.15, 0.69, 0.095);
  box(3.24, 2.86, 0, 2.46, 0.21, 2.69);
  box(4.36, 1.59, 0, 0.12, 0.58, 1.28, black);
  box(2.42, 2.99, 0, 0.31, 0.05, 2.55, 0xd35838);
  box(0.97, 1.67, 0, 1.54, 1.07, 2.36);
  for (const d of [-1, 1]) {
    for (const u of [-3.34, -1.92, 1.34, 3.04]) {
      mesh.beam(at(u, 0.61, d * 0.96), at(u, 0.61, d * 1.4), 1.22, 1.22, 0x191c1e, 9, "round");
      mesh.beam(at(u, 0.61, d * 1.39), at(u, 0.61, d * 1.45), 0.61, 0.61, paint, 2, "round");
    }
    box(4.39, 1.54, d * 0.96, 0.14, 0.29, 0.45, 0xf3da9f);
    box(0.9, 1.69, d * 1.21, 0.69, 0.69, 0.07, 0xbb402d);
  }
  const tilt = active ? smoothstep(-14, -8, time - job.at) : 0;
  const aim = active ? atan2(z - job.z, job.x - x) * tilt : yaw;
  const angle = destroyed ? -0.12 : 0.06 + tilt * 0.53;
  const tube = (u, v, w) => [
    x - 1.95 + cos(aim) * u * cos(angle) + sin(aim) * w,
    y + 2.64 + u * sin(angle) + v,
    z - sin(aim) * u * cos(angle) + cos(aim) * w,
  ];
  mesh.add("round", x - 1.95, y + 1.62, z, 1.89, 0.94, 1.89, paint);
  for (let i = 0; i < 12; i++) {
    const v = (Math.floor(i / 4) - 1) * 0.39,
      w = ((i % 4) - 1.5) * 0.49;
    mesh.beam(tube(-2.39, v, w), tube(2.28, v, w), 0.41, 0.4, paint);
    mesh.beam(tube(2.28, v, w), tube(2.32, v, w), 0.32, 0.32, black, 10, "round");
    if (!active) continue;
    const age = time - job.at + 3 - offset("rockets", i);
    if (age < 0 || age > 1.3) continue;
    const origin = tube(2.4, v, w);
    if (age < 0.15 && i % 3 === 0) shots.push({ pos: origin, id: "salvo" + i, age, at: job.at, sample: "rocket" });
    for (let j = 0; j < 14; j++) {
      const u = age - j * 0.026;
      if (u > 0 && u < 0.52) smoke.push([...tube(2.4 + u * (97 + i), v, w), 0.61 + j * 0.14, 1 - j * 0.07, i + j]);
    }
    if (age < 0.52)
      mesh.beam(tube(2.4 + age * (97 + i), v, w), tube(5.2 + age * (97 + i), v, w), 0.26, 0.26, 0xff9633, 7);
    smoke.push([...tube(-3, v + 0.9 * age, w), 1.25 + age * 2.9, 0.85 * (1 - age / 1.3), i]);
  }
}

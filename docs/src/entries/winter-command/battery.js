import { cellAt, convoyPoint, duration, routeOf, travelSpeed } from "./routes.js";
import { offset } from "./ordnance.js";
import { locate } from "./positions.js";

export const fireDelay = 22,
  reload = 36,
  stock = 24,
  blastRadius = 19.2;
export const loads = [1, 3, 6];
export const shellDelay = (laser) => laser ? Math.max(4, fireDelay - 3) : fireDelay;
// Offsets are in map metres. Preview, damage and debris use the same coordinates.
const offsets = [
  [0, 0],
  [-13, -9],
  [13, 9],
  [-23, 13],
  [25, -11],
  [4, -23],
];
export const onMap = ([x, z]) => Number.isFinite(x) && Number.isFinite(z) && x >= 0 && x <= 6000 && z >= 0 && z <= 4000;
export function pattern([x, z], rounds, laser = false) {
  const k = laser ? 0.55 : 1;
  return offsets.slice(0, rounds).map(([dx, dz]) => ({ x: x + dx * k, z: z + dz * k }));
}
export const canLoad = (op, rounds) =>
  op.running &&
  !op.readyAt &&
  loads.includes(rounds) &&
  rounds <= op.ammo &&
  op.time + fireDelay + rounds - 1 <= duration;
export function requestFire(op, aim) {
  if (!aim || !canLoad(op, aim.rounds) || !onMap([aim.x, aim.z])) return false;
  const { x, z, rounds } = aim;
  const laser = !!aim.laser;
  const at = op.time + shellDelay(laser);
  const key = cellAt([x, z]);
  op.shell = { kind: "shell", key, x, z, rounds, at, laser, points: pattern([x, z], rounds, laser) };
  op.gunsReady = at + rounds - 1 + reload;
  op.ammo -= rounds;
  op.event("called", key, rounds);
  return true;
}
export function exposed(g, i, now, fraction = 0) {
  const actor = locate(g, i, now);
  const { x, z } = actor || convoyPoint(g, fraction, Math.floor(i / 8));
  return { actor, x, z };
}
export function forecast(g, i, now, dt) {
  const index = Math.floor(i / 8);
  if (!g.to) return convoyPoint(g, 0, index);
  let after = dt;
  if (g.members && (!g.back || dt < g.boarding)) {
    const a = locate(g, i, now + dt);
    if (a) return a;
    return convoyPoint(g, 0, index);
  }
  let leg = g;
  if (g.back) {
    after = Math.max(0, dt - g.boarding);
    if (g.transfer)
      leg = {
        ...g,
        route: g.transfer.route,
        position: g.transfer.start,
        start: g.transfer.start,
        back: false,
        wait: 0,
      };
  }
  const travel = travelSpeed(leg) * Math.max(0, after - leg.wait);
  const position = Math.max(0, Math.min(routeOf(leg).length, leg.position + (leg.back ? -travel : travel)));
  return convoyPoint({ ...leg, position, drive: null, wait: 0 }, 0, index);
}
export function dangerClose(
  op,
  points,
  delay = op.shell ? op.shell.at - op.time : fireDelay,
  troops = op.blue,
  kind = "shell",
) {
  for (const g of troops) {
    if (!g.strength) continue;
    for (let i = 0; i < g.seats; i++) {
      if (g.dead.includes(i)) continue;
      const a = exposed(g, i, op.time);
      if (
        points.some((p, n) => {
          const dt = delay + offset(kind, n);
          if (dt < 0) return false;
          const b = forecast(g, i, op.time, dt);
          return Math.min(Math.hypot(p.x - a.x, p.z - a.z), Math.hypot(p.x - b.x, p.z - b.z)) < blastRadius + 4;
        })
      )
        return true;
    }
  }
  return false;
}

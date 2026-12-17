import { keys, sectors, distance, convoyPoint, duration } from "./routes.js";
import { locate } from "./positions.js";

export const fireDelay = 35,
  blastRadius = 19.2;
export const loads = [1, 3, 6];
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
export function pattern([x, z], rounds) {
  return offsets.slice(0, rounds).map(([dx, dz]) => ({ x: x + dx, z: z + dz }));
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
  const at = op.time + fireDelay;
  const range = (k) => distance([x, z], sectors[k].at);
  const key = keys.slice().sort((a, b) => range(a) - range(b))[0];
  op.shell = { key, x, z, rounds, at, points: pattern([x, z], rounds) };
  op.gunsReady = at + rounds - 1 + 90;
  op.ammo -= rounds;
  op.event("called", key, rounds);
  return true;
}
export function exposed(g, i, now) {
  const actor = locate(g, i, now);
  const { x, z } = actor || convoyPoint(g, 0, Math.floor(i / 8));
  return { actor, x, z };
}
export function dangerClose(op, points) {
  for (const g of op.blue) {
    if (!g.strength) continue;
    for (let i = 0; i < g.seats; i++) {
      if (g.dead.includes(i)) continue;
      const { x, z } = exposed(g, i, op.time);
      if (points.some((p) => Math.hypot(p.x - x, p.z - z) < blastRadius + 4)) return true;
    }
  }
  return false;
}

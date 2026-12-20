import { airbornePose, lossPose } from "./flight-path.js";
import { cellAt, duration, convoyPoint } from "./routes.js";
import { exitFlight, lock, raid, resolveMission, stormTick } from "./storm.js";
import {
  fallTime,
  heavy,
  intervals,
  offset,
  strikePattern,
  gunship,
  departure,
  fixedWing,
  airborne,
} from "./ordnance.js";
import { onMap, dangerClose, canLoad, fireDelay, pattern, reload } from "./battery.js";
import { locate } from "./positions.js";
const { sin, cos, hypot } = Math;

export const delays = { shell: fireDelay, air: 16, scout: 7, rockets: 13, heli: 11, fpv: 8 };
export const patrolRadius = 240;
export const patrolTime = 65;
export function supportPattern(kind, mark, rounds, red = false, laser = false) {
  if (heavy.includes(kind)) return strikePattern(kind, mark, red, laser);
  if (kind === "scout") return [];
  if (kind === "shell") return pattern(mark, rounds, laser);
  const dir = red ? 1 : -1;
  const k = laser ? 0.65 : 1;
  return [-1.5, -0.5, 0.5, 1.5].map((i) => ({ x: mark[0] + i * dir * 39 * k, z: mark[1] + i * dir * 11 * k }));
}
export function ready(op, kind) {
  if (kind === "shell") return canLoad(op, 1);
  return (
    (kind === "scout" || kind === "air" || (op.storm && heavy.includes(kind))) &&
    op.running &&
    !op[kind] &&
    op.time >= op.cooldown[kind] &&
    op.time + delays[kind] + offset(kind, Math.max(0, supportPattern(kind, [0, 0]).length - 1)) <= duration
  );
}
export function requestSupport(op, kind, point) {
  if (!point || !ready(op, kind) || !onMap([point.x, point.z])) return false;
  const { x, z } = point,
    laser = !!point.laser && ["rockets", "heli", "air"].includes(kind),
    key = cellAt([x, z]),
    at = op.time + (laser ? Math.max(4, delays[kind] - 2) : delays[kind]);
  const points = supportPattern(kind, [x, z], 1, false, laser);
  if (points.some((p) => !onMap([p.x, p.z]))) return false;
  op[kind] = { kind, x, z, key, at, laser, points };
  if (kind === "fpv") {
    // Record the contact chosen by the player. Older action logs relied
    // on automatic acquisition, so they retain that behaviour on replay.
    const target = point.contact;
    const allowed = (fix) => target && (fix.site
      ? target.site === fix.site.id
      : target.group === fix.group && target.car === fix.car);
    op[kind].mark = [x, z];
    op[kind].lock = lock(op, x, z, target === undefined ? null : allowed);
    op[kind].origin = [x + 154, z + 66];
  }
  op.cooldown[kind] = at + Math.round(intervals[kind] * (op.stage > 0 ? 0.5 : 1));
  op.event(kind, key);
  return true;
}
export function abort(op, kind) {
  if (!Object.hasOwn(delays, kind) || !op[kind] || !op.running) return false;
  const { key, at, points } = op[kind];
  const now = op.time + op.fraction;
  if (kind === "air" && now >= at - fallTime) {
    // Cancel only the stores that are still mounted. Released bombs
    // retain their impact clock and keep the sortie on cooldown.
    const kept = points.filter((_, i) => at + i - fallTime <= now);
    if (kept.length === points.length) return false;
    op.air.points = kept;
    op.air.exit = now;
    op.event("abort", key);
    return true;
  }
  const fired = Math.max(0, op.time - at + 1) || Number(!!op[kind].started);
  if (["air", "scout", "heli"].includes(kind)) exitFlight(op, op[kind], op.time + op.fraction);
  if (kind === "shell") {
    op.ammo += points.length - fired;
    op.gunsReady = fired ? op.time + reload : 0;
  } else if (!fired) op.cooldown[kind] = 0;
  op[kind] = null;
  op.event("abort", key);
  return true;
}
export function scanned(op, p) {
  const d = op.scout;
  return !!d && op.time >= d.at && op.time < d.at + patrolTime && hypot(d.x - p[0], d.z - p[1]) < patrolRadius;
}
function enemyMission(op) {
  if (op.storm) {
    const kind = ["heli", "rockets", "air", "rockets", "shell"][op.strikeNumber % 5];
    if (heavy.includes(kind) && raid(op, true, kind, kind === "rockets" ? 22 : 14)) {
      op.strikeNumber++;
      op.nextStrike = op.time + (op.stage > 0 ? 22 + (op.strikeNumber % 3) * 4 : 42 + (op.strikeNumber % 3) * 5);
      return;
    }
  }
  // Fire on the last known contact. The mark stays put once announced.
  const groups = op.blue.filter(
    (g) =>
      g.to &&
      g.strength &&
      g.members &&
      !g.back &&
      op.red.some((e) => e.strength && e.members && e.to === g.to && !e.back),
  );
  if (!groups.length) {
    if (op.storm && raid(op, true, "heli", 13)) {
      op.strikeNumber++;
      op.nextStrike = op.time + 49;
    } else op.nextStrike = op.time + 14;
    return;
  }
  const cycle = op.strikeNumber;
  const kind = cycle % 3 === 1 ? "air" : "shell";
  // Shift fires away from the last target, especially if our infantry
  // is already crossing it. Try another contact before delaying the strike.
  const start = (cycle * 7 + 1) % groups.length;
  const choices = [...groups.slice(start), ...groups.slice(0, start)];
  const priority = (g) => Number(g.to === op.lastStrike);
  for (const g of choices.sort((a, b) => priority(a) - priority(b))) {
    if (op.orders[g.to].activity?.counter) continue;
    const active = g.members.map((_, i) => locate(g, i, op.time)).filter((a) => a?.ready);
    const p = active[(cycle * 11 + 3) % active.length] ?? convoyPoint(g);
    const x = p.x + 17 * cos(4.1 * cycle),
      z = p.z + 14 * sin(2.4 * cycle);
    const points = supportPattern(kind, [x, z], 3, true).filter((p) => onMap([p.x, p.z]));
    if (!points.length || dangerClose(op, points, 21, op.red)) continue;
    const key = cellAt([p.x, p.z]);
    op.incoming = { kind, key, x, z, points, at: op.time + 21, red: true };
    op.lastStrike = g.to;
    op.strikeNumber++;
    op.event("incoming", key);
    op.nextStrike = op.time + (op.stage > 0 ? 22 : op.storm ? 42 : 79) + (cycle % 3) * (op.stage > 0 ? 8 : 9);
    return;
  }
  op.nextStrike = op.time + 14;
}
export function support(op) {
  if (op.time >= op.nextStrike && op.time <= duration - 25) enemyMission(op);
  if (op.flyouts) op.flyouts = op.flyouts.filter((job) => airborne(job, op.time));
  if (op.scout && op.time >= op.scout.at + patrolTime) {
    exitFlight(op, op.scout);
    op.scout = null;
  }
  for (const name of ["shell", "air", ...heavy, "incoming"]) {
    const job = op[name];
    if (job && resolveMission(op, job)) op[name] = null;
  }
  if (op.storm) stormTick(op);
}
export function sorties(op) {
  return [
    op.air,
    op.heli,
    op.incoming,
    op.scout,
    ...(op.flyouts ?? []),
    ...(op.storm?.strikes ?? []),
    ...(op.storm?.exits ?? []),
  ].filter(Boolean);
}
export function flights(op, time, jobs = sorties(op)) {
  const list = [];
  for (const job of jobs) {
    if (job?.loss) {
      if (time < job.loss.end) list.push({ ...lossPose(job.loss, time), job });
      continue;
    }
    if (job?.kind === "heli") {
      const t = time - job.at;
      const pose = job.exit == null ? gunship(job, t) : departure(job, time);
      list.push({ ...airbornePose(job, pose), job });
      continue;
    }
    if (job?.kind === "air" || job?.kind === "scout") list.push(airbornePose(job, fixedWing(job, time)));
  }
  return list;
}

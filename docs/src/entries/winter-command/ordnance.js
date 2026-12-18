// The reticle, impact clock and infantry use this same schedule.
export const heavy = ["rockets", "heli", "fpv"];
export const basic = ["shell", "air", "scout"];
const all = [...basic, ...heavy];
export const missions = (op) => (op.storm ? all : basic);
export const symbols = { shell: "gun", air: "air", scout: "drone", rockets: "rockets", heli: "heli", fpv: "fpv" };
export const intervals = { air: 95, scout: 86, rockets: 104, heli: 82, fpv: 31 };
export function offset(kind, i) {
  if (kind === "rockets") return Math.floor(i / 3);
  if (kind === "heli") return i < 3 ? i : i + 4;
  return i;
}
// Each rack launches a ripple together. The rounds have different
// flight times, but the last one still sets the infantry's release.
export function arrival(job, i) {
  const end = job.at + offset(job.kind, i);
  if (job.kind !== "rockets" || i % 3 === 2) return end;
  return end - (i % 3 === 0 ? 0.58 : 0.24) - 0.072 * Math.sin(i * 5.3 + job.x);
}
export function lastImpact(job) {
  return job.at + offset(job.kind, job.points.length - 1);
}
export function remaining(job, now) {
  return job.points.filter((_, i) => arrival(job, i) > now);
}
export function strikePattern(kind, [x, z], red) {
  const dir = red ? 1 : -1;
  if (kind === "fpv") return [{ x, z }];
  if (kind === "heli")
    return [
      [0, 0],
      [16, 5],
      [34, 7],
      [37, -11],
      [13, -14],
      [-9, -9],
    ].map(([u, v]) => ({ x: x + dir * u, z: z + v }));
  // The battery walks an oblique line across the target, with five metres
  // of dispersion per axis. The map shows these same impact points.
  return Array.from({ length: 12 }, (_, i) => {
    // One ranging round covers the gap between the two inner rows.
    if (i === 4) return { x: x + dir * 1.6, z: z - 1.8 };
    const wing = (i % 3) - 1;
    return {
      x: x + dir * (wing * 23 + Math.sin(i * 17) * 5),
      z: z + (Math.floor(i / 3) - 1.5) * 21 + Math.cos(i * 41) * 5 + dir * wing * 3.6,
    };
  });
}
// After the second pass (or an abort), retain the aircraft until it has
// flown beyond the playable area. Geometry and rotor audio use this pose.
export function departure(job, time) {
  const start = gunship(job, job.exit - job.at);
  const elapsed = Math.max(0, time - job.exit);
  const accel = Math.min(7, elapsed);
  const travel = 16 * elapsed + 5 * accel * (elapsed - accel / 2);
  return {
    ...start,
    t: time - job.at,
    x: start.x + Math.cos(start.yaw) * travel,
    z: start.z - Math.sin(start.yaw) * travel,
    h: start.h + 71 * (1 - Math.exp(-elapsed * 0.09)),
    bank: start.bank * Math.exp(-elapsed * 1.6),
  };
}
// Preserve the entry tangent when a patrol is recalled mid-turn.
// Attack aircraft climb and accelerate once clear of the bomb line.
export function fixedWing(job, time) {
  const t = time - job.at;
  if (job.kind === "air") {
    const sign = job.red ? 1 : -1;
    const climb = Math.max(0, t - (job.exit == null ? 4 : Math.min(4, job.exit - job.at)));
    const leg = t + climb * climb * 0.087;
    return {
      x: job.x + 39 * sign * leg,
      z: job.z + 11 * sign * leg,
      h: Math.max(28, 51 + t * 2) + climb * 3,
      yaw: Math.atan2(-11 * sign, 39 * sign),
      red: job.red,
    };
  }
  const elapsed = job.exit == null ? 0 : Math.max(0, time - job.exit);
  const orbit = t - elapsed;
  const a = Math.max(0, orbit) * 0.22;
  const approach = Math.min(0, orbit);
  const vx = 12 * approach - 20.02 * Math.sin(a),
    vz = 20.02 * Math.cos(a);
  const leg = elapsed + elapsed * elapsed * 0.045;
  return {
    x: job.x + 91 * Math.cos(a) + 6 * approach * approach + leg * vx,
    z: job.z + 91 * Math.sin(a) + 20.02 * approach + leg * vz,
    h: 68 + 2 * elapsed,
    yaw: Math.atan2(-vz, vx),
    scout: true,
  };
}
export function airborne(job, time) {
  if (job.kind === "rockets") return time - job.exit < 1.2;
  const { x, z } = job.kind === "heli" ? departure(job, time) : fixedWing(job, time);
  return x > -1250 && x < 7250 && z > -1250 && z < 5250;
}
export function gunship(job, t) {
  const dir = job.red ? 1 : -1;
  // Brake into the first run, cross the mark, then hook back in from the other side.
  const a = Math.max(0, Math.min(1, (t - 1) / 5)),
    turn = a * a * (3 - 2 * a);
  const x = job.x + dir * (t < 1 ? -62 + 18 * (t - 1) : t < 6 ? -62 + 124 * turn : 62 - (t - 6) * 14);
  const z = job.z + 23 - 69 * Math.sin(Math.PI * a) + (t < 1 ? (1 - t) * 1.1 : t > 6 ? (t - 6) * 7 : 0);
  const yaw =
    (job.red ? 0 : Math.PI) + Math.PI * turn + dir * Math.atan(0.5) * Math.max(0, Math.min(1, (t - 5.3) / 1.4));
  return {
    x,
    z,
    yaw,
    h: 23 + 4 * Math.sin(t * 0.36) + 12 * Math.sin(a * Math.PI),
    bank: dir * 0.63 * Math.sin(Math.PI * a),
    heli: true,
    red: !!job.red,
    t,
  };
}

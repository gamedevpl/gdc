// The reticle, impact clock and infantry use this same schedule.
export const fallTime = 2.85;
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
export function strikePattern(kind, [x, z], red, laser = false) {
  const dir = red ? 1 : -1;
  if (kind === "fpv") return [{ x, z }];
  const tighten = laser ? 0.58 : 1;
  if (kind === "heli")
    return [
      [0, 0],
      [16, 5],
      [34, 7],
      [37, -11],
      [13, -14],
      [-9, -9],
    ].map(([u, v]) => ({ x: x + dir * u * tighten, z: z + v * tighten }));
  // The battery walks an oblique line across the target, with five metres
  // of dispersion per axis. The map shows these same impact points.
  return Array.from({ length: 12 }, (_, i) => {
    // One ranging round covers the gap between the two inner rows.
    if (i === 4) return { x: x + dir * 1.6 * tighten, z: z - 1.8 * tighten };
    const wing = (i % 3) - 1;
    return {
      x: x + dir * (wing * 23 + Math.sin(i * 17) * 5) * tighten,
      z: z + ((Math.floor(i / 3) - 1.5) * 21 + Math.cos(i * 41) * 5 + dir * wing * 3.6) * tighten,
    };
  });
}
// After the second pass (or an abort), retain the aircraft until it has
// flown beyond the playable area. Geometry and rotor audio use this pose.
export function departure(job, time) {
  const start = gunship(job, job.exit - job.at);
  const elapsed = Math.max(0, time - job.exit);
  const accel = Math.min(7, elapsed);
  const travel = 27 * elapsed + 3.5 * accel * (elapsed - accel / 2);
  return {
    ...start,
    t: time - job.at,
    x: start.x + Math.cos(start.yaw) * travel,
    z: start.z - Math.sin(start.yaw) * travel,
    h: start.h + 71 * (1 - Math.exp(-elapsed * 0.09)),
    bank: start.bank * Math.exp(-elapsed * 1.6),
    pitch: 0.13 + (start.pitch - 0.13) * Math.exp(-elapsed * 1.6),
  };
}
// Preserve the entry tangent when a patrol is recalled mid-turn.
// Attack aircraft climb and accelerate once clear of the bomb line.
export function fixedWing(job, time) {
  const t = time - job.at;
  if (job.kind === "air") {
    const sign = job.red ? 1 : -1;
    const climb = Math.max(0, t - Math.min(0, job.exit == null ? 0 : job.exit - job.at));
    // The four impact points are centred around t=1.5. After release
    // climb into a bank, blending continuously into the departure leg.
    const u = 1 - Math.exp(-climb * 0.63);
    const leg = t - 1.5 + climb * climb * 0.059;
    const turn = 18 * (climb - u / 0.63);
    const speed = 1 + 0.118 * climb;
    const vx = (39 * speed - (11 / 40.52) * 18 * u) * sign;
    const vz = (11 * speed + (39 / 40.52) * 18 * u) * sign;
    return {
      x: job.x + sign * (39 * leg - (11 / 40.52) * turn),
      z: job.z + sign * (11 * leg + (39 / 40.52) * turn),
      h: 43 + 11 * (climb - u / 0.63),
      yaw: Math.atan2(-vz, vx),
      pitch: Math.atan2(11 * u, Math.hypot(vx, vz)),
      bank: 1.04 * u * Math.exp(-climb * 0.23),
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
  if (job.loss) return time < job.loss.end;
  if (job.kind === "rockets") return time - job.exit < 1.2;
  const { x, z } = job.kind === "heli" ? departure(job, time) : fixedWing(job, time);
  return x > -1250 && x < 7250 && z > -1250 && z < 5250;
}
export function gunship(job, t) {
  const dir = job.red ? 1 : -1;
  // Two level runs connected by a constant-speed semicircle. The end
  // tangent matches both the returning run and a possible early recall.
  const speed = 27,
    radius = 21,
    start = 3.68,
    end = start + (Math.PI * radius) / speed;
  const phase = Math.max(0, Math.min(Math.PI, ((t - start) * speed) / radius));
  const lead = Math.min(0, t - start) - Math.max(0, t - end);
  const x = job.x + dir * (57 + radius * Math.sin(phase) + lead * speed);
  const z = job.z - 5 + radius * Math.cos(phase);
  const roll = Math.max(0, Math.min(1, (t - start + 0.63) / 1.18, (end + 0.63 - t) / 1.18));
  return {
    x,
    z,
    yaw: dir * phase + (dir < 0 ? Math.PI : 0),
    h: 19 + 2.2 * Math.sin(0.63 * t) + 8 * Math.sin(phase) ** 2,
    bank: -dir * 0.71 * roll * roll * (3 - 2 * roll),
    pitch: -0.078 + 0.106 * Math.sin(phase * 2) + 0.026 * Math.cos(t * 0.98),
    heli: true,
    red: !!job.red,
    t,
  };
}

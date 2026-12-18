import { baseHeight } from "./landscape.js";
import { arrival, fixedWing, fallTime } from "./ordnance.js";

// Fly above a regional datum. Crossing an earthwork or a new crater
// must not throw the aircraft up and down along with the ground mesh.
export function airbornePose(job, pose) {
  const clearance = pose.heli ? 14 : 28;
  return { ...pose, y: Math.max(baseHeight(job.x, job.z) + pose.h, baseHeight(pose.x, pose.z) + clearance) };
}

export function hardpoint(pose) {
  const { x, y, z, yaw, pitch = 0, bank = 0 } = pose;
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    a = Math.cos(bank),
    b = Math.sin(bank),
    e = Math.cos(pitch),
    f = Math.sin(pitch);
  return (u, v, w) => {
    const up = v * a - w * b,
      right = w * a + v * b,
      forward = u * e - up * f;
    return [x + c * forward + s * right, y + f * u + e * up, z - s * forward + c * right];
  };
}

export const rack = (i) => [-0.75 + 0.42 * (i >> 1), -0.71, (i % 2 ? 1 : -1) * (2.2 + 0.92 * (i >> 1))];
export function fallingBomb(job, i, time, height) {
  const end = arrival(job, i),
    launch = end - fallTime,
    u = (time - launch) / (end - launch);
  if (u < 0 || u > 1 || (job.exit != null && job.exit < launch)) return null;
  const aircraft = airbornePose(job, fixedWing(job, launch));
  const [x, y, z] = hardpoint(aircraft)(...rack(i));
  const p = job.points[i],
    drop = height(p.x, p.z) + 0.15 - y;
  const at = (t) => [x + (p.x - x) * t, y + drop * t * t, z + (p.z - z) * t];
  const pos = at(u);
  return {
    pos,
    at,
    u,
    yaw: Math.atan2(z - p.z, p.x - x),
    pitch: Math.atan2(2 * drop * u, Math.hypot(p.x - x, p.z - z)),
  };
}

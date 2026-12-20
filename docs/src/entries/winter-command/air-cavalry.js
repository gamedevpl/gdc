import { hardpoint, airbornePose } from "./flight-path.js";
import { gunship, arrival, departure } from "./ordnance.js";
import { smoothstep } from "./gl-utils.js";
const { sin, cos, PI, max, min } = Math;
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

// Local X points forward. The tail, stores and rotors bank with the cabin.
function helicopter(mesh, h, ground, time, smoke, lights, shots) {
  const { x, y, z, yaw, bank, pitch, t } = h,
    local = hardpoint(h);
  const paint = h.red ? 0x655548 : 0x455448,
    dark = 0x202827,
    glass = 0x253d4a,
    band = h.red ? 0xde4429 : 0x33b6e4;
  const part = (type, u, v, w, l, height, d, tint = paint, tilt = 0, kind = 2) =>
    mesh.add(type, ...local(u, v, w), l, height, d, tint, yaw, pitch + tilt, bank, kind);
  const strut = (p, q, d, tint = dark, shape = "round") => mesh.beam(local(...p), local(...q), d, d, tint, 2, shape);
  part("pad", 0, 0, 0, 6.12, 1.86, 1.92);
  part("pad", 0.37, -0.69, 0, 4.76, 0.81, 1.42, dark);
  part("ball", 2.84, -1.09, 0, 1.11, 0.61, 0.8, paint);
  strut([2.84, -1.14, 0], [4.92, -1.46, 0], 0.14, dark);
  strut([4.76, -1.44, 0], [5.01, -1.48, 0], 0.2, 0x353c3a);
  part("ball", 2.63, -0.23, 0, 3.55, 1.67, 1.75);
  part("windscreen", 1.77, 0.68, 0, 3.48, 1.22, 1.57, glass, -0.24, 11);
  const hoop = (a) => {
    const y = 0.63 * sin(a) ** 0.67;
    return [1.77 + sin(0.24) * y, 0.68 + cos(0.24) * y, 0.8 * Math.sign(cos(a)) * Math.abs(cos(a)) ** 0.67];
  };
  for (let i = 0; i < 12; i++) strut(hoop((i * PI) / 12), hoop(((i + 1) * PI) / 12), 0.09, paint, "box");
  part("windscreen", 3.37, 0.19, 0, 1.51, 0.91, 1.41, glass, -0.38, 11);
  part("ball", 4.08, -0.63, 0, 0.76, 0.72, 0.74, dark);
  part("ball", 4.43, -0.65, 0, 0.23, 0.27, 0.25, glass, 0, 11);
  part("pad", -0.9, 0.95, 0, 3.45, 1.06, 1.82);
  part("box", -0.35, 0.15, 0, 0.36, 2.06, 2.22, band);
  part("round", 0, 1.7, 0, 0.38, 1.43, 0.38, dark);
  part("round", 0, 2.43, 0, 1, 0.29, 1, dark);
  part("ball", 0, 2.8, 0, 1.14, 0.69, 1.14);
  strut([-2, 0, 0], [-8.75, 1, 0], 0.79, paint, "pad");
  strut([-8.56, 0.63, 0], [-9.39, 3.38, 0], 0.62, paint, "pad");
  part("box", -8, 1.22, 0, 1.08, 0.14, 3.9);
  part("box", -6.11, 0.7, 0, 0.53, 0.78, 0.85, band, -0.13);
  part("ball", -9.37, 3.4, 0, 0.18, 0.18, 0.18, 0xff4841, 0, 7);
  // Subtle swept rotor motion blur arcs complement the four spinning blades.
  for (let i = 0; i < 4; i++) {
    const r = time * 30 + i * PI * 0.5,
      q = time * 68 + i * PI * 0.5;
    const blade = (radius, angle = r) =>
      local(radius * cos(angle), 2.44 - 0.0031 * radius * radius, radius * sin(angle));
    mesh.beam(blade(0.27), blade(1.48), 0.17, 0.14, 0x797769);
    mesh.beam(blade(1.25), blade(7.3), 0.25, 0.069, dark);
    mesh.beam(blade(7.3), blade(7.85, r - 0.014), 0.19, 0.058, 0xbba16d);
    mesh.beam(blade(2.8, r - 0.17), blade(7.6, r - 0.17), 0.16, 0.025, 0x2d3435);
    strut([-9.04, 2.26, 0.42], [-9.04 + 1.29 * cos(q), 2.26 + 1.29 * sin(q), 0.42], 0.105, dark, "box");
  }
  for (const d of [-1, 1]) {
    part("pad", -0.82, 0.89, d * 0.92, 3.13, 0.91, 0.85);
    strut([0.48, 0.9, d * 0.96], [0.82, 0.9, d * 0.96], 0.63, dark);
    strut([-0.4, 1.31, d * 0.47], [-1.42, 1.31, d * 0.47], 0.094, dark);
    strut([0.29, 0.17, d * 0.91], [3.81, -0.03, d * 0.83], 0.092, paint, "box");
    strut([2.61, 1.03, d * 0.76], [3.82, 0.4, d * 0.69], 0.083, paint, "box");
    strut([1.77, 0.68, d * 0.8], [1.65, 0.13, d * 0.91], 0.079, paint, "box");
    part("pad", -1.56, -0.11, d * 0.98, 1.62, 1.1, 0.12, 0x384437);
    for (let i = 0; i < 6; i++) part("box", -1.89 + 0.14 * i, 0.9, d * 1.35, 0.067, 0.41, 0.035, dark, -0.16);
    part("ball", -0.46, 0.18, d * 3.4, 0.15, 0.13, 0.14, d === 1 ? 0x9efd91 : 0xff5241, 0, 7);
    strut([-1.87, 0.94, d * 0.92], [-2.69, 1.06, d * 1.02], 0.58, dark);
    strut([0.55, 1.47, d * 0.79], [0.61, 0.14, d * 0.91], 0.075, paint);
    strut([2.51, 1.18, d * 0.74], [2.67, 0.04, d * 0.85], 0.09, paint);
    part("pad", -0.46, 0.08, d * 2, 1.44, 0.23, 2.86);
    part("box", -0.56, 0.1, d * 3.22, 0.96, 0.25, 0.25, band);
    for (const n of [1.73, 2.72]) {
      strut([-1.66, -0.48, d * n], [0.91, -0.48, d * n], 0.61, paint);
      strut([0.9, -0.48, d * n], [1.04, -0.48, d * n], 0.54, dark);
      for (const row of [-1, 1])
        for (const u of [-1, 1]) part("ball", 1.04, -0.48 + row * 0.118, d * n + u * 0.118, 0.11, 0.14, 0.14, 0x776955);
    }
    strut([0.33, -0.57, d * 0.83], [0.67, -1.55, d * 1.43], 0.14);
    strut([0.67, -1.55, d * 1.27], [0.67, -1.55, d * 1.62], 0.59);
  }
  strut([-5.96, 0.6, 0], [-6.23, -0.88, 0], 0.13);
  strut([-6.23, -0.88, -0.11], [-6.23, -0.88, 0.11], 0.43);
  // Rotor wash lifts loose powder in two trailing lobes below low passes.
  const wash = 1 - smoothstep(16, 28, y - ground(x, z));
  if (wash > 0)
    for (let i = 0; i < 26; i++) {
      const u = (time * 0.64 + i / 26) % 1,
        a = i * 2.39 + u * 0.88;
      const r = 4 + u * 10;
      const [px, , pz] = local(r * cos(a) - u * 17, 0, r * sin(a));
      smoke.push([px, ground(px, pz) + 0.21 + u * 1.92, pz, 1.86 + u * 2.9, wash * 0.29 * sin(PI * u), 19 * i, 0.96]);
    }
  // Countermeasure flares inherit the aircraft's velocity at release.
  for (const release of [2.4, 2.64, 2.88, 9.28, 9.52, 9.76]) {
    if (h.job.exit != null && h.job.exit < h.job.at + 9 && release > h.job.exit - h.job.at) continue;
    const age = t - release;
    if (age < 0 || age > 2.65) continue;
    const flight =
      h.job.exit != null && release + h.job.at >= h.job.exit
        ? departure(h.job, h.job.at + release)
        : gunship(h.job, release);
    const at = airbornePose(h.job, flight);
    if (shots && age < 0.12) {
      shots.push({ pos: [at.x, at.y, at.z], age, at: h.job.at + release, id: "heliflare" + h.job.key + release, sample: "flare" });
    }
    for (const side of [-1, 1]) {
      const origin = hardpoint(at)(-2.22, 0.35, side);
      const pos = (u) => {
        const drift = 1 - Math.exp(-1.36 * u);
        return [
          origin[0] + (cos(at.yaw) * 12 + side * sin(at.yaw) * 19) * drift,
          origin[1] + u * (2.14 - 3.1 * u),
          origin[2] + (-sin(at.yaw) * 12 + side * cos(at.yaw) * 19) * drift,
        ];
      };
      const cur = pos(age);
      mesh.beam(pos(max(0, age - 0.12)), cur, 0.2, 0.2, 0xffba66, 7);
      mesh.add("ball", ...cur, 0.42, 0.42, 0.42, 0xfff4b0, 0, 0, 0, 7);
      if (lights && lights.length < 16 && side === 1 && age < 1.1) lights.push(cur[0], cur[1], cur[2], 1.8 * (1 - age / 1.1));
      for (let i = 1; i < 10; i++) {
        const dt = i * 0.095;
        if (age > dt) smoke.push([...pos(age - dt), 0.2 + 0.48 * dt, 0.58 * (1 - dt), i, 0.94]);
      }
    }
  }
}

function quad(mesh, job, t, ground) {
  const [x0, z0] = job.origin;
  const u = min(1, max(0, (t + 8) / 8)),
    h = 31 * (1 - u * u) + 7 * sin(u * PI);
  const x = job.x + (x0 - job.x) * (1 - u) ** 1.4,
    z = job.z + (z0 - job.z) * (1 - u) ** 1.4;
  const y = ground(x, z) + h + 0.68,
    yaw = Math.atan2(z - job.z, job.x - x);
  mesh.add("pad", x, y, z, 0.63, 0.24, 0.31, 0x2a3432, yaw, -u * 0.66);
  mesh.add("round", x, y - 0.19, z, 0.26, 0.54, 0.26, 0x62663b, yaw, 1.54 - u * 0.66);
  for (const d of [-1, 1])
    for (const w of [-1, 1]) {
      const q = [x + 0.36 * d, y + 0.08, z + 0.36 * w];
      mesh.beam([x, y, z], q, 0.06, 0.065, 0x242521);
      mesh.add("round", ...q, 0.39, 0.035, 0.39, 0x313533);
      mesh.add("ball", q[0], y, q[2], 0.067, 0.07, 0.07, d < 0 ? 0x3cc9fc : 0xef6c5a, 0, 0, 0, 7);
    }
  return { x, z, h, fpv: true, yaw };
}

export function airCombat(op, mesh, aircraft, height, time, shots, smoke, onScreen, lights = null) {
  for (const plane of aircraft)
    if (plane.heli && onScreen(plane, plane.y, 185)) helicopter(mesh, plane, height, time, smoke, lights, shots);
  if (op.fpv) aircraft.push(quad(mesh, op.fpv, time - op.fpv.at, height));
  // Exhaust continues to drift after the last round, including on the return pass.
  const wake = op.storm.exits.filter((j) => time - j.exit < 1.2 && j.exit >= j.at);
  for (const job of [op.rockets, op.heli, op.incoming, ...op.storm.strikes, ...wake]) {
    if (!job || !["heli", "rockets", "mortar"].includes(job.kind)) continue;
    const mortar = job.kind === "mortar",
      heli = job.kind === "heli";
    const dir = job.red ? 1 : -1;
    if (mortar && time - job.at < -0.8) {
      const { x, z } = job.crew,
        y = height(x, z);
      mesh.add("round", x, y + 0.12, z, 0.8, 0.17, 0.8, 0x424431);
      mesh.beam([x, y + 0.1, z], [x + 0.54 * dir, y + 1.13, z], 0.17, 0.17, 0x2c3634, 10, "round");
      for (const side of [-1, 1])
        mesh.beam(
          [x + 0.84 * dir, y, z + side * 0.4],
          [x + 0.34 * dir, y + 0.75, z],
          0.067,
          0.067,
          0x434538,
          10,
          "round",
        );
    }
    job.points.forEach((p, i) => {
      const end = arrival(job, i);
      const duration = mortar ? 4.65 : heli ? 0.89 : 3.2 + end - job.at - Math.floor(i / 3);
      const elapsed = time - end + duration,
        u = elapsed / duration;
      if (u < 0 || time - end > 1.2 || (job.exit != null && end > job.exit)) return;
      const to = [p.x, height(p.x, p.z) + 0.42, p.z];
      let from;
      if (mortar) from = [job.crew.x + 0.54 * dir, height(job.crew.x, job.crew.z) + 1.13, job.crew.z];
      else if (heli) {
        const h = gunship(job, end - job.at - duration);
        from = hardpoint(airbornePose(job, h))(1.04, -0.48, (i % 2 ? 1 : -1) * (i % 3 === 1 ? 1.73 : 2.72));
      } else from = [job.x - dir * 480, to[1] + 225, job.z + 115 + (i % 3) * 6];
      const at = (f) => {
        const v = mix(from, to, f);
        v[1] += (mortar ? 52 : heli ? 2.4 : 38) * f * (1 - f) * 4;
        return v;
      };
      const head = at(min(1, u));
      const inView = onScreen(p, to[1], 190) || onScreen({ x: head[0], z: head[2] }, head[1], 120);
      if (elapsed < 0.28) {
        mesh.add("ball", ...from, mortar ? 0.62 : 0.85, mortar ? 0.62 : 0.85, mortar ? 0.62 : 0.85, 0xffd272, 0, 0, 0, 7);
        if (lights && lights.length < 16 && (heli || mortar)) lights.push(from[0], from[1], from[2], 3.2 * (1 - elapsed / 0.28));
        if (mortar && inView) {
          smoke.push([from[0], from[1] + elapsed * 1.4, from[2], 0.45 + elapsed * 2.1, 0.55 * (1 - elapsed / 0.28), i * 19, 0.88]);
        }
        if (mortar || i % 3 === 0)
          shots.push({ id: "launch" + job.key + i, at: end, age: elapsed, pos: from, sample: mortar ? "cannon" : "rocket" });
      }
      if (u < 1 && inView) {
        if (mortar) {
          // Dark finned mortar bomb without an artificial neon streak.
          const tail = at(max(0, u - 0.005));
          mesh.beam(tail, head, 0.13, 0.13, 0x2c3230, 2, "round");
        } else {
          const burning = heli || u < 0.72;
          const bodyTail = at(max(0, u - (heli ? 0.02 : 0.012)));
          mesh.beam(bodyTail, head, 0.18, 0.18, 0x3b403c, 2, "round");
          if (burning) {
            const flameTail = at(max(0, u - (heli ? 0.055 : 0.032)));
            mesh.beam(flameTail, bodyTail, 0.24, 0.24, 0xff8b2e, 7);
            mesh.add("ball", ...bodyTail, 0.34, 0.34, 0.34, 0xffdf96, 0, 0, 0, 7);
            if (lights && lights.length < 16 && i % 3 === 0) lights.push(head[0], head[1], head[2], 2.4);
          }
        }
      }
      if (inView) {
        if (mortar) {
          if (u < 1 && u < 0.35) {
            for (let l = 1; l <= 4; l++) {
              const v = max(0, u - l * 0.014);
              const pos = at(v);
              smoke.push([...pos, 0.14 + l * 0.05, 0.16 * (1 - l / 5), i * 131 + l, 0.76]);
            }
          }
        } else {
          // Adaptive tapered plume (52 samples for MLRS, 28 for heli) cuts GPU overdraw 6x while looking denser.
          const count = heli ? 28 : 52;
          const startL = Math.floor(min(1, u) * count);
          for (let l = startL; l >= 0; l--) {
            const v = l / count,
              dt = (u - v) * duration;
            if (dt > 1.2) break;
            const pos = at(v),
              seed = i * 317 + l;
            pos[0] += dt * (1.1 + 0.48 * sin(seed * 0.34));
            pos[1] += dt * (0.72 + 0.45 * sin(seed * 0.21));
            pos[2] += dt * 0.58 * cos(seed * 0.33);
            const radius = (0.74 + dt * 1.48) * (0.94 + 0.18 * sin(seed * 3.1));
            smoke.push([...pos, radius, 0.78 * (1 - smoothstep(0.05, 1.2, dt)), seed, 0.91]);
          }
        }
      }
      shots.push({
        id: "incoming" + job.key + i,
        age: time - end + (mortar ? 1.65 : heli ? 0.85 : 1.85),
        at: end,
        pos: to,
        sample: "incoming",
        kind: job.kind,
      });
    });
  }
}

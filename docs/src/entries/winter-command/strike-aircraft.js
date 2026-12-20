import { arrival, fallTime, fixedWing } from "./ordnance.js";
import { lossPose, airbornePose, hardpoint, rack, fallingBomb } from "./flight-path.js";

function store(mesh, pos, yaw, pitch, bank) {
  const local = hardpoint({ x: pos[0], y: pos[1], z: pos[2], yaw, pitch, bank });
  mesh.beam(local(-0.73, 0, 0), local(0.51, 0, 0), 0.34, 0.34, 0x535740, 2, "round");
  mesh.beam(local(0.42, 0, 0), local(0.93, 0, 0), 0.34, 0.34, 0x998956, 10, "cone");
  for (const roll of [0, Math.PI * 0.5])
    mesh.add("box", ...local(-0.6, 0, 0), 0.49, 0.07, 0.63, 0x363f37, yaw, pitch, bank + roll, 2);
}

function airframe(mesh, p, local, time, job, smoke, lights, shots) {
  const paint = p.red ? 0x74675b : 0x516474,
    edge = p.red ? 0x493f3b : 0x384551,
    dark = 0x20262c,
    band = p.red ? 0xdc5337 : 0x4ab6db;
  const part = (type, x, y, z, w, h, d, color = paint, tilt = 0, roll = 0, mat = 2) =>
    mesh.add(type, ...local(x, y, z), w, h, d, color, p.yaw, p.pitch + tilt, p.bank + roll, mat);
  const beam = (a, b, w, d, color, shape = "round", kind = 2) =>
    mesh.beam(local(...a), local(...b), w, d, color, kind, shape);
  const t = time - job.at;
  const burner = t > -0.6 ? Math.min(1, 0.55 + Math.max(0, t + 0.6) * 0.35) : 0.45;
  const flicker = 0.88 + 0.12 * Math.sin(time * 57 + p.x * 0.13);
  const flameLen = (1.1 + 1.85 * burner) * flicker;
  // Long radome, bubble canopy and dorsal spine.
  part("pad", 0.12, 0, 0, 10.6, 1.34, 1.77);
  part("pad", -0.9, 0.53, 0, 7.63, 0.65, 0.95, edge);
  beam([4.3, 0, 0], [7.94, -0.13, 0], 1.28, 1.4, edge, "cone");
  beam([6.9, -0.08, 0], [8.65, -0.15, 0], 0.065, 0.065, dark);
  part("canopy", 3.17, 0.71, 0, 3.8, 1.24, 1.35, 0x163545, -0.09, 0, 11);
  // A slim arch follows the curved glazing above the cockpit.
  const hoop = (a) => [2.62 - 0.14 * Math.sin(a), 0.73 + 0.67 * Math.sin(a), 0.663 * Math.cos(a)];
  for (let i = 0; i < 12; i++) beam(hoop((i * Math.PI) / 12), hoop(((i + 1) * Math.PI) / 12), 0.071, 0.066, edge);
  for (const s of [-1, 1]) {
    // Swept planform, flaperons, stabilators and canted twin fins.
    part("wing", -0.47, 0.04, s * 0.47, 5.75, 0.39, 6.12 * s);
    part("wing", -4.93, 0.11, s * 0.67, 2.65, 0.24, 2.82 * s, edge);
    part("wing", -4.32, 0.46, s * 1.01, 2.41, 0.2, 2.52 * s, paint, 0, -1.23 * s);
    beam([-5.91, 2.53, s * 1.74], [-4.92, 2.48, s * 1.74], 0.17, 0.16, band, "box");
    beam([-4.39, 0.12, s * 6.49], [-2.81, 0.12, s * 6.49], 0.16, 0.19, edge, "pad");
    part("ball", -3.03, 0.15, s * 6.53, 0.17, 0.13, 0.14, s > 0 ? 0x78efae : 0xff5338, 0, 0, 7);
    beam([-3.39, 0.174, s * 1.59], [-4.22, 0.11, s * 6.02], 0.29, 0.072, edge, "box");
    part("box", -2.7, 0.16, s * 4.77, 1.88, 0.059, 0.36, band);
    // Intake lips lead into the two engine tunnels and glowing afterburner shock diamonds.
    part("pad", -1.92, -0.13, s * 0.99, 8.48, 1.38, 1.07, edge);
    part("pad", 2.25, -0.16, s * 0.99, 0.28, 0.97, 0.94, dark, -0.24);
    beam([-5.13, 0, s * 0.97], [-6.41, 0, s * 0.97], 1.12, 1.09, dark);
    beam([-6.36, 0, s * 0.97], [-6.58, 0, s * 0.97], 0.84, 0.84, 0xff984e, "round", 7);
    beam([-6.55, 0, s * 0.97], [-6.55 - flameLen, 0, s * 0.97], 0.62, 0.62, 0xffc670, "cone", 7);
    beam([-6.58, 0, s * 0.97], [-6.58 - flameLen * 0.56, 0, s * 0.97], 0.36, 0.36, 0xfff5d4, "cone", 7);
    for (let i = 0; i < 4; i++)
      if ((i % 2 ? 1 : -1) === s) {
        const [x, , z] = rack(i);
        part("pad", x, -0.3, z, 1.64, 0.44, 0.17, edge);
        if (time < arrival(job, i) - fallTime || (job.exit ?? Infinity) < arrival(job, i) - fallTime)
          store(mesh, local(...rack(i)), p.yaw, p.pitch, p.bank);
      }
    // Tight high-speed jet exhaust wake + crisp high-G wingtip condensation vortex ribbons.
    const tipStrength = Math.min(0.56, 0.2 + Math.abs(p.bank ?? 0) * 0.42);
    for (let i = 1; i <= 18; i++) {
      const dt = i * 0.018,
        prior = job.loss && time - dt >= job.loss.at
          ? lossPose(job.loss, time - dt)
          : airbornePose(job, fixedWing(job, time - dt));
      const pLocal = hardpoint(prior);
      const origin = pLocal(-6.85 - 2.6 * dt, 0, s * 0.97);
      smoke.push([...origin, 0.52 + dt * 2.8, 0.28 * (1 - dt / 0.36), 13 * i, 0.48]);
      if (i <= 16) {
        const tip = pLocal(-4.35, 0.12, s * 6.49);
        smoke.push([...tip, 0.19 + dt * 0.85, tipStrength * (1 - dt / 0.32), 59 * i + s, 0.95]);
      }
    }
  }
  if (lights && lights.length < 16) {
    const glow = local(-7.4, 0, 0);
    lights.push(glow[0], glow[1], glow[2], 3.4 * burner * flicker);
  }
  if (job.loss) return;
  // Defensive countermeasure flare salvo popped during egress pull-out.
  for (let idx = 0; idx < 6; idx++) {
    const release = 0.28 + idx * 0.36;
    const age = t - release;
    if (age < 0 || age > 2.8) continue;
    const at = airbornePose(job, fixedWing(job, job.at + release));
    const c = Math.cos(at.yaw),
      sn = Math.sin(at.yaw);
    if (shots && age < 0.12 && idx % 2 === 0) {
      shots.push({ pos: [at.x, at.y, at.z], age, at: job.at + release, id: "jetflare" + job.key + idx, sample: "flare" });
    }
    for (const side of [-1, 1]) {
      const origin = hardpoint(at)(-5.5, -0.22, side * 1.18);
      const pos = (u) => {
        const drift = 1 - Math.exp(-1.18 * u);
        return [
          origin[0] + (c * 24 + side * sn * 23) * drift,
          origin[1] + u * (1.2 - 4.15 * u),
          origin[2] + (-sn * 24 + side * c * 23) * drift,
        ];
      };
      const cur = pos(age);
      mesh.beam(pos(Math.max(0, age - 0.11)), cur, 0.22, 0.22, 0xffcb6b, 7);
      mesh.add("ball", ...cur, 0.48, 0.48, 0.48, 0xfff8c8, 0, 0, 0, 7);
      if (lights && lights.length < 16 && side === 1 && age < 1.2) lights.push(cur[0], cur[1], cur[2], 2.2 * (1 - age / 1.2));
      for (let j = 1; j < 10; j++) {
        const dt = j * 0.088;
        if (age > dt) smoke.push([...pos(age - dt), 0.24 + 0.56 * dt, 0.62 * (1 - dt / 0.92), idx * 31 + j, 0.95]);
      }
    }
  }
}

export function drawStrike(mesh, job, time, height, onScreen, smoke, lights = null, shots = null) {
  if (job.loss && time >= job.loss.end) return;
  const p = job.loss ? lossPose(job.loss, time) : airbornePose(job, fixedWing(job, time));
  if (onScreen(p, p.y, 190)) airframe(mesh, p, hardpoint(p), time, job, smoke, lights, shots);
  job.points.forEach((point, i) => {
    const bomb = fallingBomb(job, i, time, height);
    if (!bomb) return;
    const { pos, yaw, pitch, u, at } = bomb;
    if (!onScreen({ x: pos[0], z: pos[2] }, pos[1], 45)) return;
    store(mesh, pos, yaw, pitch, 0);
    if (u > 0.06) {
      // Subtle translucent slipstream vapor off falling iron bombs (no glowing neon beams).
      for (let j = 1; j <= 6; j++)
        smoke.push([...at(Math.max(0, u - 0.006 * j)), 0.18 + j * 0.055, (7 - j) * 0.036, 13 * i + j, 0.86]);
    }
  });
}

import { arrival, fallTime, fixedWing } from "./ordnance.js";
import { airbornePose, hardpoint, rack, fallingBomb } from "./flight-path.js";

function store(mesh, pos, yaw, pitch, bank) {
  const local = hardpoint({ x: pos[0], y: pos[1], z: pos[2], yaw, pitch, bank });
  mesh.beam(local(-0.73, 0, 0), local(0.51, 0, 0), 0.34, 0.34, 0x535740, 2, "round");
  mesh.beam(local(0.42, 0, 0), local(0.93, 0, 0), 0.34, 0.34, 0x998956, 10, "cone");
  for (const roll of [0, Math.PI * 0.5])
    mesh.add("box", ...local(-0.6, 0, 0), 0.49, 0.07, 0.63, 0x363f37, yaw, pitch, bank + roll, 2);
}

function airframe(mesh, p, local, time, job, smoke) {
  const paint = p.red ? 0x74675b : 0x516474,
    edge = p.red ? 0x493f3b : 0x384551,
    dark = 0x20262c,
    band = p.red ? 0xdc5337 : 0x4ab6db;
  const part = (type, x, y, z, w, h, d, color = paint, tilt = 0, roll = 0, mat = 2) =>
    mesh.add(type, ...local(x, y, z), w, h, d, color, p.yaw, p.pitch + tilt, p.bank + roll, mat);
  const beam = (a, b, w, d, color, shape = "round", kind = 2) =>
    mesh.beam(local(...a), local(...b), w, d, color, kind, shape);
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
    // Intake lips lead into the two engine tunnels and exhaust rings.
    part("pad", -1.92, -0.13, s * 0.99, 8.48, 1.38, 1.07, edge);
    part("pad", 2.25, -0.16, s * 0.99, 0.28, 0.97, 0.94, dark, -0.24);
    beam([-5.13, 0, s * 0.97], [-6.41, 0, s * 0.97], 1.12, 1.09, dark);
    beam([-6.36, 0, s * 0.97], [-6.54, 0, s * 0.97], 0.79, 0.79, 0xee8d59, "round", 7);
    beam([-6.54, 0, s * 0.97], [-7.26, 0, s * 0.97], 0.54, 0.54, 0xffcb8e, "cone", 7);
    for (let i = 0; i < 4; i++)
      if ((i % 2 ? 1 : -1) === s) {
        const [x, , z] = rack(i);
        part("pad", x, -0.3, z, 1.64, 0.44, 0.17, edge);
        if (time < arrival(job, i) - fallTime || (job.exit ?? Infinity) < arrival(job, i) - fallTime)
          store(mesh, local(...rack(i)), p.yaw, p.pitch, p.bank);
      }
    for (let i = 1; i <= 16; i++) {
      const dt = i * 0.034,
        prior = airbornePose(job, fixedWing(job, time - dt));
      const origin = hardpoint(prior)(-6.75 - 4 * dt, 0, s * 0.97);
      smoke.push([...origin, 0.43 + dt * 1.72, 0.24 * (1 - dt / 0.56), 13 * i, 0.35]);
    }
  }
}

export function drawStrike(mesh, job, time, height, onScreen, smoke) {
  const p = airbornePose(job, fixedWing(job, time));
  if (onScreen(p, p.y, 66)) airframe(mesh, p, hardpoint(p), time, job, smoke);
  job.points.forEach((point, i) => {
    const bomb = fallingBomb(job, i, time, height);
    if (!bomb) return;
    const { pos, yaw, pitch, u, at } = bomb;
    if (!onScreen({ x: pos[0], z: pos[2] }, pos[1], 9)) return;
    store(mesh, pos, yaw, pitch, 0);
    if (u > 0.08)
      for (let j = 1; j <= 6; j++)
        smoke.push([...at(u - 0.007 * j), 0.18 + j * 0.048, (7 - j) * 0.046, 13 * i + j, 0.89]);
  });
}

import { convoyPoint } from "./routes.js";
import { cloud } from "./sight.js";

// World-space effects share sight radii, event clocks and obstacle positions with the simulation.
export function fieldEffects(op, cam, mesh, time, height, onScreen, trails, fires, flashes) {
  const c = op.combined;
  if (c.cable) {
    const { truck, id, i } = c.cable;
    const a = convoyPoint(op.blue[truck]),
      b = convoyPoint(op.blue[id], op.fraction, i);
    mesh.beam([a.x, height(a.x, a.z) + 1, a.z], [b.x, height(b.x, b.z) + 1, b.z], 0.045, 0.045, 0x35312d, 4);
  }
  for (const p of c.smoke) {
    const { x, z, r } = cloud(p, time);
    if (!r || !onScreen({ x, z }, height(x, z), 25)) continue;
    const puffs = cam.persp ? 5 : 9;
    const scale = cam.persp ? 1.04 : 0.84;
    for (let i = 0; i < puffs; i++) {
      const angle = i * 2.4 + 0.12 * time + p.z;
      const u = x + 0.46 * r * Math.cos(angle),
        v = z + 0.46 * r * Math.sin(angle);
      trails.push([
        u,
        height(u, v) + r * (0.15 + 0.09 * (i % 3)),
        v,
        r * scale,
        Math.min(0.86, r * 0.16),
        i * 151 + p.z,
        0.84,
        4,
      ]);
    }
  }
  for (const b of c.burns) {
    if (b.until <= time || !onScreen(b, height(b.x, b.z), 28)) continue;
    fires.push({ ...b, wreck: true });
    const age = time - b.at;
    if (age < 0 || age > 1.85) continue;
    // The ridge gives way one bay at a time. Dust catches up with the roof.
    for (let i = 0; i < 8; i++) {
      const u = b.w * ((i + 0.5) / 8 - 0.5),
        t = Math.max(0, age - 0.05 * i);
      const y = 5.1 - 4.905 * t * t;
      for (const s of [-1, 1]) {
        const v = s * b.d * (0.25 + 0.08 * t * t);
        const x = b.x + Math.cos(b.yaw) * u + Math.sin(b.yaw) * v,
          z = b.z - Math.sin(b.yaw) * u + Math.cos(b.yaw) * v;
        const floor = height(x, z);
        if (y > 0)
          mesh.add(
            "box",
            x,
            floor + y,
            z,
            b.w / 8,
            0.44,
            b.d * 0.58,
            0x999893,
            b.yaw,
            0.12 * t * ((i % 3) - 1),
            s * (0.44 + t * t),
          );
        if (t > 0.42) trails.push([x, floor + 0.65 * t, z, Math.min(3, 3 * t), 0.47 * (1 - age / 1.85), i + s, 0.65]);
      }
    }
  }
  for (const p of c.works)
    if (!p.broken && onScreen(p, p.top, 6)) {
      for (let i = -3; i <= 3; i++)
        for (let row = 0; row < 3; row++) {
          const x = p.x + 0.03 * Math.sin(i + row),
            y = p.top - 0.71 + row * 0.28,
            z = p.z + 0.59 * i + 0.18 * (row % 2);
          mesh.add("pad", x, y, z, 0.73, 0.32, 0.61, row === 2 ? 0xa9a184 : 0x807354, 0.04 * i, 0, 0, 4);
          if (row === 2) mesh.add("pad", x, y + 0.14, z, 0.68, 0.11, 0.58, 0xd7e3ed, 0.04 * i, 0, 0, 4);
        }
    }
  if (cam.span < 160)
    for (const p of c.mines)
      if (!p.spent && onScreen(p, height(p.x, p.z), 2)) {
        mesh.add("pad", p.x, height(p.x, p.z) + 0.03, p.z, 0.38, 0.09, 0.38, 0x646642, 0.41, 0, 0, 4);
      }
  for (const e of c.intercepts) {
    const age = time - e.at;
    const floor = height(e.x, e.z),
      y = height(e.tx, e.tz) + 26;
    const pos = (u) => [e.x + (e.tx - e.x) * u, floor + 1 + (y - floor - 1) * u, e.z + (e.tz - e.z) * u];
    if (age < 1) mesh.beam(pos(Math.max(0, age - 0.11)), pos(age), 0.14, 0.14, 0xffcb71, 7);
    else flashes.push({ time: e.at + 1, size: 1.75, y, points: [{ x: e.tx, z: e.tz }] });
  }
}

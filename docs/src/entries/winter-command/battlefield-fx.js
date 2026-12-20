import { convoyPoint } from "./routes.js";
import { lossPose } from "./flight-path.js";
import { cloud } from "./sight.js";

// World-space effects share sight radii, event clocks and obstacle positions with the simulation.
export function fieldEffects(op, cam, mesh, time, height, onScreen, trails, fires, flashes, shots) {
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
  for (const { loss } of op.storm.exits) {
    if (!loss) continue;
    for (let i = 0; i < 36; i++) {
      const t = time - i / 24;
      if (t < loss.at || t >= loss.end) continue;
      const p = lossPose(loss, t);
      trails.push([p.x, p.y + i * 0.09, p.z, 1.2 + i * 0.11, 1 - i / 36, i, 0.06]);
      if (i < 5) mesh.add("ball", p.x, p.y, p.z, 1.7, 1.45, 1.7, 0xff8630, 0, 0, 0, 7);
    }
  }
  for (const w of c.airWrecks) {
    const { x, z, yaw, at } = w;
    const y = height(x, z), age = time - at;
    if (age < 0 || !onScreen(w, y, 35)) continue;
    const heli = w.kind === "heli";
    mesh.add("pad", x, y + 0.6, z, heli ? 6 : 11, 1.65, 2.45, 0x393430, yaw, -0.08, 0.27);
    mesh.add("box", x, y + 0.45, z, heli ? 0.34 : 2.8, 0.34, 11.4, 0x292621, yaw, 0, 0.09);
    mesh.add("box", x - 4 * Math.cos(yaw), y + 0.9, z + 4 * Math.sin(yaw), 4.1, 0.57, 0.72, 0x403930, yaw, -0.21);
    if (age < 68) fires.push({ ...w, wreck: true });
    if (age < 4) {
      flashes.push({ time: at, size: 3.8, y: y + 1, points: [{ x, z }] });
      shots?.push({ pos: [x, y + 1, z], age, at, id: "crash" + x, sample: "blast" });
    }
  }
  for (const e of c.intercepts) {
    if (e.ew) continue;
    const age = time - e.at;
    const floor = height(e.x, e.z) + (e.h ?? 1), y = e.ty ?? height(e.tx, e.tz) + 26;
    const pos = (u) => [e.x + (e.tx - e.x) * u, floor + (y - floor) * u + 50 * u * (1 - u), e.z + (e.tz - e.z) * u];
    shots?.push({ pos: pos(0), at: e.at, age, id: "sam" + e.x, sample: "rocket" });
    for (let k = 0; k < 64; k++) {
      const t = age - k / 64;
      if (t >= 0 && t < 1.45) trails.push([...pos(k / 64), 0.65 + t * 1.8, (1 - t / 1.45) * 0.54, k, 0.82]);
    }
    if (age < 1) {
      mesh.beam(pos(Math.max(0, age - 0.035)), pos(age), 0.25, 0.25, 0xffcb71, 7);
      mesh.add("ball", ...pos(age), 1.2, 1.2, 1.2, 0xffea9d, 0, 0, 0, 7);
    } else {
      flashes.push({ time: e.at + 1, size: 2.8, y, points: [{ x: e.tx, z: e.tz }] });
      shots?.push({ pos: pos(1), at: e.at + 1, age: age - 1, id: "burst" + e.x, sample: "hull" });
    }
  }
}

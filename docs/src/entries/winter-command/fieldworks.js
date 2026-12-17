import { nearTrench } from "./trench.js";
import { mulberry32 } from "./gl-utils.js";
import { post } from "./posts.js";
import { landmarks as keys, front, sectors } from "./routes.js";
const { cos, sin, PI } = Math;

// Cover and infantry paths use the same anchors. Broken walls, stacked logs,
// bags and cut banks have different outlines even when seen from high up.
export function works(mesh, trees, craters, height, nearRoad) {
  const { add, beam } = mesh;
  const rnd = mulberry32(9987),
    pick = (a) => a[Math.floor(rnd() * a.length)];
  const wood = [0x67503f, 0x463a34, 0x877059],
    masonry = [0x87594a, 0x64473b, 0x8e7666, 0x574b3e];
  function fir(x, z, h) {
    if (!nearRoad(x, z, 7)) trees.push([x, height(x, z), z, h]);
  }
  function snag(x, z, h) {
    if (nearTrench(x, z, 1)) return;
    const y = height(x, z),
      tilt = rnd() - 0.5;
    const trunk = (t) => [x + t * tilt, y + h * t, z + t * 0.42];
    beam(trunk(-0.04), trunk(1), 0.23, 0.25, 0x3e322b, 0, "plate");
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39,
        b = trunk(0.22 + 0.092 * i),
        len = 0.22 + rnd() * h * 0.37;
      const tip = [b[0] + cos(a) * len, b[1] + len * 0.63, b[2] + sin(a) * len];
      beam(b, tip, 0.11, 0.08, 0x524237, 0, "cone");
      if (i % 2)
        beam(
          b.map((v, k) => (v + tip[k]) * 0.5),
          [tip[0] - 0.46, tip[1] + 0.27, tip[2]],
          0.06,
          0.046,
          0x44332a,
          0,
          "cone",
        );
    }
  }
  function brokenFence(x, z, yaw, n) {
    for (let i = 0; i < n; i++) if (nearTrench(x + cos(yaw) * i * 2.22, z - sin(yaw) * i * 2.22, 1)) return;
    const end = (i, h) => {
      const a = x + cos(yaw) * i * 2.22,
        b = z - sin(yaw) * i * 2.22;
      return [a, height(a, b) + h, b];
    };
    for (let i = 0; i < n; i++) {
      beam(end(i, -0.18), end(i, 1.05 + rnd() * 0.23), 0.15, 0.135, pick(wood));
      if (i + 1 === n || rnd() < 0.15) continue;
      for (const h of [0.46, 0.91]) beam(end(i, h), end(i + 1, h * (rnd() < 0.24 ? 0.18 : 1)), 0.094, 0.13, pick(wood));
    }
  }
  function rubble(x, z, n, r) {
    for (let j = 0; j < n; j++) {
      const a = j * 2.4,
        d = r * rnd(),
        u = x + cos(a) * d,
        v = z + sin(a) * d;
      const size = 0.06 + 0.52 * rnd() ** 2;
      add(
        j % 4 ? "plate" : "box",
        u,
        height(u, v) + size * 0.09,
        v,
        size * 1.72,
        size * 0.73,
        size,
        pick(masonry),
        a,
        rnd() - 0.5,
        rnd() - 0.5,
        1.3,
      );
    }
  }
  // Snow-covered field boundaries, coppices and damaged fences outside
  // the named settlements also give the line sections physical cover.
  for (const key of front) {
    if (keys.includes(key)) continue;
    const random = mulberry32(1079 + sectors[key].row * 113 + sectors[key].col * 1297);
    for (const side of ["red", "blue"])
      for (let i = 0; i < 6; i++) {
        const { x, z, sign } = post(key, side, i);
        if (nearRoad(x, z, 11)) continue;
        const yaw = 1.3 + 0.6 * (random() - 0.5);
        const n = 4 + Math.floor(random() * 6);
        if (random() < 0.55) brokenFence(x - 2 * sign, z + n, yaw, n);
        else
          for (let j = 0; j < n; j++) {
            const a = x - sign * (1.9 + random() * 0.6),
              b = z + (j - n * 0.5) * 1.6;
            add("pad", a, height(a, b) + 0.19, b, 1.9, 0.76 + random() * 0.6, 2.4, 0x93918a, random());
            if (j % 2 === 0) add("pad", a, height(a, b) + 0.53, b, 1.55, 0.33, 1.91, 0xdfebf0, random());
          }
        if (random() < 0.62)
          for (let j = 0; j < 4; j++) fir(x + sign * (random() * 12 + 3), z + 8 * random() - 4, 4 + 10 * random());
      }
  }
  for (const key of keys) {
    const [cx, cz] = sectors[key].at;
    // Patchy copses and ditches follow field boundaries instead of a uniform scatter.
    for (let n = 0; n < 27; n++) {
      const x = cx + 357 * (rnd() - 0.5),
        z = cz + 242 * (rnd() - 0.5),
        angle = n % 2 ? 0.22 : 1.75;
      const length = 8 + 19 * rnd();
      if (n % 3 === 0 && !nearRoad(x, z, 22)) brokenFence(x, z, angle, 4 + Math.floor(length * 0.24));
      for (let j = 0; j < 12; j++) {
        const d = (rnd() - 0.5) * length,
          a = x + cos(angle) * d + 6 * rnd(),
          b = z - sin(angle) * d + 9 * rnd();
        if (j % 6 === 0 && !nearRoad(a, b, 9)) snag(a, b, 2 + rnd() * 6);
        else fir(a, b, 3 + rnd() ** 1.4 * 13);
      }
    }
    for (const side of ["red", "blue"]) {
      for (let n = 0; n < (side === "blue" ? 24 : 18); n++) {
        const i = n < 18 ? n : n + 42;
        if (key === "F2" && i < 12) continue;
        const { x, z, sign, yaw, type } = post(key, side, i);
        const point = (u, v, h = 0) => {
          const a = x + u * sin(yaw) + v * cos(yaw) * sign,
            b = z + u * cos(yaw) - v * sin(yaw) * sign;
          return [a, height(a, b) + h, b];
        };

        for (let j = -5; j <= 5; j++) {
          const t = j * 0.87;
          const [px, , pz] = point(t, -1.47);
          if (key === "F2" && nearTrench(px, pz, 1)) continue;
          if (type === 0) {
            add(
              "pad",
              ...point(t, -1.47, 0.11),
              1.85,
              0.89 + rnd() * 0.31,
              1.78,
              0x665342,
              yaw,
              0.12,
              0.19 * rnd(),
              1.1,
            );
            if (j % 2 === 0) beam(point(t, -0.69, -0.21), point(t, -0.69, 1.06), 0.16, 0.19, 0x533d33);
            if (j < 5)
              for (let h = 0; h < 4; h++)
                beam(point(t, -0.74, h * 0.2), point(t + 0.94, -0.74, h * 0.2), 0.15, 0.215, pick(wood));
          } else if (type === 1) {
            const rows = 2 + Math.floor(rnd() * 2);
            for (let k = 0; k < rows; k++)
              add(
                "pad",
                ...point(t + (k % 2) * 0.38, -1.2 + 0.1 * k, 0.09 + k * 0.247),
                0.68,
                0.321,
                0.98,
                pick([0x937e61, 0x7d7159, 0x8f896e]),
                yaw + 0.1 * rnd(),
                rnd() * 0.18 - 0.09,
                0.14 * rnd() - 0.07,
                1.66,
              );
          } else if (type === 2) {
            for (let k = 0; k < 3; k++) {
              const end = k === 2 ? -0.12 : 0.12;
              beam(
                point(t, -1.36 + end, 0.11 + 0.25 * k),
                point(t + 0.92, -1.36 + end, 0.11 + 0.25 * k),
                0.32,
                0.32,
                pick(wood),
                k === 2 ? 1.13 : 0,
                "round",
              );
            }
            if (j % 3 === 0) beam(point(t, -0.95, -0.18), point(t, -0.95, 0.93), 0.11, 0.12, 0x604938);
          } else {
            const h = Math.floor(rnd() * 3) + (j < -2 ? 6 : 2);
            for (let k = 0; k < h; k++)
              add(
                "box",
                ...point(t + 0.24 * (k % 2), -1.42, 0.09 + 0.238 * k),
                0.58,
                0.246,
                0.86,
                pick(masonry),
                yaw + rnd() * 0.043,
                0,
                rnd() * 0.07,
                k === h - 1 ? 1.16 : 0,
              );
          }
        }
        const [u, , v] = point(4.5, -1.5);
        if (type === 3) {
          beam(point(-4.3, -1.44, 0.45), point(-4.3, 3.2, 0.45), 0.87, 1.36, pick(masonry));
          snag(u, v, 4);
        } else fir(u, v, 3.3 + rnd() * 3.8);
        rubble(u, v, 17, 4.7);
        const [a, , b] = point(-4.93, 2.1);
        for (let j = 0; j < 5; j++) fir(a + rnd() * 4, b - 6 * rnd(), 2 + 6 * rnd());
      }
    }
    // Shattered roadside pickets and a wire entanglement.
    for (const [x, z, yaw] of [
      [-36, -5, 0.11],
      [8, 11, 0.16],
      [-13, 21, 1.16],
      [-146, 9, 0.09],
      [83, -19, 0.09],
    ]) {
      const p = (u, v, h) => {
        const a = cx + x + cos(yaw) * u + sin(yaw) * v,
          b = cz + z - sin(yaw) * u + cos(yaw) * v;
        return [a, height(a, b) + h, b];
      };
      for (let j = 0; j < 9; j++) {
        const y = j === 3 ? 0.28 : 0.94;
        beam(p(j * 2, 0, -0.08), p(j * 2, 0.17, y), 0.1, 0.09, pick(wood));
        if (j > 0 && j !== 3)
          for (const h of [0.32, 0.71]) {
            beam(p(j * 2, 0.1, h * y), p(j * 2 - 2, 0.1, h), 0.025, 0.023, 0x372c29);
            for (let k = 0; k < 5; k++)
              beam(
                p(j * 2 - 0.4 * k, 0.04, h - 0.072),
                p(j * 2 - 0.4 * k + 0.08, 0.16, h + 0.067),
                0.019,
                0.02,
                0x332927,
              );
          }
      }
      snag(cx + x, cz + z, 2.98);
      rubble(cx + x + 2, cz + z, 34, 4.58);
    }
  }
  for (const [x, z, r] of craters) rubble(x, z, 22, r * 1.9);
}

// Rebuild the fieldworks only on a strike or reset. Keep broken timber and
// spilled bags at ground level after the smoke has cleared.
export function damaged(cover, impacts, height) {
  if (!impacts.length) return cover;
  const points = impacts.flatMap((e) => e.points),
    result = {};
  for (const [name, instances] of Object.entries(cover)) {
    const out = (result[name] = instances.slice());
    for (let i = 0; i < instances.length; i += 16) {
      const x = out[i + 3],
        z = out[i + 11];
      const hit = points.find((p) => Math.abs(p.x - x) < 6 && Math.hypot(p.x - x, p.z - z) < 5.4);
      if (!hit) continue;
      const turn = Math.atan2(z - hit.z, x - hit.x) + 0.62 * sin(i);
      const h = height(x, z),
        r = 0.36 + Math.max(0, out[i + 7] - h) * 0.98;
      const dx = x + r * cos(turn),
        dz = z + r * sin(turn);
      out[i + 3] = dx;
      out[i + 11] = dz;
      out[i + 7] = height(dx, dz) + 0.065;
      for (let j = 0; j < 3; j++) {
        out[i + 4 * j + 1] *= 0.19;
        out[i + 12 + j] *= 0.54;
      }
      out[i + 15] = 0;
    }
  }
  return result;
}

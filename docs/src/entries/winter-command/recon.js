import { hq, west, keys, clock, sectors } from "./operation.js";
import { pattern, blastRadius, dangerClose } from "./battery.js";
import { locate } from "./positions.js";
import { height } from "./landscape.js";

const { min, max, sin, cos, PI } = Math;
const cold = "#83f4dc",
  warm = "#ff8967",
  amber = "#ffc459",
  ink = "#142329",
  white = "#eaf4f5";
const font = "ui-monospace,Menlo,monospace";
function glow(c, x, y, r, tint) {
  if (r < 0.5) return;
  const gradient = c.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, tint);
  gradient.addColorStop(1, "transparent");
  c.fillStyle = gradient;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function smoke(c, drone, x, y, z, size, time, heavy = false) {
  const scale = c.canvas.clientHeight / drone.span;
  const [cx, cy] = drone.screen(x, z, y);
  if (cx < -250 || cy < -250 || cx > c.canvas.clientWidth + 250 || cy > c.canvas.clientHeight + 250) return;
  for (let j = 0; j < 12; j++) {
    const u = (time * 0.075 + j / 12) % 1;
    const [px, py] = drone.screen(
      x + size * (u * u * 3 + 0.32 * sin(j + u * 5)),
      z + cos(j * 8) * u * size,
      y + u * size * 3.1,
    );
    c.globalAlpha = (1 - u) * 0.74;
    glow(c, px, py, max(1.7, size * scale) * (0.42 + u * 1.6), heavy ? "#262f32ec" : "#38474f99");
  }
  c.globalAlpha = 1;
}
function atmosphere(c, groups, op, drone, chimneys, time) {
  const scale = c.canvas.clientHeight / drone.span;
  const at = op.time + op.fraction;
  for (const p of chimneys) smoke(c, drone, ...p, time);
  for (const { cars, moving } of groups) {
    if (!moving) continue;
    for (const p of cars) {
      for (let j = 0; j < 6; j++) {
        const t = (time * 0.71 + j / 6) % 1;
        const d = 3 + t * (15 + min(42, 8 / scale));
        const [x, y] = drone.screen(p.x - d * cos(p.yaw), p.z + d * sin(p.yaw), height(p.x, p.z) + 1 + 2 * t);
        c.globalAlpha = (1 - t) * 0.67;
        glow(c, x, y, min(116, max(2.5, scale) * (1.5 + t * 4)), "#eef1edab");
      }
      c.globalAlpha = 1;
    }
  }
  for (const e of op.impacts) {
    const elapsed = at - e.time;
    if (elapsed > 115) continue;
    for (const [i, { x, z }] of e.points.entries()) {
      const age = elapsed - i * 0.28;
      if (age < 0) continue;
      const [a, b] = drone.screen(x, z);
      if (age < 1.4) {
        c.globalAlpha = 1 - age * 0.71;
        glow(c, a, b, max(20, scale * 15), "#ffe497");
        c.globalAlpha = 1;
      }
      if (drone.span > 450)
        smoke(c, drone, x, height(x, z), z, min(8.7, age * 5, (115 - elapsed) * 0.25), time + i, true);
    }
  }
  for (const e of op.fire) {
    const t = at - e.at;
    if (t < 0 || t > 1.34) continue;
    const [x, y, z] = e.from,
      [a, b] = drone.screen(x, z, y);
    if (t < 0.1) glow(c, a, b, min(69, max(3, scale * 0.93)), "#ffc465");
    if (t < 0.78 && scale > 4) {
      c.globalAlpha = (1 - t / 0.78) * 0.42;
      glow(c, a + t * scale, b - 0.74 * t * scale, (0.26 + t * 0.82) * scale, "#a4a8a1");
    }
    if (t > 0.28) {
      const [u, v, w] = e.to,
        age = t - 0.28;
      const [px, py] = drone.screen(u + age * 0.64, w, v + age * 0.84);
      c.globalAlpha = (1 - age) * 0.84;
      glow(c, px, py, max(1.7, scale * (0.29 + age * 0.89)), "#877568");
    }
    c.globalAlpha = 1;
  }
  if (drone.span < 168) {
    const w = c.canvas.clientWidth,
      h = c.canvas.clientHeight;
    for (let i = 0; i < 315; i++) {
      const d = (i * 17.1347) % 1;
      const speed = 0.042 + d * d * 0.17;
      const x = (((0.1271 * i + speed * time * 0.32 + 0.008 * sin(time + i) - drone.x * 0.001) % 1) + 1) % 1;
      const y = (((0.6111 * i + speed * time * 0.52 - drone.z * 0.002) % 1) + 1) % 1;
      const r = (0.24 + d * d * d * 2.7) * min(1, 27 / drone.span);
      c.globalAlpha = 0.27 + 0.49 * d;
      glow(c, w * x, h * y, r * 1.93, "#fff");
    }
    c.globalAlpha = 1;
  }
}

function label(c, x, y, txt, col) {
  c.font = "bold 12px " + font;
  c.textAlign = "center";
  const w = c.measureText(txt).width + 14;
  c.fillStyle = "#0a1c26eb";
  c.fillRect(x - w / 2, y - 14, w, 20);
  c.fillStyle = col;
  c.fillText(txt, x, y);
}
function ring(c, cam, point, r) {
  c.beginPath();
  for (let i = 0; i < 48; i++) {
    const a = (i / 24) * PI;
    c.lineTo(...cam.screen(point.x + cos(a) * r, point.z + sin(a) * r));
  }
  c.closePath();
}
function reticle(c, state) {
  const { op, drone: cam, mode, rounds, target, hover } = state;
  const shell = op.shell;
  if (shell && op.time >= shell.at) return;
  const mark = shell ? [shell.x, shell.z] : mode === "aim" ? target || hover : null;
  if (!mark) return;
  const [x, y] = cam.screen(...mark),
    locked = target || shell;
  const points = shell ? shell.points : pattern(mark, rounds);
  const tint = !shell && dangerClose(op, points) ? warm : amber;
  c.save();
  c.lineWidth = 1.6;
  c.strokeStyle = tint;
  c.fillStyle = tint + "37";
  c.shadowColor = "#442805";
  c.shadowBlur = 3;
  c.setLineDash([6, 3]);
  for (const p of points) {
    ring(c, cam, p, blastRadius);
    if (!shell) c.fill();
    c.stroke();
  }
  c.setLineDash([]);
  for (const p of points) {
    const [u, v] = cam.screen(p.x, p.z);
    c.fillStyle = tint;
    c.beginPath();
    c.arc(u, v, 2.1, 0, 2 * PI);
    c.fill();
  }
  c.translate(x, y);
  for (let i = 0; i < 4; i++) {
    c.rotate(PI / 2);
    c.beginPath();
    c.arc(0, 0, 17, 0.21, PI / 2 - 0.21);
    c.moveTo(8, 0);
    c.lineTo(26, 0);
    c.strokeStyle = ink;
    c.lineWidth = 4;
    c.stroke();
    c.strokeStyle = tint;
    c.lineWidth = 2;
    c.stroke();
  }
  if (locked) label(c, 0, -34, shell ? clock(max(0, shell.at - op.time)) : "×" + rounds, tint);
  c.restore();
}
// Mark a team only once. Closer to the ground its armbands take over.
function sections(c, op, cam, groups) {
  if (cam.span < 63) return;
  const time = op.time + op.fraction;
  const occupied = [];
  for (const { g, age, cars } of groups) {
    if (age < 0 || !g.strength || Math.hypot(cars[0].x - cam.x, cars[0].z - cam.z) > cam.span * (cam.ratio + 0.9) + 750)
      continue;
    const friendly = g.side === "blue";
    for (let i = 0; i < g.seats; i += 4) {
      let n = 0,
        x = 0,
        z = 0;
      for (let j = i; j < min(i + 4, g.seats); j++) {
        const a = locate(g, j, time);
        if (!a || a.duck) continue;
        n++;
        x += a.x;
        z += a.z;
      }
      if (!n) continue;
      const [u, v] = cam.screen(x / n, z / n);
      if (u < 0 || v < 0 || u > cam.width || v > cam.height) continue;
      if (occupied.some(([a, b]) => Math.hypot(u - a, v - b) < 16)) continue;
      occupied.push([u, v]);
      c.save();
      c.translate(u, v - 11);
      c.lineJoin = "round";
      c.globalAlpha = min(1, (cam.span - 63) / 38);
      c.strokeStyle = ink;
      c.fillStyle = friendly ? cold : warm;
      c.lineWidth = 1.6;
      c.beginPath();
      if (friendly) {
        c.moveTo(-6, -4);
        c.lineTo(6, -4);
        c.lineTo(6, 0);
        c.lineTo(0, 3);
        c.lineTo(-6, 0);
      } else {
        c.moveTo(-5, 0);
        c.lineTo(0, -5);
        c.lineTo(5, 0);
        c.lineTo(0, 4);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
  }
}
function tactical(c, op, cam, groups, time) {
  const scale = cam.height / cam.span;
  for (const [at, color] of [
    [hq, cold],
    [west, warm],
  ]) {
    const [x, y] = cam.screen(...at);
    c.save();
    c.translate(x, y);
    c.fillStyle = ink;
    c.strokeStyle = color;
    c.lineWidth = 1.6;
    c.beginPath();
    c.arc(0, 0, 12, 0, 2 * PI);
    c.fill();
    c.stroke();
    c.fillStyle = color;
    c.fillRect(-3, -6, 1.8, 13);
    c.fillRect(-3, -6, 9, 6);
    c.restore();
  }
  for (const k of keys) {
    const [cx, cz] = sectors[k].at;
    const [x, y] = cam.screen(cx, cz);
    const ord = op.orders[k];
    const tint = ord.owner === "blue" ? cold : ord.owner === "red" ? warm : white;
    c.save();
    const radius = max(14, 124 * scale);
    ring(c, cam, { x: cx, z: cz }, radius / scale);
    c.strokeStyle = "#102028bb";
    c.lineWidth = 3.6;
    c.stroke();
    c.fillStyle = tint + "22";
    c.fill();
    c.strokeStyle = tint;
    c.lineWidth = 2;
    c.setLineDash([7, 3]);
    c.stroke();
    c.setLineDash([]);
    c.translate(x, y);
    c.rotate(cam.yaw);
    if (ord.stance === "push") {
      for (let j = 0; j < 3; j++) {
        const u = (time * 0.65 + j / 3) % 1;
        c.globalAlpha = sin(u * PI);
        c.beginPath();
        const a = -radius - 5 - u * 47;
        c.moveTo(a + 8, -10);
        c.lineTo(a, 0);
        c.lineTo(a + 8, 10);
        c.strokeStyle = ink;
        c.lineWidth = 7;
        c.stroke();
        c.strokeStyle = cold;
        c.lineWidth = 4;
        c.stroke();
      }
    }
    c.restore();
  }
  for (const { g, cars, moving } of groups) {
    if (!g.to || !g.strength || !moving) continue;
    const car = cars[0],
      [x, y] = cam.screen(car.x, car.z);
    c.save();
    c.translate(x, y);
    c.rotate(cam.yaw - car.yaw);
    c.fillStyle = g.side === "blue" ? cold : warm;
    c.strokeStyle = ink;
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(8, 0);
    c.lineTo(-5, -5);
    c.lineTo(-3, 0);
    c.lineTo(-5, 5);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }
}
export function telemetry(c, state, groups, chimneys, time) {
  const { op, drone: cam } = state;
  const w = cam.width,
    h = cam.height;
  c.clearRect(0, 0, w, h);
  c.save();
  atmosphere(c, groups, op, cam, chimneys, time);
  if (cam.span >= 650) tactical(c, op, cam, groups, time);
  else sections(c, op, cam, groups);
  reticle(c, state);
  c.restore();
}

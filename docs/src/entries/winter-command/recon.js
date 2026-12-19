import { confirmedLock } from "./intelligence.js";
import { convoyPoint, sectors } from "./routes.js";
import { smoothstep } from "./gl-utils.js";
import { missions, remaining } from "./ordnance.js";
import { arc } from "./assault.js";
import { footprint } from "./camera.js";
import { tactical, overview } from "./command-map.js";
import { crossing, farm } from "./crossroads.js";
import { clock } from "./operation.js";
import { supportPattern, delays, flights, patrolTime, patrolRadius } from "./support.js";
import { blastRadius, dangerClose } from "./battery.js";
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
  if (r < 0.5 || x + r < 0 || y + r < 0) return;
  const gradient = c.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, tint);
  gradient.addColorStop(1, tint === "#fff" ? "rgba(255,255,255,0)" : "transparent");
  c.fillStyle = gradient;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function smoke(c, drone, x, y, z, size, time, heavy = false, alpha = 1) {
  const scale = drone.height / drone.span;
  const [cx, cy] = drone.screen(x, z, y);
  if (cx < -250 || cy < -250 || cx > drone.width + 250 || cy > drone.height + 250) return;
  for (let j = 0; j < 12; j++) {
    const u = (time * 0.075 + j / 12) % 1;
    const [px, py] = drone.screen(
      x + size * (u * u * 3 + 0.32 * sin(j + u * 5)),
      z + cos(j * 8) * u * size,
      y + u * size * 3.1,
    );
    c.globalAlpha = (1 - u) * 0.74 * alpha;
    glow(c, px, py, max(1.7, size * scale) * (0.42 + u * 1.6), heavy ? "#262f32ec" : "#38474f99");
  }
  c.globalAlpha = 1;
}
function atmosphere(c, groups, op, drone, chimneys, time) {
  const scale = drone.height / drone.span;
  const at = op.time + op.fraction;
  for (const p of chimneys) {
    if (op.combined && Math.hypot(p[0] - farm.x, p[2] - farm.z) < 10) continue;
    smoke(c, drone, ...p, time);
  }
  for (const { cars, moving } of groups) {
    for (const p of cars) {
      if (p.damage?.engine && scale > 0.45 && Math.hypot(p.x - drone.x, p.z - drone.z) < footprint(drone, 185, 18)) {
        smoke(
          c,
          drone,
          p.x,
          p.damage.disabled ? height(p.x, p.z) + 2.35 : height(p.x, p.z) + 1.8,
          p.z,
          p.damage.disabled ? 1.55 : 0.88,
          at + (p.serial ?? 0),
          true,
        );
      }
      if (!moving || !p.speed) continue;
      for (let j = 0; j < 6; j++) {
        const t = (at * 0.71 + j / 6) % 1;
        const d = 3 + t * (15 + min(42, 8 / scale));
        const [x, y] = drone.screen(p.x - d * cos(p.yaw), p.z + d * sin(p.yaw), height(p.x, p.z) + 1 + 2 * t);
        c.globalAlpha = (1 - t) * 0.67 * smoothstep(0.15, 8, p.speed);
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
      const blend = smoothstep(360, 580, drone.span);
      if (blend && age < 1.4) {
        c.globalAlpha = blend * (1 - age * 0.71);
        glow(c, a, b, max(20, scale * 15), "#ffe497");
        c.globalAlpha = 1;
      }
      if (blend)
        smoke(
          c,
          drone,
          x,
          height(x, z),
          z,
          min(8.7, age * 5, (115 - elapsed) * 0.25),
          age,
          true,
          blend * smoothstep(0, 0.64, age) * (1 - smoothstep(72, 115, age)),
        );
    }
  }
  for (const e of op.fire) {
    const t = at - e.at;
    if (t < 0 || t > e.flight + 1) continue;
    const [x, y, z] = e.from,
      [a, b] = drone.screen(x, z, y);
    if (e.vehicle) {
      const f = min(1, t / e.flight);
      const screen = (u) => drone.screen(x + (e.to[0] - x) * u, z + (e.to[2] - z) * u, y + (e.to[1] - y) * u);
      const [u, v] = screen(f);
      const fade = max(0, 1 - (t - e.flight) * 4);
      if (fade > 0) {
        c.save();
        c.globalAlpha = min(1, fade) * 0.88;
        c.lineCap = "round";
        c.lineWidth = e.rocket ? 2.8 : 1.55;
        c.strokeStyle = e.rocket ? "#ffe8c7" : "#ffdc84";
        c.shadowBlur = 6;
        c.shadowColor = "#ff8e37";
        c.beginPath();
        c.moveTo(...screen(max(0, f - (e.rocket ? 0.038 : 0.1))));
        c.lineTo(u, v);
        c.stroke();
        if (e.rocket && scale > 0.42) {
          c.strokeStyle = "#e9e9df96";
          c.lineWidth = 3.5;
          c.beginPath();
          c.moveTo(...screen(max(0, f - 0.35)));
          c.lineTo(u, v);
          c.stroke();
        }
        if (e.hit) glow(c, u, v, max(6, scale * 1.6), "#ffca69");
        c.restore();
      }
    }
    if (t < 0.1) glow(c, a, b, min(69, max(e.vehicle ? 9 : 3, scale * (e.vehicle ? 2.2 : 0.93))), "#ffc465");
    if (t < 0.78 && scale > 4) {
      c.globalAlpha = (1 - t / 0.78) * 0.42;
      glow(c, a + t * scale, b - 0.74 * t * scale, (0.26 + t * 0.82) * scale, "#a4a8a1");
    }
    if (t > e.flight) {
      const [u, v, w] = e.to,
        age = t - e.flight;
      const [px, py] = drone.screen(u + age * 0.64, w, v + age * 0.84);
      c.globalAlpha = (1 - age) * 0.84;
      glow(c, px, py, max(1.7, scale * (0.29 + age * 0.89)), "#877568");
    }
    c.globalAlpha = 1;
  }
  for (const b of op.grenades) {
    const t = at - b.at;
    if (t < 0 || t > b.flight || drone.span > 290) continue;
    const [x, y, z] = arc(b, t / b.flight);
    const [u, v] = drone.screen(x, z, y);
    glow(c, u, v, 5, "#ffd587");
    c.fillStyle = ink;
    c.beginPath();
    c.arc(u, v, 1.65, 0, 2 * PI);
    c.fill();
  }
  if (drone.span < 168) {
    const w = drone.width,
      h = drone.height;
    for (let i = 0; i < 315; i++) {
      const d = (i * 17.1347) % 1;
      const speed = 0.042 + d * d * 0.17;
      const x = (((0.1271 * i + speed * time * 0.32 + 0.008 * sin(time + i) - drone.x * 0.001) % 1) + 1) % 1;
      const y = (((0.6111 * i + speed * time * 0.52 - drone.z * 0.002) % 1) + 1) % 1;
      const r = (0.23 + d * d * d * 1.65) * min(1, 27 / drone.span);
      c.globalAlpha = (0.17 + 0.42 * d) * (1 - smoothstep(110, 168, drone.span));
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
function reticle(c, state, shell, kind) {
  const { op, drone: cam, rounds, target, hover } = state;
  const mark = shell ? [shell.x, shell.z] : target || hover;
  if (!mark) return;
  const [x, y] = cam.screen(...mark),
    locked = target || shell;
  const points = shell ? remaining(shell, op.time + op.fraction) : supportPattern(kind, mark, rounds);
  const tint = shell?.red
    ? warm
    : kind === "scout"
      ? cold
      : !shell && dangerClose(op, points, delays[kind], op.blue, kind)
        ? warm
        : amber;
  c.save();
  if (kind === "scout") {
    c.strokeStyle = cold;
    c.fillStyle = cold + "18";
    c.lineWidth = 1.5;
    c.setLineDash([6, 5]);
    ring(c, cam, { x: mark[0], z: mark[1] }, patrolRadius);
    c.stroke();
    c.fill();
    if (shell && op.time >= shell.at) {
      c.setLineDash([]);
      const a = (op.time + op.fraction) * 1.5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(...cam.screen(shell.x + patrolRadius * cos(a), shell.z + patrolRadius * sin(a)));
      c.stroke();
      if (cam.span >= 150) {
        for (const contact of cam.scanned ?? []) {
          const [sx, sy] = cam.screen(contact.x, contact.z);
          c.strokeStyle = warm;
          c.lineWidth = 2;
          c.strokeRect(sx - 6, sy - 6, 12, 12);
          if (contact.site) label(c, sx, sy + 19, "↯", warm);
        }
        label(
          c,
          x,
          y - 24,
          "V · " + clock(shell.at + patrolTime - op.time) + "  ◇ " + (cam.scanned?.length ?? 0),
          cold,
        );
      }
      c.restore();
      return;
    }
  }
  c.lineWidth = 1.6;
  c.strokeStyle = tint;
  c.fillStyle = tint + "37";
  c.shadowColor = "#442805";
  c.shadowBlur = 3;
  c.setLineDash([6, 3]);
  for (const p of points) {
    ring(c, cam, p, blastRadius * ({ rockets: 0.82, heli: 0.74, fpv: 0.58, mortar: 0.38 }[kind] ?? 1));
    if (!shell) c.fill();
    c.stroke();
  }
  if (kind === "fpv" && !shell) {
    const fix = confirmedLock(cam, op, mark);
    if (fix) {
      const p = fix.site ?? convoyPoint(op.red[fix.group], 0, fix.car);
      const [u, v] = cam.screen(p.x, p.z);
      c.save();
      c.setLineDash([]);
      c.strokeStyle = cold;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(u, v);
      c.stroke();
      c.strokeRect(u - 13, v - 13, 26, 26);
      c.restore();
    }
    c.globalAlpha = 0.72;
    ring(c, cam, { x: mark[0], z: mark[1] }, 52);
    c.stroke();
    c.globalAlpha = 1;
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
  if (locked) {
    const dy = kind === "air" ? 42 : kind === "scout" ? -60 : -34;
    const caption = shell
      ? shell.at > op.time
        ? clock(shell.at - op.time)
        : "×" + points.length
      : kind === "scout"
        ? clock(patrolTime)
        : "×" + points.length + " · " + delays[kind] + "s";
    label(c, 0, dy, caption, tint);
  }
  c.restore();
}
// Mark a team only once. Closer to the ground its armbands take over.
function sections(c, op, cam, groups) {
  if (cam.span < 63) return;
  const time = op.time + op.fraction;
  const occupied = [];
  for (const { g, age, cars } of groups) {
    if (age < 0 || !g.strength || Math.hypot(cars[0].x - cam.x, cars[0].z - cam.z) > footprint(cam) + 750) continue;
    const friendly = g.side === "blue";
    for (let i = 0; i < g.seats; i += 4) {
      let n = 0,
        x = 0,
        z = 0,
        suppressed = 0,
        moving = 0;
      for (let j = i; j < min(i + 4, g.seats); j++) {
        const a = locate(g, j, time);
        if (!a || a.duck) continue;
        n++;
        if (g.members[j].halt || g.members[j].shaken > time) suppressed++;
        if (a.pace) moving++;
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
      // A broken chevron is a section pinned by fire. No extra labels.
      if (suppressed >= n / 2 || moving > n / 2) {
        c.beginPath();
        if (suppressed >= n / 2) {
          c.moveTo(-5, -7);
          c.lineTo(5, -7);
        } else {
          c.moveTo(-4, -7);
          c.lineTo(0, -5);
          c.lineTo(4, -7);
        }
        c.strokeStyle = ink;
        c.lineWidth = 4;
        c.stroke();
        c.strokeStyle = suppressed >= n / 2 ? amber : c.fillStyle;
        c.lineWidth = 2;
        c.stroke();
      }
      c.restore();
    }
  }
}
// Brief damage marks follow visible vehicles, never stale enemy reports.
function damageMarks(c, cam, op, groups) {
  const now = op.time + op.fraction;
  function mark(p, at, destroyed, disabled) {
    const age = now - at;
    if (age < 0 || age > 9) return;
    const [x, y] = cam.screen(p.x, p.z, height(p.x, p.z) + 2.6);
    if (x < -12 || y < -12 || x > cam.width + 12 || y > cam.height + 56) return;
    c.save();
    c.globalAlpha = smoothstep(0.04, 0.26, age) * (1 - smoothstep(5, 9, age));
    c.translate(x, y - 14 - min(26, (cam.height * 2) / cam.span));
    c.fillStyle = ink;
    c.beginPath();
    c.arc(0, 0, 9, 0, PI * 2);
    c.fill();
    c.strokeStyle = destroyed ? warm : amber;
    c.lineWidth = 2.2;
    c.beginPath();
    if (destroyed) {
      c.moveTo(-4, -4);
      c.lineTo(4, 4);
      c.moveTo(4, -4);
      c.lineTo(-4, 4);
    } else if (disabled) {
      c.arc(0, 0, 5, 0, PI * 2);
      c.moveTo(-3.5, 3.5);
      c.lineTo(3.5, -3.5);
    } else {
      c.moveTo(0, -5);
      c.lineTo(0, 1.5);
      c.moveTo(0, 3.4);
      c.lineTo(0, 5.5);
    }
    c.stroke();
    c.restore();
  }
  for (const { cars } of groups) for (const p of cars) if (p.damage) mark(p, p.damage.at, false, p.damage.disabled);
  for (const p of op.wrecks) if (p.side === "blue" || cam.live.has(p.group) || cam.span < 650) mark(p, p.at, true);
}
// Subtle battlefield callout pins during opening guided coach so first-time players
// immediately see which side is Blue (yours) and where the Red trench in F2 sits.
function coachPins(c, state, groups, time, lang) {
  const { op, drone: cam, coach, briefing } = state;
  if (briefing || !coach || coach.step > 0 || overview(cam) || op.selected !== "F2" || cam.span > 520) return;
  const pl = lang === "pl";
  const trenchPt = [sectors.F2.at[0] - 24, sectors.F2.at[1] - 12];
  const [tx, ty] = cam.screen(...trenchPt);
  if (tx > 20 && tx < cam.width - 20 && ty > 40 && ty < cam.height - 60) {
    const pulse = 18 + 5 * sin(time * 4.5);
    c.save();
    const aiming = state.mode === "aim" && !state.target;
    const col = aiming ? amber : warm;
    c.strokeStyle = col;
    c.fillStyle = col + "22";
    c.lineWidth = 2;
    c.setLineDash([6, 4]);
    c.beginPath();
    c.arc(tx, ty, pulse, 0, PI * 2);
    c.fill();
    c.stroke();
    c.setLineDash([]);
    const caption = aiming
      ? pl
        ? "▼ KLIKNIJ TU, BY WSKAZAĆ CEL"
        : "▼ CLICK HERE TO TARGET"
      : pl
        ? "▼ OKOP WROGA (CZERWONI)"
        : "▼ ENEMY TRENCH (RED)";
    label(c, tx, ty - pulse - 8, caption, col);
    c.restore();
  }
  // Label friendly F2 unloading force briefly so side colors click instantly.
  if (coach.step === 0 && op.time < 365) {
    const blueF2 = groups.find((x) => x.g.side === "blue" && x.g.to === "F2" && x.cars.length);
    if (blueF2) {
      const p = blueF2.cars[0];
      const [bx, by] = cam.screen(p.x, p.z, height(p.x, p.z) + 3.2);
      if (bx > 30 && bx < cam.width - 30 && by > 50 && by < cam.height - 80) {
        label(c, bx, by - 16, pl ? "TWOJE ODDZIAŁY (NIEBIESCY)" : "YOUR TROOPS (BLUE)", cold);
      }
    }
  }
}
export function telemetry(c, state, groups, chimneys, time, lang = "en") {
  const { op, drone: cam } = state;
  const w = cam.width,
    h = cam.height;
  c.clearRect(0, 0, w, h);
  c.save();
  atmosphere(c, groups, op, cam, chimneys, time);
  if (overview(cam)) tactical(c, state, groups, time, lang);
  else sections(c, op, cam, groups);
  coachPins(c, state, groups, time, lang);
  if (op.combined && cam.span > 107) {
    const t = op.time + op.fraction,
      field = op.combined;
    c.save();
    c.font = "bold 12px monospace";
    if (cam.span < 1500 || op.selected === "G5") {
      const wait = Math.max(0, Math.ceil(field.bridgeUntil - t));
      const [x, y] = cam.screen(crossing.x, crossing.z);
      c.save();
      c.translate(x, y);
      c.lineWidth = 2;
      c.strokeStyle = wait ? warm : "#162e37";
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(-10, 6 * s);
        c.lineTo(10, 6 * s);
        c.moveTo(6 * s, -8);
        c.lineTo(6 * s, 8);
      }
      c.stroke();
      c.restore();
      if (wait) label(c, x, y - 21, clock(wait), warm);
    }
    for (const p of field.works)
      if (!p.broken) {
        c.strokeStyle = cold;
        c.lineWidth = 3;
        const [x, y] = cam.screen(p.x, p.z);
        c.beginPath();
        c.moveTo(x - 3, y - 9);
        c.lineTo(x - 8, y - 9);
        c.lineTo(x - 8, y + 9);
        c.lineTo(x - 3, y + 9);
        c.stroke();
      }
    if (field.jammer?.until > t) {
      const p = field.jammer;
      c.strokeStyle = cold;
      c.setLineDash([6, 5]);
      c.lineWidth = 1.5;
      ring(c, cam, p, 135);
      c.stroke();
      c.setLineDash([]);
      const [x, y] = cam.screen(p.x, p.z);
      label(c, x, y - 25, "⌁ " + clock(p.until - t), cold);
    }
    c.restore();
  }
  for (const kind of missions(op)) if (op[kind]) reticle(c, state, op[kind], kind);
  for (const job of op.storm?.strikes ?? []) {
    if (job.kind === "mortar" && !job.red) continue;
    if (!overview(cam) && cam.span < 110) continue;
    const [x, y] = cam.screen(job.x, job.z);
    const color = job.red ? warm : cold;
    c.save();
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.setLineDash([4, 3]);
    c.beginPath();
    c.arc(x, y, 16 + 3 * Math.sin(time * 5), 0, 2 * PI);
    c.stroke();
    label(c, x, y + (overview(cam) ? 29 : -23), job.kind === "mortar" ? "∴" : job.kind === "heli" ? "✣" : "↯", color);
    c.restore();
  }
  for (const p of op.storm?.sites ?? []) {
    if (!p.reported || p.destroyed != null || (cam.span < 120 && !overview(cam))) continue;
    const [x, y] = cam.screen(p.x, p.z);
    c.save();
    c.strokeStyle = warm;
    c.lineWidth = 2;
    c.strokeRect(x - 8, y - 8, 16, 16);
    c.beginPath();
    for (let i = -1; i <= 1; i++) {
      c.moveTo(x - 4, y + 3 * i + 2);
      c.lineTo(x + 4, y + 3 * i - 2);
    }
    c.stroke();
    c.restore();
  }
  if (op.incoming) reticle(c, state, op.incoming, op.incoming.kind);
  damageMarks(c, cam, op, groups);
  if (state.mode === "aim") reticle(c, state, null, state.weapon);
  for (const a of flights(op, op.time + op.fraction)) {
    if (cam.span < 650) continue;
    c.save();
    c.translate(...cam.screen(a.x, a.z, a.y ?? height(a.x, a.z) + a.h));
    c.rotate(cam.yaw - a.yaw);
    c.fillStyle = a.red ? warm : cold;
    c.strokeStyle = ink;
    c.lineWidth = 1.5;
    c.beginPath();
    if (a.heli) {
      c.arc(0, 0, 8, 0, PI * 2);
      c.moveTo(-2, -2);
      c.lineTo(-16, -1);
      c.lineTo(-16, 1);
      c.lineTo(-2, 2);
    } else if (a.scout) c.arc(0, 0, 5, 0, PI * 2);
    else
      for (const [x, y] of [
        [12, 0],
        [1, 3],
        [-4, 12],
        [-6, 12],
        [-4, 2],
        [-10, 4],
        [-10, -4],
        [-4, -2],
        [-6, -12],
        [-4, -12],
        [1, -3],
      ])
        c.lineTo(x, y);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }
  c.restore();
}

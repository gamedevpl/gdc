import { liveRadar, radarRange, missileRange, jamRange } from "./air-defence.js";
import { paintFog } from "./fog-overlay.js";
import { guidingRockets, lockRadius, trenchMark } from "./coach.js";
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
const glowSprites = new Map();
function glowSprite(tint) {
  let sprite = glowSprites.get(tint);
  if (sprite !== undefined) return sprite;
  if (typeof document === "undefined") {
    glowSprites.set(tint, null);
    return null;
  }
  const sz = 64;
  const cv = document.createElement("canvas");
  cv.width = cv.height = sz;
  const g = cv.getContext("2d");
  if (!g) {
    glowSprites.set(tint, null);
    return null;
  }
  const grad = g.createRadialGradient(sz * 0.5, sz * 0.5, 0, sz * 0.5, sz * 0.5, sz * 0.5);
  grad.addColorStop(0, tint);
  grad.addColorStop(1, tint === "#fff" ? "rgba(255,255,255,0)" : "transparent");
  g.fillStyle = grad;
  g.fillRect(0, 0, sz, sz);
  glowSprites.set(tint, cv);
  return cv;
}
function glow(c, x, y, r, tint) {
  if (r < 0.5 || x + r < 0 || y + r < 0) return;
  const sprite = glowSprite(tint);
  if (sprite) {
    c.drawImage(sprite, x - r, y - r, r * 2, r * 2);
    return;
  }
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
        const [sx, sy] = screen(max(0, f - (e.rocket ? 0.038 : 0.1)));
        c.save();
        c.lineCap = "round";
        c.globalAlpha = min(1, fade) * 0.34;
        c.lineWidth = e.rocket ? 7.2 : 4.2;
        c.strokeStyle = "#ff8e37";
        c.beginPath();
        c.moveTo(sx, sy);
        c.lineTo(u, v);
        c.stroke();
        c.globalAlpha = min(1, fade) * 0.92;
        c.lineWidth = e.rocket ? 2.8 : 1.55;
        c.strokeStyle = e.rocket ? "#ffe8c7" : "#ffdc84";
        c.beginPath();
        c.moveTo(sx, sy);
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
  if (drone.span < 168 && !drone.persp) {
    const w = drone.width,
      h = drone.height;
    const flakeCount = w * h > 1100000 ? 160 : 220;
    for (let i = 0; i < flakeCount; i++) {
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
  let started = false;
  for (let i = 0; i <= 48; i++) {
    const a = ((i % 48) / 24) * PI;
    const [sx, sy] = cam.screen(point.x + cos(a) * r, point.z + sin(a) * r);
    if (sx < -2000 || sy < -2000) {
      started = false;
      continue;
    }
    if (!started) {
      c.moveTo(sx, sy);
      started = true;
    } else c.lineTo(sx, sy);
  }
}
function reticle(c, state, shell, kind, camOverride = null) {
  const { op, rounds, target, hover } = state;
  const cam = camOverride ?? state.drone;
  const mark = shell ? [shell.x, shell.z] : target || hover;
  if (!mark) return;
  const [x, y] = cam.screen(...mark),
    locked = target || shell;
  if (x < -800 || y < -800) return;
  const isLaser = shell
    ? !!shell.laser
    : state.drone.guides(mark[0], mark[1], op.time) && ["shell", "rockets", "heli", "air"].includes(kind);
  const points = shell ? remaining(shell, op.time + op.fraction) : supportPattern(kind, mark, rounds, false, isLaser);
  const tint = shell?.red
    ? warm
    : kind === "scout" || isLaser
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
    const fix = confirmedLock(state.drone, op, mark);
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
    const delayShown = isLaser && !shell ? Math.max(4, delays[kind] - (kind === "shell" ? 3 : 2)) : delays[kind];
    const caption = shell
      ? shell.at > op.time
        ? (shell.laser ? "✦ " : "") + clock(shell.at - op.time)
        : "×" + points.length
      : kind === "scout"
        ? clock(patrolTime)
        : (isLaser ? "✦ LASER · " : "") + "×" + points.length + " · " + delayShown + "s";
    label(c, 0, dy, caption, tint);
  }
  c.restore();
}
// Mark a team only once. Closer to the ground its armbands take over.
function sections(c, op, cam, groups) {
  if (cam.span < 63) return;
  const time = op.time + op.fraction;
  const occupied = [];
  for (const { g, age, cars, members } of groups) {
    if (age < 0 || !g.strength || (!members && Math.hypot(cars[0].x - cam.x, cars[0].z - cam.z) > footprint(cam) + 750)) continue;
    const friendly = g.side === "blue";
    for (let i = 0; i < g.seats; i += 4) {
      let n = 0,
        x = 0,
        z = 0,
        suppressed = 0,
        moving = 0;
      for (let j = i; j < min(i + 4, g.seats); j++) {
        if (members && !members.has(j)) continue;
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
  for (const p of op.wrecks) mark(p, p.at, true);
}
// Subtle battlefield callout pins during opening guided coach so first-time players
// immediately see which side is Blue (yours) and where the Red trench in F2 sits.
function coachPins(c, state, groups, time, lang) {
  const { op, drone: cam, coach, briefing } = state;
  if (briefing || !coach || coach.step > 0 || overview(cam) || op.selected !== "F2" || cam.span > 520) return;
  const pl = lang === "pl";
  const [tx, ty] = cam.screen(...trenchMark);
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
    if (aiming && guidingRockets(state)) {
      for (let i = 0; i <= 48; i++) {
        const a = i * PI / 24;
        c.lineTo(...cam.screen(trenchMark[0] + lockRadius * cos(a), trenchMark[1] + lockRadius * sin(a)));
      }
    } else c.arc(tx, ty, pulse, 0, PI * 2);
    c.fill();
    c.stroke();
    c.setLineDash([]);
    const touch = globalThis.matchMedia?.("(hover: none) and (pointer: coarse)").matches;
    const caption = aiming
      ? pl
        ? touch ? "▼ DOTKNIJ TU, BY WSKAZAĆ CEL" : "▼ KLIKNIJ TU, BY WSKAZAĆ CEL"
        : touch ? "▼ TAP HERE TO TARGET" : "▼ CLICK HERE TO TARGET"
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
function drawLaserAndEw(c, state, cam, time, lang) {
  const { op, drone } = state;
  const pl = lang === "pl";
  // Active Laser Designation / Target Ping diamond
  const lm = drone.laserMark;
  if (lm && op.time < lm.until) {
    const [lx, ly] = cam.screen(lm.x, lm.z);
    if (lx > -40 && ly > -40 && lx < cam.width + 40 && ly < cam.height + 40) {
      const rem = Math.max(0, Math.ceil(lm.until - op.time));
      const pulse = 10 + 3 * sin(time * 7);
      c.save();
      c.strokeStyle = "#5cf2c7";
      c.fillStyle = "rgba(92,242,199,0.16)";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(lx, ly - pulse);
      c.lineTo(lx + pulse, ly);
      c.lineTo(lx, ly + pulse);
      c.lineTo(lx - pulse, ly);
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(lx, ly, 2.5, 0, PI * 2);
      c.fillStyle = "#5cf2c7";
      c.fill();
      label(c, lx, ly - pulse - 10, (pl ? "✦ LASER · " : "✦ LASER · ") + rem + "s", "#5cf2c7");
      c.restore();
    }
  }
  // Detected enemy EW jamming zones on Drone / Map view
  if (!cam.persp && op.storm?.sites) {
    for (const site of op.storm.sites) {
      if (site.destroyed != null) continue;
      c.save();
      c.strokeStyle = "rgba(255, 110, 92, 0.45)";
      c.fillStyle = "rgba(255, 90, 72, 0.05)";
      c.lineWidth = 1.4;
      c.setLineDash([8, 6]);
      ring(c, cam, site, 460);
      c.fill();
      c.stroke();
      c.setLineDash([]);
      const [sx, sy] = cam.screen(site.x, site.z);
      if (sx > 20 && sx < cam.width - 20 && sy > 20 && sy < cam.height - 20)
        label(c, sx, sy + 24, pl ? "⌁ WRE WROGA" : "⌁ ENEMY EW", warm);
      c.restore();
    }
  }
}

function drawCompassTape(c, cx, y, yawRad, col) {
  const deg = ((((yawRad * 180) / PI) % 360) + 360) % 360;
  const spanW = 220;
  c.save();
  c.beginPath();
  c.rect(cx - spanW / 2, y - 14, spanW, 24);
  c.clip();
  c.fillStyle = "rgba(8, 18, 24, 0.64)";
  c.fillRect(cx - spanW / 2, y - 14, spanW, 24);
  c.strokeStyle = col;
  c.fillStyle = col;
  c.font = "bold 10px " + font;
  c.textAlign = "center";
  const labels = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  const base = Math.floor(deg / 15) * 15;
  for (let d = base - 75; d <= base + 75; d += 15) {
    const wrapped = ((d % 360) + 360) % 360;
    const x = cx + (d - deg) * 2.2;
    const major = wrapped % 45 === 0;
    c.beginPath();
    c.moveTo(x, y + 8);
    c.lineTo(x, y + (major ? 1 : 4));
    c.stroke();
    if (major) c.fillText(labels[wrapped] ?? String(wrapped), x, y - 2);
  }
  c.fillStyle = amber;
  c.beginPath();
  c.moveTo(cx, y + 10);
  c.lineTo(cx - 4, y + 15);
  c.lineTo(cx + 4, y + 15);
  c.closePath();
  c.fill();
  c.restore();
}

function opticOverlay(c, state, cam, time, lang) {
  if (!cam.persp || !cam.meta) return;
  const w = cam.width,
    h = cam.height,
    m = cam.meta,
    pl = lang === "pl";
  const isThermal = cam.thermalPalette === 1 || cam.thermalPalette === 2;
  const isNvg = cam.thermalPalette === 3;
  const accent = isNvg ? "#74ff8b" : isThermal ? "#d8f0ff" : m.mode === "fpv" ? amber : cold;
  const cx = w * 0.5,
    cy = h * 0.5;
  c.save();

  // Corner viewfinder framing brackets
  const pad = Math.min(28, w * 0.03),
    bl = 18;
  c.strokeStyle = accent;
  c.globalAlpha = 0.62;
  c.lineWidth = 1.6;
  for (const [sx, sy, dx, dy] of [
    [pad, pad + 44, 1, 1],
    [w - pad, pad + 44, -1, 1],
    [pad, h - 108, 1, -1],
    [w - pad, h - 108, -1, -1],
  ]) {
    c.beginPath();
    c.moveTo(sx, sy + dy * bl);
    c.lineTo(sx, sy);
    c.lineTo(sx + dx * bl, sy);
    c.stroke();
  }
  c.globalAlpha = 1;

  // Top-center live feed header directly beneath compass tape (clear of top bars on both desktop & portrait mobile)
  const topBase = w < 620 ? 150 : pad + 58;
  const hdrY = topBase + 30;
  c.font = "bold 11.5px " + font;
  c.textAlign = "center";
  const hdr =
    m.mode === "helmet"
      ? `${m.channel} · ${m.callsign} · ${m.sector} · ${m.stance}`
      : m.mode === "vehicle"
        ? `${m.channel} · ${m.callsign} · ${m.zoom} · ${m.sector}`
        : m.mode === "fpv"
          ? `${m.channel} · ${m.callsign} · ${m.sector} · ${m.dist}m · T-${m.eta}s`
          : `${m.channel} · ${m.callsign} · ${m.zoom} · EW-IMMUNE`;
  const hw = c.measureText(hdr).width + 32;
  c.fillStyle = "rgba(8, 18, 24, 0.78)";
  c.fillRect(cx - hw * 0.5, hdrY - 13, hw, 21);
  c.fillStyle = m.lost ? warm : sin(time * 5) > 0 ? "#ff4d4d" : "#7a1e1e";
  c.beginPath();
  c.arc(cx - hw * 0.5 + 11, hdrY - 3, 3.8, 0, PI * 2);
  c.fill();
  c.fillStyle = accent;
  c.fillText(hdr, cx + 6, hdrY + 1);

  // Rangefinder readout to hovered ground point
  if (state.hover && cam.view?.eye) {
    const rng = Math.round(
      Math.hypot(state.hover[0] - cam.view.eye[0], state.hover[1] - cam.view.eye[2]),
    );
    const rTxt = `LRF ${rng}m`;
    c.fillStyle = "rgba(8, 18, 24, 0.74)";
    c.fillRect(cx - 42, hdrY + 11, 84, 17);
    c.fillStyle = amber;
    c.font = "bold 10.5px " + font;
    c.fillText(rTxt, cx, hdrY + 23);
  }
  const bx = pad + 10;

  // Feed-specific tactical reticle
  if (m.mode === "vehicle" || m.mode === "op") {
    c.strokeStyle = accent;
    c.lineWidth = 1.25;
    c.globalAlpha = 0.85;
    c.beginPath();
    c.moveTo(cx - 56, cy);
    c.lineTo(cx - 10, cy);
    c.moveTo(cx + 10, cy);
    c.lineTo(cx + 56, cy);
    c.moveTo(cx, cy - 42);
    c.lineTo(cx, cy - 10);
    c.moveTo(cx, cy + 10);
    c.lineTo(cx, cy + 52);
    for (let k = 1; k <= 3; k++) {
      c.moveTo(cx - 8 + k * 1.5, cy + k * 12);
      c.lineTo(cx + 8 - k * 1.5, cy + k * 12);
    }
    c.stroke();
    c.beginPath();
    c.arc(cx, cy, 3, 0, PI * 2);
    c.stroke();
  } else if (m.mode === "fpv") {
    c.strokeStyle = amber;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(cx - 14, cy);
    c.lineTo(cx + 14, cy);
    c.moveTo(cx, cy - 14);
    c.lineTo(cx, cy + 14);
    c.stroke();
    c.font = "bold 11px " + font;
    c.fillStyle = amber;
    c.textAlign = "center";
    c.fillText(
      m.locked ? (pl ? "ARMED · CEL ZABLOKOWANY" : "ARMED · TARGET LOCK") : "ARMED · TERMINAL DIVE",
      cx,
      cy + 36,
    );
    c.textAlign = "left";
    c.fillText("BAT 14.8V  RSSI " + Math.round(cam.signal * 100) + "%", bx, h - 120);
  } else if (m.mode === "helmet") {
    // Minimal GoPro/bodycam center dot only while aiming or pinging
    if (state.mode === "aim" || state.mode === "ping") {
      c.strokeStyle = "#5cf2c7";
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(cx, cy, 8, 0, PI * 2);
      c.stroke();
    }
  }

  // Thermal target-acquisition brackets on FLIR-spotted enemies (cuts through smoke/squall)
  if (m.mode === "vehicle" && isThermal && state.drone?.flirSpots?.length) {
    c.save();
    c.strokeStyle = amber;
    c.fillStyle = amber;
    c.lineWidth = 1.4;
    c.font = "bold 9.5px " + font;
    c.textAlign = "center";
    for (const sp of state.drone.flirSpots.slice(0, 6)) {
      const [sx, sy] = cam.screen(sp.x, sp.z);
      if (sx < 24 || sx > w - 24 || sy < 48 || sy > h - 88) continue;
      const r = 13;
      c.beginPath();
      c.moveTo(sx - r, sy - 5);
      c.lineTo(sx - r, sy - r);
      c.lineTo(sx - 5, sy - r);
      c.moveTo(sx + 5, sy - r);
      c.lineTo(sx + r, sy - r);
      c.lineTo(sx + r, sy - 5);
      c.moveTo(sx + r, sy + 5);
      c.lineTo(sx + r, sy + r);
      c.lineTo(sx + 5, sy + r);
      c.moveTo(sx - 5, sy + r);
      c.lineTo(sx - r, sy + r);
      c.lineTo(sx - r, sy + 5);
      c.stroke();
      c.fillText("IR " + sp.key, sx, sy - r - 4);
    }
    c.restore();
  }

  // Compass heading tape
  drawCompassTape(c, cx, topBase + 2, cam.yaw, accent);

  // Casualty / Impact signal loss banner
  if (m.lost) {
    c.fillStyle = "rgba(18, 6, 8, 0.82)";
    c.fillRect(cx - 150, cy - 26, 300, 52);
    c.strokeStyle = warm;
    c.lineWidth = 2;
    c.strokeRect(cx - 150, cy - 26, 300, 52);
    c.fillStyle = warm;
    c.font = "bold 14px " + font;
    c.textAlign = "center";
    c.fillText(m.lostReason || "NO SIGNAL", cx, cy + 5);
  }
  c.restore();
}

function drawAirPicture(c, op, cam, t, lang) {
  c.save();
  for (const g of op.blue) {
    if (!liveRadar(g)) continue;
    const p = convoyPoint(g);
    const [x, y] = cam.screen(p.x, p.z);
    const reload = Math.max(0, Math.ceil((g.aaReady ?? 0) - t));
    const col = reload ? amber : cold;
    c.lineWidth = 1.4;
    c.strokeStyle = "#75e0df80";
    c.setLineDash([5, 6]);
    ring(c, cam, p, radarRange);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = col + "80";
    ring(c, cam, p, missileRange);
    c.stroke();
    c.beginPath();
    c.moveTo(x, y);
    const a = -1.75 * t - p.yaw;
    for (let k = 0; k < 8; k++) {
      const u = a + k * 0.057;
      const [px, py] = cam.screen(p.x + cos(u) * radarRange, p.z + sin(u) * radarRange);
      c.lineTo(px, py);
    }
    c.fillStyle = "#70ffdc13";
    c.fill();
    c.strokeStyle = col;
    c.beginPath();
    c.arc(x, y, 7, 0, PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(x, y);
    const [sx, sy] = cam.screen(p.x + cos(a) * radarRange, p.z + sin(a) * radarRange);
    const dir = Math.atan2(sy - y, sx - x);
    c.lineTo(x + 11 * cos(dir), y + 11 * sin(dir));
    c.stroke();
    label(c, x, y + (cam.width < 600 ? 23 : -16), (lang === "pl" ? "OPL" : "SAM") + (reload ? " " + reload + "s" : ""), col);
  }
  for (const p of op.combined.airTracks) {
    const [x, y] = cam.screen(p.x, p.z);
    const [u, v] = cam.screen(p.x + 30 * cos(p.yaw), p.z - 30 * sin(p.yaw));
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(v - y, u - x));
    c.beginPath();
    c.moveTo(12, 0);
    c.lineTo(-8, -8);
    c.lineTo(-4, 0);
    c.lineTo(-8, 8);
    c.closePath();
    c.fillStyle = "#261413";
    c.fill();
    c.strokeStyle = warm;
    c.lineWidth = 2;
    c.stroke();
    c.restore();
    label(c, x, y - 16, p.kind === "heli" ? "HELI" : "JET", warm);
  }
  c.restore();
}

function droneGimbalOverlay(c, state, cam, time, lang) {
  if (state.briefing || cam.persp || overview(cam) || cam.offline) return;
  const { op } = state;
  const w = cam.width,
    h = cam.height;
  if (w < 240 || h < 200) return;
  const pl = lang === "pl";
  const cx = w * 0.5,
    cy = h * 0.5;
  const stage = cam.zoomStage ?? "native";
  const risk = cam.riskState ?? "low";
  const underFire = !!cam.attacker;
  const climbing = risk === "climbing" || (!!cam.riskDanger && (cam.climbRate ?? 0) > 2.2);
  const isDigital = stage === "digital";
  const isOptical = stage === "optical";
  const accent = underFire ? warm : isDigital ? amber : isOptical ? "#a9eaff" : cold;

  c.save();

  // Subtle UAV viewfinder framing corners so the view feels physically airborne without cluttering combat.
  const pad = Math.min(26, w * 0.028),
    bl = 14;
  const topCornerY = w < 620 ? 124 : pad + 44;
  c.strokeStyle = accent;
  c.globalAlpha = underFire ? 0.62 : isDigital ? 0.52 : 0.34;
  c.lineWidth = 1.4;
  for (const [sx, sy, dx, dy] of [
    [pad, topCornerY, 1, 1],
    [w - pad, topCornerY, -1, 1],
    [pad, h - 104, 1, -1],
    [w - pad, h - 104, -1, -1],
  ]) {
    c.beginPath();
    c.moveTo(sx, sy + dy * bl);
    c.lineTo(sx, sy);
    c.lineTo(sx + dx * bl, sy);
    c.stroke();
  }
  c.globalAlpha = 1;

  // Top-center UAV azimuth compass tape + telemetry strip on desktop/tablets (phones already show alt/zoom in .flight bar).
  const topY = 74;
  let alertY = 132;
  c.font = "bold 10.5px " + font;
  c.textAlign = "center";
  if (w >= 620) {
    drawCompassTape(c, cx, topY, cam.yaw, accent);
    const hdrY = topY + 26;
    const unitName = cam.currentUnit?.name ?? "UAV";
    const feedId = cam.channel === "IN" ? (pl ? "DOLOT" : "EN ROUTE") : (cam.channel ?? "HQ");
    const altM = Math.round(cam.altitude);
    const rngM = Math.round(cam.range);
    const mag = cam.magnification ?? 1;
    const zoomTag = isDigital
      ? `${pl ? "CYF" : "DIG"} ${mag.toFixed(1)}× (OPT 4×)`
      : isOptical
        ? `OPT ${mag.toFixed(1)}×`
        : "1.0×";
    const spd = Math.round(cam.flightSpeed ?? 0);
    const climbV = Math.round(cam.climbRate ?? 0);
    const parts = [unitName, feedId, `ALT ${altM}m`];
    if (isOptical || isDigital) parts.push(`RNG ${rngM}m`);
    parts.push(zoomTag);
    if (w >= 760 && Math.abs(climbV) >= 2) parts.push((climbV > 0 ? "▲+" : "▼") + climbV + "m/s");
    else if (w >= 760 && spd >= 4) parts.push(`${spd}m/s`);
    if (cam.laserActive && !isDigital && !underFire) parts.push("✦ LASER");
    const hdr = parts.join(" · ");

    const hw = c.measureText(hdr).width + 26;
    c.fillStyle = "rgba(8, 18, 24, 0.72)";
    c.fillRect(cx - hw * 0.5, hdrY - 12, hw, 19);
    c.strokeStyle = accent + "66";
    c.lineWidth = 1;
    c.strokeRect(cx - hw * 0.5, hdrY - 12, hw, 19);
    c.fillStyle = underFire ? (sin(time * 12) > 0 ? warm : "#6b1812") : isDigital ? amber : cold;
    c.beginPath();
    c.arc(cx - hw * 0.5 + 9.5, hdrY - 2.5, 3, 0, PI * 2);
    c.fill();
    c.fillStyle = accent;
    c.fillText(hdr, cx + 5, hdrY + 1);
    alertY = hdrY + 13;
  }

  // Risk-boundary alert pill when drawing fire or climbing out of rifle range.
  if (underFire || climbing || cam.inbound) {
    const alertTxt = cam.inbound
      ? (pl ? `DOLOT NOWEGO DRONA · ${clock(cam.inbound)}` : `REPLACEMENT EN ROUTE · ${clock(cam.inbound)}`)
      : underFire
        ? (pl ? "▲ OSTRZAŁ NA DRONA · WZNOSZENIE" : "▲ UNDER FIRE · CLIMBING TO STANDOFF")
        : (pl ? "▲ GRANICA RYZYKA · WZNOSZENIE" : "▲ RISK CEILING · CLIMBING");
    const aCol = underFire ? warm : amber;
    const aw = c.measureText(alertTxt).width + 18;
    const ay = w < 620 ? h - 104 : alertY;
    c.fillStyle = underFire ? "rgba(42, 12, 10, 0.84)" : "rgba(32, 22, 8, 0.8)";
    c.fillRect(cx - aw * 0.5, ay, aw, 17);
    c.strokeStyle = aCol + "aa";
    c.strokeRect(cx - aw * 0.5, ay, aw, 17);
    c.fillStyle = aCol;
    c.fillText(alertTxt, cx, ay + 12);
  }

  // Delicate center gimbal reticle + bank/pitch artificial horizon ticks (physical airframe feel!).
  const bank = cam.bankVisual ?? 0;
  const pShift = (cam.pitchVisual ?? 0) * 18;
  const retR = isDigital ? 26 : isOptical ? 22 : 18;
  c.save();
  c.translate(cx, cy);
  c.strokeStyle = accent;
  c.lineWidth = 1.15;
  c.globalAlpha = isDigital ? 0.55 : isOptical ? 0.42 : 0.28;
  // Open gimbal bracket corners around reticle center (never obscures units underneath).
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    c.beginPath();
    c.moveTo(sx * retR, sy * (retR - 6));
    c.lineTo(sx * retR, sy * retR);
    c.lineTo(sx * (retR - 6), sy * retR);
    c.stroke();
  }
  // Dynamic airframe roll/bank horizon bars on left & right of gimbal center.
  c.save();
  c.rotate(bank);
  c.translate(0, pShift);
  c.globalAlpha = Math.min(0.62, 0.24 + Math.abs(bank) * 1.4 + Math.abs(cam.climbRate ?? 0) * 0.02);
  c.beginPath();
  c.moveTo(-retR - 26, 0);
  c.lineTo(-retR - 10, 0);
  c.lineTo(-retR - 10, 4);
  c.moveTo(retR + 26, 0);
  c.lineTo(retR + 10, 0);
  c.lineTo(retR + 10, 4);
  c.stroke();
  c.restore();

  // Optical -> Digital zoom ladder micro-gauge (offset cleanly to inner-right so center combat stays unobstructed).
  const mag = cam.magnification ?? 1;
  if (mag > 1.08 && w >= 620) {
    const gx = Math.min(w * 0.5 - 128, retR + 115);
    const gh = 54;
    const gy0 = -gh * 0.5;
    c.globalAlpha = 0.78;
    c.fillStyle = "rgba(8, 18, 24, 0.62)";
    c.fillRect(gx - 3, gy0 - 4, 36, gh + 8);
    // Optical zone (bottom 55%) vs Digital zone (top 45%).
    const splitY = gy0 + gh * 0.45;
    c.strokeStyle = "#83f4dc66";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(gx, gy0 + gh);
    c.lineTo(gx, splitY);
    c.stroke();
    c.strokeStyle = "#ffc45988";
    c.beginPath();
    c.moveTo(gx, splitY);
    c.lineTo(gx, gy0);
    c.stroke();
    // 4x optical/digital transition tick
    c.strokeStyle = white;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(gx - 2, splitY);
    c.lineTo(gx + 4, splitY);
    c.stroke();
    // Live caret position along ladder
    const frac = isDigital
      ? 0.55 + 0.45 * (cam.digitalFactor ?? 0)
      : 0.55 * (cam.opticalFactor ?? 0);
    const cyTick = gy0 + gh * (1 - frac);
    c.fillStyle = isDigital ? amber : "#a9eaff";
    c.beginPath();
    c.moveTo(gx + 2, cyTick);
    c.lineTo(gx + 7, cyTick - 3.2);
    c.lineTo(gx + 7, cyTick + 3.2);
    c.closePath();
    c.fill();
    c.font = "bold 8.5px " + font;
    c.textAlign = "left";
    c.fillStyle = isDigital ? amber : "#9cb8c2";
    c.fillText(pl ? "CYF" : "DIG", gx + 9, gy0 + 7);
    c.fillStyle = isOptical ? "#a9eaff" : "#83f4dcbb";
    c.fillText("OPT", gx + 9, gy0 + gh - 1);
  }

  // Directional enemy AA / rifle threat arc pointing toward the squad firing at the drone!
  if (underFire && cam.attacker) {
    const p = convoyPoint(cam.attacker, op.fraction);
    const [ax, ay] = cam.screen(p.x, p.z);
    const ang = Math.atan2(ay - cy, ax - cx);
    const pulse = 0.65 + 0.35 * sin(time * 14);
    c.globalAlpha = pulse;
    c.strokeStyle = warm;
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(0, 0, retR + 22, ang - 0.36, ang + 0.36);
    c.stroke();
    const tx = Math.cos(ang) * (retR + 30);
    const ty = Math.sin(ang) * (retR + 30);
    c.fillStyle = warm;
    c.beginPath();
    c.moveTo(tx, ty);
    c.lineTo(Math.cos(ang - 0.16) * (retR + 22), Math.sin(ang - 0.16) * (retR + 22));
    c.lineTo(Math.cos(ang + 0.16) * (retR + 22), Math.sin(ang + 0.16) * (retR + 22));
    c.closePath();
    c.fill();
  }
  c.restore();

  c.restore();
}

export function telemetry(c, state, groups, chimneys, time, lang = "en", activeCam = null) {
  const { op } = state;
  const cam = activeCam ?? state.drone;
  const w = cam.width,
    h = cam.height;
  c.clearRect(0, 0, w, h);
  paintFog(c, cam);
  if (state.cleanHud) return;
  c.save();
  if (!cam.persp) {
    atmosphere(c, groups, op, cam, chimneys, time);
    if (overview(cam)) tactical(c, state, groups, time, lang);
    else {
      sections(c, op, cam, groups);
      droneGimbalOverlay(c, state, cam, time, lang);
    }
    coachPins(c, state, groups, time, lang);
  } else {
    opticOverlay(c, state, cam, time, lang);
  }
  drawLaserAndEw(c, state, cam, time, lang);
  if (!cam.persp && op.combined && cam.span > 107) {
    const t = op.time + op.fraction,
      field = op.combined;
    c.save();
    c.font = "bold 12px monospace";
    if ((cam.span < 1500 || op.selected === "G5") && cam.sight?.sees(crossing)) {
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
    if (op.stage && overview(cam)) drawAirPicture(c, op, cam, t, lang);
    if (field.jammer?.until > t) {
      const p = field.jammer;
      c.strokeStyle = cold;
      c.setLineDash([6, 5]);
      c.lineWidth = 1.5;
      ring(c, cam, p, op.stage ? jamRange : 135);
      c.stroke();
      c.setLineDash([]);
      const [x, y] = cam.screen(p.x, p.z);
      label(c, x, y - 36, (lang === "pl" ? "WRE " : "EW ") + clock(p.until - t), cold);
    }
    c.restore();
  }
  for (const kind of missions(op)) if (op[kind]) reticle(c, state, op[kind], kind, cam);
  for (const job of op.storm?.strikes ?? []) {
    if (job.kind === "mortar" && !job.red) continue;
    if (!cam.persp && !overview(cam) && cam.span < 110) continue;
    const [x, y] = cam.screen(job.x, job.z);
    if (x < -40 || y < -40 || x > w + 40 || y > h + 40) continue;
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
    if (cam.persp || p.destroyed != null || (cam.span < 120 && !overview(cam))) continue;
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
  if (op.incoming) reticle(c, state, op.incoming, op.incoming.kind, cam);
  if (!cam.persp) damageMarks(c, cam, op, groups);
  if (state.mode === "aim") reticle(c, state, null, state.weapon, cam);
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

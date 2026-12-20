import { feedPins, sectorDroneStatus } from "./observers.js";
import { keys, sectors, cellAt, cols, rows, cellWidth, cellHeight, hq, west, routeOf, perimeter } from "./routes.js";
import { patrolRadius } from "./support.js";
import { liftAt } from "./assault.js";
import { intel, reportLifetime } from "./intelligence.js";
import { destination, clock } from "./operation.js";
const ink = "#112a35",
  mint = "#87ffe4",
  red = "#ff9175",
  gold = "#ffd071";
const { PI, atan2 } = Math;
export const overview = (cam) => cam.span >= 650;
function path(c, points) {
  c.beginPath();
  for (const p of points) c.lineTo(...p);
}
// Put the arrowhead in front of the destination badge.
function shorten(points, padding) {
  const path = points.slice();
  while (padding > 0 && path.length > 1) {
    const [x, y] = path.pop(),
      [a, b] = path.at(-1),
      d = Math.hypot(x - a, y - b);
    if (d > padding) {
      path.push([x + ((a - x) * padding) / d, y + ((b - y) * padding) / d]);
      break;
    }
    padding -= d;
  }
  return path;
}
function route(c, points, color, weight, time) {
  if (points.length < 2) return;
  c.save();
  c.lineCap = c.lineJoin = "round";
  path(c, points);
  c.strokeStyle = "#11262fba";
  c.lineWidth = weight + 2;
  c.stroke();
  c.strokeStyle = color;
  c.lineWidth = weight;
  c.setLineDash([6, 4]);
  c.lineDashOffset = -time * 13;
  c.stroke();
  c.setLineDash([]);
  const [x, y] = points.at(-1),
    [a, b] = points.at(-2);
  c.translate(x, y);
  c.rotate(atan2(y - b, x - a));
  path(c, [
    [3, 0],
    [-10, -6],
    [-7, 0],
    [-10, 6],
  ]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();
}
function token(c, x, y, side, stance, count, active, small) {
  c.save();
  c.translate(x, y);
  const color = side === "blue" ? mint : red;
  if (small) c.scale(0.77, 0.77);
  c.fillStyle = ink;
  c.strokeStyle = color;
  c.lineWidth = 1.5;
  if (side === "red")
    path(c, [
      [0, -11],
      [13, 0],
      [0, 11],
      [-13, 0],
    ]);
  else if (stance === "hold")
    path(c, [
      [-11, -10],
      [11, -10],
      [11, 2],
      [8, 7],
      [0, 12],
      [-8, 7],
      [-11, 2],
    ]);
  else
    path(c, [
      [-13, -9],
      [12, -9],
      [12, 9],
      [-13, 9],
      [-9, 0],
    ]);
  c.closePath();
  c.fill();
  if (!active) c.setLineDash([3, 3]);
  c.stroke();
  c.setLineDash([]);
  c.font = "bold 11px ui-monospace,Menlo,monospace";
  c.textAlign = "center";
  c.fillStyle = color;
  c.fillText(count, 0, 3);
  c.restore();
}
function flag(c, p, color, caption) {
  c.save();
  c.translate(...p);
  c.beginPath();
  c.arc(0, 0, 12, 0, PI * 2);
  c.fillStyle = ink;
  c.fill();
  c.strokeStyle = color;
  c.lineWidth = 1.5;
  c.stroke();
  c.fillStyle = color;
  c.fillRect(-3, -6, 1.8, 13);
  c.fillRect(-3, -6, 9, 6);
  if (caption) {
    c.font = "bold 10px ui-monospace,Menlo,monospace";
    c.textAlign = "center";
    const w = c.measureText(caption).width + 10;
    c.fillStyle = "#0b1d26e8";
    c.fillRect(-w / 2, 15, w, 15);
    c.strokeStyle = color;
    c.lineWidth = 1;
    c.strokeRect(-w / 2, 15, w, 15);
    c.fillStyle = color;
    c.fillText(caption, 0, 26);
  }
  c.restore();
}
function zoneBadge(c, x, y, txt, color, cam) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  c.save();
  c.font = "bold 10px ui-monospace,Menlo,monospace";
  c.textAlign = "center";
  const w = c.measureText(txt).width + 12;
  const px = Math.max(w / 2 + 8, Math.min(cam.width - w / 2 - 8, x));
  const py = Math.max(58, Math.min(cam.height - 92, y));
  c.fillStyle = "#0c202ae6";
  c.fillRect(px - w / 2, py - 9, w, 17);
  c.strokeStyle = color;
  c.lineWidth = 1.2;
  c.strokeRect(px - w / 2, py - 9, w, 17);
  c.fillStyle = color;
  c.fillText(txt, px, py + 3);
  c.restore();
}
function projectedGrid(cam) {
  return Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: cols + 1 }, (_, i) => cam.screen(i * cellWidth, j * cellHeight)),
  );
}
function paint(c, state, cam, lang) {
  const { op, directions, hover, mode } = state;
  const corners = projectedGrid(cam);
  const hovered = cellAt(hover ?? []);
  const compact = (cellHeight * cam.height) / cam.span < 55;
  for (const k of keys) {
    const { row: j, col: i, front, center } = sectors[k];
    const order = op.orders[k],
      known = order.owner === "blue" || intel(cam, k).current || op.blue.some((g) => g.to === k && g.members && g.strength && !g.back);
    const owner = known ? order.owner : null,
      control = known ? order.control : 0;
    const selected = k === op.selected && mode !== "aim",
      over = hovered === k && mode === "normal";
    path(c, [corners[j][i], corners[j][i + 1], corners[j + 1][i + 1], corners[j + 1][i]]);
    c.closePath();
    c.fillStyle = owner === "red" ? "#f1573e4f" : owner === "blue" ? "#058b7951" : front ? "#ffffff05" : "#19364820";
    c.fill();
    if (selected || over) {
      c.fillStyle = directions && selected ? "#ffcd6140" : "#94fff53a";
      c.fill();
    }
    c.lineWidth = 1;
    c.strokeStyle = front ? "#19344344" : "#22394623";
    c.stroke();
    if (selected || over || owner) {
      c.strokeStyle = selected || over ? "#153038df" : owner === "red" ? "#822f22aa" : "#006857a8";
      c.lineWidth = selected || over ? 3 : 1.55;
      c.stroke();
      if (selected || over) {
        c.strokeStyle = selected && directions ? gold : mint;
        c.lineWidth = 1.6;
        c.stroke();
      }
    }
    if ((over || selected) && !compact) {
      const [x, y] = corners[j][i];
      const [a, b] = cam.screen(...center);
      c.fillStyle = ink;
      c.font = "bold 11px ui-monospace,monospace";
      c.textAlign = "center";
      const x0 = x + (a - x) * 0.36,
        y0 = y + (b - y) * 0.34;
      c.fillRect(x0 - 10, y0 - 7, 20, 14);
      c.fillStyle = "#f1ffff";
      c.fillText(k, x0, y0 + 4);
    }
    if (control && !owner && !intel(cam, k).current) {
      const [a, b] = cam.screen(...center);
      c.fillStyle = ink;
      c.fillRect(a - 13, b + 13, 26, 3);
      c.fillStyle = control > 0 ? mint : red;
      c.fillRect(a - 13, b + 13, (26 * Math.abs(control)) / 40, 3);
    }
  }
  if (op.combined) {
    // Highlight the drone surveillance reach (or blind status) of the focused sector on the command map.
    const focusKey = hovered || op.selected;
    if (focusKey && sectors[focusKey]) {
      const fStatus = sectorDroneStatus(cam, op, focusKey);
      const [fx, fz] = sectors[focusKey].at;
      if (fStatus.state === "live" || fStatus.state === "climbing" || fStatus.state === "underFire") {
        c.save();
        path(
          c,
          Array.from({ length: 40 }, (_, n) => {
            const angle = (n * PI) / 20;
            return cam.screen(fx + patrolRadius * Math.cos(angle), fz + patrolRadius * Math.sin(angle));
          }),
        );
        c.closePath();
        c.setLineDash([5, 5]);
        c.lineWidth = 1.4;
        c.strokeStyle = fStatus.state === "underFire" ? "#ff9175aa" : fStatus.state === "climbing" ? "#ffd07199" : "#87ffe488";
        c.stroke();
        c.restore();
      } else if (fStatus.state === "blind" && !compact) {
        const [u, v] = sectors[focusKey].center;
        const [bx, by] = cam.screen(u + 157, v - 148);
        c.save();
        c.translate(bx, by);
        c.fillStyle = "#11232cd8";
        c.strokeStyle = "#8aa5b099";
        c.lineWidth = 1.3;
        c.setLineDash([3, 3]);
        c.beginPath();
        c.arc(0, 0, 10.5, 0, 2 * PI);
        c.fill();
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.moveTo(-4.5, -4.5);
        c.lineTo(4.5, 4.5);
        c.moveTo(4.5, -4.5);
        c.lineTo(-4.5, 4.5);
        c.strokeStyle = "#9bb4be";
        c.lineWidth = 1.5;
        c.stroke();
        c.restore();
      }
    }
  }
  for (const { x, y, wait, state: pinState, selected: pinSel } of feedPins(cam, op)) {
    c.save();
    c.translate(x, y);
    const col = wait || pinState === "offline"
      ? gold
      : pinState === "underFire"
        ? red
        : pinState === "climbing"
          ? gold
          : mint;
    if (pinState === "underFire") {
      const pulse = 13 + 3.2 * Math.sin(time * 8);
      c.strokeStyle = "#ff917599";
      c.lineWidth = 1.6;
      c.beginPath();
      c.arc(0, 0, pulse, 0, 2 * PI);
      c.stroke();
    } else if (pinSel) {
      c.strokeStyle = col + "66";
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(0, 0, 14, 0, 2 * PI);
      c.stroke();
    }
    c.fillStyle = ink;
    c.strokeStyle = col;
    c.lineWidth = pinSel ? 1.9 : 1.5;
    if (wait) c.setLineDash([3, 2.5]);
    c.beginPath();
    c.arc(0, 0, 11, 0, 2 * PI);
    c.fill();
    c.stroke();
    c.setLineDash([]);
    if (wait) {
      c.font = "bold 9.5px ui-monospace,monospace";
      c.textAlign = "center";
      c.fillStyle = gold;
      c.fillText(Math.ceil(wait) + "s", 0, 3.2);
    } else {
      c.beginPath();
      for (const i of [-1, 1]) {
        c.moveTo(-4, i * 4);
        c.lineTo(4, -i * 4);
        for (const j of [-1, 1]) {
          c.moveTo(4 * j + 2, i * 4);
          c.arc(4 * j, i * 4, 2, 0, PI * 2);
        }
      }
      c.stroke();
      // Tiny state indicator pip: live mint dot, climbing chevron, or alert dot.
      if (pinState === "climbing") {
        c.fillStyle = gold;
        c.beginPath();
        c.moveTo(0, -14.5);
        c.lineTo(-3.8, -10.2);
        c.lineTo(3.8, -10.2);
        c.closePath();
        c.fill();
      } else {
        c.fillStyle = pinState === "underFire" ? red : mint;
        c.beginPath();
        c.arc(7.8, -7.8, 2.6, 0, 2 * PI);
        c.fill();
      }
    }
    c.restore();
  }
  // Allow for the narrow margin on a rotated portrait map.
  c.save();
  c.font = "bold 11px ui-monospace,Menlo,monospace";
  c.textAlign = "center";
  function mark(col, row, txt, highlight) {
    const [x, y] = cam.screen(col * cellWidth, row * cellHeight);
    if (x < 0 || x > cam.width || y < 0 || y > cam.height) return;
    const u = Math.max(9, Math.min(cam.width - 9, x));
    const v = Math.max(9, Math.min(cam.height - 9, y));
    c.fillStyle = "#132831d6";
    c.fillRect(u - 8, v - 8, 16, 15);
    c.fillStyle = highlight ? mint : "#e5eff0";
    c.fillText(txt, u, v + 3);
  }
  for (let i = 0; i < cols; i++) mark(i + 0.5, -0.17, String.fromCharCode(65 + i), i >= 3 && i <= 6);
  for (let j = 0; j < rows; j++) mark(-0.16, j + 0.5, j + 1, false);
  c.restore();
  if (directions) {
    c.save();
    for (const key of keys) {
      if (op.orders[key].owner !== "red" || !intel(cam, key).current) continue;
      const [x, z] = sectors[key].at;
      path(
        c,
        Array.from({ length: 36 }, (_, n) => {
          const angle = (n * PI) / 18;
          return cam.screen(x + perimeter * Math.cos(angle), z + perimeter * Math.sin(angle));
        }),
      );
      c.closePath();
      c.fillStyle = "#ec542538";
      c.fill();
      c.strokeStyle = "#86250f";
      c.setLineDash([4, 3]);
      c.lineWidth = 1.5;
      c.stroke();
    }
    c.restore();
  }
  for (const i of [3, 7, 9]) {
    path(
      c,
      corners.map((r) => r[i]),
    );
    c.strokeStyle = "#754317c9";
    c.lineWidth = 2.5;
    c.stroke();
    c.strokeStyle = i === 7 ? mint : gold;
    c.lineWidth = 1.6;
    c.setLineDash([7, 5]);
    c.stroke();
    c.setLineDash([]);
  }
  // Label the two scoring zones directly on the staff map (both landscape & rotated portrait!).
  if (cam.width >= 320) {
    const pl = lang === "pl";
    if (cam.portrait) {
      const [gx, gy] = cam.screen(5.0 * cellWidth, 1.35 * cellHeight);
      const [ix, iy] = cam.screen(8.0 * cellWidth, 1.35 * cellHeight);
      zoneBadge(c, gx, gy, pl ? "GŁĄB D–G (3)" : "DEEP D–G (3)", mint, cam);
      zoneBadge(c, ix, iy, pl ? "FRONT D–I (5)" : "FRONT D–I (5)", gold, cam);
    } else {
      const [gx, gy] = cam.screen(5.0 * cellWidth, 0.34 * cellHeight);
      const [ix, iy] = cam.screen(8.0 * cellWidth, 0.34 * cellHeight);
      zoneBadge(c, gx, gy, pl ? "GŁĄB D–G (cel: 3)" : "DEEP D–G (need 3)", mint, cam);
      zoneBadge(c, ix, iy, pl ? "FRONT D–I (cel: 5)" : "FRONT D–I (need 5)", gold, cam);
    }
  }
}
export function tactical(c, state, groups, time, lang) {
  const { op, drone: cam, directions } = state;
  const project = (p) => cam.screen(...p);
  const small = (cam.height * cellWidth) / cam.span < 56;
  if (state.mode !== "aim") paint(c, state, cam, lang);
  for (const [id, r] of cam.reports ?? []) {
    if (cam.live.has(id)) continue;
    const [x, y] = project([r.x, r.z]);
    c.save();
    c.globalAlpha = 0.88 - (0.55 * (op.time - r.at)) / reportLifetime;
    c.fillStyle = ink;
    c.beginPath();
    c.arc(x, y, 10, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = red;
    c.font = "bold 14px monospace";
    c.textAlign = "center";
    c.fillText("?", x, y + 5);
    c.restore();
  }
  const totals = new Map();
  for (const { g, cars, moving, key, members } of groups) {
    if (!g.to || !g.strength) continue;
    const k = g.side === "blue" ? destination(g) : key;
    if (!k) continue;
    const p = cars[0];
    if ((!g.back || g.transfer) && (g.side === "blue" || g.members)) {
      let t = totals.get(k);
      if (!t) {
        t = { blue: 0, red: 0, here: {} };
        totals.set(k, t);
      }
      if (g.members && !g.back) t[g.side] += members?.size ?? g.strength;
      if (g.members && !g.back) t.here[g.side] = true;
    }
    if (g.side === "blue" && state.mode !== "aim" && (g.transfer || (moving && !g.back))) {
      const road = g.transfer?.route ?? routeOf(g);
      const d = g.transfer?.start ?? g.position;
      const left = road.points.filter((_, i) => road.ends[i] > d);
      if (!left.length) continue;
      const points = [[p.x, p.z], ...left];
      const selected = k === op.selected;
      c.globalAlpha = selected ? 0.98 : 0.56;
      route(c, shorten(points.map(project), small ? 13 : 19), mint, selected ? 3 : 1.6, time);
      c.globalAlpha = 1;
    }
    if (!p || g.wait || p.absent) continue;
    if (g.role === "tank" && op.stage) {
      // The visible car, never a sector centre or a hidden enemy roster.
      c.save();
      c.translate(...cam.screen(p.x, p.z));
      c.rotate(cam.yaw - p.yaw);
      const scale = small ? 0.72 : 1;
      c.scale(scale, scale);
      c.fillStyle = ink;
      c.fillRect(-10, -7, 20, 14);
      c.fillStyle = p.damage?.disabled ? gold : g.side === "blue" ? mint : red;
      c.fillRect(-9, -6, 18, 3);
      c.fillRect(-9, 3, 18, 3);
      c.rotate(-p.bearing);
      c.fillRect(-4, -3, 8, 6);
      c.fillRect(3, -1.2, 12, 2.4);
      c.restore();
      continue;
    }
    if (!moving) continue;
    c.save();
    c.translate(...cam.screen(p.x, p.z));
    c.rotate(cam.yaw - p.yaw);
    path(c, [
      [8, 0],
      [-5, -5],
      [-3, 0],
      [-5, 5],
    ]);
    c.closePath();
    c.fillStyle = g.side === "blue" ? mint : red;
    c.strokeStyle = ink;
    c.lineWidth = 1.8;
    c.fill();
    c.stroke();
    c.restore();
  }
  if (state.mode === "aim") return;
  for (const g of op.blue) {
    if (!g.to || !g.strength || !g.back || !g.boarding) continue;
    let t = totals.get(g.to);
    if (!t) {
      t = { blue: 0, red: 0, here: {} };
      totals.set(g.to, t);
    }
    t.blue = op.status(g.to).present;
    t.here.blue = true;
  }
  for (const [k, t] of totals) {
    const [x, y] = project(sectors[k].center);
    if (t.blue) t.blue = op.status(k).present;
    const activity = op.orders[k].activity;
    if (t.blue && activity?.at === op.time && t.red) {
      const danger = activity.counter,
        pinned = activity.pinned >= Math.max(3, activity.ready * 0.42);
      const attack = op.orders[k].stance === "push";
      c.save();
      c.translate(x, y);
      const zoom = small ? 0.69 : 1;
      c.scale(zoom, zoom);
      c.fillStyle = ink;
      c.fillRect(-21, 13, 42, 4);
      const width = (op.orders[k].control + 40) * 0.5;
      c.fillStyle = mint;
      c.fillRect(-20, 14, width, 2);
      c.fillStyle = red;
      c.fillRect(-20 + width, 14, 40 - width, 2);
      const waiting = attack && liftAt(op, k) > op.time;
      if (attack || danger || pinned || activity.suppressed >= 3) {
        c.rotate(cam.yaw);
        if (danger) c.rotate(PI);
        const offset = -32 - ((time * 9) % 7);
        c.strokeStyle = ink;
        c.lineWidth = 5;
        if (pinned || waiting)
          path(c, [
            [-31, -7],
            [-31, 7],
          ]);
        else
          path(c, [
            [offset, -6],
            [offset - 6, 0],
            [offset, 6],
          ]);
        c.stroke();
        c.lineWidth = 2.6;
        c.strokeStyle = danger ? red : pinned || waiting || !attack ? gold : mint;
        c.stroke();
      }
      c.restore();
    }
    const shift = t.blue && t.red ? (small ? 9 : 13) : 0;
    for (const name of ["blue", "red"])
      if (t[name])
        token(c, x + (name === "blue" ? shift : -shift), y, name, op.orders[k].stance, t[name], t.here[name], small);
  }
  if (!directions) {
    const eta = op.status(op.selected).eta;
    if (eta) {
      const [x, y] = project(sectors[op.selected].center);
      c.fillStyle = ink;
      c.fillRect(x - 19, y + 13, 38, 14);
      c.fillStyle = mint;
      c.textAlign = "center";
      c.font = "bold 11px ui-monospace,Menlo,monospace";
      c.fillText(clock(eta), x, y + 24);
    }
  }
  const pl = lang === "pl";
  flag(c, project(hq), mint, pl ? "TWOJA BAZA" : "YOUR HQ");
  flag(c, project(west), red, pl ? "BAZA WROGA" : "ENEMY HQ");
}

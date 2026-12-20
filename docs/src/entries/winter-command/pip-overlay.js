import { sectors } from "./routes.js";
import { nearbyRoads, worldGeometry } from "./landscape.js";
import { locate } from "./positions.js";

const { sin, cos, atan2, hypot, PI } = Math;

const TRENCH_ENDS = [
  [-115, -10],
  [10, 117],
];

function worldToMini(x, z, tx, tz, span, w, h) {
  const pxPerM = h / span;
  return [w * 0.5 + (x - tx) * pxPerM, h * 0.5 + (z - tz) * pxPerM];
}

function drawFovAndUnit(ctx, px, py, fx, fz, fovRad, coneLenPx, time, opticMode) {
  const fl = hypot(fx, fz) || 1;
  const dx = fx / fl,
    dz = fz / fl;
  // Screen Y increases downwards (+Z world maps to +Y on North-up overhead/minimap).
  const ang = atan2(dz, dx);
  const half = Math.max(0.18, Math.min(1.15, fovRad * 0.5));

  ctx.save();
  // Translucent tactical FOV vision cone
  const grad = ctx.createRadialGradient(px, py, 3, px, py, coneLenPx);
  grad.addColorStop(0, "rgba(116, 245, 220, 0.44)");
  grad.addColorStop(0.65, "rgba(116, 245, 220, 0.16)");
  grad.addColorStop(1, "rgba(116, 245, 220, 0.0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.arc(px, py, coneLenPx, ang - half, ang + half);
  ctx.closePath();
  ctx.fill();

  // Crisp FOV boundary edges
  ctx.strokeStyle = "rgba(148, 255, 234, 0.62)";
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + cos(ang - half) * coneLenPx * 0.92, py + sin(ang - half) * coneLenPx * 0.92);
  ctx.moveTo(px, py);
  ctx.lineTo(px + cos(ang + half) * coneLenPx * 0.92, py + sin(ang + half) * coneLenPx * 0.92);
  ctx.stroke();

  // Dashed center gaze ray
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = "rgba(220, 255, 248, 0.55)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + cos(ang) * coneLenPx, py + sin(ang) * coneLenPx);
  ctx.stroke();
  ctx.setLineDash([]);

  // Pulsing outer locator ring
  const pulse = 0.5 + 0.5 * sin(time * 5.2);
  ctx.strokeStyle = `rgba(131, 244, 220, ${(0.35 + 0.45 * pulse).toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(px, py, 6.5 + 3.5 * pulse, 0, 2 * PI);
  ctx.stroke();

  // High-contrast unit chevron / diamond marker
  ctx.translate(px, py);
  ctx.rotate(ang);
  ctx.fillStyle = opticMode === "fpv" ? "#ffc459" : "#ffffff";
  ctx.strokeStyle = "#06151c";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(6.5, 0);
  ctx.lineTo(-4.2, -4.0);
  ctx.lineTo(-2.2, 0);
  ctx.lineTo(-4.2, 4.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCompassAndScale(ctx, w, h, span, isMap) {
  ctx.save();
  // North badge in top-right
  ctx.fillStyle = "rgba(6, 18, 25, 0.72)";
  ctx.fillRect(w - 26, 6, 20, 18);
  ctx.strokeStyle = "rgba(131, 244, 220, 0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(w - 26, 6, 20, 18);
  ctx.fillStyle = "#9ef5e3";
  ctx.font = "700 10px ui-monospace, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText("N", w - 16, 18.5);

  // Subtle scale bar in bottom-left
  const barMeters = span <= 110 ? 25 : 50;
  const barPx = Math.round((barMeters / span) * h);
  ctx.fillStyle = "rgba(6, 18, 25, 0.65)";
  ctx.fillRect(6, h - 20, barPx + 34, 14);
  ctx.strokeStyle = isMap ? "#83f4dc" : "#e4f6f2";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(10, h - 13);
  ctx.lineTo(10 + barPx, h - 13);
  ctx.stroke();
  ctx.fillStyle = "#d9f6f0";
  ctx.font = "700 9px ui-monospace, Menlo, monospace";
  ctx.textAlign = "left";
  ctx.fillText(`${barMeters}m`, 14 + barPx, h - 10);
  ctx.restore();
}

function drawUnits(ctx, proj, op, groups, tx, tz, maxR, clock, isMap) {
  ctx.save();
  // Live gunfire tracers (last 0.38s)
  for (let i = op.fire.length - 1; i >= 0; i--) {
    const e = op.fire[i];
    const age = clock - e.at;
    if (age < 0 || age > 0.38) continue;
    if (hypot(e.from[0] - tx, e.from[2] - tz) > maxR && hypot(e.to[0] - tx, e.to[2] - tz) > maxR) continue;
    const a = proj(e.from[0], e.from[2], e.from[1]);
    const b = proj(e.to[0], e.to[2], e.to[1]);
    ctx.strokeStyle = `rgba(255, 224, 130, ${(0.88 * (1 - age / 0.38)).toFixed(2)})`;
    ctx.lineWidth = e.mg || e.vehicle ? 1.6 : 1.05;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
  }

  // Troops & vehicles
  for (const { g, cars, members } of groups) {
    const isBlue = g.side === "blue";
    const fill = isBlue ? "#5ff0d6" : "#ff5a4a";
    const stroke = "#06141b";
    for (const car of cars) {
      if (car.absent || car.wreck || hypot(car.x - tx, car.z - tz) > maxR) continue;
      const [sx, sy] = proj(car.x, car.z);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-car.yaw);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.fillRect(-4.5, -2.8, 9, 5.6);
      ctx.strokeRect(-4.5, -2.8, 9, 5.6);
      ctx.restore();
    }
    if (!g.members) continue;
    for (let i = 0; i < g.members.length; i++) {
      if ((members && !members.has(i)) || g.dead.includes(i)) continue;
      const a = locate(g, i, clock);
      if (!a?.ready || hypot(a.x - tx, a.z - tz) > maxR) continue;
      const [sx, sy] = proj(a.x, a.z);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx, sy, isMap ? 2.6 : 2.2, 0, 2 * PI);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Overlay tactical FOV cone, unit locator & contacts directly onto the live 3D overhead Drone PiP.
export function drawOverwatchOverlay(ctx, pipCam, op, groups, field, time) {
  if (!ctx || !pipCam?.meta) return;
  const w = ctx.canvas.width,
    h = ctx.canvas.height;
  const { targetX: tx, targetZ: tz, fwdX, fwdZ, fovRad, range, opticMode } = pipCam.meta;
  const clock = op.time + op.fraction;
  const proj = (x, z, y) => pipCam.screen(x, z, y ?? field.height(x, z));

  drawUnits(ctx, proj, op, groups, tx, tz, range * 1.15, clock, false);

  const [cx, cy] = proj(tx, tz);
  // Project a 30m point ahead so FOV cone length matches the oblique overhead perspective.
  const fl = hypot(fwdX, fwdZ) || 1;
  const [ax, ay] = proj(tx + (fwdX / fl) * Math.min(34, range * 0.38), tz + (fwdZ / fl) * Math.min(34, range * 0.38));
  const coneLen = Math.max(26, Math.min(72, hypot(ax - cx, ay - cy)));
  drawFovAndUnit(ctx, cx, cy, ax - cx, ay - cy, fovRad, coneLen, time, opticMode);
  drawCompassAndScale(ctx, w, h, range, false);
}

// Render a crisp zero-GPU-cost dark tactical 2D minimap centered on the observed soldier/vehicle/OP.
export function drawTacticalMinimap(ctx, pipCam, op, groups, field, time) {
  if (!ctx || !pipCam?.meta) return;
  const w = ctx.canvas.width,
    h = ctx.canvas.height;
  const { targetX: tx, targetZ: tz, fwdX, fwdZ, fovRad, range, opticMode } = pipCam.meta;
  const span = range * 1.35;
  const clock = op.time + op.fraction;
  const proj = (x, z) => worldToMini(x, z, tx, tz, span, w, h);

  // Dark tactical background + coordinate grid
  ctx.fillStyle = "#0a1720";
  ctx.fillRect(0, 0, w, h);

  const pxPerM = h / span;
  const gridStep = 25;
  const x0 = Math.floor((tx - (w * 0.5) / pxPerM) / gridStep) * gridStep;
  const x1 = tx + (w * 0.5) / pxPerM + gridStep;
  const z0 = Math.floor((tz - (h * 0.5) / pxPerM) / gridStep) * gridStep;
  const z1 = tz + (h * 0.5) / pxPerM + gridStep;
  ctx.strokeStyle = "rgba(112, 206, 200, 0.09)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = x0; gx <= x1; gx += gridStep) {
    const sx = proj(gx, tz)[0];
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, h);
  }
  for (let gz = z0; gz <= z1; gz += gridStep) {
    const sy = proj(tx, gz)[1];
    ctx.moveTo(0, sy);
    ctx.lineTo(w, sy);
  }
  ctx.stroke();

  // Range ring around tracked unit (40m)
  ctx.strokeStyle = "rgba(131, 244, 220, 0.16)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.5, 40 * pxPerM, 0, 2 * PI);
  ctx.stroke();
  ctx.setLineDash([]);

  // Nearby roads
  const roads = nearbyRoads(tx, tz);
  ctx.strokeStyle = "rgba(168, 195, 206, 0.28)";
  ctx.lineWidth = Math.max(2.5, 6 * pxPerM);
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < roads.length; i += 4) {
    const [ax, ay] = proj(roads[i], roads[i + 1]);
    const [bx, by] = proj(roads[i] + roads[i + 2], roads[i + 1] + roads[i + 3]);
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
  }
  ctx.stroke();

  // F2 trench lines when within view
  const [tcx, tcz] = sectors.F2.at;
  if (hypot(tx - tcx, tz - tcz) < span * 1.4 + 130) {
    ctx.strokeStyle = "rgba(218, 182, 126, 0.52)";
    ctx.lineWidth = Math.max(2, 3.2 * pxPerM);
    for (const side of [-1, 1]) {
      for (const [a, b] of TRENCH_ENDS) {
        ctx.beginPath();
        for (let t = a; t <= b; t += 4) {
          const x = tcx + side * (21 + 5.25 * sin(t * 0.097 + side) + 2 * sin(t * 0.177));
          const [sx, sy] = proj(x, tcz + t);
          if (t === a) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
    }
  }

  // Nearby village buildings
  const scene = worldGeometry();
  ctx.fillStyle = "rgba(148, 178, 192, 0.34)";
  ctx.strokeStyle = "rgba(205, 232, 240, 0.45)";
  ctx.lineWidth = 1;
  for (const [bx, bz, bw, bd, house] of scene.lots) {
    if (hypot(bx - tx, bz - tz) > span * 1.15) continue;
    const [sx, sy] = proj(bx, bz);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-house.yaw);
    ctx.fillRect(-bw * 0.5 * pxPerM, -bd * 0.5 * pxPerM, bw * pxPerM, bd * pxPerM);
    ctx.strokeRect(-bw * 0.5 * pxPerM, -bd * 0.5 * pxPerM, bw * pxPerM, bd * pxPerM);
    ctx.restore();
  }

  // Shell craters
  ctx.fillStyle = "rgba(95, 76, 62, 0.55)";
  for (const imp of op.impacts) {
    for (const p of imp.points) {
      if (hypot(p.x - tx, p.z - tz) > span * 1.1) continue;
      const [sx, sy] = proj(p.x, p.z);
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(2, 3.5 * pxPerM), 0, 2 * PI);
      ctx.fill();
    }
  }

  // Troops, vehicles & live fire
  drawUnits(ctx, proj, op, groups, tx, tz, span * 1.1, clock, true);

  // Tracked soldier/vehicle/OP marker + FOV cone
  drawFovAndUnit(ctx, w * 0.5, h * 0.5, fwdX, fwdZ, fovRad, 48, time, opticMode);
  drawCompassAndScale(ctx, w, h, span, true);
}

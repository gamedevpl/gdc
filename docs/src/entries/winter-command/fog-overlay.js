// Strategic shading indicates the reach of observation, not guaranteed LOS.
// Exact sightings are tested against smoke and the same cover as gunfire.
const masks = new WeakMap();

function maskFor(cam) {
  let mask = masks.get(cam);
  if (!mask) {
    const sheet = document.createElement("canvas");
    const stamp = document.createElement("canvas");
    stamp.width = stamp.height = 96;
    const brush = stamp.getContext("2d");
    const edge = brush.createRadialGradient(48, 48, 0, 48, 48, 48);
    edge.addColorStop(0, "#000");
    edge.addColorStop(0.58, "#000e");
    edge.addColorStop(1, "#0000");
    brush.fillStyle = edge;
    brush.fillRect(0, 0, 96, 96);
    mask = { sheet, stamp, draw: sheet.getContext("2d") };
    masks.set(cam, mask);
  }
  return mask;
}

export function paintFog(ctx, cam) {
  const net = cam.sight;
  if (!net || cam.persp) return;
  const mask = maskFor(cam);
  const { sheet, stamp, draw } = mask;
  const w = Math.ceil(cam.width / 3), h = Math.ceil(cam.height / 3);
  const key =
    w +
    "|" +
    h +
    "|" +
    Math.round(cam.x * 2) +
    "|" +
    Math.round(cam.z * 2) +
    "|" +
    Math.round(cam.yaw * 200) +
    "|" +
    Math.round(cam.pitch * 200) +
    "|" +
    Math.round(cam.span * 2);
  if (mask.net !== net || mask.key !== key) {
    mask.net = net;
    mask.key = key;
    if (sheet.width !== w || sheet.height !== h) {
      sheet.width = w;
      sheet.height = h;
    }
    draw.globalCompositeOperation = "source-over";
    draw.fillStyle = "#0e2536";
    draw.fillRect(0, 0, w, h);
    draw.globalCompositeOperation = "destination-out";
    const scale = h / cam.span;
    const cells = new Set();
    const pitch = Math.sin(cam.pitch);
    const basis = cam.view.basis;
    for (const p of net.areas) {
      const [u, v] = cam.screen(p.x, p.z);
      const x = u / 3, y = v / 3, r = scale * p.radius;
      if (x + r < 0 || y + r < 0 || x - r > w || y - r > h) continue;
      if (!p.halfAngle) {
        draw.drawImage(stamp, x - r, y - r * pitch, 2 * r, 2 * r * pitch);
        continue;
      }
      // Merge nearby eyes only when they face the same way. Rotate in
      // ground space before foreshortening the footprint into screen space.
      const angle = Math.atan2(-(basis[3] * p.dx + basis[5] * p.dz) / pitch, basis[0] * p.dx + basis[2] * p.dz);
      const k = Math.round(p.x / 28) + 256 * Math.round(p.z / 28) + 65536 * Math.round(2 * angle);
      if (cells.has(k)) continue;
      cells.add(k);
      draw.save();
      draw.translate(x, y);
      draw.scale(1, pitch);
      draw.rotate(angle);
      const near = 18 * scale;
      draw.beginPath();
      draw.arc(0, 0, near, p.halfAngle, 2 * Math.PI - p.halfAngle);
      draw.arc(0, 0, r, -p.halfAngle, p.halfAngle);
      draw.closePath();
      draw.clip();
      draw.drawImage(stamp, -r, -r, 2 * r, 2 * r);
      draw.restore();
    }
  }
  ctx.save();
  ctx.globalAlpha = cam.span >= 650 ? 0.56 : 0.47;
  ctx.drawImage(sheet, 0, 0, cam.width, cam.height);
  ctx.restore();
}

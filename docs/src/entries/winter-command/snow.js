import { redSoldier } from "./actor-id.js";
import { applyAnisotropy } from "./pbr-atlas.js";

// Cache a small window of actual tracks. Panning back can rebuild it from
// the march history, even if the sector was never previously on screen.
export function snow(gl) {
  const size = 1024,
    metres = 80;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d", { alpha: false });
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  applyAnisotropy(gl, gl.TEXTURE_2D);
  let stamp, x, z, source;
  function refresh(cam, frame) {
    const cx = cam.persp && cam.view?.eye ? cam.view.eye[0] : cam.x;
    const cz = cam.persp && cam.view?.eye ? cam.view.eye[2] : cam.z;
    const u = Math.round(cx / 10) * 10,
      v = Math.round(cz / 10) * 10;
    if (
      stamp !== undefined &&
      ((!cam.persp && cam.span > 85) ||
        (stamp === Math.floor(frame.clock * 6) && source === frame.trails && u === x && v === z))
    )
      return;
    stamp = Math.floor(frame.clock * 6);
    x = u;
    z = v;
    source = frame.trails;
    ctx.resetTransform();
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, size, size);
    ctx.scale(size / metres, size / metres);
    ctx.translate(40 - x, 40 - z);
    if (frame.tracks) {
      const last = new Map();
      for (const [a, b, , at, side, id, index] of frame.tracks) {
        if (side === "red" && frame.sight && !frame.sight.motors.has("red" + id + "-" + index)) continue;
        if (at > frame.clock || Math.abs(x - a) > 76 || Math.abs(z - b) > 76) continue;
        const key = side + id + "/" + index,
          p = last.get(key);
        last.set(key, [a, b, at]);
        if (!p || at - p[2] > 2) continue;
        const d = Math.hypot(a - p[0], b - p[1]);
        if (d > 33 || d < 0.01) continue;
        ctx.save();
        ctx.translate(a, b);
        ctx.rotate(Math.atan2(p[1] - b, p[0] - a));
        ctx.globalAlpha = 0.38 * Math.max(0.2, 1 - (frame.clock - at) / 700);
        ctx.fillStyle = "#aaa";
        for (const s of [-1, 1]) {
          ctx.fillRect(0, s * 1.12 - 0.2, d, 0.4);
          for (let i = 0.1; i < d; i += 0.28) ctx.fillRect(i, s * 1.12 - 0.21, 0.095, 0.42);
        }
        ctx.restore();
      }
    }
    // Snow keeps a shallow scrape in the direction of the incoming shot.
    for (const mark of frame.scuffs) {
      if (Math.abs(x - mark.x) > 41 || Math.abs(z - mark.z) > 41 || mark.at > frame.clock) continue;
      if (frame.sight && !frame.sight.sees(mark, 0.18)) continue;
      ctx.save();
      ctx.translate(mark.x, mark.z);
      ctx.rotate(mark.dir);
      ctx.fillStyle = "#777";
      ctx.beginPath();
      ctx.ellipse(0.08, 0, mark.mg ? 0.33 : 0.21, 0.098, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillRect(-0.055, -0.065, 0.16, 0.13);
      ctx.restore();
    }
    ctx.fillStyle = "#fff";
    for (let i = source.length - 1; i >= 0; i--) {
      const [a, b, dir, foot, at, id] = source[i],
        age = frame.clock - at;
      if (age > 201) break;
      if (redSoldier(id) && frame.sight && !frame.sight.people.has(id)) continue;
      if (age < 0 || Math.abs(x - a) > 42 || Math.abs(z - b) > 42) continue;
      ctx.save();
      ctx.translate(a, b);
      ctx.rotate(-dir);
      ctx.globalAlpha = 0.89 * (1 - age / 201);
      if (foot === 2) {
        ctx.globalAlpha *= 0.47;
        ctx.fillRect(-0.44, -0.21, 0.55, 0.42);
        ctx.fillRect(0.08, -0.13, 0.14, 0.27);
        ctx.restore();
        continue;
      }
      ctx.fillRect(-0.035, -0.068, 0.183, 0.136);
      ctx.fillRect(-0.157, -0.059, 0.094, 0.118);
      ctx.restore();
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  return {
    bind(cam, p, frame) {
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      refresh(cam, frame);
      gl.uniform1i(p.uBoots, 4);
      gl.uniform2f(p.uOrigin, x, z);
    },
    dispose() {
      gl.deleteTexture(texture);
      canvas.width = canvas.height = 1;
    },
  };
}

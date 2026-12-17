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
  let stamp, x, z, source;
  function refresh(cam, frame) {
    const u = Math.round(cam.x / 10) * 10,
      v = Math.round(cam.z / 10) * 10;
    if (
      stamp !== undefined &&
      (cam.span > 85 || (stamp === Math.floor(frame.clock * 6) && source === frame.trails && u === x && v === z))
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
    ctx.fillStyle = "#fff";
    for (let i = source.length - 1; i >= 0; i--) {
      const [a, b, dir, foot, at] = source[i],
        age = frame.clock - at;
      if (age > 201) break;
      if (age < 0 || Math.abs(x - a) > 42 || Math.abs(z - b) > 42) continue;
      ctx.save();
      ctx.translate(a, b);
      ctx.rotate(-dir);
      ctx.globalAlpha = 0.89 * (1 - age / 201);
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

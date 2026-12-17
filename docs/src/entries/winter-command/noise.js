import { makeTex2D, mulberry32, lerp } from "./gl-utils.js";

export function noiseMap(gl) {
  // Tileable fBm, fine grain and a directional derivative for billow lighting.
  const size = 256,
    rng = mulberry32(153),
    data = new Uint8Array(size * size * 4);
  const grid = Float32Array.from({ length: size * size }, rng);
  const at = (x, y, n) => grid[(x & (n - 1)) + size * (y & (n - 1))];
  const fade = (t) => t * t * (3 - 2 * t);
  for (let i = 0; i < grid.length; i++) {
    let v = 0;
    for (let n = 8, amp = 0.48; n <= 256; n *= 2, amp *= 0.61) {
      const x = ((i % size) * n) / size,
        y = ((i >> 8) * n) / size,
        a = x | 0,
        b = y | 0,
        f = fade(x - a);
      v +=
        amp *
        (lerp(lerp(at(a, b, n), at(a + 1, b, n), f), lerp(at(a, b + 1, n), at(a + 1, b + 1, n), f), fade(y - b)) - 0.5);
    }
    data[4 * i] = Math.min(255, Math.max(0, 128 + v * 310));
    data[4 * i + 1] = grid[i] * 255;
    data[4 * i + 3] = 255;
  }
  for (let i = 0; i < grid.length; i++) {
    const j = ((i + 256) & 0xff00) | ((i - 1) & 255);
    data[4 * i + 2] = Math.min(255, Math.max(0, 127 + 4 * (data[4 * i] - data[4 * j])));
  }
  const tex = makeTex2D(gl, size, size, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR, data, gl.REPEAT);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return tex;
}

// Tileable 3D density, plus its slope toward the sun. The view can orbit
// without the billows turning with the camera. Bake the octaves only once.
export function turbulence(gl) {
  const n = 64,
    count = n * n * n,
    rng = mulberry32(141);
  const density = new Float32Array(count);
  const data = new Uint8Array(count * 2),
    fade = (t) => t * t * (3 - 2 * t);
  for (let m = 4, amp = 0.62; m <= n; m *= 2, amp *= 0.58) {
    const mask = m - 1,
      values = Float32Array.from({ length: m ** 3 }, rng);
    const at = (x, y, z) => values[(x & mask) + m * ((y & mask) + m * (z & mask))];
    for (let i = 0; i < count; i++) {
      const a = ((i & 63) * m) / n,
        b = (((i >> 6) & 63) * m) / n,
        c = ((i >> 12) * m) / n;
      const x = a | 0,
        y = b | 0,
        z = c | 0,
        u = fade(a - x),
        v = fade(b - y),
        w = fade(c - z);
      const slice = (k) =>
        lerp(lerp(at(x, y, k), at(x + 1, y, k), u), lerp(at(x, y + 1, k), at(x + 1, y + 1, k), u), v);
      density[i] += amp * (lerp(slice(z), slice(z + 1), w) - 0.5);
    }
  }
  for (let i = 0; i < count; i++) {
    const up = ((i - 2) & 63) | ((i + 64) & 4032) | ((i - 4096) & 258048);
    data[2 * i] = Math.max(0, Math.min(255, 128 + density[i] * 299));
    data[2 * i + 1] = Math.max(0, Math.min(255, 128 + (density[i] - density[up]) * 524));
  }
  const tex = gl.createTexture(),
    target = gl.TEXTURE_3D;
  gl.bindTexture(target, tex);
  gl.texImage3D(target, 0, gl.RG8, n, n, n, 0, gl.RG, gl.UNSIGNED_BYTE, data);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindTexture(target, null);
  return tex;
}

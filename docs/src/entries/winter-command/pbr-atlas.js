// Deterministic tileable 6-layer PBR texture array (256x256 per layer) baked at startup.
// Produces paired WebGL2 TEXTURE_2D_ARRAY textures:
//   albedo: RGBA8 (detail albedo tint multiplier + micro-AO in alpha)
//   nhr:    RGBA8 (tangent-space normal X, Y, normalized height, PBR roughness)
// Layers:
//   0: Woven burlap jute (trench sandbags)
//   1: Deep furrowed pine bark & split timber (trunks, utility poles, trench logs)
//   2: Rolled military armour steel (weld beads, brushed grain, micro-chips)
//   3: Village timber clapboard, masonry & corrugated metal
//   4: Ripstop tactical combat fabric weave (soldiers)
//   5: Crisp winter snow sastrugi, ice glaze & frozen earth clods (terrain POM)

const { sin, cos, floor, max, min, abs, hypot, PI } = Math;
const TAU = 2 * PI;

function hash2(ix, iy, p, seed) {
  const x = ((ix % p) + p) % p;
  const y = ((iy % p) + p) % p;
  let n = Math.imul(x + 37, 374761393) + Math.imul(y + 17, 668265263) + Math.imul(seed + 11, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(u, v, freq, seed) {
  const x = u * freq,
    y = v * freq;
  const ix = floor(x),
    iy = floor(y);
  const fx = x - ix,
    fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx),
    sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, freq, seed);
  const b = hash2(ix + 1, iy, freq, seed);
  const c = hash2(ix, iy + 1, freq, seed);
  const d = hash2(ix + 1, iy + 1, freq, seed);
  return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
}

function fbmTile(u, v, baseFreq, octaves, seed) {
  let sum = 0,
    amp = 0.5,
    norm = 0,
    f = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += amp * tileNoise(u, v, f, seed + o * 31);
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function bakeLayer(size, layerId) {
  const n = size * size;
  const heights = new Float32Array(n);
  const alb = new Uint8Array(n * 4);
  const nhr = new Uint8Array(n * 4);
  const roughArr = new Float32Array(n);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      let h = 0.5,
        r = 0.85,
        cR = 1,
        cG = 1,
        cB = 1,
        ao = 1;

      if (layerId === 0) {
        // Layer 0: Coarse woven burlap jute (interlaced warp & weft threads + fuzz + seam fold)
        const wf = 24;
        const gx = u * wf,
          gy = v * wf;
        const ix = floor(gx),
          iy = floor(gy);
        const fx = gx - ix,
          fy = gy - iy;
        const over = (ix + iy) & 1;
        const warp = sin(fx * PI) ** 1.35 * (over ? 0.92 : 0.42 + 0.3 * sin(fy * PI));
        const weft = sin(fy * PI) ** 1.35 * (!over ? 0.92 : 0.42 + 0.3 * sin(fx * PI));
        const thread = max(warp, weft);
        const fuzz = fbmTile(u, v, 16, 3, 101);
        const fold = fbmTile(u, v, 4, 2, 137);
        const stain = fbmTile(u, v, 8, 2, 173);
        h = clamp01(0.14 + 0.56 * thread + 0.18 * (fold - 0.5) + 0.14 * (fuzz - 0.5));
        ao = clamp01(0.58 + 0.42 * thread * (0.78 + 0.22 * fold));
        const shade = (0.78 + 0.34 * thread) * (0.86 + 0.24 * stain);
        cR = shade * 1.03;
        cG = shade * 0.99;
        cB = shade * 0.91;
        r = clamp01(0.84 + 0.14 * (1 - thread) + 0.06 * (fuzz - 0.5));
      } else if (layerId === 1) {
        // Layer 1: Deep furrowed pine bark & weathered split timber
        const warp = 0.045 * sin(v * TAU * 3) + 0.025 * (fbmTile(u, v, 8, 2, 211) - 0.5);
        const uW = (u + warp + 1) % 1;
        const coarse = fbmTile(uW, v, 8, 2, 223);
        const fissure = abs(sin(uW * TAU * 10 + 1.9 * coarse));
        const plate = clamp01((fissure - 0.14) / 0.65);
        const splinter = tileNoise(uW, v, 32, 241) * 0.65 + tileNoise(uW, v, 64, 257) * 0.35;
        const crossCrack = abs(sin(v * TAU * 7 + 2.4 * coarse));
        const crack = crossCrack < 0.07 ? 0.45 : 1;
        h = clamp01((0.12 + 0.68 * plate * crack) * (0.78 + 0.34 * splinter));
        ao = clamp01(0.45 + 0.55 * plate * crack);
        const tone = 0.62 + 0.52 * h;
        cR = tone * 1.05;
        cG = tone * 0.98;
        cB = tone * 0.91;
        r = clamp01(0.76 + 0.2 * (1 - plate) + 0.08 * (splinter - 0.5));
      } else if (layerId === 2) {
        // Layer 2: Rolled military armour steel (micro-grain, subtle weld/panel seams, chipped wear)
        const grain = fbmTile(u, v, 16, 3, 307);
        const streak = tileNoise(u, v, 8, 313) * 0.5 + tileNoise(u, v, 32, 331) * 0.5;
        const sx = min(u, 1 - u),
          sy = min(v, 1 - v);
        const seam = min(sx, sy) < 0.018 ? 1 - min(sx, sy) / 0.018 : 0;
        const boltX = abs(((u * 4 + 0.5) % 1) - 0.5),
          boltY = abs(((v * 4 + 0.5) % 1) - 0.5);
        const bolt = hypot(boltX, boltY) < 0.055 && min(sx, sy) < 0.09 ? 1 : 0;
        const scratch = fbmTile(u * 1, (v * 2) % 1, 24, 2, 353);
        h = clamp01(0.54 + 0.14 * (grain - 0.5) - 0.32 * seam + 0.24 * bolt + 0.08 * (scratch - 0.5));
        ao = clamp01(0.92 - 0.42 * seam + 0.06 * bolt);
        const vShade = 0.86 + 0.24 * grain - 0.14 * seam + 0.1 * bolt;
        cR = vShade;
        cG = vShade;
        cB = vShade * 0.98;
        r = clamp01(0.34 + 0.32 * streak - 0.14 * bolt + 0.16 * seam);
      } else if (layerId === 3) {
        // Layer 3: Village clapboard wood siding (horizontal lapped planks, wood fibers & nail heads)
        const planks = 10;
        const py = v * planks;
        const row = floor(py);
        const fy = py - row;
        const bevel = fy < 0.09 ? fy / 0.09 : 1;
        const rowOff = hash2(row, 3, 64, 401);
        const wood = fbmTile((u + rowOff) % 1, v, 16, 3, 419 + row * 7);
        const fiber = tileNoise(u, v, 64, 431);
        const jointX = abs((((u + rowOff) % 1) - 0.5));
        const joint = jointX < 0.008 ? 0.35 : 1;
        const slope = 0.22 + 0.62 * fy;
        h = clamp01((slope * bevel * joint) * (0.86 + 0.22 * wood) + 0.05 * (fiber - 0.5));
        ao = clamp01(0.55 + 0.45 * bevel * joint);
        const rowTone = 0.86 + 0.26 * hash2(row, 11, 64, 443);
        const shade = rowTone * (0.8 + 0.26 * wood) * (0.76 + 0.24 * bevel);
        cR = shade * 1.03;
        cG = shade;
        cB = shade * 0.95;
        r = clamp01(0.74 + 0.18 * (1 - wood) + 0.08 * (1 - bevel));
      } else if (layerId === 4) {
        // Layer 4: Ripstop tactical combat uniform weave (micro-grid + soft cloth folds)
        const ripX = abs(((u * 32) % 1) - 0.5) < 0.12 ? 1 : 0;
        const ripY = abs(((v * 32) % 1) - 0.5) < 0.12 ? 1 : 0;
        const grid = max(ripX, ripY);
        const fold = fbmTile(u, v, 6, 3, 509);
        const weave = fbmTile(u, v, 32, 2, 521);
        h = clamp01(0.38 + 0.32 * fold + 0.14 * grid + 0.12 * (weave - 0.5));
        ao = clamp01(0.72 + 0.28 * fold);
        const shade = (0.86 + 0.22 * fold) * (0.94 + 0.09 * grid);
        cR = shade;
        cG = shade;
        cB = shade;
        r = clamp01(0.8 + 0.14 * (1 - grid) + 0.06 * (weave - 0.5));
      } else {
        // Layer 5: Seamless organic wind-blown winter snow powder & soft sastrugi (zero stripe artifacts).
        const warpU = (u + 0.08 * (fbmTile(u, v, 4, 2, 607) - 0.5) + 1) % 1;
        const warpV = (v + 0.11 * (fbmTile(u, v, 4, 2, 613) - 0.5) + 1) % 1;
        const dune = fbmTile(warpU, warpV, 4, 3, 601);
        const ripple = 0.5 + 0.5 * sin(warpV * TAU * 3 + 3.4 * dune + 1.1 * sin(warpU * TAU * 2));
        const clod = fbmTile(u, v, 16, 3, 619);
        const spark = tileNoise(u, v, 64, 641);
        h = clamp01(0.24 + 0.44 * dune + 0.14 * ripple + 0.18 * clod);
        ao = clamp01(0.84 + 0.16 * h);
        const shade = 0.94 + 0.11 * h + 0.03 * (spark - 0.5);
        cR = shade;
        cG = shade;
        cB = shade;
        r = clamp01(0.46 + 0.38 * (1 - ripple * 0.45) + 0.12 * (clod - 0.5));
      }

      heights[idx] = h;
      roughArr[idx] = r;
      alb[idx * 4] = clamp01(cR * 0.86) * 255;
      alb[idx * 4 + 1] = clamp01(cG * 0.86) * 255;
      alb[idx * 4 + 2] = clamp01(cB * 0.86) * 255;
      alb[idx * 4 + 3] = clamp01(ao) * 255;
    }
  }

  // Derive crisp toroidal tangent-space Sobel normals from the heightfield.
  const strength = [3.6, 5.2, 2.6, 3.8, 2.2, 2.8][layerId] ?? 3.0;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size,
      yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size,
        xp = (x + 1) % size;
      const tl = heights[ym * size + xm],
        tc = heights[ym * size + x],
        tr = heights[ym * size + xp];
      const ml = heights[y * size + xm],
        mr = heights[y * size + xp];
      const bl = heights[yp * size + xm],
        bc = heights[yp * size + x],
        br = heights[yp * size + xp];
      const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
      const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
      const inv = 1 / hypot(dx, dy, 1);
      const nx = -dx * inv,
        ny = -dy * inv;
      const idx = y * size + x;
      nhr[idx * 4] = clamp01(nx * 0.5 + 0.5) * 255;
      nhr[idx * 4 + 1] = clamp01(ny * 0.5 + 0.5) * 255;
      nhr[idx * 4 + 2] = clamp01(heights[idx]) * 255;
      nhr[idx * 4 + 3] = clamp01(roughArr[idx]) * 255;
    }
  }
  return { alb, nhr };
}

export function applyAnisotropy(gl, target = gl.TEXTURE_2D) {
  const ext =
    gl.getExtension("EXT_texture_filter_anisotropic") ||
    gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
  if (!ext) return;
  const maxAniso = Math.min(16, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1);
  if (maxAniso > 1) gl.texParameterf(target, ext.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
}

export function createPbrAtlas(gl, size = 256) {
  const layers = 6;
  const albedo = gl.createTexture();
  const nhr = gl.createTexture();
  const allAlb = new Uint8Array(size * size * 4 * layers);
  const allNhr = new Uint8Array(size * size * 4 * layers);
  for (let l = 0; l < layers; l++) {
    const { alb, nhr: nBuf } = bakeLayer(size, l);
    allAlb.set(alb, l * size * size * 4);
    allNhr.set(nBuf, l * size * size * 4);
  }
  for (const [tex, data] of [
    [albedo, allAlb],
    [nhr, allNhr],
  ]) {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, size, size, layers, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    applyAnisotropy(gl, gl.TEXTURE_2D_ARRAY);
  }
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  return { albedo, nhr, size, layers };
}

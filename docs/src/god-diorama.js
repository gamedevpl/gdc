// Shared handcrafted low-poly diorama geometry & sculpted island builders for GDC God-Game labs (#49-#51).
// Every mesh uses studio-gl's 11-float vertex layout: [x,y,z, nx,ny,nz, r,g,b, rough, part].
// All triangles use strict outward CCW winding for gl.CULL_FACE(gl.BACK).

function pushTri(verts, indices, a, b, c, col, rough = 0.65, part = 0) {
  const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
  const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
  let nx = e1y * e2z - e1z * e2y;
  let ny = e1z * e2x - e1x * e2z;
  let nz = e1x * e2y - e1y * e2x;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len; ny /= len; nz /= len;
  const base = verts.length / 11;
  for (const p of [a, b, c]) {
    verts.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2], rough, part);
  }
  indices.push(base, base + 1, base + 2);
}

function pushQuad(verts, indices, a, b, c, d, col, rough = 0.65, part = 0) {
  pushTri(verts, indices, a, b, c, col, rough, part);
  pushTri(verts, indices, a, c, d, col, rough, part);
}

function pushBoxMesh(verts, indices, x0, x1, y0, y1, z0, z1, col, rough = 0.62, part = 0) {
  // Top (+Y)
  pushQuad(verts, indices, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col, rough, part);
  // Bottom (-Y)
  pushQuad(verts, indices, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col, rough, part);
  // Front (+Z)
  pushQuad(verts, indices, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, rough, part);
  // Back (-Z)
  pushQuad(verts, indices, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, rough, part);
  // Right (+X)
  pushQuad(verts, indices, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, rough, part);
  // Left (-X)
  pushQuad(verts, indices, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, rough, part);
}

function pushFrustum(verts, indices, cx, cy, cz, rBot, rTop, h, segs, col, rough = 0.65, part = 0, twist = 0) {
  const y0 = cy, y1 = cy + h;
  const ring0 = [], ring1 = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = a0 + twist;
    // Notice negative sin so going i -> i+1 goes CCW around +Y when viewed from outside (+Y up)
    ring0.push([cx + Math.cos(a0) * rBot, y0, cz - Math.sin(a0) * rBot]);
    ring1.push([cx + Math.cos(a1) * rTop, y1, cz - Math.sin(a1) * rTop]);
  }
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    if (rTop > 0.002) {
      pushQuad(verts, indices, ring0[i], ring0[j], ring1[j], ring1[i], col, rough, part);
    } else {
      pushTri(verts, indices, ring0[i], ring0[j], [cx, y1, cz], col, rough, part);
    }
  }
  if (rTop > 0.002) {
    for (let i = 1; i < segs - 1; i++) {
      pushTri(verts, indices, ring1[0], ring1[i], ring1[i + 1], col, rough, part);
    }
  }
  if (rBot > 0.002) {
    for (let i = 1; i < segs - 1; i++) {
      pushTri(verts, indices, ring0[0], ring0[i + 1], ring0[i], col, rough, part);
    }
  }
}

function pushEllipsoid(verts, indices, cx, cy, cz, rx, ry, rz, stacks, slices, col, rough = 0.55, part = 0) {
  const ring = (st) => {
    const phi = (st / stacks) * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    const pts = [];
    for (let sl = 0; sl < slices; sl++) {
      const th = (sl / slices) * Math.PI * 2;
      pts.push([cx + Math.cos(th) * sp * rx, cy + cp * ry, cz - Math.sin(th) * sp * rz]);
    }
    return pts;
  };
  const top = [cx, cy + ry, cz];
  const bot = [cx, cy - ry, cz];
  let prev = ring(1);
  for (let sl = 0; sl < slices; sl++) {
    const n = (sl + 1) % slices;
    pushTri(verts, indices, top, prev[sl], prev[n], col, rough, part);
  }
  for (let st = 2; st < stacks; st++) {
    const cur = ring(st);
    for (let sl = 0; sl < slices; sl++) {
      const n = (sl + 1) % slices;
      pushQuad(verts, indices, prev[sl], cur[sl], cur[n], prev[n], col, rough, part);
    }
    prev = cur;
  }
  for (let sl = 0; sl < slices; sl++) {
    const n = (sl + 1) % slices;
    pushTri(verts, indices, prev[sl], bot, prev[n], col, rough, part);
  }
}

function finalize(verts, indices) {
  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

// 1. Charming Storybook Cottage (warm stone plinth, cream walls, timber beams, pitched roof, chimney, glowing windows)
export function buildCottageMesh(roofCol = [0.22, 0.54, 0.92]) {
  const v = [], idx = [];
  const stone = [0.56, 0.55, 0.52];
  const plaster = [0.95, 0.91, 0.82];
  const timber = [0.36, 0.24, 0.15];
  const winGlow = [1.0, 0.82, 0.34]; // rough < 0.08 -> emissive in studio-gl!
  const roofDark = [roofCol[0] * 0.78, roofCol[1] * 0.78, roofCol[2] * 0.78];

  // Stone foundation plinth
  pushBoxMesh(v, idx, -0.44, 0.44, 0.0, 0.13, -0.38, 0.38, stone, 0.82);
  // Warm plaster walls
  pushBoxMesh(v, idx, -0.39, 0.39, 0.13, 0.64, -0.33, 0.33, plaster, 0.74);
  // Timber corner posts
  for (const sx of [-0.39, 0.33]) {
    for (const sz of [-0.33, 0.27]) {
      pushBoxMesh(v, idx, sx, sx + 0.06, 0.13, 0.65, sz, sz + 0.06, timber, 0.80);
    }
  }
  // Wooden front door
  pushBoxMesh(v, idx, -0.10, 0.10, 0.13, 0.42, 0.31, 0.355, timber, 0.76);
  // Warm glowing amber windows (rough 0.04 triggers warm self-illumination!)
  pushBoxMesh(v, idx, -0.29, -0.17, 0.30, 0.47, 0.31, 0.352, winGlow, 0.04);
  pushBoxMesh(v, idx, 0.17, 0.29, 0.30, 0.47, 0.31, 0.352, winGlow, 0.04);
  pushBoxMesh(v, idx, 0.37, 0.41, 0.30, 0.47, -0.10, 0.10, winGlow, 0.04);
  pushBoxMesh(v, idx, -0.41, -0.37, 0.30, 0.47, -0.10, 0.10, winGlow, 0.04);

  // Overhanging pitched gable roof (front & back slopes + gables)
  const rx = 0.50, rz = 0.44, yBase = 0.58, yPeak = 1.06;
  // Front slope (+Z)
  pushQuad(v, idx, [-rx, yBase, rz], [rx, yBase, rz], [rx, yPeak, 0], [-rx, yPeak, 0], roofCol, 0.46);
  // Back slope (-Z)
  pushQuad(v, idx, [rx, yBase, -rz], [-rx, yBase, -rz], [-rx, yPeak, 0], [rx, yPeak, 0], roofDark, 0.46);
  // Right gable (+X)
  pushTri(v, idx, [0.39, yBase, rz * 0.82], [0.39, yBase, -rz * 0.82], [0.39, yPeak, 0], plaster, 0.74);
  // Left gable (-X)
  pushTri(v, idx, [-0.39, yBase, -rz * 0.82], [-0.39, yBase, rz * 0.82], [-0.39, yPeak, 0], plaster, 0.74);
  // Ridge beam
  pushBoxMesh(v, idx, -rx - 0.02, rx + 0.02, yPeak - 0.04, yPeak + 0.05, -0.045, 0.045, timber, 0.72);
  // Brick chimney
  pushBoxMesh(v, idx, 0.16, 0.30, 0.74, 1.18, -0.22, -0.08, [0.58, 0.36, 0.30], 0.82);

  return finalize(v, idx);
}

// 2. Iconic Miniature Castle / Temple Keep (crenellated towers, grand arch, warm beacon lantern, faction pennant)
export function buildCastleMesh(bannerCol = [0.22, 0.56, 0.96]) {
  const v = [], idx = [];
  const stone = [0.76, 0.75, 0.72];
  const stoneDark = [0.54, 0.54, 0.56];
  const winGlow = [1.0, 0.84, 0.38];
  const roof = [bannerCol[0] * 0.88, bannerCol[1] * 0.88, bannerCol[2] * 0.88];

  // Stepped courtyard plinth
  pushBoxMesh(v, idx, -0.78, 0.78, 0.0, 0.18, -0.74, 0.74, stoneDark, 0.82);
  // Main stone keep
  pushBoxMesh(v, idx, -0.52, 0.52, 0.18, 1.05, -0.48, 0.48, stone, 0.72);
  // Four corner turrets with pitched spires
  for (const sx of [-0.52, 0.52]) {
    for (const sz of [-0.48, 0.48]) {
      pushFrustum(v, idx, sx, 0.16, sz, 0.22, 0.20, 1.12, 8, stone, 0.72);
      pushFrustum(v, idx, sx, 1.26, sz, 0.27, 0.0, 0.46, 8, roof, 0.44);
    }
  }
  // Central tall spire + glowing temple lantern
  pushBoxMesh(v, idx, -0.26, 0.26, 1.05, 1.62, -0.26, 0.26, stone, 0.70);
  pushFrustum(v, idx, 0, 1.62, 0, 0.34, 0.0, 0.56, 4, roof, 0.42);
  // Warm arched portal & beacon windows
  pushBoxMesh(v, idx, -0.15, 0.15, 0.18, 0.58, 0.46, 0.52, [0.26, 0.18, 0.12], 0.78);
  pushBoxMesh(v, idx, -0.14, 0.14, 1.22, 1.44, 0.24, 0.29, winGlow, 0.04);
  pushBoxMesh(v, idx, -0.14, 0.14, 1.22, 1.44, -0.29, -0.24, winGlow, 0.04);
  pushBoxMesh(v, idx, 0.24, 0.29, 1.22, 1.44, -0.14, 0.14, winGlow, 0.04);
  pushBoxMesh(v, idx, -0.29, -0.24, 1.22, 1.44, -0.14, 0.14, winGlow, 0.04);
  // Tall flagpole + waving pennant (part 1 for gentle swing)
  pushBoxMesh(v, idx, -0.025, 0.025, 2.08, 2.68, -0.025, 0.025, [0.85, 0.74, 0.44], 0.35);
  pushBoxMesh(v, idx, 0.02, 0.54, 2.34, 2.62, -0.03, 0.03, bannerCol, 0.36, 1);

  return finalize(v, idx);
}

// 3. Lush Multi-Tiered Stylized Pine Tree (rich layered emerald/teal foliage gradient, warm bark)
export function buildPineMesh(tint = [0.22, 0.64, 0.34]) {
  const v = [], idx = [];
  const bark = [0.38, 0.24, 0.14];
  const low = [tint[0] * 0.76, tint[1] * 0.80, tint[2] * 0.86];
  const mid = [tint[0], tint[1], tint[2]];
  const top = [Math.min(1, tint[0] * 1.25), Math.min(1, tint[1] * 1.18), Math.min(1, tint[2] * 1.05)];

  pushFrustum(v, idx, 0, 0.0, 0, 0.11, 0.07, 0.42, 6, bark, 0.86);
  pushFrustum(v, idx, 0, 0.30, 0, 0.50, 0.14, 0.56, 7, low, 0.72, 0, 0.25);
  pushFrustum(v, idx, 0, 0.72, 0, 0.39, 0.10, 0.52, 7, mid, 0.68, 0, -0.25);
  pushFrustum(v, idx, 0, 1.10, 0, 0.26, 0.0, 0.48, 7, top, 0.62, 0, 0.2);
  return finalize(v, idx);
}

// 4. Chunky Readable Tabletop Villager (big head, tunic, walking legs part 1/2)
export function buildVillagerMesh(tunicCol = [0.24, 0.60, 0.98]) {
  const v = [], idx = [];
  const skin = [0.96, 0.80, 0.66];
  const hair = [0.32, 0.22, 0.14];
  const boots = [0.26, 0.20, 0.16];
  // Legs (part 1 & 2 match studio-gl animMode 2 walkLegs!)
  pushBoxMesh(v, idx, 0.04, 0.17, 0.0, 0.36, -0.07, 0.07, boots, 0.72, 1);
  pushBoxMesh(v, idx, -0.17, -0.04, 0.0, 0.36, -0.07, 0.07, boots, 0.72, 2);
  // Chunky tunic torso
  pushFrustum(v, idx, 0, 0.34, 0, 0.24, 0.18, 0.46, 8, tunicCol, 0.58);
  // Big cute expressive head
  pushEllipsoid(v, idx, 0, 0.98, 0, 0.21, 0.21, 0.21, 6, 8, skin, 0.54);
  // Hair cap
  pushEllipsoid(v, idx, 0, 1.07, -0.03, 0.215, 0.14, 0.20, 4, 8, hair, 0.75);
  return finalize(v, idx);
}

// 5. Expressive Golden God-Hand (sculpted palm, fingers, thumb, radiant divine cuff)
export function buildGodHandMesh(goldCol = [1.0, 0.84, 0.42]) {
  const v = [], idx = [];
  const palm = goldCol;
  const finger = [Math.min(1, goldCol[0] * 1.04), Math.min(1, goldCol[1] * 1.03), Math.min(1, goldCol[2] * 1.06)];
  const cuff = [0.88, 0.64, 0.18];
  // Sleek sculpted royal-gold wrist band
  pushFrustum(v, idx, 0, -0.02, -0.44, 0.23, 0.21, 0.11, 10, cuff, 0.24);
  // Sculpted palm
  pushEllipsoid(v, idx, 0, 0.0, 0.0, 0.38, 0.14, 0.44, 6, 10, palm, 0.28);
  // 4 fingers fanning slightly forward (+Z)
  const fx = [-0.26, -0.09, 0.09, 0.25];
  const fl = [0.40, 0.48, 0.45, 0.35];
  for (let i = 0; i < 4; i++) {
    pushEllipsoid(v, idx, fx[i], -0.02, 0.44 + fl[i] * 0.38, 0.078, 0.072, fl[i] * 0.55, 5, 8, finger, 0.26);
  }
  // Opposable thumb on left (-X)
  pushEllipsoid(v, idx, -0.44, -0.04, 0.14, 0.17, 0.075, 0.11, 5, 8, finger, 0.26);
  return finalize(v, idx);
}

// 6. Sculpted Fluffy Sheep (for Sanctuary Village life)
export function buildSheepMesh() {
  const v = [], idx = [];
  const wool = [0.96, 0.95, 0.92];
  const face = [0.22, 0.20, 0.22];
  // Legs
  for (const sx of [-0.14, 0.14]) {
    for (const sz of [-0.18, 0.18]) {
      pushBoxMesh(v, idx, sx - 0.04, sx + 0.04, 0.0, 0.24, sz - 0.04, sz + 0.04, face, 0.8);
    }
  }
  // Fluffy wool body
  pushEllipsoid(v, idx, 0, 0.36, 0, 0.26, 0.23, 0.34, 6, 8, wool, 0.86);
  pushEllipsoid(v, idx, 0, 0.48, 0.05, 0.20, 0.16, 0.22, 5, 8, wool, 0.86);
  // Head
  pushEllipsoid(v, idx, 0, 0.42, 0.36, 0.13, 0.13, 0.17, 5, 8, face, 0.65);
  return finalize(v, idx);
}

// 7. Smooth Sculpted Organic Island Heightfield Geometry -> pushes directly into studio-gl world buffer!
// Takes grid (nx x nz), sampleHeight(ix, iz), sampleColor(ix, iz, h, slope), oceanY.
// Builds continuous smooth-shaded low-poly faceted triangles with a turquoise shallow-water seabed & cliff skirt!
export function pushSculptedIsland(buf, {
  cx = 0,
  cz = 0,
  sizeX = 14,
  sizeZ = 14,
  nx = 32,
  nz = 32,
  sampleHeight,
  sampleColor,
  matId = 4,
}) {
  const dx = sizeX / nx;
  const dz = sizeZ / nz;
  const x0 = cx - sizeX * 0.5;
  const z0 = cz - sizeZ * 0.5;

  const H = new Float32Array((nx + 1) * (nz + 1));
  const idxOf = (ix, iz) => iz * (nx + 1) + ix;

  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const wx = x0 + ix * dx;
      const wz = z0 + iz * dz;
      H[idxOf(ix, iz)] = sampleHeight(wx, wz, ix, iz);
    }
  }

  // Smooth vertex normals from heightfield central differences
  const N = new Float32Array((nx + 1) * (nz + 1) * 3);
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const hL = H[idxOf(Math.max(0, ix - 1), iz)];
      const hR = H[idxOf(Math.min(nx, ix + 1), iz)];
      const hD = H[idxOf(ix, Math.max(0, iz - 1))];
      const hU = H[idxOf(ix, Math.min(nz, iz + 1))];
      let nX = (hL - hR) / (2 * dx);
      let nY = 1.0;
      let nZ = (hD - hU) / (2 * dz);
      const len = Math.hypot(nX, nY, nZ) || 1;
      const k = idxOf(ix, iz) * 3;
      N[k] = nX / len;
      N[k + 1] = nY / len;
      N[k + 2] = nZ / len;
    }
  }

  // Precompute vertex colors
  const C = new Float32Array((nx + 1) * (nz + 1) * 3);
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const wx = x0 + ix * dx;
      const wz = z0 + iz * dz;
      const k = idxOf(ix, iz);
      const h = H[k];
      const slope = 1.0 - N[k * 3 + 1];
      const col = sampleColor(wx, wz, h, slope, ix, iz);
      C[k * 3] = col[0];
      C[k * 3 + 1] = col[1];
      C[k * 3 + 2] = col[2];
    }
  }

  const emitV = (ix, iz) => {
    const k = idxOf(ix, iz);
    buf.push(
      x0 + ix * dx, H[k], z0 + iz * dz,
      N[k * 3], N[k * 3 + 1], N[k * 3 + 2],
      C[k * 3], C[k * 3 + 1], C[k * 3 + 2],
      matId
    );
  };

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      // Skip completely submerged deep seabed cells far below water for speed
      const h00 = H[idxOf(ix, iz)];
      const h10 = H[idxOf(ix + 1, iz)];
      const h01 = H[idxOf(ix, iz + 1)];
      const h11 = H[idxOf(ix + 1, iz + 1)];
      if (Math.max(h00, h10, h01, h11) < -0.58) continue;

      // CCW upward (+Y): (ix, iz+1) -> (ix+1, iz+1) -> (ix+1, iz) and (ix, iz+1) -> (ix+1, iz) -> (ix, iz)
      emitV(ix, iz + 1);
      emitV(ix + 1, iz + 1);
      emitV(ix + 1, iz);

      emitV(ix, iz + 1);
      emitV(ix + 1, iz);
      emitV(ix, iz);
    }
  }
}

// 8. Large Seamless Ocean Plane (relies on studio-gl horizon fog so edge vanishes smoothly into sky!)
export function pushEndlessOcean(buf, oceanY = 0.0, radius = 95, col = [0.10, 0.44, 0.68]) {
  const r = radius;
  const pts = [
    [-r, oceanY, r], [r, oceanY, r], [r, oceanY, -r],
    [-r, oceanY, r], [r, oceanY, -r], [-r, oceanY, -r],
  ];
  for (const p of pts) {
    buf.push(p[0], p[1], p[2], 0, 1, 0, col[0], col[1], col[2], 3);
  }
}

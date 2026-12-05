// Shared Blender 5.2.3 LTS miniature diorama meshes + smooth sculpted island builders for GDC God-Game labs (#49-#51).
// Delegates cottages, castles, pines, villagers, sheep, god-hand & beast parts to baked Blender meshes in god-mesh.js.
import { getGodMeshes } from "./god-mesh.js?v=29";

export { getGodMeshes };

export function buildCottageMesh(roofCol = [0.22, 0.54, 0.92]) {
  const m = getGodMeshes();
  return roofCol[0] > roofCol[2] ? m.cottageRed : m.cottageBlue;
}

export function buildCastleMesh(bannerCol = [0.22, 0.56, 0.96]) {
  const m = getGodMeshes();
  return bannerCol[0] > bannerCol[2] ? m.castleRed : m.castleBlue;
}

export function buildPineMesh() {
  return getGodMeshes().pine;
}

export function buildVillagerMesh(tunicCol = [0.24, 0.60, 0.98]) {
  const m = getGodMeshes();
  return tunicCol[0] > tunicCol[2] ? m.villagerRed : m.villagerBlue;
}

export function buildGodHandMesh() {
  return getGodMeshes().godHand;
}

export function buildSheepMesh() {
  return getGodMeshes().sheep;
}

// Smooth Sculpted Organic Island Heightfield Geometry -> pushes directly into studio-gl world buffer.
// Builds continuous smooth-shaded low-poly faceted triangles with turquoise shallow seabed & stratified cliffs.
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

  const N = new Float32Array((nx + 1) * (nz + 1) * 3);
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const hL = H[idxOf(Math.max(0, ix - 1), iz)];
      const hR = H[idxOf(Math.min(nx, ix + 1), iz)];
      const hD = H[idxOf(ix, Math.max(0, iz - 1))];
      const hU = H[idxOf(ix, Math.min(nz, iz + 1))];
      const nX = (hL - hR) / (2 * dx);
      const nY = 1.0;
      const nZ = (hD - hU) / (2 * dz);
      const len = Math.hypot(nX, nY, nZ) || 1;
      const k = idxOf(ix, iz) * 3;
      N[k] = nX / len;
      N[k + 1] = nY / len;
      N[k + 2] = nZ / len;
    }
  }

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
      const h00 = H[idxOf(ix, iz)];
      const h10 = H[idxOf(ix + 1, iz)];
      const h01 = H[idxOf(ix, iz + 1)];
      const h11 = H[idxOf(ix + 1, iz + 1)];
      if (Math.max(h00, h10, h01, h11) < -0.58) continue;

      emitV(ix, iz + 1);
      emitV(ix + 1, iz + 1);
      emitV(ix + 1, iz);

      emitV(ix, iz + 1);
      emitV(ix + 1, iz);
      emitV(ix, iz);
    }
  }
}

// Large Seamless Ocean Plane (relies on studio-gl horizon fog so edge vanishes smoothly into sky!)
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

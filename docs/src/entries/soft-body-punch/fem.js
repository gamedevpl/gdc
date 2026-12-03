// Real-time volumetric solver for the Soft-Body Punch entry.
// The head is a tetrahedral mesh: skin, fat, muscle, brain, fluid and cartilage are stable Neo-Hookean
// solids (deviatoric + hydrostatic constraint per tet, XPBD with small substeps). Skull and mandible are
// true rigid bodies: tissue pushes on their nodes and the summed impulses move them; the seven neck
// vertebrae are small node groups kept rigid by momentum-conserving shape matching. Joints are not
// scripted: the jaw hangs on cartilage, muscle and tooth-contact springs, the neck bends in its discs.
// Gloves are free spheres with padded (compliant) contact against every node. SI units.

function bytes(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const MAT = { SKIN: 1, FAT: 2, MUSCLE: 3, BONE: 4, BRAIN: 5, CSF: 6, EYE: 7, DISC: 8, OCCL: 9 };

export function createFem(FEM) {
  const pb = bytes(FEM.pos);
  const pi = new Int16Array(pb.buffer, 0, pb.length >> 1);
  const N = pi.length / 3;
  const X0 = new Float64Array(N * 3);
  for (let i = 0; i < N * 3; i++) X0[i] = pi[i] / 100000;
  const tb = bytes(FEM.tets);
  const tetAll = new Uint16Array(tb.buffer, 0, tb.length >> 1);
  const matAll = bytes(FEM.tetMat), toneAll = bytes(FEM.tetTone);
  const nodeBone = bytes(FEM.nodeBone), nodeFixed = bytes(FEM.nodeFixed);
  const mb = bytes(FEM.nodeMass);
  const mass = new Float32Array(mb.buffer, 0, mb.length >> 2);
  const w = new Float64Array(N);
  // Skull (1) and mandible (2) nodes are driven by their rigid body; inside the sweeps they do not move.
  const HEAVY = 2;
  for (let i = 0; i < N; i++) w[i] = nodeFixed[i] || (nodeBone[i] >= 1 && nodeBone[i] <= HEAVY) ? 0 : 1 / mass[i];
  const imp = new Float64Array(N * 3);

  // Live tets: everything except the inside of a bone.
  let T = 0;
  for (let t = 0; t < matAll.length; t++) if (matAll[t] !== MAT.BONE) T++;
  const tet = new Int32Array(T * 4), Dinv = new Float64Array(T * 9), vol = new Float64Array(T);
  const aD = new Float64Array(T), aH = new Float64Array(T), gam = new Float64Array(T), visc = new Float64Array(T);
  const tmat = new Uint8Array(T), ttone = new Uint8Array(T), mu0 = new Float64Array(T), stiff = new Uint8Array(T);
  const tn = new Int32Array(T * 4);
  for (let t = 0, k = 0; t < matAll.length; t++) {
    const m = matAll[t];
    if (m === MAT.BONE) continue;
    const a = tetAll[t * 4], b = tetAll[t * 4 + 1], c = tetAll[t * 4 + 2], d = tetAll[t * 4 + 3];
    tet[k * 4] = a * 3; tet[k * 4 + 1] = b * 3; tet[k * 4 + 2] = c * 3; tet[k * 4 + 3] = d * 3;
    tn[k * 4] = a; tn[k * 4 + 1] = b; tn[k * 4 + 2] = c; tn[k * 4 + 3] = d;
    // Dm columns are the rest edges.
    const m00 = X0[b * 3] - X0[a * 3], m10 = X0[b * 3 + 1] - X0[a * 3 + 1], m20 = X0[b * 3 + 2] - X0[a * 3 + 2];
    const m01 = X0[c * 3] - X0[a * 3], m11 = X0[c * 3 + 1] - X0[a * 3 + 1], m21 = X0[c * 3 + 2] - X0[a * 3 + 2];
    const m02 = X0[d * 3] - X0[a * 3], m12 = X0[d * 3 + 1] - X0[a * 3 + 1], m22 = X0[d * 3 + 2] - X0[a * 3 + 2];
    const det = m00 * (m11 * m22 - m12 * m21) - m01 * (m10 * m22 - m12 * m20) + m02 * (m10 * m21 - m11 * m20);
    const o = k * 9, id = 1 / det;
    Dinv[o] = (m11 * m22 - m12 * m21) * id; Dinv[o + 1] = (m02 * m21 - m01 * m22) * id; Dinv[o + 2] = (m01 * m12 - m02 * m11) * id;
    Dinv[o + 3] = (m12 * m20 - m10 * m22) * id; Dinv[o + 4] = (m00 * m22 - m02 * m20) * id; Dinv[o + 5] = (m02 * m10 - m00 * m12) * id;
    Dinv[o + 6] = (m10 * m21 - m11 * m20) * id; Dinv[o + 7] = (m01 * m20 - m00 * m21) * id; Dinv[o + 8] = (m00 * m11 - m01 * m10) * id;
    vol[k] = det / 6;
    tmat[k] = m; ttone[k] = toneAll[t];
    mu0[k] = FEM.materials[m][0];
    visc[k] = FEM.materials[m][3];
    k++;
  }
  // Cartilage and braced muscle are too stiff for the Neo-Hookean shear constraint at these substeps;
  // their shear stiffness is carried by springs along the tet edges instead (volume stays a tet constraint).
  for (let k = 0; k < T; k++) stiff[k] = tmat[k] === MAT.DISC || ttone[k] ? 1 : 0;
  const edgeMap = new Map();
  const EP = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  for (let k = 0; k < T; k++) {
    if (!stiff[k]) continue;
    for (const [p, q] of EP) {
      const i = tn[k * 4 + p], j = tn[k * 4 + q];
      const key = i < j ? i * 65536 + j : j * 65536 + i;
      const e = edgeMap.get(key) || { i: Math.min(i, j), j: Math.max(i, j), disc: 0, tone: 0 };
      if (tmat[k] === MAT.DISC) e.disc++; else e.tone++;
      edgeMap.set(key, e);
    }
  }
  // Tets strung between skull and mandible only (no free corner) are the jaw joint: cartilage at the
  // condyles, tooth contact along the arch, muscle elsewhere. They act as springs between the two bodies.
  const jointMap = new Map();
  for (let k = 0; k < T; k++) {
    let free = 0;
    for (let j = 0; j < 4; j++) if (w[tn[k * 4 + j]] > 0) free++;
    if (free) continue;
    for (const [p, q] of EP) {
      const i = tn[k * 4 + p], j = tn[k * 4 + q];
      const bi = nodeBone[i], bj = nodeBone[j];
      if (nodeFixed[i] || nodeFixed[j] || bi === bj || bi > HEAVY || bj > HEAVY || !bi || !bj) continue;
      const lo = bi === 1 ? i : j, hi = bi === 1 ? j : i; // skull node first
      const key = lo * 65536 + hi;
      const e = jointMap.get(key) || { i: lo, j: hi, mat: 0 };
      const m = tmat[k];
      // cartilage beats tooth contact beats soft tissue
      const rank = (mm) => (mm === MAT.DISC ? 3 : mm === MAT.OCCL ? 2 : mm ? 1 : 0);
      if (rank(m) > rank(e.mat)) e.mat = m;
      jointMap.set(key, e);
    }
  }
  const joints = [...jointMap.values()];
  for (const e of joints) e.L = Math.hypot(X0[e.i * 3] - X0[e.j * 3], X0[e.i * 3 + 1] - X0[e.j * 3 + 1], X0[e.i * 3 + 2] - X0[e.j * 3 + 2]);
  const E = edgeMap.size;
  const edge = new Int32Array(E * 2), eL = new Float64Array(E), eA = new Float64Array(E), eDisc = new Uint8Array(E);
  { let k = 0; for (const e of edgeMap.values()) {
    edge[k * 2] = e.i * 3; edge[k * 2 + 1] = e.j * 3;
    eL[k] = Math.hypot(X0[e.i * 3] - X0[e.j * 3], X0[e.i * 3 + 1] - X0[e.j * 3 + 1], X0[e.i * 3 + 2] - X0[e.j * 3 + 2]);
    eDisc[k] = e.disc > 0 ? 1 : 0; k++;
  } }
  const P = { neckTone: 6, limp: 1, discLimp: 1, kContact: 9.0e4, drag: 1.5, viscK: 0.02, maxRatio: 0.12, discMu: FEM.materials[MAT.DISC][0], edgeK: 0.7, jointIters: 3, occlK: 2.0e6, jointSoftMu: 6.0e4, addedMass: 1, gravity: 0, edgeDamp: 0.05, toneVisc: 6, headDamp: 10 };
  function setMaterials() {
    for (let k = 0; k < T; k++) {
      const m = tmat[k];
      let mu = stiff[k] ? 0 : mu0[k], K = FEM.materials[m][1];
      if (m === MAT.OCCL) { mu = 0; K = 2.0e8; }
      const lam = K - (2 * mu) / 3;
      aD[k] = mu > 0 ? 1 / (mu * vol[k]) : 0;
      aH[k] = 1 / (lam * vol[k]);
      gam[k] = mu > 0 ? 1 + mu / lam : 1;
    }
    const muTone = FEM.materials[MAT.MUSCLE][0] * P.neckTone * P.limp;
    for (let k = 0; k < E; k++) eA[k] = 1 / (P.edgeK * (eDisc[k] ? P.discMu * P.discLimp : muTone) * eL[k]);
    for (const e of joints) e.a = e.mat === MAT.OCCL ? 1 / P.occlK : 1 / (P.edgeK * (e.mat === MAT.DISC ? P.discMu : P.jointSoftMu * P.limp) * e.L);
  }
  setMaterials();

  // Bones.
  const bones = [];
  for (let b = 1; b <= 9; b++) {
    const ids = [];
    for (let i = 0; i < N; i++) if (nodeBone[i] === b && !nodeFixed[i]) ids.push(i);
    let M = 0; const c0 = [0, 0, 0];
    for (const i of ids) { M += mass[i]; for (let c = 0; c < 3; c++) c0[c] += mass[i] * X0[i * 3 + c]; }
    for (let c = 0; c < 3; c++) c0[c] /= M || 1;
    const q = new Float64Array(ids.length * 3);
    ids.forEach((i, k) => { for (let c = 0; c < 3; c++) q[k * 3 + c] = X0[i * 3 + c] - c0[c]; });
    // Inverse inertia in rest axes.
    let i00 = 0, i01 = 0, i02 = 0, i11 = 0, i12 = 0, i22 = 0;
    ids.forEach((i, k) => {
      const m = mass[i], qx = q[k * 3], qy = q[k * 3 + 1], qz = q[k * 3 + 2];
      i00 += m * (qy * qy + qz * qz); i11 += m * (qx * qx + qz * qz); i22 += m * (qx * qx + qy * qy);
      i01 -= m * qx * qy; i02 -= m * qx * qz; i12 -= m * qy * qz;
    });
    const det = i00 * (i11 * i22 - i12 * i12) - i01 * (i01 * i22 - i12 * i02) + i02 * (i01 * i12 - i11 * i02) || 1;
    const Iinv = [(i11 * i22 - i12 * i12) / det, (i02 * i12 - i01 * i22) / det, (i01 * i12 - i02 * i11) / det,
      (i02 * i12 - i01 * i22) / det, (i00 * i22 - i02 * i02) / det, (i01 * i02 - i00 * i12) / det,
      (i01 * i12 - i02 * i11) / det, (i01 * i02 - i00 * i12) / det, (i00 * i11 - i01 * i01) / det];
    bones.push({ heavy: b <= HEAVY, Iinv, qPrev: [0, 0, 0, 1], ids: Int32Array.from(ids), q, M, c0, c: c0.slice(), cPrev: c0.slice(), vel: [0, 0, 0], acc: [0, 0, 0], quat: [0, 0, 0, 1], R: [1, 0, 0, 0, 1, 0, 0, 0, 1], RPrev: [1, 0, 0, 0, 1, 0, 0, 0, 1], om: [0, 0, 0], alpha: [0, 0, 0], load: 0 });
  }
  // Free tissue hanging directly on each rigid body: it moves with the body within a substep, so the body
  // answers impulses as if it carried that mass too (the rest of the impulse is carried to the next substep).
  {
    const adj = [new Set(), new Set()];
    for (let k = 0; k < T; k++) for (let j = 0; j < 4; j++) {
      const bj = nodeBone[tn[k * 4 + j]];
      if (bj >= 1 && bj <= HEAVY && !nodeFixed[tn[k * 4 + j]]) for (let q = 0; q < 4; q++) if (w[tn[k * 4 + q]] > 0) adj[bj - 1].add(tn[k * 4 + q]);
    }
    for (let b = 0; b < HEAVY; b++) { let m = 0; for (const i of adj[b]) m += mass[i]; bones[b].Madj = m; bones[b].carry = [0, 0, 0, 0, 0, 0]; }
  }
  const localIdx = new Int32Array(N);
  for (const b of bones) b.ids.forEach((i, k) => { localIdx[i] = k; });
  // Brain nodes: free nodes whose tets are all brain.
  const isBrain = new Uint8Array(N).fill(1), seen = new Uint8Array(N);
  for (let k = 0; k < T; k++) for (let j = 0; j < 4; j++) { const i = tet[k * 4 + j] / 3; seen[i] = 1; if (tmat[k] !== MAT.BRAIN) isBrain[i] = 0; }
  const brainIds = [];
  for (let i = 0; i < N; i++) if (seen[i] && isBrain[i] && !nodeBone[i]) brainIds.push(i);
  const brainRest = [0, 0, 0]; let brainM = 0;
  for (const i of brainIds) { brainM += mass[i]; for (let c = 0; c < 3; c++) brainRest[c] += mass[i] * X0[i * 3 + c]; }
  for (let c = 0; c < 3; c++) brainRest[c] /= brainM || 1;

  const vg = new Float64Array(T);
  const x = new Float64Array(X0), xp = new Float64Array(X0), v = new Float64Array(N * 3);
  const spheres = [];
  const stats = { minJ: 1, inverted: 0, ke: 0 };

  function reset() {
    x.set(X0); xp.set(X0); v.fill(0);
    for (const b of bones) {
      b.c = b.c0.slice(); b.cPrev = b.c0.slice(); b.vel = [0, 0, 0]; b.acc = [0, 0, 0]; b.quat = [0, 0, 0, 1];
      b.R = [1, 0, 0, 0, 1, 0, 0, 0, 1]; b.RPrev = b.R.slice(); b.om = [0, 0, 0]; b.alpha = [0, 0, 0]; b.qPrev = [0, 0, 0, 1]; if (b.carry) b.carry.fill(0);
    }
    imp.fill(0);
  }

  function solveTets(dt) {
    const idt2 = 1 / (dt * dt);
    const maxRatio = P.maxRatio;
    const vk = P.viscK * dt / 0.0005;
    for (let k = 0; k < T; k++) vg[k] = Math.min(0.25, vk * visc[k] * (ttone[k] ? P.toneVisc : 1));
    for (let k = 0; k < T; k++) {
      const o4 = k * 4, a = tet[o4], b = tet[o4 + 1], c = tet[o4 + 2], d = tet[o4 + 3];
      const wa = w[tn[o4]], wb = w[tn[o4 + 1]], wc = w[tn[o4 + 2]], wd = w[tn[o4 + 3]];
      if (wa + wb + wc + wd === 0) continue;
      const o = k * 9;
      const d0 = Dinv[o], d1 = Dinv[o + 1], d2 = Dinv[o + 2], d3 = Dinv[o + 3], d4 = Dinv[o + 4], d5 = Dinv[o + 5], d6 = Dinv[o + 6], d7 = Dinv[o + 7], d8 = Dinv[o + 8];
      let ax = x[a], ay = x[a + 1], az = x[a + 2];
      let e0 = x[b] - ax, e1 = x[b + 1] - ay, e2 = x[b + 2] - az;
      let e3 = x[c] - ax, e4 = x[c + 1] - ay, e5 = x[c + 2] - az;
      let e6 = x[d] - ax, e7 = x[d + 1] - ay, e8 = x[d + 2] - az;
      // F = [e_b e_c e_d] Dinv
      let f00 = e0 * d0 + e3 * d3 + e6 * d6, f01 = e0 * d1 + e3 * d4 + e6 * d7, f02 = e0 * d2 + e3 * d5 + e6 * d8;
      let f10 = e1 * d0 + e4 * d3 + e7 * d6, f11 = e1 * d1 + e4 * d4 + e7 * d7, f12 = e1 * d2 + e4 * d5 + e7 * d8;
      let f20 = e2 * d0 + e5 * d3 + e8 * d6, f21 = e2 * d1 + e5 * d4 + e8 * d7, f22 = e2 * d2 + e5 * d5 + e8 * d8;
      const alD = aD[k];
      if (alD > 0) {
        // Deviatoric: C = |F|, dC/dF = F / C. Node gradients g_b, g_c, g_d are the columns of (dC/dF) Dinv^T.
        const C = Math.sqrt(f00 * f00 + f01 * f01 + f02 * f02 + f10 * f10 + f11 * f11 + f12 * f12 + f20 * f20 + f21 * f21 + f22 * f22);
        const ic = 1 / C;
        const gbx = (f00 * d0 + f01 * d1 + f02 * d2) * ic, gby = (f10 * d0 + f11 * d1 + f12 * d2) * ic, gbz = (f20 * d0 + f21 * d1 + f22 * d2) * ic;
        const gcx = (f00 * d3 + f01 * d4 + f02 * d5) * ic, gcy = (f10 * d3 + f11 * d4 + f12 * d5) * ic, gcz = (f20 * d3 + f21 * d4 + f22 * d5) * ic;
        const gdx = (f00 * d6 + f01 * d7 + f02 * d8) * ic, gdy = (f10 * d6 + f11 * d7 + f12 * d8) * ic, gdz = (f20 * d6 + f21 * d7 + f22 * d8) * ic;
        const gax = -(gbx + gcx + gdx), gay = -(gby + gcy + gdy), gaz = -(gbz + gcz + gdz);
        const ws = wa * (gax * gax + gay * gay + gaz * gaz) + wb * (gbx * gbx + gby * gby + gbz * gbz) + wc * (gcx * gcx + gcy * gcy + gcz * gcz) + wd * (gdx * gdx + gdy * gdy + gdz * gdz);
        // Stiff tets relax at most a set fraction per substep, so a tet never collapses in one move.
        let al = alD * idt2;
        const lo = ws * (1 / maxRatio - 1);
        if (al < lo) al = lo;
        const dl = -C / (ws + al);
        if (wa > 0) { x[a] += wa * dl * gax; x[a + 1] += wa * dl * gay; x[a + 2] += wa * dl * gaz; } else { imp[a] += dl * gax; imp[a + 1] += dl * gay; imp[a + 2] += dl * gaz; }
        if (wb > 0) { x[b] += wb * dl * gbx; x[b + 1] += wb * dl * gby; x[b + 2] += wb * dl * gbz; } else { imp[b] += dl * gbx; imp[b + 1] += dl * gby; imp[b + 2] += dl * gbz; }
        if (wc > 0) { x[c] += wc * dl * gcx; x[c + 1] += wc * dl * gcy; x[c + 2] += wc * dl * gcz; } else { imp[c] += dl * gcx; imp[c + 1] += dl * gcy; imp[c + 2] += dl * gcz; }
        if (wd > 0) { x[d] += wd * dl * gdx; x[d + 1] += wd * dl * gdy; x[d + 2] += wd * dl * gdz; } else { imp[d] += dl * gdx; imp[d + 1] += dl * gdy; imp[d + 2] += dl * gdz; }
        ax = x[a]; ay = x[a + 1]; az = x[a + 2];
        e0 = x[b] - ax; e1 = x[b + 1] - ay; e2 = x[b + 2] - az;
        e3 = x[c] - ax; e4 = x[c + 1] - ay; e5 = x[c + 2] - az;
        e6 = x[d] - ax; e7 = x[d + 1] - ay; e8 = x[d + 2] - az;
        f00 = e0 * d0 + e3 * d3 + e6 * d6; f01 = e0 * d1 + e3 * d4 + e6 * d7; f02 = e0 * d2 + e3 * d5 + e6 * d8;
        f10 = e1 * d0 + e4 * d3 + e7 * d6; f11 = e1 * d1 + e4 * d4 + e7 * d7; f12 = e1 * d2 + e4 * d5 + e7 * d8;
        f20 = e2 * d0 + e5 * d3 + e8 * d6; f21 = e2 * d1 + e5 * d4 + e8 * d7; f22 = e2 * d2 + e5 * d5 + e8 * d8;
      }
      // Hydrostatic: C = det F - gamma, dC/dF = cofactor matrix.
      const c00 = f11 * f22 - f12 * f21, c01 = f12 * f20 - f10 * f22, c02 = f10 * f21 - f11 * f20;
      const c10 = f02 * f21 - f01 * f22, c11 = f00 * f22 - f02 * f20, c12 = f01 * f20 - f00 * f21;
      const c20 = f01 * f12 - f02 * f11, c21 = f02 * f10 - f00 * f12, c22 = f00 * f11 - f01 * f10;
      const J = f00 * c00 + f01 * c01 + f02 * c02;
      const C = J - gam[k];
      if (tmat[k] === 9 && C > 0) continue; // tooth contact only resists closing
      const gbx = c00 * d0 + c01 * d1 + c02 * d2, gby = c10 * d0 + c11 * d1 + c12 * d2, gbz = c20 * d0 + c21 * d1 + c22 * d2;
      const gcx = c00 * d3 + c01 * d4 + c02 * d5, gcy = c10 * d3 + c11 * d4 + c12 * d5, gcz = c20 * d3 + c21 * d4 + c22 * d5;
      const gdx = c00 * d6 + c01 * d7 + c02 * d8, gdy = c10 * d6 + c11 * d7 + c12 * d8, gdz = c20 * d6 + c21 * d7 + c22 * d8;
      const gax = -(gbx + gcx + gdx), gay = -(gby + gcy + gdy), gaz = -(gbz + gcz + gdz);
      const ws = wa * (gax * gax + gay * gay + gaz * gaz) + wb * (gbx * gbx + gby * gby + gbz * gbz) + wc * (gcx * gcx + gcy * gcy + gcz * gcz) + wd * (gdx * gdx + gdy * gdy + gdz * gdz);
      if (ws < 1e-12) continue;
      const dl = -C / (ws + aH[k] * idt2);
      if (wa > 0) { x[a] += wa * dl * gax; x[a + 1] += wa * dl * gay; x[a + 2] += wa * dl * gaz; } else { imp[a] += dl * gax; imp[a + 1] += dl * gay; imp[a + 2] += dl * gaz; }
      if (wb > 0) { x[b] += wb * dl * gbx; x[b + 1] += wb * dl * gby; x[b + 2] += wb * dl * gbz; } else { imp[b] += dl * gbx; imp[b + 1] += dl * gby; imp[b + 2] += dl * gbz; }
      if (wc > 0) { x[c] += wc * dl * gcx; x[c + 1] += wc * dl * gcy; x[c + 2] += wc * dl * gcz; } else { imp[c] += dl * gcx; imp[c + 1] += dl * gcy; imp[c + 2] += dl * gcz; }
      if (wd > 0) { x[d] += wd * dl * gdx; x[d + 1] += wd * dl * gdy; x[d + 2] += wd * dl * gdz; } else { imp[d] += dl * gdx; imp[d + 1] += dl * gdy; imp[d + 2] += dl * gdz; }
      // Viscosity: the tet pulls this substep's corner moves toward their common move (momentum-conserving).
      const g = vg[k];
      if (g > 0 && wa > 0 && wb > 0 && wc > 0 && wd > 0) {
        const ma = 1 / wa, mb = 1 / wb, mc = 1 / wc, md = 1 / wd, im = g / (ma + mb + mc + md);
        const ux = (ma * (x[a] - xp[a]) + mb * (x[b] - xp[b]) + mc * (x[c] - xp[c]) + md * (x[d] - xp[d])) * im;
        const uy = (ma * (x[a + 1] - xp[a + 1]) + mb * (x[b + 1] - xp[b + 1]) + mc * (x[c + 1] - xp[c + 1]) + md * (x[d + 1] - xp[d + 1])) * im;
        const uz = (ma * (x[a + 2] - xp[a + 2]) + mb * (x[b + 2] - xp[b + 2]) + mc * (x[c + 2] - xp[c + 2]) + md * (x[d + 2] - xp[d + 2])) * im;
        const h = 1 - g;
        x[a] = xp[a] + ux + h * (x[a] - xp[a]); x[a + 1] = xp[a + 1] + uy + h * (x[a + 1] - xp[a + 1]); x[a + 2] = xp[a + 2] + uz + h * (x[a + 2] - xp[a + 2]);
        x[b] = xp[b] + ux + h * (x[b] - xp[b]); x[b + 1] = xp[b + 1] + uy + h * (x[b + 1] - xp[b + 1]); x[b + 2] = xp[b + 2] + uz + h * (x[b + 2] - xp[b + 2]);
        x[c] = xp[c] + ux + h * (x[c] - xp[c]); x[c + 1] = xp[c + 1] + uy + h * (x[c + 1] - xp[c + 1]); x[c + 2] = xp[c + 2] + uz + h * (x[c + 2] - xp[c + 2]);
        x[d] = xp[d] + ux + h * (x[d] - xp[d]); x[d + 1] = xp[d + 1] + uy + h * (x[d + 1] - xp[d + 1]); x[d + 2] = xp[d + 2] + uz + h * (x[d + 2] - xp[d + 2]);
      }
    }
  }

  function solveEdges(dt) {
    const idt2 = 1 / (dt * dt);
    const damp = Math.min(0.5, P.edgeDamp * dt / 0.0005) / P.jointIters;
    for (let k = 0; k < E; k++) {
      const i = edge[k * 2], j = edge[k * 2 + 1];
      const wi = w[i / 3 | 0], wj = w[j / 3 | 0];
      if (wi + wj === 0) continue;
      const dx = x[i] - x[j], dy = x[i + 1] - x[j + 1], dz = x[i + 2] - x[j + 2];
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
      let dl = -(l - eL[k]) / (wi + wj + eA[k] * idt2) / l;
      if (damp > 0 && wi > 0 && wj > 0) {
        // Dashpot along the spring: remove part of this substep's stretch rate.
        const rate = ((x[i] - xp[i] - x[j] + xp[j]) * dx + (x[i + 1] - xp[i + 1] - x[j + 1] + xp[j + 1]) * dy + (x[i + 2] - xp[i + 2] - x[j + 2] + xp[j + 2]) * dz) / l;
        dl -= damp * rate / ((wi + wj) * l);
      }
      if (wi > 0) { x[i] += wi * dl * dx; x[i + 1] += wi * dl * dy; x[i + 2] += wi * dl * dz; } else { imp[i] += dl * dx; imp[i + 1] += dl * dy; imp[i + 2] += dl * dz; }
      if (wj > 0) { x[j] -= wj * dl * dx; x[j + 1] -= wj * dl * dy; x[j + 2] -= wj * dl * dz; } else { imp[j] -= dl * dx; imp[j + 1] -= dl * dy; imp[j + 2] -= dl * dz; }
    }
  }

  // ---- Rigid bodies (skull, mandible) -------------------------------------------------------
  function setR(b) {
    const qx = b.quat[0], qy = b.quat[1], qz = b.quat[2], qw = b.quat[3], R = b.R;
    R[0] = 1 - 2 * (qy * qy + qz * qz); R[1] = 2 * (qx * qy - qz * qw); R[2] = 2 * (qx * qz + qy * qw);
    R[3] = 2 * (qx * qy + qz * qw); R[4] = 1 - 2 * (qx * qx + qz * qz); R[5] = 2 * (qy * qz - qx * qw);
    R[6] = 2 * (qx * qz - qy * qw); R[7] = 2 * (qy * qz + qx * qw); R[8] = 1 - 2 * (qx * qx + qy * qy);
  }
  function rotateBy(b, tx, ty, tz) {
    // q <- q + 0.5 [t, 0] q
    const q = b.quat, qx = q[0], qy = q[1], qz = q[2], qw = q[3];
    q[0] += 0.5 * (tx * qw + ty * qz - tz * qy);
    q[1] += 0.5 * (ty * qw + tz * qx - tx * qz);
    q[2] += 0.5 * (tz * qw + tx * qy - ty * qx);
    q[3] += 0.5 * (-tx * qx - ty * qy - tz * qz);
    const l = 1 / Math.hypot(q[0], q[1], q[2], q[3]);
    q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l;
    setR(b);
  }
  // World-space I^-1 applied to a torque-like vector.
  const tv = [0, 0, 0];
  function applyIinv(b, tx, ty, tz) {
    const R = b.R, I = b.Iinv;
    const bx = R[0] * tx + R[3] * ty + R[6] * tz, by = R[1] * tx + R[4] * ty + R[7] * tz, bz = R[2] * tx + R[5] * ty + R[8] * tz;
    const ox = I[0] * bx + I[1] * by + I[2] * bz, oy = I[3] * bx + I[4] * by + I[5] * bz, oz = I[6] * bx + I[7] * by + I[8] * bz;
    tv[0] = R[0] * ox + R[1] * oy + R[2] * oz; tv[1] = R[3] * ox + R[4] * oy + R[5] * oz; tv[2] = R[6] * ox + R[7] * oy + R[8] * oz;
    return tv;
  }
  function syncNodes(b) {
    const ids = b.ids, q = b.q, R = b.R, cx = b.c[0], cy = b.c[1], cz = b.c[2];
    for (let k = 0; k < ids.length; k++) {
      const o = ids[k] * 3, k3 = k * 3, ux = q[k3], uy = q[k3 + 1], uz = q[k3 + 2];
      x[o] = cx + R[0] * ux + R[1] * uy + R[2] * uz;
      x[o + 1] = cy + R[3] * ux + R[4] * uy + R[5] * uz;
      x[o + 2] = cz + R[6] * ux + R[7] * uy + R[8] * uz;
    }
  }
  function predictBodies(dt) {
    for (const b of bones) {
      if (!b.heavy) continue;
      b.cPrev[0] = b.c[0]; b.cPrev[1] = b.c[1]; b.cPrev[2] = b.c[2];
      b.qPrev[0] = b.quat[0]; b.qPrev[1] = b.quat[1]; b.qPrev[2] = b.quat[2]; b.qPrev[3] = b.quat[3];
      b.vel[2] -= P.gravity * dt;
      b.c[0] += b.vel[0] * dt; b.c[1] += b.vel[1] * dt; b.c[2] += b.vel[2] * dt;
      rotateBy(b, b.om[0] * dt, b.om[1] * dt, b.om[2] * dt);
      syncNodes(b);
    }
  }
  // Tissue and glove impulses gathered on the body's nodes during the sweeps move the body as a whole.
  function applyImpulses() {
    for (const b of bones) {
      if (!b.heavy) continue;
      const ids = b.ids;
      let px = 0, py = 0, pz = 0, lx = 0, ly = 0, lz = 0;
      for (let k = 0; k < ids.length; k++) {
        const o = ids[k] * 3;
        const ix = imp[o], iy = imp[o + 1], iz = imp[o + 2];
        if (ix === 0 && iy === 0 && iz === 0) continue;
        const rx = x[o] - b.c[0], ry = x[o + 1] - b.c[1], rz = x[o + 2] - b.c[2];
        px += ix; py += iy; pz += iz;
        lx += ry * iz - rz * iy; ly += rz * ix - rx * iz; lz += rx * iy - ry * ix;
        imp[o] = imp[o + 1] = imp[o + 2] = 0;
      }
      const cr = b.carry, r = (P.addedMass * b.Madj) / (b.M + P.addedMass * b.Madj), k1 = 1 - r;
      px += cr[0]; py += cr[1]; pz += cr[2]; lx += cr[3]; ly += cr[4]; lz += cr[5];
      cr[0] = px * r; cr[1] = py * r; cr[2] = pz * r; cr[3] = lx * r; cr[4] = ly * r; cr[5] = lz * r;
      b.c[0] += k1 * px / b.M; b.c[1] += k1 * py / b.M; b.c[2] += k1 * pz / b.M;
      const t = applyIinv(b, lx * k1, ly * k1, lz * k1);
      rotateBy(b, t[0], t[1], t[2]);
    }
  }
  function solveJoints(dt) {
    const idt2 = 1 / (dt * dt);
    const A = bones[0], B = bones[1];
    for (const e of joints) {
      const ka = localIdx[e.i] * 3, kb = localIdx[e.j] * 3;
      let R = A.R, q = A.q;
      const rax = R[0] * q[ka] + R[1] * q[ka + 1] + R[2] * q[ka + 2], ray = R[3] * q[ka] + R[4] * q[ka + 1] + R[5] * q[ka + 2], raz = R[6] * q[ka] + R[7] * q[ka + 1] + R[8] * q[ka + 2];
      R = B.R; q = B.q;
      const rbx = R[0] * q[kb] + R[1] * q[kb + 1] + R[2] * q[kb + 2], rby = R[3] * q[kb] + R[4] * q[kb + 1] + R[5] * q[kb + 2], rbz = R[6] * q[kb] + R[7] * q[kb + 1] + R[8] * q[kb + 2];
      let dx = A.c[0] + rax - B.c[0] - rbx, dy = A.c[1] + ray - B.c[1] - rby, dz = A.c[2] + raz - B.c[2] - rbz;
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
      const C = l - e.L;
      if (e.mat === MAT.OCCL && C > 0) continue; // teeth only push
      dx /= l; dy /= l; dz /= l;
      // Generalised inverse masses along the spring.
      let cx = ray * dz - raz * dy, cy = raz * dx - rax * dz, cz = rax * dy - ray * dx;
      let t = applyIinv(A, cx, cy, cz);
      const wA = 1 / A.M + cx * t[0] + cy * t[1] + cz * t[2];
      const tax = t[0], tay = t[1], taz = t[2];
      cx = rby * dz - rbz * dy; cy = rbz * dx - rbx * dz; cz = rbx * dy - rby * dx;
      t = applyIinv(B, cx, cy, cz);
      const wB = 1 / B.M + cx * t[0] + cy * t[1] + cz * t[2];
      const dl = -C / (wA + wB + e.a * idt2);
      e.f = -dl * idt2;
      A.c[0] += dl * dx / A.M; A.c[1] += dl * dy / A.M; A.c[2] += dl * dz / A.M;
      B.c[0] -= dl * dx / B.M; B.c[1] -= dl * dy / B.M; B.c[2] -= dl * dz / B.M;
      const tbx = t[0], tby = t[1], tbz = t[2];
      rotateBy(A, tax * dl, tay * dl, taz * dl);
      rotateBy(B, -tbx * dl, -tby * dl, -tbz * dl);
    }
  }
  function finishBodies(dt) {
    const s = Math.min(1, dt / 0.0015);
    for (const b of bones) {
      if (!b.heavy) continue;
      syncNodes(b);
      const vx = (b.c[0] - b.cPrev[0]) / dt, vy = (b.c[1] - b.cPrev[1]) / dt, vz = (b.c[2] - b.cPrev[2]) / dt;
      b.acc[0] += s * ((vx - b.vel[0]) / dt - b.acc[0]); b.acc[1] += s * ((vy - b.vel[1]) / dt - b.acc[1]); b.acc[2] += s * ((vz - b.vel[2]) / dt - b.acc[2]);
      b.vel[0] = vx; b.vel[1] = vy; b.vel[2] = vz;
      // omega from dq = q * conj(qPrev)
      const q = b.quat, p = b.qPrev;
      let dqx = p[3] * q[0] - q[3] * p[0] - (q[1] * p[2] - q[2] * p[1]);
      let dqy = p[3] * q[1] - q[3] * p[1] - (q[2] * p[0] - q[0] * p[2]);
      let dqz = p[3] * q[2] - q[3] * p[2] - (q[0] * p[1] - q[1] * p[0]);
      const dqw = q[3] * p[3] + q[0] * p[0] + q[1] * p[1] + q[2] * p[2];
      const sg = (dqw >= 0 ? 2 : -2) / dt;
      const wx = dqx * sg, wy = dqy * sg, wz = dqz * sg;
      b.alpha[0] += s * ((wx - b.om[0]) / dt - b.alpha[0]); b.alpha[1] += s * ((wy - b.om[1]) / dt - b.alpha[1]); b.alpha[2] += s * ((wz - b.om[2]) / dt - b.alpha[2]);
      // The braced neck also damps the skull's swing (muscles are strong dampers); the jaw only sees air drag.
      const keep = Math.max(0, 1 - (P.drag + (b === bones[0] ? P.headDamp * P.limp : 0)) * dt);
      b.om[0] = wx * keep; b.om[1] = wy * keep; b.om[2] = wz * keep;
      b.vel[0] *= keep; b.vel[1] *= keep; b.vel[2] *= keep;
    }
  }

  function matchBones(dt, last) {
    for (const b of bones) {
      const ids = b.ids, q = b.q, n = ids.length;
      if (!n || b.heavy) continue;
      let cx = 0, cy = 0, cz = 0;
      for (let k = 0; k < n; k++) { const i = ids[k], m = mass[i], o = i * 3; cx += m * x[o]; cy += m * x[o + 1]; cz += m * x[o + 2]; }
      cx /= b.M; cy /= b.M; cz /= b.M;
      let a00 = 0, a01 = 0, a02 = 0, a10 = 0, a11 = 0, a12 = 0, a20 = 0, a21 = 0, a22 = 0;
      for (let k = 0; k < n; k++) {
        const i = ids[k], m = mass[i], o = i * 3, k3 = k * 3;
        const px = m * (x[o] - cx), py = m * (x[o + 1] - cy), pz = m * (x[o + 2] - cz);
        const qx = q[k3], qy = q[k3 + 1], qz = q[k3 + 2];
        a00 += px * qx; a01 += px * qy; a02 += px * qz;
        a10 += py * qx; a11 += py * qy; a12 += py * qz;
        a20 += pz * qx; a21 += pz * qy; a22 += pz * qz;
      }
      // Rotation nearest to A (Mueller et al. 2016), warm-started from the last substep.
      let qx = b.quat[0], qy = b.quat[1], qz = b.quat[2], qw = b.quat[3];
      const R = b.R;
      for (let it = 0; it < 4; it++) {
        const r00 = 1 - 2 * (qy * qy + qz * qz), r01 = 2 * (qx * qy - qz * qw), r02 = 2 * (qx * qz + qy * qw);
        const r10 = 2 * (qx * qy + qz * qw), r11 = 1 - 2 * (qx * qx + qz * qz), r12 = 2 * (qy * qz - qx * qw);
        const r20 = 2 * (qx * qz - qy * qw), r21 = 2 * (qy * qz + qx * qw), r22 = 1 - 2 * (qx * qx + qy * qy);
        // omega = sum_k r_k x a_k / |sum_k r_k . a_k| over columns.
        let ox = (r10 * a20 - r20 * a10) + (r11 * a21 - r21 * a11) + (r12 * a22 - r22 * a12);
        let oy = (r20 * a00 - r00 * a20) + (r21 * a01 - r01 * a21) + (r22 * a02 - r02 * a22);
        let oz = (r00 * a10 - r10 * a00) + (r01 * a11 - r11 * a01) + (r02 * a12 - r12 * a02);
        const den = 1 / (Math.abs(r00 * a00 + r10 * a10 + r20 * a20 + r01 * a01 + r11 * a11 + r21 * a21 + r02 * a02 + r12 * a12 + r22 * a22) + 1e-12);
        ox *= den; oy *= den; oz *= den;
        const ang = Math.sqrt(ox * ox + oy * oy + oz * oz);
        if (ang < 1e-9) break;
        const s = Math.sin(ang * 0.5) / ang, cw = Math.cos(ang * 0.5);
        const dx = ox * s, dy = oy * s, dz = oz * s;
        const nx = cw * qx + dx * qw + dy * qz - dz * qy;
        const ny = cw * qy + dy * qw + dz * qx - dx * qz;
        const nz = cw * qz + dz * qw + dx * qy - dy * qx;
        const nw = cw * qw - dx * qx - dy * qy - dz * qz;
        const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + nw * nw);
        qx = nx * l; qy = ny * l; qz = nz * l; qw = nw * l;
      }
      b.quat[0] = qx; b.quat[1] = qy; b.quat[2] = qz; b.quat[3] = qw;
      R[0] = 1 - 2 * (qy * qy + qz * qz); R[1] = 2 * (qx * qy - qz * qw); R[2] = 2 * (qx * qz + qy * qw);
      R[3] = 2 * (qx * qy + qz * qw); R[4] = 1 - 2 * (qx * qx + qz * qz); R[5] = 2 * (qy * qz - qx * qw);
      R[6] = 2 * (qx * qz - qy * qw); R[7] = 2 * (qy * qz + qx * qw); R[8] = 1 - 2 * (qx * qx + qy * qy);
      for (let k = 0; k < n; k++) {
        const o = ids[k] * 3, k3 = k * 3;
        const ux = q[k3], uy = q[k3 + 1], uz = q[k3 + 2];
        x[o] = cx + R[0] * ux + R[1] * uy + R[2] * uz;
        x[o + 1] = cy + R[3] * ux + R[4] * uy + R[5] * uz;
        x[o + 2] = cz + R[6] * ux + R[7] * uy + R[8] * uz;
      }
      if (!last) continue;
      // Kinematics for the read-outs, lightly low-passed.
      const s = Math.min(1, dt / 0.0015);
      const vx = (cx - b.c[0]) / dt, vy = (cy - b.c[1]) / dt, vz = (cz - b.c[2]) / dt;
      b.acc[0] += s * ((vx - b.vel[0]) / dt - b.acc[0]); b.acc[1] += s * ((vy - b.vel[1]) / dt - b.acc[1]); b.acc[2] += s * ((vz - b.vel[2]) / dt - b.acc[2]);
      b.vel[0] = vx; b.vel[1] = vy; b.vel[2] = vz;
      b.c[0] = cx; b.c[1] = cy; b.c[2] = cz;
      // Angular velocity from R R_prev^T.
      const Q = b.RPrev;
      const wx = 0.5 * ((R[6] * Q[3] + R[7] * Q[4] + R[8] * Q[5]) - (R[3] * Q[6] + R[4] * Q[7] + R[5] * Q[8])) / dt;
      const wy = 0.5 * ((R[0] * Q[6] + R[1] * Q[7] + R[2] * Q[8]) - (R[6] * Q[0] + R[7] * Q[1] + R[8] * Q[2])) / dt;
      const wz = 0.5 * ((R[3] * Q[0] + R[4] * Q[1] + R[5] * Q[2]) - (R[0] * Q[3] + R[1] * Q[4] + R[2] * Q[5])) / dt;
      b.alpha[0] += s * ((wx - b.om[0]) / dt - b.alpha[0]); b.alpha[1] += s * ((wy - b.om[1]) / dt - b.alpha[1]); b.alpha[2] += s * ((wz - b.om[2]) / dt - b.alpha[2]);
      b.om[0] = wx; b.om[1] = wy; b.om[2] = wz;
      for (let c = 0; c < 9; c++) Q[c] = R[c];
    }
  }

  // Clearance between a sphere and the nearest node (m, negative when overlapping).
  function sphereGap(s) {
    let best = 1e9;
    const p = s.p;
    for (let i = 0; i < N; i++) {
      const o = i * 3, dx = x[o] - p[0], dy = x[o + 1] - p[1], dz = x[o + 2] - p[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < best) best = d2;
    }
    return Math.sqrt(best) - s.r;
  }

  function contact(dt) {
    const idt2 = 1 / (dt * dt);
    for (const s of spheres) {
      s.f[0] = s.f[1] = s.f[2] = 0; s.deep = -1; s.deepPen = 0;
      if (!s.active) { s.force *= 0.5; continue; }
      const r = s.r, r2 = r * r, p = s.p;
      for (let i = 0; i < N; i++) {
        const o = i * 3;
        const dx = x[o] - p[0], dy = x[o + 1] - p[1], dz = x[o + 2] - p[2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r2) continue;
        const d = Math.sqrt(d2) || 1e-9, pen = r - d;
        const nx = dx / d, ny = dy / d, nz = dz / d;
        // Padding stiffens as it compresses.
        const k = P.kContact * (1 + pen / 0.01);
        const dl = pen / (w[i] + s.w + idt2 / k);
        if (w[i] > 0) { x[o] += w[i] * dl * nx; x[o + 1] += w[i] * dl * ny; x[o + 2] += w[i] * dl * nz; } else { imp[o] += dl * nx; imp[o + 1] += dl * ny; imp[o + 2] += dl * nz; }
        p[0] -= s.w * dl * nx; p[1] -= s.w * dl * ny; p[2] -= s.w * dl * nz;
        const f = dl * idt2;
        s.f[0] -= f * nx; s.f[1] -= f * ny; s.f[2] -= f * nz;
        if (pen > s.deepPen) { s.deepPen = pen; s.deep = i; }
      }
      // Contact force for the read-out, averaged over about half a millisecond.
      s.force += Math.min(1, dt / 0.0005) * (Math.hypot(s.f[0], s.f[1], s.f[2]) - s.force);
    }
  }

  function step(dt) {
    const gdt = P.gravity * dt;
    for (let i = 0; i < N; i++) {
      if (w[i] === 0) continue;
      const o = i * 3;
      xp[o] = x[o]; xp[o + 1] = x[o + 1]; xp[o + 2] = x[o + 2];
      v[o + 2] -= gdt;
      x[o] += v[o] * dt; x[o + 1] += v[o + 1] * dt; x[o + 2] += v[o + 2] * dt;
    }
    for (const s of spheres) {
      if (!s.active) continue;
      s.pp[0] = s.p[0]; s.pp[1] = s.p[1]; s.pp[2] = s.p[2];
      s.p[0] += s.v[0] * dt; s.p[1] += s.v[1] * dt; s.p[2] += s.v[2] * dt;
    }
    predictBodies(dt);
    contact(dt);
    solveTets(dt);
    // The stiff, low-count part (cartilage, braced muscle, rigid bones) gets a few passes of its own.
    for (let it = 0; it < P.jointIters; it++) { solveEdges(dt); matchBones(dt, it === P.jointIters - 1); }
    applyImpulses();
    for (let it = 0; it < P.jointIters; it++) solveJoints(dt);
    finishBodies(dt);
    const keep = Math.max(0, 1 - P.drag * dt), idt = 1 / dt;
    for (let i = 0; i < N; i++) {
      if (w[i] === 0) continue;
      const o = i * 3;
      v[o] = (x[o] - xp[o]) * idt * keep; v[o + 1] = (x[o + 1] - xp[o + 1]) * idt * keep; v[o + 2] = (x[o + 2] - xp[o + 2]) * idt * keep;
    }
    for (const s of spheres) {
      if (!s.active) continue;
      s.v[0] = (s.p[0] - s.pp[0]) * idt; s.v[1] = (s.p[1] - s.pp[1]) * idt; s.v[2] = (s.p[2] - s.pp[2]) * idt;
    }
  }

  // Per-node strain (0..1-ish) and per-node elastic force magnitude (N), for colouring. One pass over the tets.
  const nodeStrain = new Float32Array(N), nodeForce = new Float32Array(N), nodeW = new Float32Array(N);
  const fx = new Float64Array(N * 3);
  function measure() {
    nodeStrain.fill(0); nodeW.fill(0); fx.fill(0);
    let minJ = 1e9, inv = 0;
    for (let k = 0; k < T; k++) {
      const o4 = k * 4, a = tet[o4], b = tet[o4 + 1], c = tet[o4 + 2], d = tet[o4 + 3];
      const o = k * 9;
      const d0 = Dinv[o], d1 = Dinv[o + 1], d2 = Dinv[o + 2], d3 = Dinv[o + 3], d4 = Dinv[o + 4], d5 = Dinv[o + 5], d6 = Dinv[o + 6], d7 = Dinv[o + 7], d8 = Dinv[o + 8];
      const ax = x[a], ay = x[a + 1], az = x[a + 2];
      const e0 = x[b] - ax, e1 = x[b + 1] - ay, e2 = x[b + 2] - az, e3 = x[c] - ax, e4 = x[c + 1] - ay, e5 = x[c + 2] - az, e6 = x[d] - ax, e7 = x[d + 1] - ay, e8 = x[d + 2] - az;
      const f00 = e0 * d0 + e3 * d3 + e6 * d6, f01 = e0 * d1 + e3 * d4 + e6 * d7, f02 = e0 * d2 + e3 * d5 + e6 * d8;
      const f10 = e1 * d0 + e4 * d3 + e7 * d6, f11 = e1 * d1 + e4 * d4 + e7 * d7, f12 = e1 * d2 + e4 * d5 + e7 * d8;
      const f20 = e2 * d0 + e5 * d3 + e8 * d6, f21 = e2 * d1 + e5 * d4 + e8 * d7, f22 = e2 * d2 + e5 * d5 + e8 * d8;
      const c00 = f11 * f22 - f12 * f21, c01 = f12 * f20 - f10 * f22, c02 = f10 * f21 - f11 * f20;
      const c10 = f02 * f21 - f01 * f22, c11 = f00 * f22 - f02 * f20, c12 = f01 * f20 - f00 * f21;
      const c20 = f01 * f12 - f02 * f11, c21 = f02 * f10 - f00 * f12, c22 = f00 * f11 - f01 * f10;
      const J = f00 * c00 + f01 * c01 + f02 * c02;
      if (J < minJ) minJ = J;
      if (J <= 0) inv++;
      const I1 = f00 * f00 + f01 * f01 + f02 * f02 + f10 * f10 + f11 * f11 + f12 * f12 + f20 * f20 + f21 * f21 + f22 * f22;
      // Distortion: isochoric stretch energy plus volume change.
      const s = Math.sqrt(Math.max(0, I1 / Math.cbrt(Math.max(J * J, 1e-4)) - 3)) + Math.abs(J - 1);
      const vw = vol[k];
      for (let j = 0; j < 4; j++) { const i = tn[o4 + j]; nodeStrain[i] += s * vw; nodeW[i] += vw; }
      // Elastic nodal forces: P = mu F + lam (J - gamma) cof F, f = -V P Dinv^T.
      const mu = aD[k] > 0 ? 1 / (aD[k] * vw) : 0, lam = 1 / (aH[k] * vw);
      if (tmat[k] === 9 && J > gam[k]) continue;
      const ph = lam * (J - gam[k]);
      const p00 = mu * f00 + ph * c00, p01 = mu * f01 + ph * c01, p02 = mu * f02 + ph * c02;
      const p10 = mu * f10 + ph * c10, p11 = mu * f11 + ph * c11, p12 = mu * f12 + ph * c12;
      const p20 = mu * f20 + ph * c20, p21 = mu * f21 + ph * c21, p22 = mu * f22 + ph * c22;
      const hbx = -vw * (p00 * d0 + p01 * d1 + p02 * d2), hby = -vw * (p10 * d0 + p11 * d1 + p12 * d2), hbz = -vw * (p20 * d0 + p21 * d1 + p22 * d2);
      const hcx = -vw * (p00 * d3 + p01 * d4 + p02 * d5), hcy = -vw * (p10 * d3 + p11 * d4 + p12 * d5), hcz = -vw * (p20 * d3 + p21 * d4 + p22 * d5);
      const hdx = -vw * (p00 * d6 + p01 * d7 + p02 * d8), hdy = -vw * (p10 * d6 + p11 * d7 + p12 * d8), hdz = -vw * (p20 * d6 + p21 * d7 + p22 * d8);
      fx[b] += hbx; fx[b + 1] += hby; fx[b + 2] += hbz; fx[c] += hcx; fx[c + 1] += hcy; fx[c + 2] += hcz; fx[d] += hdx; fx[d + 1] += hdy; fx[d + 2] += hdz;
      fx[a] -= hbx + hcx + hdx; fx[a + 1] -= hby + hcy + hdy; fx[a + 2] -= hbz + hcz + hdz;
    }
    let ke = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      nodeStrain[i] = nodeW[i] > 0 ? nodeStrain[i] / nodeW[i] : 0;
      nodeForce[i] = Math.hypot(fx[o], fx[o + 1], fx[o + 2]);
    }
    // Jaw joint springs load the bone where they attach.
    for (const e of joints) { const f = Math.abs(e.f || 0); nodeForce[e.i] += f; nodeForce[e.j] += f; }
    for (let i = 0; i < N; i++) {
      const o = i * 3;
      if (w[i] > 0) ke += 0.5 * mass[i] * (v[o] * v[o] + v[o + 1] * v[o + 1] + v[o + 2] * v[o + 2]);
    }
    stats.minJ = minJ; stats.inverted = inv; stats.ke = ke;
    return stats;
  }

  // Brain centre of mass relative to the skull, in skull axes (m).
  function brainShift(out) {
    let cx = 0, cy = 0, cz = 0;
    for (const i of brainIds) { const m = mass[i], o = i * 3; cx += m * x[o]; cy += m * x[o + 1]; cz += m * x[o + 2]; }
    const s = bones[0], R = s.R;
    const dx = cx / brainM - s.c[0], dy = cy / brainM - s.c[1], dz = cz / brainM - s.c[2];
    const rx = brainRest[0] - s.c0[0], ry = brainRest[1] - s.c0[1], rz = brainRest[2] - s.c0[2];
    out[0] = R[0] * dx + R[3] * dy + R[6] * dz - rx; out[1] = R[1] * dx + R[4] * dy + R[7] * dz - ry; out[2] = R[2] * dx + R[5] * dy + R[8] * dz - rz;
    return out;
  }
  // Where a rest-pose point attached to bone a sits, expressed in bone b's rest axes, minus its rest place.
  function relativeShift(a, b, pt, out) {
    const A = bones[a], B = bones[b];
    const ux = pt[0] - A.c0[0], uy = pt[1] - A.c0[1], uz = pt[2] - A.c0[2];
    const wx = A.c[0] + A.R[0] * ux + A.R[1] * uy + A.R[2] * uz - B.c[0];
    const wy = A.c[1] + A.R[3] * ux + A.R[4] * uy + A.R[5] * uz - B.c[1];
    const wz = A.c[2] + A.R[6] * ux + A.R[7] * uy + A.R[8] * uz - B.c[2];
    const R = B.R;
    out[0] = R[0] * wx + R[3] * wy + R[6] * wz - (pt[0] - B.c0[0]);
    out[1] = R[1] * wx + R[4] * wy + R[7] * wz - (pt[1] - B.c0[1]);
    out[2] = R[2] * wx + R[5] * wy + R[8] * wz - (pt[2] - B.c0[2]);
    return out;
  }
  function boneAngle(b) { return 2 * Math.acos(Math.min(1, Math.abs(bones[b].quat[3]))); }
  // Column-major mat4 carrying rest-pose points of bone b to where the bone is now.
  function boneMat4(b, out) {
    const B = bones[b], R = B.R, c0 = B.c0, c = B.c;
    out[0] = R[0]; out[1] = R[3]; out[2] = R[6]; out[3] = 0;
    out[4] = R[1]; out[5] = R[4]; out[6] = R[7]; out[7] = 0;
    out[8] = R[2]; out[9] = R[5]; out[10] = R[8]; out[11] = 0;
    out[12] = c[0] - (R[0] * c0[0] + R[1] * c0[1] + R[2] * c0[2]);
    out[13] = c[1] - (R[3] * c0[0] + R[4] * c0[1] + R[5] * c0[2]);
    out[14] = c[2] - (R[6] * c0[0] + R[7] * c0[1] + R[8] * c0[2]);
    out[15] = 1;
    return out;
  }
  // Display meshes ride the tets: per vertex one tet and barycentric weights.
  function makeEmbedding(tetB64, baryB64) {
    const tbb = bytes(tetB64), bbb = bytes(baryB64);
    const et = new Uint16Array(tbb.buffer, 0, tbb.length >> 1), eb = new Float32Array(bbb.buffer, 0, bbb.length >> 2);
    const n = et.length, node = new Int32Array(n * 4), wt = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 4; j++) node[i * 4 + j] = tetAll[et[i] * 4 + j];
      wt[i * 4] = 1 - eb[i * 3] - eb[i * 3 + 1] - eb[i * 3 + 2]; wt[i * 4 + 1] = eb[i * 3]; wt[i * 4 + 2] = eb[i * 3 + 1]; wt[i * 4 + 3] = eb[i * 3 + 2];
    }
    return {
      n,
      positions(out) {
        for (let i = 0; i < n; i++) {
          const k = i * 4, a = node[k] * 3, b = node[k + 1] * 3, c = node[k + 2] * 3, d = node[k + 3] * 3;
          const wa = wt[k], wb = wt[k + 1], wc = wt[k + 2], wd = wt[k + 3];
          out[i * 3] = wa * x[a] + wb * x[b] + wc * x[c] + wd * x[d];
          out[i * 3 + 1] = wa * x[a + 1] + wb * x[b + 1] + wc * x[c + 1] + wd * x[d + 1];
          out[i * 3 + 2] = wa * x[a + 2] + wb * x[b + 2] + wc * x[c + 2] + wd * x[d + 2];
        }
      },
      // Node scalar field -> vertices (weights clamped so extrapolated vertices stay sane).
      scalar(field, out, gain, blend) {
        for (let i = 0; i < n; i++) {
          const k = i * 4;
          const s = Math.max(field[node[k]], field[node[k + 1]], field[node[k + 2]], field[node[k + 3]]) * 0.4
            + (field[node[k]] + field[node[k + 1]] + field[node[k + 2]] + field[node[k + 3]]) * 0.15;
          out[i] += blend * (Math.min(1, Math.max(0, s - 0.06) * gain) - out[i]);
        }
      },
    };
  }
  // Stop all motion where it is (used when the entry puts the solver to sleep).
  function freeze() {
    v.fill(0);
    for (const b of bones) { b.vel.fill(0); b.om.fill(0); b.acc.fill(0); b.alpha.fill(0); if (b.carry) b.carry.fill(0); }
  }
  function addSphere(r, m) {
    const s = { r, w: 1 / m, p: [0, 0, 0], pp: [0, 0, 0], v: [0, 0, 0], f: [0, 0, 0], force: 0, active: false, deep: -1, deepPen: 0 };
    spheres.push(s);
    return s;
  }

  return { N, T, E, joints, HEAVY, X0, sphereGap, makeEmbedding, x, v, w, mass, nodeBone, bones, spheres, P, stats, nodeStrain, nodeForce, tet, tmat,
    reset, step, freeze, measure, setMaterials, brainShift, relativeShift, boneAngle, boneMat4, addSphere };
}

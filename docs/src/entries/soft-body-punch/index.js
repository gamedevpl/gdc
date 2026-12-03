// Playable Entry #47: Soft-Body Punch — box a big man's face and watch the hit travel through him.
// WebGPU path (auto when navigator.gpu is available): ~6 mm tetrahedral head (~31.6k nodes, ~150k live tets)
// solved live on GPU via 8-color Vertex Block Descent (fem-wgpu.js) + zero-copy high-res rendering,
// live Marching-Tetrahedra anatomical cross-section, peak-stress memory, 3D motion trails,
// deformable padded gloves, and inertial sweat/saliva spray (face-renderer-wgpu.js).
// CPU fallback (WebGL2 + fem.js, 12 mm, 20k tets): boots instantly and stays available via [E] or
// whenever WebGPU is unavailable.
import { clamp, lerp, mulMat4, cameraBasisFromOrbit } from "../../gl-utils.js";
import { projectToScreen, drawBanner, drawMobilePill, drawWorldPill } from "../../studio-gl.js";
import { FACE } from "./face-data.js";
import { FEM } from "./fem-data.js";
import { createFem } from "./fem.js";
import { createFaceRenderer, xfEllipsoid, modelToWorld, WORLD_SCALE } from "./face-renderer.js";
import { createWebGpuFem } from "./fem-wgpu.js?v=25";
import { createWebGpuFaceRenderer } from "./face-renderer-wgpu.js?v=25";

function b64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function i16ToMetres(s) {
  const b = b64(s);
  const src = new Int16Array(b.buffer, 0, b.length >> 1);
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i++) out[i] = src[i] / 100000;
  return out;
}
function u16(s) {
  const b = b64(s);
  return new Uint16Array(b.buffer, 0, b.length >> 1);
}

function computeNormals(pos, idx, out) {
  out.fill(0);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
    const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz;
    out[b] += nx; out[b + 1] += ny; out[b + 2] += nz;
    out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
    out[i] /= l; out[i + 1] /= l; out[i + 2] /= l;
  }
}

// Rotation matrix (row-major 3x3) from an axis-angle vector.
function rodrigues(v, out) {
  const a = Math.hypot(v[0], v[1], v[2]);
  if (a < 1e-9) { out[0] = 1; out[1] = 0; out[2] = 0; out[3] = 0; out[4] = 1; out[5] = 0; out[6] = 0; out[7] = 0; out[8] = 1; return out; }
  const x = v[0] / a, y = v[1] / a, z = v[2] / a, c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  out[0] = t * x * x + c; out[1] = t * x * y - s * z; out[2] = t * x * z + s * y;
  out[3] = t * x * y + s * z; out[4] = t * y * y + c; out[5] = t * y * z - s * x;
  out[6] = t * x * z - s * y; out[7] = t * y * z + s * x; out[8] = t * z * z + c;
  return out;
}
// Column-major mat4 for x' = pivot + R (x - pivot) + d.
function rigidMat(R, pivot, d) {
  const tx = pivot[0] - (R[0] * pivot[0] + R[1] * pivot[1] + R[2] * pivot[2]) + d[0];
  const ty = pivot[1] - (R[3] * pivot[0] + R[4] * pivot[1] + R[5] * pivot[2]) + d[1];
  const tz = pivot[2] - (R[6] * pivot[0] + R[7] * pivot[1] + R[8] * pivot[2]) + d[2];
  return new Float32Array([R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, tx, ty, tz, 1]);
}

const DT_CONTACT = 0.00025;     // CPU contact substep (4 kHz)
const DT_FREE = 0.001;          // CPU free substep (1 kHz)
const DT_GPU_CONTACT = 0.00025; // GPU 6 mm contact substep (4 kHz)
const DT_GPU_FREE = 0.00038;    // GPU 6 mm free substep (~2.6 kHz, zero inversions!)
const BT_IMPACT_SCALE = 0.015;  // 66x cinema Phantom-camera slow-mo (~2000 fps -> 30 fps)
const BT_TAIL_SCALE = 0.12;     // smooth settle speed after impact shockwave completes
const AUTO_IMPACT_SCALE = 0.05; // 20x auto slow-mo on impact
const GLOVE_R = 0.06;
const PIVOT = [0, -0.03, -0.055];
const PUNCH = {
  jab: { speed: 6.0, mass: 1.3, windup: 0.06 },
  hook: { speed: 7.5, mass: 2.5, windup: 0.13 },
  upper: { speed: 7.5, mass: 2.2, windup: 0.13 },
};
const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// Cross-section presets (model space: x = his left, y = forward, z = up).
const SLICE_PRESETS = [
  null,
  { id: "sagittal", labelEn: "Slice: X Mid [C]", labelPl: "Przekrój: Bok X [C]", normal: [1, 0, 0], defaultOff: 0.004, min: -0.085, max: 0.085 },
  { id: "coronal",  labelEn: "Slice: Y Face [C]", labelPl: "Przekrój: Twarz Y [C]", normal: [0, 1, 0], defaultOff: 0.026, min: -0.085, max: 0.095 },
  { id: "axial",    labelEn: "Slice: Z Brain [C]", labelPl: "Przekrój: Mózg Z [C]", normal: [0, 0, 1], defaultOff: 0.032, min: -0.140, max: 0.110 },
];

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  // ---- CPU fallback Data & Renderer (instant startup, 0 ms wait) --------------------------
  const P = i16ToMetres(FACE.skinPos);
  const n = P.length / 3;
  const idx = u16(FACE.skinIdx);
  const paint = b64(FACE.skinPaint);
  const bonePos = i16ToMetres(FACE.bonePos);
  const boneIdx = u16(FACE.boneIdx);
  const bonePart = b64(FACE.bonePart);
  const boneNorm = new Float32Array(bonePos.length);
  computeNormals(bonePos, boneIdx, boneNorm);
  const brainP = i16ToMetres(FACE.brainPos);
  const brainIdx = u16(FACE.brainIdx);

  const fem = createFem(FEM);
  const skinEmb = fem.makeEmbedding(FEM.skinTet, FEM.skinBary);
  const brainEmb = fem.makeEmbedding(FEM.brainTet, FEM.brainBary);
  const nBone = bonePos.length / 3;
  const boneNode = new Int32Array(nBone);
  {
    const byBone = Array.from({ length: 10 }, () => []);
    for (let i = 0; i < fem.N; i++) if (fem.nodeBone[i]) byBone[fem.nodeBone[i]].push(i);
    for (let v = 0; v < nBone; v++) {
      const list = byBone[bonePart[v] + 1];
      let best = list[0] || 0, bd = 1e9;
      const x = bonePos[v * 3], y = bonePos[v * 3 + 1], z = bonePos[v * 3 + 2];
      for (const i of list) {
        const dx = fem.X0[i * 3] - x, dy = fem.X0[i * 3 + 1] - y, dz = fem.X0[i * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz;
        if (d < bd) { bd = d; best = i; }
      }
      boneNode[v] = best;
    }
  }

  const PAINT = [[0.94, 0.77, 0.62, 1], [0.50, 0.33, 0.19, 0], [0.78, 0.60, 0.50, 0.4], [0.66, 0.33, 0.33, 0.3], [0.36, 0.23, 0.13, 0]];
  const skinCol = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) skinCol.set(PAINT[paint[i]] || PAINT[0], i * 4);
  const renderer = createFaceRenderer(gl, { skinPos: P, skinIdx: idx, skinCol, bonePos, boneNorm, boneIdx, bonePart, boneTooth: b64(FACE.boneTooth), brainPos: brainP, brainIdx });

  // ---- WebGPU Engine State (upgrades seamlessly once adapter + fem-hi.bin.gz load) --------
  const urlParams = new URLSearchParams(location.search);
  const forceCpu = urlParams.get("engine") === "cpu";
  let gpuDevice = null;
  let gpuFem = null;
  let gpuRenderer = null;
  let gpuAvailable = false;
  let gpuLoading = !forceCpu && typeof navigator !== "undefined" && !!navigator.gpu;
  let gpuError = "";
  let gpuAdapterLabel = "";
  let useGpu = false;
  let isActive = true;
  let gpuSubmitMs = 0;

  // ---- Shared Simulation & View State -----------------------------------------------------
  const X = new Float32Array(P), NX = new Float32Array(n * 3), strain = new Float32Array(n);
  const BX = new Float32Array(brainP), BNX = new Float32Array(brainP.length), brainStrain = new Float32Array(brainP.length / 3);
  const boneLoad = new Float32Array(nBone);
  const partMats = Array.from({ length: 9 }, () => new Float32Array(IDENT));
  const R = new Float32Array(9);
  const hands = [mkHand(-1, 0), mkHand(1, 1)];
  function mkHand(side, slot) {
    return { side, slot, s: fem.addSphere(GLOVE_R, 2), phase: "guard", t: 0, realT: 0, contactT: 0, contactSimT: 0, fastMoved: false, statsDone: false, pos: [side * 0.13, 0.4, -0.1], from: [0, 0, 0], start: [0, 0, 0], dir: [0, 1, 0], type: "jab", mass: 2, speed: 6, peakF: 0, peakG: 0, contact: false, travelled: 0, reach: 0 };
  }
  let softOn = true, xray = false, slowMode = 2; // 0 off (1x), 1 auto, 2 bullet time (66x default ON)
  let sliceMode = 0; // 0 off, 1 sagittal X, 2 coronal Y, 3 axial Z
  let sliceOffset = 0.004;
  let peakMode = false; // persistent peak-stress heatmap + 3D motion trails
  let time = 0, acc = 0, shownScale = 1, flash = 0;
  let userInteracted = false, demoTimer = 1.2, demoStep = 0;
  let punches = 0, daze = 0, ko = 0, koCount = 0, flinch = 0;
  let queuedPunch = null;
  let awake = false, calm = 0, nearClock = 0, impactClock = 0, femMs = 1, dirty = true, frameNo = 0;
  const last = { type: "", forceKN: 0, g: 0, rot: 0, jawMm: 0, brainMm: 0, live: false };
  const cur = { jawMm: 0, brainMm: 0, rot: 0 };
  let bannerText = "", bannerColor = "#f97316", bannerTimer = 0;
  function setBanner(t, c = "#f97316", dur = 1.8) { bannerText = t; bannerColor = c; bannerTimer = dur; }
  let camModel = { f: [0, -1, 0], r: [1, 0, 0], up: [0, 0, 1], pos: [0, 0.8, 0.05] };
  let lastCam = null, lastAspect = 1.6, pointerRef = null;

  const defaultCam = { yaw: 0.30, pitch: 0.1, dist: 10.4, targetX: -1.15, targetY: 3.05, targetZ: 0.3, fovDeg: 40 };

  // 3D Motion Trails ring buffer (traces.py inspired: glove L/R, skull, jaw, brain, C1, C4, C7)
  const TRAIL_LEN = 72;
  const TRAIL_COLORS = [
    [0.98, 0.32, 0.24], // 0 glove L
    [0.98, 0.32, 0.24], // 1 glove R
    [0.99, 0.78, 0.28], // 2 skull COM
    [0.34, 0.92, 0.84], // 3 jaw chin
    [0.98, 0.54, 0.82], // 4 brain COM
    [0.58, 0.64, 0.98], // 5 C1
    [0.48, 0.56, 0.94], // 6 C4
    [0.38, 0.48, 0.90], // 7 C7
  ];
  const trails = TRAIL_COLORS.map(() => []);
  const trailVertsBuf = new Float32Array(4096 * 7);
  let trailVertCount = 0;

  function clearTrails() {
    for (const tr of trails) tr.length = 0;
    trailVertCount = 0;
  }

  function recordTrails() {
    if (!useGpu || !gpuFem) return;
    const pts = [
      hands[0].phase === "strike" ? hands[0].pos.slice() : null,
      hands[1].phase === "strike" ? hands[1].pos.slice() : null,
      gpuFem.bones[0].c.slice(),
      headBonePoint(1, [0, 0.07, -0.06]),
      [
        gpuFem.bones[0].c[0] + gpuFem.stats.brainShift[0],
        gpuFem.bones[0].c[1] + gpuFem.stats.brainShift[1],
        gpuFem.bones[0].c[2] + 0.02 + gpuFem.stats.brainShift[2],
      ],
      gpuFem.bones[2].c.slice(),
      gpuFem.bones[5].c.slice(),
      gpuFem.bones[8].c.slice(),
    ];
    for (let k = 0; k < trails.length; k++) {
      const tr = trails[k];
      if (pts[k]) {
        tr.push(pts[k]);
        if (tr.length > TRAIL_LEN) tr.shift();
      } else if (tr.length > 0 && frameNo % 2 === 0) {
        tr.shift();
      }
    }
  }

  function buildTrailVerts() {
    if (!peakMode && !xray) { trailVertCount = 0; return; }
    let vc = 0;
    for (let k = 0; k < trails.length; k++) {
      const tr = trails[k];
      if (tr.length < 2) continue;
      const col = TRAIL_COLORS[k];
      for (let i = 1; i < tr.length; i++) {
        if (vc + 2 > 4096) break;
        const a0 = ((i - 1) / tr.length) * 0.85;
        const a1 = (i / tr.length) * 0.85;
        const p0 = tr[i - 1], p1 = tr[i];
        const o0 = vc * 7;
        trailVertsBuf[o0 + 0] = p0[0]; trailVertsBuf[o0 + 1] = p0[1]; trailVertsBuf[o0 + 2] = p0[2];
        trailVertsBuf[o0 + 3] = col[0]; trailVertsBuf[o0 + 4] = col[1]; trailVertsBuf[o0 + 5] = col[2]; trailVertsBuf[o0 + 6] = a0;
        const o1 = (vc + 1) * 7;
        trailVertsBuf[o1 + 0] = p1[0]; trailVertsBuf[o1 + 1] = p1[1]; trailVertsBuf[o1 + 2] = p1[2];
        trailVertsBuf[o1 + 3] = col[0]; trailVertsBuf[o1 + 4] = col[1]; trailVertsBuf[o1 + 5] = col[2]; trailVertsBuf[o1 + 6] = a1;
        vc += 2;
      }
    }
    trailVertCount = vc;
  }

  function headBonePoint(bIdx, restPt) {
    const m = partMats[bIdx];
    const x = restPt[0], y = restPt[1], z = restPt[2];
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
    ];
  }

  // ---- Async WebGPU Initialization --------------------------------------------------------
  async function initWebGpu() {
    if (forceCpu || typeof navigator === "undefined" || !navigator.gpu) {
      gpuLoading = false;
      return;
    }
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (!adapter) throw new Error("No WebGPU adapter");
      gpuAdapterLabel = [adapter.info?.vendor, adapter.info?.architecture].filter(Boolean).join(" / ");
      gpuDevice = await adapter.requestDevice();
      const binUrl = new URL("./fem-hi.bin.gz", import.meta.url).href;
      gpuFem = await createWebGpuFem(gpuDevice, binUrl);
      gpuRenderer = createWebGpuFaceRenderer(gpuDevice, gl.canvas, gpuFem);
      gpuAvailable = true;
      gpuLoading = false;
      useGpu = true;
      gpuRenderer.setVisible(isActive);
      reset();
      setBanner(
        lastLang === "pl"
          ? `WEBGPU 6 mm · ${(gpuFem.T / 1000).toFixed(0)}k CZWOROŚC. NA ŻYWO`
          : `WEBGPU 6 mm · ${(gpuFem.T / 1000).toFixed(0)}k TETS LIVE`,
        "#22d3ee",
        2.2
      );
      requestHudRefresh?.();
    } catch (err) {
      gpuLoading = false;
      gpuAvailable = false;
      useGpu = false;
      gpuError = String(err?.message || err);
      requestHudRefresh?.();
    }
  }
  initWebGpu();

  function setLimp(on) {
    fem.P.limp = on ? 0.2 : 1;
    fem.setMaterials();
    if (gpuFem) {
      gpuFem.P.limp = on ? 0.30 : 1.0;
      gpuFem.P.discLimp = on ? 0.80 : 1.0;
    }
  }
  function wake() { awake = true; calm = 0; }
  function reset() {
    fem.reset();
    if (gpuFem) gpuFem.reset();
    setLimp(false);
    for (const h of hands) {
      h.phase = "guard"; h.t = 0; h.realT = 0; h.contactT = 0; h.contactSimT = 0; h.fastMoved = false; h.statsDone = false; h.contact = false; h.s.active = false;
      if (gpuFem) {
        const gg = gpuFem.gloves[h.slot];
        gg.active = false; gg.force = 0; gg.f = [0, 0, 0]; gg.peakPen = 0; gg.epoch++; gg.dirtyUpload = true;
      }
    }
    punches = 0; daze = 0; ko = 0; koCount = 0; flinch = 0; queuedPunch = null; shownScale = 1; acc = 0; nearClock = 0; impactClock = 0;
    last.type = ""; last.forceKN = 0; last.g = 0; last.rot = 0; last.jawMm = 0; last.brainMm = 0; last.live = false;
    cur.jawMm = 0; cur.brainMm = 0; cur.rot = 0;
    strain.fill(0); brainStrain.fill(0); boneLoad.fill(0);
    clearTrails();
    demoTimer = 1.2; bannerTimer = 0;
    awake = false; calm = 0;
    dirty = true;
    pose();
  }

  // ---- Kinematics -------------------------------------------------------------------------
  function headPoint(q, out) {
    const m = partMats[0];
    const x = q[0], y = q[1], z = q[2];
    out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    return out;
  }
  function applyMat(m, src, dst) {
    for (let i = 0; i < src.length; i += 3) {
      const x = src[i], y = src[i + 1], z = src[i + 2];
      dst[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      dst[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      dst[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
  }
  function pose() {
    if (softOn) {
      if (useGpu && gpuFem) {
        for (let b = 0; b < 9; b++) gpuFem.boneMat4(b, partMats[b]);
        dirty = false;
        return;
      }
      for (let b = 0; b < 9; b++) fem.boneMat4(b, partMats[b]);
      if (!dirty) return;
      skinEmb.positions(X);
      brainEmb.positions(BX);
    } else {
      const t = flinch > 0 ? 1 - flinch / 0.32 : 1;
      const th = flinch > 0 ? -0.16 * Math.sin(Math.PI * t) : 0;
      partMats[0].set(rigidMat(rodrigues([th, 0, 0], R), PIVOT, [0, 0, 0]));
      partMats[1].set(partMats[0]);
      for (let k = 0; k < 7; k++) partMats[2 + k].set(rigidMat(rodrigues([th * (1 - (k + 1.2) / 8.4), 0, 0], R), PIVOT, [0, 0, 0]));
      if (useGpu && gpuFem) { dirty = false; return; }
      for (let i = 0; i < n; i++) {
        const o = i * 3, k = clamp((P[o + 2] + 0.165) / 0.11, 0, 1);
        rodrigues([th * k, 0, 0], R);
        const x = P[o] - PIVOT[0], y = P[o + 1] - PIVOT[1], z = P[o + 2] - PIVOT[2];
        X[o] = PIVOT[0] + R[0] * x + R[1] * y + R[2] * z; X[o + 1] = PIVOT[1] + R[3] * x + R[4] * y + R[5] * z; X[o + 2] = PIVOT[2] + R[6] * x + R[7] * y + R[8] * z;
      }
      applyMat(partMats[0], brainP, BX);
    }
    computeNormals(X, idx, NX);
    if (xray) computeNormals(BX, brainIdx, BNX);
    dirty = false;
  }

  // ---- Punches ----------------------------------------------------------------------------
  function guardPos(h) {
    const c = camModel;
    const cx = 0, cy = 0.02, cz = -0.02;
    return [
      cx - c.f[0] * 0.21 + c.r[0] * h.side * 0.19 - c.up[0] * 0.12,
      cy - c.f[1] * 0.21 + c.r[1] * h.side * 0.19 - c.up[1] * 0.12,
      cz - c.f[2] * 0.21 + c.r[2] * h.side * 0.19 - c.up[2] * 0.12,
    ];
  }
  const tmp = [0, 0, 0];
  const AIM = { jab: [0, 0.1, 0.0], hookL: [0.074, 0.05, -0.02], hookR: [-0.074, 0.05, -0.02], upper: [0, 0.075, -0.088] };
  function throwPunch(type, target, sideHint = 0, power = 1) {
    if (ko > 0) {
      if (ko > 1.25) return false; // brief 0.35 s KO beat; follow-up clicks wake him right back up
      ko = 0; daze = 0; setLimp(false); wake();
    }
    const spec = PUNCH[type];
    const c = camModel;
    let side = sideHint || (punches % 2 ? 1 : -1);
    const pref = hands[side < 0 ? 0 : 1];
    const alt = hands[side < 0 ? 1 : 0];
    let h = null;
    if (pref.phase === "guard") h = pref;
    else if (alt.phase === "guard") h = alt;
    else if (pref.phase === "recover") h = pref;
    else if (alt.phase === "recover") h = alt;
    else {
      // Never lock out rapid Bullet Time combos: reclaim a hand after it delivers its full impact or misses
      const canReclaim = (x) => x.phase === "strike" && ((x.contact && (x.contactSimT > 0.010 || x.contactT > 0.55)) || (!x.contact && x.realT > 0.65));
      const cands = [pref, alt].filter(canReclaim);
      if (cands.length) {
        cands.sort((a, b) => b.realT - a.realT);
        h = cands[0];
        finishStrikeStats(h);
        deactivateGlove(h);
        if (ko > 1.25) return false;
      }
    }
    if (!h) return false;
    side = h.side;
    // Crisp 1-2 boxing rhythm: if the other hand already delivered its impact, pull it into recover
    // so two gloves never pinch the skull simultaneously from opposite sides!
    const other = hands[side < 0 ? 1 : 0];
    if (other.phase === "strike" && other.contact && (other.contactSimT > 0.010 || other.contactT > 0.55)) {
      endStrike(other);
      if (ko > 1.25) return false;
    }
    const g = guardPos(h);
    let start;
    if (type === "hook") start = [target[0] + c.r[0] * side * 0.30 - c.f[0] * 0.10, target[1] + c.r[1] * side * 0.30 - c.f[1] * 0.10, target[2] + c.r[2] * side * 0.30 - c.f[2] * 0.10 + 0.01];
    else if (type === "upper") start = [target[0] - c.f[0] * 0.13, target[1] - c.f[1] * 0.13, target[2] - 0.27];
    else start = g;
    const dx = target[0] - start[0], dy = target[1] - start[1], dz = target[2] - start[2];
    const l = Math.hypot(dx, dy, dz) || 1;
    h.type = type; h.phase = "windup"; h.t = 0; h.realT = 0; h.contactT = 0; h.contactSimT = 0; h.fastMoved = false; h.statsDone = false;
    h.from = h.pos.slice(); h.start = start;
    h.dir = [dx / l, dy / l, dz / l]; h.reach = l; h.mass = spec.mass; h.speed = spec.speed * power;
    h.peakF = 0; h.contact = false; h.travelled = 0; h.peakG = 0;
    punches++;
    audio?.hammerSwing?.(softOn);
    return true;
  }
  function requestPunch(type, target, sideHint = 0, power = 1, targetKey = null) {
    if (throwPunch(type, target, sideHint, power)) {
      queuedPunch = null;
      return true;
    }
    // 1-slot fighting-game input buffer so rapid clicks in Bullet Time are never dropped
    queuedPunch = {
      type,
      target: target ? target.slice() : null,
      targetKey,
      sideHint,
      power,
      expiresAt: time + 0.5,
    };
    return true;
  }
  function flushQueuedPunch() {
    if (!queuedPunch) return;
    if (time > queuedPunch.expiresAt) { queuedPunch = null; return; }
    const t = queuedPunch.targetKey ? restTarget(queuedPunch.targetKey) : queuedPunch.target;
    if (t && throwPunch(queuedPunch.type, t, queuedPunch.sideHint, queuedPunch.power)) {
      queuedPunch = null;
    }
  }
  function restTarget(key) { return headPoint(AIM[key], [0, 0, 0]); }

  function rayTarget(px, py) {
    if (!lastCam) return null;
    const rect = gl.canvas.getBoundingClientRect();
    const nx = ((px - rect.left) / rect.width) * 2 - 1, ny = 1 - ((py - rect.top) / rect.height) * 2;
    const b = cameraBasisFromOrbit(lastCam.yaw, lastCam.pitch, lastCam.dist, lastCam.targetX, lastCam.targetY, lastCam.targetZ);
    const th = Math.tan((lastCam.fovDeg * Math.PI) / 360);
    const dw = [b.fwd[0] + b.right[0] * nx * lastAspect * th + b.up[0] * ny * th, b.fwd[1] + b.right[1] * nx * lastAspect * th + b.up[1] * ny * th, b.fwd[2] + b.right[2] * nx * lastAspect * th + b.up[2] * ny * th];
    const o = [b.pos[0] / WORLD_SCALE, b.pos[2] / WORLD_SCALE, (b.pos[1] - 0.9) / WORLD_SCALE - 0.172];
    let d = [dw[0], dw[2], dw[1]];
    const dl = Math.hypot(...d); d = d.map((x) => x / dl);

    if (useGpu && gpuFem) {
      // Fast ray-hit against skull-transformed CPU rest skin sample (every 3rd vert -> exact & < 0.1 ms)
      let best = -1, bestT = 1e9;
      const m = partMats[0];
      for (let i = 0; i < n; i += 2) {
        const o3 = i * 3;
        const px0 = P[o3], py0 = P[o3 + 1], pz0 = P[o3 + 2];
        const wx = m[0] * px0 + m[4] * py0 + m[8] * pz0 + m[12];
        const wy = m[1] * px0 + m[5] * py0 + m[9] * pz0 + m[13];
        const wz = m[2] * px0 + m[6] * py0 + m[10] * pz0 + m[14];
        const rx = wx - o[0], ry = wy - o[1], rz = wz - o[2];
        const t = rx * d[0] + ry * d[1] + rz * d[2];
        if (t <= 0) continue;
        const px2 = rx - d[0] * t, py2 = ry - d[1] * t, pz2 = rz - d[2] * t;
        if (px2 * px2 + py2 * py2 + pz2 * pz2 < 0.011 * 0.011 && t < bestT) { bestT = t; best = i; }
      }
      if (best < 0) return null;
      const o3 = best * 3;
      return { p: headPoint([P[o3], P[o3 + 1], P[o3 + 2]], [0, 0, 0]), i: best, side: nx };
    }

    let best = -1, bestT = 1e9;
    for (let i = 0; i < n; i++) {
      const o3 = i * 3;
      if (NX[o3] * d[0] + NX[o3 + 1] * d[1] + NX[o3 + 2] * d[2] > 0.1) continue;
      const rx = X[o3] - o[0], ry = X[o3 + 1] - o[1], rz = X[o3 + 2] - o[2];
      const t = rx * d[0] + ry * d[1] + rz * d[2];
      const px2 = rx - d[0] * t, py2 = ry - d[1] * t, pz2 = rz - d[2] * t;
      if (px2 * px2 + py2 * py2 + pz2 * pz2 < 0.007 * 0.007 && t < bestT) { bestT = t; best = i; }
    }
    if (best < 0) return null;
    return { p: [X[best * 3], X[best * 3 + 1], X[best * 3 + 2]], i: best, side: nx };
  }

  // ---- Simulation -------------------------------------------------------------------------
  function onContact(h) {
    h.contact = true;
    h.contactT = 0;
    h.contactSimT = 0;
    impactClock = 0.095;
    last.type = h.type; last.forceKN = 0; last.g = 0; last.rot = 0; last.jawMm = 0; last.brainMm = 0; last.live = true;
    if (!softOn) flinch = 0.32;
    flash = 1;
    audio?.hammerImpact?.(softOn, h.type !== "jab");
  }
  function deactivateGlove(h) {
    h.s.active = false;
    if (gpuFem) {
      const gg = gpuFem.gloves[h.slot];
      gg.active = false; gg.epoch++; gg.dirtyUpload = true;
    }
  }
  function finishStrikeStats(h) {
    if (!h.contact || h.statsDone) return;
    h.statsDone = true;
    last.forceKN = Math.max(last.forceKN, h.peakF / 1000);
    if (softOn) {
      daze = Math.min(1.2, daze + clamp((h.peakF - 900) / 11000, 0.02, 0.5) * (h.type === "jab" ? 0.7 : 1.15));
      if (daze >= 1 && ko <= 0) {
        ko = 1.6; koCount++; daze = 1;
        setLimp(true); wake();
        setBanner("KO!", "#ef4444", 1.35);
        audio?.enemyKo?.();
      }
    }
    requestHudRefresh?.();
  }
  function endStrike(h) {
    h.phase = "recover"; h.t = 0; h.realT = 0; h.contactT = 0; h.contactSimT = 0; h.fastMoved = false; h.from = h.pos.slice();
    deactivateGlove(h);
    finishStrikeStats(h);
  }

  function stepCpuStrikes(dt) {
    for (const h of hands) {
      if (h.phase !== "strike") continue;
      const s = h.s;
      if (!softOn || !awake) for (let c = 0; c < 3; c++) s.p[c] += s.v[c] * dt;
      for (let c = 0; c < 3; c++) h.pos[c] = s.p[c];
      const sp = Math.hypot(s.v[0], s.v[1], s.v[2]);
      const along = s.v[0] * h.dir[0] + s.v[1] * h.dir[1] + s.v[2] * h.dir[2];
      h.t += dt; h.travelled += sp * dt;
      if (h.contact) h.contactSimT += dt;
      if (softOn) {
        if (s.force > h.peakF) h.peakF = s.force;
        if (s.force > 60 && !h.contact) onContact(h);
        if (h.contact) {
          last.forceKN = Math.max(last.forceKN, h.peakF / 1000);
          const sk = fem.bones[0];
          const gNow = Math.hypot(sk.acc[0], sk.acc[1], sk.acc[2]) / 9.81;
          if (gNow > h.peakG) h.peakG = gNow;
          last.g = Math.max(last.g, h.peakG);
        }
      } else if (fem.sphereGap(s) < 0.002) { onContact(h); endStrike(h); continue; }
      if ((h.contact && (along < 0.6 || sp < 0.8)) || h.travelled > h.reach + 0.14 || h.t > 0.3 || (h.contact && h.contactSimT > 0.06)) endStrike(h);
    }
  }

  function updateHandsCpuReal(realDt) {
    for (const h of hands) {
      const g = guardPos(h);
      if (h.phase === "guard") {
        const bob = Math.sin(time * 2.2 + h.side) * 0.006;
        for (let c = 0; c < 3; c++) h.pos[c] = lerp(h.pos[c], g[c] + (c === 2 ? bob : 0), clamp(realDt * 12, 0, 1));
      } else if (h.phase === "windup") {
        h.t += realDt;
        const tw = PUNCH[h.type].windup;
        const k = clamp(h.t / tw, 0, 1), e = k * k * (3 - 2 * k);
        for (let c = 0; c < 3; c++) h.pos[c] = lerp(h.from[c], h.start[c] - h.dir[c] * 0.05, e);
        if (k >= 1) {
          h.phase = "strike"; h.t = 0; h.realT = 0; h.contactT = 0; h.contactSimT = 0; h.travelled = -0.05; h.statsDone = false;
          const s = h.s;
          s.w = 1 / h.mass; s.force = 0;
          for (let c = 0; c < 3; c++) { s.p[c] = h.pos[c]; s.v[c] = h.dir[c] * h.speed; }
          s.active = softOn;
        }
      } else if (h.phase === "strike") {
        h.realT += realDt;
        if (h.contact) h.contactT += realDt;
        if ((!h.contact && h.realT > 1.1) || (h.contact && h.contactT > 2.2)) endStrike(h);
      } else if (h.phase === "recover") {
        h.t += realDt;
        const k = clamp(h.t / 0.22, 0, 1), e = k * k * (3 - 2 * k);
        for (let c = 0; c < 3; c++) h.pos[c] = lerp(h.from[c], g[c], e);
        if (k >= 1) { h.phase = "guard"; last.live = false; }
      }
    }
  }

  function updateHandsGpu(simDt, realDt) {
    for (const h of hands) {
      const g = guardPos(h);
      const gg = gpuFem.gloves[h.slot];
      if (h.phase === "guard") {
        const bob = Math.sin(time * 2.2 + h.side) * 0.006;
        for (let c = 0; c < 3; c++) h.pos[c] = lerp(h.pos[c], g[c] + (c === 2 ? bob : 0), clamp(realDt * 12, 0, 1));
        if (gg.active) { gg.active = false; gg.epoch++; gg.dirtyUpload = true; }
      } else if (h.phase === "windup") {
        // Keep windup crisp in real time even in 66x Bullet Time, then drop into ultra slow-mo near impact!
        h.t += realDt;
        const tw = PUNCH[h.type].windup;
        const k = clamp(h.t / tw, 0, 1), e = k * k * (3 - 2 * k);
        for (let c = 0; c < 3; c++) h.pos[c] = lerp(h.from[c], h.start[c] - h.dir[c] * 0.05, e);
        if (k >= 1) {
          h.phase = "strike"; h.t = 0; h.realT = 0; h.contactT = 0; h.contactSimT = 0; h.travelled = -0.05; h.fastMoved = false; h.statsDone = false;
          gg.w = 1 / h.mass; gg.force = 0; gg.peakForce = 0; gg.f = [0, 0, 0]; gg.peakPen = 0;
          gg.p = h.pos.slice();
          gg.v = [h.dir[0] * h.speed, h.dir[1] * h.speed, h.dir[2] * h.speed];
          gg.dir = h.dir.slice();
          gg.active = softOn;
          gg.epoch++;
          gg.dirtyUpload = true;
          if (softOn && gpuFem.sphereGapApprox(gg) < 0.04) { wake(); impactClock = 0.095; }
        }
      } else if (h.phase === "strike") {
        h.realT += realDt;
        if (h.contact) h.contactT += realDt;
        if (!softOn) {
          for (let c = 0; c < 3; c++) { gg.p[c] += gg.v[c] * simDt; h.pos[c] = gg.p[c]; }
          h.t += simDt; h.travelled += h.speed * simDt;
          if (gpuFem.sphereGapApprox(gg) < 0.004) { onContact(h); endStrike(h); continue; }
          if (h.travelled > h.reach + 0.14 || h.realT > 1.1) endStrike(h);
        } else if (h.fastMoved) {
          h.fastMoved = false;
          if (h.travelled > h.reach + 0.14 || h.realT > 1.1) endStrike(h);
        } else {
          for (let c = 0; c < 3; c++) h.pos[c] = gg.p[c];
          const sp = Math.hypot(gg.v[0], gg.v[1], gg.v[2]);
          const along = gg.v[0] * h.dir[0] + gg.v[1] * h.dir[1] + gg.v[2] * h.dir[2];
          h.t += simDt; h.travelled += sp * simDt;
          if (h.contact) h.contactSimT += simDt;
          const liveF = Math.max(gg.force, gg.peakForce);
          if (liveF > h.peakF) h.peakF = liveF;
          if (liveF > 60 && !h.contact) onContact(h);
          if (h.contact) {
            last.forceKN = Math.max(last.forceKN, h.peakF / 1000);
            const gNow = gpuFem.stats.skullG;
            if (gNow > h.peakG) h.peakG = gNow;
            last.g = Math.max(last.g, h.peakG);
          }
          if ((h.contact && (along < 0.6 || sp < 0.8)) || h.travelled > h.reach + 0.14 || h.t > 0.35 || (!h.contact && h.realT > 1.1) || (h.contact && (h.contactSimT > 0.06 || h.contactT > 2.2))) {
            endStrike(h);
          }
        }
      } else if (h.phase === "recover") {
        h.t += realDt;
        const k = clamp(h.t / 0.22, 0, 1), e = k * k * (3 - 2 * k);
        for (let c = 0; c < 3; c++) h.pos[c] = lerp(h.from[c], g[c], e);
        if (k >= 1) { h.phase = "guard"; last.live = false; }
      }
    }
  }

  function gloveGap() {
    let g = 1e9;
    for (const h of hands) if (h.phase === "strike") g = Math.min(g, fem.sphereGap(h.s));
    return g;
  }

  function currentSliceParams() {
    const preset = SLICE_PRESETS[sliceMode];
    if (!preset) return { sliceActive: false, sliceNormal: [1, 0, 0], sliceOffset: 0 };
    return { sliceActive: true, sliceNormal: preset.normal, sliceOffset };
  }

  function bulletTimeScale() {
    // Pure 0.015x (66x Phantom-camera slow-mo) through impact + cheek/jaw/brain wave (~4 s real),
    // then eases smoothly to 0.12x so the final return to upright stays graceful instead of dragging.
    if (impactClock >= 0.035) return BT_IMPACT_SCALE;
    if (impactClock > 0) {
      const k = 1 - impactClock / 0.035;
      const e = k * k * (3 - 2 * k);
      return lerp(BT_IMPACT_SCALE, BT_TAIL_SCALE, e);
    }
    return BT_TAIL_SCALE;
  }

  function update(dt, keys, pointer) {
    if (pointer) pointerRef = pointer;
    const real = Math.min(dt, 1 / 30);
    time += real;
    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - real);
    flash = Math.max(0, flash - real * 5);

    // Optional live slice plane sweep with K / L keys!
    if (sliceMode > 0 && keys) {
      const preset = SLICE_PRESETS[sliceMode];
      if (keys.has("KeyK")) sliceOffset = clamp(sliceOffset - real * 0.12, preset.min, preset.max);
      if (keys.has("KeyL")) sliceOffset = clamp(sliceOffset + real * 0.12, preset.min, preset.max);
    }

    if (!userInteracted) {
      demoTimer -= real * (slowMode === 2 ? 0.44 : (awake && softOn ? shownScale : 1));
      if (demoTimer <= 0) {
        const seq = [["hook", "hookL", 1], ["jab", "jab", 0], ["hook", "hookR", -1], ["upper", "upper", 0], ["jab", "jab", 0]];
        const [type, key, side] = seq[demoStep++ % seq.length];
        throwPunch(type, restTarget(key), side);
        demoTimer = 2.4;
      }
    }

    // ---- WebGPU 6 mm Path -----------------------------------------------------------------
    if (useGpu && gpuFem) {
      const striking = hands.some((h) => h.phase === "strike");
      let near = false;
      for (const h of hands) {
        const gg = gpuFem.gloves[h.slot];
        if (h.phase === "strike" && (gg.force > 1 || h.contact || gpuFem.sphereGapApprox(gg) < 0.042)) near = true;
      }
      // If both hands are mid-strike and the second approaches the face, retract the already-landed first hand cleanly
      if (hands[0].phase === "strike" && hands[1].phase === "strike") {
        for (let k = 0; k < 2; k++) {
          const a = hands[k], b = hands[1 - k];
          if (a.contact && (a.contactSimT > 0.010 || a.contactT > 0.55) && !b.contact && gpuFem.sphereGapApprox(gpuFem.gloves[b.slot]) < 0.065) {
            endStrike(a);
          }
        }
      }
      // Zip approaching gloves across empty air (> 3.8 cm outside head) so combos never crawl through air in 66x slow-mo,
      // then hand off seamlessly to pure 0.015x GPU physics well before skin contact!
      if (softOn && striking) {
        for (const h of hands) {
          if (h.phase !== "strike" || h.contact) continue;
          const gg = gpuFem.gloves[h.slot];
          const gap0 = gpuFem.sphereGapApprox(gg);
          if (gap0 < 0.038) {
            near = true;
            if (!awake) wake();
            continue;
          }
          const subN = 32;
          const flyStep = (real * (awake ? 0.85 : 1.0)) / subN;
          let entered = false;
          for (let k = 0; k < subN; k++) {
            for (let c = 0; c < 3; c++) gg.p[c] += gg.v[c] * flyStep;
            h.t += flyStep;
            h.travelled += h.speed * flyStep;
            if (gpuFem.sphereGapApprox(gg) < 0.038) { near = true; entered = true; if (!awake) wake(); break; }
            if (h.travelled > h.reach + 0.14) break;
          }
          for (let c = 0; c < 3; c++) h.pos[c] = gg.p[c];
          if (!awake) h.fastMoved = true;
          else if (!entered) h.fastMoved = false;
          gg.epoch++;
          gg.dirtyUpload = true;
        }
      }
      if (near) impactClock = 0.095;
      const want = slowMode === 2
        ? (awake || near || nearClock > 0 ? bulletTimeScale() : 1.0)
        : slowMode === 1 && nearClock > 0 ? AUTO_IMPACT_SCALE : 1.0;
      const simDt = Math.min(real * want, 0.02);
      nearClock = near ? 0.03 : Math.max(0, nearClock - simDt);

      const useFem = softOn && awake;
      let steps = 0;
      let subDt = (nearClock > 0 || striking)
        ? (slowMode === 0 ? 0.00042 : DT_GPU_CONTACT)
        : (slowMode === 0 ? 0.00075 : DT_GPU_FREE);
      let adv = simDt;

      if (useFem) {
        // Exact per-frame substepping at ultra slow-mo -> 0 judder at 60 Hz & 120 Hz + ~8 kHz contact accuracy!
        const maxSteps = slowMode === 0 ? 12 : 10;
        if (simDt < subDt) {
          steps = 1;
          subDt = Math.max(simDt, 1e-5);
          adv = simDt;
          acc = 0;
        } else if (slowMode === 2 && simDt <= subDt * 4) {
          steps = Math.max(2, Math.ceil(simDt / subDt));
          subDt = simDt / steps;
          adv = simDt;
          acc = 0;
        } else {
          acc = Math.min(acc + simDt, 0.025);
          steps = Math.min(maxSteps, Math.floor(acc / subDt));
          adv = steps * subDt;
          acc -= adv;
        }
        if (!near && impactClock > 0) impactClock = Math.max(0, impactClock - adv);
      } else if (!softOn) {
        flinch = Math.max(0, flinch - simDt);
      }

      const sliceP = currentSliceParams();
      const t0 = performance.now();
      gpuFem.stepBatch(steps, subDt, {
        ...sliceP,
        peakMode,
        peakDecay: peakMode ? 0.9998 : 0.996,
        time,
        frameDt: useFem ? adv : 0,
        vbdIters: (steps <= 3 && nearClock > 0) ? 2 : 1,
        readback: true,
      });
      gpuSubmitMs = lerp(gpuSubmitMs, performance.now() - t0, 0.2);

      // Update live telemetry from GPU async readback
      const rot = (gpuFem.bones[0].angle * 180) / Math.PI;
      cur.rot = rot;
      cur.jawMm = gpuFem.stats.jawMm;
      cur.brainMm = gpuFem.stats.brainMm;
      if (last.live) {
        last.g = Math.max(last.g, gpuFem.stats.skullG);
        last.rot = Math.max(last.rot, rot);
        last.jawMm = Math.max(last.jawMm, cur.jawMm);
        last.brainMm = Math.max(last.brainMm, cur.brainMm);
      }

      updateHandsGpu(adv > 0 ? adv : simDt, real);

      if (ko > 0) {
        ko -= real;
        if (ko <= 0) {
          ko = 0; daze = 0; setLimp(false); wake();
          setBanner(lastLang === "pl" ? "BĘDZIESZ ŻYŁ!" : "YOU'LL LIVE!", "#22c55e", 1.6);
          requestHudRefresh?.();
        }
      } else {
        daze = Math.max(0, daze - real * 0.035);
      }
      flushQueuedPunch();

      shownScale = lerp(shownScale, awake && softOn ? (adv > 0 ? adv / real : want) : 1, 0.25);

      frameNo++;
      pose();
      recordTrails();
      buildTrailVerts();

      if (softOn && awake) {
        const sk = gpuFem.bones[0];
        const omMag = Math.hypot(sk.om[0], sk.om[1], sk.om[2]);
        const quiet = !hands.some((h) => h.phase === "strike") && ko <= 0 && gpuFem.stats.ke < 4.0e-3 && omMag < 0.25 && sk.angle < 0.04 && gpuFem.stats.inverted === 0;
        calm = quiet ? calm + Math.max(adv, 0.002) : 0;
        if (calm > 0.28) { awake = false; impactClock = 0; }
      }
      return;
    }

    // ---- CPU 12 mm Fallback Path ----------------------------------------------------------
    const cpuStriking = hands.some((h) => h.phase === "strike");
    // Zip approaching CPU gloves across empty air (> 3.8 cm outside head) so 66x combos stay snappy
    if (softOn && cpuStriking) {
      for (const h of hands) {
        if (h.phase !== "strike" || h.contact) continue;
        if (fem.sphereGap(h.s) <= 0.038) continue;
        const subN = 16;
        const flyStep = (real * (awake ? 0.85 : 1.0)) / subN;
        for (let k = 0; k < subN; k++) {
          for (let c = 0; c < 3; c++) h.s.p[c] += h.s.v[c] * flyStep;
          h.t += flyStep;
          h.travelled += h.speed * flyStep;
          if (fem.sphereGap(h.s) < 0.038 || h.travelled > h.reach + 0.14) break;
        }
        for (let c = 0; c < 3; c++) h.pos[c] = h.s.p[c];
      }
    }
    const cpuNear = cpuStriking && (hands.some((h) => h.phase === "strike" && h.contact) || gloveGap() < 0.042);
    if (cpuNear) impactClock = 0.095;
    const want = slowMode === 2
      ? (awake || nearClock > 0 || cpuNear ? bulletTimeScale() : 1.0)
      : slowMode === 1 && nearClock > 0 ? AUTO_IMPACT_SCALE : 1;
    const simTarget = Math.min(real * want, 0.05);
    const budget = globalThis.__sbpBudgetMs || 9;
    const t0 = performance.now();
    let adv = 0, steps = 0;
    if (slowMode === 2 && softOn && (awake || (cpuStriking && gloveGap() < 0.02)) && simTarget <= DT_CONTACT * 3) {
      // Exact judder-free substeps for 66x Bullet Time on CPU fallback!
      acc = 0;
      const nSub = Math.max(1, Math.ceil(simTarget / DT_CONTACT));
      const h = Math.max(simTarget / nSub, 1e-5);
      for (let s = 0; s < nSub; s++) {
        if (!awake) wake();
        fem.step(h);
        steps++;
        dirty = true;
        let near = false;
        for (const hd of hands) if (hd.phase === "strike" && (hd.s.force > 1 || fem.sphereGap(hd.s) < 0.02)) near = true;
        nearClock = near ? 0.012 : Math.max(0, nearClock - h);
        const rot = (fem.boneAngle(0) * 180) / Math.PI;
        cur.rot = rot;
        cur.jawMm = Math.hypot(...fem.relativeShift(1, 0, [0, 0.07, -0.06], tmp)) * 1000;
        cur.brainMm = Math.hypot(...fem.brainShift(tmp)) * 1000;
        if (last.live) { last.rot = Math.max(last.rot, rot); last.jawMm = Math.max(last.jawMm, cur.jawMm); last.brainMm = Math.max(last.brainMm, cur.brainMm); }
        stepCpuStrikes(h);
        adv += h;
        if (performance.now() - t0 > budget) break;
      }
      if (!cpuNear && impactClock > 0) impactClock = Math.max(0, impactClock - adv);
    } else {
      acc = Math.min(acc + simTarget, 0.05);
      for (;;) {
        const striking = hands.some((h) => h.phase === "strike");
        const useFem = softOn && (awake || (striking && gloveGap() < 0.02));
        const h = useFem ? (nearClock > 0 ? (slowMode === 0 ? DT_CONTACT * 2 : DT_CONTACT) : DT_FREE) : 1 / 480;
        if (acc < h) break;
        if (useFem) {
          if (!awake) wake();
          fem.step(h);
          steps++;
          dirty = true;
          let near = false;
          for (const hd of hands) if (hd.phase === "strike" && (hd.s.force > 1 || fem.sphereGap(hd.s) < 0.02)) near = true;
          nearClock = near ? 0.012 : Math.max(0, nearClock - h);
          const rot = (fem.boneAngle(0) * 180) / Math.PI;
          cur.rot = rot;
          cur.jawMm = Math.hypot(...fem.relativeShift(1, 0, [0, 0.07, -0.06], tmp)) * 1000;
          cur.brainMm = Math.hypot(...fem.brainShift(tmp)) * 1000;
          if (last.live) { last.rot = Math.max(last.rot, rot); last.jawMm = Math.max(last.jawMm, cur.jawMm); last.brainMm = Math.max(last.brainMm, cur.brainMm); }
        } else if (!softOn) {
          flinch = Math.max(0, flinch - h);
          dirty = true;
        }
        stepCpuStrikes(h);
        acc -= h; adv += h;
        if (useFem && performance.now() - t0 > budget) { acc = 0; break; }
      }
      if (!cpuNear && impactClock > 0) impactClock = Math.max(0, impactClock - adv);
    }
    updateHandsCpuReal(real);
    if (ko > 0) {
      ko -= real;
      if (ko <= 0) { ko = 0; daze = 0; setLimp(false); wake(); setBanner(lastLang === "pl" ? "BĘDZIESZ ŻYŁ!" : "YOU'LL LIVE!", "#22c55e", 1.6); requestHudRefresh?.(); }
    } else daze = Math.max(0, daze - real * 0.035);
    flushQueuedPunch();
    if (steps) femMs = lerp(femMs, (performance.now() - t0) / steps, 0.2);
    if (adv > 0 || !awake) shownScale = lerp(shownScale, awake && softOn ? adv / real : 1, 0.25);

    frameNo++;
    if (softOn && awake && (femMs < 1.2 || frameNo % 2 === 0)) {
      const st = fem.measure();
      skinEmb.scalar(fem.nodeStrain, strain, 1.1, 0.5);
      brainEmb.scalar(fem.nodeStrain, brainStrain, 3.0, 0.5);
      const nf = fem.nodeForce;
      for (let v = 0; v < nBone; v++) boneLoad[v] += 0.5 * (Math.min(1, Math.sqrt(nf[boneNode[v]] / 420)) - boneLoad[v]);
      const sk = fem.bones[0];
      const quiet = !hands.some((h) => h.phase === "strike") && ko <= 0 && st.ke < 3.0e-3 && Math.hypot(sk.om[0], sk.om[1], sk.om[2]) < 0.25;
      calm = quiet ? calm + Math.max(adv, 0.002) : 0;
      if (calm > 0.12) { awake = false; fem.freeze(); strain.fill(0); brainStrain.fill(0); boneLoad.fill(0); }
    }
    pose();
  }

  // ---- Drawing ----------------------------------------------------------------------------
  let lastLang = "en";
  function buildScene() {
    const Hm = partMats[0];
    const solids = [];
    // Tracksuit shoulders
    solids.push({ xf: xfEllipsoid([0, -0.025, -0.305], [0.27, 0.15, 0.15]), color: [0.16, 0.24, 0.22] });
    solids.push({ xf: xfEllipsoid([0, -0.02, -0.19], [0.085, 0.08, 0.05]), color: [0.20, 0.30, 0.27] });
    for (const h of hands) {
      let d = h.dir;
      if (h.phase !== "strike" && h.phase !== "windup") {
        const c = camModel, gx = c.f[0] + 1.2 * c.up[0], gy = c.f[1] + 1.2 * c.up[1], gz = c.f[2] + 1.2 * c.up[2], gl2 = Math.hypot(gx, gy, gz) || 1;
        d = [gx / gl2, gy / gl2, gz / gl2];
      }
      const liveGpuGlove = useGpu && gpuFem && softOn && h.phase === "strike" && gpuFem.gloves[h.slot].active;
      const gPos = liveGpuGlove ? [0, 0, 0] : h.pos;
      const fg = liveGpuGlove ? h.slot : -1;
      solids.push({ xf: xfEllipsoid(gPos, [GLOVE_R, GLOVE_R, GLOVE_R]), color: [0.80, 0.14, 0.14], color2: [0.55, 0.08, 0.10], axis: [0, 0, 1], split: 0.6, squish: [d[0], d[1], d[2], 0], followGlove: fg });
      const ref = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
      let bx = [d[1] * ref[2] - d[2] * ref[1], d[2] * ref[0] - d[0] * ref[2], d[0] * ref[1] - d[1] * ref[0]];
      const bl = Math.hypot(...bx); bx = bx.map((v) => v / bl);
      const by = [d[1] * bx[2] - d[2] * bx[1], d[2] * bx[0] - d[0] * bx[2], d[0] * bx[1] - d[1] * bx[0]];
      const at = (k) => [gPos[0] - d[0] * k, gPos[1] - d[1] * k, gPos[2] - d[2] * k];
      solids.push({ xf: xfEllipsoid(at(0.058), [0.047, 0.047, 0.02], bx, by, d), color: [0.93, 0.90, 0.84], followGlove: fg });
      solids.push({ xf: xfEllipsoid(at(0.155), [0.041, 0.041, 0.09], bx, by, d), color: [0.16, 0.24, 0.22], followGlove: fg });
    }
    // Eyes ride the skull (zero-latency GPU bone0 sync in WebGPU mode, CPU Hm in WebGL2 fallback!)
    for (const sx of [1, -1]) {
      const e1 = xfEllipsoid([sx * 0.033, 0.0845, 0.018], [0.0105, 0.009, 0.0085]);
      const e2 = xfEllipsoid([sx * 0.033, 0.0905, 0.018], [0.0052, 0.0042, 0.0052]);
      solids.push({ xf: useGpu ? e1 : mulMat4(Hm, e1), color: [0.95, 0.94, 0.90], clipSlice: true, followSkull: useGpu });
      solids.push({ xf: useGpu ? e2 : mulMat4(Hm, e2), color: [0.16, 0.11, 0.08], clipSlice: true, followSkull: useGpu });
    }
    const sliceP = currentSliceParams();
    return {
      xray, rigid: !softOn, rigidMat: partMats[0], flash, time,
      ...sliceP, peakMode,
      parts: partMats, solids, ghosts: [],
      trailVerts: trailVertsBuf, trailVertCount,
      skinPos: X, skinNorm: NX, skinStrain: strain, boneLoad, brainPos: BX, brainNorm: BNX, brainStrain,
    };
  }

  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    ctx.clearRect(0, 0, cssW, cssH);
    const pl = lang === "pl";
    lastLang = lang;
    const compact = cssW < 640;
    if (viewProj && !compact) {
      const jw = modelToWorld(headPoint([0.06, 0.03, -0.075], tmp));
      if ((xray || sliceMode > 0) && softOn) {
        const p = projectToScreen(viewProj, jw[0], jw[1], jw[2], cssW, cssH);
        if (p) drawWorldPill(ctx, p.x + 70, p.y + 26, pl ? `ŻUCHWA ${cur.jawMm.toFixed(1)} mm` : `JAW ${cur.jawMm.toFixed(1)} mm`, "#5eead4", cssW, cssH, 9.5);
        const bw = modelToWorld(headPoint([0, -0.01, 0.13], tmp));
        const q = projectToScreen(viewProj, bw[0], bw[1], bw[2], cssW, cssH);
        if (q) drawWorldPill(ctx, q.x, q.y - 16, pl ? `MÓZG ${cur.brainMm.toFixed(1)} mm` : `BRAIN ${cur.brainMm.toFixed(1)} mm`, "#f9a8d4", cssW, cssH, 9.5);
      }
    }
    if (!document.body.classList.contains("no-hud")) {
      const nm = { jab: pl ? "PROSTY" : "JAB", hook: pl ? "SIERP" : "HOOK", upper: pl ? "PODBRÓDKOWY" : "UPPERCUT" };
      if (compact) {
        const badge = useGpu ? "GPU 6mm" : "CPU 12mm";
        drawMobilePill(ctx, softOn
          ? `${badge} · ${last.type ? `${nm[last.type]} ${last.forceKN.toFixed(1)} kN · ${last.rot.toFixed(0)}°` : (pl ? "STUKNIJ W TWARZ" : "TAP THE FACE")}`
          : `${pl ? "SZTYWNA GŁOWA" : "RIGID PROP"} · ${pl ? "GOTOWA ANIMACJA" : "CANNED FLINCH"}`, useGpu ? "#22d3ee" : (softOn ? "#f97316" : "#94a3b8"), cssW);
      } else {
        const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
        const py = Math.max(54, Math.round(hdrBottom) + 6);
        const hasLegend = useGpu && sliceMode > 0;
        const panelW = 330, panelH = hasLegend ? 254 : 228, px = cssW - panelW - 14, bw = panelW - 24;
        ctx.save();
        ctx.fillStyle = "rgba(10, 14, 28, 0.88)";
        ctx.strokeStyle = !softOn ? "rgba(148, 163, 184, 0.85)" : (useGpu ? "rgba(34, 211, 238, 0.88)" : "rgba(249, 115, 22, 0.85)");
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(px, py, panelW, panelH, 10); ctx.fill(); ctx.stroke();
        ctx.textAlign = "left";
        ctx.font = "800 11px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = !softOn ? "#cbd5e1" : (useGpu ? "#67e8f9" : "#fdba74");
        const title = !softOn
          ? (pl ? "SZTYWNA GŁOWA · JEDNA GOTOWA ANIMACJA" : "RIGID PROP · ONE CANNED FLINCH")
          : useGpu
            ? (pl ? "WEBGPU 6 mm · VBD MES NA ŻYWO" : "WEBGPU 6 mm · LIVE VBD FEM")
            : (pl ? "CPU 12 mm · MES LICZONY NA ŻYWO" : "CPU 12 mm · FEM SOLVED LIVE");
        ctx.fillText(title, px + 12, py + 21, bw);
        ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        const activeTets = useGpu && gpuFem ? gpuFem.T : fem.T;
        const rows = softOn ? [
          [pl ? "Ostatni cios" : "Last punch", last.type ? `${nm[last.type]} · ${last.forceKN.toFixed(1)} kN` : "—", "#fca5a5"],
          [pl ? "Głowa" : "Head", `${last.g.toFixed(0)} g · ${pl ? "obrót" : "turn"} ${last.rot.toFixed(0)}°`, "#fde68a"],
          [pl ? "Żuchwa w stawie" : "Jaw in its joint", `${last.jawMm.toFixed(1)} mm`, "#5eead4"],
          [pl ? "Mózg w czaszce" : "Brain in the skull", `${last.brainMm.toFixed(1)} mm`, "#f9a8d4"],
          [pl ? "Siatka" : "Mesh", `${activeTets.toLocaleString("en-US")} ${pl ? "czworośc." : "tets"} · ×${shownScale < 0.05 ? shownScale.toFixed(3) : shownScale < 0.1 ? shownScale.toFixed(2) : shownScale.toFixed(1)}`, useGpu ? "#67e8f9" : "#a5b4fc"],
        ] : [
          [pl ? "Ostatni cios" : "Last punch", last.type ? nm[last.type] : "—", "#cbd5e1"],
          [pl ? "Głowa" : "Head", pl ? "zawsze ten sam ruch" : "same nod every time", "#cbd5e1"],
          [pl ? "Żuchwa, tkanki, mózg" : "Jaw, tissue, brain", pl ? "nie istnieją" : "do not exist", "#94a3b8"],
        ];
        rows.forEach(([k, v, c], r) => {
          const y = py + 44 + r * 20;
          ctx.fillStyle = "#94a3b8"; ctx.fillText(k, px + 12, y, 132);
          ctx.fillStyle = c; ctx.fillText(v, px + 150, y, bw - 140);
        });
        const by = py + 148;
        ctx.fillStyle = "#94a3b8";
        ctx.fillText(ko > 0 ? (pl ? "NOKAUT" : "KNOCKED OUT") : (pl ? "Zamroczenie" : "Daze"), px + 12, by - 5, 130);
        ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
        ctx.beginPath(); ctx.roundRect(px + 150, by - 14, bw - 138, 11, 4); ctx.fill();
        ctx.fillStyle = ko > 0 ? "#ef4444" : daze > 0.66 ? "#f97316" : "#facc15";
        ctx.beginPath(); ctx.roundRect(px + 150, by - 14, Math.max(4, (bw - 138) * clamp(daze, 0, 1)), 11, 4); ctx.fill();
        ctx.fillStyle = "#67e8f9";
        ctx.fillText(pl ? "Klik = prosty · PPM / Shift+klik = sierp" : "Click = jab · Right / Shift+click = hook", px + 12, py + 170, bw);
        ctx.fillText(pl ? "A / D = sierpy · W = podbródkowy · Spacja = prosty" : "A / D = hooks · W = uppercut · Space = jab", px + 12, py + 186, bw);
        ctx.fillStyle = "#94a3b8";
        ctx.fillText(
          useGpu
            ? (pl ? "T=fizyka · X=X-Ray · C=przekrój (K/L) · F=ślady · V=slow" : "T=soft · X=X-Ray · C=slice (K/L) · F=trails · V=slow")
            : (pl ? "T = fizyka · X = prześwietlenie · V = slow-mo" : "T = soft body · X = x-ray · V = slow-mo"),
          px + 12, py + 204, bw
        );
        if (gpuAvailable) {
          ctx.fillStyle = "#64748b";
          ctx.fillText(pl ? "E = przełącz WebGPU 6 mm ↔ CPU 12 mm" : "E = switch WebGPU 6 mm ↔ CPU 12 mm", px + 12, py + 219, bw);
        }
        if (hasLegend) {
          const ly = py + 239;
          const items = pl
            ? [["#ebb894", "Skóra"], ["#ebcc75", "Tłuszcz"], ["#ad3b40", "Mięsień"], ["#ebe6d1", "Kość"], ["#e09eb8", "Mózg"], ["#38a8d6", "CSF"], ["#3dd1bd", "Dyski"]]
            : [["#ebb894", "Skin"], ["#ebcc75", "Fat"], ["#ad3b40", "Muscle"], ["#ebe6d1", "Bone"], ["#e09eb8", "Brain"], ["#38a8d6", "CSF"], ["#3dd1bd", "Discs"]];
          let lx = px + 12;
          ctx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
          for (const [col, lbl] of items) {
            ctx.fillStyle = col;
            ctx.fillRect(lx, ly - 7, 7, 7);
            ctx.fillStyle = "#cbd5e1";
            ctx.fillText(lbl, lx + 9, ly);
            lx += ctx.measureText(lbl).width + 14;
          }
        }
        ctx.restore();
      }
    }
    drawBanner(ctx, bannerText, bannerColor, bannerTimer, cssW);
  }

  function pointerPunch(button, shiftKey) {
    if (!pointerRef) return false;
    const hit = rayTarget(pointerRef.x, pointerRef.y);
    if (!hit) return false;
    userInteracted = true;
    if (button === 2 || shiftKey) {
      const c = camModel, hc = headPoint([0, 0, 0], tmp);
      const rel = (hit.p[0] - hc[0]) * c.r[0] + (hit.p[1] - hc[1]) * c.r[1];
      requestPunch("hook", hit.p, rel >= 0 ? 1 : -1);
    } else if (button === 1) requestPunch("upper", hit.p);
    else requestPunch("jab", hit.p);
    return true;
  }

  reset();

  return {
    defaultCam,
    reset,
    onActivate() {
      isActive = true;
      if (gpuRenderer) gpuRenderer.setVisible(useGpu);
    },
    onDeactivate() {
      isActive = false;
      if (gpuRenderer) gpuRenderer.setVisible(false);
    },
    getActions(lang) {
      const pl = lang === "pl";
      const list = [
        { id: "toggle-soft", label: softOn ? (pl ? "Pełna fizyka: WŁ [T]" : "Full Physics: ON [T]") : (pl ? "Sztywna głowa [T]" : "Rigid Prop [T]"), pressed: softOn },
        { id: "xray", label: xray ? (pl ? "Prześwietlenie: WŁ [X]" : "X-Ray: ON [X]") : (pl ? "Prześwietlenie: WYŁ [X]" : "X-Ray: OFF [X]"), pressed: xray },
      ];
      if (useGpu && gpuFem) {
        const preset = SLICE_PRESETS[sliceMode];
        list.push({
          id: "slice",
          label: preset ? (pl ? preset.labelPl : preset.labelEn) : (pl ? "Przekrój: WYŁ [C]" : "Slice: OFF [C]"),
          pressed: sliceMode > 0,
        });
        list.push({
          id: "peak",
          label: peakMode ? (pl ? "Szczyty/ślady: WŁ [F]" : "Peaks/Trails: ON [F]") : (pl ? "Szczyty/ślady: WYŁ [F]" : "Peaks/Trails: OFF [F]"),
          pressed: peakMode,
        });
      }
      list.push({
        id: "slow",
        label: (pl ? ["Prędkość: 1× [V]", "Slow-mo: AUTO [V]", "Bullet Time: 66× [V]"] : ["Speed: 1× [V]", "Slow-Mo: AUTO [V]", "Bullet Time: 66× [V]"])[slowMode],
        pressed: slowMode > 0,
      });
      if (gpuAvailable) {
        list.push({
          id: "engine",
          label: useGpu ? "WebGPU 6mm [E]" : "CPU 12mm [E]",
          pressed: useGpu,
        });
      }
      return list;
    },
    onAction(id) {
      userInteracted = true;
      if (id === "toggle-soft") {
        softOn = !softOn;
        audio?.ruleSwitch?.(softOn);
        fem.reset();
        if (gpuFem) gpuFem.reset();
        setLimp(false); ko = 0; daze = 0; flinch = 0; nearClock = 0; impactClock = 0; queuedPunch = null;
        for (const h of hands) {
          h.s.active = softOn && h.phase === "strike";
          if (gpuFem) { gpuFem.gloves[h.slot].active = softOn && h.phase === "strike"; gpuFem.gloves[h.slot].dirtyUpload = true; }
        }
        strain.fill(0); brainStrain.fill(0); boneLoad.fill(0); clearTrails();
        awake = false; calm = 0; dirty = true;
        setBanner(softOn
          ? (lastLang === "pl" ? "PEŁNA FIZYKA: TKANKI, KOŚCI, STAWY I MÓZG LICZONE NA ŻYWO" : "FULL PHYSICS: TISSUE, BONES, JOINTS AND BRAIN SOLVED LIVE")
          : (lastLang === "pl" ? "SZTYWNA GŁOWA: KAŻDY CIOS ODPALA TĘ SAMĄ ANIMACJĘ" : "RIGID PROP: EVERY PUNCH PLAYS THE SAME FLINCH"), softOn ? "#f97316" : "#94a3b8", 2.2);
      } else if (id === "xray") {
        xray = !xray; dirty = true;
        audio?.ruleSwitch?.(xray);
      } else if (id === "slice" && useGpu) {
        sliceMode = (sliceMode + 1) % SLICE_PRESETS.length;
        if (sliceMode > 0) {
          sliceOffset = SLICE_PRESETS[sliceMode].defaultOff;
          if (xray) xray = false; // Show opaque anatomical cut cleanly
        }
        audio?.ruleSwitch?.(sliceMode > 0);
      } else if (id === "peak" && useGpu) {
        peakMode = !peakMode;
        audio?.ruleSwitch?.(peakMode);
      } else if (id === "slow") {
        slowMode = (slowMode + 1) % 3;
        audio?.ruleSwitch?.(slowMode > 0);
      } else if (id === "engine" && gpuAvailable) {
        useGpu = !useGpu;
        gpuRenderer?.setVisible(isActive && useGpu);
        if (!useGpu) { sliceMode = 0; peakMode = false; }
        reset();
        audio?.ruleSwitch?.(useGpu);
        setBanner(useGpu ? "WEBGPU 6 mm (150k TETS)" : "CPU 12 mm FALLBACK (20k TETS)", useGpu ? "#22d3ee" : "#f97316", 1.8);
      }
      requestHudRefresh?.();
    },
    onKeyDown(code, repeat) {
      if (repeat) return;
      if (code === "KeyT") this.onAction("toggle-soft");
      else if (code === "KeyX") this.onAction("xray");
      else if (code === "KeyC") this.onAction("slice");
      else if (code === "KeyF") this.onAction("peak");
      else if (code === "KeyE") this.onAction("engine");
      else if (code === "KeyV") this.onAction("slow");
      else if (code === "Space" || code === "KeyJ") { userInteracted = true; requestPunch("jab", restTarget("jab"), 0, 1, "jab"); }
      else if (code === "KeyD" || code === "ArrowRight") { userInteracted = true; requestPunch("hook", restTarget("hookL"), 1, 1, "hookL"); }
      else if (code === "KeyA" || code === "ArrowLeft") { userInteracted = true; requestPunch("hook", restTarget("hookR"), -1, 1, "hookR"); }
      else if (code === "KeyW" || code === "ArrowUp") { userInteracted = true; requestPunch("upper", restTarget("upper"), 0, 1, "upper"); }
    },
    onPointerDown({ button, shiftKey }) {
      return pointerPunch(button, shiftKey);
    },
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      lastCam = cam; lastAspect = w / Math.max(1, h); lastLang = lang;
      const scene = buildScene();
      const { viewProj, basis } = useGpu && gpuRenderer
        ? gpuRenderer.drawFrame(w, h, cam, scene)
        : renderer.drawFrame(w, h, cam, scene);
      camModel = { f: [basis.fwd[0], basis.fwd[2], basis.fwd[1]], r: [basis.right[0], basis.right[2], basis.right[1]], up: [basis.up[0], basis.up[2], basis.up[1]] };
      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      const g = useGpu && gpuFem;
      return {
        engine: g ? "webgpu" : "cpu",
        gpuAvailable, gpuLoading, gpuError, gpuAdapterLabel,
        softOn, xray, slowMode, sliceMode, sliceOffset, peakMode,
        punches, daze, ko, koCount, last: { ...last },
        handPhases: hands.map((h) => h.phase), queued: !!queuedPunch,
        headDeg: cur.rot, jawMm: cur.jawMm, brainMm: cur.brainMm, timeScale: shownScale,
        awake, femMs: g ? gpuSubmitMs : femMs,
        tets: g ? gpuFem.T : fem.T,
        tetsAll: g ? gpuFem.T_all : fem.T,
        nodes: g ? gpuFem.N : fem.N,
        minJ: g ? gpuFem.stats.minJ : fem.stats.minJ,
        inverted: g ? gpuFem.stats.inverted : fem.stats.inverted,
        ke: g ? gpuFem.stats.ke : fem.stats.ke,
      };
    },
  };
}

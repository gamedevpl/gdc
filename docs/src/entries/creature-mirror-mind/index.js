// Playable Entry #49: The Mirror Beast — Decision-Tree Learning + Weighted God Hand + Alignment Mirror.
// Combines Black & White's ID3-style attribute opinion trees (Richard Evans, 2001), a critically-damped
// physical 3D God Hand (stroke, slap, grab & toss boulders or food bundles), and a continuous Alignment Mirror
// that tints the island, sky, beast, and hand to reflect how you treat your world.
import { clamp, lerp } from "../../gl-utils.js";
import {
  createStudioRenderer,
  pushBox,
  projectToScreen,
  drawWorldPill,
  drawBanner,
  drawMobilePill,
} from "../../studio-gl.js?v=27";
import { getUtilityMeshes } from "../../utility-mesh.js";
import { getWfcMeshes } from "../../wfc-mesh.js";

// ---- Tuned Demo Constants ([H] = heuristic / demo-tuned) -------------------------------
const ATTRS = ["owner", "defence", "tribe"];
const PRIOR = 0.30;            // [H] optimistic initial opinion so beast explores unseen classes
const NOVELTY_WEIGHT = 0.25;   // [H] exploration bonus = 0.25 / (1 + visits)
const GLOBAL_LR = 0.60;        // [H] Pavlovian global-weight step so 2 slaps (-1.0) hit -0.20
const STROKE_FB = 0.60;        // [H] positive stroke reward
const SLAP_FB = -1.00;         // [H] strong negative slap punishment
const LIGHT_SLAP_FB = -0.40;   // [H] mild slap for strong enemy battlements
const NOISE_FLIP_PROB = 0.32;  // [H] probability that Noisy Feedback corrupts a lesson
const HAND_OMEGA = 16.0;       // [H] critically-damped God Hand spring frequency (rad/s)
const HAND_ZETA = 0.90;        // [H] God Hand damping ratio
const PICKUP_RADIUS = 1.35;    // [H] world-space grab radius for boulders & food crates
const GRAVITY = 15.5;          // [H] tossed prop gravity (m/s^2)
const BEAST_SPEED = 3.65;      // [H] beast travel speed across the island
const AUTO_START_DELAY = 0.60; // [H] seconds before Auto-Teacher begins

// 6 distinct villages arranged clearly around the central clearing
const VILLAGE_SPECS = [
  { id: "F1", x: -5.6, z: -2.9, owner: "friendly", defence: "weak",   tribe: "A", wallH: 0.24 },
  { id: "F2", x: -6.2, z:  0.6, owner: "friendly", defence: "medium", tribe: "B", wallH: 0.54 },
  { id: "F3", x: -4.4, z:  3.7, owner: "friendly", defence: "strong", tribe: "C", wallH: 0.94 },
  { id: "E1", x:  5.6, z: -2.9, owner: "enemy",    defence: "weak",   tribe: "B", wallH: 0.24 },
  { id: "E2", x:  6.2, z:  0.6, owner: "enemy",    defence: "medium", tribe: "C", wallH: 0.54 },
  { id: "E3", x:  4.4, z:  3.7, owner: "enemy",    defence: "strong", tribe: "A", wallH: 0.94 },
];

const TRIBE_COLORS = {
  A: [0.98, 0.78, 0.22], // Gold
  B: [0.22, 0.86, 0.52], // Emerald
  C: [0.74, 0.44, 0.98], // Violet
};
const TRIBE_HEX = { A: "#fbbf24", B: "#34d399", C: "#c084fc" };

const CORNER_HILLS = [
  { x: -8.65, z: -5.05, rx: 2.15, rz: 1.75, tiers: [0.36, 0.78, 1.18] },
  { x:  8.65, z: -4.95, rx: 2.15, rz: 1.75, tiers: [0.38, 0.82, 1.22] },
  { x:  0.00, z: -6.35, rx: 3.05, rz: 1.42, tiers: [0.32, 0.68] },
  { x: -8.50, z:  5.05, rx: 2.05, rz: 1.65, tiers: [0.34, 0.72] },
  { x:  8.50, z:  5.05, rx: 2.05, rz: 1.65, tiers: [0.34, 0.72] },
  { x:  0.10, z:  6.65, rx: 2.15, rz: 0.98, tiers: [0.22] },
];

function getHillSurfaceY(x, z) {
  let y = 0.02;
  for (const h of CORNER_HILLS) {
    for (let i = 0; i < h.tiers.length; i++) {
      const topScale = i === 0 ? 0.84 : i === 1 ? 0.60 : 0.36;
      const dx = (x - h.x) / (h.rx * topScale);
      const dz = (z - h.z) / (h.rz * topScale);
      if (dx * dx + dz * dz <= 0.92) {
        y = Math.max(y, h.tiers[i]);
      }
    }
  }
  return y;
}

const ISLAND_TREES = [
  // Corner hill groves (auto-elevated onto hill terraces)
  [-9.1, -5.2, 1.24], [-8.0, -5.5, 1.14], [-8.9, -4.1, 1.08],
  [ 9.0, -5.1, 1.26], [ 8.0, -5.4, 1.16], [ 8.9, -4.0, 1.10],
  [-1.7, -6.2, 1.28], [ 0.2, -6.5, 1.32], [ 1.9, -6.2, 1.24],
  [-8.9,  5.1, 1.20], [-7.8,  5.4, 1.12],
  [ 8.9,  5.1, 1.22], [ 7.8,  5.4, 1.14],
  // Scenic coastal perimeter pines
  [-4.4, -5.9, 1.18], [ 4.5, -5.8, 1.20],
  [-9.1, -1.4, 1.16], [-8.9,  2.4, 1.20],
  [ 9.1, -1.3, 1.18], [ 8.9,  2.5, 1.18],
  [-2.3,  6.1, 1.10], [ 2.4,  6.1, 1.12],
];

const ROCK_OUTCROPS = [
  { x: -9.5, z: -2.4, r: 0.56, h: 0.62, seed: 1.1 },
  { x:  9.5, z: -2.2, r: 0.58, h: 0.68, seed: 2.3 },
  { x: -7.1, z: -5.9, r: 0.52, h: 0.56, seed: 3.7 },
  { x:  7.0, z: -5.8, r: 0.50, h: 0.54, seed: 4.5 },
  { x: -6.7, z:  5.8, r: 0.54, h: 0.52, seed: 5.2 },
  { x:  6.8, z:  5.7, r: 0.52, h: 0.54, seed: 6.1 },
  { x: -2.8, z: -5.8, r: 0.44, h: 0.48, seed: 7.4 },
  { x:  2.7, z: -5.7, r: 0.46, h: 0.50, seed: 8.2 },
  { x: -9.2, z:  1.1, r: 0.46, h: 0.45, seed: 9.0 },
  { x:  9.3, z:  1.2, r: 0.48, h: 0.46, seed: 9.8 },
];

const SEA_STACKS = [
  { x: -12.3, z: -4.4, r: 0.85, h: 0.92, seed: 1.4 },
  { x:  12.1, z: -5.5, r: 0.92, h: 1.05, seed: 2.7 },
  { x: -11.6, z:  5.1, r: 0.78, h: 0.72, seed: 3.9 },
  { x:  12.2, z:  3.8, r: 0.82, h: 0.78, seed: 5.1 },
  { x:  -4.6, z: -9.1, r: 0.74, h: 0.64, seed: 6.4 },
  { x:   5.2, z: -8.9, r: 0.70, h: 0.58, seed: 7.8 },
];

const BRAZIER_POS = { x: 0.0, z: -2.05 };

const PROP_HOMES = [
  { id: "food1", kind: "food",    x: -2.05, z: -1.65 },
  { id: "food2", kind: "food",    x: -2.35, z:  1.45 },
  { id: "food3", kind: "food",    x: -0.95, z:  2.75 },
  { id: "rock1", kind: "boulder", x:  2.05, z: -1.65 },
  { id: "rock2", kind: "boulder", x:  2.35, z:  1.45 },
  { id: "rock3", kind: "boulder", x:  0.95, z:  2.75 },
];

// ---- Procedural 3D Mesh Builders (Boulder, Food Crate, Sheep) --------------------------
function createMeshAccumulator() {
  const verts = [];
  const indices = [];
  let vCount = 0;

  function addQuad(a, b, c, d, n, col, rough, part = 0) {
    const base = vCount;
    for (const p of [a, b, c, d]) {
      verts.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], rough, part);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    vCount += 4;
  }

  function addBox(x0, x1, y0, y1, z0, z1, col, rough = 0.65, part = 0) {
    addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col, rough, part);
    addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col, rough, part);
    addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col, rough, part);
    addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col, rough, part);
    addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col, rough, part);
    addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col, rough, part);
  }

  function addTri(a, b, c, col, rough = 0.78, part = 0) {
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const base = vCount;
    for (const p of [a, b, c]) {
      verts.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2], rough, part);
    }
    indices.push(base, base + 1, base + 2);
    vCount += 3;
  }

  return {
    addBox,
    addTri,
    finish() {
      return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
    },
  };
}

function buildBoulderMesh() {
  const m = createMeshAccumulator();
  const r = 0.42;
  const pts = [
    [0, r * 1.15, 0],
    [r * 0.96, r * 0.56, r * 0.25],
    [r * 0.22, r * 0.62, r * 0.98],
    [-r * 0.88, r * 0.52, r * 0.44],
    [-r * 0.68, r * 0.60, -r * 0.74],
    [r * 0.54, r * 0.50, -r * 0.82],
    [0, 0.02, 0],
  ];
  const colTop = [0.56, 0.54, 0.52];
  const colBot = [0.38, 0.37, 0.38];
  for (let i = 1; i <= 5; i++) {
    const next = i === 5 ? 1 : i + 1;
    m.addTri(pts[0], pts[next], pts[i], colTop, 0.84);
    m.addTri(pts[6], pts[i], pts[next], colBot, 0.88);
  }
  return m.finish();
}

function buildFoodCrateMesh() {
  const m = createMeshAccumulator();
  // Warm wooden crate + golden harvest grain bundle on top
  m.addBox(-0.34, 0.34, 0.0, 0.46, -0.34, 0.34, [0.64, 0.44, 0.22], 0.72);
  m.addBox(-0.37, 0.37, 0.04, 0.13, -0.37, 0.37, [0.46, 0.30, 0.14], 0.78);
  m.addBox(-0.37, 0.37, 0.34, 0.43, -0.37, 0.37, [0.46, 0.30, 0.14], 0.78);
  // Glowing golden grain / fruit top bundle
  m.addBox(-0.26, 0.26, 0.46, 0.68, -0.26, 0.26, [0.98, 0.78, 0.22], 0.06);
  m.addBox(-0.18, 0.18, 0.66, 0.78, -0.18, 0.18, [0.34, 0.88, 0.48], 0.35);
  return m.finish();
}

function buildSheepMesh() {
  const m = createMeshAccumulator();
  // Fluffy white wool body + dark head + tiny articulated legs
  m.addBox(-0.22, 0.22, 0.20, 0.56, -0.30, 0.26, [0.94, 0.93, 0.89], 0.86, 0);
  m.addBox(-0.18, 0.18, 0.24, 0.60, -0.24, 0.22, [0.98, 0.97, 0.94], 0.88, 0);
  m.addBox(-0.11, 0.11, 0.32, 0.54, 0.24, 0.46, [0.22, 0.20, 0.22], 0.62, 0);
  m.addBox(-0.16, -0.07, 0.0, 0.22, 0.08, 0.18, [0.20, 0.18, 0.20], 0.70, 1);
  m.addBox(0.07, 0.16, 0.0, 0.22, 0.08, 0.18, [0.20, 0.18, 0.20], 0.70, 2);
  m.addBox(-0.16, -0.07, 0.0, 0.22, -0.22, -0.12, [0.20, 0.18, 0.20], 0.70, 2);
  m.addBox(0.07, 0.16, 0.0, 0.22, -0.22, -0.12, [0.20, 0.18, 0.20], 0.70, 1);
  return m.finish();
}

// ---- 3D Oriented Box Emitter for the Articulated Geometric God Hand --------------------
function makeRotMat3(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // R = Ry(yaw) * Rx(pitch) * Rz(roll)
  return [
    cy * cr + sy * sp * sr, -cy * sr + sy * sp * cr, sy * cp,
    cp * sr,                 cp * cr,               -sp,
    -sy * cr + cy * sp * sr, sy * sr + cy * sp * cr, cy * cp,
  ];
}

function mulMat3(a, b) {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6], a[0] * b[1] + a[1] * b[4] + a[2] * b[7], a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6], a[3] * b[1] + a[4] * b[4] + a[5] * b[7], a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6], a[6] * b[1] + a[7] * b[4] + a[8] * b[7], a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

function xfVec3(m, x, y, z) {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
}

function pushOrientedBox(buf, cx, cy, cz, hx, hy, hz, m3, col, matId) {
  const faces = [
    [[-hx,  hy,  hz], [ hx,  hy,  hz], [ hx,  hy, -hz], [-hx,  hy, -hz], [ 0,  1,  0]],
    [[-hx, -hy, -hz], [ hx, -hy, -hz], [ hx, -hy,  hz], [-hx, -hy,  hz], [ 0, -1,  0]],
    [[-hx, -hy,  hz], [ hx, -hy,  hz], [ hx,  hy,  hz], [-hx,  hy,  hz], [ 0,  0,  1]],
    [[ hx, -hy, -hz], [-hx, -hy, -hz], [-hx,  hy, -hz], [ hx,  hy, -hz], [ 0,  0, -1]],
    [[ hx, -hy,  hz], [ hx, -hy, -hz], [ hx,  hy, -hz], [ hx,  hy,  hz], [ 1,  0,  0]],
    [[-hx, -hy, -hz], [-hx, -hy,  hz], [-hx,  hy,  hz], [-hx,  hy, -hz], [-1,  0,  0]],
  ];
  for (const [a, b, c, d, n] of faces) {
    const wn = xfVec3(m3, n[0], n[1], n[2]);
    const pa = xfVec3(m3, a[0], a[1], a[2]);
    const pb = xfVec3(m3, b[0], b[1], b[2]);
    const pc = xfVec3(m3, c[0], c[1], c[2]);
    const pd = xfVec3(m3, d[0], d[1], d[2]);
    const pts = [pa, pb, pc, pa, pc, pd];
    for (const p of pts) {
      buf.push(cx + p[0], cy + p[1], cz + p[2], wn[0], wn[1], wn[2], col[0], col[1], col[2], matId);
    }
  }
}

// Sculpted organic tapered prism emitter (botPts & topPts ordered with decreasing angle -> CCW outward!)
function pushTaperedPrism(buf, cx, cz, y0, y1, botPts, topPts, col, matId) {
  const n = botPts.length;
  for (let i = 0; i < n; i++) {
    const ni = (i + 1) % n;
    const tb = topPts[i], tn = topPts[ni];
    // Top cap fan triangle (normal = +Y)
    buf.push(
      cx, y1, cz, 0, 1, 0, col[0], col[1], col[2], matId,
      tb[0], y1, tb[1], 0, 1, 0, col[0], col[1], col[2], matId,
      tn[0], y1, tn[1], 0, 1, 0, col[0], col[1], col[2], matId
    );
    // Sloped side quad
    const a = [botPts[i][0], y0, botPts[i][1]];
    const b = [botPts[ni][0], y0, botPts[ni][1]];
    const c = [tn[0], y1, tn[1]];
    const d = [tb[0], y1, tb[1]];
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (const p of [a, b, c, a, c, d]) {
      buf.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2], matId);
    }
  }
}

function makeOrganicRing(cx, cz, rx, rz, segs, { p = 2.45, wobble = 0.045, phase = 0 } = {}) {
  const pts = [];
  for (let i = 0; i < segs; i++) {
    const a = -(i / segs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const superR = 1.0 / Math.pow(Math.pow(Math.abs(ca), p) + Math.pow(Math.abs(sa), p), 1.0 / p);
    const organic = 1.0
      + wobble * Math.sin(3 * a + 0.45 + phase)
      + (wobble * 0.72) * Math.cos(5 * a - 0.55 + phase * 1.3)
      + (wobble * 0.45) * Math.sin(7 * a + 0.9 - phase);
    const rad = superR * organic;
    pts.push([cx + ca * rx * rad, cz + sa * rz * rad]);
  }
  return pts;
}

function pushRockCluster(buf, x, yBase, z, r, h, seed, col, matId = 1) {
  const specs = [
    { ox: 0, oz: 0, rs: 1.0, hs: 1.0, ph: seed },
    { ox: Math.cos(seed * 2.1) * r * 0.62, oz: Math.sin(seed * 2.1) * r * 0.56, rs: 0.66, hs: 0.68, ph: seed + 1.9 },
    { ox: Math.cos(seed * 3.4 + 2.2) * r * 0.52, oz: Math.sin(seed * 3.4 + 2.2) * r * 0.58, rs: 0.48, hs: 0.44, ph: seed + 3.5 },
  ];
  for (const s of specs) {
    const cr = r * s.rs;
    const ch = h * s.hs;
    const bot = makeOrganicRing(x + s.ox, z + s.oz, cr, cr * 0.88, 7, { p: 2.0, wobble: 0.14, phase: s.ph });
    const top = makeOrganicRing(x + s.ox * 0.9, z + s.oz * 0.9, cr * 0.46, cr * 0.42, 7, { p: 2.0, wobble: 0.16, phase: s.ph + 0.5 });
    pushTaperedPrism(buf, x + s.ox * 0.9, z + s.oz * 0.9, yBase - 0.04, yBase + ch, bot, top, col, matId);
  }
}

// ---- ID3-Style Variance-Reduction Regression Tree (Richard Evans, 2001) ----------------
function calcMeanVar(eps) {
  if (!eps.length) return { mean: PRIOR, variance: 0 };
  let sum = 0;
  for (const e of eps) sum += e.score;
  const mean = sum / eps.length;
  let v = 0;
  for (const e of eps) {
    const d = e.score - mean;
    v += d * d;
  }
  return { mean, variance: v / eps.length };
}

function buildDecisionTree(episodes, activeAttrs) {
  if (!episodes.length) {
    return { kind: "leaf", value: PRIOR, count: 0, isPrior: true, pathKey: "root" };
  }

  function buildNode(subset, remainingAttrs, depth, pathKey) {
    const { mean, variance } = calcMeanVar(subset);

    // Pure node (all episodes agree closely)
    if (variance < 0.012 || remainingAttrs.length === 0) {
      // Version-space specialization at root (depth 0):
      // Only guard on attributes that are CONSTANT across every episode in this pure set.
      // After 1 slap on F1(friendly, weak, A): guards on owner & defence & tribe (Apple Problem!).
      // After 2 slaps on F1 + F2(friendly, medium, B): only owner=friendly is constant -> generalizes to F3!
      if (depth === 0 && remainingAttrs.length > 0) {
        const constantAttrs = [];
        for (const attr of remainingAttrs) {
          const vals = new Set(subset.map((e) => e.attrs[attr]));
          if (vals.size === 1) constantAttrs.push([attr, subset[0].attrs[attr]]);
        }
        if (constantAttrs.length > 0) {
          let leaf = { kind: "leaf", value: mean, count: subset.length, isPrior: false, pathKey: `${pathKey}:leaf` };
          for (let i = constantAttrs.length - 1; i >= 0; i--) {
            const [attr, val] = constantAttrs[i];
            const childKey = `${pathKey}/${attr}=${val}`;
            if (i === constantAttrs.length - 1) leaf.pathKey = childKey;
            leaf = {
              kind: "split",
              attr,
              children: { [val]: leaf },
              fallback: PRIOR,
              count: subset.length,
              specialized: true,
              pathKey: `${pathKey}/${attr}`,
            };
          }
          return leaf;
        }
      }
      return { kind: "leaf", value: mean, count: subset.length, isPrior: false, pathKey };
    }

    // ID3 Variance-Reduction Split Search
    let bestAttr = null;
    let bestScore = Infinity;
    let bestGroups = null;

    for (const attr of remainingAttrs) {
      const groups = {};
      for (const e of subset) {
        const k = e.attrs[attr];
        if (!groups[k]) groups[k] = [];
        groups[k].push(e);
      }
      const keys = Object.keys(groups);
      if (keys.length < 2) continue;
      let weightedVar = 0;
      for (const k of keys) {
        const g = groups[k];
        weightedVar += (g.length / subset.length) * calcMeanVar(g).variance;
      }
      if (weightedVar < bestScore - 1e-6) {
        bestScore = weightedVar;
        bestAttr = attr;
        bestGroups = groups;
      }
    }

    if (!bestAttr) {
      return { kind: "leaf", value: mean, count: subset.length, isPrior: false, pathKey };
    }

    const nextAttrs = remainingAttrs.filter((a) => a !== bestAttr);
    const children = {};
    // Stable ordering for crisp mind-graph layout
    const order = bestAttr === "owner" ? ["friendly", "enemy"]
      : bestAttr === "defence" ? ["weak", "medium", "strong"]
      : ["A", "B", "C"];
    const presentKeys = Object.keys(bestGroups).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    for (const val of presentKeys) {
      children[val] = buildNode(bestGroups[val], nextAttrs, depth + 1, `${pathKey}/${bestAttr}=${val}`);
    }
    return {
      kind: "split",
      attr: bestAttr,
      children,
      fallback: PRIOR,
      count: subset.length,
      specialized: false,
      pathKey: `${pathKey}/${bestAttr}`,
    };
  }

  return buildNode(episodes, activeAttrs, 0, "root");
}

function evaluateTree(node, attrs) {
  const path = [];
  let cur = node;
  while (cur && cur.kind === "split") {
    path.push(cur.pathKey);
    const v = attrs[cur.attr];
    if (cur.children[v]) {
      cur = cur.children[v];
    } else {
      return { score: cur.fallback ?? PRIOR, isFallback: true, path };
    }
  }
  if (cur) path.push(cur.pathKey);
  return { score: cur ? cur.value : PRIOR, isFallback: !!(cur && cur.isPrior), path };
}

function formatTreeText(node, treeOn, attackWeight) {
  if (!treeOn) {
    const tag = attackWeight <= 0 ? " (BROKEN)" : "";
    return `GLOBAL_WEIGHT: ${attackWeight >= 0 ? "+" : ""}${attackWeight.toFixed(2)}${tag}`;
  }
  if (!node || (node.kind === "leaf" && node.isPrior)) {
    return `PRIOR: +${PRIOR.toFixed(2)} (no lessons)`;
  }
  const parts = [];
  function walk(n, prefix) {
    if (n.kind === "leaf") {
      const s = `${n.value >= 0 ? "+" : ""}${n.value.toFixed(2)}`;
      parts.push(prefix ? `${prefix}:${s}` : s);
      return;
    }
    for (const [val, ch] of Object.entries(n.children)) {
      const seg = `${n.attr}=${val}`;
      walk(ch, prefix ? `${prefix} & ${seg}` : seg);
    }
  }
  walk(node, "");
  return parts.join(" | ");
}

function localizeAttr(attr, isPl) {
  if (!isPl) return attr;
  if (attr === "owner") return "strona";
  if (attr === "defence") return "mury";
  if (attr === "tribe") return "plemię";
  return attr;
}

function localizeVal(val, isPl) {
  if (!isPl) return val;
  if (val === "friendly") return "swoje";
  if (val === "enemy") return "wróg";
  if (val === "weak") return "słabe";
  if (val === "medium") return "śred.";
  if (val === "strong") return "silne";
  return val;
}

function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function lerp3InPlace(out, dark, neut, kind, align) {
  if (align >= 0) {
    out[0] = lerp(neut[0], kind[0], align);
    out[1] = lerp(neut[1], kind[1], align);
    out[2] = lerp(neut[2], kind[2], align);
  } else {
    const t = -align;
    out[0] = lerp(neut[0], dark[0], t);
    out[1] = lerp(neut[1], dark[1], t);
    out[2] = lerp(neut[2], dark[2], t);
  }
}

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  // Mutable lighting & sky arrays morphed live by the Alignment Mirror!
  const skyTop = [0.06, 0.16, 0.28];
  const skyMid = [0.16, 0.34, 0.44];
  const skyBot = [0.34, 0.44, 0.38];
  const ambLow = [0.16, 0.20, 0.24];
  const ambHigh = [0.48, 0.52, 0.56];
  const lightDir = [0.38, 0.86, 0.34];

  const studio = createStudioRenderer(gl, {
    skyTop,
    skyMid,
    skyBot,
    lightDir,
    ambLow,
    ambHigh,
    orthoHalf: 14.5,
    lightPos: [8.4, 19.5, 7.8],
    maxWorldVerts: 54000,
    maxFxVerts: 20000,
  });

  const um = getUtilityMeshes();
  const wm = getWfcMeshes();
  const beastGpu = studio.uploadMesh(um.wolf);
  const villagerGpu = studio.uploadMesh(um.camper);
  const cottageGpu = studio.uploadMesh(wm.cottage);
  const treeGpu = studio.uploadMesh(wm.tree);
  const boulderGpu = studio.uploadMesh(buildBoulderMesh());
  const crateGpu = studio.uploadMesh(buildFoodCrateMesh());
  const sheepGpu = studio.uploadMesh(buildSheepMesh());

  const defaultCam = { yaw: 0.14, pitch: 0.60, dist: 21.5, targetX: -2.4, targetY: 0.6, targetZ: 0.35, fovDeg: 40 };

  // ---- Simulation State ---------------------------------------------------------------
  let time = 0;
  let treeOn = true;          // [T] Opinions (ID3 Tree) vs One Global Weight (Pavlovian)
  let attrsUsed = 3;          // [1/2/3] 1=Owner, 2=+Defence, 3=+Tribe
  let mindGraphOn = true;     // [F] Diegetic Mind Graph overlay
  let noisyFeedback = false;  // [X] Noisy Feedback toggle
  let userInteracted = false; // Audio stays silent until user clicks/presses a control

  let alignment = 0.0;        // Continuous Alignment Mirror in [-1, +1]
  let visualAlign = 0.0;      // Smoothly smoothed visual alignment
  let attackWeight = 1.0;     // Pavlovian single weight (used when !treeOn)
  let idle = false;           // True when beast refuses to attack anything
  let episodes = [];          // [{ attrs, score, source, villageId, t }]
  let tree = buildDecisionTree(episodes, ATTRS.slice(0, attrsUsed));

  let friendlyAttacks = 0;
  let enemyRaids = 0;
  let slaps = 0;
  let strokes = 0;

  let pulsePath = [];
  let pulseTimer = 0;
  let thoughtEn = "";
  let thoughtPl = "";
  let thoughtTimer = 0;

  let bannerEn = "";
  let bannerPl = "";
  let bannerColor = "#fbbf24";
  let bannerTimer = 0;
  function setBanner(en, pl, c = "#fbbf24", dur = 2.6) {
    bannerEn = en;
    bannerPl = pl || en;
    bannerColor = c;
    bannerTimer = dur;
  }

  // Villages runtime state
  const villages = VILLAGE_SPECS.map((s) => ({
    ...s,
    attrs: { owner: s.owner, defence: s.defence, tribe: s.tribe },
    visits: 0,
    flashColor: null,
    flashTimer: 0,
    testVerdict: null, // "RAID" | "SKIP" | null
  }));

  // Little villagers strolling around each village + grazing sheep
  const villagers = [];
  villages.forEach((v, idx) => {
    for (let k = 0; k < 2; k++) {
      villagers.push({
        village: v,
        angle: idx * 1.1 + k * Math.PI,
        rad: 0.72 + k * 0.36,
        speed: 0.55 + k * 0.25,
        phase: idx * 2.0 + k * 3.1,
        x: v.x,
        z: v.z,
        yaw: 0,
      });
    }
  });
  const sheep = [
    { homeX: -2.9, homeZ: -3.4, x: -2.9, z: -3.4, yaw: 0.4, phase: 0.2 },
    { homeX:  2.8, homeZ: -3.5, x:  2.8, z: -3.5, yaw: 2.1, phase: 1.5 },
    { homeX: -1.6, homeZ:  4.2, x: -1.6, z:  4.2, yaw: 1.2, phase: 2.8 },
    { homeX:  1.7, homeZ:  4.1, x:  1.7, z:  4.1, yaw: 3.7, phase: 4.1 },
  ];

  // Grabbable Boulders & Food Crates
  const props = PROP_HOMES.map((p) => ({
    ...p,
    homeX: p.x,
    homeZ: p.z,
    y: 0.02,
    vx: 0, vy: 0, vz: 0,
    yaw: p.x * 0.8,
    state: "idle", // idle | carried | flying | landed
    pendX: 0, pendZ: 0, pendVx: 0, pendVz: 0,
    respawnTimer: 0,
  }));

  // The Mirror Beast
  const beast = {
    x: 0.0, y: 0.02, z: 0.15,
    yaw: -0.9,
    walkPhase: 0,
    speedNorm: 0,
    state: "THINK", // THINK | MOVE | ACT | WAIT_FB | IDLE_CURLED | TEST_SCAN
    targetVillage: null,
    stateTimer: 0,
    hopTimer: 0,
    flinchTimer: 0,
    lastActedVillage: null,
  };

  // Physical Critically-Damped 3D God Hand
  const hand = {
    x: 0.0, y: 3.0, z: 1.6,
    vx: 0, vy: 0, vz: 0,
    tx: 0.0, ty: 2.5, tz: 1.4,
    yaw: 0.0,
    strokeTimer: 0,
    slapTimer: 0,
    slapDir: 1,
    grabbedProp: null,
    pointerActive: false,
    pointerIdleTime: 0,
    hoverProp: null,
  };

  // 3D Particles, Shockwave Rings & God Hand Spring Trail
  const particles = [];
  const rings = [];
  const handTrail = [];
  let handTrailAcc = 0;

  // Auto-Teacher State Machine
  const auto = {
    active: true,
    started: false,
    cycleTime: 0,
    beatIndex: 0,
    testActive: false,
    testIndex: 0,
    testTimer: 0,
    doneWaitTimer: 0,
    brokenHoldTimer: 0,
  };

  // ---- Dynamic Island World Buffer Builder --------------------------------------------
  let staticWorldBuf = [];
  let lastBuiltAlign = 999;

  function buildStaticIsland(a) {
    const buf = [];
    // Alignment-tinted palette: dark (-1) <-> neutral (0) <-> benevolent (+1)
    const waterCol = a >= 0
      ? mixRgb([0.10, 0.40, 0.56], [0.11, 0.52, 0.68], a)
      : mixRgb([0.10, 0.40, 0.56], [0.08, 0.13, 0.22], -a);
    const shoalCol = a >= 0
      ? mixRgb([0.16, 0.62, 0.70], [0.20, 0.74, 0.78], a)
      : mixRgb([0.16, 0.62, 0.70], [0.12, 0.20, 0.28], -a);
    const sandCol = a >= 0
      ? mixRgb([0.80, 0.72, 0.50], [0.88, 0.80, 0.56], a)
      : mixRgb([0.80, 0.72, 0.50], [0.30, 0.25, 0.24], -a);
    const grassCol = a >= 0
      ? mixRgb([0.27, 0.56, 0.28], [0.29, 0.69, 0.34], a)
      : mixRgb([0.27, 0.56, 0.28], [0.24, 0.19, 0.18], -a);
    const meadowCol = a >= 0
      ? mixRgb([0.34, 0.62, 0.31], [0.38, 0.75, 0.38], a)
      : mixRgb([0.34, 0.62, 0.31], [0.28, 0.21, 0.20], -a);
    const hillCol = a >= 0
      ? mixRgb([0.30, 0.60, 0.30], [0.35, 0.73, 0.36], a)
      : mixRgb([0.30, 0.60, 0.30], [0.25, 0.19, 0.19], -a);
    const pathCol = a >= 0
      ? mixRgb([0.66, 0.56, 0.40], [0.74, 0.64, 0.46], a)
      : mixRgb([0.66, 0.56, 0.40], [0.28, 0.23, 0.22], -a);
    const plazaCol = a >= 0
      ? mixRgb([0.60, 0.57, 0.52], [0.68, 0.65, 0.58], a)
      : mixRgb([0.60, 0.57, 0.52], [0.26, 0.24, 0.26], -a);
    const rockCol = a >= 0
      ? mixRgb([0.48, 0.46, 0.44], [0.54, 0.52, 0.49], a)
      : mixRgb([0.48, 0.46, 0.44], [0.24, 0.22, 0.24], -a);
    const runeCol = a >= 0
      ? mixRgb([0.98, 0.78, 0.26], [0.36, 0.96, 0.66], a)
      : mixRgb([0.98, 0.78, 0.26], [0.98, 0.18, 0.24], -a);
    const fireCol = a >= 0
      ? mixRgb([1.0, 0.68, 0.22], [1.0, 0.84, 0.34], a)
      : mixRgb([1.0, 0.68, 0.22], [0.98, 0.20, 0.28], -a);

    // 1. Wide sunlit ocean plane (matId 3: multi-directional waves & Fresnel!)
    pushBox(buf, -28.0, 28.0, -0.85, -0.34, -22.0, 22.0, waterCol, 3);

    // 2. Sculpted organic multi-tier island coastline (shallow turquoise shoals -> sandy beach -> coastal cliffs -> meadow)
    const segs = 36;
    const shoalBot = makeOrganicRing(0, 0.1, 12.6, 9.8, segs, { p: 2.35, wobble: 0.055, phase: 0.15 });
    const shoalTop = makeOrganicRing(0, 0.1, 12.1, 9.4, segs, { p: 2.35, wobble: 0.055, phase: 0.15 });
    pushTaperedPrism(buf, 0, 0.1, -0.36, -0.26, shoalBot, shoalTop, shoalCol, 3);

    const beachBot = makeOrganicRing(0, 0.1, 11.45, 8.85, segs, { p: 2.40, wobble: 0.050, phase: 0.15 });
    const beachTop = makeOrganicRing(0, 0.1, 10.75, 8.30, segs, { p: 2.40, wobble: 0.048, phase: 0.15 });
    pushTaperedPrism(buf, 0, 0.1, -0.28, -0.09, beachBot, beachTop, sandCol, 4);

    const cliffBot = makeOrganicRing(0, 0.1, 10.35, 7.95, segs, { p: 2.45, wobble: 0.045, phase: 0.15 });
    const cliffTop = makeOrganicRing(0, 0.1, 9.95, 7.62, segs, { p: 2.45, wobble: 0.043, phase: 0.15 });
    pushTaperedPrism(buf, 0, 0.1, -0.10, 0.0, cliffBot, cliffTop, grassCol, 4);

    const meadowBot = makeOrganicRing(0, 0.1, 8.85, 6.65, 32, { p: 2.45, wobble: 0.036, phase: 0.15 });
    const meadowTop = makeOrganicRing(0, 0.1, 8.65, 6.50, 32, { p: 2.45, wobble: 0.034, phase: 0.15 });
    pushTaperedPrism(buf, 0, 0.1, -0.01, 0.025, meadowBot, meadowTop, meadowCol, 4);

    // 3. Stepped green hills on the island corners & north/south headlands
    for (let hi = 0; hi < CORNER_HILLS.length; hi++) {
      const h = CORNER_HILLS[hi];
      let prevY = 0.0;
      for (let ti = 0; ti < h.tiers.length; ti++) {
        const y1 = h.tiers[ti];
        const bSc = ti === 0 ? 1.0 : ti === 1 ? 0.74 : 0.48;
        const tSc = ti === 0 ? 0.84 : ti === 1 ? 0.60 : 0.36;
        const tierCol = ti === 0 ? grassCol : (ti === 1 ? hillCol : meadowCol);
        const bot = makeOrganicRing(h.x, h.z, h.rx * bSc, h.rz * bSc, 14, { p: 2.1, wobble: 0.075, phase: hi * 1.1 + ti * 0.4 });
        const top = makeOrganicRing(h.x, h.z, h.rx * tSc, h.rz * tSc, 14, { p: 2.1, wobble: 0.070, phase: hi * 1.1 + ti * 0.4 });
        pushTaperedPrism(buf, h.x, h.z, prevY - 0.02, y1, bot, top, tierCol, 4);
        prevY = y1;
      }
    }

    // 4. Rocky outcrops along hills/bluffs & offshore sea-stacks
    for (const rk of ROCK_OUTCROPS) {
      pushRockCluster(buf, rk.x, getHillSurfaceY(rk.x, rk.z) - 0.02, rk.z, rk.r, rk.h, rk.seed, rockCol, 1);
    }
    for (const st of SEA_STACKS) {
      pushRockCluster(buf, st.x, -0.34, st.z, st.r, st.h, st.seed, mixRgb(rockCol, [0.34, 0.38, 0.40], 0.3), 1);
    }

    // 5. Dirt footpaths + stepping stones linking central sanctuary plaza to all 6 village gateways
    for (const v of villages) {
      const gateSide = v.x < 0 ? 1 : -1;
      const gx = v.x + gateSide * 1.62;
      const gz = v.z;
      const sx = Math.sign(gx) * 1.65;
      const sz = clamp(gz * 0.36, -1.1, 1.1) + 0.15;
      const segCount = 5;
      for (let i = 0; i < segCount; i++) {
        const t0 = i / segCount;
        const t1 = (i + 1) / segCount;
        const tm = (t0 + t1) * 0.5;
        // Subtle organic curve offset perpendicular to path
        const bend = Math.sin(tm * Math.PI) * (v.z >= 0 ? 0.32 : -0.28);
        const ax = lerp(sx, gx, t0), az = lerp(sz, gz, t0) + Math.sin(t0 * Math.PI) * (v.z >= 0 ? 0.32 : -0.28);
        const bx = lerp(sx, gx, t1), bz = lerp(sz, gz, t1) + Math.sin(t1 * Math.PI) * (v.z >= 0 ? 0.32 : -0.28);
        const mx = (ax + bx) * 0.5;
        const mz = (az + bz) * 0.5;
        const segLen = Math.hypot(bx - ax, bz - az) * 0.56;
        const yaw = Math.atan2(bx - ax, bz - az);
        const rm = makeRotMat3(yaw, 0, 0);
        pushOrientedBox(buf, mx, 0.032, mz, 0.30, 0.016, segLen, rm, pathCol, 4);
        if (i % 2 === 1) {
          pushOrientedBox(buf, mx + bend * 0.08, 0.044, mz, 0.18, 0.012, 0.14, rm, plazaCol, 0);
        }
      }
    }

    // 6. Central Octagonal Stone Cobbled Plaza + Alignment Medallion + Warm Glowing Temple Brazier
    const plazaRim = makeOrganicRing(0, 0.15, 2.72, 2.52, 12, { p: 2.0, wobble: 0.0 });
    const plazaInner = makeOrganicRing(0, 0.15, 2.56, 2.38, 12, { p: 2.0, wobble: 0.0 });
    pushTaperedPrism(buf, 0, 0.15, 0.01, 0.065, plazaRim, plazaInner, plazaCol, 0);
    // Flush Alignment Mirror Rune Disc at center where Beast rests
    const discRim = makeOrganicRing(0, 0.15, 0.88, 0.88, 8, { p: 2.0, wobble: 0.0 });
    pushTaperedPrism(buf, 0, 0.15, 0.055, 0.088, discRim, discRim, [0.46, 0.45, 0.48], 1);
    const discGlow = makeOrganicRing(0, 0.15, 0.56, 0.56, 8, { p: 2.0, wobble: 0.0 });
    pushTaperedPrism(buf, 0, 0.15, 0.075, 0.098, discGlow, discGlow, runeCol, 2);

    // Temple Brazier at north edge of plaza (BRAZIER_POS)
    const bx = BRAZIER_POS.x, bz = BRAZIER_POS.z;
    const bStep0 = makeOrganicRing(bx, bz, 0.92, 0.86, 8, { p: 2.0, wobble: 0.0 });
    const bStep1 = makeOrganicRing(bx, bz, 0.74, 0.68, 8, { p: 2.0, wobble: 0.0 });
    pushTaperedPrism(buf, bx, bz, 0.04, 0.24, bStep0, bStep1, [0.56, 0.54, 0.50], 1);
    const bStemBot = makeOrganicRing(bx, bz, 0.36, 0.36, 8, { p: 2.0, wobble: 0.0 });
    const bStemTop = makeOrganicRing(bx, bz, 0.28, 0.28, 8, { p: 2.0, wobble: 0.0 });
    pushTaperedPrism(buf, bx, bz, 0.24, 0.66, bStemBot, bStemTop, [0.44, 0.42, 0.42], 1);
    const bBowlBot = makeOrganicRing(bx, bz, 0.32, 0.32, 8, { p: 2.0, wobble: 0.0 });
    const bBowlTop = makeOrganicRing(bx, bz, 0.58, 0.58, 8, { p: 2.0, wobble: 0.0 });
    pushTaperedPrism(buf, bx, bz, 0.64, 0.96, bBowlBot, bBowlTop, [0.36, 0.34, 0.36], 1);
    // Glowing warm temple embers & sculpted flame crystal
    const flameBot = makeOrganicRing(bx, bz, 0.36, 0.36, 6, { p: 2.0, wobble: 0.06, phase: 0.4 });
    const flameTop = makeOrganicRing(bx, bz, 0.08, 0.08, 6, { p: 2.0, wobble: 0.06, phase: 0.4 });
    pushTaperedPrism(buf, bx, bz, 0.94, 1.38, flameBot, flameTop, fireCol, 2);
    // Flanking carved temple standing stones
    for (const sx of [-1.52, 1.52]) {
      const stBot = makeOrganicRing(bx + sx, bz - 0.12, 0.26, 0.20, 6, { p: 2.0, wobble: 0.05 });
      const stTop = makeOrganicRing(bx + sx, bz - 0.12, 0.16, 0.13, 6, { p: 2.0, wobble: 0.05 });
      pushTaperedPrism(buf, bx + sx, bz - 0.12, 0.04, 1.02, stBot, stTop, [0.54, 0.52, 0.49], 1);
      pushBox(buf, bx + sx - 0.07, bx + sx + 0.07, 0.58, 0.86, bz - 0.02, bz + 0.09, runeCol, 2);
    }

    // 7. 6 Upgraded Villages: cozy palisade (weak), walled stone watchpost (medium), tall fortress towers (strong)
    for (const v of villages) {
      const isFriendly = v.owner === "friendly";
      const ownerCol = isFriendly ? [0.14, 0.52, 0.96] : [0.92, 0.18, 0.24];
      const teamRoofCol = isFriendly ? [0.12, 0.44, 0.84] : [0.78, 0.16, 0.22];
      const tribeCol = TRIBE_COLORS[v.tribe];
      const gateSide = v.x < 0 ? 1 : -1;
      const half = 1.48;
      const t = 0.17;
      const wh = v.wallH;

      if (v.defence === "weak") {
        // Cozy palisade hut cluster: warm packed earth yard + rustic cedar log palisade
        const yard = makeOrganicRing(v.x, v.z, 1.66, 1.62, 10, { p: 2.2, wobble: 0.03 });
        pushTaperedPrism(buf, v.x, v.z, 0.015, 0.058, yard, yard, [0.64, 0.54, 0.39], 4);

        const woodCol = [0.54, 0.37, 0.21];
        const railCol = [0.44, 0.29, 0.16];
        // Horizontal palisade rails
        pushBox(buf, v.x - half, v.x + half, 0.14, 0.22, v.z - half, v.z - half + 0.10, railCol, 4);
        pushBox(buf, v.x - half, v.x + half, 0.14, 0.22, v.z + half - 0.10, v.z + half, railCol, 4);
        const backX = gateSide > 0 ? v.x - half + 0.05 : v.x + half - 0.05;
        pushBox(buf, backX - 0.05, backX + 0.05, 0.14, 0.22, v.z - half, v.z + half, railCol, 4);
        // Individual vertical timber stakes along N/S & back sides
        for (let i = -4; i <= 4; i++) {
          const px = v.x + i * 0.34;
          const hN = 0.34 + ((i * 7 + 13) & 3) * 0.03;
          const hS = 0.34 + ((i * 5 + 9) & 3) * 0.03;
          pushBox(buf, px - 0.06, px + 0.06, 0.04, hN, v.z - half - 0.02, v.z - half + 0.11, woodCol, 4);
          pushBox(buf, px - 0.06, px + 0.06, 0.04, hS, v.z + half - 0.11, v.z + half + 0.02, woodCol, 4);
          const pz = v.z + i * 0.34;
          const hB = 0.36 + ((i * 3 + 7) & 3) * 0.03;
          pushBox(buf, backX - 0.06, backX + 0.06, 0.04, hB, pz - 0.06, pz + 0.06, woodCol, 4);
        }
        // Timber gateway posts + glowing tribe lantern caps
        const gateX = gateSide > 0 ? v.x + half - 0.06 : v.x - half + 0.06;
        for (const sz of [-0.62, 0.62]) {
          pushBox(buf, gateX - 0.09, gateX + 0.09, 0.04, 0.56, v.z + sz - 0.09, v.z + sz + 0.09, railCol, 4);
          pushBox(buf, gateX - 0.08, gateX + 0.08, 0.56, 0.72, v.z + sz - 0.08, v.z + sz + 0.08, tribeCol, 2);
        }
        // Cozy golden hay stack inside yard
        pushBox(buf, v.x - gateSide * 0.75 - 0.24, v.x - gateSide * 0.75 + 0.24, 0.05, 0.32, v.z + 0.68, v.z + 1.06, [0.86, 0.72, 0.30], 4);
      } else if (v.defence === "medium") {
        // Walled stone watchpost: warm dressed limestone walls, corner watch-turrets, gatehouse torches
        const wallCol = [0.68, 0.63, 0.56];
        const trimCol = [0.56, 0.52, 0.47];
        pushBox(buf, v.x - half, v.x + half, 0.02, 0.072, v.z - half, v.z + half, [0.56, 0.52, 0.46], 0);
        // Curtain walls (N, S, back, front gate flanks)
        pushBox(buf, v.x - half, v.x + half, 0.06, 0.06 + wh, v.z - half, v.z - half + t, wallCol, 1);
        pushBox(buf, v.x - half, v.x + half, 0.06, 0.06 + wh, v.z + half - t, v.z + half, wallCol, 1);
        const backX0 = gateSide > 0 ? v.x - half : v.x + half - t;
        const backX1 = gateSide > 0 ? v.x - half + t : v.x + half;
        pushBox(buf, backX0, backX1, 0.06, 0.06 + wh, v.z - half, v.z + half, wallCol, 1);
        const gateX0 = gateSide > 0 ? v.x + half - t : v.x - half;
        const gateX1 = gateSide > 0 ? v.x + half : v.x - half + t;
        pushBox(buf, gateX0, gateX1, 0.06, 0.06 + wh, v.z - half, v.z - 0.54, wallCol, 1);
        pushBox(buf, gateX0, gateX1, 0.06, 0.06 + wh, v.z + 0.54, v.z + half, wallCol, 1);
        // Subtle crenellation merlons on N & S walls
        for (let mx = -0.78; mx <= 0.79; mx += 0.52) {
          pushBox(buf, v.x + mx - 0.11, v.x + mx + 0.11, 0.06 + wh, 0.20 + wh, v.z - half, v.z - half + t, trimCol, 1);
          pushBox(buf, v.x + mx - 0.11, v.x + mx + 0.11, 0.06 + wh, 0.20 + wh, v.z + half - t, v.z + half, trimCol, 1);
        }
        // 4 corner stone watch-turrets with crisp team color trim bands
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const tx = v.x + sx * (half - 0.12);
            const tz = v.z + sz * (half - 0.12);
            pushBox(buf, tx - 0.20, tx + 0.20, 0.06, 0.94, tz - 0.20, tz + 0.20, wallCol, 1);
            pushBox(buf, tx - 0.24, tx + 0.24, 0.94, 1.04, tz - 0.24, tz + 0.24, teamRoofCol, 4);
          }
        }
        // Fortified gateway piers + glowing tribe torches
        for (const sz of [-0.56, 0.56]) {
          pushBox(buf, gateX0 - 0.05, gateX1 + 0.05, 0.06, 0.80, v.z + sz - 0.13, v.z + sz + 0.13, trimCol, 1);
          pushBox(buf, gateX0 - 0.02, gateX1 + 0.02, 0.80, 0.96, v.z + sz - 0.09, v.z + sz + 0.09, tribeCol, 2);
        }
      } else {
        // Strong fortress keep: high warm-granite crenellated walls, gatehouse lintel, 4 tall towers with glowing lanterns!
        const wallCol = [0.60, 0.58, 0.55];
        const darkStone = [0.46, 0.45, 0.46];
        const lanternCol = [1.0, 0.80, 0.34];
        pushBox(buf, v.x - half - 0.05, v.x + half + 0.05, 0.02, 0.09, v.z - half - 0.05, v.z + half + 0.05, [0.50, 0.49, 0.47], 0);
        // High curtain walls
        pushBox(buf, v.x - half, v.x + half, 0.08, 0.08 + wh, v.z - half, v.z - half + t + 0.02, wallCol, 1);
        pushBox(buf, v.x - half, v.x + half, 0.08, 0.08 + wh, v.z + half - t - 0.02, v.z + half, wallCol, 1);
        const backX0 = gateSide > 0 ? v.x - half : v.x + half - t - 0.02;
        const backX1 = gateSide > 0 ? v.x - half + t + 0.02 : v.x + half;
        pushBox(buf, backX0, backX1, 0.08, 0.08 + wh, v.z - half, v.z + half, wallCol, 1);
        const gateX0 = gateSide > 0 ? v.x + half - t - 0.02 : v.x - half;
        const gateX1 = gateSide > 0 ? v.x + half : v.x - half + t + 0.02;
        pushBox(buf, gateX0, gateX1, 0.08, 0.08 + wh, v.z - half, v.z - 0.54, wallCol, 1);
        pushBox(buf, gateX0, gateX1, 0.08, 0.08 + wh, v.z + 0.54, v.z + half, wallCol, 1);
        // Stone gatehouse bridge lintel spanning over gateway
        pushBox(buf, gateX0 - 0.04, gateX1 + 0.04, 0.78, 1.06, v.z - 0.58, v.z + 0.58, darkStone, 1);
        pushBox(buf, gateX0 - 0.02, gateX1 + 0.02, 1.06, 1.22, v.z - 0.56, v.z - 0.36, tribeCol, 2);
        pushBox(buf, gateX0 - 0.02, gateX1 + 0.02, 1.06, 1.22, v.z + 0.36, v.z + 0.56, tribeCol, 2);
        // Bold crenellations along N, S & back battlements
        for (let m = -0.82; m <= 0.83; m += 0.41) {
          pushBox(buf, v.x + m - 0.11, v.x + m + 0.11, 0.08 + wh, 0.28 + wh, v.z - half, v.z - half + t + 0.02, darkStone, 1);
          pushBox(buf, v.x + m - 0.11, v.x + m + 0.11, 0.08 + wh, 0.28 + wh, v.z + half - t - 0.02, v.z + half, darkStone, 1);
          pushBox(buf, backX0, backX1, 0.08 + wh, 0.28 + wh, v.z + m - 0.11, v.z + m + 0.11, darkStone, 1);
        }
        // 4 Tall Fortress Corner Towers with corbeled crowns, glowing lanterns & pitched team roofs
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const tx = v.x + sx * (half - 0.14);
            const tz = v.z + sz * (half - 0.14);
            pushBox(buf, tx - 0.27, tx + 0.27, 0.08, 1.48, tz - 0.27, tz + 0.27, darkStone, 1);
            // Glowing warm lantern windows on upper tower faces
            pushBox(buf, tx - 0.29, tx + 0.29, 1.02, 1.24, tz - 0.09, tz + 0.09, lanternCol, 2);
            pushBox(buf, tx - 0.09, tx + 0.09, 1.02, 1.24, tz - 0.29, tz + 0.29, lanternCol, 2);
            // Overhanging battlement collar
            pushBox(buf, tx - 0.32, tx + 0.32, 1.46, 1.62, tz - 0.32, tz + 0.32, wallCol, 1);
            // Crisp sapphire/crimson pitched pyramidal roof crown
            const rBot = makeOrganicRing(tx, tz, 0.34, 0.34, 4, { p: 2.0, wobble: 0.0, phase: Math.PI * 0.25 });
            const rTop = makeOrganicRing(tx, tz, 0.05, 0.05, 4, { p: 2.0, wobble: 0.0, phase: Math.PI * 0.25 });
            pushTaperedPrism(buf, tx, tz, 1.62, 2.04, rBot, rTop, teamRoofCol, 4);
          }
        }
      }

      // Crisp Team Pennant Mast (Sapphire Blue vs Crimson Red) + Glowing Tribe Finial
      const mastH = v.defence === "strong" ? 2.52 : v.defence === "medium" ? 2.16 : 1.82;
      const fx = v.x - gateSide * 0.86;
      const fz = v.z - 0.82;
      pushBox(buf, fx - 0.045, fx + 0.045, 0.05, mastH, fz - 0.045, fz + 0.045, [0.36, 0.26, 0.18], 4);
      // Tapered double-part team pennant
      pushBox(buf, fx + 0.04, fx + 0.62, mastH - 0.56, mastH - 0.10, fz - 0.035, fz + 0.035, ownerCol, 2);
      pushBox(buf, fx + 0.62, fx + 0.96, mastH - 0.46, mastH - 0.20, fz - 0.030, fz + 0.030, ownerCol, 2);
      pushBox(buf, fx - 0.10, fx + 0.10, mastH, mastH + 0.18, fz - 0.10, fz + 0.10, tribeCol, 2);
    }

    staticWorldBuf = buf;
    lastBuiltAlign = a;
  }

  function appendGodHand(buf) {
    // Sculptural warm translucent-golden aura palm <-> dark obsidian-crimson with alignment!
    // Using matId 2 with calibrated base luminance gives silky backlit aura shading with zero tile grout.
    const palmCol = visualAlign >= 0
      ? mixRgb([0.74, 0.64, 0.46], [0.88, 0.78, 0.52], visualAlign)
      : mixRgb([0.74, 0.64, 0.46], [0.22, 0.14, 0.18], -visualAlign);
    const tipCol = visualAlign >= 0
      ? mixRgb([0.84, 0.70, 0.40], [0.98, 0.86, 0.44], visualAlign)
      : mixRgb([0.84, 0.70, 0.40], [0.46, 0.14, 0.18], -visualAlign);
    const haloCol = visualAlign >= 0
      ? mixRgb([0.98, 0.78, 0.26], [1.0, 0.86, 0.34], visualAlign)
      : mixRgb([0.98, 0.78, 0.26], [0.98, 0.18, 0.26], -visualAlign);

    // Banking into velocity + physical gesture orientation
    let bankRoll = clamp(-hand.vx * 0.052, -0.44, 0.44);
    let bankPitch = clamp(hand.vz * 0.044, -0.36, 0.36) + 0.24;
    let extraYaw = 0;
    let fingerCurl = 0.24 + 0.05 * Math.sin(time * 2.5);

    if (hand.grabbedProp) {
      fingerCurl = 1.08;
      bankPitch += 0.26;
    } else if (hand.slapTimer > 0) {
      const p = 1.0 - hand.slapTimer / 0.46;
      const whip = p < 0.28 ? -Math.sin((p / 0.28) * Math.PI * 0.5) * 0.98
        : p < 0.58 ? lerp(-0.98, 1.40, (p - 0.28) / 0.30)
        : lerp(1.40, 0.0, (p - 0.58) / 0.42);
      bankRoll += whip * hand.slapDir * 0.88;
      extraYaw += whip * hand.slapDir * 0.56;
      fingerCurl = 0.04;
    } else if (hand.strokeTimer > 0) {
      const p = hand.strokeTimer / 0.85;
      const wave = Math.sin(time * 13.5) * 0.28 * p;
      bankRoll += wave;
      bankPitch += 0.18 * p;
      fingerCurl = 0.16 + 0.12 * Math.sin(time * 13.5);
    }

    const baseM = makeRotMat3(hand.yaw + extraYaw, bankPitch, bankRoll);
    const hx = hand.x, hy = hand.y, hz = hand.z;

    function emitLocalBox(lx, ly, lz, sx, sy, sz, localRot, col, matId = 2) {
      const m = localRot ? mulMat3(baseM, localRot) : baseM;
      const wp = xfVec3(baseM, lx, ly, lz);
      pushOrientedBox(buf, hx + wp[0], hy + wp[1], hz + wp[2], sx, sy, sz, m, col, matId);
    }

    // Soft floating circular wrist halo (10 glowing segments orbiting gently around the wrist!)
    const haloSegs = 10;
    const haloRad = 0.34 + 0.02 * Math.sin(time * 3.2);
    const haloSpin = time * 0.9;
    for (let i = 0; i < haloSegs; i++) {
      const a = haloSpin + (i / haloSegs) * Math.PI * 2;
      const lx = Math.cos(a) * haloRad;
      const ly = 0.04 + Math.sin(a) * haloRad * 0.52;
      const segRot = makeRotMat3(0, 0, a + Math.PI * 0.5);
      emitLocalBox(lx, ly, -0.52, 0.088, 0.026, 0.028, segRot, haloCol, 2);
    }

    // Tapered sculptural wrist & heel of palm -> broad arched knuckle ridge
    emitLocalBox(0, 0.03, -0.34, 0.19, 0.072, 0.11, null, palmCol, 2);
    emitLocalBox(0, 0.015, -0.14, 0.27, 0.084, 0.14, null, palmCol, 2);
    emitLocalBox(0, 0.005, 0.08, 0.33, 0.082, 0.21, null, palmCol, 2);
    // Raised arched dorsal ridge + glowing alignment sigil jewel
    emitLocalBox(0, 0.078, 0.04, 0.22, 0.034, 0.16, null, tipCol, 2);
    emitLocalBox(0, 0.112, 0.00, 0.11, 0.022, 0.11, makeRotMat3(Math.PI * 0.25, 0, 0), haloCol, 2);

    // Four gracefully tapered, curved 2-segment fingers (index, middle, ring, pinky)
    const fingerSpecs = [
      { ox: -0.24, oy: -0.01, len1: 0.22, len2: 0.17, splay:  0.11, w: 0.056 },
      { ox: -0.08, oy:  0.01, len1: 0.26, len2: 0.19, splay:  0.03, w: 0.058 },
      { ox:  0.09, oy:  0.00, len1: 0.24, len2: 0.18, splay: -0.04, w: 0.055 },
      { ox:  0.24, oy: -0.02, len1: 0.19, len2: 0.15, splay: -0.12, w: 0.048 },
    ];
    for (let i = 0; i < fingerSpecs.length; i++) {
      const f = fingerSpecs[i];
      const c1 = fingerCurl * (0.86 + i * 0.07);
      const c2 = fingerCurl * 1.52;
      const r1 = makeRotMat3(f.splay, c1, 0);
      const r2 = makeRotMat3(f.splay, c2, 0);
      const baseZ = 0.28;
      const p1z = baseZ + Math.cos(c1) * f.len1 * 0.5;
      const p1y = f.oy - Math.sin(c1) * f.len1 * 0.5;
      emitLocalBox(f.ox, p1y, p1z, f.w, f.w * 0.86, f.len1 * 0.52, r1, palmCol, 2);

      const jz = baseZ + Math.cos(c1) * f.len1;
      const jy = f.oy - Math.sin(c1) * f.len1;
      const p2z = jz + Math.cos(c2) * f.len2 * 0.5;
      const p2y = jy - Math.sin(c2) * f.len2 * 0.5;
      emitLocalBox(f.ox + Math.sin(f.splay) * 0.05, p2y, p2z, f.w * 0.80, f.w * 0.72, f.len2 * 0.52, r2, tipCol, 2);
    }

    // Sculptural 2-segment opposable thumb
    const tc1 = 0.30 + fingerCurl * 0.52;
    const tc2 = 0.48 + fingerCurl * 0.88;
    const tr1 = makeRotMat3(-0.62, tc1, -0.24);
    const tr2 = makeRotMat3(-0.42, tc2, -0.32);
    emitLocalBox(-0.36, -0.04, 0.04, 0.062, 0.052, 0.13, tr1, palmCol, 2);
    emitLocalBox(-0.47, -0.10 - tc1 * 0.06, 0.16, 0.050, 0.044, 0.12, tr2, tipCol, 2);
  }

  function syncWorldBuffer() {
    if (Math.abs(visualAlign - lastBuiltAlign) >= 0.02 || staticWorldBuf.length === 0) {
      buildStaticIsland(visualAlign);
    }
    const frameBuf = staticWorldBuf.slice();
    appendGodHand(frameBuf);
    studio.setWorldData(frameBuf);
  }

  // ---- VFX Spawners -------------------------------------------------------------------
  function spawnBurst(x, y, z, col, count = 12, speed = 2.4, { gravity = 4.2, size = 0.20, lift = 1.6 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const sp = speed * (0.45 + Math.random() * 0.75);
      const life = 0.60 + Math.random() * 0.45;
      particles.push({
        x, y, z,
        vx: Math.cos(a) * sp,
        vy: lift + Math.random() * 2.1,
        vz: Math.sin(a) * sp,
        col,
        gravity,
        life,
        maxLife: life,
        size: size * (0.72 + Math.random() * 0.58),
      });
    }
  }

  function spawnRing(x, z, col, maxRad = 2.6, dur = 0.55) {
    rings.push({ x, z, col, rad: 0.35, maxRad, life: dur, maxLife: dur });
  }

  // ---- Learning & Feedback Core -------------------------------------------------------
  function rebuildTree(highlightAttrs = null) {
    tree = buildDecisionTree(episodes, ATTRS.slice(0, attrsUsed));
    if (highlightAttrs) {
      const ev = evaluateTree(tree, highlightAttrs);
      pulsePath = ev.path;
      pulseTimer = 1.9;
    }
  }

  function updateThought(source, village, effectiveScore) {
    thoughtTimer = 2.55;
    if (!treeOn && attackWeight <= 0) {
      thoughtEn = "Attacking hurts... I quit.";
      thoughtPl = "Każdy atak boli... rezygnuję.";
      thoughtTimer = 3.8;
      return;
    }
    if (source === "observe-help") {
      thoughtEn = "Saw you help — I'll protect friendly!";
      thoughtPl = "Pomagasz swoim — będę chronić!";
      return;
    }
    if (source === "observe-peace") {
      thoughtEn = "You fed them? Sparing them...";
      thoughtPl = "Karmisz wroga? Oszczędzę ich...";
      return;
    }
    if (source === "observe-raid") {
      thoughtEn = "Saw you smash enemy — raid approved!";
      thoughtPl = "Atakujesz wroga — najazd dozwolony!";
      return;
    }
    if (source === "observe-cruel") {
      thoughtEn = "Crushed your own town... mirroring cruelty.";
      thoughtPl = "Niszczysz swoich... naśladuję okrucieństwo.";
      return;
    }

    if (effectiveScore < 0) {
      if (village && village.owner === "friendly") {
        const friendlySlaps = episodes.filter((e) => e.attrs.owner === "friendly" && e.score < 0).length;
        if (friendlySlaps === 1 && attrsUsed >= 2) {
          thoughtEn = "Bad because friendly, or weak wall?";
          thoughtPl = "Źle bo swoje, czy niski mur?";
        } else {
          thoughtEn = "Aha! Friendly = bad. Skipping F3!";
          thoughtPl = "Aha! Swoje = źle. Omijam F3!";
        }
      } else if (village && village.owner === "enemy" && village.defence === "strong") {
        thoughtEn = attrsUsed >= 2
          ? "Strong enemy walls hurt — skip!"
          : "Ouch... can't see walls (1 attr)!";
        thoughtPl = attrsUsed >= 2
          ? "Silne mury wroga bolą — omijam!"
          : "Auć... nie widzę murów (1 cecha)!";
      } else {
        thoughtEn = "Ow! Updating opinion tree...";
        thoughtPl = "Auć! Aktualizuję drzewo...";
      }
    } else {
      thoughtEn = village && village.owner === "enemy"
        ? "Nice! Enemy raids earn strokes!"
        : "Good beast! Reward logged.";
      thoughtPl = village && village.owner === "enemy"
        ? "Super! Najazdy na wroga dają głaski!"
        : "Grzeczna bestia! Nagroda zapisana.";
    }
  }

  function recordFeedback(village, rawScore, { source = "direct", silent = false, langHint = "en", handPos = null } = {}) {
    let score = rawScore;
    let wasNoisy = false;
    if (noisyFeedback && source === "direct" && Math.random() < NOISE_FLIP_PROB) {
      score = clamp(-rawScore * 0.85, -1.0, 1.0);
      wasNoisy = true;
    }

    if (source === "direct") {
      if (rawScore >= 0) {
        strokes++;
        alignment = clamp(alignment + 0.20, -1, 1); // [H]
        beast.hopTimer = 0.65;
        hand.strokeTimer = 0.85;
        // Golden sparkles rising + dual sun-gold/emerald stroke rings
        spawnBurst(beast.x, 1.45, beast.z, [1.0, 0.88, 0.34, 0.98], 16, 2.1, { gravity: 1.4, size: 0.22, lift: 2.2 });
        spawnBurst(beast.x, 1.65, beast.z, [1.0, 0.98, 0.78, 0.95], 10, 1.5, { gravity: 0.9, size: 0.16, lift: 2.6 });
        spawnRing(beast.x, beast.z, [1.0, 0.84, 0.30, 0.94], 2.45, 0.60);
        spawnRing(beast.x, beast.z, [0.36, 0.96, 0.66, 0.86], 1.75, 0.46);
        if (!silent && userInteracted) audio?.coinPickup?.();
      } else {
        slaps++;
        const isStrongSlap = rawScore <= -0.7;
        alignment = clamp(alignment - (isStrongSlap ? 0.22 : 0.08), -1, 1); // [H]
        beast.flinchTimer = 0.62;
        hand.slapTimer = 0.46;
        hand.slapDir = beast.x >= 0 ? -1 : 1;
        // Crisp crimson shockwave rings + sharp impact spark burst
        spawnBurst(beast.x, 1.32, beast.z, [1.0, 0.22, 0.26, 0.98], 18, 3.6, { gravity: 5.4, size: 0.21, lift: 1.5 });
        spawnBurst(beast.x, 1.25, beast.z, [1.0, 0.62, 0.26, 0.94], 8, 2.7, { gravity: 4.8, size: 0.16, lift: 1.8 });
        spawnRing(beast.x, beast.z, [1.0, 0.18, 0.24, 0.96], 3.25, 0.50);
        spawnRing(beast.x, beast.z, [1.0, 0.52, 0.26, 0.90], 2.15, 0.36);
        if (!silent && userInteracted) audio?.hammerImpact?.(true, false);
      }
      if (handPos) {
        hand.tx = handPos.x;
        hand.ty = handPos.y;
        hand.tz = handPos.z;
      } else {
        hand.tx = beast.x;
        hand.ty = rawScore >= 0 ? 1.85 : 1.70;
        hand.tz = beast.z;
      }
    }

    // Update Pavlovian global weight in parallel so toggling [T] reflects true slap/stroke history
    attackWeight = clamp(attackWeight + score * GLOBAL_LR, -1.5, 1.5);

    if (village) {
      episodes.push({
        attrs: { ...village.attrs },
        score,
        source,
        villageId: village.id,
        t: time,
      });
      village.flashColor = score >= 0 ? [0.32, 0.96, 0.58] : [1.0, 0.26, 0.30];
      village.flashTimer = 0.9;
      rebuildTree(village.attrs);
    }

    // Check Pavlovian collapse when tree is OFF
    if (!treeOn && attackWeight <= 0) {
      idle = true;
      beast.state = "IDLE_CURLED";
      beast.targetVillage = null;
      if (!silent && userInteracted) audio?.inputIgnored?.();
      setBanner(
        `Global weight ${attackWeight.toFixed(2)}: refuses to attack anything!`,
        `Globalna waga ${attackWeight.toFixed(2)}: bestia odmawia ataku na cokolwiek!`,
        "#f87171",
        3.4
      );
    } else if (wasNoisy) {
      setBanner(
        "NOISY FEEDBACK! Conflicting lesson scrambled the tree.",
        "ZASZUMIONY BODZIEC! Mylący sygnał zaburzył drzewo.",
        "#f59e0b",
        2.2
      );
    } else if (treeOn && source === "direct" && village && village.owner === "friendly" && score < 0) {
      const fSlaps = episodes.filter((e) => e.attrs.owner === "friendly" && e.score < 0).length;
      if (fSlaps >= 2 && attrsUsed >= 2) {
        setBanner(
          "2 SLAPS → GENERALIZED: owner=friendly (−1.00). Skips even unseen F3!",
          "2 KLAPSY → UOGÓLNIENIE: strona=swoje (−1.00). Omija nawet nieznane F3!",
          "#4ade80",
          2.8
        );
      } else if (fSlaps === 1 && attrsUsed === 1) {
        setBanner(
          "1 ATTR (Owner): 1 slap generalized fast, but wall defence is invisible!",
          "1 CECHA (Strona): 1 klaps wystarczył, ale nie widzi siły murów!",
          "#fbbf24",
          2.6
        );
      }
    }

    updateThought(source, village, score);
    requestHudRefresh?.();
  }

  function scoreVillage(v) {
    if (!treeOn) return attackWeight;
    return evaluateTree(tree, v.attrs).score;
  }

  function chooseNextVillage() {
    let best = null;
    let bestUtil = 0;
    for (const v of villages) {
      const pred = scoreVillage(v);
      if (pred <= 0) continue; // Learned to avoid (or global weight collapsed!)
      const util = pred + NOVELTY_WEIGHT / (1 + v.visits);
      if (util > bestUtil + 1e-6) {
        bestUtil = util;
        best = v;
      }
    }
    return best;
  }

  function handlePropLanding(prop) {
    // Check if landed on or near one of the 6 villages
    let hitV = null;
    let bestD = 2.45; // [H] village impact acceptance radius
    for (const v of villages) {
      const d = Math.hypot(prop.x - v.x, prop.z - v.z);
      if (d < bestD) {
        bestD = d;
        hitV = v;
      }
    }
    if (!hitV) return;

    if (prop.kind === "food") {
      if (hitV.owner === "friendly") {
        // Imitation / Empathy: player helped a friendly village!
        alignment = clamp(alignment + 0.24, -1, 1); // [H]
        beast.hopTimer = 0.7;
        spawnBurst(hitV.x, 0.9, hitV.z, [1.0, 0.86, 0.26, 0.95], 18, 2.8);
        spawnRing(hitV.x, hitV.z, [0.30, 0.96, 0.62, 0.90], 2.5, 0.65);
        if (userInteracted) audio?.coinPickup?.();
        recordFeedback(hitV, -0.95, { source: "observe-help", silent: true });
        setBanner(
          `IMITATION: Beast saw you feed ${hitV.id} → learned to protect friendly!`,
          `NAŚLADOWNICTWO: Bestia widzi pomoc dla ${hitV.id} → chroni swoje wioski!`,
          "#4ade80",
          2.6
        );
      } else {
        alignment = clamp(alignment + 0.14, -1, 1); // [H]
        spawnBurst(hitV.x, 0.9, hitV.z, [0.40, 0.92, 0.72, 0.95], 14, 2.2);
        if (userInteracted) audio?.coinPickup?.();
        recordFeedback(hitV, -0.60, { source: "observe-peace", silent: true });
        setBanner(
          `PEACE OFFERING: Beast saw you feed ${hitV.id} → sparing that class.`,
          `DAR POKOJU: Bestia widzi jedzenie dla ${hitV.id} → oszczędza tę klasę.`,
          "#38bdf8",
          2.4
        );
      }
    } else {
      // Boulder throw!
      spawnBurst(hitV.x, 0.85, hitV.z, [1.0, 0.36, 0.22, 0.95], 20, 3.6);
      spawnRing(hitV.x, hitV.z, [1.0, 0.28, 0.22, 0.94], 3.1, 0.60);
      if (hitV.owner === "enemy") {
        alignment = clamp(alignment - 0.16, -1, 1); // [H]
        if (userInteracted) audio?.hammerImpact?.(false, true);
        recordFeedback(hitV, 0.85, { source: "observe-raid", silent: true });
        setBanner(
          `IMITATION: Boulder on ${hitV.id} → Beast learned you approve raiding it!`,
          `NAŚLADOWNICTWO: Głaz na ${hitV.id} → Bestia uczy się atakować wroga!`,
          "#fb923c",
          2.6
        );
      } else {
        alignment = clamp(alignment - 0.36, -1, 1); // [H]
        if (userInteracted) audio?.playerHurt?.();
        recordFeedback(hitV, 0.90, { source: "observe-cruel", silent: true });
        setBanner(
          `CRUEL MIRROR: You smashed ${hitV.id} — alignment darkens & beast mirrors you!`,
          `OKRUTNE LUSTRO: Zniszczyłeś ${hitV.id} — świat ciemnieje, bestia powtarza!`,
          "#f87171",
          2.8
        );
      }
    }
  }

  // ---- Reset & Auto-Teacher Replay ----------------------------------------------------
  function clearRunState({ keepSettings = false } = {}) {
    time = 0;
    if (!keepSettings) {
      treeOn = true;
      attrsUsed = 3;
      mindGraphOn = true;
      noisyFeedback = false;
    }
    alignment = 0.0;
    visualAlign = 0.0;
    attackWeight = 1.0;
    idle = false;
    episodes = [];
    tree = buildDecisionTree(episodes, ATTRS.slice(0, attrsUsed));
    friendlyAttacks = 0;
    enemyRaids = 0;
    slaps = 0;
    strokes = 0;
    pulsePath = [];
    pulseTimer = 0;
    thoughtEn = "";
    thoughtPl = "";
    thoughtTimer = 0;
    bannerTimer = 0;

    for (const v of villages) {
      v.visits = 0;
      v.flashTimer = 0;
      v.testVerdict = null;
    }
    for (const p of props) {
      p.x = p.homeX; p.y = 0.02; p.z = p.homeZ;
      p.vx = p.vy = p.vz = 0;
      p.state = "idle";
      p.pendX = p.pendZ = p.pendVx = p.pendVz = 0;
      p.respawnTimer = 0;
    }

    beast.x = 0.0; beast.y = 0.02; beast.z = 0.15;
    beast.yaw = -0.9; beast.walkPhase = 0; beast.speedNorm = 0;
    beast.state = "THINK";
    beast.targetVillage = null;
    beast.stateTimer = AUTO_START_DELAY;
    beast.hopTimer = 0;
    beast.flinchTimer = 0;
    beast.lastActedVillage = null;

    hand.x = 0.0; hand.y = 3.2; hand.z = 1.8;
    hand.vx = hand.vy = hand.vz = 0;
    hand.tx = 0.0; hand.ty = 2.6; hand.tz = 1.4;
    hand.strokeTimer = 0; hand.slapTimer = 0;
    hand.grabbedProp = null;

    particles.length = 0;
    rings.length = 0;
    handTrail.length = 0;
    handTrailAcc = 0;

    auto.active = true;
    auto.started = false;
    auto.cycleTime = 0;
    auto.beatIndex = 0;
    auto.testActive = false;
    auto.testIndex = 0;
    auto.testTimer = 0;
    auto.doneWaitTimer = 0;
    auto.brokenHoldTimer = 0;

    lastBuiltAlign = 999;
    syncWorldBuffer();
  }

  function reset() {
    clearRunState({ keepSettings: false });
  }

  function replayAutoTeacher() {
    clearRunState({ keepSettings: true });
    setBanner(
      treeOn
        ? "AUTO-TEACHER: Watch the God Hand train the Beast in 5 lessons!"
        : "AUTO-TEACHER (ONE WEIGHT OFF): Watch 2 slaps break all attacking!",
      treeOn
        ? "AUTO-TRENER: Zobacz, jak Ręka uczy Bestię w 5 lekcjach!"
        : "AUTO-TRENER (1 WAGA WYŁ): Zobacz, jak 2 klapsy psują ataki!",
      treeOn ? "#fbbf24" : "#f87171",
      2.3
    );
  }

  reset();

  // ---- Per-Frame Update ---------------------------------------------------------------
  function update(dt) {
    time += dt;
    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
    if (pulseTimer > 0) pulseTimer = Math.max(0, pulseTimer - dt);
    if (thoughtTimer > 0) thoughtTimer = Math.max(0, thoughtTimer - dt);
    if (beast.hopTimer > 0) beast.hopTimer = Math.max(0, beast.hopTimer - dt);
    if (beast.flinchTimer > 0) beast.flinchTimer = Math.max(0, beast.flinchTimer - dt);
    if (hand.strokeTimer > 0) hand.strokeTimer = Math.max(0, hand.strokeTimer - dt);
    if (hand.slapTimer > 0) hand.slapTimer = Math.max(0, hand.slapTimer - dt);

    // Smooth visual alignment & morph sky + ambient lighting
    visualAlign += (alignment - visualAlign) * clamp(dt * 2.8, 0, 1);
    lerp3InPlace(skyTop, [0.06, 0.03, 0.07], [0.06, 0.16, 0.28], [0.09, 0.28, 0.44], visualAlign);
    lerp3InPlace(skyMid, [0.18, 0.06, 0.09], [0.16, 0.34, 0.44], [0.26, 0.54, 0.62], visualAlign);
    lerp3InPlace(skyBot, [0.28, 0.11, 0.10], [0.34, 0.44, 0.38], [0.64, 0.72, 0.54], visualAlign);
    lerp3InPlace(ambLow, [0.16, 0.09, 0.11], [0.16, 0.20, 0.24], [0.22, 0.28, 0.26], visualAlign);
    lerp3InPlace(ambHigh, [0.38, 0.24, 0.24], [0.48, 0.52, 0.56], [0.62, 0.66, 0.58], visualAlign);

    // Villagers & Sheep ambient life
    for (const vil of villagers) {
      vil.angle += vil.speed * dt;
      vil.phase += dt * 4.5;
      const nx = vil.village.x + Math.cos(vil.angle) * vil.rad;
      const nz = vil.village.z + Math.sin(vil.angle) * vil.rad;
      vil.yaw = Math.atan2(nx - vil.x, nz - vil.z);
      vil.x = nx;
      vil.z = nz;
    }
    for (const sh of sheep) {
      sh.phase += dt * 0.9;
      const nx = sh.homeX + Math.sin(sh.phase) * 0.55;
      const nz = sh.homeZ + Math.cos(sh.phase * 0.8) * 0.45;
      sh.yaw = Math.atan2(nx - sh.x, nz - sh.z);
      sh.x = nx;
      sh.z = nz;
    }
    for (const v of villages) {
      if (v.flashTimer > 0) v.flashTimer = Math.max(0, v.flashTimer - dt);
    }

    // Update 3D FX Particles, Shockwave Rings & God Hand Trail
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= (p.gravity ?? 4.2) * dt;
      if (p.y < 0.08) { p.y = 0.08; p.vy *= -0.3; }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      const prog = 1 - r.life / r.maxLife;
      r.rad = lerp(0.35, r.maxRad, prog);
    }
    for (let i = handTrail.length - 1; i >= 0; i--) {
      handTrail[i].life -= dt;
      if (handTrail[i].life <= 0) handTrail.splice(i, 1);
    }

    // Update Grabbable Boulders & Food Crates (spring-pendulum carry + parabolic toss!)
    for (const p of props) {
      if (p.state === "carried") {
        // Hanging pendulum lag underneath the God Hand
        const targetLagX = clamp(-hand.vx * 0.09, -0.75, 0.75);
        const targetLagZ = clamp(-hand.vz * 0.09, -0.75, 0.75);
        const k = 42.0, c = 8.2; // [H] pendulum swing stiffness & damping
        p.pendVx += (k * (targetLagX - p.pendX) - c * p.pendVx) * dt;
        p.pendVz += (k * (targetLagZ - p.pendZ) - c * p.pendVz) * dt;
        p.pendX += p.pendVx * dt;
        p.pendZ += p.pendVz * dt;
        p.x = hand.x + p.pendX;
        p.y = Math.max(0.25, hand.y - 0.88);
        p.z = hand.z + p.pendZ;
        p.yaw += dt * 1.4;
      } else if (p.state === "flying") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= GRAVITY * dt;
        p.yaw += dt * 4.0;
        if (p.y <= 0.03) {
          p.y = 0.02;
          p.vx *= 0.25;
          p.vz *= 0.25;
          p.vy = 0;
          p.state = "landed";
          p.respawnTimer = 4.2; // [H] returns to clearing after 4.2 s
          handlePropLanding(p);
        }
      } else if (p.state === "landed") {
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= Math.max(0, 1 - 6.0 * dt);
        p.vz *= Math.max(0, 1 - 6.0 * dt);
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          p.x = p.homeX; p.y = 0.02; p.z = p.homeZ;
          p.vx = p.vy = p.vz = 0;
          p.state = "idle";
        }
      }
    }

    // ---- Beast Decision & Auto-Teacher Loop -------------------------------------------
    if (auto.active) auto.cycleTime += dt;

    if (beast.state === "IDLE_CURLED") {
      // Slump toward center clearing and curl up!
      const dx = 0.0 - beast.x, dz = 0.15 - beast.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.35) {
        beast.x += (dx / dist) * 2.2 * dt;
        beast.z += (dz / dist) * 2.2 * dt;
        beast.yaw = Math.atan2(dx, dz);
        beast.walkPhase += dt * 6.0;
        beast.speedNorm = 0.5;
      } else {
        beast.speedNorm = 0.0;
      }
      if (auto.active) {
        auto.brokenHoldTimer += dt;
        if (auto.brokenHoldTimer >= 7.5) {
          clearRunState({ keepSettings: true });
        }
      }
    } else if (beast.state === "TEST_SCAN") {
      // Auto-Teacher Test Round: scan all 6 villages with verdict beams!
      beast.speedNorm = 0;
      auto.testTimer -= dt;
      if (auto.testTimer <= 0) {
        if (auto.testIndex < villages.length) {
          const tv = villages[auto.testIndex];
          const sc = scoreVillage(tv);
          const willRaid = sc > 0;
          tv.testVerdict = willRaid ? "RAID" : "SKIP";
          tv.flashColor = willRaid ? [0.34, 0.96, 0.58] : [1.0, 0.30, 0.34];
          tv.flashTimer = 1.4;
          beast.yaw = Math.atan2(tv.x - beast.x, tv.z - beast.z);
          if (treeOn) {
            pulsePath = evaluateTree(tree, tv.attrs).path;
            pulseTimer = 1.1;
          }
          if (!hand.pointerActive) {
            hand.tx = tv.x * 0.65;
            hand.ty = 2.6;
            hand.tz = tv.z * 0.65;
          }
          auto.testIndex++;
          auto.testTimer = 1.25; // [H] pace per village during Test Round
        } else {
          // Summarize all 6 verdicts!
          let friendlySkipped = 0, enemyRaided = 0, strongSkipped = 0;
          for (const v of villages) {
            const raid = scoreVillage(v) > 0;
            if (v.owner === "friendly" && !raid) friendlySkipped++;
            if (v.owner === "enemy" && raid) enemyRaided++;
            if (v.owner === "enemy" && v.defence === "strong" && !raid) strongSkipped++;
          }
          setBanner(
            `TEST ROUND: ${friendlySkipped} friendly skipped · ${enemyRaided} enemy raids · ${strongSkipped} strong skipped`,
            `RUNDA TESTU: ${friendlySkipped} swoich ominiętych · ${enemyRaided} najazdów · ${strongSkipped} silna ominięta`,
            "#4ade80",
            7.5
          );
          thoughtEn = `${friendlySkipped} friendly safe · ${enemyRaided} raids!`;
          thoughtPl = `${friendlySkipped} swoich bezpiecznych · ${enemyRaided} najazdów!`;
          thoughtTimer = 3.6;
          beast.state = "TEST_HOLD";
          auto.doneWaitTimer = 9.2; // [H] hold summary before looping (~44 s total cycle)
        }
      }
    } else if (beast.state === "TEST_HOLD") {
      beast.speedNorm = 0;
      auto.doneWaitTimer -= dt;
      if (auto.doneWaitTimer <= 0 && auto.active) {
        clearRunState({ keepSettings: true });
      }
    } else if (beast.state === "THINK") {
      beast.speedNorm = 0;
      beast.stateTimer -= dt;
      if (beast.stateTimer <= 0) {
        if (auto.active) auto.started = true;

        // Check if Auto-Teacher finished the 5-lesson training sequence and should run Test Round
        const allEnemiesChecked = villages.filter((v) => v.owner === "enemy").every((v) => v.visits >= 1);
        const allFriendlySafe = villages.filter((v) => v.owner === "friendly").every((v) => scoreVillage(v) <= 0);
        if (auto.active && treeOn && allFriendlySafe && allEnemiesChecked) {
          beast.state = "TEST_SCAN";
          auto.testActive = true;
          auto.testIndex = 0;
          auto.testTimer = 0.4;
          for (const v of villages) v.testVerdict = null;
          setBanner(
            "TEST ROUND: Evaluating all 6 villages with the learned tree!",
            "RUNDA TESTU: Bestia ocenia wszystkie 6 wiosek nauczonym drzewem!",
            "#38bdf8",
            2.2
          );
        } else {
          const next = chooseNextVillage();
          if (!next) {
            idle = true;
            beast.state = "IDLE_CURLED";
            beast.targetVillage = null;
            if (!treeOn) {
              setBanner(
                `Global weight ${attackWeight.toFixed(2)}: refuses to attack anything!`,
                `Globalna waga ${attackWeight.toFixed(2)}: bestia odmawia ataku na cokolwiek!`,
                "#f87171",
                3.4
              );
            }
          } else {
            idle = false;
            beast.targetVillage = next;
            beast.state = "MOVE";
            if (treeOn) {
              pulsePath = evaluateTree(tree, next.attrs).path;
              pulseTimer = 1.0;
            }
          }
        }
      }
    } else if (beast.state === "MOVE" && beast.targetVillage) {
      const v = beast.targetVillage;
      // Stop right outside the village gateway
      const gateSide = v.x < 0 ? 1 : -1;
      const gx = v.x + gateSide * 1.92;
      const gz = v.z;
      const dx = gx - beast.x, dz = gz - beast.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.26) {
        beast.x += (dx / dist) * BEAST_SPEED * dt;
        beast.z += (dz / dist) * BEAST_SPEED * dt;
        beast.yaw = Math.atan2(dx, dz);
        beast.walkPhase += dt * 11.5;
        beast.speedNorm = 1.0;
        // In Auto-Teacher mode, God Hand glides expectantly near the beast
        if (auto.active && !hand.pointerActive && !hand.grabbedProp) {
          hand.tx = lerp(beast.x, v.x, 0.35);
          hand.ty = 2.65;
          hand.tz = lerp(beast.z, v.z, 0.35) + 0.4;
        }
      } else {
        // Arrived at village -> raid / act!
        beast.yaw = Math.atan2(v.x - beast.x, v.z - beast.z);
        beast.speedNorm = 0;
        beast.lastActedVillage = v;
        v.visits++;
        if (v.owner === "friendly") {
          friendlyAttacks++;
          v.flashColor = [1.0, 0.35, 0.25];
          v.flashTimer = 0.85;
          spawnBurst(v.x + gateSide * 1.2, 0.75, v.z, [0.98, 0.42, 0.26, 0.90], 10, 2.0);
        } else {
          enemyRaids++;
          v.flashColor = [1.0, 0.74, 0.22];
          v.flashTimer = 0.85;
          spawnBurst(v.x + gateSide * 1.2, 0.75, v.z, [1.0, 0.72, 0.22, 0.92], 12, 2.3);
        }
        if (userInteracted) audio?.hitEnemy?.(false);
        beast.state = "WAIT_FB";
        beast.stateTimer = auto.active ? 0.85 : 2.3; // [H] short Auto-Teacher reaction vs generous manual window
        requestHudRefresh?.();
      }
    } else if (beast.state === "WAIT_FB") {
      beast.speedNorm = 0;
      beast.stateTimer -= dt;
      if (beast.stateTimer <= 0) {
        if (auto.active && beast.lastActedVillage) {
          const v = beast.lastActedVillage;
          // Auto-Teacher delivers the principled lesson for this village!
          const fb = v.owner === "friendly"
            ? SLAP_FB
            : (v.defence === "strong" ? LIGHT_SLAP_FB : STROKE_FB);
          recordFeedback(v, fb, { source: "direct", silent: !userInteracted });
          auto.beatIndex++;
          if (!idle) {
            beast.state = "THINK";
            beast.stateTimer = 2.45; // [H] beat pause so player reads the tree split & thought bubble
          }
        } else {
          beast.state = "THINK";
          beast.stateTimer = 0.75;
        }
      }
    }

    // ---- Critically-Damped Spring Physics for the 3D God Hand --------------------------
    if (hand.pointerActive) {
      hand.pointerIdleTime += dt;
      if (hand.pointerIdleTime > 4.5 && auto.active && !hand.grabbedProp) {
        hand.pointerActive = false;
      }
    }
    const hoverTargetY = hand.grabbedProp ? 2.55
      : hand.slapTimer > 0 ? 1.55
      : hand.strokeTimer > 0 ? 1.72
      : 2.35 + 0.10 * Math.sin(time * 2.4);
    const goalY = hand.pointerActive ? hoverTargetY : hand.ty;

    const ax = HAND_OMEGA * HAND_OMEGA * (hand.tx - hand.x) - 2 * HAND_ZETA * HAND_OMEGA * hand.vx;
    const ay = HAND_OMEGA * HAND_OMEGA * (goalY - hand.y) - 2 * HAND_ZETA * HAND_OMEGA * hand.vy;
    const az = HAND_OMEGA * HAND_OMEGA * (hand.tz - hand.z) - 2 * HAND_ZETA * HAND_OMEGA * hand.vz;
    hand.vx += ax * dt;
    hand.vy += ay * dt;
    hand.vz += az * dt;
    hand.x = clamp(hand.x + hand.vx * dt, -9.5, 9.5);
    hand.y = clamp(hand.y + hand.vy * dt, 0.75, 4.8);
    hand.z = clamp(hand.z + hand.vz * dt, -7.5, 7.5);

    // Subtle hand yaw toward beast or movement direction + smooth spring trail sampling
    const desiredYaw = Math.atan2(beast.x - hand.x, beast.z - hand.z) * 0.25;
    hand.yaw += (desiredYaw - hand.yaw) * clamp(dt * 4.5, 0, 1);
    handTrailAcc += dt;
    const handSpd = Math.hypot(hand.vx, hand.vy, hand.vz);
    if (handTrailAcc >= 0.024 && (handSpd > 0.45 || hand.strokeTimer > 0 || hand.slapTimer > 0)) {
      handTrailAcc = 0;
      const trailCol = hand.slapTimer > 0
        ? [1.0, 0.22, 0.28]
        : visualAlign >= 0
          ? [1.0, 0.84, 0.34]
          : [0.98, 0.24, 0.30];
      handTrail.push({ x: hand.x, y: hand.y, z: hand.z, life: 0.34, maxLife: 0.34, col: trailCol });
      if (handTrail.length > 14) handTrail.shift();
    }

    // Beast hop/flinch vertical bounce
    beast.y = beast.state === "IDLE_CURLED"
      ? -0.22 + 0.02 * Math.sin(time * 2.0)
      : 0.02 + (beast.hopTimer > 0 ? Math.abs(Math.sin(beast.hopTimer * Math.PI * 3.0)) * 0.52 : 0);

    syncWorldBuffer();
  }

  // ---- Unified Top-Right Mind Graph & Alignment Panel + Decluttered 2D Overlay ---------
  function drawDecisionTreeDiagram(ctx, innerX, innerY, innerW, innerH, isPl) {
    if (!treeOn) {
      const broken = attackWeight <= 0;
      const pulse = broken ? 0.5 + 0.5 * Math.sin(time * 7.0) : 0;
      const bw = Math.min(238, innerW - 12);
      const bh = 54;
      const bx = innerX + (innerW - bw) * 0.5;
      const by = innerY + Math.max(8, (innerH - bh) * 0.44);

      ctx.fillStyle = broken ? `rgba(127, 29, 29, ${0.72 + 0.22 * pulse})` : "rgba(30, 41, 59, 0.92)";
      ctx.strokeStyle = broken ? "#f87171" : "#fbbf24";
      ctx.lineWidth = broken ? 2.0 : 1.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 8);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 11.5px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = broken ? "#fecaca" : "#fde68a";
      const sign = attackWeight >= 0 ? "+" : "";
      ctx.fillText(
        broken
          ? (isPl ? `ATAK: ${sign}${attackWeight.toFixed(2)} (ZEPSUTE)` : `ATTACK: ${sign}${attackWeight.toFixed(2)} (BROKEN)`)
          : (isPl ? `ATAK: ${sign}${attackWeight.toFixed(2)}` : `ATTACK: ${sign}${attackWeight.toFixed(2)}`),
        bx + bw * 0.5,
        by + 20,
        bw - 12
      );
      ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = broken ? "#fca5a5" : "#94a3b8";
      ctx.fillText(
        broken
          ? (isPl ? "✗ 0 najazdów · wszystkie 6 wiosek zablokowane" : "✗ 0 raids · all 6 villages blocked")
          : (isPl ? "Jedna waga — brak rozróżnienia cech" : "Single weight — blind to attributes"),
        bx + bw * 0.5,
        by + 39,
        bw - 12
      );
      return;
    }

    if (tree.kind === "leaf" && tree.isPrior) {
      const cx = innerX + innerW * 0.5;
      const cy = innerY + innerH * 0.44;
      ctx.fillStyle = "rgba(120, 53, 15, 0.58)";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cx - 56, cy - 13, 112, 26, 6);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#fde68a";
      ctx.fillText(`PRIOR: +${PRIOR.toFixed(2)}`, cx, cy + 0.5);
      ctx.font = "600 9px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText(
        isPl ? "Czekam na pierwszą lekcję..." : "Exploring — awaiting first lesson...",
        cx,
        cy + 28,
        innerW - 12
      );
      return;
    }

    function countLeaves(n) {
      if (!n || n.kind === "leaf") return 1;
      let c = 0;
      for (const child of Object.values(n.children)) c += countLeaves(child);
      if (n.specialized) c += 1;
      return Math.max(1, c);
    }

    function maxDepth(n) {
      if (!n || n.kind === "leaf") return 0;
      let d = 0;
      for (const ch of Object.values(n.children)) d = Math.max(d, maxDepth(ch) + 1);
      return Math.max(1, d);
    }

    const totalDepth = Math.max(1, maxDepth(tree));
    const levelH = Math.min(44, (innerH - 22) / totalDepth);
    const pulseWave = 0.5 + 0.5 * Math.sin(time * 8.0);

    function drawNode(n, x0, x1, depth) {
      const cx = (x0 + x1) * 0.5;
      const cy = innerY + 12 + depth * levelH;
      const isHot = pulseTimer > 0 && pulsePath.includes(n.pathKey);

      if (n.kind === "leaf") {
        const val = n.value;
        const col = n.isPrior ? "#fbbf24" : (val >= 0 ? "#4ade80" : "#f87171");
        const bg = n.isPrior ? "rgba(120, 53, 15, 0.70)" : (val >= 0 ? "rgba(20, 83, 45, 0.84)" : "rgba(127, 29, 29, 0.86)");
        const label = `${val >= 0 ? "+" : ""}${val.toFixed(1)}`;
        const nw = 42, nh = 18;
        if (isHot) {
          ctx.save();
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.35 + 0.45 * pulseWave;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.roundRect(cx - nw * 0.5 - 2, cy - nh * 0.5 - 2, nw + 4, nh + 4, 6);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = bg;
        ctx.strokeStyle = isHot ? "#ffffff" : col;
        ctx.lineWidth = isHot ? 1.9 : 1.3;
        ctx.beginPath();
        ctx.roundRect(cx - nw * 0.5, cy - nh * 0.5, nw, nh, 5);
        ctx.fill();
        ctx.stroke();
        ctx.font = "800 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = col;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, cx, cy + 0.5);
        return;
      }

      const entries = Object.entries(n.children);
      const totalLeaves = countLeaves(n);
      let cursor = x0;

      for (const [val, child] of entries) {
        const wFrac = countLeaves(child) / totalLeaves;
        const nx0 = cursor;
        const nx1 = cursor + (x1 - x0) * wFrac;
        cursor = nx1;
        const childCx = (nx0 + nx1) * 0.5;
        const childCy = innerY + 12 + (depth + 1) * levelH;
        const edgeHot = pulseTimer > 0 && pulsePath.includes(child.pathKey);

        ctx.strokeStyle = edgeHot ? "#fbbf24" : "rgba(148, 163, 184, 0.52)";
        ctx.lineWidth = edgeHot ? 2.1 : 1.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 9);
        ctx.lineTo(childCx, childCy - 9);
        ctx.stroke();

        // Crisp readable edge value pill
        const mx = lerp(cx, childCx, 0.52);
        const my = lerp(cy + 9, childCy - 9, 0.48);
        const valTxt = localizeVal(val, isPl);
        ctx.font = "700 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        const tw = ctx.measureText(valTxt).width + 6;
        ctx.fillStyle = "rgba(10, 14, 24, 0.90)";
        ctx.beginPath();
        ctx.roundRect(mx - tw * 0.5, my - 6, tw, 12, 3);
        ctx.fill();
        ctx.fillStyle = val === "friendly" ? "#60a5fa" : (val === "enemy" ? "#fca5a5" : "#e2e8f0");
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(valTxt, mx, my + 0.5);

        drawNode(child, nx0, nx1, depth + 1);
      }

      if (n.specialized) {
        const wFrac = 1 / totalLeaves;
        const nx0 = cursor;
        const nx1 = cursor + (x1 - x0) * wFrac;
        const childCx = (nx0 + nx1) * 0.5;
        const childCy = innerY + 12 + (depth + 1) * levelH;
        ctx.save();
        ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy + 9);
        ctx.lineTo(childCx, childCy - 9);
        ctx.stroke();
        ctx.restore();
        ctx.font = "700 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = "#fde68a";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("?", lerp(cx, childCx, 0.52), lerp(cy + 9, childCy - 9, 0.48));
        ctx.fillStyle = "rgba(120, 53, 15, 0.52)";
        ctx.strokeStyle = "rgba(251, 191, 36, 0.68)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(childCx - 19, childCy - 8, 38, 16, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fde68a";
        ctx.fillText(`+${PRIOR.toFixed(1)}`, childCx, childCy + 0.5);
      }

      // Split attribute node pill
      const attrLbl = localizeAttr(n.attr, isPl).toUpperCase();
      const nw = Math.max(50, attrLbl.length * 6.5 + 14);
      const nh = 18;
      if (isHot) {
        ctx.save();
        ctx.strokeStyle = "#fde047";
        ctx.globalAlpha = 0.30 + 0.45 * pulseWave;
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.roundRect(cx - nw * 0.5 - 2, cy - nh * 0.5 - 2, nw + 4, nh + 4, 6);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = isHot ? "rgba(56, 189, 248, 0.34)" : "rgba(30, 41, 59, 0.96)";
      ctx.strokeStyle = isHot ? "#fde047" : "#38bdf8";
      ctx.lineWidth = isHot ? 1.9 : 1.3;
      ctx.beginPath();
      ctx.roundRect(cx - nw * 0.5, cy - nh * 0.5, nw, nh, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = "800 9px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.fillStyle = "#e0f2fe";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(attrLbl, cx, cy + 0.5);
    }

    drawNode(tree, innerX, innerX + innerW, 0);
  }

  function drawUnifiedPanel(ctx, cssW, cssH, beastHeadPt, isPl) {
    const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
    const panelW = 310;
    const panelH = mindGraphOn ? 248 : 88;
    const px = cssW - panelW - 14;
    const py = Math.max(54, Math.round(hdrBottom) + 8);
    const broken = !treeOn && attackWeight <= 0;

    // Subtle curved dashed leader line from panel's left edge straight to the Beast's 3D head
    if (mindGraphOn && beastHeadPt && beastHeadPt.x < px - 10) {
      ctx.save();
      const startX = px;
      const startY = py + 144;
      const dx = startX - beastHeadPt.x;
      const cp1x = startX - Math.min(92, dx * 0.42);
      const cp2x = beastHeadPt.x + Math.min(64, dx * 0.28);
      const lineCol = broken ? "rgba(248, 113, 113, 0.72)" : "rgba(251, 191, 36, 0.60)";
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 1.45;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.bezierCurveTo(cp1x, startY, cp2x, beastHeadPt.y - 10, beastHeadPt.x, beastHeadPt.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Anchor dot on panel left edge + pulsing dot on beast's head
      ctx.fillStyle = broken ? "#f87171" : "#fbbf24";
      ctx.beginPath();
      ctx.arc(startX, startY, 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(beastHeadPt.x, beastHeadPt.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
      if (pulseTimer > 0) {
        ctx.strokeStyle = broken ? "rgba(248, 113, 113, 0.65)" : "rgba(251, 191, 36, 0.65)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(beastHeadPt.x, beastHeadPt.y, 6.5 + 2.0 * Math.sin(time * 9.0), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.fillStyle = "rgba(10, 14, 25, 0.90)";
    ctx.strokeStyle = broken
      ? "rgba(248, 113, 113, 0.90)"
      : (pulseTimer > 0 ? "rgba(251, 191, 36, 0.88)" : "rgba(148, 163, 184, 0.42)");
    ctx.lineWidth = pulseTimer > 0 ? 1.8 : 1.3;
    ctx.beginPath();
    ctx.roundRect(px, py, panelW, panelH, 10);
    ctx.fill();
    ctx.stroke();

    // Top Header Row: Mode + Alignment Badge
    ctx.textBaseline = "middle";
    ctx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = treeOn ? "#fbbf24" : "#f87171";
    const modeLbl = treeOn
      ? (isPl ? `DRZEWO ID3 · ${attrsUsed} CECH${noisyFeedback ? " · SZUM" : ""}` : `ID3 MIND TREE · ${attrsUsed} ATTRS${noisyFeedback ? " · NOISE" : ""}`)
      : (isPl ? `PAWŁOW · 1 WAGA` : `PAVLOV · 1 WEIGHT`);
    ctx.fillText(modeLbl, px + 12, py + 15, panelW - 92);

    ctx.textAlign = "right";
    ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
    const alignWord = alignment > 0.18 ? (isPl ? "DOBRO" : "GOOD")
      : alignment < -0.18 ? (isPl ? "MROK" : "EVIL")
      : (isPl ? "NEUT." : "NEUT");
    ctx.fillStyle = alignment > 0.18 ? "#4ade80" : alignment < -0.18 ? "#f87171" : "#94a3b8";
    ctx.fillText(`${alignWord} ${alignment >= 0 ? "+" : ""}${alignment.toFixed(2)}`, px + panelW - 12, py + 15);

    // Compact Alignment Bar: Evil <- o -> Good
    const barY = py + 31;
    const barH = 10;
    const bx = px + 44;
    const bw = panelW - 88;
    ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "#fca5a5";
    ctx.fillText(isPl ? "Zło" : "Evil", px + 12, barY + barH * 0.5);
    ctx.textAlign = "right";
    ctx.fillStyle = "#86efac";
    ctx.fillText(isPl ? "Dobro" : "Good", px + panelW - 12, barY + barH * 0.5);

    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0.0, "#dc2626");
    grad.addColorStop(0.5, "#475569");
    grad.addColorStop(1.0, "#10b981");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx, barY, bw, barH, 5);
    ctx.fill();

    const thumbX = bx + clamp((alignment + 1) * 0.5, 0, 1) * bw;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(thumbX, barY + barH * 0.5, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 1-line Compact Counters
    ctx.textAlign = "center";
    ctx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(
      isPl
        ? `Lekcje: ${episodes.length} · Swoje: ${friendlyAttacks} · Najazdy: ${enemyRaids}`
        : `Episodes: ${episodes.length} · Friendly: ${friendlyAttacks} · Raids: ${enemyRaids}`,
      px + panelW * 0.5,
      py + 54,
      panelW - 20
    );

    if (mindGraphOn) {
      // Divider above tree
      ctx.strokeStyle = "rgba(148, 163, 184, 0.20)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 10, py + 65);
      ctx.lineTo(px + panelW - 10, py + 65);
      ctx.stroke();

      // Middle: Live Visual Decision-Tree Mind Graph
      drawDecisionTreeDiagram(ctx, px + 8, py + 71, panelW - 16, 146, isPl);

      // Divider above footer hint
      ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
      ctx.beginPath();
      ctx.moveTo(px + 10, py + panelH - 22);
      ctx.lineTo(px + panelW - 10, py + panelH - 22);
      ctx.stroke();
    }

    // Bottom: 1-line compact key hint
    ctx.textAlign = "center";
    ctx.font = "600 8.8px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(
      isPl
        ? "Klik: Głask · Shift: Klaps · Rzut · 1-3 F X"
        : "Click: Stroke · Shift: Slap · Drag: Toss · 1-3 F X",
      px + panelW * 0.5,
      py + panelH - 11,
      panelW - 16
    );
    ctx.restore();

    return { px, py, panelW, panelH };
  }

  function drawThoughtBubble(ctx, bx, by, text, cssW, cssH, broken, alpha) {
    if (!text || alpha <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
    const tw = ctx.measureText(text).width;
    const bw = Math.min(cssW - 32, tw + 18);
    const bh = 22;
    const x = clamp(bx - bw * 0.5, 12, cssW - bw - 12);
    const y = clamp(by - bh - 16, 58, cssH - bh - 24);

    ctx.fillStyle = "rgba(12, 18, 32, 0.90)";
    ctx.strokeStyle = broken ? "#f87171" : "#fbbf24";
    ctx.lineWidth = 1.35;
    for (const [r, dy] of [[2.6, 11], [4.0, 5]]) {
      ctx.beginPath();
      ctx.arc(clamp(bx, x + 12, x + bw - 12), y + bh + dy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = broken ? "#fecaca" : "#fef3c7";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + bw * 0.5, y + bh * 0.5 + 0.5, bw - 12);
    ctx.restore();
  }

  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    ctx.clearRect(0, 0, cssW, cssH);
    const isPl = lang === "pl";
    const isCompact = cssW < 640;
    const noHud = document.body.classList.contains("no-hud");

    const panelW = 310;
    const panelH = mindGraphOn ? 248 : 88;
    const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
    const panelRightGuardX = cssW - panelW - 26;
    const panelBottomGuardY = Math.max(54, Math.round(hdrBottom) + 8) + panelH + 14;

    let beastHeadPt = null;
    if (viewProj) {
      // Decluttered crisp village tags (F1 · WEAK, E3 · STRONG — 9.5px, zero numeric spam)
      for (const v of villages) {
        const pt = projectToScreen(viewProj, v.x, 0.25, v.z + 1.58, cssW, cssH);
        if (!pt) continue;
        const defTxt = v.defence === "weak"
          ? (isPl ? "SŁABE" : "WEAK")
          : v.defence === "medium"
            ? (isPl ? "ŚRED." : "MED")
            : (isPl ? "SILNE" : "STRONG");

        let pillTxt = `${v.id} · ${defTxt}`;
        let pillCol = v.owner === "friendly" ? "#60a5fa" : "#f87171";

        if (v.testVerdict) {
          const vLbl = v.testVerdict === "RAID" ? (isPl ? "✓ NAJAZD" : "✓ RAID") : (isPl ? "✗ OMIŃ" : "✗ SKIP");
          pillTxt = `${v.id} ${vLbl}`;
          pillCol = v.testVerdict === "RAID" ? "#4ade80" : "#f87171";
        }

        const safeX = (!isCompact && !noHud && pt.y < panelBottomGuardY && pt.x > panelRightGuardX - 36)
          ? Math.min(pt.x, panelRightGuardX - 36)
          : pt.x;
        drawWorldPill(ctx, safeX, pt.y, pillTxt, pillCol, cssW, cssH, isCompact ? 8.5 : 9.5);
      }

      // Beast head screen anchor & concise learning-beat thought bubble (shown ONLY during active beats!)
      beastHeadPt = projectToScreen(viewProj, beast.x, beast.y + 1.95, beast.z, cssW, cssH);
      if (beastHeadPt && !noHud && thoughtTimer > 0) {
        const thought = isPl ? thoughtPl : thoughtEn;
        const alpha = clamp(thoughtTimer / 0.45, 0, 1);
        drawThoughtBubble(ctx, beastHeadPt.x, beastHeadPt.y - 6, thought, cssW, cssH, !treeOn && attackWeight <= 0, alpha);
      }

      // Subtle grab hint pill when hovering a boulder or food crate
      if (hand.hoverProp && !hand.grabbedProp && !noHud) {
        const pp = projectToScreen(viewProj, hand.hoverProp.x, 0.95, hand.hoverProp.z, cssW, cssH);
        if (pp) {
          const lbl = hand.hoverProp.kind === "food"
            ? (isPl ? "PRZECIĄGNIJ JEDZENIE" : "DRAG FOOD")
            : (isPl ? "PRZECIĄGNIJ GŁAZ" : "DRAG BOULDER");
          drawWorldPill(ctx, pp.x, pp.y, lbl, hand.hoverProp.kind === "food" ? "#fbbf24" : "#cbd5e1", cssW, cssH, 9);
        }
      }
    }

    // Single Unified Top-Right Panel (or compact mobile pill)
    if (!noHud) {
      if (isCompact) {
        const alignTag = alignment > 0.2 ? (isPl ? "DOBRO" : "GOOD")
          : alignment < -0.2 ? (isPl ? "MROK" : "EVIL")
          : (isPl ? "NEUT." : "NEUT");
        drawMobilePill(
          ctx,
          `${treeOn ? `ID3(${attrsUsed})` : `1-W:${attackWeight.toFixed(1)}`} · Ep:${episodes.length} · ${alignTag}`,
          !treeOn && attackWeight <= 0 ? "#f87171" : "#fbbf24",
          cssW
        );
      } else {
        drawUnifiedPanel(ctx, cssW, cssH, beastHeadPt, isPl);
      }
    }

    drawBanner(ctx, isPl ? bannerPl : bannerEn, bannerColor, bannerTimer, cssW);
  }

  // ---- Input & Entry API --------------------------------------------------------------
  function findNearestProp(world, radius = PICKUP_RADIUS) {
    if (!world) return null;
    let best = null, bd = radius;
    for (const p of props) {
      if (p.state === "carried" || p.state === "flying") continue;
      const d = Math.hypot(world[0] - p.x, world[2] - p.z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  function findNearestVillage(world, radius = 2.2) {
    if (!world) return null;
    let best = null, bd = radius;
    for (const v of villages) {
      const d = Math.hypot(world[0] - v.x, world[2] - v.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  function setAttrsUsed(n) {
    userInteracted = true;
    attrsUsed = clamp(n, 1, 3);
    audio?.ruleSwitch?.(true);
    rebuildTree(beast.lastActedVillage?.attrs || null);
    const descEn = attrsUsed === 1 ? "1 (Owner only)"
      : attrsUsed === 2 ? "2 (Owner + Defence)"
      : "3 (Owner + Defence + Tribe)";
    const descPl = attrsUsed === 1 ? "1 (tylko Strona)"
      : attrsUsed === 2 ? "2 (Strona + Mury)"
      : "3 (Strona + Mury + Plemię)";
    setBanner(`MODEL ATTRIBUTES: ${descEn}`, `CECHY MODELU: ${descPl}`, "#38bdf8", 2.1);
    requestHudRefresh?.();
  }

  return {
    defaultCam,
    reset,
    getActions(lang) {
      const pl = lang === "pl";
      return [
        {
          id: "toggle-tree",
          label: treeOn
            ? (pl ? "Drzewo AI: WŁ [T]" : "Tree AI: ON [T]")
            : (pl ? "Pawłow 1-Waga [T]" : "Pavlov 1-Weight [T]"),
          pressed: treeOn,
        },
        { id: "stroke", label: pl ? "Głask + [G]" : "Stroke + [G]", pressed: hand.strokeTimer > 0 },
        { id: "slap", label: pl ? "Klaps − [H]" : "Slap − [H]", pressed: hand.slapTimer > 0 },
        { id: "replay-demo", label: pl ? "Auto-Demo [V]" : "Auto-Demo [V]", pressed: auto.active },
      ];
    },
    onAction(id) {
      userInteracted = true;
      if (id === "toggle-tree") {
        treeOn = !treeOn;
        audio?.ruleSwitch?.(treeOn);
        if (!treeOn) {
          if (beast.state === "TEST_SCAN" || beast.state === "TEST_HOLD") {
            clearRunState({ keepSettings: true });
            setBanner(
              "ONE GLOBAL WEIGHT OFF: Watch 2 slaps break all attacking!",
              "JEDNA WAGA (WYŁ): Zobacz, jak 2 klapsy psują wszystkie ataki!",
              "#f87171",
              2.8
            );
          } else if (attackWeight <= 0) {
            idle = true;
            beast.state = "IDLE_CURLED";
            beast.targetVillage = null;
            audio?.inputIgnored?.();
            setBanner(
              `Global weight ${attackWeight.toFixed(2)}: refuses to attack anything!`,
              `Globalna waga ${attackWeight.toFixed(2)}: bestia odmawia ataku na cokolwiek!`,
              "#f87171",
              3.2
            );
          } else {
            setBanner(
              "ONE GLOBAL WEIGHT OFF: No attribute tree — 2 slaps break all attacking!",
              "JEDNA WAGA (WYŁ): Brak drzewa cech — 2 klapsy zablokują każdy atak!",
              "#f87171",
              2.6
            );
          }
        } else {
          rebuildTree(beast.lastActedVillage?.attrs || null);
          if (chooseNextVillage()) {
            idle = false;
            if (beast.state === "IDLE_CURLED") {
              beast.state = "THINK";
              beast.stateTimer = 0.35;
            }
          }
          setBanner(
            "OPINIONS (ID3 TREE) ON: Beast generalizes per attribute cleanly!",
            "OPINIE (DRZEWO ID3) WŁ: Bestia uogólnia reguły po cechach!",
            "#4ade80",
            2.4
          );
        }
        updateThought("direct", beast.lastActedVillage, treeOn ? 0.5 : attackWeight);
      } else if (id === "stroke") {
        auto.active = false;
        const target = beast.lastActedVillage || beast.targetVillage || villages[3];
        recordFeedback(target, STROKE_FB, { source: "direct" });
      } else if (id === "slap") {
        auto.active = false;
        const target = beast.lastActedVillage || beast.targetVillage || villages[0];
        recordFeedback(target, SLAP_FB, { source: "direct" });
      } else if (id === "replay-demo") {
        audio?.ruleSwitch?.(true);
        replayAutoTeacher();
      } else if (id === "toggle-graph") {
        mindGraphOn = !mindGraphOn;
        audio?.ruleSwitch?.(mindGraphOn);
      } else if (id === "cycle-attrs") {
        setAttrsUsed((attrsUsed % 3) + 1);
      } else if (id === "toggle-noise") {
        noisyFeedback = !noisyFeedback;
        audio?.ruleSwitch?.(noisyFeedback);
        setBanner(
          noisyFeedback
            ? "NOISY FEEDBACK ON: ~32% of lessons flip sign — watch tree convergence wobble!"
            : "NOISY FEEDBACK OFF: Clean, consistent lessons.",
          noisyFeedback
            ? "SZUM WŁĄCZONY: ~32% lekcji ma odwrócony znak — obserwuj drzewo!"
            : "SZUM WYŁĄCZONY: Czyste, spójne lekcje.",
          noisyFeedback ? "#f59e0b" : "#4ade80",
          2.2
        );
      }
      requestHudRefresh?.();
    },
    onKeyDown(code, repeat) {
      if (repeat) return;
      if (code === "KeyT") this.onAction("toggle-tree");
      else if (code === "KeyV") this.onAction("replay-demo");
      else if (code === "KeyG") this.onAction("stroke");
      else if (code === "KeyH") this.onAction("slap");
      else if (code === "KeyF") this.onAction("toggle-graph");
      else if (code === "KeyX") this.onAction("toggle-noise");
      else if (code === "Digit1") setAttrsUsed(1);
      else if (code === "Digit2") setAttrsUsed(2);
      else if (code === "Digit3") setAttrsUsed(3);
    },
    onPointerDown({ world, button, shiftKey } = {}) {
      if (button !== 0 || shiftKey || !world) return false;
      const prop = findNearestProp(world, PICKUP_RADIUS);
      if (!prop) return false; // Let app.js handle camera orbit cleanly!
      userInteracted = true;
      auto.active = false;
      hand.pointerActive = true;
      hand.pointerIdleTime = 0;
      hand.grabbedProp = prop;
      prop.state = "carried";
      prop.pendX = prop.pendZ = prop.pendVx = prop.pendVz = 0;
      hand.tx = clamp(world[0], -9.2, 9.2);
      hand.tz = clamp(world[2], -7.2, 7.2);
      audio?.ruleSwitch?.(true);
      return true;
    },
    onPointerMove({ world } = {}) {
      if (!world) return;
      hand.pointerActive = true;
      hand.pointerIdleTime = 0;
      hand.tx = clamp(world[0], -9.2, 9.2);
      hand.tz = clamp(world[2], -7.2, 7.2);
      hand.hoverProp = hand.grabbedProp ? null : findNearestProp(world, PICKUP_RADIUS);
    },
    onPointerUp() {
      if (!hand.grabbedProp) return;
      const p = hand.grabbedProp;
      hand.grabbedProp = null;
      p.state = "flying";
      // Toss velocity inherited from spring-damped God Hand!
      p.vx = clamp(hand.vx * 0.85, -10, 10);
      p.vz = clamp(hand.vz * 0.85, -10, 10);
      p.vy = 2.6 + Math.min(2.4, Math.hypot(hand.vx, hand.vz) * 0.25); // [H] crisp toss arc
    },
    onClickWorld(world, { shiftKey, button } = {}) {
      if (button !== 0 || !world) return;
      userInteracted = true;
      auto.active = false;
      hand.pointerActive = true;
      hand.pointerIdleTime = 0;
      hand.tx = clamp(world[0], -9.2, 9.2);
      hand.tz = clamp(world[2], -7.2, 7.2);

      const distBeast = Math.hypot(world[0] - beast.x, world[2] - beast.z);
      const nearV = findNearestVillage(world, 2.25);

      if (shiftKey) {
        // Physical Slap!
        const targetV = nearV || beast.lastActedVillage || beast.targetVillage || villages[0];
        recordFeedback(targetV, SLAP_FB, { source: "direct" });
      } else if (distBeast < 2.25 || (nearV && nearV.owner === "friendly")) {
        // Stroke / Pet!
        const targetV = nearV || beast.lastActedVillage || beast.targetVillage || villages[3];
        recordFeedback(targetV, STROKE_FB, { source: "direct" });
      } else if (nearV && nearV.owner === "enemy") {
        // If beast is already there, praise the raid; otherwise beckon beast to inspect it!
        if (beast.lastActedVillage === nearV && beast.state === "WAIT_FB") {
          recordFeedback(nearV, STROKE_FB, { source: "direct" });
        } else {
          idle = false;
          beast.targetVillage = nearV;
          beast.state = "MOVE";
          spawnRing(nearV.x, nearV.z, [0.98, 0.78, 0.24, 0.85], 2.2, 0.45);
          audio?.ruleSwitch?.(true);
        }
      } else {
        // Gentle ripple on open ground
        spawnRing(world[0], world[2], [0.98, 0.82, 0.36, 0.70], 1.4, 0.40);
      }
      requestHudRefresh?.();
    },
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      // Beast alignment tint (kind gold-ivory <-> dark obsidian-crimson, flashing red on flinch!)
      let beastTint = visualAlign >= 0
        ? [1.0, 0.94, 0.72, visualAlign * 0.42]
        : [0.16, 0.08, 0.12, -visualAlign * 0.62];
      if (beast.flinchTimer > 0) {
        beastTint = [1.0, 0.18, 0.22, clamp(beast.flinchTimer / 0.5, 0, 0.68)];
      } else if (beast.hopTimer > 0) {
        beastTint = [1.0, 0.88, 0.32, clamp(beast.hopTimer / 0.6, 0, 0.48)];
      }

      const meshes = [
        {
          gpu: beastGpu,
          x: beast.x,
          y: beast.y,
          z: beast.z,
          yaw: beast.yaw,
          animA: beast.state === "IDLE_CURLED" ? 0.32 : beast.walkPhase,
          animB: beast.speedNorm,
          scale: 1.92,
          animMode: beast.state === "IDLE_CURLED" ? 5 : 2,
          pivot: [0, 0.4, 0],
          tint: beastTint,
        },
      ];

      // Village cottages nestled cleanly inside each courtyard (tinted subtly by team sapphire/crimson)
      for (const v of villages) {
        const cTint = v.owner === "friendly" ? [0.16, 0.54, 0.98, 0.28] : [0.92, 0.20, 0.26, 0.30];
        const padY = v.defence === "strong" ? 0.09 : 0.07;
        meshes.push({ gpu: cottageGpu, x: v.x - 0.36, y: padY, z: v.z + 0.34, yaw: v.x < 0 ? 0.2 : -0.2, scale: v.defence === "weak" ? 1.04 : 0.96, animMode: 0, tint: cTint });
        meshes.push({ gpu: cottageGpu, x: v.x + 0.34, y: padY, z: v.z - 0.32, yaw: v.x < 0 ? 1.7 : -1.5, scale: v.defence === "weak" ? 0.92 : 0.86, animMode: 0, tint: cTint });
      }

      // Villagers & Sheep
      for (const vil of villagers) {
        meshes.push({
          gpu: villagerGpu,
          x: vil.x, y: 0.06, z: vil.z,
          yaw: vil.yaw,
          animA: vil.phase, animB: 0.75,
          scale: 0.46, animMode: 2,
          tint: vil.village.owner === "friendly" ? [0.22, 0.62, 1.0, 0.35] : [1.0, 0.26, 0.32, 0.35],
        });
      }
      for (const sh of sheep) {
        meshes.push({ gpu: sheepGpu, x: sh.x, y: 0.02, z: sh.z, yaw: sh.yaw, animA: sh.phase * 3.0, animB: 0.45, scale: 0.92, animMode: 2 });
      }

      // Grabbable Boulders & Food Crates
      for (const p of props) {
        const isHover = p === hand.hoverProp || p === hand.grabbedProp;
        meshes.push({
          gpu: p.kind === "food" ? crateGpu : boulderGpu,
          x: p.x, y: p.y, z: p.z,
          yaw: p.yaw,
          scale: isHover ? 1.14 : 1.0,
          animMode: 0,
          tint: isHover ? [1.0, 0.92, 0.55, 0.35] : [1, 1, 1, 0],
        });
      }

      // Lush Island Perimeter & Corner-Hill Pine Trees (seated cleanly on terrain & hill tiers)
      const treeTint = visualAlign < 0 ? [0.22, 0.14, 0.16, -visualAlign * 0.52] : [0.35, 0.85, 0.42, visualAlign * 0.18];
      for (const [tx, tz, sc] of ISLAND_TREES) {
        const ty = getHillSurfaceY(tx, tz) - 0.02;
        meshes.push({ gpu: treeGpu, x: tx, y: ty, z: tz, yaw: tx * 1.3 + tz * 0.7, scale: sc, animMode: 0, tint: treeTint });
      }

      const { viewProj } = studio.drawFrame(w, h, cam, {
        time,
        meshes,
        buildFx(fx, basis) {
          // Warm flickering temple brazier fire glow in the central plaza
          const firePulse = 0.88 + 0.14 * Math.sin(time * 7.5);
          const fireGlowCol = visualAlign >= 0
            ? [1.0, 0.78, 0.28, 0.58 * firePulse]
            : [0.98, 0.22, 0.28, 0.62 * firePulse];
          fx.billboard(BRAZIER_POS.x, 1.32, BRAZIER_POS.z, 0.68 * firePulse, basis.right, basis.up, fireGlowCol, 2);
          fx.ringXZ(BRAZIER_POS.x, 0.08, BRAZIER_POS.z, 1.12 + 0.05 * Math.sin(time * 4.2), [fireGlowCol[0], fireGlowCol[1], fireGlowCol[2], 0.32]);

          // Smooth God Hand spring trail (soft fading golden/crimson orbs + ribbon)
          for (let i = 0; i < handTrail.length; i++) {
            const pt = handTrail[i];
            const frac = clamp(pt.life / pt.maxLife, 0, 1);
            fx.billboard(pt.x, pt.y + 0.04, pt.z, 0.14 + 0.16 * frac, basis.right, basis.up, [pt.col[0], pt.col[1], pt.col[2], frac * 0.34], 2);
            if (i > 0) {
              const prev = handTrail[i - 1];
              fx.beam(prev.x, prev.y + 0.04, prev.z, pt.x, pt.y + 0.04, pt.z, 0.09 * frac, [pt.col[0], pt.col[1], pt.col[2], frac * 0.30], 0);
            }
          }

          // God Hand ground drop-shadow ring + translucent golden/crimson aura glow
          const shadowRad = 0.68 + clamp((hand.y - 1.2) * 0.14, 0, 0.55);
          const handAura = visualAlign >= 0
            ? [1.0, 0.84, 0.32, 0.64]
            : [0.98, 0.20, 0.28, 0.68];
          fx.ringXZ(hand.x, 0.07, hand.z, shadowRad, [0.05, 0.07, 0.12, 0.48]);
          fx.ringXZ(hand.x, 0.08, hand.z, shadowRad * 0.70, handAura);
          fx.billboard(hand.x, hand.y + 0.06, hand.z, 0.72, basis.right, basis.up, [handAura[0], handAura[1], handAura[2], 0.34], 2);

          // Carried prop pendulum tether
          if (hand.grabbedProp) {
            fx.beam(hand.x, hand.y - 0.06, hand.z, hand.grabbedProp.x, hand.grabbedProp.y + 0.35, hand.grabbedProp.z, 0.08, [1.0, 0.86, 0.32, 0.82], 4);
            fx.ringXZ(hand.grabbedProp.x, 0.08, hand.grabbedProp.z, 0.65, [1.0, 0.82, 0.28, 0.65]);
          }

          // Village rings & flash highlights
          for (const v of villages) {
            const baseCol = v.owner === "friendly" ? [0.24, 0.68, 1.0, 0.38] : [1.0, 0.30, 0.34, 0.38];
            const isTarget = beast.targetVillage === v;
            const col = v.flashTimer > 0 && v.flashColor
              ? [v.flashColor[0], v.flashColor[1], v.flashColor[2], 0.88]
              : (isTarget ? [1.0, 0.82, 0.24, 0.82] : baseCol);
            fx.ringXZ(v.x, 0.08, v.z, isTarget ? 2.15 : 1.92, col);
          }

          // Beast active intent beam (or Test Round scan beam!)
          if (beast.state === "MOVE" && beast.targetVillage) {
            const v = beast.targetVillage;
            const bCol = v.owner === "friendly" ? [0.32, 0.78, 1.0, 0.82] : [1.0, 0.46, 0.24, 0.85];
            fx.beam(beast.x, 0.95, beast.z, v.x, 0.65, v.z, 0.11, bCol, 4);
          } else if (beast.state === "TEST_SCAN" && auto.testIndex > 0 && auto.testIndex <= villages.length) {
            const tv = villages[auto.testIndex - 1];
            const ok = tv.testVerdict === "RAID";
            fx.beam(beast.x, 1.15, beast.z, tv.x, 0.85, tv.z, 0.14, ok ? [0.30, 0.96, 0.56, 0.92] : [1.0, 0.26, 0.30, 0.92], 0);
          } else if (beast.state === "IDLE_CURLED") {
            // Sad crimson lock ring around curled-up beast
            fx.ringXZ(beast.x, 0.09, beast.z, 1.65 + 0.08 * Math.sin(time * 4.0), [1.0, 0.24, 0.28, 0.78]);
          }

          // Expanding impact/stroke rings
          for (const r of rings) {
            const a = clamp(r.life / r.maxLife, 0, 1) * r.col[3];
            fx.ringXZ(r.x, 0.10, r.z, r.rad, [r.col[0], r.col[1], r.col[2], a]);
          }
          // Sparks / Hearts / Crumbs
          for (const p of particles) {
            const a = clamp(p.life / p.maxLife, 0, 1) * p.col[3];
            fx.billboard(p.x, p.y, p.z, p.size, basis.right, basis.up, [p.col[0], p.col[1], p.col[2], a], 2);
          }
        },
      });

      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      return {
        treeOn,
        attrsUsed,
        episodes: episodes.length,
        friendlyAttacks,
        enemyRaids,
        slaps,
        strokes,
        idle,
        attackWeight: +attackWeight.toFixed(2),
        alignment: +alignment.toFixed(2),
        treeText: formatTreeText(tree, treeOn, attackWeight),
      };
    },
  };
}

// Playable Entry #49: The Mirror Beast — 2-Attribute Decision-Tree Opinions & Weighted God Hand.
// Sunlit fairy-tale sanctuary diorama with Blender 5.2.3 LTS sculpted Beast, 4 landmarks
// (Your Village, Your Outpost, Raider Camp, Raider Fort), physical 3D Golden God-Hand, and
// a 3-step training arc comparing 2-attribute (owner + defence) decision learning against a
// single global weight that takes 2 honest slaps to collapse.
import { clamp, lerp, smoothstep } from "../../gl-utils.js";
import {
  createStudioRenderer,
  projectToScreen,
  drawBanner,
  drawMissionPill,
} from "../../studio-gl.js?v=29";
import {
  getGodMeshes,
  buildCottageMesh,
  buildCastleMesh,
  buildPineMesh,
  buildVillagerMesh,
  buildGodHandMesh,
  buildSheepMesh,
  pushSculptedIsland,
  pushEndlessOcean,
} from "../../god-diorama.js?v=29";

// ---- Tuned Gameplay Constants ([H] = heuristic / demo-tuned) ---------------------------
const PRIOR_OPINION = 0.35;       // [H] optimistic initial opinion for unseen classes
const SLAP_SCORE = -0.65;         // [H] negative episode score on slap (owner=friendly -> -0.65)
const PET_SCORE = 0.85;           // [H] positive episode score on pet
const GLOBAL_WEIGHT_INIT = 0.85;  // [H] starting scalar weight in OFF mode
const GLOBAL_SLAP_DELTA = 0.50;   // [H] OFF-mode slap step (2 honest slaps: 0.85 -> 0.35 -> -0.15)
const GLOBAL_PET_DELTA = 0.45;    // [H] OFF-mode pet recovery step
const ALIGN_SLAP_DELTA = 0.22;    // [H] alignment shift toward dark on slap
const ALIGN_PET_DELTA = 0.28;     // [H] alignment shift toward angelic on pet
const CLICK_RADIUS = 2.65;        // [H] generous click radius around giant Creature
const CREATURE_SCALE = 1.68;      // [H] hero beast silhouette scale
const CREATURE_SPEED = 3.25;      // [H] brisk trot across the sanctuary
const HAND_OMEGA = 15.5;          // [H] critically-damped God-Hand spring frequency
const HAND_ZETA = 0.88;           // [H] God-Hand damping ratio
const HITSTOP_SLAP = 0.068;       // [H] crisp punchy freeze-frame on slap impact
const SLAPS_FOR_STEP1 = 2;        // [H] 2 slaps lock in "owner = friendly -> -0.65"
const PETS_FOR_STEP2 = 2;         // [H] 2 pets bloom the golden halo & lock in "owner = enemy -> +0.85"

const PLAZA_POS = { x: 0.0, z: 0.15 };

// 4 cleanly spaced island landmarks covering all (owner x defence) combinations:
// Left-Front = Your Village (friendly, weak), Left-Back = Your Outpost (friendly, strong, unseen!),
// Right-Front = Raider Camp (enemy, weak), Right-Back = Raider Fort (enemy, strong).
const LANDMARKS = [
  {
    id: "friendly-weak",
    owner: "friendly",
    defence: "weak",
    x: -3.95, z: 1.35,
    approachX: -2.75, approachZ: 1.05,
    labelEn: "Your Village",
    labelPl: "Twoja wioska",
  },
  {
    id: "friendly-strong",
    owner: "friendly",
    defence: "strong",
    x: -4.45, z: -1.45,
    approachX: -3.05, approachZ: -1.05,
    labelEn: "Your Outpost",
    labelPl: "Twój posterunek",
  },
  {
    id: "enemy-weak",
    owner: "enemy",
    defence: "weak",
    x: 3.95, z: 1.35,
    approachX: 2.75, approachZ: 1.05,
    labelEn: "Raider Camp",
    labelPl: "Obóz wroga",
  },
  {
    id: "enemy-strong",
    owner: "enemy",
    defence: "strong",
    x: 4.45, z: -1.45,
    approachX: 3.05, approachZ: -1.05,
    labelEn: "Raider Fort",
    labelPl: "Twierdza wroga",
  },
];

const LM_FRIENDLY_WEAK = LANDMARKS[0];
const LM_FRIENDLY_STRONG = LANDMARKS[1];
const LM_ENEMY_WEAK = LANDMARKS[2];
const LM_ENEMY_STRONG = LANDMARKS[3];

// ---- 2-Attribute Variance-Reduction Decision Tree (owner + defence) --------------------
const ATTRIBUTES = ["owner", "defence"];
const ATTR_VALUES = {
  owner: ["friendly", "enemy"],
  defence: ["weak", "strong"],
};

function meanScore(list) {
  if (!list.length) return PRIOR_OPINION;
  let sum = 0;
  for (const e of list) sum += e.score;
  return sum / list.length;
}

function varianceScore(list) {
  if (list.length <= 1) return 0;
  const m = meanScore(list);
  let v = 0;
  for (const e of list) v += (e.score - m) * (e.score - m);
  return v / list.length;
}

function buildDecisionTree(data, remainingAttrs = ATTRIBUTES, depth = 0) {
  if (!data.length) {
    return { leaf: true, value: PRIOR_OPINION, count: 0 };
  }
  const baseVar = varianceScore(data);

  let bestAttr = null;
  let bestGain = -1;
  for (const attr of remainingAttrs) {
    const vals = ATTR_VALUES[attr];
    const groups = vals.map((v) => data.filter((e) => e[attr] === v));
    const nonEmpty = groups.filter((g) => g.length > 0);
    if (nonEmpty.length >= 2) {
      let weightedVar = 0;
      for (const g of nonEmpty) weightedVar += (g.length / data.length) * varianceScore(g);
      const gain = baseVar - weightedVar;
      if (gain > bestGain + 1e-6) {
        bestGain = gain;
        bestAttr = attr;
      }
    }
  }

  if (bestAttr && bestGain > 1e-4) {
    const nextAttrs = remainingAttrs.filter((a) => a !== bestAttr);
    const branches = {};
    for (const v of ATTR_VALUES[bestAttr]) {
      const sub = data.filter((e) => e[bestAttr] === v);
      branches[v] = sub.length
        ? buildDecisionTree(sub, nextAttrs, depth + 1)
        : { leaf: true, value: PRIOR_OPINION, count: 0 };
    }
    return { leaf: false, attr: bestAttr, branches };
  }

  // At root only: when all episodes so far share one side (e.g. slapped at Your Village),
  // split on the first single-valued attribute ("owner") so unseen opponents stay optimistic
  // while unseen same-owner targets (Your Outpost) generalize immediately!
  if (depth === 0 && baseVar <= 1e-4) {
    for (const attr of remainingAttrs) {
      const vals = ATTR_VALUES[attr];
      const seenCount = vals.filter((v) => data.some((e) => e[attr] === v)).length;
      if (seenCount === 1) {
        const branches = {};
        for (const v of vals) {
          const sub = data.filter((e) => e[attr] === v);
          branches[v] = sub.length
            ? { leaf: true, value: meanScore(sub), count: sub.length }
            : { leaf: true, value: PRIOR_OPINION, count: 0 };
        }
        return { leaf: false, attr, branches };
      }
    }
  }

  return { leaf: true, value: meanScore(data), count: data.length };
}

function evalDecisionTree(node, target) {
  if (!node || node.leaf) return node ? node.value : PRIOR_OPINION;
  const child = node.branches[target[node.attr]];
  return child ? evalDecisionTree(child, target) : PRIOR_OPINION;
}

// ---- Shared Sculpted Terrain Heightfield & Color Functions -----------------------------
function mixRgb(a, b, t) {
  const k = clamp(t, 0, 1);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const vx = bx - ax, vz = bz - az;
  const len2 = vx * vx + vz * vz || 1;
  const t = clamp(((px - ax) * vx + (pz - az) * vz) / len2, 0, 1);
  return Math.hypot(px - (ax + vx * t), pz - (az + vz * t));
}

function terrainHeight(wx, wz) {
  const dx = wx;
  const dz = wz - 0.15;
  const ang = Math.atan2(dz, dx);
  const wave = 1.0
    + 0.055 * Math.sin(3 * ang + 0.45)
    + 0.036 * Math.cos(5 * ang - 0.85)
    + 0.022 * Math.sin(2 * ang + 1.15);
  const r = Math.hypot(dx / (7.95 * wave), dz / (5.55 * wave));

  // Smooth coastline: deep seabed (-0.78) -> shallow shoal -> golden beach -> meadow (0.40)
  let h = -0.78 + 1.18 * (1.0 - smoothstep(0.68, 1.08, r));
  h += 0.10 * (1.0 - smoothstep(0.58, 0.84, r));
  h += 0.065 * Math.sin(wx * 0.62 + 0.5) * Math.cos(wz * 0.78 - 0.3);

  // Rolling emerald backdrop hills & coastal headlands
  const hills = [
    { x: -2.6, z: -3.65, rx: 2.35, rz: 1.55, amp: 0.82 },
    { x:  0.3, z: -3.95, rx: 2.65, rz: 1.50, amp: 0.96 },
    { x:  3.0, z: -3.55, rx: 2.30, rz: 1.55, amp: 0.86 },
    { x: -6.3, z: -1.85, rx: 1.80, rz: 1.80, amp: 0.68 },
    { x: -6.0, z:  2.35, rx: 1.75, rz: 1.55, amp: 0.50 },
    { x:  6.2, z: -1.70, rx: 1.90, rz: 1.90, amp: 0.92 },
    { x:  5.9, z:  2.05, rx: 1.75, rz: 1.55, amp: 0.66 },
  ];
  for (const hl of hills) {
    const d2 = ((wx - hl.x) / hl.rx) ** 2 + ((wz - hl.z) / hl.rz) ** 2;
    if (d2 < 1.6) {
      h += hl.amp * Math.exp(-d2 * 2.05);
    }
  }

  // Smoothly terrace the central plaza and all 4 landmark plateaus so buildings seat flush
  const dPlaza = Math.hypot(wx - PLAZA_POS.x, wz - PLAZA_POS.z);
  h = lerp(h, 0.42, (1.0 - smoothstep(1.35, 2.45, dPlaza)) * 0.92);

  const terraces = [
    { x: LM_FRIENDLY_WEAK.x,   z: LM_FRIENDLY_WEAK.z,   y: 0.38, r0: 1.35, r1: 2.35 },
    { x: LM_FRIENDLY_STRONG.x, z: LM_FRIENDLY_STRONG.z, y: 0.46, r0: 1.30, r1: 2.30 },
    { x: LM_ENEMY_WEAK.x,      z: LM_ENEMY_WEAK.z,      y: 0.38, r0: 1.35, r1: 2.35 },
    { x: LM_ENEMY_STRONG.x,    z: LM_ENEMY_STRONG.z,    y: 0.50, r0: 1.30, r1: 2.35 },
  ];
  for (const tr of terraces) {
    const d = Math.hypot(wx - tr.x, wz - tr.z);
    h = lerp(h, tr.y, (1.0 - smoothstep(tr.r0, tr.r1, d)) * 0.92);
  }

  return h;
}

function terrainColor(wx, wz, h, slope, align) {
  const sandCol = align >= 0
    ? mixRgb([0.90, 0.80, 0.54], [0.94, 0.85, 0.58], align)
    : mixRgb([0.90, 0.80, 0.54], [0.58, 0.50, 0.42], -align * 0.7);
  const grassRich = align >= 0
    ? mixRgb([0.28, 0.62, 0.27], [0.34, 0.72, 0.32], align)
    : mixRgb([0.28, 0.62, 0.27], [0.28, 0.36, 0.22], -align * 0.75);
  const grassSun = align >= 0
    ? mixRgb([0.42, 0.74, 0.33], [0.50, 0.82, 0.38], align)
    : mixRgb([0.42, 0.74, 0.33], [0.36, 0.42, 0.25], -align * 0.75);
  const pathCol = align >= 0
    ? mixRgb([0.76, 0.64, 0.44], [0.82, 0.70, 0.48], align)
    : mixRgb([0.76, 0.64, 0.44], [0.46, 0.38, 0.34], -align * 0.65);
  const raiderEarth = [0.42, 0.37, 0.32];
  const cliffWarm = [0.54, 0.50, 0.45];
  const cliffDark = [0.26, 0.25, 0.30];

  let col;
  if (h < 0.02) {
    col = mixRgb([0.46, 0.62, 0.54], sandCol, smoothstep(-0.35, 0.02, h));
  } else {
    const meadowT = smoothstep(0.11, 0.28, h);
    const dapple = 0.5 + 0.5 * Math.sin(wx * 0.85 + 0.4) * Math.cos(wz * 0.92 - 0.6);
    const meadow = mixRgb(grassRich, grassSun, dapple * 0.65 + smoothstep(0.42, 1.15, h) * 0.35);
    col = mixRgb(sandCol, meadow, meadowT);
  }

  // Subtle rugged earth tint around the Crimson Raider flank (right side)
  const raiderZone = smoothstep(1.85, 4.15, wx) * smoothstep(0.14, 0.30, h);
  col = mixRgb(col, raiderEarth, raiderZone * 0.52);

  // Warm dirt trails connecting central stone plaza to all 4 landmarks
  if (h > 0.20) {
    let minD = 99;
    for (const lm of LANDMARKS) {
      const d = distToSegment(wx, wz, PLAZA_POS.x, PLAZA_POS.z, lm.approachX, lm.approachZ);
      if (d < minD) minD = d;
    }
    const trail = 1.0 - smoothstep(0.22, 0.56, minD);
    col = mixRgb(col, pathCol, trail * 0.82);
  }

  // Soft sunlit rock blending on steeper hill faces (dark craggy slate on Raider side)
  const rockMask = smoothstep(0.14, 0.34, slope);
  const rockTone = mixRgb(cliffWarm, cliffDark, smoothstep(1.2, 4.2, wx));
  col = mixRgb(col, rockTone, rockMask * 0.82);

  return col;
}

// ---- Strict Outward CCW Helpers (for Craggy Rocks, Braziers & Plaza) -------------------
function pushTri(verts, indices, a, b, c, col, rough = 0.62, part = 0) {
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

function pushQuad(verts, indices, a, b, c, d, col, rough = 0.62, part = 0) {
  pushTri(verts, indices, a, b, c, col, rough, part);
  pushTri(verts, indices, a, c, d, col, rough, part);
}

function pushFrustum(verts, indices, cx, cy, cz, rBot, rTop, h, segs, col, rough = 0.62, part = 0, twist = 0) {
  const y0 = cy, y1 = cy + h;
  const ring0 = [], ring1 = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = a0 + twist;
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

function pushPrismWorld(buf, cx, cz, y0, y1, rBot, rTop, segs, col, matId) {
  const ring0 = [], ring1 = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    ring0.push([cx + Math.cos(a) * rBot, y0, cz - Math.sin(a) * rBot]);
    ring1.push([cx + Math.cos(a) * rTop, y1, cz - Math.sin(a) * rTop]);
  }
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    buf.push(
      cx, y1, cz, 0, 1, 0, col[0], col[1], col[2], matId,
      ring1[i][0], ring1[i][1], ring1[i][2], 0, 1, 0, col[0], col[1], col[2], matId,
      ring1[j][0], ring1[j][1], ring1[j][2], 0, 1, 0, col[0], col[1], col[2], matId
    );
    const a = ring0[i], b = ring0[j], c = ring1[j], d = ring1[i];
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

function finalizeMesh(verts, indices) {
  return { verts: new Float32Array(verts), indices: new Uint16Array(indices) };
}

// ---- Environment Props (Craggy Raider Rock Spires & Fiery Brazier) ---------------------
function buildCraggyRockMesh(dark = true) {
  const v = [], idx = [];
  const main = dark ? [0.25, 0.24, 0.30] : [0.54, 0.51, 0.46];
  const hi = dark ? [0.34, 0.31, 0.38] : [0.64, 0.60, 0.54];
  pushFrustum(v, idx, 0.0, -0.10, 0.0, 0.68, 0.14, 1.38, 6, main, 0.86, 0, 0.22);
  pushFrustum(v, idx, 0.44, -0.10, 0.24, 0.46, 0.08, 0.92, 5, hi, 0.84, 0, -0.25);
  pushFrustum(v, idx, -0.40, -0.10, 0.22, 0.40, 0.10, 0.72, 5, main, 0.88, 0, 0.18);
  return finalizeMesh(v, idx);
}

function buildBrazierMesh() {
  const v = [], idx = [];
  const iron = [0.22, 0.22, 0.26];
  const stone = [0.38, 0.36, 0.38];
  const ember = [1.0, 0.48, 0.14]; // rough 0.04 -> fiery glow
  pushFrustum(v, idx, 0, 0.0, 0, 0.34, 0.24, 0.22, 8, stone, 0.82);
  pushFrustum(v, idx, 0, 0.20, 0, 0.16, 0.20, 0.48, 7, iron, 0.54);
  pushFrustum(v, idx, 0, 0.64, 0, 0.20, 0.38, 0.24, 8, iron, 0.48);
  pushEllipsoid(v, idx, 0, 0.88, 0, 0.26, 0.15, 0.26, 5, 8, ember, 0.04);
  return finalizeMesh(v, idx);
}

// ---- Static Prop Placement (Cleanly spaced around the 4 landmarks) ---------------------
const PINE_TREES = [
  { x: -6.25, z: -1.65, s: 1.22 },
  { x: -5.65, z: -2.65, s: 1.08 },
  { x: -6.35, z:  0.45, s: 1.12 },
  { x: -5.95, z:  2.45, s: 1.04 },
  { x: -2.95, z: -2.95, s: 1.06 },
  { x: -1.55, z: -3.55, s: 1.22 },
  { x:  0.15, z: -3.75, s: 1.26 },
  { x:  1.75, z: -3.45, s: 1.12 },
  { x: -1.95, z:  3.45, s: 0.92 },
];

const RAIDER_ROCKS = [
  { x: 5.85, z: -1.85, s: 1.18, yaw: 0.4 },
  { x: 6.20, z: -0.25, s: 1.04, yaw: 1.9 },
  { x: 5.65, z:  1.95, s: 0.92, yaw: 3.1 },
  { x: 3.55, z: -2.65, s: 0.92, yaw: 2.3 },
];

const COAST_ROCKS = [
  { x: -6.55, z: -0.35, s: 0.68, yaw: 1.1 },
  { x: -3.85, z:  3.55, s: 0.62, yaw: 2.6 },
  { x:  2.25, z:  3.45, s: 0.64, yaw: 0.7 },
];

const RAIDER_BRAZIERS = [
  { x: 3.10, z: -0.95 },
  { x: 2.95, z:  1.15 },
];

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  const baseSkyTop = [0.22, 0.50, 0.86];
  const baseSkyMid = [0.50, 0.76, 0.94];
  const baseSkyBot = [0.80, 0.90, 0.95];
  const baseFogCol = [0.78, 0.89, 0.94];
  const baseAmbLow = [0.26, 0.28, 0.36];
  const baseAmbHigh = [0.64, 0.72, 0.84];
  const lightDir = [0.48, 0.82, 0.34];

  const skyTop = [...baseSkyTop];
  const skyMid = [...baseSkyMid];
  const skyBot = [...baseSkyBot];
  const fogColor = [...baseFogCol];
  const ambLow = [...baseAmbLow];
  const ambHigh = [...baseAmbHigh];

  const studio = createStudioRenderer(gl, {
    skyTop,
    skyMid,
    skyBot,
    fogColor,
    fogStart: 22,
    fogEnd: 58,
    lightDir,
    ambLow,
    ambHigh,
    orthoHalf: 13.5,
    lightPos: [9.5, 19.0, 7.2],
    maxWorldVerts: 36000,
    maxFxVerts: 16000,
  });

  // Upload Blender 5.2.3 LTS sculpted meshes from god-diorama.js / god-mesh.js
  const godMeshes = getGodMeshes();
  const blueCastleGpu = studio.uploadMesh(buildCastleMesh([0.20, 0.56, 0.96]));
  const blueCottageGpu = studio.uploadMesh(buildCottageMesh([0.22, 0.56, 0.96]));
  const redCastleGpu = studio.uploadMesh(buildCastleMesh([0.92, 0.24, 0.26]));
  const redCottageGpu = studio.uploadMesh(buildCottageMesh([0.86, 0.22, 0.24]));
  const pineGpu = studio.uploadMesh(buildPineMesh());
  const sheepGpu = studio.uploadMesh(buildSheepMesh());
  const blueVillagerGpu = studio.uploadMesh(buildVillagerMesh([0.22, 0.58, 0.96]));
  const redVillagerGpu = studio.uploadMesh(buildVillagerMesh([0.90, 0.24, 0.28]));
  const godHandGpu = studio.uploadMesh(buildGodHandMesh());
  const darkRockGpu = studio.uploadMesh(buildCraggyRockMesh(true));
  const warmRockGpu = studio.uploadMesh(buildCraggyRockMesh(false));
  const brazierGpu = studio.uploadMesh(buildBrazierMesh());

  const creatureBodyGpu = studio.uploadMesh(godMeshes.beastBody);
  const creatureHeadGpu = studio.uploadMesh(godMeshes.beastHead);
  const creatureTailGpu = studio.uploadMesh(godMeshes.beastTail);
  const haloGpu = studio.uploadMesh(godMeshes.halo);
  const hornsGpu = studio.uploadMesh(godMeshes.horns);

  // Desktop framing beside left info card + portrait mobile framing showing BOTH sides cleanly
  const defaultCam = {
    yaw: 0.08,
    pitch: 0.58,
    dist: 17.4,
    targetX: -2.7,
    targetY: 0.65,
    targetZ: 0.5,
    fovDeg: 40,
    portraitTargetX: 0,
    portraitScale: 1.08,
    portraitMaxBoost: 2.15,
  };

  // ---- Simulation & 3-Step Progression State -------------------------------------------
  let time = 0;
  let userInteracted = false;
  let hitstopTimer = 0;
  let shakeTimer = 0;
  let shakeMag = 0;

  let questStep = 1;           // 1 = Slap at Your Village, 2 = Pet at Raider Camp, 3 = Flip [T] OFF & slap twice
  let step1Slaps = 0;
  let step2Pets = 0;
  let stepAdvanceTimer = 0;
  let pendingNextStep = 0;
  let brokenBrainSeen = false;
  let questDone = false;

  let treeMode = true;         // [T] 2-attribute Tree AI (owner + defence) vs Single Global Weight
  let toolMode = "pet";        // Sandbox click mode: "pet" | "slap"
  let alignment = 0.0;         // [-1, +1] -> Halo (> +0.2), Horns (< -0.25), coat & world tint
  let visualAlign = 0.0;
  let globalWeight = GLOBAL_WEIGHT_INIT;
  let episodes = [];           // [{ owner, defence, score }]
  let decisionTree = buildDecisionTree(episodes);
  let friendlyAttacks = 0;
  let enemyRaids = 0;
  let idle = false;
  let sandboxCycleIdx = 0;

  let bannerEn = "";
  let bannerPl = "";
  let bannerColor = "#fbbf24";
  let bannerTimer = 0;
  function setBanner(en, pl, col = "#fbbf24", dur = 2.5) {
    bannerEn = en;
    bannerPl = pl || en;
    bannerColor = col;
    bannerTimer = dur;
  }

  let lastCamPos = [0, 10, 14];

  const creature = {
    x: -0.7,
    y: terrainHeight(-0.7, 0.35),
    z: 0.35,
    yaw: -1.45,
    walkPhase: 0,
    speedNorm: 0,
    state: "MOVE_TARGET", // MOVE_TARGET | ACT_TARGET | PLAZA_REST | IDLE_CURLED
    activeLandmark: LM_FRIENDLY_WEAK,
    stateTimer: 0,
    recoilTimer: 0,
    recoilDir: 1,
    happyTimer: 0,
    tailWag: 0,
  };

  // Floating Golden God-Hand (critically-damped spring + Slap / Pet choreography)
  const hand = {
    x: -1.8, y: 3.2, z: 1.6,
    vx: 0, vy: 0, vz: 0,
    tx: -2.2, ty: 3.0, tz: 1.0,
    ptrX: -1.5, ptrZ: 1.4,
    yaw: -2.45,
    pitch: 0.18,
    pointerActive: false,
    pointerIdle: 0,
    hoverCreature: false,
    slapTimer: 0,
    slapDir: 1,
    petTimer: 0,
    petSparkAcc: 0,
  };

  // Living Sanctuary Sheep near Your Village (Left-Front) & Villagers at all 4 landmarks
  const sheep = [
    { homeX: -2.95, homeZ: 0.85, x: -2.95, z: 0.85, yaw: 0.6, phase: 0.2, hop: 0, scatter: 0 },
    { homeX: -3.55, homeZ: 0.25, x: -3.55, z: 0.25, yaw: 2.1, phase: 1.5, hop: 0, scatter: 0 },
    { homeX: -2.65, homeZ: 1.95, x: -2.65, z: 1.95, yaw: 4.0, phase: 2.8, hop: 0, scatter: 0 },
    { homeX: -4.25, homeZ: 2.35, x: -4.25, z: 2.35, yaw: 1.2, phase: 4.1, hop: 0, scatter: 0 },
  ];

  const villagers = [
    { team: "friendly", homeX: -3.75, homeZ:  0.85, rad: 0.62, angle: 0.4, speed: 0.55, phase: 0.5, x: -3.75, z:  0.85, yaw: 0, cheer: 0 },
    { team: "friendly", homeX: -4.15, homeZ: -0.55, rad: 0.54, angle: 2.7, speed: 0.48, phase: 2.1, x: -4.15, z: -0.55, yaw: 0, cheer: 0 },
    { team: "enemy",    homeX:  3.75, homeZ:  0.85, rad: 0.60, angle: 1.2, speed: 0.62, phase: 1.0, x:  3.75, z:  0.85, yaw: 0, cheer: 0 },
    { team: "enemy",    homeX:  4.05, homeZ: -0.55, rad: 0.54, angle: 3.9, speed: 0.54, phase: 3.4, x:  4.05, z: -0.55, yaw: 0, cheer: 0 },
  ];

  const particles = [];
  const rings = [];
  const popups = [];

  // ---- Dynamic Sculpted World Buffer ---------------------------------------------------
  let lastBuiltAlign = 999;

  function rebuildWorld(a) {
    const buf = [];
    const oceanCol = a >= 0
      ? mixRgb([0.10, 0.50, 0.74], [0.10, 0.56, 0.80], a * 0.5)
      : mixRgb([0.10, 0.50, 0.74], [0.10, 0.24, 0.40], -a * 0.65);

    pushEndlessOcean(buf, -0.05, 95, oceanCol);

    pushSculptedIsland(buf, {
      cx: 0.0,
      cz: 0.15,
      sizeX: 20.0,
      sizeZ: 15.2,
      nx: 46,
      nz: 36,
      sampleHeight: terrainHeight,
      sampleColor: (wx, wz, h, slope) => terrainColor(wx, wz, h, slope, a),
      matId: 4,
    });

    // Central Stone Temple Plaza + Glowing Alignment Medallion
    const py = terrainHeight(PLAZA_POS.x, PLAZA_POS.z);
    const stoneRim = a >= 0
      ? mixRgb([0.74, 0.71, 0.65], [0.80, 0.78, 0.72], a * 0.5)
      : mixRgb([0.74, 0.71, 0.65], [0.40, 0.37, 0.42], -a * 0.65);
    const stoneTop = a >= 0
      ? mixRgb([0.82, 0.79, 0.72], [0.88, 0.85, 0.78], a * 0.5)
      : mixRgb([0.82, 0.79, 0.72], [0.46, 0.43, 0.48], -a * 0.65);
    const runeCol = a >= 0.15
      ? [0.98, 0.86, 0.32]
      : a < -0.15
        ? [0.98, 0.24, 0.28]
        : [0.44, 0.86, 0.96];

    pushPrismWorld(buf, PLAZA_POS.x, PLAZA_POS.z, py - 0.08, py + 0.05, 1.92, 1.78, 12, stoneRim, 1);
    pushPrismWorld(buf, PLAZA_POS.x, PLAZA_POS.z, py + 0.02, py + 0.08, 1.60, 1.52, 12, stoneTop, 0);
    pushPrismWorld(buf, PLAZA_POS.x, PLAZA_POS.z, py + 0.06, py + 0.105, 0.70, 0.64, 10, runeCol, 2);

    for (let i = 0; i < 4; i++) {
      const ang = Math.PI * 0.25 + i * Math.PI * 0.5;
      const lx = PLAZA_POS.x + Math.cos(ang) * 1.66;
      const lz = PLAZA_POS.z + Math.sin(ang) * 1.56;
      const ly = terrainHeight(lx, lz);
      pushPrismWorld(buf, lx, lz, ly - 0.04, ly + 0.34, 0.16, 0.13, 6, stoneRim, 1);
      pushPrismWorld(buf, lx, lz, ly + 0.34, ly + 0.46, 0.11, 0.08, 6, runeCol, 2);
    }

    studio.setWorldData(buf);
    lastBuiltAlign = a;
  }

  function updateAtmosphere(a) {
    if (a >= 0) {
      const k = a * 0.35;
      for (let i = 0; i < 3; i++) {
        skyTop[i] = lerp(baseSkyTop[i], [0.20, 0.54, 0.92][i], k);
        skyMid[i] = lerp(baseSkyMid[i], [0.56, 0.80, 0.96][i], k);
        skyBot[i] = lerp(baseSkyBot[i], [0.88, 0.92, 0.90][i], k);
        fogColor[i] = lerp(baseFogCol[i], [0.85, 0.91, 0.91][i], k);
        ambLow[i] = lerp(baseAmbLow[i], [0.30, 0.32, 0.38][i], k);
        ambHigh[i] = lerp(baseAmbHigh[i], [0.72, 0.78, 0.86][i], k);
      }
    } else {
      const k = -a * 0.58;
      for (let i = 0; i < 3; i++) {
        skyTop[i] = lerp(baseSkyTop[i], [0.16, 0.14, 0.26][i], k);
        skyMid[i] = lerp(baseSkyMid[i], [0.38, 0.26, 0.34][i], k);
        skyBot[i] = lerp(baseSkyBot[i], [0.64, 0.44, 0.42][i], k);
        fogColor[i] = lerp(baseFogCol[i], [0.58, 0.44, 0.46][i], k);
        ambLow[i] = lerp(baseAmbLow[i], [0.24, 0.16, 0.22][i], k);
        ambHigh[i] = lerp(baseAmbHigh[i], [0.54, 0.44, 0.50][i], k);
      }
    }
  }

  // ---- Opinion Evaluation (2-Attribute Tree vs Single Global Weight) -------------------
  function refreshTree() {
    decisionTree = buildDecisionTree(episodes);
  }

  function getTargetOpinion(lm) {
    if (!treeMode) return globalWeight;
    return evalDecisionTree(decisionTree, lm);
  }

  function hasLearnedOwner(owner) {
    return episodes.some((e) => e.owner === owner);
  }

  function pickNextSandboxLandmark() {
    // Evaluate all 4 landmarks honestly via the active model; prefer enemy weak/strong first
    // when friendly is learned negative, and rotate across allowed targets so generalization is visible!
    const order = [LM_ENEMY_WEAK, LM_ENEMY_STRONG, LM_FRIENDLY_WEAK, LM_FRIENDLY_STRONG];
    const allowed = order.filter((lm) => getTargetOpinion(lm) > 0.05);
    if (!allowed.length) return null;
    const pick = allowed[sandboxCycleIdx % allowed.length];
    sandboxCycleIdx++;
    return pick;
  }

  // ---- FX Spawners ---------------------------------------------------------------------
  function spawnRing(x, z, col, maxRad = 2.6, life = 0.55) {
    rings.push({ x, y: terrainHeight(x, z) + 0.10, z, rad: 0.4, maxRad, col, life, maxLife: life });
  }

  function spawnParticles(x, y, z, col, count = 14, speed = 2.8, upward = 2.4, size = 0.20) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const spd = speed * (0.45 + Math.random() * 0.75);
      particles.push({
        x: x + (Math.random() - 0.5) * 0.35,
        y: y + Math.random() * 0.35,
        z: z + (Math.random() - 0.5) * 0.35,
        vx: Math.cos(a) * spd,
        vy: upward * (0.55 + Math.random() * 0.75),
        vz: Math.sin(a) * spd,
        col,
        size: size * (0.75 + Math.random() * 0.55),
        life: 0.55 + Math.random() * 0.42,
        maxLife: 0.95,
      });
    }
  }

  function spawnPopup(x, y, z, text, col) {
    popups.push({ x, y, z, text, col, life: 1.05, maxLife: 1.05 });
  }

  // ---- Creature Action Triggers (Slap & Pet) -------------------------------------------
  let lastActionAt = -1;

  function activeEpisodeTarget() {
    if (questStep === 1) return LM_FRIENDLY_WEAK;
    if (questStep === 2) return LM_ENEMY_WEAK;
    return creature.activeLandmark || LM_ENEMY_WEAK;
  }

  function triggerSlap() {
    // P1-5: Input lock during step transitions so spam-clicking never logs ghost episodes
    if (pendingNextStep !== 0) return;
    if (time - lastActionAt < 0.11) return;
    lastActionAt = time;
    userInteracted = true;

    const target = activeEpisodeTarget();

    hand.slapTimer = 0.44;
    hand.slapDir = creature.x >= 0 ? -1 : 1;
    hand.petTimer = 0;
    hand.tx = creature.x + hand.slapDir * 1.15;
    hand.tz = creature.z + 0.35;
    hand.ty = creature.y + 2.15;

    creature.recoilTimer = 0.62;
    creature.recoilDir = hand.slapDir;
    creature.happyTimer = 0;
    hitstopTimer = HITSTOP_SLAP;
    shakeTimer = 0.22;
    shakeMag = 0.22;

    alignment = clamp(alignment - ALIGN_SLAP_DELTA, -1, 1);
    audio?.hammerImpact?.(true, false);
    audio?.playerHurt?.();

    spawnRing(creature.x, creature.z, [1.0, 0.30, 0.26, 0.92], 3.0, 0.52);
    spawnParticles(creature.x, creature.y + 1.85, creature.z, [1.0, 0.82, 0.28, 0.96], 14, 3.6, 2.8, 0.22);
    spawnParticles(creature.x, creature.y + 1.75, creature.z, [1.0, 0.28, 0.26, 0.92], 10, 3.0, 2.2, 0.18);
    spawnPopup(creature.x, creature.y + 2.85, creature.z, "★ SLAP!", "#fb7185");

    if (treeMode) {
      episodes.push({ owner: target.owner, defence: target.defence, score: SLAP_SCORE });
      refreshTree();
      if (questStep === 1) {
        step1Slaps++;
        if (step1Slaps >= SLAPS_FOR_STEP1) {
          audio?.goalWin?.();
          for (const v of villagers) if (v.team === "friendly") v.cheer = 1.6;
          spawnParticles(creature.x, creature.y + 2.2, creature.z, [0.38, 0.82, 1.0, 0.95], 16, 3.2, 3.4, 0.22);
          setBanner(
            "Generalized owner=friendly → −0.65! Skips unseen Blue Outpost too → Next: Raid Raiders!",
            "Uogólniono owner=friendly → −0.65! Ominie też Twój posterunek → Dalej: Obóz wroga!",
            "#38bdf8",
            3.0
          );
          pendingNextStep = 2;
          stepAdvanceTimer = 0.9;
          creature.state = "PLAZA_REST";
          creature.stateTimer = 0.9;
        }
      } else if (questStep === 2) {
        setBanner(
          "Careful! Praise it with PET for raiding the Raider Camp!",
          "Uwaga! Pochwal je GŁASKIEM za atak na obóz wroga!",
          "#fbbf24",
          2.2
        );
      } else if (getTargetOpinion(target) <= 0.05) {
        // Re-evaluate immediately in Sandbox: if player slapped at Raider Fort, tree splits on defence!
        creature.state = "PLAZA_REST";
        creature.stateTimer = 0.85;
        if (target.owner === "enemy" && target.defence === "strong" && getTargetOpinion(LM_ENEMY_WEAK) > 0.05) {
          setBanner(
            "Split on defence! Now skips Strong Fort, still raids Weak Camp!",
            "Podział po obronie! Omija silną twierdzę, nadal najeżdża słaby obóz!",
            "#38bdf8",
            2.8
          );
        }
      }
    } else {
      // UNRIGGED OFF MODE: 1 scalar weight (0.85 -> 0.35 -> -0.15 over 2 honest slaps!)
      globalWeight = +(clamp(globalWeight - GLOBAL_SLAP_DELTA, -1.0, 1.0)).toFixed(2);
      if (globalWeight <= 0) {
        idle = true;
        brokenBrainSeen = true;
        creature.state = "IDLE_CURLED";
        creature.stateTimer = 0;
        audio?.inputIgnored?.();
        spawnPopup(creature.x, creature.y + 3.25, creature.z, "✗ SCARED!", "#f87171");
        setBanner(
          `BRAIN BROKEN (weight ${globalWeight.toFixed(2)})! Two slaps made it forget who the enemy is!`,
          `MÓZG ZEPSUTY (waga ${globalWeight.toFixed(2)})! Dwa klapsy — zapomniało, kto jest wrogiem!`,
          "#f87171",
          3.4
        );
      } else {
        setBanner(
          `Global weight dropped to +${globalWeight.toFixed(2)} — slap once more to drop below 0!`,
          `Globalna waga spadła do +${globalWeight.toFixed(2)} — daj drugi klaps poniżej zera!`,
          "#fb923c",
          2.4
        );
      }
    }

    requestHudRefresh?.();
  }

  function triggerPet() {
    // P1-5: Input lock during step transitions so spam-clicking never logs ghost episodes
    if (pendingNextStep !== 0) return;
    if (time - lastActionAt < 0.11) return;
    lastActionAt = time;
    userInteracted = true;

    const target = activeEpisodeTarget();

    hand.petTimer = 0.82;
    hand.petSparkAcc = 0;
    hand.slapTimer = 0;
    hand.tx = creature.x;
    hand.tz = creature.z + 0.15;
    hand.ty = creature.y + 2.85;

    creature.happyTimer = 1.05;
    creature.recoilTimer = 0;

    alignment = clamp(alignment + ALIGN_PET_DELTA, -1, 1);
    audio?.coinPickup?.();

    spawnRing(creature.x, creature.z, [0.36, 0.96, 0.62, 0.88], 2.9, 0.58);
    spawnParticles(creature.x, creature.y + 2.25, creature.z, [1.0, 0.90, 0.36, 0.96], 16, 2.4, 3.4, 0.20);
    spawnPopup(creature.x, creature.y + 2.95, creature.z, "♥ PET!", "#4ade80");

    if (treeMode) {
      episodes.push({ owner: target.owner, defence: target.defence, score: PET_SCORE });
      refreshTree();
      if (questStep === 2) {
        step2Pets++;
        if (step2Pets >= PETS_FOR_STEP2) {
          alignment = Math.max(alignment, 0.48);
          audio?.goalWin?.();
          spawnParticles(creature.x, creature.y + 2.55, creature.z, [1.0, 0.92, 0.42, 0.98], 22, 3.2, 4.0, 0.24);
          setBanner(
            "Flip [T] OFF and slap twice — watch it forget who the enemy is!",
            "Przełącz [T] na WYŁ i daj 2 klapsy — zobacz, jak zapomni, kto jest wrogiem!",
            "#4ade80",
            3.1
          );
          pendingNextStep = 3;
          stepAdvanceTimer = 0.95;
        }
      }
    } else {
      globalWeight = +(clamp(globalWeight + GLOBAL_PET_DELTA, -1.0, 1.0)).toFixed(2);
      if (globalWeight > 0 && idle) {
        idle = false;
        creature.state = "PLAZA_REST";
        creature.stateTimer = 0.6;
      }
    }

    requestHudRefresh?.();
  }

  function skipToSandbox() {
    userInteracted = true;
    audio?.ruleSwitch?.(true);
    questStep = 3;
    step1Slaps = SLAPS_FOR_STEP1;
    step2Pets = PETS_FOR_STEP2;
    pendingNextStep = 0;
    stepAdvanceTimer = 0;
    treeMode = true;
    toolMode = "pet";
    idle = false;
    episodes = [
      { owner: "friendly", defence: "weak", score: SLAP_SCORE },
      { owner: "friendly", defence: "weak", score: SLAP_SCORE },
      { owner: "enemy", defence: "weak", score: PET_SCORE },
      { owner: "enemy", defence: "weak", score: PET_SCORE },
    ];
    refreshTree();
    alignment = 0.45;
    globalWeight = GLOBAL_WEIGHT_INIT;
    creature.activeLandmark = LM_ENEMY_WEAK;
    creature.state = "MOVE_TARGET";
    creature.stateTimer = 0;
    setBanner(
      "Flip [T] OFF and slap twice — watch it forget who the enemy is!",
      "Przełącz [T] na WYŁ i daj 2 klapsy — zobacz, jak zapomni, kto jest wrogiem!",
      "#fbbf24",
      2.8
    );
    requestHudRefresh?.();
  }

  function toggleTreeMode() {
    userInteracted = true;
    if (questStep < 3) {
      questStep = 3;
      step1Slaps = SLAPS_FOR_STEP1;
      step2Pets = PETS_FOR_STEP2;
      pendingNextStep = 0;
      stepAdvanceTimer = 0;
      if (!hasLearnedOwner("friendly")) {
        episodes.push({ owner: "friendly", defence: "weak", score: SLAP_SCORE });
        episodes.push({ owner: "friendly", defence: "weak", score: SLAP_SCORE });
      }
      if (!hasLearnedOwner("enemy")) {
        episodes.push({ owner: "enemy", defence: "weak", score: PET_SCORE });
        episodes.push({ owner: "enemy", defence: "weak", score: PET_SCORE });
      }
      refreshTree();
    }

    treeMode = !treeMode;
    audio?.ruleSwitch?.(treeMode);

    if (!treeMode) {
      toolMode = "slap";
      // Honest unrigged start: 0.85 takes 2 slaps (-0.50 each -> +0.35 -> -0.15) to break!
      globalWeight = GLOBAL_WEIGHT_INIT;
      idle = false;
      creature.activeLandmark = LM_ENEMY_WEAK;
      creature.state = "MOVE_TARGET";
      creature.stateTimer = 0;
      setBanner(
        "TREE AI OFF (1 Global Weight: +0.85): Slap twice — watch it forget who the enemy is!",
        "DRZEWO AI WYŁ (1 waga: +0.85): Daj 2 klapsy — przestanie odróżniać wrogów!",
        "#f87171",
        3.2
      );
    } else {
      toolMode = "pet";
      idle = false;
      if (brokenBrainSeen) {
        questDone = true;
        alignment = Math.max(alignment, 0.36);
        audio?.goalWin?.();
      }
      creature.happyTimer = 0.9;
      creature.activeLandmark = pickNextSandboxLandmark() || LM_ENEMY_WEAK;
      creature.state = "MOVE_TARGET";
      creature.stateTimer = 0;
      spawnRing(creature.x, creature.z, [0.36, 0.96, 0.62, 0.90], 3.1, 0.60);
      spawnParticles(creature.x, creature.y + 2.2, creature.z, [1.0, 0.90, 0.38, 0.96], 18, 2.8, 3.5, 0.22);
      setBanner(
        "TREE AI ON: 2-attribute memory restored! Protects Village & Outpost, raids Raiders!",
        "DRZEWO AI WŁ: Pamięć 2 cech wróciła! Chroni wioskę i posterunek, najeżdża wroga!",
        "#4ade80",
        2.9
      );
    }

    requestHudRefresh?.();
  }

  function reset() {
    time = 0;
    hitstopTimer = 0;
    shakeTimer = 0;
    shakeMag = 0;
    questStep = 1;
    step1Slaps = 0;
    step2Pets = 0;
    stepAdvanceTimer = 0;
    pendingNextStep = 0;
    brokenBrainSeen = false;
    questDone = false;

    treeMode = true;
    toolMode = "pet";
    alignment = 0.0;
    visualAlign = 0.0;
    globalWeight = GLOBAL_WEIGHT_INIT;
    episodes = [];
    refreshTree();
    friendlyAttacks = 0;
    enemyRaids = 0;
    idle = false;
    sandboxCycleIdx = 0;
    bannerTimer = 0;
    lastActionAt = -1;

    creature.x = -0.7;
    creature.z = 0.35;
    creature.y = terrainHeight(creature.x, creature.z);
    creature.yaw = -1.45;
    creature.walkPhase = 0;
    creature.speedNorm = 0;
    creature.state = "MOVE_TARGET";
    creature.activeLandmark = LM_FRIENDLY_WEAK;
    creature.stateTimer = 0;
    creature.recoilTimer = 0;
    creature.happyTimer = 0;

    hand.x = -1.8; hand.y = 3.2; hand.z = 1.6;
    hand.vx = hand.vy = hand.vz = 0;
    hand.tx = -2.2; hand.ty = 3.0; hand.tz = 1.0;
    hand.slapTimer = 0;
    hand.petTimer = 0;
    hand.pointerActive = false;
    hand.pointerIdle = 0;

    particles.length = 0;
    rings.length = 0;
    popups.length = 0;

    for (const sh of sheep) {
      sh.x = sh.homeX;
      sh.z = sh.homeZ;
      sh.hop = 0;
      sh.scatter = 0;
    }
    for (const vl of villagers) {
      vl.cheer = 0;
    }

    updateAtmosphere(0);
    rebuildWorld(0);
    requestHudRefresh?.();
  }

  // ---- Creature Steering Helpers -------------------------------------------------------
  function steerCreatureToward(tx, tz, dt, speedScale = 1.0) {
    const dx = tx - creature.x;
    const dz = tz - creature.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.14) {
      creature.speedNorm = lerp(creature.speedNorm, 0, Math.min(1, dt * 8));
      return true;
    }
    const desiredYaw = Math.atan2(dx, dz);
    let diff = desiredYaw - creature.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    creature.yaw += diff * Math.min(1, dt * 7.5);

    const step = Math.min(dist, CREATURE_SPEED * speedScale * dt);
    creature.x += (dx / dist) * step;
    creature.z += (dz / dist) * step;
    creature.walkPhase += dt * 10.5 * speedScale;
    creature.speedNorm = lerp(creature.speedNorm, 1.0, Math.min(1, dt * 8));
    return false;
  }

  function faceCreatureToward(tx, tz, dt) {
    const desiredYaw = Math.atan2(tx - creature.x, tz - creature.z);
    let diff = desiredYaw - creature.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    creature.yaw += diff * Math.min(1, dt * 6.5);
  }

  // ---- Main Simulation Tick ------------------------------------------------------------
  function update(dt) {
    time += dt;

    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);

    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      return;
    }

    if (stepAdvanceTimer > 0) {
      stepAdvanceTimer -= dt;
      if (stepAdvanceTimer <= 0 && pendingNextStep > 0) {
        questStep = pendingNextStep;
        pendingNextStep = 0;
        if (questStep === 2) {
          creature.activeLandmark = LM_ENEMY_WEAK;
          creature.state = "MOVE_TARGET";
          creature.stateTimer = 0;
        } else if (questStep === 3) {
          creature.state = "PLAZA_REST";
          creature.stateTimer = 1.0;
          toolMode = "pet";
        }
        requestHudRefresh?.();
      }
    }

    visualAlign = lerp(visualAlign, alignment, Math.min(1, dt * 3.2));
    updateAtmosphere(visualAlign);
    if (Math.abs(visualAlign - lastBuiltAlign) > 0.055) {
      rebuildWorld(visualAlign);
    }

    if (creature.recoilTimer > 0) creature.recoilTimer = Math.max(0, creature.recoilTimer - dt);
    if (creature.happyTimer > 0) creature.happyTimer = Math.max(0, creature.happyTimer - dt);

    const wagRate = creature.happyTimer > 0 ? 15.0 : creature.state === "IDLE_CURLED" ? 0.6 : 4.2;
    creature.tailWag += dt * wagRate;

    // Creature AI State Machine
    if (creature.state === "IDLE_CURLED") {
      const atPlaza = steerCreatureToward(PLAZA_POS.x, PLAZA_POS.z + 0.15, dt, 0.72);
      if (atPlaza) {
        faceCreatureToward(0.0, 4.0, dt);
        creature.speedNorm = lerp(creature.speedNorm, 0, Math.min(1, dt * 8));
      }
    } else if (questStep === 1 && pendingNextStep === 0) {
      // Step 1: Tease sheep at Your Village (friendly, weak)
      const lm = LM_FRIENDLY_WEAK;
      creature.activeLandmark = lm;
      if (creature.state !== "ACT_TARGET") {
        if (steerCreatureToward(lm.approachX, lm.approachZ, dt, 1.05)) {
          creature.state = "ACT_TARGET";
          creature.stateTimer = 0;
          friendlyAttacks++;
        }
      } else {
        creature.stateTimer += dt;
        const orbitX = lm.approachX - 0.15 + Math.cos(time * 1.35) * 0.46;
        const orbitZ = lm.approachZ + Math.sin(time * 1.35) * 0.42;
        steerCreatureToward(orbitX, orbitZ, dt, 0.55);
        if (creature.stateTimer > 2.4) {
          creature.stateTimer = 0;
          friendlyAttacks++;
          spawnRing(lm.x + 0.8, lm.z - 0.1, [0.98, 0.46, 0.34, 0.72], 2.0, 0.45);
          for (const sh of sheep) sh.scatter = 0.9;
        }
      }
    } else if (questStep === 2 && pendingNextStep === 0) {
      // Step 2: Raid Weak Raider Camp (enemy, weak)
      const lm = LM_ENEMY_WEAK;
      creature.activeLandmark = lm;
      if (creature.state !== "ACT_TARGET") {
        if (steerCreatureToward(lm.approachX, lm.approachZ, dt, 1.15)) {
          creature.state = "ACT_TARGET";
          creature.stateTimer = 0.2;
          enemyRaids++;
          audio?.hitEnemy?.(true);
          spawnRing(lm.x - 0.6, lm.z - 0.1, [1.0, 0.52, 0.22, 0.85], 2.5, 0.52);
          spawnParticles(lm.x - 0.8, 1.1, lm.z - 0.1, [1.0, 0.60, 0.20, 0.95], 12, 3.2, 3.0, 0.20);
        }
      } else {
        creature.stateTimer += dt;
        faceCreatureToward(lm.x, lm.z, dt);
        creature.speedNorm = lerp(creature.speedNorm, 0.25, Math.min(1, dt * 6));
        if (creature.stateTimer > 2.3) {
          creature.stateTimer = 0;
          enemyRaids++;
          spawnRing(lm.x - 0.6, lm.z - 0.1, [1.0, 0.54, 0.20, 0.82], 2.3, 0.48);
          spawnParticles(lm.x - 0.8, 1.1, lm.z - 0.1, [1.0, 0.66, 0.22, 0.92], 10, 2.8, 2.6, 0.18);
          for (const vl of villagers) if (vl.team === "enemy") vl.cheer = 0.85;
        }
      }
    } else {
      // Step 3 / Sandbox: Genuine 2-attribute opinion-driven autonomous behavior!
      if (creature.state === "PLAZA_REST") {
        creature.stateTimer -= dt;
        const atP = steerCreatureToward(PLAZA_POS.x, PLAZA_POS.z + 0.12, dt, 0.95);
        if (atP) faceCreatureToward(0.0, 4.5, dt);
        if (creature.stateTimer <= 0 && pendingNextStep === 0) {
          const nextLm = pickNextSandboxLandmark();
          if (nextLm) {
            creature.activeLandmark = nextLm;
            creature.state = "MOVE_TARGET";
          } else {
            idle = true;
            creature.state = "IDLE_CURLED";
          }
        }
      } else if (creature.state === "MOVE_TARGET") {
        const lm = creature.activeLandmark;
        if (getTargetOpinion(lm) <= 0.05) {
          const nextLm = pickNextSandboxLandmark();
          if (nextLm) {
            creature.activeLandmark = nextLm;
          } else {
            idle = true;
            creature.state = "IDLE_CURLED";
          }
        } else if (steerCreatureToward(lm.approachX, lm.approachZ, dt, 1.05)) {
          creature.state = "ACT_TARGET";
          creature.stateTimer = 2.3;
          if (lm.owner === "enemy") {
            enemyRaids++;
            if (userInteracted) audio?.hitEnemy?.(false);
            spawnRing(lm.x - 0.6, lm.z, [1.0, 0.52, 0.22, 0.82], 2.4, 0.50);
            spawnParticles(lm.x - 0.8, 1.15, lm.z, [1.0, 0.62, 0.20, 0.94], 12, 3.0, 2.8, 0.19);
          } else {
            friendlyAttacks++;
            for (const sh of sheep) sh.scatter = 0.85;
          }
        }
      } else if (creature.state === "ACT_TARGET") {
        const lm = creature.activeLandmark;
        creature.stateTimer -= dt;
        faceCreatureToward(lm.x, lm.z, dt);
        creature.speedNorm = lerp(creature.speedNorm, 0.2, Math.min(1, dt * 6));
        if (creature.stateTimer <= 0) {
          creature.state = "PLAZA_REST";
          creature.stateTimer = 1.55;
        }
      }
    }

    // Ground the Creature smoothly on sculpted terrain + playful bounce / happy hop
    const baseY = terrainHeight(creature.x, creature.z);
    let bounceY = 0;
    if (creature.happyTimer > 0) {
      bounceY = Math.abs(Math.sin(creature.happyTimer * Math.PI * 3.0)) * 0.42;
    } else if (creature.state === "ACT_TARGET") {
      bounceY = Math.max(0, Math.sin(time * 5.2)) * 0.18;
    } else if (creature.recoilTimer > 0) {
      bounceY = Math.sin((creature.recoilTimer / 0.62) * Math.PI) * 0.24;
    }
    creature.y = baseY + bounceY;

    // ---- Sheep & Villagers Life --------------------------------------------------------
    for (const sh of sheep) {
      sh.phase += dt * (sh.scatter > 0 ? 4.2 : 1.3);
      if (sh.scatter > 0) sh.scatter = Math.max(0, sh.scatter - dt);
      const distC = Math.hypot(sh.x - creature.x, sh.z - creature.z);
      if (distC < 1.85 && ((creature.state === "ACT_TARGET" && creature.activeLandmark === LM_FRIENDLY_WEAK) || sh.scatter > 0)) {
        const nx = (sh.x - creature.x) / Math.max(0.2, distC);
        const nz = (sh.z - creature.z) / Math.max(0.2, distC);
        sh.x = clamp(sh.x + nx * dt * 1.45, -5.2, -1.6);
        sh.z = clamp(sh.z + nz * dt * 1.45, -0.4, 2.7);
        sh.yaw = Math.atan2(nx, nz);
        sh.hop = Math.abs(Math.sin(time * 11.0 + sh.phase)) * 0.22;
      } else {
        const tx = sh.homeX + Math.sin(sh.phase * 0.55) * 0.42;
        const tz = sh.homeZ + Math.cos(sh.phase * 0.42) * 0.36;
        const dx = tx - sh.x, dz = tz - sh.z;
        sh.x += dx * Math.min(1, dt * 1.6);
        sh.z += dz * Math.min(1, dt * 1.6);
        if (Math.hypot(dx, dz) > 0.04) sh.yaw = Math.atan2(dx, dz);
        sh.hop = lerp(sh.hop, 0, Math.min(1, dt * 8));
      }
    }

    for (const vl of villagers) {
      vl.angle += dt * vl.speed;
      vl.phase += dt * 4.6;
      if (vl.cheer > 0) vl.cheer = Math.max(0, vl.cheer - dt);
      const nx = vl.homeX + Math.cos(vl.angle) * vl.rad;
      const nz = vl.homeZ + Math.sin(vl.angle) * vl.rad * 0.78;
      vl.yaw = Math.atan2(nx - vl.x, nz - vl.z);
      vl.x = nx;
      vl.z = nz;
    }

    // ---- Floating Golden God-Hand Choreography & Critically-Damped Spring --------------
    hand.pointerIdle += dt;
    if (hand.slapTimer > 0) {
      hand.slapTimer = Math.max(0, hand.slapTimer - dt);
      const u = 1.0 - hand.slapTimer / 0.44;
      if (u < 0.22) {
        const k = u / 0.22;
        hand.tx = creature.x + hand.slapDir * lerp(0.8, 1.55, k);
        hand.ty = creature.y + 2.15;
        hand.tz = creature.z + 0.55;
        hand.yaw = -2.45 + hand.slapDir * 0.65 * k;
        hand.pitch = -0.35 * k;
      } else if (u < 0.55) {
        const k = (u - 0.22) / 0.33;
        hand.tx = creature.x + hand.slapDir * lerp(1.55, -1.25, k);
        hand.ty = creature.y + 1.85;
        hand.tz = creature.z + 0.25;
        hand.yaw = -2.45 + hand.slapDir * lerp(0.65, -0.95, k);
        hand.pitch = lerp(-0.35, 0.38, k);
      } else {
        const k = (u - 0.55) / 0.45;
        hand.tx = lerp(creature.x - hand.slapDir * 1.25, creature.x + 0.85, k);
        hand.ty = creature.y + lerp(1.85, 3.05, k);
        hand.tz = creature.z + 0.55;
        hand.yaw = lerp(hand.yaw, -2.45, Math.min(1, dt * 8));
        hand.pitch = lerp(hand.pitch, 0.16, Math.min(1, dt * 8));
      }
    } else if (hand.petTimer > 0) {
      hand.petTimer = Math.max(0, hand.petTimer - dt);
      const u = 1.0 - hand.petTimer / 0.82;
      const strokeOsc = Math.sin(u * Math.PI * 4.0);
      hand.tx = creature.x + strokeOsc * 0.24;
      hand.ty = creature.y + 2.68 - Math.max(0, strokeOsc) * 0.28;
      hand.tz = creature.z + 0.18 + Math.cos(u * Math.PI * 4.0) * 0.22;
      hand.yaw = lerp(hand.yaw, -2.55, Math.min(1, dt * 10));
      hand.pitch = 0.28 + strokeOsc * 0.18;
      hand.petSparkAcc += dt;
      if (hand.petSparkAcc > 0.14) {
        hand.petSparkAcc = 0;
        spawnParticles(creature.x, creature.y + 2.45, creature.z, [1.0, 0.92, 0.42, 0.92], 3, 1.4, 2.2, 0.15);
      }
    } else {
      if (!hand.pointerActive || hand.pointerIdle > 3.2) {
        hand.tx = creature.x + 1.05;
        hand.tz = creature.z + 0.72;
        hand.ty = creature.y + 3.05 + Math.sin(time * 2.8) * 0.16;
        hand.hoverCreature = false;
      } else {
        const dC = Math.hypot(hand.ptrX - creature.x, hand.ptrZ - creature.z);
        hand.hoverCreature = dC < 3.1;
        const groundH = terrainHeight(hand.ptrX, hand.ptrZ);
        if (hand.hoverCreature) {
          const pull = clamp(1.0 - dC / 3.1, 0, 1) * 0.52;
          hand.tx = lerp(hand.ptrX, creature.x + 0.32, pull);
          hand.tz = lerp(hand.ptrZ, creature.z + 0.32, pull);
          hand.ty = creature.y + 3.05 + Math.sin(time * 3.4) * 0.12;
        } else {
          hand.tx = hand.ptrX;
          hand.tz = hand.ptrZ;
          hand.ty = Math.max(1.8, groundH + 2.15) + Math.sin(time * 2.6) * 0.12;
        }
      }
      hand.yaw = lerp(hand.yaw, -2.45 + Math.sin(time * 1.4) * 0.08, Math.min(1, dt * 6));
      hand.pitch = lerp(hand.pitch, 0.18 + Math.sin(time * 2.4) * 0.06, Math.min(1, dt * 6));
    }

    const ax = HAND_OMEGA * HAND_OMEGA * (hand.tx - hand.x) - 2 * HAND_ZETA * HAND_OMEGA * hand.vx;
    const ay = HAND_OMEGA * HAND_OMEGA * (hand.ty - hand.y) - 2 * HAND_ZETA * HAND_OMEGA * hand.vy;
    const az = HAND_OMEGA * HAND_OMEGA * (hand.tz - hand.z) - 2 * HAND_ZETA * HAND_OMEGA * hand.vz;
    hand.vx += ax * dt;
    hand.vy += ay * dt;
    hand.vz += az * dt;
    hand.x += hand.vx * dt;
    hand.y += hand.vy * dt;
    hand.z += hand.vz * dt;

    // Ambient fiery ember sparks rising from Raider braziers
    if (Math.random() < dt * 7.5) {
      const br = RAIDER_BRAZIERS[Math.random() < 0.5 ? 0 : 1];
      const by = terrainHeight(br.x, br.z) + 0.92;
      particles.push({
        x: br.x + (Math.random() - 0.5) * 0.22,
        y: by,
        z: br.z + (Math.random() - 0.5) * 0.22,
        vx: (Math.random() - 0.5) * 0.45,
        vy: 1.1 + Math.random() * 1.0,
        vz: (Math.random() - 0.5) * 0.45,
        col: [1.0, 0.54 + Math.random() * 0.30, 0.16, 0.86],
        size: 0.10 + Math.random() * 0.06,
        life: 0.65,
        maxLife: 0.65,
      });
    }

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.life -= dt;
      const frac = 1.0 - clamp(r.life / r.maxLife, 0, 1);
      r.rad = lerp(0.4, r.maxRad, 1.0 - (1.0 - frac) * (1.0 - frac));
      if (r.life <= 0) rings.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 4.2 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.life -= dt;
      pop.y += dt * 1.15;
      if (pop.life <= 0) popups.splice(i, 1);
    }
  }

  // ---- Clean Minimalist 2D Overlay (Mission Pill + 1 Creature Thought Chip) ------------
  function drawThoughtChip(ctx, x, y, cssW, cssH, isPl) {
    ctx.save();
    let lineText = "";
    let borderCol = "#fbbf24";
    let textCol = "#fef9c3";

    if (!treeMode) {
      const wStr = `${globalWeight >= 0 ? "+" : ""}${globalWeight.toFixed(2)}`;
      if (idle || globalWeight <= 0) {
        lineText = isPl ? `1 WAGA: ${wStr} ✗ (Boi się!)` : `1 WEIGHT: ${wStr} ✗ (Scared!)`;
        borderCol = "#f87171";
        textCol = "#fecaca";
      } else {
        lineText = isPl ? `1 WAGA: ${wStr} ✓ (Brak podziału)` : `1 WEIGHT: ${wStr} ✓ (No split)`;
        borderCol = "#fb923c";
        textCol = "#fed7aa";
      }
    } else {
      const fWeak = getTargetOpinion(LM_FRIENDLY_WEAK);
      const fStrong = getTargetOpinion(LM_FRIENDLY_STRONG);
      const eWeak = getTargetOpinion(LM_ENEMY_WEAK);
      const eStrong = getTargetOpinion(LM_ENEMY_STRONG);
      const fKnown = hasLearnedOwner("friendly");
      const eKnown = hasLearnedOwner("enemy");
      const defSplitEnemy = eKnown && Math.abs(eWeak - eStrong) > 0.15;

      const fSym = !fKnown ? "?" : (fWeak < 0 && fStrong < 0 ? "✗" : "✓");
      if (defSplitEnemy) {
        const ewSym = eWeak >= 0 ? "✓" : "✗";
        const esSym = eStrong >= 0 ? "✓" : "✗";
        lineText = isPl
          ? `🏠 Swoi: ${fSym}  ⚔️ Obóz: ${ewSym}  🏰 Fort: ${esSym}`
          : `🏠 Yours: ${fSym}  ⚔️ Camp: ${ewSym}  🏰 Fort: ${esSym}`;
        borderCol = "#38bdf8";
        textCol = "#e0f2fe";
      } else {
        const eSym = !eKnown ? "?" : (eWeak >= 0 ? "✓" : "✗");
        lineText = isPl
          ? `🏠 Swoi: ${fSym}   ⚔️ Wrogowie: ${eSym}`
          : `🏠 Yours: ${fSym}   ⚔️ Raiders: ${eSym}`;
        if (fKnown && eKnown && fWeak < 0 && eWeak >= 0) {
          borderCol = "#4ade80";
          textCol = "#dcfce7";
        } else if (fKnown && fWeak < 0) {
          borderCol = "#38bdf8";
          textCol = "#e0f2fe";
        }
      }
    }

    ctx.font = "800 11.5px system-ui, -apple-system, sans-serif";
    const tw = ctx.measureText(lineText).width;
    const pw = Math.min(cssW - 24, tw + 22);
    const ph = 28;
    const px = clamp(x - pw * 0.5, 12, cssW - pw - 12);
    const py = clamp(y - ph - 12, 74, cssH - ph - 28);

    ctx.fillStyle = "rgba(11, 16, 30, 0.88)";
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    const dotX = clamp(x, px + 14, px + pw - 14);
    for (const [r, dy] of [[2.8, 12], [4.2, 5]]) {
      ctx.beginPath();
      ctx.arc(dotX, py + ph + dy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textCol;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lineText, px + pw * 0.5, py + ph * 0.5 + 0.5, pw - 14);
    ctx.restore();
  }

  function drawActionPromptChip(ctx, x, y, text, accent, cssW, cssH) {
    ctx.save();
    const pulse = 1.0 + 0.045 * Math.sin(time * 6.5);
    ctx.translate(clamp(x, 76, cssW - 76), clamp(y, 110, cssH - 36));
    ctx.scale(pulse, pulse);
    ctx.font = "900 11.5px system-ui, -apple-system, sans-serif";
    const tw = ctx.measureText(text).width;
    const pw = tw + 22;
    const ph = 26;
    ctx.fillStyle = "rgba(11, 16, 30, 0.92)";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(-pw * 0.5, -ph * 0.5, pw, ph, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 0, 0.5);
    ctx.restore();
  }

  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    ctx.clearRect(0, 0, cssW, cssH);
    const isPl = lang === "pl";
    const noHud = document.body.classList.contains("no-hud");

    if (!noHud) {
      if (questStep === 1) {
        drawMissionPill(ctx, {
          step: 1,
          total: 3,
          title: isPl ? "Powstrzymaj je przed atakiem na TWOJĄ wioskę!" : "Stop it from raiding YOUR village!",
          sub: isPl
            ? `Kliknij bestię, aby odgonić ją klapsem (${step1Slaps}/${SLAPS_FOR_STEP1})`
            : `Click the Creature to slap it away (${step1Slaps}/${SLAPS_FOR_STEP1})`,
          progress: step1Slaps / SLAPS_FOR_STEP1,
          accent: "#fb7185",
          done: false,
          cssW,
        });
      } else if (questStep === 2) {
        drawMissionPill(ctx, {
          step: 2,
          total: 3,
          title: isPl ? "Pochwal je za najazd na obóz wroga!" : "Praise it for raiding the RAIDER camp!",
          sub: isPl
            ? `Kliknij bestię, aby ją pogłaskać (${step2Pets}/${PETS_FOR_STEP2})`
            : `Click the Creature to pet it while it raids (${step2Pets}/${PETS_FOR_STEP2})`,
          progress: step2Pets / PETS_FOR_STEP2,
          accent: "#34d399",
          done: false,
          cssW,
        });
      } else if (!treeMode && !idle) {
        const slapsDone = globalWeight <= 0.5 ? 1 : 0;
        drawMissionPill(ctx, {
          step: 3,
          total: 3,
          title: slapsDone === 0
            ? (isPl ? "Daj mu 2 klapsy — zapomni, kto jest wrogiem!" : "Slap twice — watch it forget who the enemy is!")
            : (isPl ? "Jeszcze 1 klaps — waga spadnie poniżej zera!" : "One more slap — drop weight below zero!"),
          sub: isPl
            ? `Jedna globalna waga (+${globalWeight.toFixed(2)}) — klaps odejmuje 0.50 (${slapsDone}/2)`
            : `Single global weight (+${globalWeight.toFixed(2)}) — each slap subtracts 0.50 (${slapsDone}/2)`,
          progress: slapsDone / 2,
          accent: "#f87171",
          done: false,
          cssW,
        });
      } else if (!treeMode && idle) {
        drawMissionPill(ctx, {
          step: 3,
          total: 3,
          title: isPl ? "Mózg zepsuty! Włącz [T], by przywrócić pamięć" : "Brain broken! Flip [T] back ON to heal it",
          sub: isPl
            ? `Waga ${globalWeight.toFixed(2)} — boi się atakować nawet wrogów`
            : `Weight ${globalWeight.toFixed(2)} — too scared to raid even enemies`,
          accent: "#f87171",
          done: false,
          cssW,
        });
      } else if (questDone) {
        drawMissionPill(ctx, {
          step: 3,
          total: 3,
          title: isPl ? "Wytrenowane! Drzewo AI (owner + defence) działa" : "Master Trainer! 2-Attribute Tree AI restored",
          sub: isPl
            ? "Kliknij Twierdzę wroga lub Twój posterunek, albo przełącz [T]"
            : "Click Raider Fort or your unseen Blue Outpost, or flip [T]",
          accent: "#4ade80",
          done: true,
          cssW,
        });
      } else {
        drawMissionPill(ctx, {
          step: 3,
          total: 3,
          title: isPl
            ? "Przełącz [T] na WYŁ i daj 2 klapsy — zapomni, kto jest wrogiem!"
            : "Flip [T] OFF and slap twice — watch it forget who the enemy is!",
          sub: isPl
            ? "Porównaj Drzewo 2 cech [T] z jedną globalną wagą (+0.85)"
            : "Compare 2-attribute Tree AI [T] vs single global weight (+0.85)",
          accent: "#fbbf24",
          done: false,
          cssW,
        });
      }
    }

    if (viewProj && !noHud) {
      const headPt = projectToScreen(viewProj, creature.x, creature.y + 3.25, creature.z, cssW, cssH);
      if (headPt) {
        drawThoughtChip(ctx, headPt.x, headPt.y, cssW, cssH, isPl);
      }

      const bodyPt = projectToScreen(viewProj, creature.x, creature.y + 0.42, creature.z + 0.6, cssW, cssH);
      if (bodyPt) {
        if (questStep === 1 && pendingNextStep === 0) {
          drawActionPromptChip(ctx, bodyPt.x, bodyPt.y + 18, isPl ? "KLIKNIJ: KLAPS!" : "CLICK TO SLAP!", "#fb7185", cssW, cssH);
        } else if (questStep === 2 && pendingNextStep === 0) {
          drawActionPromptChip(ctx, bodyPt.x, bodyPt.y + 18, isPl ? "KLIKNIJ: GŁASK!" : "CLICK TO PET!", "#34d399", cssW, cssH);
        } else if (questStep === 3 && !treeMode && !idle) {
          drawActionPromptChip(ctx, bodyPt.x, bodyPt.y + 18, isPl ? "KLIKNIJ: KLAPS!" : "CLICK TO SLAP!", "#f87171", cssW, cssH);
        }
      }

      for (const pop of popups) {
        const pt = projectToScreen(viewProj, pop.x, pop.y, pop.z, cssW, cssH);
        if (!pt) continue;
        const a = clamp(pop.life / 0.35, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = "900 15px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(10, 14, 24, 0.85)";
        ctx.strokeText(pop.text, pt.x, pt.y);
        ctx.fillStyle = pop.col;
        ctx.fillText(pop.text, pt.x, pt.y);
        ctx.restore();
      }
    }

    drawBanner(ctx, isPl ? bannerPl : bannerEn, bannerColor, bannerTimer, cssW);
  }

  // ---- Exact 3D Ray-to-Creature Click Hit Test -----------------------------------------
  function isClickNearCreature(world) {
    if (!world) return false;
    if (Math.hypot(world[0] - creature.x, world[2] - creature.z) <= CLICK_RADIUS) return true;
    const camY = lastCamPos[1];
    const torsoY = creature.y + 1.35;
    if (camY > torsoY + 0.5) {
      const t = (camY - torsoY) / camY;
      const rx = lerp(lastCamPos[0], world[0], t);
      const rz = lerp(lastCamPos[2], world[2], t);
      if (Math.hypot(rx - creature.x, rz - creature.z) <= CLICK_RADIUS) return true;
    }
    return false;
  }

  function creatureLocal(lx, ly, lz, yaw, scale) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    return {
      x: creature.x + (lx * cy + lz * sy) * scale,
      y: creature.y + ly * scale,
      z: creature.z + (-lx * sy + lz * cy) * scale,
    };
  }

  reset();

  // ---- Public Entry API ----------------------------------------------------------------
  function getActions(lang) {
    const pl = lang === "pl";
    if (questStep === 1) {
      return [
        { id: "slap", label: pl ? "Klaps dla bestii" : "Slap Creature", pressed: hand.slapTimer > 0 },
        { id: "skip", label: pl ? "Pomiń do piaskownicy" : "Skip to Sandbox", pressed: false },
      ];
    }
    if (questStep === 2) {
      return [
        { id: "pet", label: pl ? "Pogłaszcz bestię" : "Pet Creature", pressed: hand.petTimer > 0 },
        { id: "slap", label: pl ? "Klaps dla bestii" : "Slap Creature", pressed: hand.slapTimer > 0 },
        { id: "skip", label: pl ? "Pomiń do piaskownicy" : "Skip to Sandbox", pressed: false },
      ];
    }
    // P2-1: Only Tree AI [T], Pet (+), Slap (−) — app.js already provides Reset (R)
    return [
      {
        id: "toggle-tree",
        label: treeMode
          ? (pl ? "Drzewo AI: WŁ [T]" : "Tree AI: ON [T]")
          : (pl ? "Drzewo AI: WYŁ [T]" : "Tree AI: OFF [T]"),
        pressed: treeMode,
      },
      { id: "pet", label: pl ? "Głask (+)" : "Pet (+)", pressed: toolMode === "pet" },
      { id: "slap", label: pl ? "Klaps (−)" : "Slap (−)", pressed: toolMode === "slap" },
    ];
  }

  return {
    defaultCam,
    reset,
    getActions,
    getControls: getActions,
    getCameraOverride(cam) {
      if (shakeTimer <= 0) return null;
      const k = (shakeTimer / 0.22) * shakeMag;
      return {
        targetX: cam.targetX + Math.sin(time * 68) * k,
        targetY: cam.targetY + Math.cos(time * 54) * k * 0.65,
      };
    },
    onAction(id) {
      userInteracted = true;
      if (id === "toggle-tree") {
        toggleTreeMode();
      } else if (id === "pet") {
        if (pendingNextStep === 0) toolMode = "pet";
        triggerPet();
      } else if (id === "slap") {
        if (pendingNextStep === 0) toolMode = "slap";
        triggerSlap();
      } else if (id === "skip") {
        skipToSandbox();
      }
      requestHudRefresh?.();
    },
    onKeyDown(code, repeat) {
      if (repeat) return;
      if (code === "KeyT") this.onAction("toggle-tree");
      else if (code === "KeyG") this.onAction("pet");
      else if (code === "KeyH") this.onAction("slap");
    },
    onPointerMove({ world } = {}) {
      if (!world) return;
      hand.pointerActive = true;
      hand.pointerIdle = 0;
      hand.ptrX = clamp(world[0], -7.4, 7.4);
      hand.ptrZ = clamp(world[2], -4.8, 4.8);
    },
    onClickWorld(world, { shiftKey, button } = {}) {
      if (button !== 0 || !world) return;
      userInteracted = true;
      hand.pointerActive = true;
      hand.pointerIdle = 0;

      if (isClickNearCreature(world)) {
        if (questStep === 1) {
          triggerSlap();
        } else if (questStep === 2) {
          if (shiftKey) triggerSlap();
          else triggerPet();
        } else {
          if (shiftKey || toolMode === "slap") triggerSlap();
          else triggerPet();
        }
        return;
      }

      spawnRing(world[0], world[2], [1.0, 0.86, 0.42, 0.72], 1.5, 0.42);
      if (questStep === 3 && !idle && pendingNextStep === 0) {
        let closest = null;
        let bestD = 2.4;
        for (const lm of LANDMARKS) {
          const d = Math.hypot(world[0] - lm.x, world[2] - lm.z);
          if (d < bestD) {
            bestD = d;
            closest = lm;
          }
        }
        if (closest) {
          const op = getTargetOpinion(closest);
          if (op <= 0.05) {
            // Politely refuses — proves generalization on unseen Blue Outpost or Strong Fort!
            creature.recoilTimer = 0.28;
            const icon = closest.owner === "friendly" ? "🏠 ✗" : "🏰 ✗";
            spawnPopup(creature.x, creature.y + 3.0, creature.z, icon, "#38bdf8");
            audio?.ruleSwitch?.(true);
          } else {
            creature.activeLandmark = closest;
            creature.state = "MOVE_TARGET";
            audio?.ruleSwitch?.(true);
          }
        }
      }
    },
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      let coatTint = visualAlign >= 0
        ? [1.0, 0.94, 0.74, visualAlign * 0.46]
        : [0.22, 0.16, 0.22, -visualAlign * 0.58];
      if (creature.recoilTimer > 0) {
        coatTint = [1.0, 0.24, 0.26, clamp(creature.recoilTimer / 0.55, 0, 0.55)];
      } else if (creature.happyTimer > 0) {
        coatTint = [1.0, 0.92, 0.48, clamp(creature.happyTimer / 0.9, 0, 0.36)];
      }

      const meshes = [];
      const sc = CREATURE_SCALE;
      const isCurled = creature.state === "IDLE_CURLED";

      // 1. GIANT BLENDER-SCULPTED HERO CREATURE (beastBody + beastHead + beastTail + halo/horns)
      const headShake = creature.recoilTimer > 0
        ? Math.sin(creature.recoilTimer * 44.0) * 0.46 * (creature.recoilTimer / 0.62)
        : 0;
      const headNod = creature.happyTimer > 0
        ? Math.sin(creature.happyTimer * 18.0) * 0.22
        : isCurled ? 0.42 : (creature.recoilTimer > 0 ? 0.26 : 0.0);
      const bodyScale = isCurled ? sc * 0.92 : sc;

      // Sculpted beastBody (torso at y~0.68, paws on y=0, part 1/2 articulated legs)
      meshes.push({
        gpu: creatureBodyGpu,
        x: creature.x,
        y: creature.y - (isCurled ? 0.16 : 0),
        z: creature.z,
        yaw: creature.yaw,
        animA: isCurled ? 0.22 : creature.walkPhase,
        animB: isCurled ? 0 : creature.speedNorm,
        scale: bodyScale,
        animMode: isCurled ? 5 : 2,
        pivot: [0, 0.55, 0],
        tint: coatTint,
      });

      // Sculpted beastHead (with part 1 ears) mounted cleanly at local (0, 1.12, 0.44)
      const headLocalY = isCurled ? 0.86 : 1.12;
      const headPos = creatureLocal(0, headLocalY, 0.44, creature.yaw, bodyScale);
      const headYaw = creature.yaw + headShake;
      meshes.push({
        gpu: creatureHeadGpu,
        x: headPos.x,
        y: headPos.y,
        z: headPos.z,
        yaw: headYaw,
        animA: headNod,
        scale: bodyScale,
        animMode: 5,
        pivot: [0, 0.0, 0],
        tint: coatTint,
      });

      // Sculpted beastTail mounted at local (0, 0.72, -0.44)
      const tailPos = creatureLocal(0, isCurled ? 0.56 : 0.72, -0.44, creature.yaw, bodyScale);
      const tailSwing = Math.sin(creature.tailWag) * (creature.happyTimer > 0 ? 0.52 : isCurled ? 0.06 : 0.22);
      meshes.push({
        gpu: creatureTailGpu,
        x: tailPos.x,
        y: tailPos.y,
        z: tailPos.z,
        yaw: creature.yaw + tailSwing,
        animA: isCurled ? -0.45 : (creature.happyTimer > 0 ? 0.28 : 0.05),
        scale: bodyScale,
        animMode: 5,
        pivot: [0, 0, 0],
        tint: coatTint,
      });

      // Dynamic Blender Angelic Halo mounted above head at local (0, 1.72, 0.44)
      if (visualAlign > 0.14) {
        const haloFrac = smoothstep(0.14, 0.32, visualAlign);
        meshes.push({
          gpu: haloGpu,
          x: headPos.x,
          y: headPos.y + (0.60 + Math.sin(time * 3.2) * 0.05) * bodyScale,
          z: headPos.z,
          yaw: time * 0.9,
          scale: bodyScale * haloFrac,
          animMode: 0,
          castShadow: false,
        });
      }

      // Dynamic Blender Crimson Horns mounted at local (0, 1.44, 0.44)
      if (visualAlign < -0.18) {
        const hornFrac = smoothstep(-0.18, -0.36, visualAlign);
        meshes.push({
          gpu: hornsGpu,
          x: headPos.x,
          y: headPos.y + 0.32 * bodyScale,
          z: headPos.z,
          yaw: headYaw,
          animA: headNod,
          scale: bodyScale * hornFrac,
          animMode: 5,
          pivot: [0, -0.32, 0],
        });
      }

      // 2. LEFT-FRONT: YOUR VILLAGE (owner=friendly, defence=weak — Blue Cottages + Sheep)
      meshes.push({
        gpu: blueCottageGpu,
        x: -3.35, y: terrainHeight(-3.35, 1.45) - 0.03, z: 1.45,
        yaw: -0.55,
        scale: 1.04,
      });
      meshes.push({
        gpu: blueCottageGpu,
        x: -4.75, y: terrainHeight(-4.75, 1.55) - 0.03, z: 1.55,
        yaw: 0.58,
        scale: 0.98,
      });

      // 3. LEFT-BACK: YOUR OUTPOST (owner=friendly, defence=strong — unseen Blue Keep!)
      meshes.push({
        gpu: blueCastleGpu,
        x: LM_FRIENDLY_STRONG.x, y: terrainHeight(LM_FRIENDLY_STRONG.x, LM_FRIENDLY_STRONG.z) - 0.04, z: LM_FRIENDLY_STRONG.z,
        yaw: 0.46,
        animA: Math.sin(time * 2.4) * 0.20,
        scale: 1.24,
        animMode: 3,
        pivot: [0, 2.45, 0],
      });

      // 4 Grazing Fluffy Sheep near Your Village
      for (const sh of sheep) {
        meshes.push({
          gpu: sheepGpu,
          x: sh.x,
          y: terrainHeight(sh.x, sh.z) + sh.hop,
          z: sh.z,
          yaw: sh.yaw,
          scale: 0.96,
        });
      }

      // 4. RIGHT-FRONT: RAIDER CAMP (owner=enemy, defence=weak — Crimson Cottage Camp)
      meshes.push({
        gpu: redCottageGpu,
        x: 3.45, y: terrainHeight(3.45, 1.45) - 0.03, z: 1.45,
        yaw: 0.52,
        scale: 1.04,
      });
      meshes.push({
        gpu: redCottageGpu,
        x: 4.75, y: terrainHeight(4.75, 1.55) - 0.03, z: 1.55,
        yaw: -0.55,
        scale: 0.98,
      });

      // 5. RIGHT-BACK: RAIDER FORT (owner=enemy, defence=strong — Crimson Castle + Spiky Rocks)
      meshes.push({
        gpu: redCastleGpu,
        x: LM_ENEMY_STRONG.x, y: terrainHeight(LM_ENEMY_STRONG.x, LM_ENEMY_STRONG.z) - 0.04, z: LM_ENEMY_STRONG.z,
        yaw: -0.46,
        animA: Math.sin(time * 2.9 + 1.2) * 0.24,
        scale: 1.28,
        animMode: 3,
        pivot: [0, 2.45, 0],
      });

      for (const rk of RAIDER_ROCKS) {
        meshes.push({
          gpu: darkRockGpu,
          x: rk.x, y: terrainHeight(rk.x, rk.z) - 0.08, z: rk.z,
          yaw: rk.yaw,
          scale: rk.s,
        });
      }
      for (const rk of COAST_ROCKS) {
        meshes.push({
          gpu: warmRockGpu,
          x: rk.x, y: terrainHeight(rk.x, rk.z) - 0.06, z: rk.z,
          yaw: rk.yaw,
          scale: rk.s,
        });
      }

      for (const br of RAIDER_BRAZIERS) {
        meshes.push({
          gpu: brazierGpu,
          x: br.x, y: terrainHeight(br.x, br.z) - 0.02, z: br.z,
          scale: 0.92,
        });
      }

      for (const vl of villagers) {
        const hop = vl.cheer > 0 ? Math.abs(Math.sin(time * 13.0)) * 0.28 : 0;
        meshes.push({
          gpu: vl.team === "friendly" ? blueVillagerGpu : redVillagerGpu,
          x: vl.x,
          y: terrainHeight(vl.x, vl.z) + hop,
          z: vl.z,
          yaw: vl.yaw,
          animA: vl.phase,
          animB: 0.72,
          scale: 0.56,
          animMode: 2,
        });
      }

      const pineTint = visualAlign < 0
        ? [0.24, 0.20, 0.24, -visualAlign * 0.42]
        : [0.36, 0.84, 0.40, visualAlign * 0.16];
      for (const pt of PINE_TREES) {
        meshes.push({
          gpu: pineGpu,
          x: pt.x, y: terrainHeight(pt.x, pt.z) - 0.05, z: pt.z,
          yaw: pt.x * 1.1 + pt.z * 0.8,
          scale: pt.s,
          tint: pineTint,
        });
      }

      // 6. FLOATING GOLDEN GOD-HAND (Blender sculpted mesh)
      const handTint = hand.slapTimer > 0
        ? [1.0, 0.36, 0.28, 0.45]
        : hand.petTimer > 0
          ? [1.0, 0.96, 0.62, 0.32]
          : visualAlign < -0.25
            ? [0.85, 0.26, 0.28, (-visualAlign - 0.25) * 0.52]
            : [1, 1, 1, 0];
      const handScale = hand.slapTimer > 0 ? 1.72 : hand.petTimer > 0 ? 1.62 : 1.52;
      meshes.push({
        gpu: godHandGpu,
        x: hand.x,
        y: hand.y,
        z: hand.z,
        yaw: hand.yaw,
        animA: hand.pitch,
        scale: handScale,
        animMode: 5,
        pivot: [0, 0, -0.35],
        tint: handTint,
      });

      const { viewProj, basis } = studio.drawFrame(w, h, cam, {
        time,
        meshes,
        buildFx(fx, b) {
          const pulse = 0.5 + 0.5 * Math.sin(time * 5.2);
          const cy = terrainHeight(creature.x, creature.z) + 0.11;
          if (questStep === 1 && pendingNextStep === 0) {
            fx.ringXZ(creature.x, cy, creature.z, 2.05 + pulse * 0.28, [1.0, 0.42, 0.30, 0.82]);
            fx.ringXZ(creature.x, cy + 0.02, creature.z, 1.65 + pulse * 0.18, [1.0, 0.82, 0.30, 0.56]);
          } else if (questStep === 2 && pendingNextStep === 0) {
            fx.ringXZ(creature.x, cy, creature.z, 2.05 + pulse * 0.28, [0.28, 0.94, 0.58, 0.84]);
            fx.ringXZ(creature.x, cy + 0.02, creature.z, 1.65 + pulse * 0.18, [1.0, 0.88, 0.36, 0.56]);
          } else if (questStep === 3 && !treeMode && !idle) {
            fx.ringXZ(creature.x, cy, creature.z, 2.05 + pulse * 0.25, [1.0, 0.30, 0.28, 0.82]);
          } else if (idle) {
            fx.ringXZ(creature.x, cy, creature.z, 1.85 + pulse * 0.12, [1.0, 0.26, 0.30, 0.72]);
          } else if (hand.hoverCreature) {
            const hCol = toolMode === "slap" ? [1.0, 0.38, 0.30, 0.70] : [0.34, 0.96, 0.62, 0.70];
            fx.ringXZ(creature.x, cy, creature.z, 1.98, hCol);
          }

          for (let i = 0; i < RAIDER_BRAZIERS.length; i++) {
            const br = RAIDER_BRAZIERS[i];
            const by = terrainHeight(br.x, br.z) + 1.05;
            const flk = 0.86 + 0.16 * Math.sin(time * 8.4 + i * 2.1);
            fx.billboard(br.x, by, br.z, 0.64 * flk, b.right, b.up, [1.0, 0.56, 0.18, 0.66 * flk], 2);
            fx.ringXZ(br.x, by - 0.95, br.z, 0.85, [1.0, 0.44, 0.14, 0.26]);
          }

          const handGround = terrainHeight(hand.x, hand.z) + 0.09;
          const handAura = hand.slapTimer > 0
            ? [1.0, 0.36, 0.28, 0.62]
            : [1.0, 0.88, 0.42, 0.50];
          fx.ringXZ(hand.x, handGround, hand.z, 0.82, [0.06, 0.08, 0.14, 0.38]);
          fx.billboard(hand.x, hand.y + 0.05, hand.z, 0.85, b.right, b.up, [handAura[0], handAura[1], handAura[2], 0.24], 2);

          for (const r of rings) {
            const a = clamp(r.life / r.maxLife, 0, 1) * r.col[3];
            fx.ringXZ(r.x, r.y, r.z, r.rad, [r.col[0], r.col[1], r.col[2], a]);
          }

          for (const p of particles) {
            const a = clamp(p.life / p.maxLife, 0, 1) * p.col[3];
            fx.billboard(p.x, p.y, p.z, p.size, b.right, b.up, [p.col[0], p.col[1], p.col[2], a], 2);
          }
        },
      });

      lastCamPos = basis.pos;
      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      return {
        treeMode,
        alignment: +alignment.toFixed(2),
        globalWeight: +globalWeight.toFixed(2),
        episodes: episodes.length,
        treeRootAttr: decisionTree && !decisionTree.leaf ? decisionTree.attr : null,
        opinions: Object.fromEntries(LANDMARKS.map((lm) => [lm.id, +getTargetOpinion(lm).toFixed(2)])),
        friendlyAttacks,
        enemyRaids,
        idle,
        state: creature.state,
        activeTarget: creature.activeLandmark.id,
        questStep,
      };
    },
  };
}

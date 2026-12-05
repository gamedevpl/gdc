// Playable Entry #49: The Mirror Beast — Decision-Tree Opinions & Weighted God Hand.
// Sunlit fairy-tale sanctuary diorama with a giant expressive Guardian Beast, handcrafted Sanctuary
// Village and Raider Stronghold, physical 3D Golden God-Hand, and a crystal-clear 3-step training arc
// comparing attribute-split decision learning against a single global penalty weight.
import { clamp, lerp, smoothstep } from "../../gl-utils.js";
import {
  createStudioRenderer,
  projectToScreen,
  drawBanner,
  drawMissionPill,
} from "../../studio-gl.js?v=28";
import {
  buildCottageMesh,
  buildCastleMesh,
  buildPineMesh,
  buildVillagerMesh,
  buildGodHandMesh,
  buildSheepMesh,
  pushSculptedIsland,
  pushEndlessOcean,
} from "../../god-diorama.js?v=28";

// ---- Tuned Gameplay Constants ([H] = heuristic / demo-tuned) ---------------------------
const PRIOR_OPINION = 0.35;      // [H] curious initial drive before lessons
const CLICK_RADIUS = 2.65;       // [H] generous click radius around giant Creature
const CREATURE_SCALE = 1.68;     // [H] 2.2x larger hero silhouette (~2.8u tall!)
const CREATURE_SPEED = 3.25;     // [H] brisk joyful trot across the sanctuary
const HAND_OMEGA = 15.5;         // [H] critically-damped God-Hand spring frequency
const HAND_ZETA = 0.88;          // [H] God-Hand damping ratio
const HITSTOP_SLAP = 0.068;      // [H] crisp punchy freeze-frame on slap impact
const SLAPS_FOR_STEP1 = 2;       // [H] 2 slaps lock in "Yours: X"
const PETS_FOR_STEP2 = 2;        // [H] 2 pets bloom the golden halo & lock in "Raiders: OK"

const SANCTUARY_POS = { x: -4.2, z: 0.2 };
const RAIDER_POS = { x: 4.2, z: 0.2 };
const PLAZA_POS = { x: 0.0, z: 0.2 };

// ---- Shared Sculpted Terrain Heightfield & Color Functions -----------------------------
function mixRgb(a, b, t) {
  const k = clamp(t, 0, 1);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

function terrainHeight(wx, wz) {
  const dx = wx;
  const dz = wz - 0.15;
  const ang = Math.atan2(dz, dx);
  const wave = 1.0
    + 0.055 * Math.sin(3 * ang + 0.45)
    + 0.036 * Math.cos(5 * ang - 0.85)
    + 0.022 * Math.sin(2 * ang + 1.15);
  const r = Math.hypot(dx / (7.85 * wave), dz / (5.35 * wave));

  // Smooth coastline: deep seabed (-0.75) -> shallow shoal -> golden beach -> meadow (0.38)
  let h = -0.78 + 1.18 * (1.0 - smoothstep(0.68, 1.08, r));
  // Subtle coastal cliff shoulder
  h += 0.10 * (1.0 - smoothstep(0.58, 0.84, r));

  // Gentle organic meadow undulation
  h += 0.07 * Math.sin(wx * 0.62 + 0.5) * Math.cos(wz * 0.78 - 0.3);

  // Rolling emerald backdrop hills & coastal headlands
  const hills = [
    { x: -2.6, z: -3.45, rx: 2.35, rz: 1.55, amp: 0.82 },
    { x:  0.3, z: -3.85, rx: 2.65, rz: 1.50, amp: 0.96 },
    { x:  3.0, z: -3.35, rx: 2.30, rz: 1.55, amp: 0.86 },
    { x: -6.1, z: -1.65, rx: 1.85, rz: 1.80, amp: 0.68 },
    { x: -5.9, z:  2.25, rx: 1.75, rz: 1.55, amp: 0.50 },
    // Darker craggy Raider Stronghold ridge on right flank
    { x:  6.0, z: -1.50, rx: 1.90, rz: 1.90, amp: 0.92 },
    { x:  5.8, z:  1.95, rx: 1.75, rz: 1.55, amp: 0.66 },
  ];
  for (const hl of hills) {
    const d2 = ((wx - hl.x) / hl.rx) ** 2 + ((wz - hl.z) / hl.rz) ** 2;
    if (d2 < 1.6) {
      h += hl.amp * Math.exp(-d2 * 2.05);
    }
  }

  // Smoothly terrace the 3 hero zones so buildings, plaza, sheep, and Creature seat flush
  const dPlaza = Math.hypot(wx - PLAZA_POS.x, wz - PLAZA_POS.z);
  const wPlaza = 1.0 - smoothstep(1.35, 2.55, dPlaza);
  h = lerp(h, 0.42, wPlaza * 0.92);

  const dSanc = Math.hypot(wx - SANCTUARY_POS.x, wz - SANCTUARY_POS.z);
  const wSanc = 1.0 - smoothstep(1.55, 2.75, dSanc);
  h = lerp(h, 0.38, wSanc * 0.90);

  const dRaid = Math.hypot(wx - RAIDER_POS.x, wz - RAIDER_POS.z);
  const wRaid = 1.0 - smoothstep(1.55, 2.75, dRaid);
  h = lerp(h, 0.42, wRaid * 0.90);

  // Smooth dirt-path corridor levelness
  if (Math.abs(wx) < 4.2) {
    const pathZ = 0.22 + 0.34 * Math.sin(wx * 0.76);
    const dPath = Math.abs(wz - pathZ);
    const wPath = (1.0 - smoothstep(0.45, 1.25, dPath)) * (1.0 - smoothstep(3.6, 4.3, Math.abs(wx)));
    h = lerp(h, 0.40, wPath * 0.65);
  }

  return h;
}

function terrainColor(wx, wz, h, slope, align) {
  // Warm golden-hour sunlit palette, gently tinted by Alignment Mirror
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

  // Underwater / sandy shoal -> golden beach -> emerald meadow
  let col;
  if (h < 0.02) {
    col = mixRgb([0.46, 0.62, 0.54], sandCol, smoothstep(-0.35, 0.02, h));
  } else {
    const meadowT = smoothstep(0.11, 0.28, h);
    const dapple = 0.5 + 0.5 * Math.sin(wx * 0.85 + 0.4) * Math.cos(wz * 0.92 - 0.6);
    const meadow = mixRgb(grassRich, grassSun, dapple * 0.65 + smoothstep(0.42, 1.15, h) * 0.35);
    col = mixRgb(sandCol, meadow, meadowT);
  }

  // Subtle rugged earth tint around the Crimson Raider Stronghold (right side)
  const raiderZone = smoothstep(1.85, 4.15, wx) * smoothstep(0.14, 0.30, h);
  col = mixRgb(col, raiderEarth, raiderZone * 0.52);

  // Warm winding dirt trails from central stone plaza left to Sanctuary & right to Raiders
  if (Math.abs(wx) < 4.35 && h > 0.20) {
    const pathZ = 0.22 + 0.34 * Math.sin(wx * 0.76);
    const dPath = Math.abs(wz - pathZ);
    const trail = (1.0 - smoothstep(0.24, 0.62, dPath)) * (1.0 - smoothstep(3.4, 4.3, Math.abs(wx)));
    col = mixRgb(col, pathCol, trail * 0.86);
  }

  // Soft sunlit rock blending on steeper hill faces (dark craggy slate on Raider side!)
  const rockMask = smoothstep(0.14, 0.34, slope);
  const rockTone = mixRgb(cliffWarm, cliffDark, smoothstep(1.2, 4.2, wx));
  col = mixRgb(col, rockTone, rockMask * 0.82);

  return col;
}

// ---- Strict Outward CCW Procedural Mesh Helpers (matching god-diorama.js layout) -------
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

function pushTorus(verts, indices, cx, cy, cz, majorR, minorR, majorSegs, minorSegs, col, rough = 0.05) {
  const pt = (u, v) => {
    const cu = Math.cos(u), su = Math.sin(u);
    const cv = Math.cos(v), sv = Math.sin(v);
    const rr = majorR + minorR * cv;
    return [cx + rr * cu, cy + minorR * sv, cz - rr * su];
  };
  for (let i = 0; i < majorSegs; i++) {
    const u0 = (i / majorSegs) * Math.PI * 2;
    const u1 = ((i + 1) / majorSegs) * Math.PI * 2;
    for (let j = 0; j < minorSegs; j++) {
      const v0 = (j / minorSegs) * Math.PI * 2;
      const v1 = ((j + 1) / minorSegs) * Math.PI * 2;
      pushQuad(verts, indices, pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), col, rough, 0);
    }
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
    // Top cap (+Y)
    buf.push(
      cx, y1, cz, 0, 1, 0, col[0], col[1], col[2], matId,
      ring1[i][0], ring1[i][1], ring1[i][2], 0, 1, 0, col[0], col[1], col[2], matId,
      ring1[j][0], ring1[j][1], ring1[j][2], 0, 1, 0, col[0], col[1], col[2], matId
    );
    // Side quad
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

// ---- Hero Creature Meshes (Giant Sculpted Spirit Bear / Guardian Fox) ------------------
function buildCreatureBodyMesh() {
  const v = [], idx = [];
  const fur = [0.88, 0.59, 0.31];
  const furRich = [0.80, 0.50, 0.25];
  const cream = [0.99, 0.94, 0.83];
  const pawDark = [0.34, 0.22, 0.17];

  // Plump rounded guardian bear-fox body
  pushEllipsoid(v, idx, 0, 0.76, -0.02, 0.50, 0.44, 0.62, 8, 12, fur, 0.68, 0);
  // Broad cozy haunches
  pushEllipsoid(v, idx, 0, 0.72, -0.26, 0.46, 0.40, 0.42, 7, 10, furRich, 0.70, 0);
  // Fluffy warm cream belly & chest ruff
  pushEllipsoid(v, idx, 0, 0.74, 0.34, 0.39, 0.36, 0.34, 7, 10, cream, 0.72, 0);
  pushEllipsoid(v, idx, 0, 1.02, 0.26, 0.34, 0.22, 0.28, 6, 10, cream, 0.72, 0);
  // Cute shoulder mantle puffs
  pushEllipsoid(v, idx, -0.26, 0.96, 0.14, 0.22, 0.20, 0.22, 5, 8, fur, 0.68, 0);
  pushEllipsoid(v, idx,  0.26, 0.96, 0.14, 0.22, 0.20, 0.22, 5, 8, fur, 0.68, 0);

  // Articulated chunky paws (part 1 & part 2 animate with studio-gl animMode = 2!)
  const legs = [
    { x:  0.27, z:  0.34, part: 1 },
    { x: -0.27, z:  0.34, part: 2 },
    { x:  0.26, z: -0.34, part: 2 },
    { x: -0.26, z: -0.34, part: 1 },
  ];
  for (const lg of legs) {
    pushFrustum(v, idx, lg.x, 0.14, lg.z, 0.14, 0.17, 0.48, 8, furRich, 0.68, lg.part);
    pushEllipsoid(v, idx, lg.x, 0.11, lg.z + 0.04, 0.16, 0.11, 0.19, 5, 8, pawDark, 0.56, lg.part);
  }
  return finalizeMesh(v, idx);
}

function buildCreatureHeadMesh() {
  const v = [], idx = [];
  const fur = [0.90, 0.62, 0.34];
  const cream = [0.99, 0.95, 0.85];
  const nose = [0.16, 0.12, 0.14];
  const eyeGlow = [1.0, 0.94, 0.56]; // rough < 0.08 -> warm friendly glowing eyes!
  const pupil = [0.10, 0.08, 0.12];

  // Big charming sculpted head centered above neck origin (0, 0, 0)
  pushEllipsoid(v, idx, 0, 0.16, 0.10, 0.42, 0.36, 0.38, 8, 12, fur, 0.64, 0);
  // Fluffy fox-bear cheek puffs
  pushEllipsoid(v, idx, -0.31, 0.06, 0.16, 0.19, 0.16, 0.19, 6, 8, cream, 0.72, 0);
  pushEllipsoid(v, idx,  0.31, 0.06, 0.16, 0.19, 0.16, 0.19, 6, 8, cream, 0.72, 0);
  // Snout + warm lower jaw
  pushEllipsoid(v, idx, 0, 0.04, 0.42, 0.21, 0.16, 0.22, 6, 10, cream, 0.68, 0);
  pushEllipsoid(v, idx, 0, -0.04, 0.39, 0.15, 0.10, 0.16, 5, 8, cream, 0.70, 0);
  // Shiny button nose
  pushEllipsoid(v, idx, 0, 0.11, 0.62, 0.095, 0.072, 0.075, 5, 8, nose, 0.22, 0);
  // Expressive glowing eyes + pupils + cute brow puffs
  for (const sx of [-1, 1]) {
    pushEllipsoid(v, idx, sx * 0.18, 0.21, 0.40, 0.088, 0.098, 0.055, 5, 8, eyeGlow, 0.04, 0);
    pushEllipsoid(v, idx, sx * 0.18, 0.21, 0.44, 0.048, 0.058, 0.032, 4, 8, pupil, 0.18, 0);
    pushEllipsoid(v, idx, sx * 0.19, 0.32, 0.36, 0.095, 0.042, 0.055, 4, 6, cream, 0.72, 0);
  }
  return finalizeMesh(v, idx);
}

function buildCreatureEarMesh(side) {
  const v = [], idx = [];
  const fur = [0.85, 0.56, 0.29];
  const inner = [0.99, 0.82, 0.72];
  const tip = [0.34, 0.20, 0.16];
  // Rooted at (0,0,0), leaning slightly outward in X for adorable guardian-fox ears
  const tilt = side * 0.08;
  pushFrustum(v, idx, tilt * 0.5, 0.0, 0.0, 0.15, 0.06, 0.34, 7, fur, 0.68, 0);
  pushFrustum(v, idx, tilt * 1.1, 0.31, 0.0, 0.07, 0.015, 0.17, 7, tip, 0.64, 0);
  pushEllipsoid(v, idx, tilt * 0.55, 0.17, 0.06, 0.085, 0.15, 0.04, 5, 6, inner, 0.74, 0);
  return finalizeMesh(v, idx);
}

function buildCreatureTailMesh() {
  const v = [], idx = [];
  const fur = [0.86, 0.56, 0.30];
  const cream = [0.99, 0.95, 0.86];
  // Plush sweeping guardian-fox tail extending toward -Z and curling gently up
  pushEllipsoid(v, idx, 0, 0.04, -0.18, 0.17, 0.17, 0.26, 6, 8, fur, 0.70, 0);
  pushEllipsoid(v, idx, 0, 0.18, -0.44, 0.23, 0.22, 0.30, 6, 10, fur, 0.70, 0);
  pushEllipsoid(v, idx, 0, 0.34, -0.68, 0.21, 0.21, 0.28, 6, 10, cream, 0.72, 0);
  pushEllipsoid(v, idx, 0, 0.46, -0.86, 0.12, 0.12, 0.16, 5, 8, cream, 0.72, 0);
  return finalizeMesh(v, idx);
}

function buildHaloMesh() {
  const v = [], idx = [];
  // Luminous golden Angelic Halo (rough 0.04 -> bright self-glow!)
  pushTorus(v, idx, 0, 0, 0, 0.44, 0.056, 22, 8, [1.0, 0.90, 0.36], 0.04);
  return finalizeMesh(v, idx);
}

function buildHornsMesh() {
  const v = [], idx = [];
  const dark = [0.24, 0.15, 0.19];
  const crimson = [1.0, 0.22, 0.24]; // rough 0.05 -> glowing crimson tips!
  for (const sx of [-1, 1]) {
    pushFrustum(v, idx, sx * 0.22, 0.0, 0.02, 0.085, 0.055, 0.20, 7, dark, 0.42, 0);
    pushFrustum(v, idx, sx * 0.30, 0.18, -0.02, 0.058, 0.032, 0.20, 7, [0.58, 0.16, 0.20], 0.32, 0);
    pushFrustum(v, idx, sx * 0.36, 0.36, -0.04, 0.036, 0.006, 0.18, 7, crimson, 0.05, 0);
  }
  return finalizeMesh(v, idx);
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
  const ember = [1.0, 0.48, 0.14]; // rough 0.04 -> fiery glow!
  pushFrustum(v, idx, 0, 0.0, 0, 0.34, 0.24, 0.22, 8, stone, 0.82);
  pushFrustum(v, idx, 0, 0.20, 0, 0.16, 0.20, 0.48, 7, iron, 0.54);
  pushFrustum(v, idx, 0, 0.64, 0, 0.20, 0.38, 0.24, 8, iron, 0.48);
  pushEllipsoid(v, idx, 0, 0.88, 0, 0.26, 0.15, 0.26, 5, 8, ember, 0.04);
  return finalizeMesh(v, idx);
}

// ---- Static Prop Placement (Anchored cleanly to sculpted terrainHeight) ----------------
const PINE_TREES = [
  // Lush Sanctuary Village framing grove (left & back-left)
  { x: -6.15, z: -1.45, s: 1.25 },
  { x: -5.45, z: -2.25, s: 1.08 },
  { x: -6.35, z:  0.65, s: 1.15 },
  { x: -5.95, z:  2.25, s: 1.04 },
  { x: -4.45, z: -2.55, s: 1.16 },
  { x: -3.20, z: -2.95, s: 1.05 },
  // Sunlit northern hill pines
  { x: -1.65, z: -3.45, s: 1.22 },
  { x:  0.15, z: -3.70, s: 1.28 },
  { x:  1.75, z: -3.35, s: 1.12 },
  // Edge accent pine
  { x: -1.95, z:  3.35, s: 0.92 },
];

const RAIDER_ROCKS = [
  { x: 5.75, z: -1.45, s: 1.18, yaw: 0.4 },
  { x: 6.15, z:  0.45, s: 1.05, yaw: 1.9 },
  { x: 5.35, z:  1.85, s: 0.94, yaw: 3.1 },
  { x: 3.55, z: -2.25, s: 0.90, yaw: 2.3 },
];

const COAST_ROCKS = [
  { x: -6.55, z: -0.25, s: 0.68, yaw: 1.1 },
  { x: -3.85, z:  3.45, s: 0.62, yaw: 2.6 },
  { x:  2.25, z:  3.35, s: 0.64, yaw: 0.7 },
];

const RAIDER_BRAZIERS = [
  { x: 2.95, z: -0.45 },
  { x: 3.10, z:  0.88 },
];

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  // Warm golden-hour sunlit sky & endless horizon-fogged ocean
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

  // Upload handcrafted diorama meshes from god-diorama.js + hero Creature meshes
  const blueCastleGpu = studio.uploadMesh(buildCastleMesh([0.20, 0.56, 0.96]));
  const blueCottageGpu = studio.uploadMesh(buildCottageMesh([0.22, 0.56, 0.96]));
  const redCastleGpu = studio.uploadMesh(buildCastleMesh([0.92, 0.24, 0.26]));
  const redCottageGpu = studio.uploadMesh(buildCottageMesh([0.86, 0.22, 0.24]));
  const pineGpu = studio.uploadMesh(buildPineMesh([0.22, 0.64, 0.34]));
  const sheepGpu = studio.uploadMesh(buildSheepMesh());
  const blueVillagerGpu = studio.uploadMesh(buildVillagerMesh([0.22, 0.58, 0.96]));
  const redVillagerGpu = studio.uploadMesh(buildVillagerMesh([0.90, 0.24, 0.28]));
  const godHandGpu = studio.uploadMesh(buildGodHandMesh([1.0, 0.84, 0.40]));
  const darkRockGpu = studio.uploadMesh(buildCraggyRockMesh(true));
  const warmRockGpu = studio.uploadMesh(buildCraggyRockMesh(false));
  const brazierGpu = studio.uploadMesh(buildBrazierMesh());

  const creatureBodyGpu = studio.uploadMesh(buildCreatureBodyMesh());
  const creatureHeadGpu = studio.uploadMesh(buildCreatureHeadMesh());
  const creatureEarLGpu = studio.uploadMesh(buildCreatureEarMesh(-1));
  const creatureEarRGpu = studio.uploadMesh(buildCreatureEarMesh(1));
  const creatureTailGpu = studio.uploadMesh(buildCreatureTailMesh());
  const haloGpu = studio.uploadMesh(buildHaloMesh());
  const hornsGpu = studio.uploadMesh(buildHornsMesh());

  // Intimate cinematic hero framing beside the left info card
  const defaultCam = {
    yaw: 0.08,
    pitch: 0.58,
    dist: 17.4,
    targetX: -2.7,
    targetY: 0.65,
    targetZ: 0.5,
    fovDeg: 40,
  };

  // ---- Simulation & 3-Step Progression State -------------------------------------------
  let time = 0;
  let userInteracted = false;
  let hitstopTimer = 0;
  let shakeTimer = 0;
  let shakeMag = 0;

  let questStep = 1;           // 1 = Slap away from Sanctuary, 2 = Pet at Raiders, 3 = Break brain [T] & Sandbox
  let step1Slaps = 0;
  let step2Pets = 0;
  let stepAdvanceTimer = 0;
  let pendingNextStep = 0;
  let brokenBrainSeen = false;
  let questDone = false;

  let treeMode = true;         // [T] Smart Tree AI (owner split) vs Single Global Penalty
  let toolMode = "pet";        // Sandbox click mode: "pet" | "slap"
  let alignment = 0.0;         // [-1, +1] -> Halo (> +0.2), Horns (< -0.25), coat & world tint
  let visualAlign = 0.0;
  let globalWeight = 0.35;     // Single scalar penalty used when !treeMode
  let episodes = [];           // [{ owner: "friendly"|"enemy", score: number }]
  let friendlyAttacks = 0;
  let enemyRaids = 0;
  let idle = false;            // True when global penalty paralyzes the Creature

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

  // Last frame camera basis for exact 3D ray-to-Creature click picking
  let lastCamPos = [0, 10, 14];

  // Hero Creature Runtime State
  const creature = {
    x: -0.6,
    y: terrainHeight(-0.6, 0.25),
    z: 0.25,
    yaw: -1.45,
    walkPhase: 0,
    speedNorm: 0,
    state: "MOVE_SANCTUARY", // MOVE_SANCTUARY | TEASE_SHEEP | MOVE_RAIDER | RAID_GATE | PLAZA_REST | IDLE_CURLED
    stateTimer: 0,
    recoilTimer: 0,
    recoilDir: 1,
    happyTimer: 0,
    earMood: 0.15,        // +1 perked high, -1 drooped sad
    tailWag: 0,
    lastTarget: "friendly",
    raidCooldown: 0,
  };

  // Floating Golden God-Hand (spring-damped + juicy Slap / Pet choreography)
  const hand = {
    x: -1.5, y: 3.1, z: 1.5,
    vx: 0, vy: 0, vz: 0,
    tx: -1.5, ty: 2.9, tz: 1.4,
    ptrX: -1.5, ptrZ: 1.4,
    yaw: -2.45,
    pitch: 0.18,
    pointerActive: false,
    pointerIdle: 0,
    hoverCreature: false,
    slapTimer: 0,
    slapDir: 1,
    slapImpactDone: false,
    petTimer: 0,
    petSparkAcc: 0,
  };

  // Living Sanctuary Sheep (4 fluffy grazers!) & Villagers
  const sheep = [
    { homeX: -2.95, homeZ:  0.15, x: -2.95, z:  0.15, yaw: 0.6, phase: 0.2, hop: 0, scatter: 0 },
    { homeX: -3.55, homeZ: -0.95, x: -3.55, z: -0.95, yaw: 2.1, phase: 1.5, hop: 0, scatter: 0 },
    { homeX: -2.65, homeZ:  1.45, x: -2.65, z:  1.45, yaw: 4.0, phase: 2.8, hop: 0, scatter: 0 },
    { homeX: -4.25, homeZ:  1.85, x: -4.25, z:  1.85, yaw: 1.2, phase: 4.1, hop: 0, scatter: 0 },
  ];

  const villagers = [
    { team: "friendly", homeX: -3.85, homeZ: 0.45, rad: 0.72, angle: 0.4, speed: 0.55, phase: 0.5, x: -3.85, z: 0.45, yaw: 0, cheer: 0 },
    { team: "friendly", homeX: -4.85, homeZ: 0.85, rad: 0.62, angle: 2.7, speed: 0.48, phase: 2.1, x: -4.85, z: 0.85, yaw: 0, cheer: 0 },
    { team: "enemy",    homeX:  3.65, homeZ: 0.15, rad: 0.68, angle: 1.2, speed: 0.62, phase: 1.0, x:  3.65, z: 0.15, yaw: 0, cheer: 0 },
    { team: "enemy",    homeX:  4.25, homeZ: 1.15, rad: 0.58, angle: 3.9, speed: 0.54, phase: 3.4, x:  4.25, z: 1.15, yaw: 0, cheer: 0 },
  ];

  // 3D FX (particles, expanding rings) & 2D Floating Icons (hearts / comic stars)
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

    // 1. Endless horizon-fogged ocean (zero polka dots!)
    pushEndlessOcean(buf, -0.05, 95, oceanCol);

    // 2. Smooth sculpted organic sanctuary island
    pushSculptedIsland(buf, {
      cx: 0.0,
      cz: 0.15,
      sizeX: 19.6,
      sizeZ: 14.8,
      nx: 46,
      nz: 36,
      sampleHeight: terrainHeight,
      sampleColor: (wx, wz, h, slope) => terrainColor(wx, wz, h, slope, a),
      matId: 4,
    });

    // 3. Handcrafted Central Stone Temple Plaza + Glowing Alignment Medallion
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

    pushPrismWorld(buf, PLAZA_POS.x, PLAZA_POS.z, py - 0.08, py + 0.05, 1.98, 1.84, 12, stoneRim, 1);
    pushPrismWorld(buf, PLAZA_POS.x, PLAZA_POS.z, py + 0.02, py + 0.08, 1.66, 1.58, 12, stoneTop, 0);
    pushPrismWorld(buf, PLAZA_POS.x, PLAZA_POS.z, py + 0.06, py + 0.105, 0.72, 0.66, 10, runeCol, 2);

    // 4 cute carved stone temple lanterns framing the central plaza
    for (let i = 0; i < 4; i++) {
      const ang = Math.PI * 0.25 + i * Math.PI * 0.5;
      const lx = PLAZA_POS.x + Math.cos(ang) * 1.72;
      const lz = PLAZA_POS.z + Math.sin(ang) * 1.62;
      const ly = terrainHeight(lx, lz);
      pushPrismWorld(buf, lx, lz, ly - 0.04, ly + 0.34, 0.16, 0.13, 6, stoneRim, 1);
      pushPrismWorld(buf, lx, lz, ly + 0.34, ly + 0.46, 0.11, 0.08, 6, runeCol, 2);
    }

    // Subtle stone stepping slabs along the left & right dirt trails
    for (const sx of [-2.45, -1.95, 1.95, 2.45]) {
      const sz = 0.22 + 0.34 * Math.sin(sx * 0.76);
      const sy = terrainHeight(sx, sz);
      pushPrismWorld(buf, sx, sz, sy - 0.02, sy + 0.035, 0.24, 0.21, 6, stoneTop, 0);
    }

    studio.setWorldData(buf);
    lastBuiltAlign = a;
  }

  function updateAtmosphere(a) {
    // Keep neutral & angelic bright golden-hour sunlit; gently dusk-tint only when strongly dark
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

  // ---- Opinion Evaluation (Smart Tree Split on Owner vs Single Global Penalty) ---------
  function getOwnerOpinion(owner) {
    if (!treeMode) return globalWeight;
    const sub = episodes.filter((e) => e.owner === owner);
    if (!sub.length) return PRIOR_OPINION;
    let sum = 0;
    for (const e of sub) sum += e.score;
    return sum / sub.length;
  }

  function hasLearned(owner) {
    return episodes.some((e) => e.owner === owner);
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

  function triggerSlap() {
    if (time - lastActionAt < 0.11) return;
    lastActionAt = time;
    userInteracted = true;

    const owner = questStep === 1
      ? "friendly"
      : (creature.state === "MOVE_RAIDER" || creature.state === "RAID_GATE" ? "enemy" : creature.lastTarget || "friendly");

    // Juicy God-Hand side-swipe setup
    hand.slapTimer = 0.44;
    hand.slapDir = creature.x >= 0 ? -1 : 1;
    hand.slapImpactDone = false;
    hand.petTimer = 0;
    hand.tx = creature.x + hand.slapDir * 1.15;
    hand.tz = creature.z + 0.35;
    hand.ty = creature.y + 2.15;

    // Immediate recoil, ear droop & hitstop feel
    creature.recoilTimer = 0.62;
    creature.recoilDir = hand.slapDir;
    creature.happyTimer = 0;
    hitstopTimer = HITSTOP_SLAP;
    shakeTimer = 0.22;
    shakeMag = 0.22;

    // Alignment shifts slightly darker on slap
    alignment = clamp(alignment - 0.22, -1, 1);
    audio?.hammerImpact?.(true, false);
    audio?.playerHurt?.();

    spawnRing(creature.x, creature.z, [1.0, 0.30, 0.26, 0.92], 3.0, 0.52);
    spawnParticles(creature.x, creature.y + 1.85, creature.z, [1.0, 0.82, 0.28, 0.96], 14, 3.6, 2.8, 0.22);
    spawnParticles(creature.x, creature.y + 1.75, creature.z, [1.0, 0.28, 0.26, 0.92], 10, 3.0, 2.2, 0.18);
    spawnPopup(creature.x, creature.y + 2.85, creature.z, "★ SLAP!", "#fb7185");

    if (treeMode) {
      episodes.push({ owner, score: -0.95 });
      if (questStep === 1) {
        step1Slaps++;
        if (step1Slaps >= SLAPS_FOR_STEP1 && pendingNextStep === 0) {
          audio?.goalWin?.();
          // Sheep & Sanctuary villagers cheer!
          for (const v of villagers) if (v.team === "friendly") v.cheer = 1.6;
          spawnParticles(creature.x, creature.y + 2.2, creature.z, [0.38, 0.82, 1.0, 0.95], 16, 3.2, 3.4, 0.22);
          setBanner(
            "Learned: Leave YOUR village alone! Next: Raid the Raiders →",
            "Zapamiętano: Zostaw TWOJĄ wioskę! Dalej: Najazd na wroga →",
            "#38bdf8",
            2.6
          );
          pendingNextStep = 2;
          stepAdvanceTimer = 0.85;
          creature.state = "PLAZA_REST";
          creature.stateTimer = 0.85;
        }
      } else if (questStep === 2) {
        setBanner(
          "Careful! Praise it with PET for raiding the Raider camp!",
          "Uwaga! Pochwal je GŁASKIEM za atak na obóz wroga!",
          "#fbbf24",
          2.2
        );
      } else if (owner === "friendly") {
        // In Sandbox, slapping near Sanctuary sends it back to plaza / Raider camp
        creature.state = "PLAZA_REST";
        creature.stateTimer = 0.9;
      }
    } else {
      // SINGLE GLOBAL WEIGHT MODE: One slap collapses ALL attacking!
      episodes.push({ owner, score: -0.95 });
      globalWeight = clamp(globalWeight - 0.85, -1.0, 1.0);
      if (globalWeight <= 0) {
        idle = true;
        brokenBrainSeen = true;
        creature.state = "IDLE_CURLED";
        creature.stateTimer = 0;
        audio?.inputIgnored?.();
        spawnPopup(creature.x, creature.y + 3.25, creature.z, "✗ SCARED!", "#f87171");
        setBanner(
          "BRAIN BROKEN! One global penalty made it refuse to raid even the Raiders!",
          "MÓZG ZEPSUTY! Jedna kara sprawiła, że boi się nawet najeżdżać wrogów!",
          "#f87171",
          3.2
        );
      }
    }

    requestHudRefresh?.();
  }

  function triggerPet() {
    if (time - lastActionAt < 0.11) return;
    lastActionAt = time;
    userInteracted = true;

    const owner = questStep === 2
      ? "enemy"
      : (creature.state === "TEASE_SHEEP" || creature.state === "MOVE_SANCTUARY" ? "friendly" : "enemy");

    // Gentle rhythmic head-patting arc
    hand.petTimer = 0.82;
    hand.petSparkAcc = 0;
    hand.slapTimer = 0;
    hand.tx = creature.x;
    hand.tz = creature.z + 0.15;
    hand.ty = creature.y + 2.85;

    creature.happyTimer = 1.05;
    creature.recoilTimer = 0;

    // Alignment glows warmer & angelic -> blooms the Golden Halo above +0.2!
    alignment = clamp(alignment + 0.28, -1, 1);
    audio?.coinPickup?.();

    spawnRing(creature.x, creature.z, [0.36, 0.96, 0.62, 0.88], 2.9, 0.58);
    spawnParticles(creature.x, creature.y + 2.25, creature.z, [1.0, 0.90, 0.36, 0.96], 16, 2.4, 3.4, 0.20);
    spawnPopup(creature.x, creature.y + 2.95, creature.z, "♥ PET!", "#4ade80");

    if (treeMode) {
      episodes.push({ owner, score: 0.92 });
      if (questStep === 2) {
        step2Pets++;
        if (step2Pets >= PETS_FOR_STEP2 && pendingNextStep === 0) {
          // Ensure Halo shines proudly at the end of Step 2!
          alignment = Math.max(alignment, 0.48);
          audio?.goalWin?.();
          spawnParticles(creature.x, creature.y + 2.55, creature.z, [1.0, 0.92, 0.42, 0.98], 22, 3.2, 4.0, 0.24);
          setBanner(
            "Smart Creature trained! Now flip [T] to break its brain!",
            "Bestia wytrenowana! Teraz przełącz [T], aby zepsuć jej mózg!",
            "#4ade80",
            2.9
          );
          pendingNextStep = 3;
          stepAdvanceTimer = 0.95;
        }
      }
    } else {
      episodes.push({ owner, score: 0.92 });
      globalWeight = clamp(globalWeight + 0.45, -1.0, 1.0);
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
      { owner: "friendly", score: -0.95 },
      { owner: "friendly", score: -0.95 },
      { owner: "enemy", score: 0.92 },
      { owner: "enemy", score: 0.92 },
    ];
    alignment = 0.45;
    globalWeight = 0.35;
    creature.state = "MOVE_RAIDER";
    creature.stateTimer = 0;
    setBanner(
      "Sandbox ready! Press [T] to break its brain with 1 global rule!",
      "Piaskownica gotowa! Wciśnij [T], by zepsuć mózg jedną wagą!",
      "#fbbf24",
      2.6
    );
    requestHudRefresh?.();
  }

  function toggleTreeMode() {
    userInteracted = true;
    if (questStep < 3) {
      // Pressing [T] early jumps cleanly into Step 3 so [T] always demonstrates the contrast immediately!
      questStep = 3;
      step1Slaps = SLAPS_FOR_STEP1;
      step2Pets = PETS_FOR_STEP2;
      pendingNextStep = 0;
      stepAdvanceTimer = 0;
      if (!hasLearned("friendly")) episodes.push({ owner: "friendly", score: -0.95 });
      if (!hasLearned("enemy")) episodes.push({ owner: "enemy", score: 0.92 });
    }

    treeMode = !treeMode;
    audio?.ruleSwitch?.(treeMode);

    if (!treeMode) {
      toolMode = "slap";
      // Seed globalWeight just above 0 so ONE slap dramatically breaks all raiding right in front of the player!
      globalWeight = 0.35;
      idle = false;
      creature.state = "MOVE_RAIDER";
      creature.stateTimer = 0;
      setBanner(
        "TREE AI OFF (1 Global Rule): Now slap it ONCE — watch it stop raiding everything!",
        "DRZEWO AI WYŁ (1 waga): Daj mu 1 KLAPSA — przestanie atakować nawet wrogów!",
        "#f87171",
        3.0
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
      creature.state = "MOVE_RAIDER";
      creature.stateTimer = 0;
      spawnRing(creature.x, creature.z, [0.36, 0.96, 0.62, 0.90], 3.1, 0.60);
      spawnParticles(creature.x, creature.y + 2.2, creature.z, [1.0, 0.90, 0.38, 0.96], 18, 2.8, 3.5, 0.22);
      setBanner(
        "TREE AI ON: Selective memory restored! Leaves your village safe & raids Raiders!",
        "DRZEWO AI WŁ: Pamięć wróciła! Chroni twoją wioskę i najeżdża wrogów!",
        "#4ade80",
        2.8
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
    globalWeight = 0.35;
    episodes = [];
    friendlyAttacks = 0;
    enemyRaids = 0;
    idle = false;
    bannerTimer = 0;
    lastActionAt = -1;

    creature.x = -0.7;
    creature.z = 0.25;
    creature.y = terrainHeight(creature.x, creature.z);
    creature.yaw = -1.45;
    creature.walkPhase = 0;
    creature.speedNorm = 0;
    creature.state = "MOVE_SANCTUARY";
    creature.stateTimer = 0;
    creature.recoilTimer = 0;
    creature.happyTimer = 0;
    creature.earMood = 0.25;
    creature.lastTarget = "friendly";
    creature.raidCooldown = 0;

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

  // ---- Creature Steering Helper --------------------------------------------------------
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

    // Hitstop freeze for juicy tactile Slap feel (still lets rings/particles tick slightly)
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      return;
    }

    // Delayed step transition beat after celebratory chime
    if (stepAdvanceTimer > 0) {
      stepAdvanceTimer -= dt;
      if (stepAdvanceTimer <= 0 && pendingNextStep > 0) {
        questStep = pendingNextStep;
        pendingNextStep = 0;
        if (questStep === 2) {
          creature.state = "MOVE_RAIDER";
          creature.stateTimer = 0;
          creature.lastTarget = "enemy";
        } else if (questStep === 3) {
          creature.state = "PLAZA_REST";
          creature.stateTimer = 1.0;
          toolMode = "pet";
        }
        requestHudRefresh?.();
      }
    }

    // Smooth visual alignment & rebuild sculpted island palette when alignment shifts meaningfully
    visualAlign = lerp(visualAlign, alignment, Math.min(1, dt * 3.2));
    updateAtmosphere(visualAlign);
    if (Math.abs(visualAlign - lastBuiltAlign) > 0.055) {
      rebuildWorld(visualAlign);
    }

    // Creature timers & mood
    if (creature.recoilTimer > 0) creature.recoilTimer = Math.max(0, creature.recoilTimer - dt);
    if (creature.happyTimer > 0) creature.happyTimer = Math.max(0, creature.happyTimer - dt);

    const targetEarMood = creature.recoilTimer > 0
      ? -1.0
      : creature.state === "IDLE_CURLED"
        ? -0.95
        : creature.happyTimer > 0
          ? 1.0
          : (alignment > 0.2 ? 0.55 : 0.2);
    creature.earMood = lerp(creature.earMood, targetEarMood, Math.min(1, dt * 7.5));
    const wagRate = creature.happyTimer > 0 ? 15.0 : creature.state === "IDLE_CURLED" ? 0.6 : 4.2;
    creature.tailWag += dt * wagRate;

    // Creature AI State Machine
    if (creature.state === "IDLE_CURLED") {
      // Trots sadly back to central stone plaza and curls up with drooping ears
      const atPlaza = steerCreatureToward(PLAZA_POS.x, PLAZA_POS.z + 0.15, dt, 0.72);
      if (atPlaza) {
        faceCreatureToward(0.0, 4.0, dt);
        creature.speedNorm = lerp(creature.speedNorm, 0, Math.min(1, dt * 8));
      }
    } else if (questStep === 1 && pendingNextStep === 0) {
      // Step 1: Creature trots to YOUR Blue Sanctuary Village and playfully teases the sheep!
      const teaseX = -2.75;
      const teaseZ = 0.45;
      if (creature.state !== "TEASE_SHEEP") {
        if (steerCreatureToward(teaseX, teaseZ, dt, 1.05)) {
          creature.state = "TEASE_SHEEP";
          creature.stateTimer = 0;
          creature.lastTarget = "friendly";
          friendlyAttacks++;
        }
      } else {
        creature.stateTimer += dt;
        // Playful chasing circle around the sheep near your village
        const orbitX = -3.05 + Math.cos(time * 1.35) * 0.52;
        const orbitZ = 0.48 + Math.sin(time * 1.35) * 0.48;
        steerCreatureToward(orbitX, orbitZ, dt, 0.55);
        if (creature.stateTimer > 2.4) {
          creature.stateTimer = 0;
          friendlyAttacks++;
          spawnRing(SANCTUARY_POS.x + 1.0, SANCTUARY_POS.z + 0.3, [0.98, 0.46, 0.34, 0.72], 2.0, 0.45);
          for (const sh of sheep) sh.scatter = 0.9;
        }
      }
    } else if (questStep === 2 && pendingNextStep === 0) {
      // Step 2: Creature marches to Crimson Raider Stronghold and smashes their gate!
      const raidX = 2.75;
      const raidZ = 0.35;
      if (creature.state !== "RAID_GATE") {
        if (steerCreatureToward(raidX, raidZ, dt, 1.15)) {
          creature.state = "RAID_GATE";
          creature.stateTimer = 0.2;
          creature.lastTarget = "enemy";
          enemyRaids++;
          audio?.hitEnemy?.(true);
          spawnRing(RAIDER_POS.x - 0.6, RAIDER_POS.z + 0.2, [1.0, 0.52, 0.22, 0.85], 2.5, 0.52);
          spawnParticles(RAIDER_POS.x - 0.8, 1.1, RAIDER_POS.z + 0.2, [1.0, 0.60, 0.20, 0.95], 12, 3.2, 3.0, 0.20);
        }
      } else {
        creature.stateTimer += dt;
        faceCreatureToward(RAIDER_POS.x, RAIDER_POS.z, dt);
        creature.speedNorm = lerp(creature.speedNorm, 0.25, Math.min(1, dt * 6));
        if (creature.stateTimer > 2.3) {
          creature.stateTimer = 0;
          enemyRaids++;
          spawnRing(RAIDER_POS.x - 0.6, RAIDER_POS.z + 0.2, [1.0, 0.54, 0.20, 0.82], 2.3, 0.48);
          spawnParticles(RAIDER_POS.x - 0.8, 1.1, RAIDER_POS.z + 0.2, [1.0, 0.66, 0.22, 0.92], 10, 2.8, 2.6, 0.18);
          for (const vl of villagers) if (vl.team === "enemy") vl.cheer = 0.85;
        }
      }
    } else {
      // Step 3 / Sandbox: Genuine opinion-driven autonomous behavior!
      const fOp = getOwnerOpinion("friendly");
      const eOp = getOwnerOpinion("enemy");

      if (creature.state === "PLAZA_REST") {
        creature.stateTimer -= dt;
        const atP = steerCreatureToward(PLAZA_POS.x, PLAZA_POS.z + 0.12, dt, 0.95);
        if (atP) faceCreatureToward(0.0, 4.5, dt);
        if (creature.stateTimer <= 0 && pendingNextStep === 0) {
          if (eOp > 0.05) {
            creature.state = "MOVE_RAIDER";
            creature.lastTarget = "enemy";
          } else if (fOp > 0.05) {
            creature.state = "MOVE_SANCTUARY";
            creature.lastTarget = "friendly";
          } else {
            idle = true;
            creature.state = "IDLE_CURLED";
          }
        }
      } else if (creature.state === "MOVE_RAIDER") {
        if (eOp <= 0.0) {
          creature.state = fOp > 0.05 ? "MOVE_SANCTUARY" : "IDLE_CURLED";
          if (creature.state === "IDLE_CURLED") idle = true;
        } else if (steerCreatureToward(2.75, 0.35, dt, 1.05)) {
          creature.state = "RAID_GATE";
          creature.stateTimer = 2.4;
          creature.lastTarget = "enemy";
          enemyRaids++;
          if (userInteracted) audio?.hitEnemy?.(false);
          spawnRing(RAIDER_POS.x - 0.6, RAIDER_POS.z + 0.2, [1.0, 0.52, 0.22, 0.82], 2.4, 0.50);
          spawnParticles(RAIDER_POS.x - 0.8, 1.15, RAIDER_POS.z + 0.2, [1.0, 0.62, 0.20, 0.94], 12, 3.0, 2.8, 0.19);
        }
      } else if (creature.state === "RAID_GATE") {
        creature.stateTimer -= dt;
        faceCreatureToward(RAIDER_POS.x, RAIDER_POS.z, dt);
        creature.speedNorm = lerp(creature.speedNorm, 0.2, Math.min(1, dt * 6));
        if (creature.stateTimer <= 0) {
          creature.state = "PLAZA_REST";
          creature.stateTimer = 1.65;
        }
      } else if (creature.state === "MOVE_SANCTUARY") {
        if (fOp <= 0.0) {
          creature.state = eOp > 0.05 ? "MOVE_RAIDER" : "IDLE_CURLED";
        } else if (steerCreatureToward(-2.75, 0.45, dt, 1.0)) {
          creature.state = "TEASE_SHEEP";
          creature.stateTimer = 2.2;
          creature.lastTarget = "friendly";
          friendlyAttacks++;
          for (const sh of sheep) sh.scatter = 0.85;
        }
      } else if (creature.state === "TEASE_SHEEP") {
        creature.stateTimer -= dt;
        faceCreatureToward(SANCTUARY_POS.x, SANCTUARY_POS.z, dt);
        if (creature.stateTimer <= 0) {
          creature.state = "PLAZA_REST";
          creature.stateTimer = 1.5;
        }
      }
    }

    // Ground the Creature smoothly on sculpted terrain + playful bounce / happy hop!
    const baseY = terrainHeight(creature.x, creature.z);
    let bounceY = 0;
    if (creature.happyTimer > 0) {
      bounceY = Math.abs(Math.sin(creature.happyTimer * Math.PI * 3.0)) * 0.42;
    } else if (creature.state === "TEASE_SHEEP" || creature.state === "RAID_GATE") {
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
      if (distC < 1.85 && (creature.state === "TEASE_SHEEP" || sh.scatter > 0)) {
        // Playfully scamper away from the giant Creature!
        const nx = (sh.x - creature.x) / Math.max(0.2, distC);
        const nz = (sh.z - creature.z) / Math.max(0.2, distC);
        sh.x = clamp(sh.x + nx * dt * 1.45, -5.2, -1.6);
        sh.z = clamp(sh.z + nz * dt * 1.45, -1.6, 2.4);
        sh.yaw = Math.atan2(nx, nz);
        sh.hop = Math.abs(Math.sin(time * 11.0 + sh.phase)) * 0.22;
      } else {
        // Gentle grazing wander near home pasture
        const tx = sh.homeX + Math.sin(sh.phase * 0.55) * 0.45;
        const tz = sh.homeZ + Math.cos(sh.phase * 0.42) * 0.38;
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
        // Wind-up wide
        const k = u / 0.22;
        hand.tx = creature.x + hand.slapDir * lerp(0.8, 1.55, k);
        hand.ty = creature.y + 2.15;
        hand.tz = creature.z + 0.55;
        hand.yaw = -2.45 + hand.slapDir * 0.65 * k;
        hand.pitch = -0.35 * k;
      } else if (u < 0.55) {
        // Rapid dramatic side-swipe across the Creature!
        const k = (u - 0.22) / 0.33;
        hand.tx = creature.x + hand.slapDir * lerp(1.55, -1.25, k);
        hand.ty = creature.y + 1.85;
        hand.tz = creature.z + 0.25;
        hand.yaw = -2.45 + hand.slapDir * lerp(0.65, -0.95, k);
        hand.pitch = lerp(-0.35, 0.38, k);
      } else {
        // Smooth follow-through lift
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
      // Hover near pointer (snapping softly toward the Creature when hovering close, or invitingly nearby!)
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
          // Gentle magnetic attraction toward Creature's head!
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

    // Critically damped spring integration for silky weighty God-Hand motion
    const ax = HAND_OMEGA * HAND_OMEGA * (hand.tx - hand.x) - 2 * HAND_ZETA * HAND_OMEGA * hand.vx;
    const ay = HAND_OMEGA * HAND_OMEGA * (hand.ty - hand.y) - 2 * HAND_ZETA * HAND_OMEGA * hand.vy;
    const az = HAND_OMEGA * HAND_OMEGA * (hand.tz - hand.z) - 2 * HAND_ZETA * HAND_OMEGA * hand.vz;
    hand.vx += ax * dt;
    hand.vy += ay * dt;
    hand.vz += az * dt;
    hand.x += hand.vx * dt;
    hand.y += hand.vy * dt;
    hand.z += hand.vz * dt;

    // Ambient fiery ember sparks rising from the Raider Stronghold braziers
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

    // Update 3D rings, particles & 2D popups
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
      if (idle || globalWeight <= 0) {
        lineText = isPl ? "WSZYSTKO: ✗ (Boi się!)" : "ALL ACTIONS: ✗ (Scared!)";
        borderCol = "#f87171";
        textCol = "#fecaca";
      } else {
        lineText = isPl ? "JEDNA WAGA: ✓ (Brak podziału)" : "ONE RULE: ✓ (No split)";
        borderCol = "#fb923c";
        textCol = "#fed7aa";
      }
    } else {
      const fKnown = hasLearned("friendly");
      const eKnown = hasLearned("enemy");
      const fSym = !fKnown ? "?" : (getOwnerOpinion("friendly") < 0 ? "✗" : "✓");
      const eSym = !eKnown ? "?" : (getOwnerOpinion("enemy") >= 0 ? "✓" : "✗");
      lineText = isPl
        ? `🏠 Twoja: ${fSym}   ⚔️ Wrogowie: ${eSym}`
        : `🏠 Yours: ${fSym}   ⚔️ Raiders: ${eSym}`;
      if (fKnown && eKnown && getOwnerOpinion("friendly") < 0 && getOwnerOpinion("enemy") >= 0) {
        borderCol = "#4ade80";
        textCol = "#dcfce7";
      } else if (fKnown && getOwnerOpinion("friendly") < 0) {
        borderCol = "#38bdf8";
        textCol = "#e0f2fe";
      }
    }

    ctx.font = "800 11.5px system-ui, -apple-system, sans-serif";
    const tw = ctx.measureText(lineText).width;
    const pw = Math.min(cssW - 24, tw + 22);
    const ph = 28;
    const px = clamp(x - pw * 0.5, 12, cssW - pw - 12);
    const py = clamp(y - ph - 12, 74, cssH - ph - 28);

    // Subtle thought-cloud tail dots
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

    // 1. Top-center Mission Pill (only top HUD element!)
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
        drawMissionPill(ctx, {
          step: 3,
          total: 3,
          title: isPl ? "Daj mu 1 klapsa — zepsujesz WSZYSTKO!" : "Now slap it once — break ALL rules!",
          sub: isPl
            ? "Jedna globalna waga nie rozróżnia swojej wioski od wroga"
            : "One global penalty can't tell your village from Raiders",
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
            ? "Przestało najeżdżać nawet wrogów — włącz Drzewo AI [T]"
            : "Too scared to raid even enemies — restore Smart Tree [T]",
          accent: "#f87171",
          done: false,
          cssW,
        });
      } else if (questDone) {
        drawMissionPill(ctx, {
          step: 3,
          total: 3,
          title: isPl ? "Wytrenowane! Mądre Drzewo AI działa" : "Master Trainer! Smart Tree AI restored",
          sub: isPl
            ? "Głaszcz, dawaj klapsy lub przełączaj [T] w piaskownicy"
            : "Pet, slap, or flip [T] anytime in Sandbox",
          accent: "#4ade80",
          done: true,
          cssW,
        });
      } else {
        drawMissionPill(ctx, {
          step: 3,
          total: 3,
          title: isPl ? "Teraz zepsuj mu mózg przyciskiem [T]!" : "Now break its brain with [T]!",
          sub: isPl
            ? "Wyłącz Drzewo AI [T], aby zobaczyć jedną globalną wagę"
            : "Flip Tree AI OFF [T] vs Single Global Penalty",
          accent: "#fbbf24",
          done: false,
          cssW,
        });
      }
    }

    if (viewProj && !noHud) {
      // 2. ONE tiny clean floating Creature Thought Chip right above its head
      const headPt = projectToScreen(viewProj, creature.x, creature.y + 3.25, creature.z, cssW, cssH);
      if (headPt) {
        drawThoughtChip(ctx, headPt.x, headPt.y, cssW, cssH, isPl);
      }

      // 3. Clean inviting Click Prompt right on the Creature when an action is guided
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

      // 4. Brief floating ♥ / ★ popups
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

  // ---- Exact 3D Ray-to-Creature Click Hit Test (generous 2.65u radius!) ----------------
  function isClickNearCreature(world) {
    if (!world) return false;
    // Direct XZ distance on ground plane
    if (Math.hypot(world[0] - creature.x, world[2] - creature.z) <= CLICK_RADIUS) return true;
    // Also intersect the camera-to-ground ray at Creature torso height (y = creature.y + 1.35)
    // so clicking the giant Creature's tall head or shoulders hits 100% of the time!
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

  // ---- Local-to-World Offset Helper for Articulated Hero Creature Parts ----------------
  function creatureLocal(lx, ly, lz, yaw, scale) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    return {
      x: creature.x + (lx * cy + lz * sy) * scale,
      y: creature.y + ly * scale,
      z: creature.z + (-lx * sy + lz * cy) * scale,
    };
  }

  // Boot initial island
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
    // Step 3 / Sandbox: ONLY 4 clean buttons!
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
      { id: "reset-run", label: "Reset", pressed: false },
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
        toolMode = "pet";
        triggerPet();
      } else if (id === "slap") {
        toolMode = "slap";
        triggerSlap();
      } else if (id === "skip") {
        skipToSandbox();
      } else if (id === "reset-run") {
        audio?.ruleSwitch?.(true);
        reset();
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
          // Step 3 / Sandbox: respects active Pet/Slap toggle (and Shift always slaps!)
          if (shiftKey || toolMode === "slap") triggerSlap();
          else triggerPet();
        }
        return;
      }

      // Clicking elsewhere on the island gives a pleasant golden ripple (and beckons Creature in Sandbox!)
      spawnRing(world[0], world[2], [1.0, 0.86, 0.42, 0.72], 1.5, 0.42);
      if (questStep === 3 && !idle) {
        if (Math.hypot(world[0] - RAIDER_POS.x, world[2] - RAIDER_POS.z) < 2.6 && getOwnerOpinion("enemy") > 0) {
          creature.state = "MOVE_RAIDER";
          audio?.ruleSwitch?.(true);
        } else if (Math.hypot(world[0] - SANCTUARY_POS.x, world[2] - SANCTUARY_POS.z) < 2.6) {
          if (getOwnerOpinion("friendly") < 0) {
            // Politely refuses to harm your Sanctuary!
            creature.recoilTimer = 0.25;
            spawnPopup(creature.x, creature.y + 3.0, creature.z, "🏠 ✗", "#38bdf8");
            audio?.ruleSwitch?.(true);
          } else {
            creature.state = "MOVE_SANCTUARY";
          }
        }
      }
    },
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      // Coat tint smoothly morphs: warm cream-gold (Angel) <-> slate-charcoal with warm glow (Mischievous)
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

      // 1. GIANT HERO CREATURE (Articulated Body + Head + Expressive Ears + Wagging Tail + Halo/Horns!)
      const headShake = creature.recoilTimer > 0
        ? Math.sin(creature.recoilTimer * 44.0) * 0.46 * (creature.recoilTimer / 0.62)
        : 0;
      const headNod = creature.happyTimer > 0
        ? Math.sin(creature.happyTimer * 18.0) * 0.22
        : isCurled ? 0.42 : 0.0;
      const bodyScale = isCurled ? sc * 0.92 : sc;

      // Body + walking paws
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

      // Head
      const headPos = creatureLocal(0, isCurled ? 0.86 : 1.12, 0.46, creature.yaw, bodyScale);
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
        pivot: [0, 0.06, 0],
        tint: coatTint,
      });

      // Expressive Left & Right Ears (perk upright when praised, droop backward when slapped/scared!)
      const earPitch = lerp(-1.12, 0.08, clamp((creature.earMood + 1) * 0.5, 0, 1))
        + (creature.happyTimer > 0 ? Math.sin(time * 22.0) * 0.14 : 0);
      for (const [side, earGpu] of [[-1, creatureEarLGpu], [1, creatureEarRGpu]]) {
        const cy = Math.cos(headYaw), sy = Math.sin(headYaw);
        const ex = side * 0.26, ey = 0.42, ez = 0.04;
        meshes.push({
          gpu: earGpu,
          x: headPos.x + (ex * cy + ez * sy) * bodyScale,
          y: headPos.y + ey * bodyScale,
          z: headPos.z + (-ex * sy + ez * cy) * bodyScale,
          yaw: headYaw,
          animA: earPitch,
          scale: bodyScale,
          animMode: 5,
          pivot: [0, 0, 0],
          tint: coatTint,
        });
      }

      // Fluffy Wagging Tail
      const tailPos = creatureLocal(0, isCurled ? 0.56 : 0.72, -0.52, creature.yaw, bodyScale);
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

      // Dynamic Angelic Golden Halo (floats above head when alignment > +0.2!)
      if (visualAlign > 0.14) {
        const haloFrac = smoothstep(0.14, 0.32, visualAlign);
        meshes.push({
          gpu: haloGpu,
          x: headPos.x,
          y: headPos.y + (0.76 + Math.sin(time * 3.2) * 0.06) * bodyScale,
          z: headPos.z,
          yaw: time * 0.9,
          scale: bodyScale * haloFrac,
          animMode: 0,
          castShadow: false,
        });
      }

      // Dynamic Glowing Crimson Horns (emerge from brow when alignment < -0.25!)
      if (visualAlign < -0.18) {
        const hornFrac = smoothstep(-0.18, -0.36, visualAlign);
        meshes.push({
          gpu: hornsGpu,
          x: headPos.x,
          y: headPos.y + 0.36 * bodyScale,
          z: headPos.z,
          yaw: headYaw,
          animA: headNod,
          scale: bodyScale * hornFrac,
          animMode: 5,
          pivot: [0, -0.30, 0],
        });
      }

      // 2. LEFT LANDMARK: YOUR SANCTUARY VILLAGE (1 Grand Blue Keep + 2 Cozy Blue Cottages + 4 Sheep + Pines)
      const sancKeepY = terrainHeight(-4.45, -0.15) - 0.04;
      meshes.push({
        gpu: blueCastleGpu,
        x: -4.45, y: sancKeepY, z: -0.15,
        yaw: 0.44,
        animA: Math.sin(time * 2.4) * 0.20,
        scale: 1.32,
        animMode: 3,
        pivot: [0, 2.45, 0],
      });
      meshes.push({
        gpu: blueCottageGpu,
        x: -3.22, y: terrainHeight(-3.22, 1.18) - 0.03, z: 1.18,
        yaw: -0.58,
        scale: 1.06,
      });
      meshes.push({
        gpu: blueCottageGpu,
        x: -5.32, y: terrainHeight(-5.32, 1.28) - 0.03, z: 1.28,
        yaw: 0.62,
        scale: 0.98,
      });

      // 4 Grazing Fluffy Sheep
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

      // 3. RIGHT LANDMARK: RAIDER STRONGHOLD (1 Dramatic Crimson Fortress + 1 Barracks + Craggy Ridge + Braziers)
      const raidKeepY = terrainHeight(4.45, -0.15) - 0.04;
      meshes.push({
        gpu: redCastleGpu,
        x: 4.45, y: raidKeepY, z: -0.15,
        yaw: -0.46,
        animA: Math.sin(time * 2.9 + 1.2) * 0.24,
        scale: 1.36,
        animMode: 3,
        pivot: [0, 2.45, 0],
      });
      meshes.push({
        gpu: redCottageGpu,
        x: 3.45, y: terrainHeight(3.45, 1.28) - 0.03, z: 1.28,
        yaw: 0.52,
        scale: 1.05,
      });

      // Dark Craggy Rock Ridge behind Raider Stronghold + Coastal Rocks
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

      // Fiery Braziers flanking Raider Stronghold gate
      for (const br of RAIDER_BRAZIERS) {
        meshes.push({
          gpu: brazierGpu,
          x: br.x, y: terrainHeight(br.x, br.z) - 0.02, z: br.z,
          scale: 0.92,
        });
      }

      // Sanctuary Villagers & Raider Guards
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

      // Warm Pine Clusters framing the sunlit emerald hills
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

      // 4. HUGE EXPRESSIVE FLOATING GOLDEN GOD-HAND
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
          // Guided Pulsing Ring right around the Giant Creature!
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

          // Fiery Raider Brazier Glows
          for (let i = 0; i < RAIDER_BRAZIERS.length; i++) {
            const br = RAIDER_BRAZIERS[i];
            const by = terrainHeight(br.x, br.z) + 1.05;
            const flk = 0.86 + 0.16 * Math.sin(time * 8.4 + i * 2.1);
            fx.billboard(br.x, by, br.z, 0.64 * flk, b.right, b.up, [1.0, 0.56, 0.18, 0.66 * flk], 2);
            fx.ringXZ(br.x, by - 0.95, br.z, 0.85, [1.0, 0.44, 0.14, 0.26]);
          }

          // Subtle Golden God-Hand shadow + warm divine aura
          const handGround = terrainHeight(hand.x, hand.z) + 0.09;
          const handAura = hand.slapTimer > 0
            ? [1.0, 0.36, 0.28, 0.62]
            : [1.0, 0.88, 0.42, 0.50];
          fx.ringXZ(hand.x, handGround, hand.z, 0.82, [0.06, 0.08, 0.14, 0.38]);
          fx.billboard(hand.x, hand.y + 0.05, hand.z, 0.85, b.right, b.up, [handAura[0], handAura[1], handAura[2], 0.24], 2);

          // Expanding impact & praise rings
          for (const r of rings) {
            const a = clamp(r.life / r.maxLife, 0, 1) * r.col[3];
            fx.ringXZ(r.x, r.y, r.z, r.rad, [r.col[0], r.col[1], r.col[2], a]);
          }

          // Sparks, golden hearts & embers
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
        episodes: episodes.length,
        friendlyAttacks,
        enemyRaids,
        idle,
        state: creature.state,
        questStep,
      };
    },
  };
}

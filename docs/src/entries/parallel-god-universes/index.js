// Entry #50: Parallel God Universes — Twin-Island Mirror Hand
// Two sculpted organic islands side by side driven by a single synchronized God Hand:
// Step 1: Lightning A/B — Mana Limit (Left) vs Infinite Free Powers (Right)
// Step 2: Flatten Hills A/B — Flatness = Economy (Left) vs Flatness Ignored (Right)
// Step 3: Free Mirror Sandbox with instant rule toggle [T], Lightning, Flatten & Volcano.

import { clamp, lerp, smoothstep, screenRayToPlaneY } from "../../gl-utils.js";
import {
  createStudioRenderer,
  pushBox,
  projectToScreen,
  drawWorldPill,
  drawBanner,
  drawMissionPill,
} from "../../studio-gl.js?v=28";
import {
  buildCottageMesh,
  buildCastleMesh,
  buildPineMesh,
  buildVillagerMesh,
  buildGodHandMesh,
  pushSculptedIsland,
  pushEndlessOcean,
} from "../../god-diorama.js?v=28";

const LEFT_CX = -4.2;
const RIGHT_CX = 4.2;
const ISLAND_CZ = 0.2;
const ISLAND_SIZE = 7.4;
const ISLAND_RAD = 3.55;
const GRID_N = 18;
const VERTS_SIDE = GRID_N + 1;
const CELL_STEP = ISLAND_SIZE / GRID_N;
const OCEAN_Y = -0.04;

// Economy & Progression Tuning
const MANA_MAX = 100;
const MANA_START = 42;
const COST_LIGHTNING = 22;
const COST_VOLCANO = 36;
const MANA_REGEN_PER_TOWN = 0.38;
const SMITE_GOAL = 3;
const FLATTEN_TARGET_Y = 0.86;
const FLATTEN_GOAL_FRAC = 0.40;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function unpackWorld(w) {
  if (!w) return null;
  if (Array.isArray(w) || ArrayBuffer.isView(w)) return { x: w[0], y: w[1] || 0, z: w[2] };
  if (typeof w.x === "number" && typeof w.z === "number") return { x: w.x, y: w.y || 0, z: w.z };
  return null;
}

function vIdx(ix, iz) {
  return iz * VERTS_SIDE + ix;
}

function localToGrid(lx, lz) {
  const fx = (lx + ISLAND_SIZE * 0.5) / CELL_STEP;
  const fz = (lz + ISLAND_SIZE * 0.5) / CELL_STEP;
  return { fx, fz };
}

function gridToLocal(ix, iz) {
  return {
    lx: ix * CELL_STEP - ISLAND_SIZE * 0.5,
    lz: iz * CELL_STEP - ISLAND_SIZE * 0.5,
  };
}

function sampleField(arr, lx, lz) {
  const { fx, fz } = localToGrid(lx, lz);
  const cx = clamp(fx, 0, GRID_N - 0.001);
  const cz = clamp(fz, 0, GRID_N - 0.001);
  const x0 = Math.floor(cx);
  const z0 = Math.floor(cz);
  const tx = cx - x0;
  const tz = cz - z0;
  const a = arr[vIdx(x0, z0)];
  const b = arr[vIdx(x0 + 1, z0)];
  const c = arr[vIdx(x0, z0 + 1)];
  const d = arr[vIdx(x0 + 1, z0 + 1)];
  return lerp(lerp(a, b, tx), lerp(c, d, tx), tz);
}

function sampleSlope(heights, lx, lz) {
  const eps = 0.36;
  const hx = (sampleField(heights, lx + eps, lz) - sampleField(heights, lx - eps, lz)) / (2 * eps);
  const hz = (sampleField(heights, lx, lz + eps) - sampleField(heights, lx, lz - eps)) / (2 * eps);
  return Math.hypot(hx, hz);
}

// Organic island silhouette radius modulation (smooth coves & headlands)
function coastRadiusAt(angle) {
  return (
    3.12 +
    0.24 * Math.sin(angle * 2.0 + 0.5) +
    0.16 * Math.cos(angle * 3.0 - 0.8) +
    0.10 * Math.sin(angle * 5.0 + 1.4)
  );
}

// Scenario 0: Lush central plateau town + gentle scenic coastal hills
function generateTownHeight(lx, lz) {
  const r = Math.hypot(lx, lz);
  const ang = Math.atan2(lz, lx);
  const coastR = coastRadiusAt(ang);
  const norm = r / coastR;
  if (norm >= 1.24) return -0.78;

  const baseBowl = smoothstep(1.14, 0.52, norm) * 0.96;
  const beachShelf = smoothstep(1.04, 0.78, norm) * 0.14;
  // Scenic outer rim hills framing the village valley
  const hillNW = Math.exp(-((lx + 1.55) ** 2 + (lz + 1.35) ** 2) / 1.45) * 0.72;
  const hillNE = Math.exp(-((lx - 1.55) ** 2 + (lz + 1.25) ** 2) / 1.50) * 0.68;
  const hillW = Math.exp(-((lx + 1.85) ** 2 + (lz - 0.65) ** 2) / 1.35) * 0.44;
  const hillE = Math.exp(-((lx - 1.80) ** 2 + (lz - 0.75) ** 2) / 1.35) * 0.42;
  const micro = Math.sin(lx * 1.45 + 0.4) * Math.cos(lz * 1.35 - 0.2) * 0.045;
  const raw = -0.68 + (baseBowl + beachShelf + hillNW + hillNE + hillW + hillE + micro) * 1.52;
  // Gentle flat terrace in center for the town
  const centerMask = smoothstep(1.55, 0.45, r);
  return lerp(raw, 0.92 + micro * 0.45, centerMask * 0.72);
}

// Scenario 1: Fresh steep emerald twin-peak hills begging to be flattened!
function generateHillHeight(lx, lz) {
  const r = Math.hypot(lx, lz);
  const ang = Math.atan2(lz, lx);
  const coastR = coastRadiusAt(ang);
  const norm = r / coastR;
  if (norm >= 1.24) return -0.78;

  const baseIsland = smoothstep(1.15, 0.48, norm) * 0.92;
  const peakA = Math.exp(-((lx + 0.42) ** 2 + (lz + 0.25) ** 2) / 1.55) * 1.18;
  const peakB = Math.exp(-((lx - 0.78) ** 2 + (lz - 0.22) ** 2) / 1.25) * 0.92;
  const ridgeN = Math.exp(-((lx - 0.15) ** 2 + (lz + 1.45) ** 2) / 1.55) * 0.58;
  const micro = Math.sin(lx * 1.8 + 0.7) * Math.cos(lz * 1.7 - 0.4) * 0.06;
  const h = -0.68 + (baseIsland + peakA + peakB + ridgeN + micro) * 1.44;
  // Small flat coastal cove at the south for 2 tiny starter cottages
  const coveMask = Math.exp(-((lx + 0.1) ** 2 + (lz - 2.05) ** 2) / 0.75);
  return lerp(h, 0.62, coveMask * 0.68);
}

// Candidate build plots for Flatness = Economy expansion
const FLAT_PLOTS = [
  { lx: 0.0, lz: 0.0, isCastle: true, minFlat: 0.20, yaw: 0.0 },
  { lx: -1.15, lz: -0.45, isCastle: false, minFlat: 0.24, yaw: 0.6 },
  { lx: 1.18, lz: -0.35, isCastle: false, minFlat: 0.24, yaw: -0.7 },
  { lx: -0.95, lz: 0.85, isCastle: false, minFlat: 0.24, yaw: 1.1 },
  { lx: 1.05, lz: 0.82, isCastle: false, minFlat: 0.24, yaw: -1.2 },
  { lx: 0.05, lz: -1.28, isCastle: false, minFlat: 0.25, yaw: 0.15 },
  { lx: -1.65, lz: 0.25, isCastle: false, minFlat: 0.25, yaw: 1.5 },
  { lx: 1.65, lz: 0.22, isCastle: false, minFlat: 0.25, yaw: -1.5 },
];

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  const studio = createStudioRenderer(gl, {
    skyTop: [0.20, 0.48, 0.84],
    skyMid: [0.46, 0.74, 0.92],
    skyBot: [0.76, 0.88, 0.94],
    fogColor: [0.75, 0.87, 0.93],
    fogStart: 25,
    fogEnd: 65,
    lightDir: [0.46, 0.84, 0.34],
    ambLow: [0.24, 0.28, 0.38],
    ambHigh: [0.62, 0.72, 0.84],
    orthoHalf: 15.5,
    lightPos: [7.5, 19.5, 7.2],
    lightTarget: [0, 0, 0.2],
    maxWorldVerts: 42000,
    maxFxVerts: 22000,
  });

  // Upload handcrafted low-poly meshes from god-diorama.js
  const cottageGpu = studio.uploadMesh(buildCottageMesh([0.22, 0.56, 0.96]));
  const castleGpu = studio.uploadMesh(buildCastleMesh([0.22, 0.56, 0.96]));
  const pineDarkGpu = studio.uploadMesh(buildPineMesh([0.18, 0.56, 0.30]));
  const pineBrightGpu = studio.uploadMesh(buildPineMesh([0.26, 0.68, 0.34]));
  const villagerGpu = studio.uploadMesh(buildVillagerMesh([0.22, 0.60, 0.98]));
  const handGoldGpu = studio.uploadMesh(buildGodHandMesh([1.0, 0.84, 0.42]));
  const handMirrorGpu = studio.uploadMesh(buildGodHandMesh([0.98, 0.78, 0.38]));

  const defaultCam = {
    yaw: 0.0,
    pitch: 0.64,
    dist: 21.4,
    targetX: -3.7,
    targetY: 0.25,
    targetZ: 0.6,
    fovDeg: 40,
  };

  // State
  let questStep = 1; // 1 = Smite 3x, 2 = Drag to Flatten Hills, 3 = Free Mirror Sandbox
  let scenario = 0;  // 0 = Mana Limit vs Infinite, 1 = Flatness Economy vs Ignored
  let tool = "lightning"; // "lightning" | "flatten" | "volcano"
  let smiteCount = 0;
  let flattenProgress = 0;
  let stepAdvanceTimer = 0;
  let pendingNextStep = 0;

  let time = 0;
  let worldDirty = true;
  let lastLang = "en";
  let shakeTimer = 0;
  let shakeMag = 0;

  let bannerText = "";
  let bannerColor = "#38bdf8";
  let bannerTimer = 0;

  function setBanner(en, pl, color = "#38bdf8", dur = 2.4) {
    bannerText = lastLang === "pl" ? pl : en;
    bannerColor = color;
    bannerTimer = dur;
  }

  // Camera cache for height-aware ray picking
  let lastCam = { ...defaultCam };
  let lastCssW = 1280;
  let lastCssH = 720;
  let lastBasis = null;
  let lastViewProj = null;

  // Synchronized twin-hand cursor in local island coordinates
  const cursor = {
    side: "left",
    lx: 0.0,
    lz: 0.0,
    hovering: false,
    strikeAnim: 0,
    flattenActive: false,
    lastDragLx: 0,
    lastDragLz: 0,
  };

  const syncArc = {
    timer: 0,
    maxTimer: 0.72,
    lx: 0,
    lz: 0,
    fromSide: "left",
    col: [0.32, 0.94, 1.0, 0.94],
  };

  // FX queues
  let bolts = [];     // 3D jagged lightning bolts
  let effects = [];   // rings, beams, sparks
  let callouts = [];  // floating 3D-projected pills
  let delayedStrikes = []; // cascading right-side infinite storm bolts

  let left = null;
  let right = null;
  let hillInitialExcess = 1.0;

  function createIsland(side, scenMode) {
    const cx = side === "left" ? LEFT_CX : RIGHT_CX;
    const heights = new Float32Array(VERTS_SIDE * VERTS_SIDE);
    const baseHeights = new Float32Array(VERTS_SIDE * VERTS_SIDE);
    const scorch = new Float32Array(VERTS_SIDE * VERTS_SIDE);
    const lava = new Float32Array(VERTS_SIDE * VERTS_SIDE);
    const flatTouched = new Float32Array(VERTS_SIDE * VERTS_SIDE);

    let initialLandVerts = 0;
    let excessSum = 0;

    for (let iz = 0; iz <= GRID_N; iz++) {
      for (let ix = 0; ix <= GRID_N; ix++) {
        const { lx, lz } = gridToLocal(ix, iz);
        const h = scenMode === 0 ? generateTownHeight(lx, lz) : generateHillHeight(lx, lz);
        const k = vIdx(ix, iz);
        heights[k] = h;
        baseHeights[k] = h;
        if (h > 0.08) initialLandVerts++;
        if (scenMode === 1 && Math.hypot(lx, lz) < 2.25 && h > FLATTEN_TARGET_Y + 0.08) {
          excessSum += h - FLATTEN_TARGET_Y;
        }
      }
    }

    if (side === "left" && scenMode === 1) {
      hillInitialExcess = Math.max(1.0, excessSum);
    }

    const rng = mulberry32(scenMode === 0 ? 7331 : 9901);
    const settlements = [];

    if (scenMode === 0) {
      // Scenario 0: 6 thriving settlements (1 central Castle + 5 surrounding Cottages)
      const townLayout = [
        { lx: 0.0, lz: -0.08, isCastle: true, yaw: 0.05 },
        { lx: -1.05, lz: -0.58, isCastle: false, yaw: 0.55 },
        { lx: 1.02, lz: -0.52, isCastle: false, yaw: -0.62 },
        { lx: -1.10, lz: 0.55, isCastle: false, yaw: 1.08 },
        { lx: 1.08, lz: 0.58, isCastle: false, yaw: -1.12 },
        { lx: 0.02, lz: 1.15, isCastle: false, yaw: 0.12 },
      ];
      for (const spec of townLayout) {
        settlements.push({
          lx: spec.lx,
          lz: spec.lz,
          isCastle: spec.isCastle,
          yaw: spec.yaw,
          popAnim: 1.0,
          alive: true,
        });
      }
    } else {
      // Scenario 1: Only 2 tiny starter cottages in the south cove; rest is steep hilly wilderness
      settlements.push(
        { lx: -0.68, lz: 1.92, isCastle: false, yaw: 0.45, popAnim: 1.0, alive: true },
        { lx: 0.62, lz: 1.98, isCastle: false, yaw: -0.40, popAnim: 1.0, alive: true }
      );
    }

    // Lush stylized pine groves on hills & meadows away from settlements
    const trees = [];
    for (let i = 0; i < 64; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = (scenMode === 0 ? 1.55 : 0.25) + rng() * (scenMode === 0 ? 1.28 : 2.45);
      const lx = Math.cos(ang) * rad;
      const lz = Math.sin(ang) * rad;
      const h = sampleField(heights, lx, lz);
      if (h < 0.34) continue;
      if (settlements.some((s) => Math.hypot(s.lx - lx, s.lz - lz) < (s.isCastle ? 1.05 : 0.72))) continue;
      if (trees.some((t) => Math.hypot(t.lx - lx, t.lz - lz) < 0.44)) continue;
      trees.push({
        lx,
        lz,
        scale: 0.44 + rng() * 0.22,
        yaw: rng() * Math.PI * 2,
        bright: rng() > 0.45,
        alive: true,
      });
      if (trees.length >= (scenMode === 0 ? 22 : 28)) break;
    }

    // Tiny walking villagers strolling between cottages
    const villagers = [];
    const numV = scenMode === 0 ? 8 : 3;
    for (let i = 0; i < numV; i++) {
      const home = settlements[i % settlements.length];
      villagers.push({
        lx: home.lx + (rng() - 0.5) * 0.5,
        lz: home.lz + (rng() - 0.5) * 0.5,
        tx: home.lx,
        tz: home.lz,
        yaw: rng() * Math.PI * 2,
        walkPhase: rng() * Math.PI * 2,
        waitCd: rng() * 0.8,
        speed: 0.52 + rng() * 0.24,
      });
    }

    return {
      side,
      cx,
      heights,
      baseHeights,
      scorch,
      lava,
      flatTouched,
      initialLandVerts: Math.max(1, initialLandVerts),
      settlements,
      trees,
      villagers,
      mana: MANA_START,
      rng,
      outOfManaFlash: 0,
    };
  }

  function initTwinIslands(scenMode) {
    left = createIsland("left", scenMode);
    right = createIsland("right", scenMode);
    bolts = [];
    effects = [];
    callouts = [];
    delayedStrikes = [];
    syncArc.timer = 0;
    flattenProgress = 0;
    worldDirty = true;
  }

  function triggerShake(mag, dur) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  function addCallout(side, lx, lz, en, pl, color) {
    const isl = side === "left" ? left : right;
    const h = Math.max(0.2, sampleField(isl.heights, lx, lz));
    callouts.push({
      x: isl.cx + lx,
      y: h + 1.15,
      z: ISLAND_CZ + lz,
      en,
      pl,
      color,
      life: 1.55,
      maxLife: 1.55,
    });
    if (callouts.length > 14) callouts.shift();
  }

  function spawnRing(x, y, z, rad0, rad1, col, dur = 0.65) {
    effects.push({ kind: "ring", x, y, z, rad0, rad1, col, life: dur, maxLife: dur });
  }

  function spawnSparks(x, y, z, col, count = 12, speed = 2.6, lift = 2.4) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.85) * speed;
      effects.push({
        kind: "spark",
        x,
        y,
        z,
        vx: Math.cos(a) * sp,
        vy: 1.1 + Math.random() * lift,
        vz: Math.sin(a) * sp,
        col,
        size: 0.09 + Math.random() * 0.09,
        life: 0.42 + Math.random() * 0.42,
        maxLife: 0.84,
      });
    }
  }

  function spawnLightningBolt(wx, wz, groundY, intensity = 1.0) {
    const pts = [];
    const segs = 8;
    const topY = groundY + 6.4;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : (1 - Math.abs(t - 0.5) * 1.4) * 0.55 * intensity;
      pts.push([
        wx + (Math.random() - 0.5) * jitter * 2,
        lerp(topY, groundY, t),
        wz + (Math.random() - 0.5) * jitter * 2,
      ]);
    }
    const forks = [];
    for (let f = 0; f < 2; f++) {
      const startIdx = 2 + Math.floor(Math.random() * 3);
      const p0 = pts[startIdx];
      const ang = Math.random() * Math.PI * 2;
      const p1 = [p0[0] + Math.cos(ang) * 0.55, p0[1] - 0.85, p0[2] + Math.sin(ang) * 0.55];
      const p2 = [p1[0] + Math.cos(ang + 0.4) * 0.45, p1[1] - 0.75, p1[2] + Math.sin(ang + 0.4) * 0.45];
      forks.push([p0, p1, p2]);
    }
    bolts.push({
      pts,
      forks,
      width: 0.16 * intensity,
      life: 0.34,
      maxLife: 0.34,
    });
  }

  function calcRuinedPct(isl) {
    let ruined = 0;
    for (let i = 0; i < isl.heights.length; i++) {
      if (isl.baseHeights[i] <= 0.08) continue;
      if (isl.scorch[i] >= 0.42 || isl.lava[i] >= 0.25 || isl.heights[i] < 0.02) ruined++;
    }
    return Math.round((ruined / isl.initialLandVerts) * 100);
  }

  function countLivingTowns(isl) {
    let n = 0;
    for (const s of isl.settlements) if (s.alive) n++;
    return n;
  }

  // Smooth organic crater blast (for Lightning / Volcano)
  function carveCrater(isl, lx, lz, { radius = 1.25, depth = 0.58, lavaCore = 0.72, volcanoRim = 0.0, killRadius = 0.85 }) {
    for (let iz = 0; iz <= GRID_N; iz++) {
      for (let ix = 0; ix <= GRID_N; ix++) {
        const p = gridToLocal(ix, iz);
        const d = Math.hypot(p.lx - lx, p.lz - lz);
        if (d > radius * 1.45) continue;
        const k = vIdx(ix, iz);
        const fall = smoothstep(radius, 0.0, d);
        if (volcanoRim > 0) {
          // Raised organic volcanic ridge with sunken molten caldera center!
          const rimBell = Math.exp(-((d - radius * 0.56) ** 2) / (radius * radius * 0.12));
          const caldera = smoothstep(radius * 0.52, 0.0, d);
          isl.heights[k] = clamp(isl.heights[k] + rimBell * volcanoRim - caldera * depth, -0.55, 2.55);
        } else {
          // Smooth depressed blast crater with slight scorched lip
          const lip = Math.exp(-((d - radius * 0.82) ** 2) / (radius * radius * 0.10)) * 0.10;
          isl.heights[k] = clamp(isl.heights[k] - fall * depth + lip, -0.45, 2.55);
        }
        const scFall = smoothstep(radius * 1.38, radius * 0.12, d);
        isl.scorch[k] = clamp(isl.scorch[k] + scFall * 0.92, 0, 1);
        const lvFall = smoothstep(radius * 0.68, 0.0, d);
        isl.lava[k] = clamp(isl.lava[k] + lvFall * lavaCore, 0, 1);
      }
    }

    // Destroy trees & settlements inside blast radius
    for (const t of isl.trees) {
      if (!t.alive) continue;
      if (Math.hypot(t.lx - lx, t.lz - lz) <= radius * 0.95) {
        t.alive = false;
        const ty = Math.max(0.1, sampleField(isl.heights, t.lx, t.lz));
        spawnSparks(isl.cx + t.lx, ty + 0.3, ISLAND_CZ + t.lz, [1.0, 0.48, 0.12, 0.92], 5, 2.2, 2.0);
      }
    }
    for (const s of isl.settlements) {
      if (!s.alive) continue;
      if (Math.hypot(s.lx - lx, s.lz - lz) <= killRadius) {
        s.alive = false;
        const sy = Math.max(0.1, sampleField(isl.heights, s.lx, s.lz));
        spawnSparks(isl.cx + s.lx, sy + 0.45, ISLAND_CZ + s.lz, [1.0, 0.40, 0.12, 0.95], 12, 3.0, 2.8);
      }
    }

    // Remove villagers caught right in the blast center
    for (let i = isl.villagers.length - 1; i >= 0; i--) {
      const v = isl.villagers[i];
      if (Math.hypot(v.lx - lx, v.lz - lz) <= killRadius * 0.85 && isl.villagers.length > 2) {
        isl.villagers.splice(i, 1);
      }
    }

    worldDirty = true;
  }

  // Smooth Gaussian terrain flattening brush (Scenario 1 & Sandbox)
  function applyFlattenBrush(lx, lz, strength = 0.34, fromSide = "left") {
    const brushR = 1.48;
    const islands = [left, right];

    for (const isl of islands) {
      for (let iz = 0; iz <= GRID_N; iz++) {
        for (let ix = 0; ix <= GRID_N; ix++) {
          const p = gridToLocal(ix, iz);
          const d = Math.hypot(p.lx - lx, p.lz - lz);
          if (d > brushR) continue;
          const k = vIdx(ix, iz);
          if (isl.heights[k] < 0.08) continue; // Keep ocean shoreline intact
          const w = smoothstep(brushR, 0.0, d) * strength;
          isl.heights[k] = lerp(isl.heights[k], FLATTEN_TARGET_Y, w);
          isl.scorch[k] = Math.max(0, isl.scorch[k] - w * 0.65);
          isl.lava[k] = Math.max(0, isl.lava[k] - w * 0.95);
          isl.flatTouched[k] = Math.min(1, isl.flatTouched[k] + w * 1.6);
        }
      }

      // Gently clear trees right under the flattened plateau
      for (const t of isl.trees) {
        if (!t.alive) continue;
        if (Math.hypot(t.lx - lx, t.lz - lz) < brushR * 0.62) {
          const h = sampleField(isl.heights, t.lx, t.lz);
          if (Math.abs(h - FLATTEN_TARGET_Y) < 0.22) {
            t.alive = false;
            spawnSparks(isl.cx + t.lx, h + 0.25, ISLAND_CZ + t.lz, [0.46, 0.96, 0.56, 0.88], 5, 1.8, 1.6);
          }
        }
      }
    }

    worldDirty = true;

    // Visual sculpting feedback on both islands
    const ly = Math.max(0.15, sampleField(left.heights, lx, lz));
    const ry = Math.max(0.15, sampleField(right.heights, lx, lz));
    if (Math.random() < 0.45) {
      spawnSparks(LEFT_CX + lx, ly + 0.12, ISLAND_CZ + lz, [0.44, 0.98, 0.60, 0.86], 3, 1.4, 1.2);
      spawnSparks(RIGHT_CX + lx, ry + 0.12, ISLAND_CZ + lz, [0.44, 0.98, 0.60, 0.72], 2, 1.2, 1.0);
    }

    syncArc.timer = Math.max(syncArc.timer, 0.32);
    syncArc.maxTimer = 0.55;
    syncArc.lx = lx;
    syncArc.lz = lz;
    syncArc.fromSide = fromSide;
    syncArc.col = [0.32, 0.96, 0.62, 0.88];

    // Check if flat plazas should bloom into brand-new cottages & Castle!
    checkFlatnessGrowth();

    // Update Step 2 flatten progress
    if (questStep === 2) {
      let curExcess = 0;
      for (let iz = 0; iz <= GRID_N; iz++) {
        for (let ix = 0; ix <= GRID_N; ix++) {
          const p = gridToLocal(ix, iz);
          const k = vIdx(ix, iz);
          if (Math.hypot(p.lx, p.lz) < 2.25 && left.baseHeights[k] > FLATTEN_TARGET_Y + 0.08) {
            curExcess += Math.max(0, left.heights[k] - FLATTEN_TARGET_Y);
          }
        }
      }
      const reducedFrac = clamp(1 - curExcess / hillInitialExcess, 0, 1);
      flattenProgress = clamp(reducedFrac / FLATTEN_GOAL_FRAC, 0, 1);
      if (flattenProgress >= 1.0 && pendingNextStep === 0) {
        // Ensure a triumphant Castle blooms in the center of Left if not already built!
        ensureCenterCastleOnLeft();
        pendingNextStep = 3;
        stepAdvanceTimer = 1.25;
        audio?.goalWin?.();
        setBanner(
          "STEP 2 COMPLETE! FLAT LAND = THRIVING TOWNS ON LEFT · BARREN RIGHT!",
          "KROK 2 UKOŃCZONY! PŁASKI TEREN BUDUJE MIASTA NA LEWEJ · PRAWA PUSTA!",
          "#4ade80",
          2.6
        );
      }
    }
  }

  function ensureCenterCastleOnLeft() {
    const hasCastle = left.settlements.some((s) => s.alive && s.isCastle);
    if (hasCastle) return;
    const h = sampleField(left.heights, 0, 0);
    left.settlements.push({
      lx: 0,
      lz: 0,
      isCastle: true,
      yaw: 0,
      popAnim: 0.01,
      alive: true,
    });
    spawnRing(LEFT_CX, h + 0.08, ISLAND_CZ, 0.3, 1.85, [1.0, 0.86, 0.28, 0.96], 0.85);
    spawnSparks(LEFT_CX, h + 0.55, ISLAND_CZ, [1.0, 0.88, 0.36, 0.96], 18, 2.8, 3.0);
    addCallout("left", 0, 0, "★ CASTLE BUILT!", "★ ZAMEK POWSTAŁ!", "#facc15");
    for (let i = 0; i < 3; i++) {
      left.villagers.push({
        lx: (Math.random() - 0.5) * 0.9,
        lz: (Math.random() - 0.5) * 0.9,
        tx: 0,
        tz: 0,
        yaw: Math.random() * Math.PI * 2,
        walkPhase: Math.random() * Math.PI * 2,
        waitCd: 0.2,
        speed: 0.60,
      });
    }
  }

  function checkFlatnessGrowth() {
    // In Scenario 1: ONLY Left rewards flat land with towns & Castle; Right ignores flatness completely!
    // In Scenario 0: Left also rebuilds gently on flattened clean ground!
    const targets = scenario === 1 ? [left] : [left];
    for (const isl of targets) {
      for (const plot of FLAT_PLOTS) {
        const exists = isl.settlements.some((s) => s.alive && Math.hypot(s.lx - plot.lx, s.lz - plot.lz) < 0.72);
        if (exists) continue;
        const h = sampleField(isl.heights, plot.lx, plot.lz);
        if (h < 0.35 || Math.abs(h - FLATTEN_TARGET_Y) > 0.28) continue;
        const sc = sampleField(isl.scorch, plot.lx, plot.lz);
        if (sc > 0.25) continue;
        const sl = sampleSlope(isl.heights, plot.lx, plot.lz);
        if (sl > plot.minFlat) continue;
        // Require that the player actually flattened near this plot in Scenario 1
        const touched = sampleField(isl.flatTouched, plot.lx, plot.lz);
        if (scenario === 1 && touched < 0.25) continue;
        // Castle waits until at least 2 cottages have bloomed (or center is very flat)
        if (plot.isCastle && countLivingTowns(isl) < 4 && sl > 0.14) continue;

        // Clear any stray tree right on the plot
        for (const t of isl.trees) {
          if (t.alive && Math.hypot(t.lx - plot.lx, t.lz - plot.lz) < 0.65) t.alive = false;
        }

        isl.settlements.push({
          lx: plot.lx,
          lz: plot.lz,
          isCastle: plot.isCastle,
          yaw: plot.yaw,
          popAnim: 0.01,
          alive: true,
        });

        const wy = h + 0.08;
        const wx = isl.cx + plot.lx;
        const wz = ISLAND_CZ + plot.lz;
        spawnRing(wx, wy, wz, 0.24, plot.isCastle ? 1.75 : 1.15, plot.isCastle ? [1.0, 0.86, 0.28, 0.96] : [0.34, 0.96, 0.62, 0.92], 0.72);
        spawnSparks(wx, wy + 0.35, wz, plot.isCastle ? [1.0, 0.88, 0.34, 0.96] : [0.44, 1.0, 0.68, 0.92], plot.isCastle ? 18 : 10, 2.4, 2.4);
        if (plot.isCastle) {
          addCallout(isl.side, plot.lx, plot.lz, "★ CASTLE BUILT!", "★ ZAMEK POWSTAŁ!", "#facc15");
          audio?.coinClink?.();
        } else {
          addCallout(isl.side, plot.lx, plot.lz, "+ TOWN!", "+ OSADA!", "#4ade80");
          audio?.coinPickup?.();
        }
        // Spawn a happy villager for the new house
        if (isl.villagers.length < 11) {
          isl.villagers.push({
            lx: plot.lx + 0.2,
            lz: plot.lz + 0.2,
            tx: plot.lx,
            tz: plot.lz,
            yaw: 0,
            walkPhase: 0,
            waitCd: 0.2,
            speed: 0.58,
          });
        }
      }
    }
  }

  // Execute Mirrored Lightning Strike on both islands!
  function castLightning(lx, lz, fromSide = "left") {
    cursor.side = fromSide;
    cursor.lx = lx;
    cursor.lz = lz;
    cursor.strikeAnim = 1.0;

    syncArc.timer = syncArc.maxTimer = 0.72;
    syncArc.lx = lx;
    syncArc.lz = lz;
    syncArc.fromSide = fromSide;
    syncArc.col = [0.34, 0.92, 1.0, 0.95];

    // --- LEFT ISLAND ---
    const leftUsesMana = scenario === 0;
    const ly = Math.max(0.1, sampleField(left.heights, lx, lz));
    if (!leftUsesMana || left.mana >= COST_LIGHTNING) {
      if (leftUsesMana) left.mana = Math.max(0, left.mana - COST_LIGHTNING);
      spawnLightningBolt(LEFT_CX + lx, ISLAND_CZ + lz, ly, 0.85);
      // Controlled single bolt: small local singe, town survives!
      carveCrater(left, lx, lz, { radius: 0.72, depth: 0.22, lavaCore: 0.18, killRadius: 0.34 });
      spawnRing(LEFT_CX + lx, ly + 0.08, ISLAND_CZ + lz, 0.2, 1.15, [0.36, 0.92, 1.0, 0.92], 0.55);
      spawnSparks(LEFT_CX + lx, ly + 0.22, ISLAND_CZ + lz, [0.55, 0.95, 1.0, 0.95], 12, 2.5, 2.4);
      if (leftUsesMana) {
        addCallout("left", lx, lz, `-${COST_LIGHTNING} MANA`, `-${COST_LIGHTNING} MANY`, "#38bdf8");
      }
    } else {
      // OUT OF MANA! Crisp fizzle spark — Left town survives & recovers!
      left.outOfManaFlash = 1.0;
      spawnRing(LEFT_CX + lx, ly + 0.12, ISLAND_CZ + lz, 0.18, 0.85, [0.98, 0.76, 0.22, 0.92], 0.50);
      spawnSparks(LEFT_CX + lx, ly + 1.55, ISLAND_CZ + lz, [0.98, 0.78, 0.26, 0.95], 10, 1.8, 1.4);
      addCallout("left", lx, lz, "OUT OF MANA!", "BRAK MANY!", "#fbbf24");
      audio?.inputIgnored?.();
    }

    // --- RIGHT ISLAND ---
    const rightInfinite = scenario === 0;
    const ry = Math.max(0.1, sampleField(right.heights, lx, lz));
    if (rightInfinite) {
      // MASSIVE 4-BOLT INFINITE STORM carving a smoking volcanic crater!
      spawnLightningBolt(RIGHT_CX + lx, ISLAND_CZ + lz, ry, 1.35);
      carveCrater(right, lx, lz, { radius: 1.55, depth: 0.68, lavaCore: 0.95, killRadius: 1.18 });
      spawnRing(RIGHT_CX + lx, ry + 0.08, ISLAND_CZ + lz, 0.3, 2.35, [1.0, 0.44, 0.14, 0.95], 0.78);
      spawnSparks(RIGHT_CX + lx, ry + 0.3, ISLAND_CZ + lz, [1.0, 0.52, 0.16, 0.96], 22, 3.6, 3.2);
      addCallout("right", lx, lz, "∞ FREE STORM!", "∞ DARMOWA BURZA!", "#fb7185");
      triggerShake(0.24, 0.34);
      audio?.golemShatter?.(true);

      // 3 rapid cascading storm bolts around the click to rip open the crater
      const offsets = [
        [0.75, -0.52, 0.10],
        [-0.78, 0.48, 0.21],
        [0.24, 0.82, 0.32],
      ];
      for (const [ox, oz, delay] of offsets) {
        const tx = clamp(lx + ox, -2.2, 2.2);
        const tz = clamp(lz + oz, -2.2, 2.2);
        delayedStrikes.push({ delay, lx: tx, lz: tz });
      }
    } else {
      // In Scenario 1 Sandbox, Right also takes a normal single bolt
      spawnLightningBolt(RIGHT_CX + lx, ISLAND_CZ + lz, ry, 0.95);
      carveCrater(right, lx, lz, { radius: 0.95, depth: 0.38, lavaCore: 0.50, killRadius: 0.62 });
      spawnRing(RIGHT_CX + lx, ry + 0.08, ISLAND_CZ + lz, 0.24, 1.5, [0.36, 0.92, 1.0, 0.92], 0.6);
      spawnSparks(RIGHT_CX + lx, ry + 0.25, ISLAND_CZ + lz, [1.0, 0.62, 0.22, 0.95], 14, 2.8, 2.5);
      audio?.golemShatter?.(false);
    }

    // Step 1 Progression
    if (questStep === 1 && pendingNextStep === 0) {
      smiteCount = Math.min(SMITE_GOAL, smiteCount + 1);
      if (smiteCount >= SMITE_GOAL) {
        pendingNextStep = 2;
        stepAdvanceTimer = 1.65;
        audio?.goalWin?.();
        setBanner(
          "STEP 1 COMPLETE! MANA SAVED LEFT · INFINITE POWERS RUINED RIGHT!",
          "KROK 1 UKOŃCZONY! MANA OCALIŁA LEWĄ · BRAK LIMITU ZNISZCZYŁ PRAWĄ!",
          "#38bdf8",
          2.6
        );
      }
    }
  }

  // Execute Mirrored Volcano Eruption (Sandbox Tool)
  function castVolcano(lx, lz, fromSide = "left") {
    cursor.side = fromSide;
    cursor.lx = lx;
    cursor.lz = lz;
    cursor.strikeAnim = 1.0;

    syncArc.timer = syncArc.maxTimer = 0.78;
    syncArc.lx = lx;
    syncArc.lz = lz;
    syncArc.fromSide = fromSide;
    syncArc.col = [1.0, 0.44, 0.14, 0.96];

    const leftUsesMana = scenario === 0;
    const ly = Math.max(0.1, sampleField(left.heights, lx, lz));
    if (!leftUsesMana || left.mana >= COST_VOLCANO) {
      if (leftUsesMana) left.mana = Math.max(0, left.mana - COST_VOLCANO);
      carveCrater(left, lx, lz, { radius: 1.45, depth: 0.55, volcanoRim: 0.92, lavaCore: 0.96, killRadius: 1.05 });
      spawnRing(LEFT_CX + lx, ly + 0.14, ISLAND_CZ + lz, 0.32, 2.15, [1.0, 0.42, 0.12, 0.95], 0.85);
      spawnSparks(LEFT_CX + lx, ly + 0.45, ISLAND_CZ + lz, [1.0, 0.46, 0.10, 0.96], 20, 3.4, 3.6);
      if (leftUsesMana) addCallout("left", lx, lz, `-${COST_VOLCANO} MANA`, `-${COST_VOLCANO} MANY`, "#fb923c");
    } else {
      left.outOfManaFlash = 1.0;
      spawnRing(LEFT_CX + lx, ly + 0.12, ISLAND_CZ + lz, 0.2, 0.9, [0.98, 0.76, 0.22, 0.92], 0.52);
      addCallout("left", lx, lz, `NEED ${COST_VOLCANO} MANA!`, `BRAK ${COST_VOLCANO} MANY!`, "#fbbf24");
      audio?.inputIgnored?.();
    }

    const ry = Math.max(0.1, sampleField(right.heights, lx, lz));
    const rightBig = scenario === 0;
    carveCrater(right, lx, lz, {
      radius: rightBig ? 1.85 : 1.45,
      depth: rightBig ? 0.68 : 0.55,
      volcanoRim: rightBig ? 1.15 : 0.92,
      lavaCore: 1.0,
      killRadius: rightBig ? 1.45 : 1.05,
    });
    spawnRing(RIGHT_CX + lx, ry + 0.14, ISLAND_CZ + lz, 0.35, 2.55, [1.0, 0.38, 0.10, 0.96], 0.92);
    spawnSparks(RIGHT_CX + lx, ry + 0.50, ISLAND_CZ + lz, [1.0, 0.44, 0.10, 0.98], 26, 3.8, 3.8);
    if (rightBig) addCallout("right", lx, lz, "∞ VOLCANO!", "∞ WULKAN!", "#fb7185");
    triggerShake(0.30, 0.40);
    audio?.golemShatter?.(true);
  }

  // Transition helpers
  function enterStep(step) {
    questStep = step;
    pendingNextStep = 0;
    stepAdvanceTimer = 0;
    cursor.flattenActive = false;

    if (step === 1) {
      scenario = 0;
      tool = "lightning";
      smiteCount = 0;
      initTwinIslands(0);
    } else if (step === 2) {
      scenario = 1;
      tool = "flatten";
      flattenProgress = 0;
      initTwinIslands(1);
      audio?.ruleSwitch?.(true);
    } else {
      tool = scenario === 1 ? "flatten" : "lightning";
      audio?.ruleSwitch?.(true);
    }
    requestHudRefresh?.();
  }

  function reset() {
    enterStep(1);
    bannerTimer = 0;
  }

  // Painterly organic terrain color by height, slope, flatness, scorch & lava
  function sampleIslandColor(isl, h, slope, ix, iz) {
    const k = vIdx(ix, iz);
    const sc = isl.scorch[k];
    const lv = isl.lava[k];
    const touched = isl.flatTouched[k];

    let r, g, b;
    if (h < 0.06) {
      // Shallow sunlit turquoise seabed
      const t = smoothstep(-0.62, 0.06, h);
      r = lerp(0.18, 0.62, t);
      g = lerp(0.50, 0.72, t);
      b = lerp(0.56, 0.56, t);
    } else if (h < 0.24) {
      // Warm golden wet sand -> dry beach sand
      const t = smoothstep(0.06, 0.24, h);
      r = lerp(0.84, 0.90, t);
      g = lerp(0.74, 0.83, t);
      b = lerp(0.48, 0.58, t);
    } else if (h < 0.72) {
      // Beach edge -> lush vibrant emerald meadow
      const t = smoothstep(0.24, 0.55, h);
      r = lerp(0.82, 0.26, t);
      g = lerp(0.78, 0.70, t);
      b = lerp(0.48, 0.30, t);
    } else if (h < 1.32) {
      // Sunlit terraced emerald grass -> highland moss
      const t = smoothstep(0.72, 1.32, h);
      r = lerp(0.26, 0.28, t);
      g = lerp(0.70, 0.58, t);
      b = lerp(0.30, 0.26, t);
    } else {
      // Highland moss -> warm mossy stone summit
      const t = smoothstep(1.32, 2.05, h);
      r = lerp(0.28, 0.48, t);
      g = lerp(0.58, 0.52, t);
      b = lerp(0.26, 0.40, t);
    }

    // Freshly sculpted buildable lawn gets a bright golden-emerald highlight!
    if (touched > 0.15 && h > 0.45 && sc < 0.25) {
      const ft = clamp(touched * 0.45, 0, 0.45);
      r = lerp(r, 0.40, ft);
      g = lerp(g, 0.78, ft);
      b = lerp(b, 0.34, ft);
    }

    // Warm stratified sandstone cliffs on steep slopes
    const cliff = smoothstep(0.20, 0.52, slope);
    if (cliff > 0.01 && h > 0.14) {
      r = lerp(r, 0.56, cliff * 0.72);
      g = lerp(g, 0.49, cliff * 0.72);
      b = lerp(b, 0.38, cliff * 0.72);
    }

    // Scorched earth -> dramatic dark volcanic charcoal
    if (sc > 0.01) {
      const ashT = smoothstep(0.05, 0.75, sc);
      r = lerp(r, 0.15, ashT);
      g = lerp(g, 0.13, ashT);
      b = lerp(b, 0.15, ashT);
    }

    // Glowing molten magma veins in deep craters!
    if (lv > 0.12) {
      const lvT = smoothstep(0.18, 0.88, lv);
      r = lerp(r, 0.98, lvT);
      g = lerp(g, 0.38, lvT);
      b = lerp(b, 0.06, lvT);
    }

    return [r, g, b];
  }

  // Push pulsing emissive lava crack veins hugging crater floor (matId = 2)
  function pushMoltenCracks(buf, isl) {
    for (let iz = 0; iz < GRID_N; iz++) {
      for (let ix = 0; ix < GRID_N; ix++) {
        const k00 = vIdx(ix, iz);
        const k10 = vIdx(ix + 1, iz);
        const k01 = vIdx(ix, iz + 1);
        const k11 = vIdx(ix + 1, iz + 1);
        const avgLv = (isl.lava[k00] + isl.lava[k10] + isl.lava[k01] + isl.lava[k11]) * 0.25;
        if (avgLv < 0.32) continue;

        const p00 = gridToLocal(ix, iz);
        const p10 = gridToLocal(ix + 1, iz);
        const p01 = gridToLocal(ix, iz + 1);
        const p11 = gridToLocal(ix + 1, iz + 1);

        // Shrink slightly inward so glowing magma reads as organic fissures inside charcoal rock!
        const cx = (p00.lx + p11.lx) * 0.5;
        const cz = (p00.lz + p11.lz) * 0.5;
        const shrink = lerp(0.32, 0.78, clamp((avgLv - 0.32) / 0.58, 0, 1));
        const pt = (p, h) => [
          isl.cx + lerp(cx, p.lx, shrink),
          h + 0.028,
          ISLAND_CZ + lerp(cz, p.lz, shrink),
        ];

        const a = pt(p01, isl.heights[k01]);
        const b = pt(p11, isl.heights[k11]);
        const c = pt(p10, isl.heights[k10]);
        const d = pt(p00, isl.heights[k00]);

        const hot = clamp((avgLv - 0.32) / 0.60, 0, 1);
        const cr = 1.0;
        const cg = lerp(0.34, 0.72, hot);
        const cb = lerp(0.06, 0.18, hot);

        for (const v of [a, b, c, a, c, d]) {
          buf.push(v[0], v[1], v[2], 0, 1, 0, cr, cg, cb, 2);
        }
      }
    }
  }

  // Subtle shimmering golden dividing buoys down x = 0
  function pushDividingBuoys(buf) {
    const zStops = [-3.3, -1.65, 0.2, 2.05, 3.7];
    for (const z of zStops) {
      // Dark bronze buoy base
      pushBox(buf, -0.11, 0.11, -0.06, 0.14, z - 0.11, z + 0.11, [0.22, 0.28, 0.36], 1);
      // Warm golden lantern cap (emissive matId = 2)
      pushBox(buf, -0.07, 0.07, 0.14, 0.28, z - 0.07, z + 0.07, [1.0, 0.84, 0.36], 2);
    }
  }

  function rebuildWorld() {
    const buf = [];
    // 1. Seamless horizon-fogged sunlit ocean
    pushEndlessOcean(buf, OCEAN_Y, 95, [0.09, 0.46, 0.72]);

    // 2. Two smooth sculpted organic islands (18x18 real-time deformable heightfields!)
    for (const isl of [left, right]) {
      pushSculptedIsland(buf, {
        cx: isl.cx,
        cz: ISLAND_CZ,
        sizeX: ISLAND_SIZE,
        sizeZ: ISLAND_SIZE,
        nx: GRID_N,
        nz: GRID_N,
        sampleHeight: (_wx, _wz, ix, iz) => isl.heights[vIdx(ix, iz)],
        sampleColor: (_wx, _wz, h, slope, ix, iz) => sampleIslandColor(isl, h, slope, ix, iz),
        matId: 4,
      });
      pushMoltenCracks(buf, isl);
    }

    // 3. Subtle golden dividing buoys along x = 0
    pushDividingBuoys(buf);

    studio.setWorldData(buf);
    worldDirty = false;
  }

  // Height-aware pointer picking onto either island!
  function pickIslandPoint(worldY0, clampSide = null) {
    const p0 = unpackWorld(worldY0);
    if (!p0) return null;

    let hitX = p0.x;
    let hitZ = p0.z;

    if (lastBasis && lastViewProj) {
      const vp = lastViewProj;
      const cx = vp[0] * p0.x + vp[8] * p0.z + vp[12];
      const cy = vp[1] * p0.x + vp[9] * p0.z + vp[13];
      const cw = vp[3] * p0.x + vp[11] * p0.z + vp[15];
      if (cw > 1e-4) {
        const ndcX = cx / cw;
        const ndcY = cy / cw;
        const fovRad = (lastCam.fovDeg * Math.PI) / 180;
        const aspect = lastCssW / Math.max(1, lastCssH);
        let planeY = 0.85;
        for (let iter = 0; iter < 4; iter++) {
          const rayP = screenRayToPlaneY(ndcX, ndcY, lastBasis, fovRad, aspect, planeY);
          if (!rayP) break;
          hitX = rayP[0];
          hitZ = rayP[2];
          const side = clampSide || (hitX < 0 ? "left" : "right");
          const isl = side === "left" ? left : right;
          const lx = hitX - isl.cx;
          const lz = hitZ - ISLAND_CZ;
          if (Math.hypot(lx, lz) <= ISLAND_RAD + 0.5) {
            planeY = Math.max(0.0, sampleField(isl.heights, lx, lz));
          } else {
            planeY = 0.0;
          }
        }
      }
    }

    const side = clampSide || (hitX < 0 ? "left" : "right");
    const isl = side === "left" ? left : right;
    const lx = hitX - isl.cx;
    const lz = hitZ - ISLAND_CZ;
    const dist = Math.hypot(lx, lz);
    if (!clampSide && dist > ISLAND_RAD + 0.55) return null;

    // Clamp cleanly onto land disk if near shore
    const maxR = 2.85;
    const scale = dist > maxR ? maxR / dist : 1.0;
    return { side, lx: lx * scale, lz: lz * scale };
  }

  function update(dtRaw) {
    const dt = Math.min(dtRaw, 0.05);
    time += dt;

    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - dt);
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
    if (syncArc.timer > 0) syncArc.timer = Math.max(0, syncArc.timer - dt);
    if (cursor.strikeAnim > 0) cursor.strikeAnim = Math.max(0, cursor.strikeAnim - dt * 3.2);
    if (left.outOfManaFlash > 0) left.outOfManaFlash = Math.max(0, left.outOfManaFlash - dt * 1.8);

    // Scheduled step advancement after celebratory beat
    if (pendingNextStep > 0) {
      stepAdvanceTimer -= dt;
      if (stepAdvanceTimer <= 0) {
        enterStep(pendingNextStep);
      }
    }

    // Delayed cascading storm bolts on Right (Infinite powers)
    for (let i = delayedStrikes.length - 1; i >= 0; i--) {
      const ds = delayedStrikes[i];
      ds.delay -= dt;
      if (ds.delay <= 0) {
        delayedStrikes.splice(i, 1);
        const ry = Math.max(0.1, sampleField(right.heights, ds.lx, ds.lz));
        spawnLightningBolt(RIGHT_CX + ds.lx, ISLAND_CZ + ds.lz, ry, 1.15);
        carveCrater(right, ds.lx, ds.lz, { radius: 1.35, depth: 0.56, lavaCore: 0.88, killRadius: 1.02 });
        spawnRing(RIGHT_CX + ds.lx, ry + 0.08, ISLAND_CZ + ds.lz, 0.25, 1.85, [1.0, 0.46, 0.14, 0.90], 0.65);
        spawnSparks(RIGHT_CX + ds.lx, ry + 0.25, ISLAND_CZ + ds.lz, [1.0, 0.55, 0.18, 0.95], 12, 3.0, 2.8);
        triggerShake(0.16, 0.22);
      }
    }

    // Left Mana passive trickle in Scenario 0 (surviving towns regenerate mana & slowly recover faint singe)
    if (scenario === 0) {
      const livingLeft = countLivingTowns(left);
      left.mana = clamp(left.mana + livingLeft * MANA_REGEN_PER_TOWN * dt, 0, MANA_MAX);
      // Gentle healing of lightly singed edges on Left so the contrast with Right's smoking crater shines!
      let healed = false;
      for (let i = 0; i < left.scorch.length; i++) {
        if (left.scorch[i] > 0 && left.scorch[i] < 0.72) {
          left.scorch[i] = Math.max(0, left.scorch[i] - dt * 0.045);
          healed = true;
        }
        if (left.lava[i] > 0 && left.lava[i] < 0.45) {
          left.lava[i] = Math.max(0, left.lava[i] - dt * 0.12);
          healed = true;
        }
      }
      if (healed && Math.floor(time * 8) !== Math.floor((time - dt) * 8)) worldDirty = true;
    }

    // Animate settlement elastic pop-in & walking villagers on both islands
    for (const isl of [left, right]) {
      for (const s of isl.settlements) {
        if (s.popAnim < 1.0) s.popAnim = Math.min(1.0, s.popAnim + dt * 2.5);
      }

      const livingTowns = isl.settlements.filter((s) => s.alive);
      for (const v of isl.villagers) {
        const dx = v.tx - v.lx;
        const dz = v.tz - v.lz;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.14) {
          v.waitCd -= dt;
          if (v.waitCd <= 0) {
            v.waitCd = 0.5 + isl.rng() * 1.4;
            if (livingTowns.length > 0) {
              const target = livingTowns[Math.floor(isl.rng() * livingTowns.length)];
              v.tx = clamp(target.lx + (isl.rng() - 0.5) * 0.95, -2.3, 2.3);
              v.tz = clamp(target.lz + (isl.rng() - 0.5) * 0.95, -2.3, 2.3);
            } else {
              const ang = isl.rng() * Math.PI * 2;
              const rad = 0.5 + isl.rng() * 1.6;
              v.tx = Math.cos(ang) * rad;
              v.tz = Math.sin(ang) * rad;
            }
          }
        } else {
          const step = Math.min(dist, v.speed * dt);
          const nx = v.lx + (dx / dist) * step;
          const nz = v.lz + (dz / dist) * step;
          if (sampleField(isl.heights, nx, nz) > 0.14) {
            v.lx = nx;
            v.lz = nz;
            v.yaw = Math.atan2(dx, dz);
            v.walkPhase += dt * 9.5;
          } else {
            v.tx = v.lx * 0.6;
            v.tz = v.lz * 0.6;
          }
        }
      }
    }

    // Update 3D transient effects
    for (let i = bolts.length - 1; i >= 0; i--) {
      bolts[i].life -= dt;
      if (bolts[i].life <= 0) bolts.splice(i, 1);
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      e.life -= dt;
      if (e.life <= 0) {
        effects.splice(i, 1);
        continue;
      }
      if (e.kind === "spark") {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.z += e.vz * dt;
        e.vy -= 7.8 * dt;
      }
    }
    for (let i = callouts.length - 1; i >= 0; i--) {
      const c = callouts[i];
      c.life -= dt;
      c.y += dt * 0.48;
      if (c.life <= 0) callouts.splice(i, 1);
    }
  }

  // Clean pill under each island (with integrated mana bar for Left in Scenario 0!)
  function drawIslandBadge(ctx, x, y, text, color, manaFrac, cssW, cssH, minBoundX = null, maxBoundX = null) {
    ctx.save();
    const compact = cssW < 760;
    const fontPx = compact ? 9.5 : 11;
    ctx.font = `800 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const tw = ctx.measureText(text).width;
    const barW = manaFrac != null ? (compact ? 42 : 58) : 0;
    const gap = manaFrac != null ? 9 : 0;
    const pw = tw + barW + gap + 20;
    const ph = compact ? 24 : 28;
    const loX = minBoundX != null ? minBoundX : (compact ? 8 : 344);
    const hiX = (maxBoundX != null ? maxBoundX : cssW - 10) - pw;
    const px = clamp(x - pw * 0.5, loX, Math.max(loX, hiX));
    const py = clamp(y - ph * 0.5, 80, cssH - ph - 12);

    ctx.fillStyle = "rgba(10, 15, 28, 0.88)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, px + 10, py + ph * 0.5 + 0.5);

    if (manaFrac != null) {
      const bx = px + 10 + tw + gap;
      const by = py + ph * 0.5 - 4;
      ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, 8, 4);
      ctx.fill();
      const fillCol = left.outOfManaFlash > 0.1
        ? "#fbbf24"
        : (manaFrac < COST_LIGHTNING / MANA_MAX ? "#f59e0b" : "#38bdf8");
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(3, barW * clamp(manaFrac, 0, 1)), 8, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    lastLang = lang || "en";
    const pl = lastLang === "pl";
    ctx.clearRect(0, 0, cssW, cssH);

    const hideHud = document.body.classList.contains("no-hud");
    if (hideHud) return;

    // 1. Clean Top-Center Mission Pill (3 dots + single crisp action + progress bar)
    if (questStep === 1) {
      drawMissionPill(ctx, {
        step: 1,
        total: 3,
        title: pl ? `Uderz piorunem 3 razy! (${smiteCount}/${SMITE_GOAL})` : `Smite with Lightning 3×! (${smiteCount}/${SMITE_GOAL})`,
        sub: pl ? "Kliknij dowolną wyspę · Lewa ma limit many, Prawa nie" : "Click either island · Left has a mana limit, Right is infinite",
        progress: smiteCount / SMITE_GOAL,
        accent: "#38bdf8",
        cssW,
      });
    } else if (questStep === 2) {
      const pct = Math.round(flattenProgress * 100);
      drawMissionPill(ctx, {
        step: 2,
        total: 3,
        title: pl ? `Przeciągnij, aby spłaszczyć wzgórza! (${pct}%)` : `Drag to Flatten the Hills! (${pct}%)`,
        sub: pl ? "Lewa buduje osady i zamek · Prawa ignoruje płaski teren" : "Left blooms with towns & Castle · Right ignores flat land",
        progress: flattenProgress,
        accent: "#4ade80",
        cssW,
      });
    } else {
      drawMissionPill(ctx, {
        step: 3,
        total: 3,
        title: pl ? "Swobodna piaskownica · Zmień zasady [T]" : "Free Mirror Sandbox · Swap Rules [T]",
        sub: scenario === 0
          ? (pl ? "Zasady A/B: Limit Many (Lewa) vs ∞ Moce (Prawa)" : "A/B Rules: Mana Limit (Left) vs Infinite Powers (Right)")
          : (pl ? "Zasady A/B: Płaski teren = Miasta (Lewa) vs Ignorowany (Prawa)" : "A/B Rules: Flatness = Economy (Left) vs Ignored (Right)"),
        accent: "#facc15",
        done: true,
        cssW,
      });
    }

    // 2. Two Crisp Minimal Badges Floating Cleanly Below Both Islands
    const leftTowns = countLivingTowns(left);
    const rightTowns = countLivingTowns(right);
    const rightRuined = calcRuinedPct(right);

    const lp = projectToScreen(viewProj, LEFT_CX, 0.0, ISLAND_CZ + 3.85, cssW, cssH);
    const mp = projectToScreen(viewProj, 0.0, 0.0, ISLAND_CZ + 3.85, cssW, cssH);
    const rp = projectToScreen(viewProj, RIGHT_CX, 0.0, ISLAND_CZ + 3.85, cssW, cssH);
    const splitX = mp ? mp.x : cssW * 0.62;

    if (lp) {
      const lText = scenario === 0
        ? (pl ? `LEWA · LIMIT MANY · ${leftTowns} OSAD ✓` : `LEFT · MANA LIMIT · ${leftTowns} TOWNS ✓`)
        : (pl ? `LEWA · PŁASKIE = MIASTA · ${leftTowns} OSAD ✓` : `LEFT · FLATNESS = ECONOMY · ${leftTowns} TOWNS ✓`);
      const cardEl = document.querySelector(".card");
      const cardRight = (!cardEl || cardEl.classList.contains("is-collapsed") || document.body.classList.contains("no-hud") || cssW < 760)
        ? 10
        : Math.round(cardEl.getBoundingClientRect().right) + 10;
      drawIslandBadge(
        ctx,
        lp.x,
        lp.y,
        lText,
        "#4ade80",
        scenario === 0 ? left.mana / MANA_MAX : null,
        cssW,
        cssH,
        cardRight,
        Math.max(cardRight + 190, splitX - 6)
      );
    }
    if (rp) {
      const rText = scenario === 0
        ? (rightRuined >= 15
            ? (pl ? `PRAWA · ∞ MOCE · KRATER ${rightRuined}% ✗` : `RIGHT · INFINITE · CRATER ✗`)
            : (pl ? `PRAWA · ∞ MOCE · ${rightTowns} OSAD` : `RIGHT · INFINITE · ${rightTowns} TOWNS`))
        : (pl ? `PRAWA · IGNOROWANE · ${rightTowns <= 2 ? "PUSTO ✗" : `${rightTowns} OSAD ✗`}` : `RIGHT · IGNORED · ${rightTowns <= 2 ? "BARREN ✗" : `${rightTowns} TOWNS ✗`}`);
      drawIslandBadge(
        ctx,
        rp.x,
        rp.y,
        rText,
        "#fb7185",
        null,
        cssW,
        cssH,
        splitX + 6,
        cssW - 10
      );
    }

    // 3. Transient World Callouts ("OUT OF MANA!", "★ CASTLE BUILT!", etc.)
    for (const c of callouts) {
      const sp = projectToScreen(viewProj, c.x, c.y, c.z, cssW, cssH);
      if (!sp) continue;
      ctx.save();
      ctx.globalAlpha = clamp(c.life / 0.35, 0, 1);
      drawWorldPill(ctx, sp.x, sp.y, pl ? c.pl : c.en, c.color, cssW, cssH, cssW < 760 ? 9 : 10.5);
      ctx.restore();
    }

    drawBanner(ctx, bannerText, bannerColor, bannerTimer, cssW);
  }

  function getControls(lang) {
    const pl = lang === "pl";
    if (questStep === 1) {
      return [
        {
          id: "tool-lightning",
          label: pl ? "⚡ Piorun (Kliknij wyspę)" : "⚡ Lightning (Click Island)",
          pressed: true,
        },
        {
          id: "skip-sandbox",
          label: pl ? "Pomiń do piaskownicy" : "Skip to Sandbox",
          pressed: false,
        },
      ];
    }
    if (questStep === 2) {
      return [
        {
          id: "tool-flatten",
          label: pl ? "⛰ Spłaszcz wzgórza (Przeciągnij)" : "⛰ Flatten Hills (Drag)",
          pressed: true,
        },
        {
          id: "skip-sandbox",
          label: pl ? "Pomiń do piaskownicy" : "Skip to Sandbox",
          pressed: false,
        },
      ];
    }
    // Step 3 / Sandbox — ONLY 5 crisp buttons!
    return [
      {
        id: "toggle-scenario",
        label: scenario === 0
          ? (pl ? "Zasady: Mana / Płaskie [T]" : "Rules: Mana / Flatness [T]")
          : (pl ? "Zasady: Płaskie / Mana [T]" : "Rules: Flatness / Mana [T]"),
        pressed: scenario === 1,
      },
      {
        id: "tool-lightning",
        label: pl ? "⚡ Piorun" : "⚡ Lightning",
        pressed: tool === "lightning",
      },
      {
        id: "tool-flatten",
        label: pl ? "⛰ Spłaszcz" : "⛰ Flatten",
        pressed: tool === "flatten",
      },
      {
        id: "tool-volcano",
        label: pl ? "🌋 Wulkan" : "🌋 Volcano",
        pressed: tool === "volcano",
      },
      {
        id: "reset-sandbox",
        label: pl ? "↺ Reset" : "↺ Reset",
        pressed: false,
      },
    ];
  }

  function onAction(id) {
    if (id === "skip-sandbox") {
      enterStep(3);
      setBanner(
        "SANDBOX UNLOCKED · SWAP RULES [T] OR TRY LIGHTNING, FLATTEN & VOLCANO!",
        "PIASKOWNICA ODBLOKOWANA · ZMIEŃ ZASADY [T] LUB WYBIERZ MOC!",
        "#facc15",
        2.2
      );
      return;
    }
    if (id === "toggle-scenario") {
      if (questStep < 3) questStep = 3;
      scenario = scenario === 0 ? 1 : 0;
      tool = scenario === 1 ? "flatten" : "lightning";
      initTwinIslands(scenario);
      audio?.ruleSwitch?.(scenario === 0);
      setBanner(
        scenario === 0
          ? "RULES: MANA LIMIT (LEFT) vs INFINITE POWERS (RIGHT)"
          : "RULES: FLATNESS = ECONOMY (LEFT) vs FLATNESS IGNORED (RIGHT)",
        scenario === 0
          ? "ZASADY: LIMIT MANY (LEWA) vs ∞ MOCE (PRAWA)"
          : "ZASADY: PŁASKI TEREN = MIASTA (LEWA) vs IGNOROWANY (PRAWA)",
        scenario === 0 ? "#38bdf8" : "#4ade80",
        2.2
      );
      requestHudRefresh?.();
      return;
    }
    if (id === "tool-lightning") {
      tool = "lightning";
      audio?.wallClick?.(false);
      requestHudRefresh?.();
      return;
    }
    if (id === "tool-flatten") {
      tool = "flatten";
      audio?.wallClick?.(false);
      requestHudRefresh?.();
      return;
    }
    if (id === "tool-volcano") {
      if (questStep < 3) questStep = 3;
      tool = "volcano";
      audio?.wallClick?.(false);
      requestHudRefresh?.();
      return;
    }
    if (id === "reset-sandbox") {
      initTwinIslands(scenario);
      audio?.ruleSwitch?.(true);
      requestHudRefresh?.();
    }
  }

  // Boot directly into Step 1
  initTwinIslands(0);

  return {
    defaultCam,
    reset,
    getActions: getControls,
    getControls,
    onAction,
    getCameraOverride(cam) {
      if (shakeTimer <= 0) return null;
      const m = shakeMag * clamp(shakeTimer / 0.35, 0, 1);
      return {
        targetX: cam.targetX + Math.sin(time * 58) * m,
        targetY: cam.targetY + Math.cos(time * 67) * m * 0.65,
      };
    },
    onKeyDown(code, repeat) {
      if (repeat) return;
      if (code === "KeyT") {
        onAction("toggle-scenario");
      } else if (code === "Digit1") {
        if (questStep === 3) onAction("tool-lightning");
      } else if (code === "Digit2") {
        if (questStep === 3) onAction("tool-flatten");
      } else if (code === "Digit3") {
        if (questStep === 3) onAction("tool-volcano");
      } else if (code === "Space") {
        if (tool === "lightning") castLightning(cursor.lx, cursor.lz, cursor.side);
        else if (tool === "volcano") castVolcano(cursor.lx, cursor.lz, cursor.side);
        else if (tool === "flatten") {
          applyFlattenBrush(cursor.lx, cursor.lz, 0.55, cursor.side);
          audio?.wallClick?.(true);
        }
        requestHudRefresh?.();
      }
    },
    onPointerDown({ world, button }) {
      if (button != null && button !== 0) return false;
      const hit = pickIslandPoint(world);
      if (!hit) return false;

      cursor.side = hit.side;
      cursor.lx = hit.lx;
      cursor.lz = hit.lz;
      cursor.hovering = true;

      if (tool === "flatten") {
        cursor.flattenActive = true;
        cursor.lastDragLx = hit.lx;
        cursor.lastDragLz = hit.lz;
        applyFlattenBrush(hit.lx, hit.lz, 0.42, hit.side);
        audio?.wallClick?.(true);
        return true; // Claim drag so camera does NOT orbit while flattening hills!
      }
      return false;
    },
    onPointerMove({ world, down, claimed }) {
      const clampSide = cursor.flattenActive && down && claimed ? cursor.side : null;
      const hit = pickIslandPoint(world, clampSide);
      if (hit) {
        cursor.side = hit.side;
        cursor.lx = hit.lx;
        cursor.lz = hit.lz;
        cursor.hovering = true;

        if (cursor.flattenActive && down && claimed && tool === "flatten") {
          const dist = Math.hypot(hit.lx - cursor.lastDragLx, hit.lz - cursor.lastDragLz);
          const steps = Math.max(1, Math.min(6, Math.ceil(dist / 0.28)));
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const sx = lerp(cursor.lastDragLx, hit.lx, t);
            const sz = lerp(cursor.lastDragLz, hit.lz, t);
            applyFlattenBrush(sx, sz, 0.30, hit.side);
          }
          cursor.lastDragLx = hit.lx;
          cursor.lastDragLz = hit.lz;
        }
      } else {
        cursor.hovering = false;
      }
    },
    onPointerUp() {
      cursor.flattenActive = false;
    },
    onClickWorld(world, { button } = {}) {
      if (button != null && button !== 0) return;
      const hit = pickIslandPoint(world);
      if (!hit) return;
      if (tool === "lightning") {
        castLightning(hit.lx, hit.lz, hit.side);
      } else if (tool === "volcano") {
        castVolcano(hit.lx, hit.lz, hit.side);
      } else if (tool === "flatten") {
        applyFlattenBrush(hit.lx, hit.lz, 0.48, hit.side);
        audio?.wallClick?.(true);
      }
      requestHudRefresh?.();
    },
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      lastCam = { ...cam };
      lastCssW = cssW;
      lastCssH = cssH;

      if (worldDirty) rebuildWorld();

      const meshes = [];

      // 1. Populate both islands with handcrafted pines, cottages, castles & walking villagers!
      for (const isl of [left, right]) {
        // Pine groves
        for (const t of isl.trees) {
          if (!t.alive) continue;
          const y = sampleField(isl.heights, t.lx, t.lz);
          if (y < 0.14) continue;
          const sc = sampleField(isl.scorch, t.lx, t.lz);
          const tint = sc > 0.22 ? [0.46, 0.34, 0.18, clamp(sc * 0.7, 0, 0.65)] : [1, 1, 1, 0];
          meshes.push({
            gpu: t.bright ? pineBrightGpu : pineDarkGpu,
            x: isl.cx + t.lx,
            y: y - 0.04,
            z: ISLAND_CZ + t.lz,
            yaw: t.yaw,
            scale: t.scale,
            animMode: 0,
            tint,
          });
        }

        // Storybook cottages & soaring Castles (with waving pennant!)
        for (const s of isl.settlements) {
          if (!s.alive) continue;
          const y = sampleField(isl.heights, s.lx, s.lz);
          if (y < 0.06) continue;
          // Elastic pop-in bounce when newly constructed
          const pop = s.popAnim >= 1.0
            ? 1.0
            : (s.popAnim < 0.72
                ? lerp(0.05, 1.18, s.popAnim / 0.72)
                : lerp(1.18, 1.0, (s.popAnim - 0.72) / 0.28));

          if (s.isCastle) {
            meshes.push({
              gpu: castleGpu,
              x: isl.cx + s.lx,
              y: y - 0.05,
              z: ISLAND_CZ + s.lz,
              yaw: s.yaw,
              scale: 0.64 * pop,
              animMode: 3,
              pivot: [0, 2.48, 0],
              animA: Math.sin(time * 3.4 + (isl.side === "left" ? 0 : 1.2)) * 0.30,
            });
          } else {
            meshes.push({
              gpu: cottageGpu,
              x: isl.cx + s.lx,
              y: y - 0.04,
              z: ISLAND_CZ + s.lz,
              yaw: s.yaw,
              scale: 0.62 * pop,
              animMode: 0,
            });
          }
        }

        // Articulated tiny worshippers walking between houses (animMode: 2)
        for (const v of isl.villagers) {
          const y = sampleField(isl.heights, v.lx, v.lz);
          if (y < 0.08) continue;
          meshes.push({
            gpu: villagerGpu,
            x: isl.cx + v.lx,
            y: y - 0.01,
            z: ISLAND_CZ + v.lz,
            yaw: v.yaw,
            scale: 0.36,
            animMode: 2,
            animA: v.walkPhase,
            animB: 1.0,
          });
        }
      }

      // 2. TWO Synchronized Golden God Hands hovering symmetrically over BOTH islands!
      const bob = Math.sin(time * 3.4) * 0.11;
      const hoverLift = cursor.flattenActive ? 0.92 : (1.82 + bob - cursor.strikeAnim * 0.55);
      const handPitch = cursor.flattenActive ? 0.06 : (0.28 + cursor.strikeAnim * 0.44);

      const lyHand = Math.max(0.4, sampleField(left.heights, cursor.lx, cursor.lz)) + hoverLift;
      const ryHand = Math.max(0.4, sampleField(right.heights, cursor.lx, cursor.lz)) + hoverLift;

      meshes.push({
        gpu: handGoldGpu,
        x: LEFT_CX + cursor.lx,
        y: lyHand,
        z: ISLAND_CZ + cursor.lz,
        yaw: 0.22,
        scale: 1.08,
        animMode: 5,
        pivot: [0, 0, -0.35],
        animA: handPitch,
        alpha: cursor.side === "left" ? 1.0 : 0.88,
      });
      meshes.push({
        gpu: handMirrorGpu,
        x: RIGHT_CX + cursor.lx,
        y: ryHand,
        z: ISLAND_CZ + cursor.lz,
        yaw: -0.22,
        scale: 1.08,
        animMode: 5,
        pivot: [0, 0, -0.35],
        animA: handPitch,
        alpha: cursor.side === "right" ? 1.0 : 0.88,
      });

      const { viewProj, basis } = studio.drawFrame(w, h, cam, {
        time,
        meshes,
        buildFx(fx, curBasis) {
          // 1. Subtle shimmering golden water divider line down x = 0
          const zStops = [-3.3, -1.65, 0.2, 2.05, 3.7];
          fx.beam(0, OCEAN_Y + 0.05, -3.5, 0, OCEAN_Y + 0.05, 3.9, 0.09, [1.0, 0.86, 0.42, 0.48], 4);
          for (const z of zStops) {
            const p = 0.24 + Math.sin(time * 2.6 + z) * 0.04;
            fx.ringXZ(0, OCEAN_Y + 0.05, z, p, [1.0, 0.88, 0.46, 0.56]);
          }

          // 2. Pulsing Guided Target Rings for Step 1 (Lightning) and Step 2 (Flatten Hills)
          if (questStep === 1 && pendingNextStep === 0) {
            const pulse = 1.0 + Math.sin(time * 4.8) * 0.12;
            for (const isl of [left, right]) {
              const gy = Math.max(0.2, sampleField(isl.heights, 0, 0)) + 0.12;
              fx.ringXZ(isl.cx, gy, ISLAND_CZ, 1.38 * pulse, [0.30, 0.92, 1.0, 0.85]);
              fx.ringXZ(isl.cx, gy + 0.02, ISLAND_CZ, 0.86 * (2.05 - pulse), [0.65, 0.98, 1.0, 0.58]);
            }
          } else if (questStep === 2 && pendingNextStep === 0) {
            const pulse = 1.0 + Math.sin(time * 4.2) * 0.10;
            for (const isl of [left, right]) {
              const gy = Math.max(0.4, sampleField(isl.heights, 0, 0)) + 0.10;
              fx.ringXZ(isl.cx, gy, ISLAND_CZ, 1.55 * pulse, [0.34, 0.96, 0.56, 0.86]);
              fx.ringXZ(isl.cx, gy + 0.02, ISLAND_CZ, 0.95, [1.0, 0.86, 0.34, 0.62]);
            }
          }

          // 3. Mirrored Ground Reticle Rings under BOTH God Hands
          const reticleCol = tool === "lightning"
            ? [0.32, 0.92, 1.0, 0.85]
            : (tool === "flatten" ? [0.36, 0.96, 0.58, 0.88] : [1.0, 0.44, 0.14, 0.88]);
          const reticleRad = tool === "flatten" ? 1.38 : 0.72;
          for (const isl of [left, right]) {
            const gy = Math.max(0.12, sampleField(isl.heights, cursor.lx, cursor.lz)) + 0.08;
            fx.ringXZ(isl.cx + cursor.lx, gy, ISLAND_CZ + cursor.lz, reticleRad, reticleCol);
          }

          // 4. Shimmering Parabolic Mirror Sync Arc bridging both God Hands
          if (syncArc.timer > 0) {
            const frac = clamp(syncArc.timer / syncArc.maxTimer, 0, 1);
            const ly = Math.max(0.4, sampleField(left.heights, syncArc.lx, syncArc.lz)) + 1.85;
            const ry = Math.max(0.4, sampleField(right.heights, syncArc.lx, syncArc.lz)) + 1.85;
            const fromLeft = syncArc.fromSide !== "right";
            const ax = (fromLeft ? LEFT_CX : RIGHT_CX) + syncArc.lx;
            const ay = fromLeft ? ly : ry;
            const az = ISLAND_CZ + syncArc.lz;
            const bx = (fromLeft ? RIGHT_CX : LEFT_CX) + syncArc.lx;
            const by = fromLeft ? ry : ly;
            const bz = ISLAND_CZ + syncArc.lz;
            const lift = 2.15;
            const segs = 12;
            for (let i = 0; i < segs; i++) {
              const t0 = i / segs;
              const t1 = (i + 1) / segs;
              const x0 = lerp(ax, bx, t0);
              const y0 = lerp(ay, by, t0) + 4 * t0 * (1 - t0) * lift;
              const z0 = lerp(az, bz, t0);
              const x1 = lerp(ax, bx, t1);
              const y1 = lerp(ay, by, t1) + 4 * t1 * (1 - t1) * lift;
              const z1 = lerp(az, bz, t1);
              fx.beam(x0, y0, z0, x1, y1, z1, 0.14, [syncArc.col[0], syncArc.col[1], syncArc.col[2], frac * 0.90], 0);
            }
            const tp = clamp((1 - frac) * 1.35, 0, 1);
            fx.billboard(
              lerp(ax, bx, tp),
              lerp(ay, by, tp) + 4 * tp * (1 - tp) * lift,
              lerp(az, bz, tp),
              0.30 * frac + 0.10,
              curBasis.right,
              curBasis.up,
              [1.0, 0.92, 0.56, 0.95],
              2
            );
          }

          // 5. Jagged 3D Forked Lightning Bolts (camera-proof crossed ribbon + electric joint glow!)
          for (const b of bolts) {
            const a = clamp(b.life / b.maxLife, 0, 1);
            for (let i = 0; i < b.pts.length - 1; i++) {
              const p0 = b.pts[i];
              const p1 = b.pts[i + 1];
              fx.beam(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], b.width * (0.65 + 0.5 * a), [0.88, 0.98, 1.0, a * 0.98], 0);
              fx.beam(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], b.width * 2.2, [0.24, 0.78, 1.0, a * 0.44], 0);
              // Volumetric electric node + midpoint orb guarantees vivid thickness from every yaw
              const mx = (p0[0] + p1[0]) * 0.5;
              const my = (p0[1] + p1[1]) * 0.5;
              const mz = (p0[2] + p1[2]) * 0.5;
              fx.billboard(mx, my, mz, b.width * 1.45, curBasis.right, curBasis.up, [0.58, 0.94, 1.0, a * 0.75], 2);
              fx.billboard(p1[0], p1[1], p1[2], b.width * 1.35, curBasis.right, curBasis.up, [0.90, 0.99, 1.0, a * 0.85], 2);
            }
            for (const fk of b.forks) {
              for (let i = 0; i < fk.length - 1; i++) {
                fx.beam(fk[i][0], fk[i][1], fk[i][2], fk[i + 1][0], fk[i + 1][1], fk[i + 1][2], b.width * 0.70, [0.55, 0.92, 1.0, a * 0.80], 0);
                fx.billboard(fk[i + 1][0], fk[i + 1][1], fk[i + 1][2], b.width * 0.95, curBasis.right, curBasis.up, [0.65, 0.95, 1.0, a * 0.65], 2);
              }
            }
            const gnd = b.pts[b.pts.length - 1];
            fx.billboard(gnd[0], gnd[1] + 0.16, gnd[2], 0.92 * a, curBasis.right, curBasis.up, [0.85, 0.97, 1.0, a * 0.95], 2);
          }

          // 6. Rising Volcanic Smoke & Glowing Ember Plumes from Molten Craters!
          for (const isl of [left, right]) {
            for (let iz = 2; iz < GRID_N - 1; iz += 2) {
              for (let ix = 2; ix < GRID_N - 1; ix += 2) {
                const k = vIdx(ix, iz);
                if (isl.lava[k] < 0.42) continue;
                const p = gridToLocal(ix, iz);
                const wx = isl.cx + p.lx;
                const wz = ISLAND_CZ + p.lz;
                const wy = isl.heights[k];
                for (let m = 0; m < 2; m++) {
                  const phase = (time * 0.52 + m * 0.5 + ix * 0.17 + iz * 0.29) % 1.0;
                  const driftX = Math.sin(phase * 4.0 + ix) * 0.20 * phase;
                  const driftZ = Math.cos(phase * 3.4 + iz) * 0.18 * phase;
                  const fade = (1 - phase) * smoothstep(0.0, 0.16, phase);
                  const isEmber = phase < 0.34;
                  const col = isEmber
                    ? [1.0, 0.46, 0.10, fade * 0.82]
                    : [0.22, 0.19, 0.20, fade * 0.46];
                  fx.billboard(
                    wx + driftX,
                    wy + 0.22 + phase * 1.95,
                    wz + driftZ,
                    isEmber ? 0.16 + phase * 0.18 : 0.22 + phase * 0.34,
                    curBasis.right,
                    curBasis.up,
                    col,
                    2
                  );
                }
              }
            }
          }

          // 7. Transient Rings & Sparks
          for (const e of effects) {
            const t = 1 - clamp(e.life / e.maxLife, 0, 1);
            const alpha = (1 - t) * e.col[3];
            if (e.kind === "ring") {
              fx.ringXZ(e.x, e.y, e.z, lerp(e.rad0, e.rad1, t), [e.col[0], e.col[1], e.col[2], alpha]);
            } else if (e.kind === "spark") {
              fx.billboard(e.x, e.y, e.z, e.size * (1 - t * 0.35), curBasis.right, curBasis.up, [e.col[0], e.col[1], e.col[2], alpha], 2);
            }
          }
        },
      });

      lastViewProj = viewProj;
      lastBasis = basis;

      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      return {
        scenario,
        tool,
        leftRuinedPct: calcRuinedPct(left),
        rightRuinedPct: calcRuinedPct(right),
        leftSettlements: countLivingTowns(left),
        rightSettlements: countLivingTowns(right),
        leftMana: Number(left.mana.toFixed(1)),
        questStep,
      };
    },
  };
}

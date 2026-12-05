// Entry #50: Parallel God Universes — Mana Price Ladder vs Free Infinite Powers
// Two sculpted organic islands side by side driven by a single synchronized God Hand:
// Step 1: Cast 3 Powers (Volcano 30) — Mana Limit vs Free Infinite Crater
// Step 2: Charge Up & Unleash ARMAGEDDON (52 Mana) — Settled-Town Mana Regen & Earned Finale
// Step 3: Swap Sides [T] · Full Escalating Ladder Sandbox (Quake 10 · Swamp 18 · Volcano 30 · Armageddon 52)

import { clamp, lerp, smoothstep, screenRayToPlaneY } from "../../gl-utils.js";
import {
  createStudioRenderer,
  pushBox,
  projectToScreen,
  drawWorldPill,
  drawBanner,
  drawMissionPill,
} from "../../studio-gl.js?v=29";
import {
  buildCottageMesh,
  buildCastleMesh,
  buildPineMesh,
  buildVillagerMesh,
  buildGodHandMesh,
  pushSculptedIsland,
  pushEndlessOcean,
} from "../../god-diorama.js?v=29";

const LEFT_CX = -4.2;
const RIGHT_CX = 4.2;
const ISLAND_CZ = 0.2;
const ISLAND_SIZE = 7.4;
const ISLAND_RAD = 3.55;
const GRID_N = 18;
const VERTS_SIDE = GRID_N + 1;
const CELL_STEP = ISLAND_SIZE / GRID_N;
const OCEAN_Y = -0.04;

// Demo-scaled Mana Economy & Escalating Price Ladder Constants
const MANA_START = 34;          // [H] Start above Volcano (30) so Click 1 fires on both islands, Clicks 2-3 hit the mana gate
const MANA_MAX = 60;            // [H] Compact bar cap so Armageddon (52) reads as a dramatic near-full pinnacle
const MANA_REGEN_PER_TOWN = 0.65; // [H] Passive mana/sec per living settled town (6 towns = 3.9/s -> 34->52 in ~4.6s)
const TOWN_INSPIRE_BONUS = 5;   // [H] Optional mana surge when clicking a living town while charging Armageddon in Step 2
const STEP1_CAST_GOAL = 3;      // [H] 3 clicks in Step 1: 1st Volcano fires on both, 2nd & 3rd contrast refusal vs crater

// 4 Escalating Ladder Powers (all demo-scaled [H] costs & radii)
const COST_QUAKE = 10;          // [H]
const COST_SWAMP = 18;          // [H]
const COST_VOLCANO = 30;        // [H]
const COST_ARMAGEDDON = 52;     // [H]

const POWERS = {
  quake: {
    id: "quake",
    cost: COST_QUAKE,           // [H]
    en: "Quake",
    pl: "Trzęsienie",
    shortEn: "QUAKE",
    shortPl: "TRZĘS",
    color: "#f59e0b",
    fxCol: [0.96, 0.72, 0.26, 0.94],
    reticleRad: 0.96,
  },
  swamp: {
    id: "swamp",
    cost: COST_SWAMP,           // [H]
    en: "Swamp",
    pl: "Bagno",
    shortEn: "SWAMP",
    shortPl: "BAGNO",
    color: "#a855f7",
    fxCol: [0.64, 0.36, 0.96, 0.92],
    reticleRad: 1.18,
  },
  volcano: {
    id: "volcano",
    cost: COST_VOLCANO,         // [H]
    en: "Volcano",
    pl: "Wulkan",
    shortEn: "VOLC",
    shortPl: "WULK",
    color: "#fb923c",
    fxCol: [1.0, 0.44, 0.14, 0.96],
    reticleRad: 1.24,
  },
  armageddon: {
    id: "armageddon",
    cost: COST_ARMAGEDDON,      // [H]
    en: "Armageddon",
    pl: "Armagedon",
    shortEn: "ARMA ★",
    shortPl: "ARMA ★",
    color: "#facc15",
    fxCol: [1.0, 0.86, 0.28, 0.98],
    reticleRad: 1.68,
  },
};

const LADDER_ORDER = [POWERS.quake, POWERS.swamp, POWERS.volcano, POWERS.armageddon];

// Base sunlit sky & incandescent Armageddon sky palette
const SKY_BASE = {
  top: [0.20, 0.48, 0.84],
  mid: [0.46, 0.74, 0.92],
  bot: [0.76, 0.88, 0.94],
  fog: [0.75, 0.87, 0.93],
  ambLow: [0.24, 0.28, 0.38],
  ambHigh: [0.62, 0.72, 0.84],
};
const SKY_ARMA = {
  top: [0.68, 0.36, 0.10],
  mid: [0.98, 0.68, 0.22],
  bot: [1.00, 0.92, 0.58],
  fog: [0.96, 0.78, 0.42],
  ambLow: [0.48, 0.34, 0.18],
  ambHigh: [0.98, 0.86, 0.56],
};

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

function lerpVec3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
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

// Organic island silhouette radius modulation (smooth coves & headlands)
function coastRadiusAt(angle) {
  return (
    3.12 +
    0.24 * Math.sin(angle * 2.0 + 0.5) +
    0.16 * Math.cos(angle * 3.0 - 0.8) +
    0.10 * Math.sin(angle * 5.0 + 1.4)
  );
}

// Lush central plateau town + gentle scenic coastal hills
function generateTownHeight(lx, lz) {
  const r = Math.hypot(lx, lz);
  const ang = Math.atan2(lz, lx);
  const coastR = coastRadiusAt(ang);
  const norm = r / coastR;
  if (norm >= 1.24) return -0.78;

  const baseBowl = smoothstep(1.14, 0.52, norm) * 0.96;
  const beachShelf = smoothstep(1.04, 0.78, norm) * 0.14;
  const hillNW = Math.exp(-((lx + 1.55) ** 2 + (lz + 1.35) ** 2) / 1.45) * 0.72;
  const hillNE = Math.exp(-((lx - 1.55) ** 2 + (lz + 1.25) ** 2) / 1.50) * 0.68;
  const hillW = Math.exp(-((lx + 1.85) ** 2 + (lz - 0.65) ** 2) / 1.35) * 0.44;
  const hillE = Math.exp(-((lx - 1.80) ** 2 + (lz - 0.75) ** 2) / 1.35) * 0.42;
  const micro = Math.sin(lx * 1.45 + 0.4) * Math.cos(lz * 1.35 - 0.2) * 0.045;
  const raw = -0.68 + (baseBowl + beachShelf + hillNW + hillNE + hillW + hillE + micro) * 1.52;
  const centerMask = smoothstep(1.55, 0.45, r);
  return lerp(raw, 0.92 + micro * 0.45, centerMask * 0.72);
}

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  const studio = createStudioRenderer(gl, {
    skyTop: SKY_BASE.top,
    skyMid: SKY_BASE.mid,
    skyBot: SKY_BASE.bot,
    fogColor: SKY_BASE.fog,
    fogStart: 25,
    fogEnd: 65,
    lightDir: [0.46, 0.84, 0.34],
    ambLow: SKY_BASE.ambLow,
    ambHigh: SKY_BASE.ambHigh,
    orthoHalf: 15.5,
    lightPos: [7.5, 19.5, 7.2],
    lightTarget: [0, 0, 0.2],
    maxWorldVerts: 42000,
    maxFxVerts: 24000,
  });

  // Upload Blender 5.2.3 LTS meshes (one handle per mesh for automatic WebGL2 instancing!)
  const cottageGpu = studio.uploadMesh(buildCottageMesh([0.22, 0.56, 0.96]));
  const castleGpu = studio.uploadMesh(buildCastleMesh([0.22, 0.56, 0.96]));
  const pineGpu = studio.uploadMesh(buildPineMesh());
  const villagerBlueGpu = studio.uploadMesh(buildVillagerMesh([0.22, 0.60, 0.98]));
  const villagerRedGpu = studio.uploadMesh(buildVillagerMesh([0.92, 0.24, 0.28]));
  const handGoldGpu = studio.uploadMesh(buildGodHandMesh());

  const defaultCam = {
    yaw: 0.0,
    pitch: 0.64,
    dist: 21.4,
    targetX: -3.7,
    targetY: 0.25,
    targetZ: 0.6,
    fovDeg: 40,
    portraitTargetX: 0,
    portraitScale: 1.22,
    portraitMaxBoost: 2.30,
  };

  // Core progression & A/B rule state
  let questStep = 1;           // 1 = Cast 3 Volcanoes, 2 = Charge & Unleash Armageddon (52), 3 = Swap Sides [T] Sandbox
  let designedSide = "left";   // "left" | "right" — toggled with [T] to prove the rule causes the outcome
  let tool = "volcano";        // "quake" | "swamp" | "volcano" | "armageddon"
  let step1Casts = 0;
  let armageddonTriggered = false;
  let armageddonReadyAnnounced = false;
  let stepAdvanceTimer = 0;
  let pendingNextStep = 0;

  let time = 0;
  let worldDirty = true;
  let lastLang = "en";
  let shakeTimer = 0;
  let shakeMag = 0;
  let armageddonSky = 0;       // 0..1 incandescent sky flash during Armageddon climax
  let armageddonClashTimer = 0;

  let bannerText = "";
  let bannerColor = "#38bdf8";
  let bannerTimer = 0;

  function setBanner(en, pl, color = "#38bdf8", dur = 2.5) {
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
  };

  const syncArc = {
    timer: 0,
    maxTimer: 0.72,
    lx: 0,
    lz: 0,
    fromSide: "left",
    col: [1.0, 0.54, 0.20, 0.94],
  };

  // FX queues
  let bolts = [];          // 3D jagged lightning / golden champion bolts
  let effects = [];        // rings, sparks, sky beams
  let callouts = [];       // floating 3D-projected pills
  let delayedEvents = [];  // cascading infinite-power eruptions & Armageddon volleys

  let left = null;
  let right = null;

  function isDesigned(isl) {
    return isl.side === designedSide;
  }
  function getDesignedIsland() {
    return designedSide === "left" ? left : right;
  }
  function getBrokenIsland() {
    return designedSide === "left" ? right : left;
  }

  function createIsland(side) {
    const cx = side === "left" ? LEFT_CX : RIGHT_CX;
    const heights = new Float32Array(VERTS_SIDE * VERTS_SIDE);
    const baseHeights = new Float32Array(VERTS_SIDE * VERTS_SIDE);
    const scorch = new Float32Array(VERTS_SIDE * VERTS_SIDE);
    const lava = new Float32Array(VERTS_SIDE * VERTS_SIDE);
    const swamp = new Float32Array(VERTS_SIDE * VERTS_SIDE);

    let initialLandVerts = 0;
    for (let iz = 0; iz <= GRID_N; iz++) {
      for (let ix = 0; ix <= GRID_N; ix++) {
        const { lx, lz } = gridToLocal(ix, iz);
        const h = generateTownHeight(lx, lz);
        const k = vIdx(ix, iz);
        heights[k] = h;
        baseHeights[k] = h;
        if (h > 0.08) initialLandVerts++;
      }
    }

    const rng = mulberry32(7331);
    // 6 thriving settlements (1 central Castle + 5 surrounding Cottages)
    const townLayout = [
      { lx: 0.0, lz: -0.08, isCastle: true, yaw: 0.05 },
      { lx: -1.12, lz: -0.62, isCastle: false, yaw: 0.55 },
      { lx: 1.10, lz: -0.56, isCastle: false, yaw: -0.62 },
      { lx: -1.16, lz: 0.62, isCastle: false, yaw: 1.08 },
      { lx: 1.14, lz: 0.64, isCastle: false, yaw: -1.12 },
      { lx: 0.02, lz: 1.24, isCastle: false, yaw: 0.12 },
    ];
    const settlements = townLayout.map((spec) => ({
      lx: spec.lx,
      lz: spec.lz,
      isCastle: spec.isCastle,
      yaw: spec.yaw,
      popAnim: 1.0,
      alive: true,
      inspireFlash: 0,
    }));

    // Lush pine groves on surrounding hills
    const trees = [];
    for (let i = 0; i < 64; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = 1.62 + rng() * 1.24;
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
      if (trees.length >= 22) break;
    }

    // Blue faithful villagers strolling between settlements
    const villagers = [];
    for (let i = 0; i < 8; i++) {
      const home = settlements[i % settlements.length];
      villagers.push({
        team: "blue",
        lx: home.lx + (rng() - 0.5) * 0.48,
        lz: home.lz + (rng() - 0.5) * 0.48,
        tx: home.lx,
        tz: home.lz,
        yaw: rng() * Math.PI * 2,
        walkPhase: rng() * Math.PI * 2,
        waitCd: rng() * 0.8,
        speed: 0.52 + rng() * 0.22,
        champion: false,
        sink: 0,
        alive: true,
      });
    }

    // 4 Red rival raiders prowling the outer hills (swallowed by Swamp, routed by Armageddon!)
    const raiderSpawns = [
      [-1.78, -1.25],
      [1.76, -1.18],
      [-1.85, 1.05],
      [1.82, 1.08],
    ];
    for (const [rx, rz] of raiderSpawns) {
      villagers.push({
        team: "red",
        lx: rx,
        lz: rz,
        tx: rx * 0.75,
        tz: rz * 0.75,
        yaw: Math.atan2(-rx, -rz),
        walkPhase: rng() * Math.PI * 2,
        waitCd: 0.4 + rng() * 0.8,
        speed: 0.56 + rng() * 0.16,
        champion: false,
        sink: 0,
        alive: true,
      });
    }

    return {
      side,
      cx,
      heights,
      baseHeights,
      scorch,
      lava,
      swamp,
      initialLandVerts: Math.max(1, initialLandVerts),
      settlements,
      trees,
      villagers,
      mana: MANA_START,
      rng,
      outOfManaFlash: 0,
    };
  }

  function initTwinIslands() {
    left = createIsland("left");
    right = createIsland("right");
    bolts = [];
    effects = [];
    callouts = [];
    delayedEvents = [];
    syncArc.timer = 0;
    armageddonSky = 0;
    armageddonClashTimer = 0;
    worldDirty = true;
  }

  function triggerShake(mag, dur) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  function addCallout(side, lx, lz, en, pl, color) {
    const isl = side === "left" ? left : right;
    const h = Math.max(0.25, sampleField(isl.heights, lx, lz));
    callouts.push({
      x: isl.cx + lx,
      y: h + 1.18,
      z: ISLAND_CZ + lz,
      en,
      pl,
      color,
      life: 1.65,
      maxLife: 1.65,
    });
    if (callouts.length > 14) callouts.shift();
  }

  function spawnRing(x, y, z, rad0, rad1, col, dur = 0.65) {
    effects.push({ kind: "ring", x, y, z, rad0, rad1, col, life: dur, maxLife: dur });
  }

  function spawnSkyPillar(x, y, z, col, width = 0.48, height = 7.2, dur = 0.85) {
    effects.push({ kind: "pillar", x, y, z, col, width, height, life: dur, maxLife: dur });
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
        life: 0.42 + Math.random() * 0.44,
        maxLife: 0.86,
      });
    }
  }

  function spawnBolt(wx, wz, groundY, intensity = 1.0, palette = "gold") {
    const pts = [];
    const segs = 8;
    const topY = groundY + 6.8;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : (1 - Math.abs(t - 0.5) * 1.4) * 0.56 * intensity;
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
    const core = palette === "gold"
      ? [1.0, 0.96, 0.68]
      : (palette === "crimson" ? [1.0, 0.54, 0.34] : [0.88, 0.98, 1.0]);
    const glow = palette === "gold"
      ? [1.0, 0.76, 0.16]
      : (palette === "crimson" ? [1.0, 0.24, 0.16] : [0.24, 0.78, 1.0]);
    bolts.push({
      pts,
      forks,
      core,
      glow,
      width: 0.17 * intensity,
      life: 0.42,
      maxLife: 0.42,
    });
  }

  function calcRuinedPct(isl) {
    let ruined = 0;
    for (let i = 0; i < isl.heights.length; i++) {
      if (isl.baseHeights[i] <= 0.08) continue;
      if (isl.scorch[i] >= 0.42 || isl.lava[i] >= 0.25 || isl.swamp[i] >= 0.55 || isl.heights[i] < 0.02) ruined++;
    }
    return Math.round((ruined / isl.initialLandVerts) * 100);
  }

  function countLivingTowns(isl) {
    let n = 0;
    for (const s of isl.settlements) if (s.alive) n++;
    return n;
  }

  function nextAffordableLabel(mana, pl) {
    if (mana >= COST_ARMAGEDDON) return pl ? "ARMA ★" : "ARMA ★";
    if (mana >= COST_VOLCANO) return pl ? "WULK" : "VOLC";
    if (mana >= COST_SWAMP) return pl ? "BAGNO" : "SWAMP";
    if (mana >= COST_QUAKE) return pl ? "TRZĘS" : "QUAKE";
    return pl ? "CZEKAJ" : "WAIT";
  }

  // Terrain fracture / upheaval for Quake
  function carveQuake(isl, lx, lz, { radius = 1.15, amp = 0.42, scorchAmt = 0.45, killRadius = 0.42, angle = 0.55 }) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (let iz = 0; iz <= GRID_N; iz++) {
      for (let ix = 0; ix <= GRID_N; ix++) {
        const p = gridToLocal(ix, iz);
        const dx = p.lx - lx;
        const dz = p.lz - lz;
        const d = Math.hypot(dx, dz);
        if (d > radius * 1.35) continue;
        const k = vIdx(ix, iz);
        if (isl.heights[k] < 0.02) continue;
        const along = dx * ca + dz * sa;
        const perp = -dx * sa + dz * ca;
        const fall = smoothstep(radius * 1.25, 0.0, d);
        // Sharp fault fissure trough flanked by jagged uplifted rock ridges
        const fault = Math.exp(-(perp * perp) / 0.16);
        const ridge = Math.exp(-((Math.abs(perp) - 0.52) ** 2) / 0.12);
        const ripple = Math.sin(along * 4.5 + perp * 3.1) * 0.10;
        isl.heights[k] = clamp(isl.heights[k] + (ridge * 0.65 - fault * 0.95 + ripple) * amp * fall, -0.35, 2.35);
        isl.scorch[k] = clamp(isl.scorch[k] + fall * scorchAmt * (0.45 + 0.55 * fault), 0, 1);
      }
    }

    for (const t of isl.trees) {
      if (!t.alive) continue;
      if (Math.hypot(t.lx - lx, t.lz - lz) <= radius * 0.72) {
        t.alive = false;
        const ty = Math.max(0.1, sampleField(isl.heights, t.lx, t.lz));
        spawnSparks(isl.cx + t.lx, ty + 0.25, ISLAND_CZ + t.lz, [0.85, 0.68, 0.36, 0.90], 5, 2.0, 2.0);
      }
    }
    for (const s of isl.settlements) {
      if (!s.alive) continue;
      if (Math.hypot(s.lx - lx, s.lz - lz) <= killRadius) {
        s.alive = false;
        const sy = Math.max(0.1, sampleField(isl.heights, s.lx, s.lz));
        spawnSparks(isl.cx + s.lx, sy + 0.42, ISLAND_CZ + s.lz, [0.96, 0.70, 0.28, 0.95], 10, 2.6, 2.4);
      }
    }
    worldDirty = true;
  }

  // Dark bubbling mire for Swamp
  function carveSwamp(isl, lx, lz, { radius = 1.25, sinkDepth = 0.26, killRadius = 0.40 }) {
    for (let iz = 0; iz <= GRID_N; iz++) {
      for (let ix = 0; ix <= GRID_N; ix++) {
        const p = gridToLocal(ix, iz);
        const d = Math.hypot(p.lx - lx, p.lz - lz);
        if (d > radius * 1.35) continue;
        const k = vIdx(ix, iz);
        if (isl.heights[k] < 0.06) continue;
        const fall = smoothstep(radius * 1.25, 0.0, d);
        isl.heights[k] = clamp(isl.heights[k] - fall * sinkDepth, 0.14, 2.35);
        isl.swamp[k] = clamp(isl.swamp[k] + fall * 1.05, 0, 1);
        isl.lava[k] = Math.max(0, isl.lava[k] - fall * 0.65);
      }
    }

    for (const t of isl.trees) {
      if (!t.alive) continue;
      if (Math.hypot(t.lx - lx, t.lz - lz) <= radius * 0.85) {
        t.alive = false;
        const ty = Math.max(0.1, sampleField(isl.heights, t.lx, t.lz));
        spawnSparks(isl.cx + t.lx, ty + 0.22, ISLAND_CZ + t.lz, [0.58, 0.34, 0.88, 0.88], 5, 1.8, 1.8);
      }
    }
    for (const s of isl.settlements) {
      if (!s.alive) continue;
      if (Math.hypot(s.lx - lx, s.lz - lz) <= killRadius) {
        s.alive = false;
        const sy = Math.max(0.1, sampleField(isl.heights, s.lx, s.lz));
        spawnSparks(isl.cx + s.lx, sy + 0.35, ISLAND_CZ + s.lz, [0.64, 0.38, 0.94, 0.92], 10, 2.2, 2.0);
      }
    }
    // Immediately trap any raiders caught inside the bog
    for (const v of isl.villagers) {
      if (!v.alive || v.team !== "red") continue;
      if (Math.hypot(v.lx - lx, v.lz - lz) <= radius * 0.95) {
        v.sink = Math.max(v.sink, 0.45);
      }
    }
    worldDirty = true;
  }

  // Smooth organic crater & molten volcanic cone for Volcano / Armageddon blasts
  function carveVolcano(isl, lx, lz, { radius = 1.32, depth = 0.50, lavaCore = 0.92, volcanoRim = 0.88, killRadius = 0.68 }) {
    for (let iz = 0; iz <= GRID_N; iz++) {
      for (let ix = 0; ix <= GRID_N; ix++) {
        const p = gridToLocal(ix, iz);
        const d = Math.hypot(p.lx - lx, p.lz - lz);
        if (d > radius * 1.45) continue;
        const k = vIdx(ix, iz);
        const fall = smoothstep(radius, 0.0, d);
        if (volcanoRim > 0) {
          const rimBell = Math.exp(-((d - radius * 0.55) ** 2) / (radius * radius * 0.12));
          const caldera = smoothstep(radius * 0.50, 0.0, d);
          isl.heights[k] = clamp(isl.heights[k] + rimBell * volcanoRim - caldera * depth, -0.55, 2.55);
        } else {
          const lip = Math.exp(-((d - radius * 0.80) ** 2) / (radius * radius * 0.10)) * 0.10;
          isl.heights[k] = clamp(isl.heights[k] - fall * depth + lip, -0.45, 2.55);
        }
        const scFall = smoothstep(radius * 1.38, radius * 0.10, d);
        isl.scorch[k] = clamp(isl.scorch[k] + scFall * 0.94, 0, 1);
        const lvFall = smoothstep(radius * 0.70, 0.0, d);
        isl.lava[k] = clamp(isl.lava[k] + lvFall * lavaCore, 0, 1);
        isl.swamp[k] = Math.max(0, isl.swamp[k] - scFall * 0.7);
      }
    }

    for (const t of isl.trees) {
      if (!t.alive) continue;
      if (Math.hypot(t.lx - lx, t.lz - lz) <= radius * 0.95) {
        t.alive = false;
        const ty = Math.max(0.1, sampleField(isl.heights, t.lx, t.lz));
        spawnSparks(isl.cx + t.lx, ty + 0.30, ISLAND_CZ + t.lz, [1.0, 0.48, 0.12, 0.92], 5, 2.2, 2.0);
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
    for (const v of isl.villagers) {
      if (!v.alive) continue;
      if (Math.hypot(v.lx - lx, v.lz - lz) <= killRadius * 0.9) {
        if (v.team === "red" || countLivingTowns(isl) <= 2) v.alive = false;
      }
    }
    worldDirty = true;
  }

  function ensureRaidersForArmageddon(isl) {
    const aliveRed = isl.villagers.filter((v) => v.alive && v.team === "red").length;
    if (aliveRed >= 3) return;
    const spots = [
      [-1.72, -1.22],
      [1.70, -1.16],
      [-1.76, 1.04],
      [1.74, 1.06],
    ];
    for (const [rx, rz] of spots) {
      if (isl.villagers.filter((v) => v.alive && v.team === "red").length >= 4) break;
      isl.villagers.push({
        team: "red",
        lx: rx,
        lz: rz,
        tx: 0,
        tz: 0,
        yaw: Math.atan2(-rx, -rz),
        walkPhase: Math.random() * Math.PI * 2,
        waitCd: 0.15,
        speed: 0.62,
        champion: false,
        sink: 0,
        alive: true,
      });
    }
  }

  function refuseOutOfMana(isl, lx, lz, cost) {
    isl.outOfManaFlash = 1.0;
    const gy = Math.max(0.15, sampleField(isl.heights, lx, lz));
    spawnRing(isl.cx + lx, gy + 0.12, ISLAND_CZ + lz, 0.20, 0.92, [0.98, 0.76, 0.22, 0.94], 0.52);
    spawnSparks(isl.cx + lx, gy + 1.50, ISLAND_CZ + lz, [0.98, 0.80, 0.28, 0.96], 10, 1.8, 1.4);
    if (questStep === 1) {
      addCallout(isl.side, lx, lz, "OUT OF MANA — WAIT FOR TOWNS!", "BRAK MANY — CZEKAJ NA OSADY!", "#fbbf24");
    } else {
      addCallout(isl.side, lx, lz, `NEED ${cost} MANA!`, `POTRZEBA ${cost} MANY!`, "#fbbf24");
    }
    audio?.inputIgnored?.();
  }

  // Optional Step 2 town inspiration: clicking a living town while charging Armageddon gives +5 mana!
  function tryInspireTown(isl, lx, lz) {
    let best = null;
    let bestD = 1.15;
    for (const s of isl.settlements) {
      if (!s.alive) continue;
      const d = Math.hypot(s.lx - lx, s.lz - lz);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    if (!best) return false;
    best.inspireFlash = 1.0;
    isl.mana = clamp(isl.mana + TOWN_INSPIRE_BONUS, 0, MANA_MAX);
    const sy = Math.max(0.2, sampleField(isl.heights, best.lx, best.lz));
    spawnRing(isl.cx + best.lx, sy + 0.10, ISLAND_CZ + best.lz, 0.20, 1.25, [1.0, 0.86, 0.30, 0.95], 0.60);
    spawnSparks(isl.cx + best.lx, sy + 0.55, ISLAND_CZ + best.lz, [1.0, 0.90, 0.36, 0.96], 14, 2.1, 3.2);
    addCallout(isl.side, best.lx, best.lz, `+${TOWN_INSPIRE_BONUS} MANA · INSPIRED!`, `+${TOWN_INSPIRE_BONUS} MANY · NATCHNIENIE!`, "#facc15");
    audio?.coinPickup?.();
    return true;
  }

  function firePowerOnIsland(isl, powerId, lx, lz, designed) {
    const gy = Math.max(0.12, sampleField(isl.heights, lx, lz));
    const wx = isl.cx + lx;
    const wz = ISLAND_CZ + lz;

    if (powerId === "quake") {
      if (designed) {
        carveQuake(isl, lx, lz, { radius: 1.05, amp: 0.36, scorchAmt: 0.38, killRadius: 0.38, angle: time * 0.7 });
        spawnRing(wx, gy + 0.10, wz, 0.22, 1.35, [0.96, 0.72, 0.26, 0.92], 0.58);
        spawnSparks(wx, gy + 0.25, wz, [0.94, 0.74, 0.36, 0.92], 14, 2.6, 2.4);
        addCallout(isl.side, lx, lz, `-${COST_QUAKE} MANA · QUAKE`, `-${COST_QUAKE} MANY · TRZĘSIENIE`, "#f59e0b");
        audio?.hammerImpact?.(true, false);
      } else {
        carveQuake(isl, lx, lz, { radius: 1.55, amp: 0.62, scorchAmt: 0.72, killRadius: 0.95, angle: 0.4 });
        spawnRing(wx, gy + 0.10, wz, 0.28, 2.15, [1.0, 0.48, 0.20, 0.94], 0.72);
        spawnSparks(wx, gy + 0.30, wz, [1.0, 0.56, 0.24, 0.95], 20, 3.4, 3.0);
        addCallout(isl.side, lx, lz, "∞ FREE QUAKE!", "∞ DARMOWE TRZĘSIENIE!", "#fb7185");
        triggerShake(0.22, 0.32);
        audio?.hammerImpact?.(true, true);
        // Cascading free aftershocks
        delayedEvents.push(
          { delay: 0.14, side: isl.side, kind: "quake", lx: clamp(lx + 0.82, -2.2, 2.2), lz: clamp(lz - 0.55, -2.2, 2.2) },
          { delay: 0.28, side: isl.side, kind: "quake", lx: clamp(lx - 0.78, -2.2, 2.2), lz: clamp(lz + 0.62, -2.2, 2.2) }
        );
      }
      return;
    }

    if (powerId === "swamp") {
      if (designed) {
        carveSwamp(isl, lx, lz, { radius: 1.25, sinkDepth: 0.24, killRadius: 0.36 });
        spawnRing(wx, gy + 0.10, wz, 0.24, 1.52, [0.64, 0.36, 0.96, 0.92], 0.65);
        spawnSparks(wx, gy + 0.24, wz, [0.68, 0.42, 0.98, 0.92], 14, 2.0, 2.2);
        addCallout(isl.side, lx, lz, `-${COST_SWAMP} MANA · SWAMP`, `-${COST_SWAMP} MANY · BAGNO`, "#c084fc");
        audio?.waterRipple?.();
      } else {
        carveSwamp(isl, lx, lz, { radius: 1.88, sinkDepth: 0.40, killRadius: 1.05 });
        spawnRing(wx, gy + 0.10, wz, 0.30, 2.35, [0.76, 0.28, 0.96, 0.94], 0.78);
        spawnSparks(wx, gy + 0.28, wz, [0.74, 0.32, 0.98, 0.95], 20, 2.6, 2.5);
        addCallout(isl.side, lx, lz, "∞ MEGA SWAMP!", "∞ MEGA BAGNO!", "#fb7185");
        audio?.waterRipple?.();
        delayedEvents.push(
          { delay: 0.15, side: isl.side, kind: "swamp", lx: clamp(lx - 0.85, -2.1, 2.1), lz: clamp(lz - 0.65, -2.1, 2.1) },
          { delay: 0.30, side: isl.side, kind: "swamp", lx: clamp(lx + 0.88, -2.1, 2.1), lz: clamp(lz + 0.60, -2.1, 2.1) }
        );
      }
      return;
    }

    if (powerId === "volcano") {
      if (designed) {
        // Controlled single volcano: keeps surviving towns regenerating mana!
        carveVolcano(isl, lx, lz, { radius: 1.18, depth: 0.42, volcanoRim: 0.82, lavaCore: 0.88, killRadius: 0.56 });
        spawnRing(wx, gy + 0.14, wz, 0.28, 1.85, [1.0, 0.44, 0.14, 0.95], 0.76);
        spawnSparks(wx, gy + 0.42, wz, [1.0, 0.48, 0.12, 0.96], 18, 3.1, 3.2);
        addCallout(isl.side, lx, lz, `-${COST_VOLCANO} MANA · VOLCANO`, `-${COST_VOLCANO} MANY · WULKAN`, "#fb923c");
        triggerShake(0.18, 0.26);
        audio?.golemShatter?.(true);
      } else {
        // Reckless infinite-power volcanic chain eruption -> rapid ~70%+ wasteland!
        carveVolcano(isl, lx, lz, { radius: 1.72, depth: 0.64, volcanoRim: 1.10, lavaCore: 1.0, killRadius: 1.32 });
        spawnBolt(wx, wz, gy, 1.15, "crimson");
        spawnRing(wx, gy + 0.14, wz, 0.34, 2.48, [1.0, 0.38, 0.10, 0.96], 0.88);
        spawnSparks(wx, gy + 0.48, wz, [1.0, 0.44, 0.10, 0.98], 26, 3.8, 3.8);
        addCallout(isl.side, lx, lz, "∞ FREE VOLCANO!", "∞ DARMOWY WULKAN!", "#fb7185");
        triggerShake(0.28, 0.38);
        audio?.golemShatter?.(true);
        const offsets = [
          [0.95, -0.68, 0.11],
          [-0.96, 0.64, 0.23],
          [0.26, 1.02, 0.35],
        ];
        for (const [ox, oz, delay] of offsets) {
          delayedEvents.push({
            delay,
            side: isl.side,
            kind: "volcano",
            lx: clamp(lx + ox, -2.25, 2.25),
            lz: clamp(lz + oz, -2.25, 2.25),
          });
        }
      }
      return;
    }

    if (powerId === "armageddon") {
      if (designed) {
        // EARNED ARMAGEDDON FINALE! Incandescent golden sky + champion bolts + decisive clash!
        armageddonSky = 1.0;
        armageddonClashTimer = 3.2;
        ensureRaidersForArmageddon(isl);

        spawnBolt(isl.cx, ISLAND_CZ, Math.max(0.2, sampleField(isl.heights, 0, 0)), 1.65, "gold");
        spawnSkyPillar(isl.cx, Math.max(0.2, sampleField(isl.heights, 0, 0)), ISLAND_CZ, [1.0, 0.88, 0.34, 0.92], 0.72, 8.2, 1.15);
        spawnRing(isl.cx, Math.max(0.2, sampleField(isl.heights, 0, 0)) + 0.16, ISLAND_CZ, 0.35, 3.15, [1.0, 0.88, 0.30, 0.98], 1.05);
        spawnSparks(isl.cx, 1.2, ISLAND_CZ, [1.0, 0.92, 0.44, 0.98], 34, 4.2, 4.4);
        addCallout(isl.side, 0, 0, `★ ARMAGEDDON! (-${COST_ARMAGEDDON})`, `★ ARMAGEDON! (-${COST_ARMAGEDDON})`, "#facc15");
        triggerShake(0.32, 0.48);
        audio?.chestLegendary?.();

        // Empower all living blue villagers into golden champions rallying to the decisive center clash!
        for (const v of isl.villagers) {
          if (!v.alive) continue;
          if (v.team === "blue") {
            v.champion = true;
            v.speed = 1.18;
            v.tx = (isl.rng() - 0.5) * 0.7;
            v.tz = (isl.rng() - 0.5) * 0.7;
          } else {
            v.speed = 0.88;
            v.tx = (isl.rng() - 0.5) * 0.6;
            v.tz = (isl.rng() - 0.5) * 0.6;
          }
        }
        // Summon 6 cascading golden champion bolts across the sky
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + 0.3;
          const rad = 0.95 + (i % 2) * 0.55;
          delayedEvents.push({
            delay: 0.10 + i * 0.13,
            side: isl.side,
            kind: "armaGold",
            lx: Math.cos(ang) * rad,
            lz: Math.sin(ang) * rad,
          });
        }
      } else {
        // Broken side free Armageddon: hollow cataclysm spamming crimson bolts into the smoking crater!
        spawnBolt(wx, wz, gy, 1.45, "crimson");
        carveVolcano(isl, lx, lz, { radius: 1.65, depth: 0.62, volcanoRim: 0.85, lavaCore: 1.0, killRadius: 1.45 });
        spawnRing(wx, gy + 0.14, wz, 0.32, 2.55, [1.0, 0.30, 0.18, 0.96], 0.82);
        spawnSparks(wx, gy + 0.45, wz, [1.0, 0.38, 0.14, 0.96], 24, 3.8, 3.4);
        addCallout(isl.side, lx, lz, "∞ FREE ARMAGEDDON!", "∞ DARMOWY ARMAGEDON!", "#fb7185");
        triggerShake(0.26, 0.36);
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + 0.5;
          delayedEvents.push({
            delay: 0.12 + i * 0.14,
            side: isl.side,
            kind: "armaBroken",
            lx: clamp(Math.cos(ang) * 1.35, -2.2, 2.2),
            lz: clamp(Math.sin(ang) * 1.35, -2.2, 2.2),
          });
        }
      }
    }
  }

  // Mirrored Power Cast onto BOTH Twin Islands!
  function castActivePower(lx, lz, fromSide = "left") {
    const pwr = POWERS[tool] || POWERS.volcano;
    cursor.side = fromSide;
    cursor.lx = lx;
    cursor.lz = lz;
    cursor.strikeAnim = 1.0;

    const designedIsl = getDesignedIsland();
    const brokenIsl = getBrokenIsland();

    // Special helpful interaction during Step 2 while charging Armageddon (< 52 mana):
    // Clicking a living town on the Designed island inspires faster mana trickle (+5)!
    if (questStep === 2 && tool === "armageddon" && designedIsl.mana < COST_ARMAGEDDON) {
      if (fromSide === designedSide && tryInspireTown(designedIsl, lx, lz)) {
        syncArc.timer = syncArc.maxTimer = 0.55;
        syncArc.lx = lx;
        syncArc.lz = lz;
        syncArc.fromSide = fromSide;
        syncArc.col = [1.0, 0.86, 0.30, 0.92];
        requestHudRefresh?.();
        return;
      }
      // Clicked elsewhere while charging: show remaining mana needed on Designed, reckless free blast on Broken!
      syncArc.timer = syncArc.maxTimer = 0.68;
      syncArc.lx = lx;
      syncArc.lz = lz;
      syncArc.fromSide = fromSide;
      syncArc.col = pwr.fxCol;
      refuseOutOfMana(designedIsl, lx, lz, COST_ARMAGEDDON);
      firePowerOnIsland(brokenIsl, "armageddon", lx, lz, false);
      requestHudRefresh?.();
      return;
    }

    syncArc.timer = syncArc.maxTimer = 0.76;
    syncArc.lx = lx;
    syncArc.lz = lz;
    syncArc.fromSide = fromSide;
    syncArc.col = pwr.fxCol;

    // 1. Designed Island obeys the escalating Mana Price Ladder!
    let designedFired = false;
    if (designedIsl.mana >= pwr.cost) {
      designedIsl.mana = Math.max(0, designedIsl.mana - pwr.cost);
      firePowerOnIsland(designedIsl, pwr.id, lx, lz, true);
      designedFired = true;
    } else {
      refuseOutOfMana(designedIsl, lx, lz, pwr.cost);
    }

    // 2. Broken Twin Island has 0 mana cost on EVERY power!
    firePowerOnIsland(brokenIsl, pwr.id, lx, lz, false);

    // Guided Progression Logic
    if (questStep === 1 && pendingNextStep === 0) {
      step1Casts = Math.min(STEP1_CAST_GOAL, step1Casts + 1);
      if (step1Casts >= STEP1_CAST_GOAL) {
        pendingNextStep = 2;
        stepAdvanceTimer = 1.65;
        audio?.goalWin?.();
        setBanner(
          "STEP 1 COMPLETE! MANA SAVED THE TOWNS · FREE ∞ CREATED A WASTELAND!",
          "KROK 1 UKOŃCZONY! MANA OCALIŁA OSADY · DARMO ∞ STWORZYŁO PUSTKOWIE!",
          "#fb923c",
          2.6
        );
      }
    } else if (questStep === 2 && pendingNextStep === 0 && pwr.id === "armageddon" && designedFired) {
      armageddonTriggered = true;
      pendingNextStep = 3;
      stepAdvanceTimer = 2.05;
      audio?.goalWin?.();
      setBanner(
        "ARMAGEDDON UNLEASHED! EARNED FINALE · NOW SWAP SIDES [T] IN SANDBOX!",
        "ARMAGEDON ODPALONY! ZASŁUŻONY FINAŁ · ZAMIEŃ STRONY [T] W PIASKOWNICY!",
        "#facc15",
        2.8
      );
    }
    requestHudRefresh?.();
  }

  // Transition helpers (NOTE: Step 1 -> Step 2 -> Step 3 preserves the craters & living towns!)
  function enterStep(step, freshIslands = false) {
    questStep = step;
    pendingNextStep = 0;
    stepAdvanceTimer = 0;

    if (step === 1) {
      designedSide = "left";
      tool = "volcano";
      step1Casts = 0;
      armageddonTriggered = false;
      armageddonReadyAnnounced = false;
      initTwinIslands();
    } else if (step === 2) {
      if (freshIslands) initTwinIslands();
      tool = "armageddon";
      armageddonTriggered = false;
      armageddonReadyAnnounced = false;
      // Keep the dramatic crater visible! Only give Designed island a clean ~34 starting charge toward 52 (~4.6s)
      const dIsl = getDesignedIsland();
      dIsl.mana = Math.max(dIsl.mana, MANA_START);
      ensureRaidersForArmageddon(dIsl);
      audio?.ruleSwitch?.(true);
    } else {
      if (freshIslands) initTwinIslands();
      if (!POWERS[tool]) tool = "volcano";
      audio?.ruleSwitch?.(true);
    }
    requestHudRefresh?.();
  }

  function reset() {
    enterStep(1, true);
    bannerTimer = 0;
  }

  // Painterly organic terrain color by height, slope, swamp, scorch & lava
  function sampleIslandColor(isl, h, slope, ix, iz) {
    const k = vIdx(ix, iz);
    const sc = isl.scorch[k];
    const lv = isl.lava[k];
    const sw = isl.swamp[k];

    let r, g, b;
    if (h < 0.06) {
      const t = smoothstep(-0.62, 0.06, h);
      r = lerp(0.18, 0.62, t);
      g = lerp(0.50, 0.72, t);
      b = lerp(0.56, 0.56, t);
    } else if (h < 0.24) {
      const t = smoothstep(0.06, 0.24, h);
      r = lerp(0.84, 0.90, t);
      g = lerp(0.74, 0.83, t);
      b = lerp(0.48, 0.58, t);
    } else if (h < 0.72) {
      const t = smoothstep(0.24, 0.55, h);
      r = lerp(0.82, 0.26, t);
      g = lerp(0.78, 0.70, t);
      b = lerp(0.48, 0.30, t);
    } else if (h < 1.32) {
      const t = smoothstep(0.72, 1.32, h);
      r = lerp(0.26, 0.28, t);
      g = lerp(0.70, 0.58, t);
      b = lerp(0.30, 0.26, t);
    } else {
      const t = smoothstep(1.32, 2.05, h);
      r = lerp(0.28, 0.48, t);
      g = lerp(0.58, 0.52, t);
      b = lerp(0.26, 0.40, t);
    }

    // Warm stratified sandstone cliffs on steep slopes
    const cliff = smoothstep(0.20, 0.52, slope);
    if (cliff > 0.01 && h > 0.14) {
      r = lerp(r, 0.56, cliff * 0.72);
      g = lerp(g, 0.49, cliff * 0.72);
      b = lerp(b, 0.38, cliff * 0.72);
    }

    // Swamp -> dark mossy-violet mire bog
    if (sw > 0.02) {
      const swT = smoothstep(0.08, 0.82, sw);
      r = lerp(r, 0.20, swT);
      g = lerp(g, 0.16, swT);
      b = lerp(b, 0.26, swT);
    }

    // Scorched earth -> dramatic dark volcanic charcoal
    if (sc > 0.01) {
      const ashT = smoothstep(0.05, 0.75, sc);
      r = lerp(r, 0.15, ashT);
      g = lerp(g, 0.13, ashT);
      b = lerp(b, 0.15, ashT);
    }

    // Glowing molten magma veins in deep craters
    if (lv > 0.12) {
      const lvT = smoothstep(0.18, 0.88, lv);
      r = lerp(r, 0.98, lvT);
      g = lerp(g, 0.38, lvT);
      b = lerp(b, 0.06, lvT);
    }

    return [r, g, b];
  }

  // Push pulsing emissive lava fissures hugging crater floor (matId = 2)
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
      pushBox(buf, -0.11, 0.11, -0.06, 0.14, z - 0.11, z + 0.11, [0.22, 0.28, 0.36], 1);
      pushBox(buf, -0.07, 0.07, 0.14, 0.28, z - 0.07, z + 0.07, [1.0, 0.84, 0.36], 2);
    }
  }

  function rebuildWorld() {
    const buf = [];
    pushEndlessOcean(buf, OCEAN_Y, 95, [0.09, 0.46, 0.72]);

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

    pushDividingBuoys(buf);
    studio.setWorldData(buf);
    worldDirty = false;
  }

  // Height-aware pointer picking onto either island
  function pickIslandPoint(worldY0) {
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
          const side = hitX < 0 ? "left" : "right";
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

    const side = hitX < 0 ? "left" : "right";
    const isl = side === "left" ? left : right;
    const lx = hitX - isl.cx;
    const lz = hitZ - ISLAND_CZ;
    const dist = Math.hypot(lx, lz);
    if (dist > ISLAND_RAD + 0.55) return null;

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
    if (armageddonSky > 0) armageddonSky = Math.max(0, armageddonSky - dt * 0.30);
    if (armageddonClashTimer > 0) armageddonClashTimer = Math.max(0, armageddonClashTimer - dt);

    for (const isl of [left, right]) {
      if (isl.outOfManaFlash > 0) isl.outOfManaFlash = Math.max(0, isl.outOfManaFlash - dt * 1.8);
      for (const s of isl.settlements) {
        if (s.inspireFlash > 0) s.inspireFlash = Math.max(0, s.inspireFlash - dt * 2.2);
      }
    }

    // Scheduled step advancement after celebratory beat
    if (pendingNextStep > 0) {
      stepAdvanceTimer -= dt;
      if (stepAdvanceTimer <= 0) {
        enterStep(pendingNextStep, false);
      }
    }

    // Delayed cascading infinite-power eruptions & Armageddon volleys
    for (let i = delayedEvents.length - 1; i >= 0; i--) {
      const ev = delayedEvents[i];
      ev.delay -= dt;
      if (ev.delay <= 0) {
        delayedEvents.splice(i, 1);
        const isl = ev.side === "left" ? left : right;
        const gy = Math.max(0.1, sampleField(isl.heights, ev.lx, ev.lz));
        const wx = isl.cx + ev.lx;
        const wz = ISLAND_CZ + ev.lz;
        if (ev.kind === "volcano") {
          spawnBolt(wx, wz, gy, 1.05, "crimson");
          carveVolcano(isl, ev.lx, ev.lz, { radius: 1.46, depth: 0.56, volcanoRim: 0.92, lavaCore: 0.96, killRadius: 1.12 });
          spawnRing(wx, gy + 0.10, wz, 0.25, 2.05, [1.0, 0.44, 0.14, 0.92], 0.68);
          spawnSparks(wx, gy + 0.30, wz, [1.0, 0.52, 0.16, 0.95], 14, 3.2, 3.0);
          triggerShake(0.16, 0.22);
        } else if (ev.kind === "quake") {
          carveQuake(isl, ev.lx, ev.lz, { radius: 1.32, amp: 0.52, scorchAmt: 0.62, killRadius: 0.85, angle: time });
          spawnRing(wx, gy + 0.10, wz, 0.24, 1.80, [1.0, 0.54, 0.22, 0.90], 0.62);
          spawnSparks(wx, gy + 0.26, wz, [0.98, 0.64, 0.28, 0.92], 12, 2.8, 2.5);
          triggerShake(0.14, 0.20);
        } else if (ev.kind === "swamp") {
          carveSwamp(isl, ev.lx, ev.lz, { radius: 1.55, sinkDepth: 0.34, killRadius: 0.85 });
          spawnRing(wx, gy + 0.10, wz, 0.24, 1.95, [0.72, 0.32, 0.96, 0.90], 0.66);
          spawnSparks(wx, gy + 0.22, wz, [0.70, 0.36, 0.96, 0.90], 12, 2.2, 2.1);
        } else if (ev.kind === "armaGold") {
          spawnBolt(wx, wz, gy, 1.32, "gold");
          spawnSkyPillar(wx, gy, wz, [1.0, 0.90, 0.38, 0.88], 0.42, 7.6, 0.95);
          spawnRing(wx, gy + 0.12, wz, 0.22, 1.95, [1.0, 0.86, 0.30, 0.96], 0.78);
          spawnSparks(wx, gy + 0.35, wz, [1.0, 0.92, 0.42, 0.98], 16, 3.2, 3.4);
          triggerShake(0.15, 0.22);
        } else if (ev.kind === "armaBroken") {
          spawnBolt(wx, wz, gy, 1.22, "crimson");
          carveVolcano(isl, ev.lx, ev.lz, { radius: 1.38, depth: 0.50, volcanoRim: 0.68, lavaCore: 0.95, killRadius: 1.15 });
          spawnRing(wx, gy + 0.10, wz, 0.26, 2.05, [1.0, 0.28, 0.16, 0.94], 0.72);
          spawnSparks(wx, gy + 0.32, wz, [1.0, 0.40, 0.16, 0.95], 14, 3.2, 3.0);
          triggerShake(0.15, 0.22);
        }
      }
    }

    // Designed Island Passive Settled-Follower Mana Regeneration (0.65 * livingTowns per second [H])
    const dIsl = getDesignedIsland();
    const livingDesigned = countLivingTowns(dIsl);
    const prevMana = dIsl.mana;
    dIsl.mana = clamp(dIsl.mana + livingDesigned * MANA_REGEN_PER_TOWN * dt, 0, MANA_MAX);

    // Announce Armageddon readiness in Step 2 the instant mana crosses 52!
    if (questStep === 2 && !armageddonReadyAnnounced && prevMana < COST_ARMAGEDDON && dIsl.mana >= COST_ARMAGEDDON) {
      armageddonReadyAnnounced = true;
      audio?.coinClink?.();
      setBanner(
        "ARMAGEDDON READY (52/60)! CLICK EITHER ISLAND TO UNLEASH!",
        "ARMAGEDON GOTOWY (52/60)! KLIKNIJ WYSPĘ, ABY ODPALIĆ!",
        "#facc15",
        2.8
      );
      requestHudRefresh?.();
    }

    // Animate settlements, villagers, swamp bog slowing/swallowing & Armageddon clash!
    for (const isl of [left, right]) {
      for (const s of isl.settlements) {
        if (s.popAnim < 1.0) s.popAnim = Math.min(1.0, s.popAnim + dt * 2.5);
      }

      const livingTowns = isl.settlements.filter((s) => s.alive);
      for (const v of isl.villagers) {
        if (!v.alive) continue;

        // Swamp bog slows & swallows red raiders!
        const bog = sampleField(isl.swamp, v.lx, v.lz);
        let speedMul = 1.0;
        if (bog > 0.34) {
          speedMul = v.team === "red" ? 0.22 : 0.48;
          if (v.team === "red") {
            v.sink += dt * 0.55;
            if (v.sink >= 1.0) {
              v.alive = false;
              const vy = Math.max(0.1, sampleField(isl.heights, v.lx, v.lz));
              spawnSparks(isl.cx + v.lx, vy + 0.16, ISLAND_CZ + v.lz, [0.68, 0.38, 0.98, 0.94], 10, 1.8, 1.8);
              addCallout(isl.side, v.lx, v.lz, "SWALLOWED!", "POCHŁONIĘTY!", "#c084fc");
              continue;
            }
          }
        } else if (v.sink > 0) {
          v.sink = Math.max(0, v.sink - dt * 0.8);
        }

        // During Armageddon clash on Designed island, golden champions rout red raiders on contact!
        if (isDesigned(isl) && armageddonClashTimer > 0 && v.team === "red") {
          for (const ch of isl.villagers) {
            if (!ch.alive || ch.team !== "blue" || !ch.champion) continue;
            if (Math.hypot(ch.lx - v.lx, ch.lz - v.lz) < 0.65) {
              v.alive = false;
              const vy = Math.max(0.15, sampleField(isl.heights, v.lx, v.lz));
              spawnRing(isl.cx + v.lx, vy + 0.10, ISLAND_CZ + v.lz, 0.15, 0.95, [1.0, 0.88, 0.32, 0.95], 0.50);
              spawnSparks(isl.cx + v.lx, vy + 0.32, ISLAND_CZ + v.lz, [1.0, 0.90, 0.38, 0.98], 12, 2.8, 2.8);
              break;
            }
          }
          if (!v.alive) continue;
        }

        const dx = v.tx - v.lx;
        const dz = v.tz - v.lz;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.16) {
          v.waitCd -= dt;
          if (v.waitCd <= 0) {
            v.waitCd = v.champion ? 0.15 : (0.5 + isl.rng() * 1.3);
            if (v.team === "blue" && v.champion && armageddonClashTimer > 0) {
              const targetRed = isl.villagers.find((r) => r.alive && r.team === "red");
              if (targetRed) {
                v.tx = targetRed.lx;
                v.tz = targetRed.lz;
              } else {
                v.tx = (isl.rng() - 0.5) * 1.4;
                v.tz = (isl.rng() - 0.5) * 1.4;
              }
            } else if (v.team === "blue" && livingTowns.length > 0) {
              const target = livingTowns[Math.floor(isl.rng() * livingTowns.length)];
              v.tx = clamp(target.lx + (isl.rng() - 0.5) * 0.95, -2.3, 2.3);
              v.tz = clamp(target.lz + (isl.rng() - 0.5) * 0.95, -2.3, 2.3);
            } else {
              const ang = isl.rng() * Math.PI * 2;
              const rad = v.team === "red" ? (1.15 + isl.rng() * 1.15) : (0.5 + isl.rng() * 1.5);
              v.tx = Math.cos(ang) * rad;
              v.tz = Math.sin(ang) * rad;
            }
          }
        } else {
          const step = Math.min(dist, v.speed * speedMul * dt);
          const nx = v.lx + (dx / dist) * step;
          const nz = v.lz + (dz / dist) * step;
          if (sampleField(isl.heights, nx, nz) > 0.14) {
            v.lx = nx;
            v.lz = nz;
            v.yaw = Math.atan2(dx, dz);
            v.walkPhase += dt * (9.5 * speedMul);
          } else {
            v.tx = v.lx * 0.6;
            v.tz = v.lz * 0.6;
          }
        }
      }
    }

    // Update transient 3D FX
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

  // Ultra-clean bottom pill under each island (with live mana ladder bar + next rung for Designed side!)
  function drawIslandBadge(ctx, x, y, text, color, manaVal, rungTag, cssW, cssH, minBoundX, maxBoundX, outFlash) {
    ctx.save();
    const compact = cssW < 760;
    const fontPx = compact ? 9.5 : 11;
    ctx.font = `800 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const tw = ctx.measureText(text).width;
    const hasMana = manaVal != null;
    const barW = hasMana ? (compact ? 42 : 66) : 0;
    const rungW = hasMana && rungTag ? ctx.measureText(rungTag).width + 8 : 0;
    const gap = hasMana ? 8 : 0;
    const pw = tw + barW + rungW + gap + 20;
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

    if (hasMana) {
      const bx = px + 10 + tw + gap;
      const by = py + ph * 0.5 - 4;
      const frac = clamp(manaVal / MANA_MAX, 0, 1);
      ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, 8, 4);
      ctx.fill();

      const fillCol = outFlash > 0.1
        ? "#fbbf24"
        : (manaVal >= COST_ARMAGEDDON ? "#facc15" : (manaVal >= COST_VOLCANO ? "#38bdf8" : "#f59e0b"));
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(3, barW * frac), 8, 4);
      ctx.fill();

      // Subtle ladder rung tick marks (10, 18, 30, 52)
      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      for (const p of LADDER_ORDER) {
        const tx = bx + (p.cost / MANA_MAX) * barW;
        ctx.fillRect(tx - 0.5, by, 1.2, 8);
      }

      if (rungTag) {
        ctx.fillStyle = manaVal >= COST_ARMAGEDDON ? "#facc15" : "#e2e8f0";
        ctx.fillText(rungTag, bx + barW + 7, py + ph * 0.5 + 0.5);
      }
    }
    ctx.restore();
  }

  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    lastLang = lang || "en";
    const pl = lastLang === "pl";
    ctx.clearRect(0, 0, cssW, cssH);

    const hideHud = document.body.classList.contains("no-hud");
    if (hideHud) return;

    const dIsl = getDesignedIsland();

    // 1. Clean Top-Center Mission Pill (3 steps)
    if (questStep === 1) {
      drawMissionPill(ctx, {
        step: 1,
        total: 3,
        title: pl
          ? `Rzuć 3 moce — patrz na koszt! (${step1Casts}/${STEP1_CAST_GOAL})`
          : `Cast 3 Powers (Watch the Cost!) (${step1Casts}/${STEP1_CAST_GOAL})`,
        sub: pl
          ? "Wulkan kosztuje 30 many · Lewa się broni, Prawa zamienia w krater"
          : "Volcano costs 30 mana · Designed island holds, Free ∞ turns to crater",
        progress: step1Casts / STEP1_CAST_GOAL,
        accent: "#fb923c",
        cssW,
      });
    } else if (questStep === 2) {
      const mInt = Math.floor(dIsl.mana);
      const ready = dIsl.mana >= COST_ARMAGEDDON;
      drawMissionPill(ctx, {
        step: 2,
        total: 3,
        title: ready
          ? (pl ? `ARMAGEDON GOTOWY (${mInt}/60) — Kliknij wyspę!` : `ARMAGEDDON READY (${mInt}/60) — Click to Unleash!`)
          : (pl ? `Naładuj manę i odpal ARMAGEDON (${mInt}/${COST_ARMAGEDDON})!` : `Charge Up & Unleash ARMAGEDDON (${mInt}/${COST_ARMAGEDDON})!`),
        sub: ready
          ? (pl ? "Zasłużony finał! Kliknij dowolną wyspę, aby uderzyć złotym gromem" : "Earned finale! Click either island to launch the golden climax")
          : (pl ? "Żywe osady ładują manę (+0.65/osada) · Kliknij osadę, by przyspieszyć" : "Living towns charge mana (+0.65/town) · Click a town to inspire faster"),
        progress: clamp(dIsl.mana / COST_ARMAGEDDON, 0, 1),
        accent: "#facc15",
        cssW,
      });
    } else {
      const sideTagEn = designedSide === "left" ? "Left: Mana Ladder · Right: Free ∞" : "Left: Free ∞ · Right: Mana Ladder";
      const sideTagPl = designedSide === "left" ? "Lewa: Drabinka Many · Prawa: Darmo ∞" : "Lewa: Darmo ∞ · Prawa: Drabinka Many";
      drawMissionPill(ctx, {
        step: 3,
        total: 3,
        title: pl ? "Zamień strony [T] · Pełna drabinka" : "Swap Sides [T] · Full Ladder Sandbox",
        sub: pl ? `${sideTagPl} · [1-4] Moce` : `${sideTagEn} · [1-4] Ladder Powers`,
        accent: "#facc15",
        done: true,
        cssW,
      });
    }

    // 2. Ultra-clean bottom island badges (ZERO spreadsheet HUD)
    const lp = projectToScreen(viewProj, LEFT_CX, 0.0, ISLAND_CZ + 3.85, cssW, cssH);
    const mp = projectToScreen(viewProj, 0.0, 0.0, ISLAND_CZ + 3.85, cssW, cssH);
    const rp = projectToScreen(viewProj, RIGHT_CX, 0.0, ISLAND_CZ + 3.85, cssW, cssH);
    const splitX = mp ? mp.x : cssW * 0.62;
    const compact = cssW < 760;

    const cardEl = document.querySelector(".card");
    const cardRight = (!cardEl || cardEl.classList.contains("is-collapsed") || document.body.classList.contains("no-hud") || compact)
      ? 8
      : Math.round(cardEl.getBoundingClientRect().right) + 10;

    function badgeFor(isl, proj, minX, maxX) {
      if (!proj) return;
      const towns = countLivingTowns(isl);
      if (isDesigned(isl)) {
        const label = compact
          ? (pl ? `MANA · ${towns} ✓` : `LADDER · ${towns} ✓`)
          : (pl ? `DRABINKA MANY · ${towns} OSAD ✓` : `MANA LADDER · ${towns} TOWNS ✓`);
        const rung = compact
          ? `${Math.floor(isl.mana)}`
          : `${Math.floor(isl.mana)}/${MANA_MAX} · ${nextAffordableLabel(isl.mana, pl)}`;
        const col = isl.mana >= COST_ARMAGEDDON ? "#facc15" : "#4ade80";
        drawIslandBadge(ctx, proj.x, proj.y, label, col, isl.mana, rung, cssW, cssH, minX, maxX, isl.outOfManaFlash);
      } else {
        const ruined = calcRuinedPct(isl);
        const label = ruined >= 15
          ? (compact
              ? (pl ? `DARMO ∞ · KRATER ✗` : `FREE ∞ · CRATER ✗`)
              : (pl ? `DARMO ∞ · KRATER ${ruined}% ✗` : `FREE ∞ · CRATER ${ruined}% ✗`))
          : (compact
              ? (pl ? `DARMO ∞ · ${towns}` : `FREE ∞ · ${towns}`)
              : (pl ? `DARMO ∞ · ${towns} OSAD` : `FREE ∞ · ${towns} TOWNS`));
        drawIslandBadge(ctx, proj.x, proj.y, label, "#fb7185", null, null, cssW, cssH, minX, maxX, 0);
      }
    }

    badgeFor(left, lp, cardRight, Math.max(cardRight + 170, splitX - 6));
    badgeFor(right, rp, splitX + 6, cssW - 8);

    // 3. Transient World Callouts
    for (const c of callouts) {
      const sp = projectToScreen(viewProj, c.x, c.y, c.z, cssW, cssH);
      if (!sp) continue;
      ctx.save();
      ctx.globalAlpha = clamp(c.life / 0.35, 0, 1);
      drawWorldPill(ctx, sp.x, sp.y, pl ? c.pl : c.en, c.color, cssW, cssH, compact ? 9 : 10.5);
      ctx.restore();
    }

    drawBanner(ctx, bannerText, bannerColor, bannerTimer, cssW);
  }

  // Left-card controls (NO duplicate Reset button — shell provides Reset [R]!)
  function getControls(lang) {
    const pl = lang === "pl";
    if (questStep === 1) {
      return [
        {
          id: "tool-volcano",
          label: pl ? `🌋 Wulkan (${COST_VOLCANO})` : `🌋 Volcano (${COST_VOLCANO})`,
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
          id: "tool-armageddon",
          label: pl ? `⚡ Armagedon (${COST_ARMAGEDDON})` : `⚡ Armageddon (${COST_ARMAGEDDON})`,
          pressed: true,
        },
        {
          id: "skip-sandbox",
          label: pl ? "Pomiń do piaskownicy" : "Skip to Sandbox",
          pressed: false,
        },
      ];
    }
    return [
      {
        id: "swap-sides",
        label: pl ? "⇄ Zamień strony [T]" : "⇄ Swap Sides [T]",
        pressed: designedSide === "right",
      },
      {
        id: "tool-quake",
        label: pl ? `⛰ Trzęsienie (${COST_QUAKE})` : `⛰ Quake (${COST_QUAKE})`,
        pressed: tool === "quake",
      },
      {
        id: "tool-swamp",
        label: pl ? `☠ Bagno (${COST_SWAMP})` : `☠ Swamp (${COST_SWAMP})`,
        pressed: tool === "swamp",
      },
      {
        id: "tool-volcano",
        label: pl ? `🌋 Wulkan (${COST_VOLCANO})` : `🌋 Volcano (${COST_VOLCANO})`,
        pressed: tool === "volcano",
      },
      {
        id: "tool-armageddon",
        label: pl ? `⚡ Armagedon (${COST_ARMAGEDDON})` : `⚡ Armageddon (${COST_ARMAGEDDON})`,
        pressed: tool === "armageddon",
      },
    ];
  }

  function onAction(id) {
    if (id === "skip-sandbox") {
      enterStep(3, false);
      setBanner(
        "SANDBOX UNLOCKED · SWAP SIDES [T] OR TRY ALL 4 LADDER POWERS!",
        "PIASKOWNICA ODBLOKOWANA · ZAMIEŃ STRONY [T] LUB TESTUJ DRABINKĘ!",
        "#facc15",
        2.3
      );
      return;
    }
    if (id === "swap-sides") {
      if (questStep < 3) questStep = 3;
      designedSide = designedSide === "left" ? "right" : "left";
      pendingNextStep = 0;
      stepAdvanceTimer = 0;
      initTwinIslands();
      audio?.ruleSwitch?.(designedSide === "left");
      setBanner(
        designedSide === "left"
          ? "SWAPPED: MANA LADDER (LEFT) vs FREE ∞ POWERS (RIGHT)"
          : "SWAPPED: FREE ∞ POWERS (LEFT) vs MANA LADDER (RIGHT)",
        designedSide === "left"
          ? "ZAMIANA: DRABINKA MANY (LEWA) vs DARMO ∞ (PRAWA)"
          : "ZAMIANA: DARMO ∞ (LEWA) vs DRABINKA MANY (PRAWA)",
        "#38bdf8",
        2.4
      );
      requestHudRefresh?.();
      return;
    }
    if (id.startsWith("tool-")) {
      const nextTool = id.slice(5);
      if (POWERS[nextTool]) {
        if (questStep < 3 && nextTool !== tool) questStep = 3;
        tool = nextTool;
        audio?.wallClick?.(false);
        requestHudRefresh?.();
      }
    }
  }

  // Boot directly into Step 1
  initTwinIslands();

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
        onAction("swap-sides");
      } else if (code === "Digit1") {
        onAction("tool-quake");
      } else if (code === "Digit2") {
        onAction("tool-swamp");
      } else if (code === "Digit3") {
        onAction("tool-volcano");
      } else if (code === "Digit4") {
        onAction("tool-armageddon");
      } else if (code === "Space") {
        castActivePower(cursor.lx, cursor.lz, cursor.side);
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
      return false; // Keep camera orbit smooth on drag
    },
    onPointerMove({ world }) {
      const hit = pickIslandPoint(world);
      if (hit) {
        cursor.side = hit.side;
        cursor.lx = hit.lx;
        cursor.lz = hit.lz;
        cursor.hovering = true;
      } else {
        cursor.hovering = false;
      }
    },
    onClickWorld(world, { button } = {}) {
      if (button != null && button !== 0) return;
      const hit = pickIslandPoint(world);
      if (!hit) return;
      castActivePower(hit.lx, hit.lz, hit.side);
    },
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      lastCam = { ...cam };
      lastCssW = cssW;
      lastCssH = cssH;

      if (worldDirty) rebuildWorld();

      const meshes = [];

      // 1. Populate both islands with Blender 5.2.3 LTS cottages, castles, pines & villagers
      for (const isl of [left, right]) {
        for (const t of isl.trees) {
          if (!t.alive) continue;
          const y = sampleField(isl.heights, t.lx, t.lz);
          if (y < 0.14) continue;
          const sc = sampleField(isl.scorch, t.lx, t.lz);
          const sw = sampleField(isl.swamp, t.lx, t.lz);
          let tint = t.bright ? [0.42, 0.88, 0.44, 0.14] : [1, 1, 1, 0];
          if (sw > 0.25) tint = [0.34, 0.22, 0.46, clamp(sw * 0.65, 0, 0.65)];
          if (sc > 0.22) tint = [0.46, 0.34, 0.18, clamp(sc * 0.72, 0, 0.70)];
          meshes.push({
            gpu: pineGpu,
            x: isl.cx + t.lx,
            y: y - 0.04,
            z: ISLAND_CZ + t.lz,
            yaw: t.yaw,
            scale: t.scale,
            animMode: 0,
            tint,
          });
        }

        for (const s of isl.settlements) {
          if (!s.alive) continue;
          const y = sampleField(isl.heights, s.lx, s.lz);
          if (y < 0.06) continue;
          const pop = s.popAnim >= 1.0
            ? 1.0
            : (s.popAnim < 0.72
                ? lerp(0.05, 1.18, s.popAnim / 0.72)
                : lerp(1.18, 1.0, (s.popAnim - 0.72) / 0.28));
          const goldTint = s.inspireFlash > 0.02
            ? [1.0, 0.90, 0.36, s.inspireFlash * 0.62]
            : (armageddonSky > 0.05 && isDesigned(isl) ? [1.0, 0.88, 0.38, armageddonSky * 0.35] : [1, 1, 1, 0]);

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
              tint: goldTint,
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
              tint: goldTint,
            });
          }
        }

        for (const v of isl.villagers) {
          if (!v.alive) continue;
          const y = sampleField(isl.heights, v.lx, v.lz);
          if (y < 0.08) continue;
          const isBlue = v.team === "blue";
          const champTint = isBlue && v.champion
            ? [1.0, 0.88, 0.30, 0.68]
            : [1, 1, 1, 0];
          meshes.push({
            gpu: isBlue ? villagerBlueGpu : villagerRedGpu,
            x: isl.cx + v.lx,
            y: y - 0.01 - v.sink * 0.34,
            z: ISLAND_CZ + v.lz,
            yaw: v.yaw,
            scale: v.champion ? 0.44 : 0.36,
            animMode: 2,
            animA: v.walkPhase,
            animB: 1.0,
            tint: champTint,
          });
        }
      }

      // 2. Twin Synchronized Golden God Hands hovering symmetrically over BOTH islands
      const bob = Math.sin(time * 3.4) * 0.11;
      const hoverLift = 1.82 + bob - cursor.strikeAnim * 0.56;
      const handPitch = 0.28 + cursor.strikeAnim * 0.46;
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
        tint: cursor.side === "left" ? [1, 1, 1, 0] : [0.88, 0.94, 1.0, 0.16],
      });
      meshes.push({
        gpu: handGoldGpu,
        x: RIGHT_CX + cursor.lx,
        y: ryHand,
        z: ISLAND_CZ + cursor.lz,
        yaw: -0.22,
        scale: 1.08,
        animMode: 5,
        pivot: [0, 0, -0.35],
        animA: handPitch,
        tint: cursor.side === "right" ? [1, 1, 1, 0] : [0.88, 0.94, 1.0, 0.16],
      });

      // Incandescent golden sky interpolation during Armageddon climax!
      const skyF = smoothstep(0.0, 1.0, armageddonSky);
      const skyOverride = skyF > 0.005
        ? {
            top: lerpVec3(SKY_BASE.top, SKY_ARMA.top, skyF),
            mid: lerpVec3(SKY_BASE.mid, SKY_ARMA.mid, skyF),
            bot: lerpVec3(SKY_BASE.bot, SKY_ARMA.bot, skyF),
            fog: lerpVec3(SKY_BASE.fog, SKY_ARMA.fog, skyF),
            ambLow: lerpVec3(SKY_BASE.ambLow, SKY_ARMA.ambLow, skyF),
            ambHigh: lerpVec3(SKY_BASE.ambHigh, SKY_ARMA.ambHigh, skyF),
            oceanTint: [0.95, 0.62, 0.22, skyF * 0.42],
          }
        : null;

      const { viewProj, basis } = studio.drawFrame(w, h, cam, {
        time,
        meshes,
        sky: skyOverride,
        buildFx(fx, curBasis) {
          // 1. Subtle shimmering golden water divider line down x = 0
          const zStops = [-3.3, -1.65, 0.2, 2.05, 3.7];
          fx.beam(0, OCEAN_Y + 0.05, -3.5, 0, OCEAN_Y + 0.05, 3.9, 0.09, [1.0, 0.86, 0.42, 0.48], 4);
          for (const z of zStops) {
            const p = 0.24 + Math.sin(time * 2.6 + z) * 0.04;
            fx.ringXZ(0, OCEAN_Y + 0.05, z, p, [1.0, 0.88, 0.46, 0.56]);
          }

          // 2. Pulsing Golden Mana Orbs rising from Living Towns on the Designed Island!
          const dIsl = getDesignedIsland();
          const chargingStep2 = questStep === 2 && dIsl.mana < COST_ARMAGEDDON;
          const orbCount = chargingStep2 ? 2 : 1;
          for (let si = 0; si < dIsl.settlements.length; si++) {
            const s = dIsl.settlements[si];
            if (!s.alive) continue;
            const sy = Math.max(0.2, sampleField(dIsl.heights, s.lx, s.lz));
            const sx = dIsl.cx + s.lx;
            const sz = ISLAND_CZ + s.lz;
            for (let oi = 0; oi < orbCount; oi++) {
              const phase = (time * (chargingStep2 ? 0.62 : 0.36) + si * 0.19 + oi * 0.5) % 1.0;
              const fade = smoothstep(0.0, 0.16, phase) * (1 - phase);
              const swirl = phase * 4.5 + si * 1.4;
              const ox = sx + Math.cos(swirl) * 0.18 * (1 - phase * 0.5);
              const oz = sz + Math.sin(swirl) * 0.18 * (1 - phase * 0.5);
              const oy = sy + 0.45 + phase * (chargingStep2 ? 2.45 : 1.75);
              const rad = (chargingStep2 ? 0.17 : 0.12) * (0.75 + 0.45 * (1 - phase));
              fx.billboard(ox, oy, oz, rad, curBasis.right, curBasis.up, [1.0, 0.88, 0.34, fade * 0.92], 2);
            }
            if (chargingStep2) {
              const pulse = 0.55 + Math.sin(time * 4.5 + si) * 0.08;
              fx.ringXZ(sx, sy + 0.06, sz, pulse, [1.0, 0.86, 0.30, 0.52]);
            }
          }

          // 3. Guided Target Rings for Step 1 & Ready Armageddon in Step 2
          if (questStep === 1 && pendingNextStep === 0) {
            const pulse = 1.0 + Math.sin(time * 4.8) * 0.12;
            for (const isl of [left, right]) {
              const gy = Math.max(0.2, sampleField(isl.heights, 0, 0)) + 0.12;
              fx.ringXZ(isl.cx, gy, ISLAND_CZ, 1.42 * pulse, [1.0, 0.48, 0.18, 0.84]);
              fx.ringXZ(isl.cx, gy + 0.02, ISLAND_CZ, 0.88 * (2.05 - pulse), [1.0, 0.82, 0.34, 0.56]);
            }
          } else if (questStep === 2 && pendingNextStep === 0 && dIsl.mana >= COST_ARMAGEDDON) {
            const pulse = 1.0 + Math.sin(time * 5.6) * 0.14;
            for (const isl of [left, right]) {
              const gy = Math.max(0.2, sampleField(isl.heights, 0, 0)) + 0.14;
              fx.ringXZ(isl.cx, gy, ISLAND_CZ, 1.72 * pulse, [1.0, 0.88, 0.28, 0.94]);
              fx.ringXZ(isl.cx, gy + 0.02, ISLAND_CZ, 1.08 * (2.08 - pulse), [1.0, 0.96, 0.62, 0.70]);
            }
          }

          // 4. Mirrored Ground Reticle Rings under BOTH God Hands
          const pwr = POWERS[tool] || POWERS.volcano;
          for (const isl of [left, right]) {
            const gy = Math.max(0.12, sampleField(isl.heights, cursor.lx, cursor.lz)) + 0.08;
            fx.ringXZ(isl.cx + cursor.lx, gy, ISLAND_CZ + cursor.lz, pwr.reticleRad, pwr.fxCol);
          }

          // 5. Shimmering Parabolic Mirror Sync Arc bridging both God Hands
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

          // 6. Jagged 3D Forked Lightning & Golden Champion Bolts
          for (const b of bolts) {
            const a = clamp(b.life / b.maxLife, 0, 1);
            for (let i = 0; i < b.pts.length - 1; i++) {
              const p0 = b.pts[i];
              const p1 = b.pts[i + 1];
              fx.beam(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], b.width * (0.65 + 0.5 * a), [b.core[0], b.core[1], b.core[2], a * 0.98], 0);
              fx.beam(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], b.width * 2.3, [b.glow[0], b.glow[1], b.glow[2], a * 0.48], 0);
              const mx = (p0[0] + p1[0]) * 0.5;
              const my = (p0[1] + p1[1]) * 0.5;
              const mz = (p0[2] + p1[2]) * 0.5;
              fx.billboard(mx, my, mz, b.width * 1.45, curBasis.right, curBasis.up, [b.glow[0], b.glow[1], b.glow[2], a * 0.78], 2);
              fx.billboard(p1[0], p1[1], p1[2], b.width * 1.35, curBasis.right, curBasis.up, [b.core[0], b.core[1], b.core[2], a * 0.88], 2);
            }
            for (const fk of b.forks) {
              for (let i = 0; i < fk.length - 1; i++) {
                fx.beam(fk[i][0], fk[i][1], fk[i][2], fk[i + 1][0], fk[i + 1][1], fk[i + 1][2], b.width * 0.70, [b.glow[0], b.glow[1], b.glow[2], a * 0.82], 0);
                fx.billboard(fk[i + 1][0], fk[i + 1][1], fk[i + 1][2], b.width * 0.95, curBasis.right, curBasis.up, [b.core[0], b.core[1], b.core[2], a * 0.68], 2);
              }
            }
            const gnd = b.pts[b.pts.length - 1];
            fx.billboard(gnd[0], gnd[1] + 0.18, gnd[2], 0.96 * a, curBasis.right, curBasis.up, [b.core[0], b.core[1], b.core[2], a * 0.96], 2);
          }

          // 7. Rising Volcanic Plumes & Bubbling Swamp Spores
          for (const isl of [left, right]) {
            for (let iz = 2; iz < GRID_N - 1; iz += 2) {
              for (let ix = 2; ix < GRID_N - 1; ix += 2) {
                const k = vIdx(ix, iz);
                const p = gridToLocal(ix, iz);
                const wx = isl.cx + p.lx;
                const wz = ISLAND_CZ + p.lz;
                const wy = isl.heights[k];

                if (isl.lava[k] >= 0.42) {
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
                } else if (isl.swamp[k] >= 0.46) {
                  const phase = (time * 0.44 + ix * 0.23 + iz * 0.31) % 1.0;
                  const fade = (1 - phase) * smoothstep(0.0, 0.20, phase);
                  fx.billboard(
                    wx + Math.sin(phase * 3.2 + ix) * 0.12,
                    wy + 0.14 + phase * 0.92,
                    wz + Math.cos(phase * 2.8 + iz) * 0.12,
                    0.12 + phase * 0.14,
                    curBasis.right,
                    curBasis.up,
                    [0.64, 0.36, 0.94, fade * 0.66],
                    2
                  );
                }
              }
            }
          }

          // 8. Transient Rings, Sparks & Golden Armageddon Sky Pillars
          for (const e of effects) {
            const t = 1 - clamp(e.life / e.maxLife, 0, 1);
            const alpha = (1 - t) * e.col[3];
            if (e.kind === "ring") {
              fx.ringXZ(e.x, e.y, e.z, lerp(e.rad0, e.rad1, t), [e.col[0], e.col[1], e.col[2], alpha]);
            } else if (e.kind === "spark") {
              fx.billboard(e.x, e.y, e.z, e.size * (1 - t * 0.35), curBasis.right, curBasis.up, [e.col[0], e.col[1], e.col[2], alpha], 2);
            } else if (e.kind === "pillar") {
              const wCur = e.width * (1.0 - t * 0.45);
              fx.beam(e.x, e.y, e.z, e.x, e.y + e.height, e.z, wCur, [e.col[0], e.col[1], e.col[2], alpha * 0.72], 0);
              fx.billboard(e.x, e.y + 0.3, e.z, wCur * 2.2, curBasis.right, curBasis.up, [1.0, 0.95, 0.62, alpha * 0.85], 2);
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
        designedSide,
        tool,
        questStep,
        step1Casts,
        armageddonTriggered,
        designedMana: Number(getDesignedIsland().mana.toFixed(1)),
        leftRuinedPct: calcRuinedPct(left),
        rightRuinedPct: calcRuinedPct(right),
        leftSettlements: countLivingTowns(left),
        rightSettlements: countLivingTowns(right),
      };
    },
  };
}

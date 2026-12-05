// Playable Entry #51: God-Game Sabotage Lab — Sculpted Sunlit Kingdom & Live 3-Breaker Sabotage Board!
// Step 1: Play a working sunlit god game (drag to flatten the glowing hill -> cottage pops up + Temple Keep fills with mana).
// Step 2: Pull a red Sabotage Breaker (Infinite Mana chain-lightning craters OR Mobile Wait-Timers paywall freeze).
// Step 3: Free 3-breaker sabotage sandbox ([1] Flatness, [2] Mana Cap, [3] Wait-Timers, [T] Restore/Break ALL).
import { clamp, lerp, smoothstep, screenRayToPlaneY } from "../../gl-utils.js";
import {
  createStudioRenderer,
  pushBox,
  projectToScreen,
  drawWorldPill,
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

// Demo-scaled economy, pacing & sabotage constants (heuristic tunings for a crisp ~2-minute session)
const MANA_START = 18;                         // [H] Starting mana pool
const MANA_MAX = 48;                           // [H] Maximum mana capacity
const MANA_REGEN_BASE = 0.9;                   // [H] Base passive mana trickle/sec when healthy
const MANA_REGEN_PER_COTTAGE = 0.45;           // [H] Bonus passive mana trickle/sec per Blue cottage
const MANA_ORB_INTERVAL_SEC = 1.25;            // [H] Golden mana orb launch cadence from cottages to Temple Keep
const MANA_BONUS_STEP1 = 14;                   // [H] Mana burst awarded upon flattening the Step 1 target hill
const MANA_BONUS_COTTAGE = 8;                  // [H] Mana burst awarded upon sculpting a bonus Blue cottage
const COST_BOLT = 12;                          // [H] Mana cost of one healthy Lightning Bolt
const WAIT_TIMER_ESCALATIONS_SEC = [299, 899, 1799, 3599]; // [H] Parody mobile wait-timers (5m -> 15m -> 30m -> 60m)
const BLUE_COTTAGE_CAP = 6;                    // [H] Maximum Blue cottages on the West island
const FLATTEN_BRUSH_RADIUS = 2.05;             // [H] Terrain flatten brush radius in world units
const BOLT_CLICK_COOLDOWN_SEC = 0.24;          // [H] Click cooldown for zero-cost chain lightning (Infinite Mana)
const BOLT_DRAG_COOLDOWN_SEC = 0.28;           // [H] Drag repeat interval for zero-cost chain lightning (Infinite Mana)
const STEP2_AUTO_ADVANCE_SEC = 2.0;            // [H] Dwell time after pulling a breaker before unlocking Step 3 sandbox
const CRATER_HEAL_RATE = 0.42;                 // [H] Crater terrain recovery rate/sec after restoring Mana Cap
const SCORCH_HEAL_RATE = 0.48;                 // [H] Scorch fade rate/sec after restoring Mana Cap
const VILLAGER_SPEED = 1.05;                   // [H] Autonomous villager strolling speed (world units/sec)
const BONUS_COTTAGE_COOLDOWN_SEC = 1.6;        // [H] Cooldown between bonus sculpted Blue cottages
const IGNORE_FLATNESS_SPAWN_CD_SEC = 1.4;      // [H] Cooldown between tilted cliff-cottages when Flatness is sabotaged
const AUTO_VOLLEY_TARGETS = [                  // [H] 5-bolt dramatic storm cascade across both islands when Mana Cap breaks
  { x: 2.85, z: 0.15, delay: 0.0, chain: true },
  { x: -1.45, z: -0.40, delay: 0.16, chain: true },
  { x: 3.75, z: -0.95, delay: 0.34, chain: false },
  { x: 3.15, z: 1.35, delay: 0.54, chain: true },
  { x: -0.85, z: 0.85, delay: 0.74, chain: false },
];

// Sculpted twin-lobe island grid (26 x 22 quads, 15.6 x 12.6 world units)
const NX = 26;
const NZ = 22;
const VX = NX + 1;
const VZ = NZ + 1;
const VCOUNT = VX * VZ;
const SIZE_X = 15.6;
const SIZE_Z = 12.6;
const X0 = -SIZE_X * 0.5;
const Z0 = -SIZE_Z * 0.5;
const DX = SIZE_X / NX;
const DZ = SIZE_Z / NZ;
const OCEAN_Y = -0.05;

// Key diorama landmarks
const BLUE_KEEP = { x: -4.05, z: -0.35 };
const RED_KEEP = { x: 4.15, z: -0.40 };
const TARGET_HILL = { x: -1.85, z: 1.55, targetY: 0.90, radius: 2.15 };
const BRIDGE = { x0: -1.15, x1: 1.85, zCenter: 0.15, halfW: 0.52 };

// Sky & lighting presets (healthy golden-hour sunlight vs stormy dystopian sabotage twilight)
const SKY_HEALTHY = {
  top: [0.20, 0.50, 0.86],
  mid: [0.50, 0.76, 0.94],
  bot: [0.80, 0.90, 0.95],
  fog: [0.78, 0.89, 0.94],
  fogStart: 24,
  fogEnd: 62,
  ambLow: [0.22, 0.28, 0.34],
  ambHigh: [0.60, 0.68, 0.76],
  lightDir: [0.42, 0.86, 0.36],
};

const SKY_STORM = {
  top: [0.04, 0.05, 0.12],
  mid: [0.11, 0.10, 0.20],
  bot: [0.22, 0.15, 0.24],
  fog: [0.16, 0.14, 0.23],
  fogStart: 18,
  fogEnd: 50,
  ambLow: [0.11, 0.10, 0.17],
  ambHigh: [0.32, 0.28, 0.38],
  lightDir: [0.28, 0.76, 0.24],
};

function lerpVec3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function vIdx(ix, iz) {
  return iz * VX + ix;
}

function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  const studio = createStudioRenderer(gl, {
    skyTop: SKY_HEALTHY.top,
    skyMid: SKY_HEALTHY.mid,
    skyBot: SKY_HEALTHY.bot,
    fogColor: SKY_HEALTHY.fog,
    fogStart: SKY_HEALTHY.fogStart,
    fogEnd: SKY_HEALTHY.fogEnd,
    lightDir: SKY_HEALTHY.lightDir,
    ambLow: SKY_HEALTHY.ambLow,
    ambHigh: SKY_HEALTHY.ambHigh,
    orthoHalf: 11.8,
    lightPos: [7.5, 19.5, 7.2],
    lightTarget: [0, 0, 0],
    maxWorldVerts: 24000,
    maxFxVerts: 16000,
  });

  // Blender 5.2.3 LTS miniature diorama meshes (instanced via WebGL2 in studio-gl.js)
  const blueCottageGpu = studio.uploadMesh(buildCottageMesh([0.20, 0.56, 0.96]));
  const blueCastleGpu = studio.uploadMesh(buildCastleMesh([0.20, 0.56, 0.96]));
  const redCottageGpu = studio.uploadMesh(buildCottageMesh([0.92, 0.24, 0.28]));
  const redCastleGpu = studio.uploadMesh(buildCastleMesh([0.92, 0.24, 0.28]));
  const pineGpu = studio.uploadMesh(buildPineMesh());
  const blueVillagerGpu = studio.uploadMesh(buildVillagerMesh([0.22, 0.58, 0.98]));
  const redVillagerGpu = studio.uploadMesh(buildVillagerMesh([0.92, 0.24, 0.28]));
  const godHandGpu = studio.uploadMesh(buildGodHandMesh());

  const defaultCam = {
    dist: 18.8,
    pitch: 0.62,
    yaw: 0.14,
    targetX: -2.8,
    targetY: 0.4,
    targetZ: 0.4,
    fovDeg: 40,
    portraitTargetX: 0,
    portraitScale: 1.12,
    portraitMaxBoost: 2.20,
  };

  // Sculptable heightfield layers
  const baseH = new Float32Array(VCOUNT);
  const currH = new Float32Array(VCOUNT);
  const spikeH = new Float32Array(VCOUNT);
  const craterH = new Float32Array(VCOUNT);
  const scorchMap = new Float32Array(VCOUNT);

  // Live 3-breaker rules (all healthy = true on start)
  const rules = {
    flatness: true,
    mana: true,
    noTimers: true,
  };

  // Progression & gameplay state
  let questStep = 1; // 1 = Flatten hill, 2 = Pull a sabotage breaker, 3 = Restore harmony / Free sandbox
  let step1Progress = 0;
  let step1Done = false;
  let step2WatchTimer = 0;
  let hasRestoredOnce = false;
  let tool = "flatten"; // "flatten" | "lightning"

  let time = 0;
  let moodT = 0;       // 0 = sunlit golden-hour, 1 = stormy dystopian twilight
  let spikeLerp = 0;   // 0..1 smooth eruption of Ignore-Flatness jagged spikes
  let mana = MANA_START;
  let templeManaGlow = 0.25;
  let shakeTimer = 0;
  let shakeMag = 0;
  let worldDirty = true;
  let userInteracted = false;

  // World entities
  const cottages = [];  // { id, team, x, z, yaw, scale, popT, waitSec, tiltDir, popupShake, isTarget }
  const villagers = []; // { id, team, x, z, yaw, targetX, targetZ, walkPhase, speedNorm, waitT, cheerT }
  const pines = [];     // { x, z, yaw, scale, highland }
  const bolts = [];     // { pts: [[x,y,z],...], t, dur, col }
  const pendingVolley = []; // { x, z, delay, chain } staggered auto-bolts on Infinite Mana pull
  const shockwaves = [];// { x, y, z, rad, maxRad, col, t, dur }
  const particles = []; // { x, y, z, vx, vy, vz, col, rad, life, maxLife }
  const manaOrbs = [];  // { sx, sy, sz, tx, ty, tz, t, dur }
  const toasts = [];    // { x, y, z, textEn, textPl, col, t, dur }
  const timerHitRects = []; // screen hitboxes for Wait-Timer paywall popups

  let nextId = 1;
  let manaOrbTimer = 0.6;
  let dragSculptAcc = 0;
  let dragBoltCooldown = 0;
  let ignoreFlatnessSpawnCd = 0;
  let bonusCottageCd = 0;
  let sculptSoundCd = 0;

  // Pointer, camera & golden God-Hand state
  let lastCam = { ...defaultCam };
  let lastCssW = 1280;
  let lastCssH = 720;
  let lastBasis = null;
  let lastViewProj = null;
  let hoverPos = null;
  let pointerDown = false;
  let pointerClaimed = false;
  let pointerMovedOnce = false;
  let handPos = { x: TARGET_HILL.x, y: 3.6, z: TARGET_HILL.z, yaw: 0.28, dip: 0, electric: 0 };

  function sabotagedCount() {
    return (rules.flatness ? 0 : 1) + (rules.mana ? 0 : 1) + (rules.noTimers ? 0 : 1);
  }

  function vertexFinalH(i) {
    return currH[i] + spikeH[i] * spikeLerp + craterH[i];
  }

  function bridgeDeckY(wx, wz) {
    if (wx < BRIDGE.x0 || wx > BRIDGE.x1) return null;
    if (Math.abs(wz - BRIDGE.zCenter) > BRIDGE.halfW) return null;
    const u = (wx - BRIDGE.x0) / (BRIDGE.x1 - BRIDGE.x0);
    const arch = Math.sin(u * Math.PI) * 0.22;
    return 0.44 + arch;
  }

  // Bilinear surface height query (includes stone bridge deck)
  function sampleTerrainY(wx, wz) {
    const fx = clamp((wx - X0) / DX, 0, NX - 1e-4);
    const fz = clamp((wz - Z0) / DZ, 0, NZ - 1e-4);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const h00 = vertexFinalH(vIdx(ix, iz));
    const h10 = vertexFinalH(vIdx(ix + 1, iz));
    const h01 = vertexFinalH(vIdx(ix, iz + 1));
    const h11 = vertexFinalH(vIdx(ix + 1, iz + 1));
    const hx0 = h00 + (h10 - h00) * tx;
    const hx1 = h01 + (h11 - h01) * tx;
    return hx0 + (hx1 - hx0) * tz;
  }

  function sampleSurfaceY(wx, wz) {
    const bY = bridgeDeckY(wx, wz);
    const tY = sampleTerrainY(wx, wz);
    return bY != null ? Math.max(bY, tY) : tY;
  }

  function isOnIsland(wx, wz) {
    if (wx < X0 + 0.3 || wx > -X0 - 0.3 || wz < Z0 + 0.3 || wz > -Z0 - 0.3) return false;
    return sampleSurfaceY(wx, wz) > OCEAN_Y + 0.02;
  }

  function triggerShake(mag = 0.25, dur = 0.38) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  function spawnParticles(x, y, z, count, col, speed = 3.0, lift = 3.2, radBase = 0.12) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      const life = 0.55 + Math.random() * 0.55;
      particles.push({
        x: x + (Math.random() - 0.5) * 0.45,
        y: y + Math.random() * 0.25,
        z: z + (Math.random() - 0.5) * 0.45,
        vx: Math.cos(a) * sp,
        vy: 1.2 + Math.random() * lift,
        vz: Math.sin(a) * sp,
        col,
        rad: radBase + Math.random() * 0.11,
        life,
        maxLife: life,
      });
    }
    if (particles.length > 220) particles.splice(0, particles.length - 220);
  }

  function addShockwave(x, y, z, maxRad, col, dur = 0.72) {
    shockwaves.push({ x, y, z, rad: 0.3, maxRad, col, t: 0, dur });
    if (shockwaves.length > 26) shockwaves.shift();
  }

  function addToast(x, y, z, textEn, textPl, col = "#fde047", dur = 1.45) {
    toasts.push({ x, y, z, textEn, textPl, col, t: 0, dur });
    if (toasts.length > 6) toasts.shift();
  }

  // ---- Sculpted Island Generation ----
  function generateBaseIsland() {
    for (let iz = 0; iz <= NZ; iz++) {
      for (let ix = 0; ix <= NX; ix++) {
        const wx = X0 + ix * DX;
        const wz = Z0 + iz * DZ;

        // West lobe (Blue Kingdom)
        const angW = Math.atan2(wz - 0.15, wx + 3.45);
        const modW = 1.0 + 0.08 * Math.sin(angW * 2.0 + 0.7) + 0.05 * Math.cos(angW * 3.0 - 0.5);
        const dw = Math.hypot((wx + 3.45) / (4.40 * modW), (wz - 0.15) / (4.95 * modW));

        // East lobe (Red Rival Highlands)
        const angE = Math.atan2(wz + 0.10, wx - 4.10);
        const modE = 1.0 + 0.09 * Math.cos(angE * 2.0 - 0.4) + 0.05 * Math.sin(angE * 3.0 + 0.6);
        const de = Math.hypot((wx - 4.10) / (3.55 * modE), (wz + 0.10) / (4.45 * modE));

        let h = -0.82;

        // West sunlit emerald hills & gentle golden beaches
        if (dw < 1.24) {
          const coast = 1.0 - smoothstep(0.66, 1.18, dw);
          const rolling = 0.24 * Math.sin(wx * 0.65 + 0.4) * Math.cos(wz * 0.58 - 0.3)
                        + 0.14 * Math.sin((wx - wz) * 0.9);
          // Scenic northern pine slope
          const northHill = 0.68 * Math.exp(-((wx + 4.95) ** 2 + (wz + 2.55) ** 2) / 3.4);
          const westH = -0.78 + coast * (1.72 + rolling + northHill);
          h = Math.max(h, westH);
        }

        // East rugged highland hill
        if (de < 1.22) {
          const coastE = 1.0 - smoothstep(0.64, 1.16, de);
          const highland = 0.88 * Math.exp(-((wx - 4.25) ** 2 + (wz + 0.45) ** 2) / 5.2);
          const crag = 0.18 * Math.cos(wx * 1.15 - wz * 0.95);
          const eastH = -0.78 + coastE * (1.68 + highland + crag);
          h = Math.max(h, eastH);
        }

        // Carve sparkling turquoise inlet cleanly between the two lobes
        const inletDist = Math.abs(wx - 0.35 - 0.32 * Math.sin(wz * 0.48));
        const inletCut = 1.0 - smoothstep(0.45, 1.65, inletDist);
        h = lerp(h, -0.44, inletCut * 0.92);

        // Keep outer boundary cleanly submerged
        const edgeX = Math.min(ix, NX - ix);
        const edgeZ = Math.min(iz, NZ - iz);
        if (edgeX <= 1 || edgeZ <= 1) {
          h = Math.min(h, -0.68);
        }

        // Smooth level terrace for Blue Temple Keep
        const dBlueKeep = Math.hypot(wx - BLUE_KEEP.x, wz - BLUE_KEEP.z);
        if (dBlueKeep < 1.85) {
          h = lerp(h, 0.96, 1.0 - smoothstep(0.95, 1.85, dBlueKeep));
        }

        // Cozy flat nooks for the 2 starter Blue cottages
        const dCot1 = Math.hypot(wx + 5.25, wz - 1.35);
        if (dCot1 < 1.35) h = lerp(h, 0.84, 1.0 - smoothstep(0.65, 1.35, dCot1));
        const dCot2 = Math.hypot(wx + 2.55, wz + 1.95);
        if (dCot2 < 1.35) h = lerp(h, 0.88, 1.0 - smoothstep(0.65, 1.35, dCot2));

        // Flat highland perch for Red Watchtower & 2 Red cottages
        const dRedKeep = Math.hypot(wx - RED_KEEP.x, wz - RED_KEEP.z);
        if (dRedKeep < 1.65) {
          h = lerp(h, 1.62, 1.0 - smoothstep(0.85, 1.65, dRedKeep));
        }
        const dRed1 = Math.hypot(wx - 2.95, wz - 1.35);
        if (dRed1 < 1.25) h = lerp(h, 0.95, 1.0 - smoothstep(0.55, 1.25, dRed1));
        const dRed2 = Math.hypot(wx - 4.95, wz - 1.45);
        if (dRed2 < 1.25) h = lerp(h, 1.05, 1.0 - smoothstep(0.55, 1.25, dRed2));

        // Prominent bumpy sunlit hill for Step 1 Flatten quest right beside Blue town!
        const dTarget = Math.hypot(wx - TARGET_HILL.x, wz - TARGET_HILL.z);
        if (dTarget < TARGET_HILL.radius) {
          const mound = Math.pow(1.0 - dTarget / TARGET_HILL.radius, 1.55);
          const ridge = 1.0 + 0.16 * Math.sin(wx * 2.6 + wz * 2.2);
          h = Math.max(h, 0.90) + mound * 1.28 * ridge;
        }

        const i = vIdx(ix, iz);
        baseH[i] = h;
        currH[i] = h;
        spikeH[i] = 0;
        craterH[i] = 0;
        scorchMap[i] = 0;
      }
    }
  }

  function rebuildSpikePattern() {
    spikeH.fill(0);
    for (let iz = 2; iz <= NZ - 2; iz++) {
      for (let ix = 2; ix <= NX - 2; ix++) {
        const i = vIdx(ix, iz);
        if (currH[i] < 0.18) continue;
        const wx = X0 + ix * DX;
        const wz = Z0 + iz * DZ;
        // Erupt sharp dramatic spikes right under cottages!
        let maxSpike = 0;
        for (const c of cottages) {
          const d = Math.hypot(wx - c.x, wz - c.z);
          if (d < 0.95) {
            maxSpike = Math.max(maxSpike, (1.0 - d / 0.95) * 1.45);
          }
        }
        // Plus scattered jagged rocky needles across slopes
        const hsh = ((ix * 41 + iz * 83 + ix * iz * 17) & 255) / 255;
        if (hsh > 0.72) {
          const dKeepB = Math.hypot(wx - BLUE_KEEP.x, wz - BLUE_KEEP.z);
          const dKeepR = Math.hypot(wx - RED_KEEP.x, wz - RED_KEEP.z);
          if (dKeepB > 1.5 && dKeepR > 1.5) {
            maxSpike = Math.max(maxSpike, 0.55 + (hsh - 0.72) * 3.1);
          }
        }
        spikeH[i] = maxSpike;
      }
    }
  }

  function buildPines() {
    pines.length = 0;
    const spots = [
      // West Blue pine groves (framing the village without blocking sightlines)
      { x: -5.85, z: -2.05, s: 1.05, hi: false },
      { x: -5.15, z: -2.85, s: 1.18, hi: false },
      { x: -4.25, z: -3.20, s: 0.96, hi: false },
      { x: -3.45, z: -3.05, s: 0.88, hi: false },
      { x: -6.20, z: -0.75, s: 0.94, hi: false },
      { x: -6.35, z: 0.25, s: 0.82, hi: false },
      { x: -5.85, z: 2.55, s: 0.92, hi: false },
      { x: -4.75, z: 3.15, s: 0.86, hi: false },
      { x: -3.55, z: 3.35, s: 0.78, hi: false },
      { x: -1.65, z: -2.85, s: 0.85, hi: false },
      // East Red highland pines
      { x: 2.55, z: -2.45, s: 0.94, hi: true },
      { x: 3.45, z: -2.95, s: 1.08, hi: true },
      { x: 5.55, z: -1.95, s: 1.02, hi: true },
      { x: 6.15, z: -0.65, s: 0.90, hi: true },
      { x: 5.95, z: 0.75, s: 0.84, hi: true },
      { x: 3.85, z: 2.65, s: 0.88, hi: true },
      { x: 2.35, z: 2.45, s: 0.78, hi: true },
    ];
    for (let k = 0; k < spots.length; k++) {
      const p = spots[k];
      if (sampleTerrainY(p.x, p.z) > 0.28) {
        pines.push({
          x: p.x,
          z: p.z,
          scale: p.s,
          yaw: (k * 1.37) % (Math.PI * 2),
          highland: p.hi,
        });
      }
    }
  }

  function addCottage(team, x, z, { instant = true, isTarget = false } = {}) {
    const teamCount = cottages.filter((c) => c.team === team).length;
    const c = {
      id: nextId++,
      team,
      x,
      z,
      yaw: ((nextId * 1.15) % 1.4) - 0.45,
      scale: 0.88 + (nextId % 3) * 0.04,
      popT: instant ? 1.0 : 0.0,
      waitSec: WAIT_TIMER_ESCALATIONS_SEC[teamCount % WAIT_TIMER_ESCALATIONS_SEC.length],
      tiltDir: (nextId & 1) ? 1 : -1,
      popupShake: 0,
      isTarget,
    };
    cottages.push(c);
    rebuildSpikePattern();
    return c;
  }

  function pickVillagerWaypoint(team) {
    if (team === 0) {
      const pts = [
        { x: -3.2, z: 0.6 },
        { x: -4.6, z: 1.1 },
        { x: -2.4, z: -1.1 },
        { x: -2.2, z: 1.1 },
        { x: -3.8, z: 2.1 },
        { x: -1.3, z: 0.2 },
        { x: 0.35, z: 0.15 }, // Stroll onto the warm stone bridge!
      ];
      if (step1Done) pts.push({ x: TARGET_HILL.x + 0.5, z: TARGET_HILL.z - 0.4 });
      const p = pts[Math.floor(Math.random() * pts.length)];
      return { x: p.x + (Math.random() - 0.5) * 0.7, z: p.z + (Math.random() - 0.5) * 0.7 };
    }
    const pts = [
      { x: 3.2, z: 0.5 },
      { x: 4.5, z: 0.9 },
      { x: 3.1, z: -1.1 },
      { x: 4.9, z: 0.2 },
      { x: 2.1, z: 0.2 },
    ];
    const p = pts[Math.floor(Math.random() * pts.length)];
    return { x: p.x + (Math.random() - 0.5) * 0.65, z: p.z + (Math.random() - 0.5) * 0.65 };
  }

  function addVillager(team, x, z, cheerT = 0) {
    const wp = pickVillagerWaypoint(team);
    const v = {
      id: nextId++,
      team,
      x,
      z,
      yaw: team === 0 ? 1.0 : -1.0,
      targetX: wp.x,
      targetZ: wp.z,
      walkPhase: Math.random() * 6.28,
      speedNorm: 0.7,
      waitT: Math.random() * 1.2,
      cheerT,
    };
    villagers.push(v);
    return v;
  }

  function rebuildWorldMesh() {
    worldDirty = false;
    const buf = [];

    // 1. Endless horizon-fogged sunlit ocean
    pushEndlessOcean(buf, OCEAN_Y, 95, [0.10, 0.48, 0.72]);

    // 2. Sculpted organic twin-lobe island (26 x 22)
    pushSculptedIsland(buf, {
      cx: 0,
      cz: 0,
      sizeX: SIZE_X,
      sizeZ: SIZE_Z,
      nx: NX,
      nz: NZ,
      sampleHeight(_wx, _wz, ix, iz) {
        return vertexFinalH(vIdx(ix, iz));
      },
      sampleColor(wx, wz, h, slope, ix, iz) {
        const i = vIdx(ix, iz);
        const scorch = clamp(scorchMap[i], 0, 1);
        const spike = clamp(spikeH[i] * spikeLerp, 0, 1.4);

        let r, g, b;
        if (h < 0.04) {
          // Wet golden cove floor
          r = 0.80; g = 0.72; b = 0.50;
        } else if (h < 0.24) {
          // Golden beach blending smoothly into sunlit grass
          const t = smoothstep(0.04, 0.24, h);
          const gR = wx < 0.35 ? 0.30 : 0.44;
          const gG = wx < 0.35 ? 0.71 : 0.65;
          const gB = wx < 0.35 ? 0.30 : 0.29;
          r = lerp(0.92, gR, t);
          g = lerp(0.84, gG, t);
          b = lerp(0.58, gB, t);
        } else {
          const elev = clamp((h - 0.24) / 1.5, 0, 1);
          if (wx < 0.35) {
            // West Blue Kingdom: rich sunlit emerald hills
            r = lerp(0.32, 0.24, elev);
            g = lerp(0.74, 0.58, elev);
            b = lerp(0.30, 0.26, elev);
          } else {
            // East Red Highlands: sunlit warm sage & highland ochre
            r = lerp(0.45, 0.56, elev);
            g = lerp(0.66, 0.57, elev);
            b = lerp(0.30, 0.32, elev);
          }

          // Warm golden-green highlight on the Step 1 target hill before it's flattened
          if (questStep === 1 && !step1Done) {
            const dT = Math.hypot(wx - TARGET_HILL.x, wz - TARGET_HILL.z);
            if (dT < TARGET_HILL.radius) {
              const glow = (1.0 - dT / TARGET_HILL.radius) * 0.26;
              r = lerp(r, 0.88, glow);
              g = lerp(g, 0.86, glow);
              b = lerp(b, 0.34, glow);
            }
          }
        }

        // Steep cliff rock faces
        const cliff = smoothstep(0.24, 0.54, slope);
        r = lerp(r, 0.56, cliff * 0.78);
        g = lerp(g, 0.52, cliff * 0.78);
        b = lerp(b, 0.45, cliff * 0.78);

        // Ignore-Flatness jagged slate spikes
        if (spike > 0.08) {
          const st = clamp(spike * 0.85, 0, 1);
          r = lerp(r, 0.34, st);
          g = lerp(g, 0.32, st);
          b = lerp(b, 0.38, st);
        }

        // Moody sabotage desaturation
        if (moodT > 0.01) {
          const m = moodT * 0.32;
          r = lerp(r, r * 0.78 + 0.06, m);
          g = lerp(g, g * 0.70 + 0.03, m);
          b = lerp(b, b * 0.84 + 0.06, m);
        }

        // Lightning crater char & glowing ember rim
        if (scorch > 0.02) {
          const rim = smoothstep(0.15, 0.45, scorch) * (1.0 - smoothstep(0.55, 0.92, scorch));
          r = lerp(r, 0.16, scorch * 0.90) + rim * 0.52;
          g = lerp(g, 0.14, scorch * 0.90) + rim * 0.18;
          b = lerp(b, 0.16, scorch * 0.90) + rim * 0.04;
        }

        return [clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1)];
      },
      matId: 4,
    });

    // 3. Handcrafted Warm Stone Bridge spanning the sparkling turquoise inlet
    const stoneWarm = [0.76, 0.71, 0.62];
    const stoneTrim = [0.62, 0.58, 0.52];
    const lanternCol = moodT < 0.5 ? [1.0, 0.84, 0.34] : [0.95, 0.36, 0.28];
    const segs = 5;
    const segLen = (BRIDGE.x1 - BRIDGE.x0) / segs;
    for (let s = 0; s < segs; s++) {
      const sx0 = BRIDGE.x0 + s * segLen;
      const sx1 = sx0 + segLen + 0.03;
      const u = (s + 0.5) / segs;
      const deckY = 0.44 + Math.sin(u * Math.PI) * 0.22;
      pushBox(buf, sx0, sx1, deckY - 0.18, deckY, BRIDGE.zCenter - BRIDGE.halfW, BRIDGE.zCenter + BRIDGE.halfW, stoneWarm, 1);
      // Low stone parapets on north & south edges
      pushBox(buf, sx0, sx1, deckY, deckY + 0.18, BRIDGE.zCenter - BRIDGE.halfW, BRIDGE.zCenter - BRIDGE.halfW + 0.11, stoneTrim, 1);
      pushBox(buf, sx0, sx1, deckY, deckY + 0.18, BRIDGE.zCenter + BRIDGE.halfW - 0.11, BRIDGE.zCenter + BRIDGE.halfW, stoneTrim, 1);
    }
    // Sturdy stone arch piers anchored in the turquoise inlet
    for (const px of [-0.35, 1.05]) {
      pushBox(buf, px - 0.18, px + 0.18, -0.45, 0.54, BRIDGE.zCenter - BRIDGE.halfW + 0.04, BRIDGE.zCenter + BRIDGE.halfW - 0.04, stoneTrim, 1);
    }
    // Bridge end bollards + warm golden lanterns
    for (const bx of [BRIDGE.x0 + 0.08, BRIDGE.x1 - 0.08]) {
      for (const bz of [BRIDGE.zCenter - BRIDGE.halfW + 0.06, BRIDGE.zCenter + BRIDGE.halfW - 0.06]) {
        pushBox(buf, bx - 0.09, bx + 0.09, 0.42, 0.74, bz - 0.09, bz + 0.09, stoneTrim, 1);
        pushBox(buf, bx - 0.06, bx + 0.06, 0.74, 0.86, bz - 0.06, bz + 0.06, lanternCol, 2);
      }
    }

    studio.setWorldData(buf);
  }

  // ---- Gameplay Mechanics ----
  function spawnLightningStrike(wx, wz, { chain = false, fiery = !rules.mana } = {}) {
    const strikes = [{ x: wx, z: wz }];
    if (chain) {
      // Absurd multi-strike chain lightning craters across the island!
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * Math.PI * 2;
        const dist = 1.6 + Math.random() * 2.8;
        const cx = clamp(wx + Math.cos(a) * dist, -6.2, 6.2);
        const cz = clamp(wz + Math.sin(a) * dist, -4.4, 4.4);
        if (sampleTerrainY(cx, cz) > 0.05) strikes.push({ x: cx, z: cz });
      }
    }

    for (let sIdx = 0; sIdx < strikes.length; sIdx++) {
      const st = strikes[sIdx];
      const gy = Math.max(OCEAN_Y + 0.05, sampleSurfaceY(st.x, st.z));

      // Jagged 3D lightning bolt from sky to impact point
      const pts = [];
      const steps = 6;
      for (let k = 0; k <= steps; k++) {
        const frac = k / steps;
        const jitter = k === 0 || k === steps ? 0 : (1.0 - Math.abs(frac - 0.5) * 1.4) * 0.58;
        pts.push([
          st.x + (k === steps ? 0 : (Math.random() - 0.5) * jitter * 2 + (k % 2 ? 0.14 : -0.14)),
          lerp(11.2, gy, frac),
          st.z + (k === steps ? 0 : (Math.random() - 0.5) * jitter * 2 + (k % 2 ? -0.12 : 0.12)),
        ]);
      }
      bolts.push({
        pts,
        t: 0,
        dur: fiery ? 0.68 + sIdx * 0.08 : 0.42 + sIdx * 0.06,
        col: fiery ? [1.0, 0.56, 0.18, 0.98] : [0.55, 0.90, 1.0, 0.98],
      });

      // Chain arc jumping from previous impact to this one
      if (sIdx > 0) {
        const prev = strikes[sIdx - 1];
        const py = Math.max(0.2, sampleSurfaceY(prev.x, prev.z)) + 0.55;
        const midX = (prev.x + st.x) * 0.5 + (Math.random() - 0.5) * 0.6;
        const midZ = (prev.z + st.z) * 0.5 + (Math.random() - 0.5) * 0.6;
        bolts.push({
          pts: [
            [prev.x, py, prev.z],
            [midX, Math.max(py, gy) + 1.35, midZ],
            [st.x, gy + 0.45, st.z],
          ],
          t: 0,
          dur: fiery ? 0.64 : 0.40,
          col: [1.0, 0.84, 0.32, 0.96],
        });
      }

      // Carve smoking crater into sculpted terrain
      const rad = fiery ? 1.88 : 1.18;
      const depth = fiery ? 0.58 : 0.26;
      for (let iz = 1; iz < NZ; iz++) {
        for (let ix = 1; ix < NX; ix++) {
          const vx = X0 + ix * DX;
          const vz = Z0 + iz * DZ;
          const d = Math.hypot(vx - st.x, vz - st.z);
          if (d >= rad) continue;
          const i = vIdx(ix, iz);
          if (currH[i] < 0.06) continue;
          const f = 1.0 - d / rad;
          const smooth = f * f;
          craterH[i] = clamp(craterH[i] - smooth * depth, -0.86, 0);
          scorchMap[i] = clamp(scorchMap[i] + f * (fiery ? 1.0 : 0.65), 0, 1);
        }
      }

      addShockwave(st.x, gy + 0.12, st.z, fiery ? 3.45 : 1.9, fiery ? [1.0, 0.42, 0.16, 0.98] : [0.45, 0.88, 1.0, 0.95], fiery ? 0.96 : 0.68);
      spawnParticles(st.x, gy + 0.25, st.z, fiery ? 26 : 12, fiery ? [1.0, 0.52, 0.14] : [0.55, 0.92, 1.0], 4.2, 4.8, 0.16);
    }

    worldDirty = true;
    handPos.electric = 1.0;
    triggerShake(fiery ? 0.46 : 0.18, fiery ? 0.55 : 0.24);
    if (userInteracted) {
      if (fiery) audio?.golemShatter?.(true);
      else audio?.hammerImpact?.(true, true);
    }
  }

  function triggerInfiniteManaVolley() {
    pendingVolley.length = 0;
    const ty = sampleTerrainY(2.85, 0.15);
    addToast(2.85, ty + 2.5, 0.15, "⚡ ∞ FREE STORM!", "⚡ ∞ DARMOWA BURZA!", "#fb923c", 1.85);
    for (const t of AUTO_VOLLEY_TARGETS) {
      if (t.delay <= 0) {
        spawnLightningStrike(t.x, t.z, { chain: t.chain, fiery: true });
      } else {
        pendingVolley.push({ x: t.x, z: t.z, delay: t.delay, chain: t.chain });
      }
    }
  }

  function completeStep1() {
    if (step1Done) return;
    step1Done = true;
    step1Progress = 1.0;

    // Snap the target hill into a crisp lush green terrace
    for (let iz = 1; iz < NZ; iz++) {
      for (let ix = 1; ix < NX; ix++) {
        const vx = X0 + ix * DX;
        const vz = Z0 + iz * DZ;
        const d = Math.hypot(vx - TARGET_HILL.x, vz - TARGET_HILL.z);
        if (d < TARGET_HILL.radius) {
          const f = 1.0 - smoothstep(0.65, TARGET_HILL.radius, d);
          const i = vIdx(ix, iz);
          currH[i] = lerp(currH[i], TARGET_HILL.targetY, f * 0.92);
        }
      }
    }
    worldDirty = true;

    // Pop up brand-new cozy Blue Cottage + confetti sparkles + Temple mana aura + cheering villager!
    const cot = addCottage(0, TARGET_HILL.x, TARGET_HILL.z, { instant: false, isTarget: true });
    const ty = sampleTerrainY(cot.x, cot.z);
    spawnParticles(cot.x, ty + 0.4, cot.z, 26, [1.0, 0.86, 0.28], 3.6, 4.5, 0.14);
    spawnParticles(cot.x, ty + 0.35, cot.z, 14, [0.32, 0.95, 0.56], 2.8, 3.8, 0.12);
    addShockwave(cot.x, ty + 0.10, cot.z, 2.9, [1.0, 0.86, 0.30, 0.95], 0.92);

    // Send golden mana orbs soaring to the Blue Temple Keep!
    const keepY = sampleTerrainY(BLUE_KEEP.x, BLUE_KEEP.z) + 2.3;
    for (let k = 0; k < 5; k++) {
      manaOrbs.push({
        sx: cot.x + (Math.random() - 0.5) * 0.4,
        sy: ty + 0.9,
        sz: cot.z + (Math.random() - 0.5) * 0.4,
        tx: BLUE_KEEP.x,
        ty: keepY,
        tz: BLUE_KEEP.z,
        t: -k * 0.10,
        dur: 0.85,
      });
    }
    mana = clamp(mana + MANA_BONUS_STEP1, 0, MANA_MAX);
    templeManaGlow = 1.0;

    addVillager(0, cot.x + 0.55, cot.z + 0.45, 2.8);
    addToast(cot.x, ty + 1.5, cot.z, "+1 COTTAGE ✦", "+1 CHATA ✦", "#fde047", 1.7);
    if (userInteracted) audio?.goalWin?.();

    questStep = 2;
    requestHudRefresh?.();
  }

  function applyFlattenBrush(wx, wz, strength) {
    // Sabotaged Flatness Rule: terrain sculpting does NOTHING!
    if (!rules.flatness) {
      if (sculptSoundCd <= 0) {
        sculptSoundCd = 0.24;
        if (userInteracted) audio?.inputIgnored?.();
        const gy = sampleSurfaceY(wx, wz);
        spawnParticles(wx, gy + 0.2, wz, 5, [0.68, 0.66, 0.72], 1.6, 1.5, 0.10);
        addToast(wx, gy + 1.15, wz, "FLATNESS IGNORED!", "PŁASKOŚĆ ZIGNOROWANA!", "#f87171", 1.0);
      }
      // Occasionally spawn an absurdly tilted cottage right on a jagged cliff spike!
      if (ignoreFlatnessSpawnCd <= 0 && wx < 0.0 && cottages.filter((c) => c.team === 0).length < BLUE_COTTAGE_CAP) {
        const nearAny = cottages.some((c) => Math.hypot(c.x - wx, c.z - wz) < 1.55)
          || Math.hypot(wx - BLUE_KEEP.x, wz - BLUE_KEEP.z) < 1.9;
        if (!nearAny && sampleTerrainY(wx, wz) > 0.45) {
          addCottage(0, wx, wz, { instant: false });
          ignoreFlatnessSpawnCd = IGNORE_FLATNESS_SPAWN_CD_SEC;
        }
      }
      return;
    }

    const rad = FLATTEN_BRUSH_RADIUS;
    const dTarget = Math.hypot(wx - TARGET_HILL.x, wz - TARGET_HILL.z);
    const onTargetHill = !step1Done && dTarget < 3.1;

    // Determine target flat terrace height (either Step 1 plateau or local neighborhood average)
    let goalY = TARGET_HILL.targetY;
    if (!onTargetHill) {
      let sum = 0, cnt = 0;
      for (let iz = 1; iz < NZ; iz++) {
        for (let ix = 1; ix < NX; ix++) {
          const vx = X0 + ix * DX;
          const vz = Z0 + iz * DZ;
          const d = Math.hypot(vx - wx, vz - wz);
          if (d < rad && currH[vIdx(ix, iz)] > 0.12) {
            sum += currH[vIdx(ix, iz)];
            cnt++;
          }
        }
      }
      goalY = cnt > 0 ? clamp(sum / cnt, 0.55, 1.45) : 0.90;
    }

    let movedSum = 0;
    for (let iz = 1; iz < NZ; iz++) {
      for (let ix = 1; ix < NX; ix++) {
        const vx = X0 + ix * DX;
        const vz = Z0 + iz * DZ;
        const d = Math.hypot(vx - wx, vz - wz);
        if (d >= rad) continue;
        const i = vIdx(ix, iz);
        if (currH[i] < 0.18) continue; // preserve beaches & coastline!
        const w = (1.0 - d / rad) * strength;
        const oldH = currH[i];
        const nextH = lerp(oldH, goalY, clamp(w, 0, 0.65));
        currH[i] = nextH;
        movedSum += Math.abs(nextH - oldH);
        // Sculpting also heals minor scorch under the brush
        if (scorchMap[i] > 0) scorchMap[i] = Math.max(0, scorchMap[i] - w * 0.4);
      }
    }

    if (movedSum > 0.002 || onTargetHill) {
      worldDirty = true;
      const gy = sampleSurfaceY(wx, wz);
      if (sculptSoundCd <= 0) {
        sculptSoundCd = 0.13;
        if (userInteracted) audio?.wallClick?.(false);
        spawnParticles(wx, gy + 0.16, wz, 5, [0.54, 0.88, 0.40], 1.7, 1.8, 0.10);
      }
    }

    // Track Step 1 progress smoothly (~1.2-1.5s of dragging across the glowing hill)
    if (onTargetHill) {
      const peakH = sampleTerrainY(TARGET_HILL.x, TARGET_HILL.z);
      const heightFrac = clamp((2.12 - peakH) / (2.12 - TARGET_HILL.targetY - 0.12), 0, 1);
      step1Progress = clamp(Math.max(step1Progress + strength * 0.34, heightFrac), 0, 1);
      if (step1Progress >= 0.98) {
        completeStep1();
      }
    } else if (step1Done && bonusCottageCd <= 0 && wx < -0.7 && cottages.filter((c) => c.team === 0).length < BLUE_COTTAGE_CAP) {
      // Bonus healthy village growth when flattening other sunlit spots on the West island
      const nearAny = cottages.some((c) => Math.hypot(c.x - wx, c.z - wz) < 1.85)
        || Math.hypot(wx - BLUE_KEEP.x, wz - BLUE_KEEP.z) < 2.15;
      if (!nearAny && sampleTerrainY(wx, wz) > 0.55 && movedSum > 0.10) {
        const cot = addCottage(0, wx, wz, { instant: false });
        const ty = sampleTerrainY(cot.x, cot.z);
        spawnParticles(cot.x, ty + 0.35, cot.z, 18, [1.0, 0.86, 0.30], 3.0, 3.6, 0.12);
        addShockwave(cot.x, ty + 0.1, cot.z, 2.2, [1.0, 0.86, 0.30, 0.9], 0.72);
        addVillager(0, cot.x + 0.45, cot.z + 0.35, 2.0);
        mana = clamp(mana + MANA_BONUS_COTTAGE, 0, MANA_MAX);
        templeManaGlow = Math.max(templeManaGlow, 0.85);
        addToast(cot.x, ty + 1.4, cot.z, "+1 COTTAGE ✦", "+1 CHATA ✦", "#fde047", 1.35);
        if (userInteracted) audio?.coinPickup?.();
        bonusCottageCd = BONUS_COTTAGE_COOLDOWN_SEC;
      }
    }
  }

  function toggleRule(key) {
    rules[key] = !rules[key];
    const isNowHealthy = rules[key];
    worldDirty = true;

    if (key === "flatness") {
      rebuildSpikePattern();
      if (!isNowHealthy) {
        triggerShake(0.24, 0.34);
        for (const c of cottages) {
          const cy = sampleTerrainY(c.x, c.z);
          spawnParticles(c.x, cy + 0.4, c.z, 10, [0.58, 0.56, 0.62], 2.5, 3.0, 0.12);
        }
      }
    } else if (key === "mana") {
      if (!isNowHealthy) {
        // Immediate unmistakable 3-bolt lightning volley across the Red/central ridge (<0.5s)!
        triggerInfiniteManaVolley();
      } else {
        pendingVolley.length = 0;
      }
    } else if (key === "noTimers") {
      if (!isNowHealthy) {
        for (const c of cottages) {
          if (c.team === 0) c.popupShake = 1.0;
        }
      } else {
        // Celebrate villagers unfreezing!
        for (const v of villagers) {
          if (v.team === 0) {
            v.cheerT = 1.2;
            spawnParticles(v.x, sampleSurfaceY(v.x, v.z) + 0.5, v.z, 5, [0.35, 0.95, 0.58], 2.0, 2.6, 0.10);
          }
        }
      }
    }

    if (questStep === 3 && sabotagedCount() === 0) {
      hasRestoredOnce = true;
    }
    if (questStep === 2 && sabotagedCount() > 0) {
      step2WatchTimer = Math.max(step2WatchTimer, 0.1);
    }

    if (userInteracted) audio?.ruleSwitch?.(isNowHealthy);
    requestHudRefresh?.();
  }

  function toggleAllRules() {
    const anyBroken = sabotagedCount() > 0;
    const nextHealthy = anyBroken;
    rules.flatness = nextHealthy;
    rules.mana = nextHealthy;
    rules.noTimers = nextHealthy;
    worldDirty = true;
    rebuildSpikePattern();

    if (!nextHealthy) {
      triggerInfiniteManaVolley();
      for (const c of cottages) c.popupShake = 1.0;
      triggerShake(0.32, 0.42);
    } else {
      pendingVolley.length = 0;
      hasRestoredOnce = true;
      templeManaGlow = 1.0;
      const ky = sampleTerrainY(BLUE_KEEP.x, BLUE_KEEP.z);
      addShockwave(BLUE_KEEP.x, ky + 0.2, BLUE_KEEP.z, 5.5, [0.34, 0.95, 0.58, 0.92], 0.95);
      spawnParticles(BLUE_KEEP.x, ky + 1.4, BLUE_KEEP.z, 26, [1.0, 0.88, 0.36], 4.0, 4.4, 0.14);
      for (const v of villagers) if (v.team === 0) v.cheerT = 1.6;
      if (userInteracted) audio?.goalWin?.();
    }

    if (questStep < 3) questStep = 3;
    if (userInteracted) audio?.ruleSwitch?.(nextHealthy);
    requestHudRefresh?.();
  }

  function reset({ silentHud = false } = {}) {
    rules.flatness = true;
    rules.mana = true;
    rules.noTimers = true;
    questStep = 1;
    step1Progress = 0;
    step1Done = false;
    step2WatchTimer = 0;
    hasRestoredOnce = false;
    tool = "flatten";
    time = 0;
    moodT = 0;
    spikeLerp = 0;
    mana = MANA_START;
    templeManaGlow = 0.28;
    shakeTimer = 0;
    shakeMag = 0;
    pointerDown = false;
    pointerClaimed = false;
    pointerMovedOnce = false;
    dragSculptAcc = 0;
    dragBoltCooldown = 0;
    ignoreFlatnessSpawnCd = 0;
    bonusCottageCd = 0;

    cottages.length = 0;
    villagers.length = 0;
    bolts.length = 0;
    pendingVolley.length = 0;
    shockwaves.length = 0;
    particles.length = 0;
    manaOrbs.length = 0;
    toasts.length = 0;
    nextId = 1;

    generateBaseIsland();
    buildPines();

    // Starter Blue Kingdom cottages
    addCottage(0, -5.25, 1.35, { instant: true });
    addCottage(0, -2.55, -1.95, { instant: true });
    // Starter Red Rival highland cottages
    addCottage(1, 2.95, 1.35, { instant: true });
    addCottage(1, 4.95, 1.45, { instant: true });

    // Chunky lively villagers
    addVillager(0, -3.4, 0.65);
    addVillager(0, -4.6, 1.2);
    addVillager(0, -2.9, -1.2);
    addVillager(0, -1.8, -0.35);
    addVillager(0, -4.2, 2.05);

    addVillager(1, 3.25, 0.55);
    addVillager(1, 4.55, 0.95);
    addVillager(1, 3.55, -1.15);
    addVillager(1, 4.85, 0.15);

    handPos = { x: TARGET_HILL.x, y: 3.8, z: TARGET_HILL.z, yaw: 0.28, dip: 0, electric: 0 };
    worldDirty = true;
    rebuildWorldMesh();
    if (!silentHud) requestHudRefresh?.();
  }

  // ---- Height-Aware Surface Picking ----
  function pickSurface(worldY0) {
    if (!worldY0) return { pos: null, screen: null };
    if (!lastBasis || !lastViewProj) {
      return { pos: [worldY0[0], sampleSurfaceY(worldY0[0], worldY0[2]), worldY0[2]], screen: null };
    }
    const vp = lastViewProj;
    const wx = worldY0[0], wz = worldY0[2];
    const cx = vp[0] * wx + vp[8] * wz + vp[12];
    const cy = vp[1] * wx + vp[9] * wz + vp[13];
    const cw = vp[3] * wx + vp[11] * wz + vp[15];
    if (cw <= 1e-4) return { pos: null, screen: null };

    const ndcX = cx / cw;
    const ndcY = cy / cw;
    const screen = { x: (ndcX * 0.5 + 0.5) * lastCssW, y: (0.5 - ndcY * 0.5) * lastCssH };
    const fovRad = (lastCam.fovDeg * Math.PI) / 180;
    const aspect = lastCssW / Math.max(1, lastCssH);

    let planeY = 0.95;
    let hit = worldY0;
    for (let iter = 0; iter < 4; iter++) {
      const p = screenRayToPlaneY(ndcX, ndcY, lastBasis, fovRad, aspect, planeY);
      if (!p) break;
      hit = p;
      planeY = clamp(sampleSurfaceY(p[0], p[2]), OCEAN_Y, 3.2);
    }
    return { pos: [hit[0], sampleSurfaceY(hit[0], hit[2]), hit[2]], screen };
  }

  // ---- Pointer Interaction ----
  function onPointerDown({ world, button }) {
    userInteracted = true;
    if (button !== 0) return false;
    const { pos, screen } = pickSurface(world);
    if (pos) {
      hoverPos = pos;
      pointerMovedOnce = true;
    }

    // Check Wait-Timer parody paywall popup clicks first!
    if (!rules.noTimers && screen) {
      for (const hit of timerHitRects) {
        if (Math.abs(screen.x - hit.x) <= hit.w * 0.55 && Math.abs(screen.y - hit.y) <= hit.h * 0.65) {
          hit.cottage.popupShake = 1.0;
          const cy = sampleTerrainY(hit.cottage.x, hit.cottage.z);
          addToast(
            hit.cottage.x,
            cy + 2.05,
            hit.cottage.z,
            "💎 PARODY: NEED 500 FAKE GEMS!",
            "💎 PARODIA: BRAK 500 FAŁSZYWYCH KLEJNOTÓW!",
            "#f472b6",
            1.45
          );
          if (userInteracted) audio?.inputIgnored?.();
          if (questStep === 2 && sabotagedCount() > 0) {
            questStep = 3;
            requestHudRefresh?.();
          }
          return true;
        }
      }
    }

    if (!pos || !isOnIsland(pos[0], pos[2])) return false;

    pointerDown = true;
    pointerClaimed = true;
    handPos.dip = 1.0;

    // Advance Step 2 immediately if player clicks the island after pulling a sabotage breaker!
    if (questStep === 2 && sabotagedCount() > 0) {
      step2WatchTimer = Math.max(step2WatchTimer, 1.75);
    }

    // Infinite Mana breaker ON -> clicking ANYWHERE rains absurd zero-cost chain lightning craters!
    if (!rules.mana) {
      spawnLightningStrike(pos[0], pos[2], { chain: true, fiery: true });
      dragBoltCooldown = BOLT_CLICK_COOLDOWN_SEC;
      return true;
    }

    // Healthy Bolt tool
    if (tool === "lightning") {
      if (mana >= COST_BOLT) {
        mana -= COST_BOLT;
        spawnLightningStrike(pos[0], pos[2], { chain: false, fiery: false });
      } else {
        const ky = sampleTerrainY(BLUE_KEEP.x, BLUE_KEEP.z);
        addToast(BLUE_KEEP.x, ky + 2.6, BLUE_KEEP.z, `NEED ${COST_BOLT} MANA ✦`, `POTRZEBA ${COST_BOLT} MANY ✦`, "#f87171", 1.2);
        if (userInteracted) audio?.inputIgnored?.();
      }
      return true;
    }

    // Healthy (or Ignore-Flatness) Flatten brush
    applyFlattenBrush(pos[0], pos[2], 0.42);
    return true;
  }

  function onPointerMove({ world, down, claimed }) {
    const { pos } = pickSurface(world);
    if (pos) {
      hoverPos = pos;
      pointerMovedOnce = true;
    }
    if (!down || !claimed || !pos || !isOnIsland(pos[0], pos[2])) return;

    handPos.dip = 1.0;
    if (!rules.mana) {
      if (dragBoltCooldown <= 0) {
        spawnLightningStrike(pos[0], pos[2], { chain: true, fiery: true });
        dragBoltCooldown = BOLT_DRAG_COOLDOWN_SEC;
      }
      return;
    }
    if (tool === "flatten") {
      applyFlattenBrush(pos[0], pos[2], 0.26);
    }
  }

  function onPointerUp() {
    pointerDown = false;
    pointerClaimed = false;
  }

  // ---- Actions & Keyboard ----
  function onAction(id) {
    userInteracted = true;
    if (id === "tool-flatten") {
      tool = "flatten";
      audio?.ruleSwitch?.(true);
    } else if (id === "toggle-tool") {
      tool = tool === "flatten" ? "lightning" : "flatten";
      audio?.ruleSwitch?.(tool === "flatten");
    } else if (id === "skip-step2") {
      if (!step1Done) completeStep1();
      questStep = 2;
      audio?.ruleSwitch?.(true);
    } else if (id === "skip-step3") {
      if (!step1Done) completeStep1();
      questStep = 3;
      audio?.ruleSwitch?.(true);
    } else if (id === "rule-flatness") {
      if (questStep < 2) {
        if (!step1Done) completeStep1();
        questStep = 3;
      }
      toggleRule("flatness");
      return;
    } else if (id === "rule-mana") {
      if (questStep < 2) {
        if (!step1Done) completeStep1();
        questStep = 2;
      }
      toggleRule("mana");
      return;
    } else if (id === "rule-timers") {
      if (questStep < 2) {
        if (!step1Done) completeStep1();
        questStep = 2;
      }
      toggleRule("noTimers");
      return;
    } else if (id === "toggle-all") {
      if (!step1Done) completeStep1();
      toggleAllRules();
      return;
    }
    requestHudRefresh?.();
  }

  function onKeyDown(code, repeat) {
    if (repeat) return;
    if (code === "Digit1") onAction("rule-flatness");
    else if (code === "Digit2") onAction("rule-mana");
    else if (code === "Digit3") onAction("rule-timers");
    else if (code === "KeyT") onAction("toggle-all");
  }

  // Capture Digit1..Digit3 while active so number keys flip the 3 sabotage breakers
  let captureAttached = false;
  function onCaptureKeyDown(e) {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    const modal = document.getElementById("catalogModal");
    if (modal && !modal.hidden) return;
    if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3") {
      e.preventDefault();
      e.stopImmediatePropagation();
      audio?.unlock?.();
      onKeyDown(e.code, e.repeat);
    }
  }

  function onActivate() {
    if (!captureAttached) {
      window.addEventListener("keydown", onCaptureKeyDown, true);
      captureAttached = true;
    }
  }

  function onDeactivate() {
    if (captureAttached) {
      window.removeEventListener("keydown", onCaptureKeyDown, true);
      captureAttached = false;
    }
  }

  // ---- Simulation Tick ----
  function update(dtRaw) {
    const dt = Math.min(dtRaw, 0.05);
    time += dt;

    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
    if (dragBoltCooldown > 0) dragBoltCooldown = Math.max(0, dragBoltCooldown - dt);
    if (ignoreFlatnessSpawnCd > 0) ignoreFlatnessSpawnCd = Math.max(0, ignoreFlatnessSpawnCd - dt);
    if (bonusCottageCd > 0) bonusCottageCd = Math.max(0, bonusCottageCd - dt);
    if (sculptSoundCd > 0) sculptSoundCd = Math.max(0, sculptSoundCd - dt);

    // Smooth atmospheric mood shift (golden sunlit hour <-> stormy dystopian sabotage twilight)
    const sb = sabotagedCount();
    const targetMood = sb === 0 ? 0.0 : (sb === 1 ? 0.52 : sb === 2 ? 0.80 : 1.0);
    const prevMood = moodT;
    moodT += (targetMood - moodT) * Math.min(1, dt * 3.4);
    if (Math.abs(moodT - prevMood) > 0.002) worldDirty = true;

    // Smooth eruption / retraction of Ignore-Flatness spikes
    const targetSpike = rules.flatness ? 0.0 : 1.0;
    const prevSpike = spikeLerp;
    spikeLerp += (targetSpike - spikeLerp) * Math.min(1, dt * 6.5);
    if (Math.abs(spikeLerp - prevSpike) > 0.002) worldDirty = true;

    // Process staggered 3-bolt Infinite-Mana auto-volley
    for (let i = pendingVolley.length - 1; i >= 0; i--) {
      pendingVolley[i].delay -= dt;
      if (pendingVolley[i].delay <= 0) {
        const v = pendingVolley[i];
        pendingVolley.splice(i, 1);
        if (!rules.mana) {
          spawnLightningStrike(v.x, v.z, { chain: v.chain, fiery: true });
        }
      }
    }

    // Smoothly heal lightning craters & scorch when Mana Cap is restored!
    if (rules.mana) {
      let healedAny = false;
      for (let i = 0; i < VCOUNT; i++) {
        if (craterH[i] < -0.002) {
          craterH[i] = Math.min(0, craterH[i] + dt * CRATER_HEAL_RATE);
          healedAny = true;
        }
        if (scorchMap[i] > 0.002) {
          scorchMap[i] = Math.max(0, scorchMap[i] - dt * SCORCH_HEAL_RATE);
          healedAny = true;
        }
      }
      if (healedAny) worldDirty = true;
    }

    // Continuous drag sculpting while holding mouse button on the island
    if (pointerDown && pointerClaimed && hoverPos && isOnIsland(hoverPos[0], hoverPos[2])) {
      dragSculptAcc += dt;
      if (dragSculptAcc >= 0.06) {
        dragSculptAcc = 0;
        if (!rules.mana && dragBoltCooldown <= 0) {
          spawnLightningStrike(hoverPos[0], hoverPos[2], { chain: true, fiery: true });
          dragBoltCooldown = BOLT_DRAG_COOLDOWN_SEC;
        } else if (rules.mana && tool === "flatten") {
          applyFlattenBrush(hoverPos[0], hoverPos[2], 0.24);
        }
      }
    }

    // Step 2 -> Step 3 transition (2 seconds after flipping a breaker or clicking once)
    if (questStep === 2 && sb > 0) {
      step2WatchTimer += dt;
      if (step2WatchTimer >= STEP2_AUTO_ADVANCE_SEC) {
        questStep = 3;
        requestHudRefresh?.();
      }
    }

    // Passive mana flow & golden orbs from healthy cottages to the Blue Temple Keep
    const blueCottages = cottages.filter((c) => c.team === 0);
    if (rules.noTimers && rules.mana) {
      mana = clamp(mana + (MANA_REGEN_BASE + blueCottages.length * MANA_REGEN_PER_COTTAGE) * dt, 0, MANA_MAX);
    }
    templeManaGlow = Math.max(0.22 + (mana / MANA_MAX) * 0.35, templeManaGlow - dt * 0.35);

    manaOrbTimer -= dt;
    if (manaOrbTimer <= 0 && rules.noTimers && blueCottages.length > 0) {
      manaOrbTimer = MANA_ORB_INTERVAL_SEC;
      const src = blueCottages[Math.floor(Math.random() * blueCottages.length)];
      const sy = sampleTerrainY(src.x, src.z) + 0.95;
      const ky = sampleTerrainY(BLUE_KEEP.x, BLUE_KEEP.z) + 2.25;
      manaOrbs.push({
        sx: src.x, sy, sz: src.z,
        tx: BLUE_KEEP.x, ty: ky, tz: BLUE_KEEP.z,
        t: 0, dur: 1.05,
      });
    }

    // Cottage pop-in spring & Wait-Timer countdowns
    for (const c of cottages) {
      if (c.popT < 1.0) c.popT = Math.min(1.0, c.popT + dt * 2.8);
      if (c.popupShake > 0) c.popupShake = Math.max(0, c.popupShake - dt * 3.5);
      if (!rules.noTimers && c.team === 0) {
        c.waitSec = Math.max(1, c.waitSec - dt);
      }
    }

    // Chunky villagers strolling around (or frozen solid when Wait-Timers is sabotaged!)
    for (const v of villagers) {
      if (v.cheerT > 0) v.cheerT = Math.max(0, v.cheerT - dt);
      if (!rules.noTimers) {
        // Mobile Wait-Timer Curse freezes every villager in place!
        v.speedNorm = 0;
        continue;
      }
      if (v.waitT > 0) {
        v.waitT -= dt;
        v.speedNorm = lerp(v.speedNorm, 0, Math.min(1, dt * 8));
        continue;
      }
      const dx = v.targetX - v.x;
      const dz = v.targetZ - v.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.25) {
        v.waitT = 0.7 + Math.random() * 1.4;
        const wp = pickVillagerWaypoint(v.team);
        v.targetX = wp.x;
        v.targetZ = wp.z;
        continue;
      }
      const speed = VILLAGER_SPEED;
      const nx = v.x + (dx / dist) * speed * dt;
      const nz = v.z + (dz / dist) * speed * dt;
      if (isOnIsland(nx, nz)) {
        v.x = nx;
        v.z = nz;
        v.yaw = Math.atan2(dx, dz);
        v.speedNorm = lerp(v.speedNorm, 1.0, Math.min(1, dt * 8));
        v.walkPhase += dt * 9.5;
      } else {
        const wp = pickVillagerWaypoint(v.team);
        v.targetX = wp.x;
        v.targetZ = wp.z;
      }
    }

    // Update floating Golden God-Hand target & spring smoothing
    let goalHx = TARGET_HILL.x + Math.sin(time * 1.5) * 0.65;
    let goalHz = TARGET_HILL.z + Math.cos(time * 1.1) * 0.45;
    if (pointerMovedOnce && hoverPos) {
      goalHx = clamp(hoverPos[0], -7.4, 7.4);
      goalHz = clamp(hoverPos[2], -5.8, 5.8);
    }
    const surfY = Math.max(OCEAN_Y + 0.1, sampleSurfaceY(goalHx, goalHz));
    const goalDip = pointerDown ? 1.0 : 0.0;
    handPos.dip += (goalDip - handPos.dip) * Math.min(1, dt * 14);
    handPos.electric = Math.max(0, handPos.electric - dt * 2.8);
    const goalHy = surfY + lerp(1.92, 1.18, handPos.dip) + Math.sin(time * 3.1) * 0.10;
    const prevHx = handPos.x;
    handPos.x += (goalHx - handPos.x) * Math.min(1, dt * 14);
    handPos.y += (goalHy - handPos.y) * Math.min(1, dt * 14);
    handPos.z += (goalHz - handPos.z) * Math.min(1, dt * 14);
    handPos.yaw = 0.25 + clamp((handPos.x - prevHx) * 1.8, -0.35, 0.35);

    // Update transient FX (bolts, shockwaves, particles, mana orbs, toasts)
    for (let i = bolts.length - 1; i >= 0; i--) {
      bolts[i].t += dt;
      if (bolts[i].t >= bolts[i].dur) bolts.splice(i, 1);
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.t += dt;
      sw.rad = lerp(0.35, sw.maxRad, smoothstep(0, 1, sw.t / sw.dur));
      if (sw.t >= sw.dur) shockwaves.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 8.8 * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = manaOrbs.length - 1; i >= 0; i--) {
      manaOrbs[i].t += dt;
      if (manaOrbs[i].t >= manaOrbs[i].dur) {
        templeManaGlow = Math.min(1.0, templeManaGlow + 0.12);
        manaOrbs.splice(i, 1);
      }
    }
    for (let i = toasts.length - 1; i >= 0; i--) {
      toasts[i].t += dt;
      if (toasts[i].t >= toasts[i].dur) toasts.splice(i, 1);
    }
  }

  // ---- Metrics & Debug State ----
  function computeRuinedPct() {
    let land = 0;
    let ruined = 0;
    for (let i = 0; i < VCOUNT; i++) {
      if (baseH[i] <= 0.08) continue;
      land++;
      const bad = scorchMap[i] * 0.85
        + clamp(spikeH[i] * spikeLerp * 0.7, 0, 1) * 0.85
        + (!rules.noTimers ? 0.35 : 0);
      ruined += clamp(bad, 0, 1);
    }
    return land > 0 ? Math.round((ruined / land) * 100) : 0;
  }

  function drawWaitTimerPill(ctx, x, y, mainText, subText, color, cssW, cssH, compact) {
    const mainPx = compact ? 9.5 : 10.5;
    const subPx = compact ? 7.2 : 7.8;
    ctx.save();
    ctx.font = `800 ${mainPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const mainW = ctx.measureText(mainText).width;
    ctx.font = `700 ${subPx}px system-ui, -apple-system, sans-serif`;
    const subW = ctx.measureText(subText).width;
    const pw = Math.max(mainW, subW) + 16;
    const ph = mainPx + subPx + 14;
    const px = clamp(x - pw * 0.5, 8, cssW - pw - 8);
    const py = clamp(y - ph * 0.5, 56, cssH - ph - 8);

    ctx.fillStyle = "rgba(10, 13, 26, 0.92)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 7);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${mainPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = color;
    ctx.fillText(mainText, px + pw * 0.5, py + 6 + mainPx * 0.5);

    ctx.font = `700 ${subPx}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = "rgba(248, 212, 232, 0.86)";
    ctx.fillText(subText, px + pw * 0.5, py + ph - 5 - subPx * 0.45);
    ctx.restore();
    return { x: px + pw * 0.5, y: py + ph * 0.5, w: pw, h: ph };
  }

  // ---- Clean Minimal 2D Overlay (ONLY Mission Pill + Wait-Timer Parody Popups when sabotaged) ----
  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    ctx.clearRect(0, 0, cssW, cssH);
    timerHitRects.length = 0;

    const pl = lang === "pl";
    const sb = sabotagedCount();

    // 1. Mobile Wait-Timer Parody Paywall Popups strictly in 2D canvas over frozen Blue cottages (ONLY when breaker is ON!)
    if (viewProj && !rules.noTimers) {
      const placed = [];
      const compact = cssW < 640;
      const parodySub = pl ? "PARODIA · BEZ PŁATNOŚCI" : "PARODY · NO REAL PAYMENT";
      for (const c of cottages) {
        if (c.team !== 0) continue;
        const cy = sampleTerrainY(c.x, c.z);
        const bob = Math.sin(time * 3.4 + c.id) * 0.10;
        const sp = projectToScreen(viewProj, c.x, cy + 1.55 + bob, c.z, cssW, cssH);
        if (!sp) continue;
        if (placed.some((p) => Math.hypot(p.x - sp.x, p.y - sp.y) < 70)) continue;
        const shakeX = c.popupShake > 0 ? Math.sin(time * 48 + c.id) * 6 * c.popupShake : 0;
        const lbl = pl
          ? `⏱ ${formatClock(c.waitSec)} · PŁAĆ 💎`
          : `⏱ ${formatClock(c.waitSec)} · PAY 💎`;
        const box = drawWaitTimerPill(ctx, sp.x + shakeX, sp.y, lbl, parodySub, "#f472b6", cssW, cssH, compact);
        timerHitRects.push({ x: box.x, y: box.y, w: box.w, h: box.h, cottage: c });
        placed.push(sp);
      }
    }

    // 2. Brief transient world-space toasts (+1 COTTAGE, NEED 500 GEMS, FLATNESS IGNORED)
    if (viewProj) {
      for (const ts of toasts) {
        const u = clamp(ts.t / ts.dur, 0, 1);
        const sp = projectToScreen(viewProj, ts.x, ts.y + u * 0.9, ts.z, cssW, cssH);
        if (!sp) continue;
        ctx.save();
        ctx.globalAlpha = 1.0 - smoothstep(0.65, 1.0, u);
        drawWorldPill(ctx, sp.x, sp.y, pl ? ts.textPl : ts.textEn, ts.col, cssW, cssH, 10);
        ctx.restore();
      }
    }

    // 3. Single clean Mission Pill at top-center (clear of header & left card)
    let title = "";
    let sub = "";
    let progress = 0;
    let accent = "#fbbf24";
    let done = false;

    if (questStep === 1) {
      title = pl
        ? "Spłaszcz świecące wzgórze, by zbudować wioskę!"
        : "Play God: Drag to flatten the glowing hill!";
      sub = pl
        ? "Przeciągnij po wzgórzu → wyrośnie chata i napełni Świątynię maną"
        : "Drag over the golden hill → a cottage pops up & fills Temple mana";
      progress = step1Progress;
      accent = "#fbbf24";
    } else if (questStep === 2) {
      title = pl
        ? "Zepsuj grę! Przełącz czerwony bezpiecznik ←"
        : "Now SABOTAGE a rule! Pull a red breaker ←";
      if (sb === 0) {
        sub = pl
          ? "Włącz Nieskończoną Manę lub Timery 💎 po lewej"
          : "Flip Infinite Mana or Wait-Timers 💎 on the left card";
        progress = 0.14;
      } else if (!rules.mana) {
        sub = pl
          ? "Kliknij wyspę, by spuścić darmowe pioruny i kratery!"
          : "Click anywhere on the island to rain zero-cost lightning craters!";
        progress = clamp(0.30 + (step2WatchTimer / STEP2_AUTO_ADVANCE_SEC) * 0.70, 0.30, 1.0);
      } else {
        sub = pl
          ? "Wszyscy zamrożeni! Kliknij parodię ⏱ PŁAĆ 💎 nad chatą"
          : "Everyone froze! Watch the parody ⏱ PAY 💎 mobile curse take over";
        progress = clamp(0.30 + (step2WatchTimer / STEP2_AUTO_ADVANCE_SEC) * 0.70, 0.30, 1.0);
      }
      accent = "#f87171";
    } else {
      title = pl
        ? "Przywróć harmonię [T] · Wolna piaskownica"
        : "Restore Harmony [T] · Free Sabotage Board";
      sub = sb === 0
        ? (pl ? "Królestwo w pełni zdrowe — testuj dowolny bezpiecznik [1][2][3]" : "Sunlit Kingdom healthy — flip any breaker [1][2][3] to test!")
        : (pl ? `Zepsute reguły: ${sb}/3 — naciśnij [T], by uzdrowić wyspę` : `${sb}/3 rules sabotaged — press [T] to restore sunlight!`);
      progress = (3 - sb) / 3;
      accent = sb === 0 ? "#4ade80" : "#f87171";
      done = sb === 0 && hasRestoredOnce;
    }

    drawMissionPill(ctx, {
      step: questStep,
      total: 3,
      title,
      sub,
      progress,
      accent,
      done,
      cssW,
    });
  }

  // ---- Left Card Controls (progressive 3-step disclosure) ----
  function getActions(lang) {
    const pl = lang === "pl";
    if (questStep === 1) {
      return [
        {
          id: "tool-flatten",
          label: pl ? "Spłaszcz wzgórze (Przeciągnij)" : "Flatten Hill (Drag on Island)",
          pressed: true,
        },
        {
          id: "skip-step2",
          label: pl ? "Pomiń → Bezpieczniki" : "Skip to Breakers",
          pressed: false,
        },
      ];
    }
    if (questStep === 2) {
      return [
        {
          id: "rule-mana",
          label: pl ? "Sabotaż: Nieskończona Mana" : "Sabotage: Infinite Mana",
          pressed: !rules.mana,
        },
        {
          id: "rule-timers",
          label: pl ? "Sabotaż: Timery 💎" : "Sabotage: Wait-Timers 💎",
          pressed: !rules.noTimers,
        },
        {
          id: "skip-step3",
          label: pl ? "Wszystkie bezpieczniki →" : "Skip to All Breakers",
          pressed: false,
        },
      ];
    }
    // Step 3 / Sandbox: ONLY 5 clean buttons!
    const anyBroken = sabotagedCount() > 0;
    return [
      {
        id: "toggle-all",
        label: anyBroken
          ? (pl ? "Przywróć ALL [T]" : "Restore ALL [T]")
          : (pl ? "Zepsuj ALL [T]" : "Break ALL [T]"),
        pressed: anyBroken,
      },
      {
        id: "rule-flatness",
        label: rules.flatness
          ? (pl ? "[1] Płaskość ✓" : "[1] Flatness ✓")
          : (pl ? "[1] Płaskość ✗" : "[1] Flatness ✗"),
        pressed: !rules.flatness,
      },
      {
        id: "rule-mana",
        label: rules.mana
          ? (pl ? "[2] Limit Many ✓" : "[2] Mana Cap ✓")
          : (pl ? "[2] Mana ∞ ✗" : "[2] Mana ∞ ✗"),
        pressed: !rules.mana,
      },
      {
        id: "rule-timers",
        label: rules.noTimers
          ? (pl ? "[3] Bez Timerów ✓" : "[3] Wait-Timers ✓")
          : (pl ? "[3] Timery 💎 ✗" : "[3] Wait-Timers 💎"),
        pressed: !rules.noTimers,
      },
      {
        id: "toggle-tool",
        label: tool === "flatten"
          ? (pl ? "Narzędzie: Spłaszcz" : "Tool: Flatten")
          : (pl ? "Narzędzie: Piorun ⚡" : "Tool: Bolt ⚡"),
        pressed: tool === "lightning",
      },
    ];
  }

  // Initialize diorama immediately
  reset({ silentHud: true });

  return {
    defaultCam,
    reset,
    onActivate,
    onDeactivate,
    getCameraOverride(cam) {
      if (shakeTimer <= 0) return null;
      const a = (shakeTimer / 0.42) * shakeMag;
      return {
        targetX: cam.targetX + Math.sin(time * 54) * a,
        targetY: cam.targetY + Math.cos(time * 46) * a * 0.65,
        targetZ: cam.targetZ + Math.sin(time * 49 + 1.1) * a,
      };
    },
    getActions,
    getControls: getActions,
    onAction,
    onKeyDown,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      if (worldDirty) rebuildWorldMesh();
      lastCam = { ...cam };
      lastCssW = cssW;
      lastCssH = cssH;

      const meshes = [];

      // Grand Blue Temple Keep (West) & Red Rival Watchtower (East)
      const bkY = sampleTerrainY(BLUE_KEEP.x, BLUE_KEEP.z);
      meshes.push({
        gpu: blueCastleGpu,
        x: BLUE_KEEP.x,
        y: bkY - 0.05,
        z: BLUE_KEEP.z,
        yaw: 0.32,
        scale: 1.04,
        animMode: 3,
        pivot: [0, 2.48, 0],
        animA: Math.sin(time * 3.8) * 0.28,
        tint: !rules.noTimers ? [0.68, 0.72, 0.85, 0.22] : [1, 1, 1, 0],
      });

      const rkY = sampleTerrainY(RED_KEEP.x, RED_KEEP.z);
      meshes.push({
        gpu: redCastleGpu,
        x: RED_KEEP.x,
        y: rkY - 0.06,
        z: RED_KEEP.z,
        yaw: -0.48,
        scale: 0.94,
        animMode: 3,
        pivot: [0, 2.48, 0],
        animA: Math.sin(time * 4.2 + 1.4) * 0.30,
      });

      // Cozy Cottages (with spring pop-in + hilarious spike-tilt when Flatness is sabotaged!)
      for (const c of cottages) {
        const cy = sampleTerrainY(c.x, c.z);
        // Overshoot spring bounce on spawn
        const popScale = c.popT >= 1.0
          ? 1.0
          : (c.popT < 0.7 ? (c.popT / 0.7) * 1.16 : lerp(1.16, 1.0, (c.popT - 0.7) / 0.3));
        const tilt = spikeLerp * 0.34 * c.tiltDir;
        const tint = !rules.noTimers && c.team === 0
          ? [0.74, 0.62, 0.84, 0.26]
          : (spikeLerp > 0.2 ? [0.62, 0.58, 0.64, spikeLerp * 0.22] : [1, 1, 1, 0]);
        meshes.push({
          gpu: c.team === 0 ? blueCottageGpu : redCottageGpu,
          x: c.x,
          y: cy - 0.05,
          z: c.z,
          yaw: c.yaw,
          scale: c.scale * popScale,
          animMode: tilt !== 0 ? 5 : 0,
          pivot: [0, 0.1, 0],
          animA: tilt,
          tint,
        });
      }

      // Stylized Pine Groves (all batched into 1 WebGL2 instanced draw call)
      for (const p of pines) {
        const py = sampleTerrainY(p.x, p.z);
        if (py < 0.02) continue;
        const baseTint = moodT > 0.1
          ? [0.22, 0.28, 0.26, moodT * 0.25]
          : (p.highland ? [0.18, 0.36, 0.24, 0.16] : [1, 1, 1, 0]);
        meshes.push({
          gpu: pineGpu,
          x: p.x,
          y: py - 0.05,
          z: p.z,
          yaw: p.yaw,
          scale: p.scale,
          animMode: 0,
          tint: baseTint,
        });
      }

      // Chunky Animated Blue & Red Villagers
      for (const v of villagers) {
        const vy = sampleSurfaceY(v.x, v.z);
        const hop = v.cheerT > 0 ? Math.abs(Math.sin(v.cheerT * 10.0)) * 0.36 : 0;
        const frozenTint = !rules.noTimers ? [0.66, 0.74, 0.90, 0.42] : [1, 1, 1, 0];
        meshes.push({
          gpu: v.team === 0 ? blueVillagerGpu : redVillagerGpu,
          x: v.x,
          y: vy + hop,
          z: v.z,
          yaw: v.yaw,
          scale: 0.64,
          animMode: 2,
          animA: v.walkPhase,
          animB: v.speedNorm,
          tint: frozenTint,
        });
      }

      // Big Floating Golden God-Hand following the pointer right above the island!
      const handTint = !rules.mana
        ? [1.0, 0.46, 0.20, 0.35 + 0.30 * handPos.electric]
        : (tool === "lightning" ? [0.55, 0.92, 1.0, 0.28 + 0.35 * handPos.electric] : [1, 1, 1, 0]);
      meshes.push({
        gpu: godHandGpu,
        x: handPos.x,
        y: handPos.y,
        z: handPos.z,
        yaw: handPos.yaw,
        scale: 1.32,
        animMode: 5,
        pivot: [0, 0, 0],
        animA: 0.22 + handPos.dip * 0.26,
        tint: handTint,
      });

      // Dynamic Sky, Fog & Ocean Mood interpolation (sunlit turquoise <-> stormy slate-indigo)
      const storm = moodT;
      const sky = {
        top: lerpVec3(SKY_HEALTHY.top, SKY_STORM.top, storm),
        mid: lerpVec3(SKY_HEALTHY.mid, SKY_STORM.mid, storm),
        bot: lerpVec3(SKY_HEALTHY.bot, SKY_STORM.bot, storm),
        fog: lerpVec3(SKY_HEALTHY.fog, SKY_STORM.fog, storm),
        fogStart: lerp(SKY_HEALTHY.fogStart, SKY_STORM.fogStart, storm),
        fogEnd: lerp(SKY_HEALTHY.fogEnd, SKY_STORM.fogEnd, storm),
        ambLow: lerpVec3(SKY_HEALTHY.ambLow, SKY_STORM.ambLow, storm),
        ambHigh: lerpVec3(SKY_HEALTHY.ambHigh, SKY_STORM.ambHigh, storm),
        lightDir: lerpVec3(SKY_HEALTHY.lightDir, SKY_STORM.lightDir, storm),
        oceanTint: [0.08, 0.12, 0.24, storm * 0.82],
      };

      const { viewProj, basis } = studio.drawFrame(w, h, cam, {
        time,
        meshes,
        sky,
        buildFx(fx, b) {
          // 1. Step 1 Glowing Golden Ring highlighting the bumpy target hillside
          if (questStep === 1 && !step1Done) {
            const ty = sampleTerrainY(TARGET_HILL.x, TARGET_HILL.z);
            const p1 = 0.5 + 0.5 * Math.sin(time * 4.2);
            fx.ringXZ(TARGET_HILL.x, ty + 0.14, TARGET_HILL.z, 1.65 + 0.28 * p1, [1.0, 0.86, 0.22, 0.88]);
            fx.ringXZ(TARGET_HILL.x, ty + 0.22, TARGET_HILL.z, 1.15 + 0.18 * (1 - p1), [1.0, 0.94, 0.55, 0.72]);
            // Rising golden shimmer motes over the target hill
            for (let k = 0; k < 4; k++) {
              const ang = time * 1.4 + k * (Math.PI * 0.5);
              const rise = ((time * 0.7 + k * 0.25) % 1.0);
              fx.billboard(
                TARGET_HILL.x + Math.cos(ang) * 1.1,
                ty + 0.35 + rise * 1.6,
                TARGET_HILL.z + Math.sin(ang) * 1.1,
                0.18 * (1.0 - rise * 0.5),
                b.right, b.up,
                [1.0, 0.88, 0.32, (1.0 - rise) * 0.85],
                2
              );
            }
          }

          // 2. Blue Temple Keep Glowing Golden Mana Aura
          const ky = sampleTerrainY(BLUE_KEEP.x, BLUE_KEEP.z);
          const auraCol = !rules.mana
            ? [1.0, 0.38, 0.16, 0.82]
            : (!rules.noTimers ? [0.85, 0.38, 0.72, 0.40] : [1.0, 0.86, 0.30, 0.45 + 0.45 * templeManaGlow]);
          const auraRad = 1.25 + 0.22 * Math.sin(time * 3.2) + templeManaGlow * 0.45;
          fx.ringXZ(BLUE_KEEP.x, ky + 0.12, BLUE_KEEP.z, auraRad, auraCol);
          fx.billboard(
            BLUE_KEEP.x,
            ky + 2.38 + Math.sin(time * 2.8) * 0.10,
            BLUE_KEEP.z,
            0.34 + templeManaGlow * 0.28,
            b.right, b.up,
            auraCol,
            2
          );

          // 3. Flying Golden Mana Orbs (cottages -> Temple Keep)
          for (const orb of manaOrbs) {
            if (orb.t < 0) continue;
            const u = clamp(orb.t / orb.dur, 0, 1);
            const ox = lerp(orb.sx, orb.tx, u);
            const oz = lerp(orb.sz, orb.tz, u);
            const oy = lerp(orb.sy, orb.ty, u) + Math.sin(u * Math.PI) * 1.45;
            fx.billboard(ox, oy, oz, 0.22, b.right, b.up, [1.0, 0.90, 0.38, 0.92], 2);
          }

          // 4. Subtle Ground Brush Ring under the God-Hand
          if (hoverPos && isOnIsland(hoverPos[0], hoverPos[2])) {
            const hy = sampleSurfaceY(hoverPos[0], hoverPos[2]) + 0.08;
            const ringCol = !rules.mana
              ? [1.0, 0.36, 0.16, 0.90]
              : (!rules.flatness && tool === "flatten"
                ? [0.95, 0.34, 0.36, 0.78]
                : (tool === "lightning" ? [0.46, 0.90, 1.0, 0.90] : [0.98, 0.88, 0.34, 0.82]));
            const rad = !rules.mana ? 1.55 : (tool === "lightning" ? 1.15 : 1.75);
            fx.ringXZ(hoverPos[0], hy, hoverPos[2], rad, ringCol);
          }

          // 5. Frozen Mobile Paywall Rings under Blue cottages when Wait-Timers is sabotaged
          if (!rules.noTimers) {
            const p = 0.5 + 0.5 * Math.sin(time * 4.5);
            for (const c of cottages) {
              if (c.team !== 0) continue;
              const cy = sampleTerrainY(c.x, c.z);
              fx.ringXZ(c.x, cy + 0.10, c.z, 0.78 + 0.12 * p, [0.98, 0.38, 0.74, 0.65]);
            }
          }

          // 6. Jagged 3D Lightning Bolts
          for (const bolt of bolts) {
            const a = clamp(1.0 - bolt.t / bolt.dur, 0, 1);
            const col = [bolt.col[0], bolt.col[1], bolt.col[2], bolt.col[3] * a];
            const core = [1.0, 1.0, 1.0, 0.95 * a];
            for (let k = 0; k < bolt.pts.length - 1; k++) {
              const p0 = bolt.pts[k];
              const p1 = bolt.pts[k + 1];
              fx.beam(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], 0.38, col, 0);
              fx.beam(p0[0], p0[1], p0[2], p1[0] + 0.06, p1[1], p1[2] - 0.06, 0.16, core, 0);
            }
            const end = bolt.pts[bolt.pts.length - 1];
            fx.billboard(end[0], end[1] + 0.25, end[2], 0.85 * a, b.right, b.up, col, 2);
          }

          // 7. Shockwaves & Sparkle Particles
          for (const sw of shockwaves) {
            const a = clamp(1.0 - sw.t / sw.dur, 0, 1);
            fx.ringXZ(sw.x, sw.y, sw.z, sw.rad, [sw.col[0], sw.col[1], sw.col[2], sw.col[3] * a]);
          }
          for (const p of particles) {
            const a = clamp(p.life / p.maxLife, 0, 1);
            fx.billboard(p.x, p.y, p.z, p.rad * (0.5 + 0.5 * a), b.right, b.up, [p.col[0], p.col[1], p.col[2], a * 0.94], 2);
          }
        },
      });

      lastViewProj = viewProj;
      lastBasis = basis;
      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      const sb = sabotagedCount();
      return {
        genreHealth: Math.round(((3 - sb) / 3) * 100),
        rules: { ...rules },
        sabotagedCount: sb,
        bluePop: villagers.filter((v) => v.team === 0).length,
        redPop: villagers.filter((v) => v.team === 1).length,
        ruinedPct: computeRuinedPct(),
        tool,
        questStep,
      };
    },
  };
}

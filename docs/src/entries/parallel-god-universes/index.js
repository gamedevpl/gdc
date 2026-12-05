// Entry #50: Parallel God Universes — Twin-Island Mirror Hand
// Left Island = DESIGNED LOOP (Mana Ladder from settled houses / Passive Trickle)
// Right Island = BROKEN LOOP (Infinite Free Powers / Chore Bubbles & Growing Wait Timers)
// Every hover, sculpt, and miracle mirrors simultaneously onto BOTH identical 14x14 islands!
import { clamp, lerp } from "../../gl-utils.js";
import {
  createStudioRenderer,
  projectToScreen,
  drawWorldPill,
  drawBanner,
  drawMobilePill,
} from "../../studio-gl.js?v=27";
import { getUtilityMeshes } from "../../utility-mesh.js";
import { getWfcMeshes } from "../../wfc-mesh.js";

const WEST_CENTER = -3.7;
const EAST_CENTER = 3.7;
const GRID_N = 14;
const TILE = 0.52;
const HALF_SPAN = (GRID_N * TILE) * 0.5;
const HEIGHT_STEP = 0.30;
const MAX_WORLD_VERTS = 52000;

// [H] Demo-tuned Populous-inspired mana economy & price ladder
const MANA_PER_WEIGHT = 0.12; // 0.12 x sum(weights) per sec: hut 0.5, house 1, castle 2 [H]
const TIER_WEIGHTS = [0, 0.5, 1.0, 2.0]; // [H]
const LADDER = [
  { id: "raise", short: "R", en: "Raise", pl: "Podnieś", cost: 1 },
  { id: "quake", short: "Q", en: "Quake", pl: "Wstrząs", cost: 6 },
  { id: "swamp", short: "S", en: "Swamp", pl: "Bagno", cost: 8 },
  { id: "knight", short: "K", en: "Knight", pl: "Rycerz", cost: 14 },
  { id: "volcano", short: "V", en: "Volcano", pl: "Wulkan", cost: 20 },
  { id: "flood", short: "F", en: "Flood", pl: "Powódź", cost: 28 },
  { id: "armageddon", short: "A", en: "Armageddon", pl: "Armagedon", cost: 60 },
];

// [H] Selectable player powers bound to keys 1-4 (slot 4 becomes Armageddon at 60 mana!)
const PLAYER_POWERS = [
  { key: "1", id: "raise", cost: 1, en: "Raise", pl: "Podnieś" },
  { key: "2", id: "quake", cost: 6, en: "Quake", pl: "Wstrząs" },
  { key: "3", id: "volcano", cost: 20, en: "Volcano", pl: "Wulkan" },
  { key: "4", id: "flood", cost: 28, en: "Flood", pl: "Powódź" },
];

// [H] Exponentially growing wait timers for Scenario B Right Island (4s -> 18s -> 1m 20s -> 6m)
const BROKEN_TIMERS = [4, 18, 80, 360];
const AUTO_LOOP_SEC = 38.0; // [H] Auto-demo resets cleanly every ~38s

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

function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? "0" : ""}${rem}`;
}

function cellIndex(gx, gz) {
  return gz * GRID_N + gx;
}

function inGrid(gx, gz) {
  return gx >= 0 && gx < GRID_N && gz >= 0 && gz < GRID_N;
}

function cellToWorld(side, gx, gz) {
  const cx = side === "left" ? WEST_CENTER : EAST_CENTER;
  return {
    x: cx + (gx - (GRID_N - 1) * 0.5) * TILE,
    z: (gz - (GRID_N - 1) * 0.5) * TILE,
  };
}

function worldToCell(wx, wz) {
  const side = wx < 0 ? "left" : "right";
  const cx = side === "left" ? WEST_CENTER : EAST_CENTER;
  const gx = Math.round((wx - cx) / TILE + (GRID_N - 1) * 0.5);
  const gz = Math.round(wz / TILE + (GRID_N - 1) * 0.5);
  if (!inGrid(gx, gz)) return null;
  if (Math.abs(wx - cx) > HALF_SPAN + 0.18 || Math.abs(wz) > HALF_SPAN + 0.35) return null;
  return { side, gx, gz };
}

function drawMiniPie(ctx, cx, cy, rad, greenFrac, greenCol, badCol) {
  const a0 = -Math.PI * 0.5;
  const split = a0 + clamp(greenFrac, 0, 1) * Math.PI * 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, rad, a0, split);
  ctx.closePath();
  ctx.fillStyle = greenCol;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, rad, split, a0 + Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = badCol;
  ctx.fill();

  ctx.strokeStyle = "rgba(10, 14, 26, 0.9)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  const studio = createStudioRenderer(gl, {
    skyTop: [0.12, 0.40, 0.76],
    skyMid: [0.36, 0.68, 0.92],
    skyBot: [0.76, 0.90, 0.97],
    lightDir: [0.36, 0.86, 0.36],
    ambLow: [0.18, 0.24, 0.32],
    ambHigh: [0.58, 0.64, 0.72],
    orthoHalf: 11.2,
    lightPos: [7.2, 19.0, 8.2],
    lightTarget: [0, 0, 0],
    maxWorldVerts: MAX_WORLD_VERTS,
    maxFxVerts: 18000,
  });

  const um = getUtilityMeshes();
  const wm = getWfcMeshes();
  const camperGpu = studio.uploadMesh(um.camper);
  const cottageGpu = studio.uploadMesh(wm.cottage);
  const treeGpu = studio.uploadMesh(wm.tree);

  // Pre-allocated Float32Array for fast zero-GC terrain + village rebuilds
  const worldF32 = new Float32Array(MAX_WORLD_VERTS * 10);
  let worldFloats = 0;

  function pushBoxFast(x0, x1, y0, y1, z0, z1, r, g, b, matId) {
    if (worldFloats + 300 > worldF32.length) return;
    let o = worldFloats;
    const f = worldF32;
    const emitQuad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz) => {
      // tri 1: a, b, c
      f[o++] = ax; f[o++] = ay; f[o++] = az; f[o++] = nx; f[o++] = ny; f[o++] = nz; f[o++] = r; f[o++] = g; f[o++] = b; f[o++] = matId;
      f[o++] = bx; f[o++] = by; f[o++] = bz; f[o++] = nx; f[o++] = ny; f[o++] = nz; f[o++] = r; f[o++] = g; f[o++] = b; f[o++] = matId;
      f[o++] = cx; f[o++] = cy; f[o++] = cz; f[o++] = nx; f[o++] = ny; f[o++] = nz; f[o++] = r; f[o++] = g; f[o++] = b; f[o++] = matId;
      // tri 2: a, c, d
      f[o++] = ax; f[o++] = ay; f[o++] = az; f[o++] = nx; f[o++] = ny; f[o++] = nz; f[o++] = r; f[o++] = g; f[o++] = b; f[o++] = matId;
      f[o++] = cx; f[o++] = cy; f[o++] = cz; f[o++] = nx; f[o++] = ny; f[o++] = nz; f[o++] = r; f[o++] = g; f[o++] = b; f[o++] = matId;
      f[o++] = dx; f[o++] = dy; f[o++] = dz; f[o++] = nx; f[o++] = ny; f[o++] = nz; f[o++] = r; f[o++] = g; f[o++] = b; f[o++] = matId;
    };
    emitQuad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0);
    emitQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1);
    emitQuad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1);
    emitQuad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0);
    emitQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0);
    worldFloats = o;
  }

  const defaultCam = {
    yaw: 0.0,
    pitch: 0.62,
    dist: 21.8,
    targetX: -3.4,
    targetY: 0.45,
    targetZ: 0.55,
    fovDeg: 40,
  };

  let scenario = 0; // 0 = Mana Ladder vs Infinite Powers, 1 = Passive Trickle vs Chore Bubbles & Timers
  let selectedPower = 0; // 0=Raise, 1=Quake, 2=Volcano, 3=Flood/Armageddon
  let speedMult = 1;
  let time = 0;
  let cycleTime = 0;
  let userInteracted = false;
  let manualPause = 0;
  let worldDirty = true;
  let quakeRebuildAcc = 0;

  let bannerText = "";
  let bannerColor = "#38bdf8";
  let bannerTimer = 0;
  let lastLang = "en";

  function setBanner(en, pl, color = "#38bdf8", dur = 2.2) {
    bannerText = lastLang === "pl" ? pl : en;
    bannerColor = color;
    bannerTimer = dur;
  }

  let effects = [];   // 3D transient rings, beams, sparks
  let callouts = [];  // Floating 2D world-space callouts
  let syncArc = { timer: 0, maxTimer: 0.85, gx: 6, gz: 6, fromSide: "left", col: [0.22, 0.92, 1.0, 0.92] };

  // Live hover / active mirrored cursor state
  let cursor = {
    activeSide: "left",
    gx: 5,
    gz: 6,
    rx: 5, // Right hand can briefly dart to chore bubbles in Scenario B!
    rz: 6,
    choreHijack: 0,
    hovering: false,
    pulse: 0,
  };

  function createIsland(side, seed) {
    const rng = mulberry32(seed);
    const cells = new Array(GRID_N * GRID_N);
    let initialLand = 0;

    for (let gz = 0; gz < GRID_N; gz++) {
      for (let gx = 0; gx < GRID_N; gx++) {
        const dx = (gx - 6.5) / 5.75;
        const dz = (gz - 6.5) / 5.55;
        const dist = Math.hypot(dx, dz);
        const ridge = Math.sin(gx * 0.75 + 0.6) * 0.08 + Math.cos(gz * 0.85 - 0.3) * 0.08;
        const d = dist + ridge;
        let h = 0;
        if (d < 0.98) h = 1;
        if (d < 0.82) h = 2;
        if (d < 0.56) h = 3;
        // Central pass slightly terraced so both armies meet across a readable green valley
        if (gx >= 5 && gx <= 8 && gz >= 5 && gz <= 8 && h >= 2) h = 2;
        if (h >= 1) initialLand++;
        cells[cellIndex(gx, gz)] = {
          h,
          origLand: h >= 1,
          scorched: 0,
          lava: false,
          swamp: false,
          quakeShake: 0,
          tree: null,
          rock: null,
        };
      }
    }

    // Identical starting villages on West (Player = team 0) and East (Rival = team 1) of each island!
    const settlements = [
      // Player blue villages (initial weight = 0.5 + 1 + 1 + 2 + 1 + 0.5 = 6.0 -> grows quickly to 12+!)
      { gx: 3, gz: 5, team: 0, tier: 2, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 1.1 },
      { gx: 4, gz: 7, team: 0, tier: 3, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 1.6 },
      { gx: 3, gz: 8, team: 0, tier: 1, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 0.8 },
      { gx: 5, gz: 4, team: 0, tier: 2, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 1.9 },
      { gx: 5, gz: 9, team: 0, tier: 1, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 1.4 },
      // Rival crimson villages
      { gx: 9, gz: 5, team: 1, tier: 2, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 2.0 },
      { gx: 10, gz: 7, team: 1, tier: 3, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 2.0 },
      { gx: 9, gz: 9, team: 1, tier: 1, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 2.0 },
      { gx: 8, gz: 4, team: 1, tier: 2, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 2.0 },
      { gx: 10, gz: 8, team: 1, tier: 1, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 2.0 },
    ];

    // Flatten ground under starting settlements
    for (const s of settlements) {
      const c = cells[cellIndex(s.gx, s.gz)];
      if (c.h < 2) c.h = 2;
    }

    // Populate lush pine groves on highland meadows + rocky coastal stones on sandy beaches
    const hasSettlement = (gx, gz) => settlements.some((s) => s.gx === gx && s.gz === gz);
    for (let gz = 0; gz < GRID_N; gz++) {
      for (let gx = 0; gx < GRID_N; gx++) {
        const c = cells[cellIndex(gx, gz)];
        if (c.h >= 2 && !hasSettlement(gx, gz)) {
          const isValleyCenter = gx >= 6 && gx <= 7 && gz >= 5 && gz <= 8;
          const groveBias = c.h >= 3 ? 0.52 : 0.36;
          if (!isValleyCenter && rng() < groveBias) {
            c.tree = {
              scale: 0.48 + rng() * 0.14, // ~0.55 average pine tree
              yaw: rng() * Math.PI * 2,
              ox: (rng() - 0.5) * 0.10,
              oz: (rng() - 0.5) * 0.10,
            };
          }
        } else if (c.h === 1 && rng() < 0.34) {
          c.rock = {
            size: 0.08 + rng() * 0.06,
            h: 0.09 + rng() * 0.08,
            ox: (rng() - 0.5) * 0.14,
            oz: (rng() - 0.5) * 0.14,
          };
        }
      }
    }

    // Wandering followers (pay 0 mana until settled!)
    const followers = [];
    const spawnFollower = (gx, gz, team, knight = false) => {
      const pos = cellToWorld(side, gx, gz);
      followers.push({
        gx,
        gz,
        x: pos.x + (rng() - 0.5) * 0.18,
        z: pos.z + (rng() - 0.5) * 0.18,
        tx: pos.x,
        tz: pos.z,
        yaw: rng() * Math.PI * 2,
        team,
        knight,
        walkPhase: rng() * Math.PI * 2,
        retargetCd: 0.4 + rng() * 1.4,
        settleCd: 2.5 + rng() * 2.5,
      });
    };
    for (const s of settlements) {
      spawnFollower(s.gx, s.gz, s.team, false);
    }
    spawnFollower(5, 6, 0, false);
    spawnFollower(4, 6, 0, false);
    spawnFollower(8, 6, 1, false);
    spawnFollower(9, 6, 1, false);

    return {
      side,
      rng,
      cells,
      initialLand: Math.max(1, initialLand),
      settlements,
      followers,
      mana: 16,         // [H] Enough to sculpt & test early rungs immediately, climbs to 60 for Armageddon
      rivalMana: 10,
      decisions: 0,
      casts: 0,
      choreTaps: 0,
      timerStage: 0,    // Tracks exponential timer escalation on Right in Scenario B
      floodTimer: 0,
      floodY: 0.72,
      armageddonActive: false,
      rivalCd: 2.4,
      chaosCd: 1.15,    // [H] Scenario A right-side infinite spam cadence (~1.2s)
      activeSec: 2.8,   // Baseline smoothed metric weights so HUD reads clearly from second 1
      waitSec: 0.25,
      choreSec: 0.0,
      ladderFlash: 0,
      neededCost: 0,
      settleCheckCd: 1.5,
    };
  }

  let left = null;
  let right = null;
  let autoStepCd = 0.6;
  let autoStepIdx = 0;

  function tileTopY(isl, gx, gz) {
    if (!inGrid(gx, gz)) return 0.0;
    const c = isl.cells[cellIndex(gx, gz)];
    if (c.h <= 0) return 0.02;
    const jitter = c.quakeShake > 0 ? Math.sin(time * 42.0 + gx * 1.9 + gz * 2.7) * 0.09 * c.quakeShake : 0;
    return c.h * HEIGHT_STEP + jitter;
  }

  function worldTopY(isl, wx, wz) {
    const cx = isl.side === "left" ? WEST_CENTER : EAST_CENTER;
    const gx = clamp(Math.round((wx - cx) / TILE + (GRID_N - 1) * 0.5), 0, GRID_N - 1);
    const gz = clamp(Math.round(wz / TILE + (GRID_N - 1) * 0.5), 0, GRID_N - 1);
    return tileTopY(isl, gx, gz);
  }

  function settledWeight(isl, team = 0) {
    let w = 0;
    for (const s of isl.settlements) {
      if (s.team === team && s.buildTimer <= 0 && !s.bubble) {
        w += TIER_WEIGHTS[s.tier] || 0;
      }
    }
    return w;
  }

  function settledWeightAll(isl, team = 0) {
    let w = 0;
    for (const s of isl.settlements) {
      if (s.team === team && s.buildTimer <= 0) {
        w += TIER_WEIGHTS[s.tier] || 0;
      }
    }
    return w;
  }

  function calcRuinedPct(isl) {
    let ruined = 0;
    for (let i = 0; i < isl.cells.length; i++) {
      const c = isl.cells[i];
      if (!c.origLand) continue;
      if (c.lava || c.scorched >= 0.45 || c.h <= 0 || c.swamp) ruined++;
    }
    return Math.round((ruined / isl.initialLand) * 100);
  }

  function addCallout(side, gx, gz, en, pl, color) {
    const pos = cellToWorld(side, gx, gz);
    const isl = side === "left" ? left : right;
    const y = tileTopY(isl, gx, gz) + 0.85;
    callouts.push({
      x: pos.x,
      y,
      z: pos.z,
      en,
      pl,
      color,
      life: 1.35,
      maxLife: 1.35,
    });
    if (callouts.length > 18) callouts.shift();
  }

  function spawnRing(x, y, z, rad0, rad1, col, dur = 0.65) {
    effects.push({ kind: "ring", x, y, z, rad0, rad1, col, life: dur, maxLife: dur });
  }

  function spawnBeam(x, y0, y1, z, width, col, dur = 0.55) {
    effects.push({ kind: "beam", x, y0, y1, z, width, col, life: dur, maxLife: dur });
  }

  function spawnSparks(x, y, z, col, count = 12, speed = 2.6) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 0.9) * speed;
      effects.push({
        kind: "spark",
        x,
        y,
        z,
        vx: Math.cos(a) * sp,
        vy: 1.8 + Math.random() * 2.8,
        vz: Math.sin(a) * sp,
        col,
        size: 0.11 + Math.random() * 0.09,
        life: 0.45 + Math.random() * 0.40,
        maxLife: 0.85,
      });
    }
  }

  function burnTreeAt(isl, gx, gz, withEmbers = false) {
    if (!inGrid(gx, gz)) return;
    const c = isl.cells[cellIndex(gx, gz)];
    if (!c.tree) return;
    c.tree = null;
    if (withEmbers) {
      const p = cellToWorld(isl.side, gx, gz);
      spawnSparks(p.x, tileTopY(isl, gx, gz) + 0.35, p.z, [1.0, 0.52, 0.14, 0.90], 4, 1.9);
    }
  }

  function destroySettlementAt(isl, gx, gz, radius = 0) {
    for (let i = isl.settlements.length - 1; i >= 0; i--) {
      const s = isl.settlements[i];
      if (Math.max(Math.abs(s.gx - gx), Math.abs(s.gz - gz)) <= radius) {
        const p = cellToWorld(isl.side, s.gx, s.gz);
        spawnSparks(p.x, tileTopY(isl, s.gx, s.gz) + 0.4, p.z, [1.0, 0.42, 0.16, 0.92], 9, 2.2);
        isl.settlements.splice(i, 1);
      }
    }
  }

  function getSettlementAt(isl, gx, gz) {
    for (const s of isl.settlements) {
      if (s.gx === gx && s.gz === gz) return s;
    }
    return null;
  }

  function isFlatPatch(isl, gx, gz) {
    if (!inGrid(gx, gz)) return false;
    const c = isl.cells[cellIndex(gx, gz)];
    if (c.h < 1 || c.lava || c.swamp || c.scorched > 0.35) return false;
    let flatNeighbors = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dz === 0) continue;
        if (!inGrid(gx + dx, gz + dz)) continue;
        const n = isl.cells[cellIndex(gx + dx, gz + dz)];
        if (n.h === c.h && !n.lava && !n.swamp && n.scorched < 0.35) flatNeighbors++;
      }
    }
    return flatNeighbors >= 3;
  }

  function startBuildOrUpgrade(isl, s, newTier) {
    s.tier = newTier;
    if (scenario === 1 && isl.side === "right") {
      // Broken Loop Scenario B: exponentially growing wait timers! [H]
      const dur = BROKEN_TIMERS[Math.min(isl.timerStage, BROKEN_TIMERS.length - 1)];
      isl.timerStage++;
      s.buildTimer = dur;
      s.buildTotal = dur;
      s.bubble = false;
      addCallout("right", s.gx, s.gz, `WAIT ${formatTimer(dur)}`, `CZEKAJ ${formatTimer(dur)}`, "#f472b6");
    } else {
      // Designed Loop: brisk 2-4s construction! [H]
      const dur = 2.0 + newTier * 0.65;
      s.buildTimer = dur;
      s.buildTotal = dur;
    }
    worldDirty = true;
  }

  function executePowerOnIsland(isl, powerId, gx, gz, { team = 0, isPlayer = true, freeOverride = false } = {}) {
    const rung = LADDER.find((r) => r.id === powerId) || LADDER[0];
    const isRightInfinite = scenario === 0 && isl.side === "right";
    const cost = (isRightInfinite || freeOverride) ? 0 : rung.cost;

    if (team === 0 && !isRightInfinite && !freeOverride) {
      if (isl.mana < cost) {
        isl.ladderFlash = 1.0;
        isl.neededCost = cost;
        addCallout(isl.side, gx, gz, `NEED ${cost} MANA`, `BRAK ${cost} MANY`, "#fbbf24");
        if (userInteracted && isPlayer) audio?.inputIgnored?.();
        return false;
      }
      isl.mana -= cost;
    } else if (team === 1 && !isRightInfinite && !freeOverride) {
      if (isl.rivalMana < cost) return false;
      isl.rivalMana -= cost;
    }

    isl.casts++;
    if (isPlayer) {
      if (isRightInfinite) {
        // Scenario A Right: zero cost means zero meaningful trade-off decisions!
        isl.decisions = 0;
      } else {
        isl.decisions++;
        isl.activeSec += 1.25;
      }
    }

    const pos = cellToWorld(isl.side, gx, gz);
    const cCenter = isl.cells[cellIndex(gx, gz)];

    if (powerId === "raise") {
      const targetH = clamp(cCenter.h + 1, 1, 5);
      cCenter.h = targetH;
      cCenter.swamp = false;
      cCenter.lava = false;
      cCenter.scorched = Math.max(0, cCenter.scorched - 0.55);
      // Flatten neighbors gently to create Populous-style buildable plateaus!
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dz] of dirs) {
        const nx = gx + dx, nz = gz + dz;
        if (!inGrid(nx, nz)) continue;
        const nc = isl.cells[cellIndex(nx, nz)];
        if (nc.h < targetH && nc.h >= 0) nc.h = Math.min(targetH, nc.h + 1);
        nc.swamp = false;
        nc.scorched = Math.max(0, nc.scorched - 0.25);
      }
      const topY = tileTopY(isl, gx, gz);
      spawnRing(pos.x, topY + 0.05, pos.z, 0.28, 1.05, [0.24, 0.96, 0.68, 0.88], 0.55);
      spawnSparks(pos.x, topY + 0.15, pos.z, [0.46, 0.98, 0.56, 0.85], 8, 1.8);
      if (userInteracted && isPlayer) audio?.wallClick?.(true);

      // Immediately reward flat plateau sculpting with a settlement upgrade or new hut!
      const existing = getSettlementAt(isl, gx, gz);
      if (existing && existing.team === team && existing.tier < 3 && existing.buildTimer <= 0) {
        startBuildOrUpgrade(isl, existing, existing.tier + 1);
      } else if (!existing && isl.settlements.length < 18 && isFlatPatch(isl, gx, gz)) {
        const nearby = isl.settlements.some((s) => Math.abs(s.gx - gx) <= 1 && Math.abs(s.gz - gz) <= 1);
        if (!nearby) {
          cCenter.tree = null;
          const ns = { gx, gz, team, tier: 1, buildTimer: 0, buildTotal: 0, bubble: false, bubbleCd: 1.5 };
          isl.settlements.push(ns);
          startBuildOrUpgrade(isl, ns, 1);
        }
      }
    } else if (powerId === "quake") {
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = gx + dx, nz = gz + dz;
          if (!inGrid(nx, nz)) continue;
          const nc = isl.cells[cellIndex(nx, nz)];
          if (nc.h > 0) {
            const delta = ((dx + dz) & 1) ? -1 : 1;
            nc.h = clamp(nc.h + delta, 0, 5);
            nc.quakeShake = 0.95;
            if (isRightInfinite) nc.scorched = Math.min(1, nc.scorched + 0.78);
            if (nc.h <= 1 || nc.scorched >= 0.45) burnTreeAt(isl, nx, nz, isRightInfinite);
          }
        }
      }
      destroySettlementAt(isl, gx, gz, 1);
      const topY = tileTopY(isl, gx, gz);
      spawnRing(pos.x, topY + 0.08, pos.z, 0.35, 1.85, [1.0, 0.66, 0.18, 0.92], 0.72);
      spawnSparks(pos.x, topY + 0.25, pos.z, [0.95, 0.68, 0.28, 0.92], 14, 2.8);
      if (userInteracted && isPlayer) audio?.golemShatter?.(false);
    } else if (powerId === "swamp") {
      for (let dz = 0; dz <= 1; dz++) {
        for (let dx = 0; dx <= 1; dx++) {
          const nx = gx + dx, nz = gz + dz;
          if (!inGrid(nx, nz)) continue;
          const nc = isl.cells[cellIndex(nx, nz)];
          if (nc.h >= 1) {
            nc.swamp = true;
            nc.tree = null;
          }
        }
      }
      const topY = tileTopY(isl, gx, gz);
      spawnRing(pos.x, topY + 0.06, pos.z, 0.25, 1.25, [0.64, 0.92, 0.26, 0.85], 0.65);
      if (userInteracted && isPlayer) audio?.waterRipple?.();
    } else if (powerId === "knight") {
      const topY = tileTopY(isl, gx, gz);
      isl.followers.push({
        gx,
        gz,
        x: pos.x,
        z: pos.z,
        tx: pos.x,
        tz: pos.z,
        yaw: team === 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        team,
        knight: true,
        walkPhase: 0,
        retargetCd: 0.1,
        settleCd: 99,
      });
      spawnBeam(pos.x, topY, topY + 3.4, pos.z, 0.34, team === 0 ? [0.98, 0.86, 0.26, 0.92] : [1.0, 0.28, 0.24, 0.92], 0.68);
      spawnRing(pos.x, topY + 0.08, pos.z, 0.22, 1.15, [1.0, 0.88, 0.32, 0.90], 0.60);
      addCallout(isl.side, gx, gz, "KNIGHT!", "RYCERZ!", "#facc15");
      if (userInteracted && isPlayer) audio?.coinClink?.();
    } else if (powerId === "volcano") {
      // Dramatic 3x3 dark basalt cone + glowing orange lava cap!
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = gx + dx, nz = gz + dz;
          if (!inGrid(nx, nz)) continue;
          const cheb = Math.max(Math.abs(dx), Math.abs(dz));
          const manh = Math.abs(dx) + Math.abs(dz);
          const nc = isl.cells[cellIndex(nx, nz)];
          if (cheb === 0) {
            nc.h = 6;
            nc.lava = true;
            nc.scorched = 1.0;
            nc.swamp = false;
            nc.quakeShake = 0.85;
            nc.rock = null;
            burnTreeAt(isl, nx, nz, true);
          } else if (cheb === 1) {
            nc.h = Math.max(nc.h, manh === 1 ? 4 : 3);
            nc.scorched = 1.0;
            nc.swamp = false;
            nc.quakeShake = 0.65;
            burnTreeAt(isl, nx, nz, true);
          } else if (manh <= 3 && nc.origLand) {
            nc.scorched = Math.min(1.0, nc.scorched + 0.65);
            if (nc.scorched >= 0.45) burnTreeAt(isl, nx, nz, true);
          }
        }
      }
      destroySettlementAt(isl, gx, gz, 1);
      const topY = tileTopY(isl, gx, gz);
      spawnBeam(pos.x, topY, topY + 4.2, pos.z, 0.44, [1.0, 0.36, 0.08, 0.95], 0.85);
      spawnRing(pos.x, topY + 0.08, pos.z, 0.35, 2.25, [1.0, 0.42, 0.12, 0.95], 0.85);
      spawnSparks(pos.x, topY + 0.4, pos.z, [1.0, 0.48, 0.12, 0.96], 20, 3.6);
      if (userInteracted && isPlayer) audio?.golemShatter?.(true);
    } else if (powerId === "flood") {
      isl.floodTimer = 3.2;
      isl.floodY = 0.68;
      for (let gz2 = 0; gz2 < GRID_N; gz2++) {
        for (let gx2 = 0; gx2 < GRID_N; gx2++) {
          const nc = isl.cells[cellIndex(gx2, gz2)];
          if (nc.h === 1) {
            nc.h = 0;
            nc.tree = null;
            nc.rock = null;
            destroySettlementAt(isl, gx2, gz2, 0);
          } else if (nc.h === 2 && (gx2 <= 2 || gx2 >= 11 || gz2 <= 2 || gz2 >= 11)) {
            nc.h = 1;
            nc.tree = null;
          }
        }
      }
      const center = cellToWorld(isl.side, 6.5, 6.5);
      spawnRing(center.x, 0.72, center.z, 0.6, 3.8, [0.22, 0.86, 1.0, 0.88], 1.1);
      addCallout(isl.side, 6, 6, "FLOOD!", "POWÓDŹ!", "#38bdf8");
      if (userInteracted && isPlayer) audio?.waterRipple?.();
    } else if (powerId === "armageddon") {
      // Empties every house into a final clash at the center plateau!
      isl.armageddonActive = true;
      for (const s of isl.settlements) {
        const sp = cellToWorld(isl.side, s.gx, s.gz);
        const count = s.tier >= 3 ? 2 : 1;
        for (let k = 0; k < count; k++) {
          isl.followers.push({
            gx: s.gx,
            gz: s.gz,
            x: sp.x + (k - 0.5) * 0.15,
            z: sp.z,
            tx: cellToWorld(isl.side, 6.5, 6.5).x,
            tz: cellToWorld(isl.side, 6.5, 6.5).z,
            yaw: s.team === 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
            team: s.team,
            knight: true,
            walkPhase: k * 1.4,
            retargetCd: 0.05,
            settleCd: 99,
          });
        }
      }
      const cp = cellToWorld(isl.side, 6.5, 6.5);
      spawnBeam(cp.x, 0.5, 5.2, cp.z, 0.56, [1.0, 0.82, 0.22, 0.96], 1.25);
      spawnRing(cp.x, 0.65, cp.z, 0.4, 3.6, [1.0, 0.78, 0.24, 0.95], 1.15);
      spawnSparks(cp.x, 1.2, cp.z, [1.0, 0.84, 0.28, 0.95], 26, 4.0);
      addCallout(isl.side, 6, 6, "★ ARMAGEDDON!", "★ ARMAGEDON!", "#facc15");
      if (userInteracted && isPlayer) {
        audio?.golemShatter?.(true);
        audio?.coinClink?.();
      }
    }

    worldDirty = true;
    return true;
  }

  // Synchronized twin-hand gesture: applies the exact same gesture to BOTH islands at (gx, gz)!
  function mirrorCast(powerId, gx, gz, sourceSide = "left", isPlayer = true) {
    cursor.activeSide = sourceSide;
    cursor.gx = gx;
    cursor.gz = gz;
    cursor.rx = gx;
    cursor.rz = gz;
    cursor.pulse = 1.0;

    syncArc.timer = syncArc.maxTimer;
    syncArc.gx = gx;
    syncArc.gz = gz;
    syncArc.fromSide = sourceSide;
    syncArc.col = powerId === "volcano"
      ? [1.0, 0.44, 0.16, 0.94]
      : (powerId === "flood" ? [0.22, 0.88, 1.0, 0.94] : [0.26, 0.96, 0.86, 0.94]);

    const leftOk = executePowerOnIsland(left, powerId, gx, gz, { team: 0, isPlayer });
    // In Scenario A, Right has infinite powers -> even if Left couldn't afford it, Right STILL fires for free!
    // In Scenario B, Right also attempts the mirrored cast (using its chore-bubble mana)!
    const rightPower = (scenario === 0 && powerId === "raise" && right.casts % 2 === 1) ? "volcano" : powerId;
    executePowerOnIsland(right, rightPower, gx, gz, { team: 0, isPlayer });

    if (!leftOk && scenario === 0) {
      setBanner(
        `LEFT BLOCKED (NEED ${LADDER.find(r => r.id === powerId)?.cost || 0} MANA) · RIGHT FIRED FREE!`,
        `LEWA BLOKADA (BRAK MANY) · PRAWA RZUCIŁA ZA DARMO!`,
        "#fbbf24",
        1.8
      );
    }
  }

  function popBubbleOnRight(s, isUser = false) {
    if (!s || !s.bubble) return false;
    s.bubble = false;
    s.bubbleCd = 1.6 + right.rng() * 0.9; // [H]
    right.mana = Math.min(60, right.mana + 2.0);
    right.choreTaps++;
    right.choreSec += 1.6;
    cursor.rx = s.gx;
    cursor.rz = s.gz;
    cursor.choreHijack = 0.85;
    const pos = cellToWorld("right", s.gx, s.gz);
    const y = tileTopY(right, s.gx, s.gz) + 0.95;
    spawnSparks(pos.x, y, pos.z, [1.0, 0.42, 0.82, 0.95], 12, 2.2);
    spawnRing(pos.x, tileTopY(right, s.gx, s.gz) + 0.08, pos.z, 0.18, 0.85, [1.0, 0.42, 0.82, 0.88], 0.45);
    addCallout("right", s.gx, s.gz, "CHORE TAP +2", "KLIK BĄBELKA +2", "#f472b6");
    if (userInteracted && isUser) audio?.coinPickup?.();
    return true;
  }

  function resetIslandsOnly() {
    cycleTime = 0;
    left = createIsland("left", 104729);
    right = createIsland("right", 104729); // Exact same deterministic seed!
    effects = [];
    callouts = [];
    syncArc.timer = 0;
    autoStepCd = 0.6;
    autoStepIdx = 0;
    cursor.gx = 5;
    cursor.gz = 6;
    cursor.rx = 5;
    cursor.rz = 6;
    cursor.choreHijack = 0;

    if (scenario === 1) {
      // Scenario B: pre-seed 2 pink bubbles and 1 growing scaffolding timer on Right so contrast is visible immediately!
      left.mana = 18;
      right.mana = 6;
      left.activeSec = 3.2;
      left.waitSec = 0.28;
      right.activeSec = 0.55;
      right.choreSec = 2.4;
      right.waitSec = 1.4;
      if (right.settlements[0]) right.settlements[0].bubble = true;
      if (right.settlements[2]) right.settlements[2].bubble = true;
      if (right.settlements[1]) {
        right.settlements[1].buildTimer = BROKEN_TIMERS[1]; // 18s
        right.settlements[1].buildTotal = BROKEN_TIMERS[1];
        right.timerStage = 2; // next upgrade hits 1m 20s -> 6m!
      }
      if (left.settlements[1]) {
        left.settlements[1].buildTimer = 2.8;
        left.settlements[1].buildTotal = 2.8;
      }
    }
    worldDirty = true;
  }

  function reset() {
    time = 0;
    selectedPower = 0;
    speedMult = 1;
    manualPause = 0;
    bannerTimer = 0;
    resetIslandsOnly();
  }

  reset();

  function rebuildWorld() {
    worldFloats = 0;

    // 1. Bright sunlit ocean plane (matId = 3 multi-directional waves + Fresnel)
    pushBoxFast(-26, 26, -0.85, 0.0, -20, 20, 0.06, 0.45, 0.74, 3);

    // 2. Crisp floating sea-channel divider buoys along x = 0
    for (let i = -3; i <= 3; i++) {
      const bz = i * 1.12;
      pushBoxFast(-0.07, 0.07, -0.02, 0.14, bz - 0.07, bz + 0.07, 0.24, 0.30, 0.38, 1);
      pushBoxFast(-0.05, 0.05, 0.14, 0.23, bz - 0.05, bz + 0.05, 0.98, 0.84, 0.32, 2);
    }

    // 3. Both 14x14 terraced islands (sandy beach rims, coastal stones, lush meadows, lava craters)
    const islands = [left, right];
    for (const isl of islands) {
      const cxBase = isl.side === "left" ? WEST_CENTER : EAST_CENTER;
      const halfT = TILE * 0.496;

      for (let gz = 0; gz < GRID_N; gz++) {
        for (let gx = 0; gx < GRID_N; gx++) {
          const c = isl.cells[cellIndex(gx, gz)];
          const wx = cxBase + (gx - (GRID_N - 1) * 0.5) * TILE;
          const wz = (gz - (GRID_N - 1) * 0.5) * TILE;

          if (c.h <= 0) {
            // Turquoise shallow shoal shelf bordering land
            const nearLand =
              (inGrid(gx + 1, gz) && isl.cells[cellIndex(gx + 1, gz)].h > 0) ||
              (inGrid(gx - 1, gz) && isl.cells[cellIndex(gx - 1, gz)].h > 0) ||
              (inGrid(gx, gz + 1) && isl.cells[cellIndex(gx, gz + 1)].h > 0) ||
              (inGrid(gx, gz - 1) && isl.cells[cellIndex(gx, gz - 1)].h > 0);
            if (nearLand) {
              pushBoxFast(wx - halfT, wx + halfT, -0.05, 0.032, wz - halfT, wz + halfT, 0.14, 0.66, 0.80, 3);
            }
            continue;
          }

          const topY = tileTopY(isl, gx, gz);
          const chk = ((gx + gz) & 1) ? 1.0 : 0.94;
          let r = 0.26, g = 0.69, b = 0.26, mat = 4;

          if (c.lava) {
            r = 0.12; g = 0.10; b = 0.12; mat = 1;
          } else if (c.scorched >= 0.45) {
            const s = clamp(c.scorched, 0, 1);
            r = lerp(0.32, 0.14, s);
            g = lerp(0.28, 0.12, s);
            b = lerp(0.26, 0.13, s);
            mat = 1;
          } else if (c.swamp) {
            r = 0.26; g = 0.39; b = 0.21; mat = 4;
          } else if (c.h === 1) {
            // Warm sunlit sandy beach rim
            r = 0.89; g = 0.79; b = 0.54; mat = 4;
          } else if (c.h === 2) {
            r = 0.26; g = 0.70; b = 0.26; mat = 4;
          } else if (c.h === 3) {
            r = 0.34; g = 0.76; b = 0.30; mat = 4;
          } else if (c.h === 4) {
            r = 0.48; g = 0.62; b = 0.34; mat = 4;
          } else {
            r = 0.46; g = 0.48; b = 0.52; mat = 1;
          }

          pushBoxFast(
            wx - halfT, wx + halfT,
            -0.06, topY,
            wz - halfT, wz + halfT,
            r * chk, g * chk, b * chk, mat
          );

          // Wet-sand shoreline rim lip + rocky coastal stones on beach tiles
          if (c.h === 1 && !c.lava && !c.swamp && c.scorched < 0.45) {
            const lip = halfT * 1.05;
            pushBoxFast(wx - lip, wx + lip, -0.05, 0.08, wz - lip, wz + lip, 0.78, 0.68, 0.46, 4);
            if (c.rock) {
              const rx = wx + c.rock.ox;
              const rz = wz + c.rock.oz;
              const rs = c.rock.size;
              pushBoxFast(rx - rs, rx + rs, topY - 0.02, topY + c.rock.h, rz - rs, rz + rs, 0.52, 0.54, 0.56, 1);
              pushBoxFast(rx + rs * 0.4, rx + rs * 1.25, topY - 0.02, topY + c.rock.h * 0.58, rz - rs * 0.6, rz + rs * 0.45, 0.44, 0.46, 0.49, 1);
            }
          }

          // Glowing molten lava cap & rim crags on volcano peaks!
          if (c.lava) {
            const cap = halfT * 0.70;
            pushBoxFast(wx - cap, wx + cap, topY, topY + 0.14, wz - cap, wz + cap, 1.0, 0.38, 0.06, 2);
            const core = halfT * 0.36;
            pushBoxFast(wx - core, wx + core, topY + 0.14, topY + 0.21, wz - core, wz + core, 1.0, 0.74, 0.16, 2);
          } else if (c.scorched >= 0.85 && c.h >= 3) {
            // Jagged basalt crag rim around volcano caldera
            const cr = halfT * 0.52;
            pushBoxFast(wx - cr, wx + cr, topY, topY + 0.08, wz - cr, wz + cr, 0.16, 0.14, 0.16, 1);
          } else if (c.swamp) {
            const sp = halfT * 0.74;
            pushBoxFast(wx - sp, wx + sp, topY, topY + 0.035, wz - sp, wz + sp, 0.38, 0.58, 0.20, 3);
          }
        }
      }

      // 4. Settlements (Cottage Plinths, Golden-Bannered Stone Castles & Construction Scaffolding!)
      for (const s of isl.settlements) {
        const pos = cellToWorld(isl.side, s.gx, s.gz);
        const baseY = tileTopY(isl, s.gx, s.gz);
        const isBlue = s.team === 0;
        const rr = isBlue ? 0.16 : 0.90;
        const rg = isBlue ? 0.58 : 0.22;
        const rb = isBlue ? 0.96 : 0.24;

        if (s.buildTimer > 0) {
          // Construction scaffolding (pink-infested beacon on Right in Scenario B!)
          const w = 0.19;
          const h = 0.48;
          pushBoxFast(pos.x - w, pos.x + w, baseY, baseY + 0.10, pos.z - w, pos.z + w, 0.64, 0.60, 0.54, 1);
          const p = 0.032;
          pushBoxFast(pos.x - w, pos.x - w + p, baseY, baseY + h, pos.z - w, pos.z - w + p, 0.76, 0.56, 0.28, 4);
          pushBoxFast(pos.x + w - p, pos.x + w, baseY, baseY + h, pos.z - w, pos.z - w + p, 0.76, 0.56, 0.28, 4);
          pushBoxFast(pos.x - w, pos.x - w + p, baseY, baseY + h, pos.z + w - p, pos.z + w, 0.76, 0.56, 0.28, 4);
          pushBoxFast(pos.x + w - p, pos.x + w, baseY, baseY + h, pos.z + w - p, pos.z + w, 0.76, 0.56, 0.28, 4);
          // Horizontal timber crossbars
          pushBoxFast(pos.x - w, pos.x + w, baseY + h * 0.52, baseY + h * 0.58, pos.z - w, pos.z - w + p, 0.72, 0.52, 0.26, 4);
          pushBoxFast(pos.x - w, pos.x + w, baseY + h * 0.52, baseY + h * 0.58, pos.z + w - p, pos.z + w, 0.72, 0.52, 0.26, 4);
          const beaconCol = (scenario === 1 && isl.side === "right") ? [1.0, 0.34, 0.74] : [0.24, 0.90, 1.0];
          pushBoxFast(pos.x - 0.15, pos.x + 0.15, baseY + h - 0.05, baseY + h + 0.02, pos.z - 0.15, pos.z + 0.15, beaconCol[0], beaconCol[1], beaconCol[2], 2);
          continue;
        }

        if (s.tier === 1) {
          // Tier 1 Hut: cobble yard pad + faction marker post (cottage mesh rendered in render())
          const w = 0.20;
          pushBoxFast(pos.x - w, pos.x + w, baseY, baseY + 0.04, pos.z - w, pos.z + w, 0.74, 0.70, 0.62, 1);
          pushBoxFast(pos.x + w - 0.04, pos.x + w, baseY + 0.04, baseY + 0.32, pos.z - w, pos.z - w + 0.04, rr, rg, rb, 2);
        } else if (s.tier === 2) {
          // Tier 2 House: terraced stone courtyard plinth + glowing faction lantern (larger cottage mesh in render())
          const w = 0.23;
          pushBoxFast(pos.x - w, pos.x + w, baseY, baseY + 0.06, pos.z - w, pos.z + w, 0.78, 0.75, 0.68, 1);
          pushBoxFast(pos.x + w - 0.045, pos.x + w, baseY + 0.06, baseY + 0.44, pos.z - w, pos.z - w + 0.045, 0.86, 0.78, 0.60, 1);
          pushBoxFast(pos.x + w - 0.04, pos.x + w + 0.06, baseY + 0.34, baseY + 0.43, pos.z - w, pos.z - w + 0.04, rr, rg, rb, 2);
        } else {
          // Tier 3 Castle (weight 2.0) — fortified limestone keep + 4 corner towers + golden banner spire!
          const w = 0.22;
          pushBoxFast(pos.x - w - 0.02, pos.x + w + 0.02, baseY, baseY + 0.07, pos.z - w - 0.02, pos.z + w + 0.02, 0.68, 0.68, 0.70, 1);
          pushBoxFast(pos.x - w, pos.x + w, baseY + 0.07, baseY + 0.44, pos.z - w, pos.z + w, 0.82, 0.80, 0.76, 1);
          const tw = 0.068;
          const off = w - 0.015;
          const corners = [[-off, -off], [off, -off], [-off, off], [off, off]];
          for (const [ox, oz] of corners) {
            pushBoxFast(pos.x + ox - tw, pos.x + ox + tw, baseY + 0.07, baseY + 0.64, pos.z + oz - tw, pos.z + oz + tw, 0.76, 0.75, 0.73, 1);
            pushBoxFast(pos.x + ox - tw * 1.08, pos.x + ox + tw * 1.08, baseY + 0.64, baseY + 0.72, pos.z + oz - tw * 1.08, pos.z + oz + tw * 1.08, rr, rg, rb, 4);
          }
          // Central upper keep + golden banner spire + fluttering golden pennant!
          pushBoxFast(pos.x - 0.11, pos.x + 0.11, baseY + 0.44, baseY + 0.66, pos.z - 0.11, pos.z + 0.11, 0.86, 0.83, 0.78, 1);
          pushBoxFast(pos.x - 0.022, pos.x + 0.022, baseY + 0.66, baseY + 1.06, pos.z - 0.022, pos.z + 0.022, 0.98, 0.84, 0.24, 2);
          // Golden pennant flag extending from top of spire
          pushBoxFast(pos.x + 0.02, pos.x + 0.19, baseY + 0.91, baseY + 1.04, pos.z - 0.016, pos.z + 0.016, 1.0, 0.84, 0.20, 2);
          // Faction jewel accent below banner
          pushBoxFast(pos.x - 0.055, pos.x + 0.055, baseY + 0.66, baseY + 0.74, pos.z - 0.055, pos.z + 0.055, isBlue ? 0.20 : 1.0, isBlue ? 0.84 : 0.26, isBlue ? 1.0 : 0.30, 2);
        }
      }
    }

    studio.setWorldData(worldF32.subarray(0, worldFloats));
    worldDirty = false;
  }

  function updateIslandSim(isl, dt) {
    // 1. Decay earthquake tile shake & flood level
    let anyShake = false;
    for (let i = 0; i < isl.cells.length; i++) {
      const c = isl.cells[i];
      if (c.quakeShake > 0) {
        c.quakeShake = Math.max(0, c.quakeShake - dt * 1.35);
        anyShake = true;
      }
    }
    if (anyShake) {
      quakeRebuildAcc += dt;
      if (quakeRebuildAcc >= 0.045) {
        quakeRebuildAcc = 0;
        worldDirty = true;
      }
    }
    if (isl.floodTimer > 0) {
      isl.floodTimer = Math.max(0, isl.floodTimer - dt);
      isl.floodY = 0.22 + (isl.floodTimer / 3.2) * 0.52;
    }
    if (isl.ladderFlash > 0) {
      isl.ladderFlash = Math.max(0, isl.ladderFlash - dt * 1.2);
    }

    // 2. Settlement timers, passive mana trickle & Scenario B pink chore bubbles
    let anyBuilding = false;
    for (const s of isl.settlements) {
      if (s.buildTimer > 0) {
        anyBuilding = true;
        s.buildTimer = Math.max(0, s.buildTimer - dt);
        if (s.buildTimer === 0) {
          worldDirty = true;
          const pos = cellToWorld(isl.side, s.gx, s.gz);
          spawnRing(pos.x, tileTopY(isl, s.gx, s.gz) + 0.06, pos.z, 0.16, 0.72, [0.32, 0.96, 0.74, 0.82], 0.45);
        }
      } else if (scenario === 1 && isl.side === "right" && s.team === 0) {
        // Broken Scenario B: houses do NOT trickle passively; they spawn pink chore bubbles that cap out!
        if (!s.bubble) {
          s.bubbleCd -= dt;
          if (s.bubbleCd <= 0) {
            s.bubble = true;
            s.bubbleCd = 1.8 + isl.rng() * 0.8;
          }
        }
      }
    }

    // Track decision vs chore/wait breakdown metrics
    if (scenario === 1) {
      if (isl.side === "left") {
        isl.activeSec += dt * 1.15;
        if (anyBuilding) isl.waitSec += dt * 0.18;
      } else {
        const cappedBubbles = isl.settlements.filter((s) => s.team === 0 && s.bubble).length;
        const frozenTimers = isl.settlements.filter((s) => s.team === 0 && s.buildTimer > 0).length;
        if (cappedBubbles > 0) isl.choreSec += dt * (0.75 + cappedBubbles * 0.35);
        if (frozenTimers > 0) isl.waitSec += dt * (0.85 + frozenTimers * 0.45);
      }
    }

    // Mana regeneration (strictly from settled houses: 0.12 x sum(weights); wandering followers pay 0!)
    if (scenario === 0 && isl.side === "right") {
      isl.mana = 999; // Infinite powers (displayed as ∞)
      isl.rivalMana = 999;
    } else if (scenario === 1 && isl.side === "right") {
      // Zero passive income on Right in Scenario B — must tap pink bubbles!
      isl.rivalMana = Math.min(60, isl.rivalMana + dt * MANA_PER_WEIGHT * settledWeightAll(isl, 1));
    } else {
      const pWeight = settledWeightAll(isl, 0);
      const rWeight = settledWeightAll(isl, 1);
      isl.mana = Math.min(60, isl.mana + dt * MANA_PER_WEIGHT * pWeight);
      isl.rivalMana = Math.min(60, isl.rivalMana + dt * MANA_PER_WEIGHT * rWeight);
    }

    // 3. Rival AI & Scenario A Infinite Chaos Loop!
    if (scenario === 0 && isl.side === "right") {
      // Broken Infinite Powers: rival & chaos unleash volcanoes & earthquakes every ~1.2s! [H]
      isl.chaosCd -= dt;
      if (isl.chaosCd <= 0) {
        isl.chaosCd = 1.15; // [H]
        // Target surviving un-scorched land first so island turns into a volcanic crater in 6-8s!
        let best = null;
        for (let tries = 0; tries < 24; tries++) {
          const gx = 2 + Math.floor(isl.rng() * 10);
          const gz = 2 + Math.floor(isl.rng() * 10);
          const c = isl.cells[cellIndex(gx, gz)];
          if (c.origLand && !c.lava && c.scorched < 0.7) {
            best = { gx, gz };
            break;
          }
        }
        if (!best) best = { gx: 3 + Math.floor(isl.rng() * 8), gz: 3 + Math.floor(isl.rng() * 8) };
        const pwr = isl.casts % 3 === 0 ? "quake" : "volcano";
        executePowerOnIsland(isl, pwr, best.gx, best.gz, { team: 1, isPlayer: false, freeOverride: true });
      }
    } else {
      // Designed Rival AI: obeys exact same mana economy & builds/strikes strategically
      isl.rivalCd -= dt;
      if (isl.rivalCd <= 0) {
        isl.rivalCd = 3.2 + isl.rng() * 1.4;
        if (isl.rivalMana >= 14 && isl.followers.filter((f) => f.team === 1 && f.knight).length < 2) {
          const home = isl.settlements.find((s) => s.team === 1) || { gx: 9, gz: 6 };
          executePowerOnIsland(isl, "knight", home.gx, home.gz, { team: 1, isPlayer: false });
        } else if (isl.rivalMana >= 8 && isl.rng() < 0.45) {
          const target = isl.settlements.find((s) => s.team === 0);
          if (target) {
            const pwr = isl.rivalMana >= 20 && isl.rng() < 0.35 ? "volcano" : "swamp";
            executePowerOnIsland(isl, pwr, clamp(target.gx + 1, 2, 11), target.gz, { team: 1, isPlayer: false });
          }
        } else if (isl.rivalMana >= 1) {
          const gx = 8 + Math.floor(isl.rng() * 4);
          const gz = 3 + Math.floor(isl.rng() * 8);
          executePowerOnIsland(isl, "raise", gx, gz, { team: 1, isPlayer: false });
        }
      }
    }

    // 4. Wandering followers & Knight combat
    const maxFollowers = 24;
    if (isl.followers.length < 10 && isl.settlements.length > 0 && isl.rng() < dt * 0.45) {
      const home = isl.settlements[Math.floor(isl.rng() * isl.settlements.length)];
      if (home.buildTimer <= 0) {
        const p = cellToWorld(isl.side, home.gx, home.gz);
        isl.followers.push({
          gx: home.gx,
          gz: home.gz,
          x: p.x,
          z: p.z,
          tx: p.x,
          tz: p.z,
          yaw: 0,
          team: home.team,
          knight: false,
          walkPhase: 0,
          retargetCd: 0.2,
          settleCd: 4.0,
        });
      }
    }
    if (isl.followers.length > maxFollowers) isl.followers.length = maxFollowers;

    for (let i = isl.followers.length - 1; i >= 0; i--) {
      const f = isl.followers[i];
      f.retargetCd -= dt;
      const dx = f.tx - f.x;
      const dz = f.tz - f.z;
      const dist = Math.hypot(dx, dz);

      if (f.retargetCd <= 0 || dist < 0.14) {
        f.retargetCd = f.knight ? 0.6 : 1.4 + isl.rng() * 1.4;
        if (isl.armageddonActive) {
          const cp = cellToWorld(isl.side, 6.5 + (isl.rng() - 0.5) * 2.2, 6.5 + (isl.rng() - 0.5) * 2.2);
          f.tx = cp.x;
          f.tz = cp.z;
        } else if (f.knight) {
          const enemy = isl.settlements.find((s) => s.team !== f.team);
          if (enemy) {
            const ep = cellToWorld(isl.side, enemy.gx, enemy.gz);
            f.tx = ep.x;
            f.tz = ep.z;
          } else {
            const cp = cellToWorld(isl.side, 6.5, 6.5);
            f.tx = cp.x;
            f.tz = cp.z;
          }
        } else {
          const tgx = clamp(f.gx + Math.floor(isl.rng() * 5) - 2, 2, GRID_N - 3);
          const tgz = clamp(f.gz + Math.floor(isl.rng() * 5) - 2, 2, GRID_N - 3);
          const tc = isl.cells[cellIndex(tgx, tgz)];
          if (tc.h >= 1 && !tc.lava) {
            const tp = cellToWorld(isl.side, tgx, tgz);
            f.tx = tp.x;
            f.tz = tp.z;
          }
        }
      }

      const spd = f.knight ? 1.45 : 0.78;
      if (dist > 0.04) {
        const vx = (dx / dist) * spd;
        const vz = (dz / dist) * spd;
        f.x += vx * dt;
        f.z += vz * dt;
        f.yaw = Math.atan2(vx, vz);
        f.walkPhase += dt * spd * 7.8;
      }

      const cx = isl.side === "left" ? WEST_CENTER : EAST_CENTER;
      f.gx = clamp(Math.round((f.x - cx) / TILE + (GRID_N - 1) * 0.5), 0, GRID_N - 1);
      f.gz = clamp(Math.round(f.z / TILE + (GRID_N - 1) * 0.5), 0, GRID_N - 1);
      const cell = isl.cells[cellIndex(f.gx, f.gz)];

      // Hazards: lava or drowned ocean kills follower
      if (cell.lava || cell.h <= 0) {
        spawnSparks(f.x, 0.5, f.z, [1.0, 0.38, 0.14, 0.85], 5, 1.8);
        isl.followers.splice(i, 1);
        continue;
      }

      // Knight vs opposing settlement
      if (f.knight) {
        const hitIdx = isl.settlements.findIndex(
          (s) => s.team !== f.team && Math.abs(s.gx - f.gx) <= 0 && Math.abs(s.gz - f.gz) <= 0
        );
        if (hitIdx >= 0) {
          const hit = isl.settlements[hitIdx];
          const p = cellToWorld(isl.side, hit.gx, hit.gz);
          spawnSparks(p.x, tileTopY(isl, hit.gx, hit.gz) + 0.4, p.z, [1.0, 0.78, 0.24, 0.92], 12, 2.5);
          isl.settlements.splice(hitIdx, 1);
          worldDirty = true;
        }
      }
    }

    // Follower vs opposing follower melee skirmishes
    for (let i = isl.followers.length - 1; i >= 0; i--) {
      const a = isl.followers[i];
      if (!a) continue;
      for (let j = i - 1; j >= 0; j--) {
        const b = isl.followers[j];
        if (!b || a.team === b.team) continue;
        if (Math.hypot(a.x - b.x, a.z - b.z) < 0.34) {
          spawnSparks((a.x + b.x) * 0.5, worldTopY(isl, a.x, a.z) + 0.35, (a.z + b.z) * 0.5, [1.0, 0.88, 0.36, 0.92], 8, 2.2);
          if (a.knight && !b.knight) {
            isl.followers.splice(j, 1);
            i--;
          } else if (b.knight && !a.knight) {
            isl.followers.splice(i, 1);
            break;
          } else {
            isl.followers.splice(isl.rng() < 0.5 ? i : j, 1);
            break;
          }
        }
      }
    }
  }

  // Choreographed auto-demo script showing dramatic divergence in 5-10s!
  const AUTO_MOVES_A = [
    { power: "raise", gx: 4, gz: 5 },
    { power: "raise", gx: 5, gz: 7 },
    { power: "quake", gx: 9, gz: 6 },
    { power: "raise", gx: 3, gz: 6 },
    { power: "knight", gx: 4, gz: 7 },
    { power: "raise", gx: 5, gz: 5 },
    { power: "volcano", gx: 10, gz: 7 },
    { power: "raise", gx: 6, gz: 8 },
    { power: "flood", gx: 6, gz: 6 },
  ];

  const AUTO_MOVES_B = [
    { power: "raise", gx: 4, gz: 5 },
    { power: "raise", gx: 5, gz: 7 },
    { power: "raise", gx: 3, gz: 6 },
    { power: "quake", gx: 9, gz: 6 },
    { power: "raise", gx: 5, gz: 8 },
    { power: "raise", gx: 4, gz: 4 },
    { power: "knight", gx: 4, gz: 7 },
    { power: "raise", gx: 6, gz: 6 },
  ];

  function updateAutoDemo(dt) {
    if (manualPause > 0) {
      manualPause = Math.max(0, manualPause - dt);
      return;
    }

    // In Scenario B, the Right hand gets constantly hijacked to pop pink chore bubbles!
    if (scenario === 1 && cursor.choreHijack <= 0) {
      const bubbleHouse = right.settlements.find((s) => s.team === 0 && s.bubble);
      if (bubbleHouse && right.rng() < dt * 1.15) {
        popBubbleOnRight(bubbleHouse, false);
      }
    }

    autoStepCd -= dt;
    if (autoStepCd > 0) return;

    // Climax Armageddon in Scenario A when mana reaches 60 (or late in cycle)!
    if (scenario === 0 && !left.armageddonActive && (left.mana >= 60 || cycleTime >= 30.5)) {
      if (left.mana < 60) left.mana = 60;
      mirrorCast("armageddon", 6, 6, "left", true);
      autoStepCd = 5.5;
      return;
    }

    const moves = scenario === 0 ? AUTO_MOVES_A : AUTO_MOVES_B;
    const step = moves[autoStepIdx % moves.length];
    autoStepIdx++;

    // In Scenario A, pick affordable power on Left OR occasionally show a blocked cast vs Right's free cast
    let pwr = step.power;
    const rung = LADDER.find((r) => r.id === pwr);
    if (scenario === 0 && rung && left.mana < rung.cost && autoStepIdx % 3 !== 0) {
      pwr = "raise";
    }
    mirrorCast(pwr, step.gx, step.gz, "left", true);
    autoStepCd = scenario === 0 ? 2.5 : 2.2;
  }

  function update(rawDt) {
    const dt = Math.min(rawDt || 0.016, 0.05) * speedMult;
    time += dt;
    cycleTime += dt;

    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - rawDt);
    if (syncArc.timer > 0) syncArc.timer = Math.max(0, syncArc.timer - dt);
    if (cursor.pulse > 0) cursor.pulse = Math.max(0, cursor.pulse - dt * 2.4);
    if (cursor.choreHijack > 0) cursor.choreHijack = Math.max(0, cursor.choreHijack - dt);

    updateAutoDemo(dt);
    updateIslandSim(left, dt);
    updateIslandSim(right, dt);

    // Loop cleanly every ~38s during hands-off viewing
    if (manualPause <= 0 && cycleTime >= AUTO_LOOP_SEC) {
      resetIslandsOnly();
    }

    // Update 3D FX
    for (let i = effects.length - 1; i >= 0; i--) {
      const e = effects[i];
      e.life -= dt;
      if (e.life <= 0) {
        effects.splice(i, 1);
        continue;
      }
      if (e.kind === "spark") {
        e.vy -= 7.2 * dt;
        e.x += e.vx * dt;
        e.y = Math.max(0.06, e.y + e.vy * dt);
        e.z += e.vz * dt;
      }
    }

    // Update floating 2D world callouts
    for (let i = callouts.length - 1; i >= 0; i--) {
      const c = callouts[i];
      c.life -= dt;
      c.y += dt * 0.55;
      if (c.life <= 0) callouts.splice(i, 1);
    }

    if (worldDirty) rebuildWorld();
  }

  function calcWaitPct(isl) {
    const total = Math.max(0.01, isl.activeSec + isl.waitSec + isl.choreSec);
    return Math.round(((isl.waitSec + isl.choreSec) / total) * 100);
  }

  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    lastLang = lang;
    ctx.clearRect(0, 0, cssW, cssH);
    const isPl = lang === "pl";
    const isCompact = cssW < 640;
    const hideHud = document.body.classList.contains("no-hud");

    const leftRuined = calcRuinedPct(left);
    const rightRuined = calcRuinedPct(right);
    const leftWaitPct = calcWaitPct(left);
    const rightWaitPct = calcWaitPct(right);

    // 1. 3D World-Projected Vertical Dashed Universe Divider (slices down exact ocean strait x = 0!)
    if (!hideHud) {
      const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
      const topY = Math.max(54, Math.round(hdrBottom) + 8);
      const straitPt = viewProj ? projectToScreen(viewProj, 0, 0.15, 0, cssW, cssH) : null;
      const divX = straitPt ? straitPt.x : cssW * 0.5;
      if (divX > 16 && divX < cssW - 16) {
        ctx.save();
        ctx.strokeStyle = "rgba(226, 232, 240, 0.34)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(divX, topY);
        ctx.lineTo(divX, cssH - 12);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. World-Space 3D Callouts: Scenario B Timers & TAP! Orbs + 1 Crisp Pill Under Each Island
    if (viewProj) {
      // Scenario B Right Island: glowing countdown timer pills & clickable TAP! badges
      if (scenario === 1) {
        for (const s of right.settlements) {
          if (s.buildTimer > 0) {
            const wp = cellToWorld("right", s.gx, s.gz);
            const sp = projectToScreen(viewProj, wp.x, tileTopY(right, s.gx, s.gz) + 0.96, wp.z, cssW, cssH);
            if (sp) {
              drawWorldPill(ctx, sp.x, sp.y, `⏳ ${formatTimer(s.buildTimer)}`, "#f472b6", cssW, cssH, isCompact ? 8.5 : 9.8);
            }
          } else if (s.bubble && s.team === 0) {
            const wp = cellToWorld("right", s.gx, s.gz);
            const bob = Math.sin(time * 4.5 + s.gx) * 0.08;
            const sp = projectToScreen(viewProj, wp.x, tileTopY(right, s.gx, s.gz) + 1.10 + bob, wp.z, cssW, cssH);
            if (sp) {
              drawWorldPill(ctx, sp.x, sp.y, isPl ? "● KLIK!" : "● TAP!", "#f472b6", cssW, cssH, isCompact ? 8 : 9);
            }
          }
        }
      }

      // 1 Tiny Crisp Status Pill cleanly below the front shoreline of each island
      const lp = projectToScreen(viewProj, WEST_CENTER, 0.15, 3.65, cssW, cssH);
      const rp = projectToScreen(viewProj, EAST_CENTER, 0.15, 3.65, cssW, cssH);
      if (lp) {
        const lLabel = scenario === 0
          ? (left.mana >= 60
              ? (isPl ? "LEWA · ★ ARMAGEDON [V]" : "LEFT · ★ ARMAGEDDON [V]")
              : (isPl ? `LEWA · ${left.settlements.length} OSAD ✓` : `LEFT · ${left.settlements.length} TOWNS ✓`))
          : (isPl ? `LEWA · ${100 - leftWaitPct}% DECYZJE ✓` : `LEFT · ${100 - leftWaitPct}% DECISIONS ✓`);
        drawWorldPill(ctx, lp.x, lp.y, lLabel, "#34d399", cssW, cssH, isCompact ? 8.5 : 9.5);
      }
      if (rp) {
        const rLabel = scenario === 0
          ? (isPl ? `PRAWA · ${rightRuined}% KRATER ✗` : `RIGHT · ${rightRuined}% CRATER ✗`)
          : (isPl ? `PRAWA · ${rightWaitPct}% BĄBELKI/CZEK. ✗` : `RIGHT · ${rightWaitPct}% CHORES & WAIT ✗`);
        drawWorldPill(ctx, rp.x, rp.y, rLabel, scenario === 0 ? "#fb7185" : "#f472b6", cssW, cssH, isCompact ? 8.5 : 9.5);
      }

      // Floating transient callouts
      for (const c of callouts) {
        const sp = projectToScreen(viewProj, c.x, c.y, c.z, cssW, cssH);
        if (!sp) continue;
        ctx.save();
        ctx.globalAlpha = clamp(c.life / 0.35, 0, 1);
        drawWorldPill(ctx, sp.x, sp.y, isPl ? c.pl : c.en, c.color, cssW, cssH, isCompact ? 8.5 : 9.5);
        ctx.restore();
      }
    }

    // 3. ONE Unified Top-Right Comparison Strip (zero overlap with left Codex card!)
    if (!hideHud) {
      const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
      const py = Math.max(54, Math.round(hdrBottom) + 8);

      if (isCompact) {
        const pill = scenario === 0
          ? (isPl
              ? `LEWA: ${leftRuined}% ruin · PRAWA (∞): ${rightRuined}% krater!`
              : `LEFT: ${leftRuined}% ruin · RIGHT (∞): ${rightRuined}% crater!`)
          : (isPl
              ? `LEWA: ${100 - leftWaitPct}% gra · PRAWA: ${rightWaitPct}% bąbelki/czekanie`
              : `LEFT: ${100 - leftWaitPct}% play · RIGHT: ${rightWaitPct}% chores/wait`);
        drawMobilePill(ctx, pill, scenario === 0 ? "#22d3ee" : "#f472b6", cssW);
      } else {
        const pad = 14;
        const panelW = Math.min(340, cssW - pad * 2);
        const panelH = 132;
        const rx = cssW - panelW - pad;
        const panelY = py;
        const midX = rx + panelW * 0.5;
        const col1X = rx + 10;
        const col2X = midX + 8;
        const colW = panelW * 0.5 - 18;

        ctx.save();
        ctx.fillStyle = "rgba(10, 15, 28, 0.90)";
        ctx.strokeStyle = scenario === 0 ? "rgba(56, 189, 248, 0.78)" : "rgba(244, 114, 182, 0.82)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(rx, panelY, panelW, panelH, 10);
        ctx.fill();
        ctx.stroke();

        // Header bar
        const headerTitle = scenario === 0
          ? (isPl ? "SCENARIUSZ A · MANA vs ∞" : "SCENARIO A · MANA vs INFINITE")
          : (isPl ? "SCENARIUSZ B · DOPŁYW vs TIMERY" : "SCENARIO B · TRICKLE vs TIMERS");
        ctx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = scenario === 0 ? "#7dd3fc" : "#f9a8d4";
        ctx.fillText(headerTitle, rx + 10, panelY + 13.5, panelW - 44);
        ctx.textAlign = "right";
        ctx.fillStyle = "#94a3b8";
        ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillText("[T]", rx + panelW - 10, panelY + 13.5);

        // Hairline header & column dividers
        ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rx + 8, panelY + 25);
        ctx.lineTo(rx + panelW - 8, panelY + 25);
        ctx.moveTo(midX, panelY + 30);
        ctx.lineTo(midX, panelY + panelH - 8);
        ctx.stroke();

        // Column sub-headers
        ctx.textAlign = "left";
        ctx.font = "800 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = "#34d399";
        ctx.fillText(isPl ? "LEWA · PROJEKT ✓" : "LEFT · DESIGNED ✓", col1X, panelY + 37, colW);
        ctx.fillStyle = scenario === 0 ? "#f87171" : "#f472b6";
        ctx.fillText(isPl ? "PRAWA · BŁĄD ✗" : "RIGHT · BROKEN ✗", col2X, panelY + 37, colW);

        const rate = (MANA_PER_WEIGHT * settledWeightAll(left, 0)).toFixed(1);

        if (scenario === 0) {
          // --- SCENARIO A · LEFT COLUMN (Mana Bar + 7-Rung Ladder) ---
          ctx.fillStyle = "rgba(30, 41, 59, 0.92)";
          ctx.beginPath(); ctx.roundRect(col1X, panelY + 47, colW, 17, 4); ctx.fill();
          ctx.fillStyle = left.mana >= 60 ? "#facc15" : "#0ea5e9";
          ctx.beginPath(); ctx.roundRect(col1X, panelY + 47, Math.max(6, colW * clamp(left.mana / 60, 0, 1)), 17, 4); ctx.fill();
          ctx.font = "700 8.8px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = left.mana >= 56 ? "#090d16" : "#f8fafc";
          ctx.fillText(`MANA ${Math.floor(left.mana)}/60 (+${rate}/s)`, col1X + 5, panelY + 55.8, colW - 8);

          // Compact 7-rung price ladder
          const stepW = (colW + 2) / LADDER.length;
          const boxW = Math.max(16, Math.floor(stepW - 2.5));
          for (let i = 0; i < LADDER.length; i++) {
            const r = LADDER[i];
            const bx = col1X + i * stepW;
            const canAfford = left.mana >= r.cost;
            const isSel = PLAYER_POWERS[selectedPower]?.id === r.id || (selectedPower === 3 && left.mana >= 60 && r.id === "armageddon");
            ctx.fillStyle = isSel
              ? "rgba(56, 189, 248, 0.36)"
              : (canAfford ? "rgba(52, 211, 153, 0.24)" : "rgba(30, 41, 59, 0.80)");
            ctx.strokeStyle = isSel ? "#38bdf8" : (canAfford ? "#34d399" : "rgba(100, 116, 139, 0.45)");
            ctx.lineWidth = isSel ? 1.4 : 1;
            ctx.beginPath(); ctx.roundRect(bx, panelY + 70, boxW, 17, 3.5); ctx.fill(); ctx.stroke();
            ctx.textAlign = "center";
            ctx.font = "800 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.fillStyle = canAfford ? "#ecfdf5" : "#64748b";
            ctx.fillText(r.short, bx + boxW * 0.5, panelY + 78.8);
            ctx.font = "700 7.5px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.fillStyle = canAfford ? "#6ee7b7" : "#64748b";
            ctx.fillText(String(r.cost), bx + boxW * 0.5, panelY + 95);
          }

          ctx.textAlign = "left";
          ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#a7f3d0";
          ctx.fillText(
            isPl ? `Osady: ${left.settlements.length} · Ruina: ${leftRuined}%` : `Towns: ${left.settlements.length} · Ruined: ${leftRuined}%`,
            col1X, panelY + 117, colW
          );

          // --- SCENARIO A · RIGHT COLUMN (∞ FREE Red Bar + Zeroed Strip) ---
          ctx.fillStyle = "rgba(69, 10, 10, 0.86)";
          ctx.strokeStyle = "rgba(248, 113, 113, 0.72)";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.roundRect(col2X, panelY + 47, colW, 17, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#ef4444";
          ctx.beginPath(); ctx.roundRect(col2X, panelY + 47, Math.max(10, colW * clamp(Math.max(0.28, rightRuined / 100), 0, 1)), 17, 4); ctx.fill();
          ctx.font = "800 9px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#fff1f2";
          ctx.fillText(isPl ? "∞ DARMOWE · KOSZT 0" : "∞ FREE · 0 COST", col2X + 6, panelY + 55.8, colW - 10);

          for (let i = 0; i < LADDER.length; i++) {
            const r = LADDER[i];
            const bx = col2X + i * stepW;
            ctx.fillStyle = "rgba(239, 68, 68, 0.24)";
            ctx.strokeStyle = "rgba(248, 113, 113, 0.62)";
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.roundRect(bx, panelY + 70, boxW, 17, 3.5); ctx.fill(); ctx.stroke();
            ctx.textAlign = "center";
            ctx.font = "800 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.fillStyle = "#fecaca";
            ctx.fillText(r.short, bx + boxW * 0.5, panelY + 78.8);
            ctx.font = "700 7.5px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.fillStyle = "#fca5a5";
            ctx.fillText("0", bx + boxW * 0.5, panelY + 95);
          }

          ctx.textAlign = "left";
          ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#fca5a5";
          ctx.fillText(
            isPl ? `Osady: ${right.settlements.length} · Ruina: ${rightRuined}%` : `Towns: ${right.settlements.length} · Ruined: ${rightRuined}%`,
            col2X, panelY + 117, colW
          );
        } else {
          // --- SCENARIO B · LEFT COLUMN (Live Green Pie Chart) ---
          const decPctL = 100 - leftWaitPct;
          drawMiniPie(ctx, col1X + 21, panelY + 76, 19, decPctL / 100, "#34d399", "#334155");
          ctx.textAlign = "left";
          ctx.font = "800 14px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#34d399";
          ctx.fillText(`${decPctL}%`, col1X + 47, panelY + 67);
          ctx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#ecfdf5";
          ctx.fillText(isPl ? "Decyzje" : "Decisions", col1X + 47, panelY + 81, colW - 47);
          ctx.font = "600 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#94a3b8";
          ctx.fillText(isPl ? `Pasyw +${rate}/s` : `Passive +${rate}/s`, col1X + 47, panelY + 94, colW - 47);

          ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#a7f3d0";
          ctx.fillText(
            isPl ? `Osady: ${left.settlements.length} · 0 bąbelków` : `Towns: ${left.settlements.length} · 0 Chores`,
            col1X, panelY + 117, colW
          );

          // --- SCENARIO B · RIGHT COLUMN (Live Pink Pie Chart) ---
          const decPctR = 100 - rightWaitPct;
          const activeTimers = right.settlements.filter((s) => s.buildTimer > 0);
          const maxT = activeTimers.reduce((m, s) => Math.max(m, s.buildTimer), 0);
          drawMiniPie(ctx, col2X + 21, panelY + 76, 19, decPctR / 100, "#34d399", "#ec4899");
          ctx.textAlign = "left";
          ctx.font = "800 14px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#f472b6";
          ctx.fillText(`${rightWaitPct}%`, col2X + 47, panelY + 67);
          ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#fce7f3";
          ctx.fillText(isPl ? "Bąbelki i czek." : "Chores & Wait", col2X + 47, panelY + 81, colW - 47);
          ctx.font = "600 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#f9a8d4";
          ctx.fillText(
            maxT > 0 ? `⏳ ${formatTimer(maxT)}` : "⏳ 4s→6m",
            col2X + 47, panelY + 94, colW - 47
          );

          ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#f9a8d4";
          ctx.fillText(
            isPl ? `Kliki: ${right.choreTaps} · Osady: ${right.settlements.length}` : `Chore Taps: ${right.choreTaps} · Towns: ${right.settlements.length}`,
            col2X, panelY + 117, colW
          );
        }

        ctx.restore();
      }
    }

    drawBanner(ctx, bannerText, bannerColor, bannerTimer, cssW);
  }

  return {
    defaultCam,
    reset,
    getActions(lang) {
      const pl = lang === "pl";
      const pObj = PLAYER_POWERS[selectedPower];
      const armaReady = scenario === 0 && left.mana >= 60;
      const powerLabel = (selectedPower === 3 && armaReady)
        ? (pl ? "Moc: ★ Armagedon [4]" : "Power: ★ Armageddon [4]")
        : (pl ? `Moc: ${pObj.pl} [1–4]` : `Power: ${pObj.en} [1–4]`);
      return [
        {
          id: "toggle-scenario",
          label: scenario === 0
            ? (pl ? "Scenariusz: Mana vs ∞ [T]" : "Scenario: Mana vs ∞ [T]")
            : (pl ? "Dopływ vs Timery [T]" : "Trickle vs Timers [T]"),
          pressed: scenario === 1,
        },
        {
          id: "cycle-power",
          label: powerLabel,
          pressed: selectedPower > 0,
        },
        {
          id: "god-wave",
          label: armaReady
            ? (pl ? "★ Armagedon [V]" : "★ Armageddon [V]")
            : (pl ? "Fala Mocy [V]" : "God Wave [V]"),
          pressed: left.armageddonActive,
        },
        {
          id: "toggle-speed",
          label: speedMult > 1 ? (pl ? "Tempo: 2× [X]" : "Speed: 2× [X]") : (pl ? "Tempo: 1× [X]" : "Speed: 1× [X]"),
          pressed: speedMult > 1,
        },
      ];
    },
    onAction(id) {
      userInteracted = true;
      if (id === "toggle-scenario") {
        scenario = scenario === 0 ? 1 : 0;
        manualPause = 0;
        audio?.ruleSwitch?.(scenario === 0);
        resetIslandsOnly();
        setBanner(
          scenario === 0
            ? "SCENARIO A: MANA PRICE LADDER vs INFINITE FREE CHAOS!"
            : "SCENARIO B: PASSIVE TRICKLE vs CHORE BUBBLES & GROWING TIMERS!",
          scenario === 0
            ? "SCENARIUSZ A: DRABINA MANY vs DARMOWY CHAOS!"
            : "SCENARIUSZ B: PASYWNY DOPŁYW vs BĄBELKI I ROSNĄCE TIMERY!",
          scenario === 0 ? "#38bdf8" : "#f472b6",
          2.4
        );
      } else if (id === "cycle-power") {
        selectedPower = (selectedPower + 1) % PLAYER_POWERS.length;
        audio?.wallClick?.(false);
      } else if (id === "god-wave") {
        manualPause = 5.0;
        if (scenario === 0 && left.mana >= 60) {
          mirrorCast("armageddon", 6, 6, "left", true);
          setBanner("★ ARMAGEDDON! EVERY HOUSE EMPTIES FOR FINAL BATTLE!", "★ ARMAGEDON! WSZYSTKIE DOMY RUSZAJĄ DO BITWY!", "#facc15", 2.5);
        } else {
          // Synchronized 3-point God Action Wave!
          mirrorCast("raise", 4, 5, "left", true);
          mirrorCast("quake", 9, 6, "left", true);
          if (scenario === 0 && left.mana >= 20) {
            mirrorCast("volcano", 10, 7, "left", true);
          } else {
            mirrorCast("volcano", 9, 8, "left", true);
          }
          setBanner("SYNCHRONIZED GOD WAVE MIRRORED ON BOTH ISLANDS!", "FALA MOCY ODBITA JEDNOCZEŚNIE NA OBU WYSPACH!", "#34d399", 2.0);
        }
      } else if (id === "toggle-speed") {
        speedMult = speedMult === 1 ? 2 : 1;
        audio?.ruleSwitch?.(speedMult > 1);
      }
      requestHudRefresh?.();
    },
    onKeyDown(code, repeat) {
      if (repeat) return;
      userInteracted = true;
      if (code === "KeyT") this.onAction("toggle-scenario");
      else if (code === "KeyV") this.onAction("god-wave");
      else if (code === "KeyX") this.onAction("toggle-speed");
      else if (code === "KeyE") this.onAction("cycle-power");
      else if (code === "Digit1") { selectedPower = 0; audio?.wallClick?.(false); requestHudRefresh?.(); }
      else if (code === "Digit2") { selectedPower = 1; audio?.wallClick?.(false); requestHudRefresh?.(); }
      else if (code === "Digit3") { selectedPower = 2; audio?.wallClick?.(false); requestHudRefresh?.(); }
      else if (code === "Digit4") { selectedPower = 3; audio?.wallClick?.(false); requestHudRefresh?.(); }
      else if (code === "Space") {
        manualPause = 5.5;
        const pId = (selectedPower === 3 && scenario === 0 && left.mana >= 60) ? "armageddon" : PLAYER_POWERS[selectedPower].id;
        mirrorCast(pId, cursor.gx, cursor.gz, cursor.activeSide, true);
        requestHudRefresh?.();
      }
    },
    onPointerMove({ world }) {
      if (!world) return;
      const hit = worldToCell(world.x, world.z);
      if (hit) {
        cursor.activeSide = hit.side;
        cursor.gx = hit.gx;
        cursor.gz = hit.gz;
        if (cursor.choreHijack <= 0) {
          cursor.rx = hit.gx;
          cursor.rz = hit.gz;
        }
        cursor.hovering = true;
      } else {
        cursor.hovering = false;
      }
    },
    onClickWorld(world) {
      if (!world) return;
      userInteracted = true;
      const hit = worldToCell(world.x, world.z);
      if (!hit) return;
      manualPause = 6.5;

      // In Scenario B, clicking near a floating pink chore bubble on the Right island pops it directly!
      if (scenario === 1 && hit.side === "right") {
        let bestBubble = null;
        let bestD = 1.25;
        for (const s of right.settlements) {
          if (!s.bubble) continue;
          const sp = cellToWorld("right", s.gx, s.gz);
          const d = Math.hypot(sp.x - world.x, sp.z - world.z);
          if (d < bestD) {
            bestD = d;
            bestBubble = s;
          }
        }
        if (bestBubble) {
          popBubbleOnRight(bestBubble, true);
          requestHudRefresh?.();
          return;
        }
      }

      const pId = (selectedPower === 3 && scenario === 0 && left.mana >= 60)
        ? "armageddon"
        : PLAYER_POWERS[selectedPower].id;
      mirrorCast(pId, hit.gx, hit.gz, hit.side, true);
      requestHudRefresh?.();
    },
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      if (worldDirty) rebuildWorld();

      // Build pine trees, sunlit cottages, and articulated followers & knights on both islands!
      const meshes = [];
      for (const isl of [left, right]) {
        // 1. Pine trees on lush highland meadow tiles (vanish when scorched/volcanoed!)
        for (let gz = 0; gz < GRID_N; gz++) {
          for (let gx = 0; gx < GRID_N; gx++) {
            const c = isl.cells[cellIndex(gx, gz)];
            if (!c.tree || c.h < 2 || c.lava || c.swamp || c.scorched >= 0.35) continue;
            const pos = cellToWorld(isl.side, gx, gz);
            const y = tileTopY(isl, gx, gz);
            const singe = c.scorched > 0.12 ? [0.58, 0.42, 0.18, 0.38] : [0.16, 0.56, 0.24, 0.14];
            meshes.push({
              gpu: treeGpu,
              x: pos.x + c.tree.ox,
              y,
              z: pos.z + c.tree.oz,
              yaw: c.tree.yaw,
              scale: c.tree.scale,
              animMode: 0,
              tint: singe,
            });
          }
        }

        // 2. Warm sunlit cottages for Tier 1 (Hut) and Tier 2 (House) settlements
        for (const s of isl.settlements) {
          if (s.buildTimer > 0 || s.tier >= 3) continue;
          const pos = cellToWorld(isl.side, s.gx, s.gz);
          const y = tileTopY(isl, s.gx, s.gz) + (s.tier === 2 ? 0.06 : 0.04);
          const isBlue = s.team === 0;
          const cTint = isBlue ? [0.22, 0.64, 0.98, 0.22] : [0.92, 0.26, 0.28, 0.26];
          meshes.push({
            gpu: cottageGpu,
            x: pos.x,
            y,
            z: pos.z,
            yaw: ((s.gx * 3 + s.gz) % 4) * Math.PI * 0.5,
            scale: s.tier === 1 ? 0.43 : 0.58,
            animMode: 0,
            tint: cTint,
          });
        }

        // 3. Articulated wandering followers & golden/crimson knights
        for (const f of isl.followers) {
          const y = worldTopY(isl, f.x, f.z);
          const tint = f.team === 0
            ? (f.knight ? [0.98, 0.86, 0.24, 0.72] : [0.16, 0.74, 1.0, 0.60])
            : (f.knight ? [1.0, 0.34, 0.16, 0.76] : [0.96, 0.22, 0.26, 0.62]);
          meshes.push({
            gpu: camperGpu,
            x: f.x,
            y,
            z: f.z,
            yaw: f.yaw,
            animA: f.walkPhase,
            animB: f.knight ? 1.15 : 0.85,
            scale: f.knight ? 0.52 : 0.42,
            animMode: 2,
            tint,
          });
        }
      }

      const { viewProj } = studio.drawFrame(w, h, cam, {
        time,
        meshes,
        buildFx(fx, basis) {
          // 1. Live Tactile Primary Hand + Synchronized Translucent Mirrored Ghost Hand!
          const primarySide = cursor.activeSide;
          const mirrorSide = primarySide === "left" ? "right" : "left";
          const lPos = cellToWorld("left", cursor.gx, cursor.gz);
          const lY = tileTopY(left, cursor.gx, cursor.gz);
          const rGx = cursor.choreHijack > 0 ? cursor.rx : cursor.gx;
          const rGz = cursor.choreHijack > 0 ? cursor.rz : cursor.gz;
          const rPos = cellToWorld("right", rGx, rGz);
          const rY = tileTopY(right, rGx, rGz);

          const pPos = primarySide === "left" ? lPos : rPos;
          const pY = primarySide === "left" ? lY : rY;
          const mPos = mirrorSide === "left" ? lPos : rPos;
          const mY = mirrorSide === "left" ? lY : rY;

          const hoverBob = Math.sin(time * 4.2) * 0.12;
          const pulseWave = 1.0 + Math.sin(time * 5.2) * 0.08;
          const ringRad = 0.44 + cursor.pulse * 0.28;

          // Helper: crossed vertical light pillar (avoids zero-width degeneracy when dx=dz=0 in fx.beam)
          const verticalBeam = (x, y0, y1, z, width, col, kind = 0) => {
            fx.beam(x, y0, z, x + 0.001, y1, z, width, col, kind);
            fx.beam(x, y0, z, x, y1, z + 0.001, width, col, kind);
          };

          // Primary Hand: glowing cyan double ring + rising light beam + luminous hand halo
          const pTopY = pY + 2.28 + hoverBob;
          fx.ringXZ(pPos.x, pY + 0.06, pPos.z, ringRad, [0.16, 0.96, 1.0, 0.95]);
          fx.ringXZ(pPos.x, pY + 0.07, pPos.z, ringRad * 1.32 * pulseWave, [0.22, 0.92, 1.0, 0.42]);
          verticalBeam(pPos.x, pY + 0.08, pTopY, pPos.z, 0.18, [0.18, 0.96, 1.0, 0.62], 0);
          verticalBeam(pPos.x, pY + 0.08, pTopY, pPos.z, 0.34, [0.18, 0.88, 1.0, 0.20], 0);
          fx.billboard(pPos.x, pTopY + 0.08, pPos.z, 0.34, basis.right, basis.up, [0.36, 1.0, 0.96, 0.96], 2);
          fx.ringXZ(pPos.x, pTopY + 0.04, pPos.z, 0.32 * pulseWave, [0.32, 1.0, 0.96, 0.78]);

          // Mirrored Ghost Hand: translucent magenta/cyan mirror reticle + dashed holographic pillar + orb
          const mTopY = mY + 2.28 + hoverBob;
          const ghostCol = cursor.choreHijack > 0
            ? [1.0, 0.32, 0.78, 0.92]
            : [0.92, 0.38, 1.0, 0.86];
          fx.ringXZ(mPos.x, mY + 0.06, mPos.z, ringRad * 1.06, ghostCol);
          fx.ringXZ(mPos.x, mY + 0.07, mPos.z, ringRad * 0.68, [0.22, 0.92, 1.0, 0.76]);
          verticalBeam(mPos.x, mY + 0.08, mTopY, mPos.z, 0.16, ghostCol, 4);
          fx.billboard(mPos.x, mTopY + 0.08, mPos.z, 0.30, basis.right, basis.up, ghostCol, 2);
          fx.ringXZ(mPos.x, mTopY + 0.04, mPos.z, 0.28 * pulseWave, [0.26, 0.94, 1.0, 0.72]);

          // Animated Glowing Parabolic Sync Arc bridging the ocean strait when casting!
          if (syncArc.timer > 0) {
            const frac = clamp(syncArc.timer / syncArc.maxTimer, 0, 1);
            const spL = cellToWorld("left", syncArc.gx, syncArc.gz);
            const spR = cellToWorld("right", syncArc.gx, syncArc.gz);
            const ly = tileTopY(left, syncArc.gx, syncArc.gz) + 2.32;
            const ry = tileTopY(right, syncArc.gx, syncArc.gz) + 2.32;
            const fromLeft = syncArc.fromSide !== "right";
            const ax = fromLeft ? spL.x : spR.x;
            const ay = fromLeft ? ly : ry;
            const az = fromLeft ? spL.z : spR.z;
            const bx = fromLeft ? spR.x : spL.x;
            const by = fromLeft ? ry : ly;
            const bz = fromLeft ? spR.z : spL.z;
            const arcLift = 2.45;
            const segs = 14;
            for (let i = 0; i < segs; i++) {
              const t0 = i / segs;
              const t1 = (i + 1) / segs;
              const x0 = lerp(ax, bx, t0);
              const y0 = lerp(ay, by, t0) + 4 * t0 * (1 - t0) * arcLift;
              const z0 = lerp(az, bz, t0);
              const x1 = lerp(ax, bx, t1);
              const y1 = lerp(ay, by, t1) + 4 * t1 * (1 - t1) * arcLift;
              const z1 = lerp(az, bz, t1);
              fx.beam(x0, y0, z0, x1, y1, z1, 0.16, [syncArc.col[0], syncArc.col[1], syncArc.col[2], frac * 0.92], 0);
              fx.beam(x0, y0, z0, x1, y1, z1, 0.30, [0.88, 0.44, 1.0, frac * 0.38], 4);
            }
            // Racing bright sync energy orb along the parabola!
            const tp = clamp((1 - frac) * 1.35, 0, 1);
            const ox = lerp(ax, bx, tp);
            const oy = lerp(ay, by, tp) + 4 * tp * (1 - tp) * arcLift;
            const oz = lerp(az, bz, tp);
            fx.billboard(ox, oy, oz, 0.36 * frac + 0.12, basis.right, basis.up, [0.46, 1.0, 0.98, 0.96], 2);
          }

          // 2. Smoking Glowing-Magma Crater Plumes (Scenario A Right & any active volcano!)
          for (const isl of [left, right]) {
            for (let gz = 0; gz < GRID_N; gz++) {
              for (let gx = 0; gx < GRID_N; gx++) {
                const c = isl.cells[cellIndex(gx, gz)];
                if (!c.lava) continue;
                const pos = cellToWorld(isl.side, gx, gz);
                const topY = tileTopY(isl, gx, gz);
                const glowPulse = 0.72 + 0.28 * Math.sin(time * 5.4 + gx * 1.7 + gz * 2.3);
                fx.ringXZ(pos.x, topY + 0.18, pos.z, 0.38 * glowPulse + 0.12, [1.0, 0.44, 0.10, 0.72]);
                // 3 rising volcanic ash/ember puffs per caldera
                for (let k = 0; k < 3; k++) {
                  const phase = (time * 0.58 + k * 0.333 + (gx * 0.19 + gz * 0.31)) % 1.0;
                  const driftX = Math.sin(phase * 4.5 + gx) * 0.16 * phase;
                  const driftZ = Math.cos(phase * 3.8 + gz) * 0.14 * phase;
                  const py = topY + 0.28 + phase * 1.85;
                  const rad = 0.16 + phase * 0.28;
                  const fade = (1 - phase) * (phase < 0.15 ? phase / 0.15 : 1);
                  const col = phase < 0.30
                    ? [1.0, 0.42, 0.10, fade * 0.78]
                    : [0.24, 0.20, 0.22, fade * 0.55];
                  fx.billboard(pos.x + driftX, py, pos.z + driftZ, rad, basis.right, basis.up, col, 2);
                }
              }
            }
          }

          // 3. Knight aura rings
          for (const isl of [left, right]) {
            for (const f of isl.followers) {
              if (!f.knight) continue;
              const y = worldTopY(isl, f.x, f.z) + 0.06;
              const col = f.team === 0 ? [1.0, 0.88, 0.28, 0.84] : [1.0, 0.28, 0.22, 0.84];
              fx.ringXZ(f.x, y, f.z, 0.34, col);
            }
          }

          // 4. Scenario B Right Island: Pink-Bubble-Infested Scaffolding & Floating Chore Orbs!
          if (scenario === 1) {
            for (const s of right.settlements) {
              const wp = cellToWorld("right", s.gx, s.gz);
              const ty = tileTopY(right, s.gx, s.gz);
              if (s.buildTimer > 0) {
                // Translucent pink stall cage around frozen scaffolding
                const w = 0.24;
                fx.xrayBox(wp.x - w, wp.x + w, ty + 0.02, ty + 0.56, wp.z - w, wp.z + w, [1.0, 0.32, 0.76, 0.55]);
              } else if (s.bubble && s.team === 0) {
                const bob = Math.sin(time * 4.5 + s.gx * 1.3 + s.gz) * 0.09;
                const by = ty + 0.92 + bob;
                fx.billboard(wp.x, by, wp.z, 0.30, basis.right, basis.up, [1.0, 0.34, 0.82, 0.95], 2);
                fx.ringXZ(wp.x, by, wp.z, 0.34 + 0.05 * Math.sin(time * 6.0 + s.gx), [1.0, 0.44, 0.88, 0.72]);
                fx.ringXZ(wp.x, ty + 0.07, wp.z, 0.38, [1.0, 0.34, 0.82, 0.72]);
              }
            }
          }

          // 5. Shimmering Flood Water Planes (fx.quadXZ)
          for (const isl of [left, right]) {
            if (isl.floodTimer <= 0) continue;
            const cx = isl.side === "left" ? WEST_CENTER : EAST_CENTER;
            const a = clamp(isl.floodTimer / 0.8, 0, 1) * 0.62;
            fx.quadXZ(cx - HALF_SPAN, cx + HALF_SPAN, isl.floodY, -HALF_SPAN, HALF_SPAN, [0.16, 0.82, 1.0, a]);
          }

          // 6. Transient Miracle FX (rings, volcano lava pillars, sparks)
          for (const e of effects) {
            const t = 1 - clamp(e.life / e.maxLife, 0, 1);
            const alpha = (1 - t) * e.col[3];
            if (e.kind === "ring") {
              fx.ringXZ(e.x, e.y, e.z, lerp(e.rad0, e.rad1, t), [e.col[0], e.col[1], e.col[2], alpha]);
            } else if (e.kind === "beam") {
              verticalBeam(e.x, e.y0, e.y1, e.z, e.width * (1 - t * 0.45), [e.col[0], e.col[1], e.col[2], alpha], 0);
            } else if (e.kind === "spark") {
              fx.billboard(e.x, e.y, e.z, e.size * (1 - t * 0.4), basis.right, basis.up, [e.col[0], e.col[1], e.col[2], alpha], 2);
            }
          }
        },
      });

      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      return {
        scenario,
        leftMana: Number(left.mana.toFixed(1)),
        rightMana: Number(right.mana.toFixed(1)),
        leftRuinedPct: calcRuinedPct(left),
        rightRuinedPct: calcRuinedPct(right),
        leftSettlements: left.settlements.length,
        rightSettlements: right.settlements.length,
        leftDecisions: left.decisions,
        rightDecisions: right.decisions,
        rightChoreTaps: right.choreTaps,
        rightWaitPct: calcWaitPct(right),
        leftCasts: left.casts,
        rightCasts: right.casts,
      };
    },
  };
}

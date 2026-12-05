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
} from "../../studio-gl.js";
import { getUtilityMeshes } from "../../utility-mesh.js";

const WEST_CENTER = -4.8;
const EAST_CENTER = 4.8;
const GRID_N = 14;
const TILE = 0.54;
const HALF_SPAN = (GRID_N * TILE) * 0.5;
const HEIGHT_STEP = 0.28;
const MAX_WORLD_VERTS = 42000;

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
  { key: "1", id: "raise", cost: 1, en: "1 Raise", pl: "1 Podnieś" },
  { key: "2", id: "quake", cost: 6, en: "2 Quake", pl: "2 Wstrząs" },
  { key: "3", id: "volcano", cost: 20, en: "3 Volcano", pl: "3 Wulkan" },
  { key: "4", id: "flood", cost: 28, en: "4 Flood", pl: "4 Powódź" },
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
  if (Math.abs(wx - cx) > HALF_SPAN + 0.35 || Math.abs(wz) > HALF_SPAN + 0.35) return null;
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
    skyTop: [0.14, 0.42, 0.78],
    skyMid: [0.38, 0.68, 0.92],
    skyBot: [0.74, 0.88, 0.96],
    lightDir: [0.36, 0.86, 0.36],
    ambLow: [0.18, 0.24, 0.32],
    ambHigh: [0.56, 0.62, 0.70],
    orthoHalf: 12.6,
    lightPos: [7.8, 19.5, 8.6],
    lightTarget: [0, 0, 0],
    maxWorldVerts: MAX_WORLD_VERTS,
    maxFxVerts: 16000,
  });

  const um = getUtilityMeshes();
  const camperGpu = studio.uploadMesh(um.camper);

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
    pitch: 0.68,
    dist: 23.2,
    targetX: -2.4,
    targetY: 0.45,
    targetZ: 0.35,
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
  let syncArc = { timer: 0, maxTimer: 0.75, gx: 6, gz: 6, col: [0.22, 0.92, 1.0, 0.9] };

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
          if (nc.h >= 1) nc.swamp = true;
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
          } else if (cheb === 1) {
            nc.h = Math.max(nc.h, manh === 1 ? 4 : 3);
            nc.scorched = 1.0;
            nc.swamp = false;
            nc.quakeShake = 0.65;
          } else if (manh <= 3 && nc.origLand) {
            nc.scorched = Math.min(1.0, nc.scorched + 0.65);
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
            destroySettlementAt(isl, gx2, gz2, 0);
          } else if (nc.h === 2 && (gx2 <= 2 || gx2 >= 11 || gz2 <= 2 || gz2 >= 11)) {
            nc.h = 1;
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
    syncArc.col = powerId === "volcano"
      ? [1.0, 0.44, 0.16, 0.92]
      : (powerId === "flood" ? [0.22, 0.86, 1.0, 0.92] : [0.32, 0.96, 0.76, 0.90]);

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

    // 1. Bright sunlit ocean plane (matId = 3 shimmering water)
    pushBoxFast(-24, 24, -0.85, 0.0, -18, 18, 0.06, 0.45, 0.74, 3);

    // 2. Subtle floating sea-channel divider buoys along x = 0
    for (let i = -3; i <= 3; i++) {
      const bz = i * 1.15;
      pushBoxFast(-0.07, 0.07, -0.02, 0.14, bz - 0.07, bz + 0.07, 0.24, 0.30, 0.38, 1);
      pushBoxFast(-0.05, 0.05, 0.14, 0.22, bz - 0.05, bz + 0.05, 0.96, 0.82, 0.32, 2);
    }

    // 3. Both 14x14 terraced islands + villages
    const islands = [left, right];
    for (const isl of islands) {
      const cxBase = isl.side === "left" ? WEST_CENTER : EAST_CENTER;
      const halfT = TILE * 0.495;

      for (let gz = 0; gz < GRID_N; gz++) {
        for (let gx = 0; gx < GRID_N; gx++) {
          const c = isl.cells[cellIndex(gx, gz)];
          const wx = cxBase + (gx - (GRID_N - 1) * 0.5) * TILE;
          const wz = (gz - (GRID_N - 1) * 0.5) * TILE;

          if (c.h <= 0) {
            // Subtle shallow shoal rim if bordering land
            const nearLand =
              (inGrid(gx + 1, gz) && isl.cells[cellIndex(gx + 1, gz)].h > 0) ||
              (inGrid(gx - 1, gz) && isl.cells[cellIndex(gx - 1, gz)].h > 0) ||
              (inGrid(gx, gz + 1) && isl.cells[cellIndex(gx, gz + 1)].h > 0) ||
              (inGrid(gx, gz - 1) && isl.cells[cellIndex(gx, gz - 1)].h > 0);
            if (nearLand) {
              pushBoxFast(wx - halfT, wx + halfT, -0.05, 0.03, wz - halfT, wz + halfT, 0.14, 0.62, 0.78, 3);
            }
            continue;
          }

          const topY = tileTopY(isl, gx, gz);
          const chk = ((gx + gz) & 1) ? 1.0 : 0.93;
          let r = 0.28, g = 0.68, b = 0.26, mat = 4;

          if (c.lava) {
            r = 0.13; g = 0.11; b = 0.13; mat = 1;
          } else if (c.scorched >= 0.45) {
            const s = clamp(c.scorched, 0, 1);
            r = lerp(0.32, 0.15, s);
            g = lerp(0.28, 0.13, s);
            b = lerp(0.26, 0.14, s);
            mat = 1;
          } else if (c.swamp) {
            r = 0.28; g = 0.38; b = 0.22; mat = 4;
          } else if (c.h === 1) {
            r = 0.84; g = 0.74; b = 0.50; mat = 4;
          } else if (c.h === 2) {
            r = 0.27; g = 0.68; b = 0.25; mat = 4;
          } else if (c.h === 3) {
            r = 0.34; g = 0.74; b = 0.29; mat = 4;
          } else if (c.h === 4) {
            r = 0.48; g = 0.60; b = 0.34; mat = 4;
          } else {
            r = 0.46; g = 0.48; b = 0.52; mat = 1;
          }

          pushBoxFast(
            wx - halfT, wx + halfT,
            -0.06, topY,
            wz - halfT, wz + halfT,
            r * chk, g * chk, b * chk, mat
          );

          // Glowing molten lava cap on volcano peaks!
          if (c.lava) {
            const cap = halfT * 0.64;
            pushBoxFast(wx - cap, wx + cap, topY, topY + 0.12, wz - cap, wz + cap, 1.0, 0.38, 0.06, 2);
          } else if (c.swamp) {
            const sp = halfT * 0.72;
            pushBoxFast(wx - sp, wx + sp, topY, topY + 0.03, wz - sp, wz + sp, 0.38, 0.58, 0.20, 3);
          }
        }
      }

      // 4. Settlements (Huts, Houses, Castles + Scaffolding when building!)
      for (const s of isl.settlements) {
        const pos = cellToWorld(isl.side, s.gx, s.gz);
        const baseY = tileTopY(isl, s.gx, s.gz);
        const isBlue = s.team === 0;
        const rr = isBlue ? 0.14 : 0.90;
        const rg = isBlue ? 0.56 : 0.20;
        const rb = isBlue ? 0.96 : 0.24;

        if (s.buildTimer > 0) {
          // Construction scaffolding (glowing amber warning beacon on Right's slow timers!)
          const w = 0.18;
          const h = 0.44;
          pushBoxFast(pos.x - w, pos.x + w, baseY, baseY + 0.10, pos.z - w, pos.z + w, 0.66, 0.62, 0.56, 1);
          const p = 0.03;
          pushBoxFast(pos.x - w, pos.x - w + p, baseY, baseY + h, pos.z - w, pos.z - w + p, 0.76, 0.56, 0.28, 4);
          pushBoxFast(pos.x + w - p, pos.x + w, baseY, baseY + h, pos.z - w, pos.z - w + p, 0.76, 0.56, 0.28, 4);
          pushBoxFast(pos.x - w, pos.x - w + p, baseY, baseY + h, pos.z + w - p, pos.z + w, 0.76, 0.56, 0.28, 4);
          pushBoxFast(pos.x + w - p, pos.x + w, baseY, baseY + h, pos.z + w - p, pos.z + w, 0.76, 0.56, 0.28, 4);
          const beaconCol = (scenario === 1 && isl.side === "right") ? [1.0, 0.36, 0.72] : [0.24, 0.90, 1.0];
          pushBoxFast(pos.x - 0.14, pos.x + 0.14, baseY + h - 0.05, baseY + h, pos.z - 0.14, pos.z + 0.14, beaconCol[0], beaconCol[1], beaconCol[2], 2);
          continue;
        }

        if (s.tier === 1) {
          // Hut (weight 0.5)
          const w = 0.14;
          pushBoxFast(pos.x - w, pos.x + w, baseY, baseY + 0.20, pos.z - w, pos.z + w, 0.76, 0.64, 0.46, 4);
          pushBoxFast(pos.x - w * 1.15, pos.x + w * 1.15, baseY + 0.20, baseY + 0.31, pos.z - w * 1.15, pos.z + w * 1.15, rr, rg, rb, 4);
        } else if (s.tier === 2) {
          // House (weight 1.0)
          const w = 0.18;
          pushBoxFast(pos.x - w, pos.x + w, baseY, baseY + 0.28, pos.z - w, pos.z + w, 0.86, 0.82, 0.74, 1);
          pushBoxFast(pos.x - w * 1.12, pos.x + w * 1.12, baseY + 0.28, baseY + 0.40, pos.z - w * 1.12, pos.z + w * 1.12, rr, rg, rb, 4);
          pushBoxFast(pos.x - w * 0.65, pos.x + w * 0.65, baseY + 0.40, baseY + 0.48, pos.z - w * 0.65, pos.z + w * 0.65, rr * 1.08, rg * 1.08, rb * 1.08, 4);
        } else {
          // Castle (weight 2.0) — fortified keep + 4 corner towers + banner spire!
          const w = 0.21;
          pushBoxFast(pos.x - w, pos.x + w, baseY, baseY + 0.38, pos.z - w, pos.z + w, 0.78, 0.80, 0.84, 1);
          const tw = 0.065;
          const off = w - 0.02;
          const corners = [[-off, -off], [off, -off], [-off, off], [off, off]];
          for (const [ox, oz] of corners) {
            pushBoxFast(pos.x + ox - tw, pos.x + ox + tw, baseY, baseY + 0.56, pos.z + oz - tw, pos.z + oz + tw, 0.72, 0.75, 0.80, 1);
            pushBoxFast(pos.x + ox - tw, pos.x + ox + tw, baseY + 0.56, baseY + 0.64, pos.z + oz - tw, pos.z + oz + tw, rr, rg, rb, 4);
          }
          // Glowing faction banner spire
          pushBoxFast(pos.x - 0.03, pos.x + 0.03, baseY + 0.38, baseY + 0.82, pos.z - 0.03, pos.z + 0.03, isBlue ? 0.22 : 1.0, isBlue ? 0.88 : 0.28, isBlue ? 1.0 : 0.32, 2);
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

    // 1. Center Vertical Dashed Universe Divider
    if (!hideHud) {
      const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
      const topY = Math.max(54, Math.round(hdrBottom) + 6);
      ctx.save();
      ctx.strokeStyle = "rgba(226, 232, 240, 0.30)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(cssW * 0.5, topY + (isCompact ? 28 : 34));
      ctx.lineTo(cssW * 0.5, cssH - 12);
      ctx.stroke();
      ctx.restore();
    }

    // 2. World-Space 3D Callouts: Timers on Scaffolding, Island Status Badges & Floating Feedback!
    if (viewProj) {
      // Scenario B Right Island: glowing countdown timer pills over every scaffolding upgrade!
      if (scenario === 1) {
        for (const s of right.settlements) {
          if (s.buildTimer > 0) {
            const wp = cellToWorld("right", s.gx, s.gz);
            const sp = projectToScreen(viewProj, wp.x, tileTopY(right, s.gx, s.gz) + 0.92, wp.z, cssW, cssH);
            if (sp) {
              drawWorldPill(ctx, sp.x, sp.y, `⏳ ${formatTimer(s.buildTimer)}`, "#f472b6", cssW, cssH, isCompact ? 8.5 : 9.8);
            }
          } else if (s.bubble && s.team === 0) {
            const wp = cellToWorld("right", s.gx, s.gz);
            const bob = Math.sin(time * 4.5 + s.gx) * 0.08;
            const sp = projectToScreen(viewProj, wp.x, tileTopY(right, s.gx, s.gz) + 1.05 + bob, wp.z, cssW, cssH);
            if (sp) {
              drawWorldPill(ctx, sp.x, sp.y, isPl ? "● KLIK!" : "● TAP!", "#f472b6", cssW, cssH, isCompact ? 8 : 9);
            }
          }
        }
      }

      // Island Headline Floating World Badges (Front edge of each island)
      const lp = projectToScreen(viewProj, WEST_CENTER, 1.55, 3.85, cssW, cssH);
      const rp = projectToScreen(viewProj, EAST_CENTER, 1.55, 3.85, cssW, cssH);
      if (lp) {
        const lLabel = scenario === 0
          ? (left.mana >= 60
              ? (isPl ? "LEWA · ★ ARMAGEDON GOTOWY [V]!" : "LEFT · ★ ARMAGEDDON READY [V]!")
              : (isPl ? `LEWA · MANA ${Math.floor(left.mana)}/60 · OSADY: ${left.settlements.length} ✓` : `LEFT · MANA ${Math.floor(left.mana)}/60 · TOWNS: ${left.settlements.length} ✓`))
          : (isPl ? `LEWA · ${100 - leftWaitPct}% DECYZJE · PASYWNA MANA ✓` : `LEFT · ${100 - leftWaitPct}% DECISIONS · PASSIVE ✓`);
        drawWorldPill(ctx, lp.x, lp.y, lLabel, "#34d399", cssW, cssH, isCompact ? 8.5 : 10);
      }
      if (rp) {
        const rLabel = scenario === 0
          ? (isPl ? `PRAWA · ZNISZCZONA: ${rightRuined}% · DECYZJE: 0 ✗` : `RIGHT · RUINED: ${rightRuined}% · DECISIONS: 0 ✗`)
          : (isPl ? `PRAWA · ${rightWaitPct}% KLIKANIE I CZEKANIE ✗` : `RIGHT · ${rightWaitPct}% CHORES & WAITING ✗`);
        drawWorldPill(ctx, rp.x, rp.y, rLabel, "#fb7185", cssW, cssH, isCompact ? 8.5 : 10);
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

    // 3. Top Side-by-Side Comparison HUD (hidden when ?hud=0)
    if (!hideHud) {
      const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
      const py = Math.max(54, Math.round(hdrBottom) + 6);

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
        // Center Scenario Header Pill
        const centerTitle = scenario === 0
          ? (isPl ? "SCENARIUSZ A [T] · DRABINA MANY vs MOCE BEZ LIMITU" : "SCENARIO A [T] · MANA LADDER vs INFINITE POWERS")
          : (isPl ? "SCENARIUSZ B [T] · PASYWNY DOPŁYW vs BĄBELKI I TIMERY" : "SCENARIO B [T] · PASSIVE TRICKLE vs CHORE TIMERS");
        ctx.save();
        ctx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        const ctw = Math.min(cssW - 40, ctx.measureText(centerTitle).width + 20);
        ctx.fillStyle = "rgba(10, 14, 28, 0.90)";
        ctx.strokeStyle = scenario === 0 ? "rgba(56, 189, 248, 0.85)" : "rgba(244, 114, 182, 0.85)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect((cssW - ctw) * 0.5, py, ctw, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = scenario === 0 ? "#7dd3fc" : "#f9a8d4";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(centerTitle, cssW * 0.5, py + 12.5);
        ctx.restore();

        const panelY = py + 30;
        const pad = 14;
        const panelW = Math.min(342, Math.floor((cssW - 44) * 0.46));
        const panelH = 122;

        // --- LEFT PANEL (DESIGNED LOOP) ---
        const lx = pad;
        ctx.save();
        ctx.fillStyle = "rgba(10, 15, 28, 0.90)";
        ctx.strokeStyle = "rgba(52, 211, 153, 0.85)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(lx, panelY, panelW, panelH, 9);
        ctx.fill();
        ctx.stroke();

        ctx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = "#34d399";
        ctx.fillText(
          scenario === 0
            ? (isPl ? "LEWA: PROJEKT · MANA Z OSAD ✓" : "LEFT: DESIGNED · SETTLED MANA ✓")
            : (isPl ? "LEWA: PROJEKT · PASYWNY DOPŁYW ✓" : "LEFT: DESIGNED · PASSIVE TRICKLE ✓"),
          lx + 11, panelY + 18, panelW - 22
        );

        const lbw = panelW - 22;
        if (scenario === 0) {
          const rate = (MANA_PER_WEIGHT * settledWeightAll(left, 0)).toFixed(2);
          ctx.fillStyle = "rgba(30, 41, 59, 0.92)";
          ctx.beginPath(); ctx.roundRect(lx + 11, panelY + 27, lbw, 16, 4); ctx.fill();
          ctx.fillStyle = left.mana >= 60 ? "#facc15" : "#0ea5e9";
          ctx.beginPath(); ctx.roundRect(lx + 11, panelY + 27, Math.max(8, lbw * clamp(left.mana / 60, 0, 1)), 16, 4); ctx.fill();
          ctx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = left.mana >= 56 ? "#090d16" : "#f8fafc";
          ctx.fillText(
            isPl ? `MANA: ${Math.floor(left.mana)}/60 (+${rate}/s z domów · 0 wędrowcy)` : `MANA: ${Math.floor(left.mana)}/60 (+${rate}/s settled · 0 wander)`,
            lx + 16, panelY + 38.5, lbw - 10
          );

          // 7-Rung Price Ladder strip
          let rxPos = lx + 11;
          const rungW = Math.floor((lbw - 12) / LADDER.length);
          for (const r of LADDER) {
            const canAfford = left.mana >= r.cost;
            const isSel = PLAYER_POWERS[selectedPower]?.id === r.id || (selectedPower === 3 && left.mana >= 60 && r.id === "armageddon");
            ctx.fillStyle = isSel
              ? "rgba(56, 189, 248, 0.35)"
              : (canAfford ? "rgba(52, 211, 153, 0.22)" : "rgba(30, 41, 59, 0.80)");
            ctx.strokeStyle = isSel ? "#38bdf8" : (canAfford ? "#34d399" : "rgba(100,116,139,0.45)");
            ctx.lineWidth = isSel ? 1.5 : 1;
            ctx.beginPath(); ctx.roundRect(rxPos, panelY + 50, rungW - 2, 22, 4); ctx.fill(); ctx.stroke();
            ctx.font = "800 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.fillStyle = canAfford ? "#ecfdf5" : "#64748b";
            ctx.textAlign = "center";
            ctx.fillText(`${r.short}:${r.cost}`, rxPos + (rungW - 2) * 0.5, panelY + 64);
            rxPos += rungW + 2;
          }
          ctx.textAlign = "left";
          ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#a7f3d0";
          ctx.fillText(
            isPl ? `Osady: ${left.settlements.length} · Zniszczone: ${leftRuined}% · Decyzje: ${left.decisions}` : `Settlements: ${left.settlements.length} · Ruined: ${leftRuined}% · Decisions: ${left.decisions}`,
            lx + 11, panelY + 91, lbw
          );
          ctx.fillStyle = "#94a3b8";
          ctx.fillText(
            isPl ? "1-4 Moc · Klik Lustrzana Ręka · V Fala / Armagedon" : "1-4 Power · Click Mirror Hand · V Wave / Armageddon",
            lx + 11, panelY + 109, lbw
          );
        } else {
          // Scenario B Left: Live Decisions vs Waiting Bar + Mini Pie Chart!
          const decPct = 100 - leftWaitPct;
          drawMiniPie(ctx, lx + 30, panelY + 54, 19, decPct / 100, "#34d399", "#475569");
          const bx = lx + 58;
          const bbw = panelW - 70;
          ctx.fillStyle = "rgba(30, 41, 59, 0.92)";
          ctx.beginPath(); ctx.roundRect(bx, panelY + 34, bbw, 16, 4); ctx.fill();
          ctx.fillStyle = "#34d399";
          ctx.beginPath(); ctx.roundRect(bx, panelY + 34, Math.max(8, bbw * (decPct / 100)), 16, 4); ctx.fill();
          ctx.font = "800 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#062c1e";
          ctx.fillText(isPl ? `${decPct}% DECYZJE · ${leftWaitPct}% CZEKANIE` : `${decPct}% DECISIONS · ${leftWaitPct}% WAITING`, bx + 6, panelY + 45.5, bbw - 10);

          const rate = (MANA_PER_WEIGHT * settledWeightAll(left, 0)).toFixed(2);
          ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#a7f3d0";
          ctx.fillText(isPl ? `Pasywnie: +${rate}/s · Budowa: 2–4s` : `Passive: +${rate}/s · Builds: 2–4s`, bx, panelY + 69, bbw);
          ctx.fillStyle = "#cbd5e1";
          ctx.fillText(
            isPl ? `Mana: ${Math.floor(left.mana)} · Decyzje: ${left.decisions} · 0 bąbelków` : `Mana: ${Math.floor(left.mana)} · Decisions: ${left.decisions} · 0 chore taps`,
            lx + 11, panelY + 95, lbw
          );
          ctx.fillStyle = "#94a3b8";
          ctx.fillText(
            isPl ? "100% uwagi na terenie, osadach i strategii" : "Focus stays on terraforming, plateaus & strategy",
            lx + 11, panelY + 111, lbw
          );
        }
        ctx.restore();

        // --- RIGHT PANEL (BROKEN LOOP) ---
        const rx = cssW - panelW - pad;
        ctx.save();
        ctx.fillStyle = "rgba(20, 11, 22, 0.90)";
        ctx.strokeStyle = scenario === 0 ? "rgba(248, 113, 113, 0.88)" : "rgba(244, 114, 182, 0.88)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(rx, panelY, panelW, panelH, 9);
        ctx.fill();
        ctx.stroke();

        ctx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = scenario === 0 ? "#f87171" : "#f472b6";
        ctx.fillText(
          scenario === 0
            ? (isPl ? "PRAWA: BŁĄD · MOCE BEZ LIMITU (∞) ✗" : "RIGHT: BROKEN · INFINITE POWERS (∞) ✗")
            : (isPl ? "PRAWA: BŁĄD · BĄBELKI + ROSNĄCE TIMERY ✗" : "RIGHT: BROKEN · CHORE BUBBLES + TIMERS ✗"),
          rx + 11, panelY + 18, panelW - 22
        );

        const rbw = panelW - 22;
        if (scenario === 0) {
          ctx.fillStyle = "rgba(38, 22, 34, 0.92)";
          ctx.beginPath(); ctx.roundRect(rx + 11, panelY + 27, rbw, 16, 4); ctx.fill();
          ctx.fillStyle = "#ef4444";
          ctx.beginPath(); ctx.roundRect(rx + 11, panelY + 27, Math.max(8, rbw * clamp(rightRuined / 100, 0, 1)), 16, 4); ctx.fill();
          ctx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#fff1f2";
          ctx.fillText(
            isPl ? `ZNISZCZENIE WYSPY: ${rightRuined}% · KOSZT MOCY: 0 (∞)` : `ISLAND RUINED: ${rightRuined}% · POWER COST: 0 (∞)`,
            rx + 16, panelY + 38.5, rbw - 10
          );

          // All-zero broken ladder strip
          let bxPos = rx + 11;
          const rungW = Math.floor((rbw - 12) / LADDER.length);
          for (const r of LADDER) {
            ctx.fillStyle = "rgba(239, 68, 68, 0.24)";
            ctx.strokeStyle = "rgba(248, 113, 113, 0.65)";
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.roundRect(bxPos, panelY + 50, rungW - 2, 22, 4); ctx.fill(); ctx.stroke();
            ctx.font = "800 8.5px ui-monospace, SFMono-Regular, Menlo, monospace";
            ctx.fillStyle = "#fecaca";
            ctx.textAlign = "center";
            ctx.fillText(`${r.short}:0`, bxPos + (rungW - 2) * 0.5, panelY + 64);
            bxPos += rungW + 2;
          }
          ctx.textAlign = "left";
          ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#fca5a5";
          ctx.fillText(
            isPl ? `Osady: ${right.settlements.length} · Rzuty: ${right.casts} · Decyzje: 0 (wszystko za darmo)` : `Towns: ${right.settlements.length} · Casts: ${right.casts} · Decisions: 0 (always free)`,
            rx + 11, panelY + 91, rbw
          );
          ctx.fillStyle = "#fda4af";
          ctx.fillText(
            isPl ? "Wulkany co 1.2s zamieniają wyspę w krater w 7s!" : "Volcano spam every 1.2s turns island to crater in 7s!",
            rx + 11, panelY + 109, rbw
          );
        } else {
          // Scenario B Right: Live Chore/Wait Bar + Mini Pie Chart!
          const decPct = 100 - rightWaitPct;
          drawMiniPie(ctx, rx + 30, panelY + 54, 19, decPct / 100, "#34d399", "#ec4899");
          const bx = rx + 58;
          const bbw = panelW - 70;
          ctx.fillStyle = "rgba(38, 22, 34, 0.92)";
          ctx.beginPath(); ctx.roundRect(bx, panelY + 34, bbw, 16, 4); ctx.fill();
          ctx.fillStyle = "#34d399";
          ctx.beginPath(); ctx.roundRect(bx, panelY + 34, Math.max(4, bbw * (decPct / 100)), 16, 4); ctx.fill();
          ctx.fillStyle = "#ec4899";
          ctx.beginPath(); ctx.roundRect(bx + bbw * (decPct / 100), panelY + 34, bbw * (rightWaitPct / 100), 16, 4); ctx.fill();
          ctx.font = "800 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#ffffff";
          ctx.fillText(
            isPl ? `${decPct}% DECYZJE · ${rightWaitPct}% BĄBELKI I CZEKANIE` : `${decPct}% DECISIONS · ${rightWaitPct}% CHORES & WAIT`,
            bx + 6, panelY + 45.5, bbw - 10
          );

          const activeTimers = right.settlements.filter((s) => s.buildTimer > 0);
          const maxT = activeTimers.reduce((m, s) => Math.max(m, s.buildTimer), 0);
          ctx.font = "600 10px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#fbcfe8";
          ctx.fillText(
            isPl
              ? `Pasywnie: 0/s · Najdłuższy timer: ${maxT > 0 ? formatTimer(maxT) : "4s→6m"}`
              : `Passive: 0/s · Longest timer: ${maxT > 0 ? formatTimer(maxT) : "4s→6m"}`,
            bx, panelY + 69, bbw
          );
          ctx.fillStyle = "#f9a8d4";
          ctx.fillText(
            isPl ? `Kliknięte bąbelki: ${right.choreTaps} · Mana: ${Math.floor(right.mana)} · Kliknij różowe!` : `Chore Taps: ${right.choreTaps} · Mana: ${Math.floor(right.mana)} · Click pink orbs!`,
            rx + 11, panelY + 95, rbw
          );
          ctx.fillStyle = "#fda4af";
          ctx.fillText(
            isPl ? "Timery rosną: 4s → 18s → 1m 20s → 6m" : "Timers grow: 4s → 18s → 1m 20s → 6m",
            rx + 11, panelY + 111, rbw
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
        ? (pl ? "Moc: 4 ★ Armagedon" : "Power: 4 ★ Armageddon")
        : (pl ? `Moc: ${pObj.pl}` : `Power: ${pObj.en}`);
      return [
        {
          id: "toggle-scenario",
          label: scenario === 0
            ? (pl ? "Mana vs ∞ [T]" : "Mana vs Infinite [T]")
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

      // Build articulated wandering followers & knights on both islands
      const meshes = [];
      for (const isl of [left, right]) {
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
          // 1. Live Primary Hand + Synchronized Mirrored Ghost Hand!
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
          const ringRad = 0.42 + cursor.pulse * 0.28;

          // Helper: crossed vertical light pillar (avoids zero-width degeneracy when dx=dz=0 in fx.beam)
          const verticalBeam = (x, y0, y1, z, width, col, kind = 0) => {
            fx.beam(x, y0, z, x + 0.001, y1, z, width, col, kind);
            fx.beam(x, y0, z, x, y1, z + 0.001, width, col, kind);
          };

          // Primary Hand: solid luminous cyan-gold cursor ring + vertical beam + hand orb
          fx.ringXZ(pPos.x, pY + 0.06, pPos.z, ringRad, [0.22, 0.96, 0.84, 0.92]);
          verticalBeam(pPos.x, pY + 0.08, pY + 2.15 + hoverBob, pPos.z, 0.16, [0.22, 0.96, 0.84, 0.55], 0);
          fx.billboard(pPos.x, pY + 2.25 + hoverBob, pPos.z, 0.30, basis.right, basis.up, [0.36, 1.0, 0.88, 0.95], 2);

          // Mirrored Ghost Hand: synchronized holographic ghost ring + dashed pillar + orb
          const ghostCol = cursor.choreHijack > 0
            ? [1.0, 0.38, 0.78, 0.92]
            : (scenario === 0 ? [1.0, 0.46, 0.36, 0.86] : [0.96, 0.56, 0.92, 0.86]);
          fx.ringXZ(mPos.x, mY + 0.06, mPos.z, ringRad * 1.05, ghostCol);
          verticalBeam(mPos.x, mY + 0.08, mY + 2.15 + hoverBob, mPos.z, 0.14, ghostCol, 4);
          fx.billboard(mPos.x, mY + 2.25 + hoverBob, mPos.z, 0.26, basis.right, basis.up, ghostCol, 2);

          // High-altitude Sync Tether Arc linking both hands during every mirrored gesture!
          if (syncArc.timer > 0) {
            const a = clamp(syncArc.timer / syncArc.maxTimer, 0, 1);
            const spL = cellToWorld("left", syncArc.gx, syncArc.gz);
            const spR = cellToWorld("right", syncArc.gx, syncArc.gz);
            const ly = tileTopY(left, syncArc.gx, syncArc.gz) + 2.25;
            const ry = tileTopY(right, syncArc.gx, syncArc.gz) + 2.25;
            fx.beam(spL.x, ly, spL.z, spR.x, ry, spR.z, 0.14, [syncArc.col[0], syncArc.col[1], syncArc.col[2], a * 0.88], 4);
          }

          // 2. Knight aura rings
          for (const isl of [left, right]) {
            for (const f of isl.followers) {
              if (!f.knight) continue;
              const y = worldTopY(isl, f.x, f.z) + 0.06;
              const col = f.team === 0 ? [1.0, 0.88, 0.28, 0.82] : [1.0, 0.28, 0.22, 0.82];
              fx.ringXZ(f.x, y, f.z, 0.34, col);
            }
          }

          // 3. Scenario B Right Island: Floating Pink Currency Chore Bubbles!
          if (scenario === 1) {
            for (const s of right.settlements) {
              if (!s.bubble || s.team !== 0) continue;
              const wp = cellToWorld("right", s.gx, s.gz);
              const by = tileTopY(right, s.gx, s.gz) + 0.88 + Math.sin(time * 4.5 + s.gx * 1.3 + s.gz) * 0.09;
              fx.billboard(wp.x, by, wp.z, 0.28, basis.right, basis.up, [1.0, 0.36, 0.82, 0.94], 2);
              fx.ringXZ(wp.x, tileTopY(right, s.gx, s.gz) + 0.07, wp.z, 0.36, [1.0, 0.36, 0.82, 0.70]);
            }
          }

          // 4. Shimmering Flood Water Planes (fx.quadXZ)
          for (const isl of [left, right]) {
            if (isl.floodTimer <= 0) continue;
            const cx = isl.side === "left" ? WEST_CENTER : EAST_CENTER;
            const a = clamp(isl.floodTimer / 0.8, 0, 1) * 0.62;
            fx.quadXZ(cx - HALF_SPAN, cx + HALF_SPAN, isl.floodY, -HALF_SPAN, HALF_SPAN, [0.16, 0.82, 1.0, a]);
          }

          // 5. Transient Miracle FX (rings, volcano lava pillars, sparks)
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

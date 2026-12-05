// Playable Entry #51: God-Game Sabotage Console — Break Any of the 4 Pillars Live!
// A playable 2-minute 3D terraced island god-game paired with a live 4-Switch Designer's Sabotage Board:
// [1] Flatness = Economy, [2] Mana from Settled, [3] Indirect Will, [4] Clean Trickle (No Chores), [T] Sabotage ALL!
import { clamp, lerp, screenRayToPlaneY } from "../../gl-utils.js";
import { createStudioRenderer, pushBox, projectToScreen, drawWorldPill, drawBanner, drawMobilePill } from "../../studio-gl.js?v=27";
import { getUtilityMeshes } from "../../utility-mesh.js";
import { getWfcMeshes } from "../../wfc-mesh.js";

const GRID = 20;
const TILE = 0.88;
const HALF = (GRID * TILE) * 0.5;
const STEP_Y = 0.34;
const BASE_Y = 0.26;
const MIN_H = -1;
const MAX_H = 7;

// Tuned for the demo [H]
const MANA_RATE_PER_WEIGHT = 0.12; // [H] 0.12 * sum(settlement weights) / s
const MANA_MAX = 65;               // [H]
const COST_SCULPT = 1;             // [H]
const COST_QUAKE = 6;              // [H]
const COST_VOLCANO = 18;           // [H]
const COST_ARMAGEDDON = 50;        // [H]
const TIER_WEIGHT = [0, 0.7, 2.2, 5.0];   // [H] Hut / House / Castle mana weights
const TIER_POP_CAP = [0, 2, 4, 7];        // [H] Hut / House / Castle pop support
const CLEAN_BUILD_SEC = [0, 4.0, 7.5, 11.5]; // [H] crisp 4-12 s builds when Pillar 4 ON
const CHORE_TIMERS_SEC = [15, 60, 240];   // [H] 15s -> 1m -> 4m escalating timers when Pillar 4 OFF
const CHORE_BUBBLE_INTERVAL = 3.4;        // [H] seconds before a house stalls behind a pink tap bubble
const VOLCANO_SPAM_INTERVAL = 1.5;        // [H] seconds between chaos volcanoes when Pillar 2 OFF
const MAX_FOLLOWERS_PER_TEAM = 14;        // [H]
const MAX_SETTLEMENTS_PER_TEAM = 11;      // [H]

const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];

function inBounds(c, r) {
  return c >= 0 && c < GRID && r >= 0 && r < GRID;
}
function isInner(c, r) {
  return c > 0 && c < GRID - 1 && r > 0 && r < GRID - 1;
}
function idxOf(c, r) {
  return r * GRID + c;
}
function tileCenterX(c) {
  return (c + 0.5) * TILE - HALF;
}
function tileCenterZ(r) {
  return (r + 0.5) * TILE - HALF;
}
function worldToTile(p) {
  if (!p) return null;
  const c = Math.floor((p[0] + HALF) / TILE);
  const r = Math.floor((p[2] + HALF) / TILE);
  if (!inBounds(c, r)) return null;
  return { c, r };
}

function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}:${String(rem).padStart(2, "0")}` : `${s}s`;
}

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  const studio = createStudioRenderer(gl, {
    skyTop: [0.05, 0.19, 0.39],
    skyMid: [0.16, 0.44, 0.66],
    skyBot: [0.48, 0.72, 0.80],
    lightDir: [0.46, 0.84, 0.34],
    lightPos: [9.5, 21.5, 8.2],
    ambLow: [0.15, 0.21, 0.29],
    ambHigh: [0.50, 0.56, 0.62],
    orthoHalf: 14.2,
    maxWorldVerts: 48000,
    maxFxVerts: 22000,
  });

  const um = getUtilityMeshes();
  const wm = getWfcMeshes();
  const camperGpu = studio.uploadMesh(um.camper);
  const treeGpu = studio.uploadMesh(wm.tree);

  // Recolor only cottage roof & wall plaster so golden glowing windows & dark timber stay crisp
  function makeTeamCottageMesh(baseMesh, roofRgb, wallMul) {
    const verts = new Float32Array(baseMesh.verts);
    for (let i = 0; i < baseMesh.vertCount; i++) {
      const o = i * 11;
      const r = verts[o + 6], g = verts[o + 7], b = verts[o + 8], rough = verts[o + 9];
      if (rough > 0.45 && rough < 0.58 && r > 0.70 && g < 0.45) {
        verts[o + 6] = roofRgb[0];
        verts[o + 7] = roofRgb[1];
        verts[o + 8] = roofRgb[2];
      } else if (rough > 0.60 && r > 0.80 && g > 0.78) {
        verts[o + 6] = clamp(r * wallMul[0], 0, 1);
        verts[o + 7] = clamp(g * wallMul[1], 0, 1);
        verts[o + 8] = clamp(b * wallMul[2], 0, 1);
      }
    }
    return { verts, indices: baseMesh.indices, vertCount: baseMesh.vertCount, triCount: baseMesh.triCount };
  }
  const blueCottageGpu = studio.uploadMesh(makeTeamCottageMesh(wm.cottage, [0.14, 0.48, 0.96], [1.0, 1.0, 1.02]));
  const redCottageGpu = studio.uploadMesh(makeTeamCottageMesh(wm.cottage, [0.90, 0.18, 0.22], [0.96, 0.91, 0.86]));

  const defaultCam = { yaw: 0.24, pitch: 0.62, dist: 23.0, targetX: -3.1, targetY: 0.55, targetZ: 0.45, fovDeg: 40 };

  // Terrain & exploration grids
  const heights = new Int8Array(GRID * GRID);
  const scorch = new Uint8Array(GRID * GRID); // 0=clean, 1=ash/crater, 2=active lava vent
  const visitsBlue = new Uint16Array(GRID * GRID);
  const visitsRed = new Uint16Array(GRID * GRID);

  // 4 Design Pillars (all ON by default)
  const pillars = {
    flatness: true,
    mana: true,
    indirect: true,
    cleanTrickle: true,
  };

  // Simulation state
  let time = 0;
  let userInteracted = false;
  let autoPlay = true;
  let worldDirty = true;
  let nextSettlementId = 1;
  let nextFollowerId = 1;

  let blueMana = 14.0;
  let redMana = 10.0;
  let casts = 0;
  let choreBuildStage = 0; // escalates 0 -> 1 -> 2 (15s -> 1m -> 4m) when Pillar 4 OFF
  let volcanoSpamTimer = 0.8;
  let emberTimer = 0.08;
  let rivalAiTimer = 3.2;
  let spawnTimer = 2.0;
  let armageddonTimer = 0;
  let shakeTimer = 0;
  let shakeMag = 0;

  let beacon = null; // { c, r, ttl }
  let beaconMode = false;
  let selectedUnitId = null;

  const settlements = [];
  const followers = [];
  const trees = [];
  const particles = [];
  const shockwaves = [];
  const bubbleScreenHits = []; // populated in drawOverlay for click detection
  const hudHitRects = [];      // clickable HUD chips & pillar bars in top-right panel

  // Pointer & camera cache for 4-step height-aware picking
  let lastCam = { ...defaultCam };
  let lastCssW = 1280;
  let lastCssH = 720;
  let lastBasis = null;
  let lastViewProj = null;
  let hoverTile = null;
  let dragMode = null; // "raise" | "lower" | null
  let dragLastKey = "";

  // Auto-Demo choreography state
  let autoStepTimer = 0.6;
  let autoStage = 0;
  let autoCursor = { x: -3.5, y: 1.5, z: 0.0, active: false, color: [1.0, 0.82, 0.25, 0.9] };
  let autoDemoCycleT = 0;
  let autoSabotageActive = null; // null or pillar key temporarily showcased
  let autoSabotageRestoreT = 0;
  let autoCycleIdx = 0;
  let autoPlateauQueue = [];

  // Banner
  let bannerText = "";
  let bannerColor = "#4ade80";
  let bannerTimer = 0;
  let lastLang = "en";
  function setBanner(en, pl, color = "#4ade80", dur = 2.4) {
    bannerText = lastLang === "pl" ? pl : en;
    bannerColor = color;
    bannerTimer = dur;
  }

  function tileTopY(c, r) {
    if (!inBounds(c, r)) return 0.0;
    const h = heights[idxOf(c, r)];
    return h < 0 ? 0.0 : BASE_Y + h * STEP_Y;
  }

  // Exact 4-step height-aware ray picking using screenRayToPlaneY
  function pickTileHeightAware(worldY0) {
    if (!worldY0) return { tile: null, hit: null, ndcX: 0, ndcY: 0 };
    if (!lastBasis || !lastViewProj) {
      return { tile: worldToTile(worldY0), hit: worldY0, ndcX: 0, ndcY: 0 };
    }
    const vp = lastViewProj;
    const wx = worldY0[0], wz = worldY0[2];
    const cx = vp[0] * wx + vp[8] * wz + vp[12];
    const cy = vp[1] * wx + vp[9] * wz + vp[13];
    const cw = vp[3] * wx + vp[11] * wz + vp[15];
    if (cw <= 1e-4) return { tile: worldToTile(worldY0), hit: worldY0, ndcX: 0, ndcY: 0 };
    const ndcX = cx / cw;
    const ndcY = cy / cw;
    const fovRad = (lastCam.fovDeg * Math.PI) / 180;
    const aspect = lastCssW / Math.max(1, lastCssH);

    let planeY = 1.1;
    let hit = worldY0;
    let picked = null;
    for (let iter = 0; iter < 4; iter++) {
      const p = screenRayToPlaneY(ndcX, ndcY, lastBasis, fovRad, aspect, planeY);
      if (!p) break;
      hit = p;
      const t = worldToTile(p);
      if (t) {
        picked = t;
        planeY = tileTopY(t.c, t.r);
      } else {
        picked = null;
        planeY = 0.0;
      }
    }
    // Check if tile is inside playable island (or coastal water inside 20x20 grid)
    return { tile: picked, hit, ndcX, ndcY };
  }

  // Enforce terraced terrain smoothness (|neighbor - center| <= 1) while keeping outer water border -1
  function enforceTerraces(seedC, seedR) {
    const q = [[seedC, seedR]];
    let head = 0;
    while (head < q.length && head < 600) {
      const [c, r] = q[head++];
      const h = heights[idxOf(c, r)];
      for (const [dc, dr] of DIRS4) {
        const nc = c + dc, nr = r + dr;
        if (!isInner(nc, nr)) continue;
        const ni = idxOf(nc, nr);
        const nh = heights[ni];
        if (nh < h - 1) {
          heights[ni] = h - 1;
          q.push([nc, nr]);
        } else if (nh > h + 1) {
          heights[ni] = h + 1;
          q.push([nc, nr]);
        }
      }
    }
    // Clamp outer border to ocean (-1) and adjacent ring to <= 1 so cliffs meet ocean naturally
    for (let i = 0; i < GRID; i++) {
      heights[idxOf(i, 0)] = -1;
      heights[idxOf(i, GRID - 1)] = -1;
      heights[idxOf(0, i)] = -1;
      heights[idxOf(GRID - 1, i)] = -1;
    }
  }

  function flatFraction(c, r, radius) {
    if (!inBounds(c, r)) return 0;
    const h0 = heights[idxOf(c, r)];
    if (h0 < 0) return 0;
    let total = 0, same = 0;
    for (let dr = -radius; dr <= radius; dr++) {
      for (let dc = -radius; dc <= radius; dc++) {
        total++;
        const nc = c + dc, nr = r + dr;
        if (inBounds(nc, nr)) {
          const ni = idxOf(nc, nr);
          if (heights[ni] === h0 && scorch[ni] === 0) same++;
        }
      }
    }
    return same / total;
  }

  function desiredTierAt(c, r) {
    if (!pillars.flatness) return 1;
    if (flatFraction(c, r, 2) >= 0.84) return 3; // 5x5 plateau -> Castle
    if (flatFraction(c, r, 1) >= 0.78) return 2; // 3x3 terrace -> House
    return 1; // rough ground -> Hut
  }

  function settlementAt(c, r, minDist = 0) {
    for (const s of settlements) {
      if (Math.max(Math.abs(s.c - c), Math.abs(s.r - r)) <= minDist) return s;
    }
    return null;
  }

  function triggerShake(mag = 0.25, dur = 0.42) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTimer = Math.max(shakeTimer, dur);
  }

  function spawnParticles(wx, wy, wz, count, color, speed = 3.2, spreadY = 3.5) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      particles.push({
        x: wx + (Math.random() - 0.5) * 0.4,
        y: wy + Math.random() * 0.3,
        z: wz + (Math.random() - 0.5) * 0.4,
        vx: Math.cos(a) * sp,
        vy: 1.2 + Math.random() * spreadY,
        vz: Math.sin(a) * sp,
        col: color,
        rad: 0.12 + Math.random() * 0.14,
        life: 0.55 + Math.random() * 0.55,
        maxLife: 1.1,
      });
    }
    if (particles.length > 180) particles.splice(0, particles.length - 180);
  }

  function addShockwave(wx, wy, wz, maxRad, color, dur = 0.75) {
    shockwaves.push({ x: wx, y: wy, z: wz, rad: 0.35, maxRad, col: color, t: 0, dur });
    if (shockwaves.length > 24) shockwaves.shift();
  }

  function addSettlement(team, c, r, instant = false) {
    if (!isInner(c, r) || heights[idxOf(c, r)] < 0 || scorch[idxOf(c, r)] > 0) return null;
    if (settlementAt(c, r, 1)) return null;
    const tier = desiredTierAt(c, r);
    let buildTotal = CLEAN_BUILD_SEC[tier];
    if (!pillars.cleanTrickle && !instant) {
      buildTotal = CHORE_TIMERS_SEC[Math.min(choreBuildStage, CHORE_TIMERS_SEC.length - 1)];
      choreBuildStage = Math.min(2, choreBuildStage + 1);
    }
    const s = {
      id: nextSettlementId++,
      team,
      c,
      r,
      tier: instant ? tier : 1,
      targetTier: tier,
      buildProgress: instant ? 1.0 : 0.05,
      buildTimer: instant ? 0 : buildTotal,
      buildTotal,
      manaWait: Math.random() * 1.4,
      stalledBubble: false,
      bubbleAmount: 2,
      bubblePhase: Math.random() * 6.28,
    };
    settlements.push(s);
    worldDirty = true;
    return s;
  }

  function addFollower(team, c, r) {
    if (!inBounds(c, r)) return null;
    const wx = tileCenterX(c);
    const wz = tileCenterZ(r);
    const f = {
      id: nextFollowerId++,
      team,
      c,
      r,
      fromC: c,
      fromR: r,
      toC: c,
      toR: r,
      moveT: 1.0,
      x: wx,
      y: tileTopY(c, r),
      z: wz,
      yaw: team === 0 ? 1.2 : -1.2,
      walkPhase: Math.random() * 6.28,
      speedNorm: 0,
      settleCd: 2.0 + Math.random() * 3.0,
      rtsTarget: null, // { c, r } used when Pillar 3 is OFF
      hp: 3,
      clashCd: 0,
    };
    followers.push(f);
    return f;
  }

  function reevaluateSettlements({ instantDowngrade = false } = {}) {
    for (let i = settlements.length - 1; i >= 0; i--) {
      const s = settlements[i];
      const hi = heights[idxOf(s.c, s.r)];
      if (hi < 0 || scorch[idxOf(s.c, s.r)] > 0) {
        // Sunk into sea or swallowed by volcano!
        spawnParticles(tileCenterX(s.c), tileTopY(s.c, s.r) + 0.4, tileCenterZ(s.r), 8, [0.95, 0.48, 0.22], 2.5, 2.5);
        settlements.splice(i, 1);
        worldDirty = true;
        continue;
      }
      const want = desiredTierAt(s.c, s.r);
      if (want < s.tier) {
        s.tier = want;
        s.targetTier = want;
        s.buildProgress = 1.0;
        s.buildTimer = 0;
        worldDirty = true;
      } else if (want > s.targetTier) {
        s.targetTier = want;
        const sec = pillars.cleanTrickle
          ? CLEAN_BUILD_SEC[want]
          : CHORE_TIMERS_SEC[Math.min(choreBuildStage++, CHORE_TIMERS_SEC.length - 1)];
        s.buildTotal = sec;
        s.buildTimer = sec;
        s.buildProgress = 0.15;
        worldDirty = true;
      } else if (instantDowngrade && !pillars.flatness && s.tier > 1) {
        s.tier = 1;
        s.targetTier = 1;
        s.buildProgress = 1.0;
        s.buildTimer = 0;
        worldDirty = true;
      }
    }
  }

  function rebuildTrees() {
    trees.length = 0;
    for (let r = 2; r < GRID - 2; r++) {
      for (let c = 2; c < GRID - 2; c++) {
        const i = idxOf(c, r);
        const h = heights[i];
        if (h < 1 || h > 4 || scorch[i] !== 0) continue;
        // Keep central bridge & immediate settlement footprints open
        if (c >= 8 && c <= 11 && r >= 9 && r <= 11) continue;
        if (settlementAt(c, r, 0)) continue;
        // Keep Blue's 3x3 starter plateau open so its Castle rises unobstructed
        if (Math.abs(c - 5) <= 1 && Math.abs(r - 10) <= 1) continue;
        if (Math.abs(c - 14) <= 1 && Math.abs(r - 9) <= 1) continue;

        const hash = ((c * 37 + r * 73 + c * r * 11) & 255);
        // Denser groves on highland pine slopes (h >= 2) and perimeter meadows
        const threshold = h >= 3 ? 132 : (h === 2 ? 175 : 196);
        if (hash < threshold) continue;
        if (settlementAt(c, r, 1) && hash < 224) continue;

        const jx = (((hash * 13) % 19) / 19 - 0.5) * 0.34;
        const jz = (((hash * 29) % 19) / 19 - 0.5) * 0.34;
        const sc = 0.50 + ((hash % 9) * 0.036);
        trees.push({
          c, r,
          ox: jx,
          oz: jz,
          scale: sc,
          yaw: (hash * 0.17) % 6.283,
          highland: h >= 3,
        });
        // Occasional twin pine cluster on clean highland ridge tiles
        if (h >= 2 && hash > 230 && !settlementAt(c, r, 1) && trees.length < 44) {
          trees.push({
            c, r,
            ox: -jx * 0.85 + 0.14,
            oz: -jz * 0.85 - 0.12,
            scale: sc * 0.74,
            yaw: ((hash + 41) * 0.23) % 6.283,
            highland: h >= 3,
          });
        }
      }
    }
  }

  function sculptTile(c, r, dir, { team = 0, free = false, silent = false } = {}) {
    if (!isInner(c, r)) return false;
    const cost = (free || !pillars.mana) ? 0 : COST_SCULPT;
    if (team === 0 && blueMana < cost) {
      if (!silent && userInteracted) audio?.inputIgnored?.();
      if (!silent) setBanner("NOT ENOUGH MANA — GROW SETTLED HOUSES!", "ZA MAŁO MANY — ROZBUDUJ OSADY!", "#f87171", 1.7);
      return false;
    }
    const i = idxOf(c, r);
    const oldH = heights[i];
    const nextH = clamp(oldH + dir, MIN_H, MAX_H);
    if (nextH === oldH) return false;

    if (team === 0 && pillars.mana && !free) blueMana = Math.max(0, blueMana - cost);
    if (team === 1 && pillars.mana && !free) redMana = Math.max(0, redMana - cost);

    heights[i] = nextH;
    // Sculpting clears mild ash if raised/lowered by hand
    if (scorch[i] === 1 && Math.random() < 0.4) scorch[i] = 0;
    enforceTerraces(c, r);
    worldDirty = true;
    reevaluateSettlements();
    rebuildTrees();

    const wx = tileCenterX(c), wz = tileCenterZ(r), wy = tileTopY(c, r);
    const crossedWater = (oldH < 0 && nextH >= 0) || (oldH >= 0 && nextH < 0);
    spawnParticles(wx, wy + 0.15, wz, 5, crossedWater ? [0.45, 0.85, 1.0] : (dir > 0 ? [0.58, 0.86, 0.44] : [0.78, 0.68, 0.48]), 1.9, 1.8);
    if (!silent && userInteracted) {
      if (crossedWater) audio?.waterRipple?.();
      else audio?.wallClick?.(dir > 0);
    }
    return true;
  }

  function findBestTarget(targetTeam) {
    let best = null, bestScore = -1;
    for (const s of settlements) {
      if (s.team === targetTeam && s.tier > bestScore) {
        bestScore = s.tier;
        best = { c: s.c, r: s.r };
      }
    }
    return best || (targetTeam === 1 ? { c: 14, r: 9 } : { c: 5, r: 10 });
  }

  function castEarthquake(tc, tr, { team = 0, free = false, silent = false } = {}) {
    const cost = (free || !pillars.mana) ? 0 : COST_QUAKE;
    if (team === 0 && blueMana < cost) {
      if (!silent && userInteracted) audio?.inputIgnored?.();
      if (!silent) setBanner(`NEED ${COST_QUAKE} MANA FOR EARTHQUAKE!`, `POTRZEBA ${COST_QUAKE} MANY NA TRZĘSIENIE!`, "#f87171", 1.8);
      return false;
    }
    if (team === 0 && pillars.mana && !free) blueMana = Math.max(0, blueMana - cost);
    if (team === 1 && pillars.mana && !free) redMana = Math.max(0, redMana - cost);
    casts++;

    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nc = tc + dc, nr = tr + dr;
        if (!isInner(nc, nr)) continue;
        const ni = idxOf(nc, nr);
        if (heights[ni] < 0) continue;
        const delta = ((dc * 3 + dr * 5 + casts) & 1) ? 1 : -1;
        heights[ni] = clamp(heights[ni] + delta, 0, MAX_H);
        if (Math.abs(dc) <= 1 && Math.abs(dr) <= 1 && Math.random() < 0.35) scorch[ni] = Math.max(scorch[ni], 1);
      }
    }
    enforceTerraces(tc, tr);
    worldDirty = true;
    reevaluateSettlements();
    rebuildTrees();

    const wx = tileCenterX(tc), wz = tileCenterZ(tr), wy = tileTopY(tc, tr);
    triggerShake(0.32, 0.45);
    addShockwave(wx, wy + 0.14, wz, 3.2, [0.98, 0.72, 0.24, 0.92], 0.7);
    spawnParticles(wx, wy + 0.3, wz, 18, [0.85, 0.66, 0.42], 3.8, 3.5);
    if (!silent && userInteracted) audio?.golemShatter?.(true);
    if (!silent) {
      setBanner("EARTHQUAKE! PLATEAUS SHATTERED — CASTLES LOSE FLATNESS!", "TRZĘSIENIE! PŁASKOWYŻE ZNISZCZONE — ZAMKI TRACĄ PŁASKOŚĆ!", "#fbbf24", 2.2);
    }
    return true;
  }

  function castVolcano(tc, tr, { team = 0, free = false, silent = false, chaos = false } = {}) {
    const cost = (free || !pillars.mana) ? 0 : COST_VOLCANO;
    if (team === 0 && blueMana < cost) {
      if (!silent && userInteracted) audio?.inputIgnored?.();
      if (!silent) setBanner(`NEED ${COST_VOLCANO} MANA FOR VOLCANO!`, `POTRZEBA ${COST_VOLCANO} MANY NA WULKAN!`, "#f87171", 1.8);
      return false;
    }
    if (team === 0 && pillars.mana && !free) blueMana = Math.max(0, blueMana - cost);
    if (team === 1 && pillars.mana && !free) redMana = Math.max(0, redMana - cost);
    casts++;

    const ci = idxOf(tc, tr);
    heights[ci] = clamp(Math.max(heights[ci], 1) + 3, 2, MAX_H);
    scorch[ci] = 2;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nc = tc + dc, nr = tr + dr;
        if (!isInner(nc, nr)) continue;
        const ni = idxOf(nc, nr);
        if (dc === 0 && dr === 0) continue;
        heights[ni] = clamp(Math.max(heights[ni], 0) + 1, 1, MAX_H);
        scorch[ni] = Math.max(scorch[ni], 1);
      }
    }
    enforceTerraces(tc, tr);
    worldDirty = true;
    reevaluateSettlements();
    rebuildTrees();

    const wx = tileCenterX(tc), wz = tileCenterZ(tr), wy = tileTopY(tc, tr);
    triggerShake(chaos ? 0.24 : 0.44, chaos ? 0.30 : 0.55);
    addShockwave(wx, wy + 0.16, wz, 3.8, [1.0, 0.32, 0.12, 0.95], 0.82);
    spawnParticles(wx, wy + 0.5, wz, chaos ? 14 : 26, [1.0, 0.42, 0.10], 4.5, 5.2);
    if (!silent && userInteracted) audio?.golemShatter?.(true);
    if (!silent && !chaos) {
      setBanner("VOLCANO ERUPTS! BASALT CONE SCORCHES THE RIDGE!", "ERUPCJA WULKANU! STOŻEK BAZALTU PALI GRZBIET!", "#fb7185", 2.3);
    }
    return true;
  }

  function castArmageddon({ team = 0, free = false, silent = false } = {}) {
    const cost = (free || !pillars.mana) ? 0 : COST_ARMAGEDDON;
    if (team === 0 && blueMana < cost) {
      if (!silent && userInteracted) audio?.inputIgnored?.();
      if (!silent) setBanner(`NEED ${COST_ARMAGEDDON} MANA FOR ARMAGEDDON!`, `POTRZEBA ${COST_ARMAGEDDON} MANY NA ARMAGEDON!`, "#f87171", 1.8);
      return false;
    }
    if (team === 0 && pillars.mana && !free) blueMana = Math.max(0, blueMana - cost);
    casts++;
    armageddonTimer = 12.0;

    // Rally extra champions from settled buildings!
    for (const s of settlements) {
      const teamCount = followers.filter((f) => f.team === s.team).length;
      if (teamCount < MAX_FOLLOWERS_PER_TEAM) {
        const f = addFollower(s.team, s.c, s.r);
        if (f) f.hp = 3 + s.tier;
      }
    }
    triggerShake(0.42, 0.60);
    addShockwave(0, 0.75, 0, 6.2, [1.0, 0.78, 0.18, 0.95], 1.1);
    if (!silent && userInteracted) audio?.alertBuzzer?.();
    if (!silent) {
      setBanner("ARMAGEDDON! ALL CHAMPIONS RALLY TO THE CENTRAL BRIDGE!", "ARMAGEDON! WSZYSCY WOJOWNICY RUSZAJĄ NA MOST!", "#facc15", 2.8);
    }
    return true;
  }

  function placeBeacon(c, r, { silent = false } = {}) {
    if (!isInner(c, r) || heights[idxOf(c, r)] < 0) return false;
    beacon = { c, r, ttl: 24.0 };
    beaconMode = false;
    addShockwave(tileCenterX(c), tileTopY(c, r) + 0.14, tileCenterZ(r), 2.5, [1.0, 0.84, 0.24, 0.95], 0.65);
    if (!silent && userInteracted) audio?.coinClink?.();
    if (!silent) {
      if (!pillars.indirect) {
        setBanner("BEACON IGNORED — PILLAR 3 (INDIRECT WILL) IS SABOTAGED!", "SYGNAŁ ZIGNOROWANY — FILAR 3 (WOLA LUDU) WYŁĄCZONY!", "#f87171", 2.4);
      } else {
        setBanner("INFLUENCE BEACON PLACED — AUTONOMOUS FOLLOWERS STEER TOWARD IT!", "SYGNAŁ WPŁYWU POSTAWIONY — LUDZIE SAMI TAM ZMIERZAJĄ!", "#facc15", 2.2);
      }
    }
    return true;
  }

  function applyPillarSideEffects(key, { silent = false } = {}) {
    if (key === "flatness" || key === "all") {
      reevaluateSettlements({ instantDowngrade: !pillars.flatness });
      worldDirty = true;
    }
    if (key === "mana" || key === "all") {
      if (!pillars.mana) {
        blueMana = 99;
        redMana = 99;
        volcanoSpamTimer = 0.75;
        // Immediately erupt twin dramatic volcanoes across both ridges so the curse is unmistakable on frame 1!
        let activeVents = 0;
        for (let i = 0; i < GRID * GRID; i++) if (scorch[i] === 2) activeVents++;
        if (activeVents < 2) {
          const ridgeSpots = [
            [6, 4], [3, 14], [7, 6],     // Blue ridge candidates (clear of starter huts)
            [16, 6], [16, 12], [12, 14], // Red ridge candidates (clear of starter huts)
          ];
          const pickRidge = (list) => {
            for (const [vc, vr] of list) {
              if (heights[idxOf(vc, vr)] >= 0 && scorch[idxOf(vc, vr)] === 0 && !settlementAt(vc, vr, 1)) {
                castVolcano(vc, vr, { team: 1, free: true, silent: true, chaos: true });
                return;
              }
            }
          };
          pickRidge(ridgeSpots.slice(0, 3));
          pickRidge(ridgeSpots.slice(3, 6));
        }
      } else {
        blueMana = clamp(blueMana, 12, MANA_MAX);
        redMana = clamp(redMana, 8, MANA_MAX);
      }
    }
    if (key === "indirect" || key === "all") {
      selectedUnitId = null;
      for (const f of followers) {
        if (f.team === 0) {
          f.rtsTarget = null;
          if (!pillars.indirect) {
            f.toC = f.c;
            f.toR = f.r;
            f.moveT = 1.0;
            f.speedNorm = 0;
          }
        }
      }
    }
    if (key === "cleanTrickle" || key === "all") {
      if (!pillars.cleanTrickle) {
        choreBuildStage = 0;
        const blueSettled = [];
        let hasBuilding = false;
        // Immediately pop pink chore bubbles on settled Blue houses so the curse is felt on frame 1!
        for (const s of settlements) {
          if (s.team === 0 && s.buildProgress >= 1.0) {
            s.stalledBubble = true;
            s.bubbleAmount = Math.max(1, Math.round(TIER_WEIGHT[s.tier] * 1.4));
            s.manaWait = 0;
            blueSettled.push(s);
          } else if (s.team === 0 && s.buildProgress < 1.0) {
            const sec = CHORE_TIMERS_SEC[Math.min(choreBuildStage++, CHORE_TIMERS_SEC.length - 1)];
            s.buildTotal = sec;
            s.buildTimer = sec;
            hasBuilding = true;
          }
        }
        // Also trap one Blue house in visible timber scaffolding + 15s timer if none is building yet!
        if (!hasBuilding && blueSettled.length >= 2) {
          const pick = blueSettled[blueSettled.length - 1];
          const sec = CHORE_TIMERS_SEC[Math.min(choreBuildStage++, CHORE_TIMERS_SEC.length - 1)];
          pick.stalledBubble = false;
          pick.targetTier = pick.tier;
          pick.buildTotal = sec;
          pick.buildTimer = sec;
          pick.buildProgress = 0.22;
          worldDirty = true;
        }
      } else {
        // Restore clean passive flow: auto-collect stalled bubbles & shorten stalled timers!
        choreBuildStage = 0;
        for (const s of settlements) {
          if (s.stalledBubble) {
            if (pillars.mana) blueMana = clamp(blueMana + s.bubbleAmount, 0, MANA_MAX);
            s.stalledBubble = false;
          }
          if (s.buildProgress < 1.0) {
            if (s.targetTier <= s.tier) {
              s.buildProgress = 1.0;
              s.buildTimer = 0;
              worldDirty = true;
            } else if (s.buildTimer > CLEAN_BUILD_SEC[s.targetTier]) {
              s.buildTotal = CLEAN_BUILD_SEC[s.targetTier];
              s.buildTimer = Math.min(s.buildTimer, s.buildTotal * (1 - s.buildProgress));
            }
          }
        }
      }
    }
    if (!silent && userInteracted) audio?.ruleSwitch?.(pillars.flatness && pillars.mana && pillars.indirect && pillars.cleanTrickle);
  }

  function togglePillar(key, { silent = false } = {}) {
    pillars[key] = !pillars[key];
    applyPillarSideEffects(key, { silent: true });
    if (!silent && userInteracted) audio?.ruleSwitch?.(pillars[key]);
    if (!silent) {
      if (key === "flatness") {
        if (!pillars.flatness) setBanner("SABOTAGED [1]: FLATNESS IGNORED — TERRAFORMING IS NOW USELESS!", "SABOTAŻ [1]: PŁASKOŚĆ ZIGNOROWANA — RZEŹBIENIE NIE DAJE NIC!", "#f87171", 2.6);
        else setBanner("RESTORED [1]: 5×5 PLATEAUS RISE INTO CASTLES AGAIN!", "PRZYWRÓCONO [1]: PŁASKOWYŻE 5×5 ZNÓW TWORZĄ ZAMKI!", "#4ade80", 2.2);
      } else if (key === "mana") {
        if (!pillars.mana) setBanner("SABOTAGED [2]: FREE INFINITE MIRACLES → VOLCANO CRATER CHAOS!", "SABOTAŻ [2]: DARMOWE CUDA → SPAM WULKANÓW I KRATERY!", "#f87171", 2.6);
        else setBanner("RESTORED [2]: MANA FROM SETTLED HOUSES — TACTICAL TENSION BACK!", "PRZYWRÓCONO [2]: MANA Z OSAD — WRACA TAKTYCZNY WYBÓR!", "#4ade80", 2.2);
      } else if (key === "indirect") {
        if (!pillars.indirect) setBanner("SABOTAGED [3]: AUTONOMY DEAD — CLICK UNITS ONE BY ONE (RTS CHORE)!", "SABOTAŻ [3]: AUTONOMIA MARTWA — KLIKAJ KAŻDĄ JEDNOSTKĘ (RTS)!", "#f87171", 2.6);
        else setBanner("RESTORED [3]: AUTONOMOUS WILL & CURIOSITY RETURN!", "PRZYWRÓCONO [3]: AUTONOMICZNA WOLA I CIEKAWOŚĆ WRACAJĄ!", "#4ade80", 2.2);
      } else if (key === "cleanTrickle") {
        if (!pillars.cleanTrickle) setBanner("SABOTAGED [4]: CHORE CURSE! TAP PINK BUBBLES + 15s→4m TIMERS!", "SABOTAŻ [4]: KLĄTWA HARÓWKI! KLIKAJ BĄBLE + TIMERY 15s→4m!", "#f472b6", 2.7);
        else setBanner("RESTORED [4]: CLEAN PASSIVE MANA TRICKLE & CRISP 4–12s BUILDS!", "PRZYWRÓCONO [4]: PŁYNNY DOPŁYW MANY I SZYBKA BUDOWA 4–12s!", "#4ade80", 2.2);
      }
    }
  }

  function toggleAllPillars({ silent = false } = {}) {
    const allOn = pillars.flatness && pillars.mana && pillars.indirect && pillars.cleanTrickle;
    const next = !allOn;
    pillars.flatness = next;
    pillars.mana = next;
    pillars.indirect = next;
    pillars.cleanTrickle = next;
    applyPillarSideEffects("all", { silent: true });
    if (!silent && userInteracted) audio?.ruleSwitch?.(next);
    if (!silent) {
      if (!next) setBanner("ALL 4 PILLARS SABOTAGED (0% HEALTH) — FRANKENSTEIN GOD-GAME!", "WSZYSTKIE 4 FILARY ZSABOTOWANE (0%) — ZEPSUTY GOD-GAME!", "#f87171", 2.9);
      else setBanner("ALL 4 PILLARS RESTORED (100% HEALTH) — HARMONIOUS GOD-GAME!", "WSZYSTKIE 4 FILARY PRZYWRÓCONE (100%) — PEŁNA HARMONIA!", "#4ade80", 2.5);
    }
  }

  function buildInitialIsland() {
    heights.fill(-1);
    scorch.fill(0);
    visitsBlue.fill(0);
    visitsRed.fill(0);
    settlements.length = 0;
    followers.length = 0;
    particles.length = 0;
    shockwaves.length = 0;

    for (let r = 1; r < GRID - 1; r++) {
      for (let c = 1; c < GRID - 1; c++) {
        // Western Blue Island (cols 2..8, rows 3..16)
        const dw = Math.hypot((c - 5.0) / 3.9, (r - 9.8) / 6.3);
        // Eastern Red Ridge (cols 11..17, rows 3..16)
        const de = Math.hypot((c - 14.3) / 3.8, (r - 9.5) / 6.2);
        // Narrow central land bridge (cols 8..11, rows 9..11)
        const onBridge = c >= 8 && c <= 11 && r >= 9 && r <= 11;

        let h = -1;
        if (dw < 1.0) {
          h = Math.round(clamp((1.0 - dw) * 3.8 + 0.35 * Math.sin(c * 1.1 + r * 0.7), 0, 4));
        }
        if (de < 1.0) {
          const he = Math.round(clamp((1.0 - de) * 4.4 + 0.45 * Math.cos(c * 0.9 - r * 0.8), 0, 5));
          h = Math.max(h, he);
        }
        if (onBridge) {
          h = Math.max(h, r === 10 ? 1 : 0);
        }
        heights[idxOf(c, r)] = h;
      }
    }

    // Carve a crisp 3x3 Blue starter terrace around (5, 10) at height 2,
    // and make the surrounding 5x5 ALMOST flat (only 4 perimeter tiles at height 1) so leveling into a 5x5 Castle is effortless!
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const c = 5 + dc, r = 10 + dr;
        heights[idxOf(c, r)] = (Math.abs(dc) <= 1 && Math.abs(dr) <= 1) ? 2 : 2;
      }
    }
    // Leave 4 specific tiles slightly bumped/dipped so player or Auto-God visibly finishes the 5x5 plateau to unlock a Castle!
    heights[idxOf(3, 8)] = 1;
    heights[idxOf(7, 8)] = 3;
    heights[idxOf(3, 12)] = 1;
    heights[idxOf(7, 12)] = 1;
    heights[idxOf(4, 12)] = 1;

    // Carve a crisp 3x3 Red starter terrace around (14, 9) at height 2 + dramatic charcoal slate mountain ridge behind it
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        heights[idxOf(14 + dc, 9 + dr)] = 2;
      }
    }
    heights[idxOf(16, 5)] = 5;
    heights[idxOf(17, 6)] = 5;
    heights[idxOf(16, 6)] = 4;
    heights[idxOf(17, 7)] = 4;
    // Scenic rugged highland slate peak on Blue's northern shoulder
    heights[idxOf(4, 4)] = 5;
    heights[idxOf(5, 4)] = 4;
    heights[idxOf(3, 5)] = 3;

    // Ensure clean terracing across whole island
    for (let r = 1; r < GRID - 1; r++) {
      for (let c = 1; c < GRID - 1; c++) {
        if (heights[idxOf(c, r)] >= 0) enforceTerraces(c, r);
      }
    }
    // Re-apply Red starter 3x3 terrace & Blue 5x5 rim tiles so both start as Houses and Blue's first Castle is earned via terraforming!
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        heights[idxOf(14 + dc, 9 + dr)] = 2;
      }
    }
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        heights[idxOf(5 + dc, 10 + dr)] = 2;
      }
    }
    heights[idxOf(3, 8)] = 1;
    heights[idxOf(7, 8)] = 3;
    heights[idxOf(3, 12)] = 1;
    heights[idxOf(7, 12)] = 1;
    heights[idxOf(4, 12)] = 1;

    // Seed Blue Tribe (West)
    addSettlement(0, 5, 10, true); // Starter House on 3x3
    addSettlement(0, 4, 6, true);  // Northern Hut
    addSettlement(0, 6, 13, true); // Southern Hut
    for (const [c, r] of [[5, 9], [6, 10], [4, 10], [5, 11], [4, 7], [6, 12], [7, 10]]) {
      addFollower(0, c, r);
    }

    // Seed Red Tribe (East)
    addSettlement(1, 14, 9, true);  // Starter House on 3x3
    addSettlement(1, 13, 6, true);  // Northern Hut
    addSettlement(1, 14, 13, true); // Southern Hut
    for (const [c, r] of [[14, 10], [13, 9], [15, 9], [13, 7], [14, 12], [12, 10]]) {
      addFollower(1, c, r);
    }

    rebuildTrees();
    worldDirty = true;

    // Auto-demo queue: flatten the 5 rim tiles around (5,10) to height 2 so a Blue Castle rises!
    autoPlateauQueue = [
      { c: 3, r: 8, dir: 1 },
      { c: 7, r: 8, dir: -1 },
      { c: 3, r: 12, dir: 1 },
      { c: 7, r: 12, dir: 1 },
      { c: 4, r: 12, dir: 1 },
    ];
  }

  function reset() {
    time = 0;
    pillars.flatness = true;
    pillars.mana = true;
    pillars.indirect = true;
    pillars.cleanTrickle = true;
    blueMana = 14.0;
    redMana = 10.0;
    casts = 0;
    choreBuildStage = 0;
    volcanoSpamTimer = 0.8;
    rivalAiTimer = 3.2;
    spawnTimer = 2.0;
    armageddonTimer = 0;
    shakeTimer = 0;
    shakeMag = 0;
    beacon = null;
    beaconMode = false;
    selectedUnitId = null;
    hoverTile = null;
    dragMode = null;
    bannerTimer = 0;
    autoPlay = !userInteracted;
    autoStepTimer = 0.6;
    autoStage = 0;
    autoDemoCycleT = 0;
    autoSabotageActive = null;
    autoSabotageRestoreT = 0;
    autoCycleIdx = 0;
    autoCursor.active = false;
    buildInitialIsland();
  }

  buildInitialIsland();

  // ---- Build Static + Dynamic Terraced Island + Buildings World Buffer ----
  function rebuildWorldMesh() {
    const buf = [];
    // Wide sunlit shimmering ocean plane stretching cleanly beyond viewport edges (matId = 3)
    pushBox(buf, -36.0, 36.0, -0.45, 0.0, -36.0, 36.0, [0.08, 0.40, 0.64], 3);

    // 20x20 Terraced Columns — Bad-North / Populous elevation ramp
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        const i = idxOf(c, r);
        const h = heights[i];
        if (h < 0) continue;
        const x0 = c * TILE - HALF;
        const x1 = x0 + TILE;
        const z0 = r * TILE - HALF;
        const z1 = z0 + TILE;
        const y1 = BASE_Y + h * STEP_Y;
        const sc = scorch[i];
        // Smooth organic per-tile modulation (no rigid chessboard look)
        const v = 0.96 + 0.08 * (0.5 + 0.5 * Math.sin(c * 2.3 + r * 3.7));

        let col, mat = 4;
        if (sc > 0) {
          col = sc === 2 ? [0.16, 0.13, 0.16] : [0.26, 0.23, 0.25];
          mat = 1;
        } else if (h === 0) {
          // Warm wet shoreline sand
          col = [0.85 * v, 0.75 * v, 0.50 * v];
        } else if (h === 1) {
          // Sunlit meadow emerald
          col = [0.32 * v, 0.67 * v, 0.30 * v];
        } else if (h === 2) {
          // Lush terraced pasture emerald
          col = [0.25 * v, 0.58 * v, 0.25 * v];
        } else if (h === 3) {
          // Deep highland pine green
          col = [0.19 * v, 0.45 * v, 0.23 * v];
        } else if (h === 4) {
          // Dark mossy alpine highland
          col = [0.16 * v, 0.36 * v, 0.21 * v];
        } else if (h === 5) {
          // Rugged charcoal slate mountain crest
          col = [0.27 * v, 0.29 * v, 0.34 * v];
          mat = 1;
        } else if (h === 6) {
          // High dark charcoal slate crag
          col = [0.22 * v, 0.24 * v, 0.29 * v];
          mat = 1;
        } else {
          // Snow-dusted slate summit
          col = [0.22 * v, 0.24 * v, 0.29 * v];
          mat = 1;
        }
        pushBox(buf, x0, x1, -0.18, y1, z0, z1, col, mat);

        // Crisp snow cap on h >= 7 summits
        if (sc === 0 && h >= 7) {
          pushBox(buf, x0 + 0.04, x1 - 0.04, y1, y1 + 0.08, z0 + 0.04, z1 - 0.04, [0.85, 0.89, 0.95], 4);
        }

        // Ancient cobblestone causeway paving across the central land bridge
        if (sc === 0 && c >= 8 && c <= 11 && r === 10) {
          pushBox(buf, x0 + 0.04, x1 - 0.04, y1, y1 + 0.05, z0 + 0.08, z1 - 0.08, [0.58, 0.56, 0.54], 1);
          pushBox(buf, x0 + 0.06, x1 - 0.06, y1 + 0.05, y1 + 0.13, z0 + 0.04, z0 + 0.12, [0.46, 0.45, 0.46], 1);
          pushBox(buf, x0 + 0.06, x1 - 0.06, y1 + 0.05, y1 + 0.13, z1 - 0.12, z1 - 0.04, [0.46, 0.45, 0.46], 1);
        }

        // Dramatic sculpted erupting volcano cone with glowing molten orange lava cap & rivulets
        if (sc === 2) {
          const cx = (x0 + x1) * 0.5;
          const cz = (z0 + z1) * 0.5;
          pushBox(buf, cx - 0.38, cx + 0.38, y1, y1 + 0.24, cz - 0.38, cz + 0.38, [0.16, 0.13, 0.16], 1);
          pushBox(buf, cx - 0.27, cx + 0.27, y1 + 0.24, y1 + 0.44, cz - 0.27, cz + 0.27, [0.13, 0.10, 0.13], 1);
          // Glowing molten orange lava cap & crater core
          pushBox(buf, cx - 0.20, cx + 0.20, y1 + 0.41, y1 + 0.54, cz - 0.20, cz + 0.20, [1.0, 0.38, 0.05], 2);
          pushBox(buf, cx - 0.11, cx + 0.11, y1 + 0.52, y1 + 0.61, cz - 0.11, cz + 0.11, [1.0, 0.66, 0.12], 2);
          // Molten lava rivulets spilling down two flanks
          pushBox(buf, cx - 0.06, cx + 0.06, y1 + 0.04, y1 + 0.46, cz + 0.24, cz + 0.39, [1.0, 0.34, 0.04], 2);
          pushBox(buf, cx + 0.24, cx + 0.39, y1 + 0.06, y1 + 0.42, cz - 0.06, cz + 0.06, [1.0, 0.30, 0.04], 2);
        }
      }
    }

    // 3D Architectural Settlements (Stone Plinths, Grand Multi-Tower Castles & Scaffolding)
    // Note: Tier 1 Huts & Tier 2 Houses render detailed team cottages via blueCottageGpu/redCottageGpu in render()!
    for (const s of settlements) {
      const wx = tileCenterX(s.c);
      const wz = tileCenterZ(s.r);
      const y0 = tileTopY(s.c, s.r);
      const roof = s.team === 0 ? [0.15, 0.48, 0.96] : [0.90, 0.18, 0.22];
      const trim = s.team === 0 ? [0.46, 0.80, 1.0] : [1.0, 0.56, 0.30];
      const stone = s.team === 0 ? [0.68, 0.70, 0.75] : [0.64, 0.60, 0.60];
      const darkStone = [0.45, 0.46, 0.51];
      const goldWin = [1.0, 0.82, 0.30];
      const prog = s.buildProgress < 1.0 ? clamp(0.45 + 0.55 * s.buildProgress, 0.45, 1.0) : 1.0;
      const tier = s.tier;

      if (tier === 1) {
        // Cozy Hut stone threshold pad
        const pw = pillars.flatness ? 0.34 : 0.28;
        pushBox(buf, wx - pw, wx + pw, y0, y0 + 0.05, wz - pw, wz + pw, darkStone, 1);
      } else if (tier === 2) {
        // Dressed stone homestead terrace + warm glowing village lantern post
        const pw = 0.43;
        pushBox(buf, wx - pw, wx + pw, y0, y0 + 0.09, wz - pw, wz + pw, stone, 1);
        pushBox(buf, wx - pw + 0.04, wx - pw + 0.11, y0 + 0.09, y0 + 0.17, wz + pw - 0.10, wz + pw - 0.03, darkStone, 1);
        if (s.buildProgress >= 1.0) {
          pushBox(buf, wx - pw + 0.05, wx - pw + 0.10, y0 + 0.17, y0 + 0.36, wz + pw - 0.09, wz + pw - 0.04, [0.34, 0.24, 0.16], 4);
          pushBox(buf, wx - pw + 0.03, wx - pw + 0.12, y0 + 0.35, y0 + 0.44, wz + pw - 0.11, wz + pw - 0.02, goldWin, 2);
        }
      } else {
        // Grand 5x5 Plateau Multi-Tower Stone Castle with Golden Window Lights!
        const bw = 0.68, baseH = 0.16;
        const kw = 0.54, kh = 0.66 * prog;
        const ky0 = y0 + baseH;
        // Stepped dark stone bastion foundation
        pushBox(buf, wx - bw, wx + bw, y0, ky0, wz - bw, wz + bw, darkStone, 1);
        // Main dressed stone curtain keep
        pushBox(buf, wx - kw, wx + kw, ky0, ky0 + kh, wz - kw, wz + kw, stone, 1);

        // Battlement merlons along the 4 curtain walls
        for (const m of [-0.22, 0.0, 0.22]) {
          pushBox(buf, wx + m - 0.06, wx + m + 0.06, ky0 + kh, ky0 + kh + 0.10, wz + kw - 0.08, wz + kw + 0.01, stone, 1);
          pushBox(buf, wx + m - 0.06, wx + m + 0.06, ky0 + kh, ky0 + kh + 0.10, wz - kw - 0.01, wz - kw + 0.08, stone, 1);
          pushBox(buf, wx + kw - 0.08, wx + kw + 0.01, ky0 + kh, ky0 + kh + 0.10, wz + m - 0.06, wz + m + 0.06, stone, 1);
          pushBox(buf, wx - kw - 0.01, wx - kw + 0.08, ky0 + kh, ky0 + kh + 0.10, wz + m - 0.06, wz + m + 0.06, stone, 1);
        }

        // Front arched gatehouse + warm torchlight
        pushBox(buf, wx - 0.16, wx + 0.16, ky0, ky0 + 0.34 * prog, wz + kw - 0.04, wz + kw + 0.11, darkStone, 1);
        pushBox(buf, wx - 0.09, wx + 0.09, ky0, ky0 + 0.24 * prog, wz + kw + 0.04, wz + kw + 0.13, [0.30, 0.20, 0.12], 4);
        pushBox(buf, wx - 0.14, wx - 0.09, ky0 + 0.20 * prog, ky0 + 0.28 * prog, wz + kw + 0.09, wz + kw + 0.14, goldWin, 2);
        pushBox(buf, wx + 0.09, wx + 0.14, ky0 + 0.20 * prog, ky0 + 0.28 * prog, wz + kw + 0.09, wz + kw + 0.14, goldWin, 2);

        // 4 Tall Corner Stone Turrets + Peaked Team Roofs + Glowing Golden Windows
        const th = kh + 0.36 * prog;
        for (const sx of [-kw, kw]) {
          for (const sz of [-kw, kw]) {
            const tx = wx + sx, tz = wz + sz;
            pushBox(buf, tx - 0.17, tx + 0.17, ky0, ky0 + th, tz - 0.17, tz + 0.17, stone, 1);
            pushBox(buf, tx - 0.20, tx + 0.20, ky0 + th - 0.06, ky0 + th + 0.03, tz - 0.20, tz + 0.20, darkStone, 1);
            // Stepped peaked sapphire/crimson roof cap
            pushBox(buf, tx - 0.21, tx + 0.21, ky0 + th + 0.03, ky0 + th + 0.15 * prog, tz - 0.21, tz + 0.21, roof, 4);
            pushBox(buf, tx - 0.13, tx + 0.13, ky0 + th + 0.15 * prog, ky0 + th + 0.26 * prog, tz - 0.13, tz + 0.13, roof, 4);
            pushBox(buf, tx - 0.05, tx + 0.05, ky0 + th + 0.26 * prog, ky0 + th + 0.34 * prog, tz - 0.05, tz + 0.05, trim, 4);
            // Warm glowing golden tower window on front/outer sides
            const wyWin = ky0 + th * 0.62;
            if (sz > 0) {
              pushBox(buf, tx - 0.05, tx + 0.05, wyWin, wyWin + 0.14 * prog, tz + 0.15, tz + 0.19, goldWin, 2);
            }
            if (sx > 0) {
              pushBox(buf, tx + 0.15, tx + 0.19, wyWin, wyWin + 0.14 * prog, tz - 0.05, tz + 0.05, goldWin, 2);
            } else {
              pushBox(buf, tx - 0.19, tx - 0.15, wyWin, wyWin + 0.14 * prog, tz - 0.05, tz + 0.05, goldWin, 2);
            }
          }
        }

        // Tall Central Stone Keep Spire + 4 Glowing Golden Lancet Windows + Peaked Crown + Flagpole
        const keepTop = ky0 + kh + 0.48 * prog;
        pushBox(buf, wx - 0.28, wx + 0.28, ky0 + kh, keepTop, wz - 0.28, wz + 0.28, stone, 1);
        // Warm golden keep windows on front, right, left, back
        const kwy = ky0 + kh + 0.14 * prog;
        pushBox(buf, wx - 0.07, wx + 0.07, kwy, kwy + 0.18 * prog, wz + 0.26, wz + 0.30, goldWin, 2);
        pushBox(buf, wx - 0.07, wx + 0.07, kwy, kwy + 0.18 * prog, wz - 0.30, wz - 0.26, goldWin, 2);
        pushBox(buf, wx + 0.26, wx + 0.30, kwy, kwy + 0.18 * prog, wz - 0.07, wz + 0.07, goldWin, 2);
        pushBox(buf, wx - 0.30, wx - 0.26, kwy, kwy + 0.18 * prog, wz - 0.07, wz + 0.07, goldWin, 2);
        // Stepped roof crown
        pushBox(buf, wx - 0.32, wx + 0.32, keepTop, keepTop + 0.16 * prog, wz - 0.32, wz + 0.32, roof, 4);
        pushBox(buf, wx - 0.20, wx + 0.20, keepTop + 0.16 * prog, keepTop + 0.30 * prog, wz - 0.20, wz + 0.20, roof, 4);
        pushBox(buf, wx - 0.09, wx + 0.09, keepTop + 0.30 * prog, keepTop + 0.40 * prog, wz - 0.09, wz + 0.09, trim, 4);
        // Central flagpole (animated fluttering banner drawn in buildFx!)
        pushBox(buf, wx - 0.025, wx + 0.025, keepTop + 0.38 * prog, keepTop + 0.92 * prog, wz - 0.025, wz + 0.025, [0.85, 0.74, 0.42], 1);
      }

      // Full 4-Post Timber Scaffolding Cage when upgrading OR trapped under Pillar 4 Chore Timer
      if (s.buildProgress < 1.0) {
        const sw = tier >= 3 ? 0.66 : 0.44;
        const sh = tier >= 3 ? 1.35 : 0.92;
        const wood = [0.82, 0.60, 0.30];
        // 4 vertical corner poles
        for (const sx of [-sw, sw]) {
          for (const sz of [-sw, sw]) {
            pushBox(buf, wx + sx - 0.035, wx + sx + 0.035, y0, y0 + sh, wz + sz - 0.035, wz + sz + 0.035, wood, 4);
          }
        }
        // Horizontal ledger crossbars at mid & top height
        for (const ry of [y0 + sh * 0.46, y0 + sh * 0.88]) {
          pushBox(buf, wx - sw, wx + sw, ry, ry + 0.055, wz + sw - 0.03, wz + sw + 0.03, wood, 4);
          pushBox(buf, wx - sw, wx + sw, ry, ry + 0.055, wz - sw - 0.03, wz - sw + 0.03, wood, 4);
          pushBox(buf, wx + sw - 0.03, wx + sw + 0.03, ry, ry + 0.055, wz - sw, wz + sw, wood, 4);
          pushBox(buf, wx - sw - 0.03, wx - sw + 0.03, ry, ry + 0.055, wz - sw, wz + sw, wood, 4);
        }
      }
    }

    studio.setWorldData(buf);
    worldDirty = false;
  }

  // ---- Follower Step AI (Molyneux Map-Step Curiosity Counter vs Sabotaged Idle RTS!) ----
  function pickCuriosityStep(f) {
    const visits = f.team === 0 ? visitsBlue : visitsRed;
    const hNow = heights[idxOf(f.c, f.r)];
    let best = null;
    let bestScore = Infinity;

    // Target pull: Armageddon center OR Blue Influence Beacon
    let pullC = null, pullR = null, pullWeight = 0;
    if (armageddonTimer > 0) {
      pullC = 9.5;
      pullR = 10.0;
      pullWeight = 18.0;
    } else if (f.team === 0 && beacon) {
      pullC = beacon.c;
      pullR = beacon.r;
      pullWeight = 9.5;
    }

    for (const [dc, dr] of DIRS8) {
      const nc = f.c + dc, nr = f.r + dr;
      if (!isInner(nc, nr)) continue;
      const ni = idxOf(nc, nr);
      const nh = heights[ni];
      if (nh < 0) continue;
      if (Math.abs(nh - hNow) > 1) continue; // traverse within +-1 terrace step

      const diagPen = (dc !== 0 && dr !== 0) ? 1.4 : 0;
      const scorchPen = scorch[ni] > 0 ? 12.0 : 0;
      let score = visits[ni] + diagPen + scorchPen + Math.random() * 1.1;

      // Mild attraction to flat ground when Flatness Pillar ON
      if (pillars.flatness && f.settleCd <= 1.2 && !settlementAt(nc, nr, 1)) {
        score -= flatFraction(nc, nr, 1) * 4.5;
      }
      if (pullC != null) {
        score += Math.hypot(nc - pullC, nr - pullR) * pullWeight;
      }
      if (score < bestScore) {
        bestScore = score;
        best = { c: nc, r: nr };
      }
    }
    if (best) {
      const bi = idxOf(best.c, best.r);
      visits[bi] = Math.min(60000, visits[bi] + 1);
    }
    return best;
  }

  function stepToward(f, tc, tr) {
    const hNow = heights[idxOf(f.c, f.r)];
    let best = null, bestD = Math.hypot(tc - f.c, tr - f.r);
    for (const [dc, dr] of DIRS8) {
      const nc = f.c + dc, nr = f.r + dr;
      if (!isInner(nc, nr)) continue;
      const nh = heights[idxOf(nc, nr)];
      if (nh < 0 || Math.abs(nh - hNow) > 1) continue;
      const d = Math.hypot(tc - nc, tr - nr);
      if (d < bestD - 0.05) {
        bestD = d;
        best = { c: nc, r: nr };
      }
    }
    return best;
  }

  // ---- Auto-Demo Intelligent Choreography (silent until userInteracted) ----
  function updateAutoDemo(dt) {
    if (!autoPlay) {
      autoCursor.active = false;
      return;
    }
    autoStepTimer -= dt;
    autoDemoCycleT += dt;

    // Gentle sabotage showcase cycle every ~14s ONLY before the user has interacted manually
    if (!userInteracted) {
      if (autoSabotageActive) {
        autoSabotageRestoreT -= dt;
        if (autoSabotageRestoreT <= 0) {
          pillars[autoSabotageActive] = true;
          applyPillarSideEffects(autoSabotageActive, { silent: true });
          autoSabotageActive = null;
          setBanner("AUTO-DEMO: PILLAR RESTORED — FEEL THE GENRE CLICK BACK!", "AUTO-DEMO: FILAR PRZYWRÓCONY — GATUNEK ZNÓW DZIAŁA!", "#4ade80", 2.2);
          requestHudRefresh?.();
        }
      } else if (autoDemoCycleT >= 14.0) {
        autoDemoCycleT = 0;
        const order = ["flatness", "mana", "indirect", "cleanTrickle"];
        const pick = order[autoCycleIdx % order.length];
        autoCycleIdx++;
        if (pillars[pick]) {
          pillars[pick] = false;
          applyPillarSideEffects(pick, { silent: true });
          autoSabotageActive = pick;
          autoSabotageRestoreT = 5.4;
          const labels = {
            flatness: ["AUTO-DEMO SABOTAGING [1]: FLATNESS IGNORED!", "AUTO-DEMO SABOTAŻ [1]: PŁASKOŚĆ IGNOROWANA!"],
            mana: ["AUTO-DEMO SABOTAGING [2]: FREE VOLCANO CHAOS!", "AUTO-DEMO SABOTAŻ [2]: DARMOWY SPAM WULKANÓW!"],
            indirect: ["AUTO-DEMO SABOTAGING [3]: UNITS FROZEN IN RTS MODE!", "AUTO-DEMO SABOTAŻ [3]: JEDNOSTKI ZAMARZŁY W RTS!"],
            cleanTrickle: ["AUTO-DEMO SABOTAGING [4]: PINK CHORE BUBBLES + TIMERS!", "AUTO-DEMO SABOTAŻ [4]: KLĄTWA HARÓWKI I BĄBELKÓW!"],
          };
          setBanner(labels[pick][0], labels[pick][1], "#f87171", 2.8);
          requestHudRefresh?.();
        }
      }
    }

    if (autoStepTimer > 0) return;

    // Stage 0: Carve 5x5 Castle plateau on western Blue hill
    if (autoPlateauQueue.length > 0) {
      const job = autoPlateauQueue.shift();
      autoCursor.active = true;
      autoCursor.x = tileCenterX(job.c);
      autoCursor.z = tileCenterZ(job.r);
      autoCursor.y = tileTopY(job.c, job.r) + 0.35;
      autoCursor.color = [0.35, 0.92, 0.65, 0.92];
      sculptTile(job.c, job.r, job.dir, { team: 0, free: false, silent: true });
      autoStepTimer = 0.85;
      if (autoPlateauQueue.length === 0) {
        autoStage = 1;
        setBanner("5×5 PLATEAU LEVELLED — BLUE CASTLE RISING!", "PŁASKOWYŻ 5×5 WYRÓWNANY — ROŚNIE NIEBIESKI ZAMEK!", "#38bdf8", 2.4);
      }
      return;
    }

    // Stage 1: Place Influence Beacon near central bridge
    if (autoStage === 1) {
      autoStage = 2;
      autoCursor.active = true;
      autoCursor.x = tileCenterX(8);
      autoCursor.z = tileCenterZ(10);
      autoCursor.y = tileTopY(8, 10) + 0.4;
      autoCursor.color = [1.0, 0.84, 0.24, 0.92];
      placeBeacon(8, 10, { silent: true });
      autoStepTimer = 2.6;
      return;
    }

    // Stage 2: Tactical Earthquake on the Red Ridge!
    if (autoStage === 2 && (blueMana >= COST_QUAKE || !pillars.mana)) {
      autoStage = 3;
      const target = findBestTarget(1);
      autoCursor.active = true;
      autoCursor.x = tileCenterX(target.c);
      autoCursor.z = tileCenterZ(target.r);
      autoCursor.y = tileTopY(target.c, target.r) + 0.5;
      autoCursor.color = [1.0, 0.45, 0.22, 0.95];
      castEarthquake(target.c, target.r, { team: 0, silent: true });
      setBanner("TACTICAL QUAKE ON RED RIDGE — BREAKING THEIR FLATNESS!", "TAKTYCZNE TRZĘSIENIE NA CZERWONYM GRZBIECIE!", "#fbbf24", 2.3);
      autoStepTimer = 3.8;
      return;
    }

    // Ongoing Auto-God loop: sculpt nearby hill, pop bubbles, or cast miracles
    autoCursor.active = true;
    const redTarget = findBestTarget(1);
    if (blueMana >= COST_VOLCANO + 4 && Math.random() < 0.45) {
      autoCursor.x = tileCenterX(redTarget.c);
      autoCursor.z = tileCenterZ(redTarget.r);
      autoCursor.y = tileTopY(redTarget.c, redTarget.r) + 0.5;
      autoCursor.color = [1.0, 0.34, 0.16, 0.95];
      castVolcano(redTarget.c, redTarget.r, { team: 0, silent: true });
      autoStepTimer = 4.2;
    } else if (blueMana >= COST_QUAKE + 3 && Math.random() < 0.42) {
      autoCursor.x = tileCenterX(redTarget.c);
      autoCursor.z = tileCenterZ(redTarget.r);
      autoCursor.y = tileTopY(redTarget.c, redTarget.r) + 0.45;
      autoCursor.color = [1.0, 0.74, 0.22, 0.92];
      castEarthquake(redTarget.c, redTarget.r, { team: 0, silent: true });
      autoStepTimer = 3.6;
    } else {
      // Gently flatten a tile near a Blue settlement
      const blueS = settlements.find((s) => s.team === 0 && s.tier < 3) || settlements.find((s) => s.team === 0);
      if (blueS) {
        const h0 = heights[idxOf(blueS.c, blueS.r)];
        let fixed = false;
        for (let dr = -2; dr <= 2 && !fixed; dr++) {
          for (let dc = -2; dc <= 2 && !fixed; dc++) {
            const nc = blueS.c + dc, nr = blueS.r + dr;
            if (!isInner(nc, nr)) continue;
            const nh = heights[idxOf(nc, nr)];
            if (nh !== h0) {
              autoCursor.x = tileCenterX(nc);
              autoCursor.z = tileCenterZ(nr);
              autoCursor.y = tileTopY(nc, nr) + 0.35;
              autoCursor.color = [0.32, 0.88, 0.96, 0.9];
              sculptTile(nc, nr, nh < h0 ? 1 : -1, { team: 0, silent: true });
              fixed = true;
            }
          }
        }
      }
      autoStepTimer = 1.9;
    }
  }

  // ---- Main Simulation Tick ----
  function update(dt) {
    const h = clamp(dt, 0.001, 0.05);
    time += h;
    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - h);
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - h);
    if (armageddonTimer > 0) armageddonTimer = Math.max(0, armageddonTimer - h);
    if (beacon) {
      beacon.ttl -= h;
      if (beacon.ttl <= 0) beacon = null;
    }

    // 1. Auto-Demo God
    updateAutoDemo(h);

    // 2. Settlements: Construction, Mana Trickle vs Chore Bubbles!
    let blueWeightSum = 0;
    let redWeightSum = 0;
    let bluePopCap = 4;
    let redPopCap = 4;

    for (const s of settlements) {
      s.bubblePhase += h * 3.4;
      const w = pillars.flatness ? TIER_WEIGHT[s.tier] : TIER_WEIGHT[1];
      const cap = pillars.flatness ? TIER_POP_CAP[s.tier] : TIER_POP_CAP[1];

      if (s.buildProgress < 1.0) {
        s.buildTimer = Math.max(0, s.buildTimer - h);
        s.buildProgress = s.buildTotal > 0 ? clamp(1.0 - s.buildTimer / s.buildTotal, 0.05, 1.0) : 1.0;
        if (s.buildTimer <= 0) {
          s.buildProgress = 1.0;
          s.tier = s.targetTier;
          worldDirty = true;
          const wx = tileCenterX(s.c), wz = tileCenterZ(s.r), wy = tileTopY(s.c, s.r);
          spawnParticles(wx, wy + 0.65, wz, s.tier === 3 ? 16 : 8, s.team === 0 ? [0.35, 0.80, 1.0] : [1.0, 0.45, 0.32], 2.6, 3.0);
          if (s.team === 0 && s.tier === 3 && userInteracted) audio?.coinPickup?.();
        }
      }

      if (s.team === 0) {
        bluePopCap += cap;
        if (s.buildProgress >= 1.0) {
          if (pillars.cleanTrickle) {
            s.stalledBubble = false;
            blueWeightSum += w;
          } else {
            // Chore Curse: passive mana stalls behind floating pink tap-to-collect bubbles!
            if (!s.stalledBubble) {
              s.manaWait += h;
              if (s.manaWait >= CHORE_BUBBLE_INTERVAL) {
                s.stalledBubble = true;
                s.manaWait = 0;
                s.bubbleAmount = Math.max(1, Math.round(w * 1.4));
              }
            }
          }
        }
      } else {
        redPopCap += cap;
        if (s.buildProgress >= 1.0) redWeightSum += w;
      }
    }

    // Apply Mana Economy (Pillar 2)
    if (pillars.mana) {
      const blueFloor = settlements.some((s) => s.team === 0) && pillars.cleanTrickle ? 0.08 : 0;
      const redFloor = settlements.some((s) => s.team === 1) ? 0.06 : 0;
      blueMana = clamp(blueMana + (MANA_RATE_PER_WEIGHT * blueWeightSum + blueFloor) * h, 0, MANA_MAX);
      redMana = clamp(redMana + (MANA_RATE_PER_WEIGHT * redWeightSum + redFloor) * h, 0, MANA_MAX);
    } else {
      blueMana = 99;
      redMana = 99;
      // Sabotaged Pillar 2: Infinite Free Miracles -> Volcano spam every 1.5s!
      volcanoSpamTimer -= h;
      if (volcanoSpamTimer <= 0) {
        volcanoSpamTimer = VOLCANO_SPAM_INTERVAL;
        // Pick a land tile on the island to erupt
        let pickC = 10, pickR = 10;
        for (let tries = 0; tries < 24; tries++) {
          const tc = 2 + Math.floor(Math.random() * (GRID - 4));
          const tr = 3 + Math.floor(Math.random() * (GRID - 6));
          if (heights[idxOf(tc, tr)] >= 0) {
            pickC = tc;
            pickR = tr;
            break;
          }
        }
        castVolcano(pickC, pickR, { team: 1, free: true, silent: !userInteracted, chaos: true });
      }
    }

    // 3. Rival Red God AI (plays fairly when Pillar 2 ON)
    if (pillars.mana) {
      rivalAiTimer -= h;
      if (rivalAiTimer <= 0) {
        rivalAiTimer = 3.6 + Math.random() * 2.2;
        if (redMana >= COST_VOLCANO + 6 && Math.random() < 0.25) {
          const t = findBestTarget(0);
          castVolcano(t.c, t.r, { team: 1, silent: true });
        } else if (redMana >= COST_QUAKE + 5 && Math.random() < 0.45) {
          const t = findBestTarget(0);
          castEarthquake(t.c, t.r, { team: 1, silent: true });
        } else if (redMana >= COST_SCULPT + 2) {
          const rs = settlements.find((s) => s.team === 1 && s.tier < 3);
          if (rs) {
            const h0 = heights[idxOf(rs.c, rs.r)];
            for (let dr = -1; dr <= 1; dr++) {
              for (let dc = -1; dc <= 1; dc++) {
                const nc = rs.c + dc, nr = rs.r + dr;
                if (isInner(nc, nr) && heights[idxOf(nc, nr)] !== h0) {
                  sculptTile(nc, nr, heights[idxOf(nc, nr)] < h0 ? 1 : -1, { team: 1, silent: true });
                  dr = 9;
                  break;
                }
              }
            }
          }
        }
      }
    }

    // 4. Follower Spawning
    spawnTimer -= h;
    if (spawnTimer <= 0) {
      spawnTimer = 3.8;
      for (const team of [0, 1]) {
        const cur = followers.filter((f) => f.team === team).length;
        const cap = Math.min(MAX_FOLLOWERS_PER_TEAM, team === 0 ? bluePopCap : redPopCap);
        if (cur < cap) {
          const homes = settlements.filter((s) => s.team === team).sort((a, b) => b.tier - a.tier);
          if (homes.length > 0) {
            addFollower(team, homes[0].c, homes[0].r);
          } else if (cur < 2) {
            // Resilient survivor on home shore
            const hc = team === 0 ? 5 : 14;
            const hr = 10;
            if (heights[idxOf(hc, hr)] >= 0) addFollower(team, hc, hr);
          }
        }
      }
    }

    // 5. Followers Movement, Curiosity Settling & Skirmish
    for (let i = followers.length - 1; i >= 0; i--) {
      const f = followers[i];
      if (f.clashCd > 0) f.clashCd = Math.max(0, f.clashCd - h);
      if (f.settleCd > 0) f.settleCd = Math.max(0, f.settleCd - h);

      // Rescue if tile sank into ocean
      if (heights[idxOf(f.c, f.r)] < 0) {
        let dry = null;
        for (const [dc, dr] of DIRS8) {
          if (isInner(f.c + dc, f.r + dr) && heights[idxOf(f.c + dc, f.r + dr)] >= 0) {
            dry = { c: f.c + dc, r: f.r + dr };
            break;
          }
        }
        if (dry) {
          f.c = f.fromC = f.toC = dry.c;
          f.r = f.fromR = f.toR = dry.r;
          f.moveT = 1.0;
        }
      }

      const isBlueRtsFrozen = f.team === 0 && !pillars.indirect && armageddonTimer <= 0;

      if (f.moveT < 1.0) {
        const speed = armageddonTimer > 0 ? 2.5 : 1.55;
        f.moveT = Math.min(1.0, f.moveT + h * speed);
        const ax = tileCenterX(f.fromC), az = tileCenterZ(f.fromR), ay = tileTopY(f.fromC, f.fromR);
        const bx = tileCenterX(f.toC), bz = tileCenterZ(f.toR), by = tileTopY(f.toC, f.toR);
        f.x = lerp(ax, bx, f.moveT);
        f.z = lerp(az, bz, f.moveT);
        f.y = lerp(ay, by, f.moveT) + Math.sin(f.moveT * Math.PI) * 0.12;
        const dx = bx - ax, dz = bz - az;
        if (Math.hypot(dx, dz) > 0.01) f.yaw = Math.atan2(dx, dz);
        f.walkPhase += h * (armageddonTimer > 0 ? 12.5 : 8.5);
        f.speedNorm = 1.0;
        if (f.moveT >= 1.0) {
          f.c = f.toC;
          f.r = f.toR;
          if (f.rtsTarget && f.c === f.rtsTarget.c && f.r === f.rtsTarget.r) {
            f.rtsTarget = null;
          }
        }
      } else {
        f.x = tileCenterX(f.c);
        f.z = tileCenterZ(f.r);
        f.y = tileTopY(f.c, f.r);

        if (isBlueRtsFrozen) {
          if (f.rtsTarget) {
            const nxt = stepToward(f, f.rtsTarget.c, f.rtsTarget.r);
            if (nxt) {
              f.fromC = f.c; f.fromR = f.r;
              f.toC = nxt.c; f.toR = nxt.r;
              f.moveT = 0;
              f.speedNorm = 1.0;
            } else {
              f.rtsTarget = null;
              f.speedNorm = 0;
            }
          } else {
            // Frozen idle awaiting manual RTS click!
            f.speedNorm = 0;
          }
        } else {
          // Autonomous curiosity walk + settlement instinct!
          const teamHomes = settlements.filter((s) => s.team === f.team).length;
          if (
            armageddonTimer <= 0 &&
            f.settleCd <= 0 &&
            teamHomes < MAX_SETTLEMENTS_PER_TEAM &&
            isInner(f.c, f.r) &&
            heights[idxOf(f.c, f.r)] >= 0 &&
            scorch[idxOf(f.c, f.r)] === 0 &&
            !settlementAt(f.c, f.r, 2)
          ) {
            const flatBonus = pillars.flatness ? flatFraction(f.c, f.r, 1) : 0.6;
            if (flatBonus >= 0.45 || Math.random() < 0.25) {
              addSettlement(f.team, f.c, f.r, false);
              f.settleCd = 7.5;
            }
          }
          const nxt = pickCuriosityStep(f);
          if (nxt) {
            f.fromC = f.c; f.fromR = f.r;
            f.toC = nxt.c; f.toR = nxt.r;
            f.moveT = 0;
            f.speedNorm = 1.0;
          } else {
            f.speedNorm = 0;
          }
        }
      }
    }

    // 6. Opposing Tribe Skirmishes (especially lively on the bridge & during Armageddon!)
    for (let i = followers.length - 1; i >= 0; i--) {
      const a = followers[i];
      if (!a || a.clashCd > 0) continue;
      for (let j = i - 1; j >= 0; j--) {
        const b = followers[j];
        if (!b || b.team === a.team || b.clashCd > 0) continue;
        if (Math.hypot(a.x - b.x, a.z - b.z) < 0.65) {
          a.clashCd = 0.9;
          b.clashCd = 0.9;
          a.hp--;
          b.hp--;
          spawnParticles((a.x + b.x) * 0.5, Math.max(a.y, b.y) + 0.5, (a.z + b.z) * 0.5, 6, [1.0, 0.85, 0.25], 2.5, 2.2);
          if (b.hp <= 0 && followers.filter((u) => u.team === b.team).length > 2) {
            followers.splice(j, 1);
            i--;
          }
          if (a.hp <= 0 && followers.filter((u) => u.team === a.team).length > 2) {
            followers.splice(i, 1);
            break;
          }
        }
      }
    }

    // 7. Continuous Volcano Embers + Particles & Shockwaves
    emberTimer -= h;
    if (emberTimer <= 0) {
      emberTimer = 0.11;
      for (let r = 1; r < GRID - 1; r++) {
        for (let c = 1; c < GRID - 1; c++) {
          if (scorch[idxOf(c, r)] === 2) {
            const wx = tileCenterX(c), wz = tileCenterZ(r), wy = tileTopY(c, r) + 0.58;
            const a = Math.random() * Math.PI * 2;
            const sp = 0.35 + Math.random() * 0.85;
            particles.push({
              x: wx + (Math.random() - 0.5) * 0.22,
              y: wy,
              z: wz + (Math.random() - 0.5) * 0.22,
              vx: Math.cos(a) * sp,
              vy: 2.3 + Math.random() * 2.4,
              vz: Math.sin(a) * sp,
              col: Math.random() < 0.45 ? [1.0, 0.74, 0.18] : [1.0, 0.34, 0.06],
              rad: 0.10 + Math.random() * 0.09,
              life: 0.75 + Math.random() * 0.55,
              maxLife: 1.3,
              ember: true,
            });
          }
        }
      }
      if (particles.length > 220) particles.splice(0, particles.length - 220);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= h;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * h;
      p.y += p.vy * h;
      p.z += p.vz * h;
      p.vy -= (p.ember ? 2.6 : 9.5) * h;
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.t += h;
      if (sw.t >= sw.dur) { shockwaves.splice(i, 1); continue; }
      sw.rad = lerp(0.35, sw.maxRad, sw.t / sw.dur);
    }

    if (worldDirty) rebuildWorldMesh();
  }

  // ---- Stats & Debug State ----
  function computeMetrics() {
    const m1 = pillars.flatness ? 100 : 0;
    const m2 = pillars.mana ? 100 : 0;
    const m3 = pillars.indirect ? 100 : 0;
    const m4 = pillars.cleanTrickle ? 100 : 0;
    const genreHealth = Math.round((m1 + m2 + m3 + m4) / 4);
    const allHealthy = pillars.flatness && pillars.mana && pillars.indirect && pillars.cleanTrickle;

    let blueHouses = 0, redHouses = 0, castles = 0, houses = 0, huts = 0, choreBubbles = 0;
    for (const s of settlements) {
      if (s.team === 0) blueHouses += s.tier;
      else redHouses += s.tier;
      if (s.tier === 3) castles++;
      else if (s.tier === 2) houses++;
      else huts++;
      if (s.team === 0 && s.stalledBubble) choreBubbles++;
    }
    let blueWalkers = 0, redWalkers = 0, idleRtsUnits = 0;
    for (const f of followers) {
      if (f.team === 0) {
        blueWalkers++;
        if (!pillars.indirect && !f.rtsTarget && armageddonTimer <= 0) idleRtsUnits++;
      } else {
        redWalkers++;
      }
    }
    let landTiles = 0, scorchedTiles = 0;
    for (let i = 0; i < GRID * GRID; i++) {
      if (heights[i] >= 0) {
        landTiles++;
        if (scorch[i] > 0) scorchedTiles++;
      }
    }
    const ruinedPct = landTiles > 0 ? Math.round((scorchedTiles / landTiles) * 100) : 0;
    return {
      m1, m2, m3, m4,
      allHealthy,
      genreHealth,
      bluePop: blueWalkers + blueHouses * 2,
      redPop: redWalkers + redHouses * 2,
      castles,
      houses,
      huts,
      mana: pillars.mana ? Math.round(blueMana * 10) / 10 : 99,
      ruinedPct,
      choreBubbles,
      idleRtsUnits,
      casts,
    };
  }

  // ---- Pointer & Click Handlers (Height-Aware Terrain Sculpt + Chore Bubbles + RTS Orders) ----
  function markUserControl() {
    if (!userInteracted) {
      userInteracted = true;
      if (autoPlay) {
        autoPlay = false;
        autoCursor.active = false;
      }
      if (autoSabotageActive) {
        autoSabotageActive = null;
      }
    }
  }

  function tryPopChoreBubble(ndcX, ndcY) {
    if (pillars.cleanTrickle || bubbleScreenHits.length === 0) return false;
    const sx = (ndcX * 0.5 + 0.5) * lastCssW;
    const sy = (0.5 - ndcY * 0.5) * lastCssH;
    for (const b of bubbleScreenHits) {
      if (Math.hypot(sx - b.x, sy - b.y) <= 34) {
        markUserControl();
        const s = b.settlement;
        s.stalledBubble = false;
        s.manaWait = 0;
        if (pillars.mana) blueMana = clamp(blueMana + s.bubbleAmount, 0, MANA_MAX);
        spawnParticles(tileCenterX(s.c), tileTopY(s.c, s.r) + 1.0, tileCenterZ(s.r), 10, [1.0, 0.36, 0.78], 2.4, 2.4);
        if (userInteracted) audio?.coinPickup?.();
        setBanner(`COLLECTED +${s.bubbleAmount} MANA — ANOTHER CHORE BUBBLE IN 3s!`, `ZEBRANO +${s.bubbleAmount} MANY — KOLEJNY BĄBEL ZA 3s!`, "#f472b6", 1.7);
        requestHudRefresh?.();
        return true;
      }
    }
    return false;
  }

  function findBlueUnitNear(worldPt) {
    if (!worldPt) return null;
    let best = null, bestD = 0.85;
    for (const f of followers) {
      if (f.team !== 0) continue;
      const d = Math.hypot(f.x - worldPt[0], f.z - worldPt[2]);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  function tryClickHudHit(ndcX, ndcY) {
    if (hudHitRects.length === 0 || document.body.classList.contains("no-hud")) return false;
    const sx = (ndcX * 0.5 + 0.5) * lastCssW;
    const sy = (0.5 - ndcY * 0.5) * lastCssH;
    for (const r of hudHitRects) {
      if (sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) {
        onAction(r.actionId);
        return true;
      }
    }
    return false;
  }

  function onPointerDown({ world, button, shiftKey }) {
    const { tile, hit, ndcX, ndcY } = pickTileHeightAware(world);
    hoverTile = tile;

    // Priority 0: Clickable compact top-right HUD pillar bars & miracle chips
    if (button === 0 && world && tryClickHudHit(ndcX, ndcY)) {
      return true;
    }

    // Priority 1: Click a floating pink Chore Bubble when Pillar 4 is OFF!
    if (button === 0 && !pillars.cleanTrickle && tryPopChoreBubble(ndcX, ndcY)) {
      markUserControl();
      return true;
    }

    // Outside the 20x20 island -> return false so app.js smoothly orbits the camera!
    if (!tile || !isInner(tile.c, tile.r)) return false;

    markUserControl();

    // Priority 2: Influence Beacon placement mode [F]
    if (button === 0 && beaconMode) {
      placeBeacon(tile.c, tile.r);
      requestHudRefresh?.();
      return true;
    }

    // Priority 3: Sabotaged Pillar 3 (RTS Micromanagement click on unit or waypoint)
    if (button === 0 && !shiftKey && !pillars.indirect) {
      const clickedUnit = findBlueUnitNear(hit);
      if (clickedUnit) {
        selectedUnitId = clickedUnit.id;
        if (userInteracted) audio?.coinClink?.();
        setBanner("UNIT SELECTED — CLICK A TILE TO MICROMANAGE MOVE!", "JEDNOSTKA WYBRANA — KLIKNIJ KAFEL, BY WYDAĆ ROZKAZ!", "#4ade80", 1.8);
        requestHudRefresh?.();
        return true;
      }
      if (selectedUnitId != null && heights[idxOf(tile.c, tile.r)] >= 0) {
        const u = followers.find((f) => f.id === selectedUnitId && f.team === 0);
        if (u) {
          u.rtsTarget = { c: tile.c, r: tile.r };
          addShockwave(tileCenterX(tile.c), tileTopY(tile.c, tile.r) + 0.14, tileCenterZ(tile.r), 1.0, [0.22, 1.0, 0.42, 0.9], 0.45);
          if (userInteracted) audio?.wallClick?.(true);
          selectedUnitId = null;
          requestHudRefresh?.();
          return true;
        }
        selectedUnitId = null;
      }
    }

    // Terrain Sculpting: Left-Drag = Raise, Right-Drag / Shift+Drag = Lower
    if (button === 0 || button === 2) {
      dragMode = (button === 2 || shiftKey) ? "lower" : "raise";
      dragLastKey = `${tile.c},${tile.r}`;
      sculptTile(tile.c, tile.r, dragMode === "raise" ? 1 : -1, { team: 0 });
      requestHudRefresh?.();
      return true;
    }
    return false;
  }

  function onPointerMove({ world, down, claimed }) {
    const { tile } = pickTileHeightAware(world);
    hoverTile = tile;
    if (down && claimed && dragMode && tile && isInner(tile.c, tile.r)) {
      const key = `${tile.c},${tile.r}`;
      if (key !== dragLastKey) {
        dragLastKey = key;
        sculptTile(tile.c, tile.r, dragMode === "raise" ? 1 : -1, { team: 0 });
        requestHudRefresh?.();
      }
    }
  }

  function onPointerUp() {
    dragMode = null;
    dragLastKey = "";
  }

  // ---- Actions & Keys ----
  function onAction(id) {
    if (id !== "toggle-auto") markUserControl();
    else userInteracted = true;

    if (id === "p1-flatness") togglePillar("flatness");
    else if (id === "p2-mana") togglePillar("mana");
    else if (id === "p3-indirect") togglePillar("indirect");
    else if (id === "p4-trickle") togglePillar("cleanTrickle");
    else if (id === "toggle-all") toggleAllPillars();
    else if (id === "cast-quake") {
      const t = (hoverTile && isInner(hoverTile.c, hoverTile.r) && heights[idxOf(hoverTile.c, hoverTile.r)] >= 0)
        ? hoverTile : findBestTarget(1);
      castEarthquake(t.c, t.r, { team: 0 });
    } else if (id === "cast-volcano") {
      const t = (hoverTile && isInner(hoverTile.c, hoverTile.r) && heights[idxOf(hoverTile.c, hoverTile.r)] >= 0)
        ? hoverTile : findBestTarget(1);
      castVolcano(t.c, t.r, { team: 0 });
    } else if (id === "cast-armageddon") {
      castArmageddon({ team: 0 });
    } else if (id === "place-beacon") {
      if (hoverTile && isInner(hoverTile.c, hoverTile.r) && heights[idxOf(hoverTile.c, hoverTile.r)] >= 0) {
        placeBeacon(hoverTile.c, hoverTile.r);
      } else {
        beaconMode = !beaconMode;
        if (userInteracted) audio?.ruleSwitch?.(beaconMode);
        if (beaconMode) setBanner("CLICK ANY LAND TILE TO DROP INFLUENCE BEACON!", "KLIKNIJ LĄD, ABY POSTAWIĆ SYGNAŁ WPŁYWU!", "#facc15", 2.0);
      }
    } else if (id === "toggle-auto") {
      autoPlay = !autoPlay;
      autoCursor.active = autoPlay;
      if (userInteracted) audio?.ruleSwitch?.(autoPlay);
      setBanner(
        autoPlay ? "AUTO-GOD ON (RESPECTS YOUR PILLAR SWITCHES)" : "AUTO-GOD PAUSED — FULL MANUAL CONTROL",
        autoPlay ? "AUTO-GRA WŁĄCZONA (SZANUJE TWOJE FILARY)" : "AUTO-GRA WYŁĄCZONA — PEŁNA KONTROLA",
        autoPlay ? "#38bdf8" : "#cbd5e1",
        1.9
      );
    }
    requestHudRefresh?.();
  }

  function onKeyDown(code, repeat) {
    if (repeat) return;
    if (code === "Digit1") onAction("p1-flatness");
    else if (code === "Digit2") onAction("p2-mana");
    else if (code === "Digit3") onAction("p3-indirect");
    else if (code === "Digit4") onAction("p4-trickle");
    else if (code === "KeyT") onAction("toggle-all");
    else if (code === "KeyQ") onAction("cast-quake");
    else if (code === "KeyW") onAction("cast-volcano");
    else if (code === "KeyE") onAction("cast-armageddon");
    else if (code === "KeyF") onAction("place-beacon");
    else if (code === "KeyV") onAction("toggle-auto");
  }

  // Capture-phase listener for Digit1..Digit4 & KeyQ while this entry is active,
  // so 1/2/3/4 toggle the 4 pillars instead of jumping entries in app.js, and Q casts Quake!
  let captureAttached = false;
  function onCaptureKeyDown(e) {
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    const modal = document.getElementById("catalogModal");
    if (modal && !modal.hidden) return;
    if (
      e.code === "Digit1" || e.code === "Digit2" ||
      e.code === "Digit3" || e.code === "Digit4" ||
      e.code === "KeyQ"
    ) {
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

  // ---- 2D HUD & World-Space Overlays ----
  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    lastLang = lang;
    ctx.clearRect(0, 0, cssW, cssH);
    bubbleScreenHits.length = 0;
    hudHitRects.length = 0;

    const isPl = lang === "pl";
    const isCompact = cssW < 640;
    const stats = computeMetrics();

    if (viewProj) {
      // Minimal, Zero-Overlap Tribe Badges (BLUE / RED)
      const bp = projectToScreen(viewProj, tileCenterX(4.6), 2.45, tileCenterZ(10.0), cssW, cssH);
      if (bp) {
        drawWorldPill(
          ctx, bp.x, bp.y,
          isPl ? `NIEBIESCY · ${stats.bluePop}` : `BLUE · ${stats.bluePop}`,
          "#38bdf8", cssW, cssH, isCompact ? 9 : 9.8
        );
      }
      const rp = projectToScreen(viewProj, tileCenterX(14.6), 2.55, tileCenterZ(9.0), cssW, cssH);
      if (rp) {
        const safeRx = (!isCompact && !document.body.classList.contains("no-hud") && rp.y < 252)
          ? Math.min(rp.x, cssW - 315) : rp.x;
        drawWorldPill(
          ctx, safeRx, rp.y,
          isPl ? `CZERWONI · ${stats.redPop}` : `RED · ${stats.redPop}`,
          "#f87171", cssW, cssH, isCompact ? 9 : 9.8
        );
      }

      // Active Influence Beacon Pill
      if (beacon) {
        const p = projectToScreen(viewProj, tileCenterX(beacon.c), tileTopY(beacon.c, beacon.r) + 1.95, tileCenterZ(beacon.r), cssW, cssH);
        if (p) {
          drawWorldPill(
            ctx, p.x, p.y,
            pillars.indirect
              ? (isPl ? "SYGNAŁ ✦" : "BEACON ✦")
              : (isPl ? "IGNOROWANY ✗" : "IGNORED ✗"),
            pillars.indirect ? "#facc15" : "#f87171",
            cssW, cssH, 9.2
          );
        }
      }

      // Sabotaged Pillar 4: Floating Pink Tap-to-Collect Chore Bubbles + Scaffolding ⏳ Timers!
      for (const s of settlements) {
        const wx = tileCenterX(s.c), wz = tileCenterZ(s.r), wy = tileTopY(s.c, s.r);
        if (s.team === 0 && !pillars.cleanTrickle && s.stalledBubble) {
          const bob = Math.sin(s.bubblePhase) * 0.16;
          const sp = projectToScreen(viewProj, wx, wy + 1.55 + bob, wz, cssW, cssH);
          if (sp) {
            bubbleScreenHits.push({ x: sp.x, y: sp.y, settlement: s });
            drawWorldPill(
              ctx, sp.x, sp.y,
              isPl ? `KLIK +${s.bubbleAmount}✦` : `TAP +${s.bubbleAmount}✦`,
              "#f472b6", cssW, cssH, 9.4
            );
          }
        } else if (s.team === 0 && s.buildProgress < 1.0 && !pillars.cleanTrickle) {
          const sp = projectToScreen(viewProj, wx, wy + 1.38, wz, cssW, cssH);
          if (sp) {
            drawWorldPill(ctx, sp.x, sp.y, `⏳ ${formatTimer(s.buildTimer)}`, "#fb7185", cssW, cssH, 9.5);
          }
        }
      }

      // Sabotaged Pillar 3: Crisp Blinking "IDLE" Markers over Frozen Blue RTS Units (well-spaced)
      if (!pillars.indirect && armageddonTimer <= 0) {
        const blinkOn = Math.sin(time * 6.0) > -0.35;
        const placed = [];
        for (const f of followers) {
          if (f.team !== 0 || f.rtsTarget) continue;
          const isSel = f.id === selectedUnitId;
          if (!isSel && placed.length >= 4) continue;
          const fp = projectToScreen(viewProj, f.x, f.y + 1.12, f.z, cssW, cssH);
          if (!fp) continue;
          if (!isSel && placed.some((q) => Math.hypot(q.x - fp.x, q.y - fp.y) < 52)) continue;
          if (isSel || blinkOn) {
            drawWorldPill(
              ctx, fp.x, fp.y,
              isSel ? (isPl ? "WYBRANY ▶" : "MOVE ▶") : "IDLE",
              isSel ? "#22d3ee" : "#4ade80", cssW, cssH, 8.8
            );
          }
          placed.push(fp);
        }
      }
    }

    // ---- Compact Top-Right 4-Pillar Genre Health HUD Panel (286px, Zero Bloat) ----
    if (!document.body.classList.contains("no-hud")) {
      if (isCompact) {
        const col = stats.genreHealth === 100 ? "#4ade80" : stats.genreHealth >= 50 ? "#fbbf24" : "#f87171";
        const manaTxt = pillars.mana ? `✦${Math.floor(blueMana)}` : "✦∞";
        drawMobilePill(
          ctx,
          `${isPl ? "ZDROWIE" : "HEALTH"}:${stats.genreHealth}% · ${manaTxt} · ${isPl ? "N" : "B"}:${stats.bluePop} ${isPl ? "C" : "R"}:${stats.redPop}`,
          col,
          cssW
        );
      } else {
        const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
        const py = Math.max(54, Math.round(hdrBottom) + 6);
        const pad = 14;
        const panelW = 286;
        const panelH = 186;
        const px = cssW - panelW - pad;
        const healthCol = stats.genreHealth === 100 ? "#4ade80" : stats.genreHealth >= 50 ? "#fbbf24" : "#f87171";

        ctx.save();
        ctx.fillStyle = "rgba(10, 14, 24, 0.88)";
        ctx.strokeStyle = stats.allHealthy ? "rgba(74, 222, 128, 0.72)" : "rgba(248, 113, 113, 0.84)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(px, py, panelW, panelH, 10);
        ctx.fill();
        ctx.stroke();

        // Title + Genre Health %
        ctx.font = "800 11px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = healthCol;
        ctx.fillText(
          isPl ? `ZDROWIE GATUNKU: ${stats.genreHealth}%` : `GENRE HEALTH: ${stats.genreHealth}%`,
          px + 11, py + 19
        );
        ctx.textAlign = "right";
        ctx.font = "700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = stats.allHealthy ? "#86efac" : "#fda4af";
        ctx.fillText(
          stats.allHealthy ? "4/4 OK" : (isPl ? `RUINA ${stats.ruinedPct}%` : `RUIN ${stats.ruinedPct}%`),
          px + panelW - 11, py + 19
        );

        // 4 Crisp Clickable Pillar Health Bars
        const rows = [
          {
            id: "p1-flatness",
            on: pillars.flatness,
            lbl: isPl ? "[1] Płaskość" : "[1] Flatness",
            sub: pillars.flatness ? "100%" : (isPl ? "BRAK" : "DEAD"),
          },
          {
            id: "p2-mana",
            on: pillars.mana,
            lbl: "[2] Mana",
            sub: pillars.mana ? "100%" : (isPl ? "∞ SPAM" : "∞ CHAOS"),
          },
          {
            id: "p3-indirect",
            on: pillars.indirect,
            lbl: isPl ? "[3] Wola" : "[3] Will",
            sub: pillars.indirect ? "100%" : `${stats.idleRtsUnits} IDLE`,
          },
          {
            id: "p4-trickle",
            on: pillars.cleanTrickle,
            lbl: isPl ? "[4] Przepływ" : "[4] Trickle",
            sub: pillars.cleanTrickle ? "100%" : (isPl ? `${stats.choreBubbles} BĄBL.` : `${stats.choreBubbles} TAP`),
          },
        ];

        const bx = px + 11, bw = panelW - 22;
        rows.forEach((row, idx) => {
          const by = py + 28 + idx * 20;
          hudHitRects.push({ x: bx, y: by, w: bw, h: 16, actionId: row.id });
          ctx.fillStyle = row.on ? "rgba(20, 42, 34, 0.90)" : "rgba(62, 18, 28, 0.92)";
          ctx.beginPath(); ctx.roundRect(bx, by, bw, 16, 4); ctx.fill();
          ctx.fillStyle = row.on ? "#22c55e" : "#ef4444";
          ctx.beginPath(); ctx.roundRect(bx, by, row.on ? bw : 16, 16, 4); ctx.fill();
          ctx.font = "800 9.6px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "left";
          ctx.fillText(`${row.on ? "✓" : "✗"} ${row.lbl}`, bx + 6, by + 11.5);
          ctx.textAlign = "right";
          ctx.fillStyle = row.on ? "#ecfdf5" : "#fecaca";
          ctx.fillText(row.sub, bx + bw - 6, by + 11.5);
        });

        // Divider
        ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(bx, py + 113);
        ctx.lineTo(bx + bw, py + 113);
        ctx.stroke();

        // Compact 1-Line Blue/Red Pop · Mana Readout + Slim Mana Bar
        const infoY = py + 128;
        ctx.font = "800 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.textAlign = "left";
        ctx.fillStyle = "#38bdf8";
        ctx.fillText(isPl ? `N ${stats.bluePop}` : `BLUE ${stats.bluePop}`, bx, infoY);
        ctx.fillStyle = "#64748b";
        ctx.fillText("·", bx + 54, infoY);
        ctx.fillStyle = "#f87171";
        ctx.fillText(isPl ? `C ${stats.redPop}` : `RED ${stats.redPop}`, bx + 64, infoY);
        ctx.fillStyle = "#fde68a";
        ctx.fillText(`🏰${stats.castles}`, bx + 116, infoY);
        ctx.textAlign = "right";
        ctx.fillStyle = pillars.mana ? "#7dd3fc" : "#fb923c";
        ctx.fillText(
          pillars.mana ? `✦ ${Math.floor(blueMana)}/${MANA_MAX}` : "✦ ∞",
          bx + bw, infoY
        );

        // Slim Mana Fill Bar
        const barY = py + 135;
        ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
        ctx.beginPath(); ctx.roundRect(bx, barY, bw, 5, 2.5); ctx.fill();
        const manaFill = pillars.mana ? clamp(blueMana / MANA_MAX, 0, 1) : 1.0;
        ctx.fillStyle = pillars.mana ? "#38bdf8" : "#f97316";
        ctx.beginPath(); ctx.roundRect(bx, barY, Math.max(4, bw * manaFill), 5, 2.5); ctx.fill();

        // Compact 1-Row Clickable Miracle & Tool Chips (Q / W / E / F / V)
        const chips = [
          { id: "cast-quake", lbl: "Q Quake", plLbl: "Q Trzęs", ready: !pillars.mana || blueMana >= COST_QUAKE, active: false },
          { id: "cast-volcano", lbl: "W Volc", plLbl: "W Wulk", ready: !pillars.mana || blueMana >= COST_VOLCANO, active: false },
          { id: "cast-armageddon", lbl: "E Armg", plLbl: "E Armg", ready: !pillars.mana || blueMana >= COST_ARMAGEDDON, active: armageddonTimer > 0 },
          { id: "place-beacon", lbl: "F Bcn", plLbl: "F Sygn", ready: true, active: beaconMode || !!beacon },
          { id: "toggle-auto", lbl: "V Auto", plLbl: "V Auto", ready: true, active: autoPlay },
        ];
        const gap = 4;
        const chipW = (bw - gap * (chips.length - 1)) / chips.length;
        const chipY = py + 149;
        const chipH = 25;
        chips.forEach((ch, idx) => {
          const cx = bx + idx * (chipW + gap);
          hudHitRects.push({ x: cx, y: chipY, w: chipW, h: chipH, actionId: ch.id });
          ctx.fillStyle = ch.active
            ? "rgba(250, 204, 21, 0.22)"
            : (ch.ready ? "rgba(30, 41, 59, 0.92)" : "rgba(15, 23, 42, 0.65)");
          ctx.strokeStyle = ch.active
            ? "#facc15"
            : (ch.ready ? "rgba(125, 211, 252, 0.45)" : "rgba(100, 116, 139, 0.28)");
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.roundRect(cx, chipY, chipW, chipH, 5); ctx.fill(); ctx.stroke();
          ctx.font = "700 8.6px ui-monospace, SFMono-Regular, Menlo, monospace";
          ctx.fillStyle = ch.active ? "#fef08a" : (ch.ready ? "#e2e8f0" : "#64748b");
          ctx.textAlign = "center";
          ctx.fillText(isPl ? ch.plLbl : ch.lbl, cx + chipW * 0.5, chipY + 15.5, chipW - 4);
        });
        ctx.restore();
      }
    }

    drawBanner(ctx, bannerText, bannerColor, bannerTimer, cssW);
  }

  return {
    defaultCam,
    reset,
    onActivate,
    onDeactivate,
    getCameraOverride(cam) {
      if (shakeTimer <= 0) return null;
      const a = (shakeTimer / 0.55) * shakeMag;
      return {
        targetX: cam.targetX + Math.sin(time * 58) * a,
        targetY: cam.targetY + Math.cos(time * 47) * a * 0.7,
        targetZ: cam.targetZ + Math.sin(time * 51 + 1.2) * a,
      };
    },
    getActions(lang) {
      const pl = lang === "pl";
      const allOn = pillars.flatness && pillars.mana && pillars.indirect && pillars.cleanTrickle;
      return [
        { id: "p1-flatness", label: pl ? "[1] Płaskość" : "[1] Flatness", pressed: pillars.flatness },
        { id: "p2-mana", label: "[2] Mana", pressed: pillars.mana },
        { id: "p3-indirect", label: pl ? "[3] Wola" : "[3] Will", pressed: pillars.indirect },
        { id: "p4-trickle", label: pl ? "[4] Przepływ" : "[4] Trickle", pressed: pillars.cleanTrickle },
        {
          id: "toggle-all",
          label: allOn
            ? (pl ? "Sabotuj ALL [T]" : "Sabotage ALL [T]")
            : (pl ? "Przywróć ALL [T]" : "Restore ALL [T]"),
          pressed: !allOn,
        },
      ];
    },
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
      // Lush Pine Tree Groves across clean meadow & highland tiles
      for (const tr of trees) {
        const y = tileTopY(tr.c, tr.r);
        meshes.push({
          gpu: treeGpu,
          x: tileCenterX(tr.c) + (tr.ox || 0),
          y,
          z: tileCenterZ(tr.r) + (tr.oz || 0),
          yaw: tr.yaw,
          scale: tr.scale,
          animMode: 0,
          tint: tr.highland ? [0.14, 0.34, 0.22, 0.24] : [0.22, 0.52, 0.26, 0.10],
        });
      }

      // Detailed Team Settlements using WFC Cottage Meshes (Sapphire Blue vs Crimson Red)
      for (const s of settlements) {
        const wx = tileCenterX(s.c);
        const wz = tileCenterZ(s.r);
        const y0 = tileTopY(s.c, s.r);
        const cottageGpu = s.team === 0 ? blueCottageGpu : redCottageGpu;
        const prog = s.buildProgress < 1.0 ? clamp(0.48 + 0.52 * s.buildProgress, 0.48, 1.0) : 1.0;
        const baseYaw = ((s.c * 3 + s.r * 5) % 4) * (Math.PI * 0.5) + 0.16;
        const stuntedTint = !pillars.flatness ? [0.46, 0.48, 0.52, 0.36] : [1, 1, 1, 0];

        if (s.tier === 1) {
          meshes.push({
            gpu: cottageGpu,
            x: wx,
            y: y0 + 0.05,
            z: wz,
            yaw: baseYaw,
            scale: (!pillars.flatness ? 0.50 : 0.64) * prog,
            animMode: 0,
            tint: stuntedTint,
          });
        } else if (s.tier === 2) {
          // Homestead cluster: main cottage + angled outbuilding on stone courtyard
          meshes.push({
            gpu: cottageGpu,
            x: wx - 0.09,
            y: y0 + 0.09,
            z: wz - 0.06,
            yaw: baseYaw,
            scale: 0.88 * prog,
            animMode: 0,
          });
          meshes.push({
            gpu: cottageGpu,
            x: wx + 0.24,
            y: y0 + 0.09,
            z: wz + 0.20,
            yaw: baseYaw + Math.PI * 0.5,
            scale: 0.52 * prog,
            animMode: 0,
          });
        } else {
          // Flanking bailey cottages nestled right outside the 5x5 stone Castle walls!
          meshes.push({
            gpu: cottageGpu,
            x: wx - 0.78,
            y: y0 + 0.01,
            z: wz + 0.58,
            yaw: 0.45,
            scale: 0.52 * prog,
            animMode: 0,
          });
          meshes.push({
            gpu: cottageGpu,
            x: wx + 0.78,
            y: y0 + 0.01,
            z: wz - 0.56,
            yaw: -1.15,
            scale: 0.50 * prog,
            animMode: 0,
          });
        }
      }

      // Autonomous Blue & Red Followers (getUtilityMeshes().camper, animMode: 2)
      for (const f of followers) {
        const isChamp = armageddonTimer > 0;
        const tint = f.team === 0
          ? (isChamp ? [0.42, 0.86, 1.0, 0.72] : [0.20, 0.56, 0.98, 0.58])
          : (isChamp ? [1.0, 0.45, 0.22, 0.72] : [0.94, 0.24, 0.24, 0.58]);
        meshes.push({
          gpu: camperGpu,
          x: f.x,
          y: f.y + 0.02,
          z: f.z,
          yaw: f.yaw,
          animA: f.walkPhase,
          animB: f.speedNorm,
          scale: isChamp ? 0.66 : 0.52,
          animMode: 2,
          tint,
        });
      }

      const { viewProj, basis } = studio.drawFrame(w, h, cam, {
        time,
        meshes,
        buildFx(fx, b) {
          // Hover Tile Brush & 5x5 Plateau Flatness Preview
          if (hoverTile && isInner(hoverTile.c, hoverTile.r)) {
            const hx0 = hoverTile.c * TILE - HALF;
            const hz0 = hoverTile.r * TILE - HALF;
            const hy = tileTopY(hoverTile.c, hoverTile.r) + 0.05;
            const brushCol = beaconMode
              ? [1.0, 0.85, 0.22, 0.92]
              : (dragMode === "lower" ? [1.0, 0.42, 0.32, 0.88] : [0.28, 0.95, 0.76, 0.88]);
            fx.quadXZ(hx0 + 0.03, hx0 + TILE - 0.03, hy, hz0 + 0.03, hz0 + TILE - 0.03, brushCol);

            // Subtle 5x5 plateau footprint guide when hovering land
            if (heights[idxOf(hoverTile.c, hoverTile.r)] >= 0) {
              const f5 = flatFraction(hoverTile.c, hoverTile.r, 2);
              const guideCol = !pillars.flatness
                ? [0.76, 0.80, 0.86, 0.32]
                : (f5 >= 0.84 ? [0.28, 0.95, 0.52, 0.55] : [0.95, 0.82, 0.32, 0.28]);
              const gx0 = (hoverTile.c - 2) * TILE - HALF;
              const gx1 = (hoverTile.c + 3) * TILE - HALF;
              const gz0 = (hoverTile.r - 2) * TILE - HALF;
              const gz1 = (hoverTile.r + 3) * TILE - HALF;
              fx.beam(gx0, hy + 0.04, gz0, gx1, hy + 0.04, gz0, 0.07, guideCol, 4);
              fx.beam(gx1, hy + 0.04, gz0, gx1, hy + 0.04, gz1, 0.07, guideCol, 4);
              fx.beam(gx1, hy + 0.04, gz1, gx0, hy + 0.04, gz1, 0.07, guideCol, 4);
              fx.beam(gx0, hy + 0.04, gz1, gx0, hy + 0.04, gz0, 0.07, guideCol, 4);
            }
          }

          // Fluttering Team Banners on Tier 3 Castles!
          for (const s of settlements) {
            if (s.tier < 3) continue;
            const wx = tileCenterX(s.c), wz = tileCenterZ(s.r), y0 = tileTopY(s.c, s.r);
            const prog = s.buildProgress < 1.0 ? clamp(0.45 + 0.55 * s.buildProgress, 0.45, 1.0) : 1.0;
            const flagY = y0 + 0.16 + 0.66 * prog + 1.32 * prog;
            const bCol = s.team === 0 ? [0.18, 0.64, 1.0, 0.96] : [1.0, 0.22, 0.24, 0.96];
            const tipCol = [1.0, 0.84, 0.28, 0.96];
            let px0 = wx, pz0 = wz;
            for (let seg = 1; seg <= 3; seg++) {
              const t = seg / 3;
              const wave = Math.sin(time * 5.6 - seg * 1.15 + s.id) * 0.09 * t;
              const px1 = wx + t * 0.58;
              const pz1 = wz + wave;
              fx.beam(px0, flagY - t * 0.03, pz0, px1, flagY - t * 0.04, pz1, 0.22 * (1.0 - t * 0.28), seg === 3 ? tipCol : bCol, 0);
              px0 = px1;
              pz0 = pz1;
            }
          }

          // Auto-God Ghost Cursor
          if (autoPlay && autoCursor.active) {
            const pulse = 0.45 + 0.14 * Math.sin(time * 6.0);
            fx.ringXZ(autoCursor.x, autoCursor.y - 0.25, autoCursor.z, 0.78 + 0.16 * Math.sin(time * 4.5), autoCursor.color);
            fx.billboard(autoCursor.x, autoCursor.y + 0.45, autoCursor.z, pulse, b.right, b.up, autoCursor.color, 2);
          }

          // Influence Beacon [F]
          if (beacon) {
            const bx = tileCenterX(beacon.c), bz = tileCenterZ(beacon.r), by = tileTopY(beacon.c, beacon.r);
            const bCol = pillars.indirect ? [1.0, 0.85, 0.22, 0.92] : [0.98, 0.32, 0.34, 0.72];
            fx.ringXZ(bx, by + 0.07, bz, 0.9 + ((time * 1.4) % 1.4), bCol);
            fx.billboard(bx, by + 1.3, bz, 0.48, b.right, b.up, bCol, 2);
            fx.beam(bx, by + 0.05, bz, bx + 0.01, by + 2.8, bz, 0.18, bCol, 0);
            fx.beam(bx, by + 0.05, bz, bx, by + 2.8, bz + 0.01, 0.18, bCol, 0);
          }

          // Armageddon Clash Pillar on the Land Bridge
          if (armageddonTimer > 0) {
            const pulse = 1.6 + 0.45 * Math.sin(time * 8.0);
            fx.ringXZ(0, 0.68, 0.35, pulse, [1.0, 0.35, 0.15, 0.85]);
            fx.billboard(0, 2.1, 0.35, 0.85, b.right, b.up, [1.0, 0.78, 0.20, 0.9], 2);
            fx.beam(0, 0.6, 0.35, 0.01, 4.4, 0.35, 0.32, [1.0, 0.56, 0.16, 0.82], 0);
            fx.beam(0, 0.6, 0.35, 0, 4.4, 0.36, 0.32, [1.0, 0.56, 0.16, 0.82], 0);
          }

          // Sabotaged Pillar 1 (Flatness OFF): Sloped rough tiles & stunted huts pulse faint grey warning rings!
          if (!pillars.flatness) {
            const pulse = 0.5 + 0.5 * Math.sin(time * 3.8);
            for (const s of settlements) {
              const wx = tileCenterX(s.c), wz = tileCenterZ(s.r), wy = tileTopY(s.c, s.r);
              fx.ringXZ(wx, wy + 0.06, wz, 0.50 + 0.12 * pulse, [0.78, 0.82, 0.88, 0.42 + 0.26 * pulse]);
            }
            for (let r = 2; r < GRID - 2; r += 2) {
              for (let c = 2; c < GRID - 2; c += 2) {
                const i = idxOf(c, r);
                if (heights[i] < 0 || scorch[i] > 0) continue;
                if (flatFraction(c, r, 1) < 0.88) {
                  const p2 = 0.5 + 0.5 * Math.sin(time * 3.2 + c * 0.7 + r * 0.5);
                  fx.ringXZ(tileCenterX(c), tileTopY(c, r) + 0.05, tileCenterZ(r), 0.34 + 0.08 * p2, [0.70, 0.74, 0.80, 0.22 + 0.18 * p2]);
                }
              }
            }
          }

          // Active Volcano Cones (especially dramatic when Pillar 2 Mana is OFF!): molten orange glow + magma plumes
          for (let r = 1; r < GRID - 1; r++) {
            for (let c = 1; c < GRID - 1; c++) {
              if (scorch[idxOf(c, r)] !== 2) continue;
              const vx = tileCenterX(c), vz = tileCenterZ(r), vy = tileTopY(c, r);
              const pulse = 0.5 + 0.5 * Math.sin(time * 6.5 + c + r);
              fx.ringXZ(vx, vy + 0.54, vz, 0.44 + 0.16 * pulse, [1.0, 0.36, 0.06, 0.72]);
              fx.billboard(vx, vy + 0.78 + 0.10 * pulse, vz, 0.52 + 0.14 * pulse, b.right, b.up, [1.0, 0.44, 0.08, 0.82], 2);
              fx.billboard(vx, vy + 1.25 + ((time * 0.9 + c * 0.3) % 0.65), vz, 0.30, b.right, b.up, [1.0, 0.68, 0.18, 0.55], 2);
            }
          }

          // Sabotaged Pillar 3 (Indirect Will OFF): Bright Neon-Green RTS Selection Rings & Move Lines!
          if (!pillars.indirect && armageddonTimer <= 0) {
            const pulse = 0.5 + 0.5 * Math.sin(time * 6.0);
            for (const f of followers) {
              if (f.team !== 0) continue;
              const isSel = f.id === selectedUnitId;
              const rCol = isSel ? [0.16, 0.96, 1.0, 0.98] : [0.10, 1.0, 0.32, 0.96];
              fx.ringXZ(f.x, f.y + 0.07, f.z, isSel ? 0.58 : (0.45 + 0.04 * pulse), rCol);
              if (isSel) fx.ringXZ(f.x, f.y + 0.09, f.z, 0.76 + 0.08 * Math.sin(time * 9), rCol);
              if (f.rtsTarget) {
                const tx = tileCenterX(f.rtsTarget.c), tz = tileCenterZ(f.rtsTarget.r), ty = tileTopY(f.rtsTarget.c, f.rtsTarget.r);
                fx.beam(f.x, f.y + 0.25, f.z, tx, ty + 0.25, tz, 0.08, [0.22, 1.0, 0.46, 0.88], 4);
                fx.ringXZ(tx, ty + 0.08, tz, 0.42, [0.22, 1.0, 0.46, 0.88]);
              }
            }
          }

          // Sabotaged Pillar 4 (Clean Trickle OFF): Vivid Bobbing Pink Translucent Chore Bubbles!
          if (!pillars.cleanTrickle) {
            for (const s of settlements) {
              if (s.team !== 0 || !s.stalledBubble) continue;
              const wx = tileCenterX(s.c), wz = tileCenterZ(s.r), wy = tileTopY(s.c, s.r);
              const bob = Math.sin(s.bubblePhase) * 0.16;
              const by = wy + 1.28 + bob;
              // Translucent soft pink bubble body + glossy bubble rim + bright specular highlight
              fx.billboard(wx, by, wz, 0.46, b.right, b.up, [1.0, 0.28, 0.72, 0.46], 2);
              fx.billboard(wx, by, wz, 0.44, b.right, b.up, [1.0, 0.56, 0.88, 0.95], 1);
              fx.billboard(
                wx - b.right[0] * 0.14 + b.up[0] * 0.14,
                by - b.right[1] * 0.14 + b.up[1] * 0.14,
                wz - b.right[2] * 0.14 + b.up[2] * 0.14,
                0.12, b.right, b.up, [1.0, 0.92, 0.98, 0.85], 2
              );
              fx.ringXZ(wx, wy + 0.07, wz, 0.56 + 0.06 * Math.sin(s.bubblePhase), [1.0, 0.36, 0.78, 0.52]);
            }
          }

          // Shockwaves & Sparks
          for (const sw of shockwaves) {
            const a = clamp(1.0 - sw.t / sw.dur, 0, 1);
            fx.ringXZ(sw.x, sw.y, sw.z, sw.rad, [sw.col[0], sw.col[1], sw.col[2], sw.col[3] * a]);
          }
          for (const p of particles) {
            const a = clamp(p.life / p.maxLife, 0, 1);
            fx.billboard(p.x, p.y, p.z, p.rad * (0.5 + 0.5 * a), b.right, b.up, [p.col[0], p.col[1], p.col[2], a * 0.92], 2);
          }
        },
      });

      lastViewProj = viewProj;
      lastBasis = basis;
      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      const s = computeMetrics();
      return {
        pillars: { ...pillars },
        allHealthy: s.allHealthy,
        genreHealth: s.genreHealth,
        bluePop: s.bluePop,
        redPop: s.redPop,
        castles: s.castles,
        mana: s.mana,
        ruinedPct: s.ruinedPct,
        choreBubbles: s.choreBubbles,
        idleRtsUnits: s.idleRtsUnits,
        casts: s.casts,
      };
    },
  };
}

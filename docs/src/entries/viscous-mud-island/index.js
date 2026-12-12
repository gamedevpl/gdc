// Playable Entry #48: Viscous Mud, Lava & Living Deltas.
// WebGPU path (auto when navigator.gpu is available): 256x256 (65,536-cell) live GPU compute
// geophysical simulation (rock, soil, viscous mud, virtual-pipe shallow water, viscous lava,
// vegetation) + zero-copy terrain & geological cross-section renderer (sim-wgpu.js).
// CPU fallback (48x48 = 2,304 cells + continuous WebGL2 heightfield renderer): boots instantly
// and stays available via [E] or on WebGL2-only browsers.

import {
  clamp,
  lerp,
  makeLookAt,
  makePerspective,
  mulMat4,
  cameraBasisFromOrbit,
  FULL_VS,
  linkPrograms,
} from "../../gl-utils.js";
import { projectToScreen, drawBanner, drawWorldPill, drawMissionPill } from "../../studio-gl.js?v=29";
import {
  createWebGpuIslandSim,
  generateInitialIsland,
  WORLD_SIZE,
  SEA_LEVEL,
  VOLCANO_POS,
  SPRING_POS,
  QUEST1_POS,
  QUEST2_POS,
} from "./sim-wgpu.js?v=32";

const CPU_N = 48; // [H] CPU fallback grid resolution (48x48 = 2,304 cells)
const BRUSH_NAMES = ["mud", "water", "lava"];
const BRUSH_RADIUS = [1.38, 1.25, 1.05]; // [H] tuned sculpting brush radii (world units)
const REPLAY_DUR = 3.5; // [H] automated A/B river carve replay duration (seconds)
const MAX_PROPS = 1024;

// [H] Outcome-measurement probe coordinates for Step 1 (within r <= 2.0 of QUEST1_POS)
const QUEST1_PROBES = (() => {
  const pts = [[QUEST1_POS[0], QUEST1_POS[1]]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    pts.push([QUEST1_POS[0] + Math.cos(a) * 0.95, QUEST1_POS[1] + Math.sin(a) * 0.95]);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    pts.push([QUEST1_POS[0] + Math.cos(a) * 1.85, QUEST1_POS[1] + Math.sin(a) * 1.85]);
  }
  return pts;
})();

// [H] Outcome-measurement probes for Step 2: highland source near QUEST2_POS -> downhill valley path
const QUEST2_SOURCE_PROBES = [
  [QUEST2_POS[0], QUEST2_POS[1]],
  [1.80, -1.05],
  [2.35, -0.80],
  [1.65, -0.60],
];
const QUEST2_VALLEY_PROBES = [
  [1.40, -0.20],
  [1.15, 0.15],
  [0.80, 0.35],
  [0.45, 0.60],
  [0.15, 0.95],
  [-0.10, 1.35],
  [1.55, 0.45],
  [1.15, 1.05],
];

// ============================================================================
// CPU 48x48 GEOPHYSICAL FALLBACK SIMULATION
// ============================================================================

function createCpuIslandSim() {
  const N = CPU_N;
  const cells = N * N;
  const dx = WORLD_SIZE / (N - 1);

  let geo = new Float32Array(cells * 4);
  let geoNext = new Float32Array(cells * 4);
  let dyn = new Float32Array(cells * 4);
  let dynNext = new Float32Array(cells * 4);
  let flux = new Float32Array(cells * 4);
  let fluxNext = new Float32Array(cells * 4);
  let aux = new Float32Array(cells * 4);

  const metrics = {
    canyonScore: 14,
    mudPct: 6,
    flatDeltaPct: 24,
    lavaRockPct: 4,
  };

  function reset() {
    const init = generateInitialIsland(N);
    geo.set(init.geo);
    geoNext.set(init.geo);
    dyn.set(init.dyn);
    dynNext.set(init.dyn);
    aux.set(init.aux);
    flux.fill(0);
    fluxNext.fill(0);
    tickCount = 0;
    updateMetrics();
  }

  function idxClamped(ix, iz) {
    const cx = ix < 0 ? 0 : ix >= N ? N - 1 : ix;
    const cz = iz < 0 ? 0 : iz >= N ? N - 1 : iz;
    return (cz * N + cx) * 4;
  }

  function updateMetrics() {
    let land = 0, canyonSum = 0, mudCells = 0, flatCells = 0, basaltCells = 0;
    const invDx = 1 / Math.max(dx, 0.04);
    for (let iz = 1; iz < N - 1; iz++) {
      for (let ix = 1; ix < N - 1; ix++) {
        const o = (iz * N + ix) * 4;
        const h = geo[o] + geo[o + 1] + geo[o + 2];
        if (h <= SEA_LEVEL + 0.02) continue;
        land++;
        const mud = geo[o + 2];
        const water = geo[o + 3];
        const lava = dyn[o];
        if (mud > 0.028) mudCells++;
        if (aux[o + 1] > 0.22) basaltCells++;

        const hL = geo[o - 4] + geo[o - 3] + geo[o - 2];
        const hR = geo[o + 4] + geo[o + 5] + geo[o + 6];
        const hT = geo[o - N * 4] + geo[o - N * 4 + 1] + geo[o - N * 4 + 2];
        const hB = geo[o + N * 4] + geo[o + N * 4 + 1] + geo[o + N * 4 + 2];
        const gx = Math.abs(hR - hL);
        const gz = Math.abs(hB - hT);
        const smC = geo[o + 1] + mud;
        if (smC > 0.04) {
          const smL = geo[o - 3] + geo[o - 2];
          const smR = geo[o + 5] + geo[o + 6];
          const smT = geo[o - N * 4 + 1] + geo[o - N * 4 + 2];
          const smB = geo[o + N * 4 + 1] + geo[o + N * 4 + 2];
          const maxBank = Math.max(Math.abs(smR - smC), Math.abs(smL - smC), Math.abs(smT - smC), Math.abs(smB - smC)) * invDx;
          const steepExcess = Math.max(0, maxBank - 0.65);
          const sAniso = Math.abs(Math.abs(smR - smL) - Math.abs(smB - smT)) * invDx * 0.5;
          const sLap = Math.abs(smL + smR + smT + smB - 4 * smC) * invDx;
          canyonSum += sAniso * 0.45 + steepExcess * 5.8 + sLap * 0.25;
        }
        const slope = Math.max(gx, gz) / (2 * dx);
        if (slope < 0.30 && water < 0.14 && lava < 0.01 && smC > 0.12 && h < SEA_LEVEL + 1.55) {
          flatCells++;
        }
      }
    }
    const denom = Math.max(1, land);
    const meanC = canyonSum / denom;
    metrics.canyonScore = Math.min(99, Math.max(10, Math.round(11 + meanC * 46)));
    metrics.mudPct = Math.min(100, Math.round((mudCells / denom) * 100));
    metrics.flatDeltaPct = Math.min(100, Math.round((flatCells / denom) * 100));
    metrics.lavaRockPct = Math.min(100, Math.round((basaltCells / denom) * 100));
  }

  function stepOnce(dt, opts) {
    const mudOn = !!opts.mudOn;
    const pipeGain = dt * 11.0 / dx;
    const damp = 0.89;

    // 1. Virtual-pipe shallow-water flux
    for (let iz = 0; iz < N; iz++) {
      for (let ix = 0; ix < N; ix++) {
        const o = (iz * N + ix) * 4;
        if (ix === 0 || iz === 0 || ix === N - 1 || iz === N - 1) {
          fluxNext[o] = fluxNext[o + 1] = fluxNext[o + 2] = fluxNext[o + 3] = 0;
          continue;
        }
        const hC = geo[o] + geo[o + 1] + geo[o + 2] + geo[o + 3] + dyn[o] * 0.85;
        const oL = o - 4, oR = o + 4, oT = o - N * 4, oB = o + N * 4;
        const hL = geo[oL] + geo[oL + 1] + geo[oL + 2] + geo[oL + 3] + dyn[oL] * 0.85;
        const hR = geo[oR] + geo[oR + 1] + geo[oR + 2] + geo[oR + 3] + dyn[oR] * 0.85;
        const hT = geo[oT] + geo[oT + 1] + geo[oT + 2] + geo[oT + 3] + dyn[oT] * 0.85;
        const hB = geo[oB] + geo[oB + 1] + geo[oB + 2] + geo[oB + 3] + dyn[oB] * 0.85;

        let fL = Math.max(0, flux[o] * damp + (hC - hL) * pipeGain);
        let fR = Math.max(0, flux[o + 1] * damp + (hC - hR) * pipeGain);
        let fT = Math.max(0, flux[o + 2] * damp + (hC - hT) * pipeGain);
        let fB = Math.max(0, flux[o + 3] * damp + (hC - hB) * pipeGain);
        const sumF = fL + fR + fT + fB;
        if (sumF > 1e-6) {
          const maxOut = (geo[o + 3] * 0.85) / Math.max(dt, 1e-4);
          const K = Math.min(1, maxOut / sumF);
          fL *= K; fR *= K; fT *= K; fB *= K;
        }
        fluxNext[o] = fL; fluxNext[o + 1] = fR; fluxNext[o + 2] = fT; fluxNext[o + 3] = fB;
      }
    }
    const tmpF = flux; flux = fluxNext; fluxNext = tmpF;

    // 2. Layered geo evolution
    const bStr = opts.brushStrength || 0;
    const bRad = Math.max(0.45, opts.brushRadius || 1.25);
    const bKind = opts.brushKind || 0;
    const bx = opts.brushX || 0, bz = opts.brushZ || 0;
    const rainRate = opts.rainRate || 0;
    const eruptRate = opts.eruptRate || 0;
    const springRate = opts.springRate ?? 0.55;
    const tNow = opts.time || 0;

    for (let iz = 0; iz < N; iz++) {
      const wz = (iz / (N - 1) - 0.5) * WORLD_SIZE;
      for (let ix = 0; ix < N; ix++) {
        const wx = (ix / (N - 1) - 0.5) * WORLD_SIZE;
        const o = (iz * N + ix) * 4;
        const oL = idxClamped(ix - 1, iz), oR = idxClamped(ix + 1, iz);
        const oT = idxClamped(ix, iz - 1), oB = idxClamped(ix, iz + 1);

        let rock = geo[o], soil = geo[o + 1], mud = geo[o + 2], water = geo[o + 3];
        let lava = dyn[o], veg = dyn[o + 1];

        const inFlow = flux[oL + 1] + flux[oR] + flux[oT + 3] + flux[oB + 2];
        const outFlow = flux[o] + flux[o + 1] + flux[o + 2] + flux[o + 3];
        water = Math.max(0, water + (inFlow - outFlow) * dt);

        const rawVx = 0.5 * ((flux[oL + 1] - flux[o]) + (flux[o + 1] - flux[oR]));
        const rawVz = 0.5 * ((flux[oT + 3] - flux[o + 2]) + (flux[o + 3] - flux[oB + 2]));
        const invD = 1 / Math.max(0.04, water + 0.03);
        const vx = lerp(dyn[o + 2], clamp(rawVx * invD * 0.55, -6, 6), 0.42);
        const vz = lerp(dyn[o + 3], clamp(rawVz * invD * 0.55, -6, 6), 0.42);
        const speed = Math.hypot(vx, vz);

        const sC = rock + soil + mud;
        const sL = geo[oL] + geo[oL + 1] + geo[oL + 2];
        const sR = geo[oR] + geo[oR + 1] + geo[oR + 2];
        const sT = geo[oT] + geo[oT + 1] + geo[oT + 2];
        const sB = geo[oB] + geo[oB + 1] + geo[oB + 2];
        const slope = Math.hypot((sR - sL) / (2 * dx), (sB - sT) / (2 * dx));

        let sedAct = 0;
        const adjWaterPre = Math.max(geo[oL + 3], geo[oR + 3], geo[oT + 3], geo[oB + 3]);
        if (mudOn) {
          const wetFlow = clamp((water - 0.014) / 0.06, 0, 1) * clamp((speed - 0.05) / 0.25, 0, 1);
          const shear = speed * wetFlow * (0.26 + Math.min(2.2, slope));
          const mobilize = Math.min(soil * 0.20, shear * dt * 0.36);
          soil -= mobilize;
          mud += mobilize;
          sedAct += mobilize * 40;

          const oTL = idxClamped(ix - 1, iz - 1), oTR = idxClamped(ix + 1, iz - 1);
          const oBL = idxClamped(ix - 1, iz + 1), oBR = idxClamped(ix + 1, iz + 1);
          const sTL = geo[oTL] + geo[oTL + 1] + geo[oTL + 2];
          const sTR = geo[oTR] + geo[oTR + 1] + geo[oTR + 2];
          const sBL = geo[oBL] + geo[oBL + 1] + geo[oBL + 2];
          const sBR = geo[oBR] + geo[oBR + 1] + geo[oBR + 2];

          const mudMob = clamp((Math.max(water, adjWaterPre * 0.55) + mud * 0.25 - 0.010) / 0.045, 0, 1);
          const mudRate = clamp(dt * 3.8, 0, 0.13) * mudMob;
          const mudThresh = 0.014;
          const pairMud = (sN, mN, wFrac, rate) => {
            const diff = sN - sC;
            return diff > 0
              ? Math.min(mN * wFrac, Math.max(0, diff - mudThresh) * rate)
              : -Math.min(mud * wFrac, Math.max(0, -diff - mudThresh) * rate);
          };
          const dMud =
            pairMud(sL, geo[oL + 2], 0.12, mudRate) +
            pairMud(sR, geo[oR + 2], 0.12, mudRate) +
            pairMud(sT, geo[oT + 2], 0.12, mudRate) +
            pairMud(sB, geo[oB + 2], 0.12, mudRate) +
            pairMud(sTL, geo[oTL + 2], 0.08, mudRate * 0.72) +
            pairMud(sTR, geo[oTR + 2], 0.08, mudRate * 0.72) +
            pairMud(sBL, geo[oBL + 2], 0.08, mudRate * 0.72) +
            pairMud(sBR, geo[oBR + 2], 0.08, mudRate * 0.72);
          const advIn = (flux[oL + 1] * geo[oL + 2] + flux[oR] * geo[oR + 2] + flux[oT + 3] * geo[oT + 2] + flux[oB + 2] * geo[oB + 2]) * dt * 0.18;
          const advOut = outFlow * mud * dt * 0.18;
          mud = clamp(mud + dMud + clamp(advIn - advOut, -mud * 0.35, 0.08), 0, 2.2);
          sedAct += Math.abs(dMud) * 25;

          if (water < 0.018 && adjWaterPre < 0.028 && mud > 0.002) {
            const drySettle = mud * Math.min(1, dt * 0.65);
            mud -= drySettle;
            soil += drySettle;
          } else if (speed < 0.30 && mud > 0.012 && slope < 0.30) {
            const settle = mud * dt * 0.22;
            mud -= settle;
            soil += settle;
          }

          const talus = dx * 0.62; // [H] demo-tuned repose ratio
          const repRate = clamp(dt * 3.4, 0, 0.11);
          const pairSoil = (sN, yN, wFrac, tLim, rate) => {
            const diff = sN - sC;
            return diff > 0
              ? Math.min(yN * wFrac, Math.max(0, diff - tLim) * rate)
              : -Math.min(soil * wFrac, Math.max(0, -diff - tLim) * rate);
          };
          const dSoil =
            pairSoil(sL, geo[oL + 1], 0.10, talus, repRate) +
            pairSoil(sR, geo[oR + 1], 0.10, talus, repRate) +
            pairSoil(sT, geo[oT + 1], 0.10, talus, repRate) +
            pairSoil(sB, geo[oB + 1], 0.10, talus, repRate) +
            pairSoil(sTL, geo[oTL + 1], 0.07, talus * 1.414, repRate * 0.72) +
            pairSoil(sTR, geo[oTR + 1], 0.07, talus * 1.414, repRate * 0.72) +
            pairSoil(sBL, geo[oBL + 1], 0.07, talus * 1.414, repRate * 0.72) +
            pairSoil(sBR, geo[oBR + 1], 0.07, talus * 1.414, repRate * 0.72);
          soil = Math.max(0, soil + dSoil);
        } else {
          if (mud > 0) {
            const harden = mud * Math.min(1, dt * 6);
            soil += harden;
            mud -= harden;
          }
          // [H] Raw grid incision cuts crisp slot canyons & steep banks when viscous mud is OFF
          const axisFlux = Math.max(flux[o], flux[o + 1], flux[o + 2], flux[o + 3]);
          const carve = Math.min(soil * 0.55, axisFlux * dt * 0.92 * (0.45 + Math.min(3.2, slope)));
          const bankDep = Math.max(0, (Math.max(flux[oL + 1], flux[oR], flux[oT + 3], flux[oB + 2]) - axisFlux) * dt * 0.38);
          soil = clamp(soil - carve + (soil > 0.02 ? bankDep : 0), 0, 5.5);
          sedAct += carve * 55;
        }

        // Viscous molten lava
        const lvC = sC + lava;
        const lvRate = clamp(dt * 1.95, 0, 0.10);
        const lvYield = 0.02;
        const pairLava = (sN, lN) => {
          const diff = (sN + lN) - lvC;
          return diff > 0
            ? Math.min(lN * 0.15, Math.max(0, diff - lvYield) * lvRate)
            : -Math.min(lava * 0.15, Math.max(0, -diff - lvYield) * lvRate);
        };
        lava = clamp(lava + pairLava(sL, dyn[oL]) + pairLava(sR, dyn[oR]) + pairLava(sT, dyn[oT]) + pairLava(sB, dyn[oB]), 0, 3.5);

        // Lava meets water -> solid basalt rock + steam burst
        const adjWater = Math.max(geo[oL + 3], geo[oR + 3], geo[oT + 3], geo[oB + 3]);
        const contactWater = Math.max(water, adjWater * 0.55);
        let steam = Math.max(0, aux[o] - dt * 0.85);
        let freshBasalt = aux[o + 1];
        if (lava > 0.004 && contactWater > 0.006) {
          const cool = Math.min(lava, contactWater * 1.5) * Math.min(1, dt * 6.5);
          lava = Math.max(0, lava - cool);
          water = Math.max(0, water - cool * 0.72);
          rock = Math.min(6.5, rock + cool * 0.94);
          steam = Math.min(1, steam + cool * 24);
          freshBasalt = Math.min(1, freshBasalt + cool * 12);
        } else if (lava > 0.003 && lava < 0.032) {
          const crust = lava * dt * 0.16;
          lava -= crust;
          rock = Math.min(6.5, rock + crust * 0.90);
          freshBasalt = Math.min(1, freshBasalt + crust * 5);
        }
        freshBasalt = Math.max(0, freshBasalt * (1 - dt * 0.012));

        // Vegetation growth / lava burn
        const wetness = clamp(Math.max(aux[o + 3] * (1 - dt * 0.045), clamp(water * 3.8 + mud * 2.6 + adjWater * 1.6, 0, 1)), 0, 1);
        if (lava > 0.006) veg = Math.max(0, veg - dt * (3.5 + lava * 14));
        else if (water > 0.20 || sC < SEA_LEVEL + 0.04) veg = Math.max(0, veg - dt * 0.42);
        else if (soil > 0.08 && slope < 0.78 && freshBasalt < 0.35) {
          veg = Math.min(1, veg + dt * (0.12 + wetness * 0.34) * clamp(soil * (0.55 + wetness * 0.85) + mud * 0.9, 0, 1));
        }

        // Springs, volcano & monsoon
        const dSp = Math.hypot(wx - SPRING_POS[0], wz - SPRING_POS[1]);
        if (dSp < 0.78 && springRate > 0) water += springRate * (1 - dSp / 0.78) * dt;

        const dVo = Math.hypot(wx - VOLCANO_POS[0], wz - VOLCANO_POS[1]);
        if (dVo < 0.82) {
          const wv = 1 - dVo / 0.82;
          const targetLava = 0.36 * wv;
          if (lava < targetLava) lava += (targetLava - lava) * dt * 1.4;
          if (eruptRate > 0.001) lava += eruptRate * wv * dt;
        }
        if (rainRate > 0.001 && sC > SEA_LEVEL + 0.18) {
          const drop = 0.65 + 0.35 * Math.abs(Math.sin(ix * 12.9898 + iz * 78.233 + tNow * 9.3));
          water += rainRate * drop * dt;
        }

        // Interactive sculpting brush
        if (Math.abs(bStr) > 0.0005) {
          const bd = Math.hypot(wx - bx, wz - bz);
          if (bd < bRad) {
            const fall = Math.pow(1 - bd / bRad, 1.5);
            if (bKind === 0) {
              if (bStr > 0) {
                soil = Math.min(5.2, soil + bStr * fall * dt * 2.55);
                if (mudOn) mud = Math.min(2.2, mud + bStr * fall * dt * 0.85);
              } else {
                const rem = -bStr * fall * dt * 2.5;
                const tm = Math.min(mud, rem); mud -= tm;
                const ts = Math.min(soil, rem - tm); soil -= ts;
                rock = Math.max(0.06, rock - (rem - tm - ts) * 0.45);
              }
            } else if (bKind === 1) {
              water = clamp(water + bStr * fall * dt * (bStr > 0 ? 1.45 : 2.8), 0, 1.6);
            } else if (bKind === 2) {
              if (bStr > 0) {
                lava = Math.min(3.2, lava + bStr * fall * dt * 2.2);
                veg = Math.max(0, veg - fall * dt * 5.0);
              } else {
                const cool = Math.min(lava, -bStr * fall * dt * 3.0);
                lava -= cool; rock = Math.min(6.5, rock + cool * 0.9);
                steam = Math.min(1, steam + cool * 15);
                freshBasalt = Math.min(1, freshBasalt + cool * 10);
              }
            }
          }
        }

        // Perimeter ocean relaxation
        const rNorm = Math.hypot(wx, wz) / (WORLD_SIZE * 0.5);
        if (rNorm > 0.88 || ix <= 1 || iz <= 1 || ix >= N - 2 || iz >= N - 2) {
          const targetW = Math.max(0, SEA_LEVEL - (rock + soil + mud));
          water = lerp(water, targetW, Math.min(1, dt * 6));
          lava *= Math.max(0, 1 - dt * 5);
          mud *= Math.max(0, 1 - dt * 1.2);
        } else if (sC > SEA_LEVEL + 0.05) {
          water = Math.max(0, water - dt * 0.0085);
        }

        geoNext[o] = clamp(rock, 0.05, 6.5);
        geoNext[o + 1] = clamp(soil, 0, 5.5);
        geoNext[o + 2] = clamp(mud, 0, 3.5);
        geoNext[o + 3] = clamp(water, 0, 3.8);

        dynNext[o] = clamp(lava, 0, 3.5);
        dynNext[o + 1] = clamp(veg, 0, 1);
        dynNext[o + 2] = vx;
        dynNext[o + 3] = vz;

        aux[o] = steam;
        aux[o + 1] = freshBasalt;
        aux[o + 2] = lerp(aux[o + 2], clamp(sedAct, 0, 1), 0.25);
        aux[o + 3] = wetness;
      }
    }

    const tg = geo; geo = geoNext; geoNext = tg;
    const td = dyn; dyn = dynNext; dynNext = td;
  }

  let tickCount = 0;
  function step(substeps, dt, opts) {
    for (let s = 0; s < substeps; s++) stepOnce(dt, opts);
    if (++tickCount % 3 === 0) updateMetrics();
  }

  function sampleAtWorld(wx, wz) {
    const u = clamp((wx / WORLD_SIZE + 0.5) * (N - 1), 0, N - 1.001);
    const v = clamp((wz / WORLD_SIZE + 0.5) * (N - 1), 0, N - 1.001);
    const x0 = Math.floor(u), z0 = Math.floor(v);
    const x1 = Math.min(N - 1, x0 + 1), z1 = Math.min(N - 1, z0 + 1);
    const fx = u - x0, fz = v - z0;
    const i00 = (z0 * N + x0) * 4, i10 = (z0 * N + x1) * 4;
    const i01 = (z1 * N + x0) * 4, i11 = (z1 * N + x1) * 4;
    const bi = (arr, c) => {
      const a = arr[i00 + c] * (1 - fx) + arr[i10 + c] * fx;
      const b = arr[i01 + c] * (1 - fx) + arr[i11 + c] * fx;
      return a * (1 - fz) + b * fz;
    };
    const solidH = bi(geo, 0) + bi(geo, 1) + bi(geo, 2);
    const water = bi(geo, 3);
    const lava = bi(dyn, 0);
    const mud = bi(geo, 2);
    const veg = bi(dyn, 1);
    const oL = idxClamped(x0 - 1, z0), oR = idxClamped(x0 + 1, z0);
    const oT = idxClamped(x0, z0 - 1), oB = idxClamped(x0, z0 + 1);
    const hL = geo[oL] + geo[oL + 1] + geo[oL + 2];
    const hR = geo[oR] + geo[oR + 1] + geo[oR + 2];
    const hT = geo[oT] + geo[oT + 1] + geo[oT + 2];
    const hB = geo[oB] + geo[oB + 1] + geo[oB + 2];
    const slope = Math.hypot(hR - hL, hB - hT) / (2 * dx);
    return { solidH, surfaceH: solidH + water + lava, water, lava, mud, veg, slope };
  }

  reset();
  return {
    N,
    cells,
    metrics,
    get geo() { return geo; },
    get dyn() { return dyn; },
    get aux() { return aux; },
    reset,
    step,
    sampleAtWorld,
  };
}

// ============================================================================
// WEBGL2 FALLBACK RENDERER (continuous 48x48 terrain + slice cap + 3D props + ring)
// ============================================================================

const GL_SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uClinical;
out vec4 fragColor;
vec3 evalSky(vec2 uv, float clinical) {
  vec3 deepSea    = mix(vec3(0.05, 0.25, 0.48), vec3(0.020, 0.048, 0.095), clinical);
  vec3 midSea     = mix(vec3(0.10, 0.42, 0.68), vec3(0.024, 0.058, 0.112), clinical);
  vec3 skyHorizon = mix(vec3(0.46, 0.72, 0.88), vec3(0.030, 0.072, 0.135), clinical);
  vec3 zenith     = mix(vec3(0.18, 0.52, 0.84), vec3(0.014, 0.032, 0.070), clinical);
  vec3 col = mix(deepSea, midSea, smoothstep(0.06, 0.48, uv.y));
  col = mix(col, skyHorizon, smoothstep(0.42, 0.72, uv.y));
  col = mix(col, zenith, smoothstep(0.70, 1.0, uv.y));
  float sunD = length((uv - vec2(0.83, 0.86)) * vec2(1.25, 1.0));
  vec3 sunWarm = vec3(1.0, 0.84, 0.50) * exp(-sunD * 3.4) * 0.44
               + vec3(1.0, 0.96, 0.84) * exp(-sunD * 14.0) * 0.52;
  vec3 horizGold = vec3(1.0, 0.84, 0.58) * exp(-abs(uv.y - 0.70) * 9.0) * 0.16;
  float cloudBand = smoothstep(0.72, 0.86, uv.y) * smoothstep(0.99, 0.86, uv.y);
  float cloudWisp = smoothstep(0.28, 0.84, sin(uv.x * 7.2 + 0.7) * cos(uv.x * 3.1 - uv.y * 5.2) * 0.5 + 0.5);
  col += (sunWarm + horizGold + vec3(0.24, 0.25, 0.26) * cloudBand * cloudWisp * 0.48) * (1.0 - clinical * 0.90);
  return clamp(col, 0.0, 1.0);
}
void main() {
  fragColor = vec4(evalSky(vUv, uClinical), 1.0);
}
`;

const GL_TERRAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec4 aGeo;
layout(location=3) in vec4 aDyn;
layout(location=4) in vec4 aAux;
uniform mat4 uViewProj;
out vec3 vPos; out vec3 vNorm; out vec4 vGeo; out vec4 vDyn; out vec4 vAux;
void main() {
  vPos = aPos; vNorm = aNorm; vGeo = aGeo; vDyn = aDyn; vAux = aAux;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const GL_TERRAIN_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNorm; in vec4 vGeo; in vec4 vDyn; in vec4 vAux;
uniform vec3 uCamPos;
uniform vec3 uLightDir;
uniform vec4 uFlags; // x = xray, y = sliceActive, z = sliceZ, w = time
uniform vec4 uViewInfo; // x = sea, y = worldSize, z = viewW, w = viewH
out vec4 fragColor;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3(0.0), vec3(1.0));
}
vec3 evalSky(vec2 uv, float clinical) {
  vec3 deepSea    = mix(vec3(0.05, 0.25, 0.48), vec3(0.020, 0.048, 0.095), clinical);
  vec3 midSea     = mix(vec3(0.10, 0.42, 0.68), vec3(0.024, 0.058, 0.112), clinical);
  vec3 skyHorizon = mix(vec3(0.46, 0.72, 0.88), vec3(0.030, 0.072, 0.135), clinical);
  vec3 zenith     = mix(vec3(0.18, 0.52, 0.84), vec3(0.014, 0.032, 0.070), clinical);
  vec3 col = mix(deepSea, midSea, smoothstep(0.06, 0.48, uv.y));
  col = mix(col, skyHorizon, smoothstep(0.42, 0.72, uv.y));
  col = mix(col, zenith, smoothstep(0.70, 1.0, uv.y));
  float sunD = length((uv - vec2(0.83, 0.86)) * vec2(1.25, 1.0));
  vec3 sunWarm = vec3(1.0, 0.84, 0.50) * exp(-sunD * 3.4) * 0.44
               + vec3(1.0, 0.96, 0.84) * exp(-sunD * 14.0) * 0.52;
  vec3 horizGold = vec3(1.0, 0.84, 0.58) * exp(-abs(uv.y - 0.70) * 9.0) * 0.16;
  float cloudBand = smoothstep(0.72, 0.86, uv.y) * smoothstep(0.99, 0.86, uv.y);
  float cloudWisp = smoothstep(0.28, 0.84, sin(uv.x * 7.2 + 0.7) * cos(uv.x * 3.1 - uv.y * 5.2) * 0.5 + 0.5);
  col += (sunWarm + horizGold + vec3(0.24, 0.25, 0.26) * cloudBand * cloudWisp * 0.48) * (1.0 - clinical * 0.90);
  return clamp(col, 0.0, 1.0);
}
float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  float sliceRim = 0.0;
  if (uFlags.y > 0.5) {
    float sd = vPos.z - uFlags.z;
    if (sd > 0.015) discard;
    sliceRim = exp(-abs(sd) * 18.0);
  }
  float rock = vGeo.x, soil = vGeo.y, mud = vGeo.z, water = vGeo.w;
  float lava = vDyn.x, veg = vDyn.y, speed = length(vDyn.zw);
  float steam = vAux.x, freshBasalt = vAux.y, sedFlux = vAux.z, wetness = vAux.w;
  float t = uFlags.w, uSea = uViewInfo.x, halfW = uViewInfo.y * 0.5;
  vec2 screenUv = gl_FragCoord.xy / max(vec2(1.0), uViewInfo.zw);
  float clinical = max(uFlags.x, uFlags.y * 0.55);
  vec3 skyBg = evalSky(screenUv, clinical);
  float edgeBox = max(abs(vPos.x), abs(vPos.z)) / halfW;
  float edgeRad = length(vPos.xz) / halfW;
  float rFade = smoothstep(0.74, 0.99, max(edgeBox, edgeRad * 0.94));

  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vPos);
  vec3 L = normalize(uLightDir);
  float solidY = rock + soil + mud + lava;
  float slopeVal = length(N.xz) / max(0.08, N.y);
  float contour = 1.0 - smoothstep(0.0, 0.050, abs(fract(solidY * 3.0 + 0.5) - 0.5));

  if (uFlags.x > 0.5) {
    float baseSlope = 1.0 - N.y;
    vec3 xCol = vec3(0.045, 0.068, 0.115) * (0.75 + 0.5 * N.y);
    xCol += vec3(0.06, 0.14, 0.22) * contour * 0.55;
    xCol = mix(xCol, vec3(0.82, 0.24, 0.34), smoothstep(0.28, 0.68, baseSlope) * 0.65);
    float mudGlow = clamp(mud * 5.2 + sedFlux * 0.85, 0.0, 1.0);
    xCol = mix(xCol, vec3(0.98, 0.74, 0.16), mudGlow * 0.88);
    float flowMag = clamp(speed * 0.75, 0.0, 1.0) * smoothstep(0.008, 0.06, water);
    float pulse = 0.5 + 0.5 * sin(dot(vPos.xz, normalize(vDyn.zw + vec2(0.001, 0.0))) * 12.0 - t * 9.0);
    xCol += vec3(0.10, 0.86, 1.0) * flowMag * (0.65 + 0.65 * pulse);
    xCol += vec3(0.03, 0.18, 0.30) * smoothstep(0.02, 0.35, water);
    xCol = mix(xCol, vec3(0.55, 0.48, 0.92), clamp(freshBasalt * 0.85, 0.0, 0.75));
    float lavaGlow = clamp(lava * 5.0, 0.0, 1.0);
    xCol = mix(xCol, vec3(1.0, 0.32, 0.08) + vec3(0.4, 0.35, 0.0) * lavaGlow, lavaGlow);
    xCol += vec3(0.35, 0.92, 1.0) * sliceRim * 0.6;
    fragColor = vec4(mix(clamp(xCol, 0.0, 1.0), skyBg, rFade), 1.0);
    return;
  }

  float detailN = vnoise(vPos.xz * 3.6);
  float microN = vnoise(vPos.xz * 12.5);
  float strata = 0.86 + 0.14 * sin(solidY * 22.0 + vPos.x * 1.6 + detailN * 1.8);
  float basaltFactor = clamp(freshBasalt * 1.25 + smoothstep(0.32, 0.72, slopeVal) * 0.75, 0.0, 1.0);
  vec3 matCol = mix(vec3(0.11, 0.098, 0.092) * strata, vec3(0.046, 0.050, 0.062) * (0.88 + 0.26 * detailN) * strata, basaltFactor);
  float rough = mix(0.62, 0.38, basaltFactor);
  vec3 emissive = vec3(0.0);
  if (freshBasalt > 0.08 && lava < 0.030) {
    float c1 = abs(sin(vPos.x * 13.5 + vPos.z * 9.0 + detailN * 3.2));
    float c2 = abs(cos(vPos.z * 15.5 - vPos.x * 8.2 - detailN * 2.6));
    float crack = smoothstep(0.84, 0.985, max(1.0 - c1, 1.0 - c2));
    float emberPulse = 0.85 + 0.15 * sin(t * 3.6 + vPos.x * 2.4 - vPos.z * 2.1);
    vec3 crackCol = mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.90, 0.45), crack * 0.65);
    emissive += crackCol * 2.6 * crack * smoothstep(0.08, 0.72, freshBasalt) * emberPulse;
  }
  float cliffExpose = smoothstep(0.36, 0.80, slopeVal);
  float soilMask = smoothstep(0.025, 0.20, soil) * (1.0 - cliffExpose * 0.84) * (1.0 - smoothstep(0.45, 0.85, freshBasalt) * 0.78);
  float beachMask = smoothstep(uSea + 0.32, uSea - 0.03, solidY);
  vec3 dryTerra = vec3(0.42, 0.175, 0.064) * (0.90 + 0.20 * microN);
  vec3 wetSienna = vec3(0.18, 0.075, 0.032) * (0.90 + 0.18 * detailN);
  vec3 beachSand = vec3(0.78, 0.60, 0.27) * (0.92 + 0.14 * microN) * mix(1.0, 0.76, wetness * 0.55);
  vec3 soilCol = mix(mix(dryTerra, wetSienna, wetness * 0.72), beachSand, beachMask * 0.90);
  matCol = mix(matCol, soilCol, soilMask);
  rough = mix(rough, mix(0.76, 0.24, wetness * 0.75), soilMask);

  float vegMask = clamp(veg * (1.0 - cliffExpose * 0.88) * smoothstep(uSea + 0.07, uSea + 0.24, solidY), 0.0, 1.0);
  float canopyN = 0.55 * vnoise(vPos.xz * 7.8) + 0.45 * microN;
  vec3 vegCol = mix(vec3(0.036, 0.21, 0.046), vec3(0.165, 0.48, 0.072), smoothstep(0.16, 0.84, canopyN));
  matCol = mix(matCol, vegCol, vegMask * 0.96);
  rough = mix(rough, 0.78, vegMask);

  float mudMask = smoothstep(0.025, 0.13, mud);
  vec3 mudCol = mix(vec3(0.40, 0.165, 0.060), vec3(0.19, 0.082, 0.034), clamp(wetness * 0.85 + 0.20, 0.0, 1.0)) * (0.88 + 0.24 * detailN);
  matCol = mix(matCol, mudCol, mudMask * 0.96);
  rough = mix(rough, 0.16, mudMask);
  matCol = mix(matCol, matCol * 0.86, contour * 0.14 * (1.0 - smoothstep(0.02, 0.10, water)));

  float lavaMask = smoothstep(0.005, 0.040, lava);
  if (lavaMask > 0.01) {
    float flowWarp = vnoise(vPos.xz * 4.8 - vec2(t * 0.48, t * 0.36));
    float crustPattern = vnoise(vPos.xz * 10.5 + vec2(flowWarp * 2.2, -t * 0.62));
    float coreHeat = clamp(lava * 3.8, 0.0, 1.0) * (0.88 + 0.12 * sin(t * 4.8 + vPos.x * 3.2 - vPos.z * 2.8));
    float crustRidge = smoothstep(0.60, 0.86, crustPattern) * (1.0 - coreHeat * 0.54);
    vec3 magmaCore = mix(vec3(2.4, 0.58, 0.05), vec3(4.2, 2.55, 0.58), smoothstep(0.18, 0.88, coreHeat));
    matCol = mix(matCol, vec3(0.045, 0.016, 0.010), lavaMask);
    emissive = mix(emissive, magmaCore * (1.0 - crustRidge * 0.78), lavaMask * (0.68 + 0.32 * coreHeat));
    rough = mix(rough, 0.28, lavaMask);
  }

  float ndl = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), mix(18.0, 108.0, 1.0 - rough)) * (1.0 - rough) * (0.56 + 0.46 * mudMask);
  vec3 amb = mix(vec3(0.11, 0.21, 0.34), vec3(0.30, 0.48, 0.66), N.y * 0.5 + 0.5);
  vec3 bounce = vec3(0.11, 0.085, 0.052) * (1.0 - N.y);
  vec3 lit = matCol * (amb + bounce + vec3(2.05, 1.82, 1.44) * ndl) + vec3(1.0, 0.96, 0.86) * spec + emissive;

  if (water > 0.005) {
    float wAlpha = smoothstep(0.005, 0.048, water);
    float rip = sin(vPos.x * 5.2 + t * 2.6) * cos(vPos.z * 4.8 - t * 2.2);
    vec3 Nw = normalize(vec3(rip * 0.045, 1.0, -rip * 0.045));
    float fresnel = pow(1.0 - max(dot(Nw, V), 0.0), 3.4);
    float depthTint = smoothstep(0.02, 0.58, water);
    vec3 waterCol = mix(vec3(0.028, 0.52, 0.58), vec3(0.012, 0.105, 0.32), depthTint);
    waterCol = mix(waterCol, vec3(0.32, 0.19, 0.085), clamp(mud * 2.4 + sedFlux * 0.32, 0.0, 0.48));
    float causA = sin(vPos.x * 9.5 + t * 2.2) * cos(vPos.z * 9.2 - t * 1.9);
    float causB = sin((vPos.x + vPos.z) * 7.8 - t * 2.6);
    float caustics = pow(clamp(0.5 + 0.5 * causA * causB, 0.0, 1.0), 3.0) * (1.0 - depthTint) * 0.38;
    float wSpec = pow(max(dot(Nw, normalize(L + V)), 0.0), 112.0) * 1.85;
    float surfPhase = sin(t * 2.9 - water * 40.0 + vPos.x * 2.1 + vPos.z * 2.3);
    float surfEdge = smoothstep(0.082, 0.010, water) * smoothstep(0.002, 0.012, water);
    float surfWave2 = smoothstep(0.068, 0.036, water) * smoothstep(0.018, 0.036, water) * smoothstep(0.15, 0.85, surfPhase);
    float foam = clamp(surfEdge * (0.68 + 0.32 * surfPhase) + surfWave2 * 0.62 + clamp((speed - 0.95) * 0.28, 0.0, 0.45), 0.0, 0.95);
    vec3 wLit = mix(lit, (waterCol + vec3(0.18, 0.52, 0.54) * caustics) * (0.46 + 1.05 * max(dot(Nw, L), 0.0)), clamp(0.36 + depthTint * 0.58, 0.0, 0.94));
    vec3 wFinal = mix(wLit, vec3(0.34, 0.64, 0.86), fresnel * 0.46) + vec3(1.0, 0.97, 0.88) * wSpec + vec3(1.05, 1.08, 1.12) * foam * 0.82;
    lit = mix(lit, wFinal, wAlpha);
  }

  if (steam > 0.04) {
    lit = mix(lit, vec3(1.05, 1.08, 1.12), clamp(steam * 0.55, 0.0, 0.62));
  }
  lit += vec3(0.25, 0.90, 1.0) * sliceRim * 0.55;
  vec3 srgb = pow(aces(lit), vec3(1.0 / 2.2));
  fragColor = vec4(mix(srgb, skyBg, rFade), 1.0);
}
`;

const GL_SIMPLE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec4 aCol;
uniform mat4 uViewProj;
out vec3 vPos; out vec3 vNorm; out vec4 vCol;
void main() {
  vPos = aPos; vNorm = aNorm; vCol = aCol;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const GL_SIMPLE_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNorm; in vec4 vCol;
uniform vec3 uLightDir;
uniform vec4 uSlice; // x = active, y = sliceZ, z = unlit (0/1)
out vec4 fragColor;
void main() {
  if (uSlice.x > 0.5 && vPos.z > uSlice.y + 0.03) discard;
  if (uSlice.z > 0.5 || vNorm.y > 1.5) { fragColor = vCol; return; }
  float ndl = max(dot(normalize(vNorm), normalize(uLightDir)), 0.0);
  vec3 lit = vCol.rgb * (vec3(0.42, 0.48, 0.56) + vec3(0.92, 0.84, 0.72) * ndl);
  fragColor = vec4(clamp(lit, 0.0, 1.0), vCol.a);
}
`;

function createWebGlFallbackRenderer(gl, cpuSim) {
  const [skyProg, terProg, simpProg] = linkPrograms(gl, [
    [FULL_VS, GL_SKY_FS],
    [GL_TERRAIN_VS, GL_TERRAIN_FS],
    [GL_SIMPLE_VS, GL_SIMPLE_FS],
  ]);

  const N = cpuSim.N;
  const emptyVao = gl.createVertexArray();

  // Terrain mesh buffers (18 floats/vert: pos3 + norm3 + geo4 + dyn4 + aux4)
  const STRIDE_F = 18;
  const terVerts = new Float32Array(N * N * STRIDE_F);
  const terIdx = new Uint16Array((N - 1) * (N - 1) * 6);
  {
    let k = 0;
    for (let iz = 0; iz < N - 1; iz++) {
      for (let ix = 0; ix < N - 1; ix++) {
        const a = iz * N + ix, b = (iz + 1) * N + ix, c = iz * N + ix + 1, d = (iz + 1) * N + ix + 1;
        terIdx[k++] = a; terIdx[k++] = b; terIdx[k++] = c;
        terIdx[k++] = c; terIdx[k++] = b; terIdx[k++] = d;
      }
    }
  }
  const terVao = gl.createVertexArray();
  const terVbo = gl.createBuffer();
  const terIbo = gl.createBuffer();
  gl.bindVertexArray(terVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, terVbo);
  gl.bufferData(gl.ARRAY_BUFFER, terVerts.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, terIbo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, terIdx, gl.STATIC_DRAW);
  const strideB = STRIDE_F * 4;
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, strideB, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, strideB, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, strideB, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, strideB, 40);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, strideB, 56);

  // Dynamic batched buffer for slice cap, 3D props & rings (10 floats/vert: pos3 + norm3 + rgba4)
  const MAX_SIMP_VERTS = 48000;
  const simpData = new Float32Array(MAX_SIMP_VERTS * 10);
  const simpVao = gl.createVertexArray();
  const simpVbo = gl.createBuffer();
  gl.bindVertexArray(simpVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, simpVbo);
  gl.bufferData(gl.ARRAY_BUFFER, simpData.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 24);
  gl.bindVertexArray(null);

  const U = {
    skyClin: gl.getUniformLocation(skyProg, "uClinical"),
    tVP: gl.getUniformLocation(terProg, "uViewProj"),
    tCam: gl.getUniformLocation(terProg, "uCamPos"),
    tL: gl.getUniformLocation(terProg, "uLightDir"),
    tFlags: gl.getUniformLocation(terProg, "uFlags"),
    tView: gl.getUniformLocation(terProg, "uViewInfo"),
    sVP: gl.getUniformLocation(simpProg, "uViewProj"),
    sL: gl.getUniformLocation(simpProg, "uLightDir"),
    sSlice: gl.getUniformLocation(simpProg, "uSlice"),
  };

  const CUBE_FACES = [
    [[-0.5, 1, 0.5], [0.5, 1, 0.5], [0.5, 1, -0.5], [-0.5, 1, -0.5], [0, 1, 0]],
    [[-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5], [0, 0, 1]],
    [[0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5], [0, 0, -1]],
    [[0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5], [1, 0, 0]],
    [[-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5], [-1, 0, 0]],
  ];

  function pushVert(out, vc, x, y, z, nx, ny, nz, r, g, b, a) {
    if (vc >= MAX_SIMP_VERTS) return vc;
    const o = vc * 10;
    out[o] = x; out[o + 1] = y; out[o + 2] = z;
    out[o + 3] = nx; out[o + 4] = ny; out[o + 5] = nz;
    out[o + 6] = r; out[o + 7] = g; out[o + 8] = b; out[o + 9] = a;
    return vc + 1;
  }

  function appendPropInstances(propData, propCount) {
    let vc = 0;
    for (let i = 0; i < propCount; i++) {
      const f = i * 12;
      const ox = propData[f], oy = propData[f + 1], oz = propData[f + 2], yaw = propData[f + 3];
      const sx = propData[f + 4], sy = propData[f + 5], sz = propData[f + 6], kind = propData[f + 7];
      const r = propData[f + 8], g = propData[f + 9], b = propData[f + 10], a = propData[f + 11];
      const cy = Math.cos(yaw), syw = Math.sin(yaw);
      const isPy = kind > 0.5 && kind < 1.5;
      const isEm = kind > 1.5 && kind < 2.5;
      const isTree = kind >= 2.5 && kind < 3.5;
      const isTrunk = kind >= 3.5 && kind < 4.5;
      const isBoat = kind >= 4.5;
      for (const [p0, p1, p2, p3, nm] of CUBE_FACES) {
        const xform = (p) => {
          let lx = p[0], ly = p[1], lz = p[2];
          if (isPy && ly > 0.5) {
            lx *= 0.06; lz *= 0.06;
          } else if (isTree) {
            const t = ly > 0.5 ? 0.36 : 0.96;
            lx *= t; lz *= t;
          } else if (isTrunk) {
            const t = lerp(1.05, 0.48, ly);
            lx = lx * t + Math.sin(ly * Math.PI * 0.5) * 0.42;
            lz *= t;
          } else if (isBoat) {
            const flare = lerp(0.68, 1.08, ly);
            const endTaper = lerp(0.56, 1.0, 1.0 - Math.abs(lz) * 1.15);
            lx *= flare * endTaper;
            if (ly > 0.5) ly += 0.14 * Math.abs(lz);
          }
          lx *= sx; ly *= sy; lz *= sz;
          return [ox + lx * cy + lz * syw, oy + ly, oz - lx * syw + lz * cy];
        };
        const q0 = xform(p0), q1 = xform(p1), q2 = xform(p2), q3 = xform(p3);
        const nx = isEm ? 0 : nm[0] * cy + nm[2] * syw;
        const ny = isEm ? 2.0 : (isPy ? 0.68 : isTree ? 0.78 : nm[1]);
        const nz = isEm ? 0 : -nm[0] * syw + nm[2] * cy;
        vc = pushVert(simpData, vc, q0[0], q0[1], q0[2], nx, ny, nz, r, g, b, a);
        vc = pushVert(simpData, vc, q1[0], q1[1], q1[2], nx, ny, nz, r, g, b, a);
        vc = pushVert(simpData, vc, q2[0], q2[1], q2[2], nx, ny, nz, r, g, b, a);
        vc = pushVert(simpData, vc, q0[0], q0[1], q0[2], nx, ny, nz, r, g, b, a);
        vc = pushVert(simpData, vc, q2[0], q2[1], q2[2], nx, ny, nz, r, g, b, a);
        vc = pushVert(simpData, vc, q3[0], q3[1], q3[2], nx, ny, nz, r, g, b, a);
      }
    }
    return vc;
  }

  function appendSliceWall(sliceZ) {
    let vc = 0;
    const fz = clamp((sliceZ / WORLD_SIZE + 0.5) * (N - 1), 0, N - 1.001);
    const iz0 = Math.floor(fz), iz1 = Math.min(N - 1, iz0 + 1), frac = fz - iz0;
    const geo = cpuSim.geo, dyn = cpuSim.dyn;
    const sampleCol = (ix) => {
      const a = (iz0 * N + ix) * 4, b = (iz1 * N + ix) * 4;
      const rock = lerp(geo[a], geo[b], frac);
      const soil = lerp(geo[a + 1], geo[b + 1], frac);
      const mud = lerp(geo[a + 2], geo[b + 2], frac);
      const water = lerp(geo[a + 3], geo[b + 3], frac);
      const lava = lerp(dyn[a], dyn[b], frac);
      return [0, rock, rock + soil, rock + soil + mud, rock + soil + mud + lava, rock + soil + mud + lava + water];
    };
    const layerCols = [
      [0.20, 0.21, 0.26, 1.0],
      [0.72, 0.51, 0.27, 1.0],
      [0.85, 0.58, 0.18, 1.0],
      [1.00, 0.38, 0.06, 1.0],
      [0.16, 0.68, 0.92, 0.78],
    ];
    for (let ix = 0; ix < N - 1; ix++) {
      const x0 = (ix / (N - 1) - 0.5) * WORLD_SIZE;
      const x1 = ((ix + 1) / (N - 1) - 0.5) * WORLD_SIZE;
      const yL = sampleCol(ix), yR = sampleCol(ix + 1);
      for (let l = 0; l < 5; l++) {
        const [r, g, b, a] = layerCols[l];
        vc = pushVert(simpData, vc, x0, yL[l], sliceZ, 0, 0, 1, r, g, b, a);
        vc = pushVert(simpData, vc, x1, yR[l], sliceZ, 0, 0, 1, r, g, b, a);
        vc = pushVert(simpData, vc, x1, yR[l + 1], sliceZ, 0, 0, 1, r, g, b, a);
        vc = pushVert(simpData, vc, x0, yL[l], sliceZ, 0, 0, 1, r, g, b, a);
        vc = pushVert(simpData, vc, x1, yR[l + 1], sliceZ, 0, 0, 1, r, g, b, a);
        vc = pushVert(simpData, vc, x0, yL[l + 1], sliceZ, 0, 0, 1, r, g, b, a);
      }
    }
    return vc;
  }

  function appendBrushRing(cx, cz, radius, brushKind, shift, time, startVc = 0) {
    let vc = startVc;
    const cols = [[1.0, 0.78, 0.24], [0.14, 0.92, 1.0], [1.0, 0.40, 0.10]];
    let [r, g, b] = cols[brushKind] || cols[0];
    if (shift) { r = lerp(r, 1.0, 0.68); g = lerp(g, 0.24, 0.68); b = lerp(b, 0.36, 0.68); }
    const segs = 48;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const rIn = radius - 0.08, rOut = radius + 0.08;
      const p00 = [cx + Math.cos(a0) * rIn, cz + Math.sin(a0) * rIn];
      const p10 = [cx + Math.cos(a1) * rIn, cz + Math.sin(a1) * rIn];
      const p01 = [cx + Math.cos(a0) * rOut, cz + Math.sin(a0) * rOut];
      const p11 = [cx + Math.cos(a1) * rOut, cz + Math.sin(a1) * rOut];
      const y00 = cpuSim.sampleAtWorld(p00[0], p00[1]).surfaceH + 0.09;
      const y10 = cpuSim.sampleAtWorld(p10[0], p10[1]).surfaceH + 0.09;
      const y01 = cpuSim.sampleAtWorld(p01[0], p01[1]).surfaceH + 0.09;
      const y11 = cpuSim.sampleAtWorld(p11[0], p11[1]).surfaceH + 0.09;
      const pulse = 0.8 + 0.2 * Math.sin(time * 6.5 + a0 * 4);
      vc = pushVert(simpData, vc, p00[0], y00, p00[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.94);
      vc = pushVert(simpData, vc, p10[0], y10, p10[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.94);
      vc = pushVert(simpData, vc, p11[0], y11, p11[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.94);
      vc = pushVert(simpData, vc, p00[0], y00, p00[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.94);
      vc = pushVert(simpData, vc, p11[0], y11, p11[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.94);
      vc = pushVert(simpData, vc, p01[0], y01, p01[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.94);
    }
    return vc;
  }

  function appendGuideRings(gx, gz, radius, guideKind, time, startVc = 0) {
    let vc = startVc;
    const isWater = guideKind > 1.5;
    const [r, g, b] = isWater ? [0.14, 0.95, 0.96] : [1.0, 0.84, 0.16];
    const segs = 56;
    const breath = 0.94 + 0.08 * Math.sin(time * 4.2);
    // Outer pulsing ring
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      const rIn = radius * breath - 0.14, rOut = radius * breath + 0.14;
      const p00 = [gx + Math.cos(a0) * rIn, gz + Math.sin(a0) * rIn];
      const p10 = [gx + Math.cos(a1) * rIn, gz + Math.sin(a1) * rIn];
      const p01 = [gx + Math.cos(a0) * rOut, gz + Math.sin(a0) * rOut];
      const p11 = [gx + Math.cos(a1) * rOut, gz + Math.sin(a1) * rOut];
      const y00 = cpuSim.sampleAtWorld(p00[0], p00[1]).surfaceH + 0.12;
      const y10 = cpuSim.sampleAtWorld(p10[0], p10[1]).surfaceH + 0.12;
      const y01 = cpuSim.sampleAtWorld(p01[0], p01[1]).surfaceH + 0.12;
      const y11 = cpuSim.sampleAtWorld(p11[0], p11[1]).surfaceH + 0.12;
      const glow = 0.82 + 0.18 * Math.sin(time * 5.0 - a0 * 3.0);
      vc = pushVert(simpData, vc, p00[0], y00, p00[1], 0, 1, 0, r * glow, g * glow, b * glow, 0.94);
      vc = pushVert(simpData, vc, p10[0], y10, p10[1], 0, 1, 0, r * glow, g * glow, b * glow, 0.94);
      vc = pushVert(simpData, vc, p11[0], y11, p11[1], 0, 1, 0, r * glow, g * glow, b * glow, 0.94);
      vc = pushVert(simpData, vc, p00[0], y00, p00[1], 0, 1, 0, r * glow, g * glow, b * glow, 0.94);
      vc = pushVert(simpData, vc, p11[0], y11, p11[1], 0, 1, 0, r * glow, g * glow, b * glow, 0.94);
      vc = pushVert(simpData, vc, p01[0], y01, p01[1], 0, 1, 0, r * glow, g * glow, b * glow, 0.94);
    }
    // Inner rotating dashed beacon arc
    const hover = 0.26 + 0.07 * Math.sin(time * 4.2);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
      if (Math.sin(a0 * 6.0 - time * 3.6) < -0.15) continue;
      const rIn = radius * 0.64 - 0.085, rOut = radius * 0.64 + 0.085;
      const p00 = [gx + Math.cos(a0) * rIn, gz + Math.sin(a0) * rIn];
      const p10 = [gx + Math.cos(a1) * rIn, gz + Math.sin(a1) * rIn];
      const p01 = [gx + Math.cos(a0) * rOut, gz + Math.sin(a0) * rOut];
      const p11 = [gx + Math.cos(a1) * rOut, gz + Math.sin(a1) * rOut];
      const y00 = cpuSim.sampleAtWorld(p00[0], p00[1]).surfaceH + hover;
      const y10 = cpuSim.sampleAtWorld(p10[0], p10[1]).surfaceH + hover;
      const y01 = cpuSim.sampleAtWorld(p01[0], p01[1]).surfaceH + hover;
      const y11 = cpuSim.sampleAtWorld(p11[0], p11[1]).surfaceH + hover;
      const cr = lerp(r, 1, 0.35), cg = lerp(g, 1, 0.35), cb = lerp(b, 1, 0.35);
      vc = pushVert(simpData, vc, p00[0], y00, p00[1], 0, 1, 0, cr, cg, cb, 0.86);
      vc = pushVert(simpData, vc, p10[0], y10, p10[1], 0, 1, 0, cr, cg, cb, 0.86);
      vc = pushVert(simpData, vc, p11[0], y11, p11[1], 0, 1, 0, cr, cg, cb, 0.86);
      vc = pushVert(simpData, vc, p00[0], y00, p00[1], 0, 1, 0, cr, cg, cb, 0.86);
      vc = pushVert(simpData, vc, p11[0], y11, p11[1], 0, 1, 0, cr, cg, cb, 0.86);
      vc = pushVert(simpData, vc, p01[0], y01, p01[1], 0, 1, 0, cr, cg, cb, 0.86);
    }
    return vc;
  }

  function drawFrame(w, h, cam, s) {
    const aspect = w / Math.max(1, h);
    const basis = cameraBasisFromOrbit(cam.yaw, cam.pitch, cam.dist, cam.targetX, cam.targetY, cam.targetZ);
    const proj = makePerspective((cam.fovDeg * Math.PI) / 180, aspect, 0.2, 140.0);
    const viewProj = mulMat4(proj, makeLookAt(basis.pos, basis.target, [0, 1, 0]));
    const light = [0.80, 0.54, -0.26];
    const ll = Math.hypot(...light);
    const L = [light[0] / ll, light[1] / ll, light[2] / ll];

    // Pack 48x48 terrain vertex buffer
    const geo = cpuSim.geo, dyn = cpuSim.dyn, aux = cpuSim.aux;
    const dx = WORLD_SIZE / (N - 1);
    const solH = (ix, iz) => {
      const cx = ix < 0 ? 0 : ix >= N ? N - 1 : ix;
      const cz = iz < 0 ? 0 : iz >= N ? N - 1 : iz;
      const o = (cz * N + cx) * 4;
      return geo[o] + geo[o + 1] + geo[o + 2] + dyn[o];
    };
    for (let iz = 0; iz < N; iz++) {
      const wz = (iz / (N - 1) - 0.5) * WORLD_SIZE;
      for (let ix = 0; ix < N; ix++) {
        const wx = (ix / (N - 1) - 0.5) * WORLD_SIZE;
        const idx = iz * N + ix;
        const o = idx * 4;
        const v = idx * STRIDE_F;
        const wy = geo[o] + geo[o + 1] + geo[o + 2] + dyn[o] + geo[o + 3];
        const nx = solH(ix - 1, iz) - solH(ix + 1, iz);
        const ny = 2 * dx;
        const nz = solH(ix, iz - 1) - solH(ix, iz + 1);
        const nl = Math.hypot(nx, ny, nz) || 1;
        terVerts[v] = wx; terVerts[v + 1] = wy; terVerts[v + 2] = wz;
        terVerts[v + 3] = nx / nl; terVerts[v + 4] = ny / nl; terVerts[v + 5] = nz / nl;
        terVerts[v + 6] = geo[o]; terVerts[v + 7] = geo[o + 1]; terVerts[v + 8] = geo[o + 2]; terVerts[v + 9] = geo[o + 3];
        terVerts[v + 10] = dyn[o]; terVerts[v + 11] = dyn[o + 1]; terVerts[v + 12] = dyn[o + 2]; terVerts[v + 13] = dyn[o + 3];
        terVerts[v + 14] = aux[o]; terVerts[v + 15] = aux[o + 1]; terVerts[v + 16] = aux[o + 2]; terVerts[v + 17] = aux[o + 3];
      }
    }

    gl.viewport(0, 0, w, h);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(skyProg);
    gl.uniform1f(U.skyClin, Math.max(s.xray ? 1 : 0, s.sliceMode ? 0.55 : 0));
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // Terrain pass
    gl.useProgram(terProg);
    gl.uniformMatrix4fv(U.tVP, false, viewProj);
    gl.uniform3fv(U.tCam, basis.pos);
    gl.uniform3fv(U.tL, L);
    gl.uniform4f(U.tFlags, s.xray ? 1 : 0, s.sliceMode ? 1 : 0, s.sliceZ ?? 0, s.time || 0);
    gl.uniform4f(U.tView, SEA_LEVEL, WORLD_SIZE, w, h);
    gl.bindVertexArray(terVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, terVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, terVerts);
    gl.drawElements(gl.TRIANGLES, terIdx.length, gl.UNSIGNED_SHORT, 0);

    gl.useProgram(simpProg);
    gl.uniformMatrix4fv(U.sVP, false, viewProj);
    gl.uniform3fv(U.sL, L);
    gl.bindVertexArray(simpVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, simpVbo);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Geological slice wall [C]
    if (s.sliceMode) {
      const vc = appendSliceWall(s.sliceZ ?? 0);
      if (vc > 0) {
        gl.uniform4f(U.sSlice, 0, 0, 1, 0);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, simpData.subarray(0, vc * 10));
        gl.drawArrays(gl.TRIANGLES, 0, vc);
      }
    }

    // 3D settlements, settlers & steam puffs
    if (s.propCount > 0) {
      const vc = appendPropInstances(s.propData, s.propCount);
      if (vc > 0) {
        gl.uniform4f(U.sSlice, s.sliceMode ? 1 : 0, s.sliceZ ?? 0, 0, 0);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, simpData.subarray(0, vc * 10));
        gl.drawArrays(gl.TRIANGLES, 0, vc);
      }
    }

    // Glowing 3D brush ring + pulsing quest guide rings
    if (s.cursorActive || (s.guideKind ?? 0) > 0) {
      let vc = 0;
      if (s.cursorActive) {
        vc = appendBrushRing(s.cursorX, s.cursorZ, s.brushRadius, s.brushKind, s.cursorShift, s.time, vc);
      }
      if ((s.guideKind ?? 0) > 0) {
        vc = appendGuideRings(s.guideX, s.guideZ, s.guideRadius, s.guideKind, s.time, vc);
      }
      if (vc > 0) {
        gl.depthMask(false);
        gl.uniform4f(U.sSlice, 0, 0, 1, 0);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, simpData.subarray(0, vc * 10));
        gl.drawArrays(gl.TRIANGLES, 0, vc);
        gl.depthMask(true);
      }
    }

    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    return { viewProj, basis };
  }

  return { drawFrame };
}

// ============================================================================
// ENTRY #48 MAIN FACTORY
// ============================================================================

export function createEntry(gl, { requestHudRefresh, audio } = {}) {
  const cpuSim = createCpuIslandSim();
  const glRenderer = createWebGlFallbackRenderer(gl, cpuSim);

  const urlParams = new URLSearchParams(location.search);
  const forceCpu = urlParams.get("engine") === "cpu";
  let gpuDevice = null;
  let gpuSim = null;
  let gpuAvailable = false;
  let gpuLoading = !forceCpu && typeof navigator !== "undefined" && !!navigator.gpu;
  let gpuError = "";
  let gpuAdapterLabel = "";
  let useGpu = false;
  let isActive = true;

  // Shared game & visualization state
  const defaultCam = { yaw: 0.46, pitch: 0.54, dist: 18.6, targetX: -1.55, targetY: 0.88, targetZ: 0.30, fovDeg: 40 };
  let mudOn = true;      // [T] Viscous Mud ON vs Viscous Mud OFF
  let xray = false;      // [X] Flow / Sediment / Thermal X-Ray
  let sliceMode = false; // [C] Live Geological Cross-Section Slice
  let sliceZ = 0.6;      // K/L sweepable slice plane Z
  let brushIdx = 0;      // Step 1 starts automatically with [1] Sculpt Mud!
  let time = 0;
  let fpsEstimate = 60;
  let userInteracted = false;
  let eruptTimer = 0;
  let monsoonTimer = 0;
  let lastLang = "en";
  let lastCam = null, lastAspect = 1.6;
  let pointerRef = null;
  let sculpting = false;
  let shiftHeld = false;
  let cursor = { active: false, x: 0, z: 0, shift: false };
  let soundCd = 0;

  // 3-Step Guided Playable Progression (outcome-based terrain & flow tracking)
  let questStep = 1;       // 1: Block the Lava, 2: Carve a River, 3: Compare Mud vs Stone / Sandbox
  let questProgress = 0;   // 0..1 live progress for active quest step
  let quest1BaseHeights = new Float32Array(QUEST1_PROBES.length);
  let quest2BaseSourceW = new Float32Array(QUEST2_SOURCE_PROBES.length);
  let quest2BaseValleyW = new Float32Array(QUEST2_VALLEY_PROBES.length);
  let quest2BaseValleyM = new Float32Array(QUEST2_VALLEY_PROBES.length);
  let quest2PeakSource = new Float32Array(QUEST2_SOURCE_PROBES.length);
  let quest2PeakValley = new Float32Array(QUEST2_VALLEY_PROBES.length);
  let step2CottageSpawned = false;
  let toggledAB = false;
  let replayAccumulator = 0;
  let replayTimer = 0;     // >0 while 3.5s guided A/B river carve replay is running

  let bannerText = "";
  let bannerColor = "#fbbf24";
  let bannerTimer = 0;
  function setBanner(t, c = "#fbbf24", dur = 2.0) { bannerText = t; bannerColor = c; bannerTimer = dur; }

  // Autonomous settlers, coastal village, tropical trees, fishing boats, steam & celebration bursts
  const settlers = [];
  const settlements = [];
  const trees = [];
  const boats = [];
  const steamPuffs = [];
  const burstPuffs = [];
  const propData = new Float32Array(MAX_PROPS * 12);
  let propCount = 0;
  let settlerTimer = 0;

  function activeSim() {
    return useGpu && gpuSim && !gpuSim.isLost ? gpuSim : cpuSim;
  }

  function snapshotQuest1Baselines() {
    const sim = activeSim();
    for (let i = 0; i < QUEST1_PROBES.length; i++) {
      quest1BaseHeights[i] = sim.sampleAtWorld(QUEST1_PROBES[i][0], QUEST1_PROBES[i][1]).solidH;
    }
  }

  function snapshotQuest2Baselines() {
    const sim = activeSim();
    for (let i = 0; i < QUEST2_SOURCE_PROBES.length; i++) {
      quest2BaseSourceW[i] = sim.sampleAtWorld(QUEST2_SOURCE_PROBES[i][0], QUEST2_SOURCE_PROBES[i][1]).water;
      quest2PeakSource[i] = 0;
    }
    for (let i = 0; i < QUEST2_VALLEY_PROBES.length; i++) {
      const sm = sim.sampleAtWorld(QUEST2_VALLEY_PROBES[i][0], QUEST2_VALLEY_PROBES[i][1]);
      quest2BaseValleyW[i] = sm.water;
      quest2BaseValleyM[i] = sm.mud;
      quest2PeakValley[i] = 0;
    }
  }

  function spawnCelebrationBurst(cx, cz, colA, colB, count = 24) {
    const sim = activeSim();
    const baseY = sim.sampleAtWorld(cx, cz).surfaceH + 0.25;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 0.8 + Math.random() * 1.9;
      const c = i % 2 === 0 ? colA : colB;
      burstPuffs.push({
        x: cx + Math.cos(ang) * 0.25,
        y: baseY + Math.random() * 0.2,
        z: cz + Math.sin(ang) * 0.25,
        vx: Math.cos(ang) * spd,
        vy: 1.8 + Math.random() * 2.1,
        vz: Math.sin(ang) * spd,
        life: 1.0,
        sz: 0.14 + Math.random() * 0.14,
        col: c,
      });
    }
  }

  function seedSettlers() {
    settlers.length = 0;
    settlements.length = 0;
    trees.length = 0;
    boats.length = 0;
    steamPuffs.length = 0;
    burstPuffs.length = 0;
    const sim = activeSim();

    // Place 18 autonomous settlers strolling around the sunlit coastal terraces
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 1.45 - 0.45;
      const rad = 2.0 + (i % 4) * 0.68;
      const sx = clamp(Math.cos(ang) * rad + 0.9, -5.0, 5.2);
      const sz = clamp(Math.sin(ang) * rad + 1.8, -2.2, 5.0);
      settlers.push({
        x: sx,
        z: sz,
        vx: 0,
        vz: 0,
        yaw: ang,
        phase: i * 1.37,
        settleScore: 0,
        hue: i % 3,
      });
    }

    // Seed charming sunlit coastal village (windmill/keep + terracotta villa + cobalt & terracotta cottages)
    const starters = [
      [1.95, 2.25, 3, 1], // Coastal stone keep / windmill tower
      [0.65, 2.60, 2, 0], // Terracotta coastal villa
      [-0.45, 3.05, 1, 1], // Mediterranean cobalt-roofed cottage
      [3.10, 1.05, 1, 0], // Terracotta hillside cottage
    ];
    for (const [sx, sz, tier, roofStyle] of starters) {
      const sm = sim.sampleAtWorld(sx, sz);
      if (sm.solidH > SEA_LEVEL + 0.05 && sm.water < 0.22 && sm.lava < 0.01) {
        settlements.push({ x: sx, z: sz, tier, roofStyle, isStarter: true, growth: 0.25, hp: 1.0, pop: 1.0, yaw: sx * 0.55 + 0.4 });
      }
    }

    // Place 3 tiny wooden fishing boats gently bobbing in the turquoise bay
    const bayAngles = [1.92, 1.28, 0.66];
    const sailCols = [[0.98, 0.95, 0.86], [0.22, 0.56, 0.92], [0.92, 0.40, 0.22]];
    for (let i = 0; i < bayAngles.length; i++) {
      const ang = bayAngles[i];
      let bx = Math.cos(ang) * 5.2;
      let bz = Math.sin(ang) * 5.2;
      for (let rad = 3.8; rad <= 6.2; rad += 0.25) {
        const tx = Math.cos(ang) * rad + 0.55;
        const tz = Math.sin(ang) * rad + 0.35;
        const sm = sim.sampleAtWorld(tx, tz);
        if (sm.solidH < SEA_LEVEL - 0.12 && sm.water > 0.12) {
          bx = tx;
          bz = tz;
          break;
        }
      }
      boats.push({
        x: bx,
        z: bz,
        yaw: ang + Math.PI * 0.5 + (i - 1) * 0.35,
        phase: i * 2.15,
        sail: sailCols[i],
      });
    }

    // Deterministically scatter ~46 lush 3-tier tropical trees across sunlit emerald slopes
    const hash1 = (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };
    for (let i = 0; i < 180 && trees.length < 46; i++) {
      const rx = (hash1(i * 3.1 + 1.7) - 0.5) * 11.4;
      const rz = (hash1(i * 5.7 + 9.2) - 0.5) * 11.4;
      if (Math.hypot(rx - VOLCANO_POS[0], rz - VOLCANO_POS[1]) < 2.25) continue;
      if (Math.hypot(rx - QUEST1_POS[0], rz - QUEST1_POS[1]) < 1.65) continue;
      if (Math.hypot(rx - QUEST2_POS[0], rz - QUEST2_POS[1]) < 1.65) continue;
      if (settlements.some((b) => Math.hypot(b.x - rx, b.z - rz) < 1.15)) continue;
      if (trees.some((tr) => Math.hypot(tr.x - rx, tr.z - rz) < 0.76)) continue;
      const sm = sim.sampleAtWorld(rx, rz);
      if (sm.solidH > SEA_LEVEL + 0.14 && sm.solidH < 2.30 && sm.veg > 0.30 && sm.water < 0.08 && sm.lava < 0.008 && sm.slope < 0.72) {
        const szVar = 0.86 + hash1(i * 7.3 + 2.1) * 0.48;
        trees.push({
          x: rx,
          z: rz,
          scale: 1.0,
          maxH: 0.64 * szVar,
          canopyR: 0.54 * szVar,
          yaw: hash1(i * 11.1) * Math.PI * 2,
          tint: hash1(i * 13.7),
          burning: 0,
        });
      }
    }

    snapshotQuest1Baselines();
    snapshotQuest2Baselines();
  }

  function reset() {
    cpuSim.reset();
    if (gpuSim && !gpuSim.isLost) gpuSim.reset();
    mudOn = true;
    xray = false;
    sliceMode = false;
    sliceZ = 0.6;
    brushIdx = 0;
    questStep = 1;
    questProgress = 0;
    step2CottageSpawned = false;
    toggledAB = false;
    replayTimer = 0;
    eruptTimer = 0;
    monsoonTimer = 0;
    bannerTimer = 0;
    sculpting = false;
    seedSettlers();
    requestHudRefresh?.();
  }

  // ---- Graceful WebGPU Loss / Error Recovery -> Instant CPU WebGL2 Fallback ----
  function fallbackFromGpu(reason, showNotice = true) {
    if (!useGpu && !gpuAvailable && !gpuSim && !gpuDevice) return;
    const prevSim = gpuSim;
    gpuSim = null;
    gpuDevice = null;
    useGpu = false;
    gpuAvailable = false;
    gpuLoading = false;
    if (reason) gpuError = String(reason);
    if (prevSim) {
      try { prevSim.markLost?.(); } catch {}
      try { prevSim.setVisible(false); } catch {}
      try { prevSim.destroy(); } catch {}
    }
    try {
      const parent = gl.canvas?.parentElement;
      parent?.querySelectorAll?.("canvas.wgpu-overlay")?.forEach((el) => el.remove());
    } catch {}
    if (showNotice) {
      setBanner(
        lastLang === "pl"
          ? "WebGPU utracone — przełączono na CPU"
          : "WebGPU lost — switched to CPU fallback",
        "#f59e0b",
        3.2
      );
    }
    requestHudRefresh?.();
    // If GPU process loss also took down the WebGL2 context and it stays lost,
    // cleanly reload into ?engine=cpu so the user never gets stuck on a blank canvas.
    if (gl.isContextLost?.() && typeof location !== "undefined" && !forceCpu) {
      setTimeout(() => {
        if (!isActive || !gl.isContextLost?.()) return;
        try {
          const u = new URL(location.href);
          u.searchParams.set("engine", "cpu");
          location.replace(u.toString());
        } catch {}
      }, 750);
    }
  }

  // ---- Async WebGPU Initialization (seamless upgrade, instant CPU boot!) ----
  async function initWebGpu() {
    if (forceCpu || typeof navigator === "undefined" || !navigator.gpu) {
      gpuLoading = false;
      return;
    }
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (!adapter) throw new Error("No WebGPU adapter");
      gpuAdapterLabel = [adapter.info?.vendor, adapter.info?.architecture, adapter.info?.description].filter(Boolean).join(" / ");
      if (adapter.isFallbackAdapter || /swiftshader|llvmpipe|basic render|software/i.test(gpuAdapterLabel)) {
        throw new Error(`Software WebGPU adapter (${gpuAdapterLabel || "fallback"}) — using CPU WebGL2`);
      }
      const dev = await adapter.requestDevice();
      gpuDevice = dev;

      dev.lost.then((info) => {
        if (gpuDevice !== dev && !gpuSim) return;
        const msg = info?.message || info?.reason || "device lost";
        fallbackFromGpu(msg, true);
      }).catch(() => {});

      dev.addEventListener("uncapturederror", (ev) => {
        ev?.preventDefault?.();
        if (gpuDevice !== dev && !gpuSim) return;
        const msg = ev?.error?.message || "WebGPU uncaptured error";
        fallbackFromGpu(msg, true);
      });

      gpuSim = createWebGpuIslandSim(dev, gl.canvas, {
        onLost: (err) => fallbackFromGpu(err?.message || String(err || "WebGPU error"), true),
      });
      gpuAvailable = true;
      gpuLoading = false;
      useGpu = true;
      gpuSim.setVisible(isActive);
      reset();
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

  // ---- Accurate 3D Terrain Ray-Marching ----
  function rayTerrain(clientX, clientY) {
    if (!lastCam) return null;
    const rect = gl.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    const b = cameraBasisFromOrbit(lastCam.yaw, lastCam.pitch, lastCam.dist, lastCam.targetX, lastCam.targetY, lastCam.targetZ);
    const th = Math.tan((lastCam.fovDeg * Math.PI) / 360);
    let dx = b.fwd[0] + b.right[0] * ndcX * lastAspect * th + b.up[0] * ndcY * th;
    let dy = b.fwd[1] + b.right[1] * ndcX * lastAspect * th + b.up[1] * ndcY * th;
    let dz = b.fwd[2] + b.right[2] * ndcX * lastAspect * th + b.up[2] * ndcY * th;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;

    const sim = activeSim();
    const half = WORLD_SIZE * 0.5 - 0.15;
    let prevT = 0.5;
    let prevDiff = 99;
    for (let i = 1; i <= 72; i++) {
      const t = 0.5 + i * 0.72;
      const px = b.pos[0] + dx * t;
      const py = b.pos[1] + dy * t;
      const pz = b.pos[2] + dz * t;
      if (Math.abs(px) <= half && Math.abs(pz) <= half) {
        const h = sim.sampleAtWorld(px, pz).surfaceH;
        const diff = py - h;
        if (diff <= 0) {
          // Refine intersection with binary search
          let lo = prevT, hi = t;
          for (let k = 0; k < 6; k++) {
            const mid = 0.5 * (lo + hi);
            const mx = b.pos[0] + dx * mid;
            const my = b.pos[1] + dy * mid;
            const mz = b.pos[2] + dz * mid;
            const mh = sim.sampleAtWorld(clamp(mx, -half, half), clamp(mz, -half, half)).surfaceH;
            if (my - mh <= 0) hi = mid; else lo = mid;
          }
          const tf = 0.5 * (lo + hi);
          const hx = b.pos[0] + dx * tf;
          const hz = b.pos[2] + dz * tf;
          if (Math.abs(hx) <= half && Math.abs(hz) <= half) return { x: hx, z: hz };
        }
        prevDiff = diff;
      } else if (prevDiff < 0) {
        break;
      }
      prevT = t;
    }
    return null;
  }

  // ---- Autonomous Settlers, Living Delta Settlements & Steam Puffs ----
  function updateSettlersAndSettlements(dt) {
    const sim = activeSim();
    const half = WORLD_SIZE * 0.5 - 0.9;

    for (const s of settlers) {
      const cur = sim.sampleAtWorld(s.x, s.z);
      // Sample 4 probes to steer away from lava/deep water and toward calm fertile flat deltas!
      let gx = 0, gz = 0;
      const probeR = 0.55;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [ox, oz] of dirs) {
        const p = sim.sampleAtWorld(clamp(s.x + ox * probeR, -half, half), clamp(s.z + oz * probeR, -half, half));
        let score = 0;
        if (p.lava > 0.015) score -= 9.0;
        if (p.solidH < SEA_LEVEL + 0.03 || p.water > 0.20) score -= 4.5;
        else {
          // Love calm flat fertile mud/soil/veg terraces above sea level!
          score += Math.max(0, 0.5 - p.slope) * 2.8;
          score += p.mud * 4.5 + p.veg * 1.4;
          if (p.water > 0.01 && p.water < 0.09) score += 0.9; // riverside edge!
        }
        gx += ox * score;
        gz += oz * score;
      }

      // Gentle wander
      const wAng = Math.sin(time * 0.9 + s.phase * 2.3) * Math.PI;
      gx += Math.cos(wAng) * 0.45;
      gz += Math.sin(wAng) * 0.45;

      // Keep settlers on island
      const rFromCenter = Math.hypot(s.x, s.z);
      if (rFromCenter > 5.8) {
        gx -= (s.x / rFromCenter) * 3.0;
        gz -= (s.z / rFromCenter) * 3.0;
      }

      const gl2 = Math.hypot(gx, gz) || 1;
      const spd = cur.lava > 0.015 ? 1.85 : cur.water > 0.16 ? 1.25 : 0.72;
      s.vx = lerp(s.vx, (gx / gl2) * spd, clamp(dt * 4.0, 0, 1));
      s.vz = lerp(s.vz, (gz / gl2) * spd, clamp(dt * 4.0, 0, 1));
      s.x = clamp(s.x + s.vx * dt, -half, half);
      s.z = clamp(s.z + s.vz * dt, -half, half);
      if (Math.hypot(s.vx, s.vz) > 0.08) s.yaw = Math.atan2(s.vx, s.vz);
      s.phase += dt * (4.0 + spd * 3.5);

      // Check if spot is a prime calm flat fertile delta for founding a new hut!
      const primeDelta =
        cur.solidH > SEA_LEVEL + 0.06 &&
        cur.solidH < SEA_LEVEL + 1.55 &&
        cur.slope < 0.32 &&
        cur.water < 0.10 &&
        cur.lava < 0.008 &&
        (cur.mud > 0.012 || cur.veg > 0.18);

      if (primeDelta) s.settleScore += dt;
      else s.settleScore = Math.max(0, s.settleScore - dt * 1.4);

      if (s.settleScore > 2.6 && settlements.length < 12) {
        const tooClose = settlements.some((b) => Math.hypot(b.x - s.x, b.z - s.z) < 1.55);
        if (!tooClose) {
          settlements.push({ x: s.x, z: s.z, tier: 1, roofStyle: settlements.length % 2, growth: 0, hp: 1.0, pop: 0.12, yaw: s.yaw });
          s.settleScore = 0;
          if (userInteracted) audio?.coinPickup?.();
        } else {
          s.settleScore = 1.0;
        }
      }
    }

    // Update settlements: grow on smooth fertile deltas, collapse if flooded, burned, or undermined!
    for (let i = settlements.length - 1; i >= 0; i--) {
      const b = settlements[i];
      b.pop = Math.min(1, (b.pop ?? 1) + dt * 2.8);
      const sm = sim.sampleAtWorld(b.x, b.z);
      const lavaHit = sm.lava > 0.022;
      // Starting coastal villages sit on raised stone plinths so gentle river runoff enriches them instead of drowning them
      const floodHit = sm.water > (b.isStarter ? 0.56 : 0.34) || sm.solidH < SEA_LEVEL - 0.02;
      const canyonUndermined = sm.slope > 0.88;

      if (lavaHit || floodHit || canyonUndermined) {
        b.hp -= dt * (lavaHit ? 1.35 : floodHit ? 0.95 : 0.72);
        if (b.hp <= 0) {
          settlements.splice(i, 1);
          // Scatter nearby settlers outward
          for (const s of settlers) {
            const dx = s.x - b.x, dz = s.z - b.z;
            const d = Math.hypot(dx, dz);
            if (d < 2.2 && d > 0.01) {
              s.vx += (dx / d) * 2.2;
              s.vz += (dz / d) * 2.2;
            }
          }
          if (userInteracted) audio?.alertBuzzer?.();
          continue;
        }
      } else {
        b.hp = Math.min(1, b.hp + dt * 0.35);
        const fertileBoost = 0.55 + (sm.mud > 0.01 ? 0.65 : 0) + sm.veg * 0.55;
        if (b.tier < 3 && fertileBoost > 0.25) {
          b.growth += dt * 0.14 * fertileBoost;
          if (b.growth >= 1.0) {
            b.tier++;
            b.growth = 0;
            if (userInteracted) audio?.coinPickup?.();
          }
        }
      }
    }

    // Dynamic tropical trees: burn if lava hits, drown if flooded, gently regrow on lush green slopes!
    for (const tr of trees) {
      const sm = sim.sampleAtWorld(tr.x, tr.z);
      if (sm.lava > 0.008) {
        tr.burning = Math.min(1, tr.burning + dt * 3.2);
        tr.scale = Math.max(0, tr.scale - dt * 1.4);
      } else if (sm.water > 0.20 || sm.solidH < SEA_LEVEL + 0.03 || sm.slope > 0.92) {
        tr.burning = Math.max(0, tr.burning - dt * 1.5);
        tr.scale = Math.max(0, tr.scale - dt * 0.55);
      } else if (sm.veg > 0.26 && sm.water < 0.12) {
        tr.burning = Math.max(0, tr.burning - dt * 1.2);
        tr.scale = Math.min(1, tr.scale + dt * 0.14);
      }
    }

    // Emit rising 3D steam puffs above active lava-near-water cooling spots
    settlerTimer += dt;
    if (settlerTimer > 0.14) {
      settlerTimer = 0;
      for (let k = 0; k < 5; k++) {
        const rx = (Math.random() - 0.5) * 11.5;
        const rz = (Math.random() - 0.5) * 11.5;
        const sm = sim.sampleAtWorld(rx, rz);
        if (sm.lava > 0.012 && (sm.water > 0.01 || sim.sampleAtWorld(rx + 0.4, rz).water > 0.03 || sim.sampleAtWorld(rx, rz + 0.4).water > 0.03)) {
          if (steamPuffs.length < 36) {
            steamPuffs.push({ x: rx, y: sm.surfaceH + 0.12, z: rz, life: 1.0, sz: 0.22 + Math.random() * 0.22 });
          }
        }
      }
    }
    for (let i = steamPuffs.length - 1; i >= 0; i--) {
      const p = steamPuffs[i];
      p.y += dt * 0.95;
      p.sz += dt * 0.32;
      p.life -= dt * 0.72;
      if (p.life <= 0) steamPuffs.splice(i, 1);
    }

    // Celebratory burst sparkles
    for (let i = burstPuffs.length - 1; i >= 0; i--) {
      const p = burstPuffs[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= dt * 3.4;
      p.life -= dt * 0.92;
      if (p.life <= 0) burstPuffs.splice(i, 1);
    }
  }

  function totalPop() {
    let pop = settlers.length;
    for (const b of settlements) pop += b.tier === 1 ? 2 : b.tier === 2 ? 5 : 12;
    return pop;
  }

  // ---- Pack 3D Prop Instances (3-Tier Trees, Coastal Village, Windmill, Boats, Settlers, Steam & Sparkles) ----
  function pushProp(x, y, z, yaw, sx, sy, sz, kind, r, g, b, a = 1) {
    if (propCount >= MAX_PROPS) return;
    const o = propCount * 12;
    propData[o] = x; propData[o + 1] = y; propData[o + 2] = z; propData[o + 3] = yaw;
    propData[o + 4] = sx; propData[o + 5] = sy; propData[o + 6] = sz; propData[o + 7] = kind;
    propData[o + 8] = r; propData[o + 9] = g; propData[o + 10] = b; propData[o + 11] = a;
    propCount++;
  }

  function buildPropInstances() {
    propCount = 0;
    const sim = activeSim();

    // 1. Lush Tropical Trees (curved tapered trunk + 3 layered bright emerald foliage tiers!)
    for (const tr of trees) {
      if (tr.scale < 0.08) continue;
      const sm = sim.sampleAtWorld(tr.x, tr.z);
      const y = sm.solidH - 0.03;
      const sc = tr.scale;
      const trunkH = tr.maxH * 0.56 * sc;
      const cr = tr.canopyR * sc;
      const ch = tr.maxH * 0.42 * sc;
      const b = tr.burning;
      const cy = Math.cos(tr.yaw), sy = Math.sin(tr.yaw);
      // Curved trunk top offset matches PROP_WGSL kind=4 curve (0.42 * trunkW)
      const trunkW = 0.11 * sc;
      const topOff = 0.42 * trunkW;
      const topX = tr.x + topOff * cy;
      const topZ = tr.z - topOff * sy;

      // Curved & tapered warm sandy-brown palm trunk (kind 4)
      pushProp(tr.x, y, tr.z, tr.yaw, trunkW, trunkH, trunkW, 4, lerp(0.56, 0.16, b), lerp(0.39, 0.10, b), lerp(0.22, 0.07, b));

      // Tier 1 (lower lush emerald canopy)
      const g1r = lerp(lerp(0.10, 0.18, tr.tint), 0.78, b);
      const g1g = lerp(lerp(0.52, 0.64, tr.tint), 0.24, b);
      const g1b = lerp(lerp(0.16, 0.22, tr.tint), 0.06, b);
      pushProp(topX, y + trunkH * 0.84, topZ, tr.yaw, cr * 1.12, ch, cr * 1.12, 3, g1r, g1g, g1b);

      // Tier 2 (mid vibrant tropical jade canopy)
      const g2r = lerp(lerp(0.18, 0.28, tr.tint), 0.92, b);
      const g2g = lerp(lerp(0.66, 0.78, tr.tint), 0.38, b);
      const g2b = lerp(lerp(0.18, 0.24, tr.tint), 0.08, b);
      pushProp(topX, y + trunkH * 0.84 + ch * 0.52, topZ, tr.yaw + 0.62, cr * 0.86, ch * 0.88, cr * 0.86, 3, g2r, g2g, g2b);

      // Tier 3 (sunlit bright lime-emerald crown)
      const g3r = lerp(lerp(0.32, 0.46, tr.tint), 1.0, b);
      const g3g = lerp(lerp(0.78, 0.88, tr.tint), 0.56, b);
      const g3b = lerp(lerp(0.20, 0.26, tr.tint), 0.12, b);
      pushProp(topX, y + trunkH * 0.84 + ch * 0.98, topZ, tr.yaw + 1.24, cr * 0.58, ch * 0.74, cr * 0.58, 3, g3r, g3g, g3b);
    }

    // 2. Charming Coastal Village (cream plaster walls, bright terracotta/cobalt roofs, warm amber windows, windmill keep!)
    for (const b of settlements) {
      const y = sim.sampleAtWorld(b.x, b.z).solidH - 0.04;
      const dmg = 1 - b.hp;
      const sc = b.pop ?? 1.0;
      const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
      const toW = (lx, lz) => [b.x + lx * sc * cy + lz * sc * sy, b.z - lx * sc * sy + lz * sc * cy];
      const cobalt = b.roofStyle === 1;
      const roofCol = cobalt ? [0.18, 0.50, 0.88] : [0.88, 0.36, 0.20];

      if (b.tier === 1) {
        // Charming Coastal Cottage: stone plinth, warm cream plaster, terracotta/cobalt roof, glowing amber windows
        pushProp(b.x, y, b.z, b.yaw, 0.72 * sc, 0.10 * sc, 0.72 * sc, 0, 0.72, 0.68, 0.62);
        pushProp(b.x, y + 0.09 * sc, b.z, b.yaw, 0.64 * sc, 0.44 * sc, 0.64 * sc, 0, lerp(0.96, 0.46, dmg), lerp(0.92, 0.38, dmg), lerp(0.84, 0.32, dmg));
        pushProp(b.x, y + 0.52 * sc, b.z, b.yaw, 0.82 * sc, 0.42 * sc, 0.82 * sc, 1, roofCol[0], roofCol[1], roofCol[2]);
        const [wx1, wz1] = toW(0.0, 0.33);
        pushProp(wx1, y + 0.24 * sc, wz1, b.yaw, 0.16 * sc, 0.16 * sc, 0.04 * sc, 2, 1.0, 0.84, 0.34);
        const [wx2, wz2] = toW(0.33, 0.0);
        pushProp(wx2, y + 0.24 * sc, wz2, b.yaw + Math.PI * 0.5, 0.15 * sc, 0.15 * sc, 0.04 * sc, 2, 1.0, 0.80, 0.30);
      } else if (b.tier === 2) {
        // Sunlit Coastal Villa: limestone plinth, cream plaster, bright terracotta/cobalt roof, chimney, amber windows
        pushProp(b.x, y, b.z, b.yaw, 0.94 * sc, 0.12 * sc, 0.78 * sc, 0, 0.74, 0.70, 0.64);
        pushProp(b.x, y + 0.11 * sc, b.z, b.yaw, 0.86 * sc, 0.58 * sc, 0.70 * sc, 0, lerp(0.97, 0.48, dmg), lerp(0.94, 0.40, dmg), lerp(0.86, 0.34, dmg));
        pushProp(b.x, y + 0.68 * sc, b.z, b.yaw, 1.02 * sc, 0.50 * sc, 0.86 * sc, 1, roofCol[0], roofCol[1], roofCol[2]);
        const [cx, cz] = toW(0.24, -0.14);
        pushProp(cx, y + 0.70 * sc, cz, b.yaw, 0.16 * sc, 0.42 * sc, 0.16 * sc, 0, 0.88, 0.84, 0.78);
        for (const [lx, lz, rot] of [[-0.21, 0.36, 0], [0.21, 0.36, 0], [0.44, 0.0, Math.PI * 0.5]]) {
          const [wx, wz] = toW(lx, lz);
          pushProp(wx, y + 0.32 * sc, wz, b.yaw + rot, 0.16 * sc, 0.18 * sc, 0.04 * sc, 2, 1.0, 0.84, 0.34);
        }
      } else {
        // Handcrafted Coastal Windmill / Stone Keep Tower with gently spinning timber sails!
        pushProp(b.x, y, b.z, b.yaw, 1.12 * sc, 0.16 * sc, 1.12 * sc, 0, 0.72, 0.69, 0.64);
        pushProp(b.x, y + 0.15 * sc, b.z, b.yaw, 0.88 * sc, 0.76 * sc, 0.88 * sc, 0, lerp(0.95, 0.50, dmg), lerp(0.92, 0.42, dmg), lerp(0.84, 0.36, dmg));
        // Upper whitewashed windmill/keep tower + bright cobalt cap roof
        pushProp(b.x, y + 0.88 * sc, b.z, b.yaw, 0.64 * sc, 0.66 * sc, 0.64 * sc, 0, 0.97, 0.95, 0.88);
        pushProp(b.x, y + 1.52 * sc, b.z, b.yaw, 0.78 * sc, 0.44 * sc, 0.78 * sc, 1, 0.18, 0.50, 0.88);
        // Side stone annex with terracotta roof
        const [ax, az] = toW(-0.52, 0.12);
        pushProp(ax, y + 0.12 * sc, az, b.yaw, 0.50 * sc, 0.48 * sc, 0.54 * sc, 0, 0.95, 0.91, 0.83);
        pushProp(ax, y + 0.58 * sc, az, b.yaw, 0.62 * sc, 0.32 * sc, 0.64 * sc, 1, 0.88, 0.36, 0.20);
        // Warm glowing amber tower windows
        for (const [lx, lz, wyOff, rot] of [[0.0, 0.45, 0.38, 0], [0.45, 0.0, 0.38, Math.PI * 0.5], [0.0, 0.33, 1.10, 0]]) {
          const [wx, wz] = toW(lx, lz);
          pushProp(wx, y + wyOff * sc, wz, b.yaw + rot, 0.16 * sc, 0.20 * sc, 0.05 * sc, 2, 1.0, 0.84, 0.34);
        }
        // Gently spinning 4-blade coastal windmill sails mounted on the sunny front face!
        const [hx, hz] = toW(0.0, 0.38);
        const hubY = y + 1.24 * sc;
        pushProp(hx, hubY - 0.05 * sc, hz, b.yaw, 0.12 * sc, 0.12 * sc, 0.14 * sc, 0, 0.58, 0.36, 0.20);
        const spin = time * 1.15 + b.x;
        for (let k = 0; k < 4; k++) {
          const a = spin + k * Math.PI * 0.5;
          const rOff = 0.34 * sc;
          const lx = Math.cos(a) * rOff;
          const ly = Math.sin(a) * rOff;
          const [bx2, bz2] = toW(lx / sc, 0.44);
          pushProp(bx2, hubY + ly - 0.06 * sc, bz2, b.yaw, 0.16 * sc, 0.28 * sc, 0.04 * sc, 0, 0.98, 0.94, 0.84);
        }
      }
    }

    // 3. Tiny Wooden Fishing Boats bobbing gently in the turquoise bay!
    for (const bt of boats) {
      const bob = Math.sin(time * 2.3 + bt.phase) * 0.035;
      const swayYaw = bt.yaw + Math.sin(time * 1.4 + bt.phase) * 0.07;
      const y = SEA_LEVEL - 0.04 + bob;
      // Tapered mahogany/cedar wooden hull (kind 5)
      pushProp(bt.x, y, bt.z, swayYaw, 0.32, 0.15, 0.72, 5, 0.62, 0.36, 0.18);
      // Warm cream deck trim
      pushProp(bt.x, y + 0.13, bt.z, swayYaw, 0.24, 0.05, 0.48, 0, 0.94, 0.88, 0.76);
      // Wooden mast + bright billowing sail
      pushProp(bt.x, y + 0.16, bt.z, swayYaw, 0.045, 0.54, 0.045, 0, 0.48, 0.30, 0.16);
      const cy = Math.cos(swayYaw), sy = Math.sin(swayYaw);
      pushProp(bt.x + 0.04 * cy, y + 0.24, bt.z - 0.04 * sy, swayYaw, 0.34, 0.42, 0.04, 1, bt.sail[0], bt.sail[1], bt.sail[2]);
      // Tiny warm bow lantern
      pushProp(bt.x + 0.28 * sy, y + 0.18, bt.z + 0.28 * cy, swayYaw, 0.07, 0.07, 0.07, 2, 1.0, 0.86, 0.40);
    }

    // 4. Autonomous Settlers strolling across the sunlit island
    const tunics = [[0.18, 0.72, 0.92], [0.96, 0.58, 0.18], [0.92, 0.32, 0.46]];
    for (const s of settlers) {
      const sm = sim.sampleAtWorld(s.x, s.z);
      const bob = Math.abs(Math.sin(s.phase)) * 0.06;
      const y = sm.surfaceH + bob;
      const c = tunics[s.hue];
      pushProp(s.x, y, s.z, s.yaw, 0.16, 0.24, 0.16, 0, c[0], c[1], c[2]);
      pushProp(s.x, y + 0.24, s.z, s.yaw, 0.13, 0.13, 0.13, 0, 0.96, 0.82, 0.68);
    }

    // 5. Rising steam puffs above lava-meets-water basalt cooling zones
    for (const p of steamPuffs) {
      pushProp(p.x, p.y, p.z, p.x * 2 + time, p.sz, p.sz * 0.85, p.sz, 2, 0.96, 0.98, 1.0, clamp(p.life * 0.58, 0, 0.58));
    }

    // 6. Celebratory golden/turquoise sparkles when completing quest steps
    for (const p of burstPuffs) {
      const s = p.sz * clamp(p.life * 1.25, 0.2, 1.0);
      pushProp(p.x, p.y, p.z, time * 4 + p.x, s, s, s, 2, p.col[0], p.col[1], p.col[2], clamp(p.life, 0, 1));
    }
  }

  function advanceQuestStep(nextStep) {
    const pl = lastLang === "pl";
    if (nextStep === 2 && questStep === 1) {
      questStep = 2;
      questProgress = 0;
      brushIdx = 1; // Auto-switch to Pour Water!
      snapshotQuest2Baselines();
      audio?.goalWin?.();
      spawnCelebrationBurst(QUEST1_POS[0], QUEST1_POS[1], [1.0, 0.88, 0.22], [1.0, 0.64, 0.14], 26);
      setBanner(
        pl ? "TAMA GOTOWA! TERAZ WYŻŁÓB RZEKĘ" : "LAVA BLOCKED! NOW CARVE A RIVER",
        "#fbbf24",
        2.1
      );
      requestHudRefresh?.();
    } else if (nextStep === 3 && questStep < 3) {
      questStep = 3;
      questProgress = 1;
      audio?.chestLegendary?.();
      audio?.waterRipple?.();
      spawnCelebrationBurst(QUEST2_POS[0], QUEST2_POS[1], [0.16, 0.95, 0.96], [1.0, 0.88, 0.28], 28);
      setBanner(
        pl ? "DOLINA OŻYŁA! PORÓWNAJ [T] BŁOTO vs SKAŁA" : "VALLEY BLOOMED! TRY [T] MUD vs STONE",
        "#34d399",
        2.3
      );
      requestHudRefresh?.();
    }
  }

  function spawnStep2ValleyCottage() {
    if (step2CottageSpawned) return;
    step2CottageSpawned = true;
    const sim = activeSim();
    const candidates = [[1.55, 0.72], [2.15, 0.55], [1.35, 1.30], [2.45, 1.15]];
    for (const [cx, cz] of candidates) {
      const sm = sim.sampleAtWorld(cx, cz);
      const clear = !settlements.some((b) => Math.hypot(b.x - cx, b.z - cz) < 1.15);
      if (clear && sm.solidH > SEA_LEVEL + 0.08 && sm.lava < 0.01) {
        settlements.push({ x: cx, z: cz, tier: 1, roofStyle: 1, growth: 0.2, hp: 1.0, pop: 0.06, yaw: 0.55 });
        spawnCelebrationBurst(cx, cz, [0.30, 0.96, 0.58], [1.0, 0.88, 0.30], 14);
        audio?.coinPickup?.();
        break;
      }
    }
  }

  // ---- Main Simulation Tick ----
  function update(dt, keys, pointer) {
    // The solver takes a fixed number of substeps per tick. Feed it the same
    // 210 brush positions over 3.5 s on both runs, independent of display Hz.
    if (replayTimer <= 0) return tick(dt, keys, pointer);
    const interval = 1 / 60;
    replayAccumulator += dt;
    while (replayAccumulator + 1e-9 >= interval && replayTimer > 0) {
      replayAccumulator -= interval;
      tick(interval, keys, pointer);
    }
  }

  function tick(dt, keys, pointer) {
    if (pointer) pointerRef = pointer;
    const real = Math.min(dt, 1 / 24);
    time += real;
    fpsEstimate = Math.round(lerp(fpsEstimate, 1 / Math.max(0.004, dt), 0.12));
    if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - real);
    if (soundCd > 0) soundCd = Math.max(0, soundCd - real);
    if (eruptTimer > 0) eruptTimer = Math.max(0, eruptTimer - real);
    if (monsoonTimer > 0) monsoonTimer = Math.max(0, monsoonTimer - real);

    // K / L live cross-section slice sweep
    if (sliceMode && keys) {
      if (keys.has("KeyK")) sliceZ = clamp(sliceZ - real * 4.2, -6.2, 6.2);
      if (keys.has("KeyL")) sliceZ = clamp(sliceZ + real * 4.2, -6.2, 6.2);
    }
    shiftHeld = !!(keys && (keys.has("ShiftLeft") || keys.has("ShiftRight")));

    // Resolve active brush: either manual player sculpt OR 3.5s guided A/B Replay Carve in Step 3
    let brushActive = false;
    let bx = 0, bz = 0, bKind = brushIdx, bStr = 0, bShift = false;

    if (sculpting && cursor.active) {
      if (replayTimer > 0) {
        replayTimer = 0;
        requestHudRefresh?.();
      }
      brushActive = true;
      bx = cursor.x; bz = cursor.z; bKind = brushIdx;
      bShift = cursor.shift || shiftHeld;
      bStr = bShift ? -1.85 : 1.85;

      // Rate-limited tactile audio ONLY while user sculpts
      if (soundCd <= 0) {
        if (bKind === 1) { audio?.waterRipple?.(); soundCd = 0.42; }
        else if (bKind === 2) { audio?.golemShatter?.(false); soundCd = 0.55; }
        else { audio?.wallClick?.(!bShift); soundCd = 0.24; }
      }
    } else if (replayTimer > 0) {
      const prevReplay = replayTimer;
      replayTimer = replayTimer <= real + 1e-9 ? 0 : replayTimer - real;
      const tNorm = clamp(1 - replayTimer / REPLAY_DUR, 0, 1);
      // Sweep a strong automated river stream down the exact same NE highland slope for 3.0s, then let it settle 0.5s
      if (tNorm < 0.86) {
        const sT = tNorm / 0.86;
        const wobble = Math.sin(sT * Math.PI * 3.0) * 0.22;
        brushActive = true;
        bKind = 1; // Water Spring
        bx = lerp(2.20, 1.15, sT) + wobble;
        bz = lerp(-1.55, 0.10, sT) - wobble * 0.4;
        bStr = 2.65;
      }
      if (prevReplay > 0 && replayTimer === 0) {
        requestHudRefresh?.();
      }
    }

    const simOpts = {
      mudOn,
      rainRate: monsoonTimer > 0 ? 0.055 : 0.0,
      eruptRate: eruptTimer > 0 ? 0.95 : 0.0,
      springRate: 0.045,
      time,
      brushX: bx,
      brushZ: bz,
      brushRadius: BRUSH_RADIUS[bKind] || 1.28,
      brushKind: bKind,
      brushStrength: brushActive ? bStr : 0,
    };

    if (useGpu && gpuSim) {
      if (gpuSim.isLost) {
        fallbackFromGpu("WebGPU device lost", true);
        cpuSim.step(2, 0.022, simOpts);
      } else {
        gpuSim.step(3, 0.018, simOpts);
        if (gpuSim && gpuSim.isLost) fallbackFromGpu("WebGPU compute failed", true);
      }
    } else {
      cpuSim.step(2, 0.022, simOpts);
    }

    // Real outcome-based quest evaluation (measured directly from terrain height / river flow state!)
    const sim = activeSim();
    if (questStep === 1) {
      // Step 1 ("Block the Lava!"): measure actual solidH gain above baseline within r <= 2.0 of QUEST1_POS
      let sumGain = 0;
      let raisedProbes = 0;
      const gains = new Array(QUEST1_PROBES.length);
      for (let i = 0; i < QUEST1_PROBES.length; i++) {
        const sm = sim.sampleAtWorld(QUEST1_PROBES[i][0], QUEST1_PROBES[i][1]);
        const g = Math.max(0, sm.solidH - quest1BaseHeights[i] - 0.04);
        gains[i] = g;
        sumGain += g;
        if (g >= 0.24) raisedProbes++;
      }
      gains.sort((a, b) => b - a);
      const avgGain = sumGain / QUEST1_PROBES.length;
      const coreAvg = (gains[0] + gains[1] + gains[2] + gains[3] + gains[4]) / 5;
      // Require real mud barrier raised across the ridge (>= 0.36 avg across ring or >= 0.90 across >= 5 probes)
      const pAvg = avgGain / 0.36;
      const pCore = raisedProbes >= 5 ? coreAvg / 0.90 : (coreAvg / 0.90) * (raisedProbes / 5);
      questProgress = userInteracted ? clamp(Math.max(pAvg, pCore), 0, 1) : 0;
      if (questProgress >= 1 && userInteracted) advanceQuestStep(2);
    } else if (questStep === 2) {
      // Step 2 ("Carve a River!"): measure real water poured near QUEST2_POS & flowing down the valley path
      const srcVals = new Array(QUEST2_SOURCE_PROBES.length);
      for (let i = 0; i < QUEST2_SOURCE_PROBES.length; i++) {
        const sm = sim.sampleAtWorld(QUEST2_SOURCE_PROBES[i][0], QUEST2_SOURCE_PROBES[i][1]);
        const wGain = Math.max(0, sm.water - quest2BaseSourceW[i] - 0.025);
        quest2PeakSource[i] = Math.max(quest2PeakSource[i], clamp(wGain / 0.14, 0, 1));
        srcVals[i] = quest2PeakSource[i];
      }
      srcVals.sort((a, b) => b - a);
      const srcScore = (srcVals[0] + srcVals[1] + srcVals[2]) / 3;

      const valVals = new Array(QUEST2_VALLEY_PROBES.length);
      for (let i = 0; i < QUEST2_VALLEY_PROBES.length; i++) {
        const sm = sim.sampleAtWorld(QUEST2_VALLEY_PROBES[i][0], QUEST2_VALLEY_PROBES[i][1]);
        const wGain = Math.max(0, sm.water - quest2BaseValleyW[i] - 0.030);
        const mGain = Math.max(0, sm.mud - quest2BaseValleyM[i] - 0.015);
        if (srcScore > 0.28) {
          quest2PeakValley[i] = Math.max(quest2PeakValley[i], clamp(wGain / 0.11 + mGain / 0.075, 0, 1));
        }
        valVals[i] = quest2PeakValley[i];
      }
      valVals.sort((a, b) => b - a);
      const valScore = (valVals[0] + valVals[1] + valVals[2] + valVals[3] + valVals[4]) / 5;
      questProgress = userInteracted ? clamp(srcScore * 0.30 + valScore * 0.70, 0, 1) : 0;

      if (questProgress >= 0.55 && !step2CottageSpawned) {
        spawnStep2ValleyCottage();
      }
      if (questProgress >= 1 && userInteracted) {
        spawnStep2ValleyCottage();
        advanceQuestStep(3);
      }
    }

    updateSettlersAndSettlements(real);
    buildPropInstances();
  }

  // ---- 2D HUD & Single Clean Mission Pill Overlay ----
  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    ctx.clearRect(0, 0, cssW, cssH);
    const pl = lang === "pl";
    lastLang = lang;
    const sim = activeSim();

    if (!document.body.classList.contains("no-hud")) {
      // ONE subtle pulsing guide callout on the active quest target in Steps 1-2; ZERO pills in Step 3!
      if (viewProj && (questStep === 1 || questStep === 2)) {
        const tgt = questStep === 1 ? QUEST1_POS : QUEST2_POS;
        const ty = sim.sampleAtWorld(tgt[0], tgt[1]).surfaceH + 0.95 + Math.sin(time * 4.2) * 0.10;
        const tp = projectToScreen(viewProj, tgt[0], ty, tgt[1], cssW, cssH);
        if (tp) {
          const callout = questStep === 1
            ? (pl ? "PRZECIĄGNIJ TU · USYP TAMĘ" : "DRAG HERE · PILE MUD DAM")
            : (pl ? "PRZECIĄGNIJ TU · LEJ WODĘ" : "DRAG HERE · POUR WATER");
          drawWorldPill(ctx, tp.x, tp.y - 12, callout, questStep === 1 ? "#fbbf24" : "#22d3ee", cssW, cssH, 10);
        }
      }

      // ONE clean top-center Mission Pill with 3 step dots & live progress bar (ZERO telemetry box!)
      if (questStep === 1) {
        drawMissionPill(ctx, {
          step: 1,
          total: 3,
          title: pl ? "Krok 1/3 · Zablokuj lawę!" : "Step 1/3 · Block the Lava!",
          sub: pl ? "Przeciągnij w złotym kręgu, by usypać tamę z błota" : "Left-drag on the golden ring to pile a protective mud dam",
          progress: questProgress,
          accent: "#fbbf24",
          done: false,
          cssW,
        });
      } else if (questStep === 2) {
        drawMissionPill(ctx, {
          step: 2,
          total: 3,
          title: pl ? "Krok 2/3 · Wyżłób rzekę!" : "Step 2/3 · Carve a River!",
          sub: pl ? "Przeciągnij w turkusowym kręgu — zazieleń dolinę" : "Left-drag on the turquoise ring to green the valley",
          progress: questProgress,
          accent: "#22d3ee",
          done: false,
          cssW,
        });
      } else {
        const cs = sim.metrics.canyonScore;
        const subText = replayTimer > 0
          ? (mudOn
            ? (pl ? `Powtórka rzeki (Błoto WŁ) · Kanion ${cs}` : `Replaying carve (Mud ON) · Canyon ${cs}`)
            : (pl ? `Powtórka rzeki (Błoto WYŁ) · Kanion ${cs}` : `Replaying carve (Mud OFF) · Canyon ${cs}`))
          : (mudOn
            ? (pl ? `Błoto: Miękka delta · Kanion ${cs} · Przeciągnij` : `Mud: Soft Delta · Canyon ${cs} · Drag to sculpt`)
            : (pl ? `Skała: Ostry kanion · ${cs} · [T] porównaj` : `Stone: Sharp Canyon · ${cs} · [T] compare`));
        drawMissionPill(ctx, {
          step: 3,
          total: 3,
          title: pl ? "Porównaj Błoto vs Skałę [T] · Sandbox" : "Compare Mud vs Stone [T] · Free Sandbox",
          sub: subText,
          progress: replayTimer > 0 ? clamp(1 - replayTimer / REPLAY_DUR, 0, 1) : null,
          accent: mudOn ? "#34d399" : "#fb923c",
          done: toggledAB && replayTimer <= 0,
          cssW,
        });

        // Compact single Canyon Score chip in bottom-right (ONLY in Step 3)
        const chipLabel = mudOn
          ? (pl ? `Błoto: Miękka delta · Kanion ${cs}` : `Mud: Soft Delta · Canyon ${cs}`)
          : (pl ? `Skała: Ostry kanion · ${cs}` : `Stone: Sharp Canyon · ${cs}`);
        const chipAccent = mudOn ? "#34d399" : "#fb923c";
        ctx.save();
        ctx.font = "700 11px ui-monospace, SFMono-Regular, Menlo, monospace";
        const tw = ctx.measureText(chipLabel).width;
        const cw = Math.ceil(tw + 30);
        const ch = 26;
        const cx = Math.max(12, cssW - cw - 16);
        const cy = cssH - (sliceMode ? 68 : 38);
        ctx.fillStyle = "rgba(11, 16, 30, 0.84)";
        ctx.strokeStyle = chipAccent;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cw, ch, 9);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 12, cy + ch * 0.5, 4, 0, Math.PI * 2);
        ctx.fillStyle = chipAccent;
        ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(chipLabel, cx + 21, cy + ch * 0.5 + 0.5);
        ctx.restore();
      }

      // Subtle compact strata legend at bottom-center ONLY while Cross-Section Slice [C] is active
      if (sliceMode) {
        const items = pl
          ? [["#475569", "Skała"], ["#c48a47", "Gleba"], ["#d9942e", "Błoto"], ["#ff6b14", "Lawa"], ["#22b8e6", "Woda"]]
          : [["#475569", "Rock"], ["#c48a47", "Soil"], ["#d9942e", "Mud"], ["#ff6b14", "Lava"], ["#22b8e6", "Water"]];
        ctx.save();
        ctx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, monospace";
        const padW = 285;
        const px = (cssW - padW) * 0.5;
        const py = cssH - 36;
        ctx.fillStyle = "rgba(11, 16, 30, 0.80)";
        ctx.strokeStyle = "rgba(56, 189, 248, 0.65)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(px, py, padW, 24, 8);
        ctx.fill();
        ctx.stroke();
        let lx = px + 14;
        for (const [col, lbl] of items) {
          ctx.fillStyle = col;
          ctx.fillRect(lx, py + 8, 8, 8);
          ctx.fillStyle = "#e2e8f0";
          ctx.textBaseline = "middle";
          ctx.fillText(lbl, lx + 11, py + 12.5);
          lx += ctx.measureText(lbl).width + 20;
        }
        ctx.restore();
      }
    }

    drawBanner(ctx, bannerText, bannerColor, bannerTimer, cssW);
  }

  // ---- Input & Actions ----
  function selectBrush(idx) {
    brushIdx = ((idx % BRUSH_NAMES.length) + BRUSH_NAMES.length) % BRUSH_NAMES.length;
    if (userInteracted) audio?.ruleSwitch?.(true);
    requestHudRefresh?.();
  }

  function triggerMonsoon() {
    eruptTimer = 3.2;
    monsoonTimer = 5.6;
    if (userInteracted) {
      audio?.waterRipple?.();
      audio?.golemShatter?.(false);
    }
    setBanner(
      lastLang === "pl"
        ? "MONSUN I ERUPCJA! LAWA + WODA = NOWY BAZALT"
        : "MONSOON & SURGE! LAVA + WATER = FRESH BASALT",
      "#38bdf8",
      2.2
    );
  }

  function startReplayCarve() {
    userInteracted = true;
    const nextMudOn = !mudOn;
    cpuSim.reset();
    if (gpuSim && !gpuSim.isLost) gpuSim.reset();
    mudOn = nextMudOn;
    questStep = 3;
    questProgress = 1;
    toggledAB = true;
    eruptTimer = 0;
    monsoonTimer = 0;
    sculpting = false;
    seedSettlers();
    replayAccumulator = 0;
    time = 0;
    replayTimer = REPLAY_DUR;
    audio?.ruleSwitch?.(mudOn);
    audio?.waterRipple?.();
    setBanner(
      mudOn
        ? (lastLang === "pl" ? "POWTÓRKA: LEPKIE BŁOTO WŁ — MIĘKKA DELTA" : "REPLAY CARVE · VISCOUS MUD ON (SOFT DELTA)")
        : (lastLang === "pl" ? "POWTÓRKA: LEPKIE BŁOTO WYŁ — OSTRY KANION" : "REPLAY CARVE · VISCOUS MUD OFF (SHARP CANYON)"),
      mudOn ? "#34d399" : "#fb923c",
      2.4
    );
    requestHudRefresh?.();
  }

  reset();

  return {
    defaultCam,
    reset,
    onActivate() {
      isActive = true;
      if (gpuSim) gpuSim.setVisible(useGpu);
    },
    onDeactivate() {
      isActive = false;
      if (gpuSim) gpuSim.setVisible(false);
    },
    getActions(lang) {
      const pl = lang === "pl";
      if (questStep === 1) {
        return [
          {
            id: "brush-mud",
            label: pl ? "Rzeźb błoto (Aktywne)" : "Sculpt Mud (Active)",
            pressed: brushIdx === 0,
          },
          {
            id: "skip-sandbox",
            label: pl ? "Przejdź do Sandboxa" : "Skip to Sandbox",
            pressed: false,
          },
        ];
      }
      if (questStep === 2) {
        return [
          {
            id: "brush-water",
            label: brushIdx === 1
              ? (pl ? "Lej wodę (Aktywne)" : "Pour Water (Active)")
              : (pl ? "Lej wodę" : "Pour Water"),
            pressed: brushIdx === 1,
          },
          {
            id: "brush-mud",
            label: brushIdx === 0
              ? (pl ? "Rzeźb błoto (Aktywne)" : "Sculpt Mud (Active)")
              : (pl ? "Rzeźb błoto" : "Sculpt Mud"),
            pressed: brushIdx === 0,
          },
          {
            id: "skip-sandbox",
            label: pl ? "Przejdź do Sandboxa" : "Skip to Sandbox",
            pressed: false,
          },
        ];
      }
      // Step 3 / Free Sandbox: clean 5 controls (Reset is already provided by the shell card!)
      const brushName = (pl ? ["Błoto", "Woda", "Lawa"] : ["Mud", "Water", "Lava"])[brushIdx] || "Mud";
      return [
        {
          id: "toggle-mud",
          label: mudOn
            ? (pl ? "Lepkie błoto: WŁ [T]" : "Viscous Mud: ON [T]")
            : (pl ? "Lepkie błoto: WYŁ [T]" : "Viscous Mud: OFF [T]"),
          pressed: mudOn,
        },
        {
          id: "replay-carve",
          label: pl ? "Powtórz żłobienie (Błoto vs Skała)" : "Replay Carve (Mud vs Stone)",
          pressed: replayTimer > 0,
        },
        {
          id: "cycle-brush",
          label: pl ? `Pędzel: ${brushName} [1–3]` : `Brush: ${brushName} [1–3]`,
          pressed: false,
        },
        {
          id: "slice",
          label: sliceMode
            ? (pl ? "Przekrój: WŁ [C]" : "Cross-Section: ON [C]")
            : (pl ? "Przekrój [C]" : "Cross-Section [C]"),
          pressed: sliceMode,
        },
        {
          id: "monsoon",
          label: pl ? "Monsun [V]" : "Monsoon [V]",
          pressed: monsoonTimer > 0,
        },
      ];
    },
    getControls(lang) {
      return this.getActions(lang);
    },
    onAction(id) {
      userInteracted = true;
      if (id === "toggle-mud") {
        mudOn = !mudOn;
        if (questStep === 3) toggledAB = true;
        audio?.ruleSwitch?.(mudOn);
        setBanner(
          mudOn
            ? (lastLang === "pl" ? "LEPKIE BŁOTO WŁ — MIĘKKIE DOLINY I DELTY" : "VISCOUS MUD ON — SOFT VALLEYS & DELTAS")
            : (lastLang === "pl" ? "LEPKIE BŁOTO WYŁ — OSTRE KANIONY SIATKI" : "VISCOUS MUD OFF — RAZOR GRID CANYONS"),
          mudOn ? "#34d399" : "#fb923c",
          2.0
        );
      } else if (id === "replay-carve") {
        startReplayCarve();
      } else if (id === "skip-sandbox") {
        questStep = 3;
        questProgress = 1;
        audio?.ruleSwitch?.(true);
      } else if (id === "cycle-brush") {
        selectBrush(brushIdx + 1);
      } else if (id === "brush-mud" || id === "brush-earth") {
        selectBrush(0);
      } else if (id === "brush-water") {
        selectBrush(1);
      } else if (id === "brush-lava") {
        selectBrush(2);
      } else if (id === "monsoon" || id === "erupt") {
        triggerMonsoon();
      } else if (id === "xray") {
        xray = !xray;
        audio?.ruleSwitch?.(xray);
      } else if (id === "slice") {
        sliceMode = !sliceMode;
        if (sliceMode) sliceZ = 0.6;
        audio?.ruleSwitch?.(sliceMode);
      } else if (id === "engine" && gpuAvailable) {
        useGpu = !useGpu;
        gpuSim?.setVisible(isActive && useGpu);
        reset();
        audio?.ruleSwitch?.(useGpu);
      }
      requestHudRefresh?.();
    },
    onKeyDown(code, repeat) {
      if (repeat) return;
      if (code === "KeyT") this.onAction("toggle-mud");
      else if (code === "KeyX") this.onAction("xray");
      else if (code === "KeyC") this.onAction("slice");
      else if (code === "KeyV") this.onAction("monsoon");
      else if (code === "KeyE") this.onAction("engine");
      else if (code === "KeyF") { userInteracted = true; selectBrush(brushIdx + 1); }
      else if (code === "Digit1") { userInteracted = true; selectBrush(0); }
      else if (code === "Digit2") { userInteracted = true; selectBrush(1); }
      else if (code === "Digit3") { userInteracted = true; selectBrush(2); }
    },
    onPointerDown({ world, button, shiftKey }) {
      // Right-click or middle-click always orbits the 3D island camera
      if (button !== 0) return false;
      const half = WORLD_SIZE * 0.5 - 0.2;
      let hit = pointerRef ? rayTerrain(pointerRef.x, pointerRef.y) : null;
      if (!hit && world && Math.abs(world[0]) <= half && Math.abs(world[2]) <= half) {
        hit = { x: world[0], z: world[2] };
      }
      if (!hit) return false;
      userInteracted = true;
      sculpting = true;
      cursor.active = true;
      cursor.x = hit.x;
      cursor.z = hit.z;
      cursor.shift = !!shiftKey;
      return true;
    },
    onPointerMove({ world, down, claimed }) {
      const half = WORLD_SIZE * 0.5 - 0.2;
      let hit = pointerRef ? rayTerrain(pointerRef.x, pointerRef.y) : null;
      if (!hit && world && Math.abs(world[0]) <= half && Math.abs(world[2]) <= half) {
        hit = { x: world[0], z: world[2] };
      }
      if (hit) {
        cursor.active = true;
        cursor.x = hit.x;
        cursor.z = hit.z;
        cursor.shift = shiftHeld;
      } else if (!claimed) {
        cursor.active = false;
      }
      if (!down) sculpting = false;
    },
    onPointerUp() {
      sculpting = false;
    },
    update,
    render(w, h, cam, ovCtx, cssW, cssH, lang) {
      lastCam = cam;
      lastAspect = w / Math.max(1, h);
      lastLang = lang;
      const guideKind = questStep === 1 ? 1 : questStep === 2 ? 2 : 0;
      const guidePos = questStep === 1 ? QUEST1_POS : QUEST2_POS;
      const scene = {
        time,
        xray,
        sliceMode,
        sliceZ,
        mudOn,
        cursorActive: cursor.active,
        cursorX: cursor.x,
        cursorZ: cursor.z,
        cursorShift: cursor.shift || shiftHeld,
        brushKind: brushIdx,
        brushRadius: BRUSH_RADIUS[brushIdx] || 1.28,
        guideKind,
        guideX: guidePos[0],
        guideZ: guidePos[1],
        guideRadius: questStep === 1 ? 1.55 : 1.60,
        propData,
        propCount,
      };
      let viewProj;
      if (useGpu && gpuSim && !gpuSim.isLost) {
        const res = gpuSim.drawFrame(w, h, cam, scene);
        if (gpuSim && gpuSim.isLost) {
          fallbackFromGpu("WebGPU render failed", true);
          viewProj = glRenderer.drawFrame(w, h, cam, scene).viewProj;
        } else {
          viewProj = res.viewProj;
        }
      } else {
        if (useGpu && (!gpuSim || gpuSim.isLost)) fallbackFromGpu("WebGPU device lost", true);
        viewProj = glRenderer.drawFrame(w, h, cam, scene).viewProj;
      }
      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      const sim = activeSim();
      return {
        backend: useGpu && gpuSim ? "webgpu" : "cpu",
        gridSize: sim.N,
        fps: fpsEstimate,
        viscousOn: mudOn,
        brush: BRUSH_NAMES[brushIdx],
        sliceOn: sliceMode,
        settlements: settlements.length,
        replaying: replayTimer > 0,
        canyonScore: sim.metrics.canyonScore,
        lavaRockPct: sim.metrics.lavaRockPct,
        questStep,
      };
    },
  };
}

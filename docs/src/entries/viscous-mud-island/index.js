// Playable Entry #48: Viscous Mud, Lava & Living Deltas — From Dust in WebGPU.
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
import { projectToScreen, drawBanner, drawMobilePill, drawWorldPill } from "../../studio-gl.js";
import {
  createWebGpuIslandSim,
  generateInitialIsland,
  WORLD_SIZE,
  SEA_LEVEL,
  VOLCANO_POS,
  SPRING_POS,
} from "./sim-wgpu.js?v=27";

const CPU_N = 48; // [H] CPU fallback grid resolution (48x48 = 2,304 cells)
const BRUSH_NAMES = ["earth", "water", "lava", "flatten"];
const BRUSH_RADIUS = [1.35, 1.20, 1.05, 1.55]; // [H] tuned sculpting brush radii (world units)
const MAX_PROPS = 768;
const DEMO_LOOP_SEC = 45.0; // [H] 45 s looping auto-demo choreography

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
    updateMetrics();
  }

  function idxClamped(ix, iz) {
    const cx = ix < 0 ? 0 : ix >= N ? N - 1 : ix;
    const cz = iz < 0 ? 0 : iz >= N ? N - 1 : iz;
    return (cz * N + cx) * 4;
  }

  function updateMetrics() {
    let land = 0, canyonSum = 0, mudCells = 0, flatCells = 0, basaltCells = 0;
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
        const lap = Math.abs(hL + hR + hT + hB - 4 * h);
        canyonSum += lap * 7.5 + Math.abs(gx - gz) * 1.15;
        const slope = Math.max(gx, gz) / (2 * dx);
        if (slope < 0.30 && water < 0.14 && lava < 0.01 && (geo[o + 1] + mud) > 0.12 && h < SEA_LEVEL + 1.55) {
          flatCells++;
        }
      }
    }
    const denom = Math.max(1, land);
    metrics.canyonScore = Math.min(100, Math.round((canyonSum / denom) * 28));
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

          const talus = dx * 0.62;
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
          const axisFlux = Math.max(flux[o], flux[o + 1], flux[o + 2], flux[o + 3]);
          const carve = Math.min(soil * 0.45, axisFlux * dt * 0.55 * (0.35 + Math.min(3, slope)));
          const bankDep = Math.max(0, (Math.max(flux[oL + 1], flux[oR], flux[oT + 3], flux[oB + 2]) - axisFlux) * dt * 0.22);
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
        const wetness = clamp(Math.max(aux[o + 3] * (1 - dt * 0.06), clamp(water * 3.5 + mud * 2.5 + adjWater * 1.4, 0, 1)), 0, 1);
        if (lava > 0.006) veg = Math.max(0, veg - dt * (3.5 + lava * 14));
        else if (water > 0.18 || sC < SEA_LEVEL + 0.04) veg = Math.max(0, veg - dt * 0.45);
        else if (soil > 0.10 && slope < 0.72 && freshBasalt < 0.35) {
          veg = Math.min(1, veg + dt * 0.10 * clamp(soil * (0.55 + wetness * 0.65) + mud * 0.8, 0, 1));
        }

        // Springs, volcano & monsoon
        const dSp = Math.hypot(wx - SPRING_POS[0], wz - SPRING_POS[1]);
        if (dSp < 0.78 && springRate > 0) water += springRate * (1 - dSp / 0.78) * dt;

        const dVo = Math.hypot(wx - VOLCANO_POS[0], wz - VOLCANO_POS[1]);
        if (dVo < 0.82) {
          const wv = 1 - dVo / 0.82;
          const targetLava = 0.28 * wv;
          if (lava < targetLava) lava += (targetLava - lava) * dt * 1.2;
          if (eruptRate > 0.001) lava += eruptRate * wv * dt;
        }
        if (rainRate > 0.001 && sC > SEA_LEVEL + 0.18) {
          const drop = 0.65 + 0.35 * Math.abs(Math.sin(ix * 12.9898 + iz * 78.233 + tNow * 9.3));
          water += rainRate * drop * dt;
        }

        // God-breath brush
        if (Math.abs(bStr) > 0.0005) {
          const bd = Math.hypot(wx - bx, wz - bz);
          if (bd < bRad) {
            const fall = Math.pow(1 - bd / bRad, 1.6);
            if (bKind === 0) {
              if (bStr > 0) {
                soil = Math.min(5.2, soil + bStr * fall * dt * 2.2);
                if (mudOn) mud = Math.min(3.0, mud + bStr * fall * dt * 0.35);
              } else {
                const rem = -bStr * fall * dt * 2.4;
                const tm = Math.min(mud, rem); mud -= tm;
                const ts = Math.min(soil, rem - tm); soil -= ts;
                rock = Math.max(0.06, rock - (rem - tm - ts) * 0.45);
              }
            } else if (bKind === 1) {
              water = clamp(water + bStr * fall * dt * (bStr > 0 ? 3.0 : 3.5), 0, 3.6);
            } else if (bKind === 2) {
              if (bStr > 0) {
                lava = Math.min(3.2, lava + bStr * fall * dt * 2.4);
                veg = Math.max(0, veg - fall * dt * 5.0);
              } else {
                const cool = Math.min(lava, -bStr * fall * dt * 3.0);
                lava -= cool; rock = Math.min(6.5, rock + cool * 0.9);
                steam = Math.min(1, steam + cool * 15);
                freshBasalt = Math.min(1, freshBasalt + cool * 10);
              }
            } else {
              const avg = (sL + sR + sT + sB) * 0.25;
              if (bStr > 0) {
                soil = clamp(soil + (avg - sC) * clamp(fall * dt * 14, 0, 0.65), 0, 5.2);
                if (mudOn && sC > SEA_LEVEL + 0.05) mud = Math.min(3.0, mud + fall * dt * 0.12);
              } else {
                soil = clamp(soil + (Math.sin(ix * 4.1 + iz * 7.3) * 0.35) * fall * dt * 3, 0, 5.2);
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
  vec3 baseSea = mix(vec3(0.06, 0.16, 0.28), vec3(0.020, 0.048, 0.095), clinical);
  vec3 horizon = mix(vec3(0.08, 0.22, 0.36), vec3(0.024, 0.062, 0.120), clinical);
  vec3 zenith  = mix(vec3(0.03, 0.10, 0.22), vec3(0.012, 0.028, 0.062), clinical);
  vec3 col = mix(baseSea, horizon, smoothstep(0.45, 0.80, uv.y));
  col = mix(col, zenith, smoothstep(0.76, 1.0, uv.y));
  float sunD = length((uv - vec2(0.84, 0.88)) * vec2(1.3, 1.0));
  col += vec3(0.18, 0.13, 0.07) * exp(-sunD * 4.2) * (1.0 - clinical * 0.85);
  return col;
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
  vec3 baseSea = mix(vec3(0.06, 0.16, 0.28), vec3(0.020, 0.048, 0.095), clinical);
  vec3 horizon = mix(vec3(0.08, 0.22, 0.36), vec3(0.024, 0.062, 0.120), clinical);
  vec3 zenith  = mix(vec3(0.03, 0.10, 0.22), vec3(0.012, 0.028, 0.062), clinical);
  vec3 col = mix(baseSea, horizon, smoothstep(0.45, 0.80, uv.y));
  col = mix(col, zenith, smoothstep(0.76, 1.0, uv.y));
  float sunD = length((uv - vec2(0.84, 0.88)) * vec2(1.3, 1.0));
  col += vec3(0.18, 0.13, 0.07) * exp(-sunD * 4.2) * (1.0 - clinical * 0.85);
  return col;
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
  float strata = 0.84 + 0.16 * sin(solidY * 22.0 + vPos.x * 1.6 + detailN * 1.8);
  float basaltFactor = clamp(freshBasalt * 1.25 + smoothstep(0.32, 0.72, slopeVal) * 0.75, 0.0, 1.0);
  vec3 matCol = mix(vec3(0.055, 0.060, 0.072) * strata, vec3(0.032, 0.038, 0.048) * (0.85 + 0.30 * detailN) * strata, basaltFactor);
  float rough = 0.66;
  vec3 emissive = vec3(0.0);
  if (freshBasalt > 0.10 && lava < 0.025) {
    float c1 = abs(sin(vPos.x * 14.0 + vPos.z * 9.5 + detailN * 3.0));
    float c2 = abs(cos(vPos.z * 16.0 - vPos.x * 8.0 - detailN * 2.5));
    float crack = smoothstep(0.86, 0.985, max(1.0 - c1, 1.0 - c2));
    emissive += vec3(2.4, 0.52, 0.06) * crack * smoothstep(0.10, 0.75, freshBasalt) * 0.95;
  }
  float cliffExpose = smoothstep(0.35, 0.78, slopeVal);
  float soilMask = smoothstep(0.03, 0.22, soil) * (1.0 - cliffExpose * 0.88) * (1.0 - smoothstep(0.45, 0.85, freshBasalt) * 0.75);
  float beachMask = smoothstep(uSea + 0.26, uSea - 0.03, solidY);
  vec3 soilCol = mix(vec3(0.24, 0.15, 0.075), vec3(0.54, 0.39, 0.18), beachMask * 0.86) * (0.90 + 0.18 * microN) * mix(1.0, 0.64, wetness * 0.65);
  matCol = mix(matCol, soilCol, soilMask);
  rough = mix(rough, 0.78, soilMask);

  float vegMask = clamp(veg * (1.0 - cliffExpose * 0.92) * smoothstep(uSea + 0.06, uSea + 0.22, solidY), 0.0, 1.0);
  float canopyN = 0.55 * vnoise(vPos.xz * 7.8) + 0.45 * microN;
  vec3 vegCol = mix(vec3(0.022, 0.115, 0.028), vec3(0.078, 0.265, 0.052), smoothstep(0.18, 0.86, canopyN));
  matCol = mix(matCol, vegCol, vegMask * 0.95);
  rough = mix(rough, 0.86, vegMask);

  float mudMask = smoothstep(0.03, 0.14, mud);
  vec3 mudCol = mix(vec3(0.13, 0.068, 0.028), vec3(0.24, 0.135, 0.055), clamp(mud * 3.0, 0.0, 1.0) * (0.85 + 0.25 * detailN));
  matCol = mix(matCol, mudCol, mudMask * 0.96);
  rough = mix(rough, 0.25, mudMask);
  matCol = mix(matCol, matCol * 0.82, contour * 0.18 * (1.0 - smoothstep(0.02, 0.10, water)));

  float lavaMask = smoothstep(0.005, 0.042, lava);
  if (lavaMask > 0.01) {
    float flowWarp = vnoise(vPos.xz * 4.8 - vec2(t * 0.45, t * 0.35));
    float crustPattern = vnoise(vPos.xz * 10.5 + vec2(flowWarp * 2.2, -t * 0.6));
    float coreHeat = clamp(lava * 3.6, 0.0, 1.0) * (0.88 + 0.12 * sin(t * 4.5 + vPos.x * 3.2 - vPos.z * 2.8));
    float crustRidge = smoothstep(0.58, 0.84, crustPattern) * (1.0 - coreHeat * 0.48);
    vec3 magmaCore = mix(vec3(1.85, 0.32, 0.03), vec3(3.2, 0.95, 0.12), smoothstep(0.20, 0.90, coreHeat));
    matCol = mix(matCol, vec3(0.04, 0.014, 0.008), lavaMask);
    emissive = mix(emissive, magmaCore * (1.0 - crustRidge * 0.82), lavaMask * (0.62 + 0.38 * coreHeat));
    rough = mix(rough, 0.30, lavaMask);
  }

  float ndl = max(dot(N, L), 0.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), mix(16.0, 92.0, 1.0 - rough)) * (1.0 - rough) * (0.52 + 0.38 * mudMask);
  vec3 amb = mix(vec3(0.045, 0.085, 0.155), vec3(0.15, 0.23, 0.34), N.y * 0.5 + 0.5);
  vec3 lit = matCol * (amb + vec3(1.68, 1.50, 1.24) * ndl) + vec3(1.0, 0.95, 0.86) * spec + emissive;

  if (water > 0.006) {
    float wAlpha = smoothstep(0.006, 0.055, water);
    float rip = sin(vPos.x * 5.2 + t * 2.6) * cos(vPos.z * 4.8 - t * 2.2);
    vec3 Nw = normalize(vec3(rip * 0.042, 1.0, -rip * 0.042));
    float fresnel = pow(1.0 - max(dot(Nw, V), 0.0), 3.8);
    float depthTint = smoothstep(0.02, 0.62, water);
    vec3 waterCol = mix(vec3(0.015, 0.30, 0.34), vec3(0.006, 0.036, 0.105), depthTint);
    waterCol = mix(waterCol, vec3(0.18, 0.15, 0.075), clamp(mud * 2.6 + sedFlux * 0.35, 0.0, 0.52));
    float wSpec = pow(max(dot(Nw, normalize(L + V)), 0.0), 128.0) * 1.45;
    float foam = clamp(smoothstep(0.058, 0.010, water) * smoothstep(0.004, 0.014, water) * 0.58 + clamp((speed - 1.1) * 0.24, 0.0, 0.36), 0.0, 0.68);
    vec3 wLit = mix(lit, waterCol * (0.34 + 0.95 * max(dot(Nw, L), 0.0)), clamp(0.32 + depthTint * 0.62, 0.0, 0.94));
    vec3 wFinal = mix(wLit, vec3(0.14, 0.32, 0.48), fresnel * 0.42) + vec3(1.0, 0.97, 0.90) * wSpec + vec3(0.92, 0.97, 1.0) * foam * 0.62;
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
  fragColor = vec4(clamp(vCol.rgb * (0.38 + 0.78 * ndl), 0.0, 1.0), vCol.a);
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

  // Dynamic batched buffer for slice cap, 3D props & brush ring (10 floats/vert: pos3 + norm3 + rgba4)
  const MAX_SIMP_VERTS = 36000;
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
      const isTree = kind >= 2.5;
      for (const [p0, p1, p2, p3, nm] of CUBE_FACES) {
        const xform = (p) => {
          const t = isPy && p[1] > 0.5 ? 0.06 : isTree ? (p[1] > 0.5 ? 0.34 : 0.78) : 1;
          const lx = p[0] * t * sx, ly = p[1] * sy, lz = p[2] * t * sz;
          return [ox + lx * cy + lz * syw, oy + ly, oz - lx * syw + lz * cy];
        };
        const q0 = xform(p0), q1 = xform(p1), q2 = xform(p2), q3 = xform(p3);
        const nx = isEm ? 0 : nm[0] * cy + nm[2] * syw;
        const ny = isEm ? 2.0 : (isPy ? 0.65 : isTree ? 0.75 : nm[1]);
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

  function appendBrushRing(cx, cz, radius, brushKind, shift, time) {
    let vc = 0;
    const cols = [[0.98, 0.76, 0.24], [0.18, 0.88, 1.0], [1.0, 0.36, 0.12], [0.24, 0.94, 0.56]];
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
      vc = pushVert(simpData, vc, p00[0], y00, p00[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.92);
      vc = pushVert(simpData, vc, p10[0], y10, p10[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.92);
      vc = pushVert(simpData, vc, p11[0], y11, p11[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.92);
      vc = pushVert(simpData, vc, p00[0], y00, p00[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.92);
      vc = pushVert(simpData, vc, p11[0], y11, p11[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.92);
      vc = pushVert(simpData, vc, p01[0], y01, p01[1], 0, 1, 0, r * pulse, g * pulse, b * pulse, 0.92);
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

    // Glowing 3D brush ring
    if (s.cursorActive) {
      const vc = appendBrushRing(s.cursorX, s.cursorZ, s.brushRadius, s.brushKind, s.cursorShift, s.time);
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
  const defaultCam = { yaw: 0.48, pitch: 0.56, dist: 19.2, targetX: -2.0, targetY: 0.95, targetZ: 0.25, fovDeg: 40 };
  let mudOn = true;      // [T] Viscous Mud + Angle of Repose ON vs Raw Grid Erosion OFF
  let xray = false;      // [X] Flow / Sediment / Thermal X-Ray
  let sliceMode = false; // [C] Live Geological Cross-Section Slice
  let sliceZ = 0.6;      // K/L sweepable slice plane Z
  let brushIdx = 1;      // default [2] Water Spring so dragging immediately carves living deltas!
  let time = 0;
  let fpsEstimate = 60;
  let userInteracted = false;
  let demoClock = 0;
  let eruptTimer = 0;
  let monsoonTimer = 0;
  let lastLang = "en";
  let lastCam = null, lastAspect = 1.6;
  let pointerRef = null;
  let sculpting = false;
  let shiftHeld = false;
  let cursor = { active: false, x: 0, z: 0, shift: false };
  let soundCd = 0;

  let bannerText = "";
  let bannerColor = "#f59e0b";
  let bannerTimer = 0;
  function setBanner(t, c = "#f59e0b", dur = 2.0) { bannerText = t; bannerColor = c; bannerTimer = dur; }

  // Autonomous settlers, delta settlements, tropical trees & steam puffs
  const settlers = [];
  const settlements = [];
  const trees = [];
  const steamPuffs = [];
  const propData = new Float32Array(MAX_PROPS * 12);
  let propCount = 0;
  let settlerTimer = 0;

  function activeSim() {
    return useGpu && gpuSim ? gpuSim : cpuSim;
  }

  function seedSettlers() {
    settlers.length = 0;
    settlements.length = 0;
    trees.length = 0;
    steamPuffs.length = 0;
    const sim = activeSim();
    // Place 20 autonomous settlers around the sunlit southern/eastern fertile lowlands
    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 1.45 - 0.45;
      const rad = 2.1 + (i % 4) * 0.72;
      const sx = clamp(Math.cos(ang) * rad + 0.9, -5.2, 5.4);
      const sz = clamp(Math.sin(ang) * rad + 1.8, -2.5, 5.4);
      settlers.push({
        x: sx,
        z: sz,
        vx: 0,
        vz: 0,
        yaw: ang,
        phase: i * 1.37,
        settleScore: 0,
        hue: i % 3, // tunic palette
      });
    }
    // Seed 3 visible starting coastal settlements (1 terracotta house + 2 thatched huts)
    const starters = [[1.75, 2.55, 2], [-0.45, 3.25, 1], [3.15, 0.85, 1]];
    for (const [sx, sz, tier] of starters) {
      const sm = sim.sampleAtWorld(sx, sz);
      if (sm.solidH > SEA_LEVEL + 0.06 && sm.water < 0.14 && sm.lava < 0.01) {
        settlements.push({ x: sx, z: sz, tier, growth: 0.35, hp: 1.0, yaw: sx * 0.65 });
      }
    }
    // Deterministically scatter ~44 lush tropical trees across vegetated hillsides & terraces
    const hash1 = (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
      return s - Math.floor(s);
    };
    for (let i = 0; i < 160 && trees.length < 44; i++) {
      const rx = (hash1(i * 3.1 + 1.7) - 0.5) * 11.4;
      const rz = (hash1(i * 5.7 + 9.2) - 0.5) * 11.4;
      const dv = Math.hypot(rx - VOLCANO_POS[0], rz - VOLCANO_POS[1]);
      if (dv < 2.25) continue;
      if (settlements.some((b) => Math.hypot(b.x - rx, b.z - rz) < 1.05)) continue;
      if (trees.some((tr) => Math.hypot(tr.x - rx, tr.z - rz) < 0.72)) continue;
      const sm = sim.sampleAtWorld(rx, rz);
      if (sm.solidH > SEA_LEVEL + 0.14 && sm.solidH < 2.25 && sm.veg > 0.35 && sm.water < 0.08 && sm.lava < 0.008 && sm.slope < 0.72) {
        const szVar = 0.82 + hash1(i * 7.3 + 2.1) * 0.50;
        trees.push({
          x: rx,
          z: rz,
          scale: 1.0,
          maxH: 0.58 * szVar,
          canopyR: 0.50 * szVar,
          yaw: hash1(i * 11.1) * Math.PI * 2,
          tint: hash1(i * 13.7),
          burning: 0,
        });
      }
    }
  }

  function reset() {
    cpuSim.reset();
    if (gpuSim) gpuSim.reset();
    eruptTimer = 0;
    monsoonTimer = 0;
    demoClock = 0;
    bannerTimer = 0;
    sculpting = false;
    seedSettlers();
    requestHudRefresh?.();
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
      gpuAdapterLabel = [adapter.info?.vendor, adapter.info?.architecture].filter(Boolean).join(" / ");
      gpuDevice = await adapter.requestDevice();
      gpuSim = createWebGpuIslandSim(gpuDevice, gl.canvas);
      gpuAvailable = true;
      gpuLoading = false;
      useGpu = true;
      gpuSim.setVisible(isActive);
      reset();
      setBanner(
        lastLang === "pl"
          ? "WEBGPU 256×256 · 65 536 KOMÓREK NA ŻYWO"
          : "WEBGPU 256×256 · 65,536 CELLS LIVE",
        "#22d3ee",
        2.2
      );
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
        cur.slope < (mudOn ? 0.32 : 0.24) &&
        cur.water < 0.10 &&
        cur.lava < 0.008 &&
        (cur.mud > 0.012 || cur.veg > 0.18);

      if (primeDelta) s.settleScore += dt * (mudOn ? 1.0 : 0.45);
      else s.settleScore = Math.max(0, s.settleScore - dt * 1.4);

      if (s.settleScore > 2.6 && settlements.length < 12) {
        const tooClose = settlements.some((b) => Math.hypot(b.x - s.x, b.z - s.z) < 1.55);
        if (!tooClose) {
          settlements.push({ x: s.x, z: s.z, tier: 1, growth: 0, hp: 1.0, yaw: s.yaw });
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
      const sm = sim.sampleAtWorld(b.x, b.z);
      const lavaHit = sm.lava > 0.018;
      const floodHit = sm.water > 0.24 || sm.solidH < SEA_LEVEL + 0.01;
      const canyonUndermined = sm.slope > (mudOn ? 0.58 : 0.34);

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
        const fertileBoost = 0.55 + (sm.mud > 0.01 ? 0.65 : 0) + sm.veg * 0.55 + (mudOn ? 0.35 : -0.2);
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
      } else if (sm.veg > 0.30 && sm.water < 0.12) {
        tr.burning = Math.max(0, tr.burning - dt * 1.2);
        tr.scale = Math.min(1, tr.scale + dt * 0.10);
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
  }

  function totalPop() {
    let pop = settlers.length;
    for (const b of settlements) pop += b.tier === 1 ? 2 : b.tier === 2 ? 5 : 12;
    return pop;
  }

  // ---- Pack 3D Prop Instances (Huts, Houses, Castles, Settlers, Steam Puffs) ----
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

    // Lush Tropical Trees (~44 dynamic instanced trees across emerald slopes!)
    for (const tr of trees) {
      if (tr.scale < 0.08) continue;
      const sm = sim.sampleAtWorld(tr.x, tr.z);
      const y = sm.solidH - 0.03;
      const sc = tr.scale;
      const trunkH = tr.maxH * 0.52 * sc;
      const cr = tr.canopyR * sc;
      const ch = tr.maxH * 0.56 * sc;
      const b = tr.burning;
      // Warm woody trunk
      pushProp(tr.x, y, tr.z, tr.yaw, 0.10 * sc, trunkH, 0.10 * sc, 0, lerp(0.36, 0.14, b), lerp(0.24, 0.09, b), lerp(0.14, 0.07, b));
      // Lower fuller tropical canopy crown (kind 3)
      const g1r = lerp(lerp(0.08, 0.16, tr.tint), 0.72, b);
      const g1g = lerp(lerp(0.34, 0.46, tr.tint), 0.24, b);
      const g1b = lerp(lerp(0.11, 0.15, tr.tint), 0.06, b);
      pushProp(tr.x, y + trunkH * 0.85, tr.z, tr.yaw, cr, ch, cr, 3, g1r, g1g, g1b);
      // Upper sunlit crown tier (rotated 45 deg for rich multi-tiered palm/jungle silhouette!)
      const g2r = lerp(lerp(0.16, 0.26, tr.tint), 0.95, b);
      const g2g = lerp(lerp(0.48, 0.62, tr.tint), 0.42, b);
      const g2b = lerp(lerp(0.14, 0.18, tr.tint), 0.08, b);
      pushProp(tr.x, y + trunkH * 0.85 + ch * 0.58, tr.z, tr.yaw + 0.785, cr * 0.76, ch * 0.78, cr * 0.76, 3, g2r, g2g, g2b);
    }

    // Settlements (~1.8x larger & richer: stone plinths, thatched/terracotta roofs, warm glowing amber windows, castle towers!)
    for (const b of settlements) {
      const y = sim.sampleAtWorld(b.x, b.z).solidH - 0.04;
      const dmg = 1 - b.hp;
      const cy = Math.cos(b.yaw), sy = Math.sin(b.yaw);
      const toW = (lx, lz) => [b.x + lx * cy + lz * sy, b.z - lx * sy + lz * cy];

      if (b.tier === 1) {
        // Cozy Timber Hut (~1.8x scale) + stone plinth + overhanging golden thatched roof + glowing amber window
        pushProp(b.x, y, b.z, b.yaw, 0.68, 0.10, 0.68, 0, 0.46, 0.44, 0.42);
        pushProp(b.x, y + 0.09, b.z, b.yaw, 0.60, 0.42, 0.60, 0, lerp(0.74, 0.36, dmg), lerp(0.56, 0.24, dmg), 0.36);
        pushProp(b.x, y + 0.50, b.z, b.yaw, 0.80, 0.42, 0.80, 1, 0.90, 0.72, 0.30);
        // Warm glowing amber cottage window on front & side
        const [wx1, wz1] = toW(0.0, 0.31);
        pushProp(wx1, y + 0.22, wz1, b.yaw, 0.16, 0.15, 0.04, 2, 1.0, 0.78, 0.28);
        const [wx2, wz2] = toW(0.31, 0.0);
        pushProp(wx2, y + 0.22, wz2, b.yaw + Math.PI * 0.5, 0.14, 0.14, 0.04, 2, 1.0, 0.74, 0.24);
      } else if (b.tier === 2) {
        // Limestone-and-Timber House (~1.8x scale) + rich terracotta roof + chimney + glowing warm windows
        pushProp(b.x, y, b.z, b.yaw, 0.90, 0.12, 0.76, 0, 0.48, 0.46, 0.44);
        pushProp(b.x, y + 0.11, b.z, b.yaw, 0.82, 0.56, 0.68, 0, lerp(0.88, 0.45, dmg), lerp(0.82, 0.35, dmg), 0.72);
        pushProp(b.x, y + 0.66, b.z, b.yaw, 0.98, 0.50, 0.84, 1, 0.84, 0.31, 0.17);
        // Stone chimney
        const [cx, cz] = toW(0.24, -0.14);
        pushProp(cx, y + 0.68, cz, b.yaw, 0.16, 0.42, 0.16, 0, 0.52, 0.48, 0.46);
        // 3 warm glowing amber windows
        for (const [lx, lz, rot] of [[-0.20, 0.35, 0], [0.20, 0.35, 0], [0.42, 0.0, Math.PI * 0.5]]) {
          const [wx, wz] = toW(lx, lz);
          pushProp(wx, y + 0.30, wz, b.yaw + rot, 0.16, 0.17, 0.04, 2, 1.0, 0.80, 0.30);
        }
      } else {
        // Fortified Limestone Castle Keep (~1.8x scale) + 4 corner towers + central spire + glowing windows + crimson banner!
        pushProp(b.x, y, b.z, b.yaw, 1.24, 0.16, 1.24, 0, 0.46, 0.46, 0.48);
        pushProp(b.x, y + 0.14, b.z, b.yaw, 1.08, 0.78, 1.08, 0, lerp(0.86, 0.48, dmg), lerp(0.84, 0.38, dmg), 0.78);
        for (const [tx, tz] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) {
          const [wx, wz] = toW(tx, tz);
          pushProp(wx, y + 0.08, wz, b.yaw, 0.32, 1.08, 0.32, 0, 0.76, 0.75, 0.72);
          pushProp(wx, y + 1.15, wz, b.yaw, 0.40, 0.34, 0.40, 1, 0.20, 0.44, 0.80);
        }
        // Central citadel tower + terracotta spire + waving crimson-gold banner
        pushProp(b.x, y + 0.90, b.z, b.yaw, 0.48, 0.56, 0.48, 0, 0.90, 0.88, 0.82);
        pushProp(b.x, y + 1.45, b.z, b.yaw, 0.56, 0.34, 0.56, 1, 0.84, 0.30, 0.18);
        pushProp(b.x, y + 1.72, b.z, b.yaw, 0.06, 0.40, 0.06, 0, 0.98, 0.84, 0.24);
        pushProp(b.x + 0.14, y + 1.94, b.z, b.yaw + Math.sin(time * 5 + b.x) * 0.25, 0.30, 0.16, 0.04, 0, 0.96, 0.22, 0.18);
        // Warm glowing castle keep windows & arched lantern gate
        for (const [lx, lz, rot] of [[0.0, 0.55, 0], [-0.26, 0.55, 0], [0.26, 0.55, 0], [0.55, 0.0, Math.PI * 0.5]]) {
          const [wx, wz] = toW(lx, lz);
          pushProp(wx, y + 0.44, wz, b.yaw + rot, 0.16, 0.22, 0.05, 2, 1.0, 0.80, 0.30);
        }
      }
    }

    // 20 Autonomous Settlers (scaled up ~1.45x so they are crisp & readable!)
    const tunics = [[0.20, 0.72, 0.90], [0.95, 0.58, 0.18], [0.90, 0.28, 0.44]];
    for (const s of settlers) {
      const sm = sim.sampleAtWorld(s.x, s.z);
      const bob = Math.abs(Math.sin(s.phase)) * 0.06;
      const y = sm.surfaceH + bob;
      const c = tunics[s.hue];
      pushProp(s.x, y, s.z, s.yaw, 0.16, 0.24, 0.16, 0, c[0], c[1], c[2]);
      pushProp(s.x, y + 0.24, s.z, s.yaw, 0.13, 0.13, 0.13, 0, 0.96, 0.82, 0.68);
    }

    // Rising steam puffs above lava-meets-water basalt cooling zones
    for (const p of steamPuffs) {
      pushProp(p.x, p.y, p.z, p.x * 2 + time, p.sz, p.sz * 0.85, p.sz, 2, 0.94, 0.97, 1.0, clamp(p.life * 0.58, 0, 0.58));
    }
  }

  // ---- Auto-Demo Choreography (starts at t=0.6 s, loops every ~45 s, silent until userInteracted) ----
  function computeDemoBrush(dt) {
    demoClock += dt;
    if (demoClock >= DEMO_LOOP_SEC) {
      demoClock = 0;
      reset();
      return { active: false, x: 0, z: 0, kind: 1, strength: 0 };
    }
    if (demoClock < 0.6) {
      return { active: false, x: SPRING_POS[0], z: SPRING_POS[1], kind: 1, strength: 0 };
    }
    if (demoClock < 11.5) {
      // Phase 1: Pour mountain water spring along NE highland -> carves honey-like mud delta!
      const p = (demoClock - 0.6) / 10.9;
      const x = lerp(SPRING_POS[0] - 0.1, 1.35, Math.sin(p * Math.PI * 0.65));
      const z = lerp(SPRING_POS[1] + 0.2, -0.35, p) + Math.sin(p * 6.0) * 0.35;
      return { active: true, x, z, kind: 1, strength: 1.55 };
    }
    if (demoClock < 20.5) {
      // Phase 2: Sculpt earth levee & smooth coastal delta terrace so huts upgrade to castles!
      const p = (demoClock - 11.5) / 9.0;
      const kind = p < 0.5 ? 0 : 3;
      const x = lerp(-0.6, 2.2, p);
      const z = lerp(1.5, 3.0, Math.sin(p * Math.PI * 0.85));
      return { active: true, x, z, kind, strength: kind === 0 ? 0.85 : 1.25 };
    }
    if (demoClock < 30.5) {
      // Phase 3: Pour viscous molten lava from NW volcano into the central river -> basalt dam + steam!
      const p = (demoClock - 20.5) / 10.0;
      const x = lerp(VOLCANO_POS[0] + 0.35, -0.15, p);
      const z = lerp(VOLCANO_POS[1] + 0.45, 0.75, p);
      return { active: true, x, z, kind: 2, strength: 1.35 };
    }
    // Phase 4: Calm living delta observation before looping
    return { active: false, x: 0, z: 0, kind: 1, strength: 0 };
  }

  // ---- Main Simulation Tick ----
  function update(dt, keys, pointer) {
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

    // Resolve active brush (user sculpting OR silent auto-demo)
    let brushActive = false;
    let bx = 0, bz = 0, bKind = brushIdx, bStr = 0, bShift = false;

    if (!userInteracted) {
      const dm = computeDemoBrush(real);
      brushActive = dm.active;
      bx = dm.x; bz = dm.z; bKind = dm.kind; bStr = dm.strength;
      cursor.active = dm.active;
      cursor.x = dm.x; cursor.z = dm.z; cursor.shift = false;
      brushIdx = dm.kind;
    } else if (sculpting && cursor.active) {
      brushActive = true;
      bx = cursor.x; bz = cursor.z; bKind = brushIdx;
      bShift = cursor.shift || shiftHeld;
      bStr = bShift ? -1.75 : 1.75;

      // Rate-limited tactile audio ONLY when userInteracted is true
      if (soundCd <= 0) {
        if (bKind === 1) { audio?.waterRipple?.(); soundCd = 0.42; }
        else if (bKind === 2) { audio?.golemShatter?.(false); soundCd = 0.55; }
        else { audio?.wallClick?.(!bShift); soundCd = 0.24; }
      }
    }

    const simOpts = {
      mudOn,
      rainRate: monsoonTimer > 0 ? 0.048 : 0.0,
      eruptRate: eruptTimer > 0 ? 0.95 : 0.0,
      springRate: 0.065,
      time,
      brushX: bx,
      brushZ: bz,
      brushRadius: BRUSH_RADIUS[bKind] || 1.25,
      brushKind: bKind,
      brushStrength: brushActive ? bStr : 0,
    };

    if (useGpu && gpuSim) {
      gpuSim.step(3, 0.018, simOpts);
    } else {
      cpuSim.step(2, 0.022, simOpts);
    }

    updateSettlersAndSettlements(real);
    buildPropInstances();
  }

  // ---- 2D HUD & World Callout Overlay ----
  function drawOverlay(ctx, cssW, cssH, viewProj, lang) {
    ctx.clearRect(0, 0, cssW, cssH);
    const pl = lang === "pl";
    lastLang = lang;
    const compact = cssW < 640;
    const sim = activeSim();
    const m = sim.metrics;

    // World-space pills on desktop (Volcano Crater, Living Delta / Castle)
    if (viewProj && !compact && !document.body.classList.contains("no-hud")) {
      const vp = projectToScreen(viewProj, VOLCANO_POS[0], 3.7, VOLCANO_POS[1], cssW, cssH);
      if (vp) drawWorldPill(ctx, vp.x, vp.y - 14, pl ? "WULKAN · LAWA → BAZALT" : "VOLCANO · LAVA → BASALT", "#fb923c", cssW, cssH, 9.5);
      if (settlements.length > 0) {
        const best = settlements.reduce((a, b) => (b.tier > a.tier ? b : a), settlements[0]);
        const by = sim.sampleAtWorld(best.x, best.z).solidH + 1.1;
        const bp = projectToScreen(viewProj, best.x, by, best.z, cssW, cssH);
        if (bp) {
          const tierName = best.tier === 3
            ? (pl ? "ZAMEK NA DELCIE" : "DELTA CASTLE")
            : best.tier === 2
              ? (pl ? "OSADA NA DELCIE" : "DELTA VILLAGE")
              : (pl ? "CHATA OSADNIKÓW" : "SETTLER HUT");
          drawWorldPill(ctx, bp.x, bp.y - 12, tierName, mudOn ? "#4ade80" : "#facc15", cssW, cssH, 9.5);
        }
      }
    }

    if (!document.body.classList.contains("no-hud")) {
      const brushLabelsEn = ["[1] Earth", "[2] Water", "[3] Lava", "[4] Flatten"];
      const brushLabelsPl = ["[1] Ziemia", "[2] Woda", "[3] Lawa", "[4] Wyrównaj"];
      const bLbl = (pl ? brushLabelsPl : brushLabelsEn)[brushIdx];

      if (compact) {
        const badge = useGpu ? "GPU 256²" : "CPU 48²";
        drawMobilePill(
          ctx,
          `${badge} · ${mudOn ? (pl ? "LEPKIE BŁOTO WŁ" : "VISCOUS MUD ON") : (pl ? "SUROWA SIATKA WYŁ" : "RAW GRID OFF")} · ${bLbl}`,
          mudOn ? (useGpu ? "#22d3ee" : "#4ade80") : "#f97316",
          cssW
        );
      } else {
        const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
        const py = Math.max(54, Math.round(hdrBottom) + 6);
        const panelW = 270;
        const panelH = sliceMode ? 158 : 134;
        const px = cssW - panelW - 14;
        const bw = panelW - 24;

        ctx.save();
        ctx.fillStyle = "rgba(8, 13, 26, 0.84)";
        ctx.strokeStyle = !mudOn
          ? "rgba(249, 115, 22, 0.85)"
          : (useGpu ? "rgba(34, 211, 238, 0.82)" : "rgba(74, 222, 128, 0.82)");
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.roundRect(px, py, panelW, panelH, 10); ctx.fill(); ctx.stroke();

        ctx.textAlign = "left";
        ctx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = !mudOn ? "#fdba74" : (useGpu ? "#67e8f9" : "#86efac");
        const title = !mudOn
          ? (pl ? "SUROWE KANIONY [T]" : "RAW CANYONS · NO MUD [T]")
          : (pl ? "LEPKIE BŁOTO · ŻYWE DELTY" : "VISCOUS MUD · LIVING DELTAS");
        ctx.fillText(title, px + 12, py + 20, bw);

        ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        const rows = [
          [pl ? "Kaniony" : "Canyon", `${m.canyonScore} / 100`, m.canyonScore > 42 ? "#fca5a5" : "#86efac"],
          [pl ? "Błoto / Delty" : "Mud / Deltas", `${m.mudPct}% · ${m.flatDeltaPct}%`, "#fcd34d"],
          [pl ? "Osady" : "Villages", `${settlements.length} · ${totalPop()} ${pl ? "os." : "pop"}`, "#fde68a"],
          [pl ? "Silnik" : "Engine", `${useGpu ? "GPU 256²" : "CPU 48²"} · ${fpsEstimate} fps`, useGpu ? "#67e8f9" : "#a5b4fc"],
        ];
        rows.forEach(([k, v, c], r) => {
          const y = py + 41 + r * 19;
          ctx.fillStyle = "#94a3b8"; ctx.fillText(k, px + 12, y, 108);
          ctx.fillStyle = c; ctx.fillText(v, px + 124, y, bw - 112);
        });

        ctx.font = "600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx.fillStyle = "#94a3b8";
        ctx.fillText(
          pl
            ? `${bLbl} · LPM rzeźb · PPM obrót`
            : `${bLbl} · L-drag sculpt · R-drag orbit`,
          px + 12, py + 122, bw
        );

        if (sliceMode) {
          const ly = py + 144;
          const items = pl
            ? [["#475569", "Skała"], ["#b88245", "Gleba"], ["#d9942e", "Błoto"], ["#ff610f", "Lawa"], ["#29adeb", "Woda"]]
            : [["#475569", "Rock"], ["#b88245", "Soil"], ["#d9942e", "Mud"], ["#ff610f", "Lava"], ["#29adeb", "Water"]];
          let lx = px + 12;
          ctx.font = "700 9px ui-monospace, SFMono-Regular, Menlo, monospace";
          for (const [col, lbl] of items) {
            ctx.fillStyle = col;
            ctx.fillRect(lx, ly - 7, 6, 6);
            ctx.fillStyle = "#cbd5e1";
            ctx.fillText(lbl, lx + 8, ly);
            lx += ctx.measureText(lbl).width + 14;
          }
        }
        ctx.restore();
      }
    }

    drawBanner(ctx, bannerText, bannerColor, bannerTimer, cssW);
  }

  // ---- Input & Actions ----
  function selectBrush(idx) {
    brushIdx = ((idx % 4) + 4) % 4;
    if (userInteracted) audio?.ruleSwitch?.(true);
    requestHudRefresh?.();
  }

  function triggerEruption() {
    eruptTimer = 4.6;
    monsoonTimer = 5.4;
    if (userInteracted) {
      audio?.golemShatter?.(true);
      audio?.waterRipple?.();
    }
    setBanner(
      lastLang === "pl"
        ? "ERUPCJA WULKANU + MONSUN! LAWA + WODA = BAZALTOWE TAMY"
        : "VOLCANIC ERUPTION + MONSOON! LAVA + WATER = BASALT DAMS",
      "#fb923c",
      2.4
    );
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
      const brushName = (pl ? ["Ziemia", "Woda", "Lawa", "Wyrównaj"] : ["Earth", "Water", "Lava", "Flatten"])[brushIdx];
      const list = [
        {
          id: "toggle-mud",
          label: mudOn
            ? (pl ? "Lepkie błoto: WŁ [T]" : "Viscous Mud: ON [T]")
            : (pl ? "Surowe kaniony [T]" : "Raw Canyons [T]"),
          pressed: mudOn,
        },
        {
          id: "cycle-brush",
          label: pl ? `Pędzel: ${brushName} [1–4]` : `Brush: ${brushName} [1–4]`,
          pressed: false,
        },
        {
          id: "erupt",
          label: pl ? "Erupcja + Deszcz [V]" : "Erupt + Rain [V]",
          pressed: eruptTimer > 0,
        },
        {
          id: "slice",
          label: sliceMode ? (pl ? "Przekrój: WŁ [C]" : "Geo Slice: ON [C]") : (pl ? "Przekrój [C]" : "Geo Slice [C]"),
          pressed: sliceMode,
        },
        {
          id: "xray",
          label: xray ? (pl ? "X-Ray: WŁ [X]" : "Flow X-Ray: ON [X]") : (pl ? "X-Ray [X]" : "Flow X-Ray [X]"),
          pressed: xray,
        },
      ];
      if (gpuAvailable) {
        list.push({
          id: "engine",
          label: useGpu ? "GPU 256² [E]" : "CPU 48² [E]",
          pressed: useGpu,
        });
      }
      return list;
    },
    onAction(id) {
      userInteracted = true;
      if (id === "toggle-mud") {
        mudOn = !mudOn;
        audio?.ruleSwitch?.(mudOn);
        setBanner(
          mudOn
            ? (lastLang === "pl" ? "LEPKIE BŁOTO + KĄT ZSYPU: PŁYNNE DELTY I MEANDRY" : "VISCOUS MUD + REPOSE: SMOOTH RIVERS & LIVING DELTAS")
            : (lastLang === "pl" ? "SUROWA EROZJA SIATKI: OSTRE KANIONY, PODMYTE OSADY" : "RAW GRID EROSION: RAZOR CANYONS & UNDERMINED VILLAGES"),
          mudOn ? "#4ade80" : "#f97316",
          2.2
        );
      } else if (id === "cycle-brush") {
        selectBrush(brushIdx + 1);
      } else if (id === "brush-earth") {
        selectBrush(0);
      } else if (id === "brush-water") {
        selectBrush(1);
      } else if (id === "brush-lava") {
        selectBrush(2);
      } else if (id === "brush-flatten") {
        selectBrush(3);
      } else if (id === "erupt") {
        triggerEruption();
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
        setBanner(useGpu ? "WEBGPU 256×256 (65,536 CELLS)" : "CPU 48×48 FALLBACK (2,304 CELLS)", useGpu ? "#22d3ee" : "#4ade80", 1.8);
      }
      requestHudRefresh?.();
    },
    onKeyDown(code, repeat) {
      if (repeat) return;
      if (code === "KeyT") this.onAction("toggle-mud");
      else if (code === "KeyX") this.onAction("xray");
      else if (code === "KeyC") this.onAction("slice");
      else if (code === "KeyV") this.onAction("erupt");
      else if (code === "KeyE") this.onAction("engine");
      else if (code === "KeyF") { userInteracted = true; selectBrush(brushIdx + 1); }
      else if (code === "Digit1") { userInteracted = true; selectBrush(0); }
      else if (code === "Digit2") { userInteracted = true; selectBrush(1); }
      else if (code === "Digit3") { userInteracted = true; selectBrush(2); }
      else if (code === "Digit4") { userInteracted = true; selectBrush(3); }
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
        brushRadius: BRUSH_RADIUS[brushIdx] || 1.25,
        propData,
        propCount,
      };
      const { viewProj } = useGpu && gpuSim
        ? gpuSim.drawFrame(w, h, cam, scene)
        : glRenderer.drawFrame(w, h, cam, scene);
      drawOverlay(ovCtx, cssW, cssH, viewProj, lang);
    },
    getDebugState() {
      const sim = activeSim();
      return {
        engine: useGpu && gpuSim ? "webgpu" : "cpu",
        gpuAvailable,
        mudOn,
        xray,
        sliceMode,
        brush: BRUSH_NAMES[brushIdx],
        cells: sim.cells,
        settlements: settlements.length,
        pop: totalPop(),
        canyonScore: sim.metrics.canyonScore,
        mudPct: sim.metrics.mudPct,
        lavaRockPct: sim.metrics.lavaRockPct,
        fpsEstimate,
        flatDeltaPct: sim.metrics.flatDeltaPct,
        sliceZ,
        gpuLoading,
        gpuError,
        gpuAdapterLabel,
      };
    },
  };
}

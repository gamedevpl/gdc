// WebGPU 256x256 (65,536-cell) Layered Geophysical Simulation & Zero-Copy Renderer
// for Playable Entry #48: "Viscous Mud, Lava & Living Deltas".
//
// Architecture (Apple Metal-3 safe: <= 6 storage buffers per shader stage):
//  - Double-buffered cell state:
//      geo:  vec4<f32>(rock, soil, mud, water)
//      dyn:  vec4<f32>(lava, veg, velX, velZ)
//      flux: vec4<f32>(fluxL, fluxR, fluxT, fluxB)   (virtual-pipe shallow water)
//      aux:  vec4<f32>(steam, freshBasalt, sedFlux, wetness)
//  - Compute passes per step:
//      1. stepFlux: virtual-pipe shallow-water flux + Courant-safe outflow clamping
//      2. stepGeo:  water advection, viscous mud flow + angle-of-repose relaxation [T],
//                   erosion/deposition, viscous lava flow, lava+water -> solid basalt + steam,
//                   vegetation growth/burning, sculpting brush, rain/volcano springs
//      3. downsample32: 32x32 readback + live island metrics (canyon/angularity, mud%, flat deltas, basalt%)
//  - Render passes (4x MSAA, zero CPU vertex upload for terrain & cross-section):
//      1. Golden-hour tropical volcanic sky backdrop
//      2. 256x256 indexed terrain mesh read directly from GPU storage buffers (PBR, turquoise reef,
//         surf foam, glowing magma veins, steam, X-Ray flow/sediment lens, live Z-plane cross-section)
//      3. Live geological stratigraphy cross-section cap wall (5 stacked strata) when [C] is active
//      4. Instanced 3D coastal villages, 3-tier tropical trees, bobbing boats, settlers & steam
//      5. Terrain-hugging 3D glowing sculpting brush ring + pulsing quest guide rings queried on GPU

import { makeLookAt, mulMat4, cameraBasisFromOrbit } from "../../gl-utils.js";

export const GPU_GRID_N = 256;
export const WORLD_SIZE = 16.0;
export const SEA_LEVEL = 0.72; // [H] tuned sea level for clear turquoise coves & deltas
export const SAMPLE_N = 32;

// Volcano summit crater, NE highland spring & 3-step quest targets in world coordinates (x, z in [-8, 8]).
export const VOLCANO_POS = [-2.75, -2.45]; // [H] NW volcanic cone
export const SPRING_POS = [2.65, -2.65];   // [H] NE highland river source
export const QUEST1_POS = [-1.05, 0.15];   // [H] Step 1 mud-dam ridge between lava gully and village
export const QUEST2_POS = [2.15, -1.35];   // [H] Step 2 sunlit highland plateau above village valley

// WebGPU perspective matrix with NDC depth in [0, 1] (unlike WebGL2's [-1, 1]).
function makePerspectiveWgpu(fovY, aspect, near, far) {
  const f = 1.0 / Math.tan(fovY * 0.5);
  const nf = 1.0 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, far * nf, -1,
    0, 0, far * near * nf, 0,
  ]);
}

// Deterministic island generator shared by WebGPU (256x256) and CPU fallback (48x48).
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function valueNoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y) {
  let v = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * valueNoise(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return v;
}

export function generateInitialIsland(N) {
  const count = N * N;
  const geo = new Float32Array(count * 4);
  const dyn = new Float32Array(count * 4);
  const aux = new Float32Array(count * 4);
  const half = WORLD_SIZE * 0.5;

  for (let iz = 0; iz < N; iz++) {
    const wz = (iz / (N - 1) - 0.5) * WORLD_SIZE;
    for (let ix = 0; ix < N; ix++) {
      const wx = (ix / (N - 1) - 0.5) * WORLD_SIZE;
      const idx = iz * N + ix;
      const o = idx * 4;

      const nx = wx / half;
      const nz = wz / half;
      const r = Math.hypot(nx * 0.96, nz * 1.02);
      const n1 = fbm(wx * 0.32 + 5.1, wz * 0.32 + 3.7);
      const n2 = fbm(wx * 0.72 - 2.3, wz * 0.72 + 8.4);

      // Organic island shelf tapering into deep sapphire sea around the perimeter
      const islandMask = Math.max(0, 1 - Math.pow(r / (0.85 + 0.10 * (n1 - 0.5)), 2.6));

      // NW volcanic cone with dramatic steep flanks & recessed summit crater
      const dv = Math.hypot(wx - VOLCANO_POS[0], wz - VOLCANO_POS[1]);
      const cone = 3.25 * Math.exp(-(dv * dv) / 5.4);
      const crater = 0.72 * Math.exp(-(dv * dv) / 0.48);

      // NE highland mountain ridge & spring catchment
      const ds = Math.hypot(wx - SPRING_POS[0], wz - SPRING_POS[1]);
      const ridge = 2.05 * Math.exp(-(ds * ds) / 6.8);
      const basin = 0.26 * Math.exp(-(ds * ds) / 0.92);

      // Broad S/SE lowland plateau & coastal cove (natural stage for rivers & living deltas)
      const dc = Math.hypot(wx - 0.65, wz - 2.55);
      const plateau = 0.96 * Math.exp(-(dc * dc) / 13.5);

      // Carved proto-valley running from NE spring toward central-south cove
      const vDist = Math.abs((wx - 0.75) - (wz + 0.45) * -0.38);
      const protoValley = 0.36 * Math.exp(-(vDist * vDist) / 1.75) * Math.max(0, 1 - Math.abs(wz - 0.35) / 4.3);

      // Lava gully carved down SE flank of the NW volcano toward the Step 1 ridge & coastal village
      const lvAx = (wx - VOLCANO_POS[0]) * 0.62 + (wz - VOLCANO_POS[1]) * 0.78;
      const lvPerp = Math.abs(-(wx - VOLCANO_POS[0]) * 0.78 + (wz - VOLCANO_POS[1]) * 0.62);
      const lavaChannel = (lvAx > 0.12 && lvAx < 3.45)
        ? Math.exp(-(lvPerp * lvPerp) / 0.17) * Math.max(0, 1 - lvAx / 3.45)
        : 0.0;

      // Shallow turquoise bay shelf in S/SE so coastal reef & bobbing fishing boats shimmer brightly
      const bayD = Math.hypot((wx - 1.1) * 0.68, (wz - 4.45) * 0.95);
      const bayShelf = 0.24 * Math.exp(-(bayD * bayD) / 6.2);

      let rock = 0.12 + islandMask * (0.58 + 0.28 * n1) + cone - crater + ridge * 0.78 - lavaChannel * 0.18 + bayShelf;
      // [H] Gently elevated coastal foundations for starting village huts so rivers enrich rather than drown them
      const villageSites = [[1.95, 2.25], [0.65, 2.60], [-0.45, 3.05], [3.10, 1.05]];
      let plinthBoost = 0;
      for (let v = 0; v < villageSites.length; v++) {
        const dv2 = Math.hypot(wx - villageSites[v][0], wz - villageSites[v][1]);
        plinthBoost = Math.max(plinthBoost, 0.22 * Math.exp(-(dv2 * dv2) / 0.52));
      }
      rock = Math.max(0.06, rock + plinthBoost);

      // Erodible warm terracotta soil blanket on fertile slopes & lowlands; dark basalt on volcano cone
      let soil = islandMask * (0.52 + 0.34 * n2 + plateau * 0.56) + ridge * 0.28 - basin - protoValley * 0.72;
      soil *= 1 - Math.min(0.96, Math.exp(-(dv * dv) / 3.8));
      soil *= 1 - Math.min(0.58, Math.exp(-(ds * ds) / 1.8) * 0.65);
      soil = Math.max(0.0, soil);

      // Initial wet mud inside the lower river valley & coastal delta mouth
      let mud = 0.0;
      const deltaFan = Math.exp(-((wx - 0.35) * (wx - 0.35) + (wz - 2.35) * (wz - 2.35)) / 3.2);
      if (protoValley > 0.16 && rock + soil > SEA_LEVEL - 0.06 && rock + soil < 1.85) {
        mud = Math.max(mud, (protoValley - 0.16) * 0.58);
      }
      if (deltaFan > 0.42 && rock + soil > SEA_LEVEL - 0.04 && rock + soil < SEA_LEVEL + 0.58) {
        mud = Math.max(mud, (deltaFan - 0.42) * 0.26);
      }

      const solidH = rock + soil + mud;
      // Ocean water fills below SEA_LEVEL; clear mountain tarn at NE spring
      let water = Math.max(0, SEA_LEVEL - solidH);
      if (ds < 0.75) water += 0.12 * (1 - ds / 0.75);
      if (protoValley > 0.22 && solidH >= SEA_LEVEL - 0.02 && solidH < 1.55) {
        water += (protoValley - 0.22) * 0.26;
      }

      // Glowing molten lava cauldron inside NW volcano crater + dramatic bright tongue down SE flank!
      let lava = 0.0;
      if (dv < 0.76) lava = 0.56 * (1 - dv / 0.76);
      if (lavaChannel > 0.14 && dv > 0.36 && lvAx < 2.75) {
        lava = Math.max(lava, lavaChannel * 0.48);
      }

      // Rich lush sunlit emerald jungle on coastal slopes, leaving the NE highland plateau dry ochre
      // so Step 2 ("Carve a River!") visibly blooms the valley emerald green when watered!
      let veg = 0.0;
      const dDryPlateau = Math.hypot((wx - QUEST2_POS[0]) * 0.85, (wz - (QUEST2_POS[1] + 0.55)) * 0.75);
      const dryPlateauMask = Math.exp(-(dDryPlateau * dDryPlateau) / 2.65);
      if (solidH > SEA_LEVEL + 0.09 && solidH < 2.45 && soil > 0.09 && dv > 1.80 && lava < 0.01 && mud < 0.06) {
        const elevFade = Math.min(1, (solidH - SEA_LEVEL - 0.05) * 4.2) * Math.min(1, (2.55 - solidH) * 1.4);
        const coneFade = Math.min(1, (dv - 1.80) * 1.15);
        veg = Math.min(1.0, (0.78 + 0.22 * n2) * elevFade * coneFade * (1.0 - dryPlateauMask * 0.82));
      }

      geo[o + 0] = rock;
      geo[o + 1] = soil;
      geo[o + 2] = mud;
      geo[o + 3] = water;

      dyn[o + 0] = lava;
      dyn[o + 1] = veg;
      dyn[o + 2] = 0;
      dyn[o + 3] = 0;

      aux[o + 0] = 0;
      // Dark volcanic basalt identity around volcano cone & glowing lava gully flanks
      const basaltCone = dv < 2.65 ? Math.max(0, 1 - dv / 2.65) * 0.92 : 0;
      const basaltGully = lavaChannel > 0.06 ? Math.min(0.85, lavaChannel * 1.1) : 0;
      aux[o + 1] = Math.max(basaltCone, basaltGully);
      aux[o + 2] = 0;
      aux[o + 3] = water > 0.02 ? 1.0 : 0.0;
    }
  }
  return { geo, dyn, aux };
}

// ============================================================================
// WGSL COMPUTE SHADERS (<= 6 storage buffers per stage, Apple Metal-3 safe!)
// ============================================================================

const SIM_COMMON_WGSL = /* wgsl */ `
struct SimUni {
  grid: vec4<f32>,    // x = N, y = dx, z = dt, w = seaLevel
  flags: vec4<f32>,   // x = mudOn (0/1), y = rainRate, z = eruptRate, w = time
  brush: vec4<f32>,   // x = worldX, y = worldZ, z = radius, w = strength (signed)
  brush2: vec4<f32>,  // x = brushKind (0 earth, 1 water, 2 lava, 3 flatten), y = springX, z = springZ, w = volcX
  volc: vec4<f32>,    // x = volcZ, y = springRate, z = worldSize, w = pad
};

fn cellIdx(ix: i32, iz: i32, N: i32) -> u32 {
  let cx = clamp(ix, 0, N - 1);
  let cz = clamp(iz, 0, N - 1);
  return u32(cz * N + cx);
}

fn solidHeight(g: vec4<f32>) -> f32 {
  return g.x + g.y + g.z;
}

fn totalWaterSurface(g: vec4<f32>, d: vec4<f32>) -> f32 {
  return g.x + g.y + g.z + g.w + d.x * 0.85;
}
`;

// Pass 1: Virtual-pipe shallow-water flux update (4 storage buffers)
const STEP_FLUX_WGSL = SIM_COMMON_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> U: SimUni;
@group(0) @binding(1) var<storage, read> geoIn: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> dynIn: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> fluxIn: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> fluxOut: array<vec4<f32>>;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let N = i32(U.grid.x + 0.5);
  let ix = i32(gid.x);
  let iz = i32(gid.y);
  if (ix >= N || iz >= N) { return; }

  let idx = u32(iz * N + ix);
  let gC = geoIn[idx];
  let dC = dynIn[idx];
  let fPrev = fluxIn[idx];

  // Border ocean cells zero outgoing flux cleanly
  if (ix == 0 || iz == 0 || ix == N - 1 || iz == N - 1) {
    fluxOut[idx] = vec4<f32>(0.0);
    return;
  }

  let dt = U.grid.z;
  let dx = U.grid.y;
  let hC = totalWaterSurface(gC, dC);

  let iL = cellIdx(ix - 1, iz, N);
  let iR = cellIdx(ix + 1, iz, N);
  let iT = cellIdx(ix, iz - 1, N);
  let iB = cellIdx(ix, iz + 1, N);

  let hL = totalWaterSurface(geoIn[iL], dynIn[iL]);
  let hR = totalWaterSurface(geoIn[iR], dynIn[iR]);
  let hT = totalWaterSurface(geoIn[iT], dynIn[iT]);
  let hB = totalWaterSurface(geoIn[iB], dynIn[iB]);

  // Damped virtual-pipe shallow-water acceleration
  let pipeGain = dt * 16.0 / max(dx, 0.04);
  let damp = 0.90;
  var fL = max(0.0, fPrev.x * damp + (hC - hL) * pipeGain);
  var fR = max(0.0, fPrev.y * damp + (hC - hR) * pipeGain);
  var fT = max(0.0, fPrev.z * damp + (hC - hT) * pipeGain);
  var fB = max(0.0, fPrev.w * damp + (hC - hB) * pipeGain);

  // Strict Courant-safe clamp so outflow never exceeds available cell water
  let sumF = fL + fR + fT + fB;
  if (sumF > 1e-6) {
    let maxOut = gC.w * 0.88 / max(dt, 1e-4);
    let K = min(1.0, maxOut / sumF);
    fL *= K; fR *= K; fT *= K; fB *= K;
  }

  fluxOut[idx] = vec4<f32>(fL, fR, fT, fB);
}
`;

// Pass 2: Layered geophysical evolution (6 storage buffers: geoIn, dynIn, fluxIn, geoOut, dynOut, auxBuf)
const STEP_GEO_WGSL = SIM_COMMON_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> U: SimUni;
@group(0) @binding(1) var<storage, read> geoIn: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> dynIn: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> fluxIn: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> geoOut: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read_write> dynOut: array<vec4<f32>>;
@group(0) @binding(6) var<storage, read_write> auxBuf: array<vec4<f32>>;

fn hash21(p: vec2<f32>) -> f32 {
  let h = dot(p, vec2<f32>(127.1, 311.7));
  return fract(sin(h) * 43758.5453);
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let N = i32(U.grid.x + 0.5);
  let ix = i32(gid.x);
  let iz = i32(gid.y);
  if (ix >= N || iz >= N) { return; }

  let idx = u32(iz * N + ix);
  let dt = U.grid.z;
  let dx = U.grid.y;
  let sea = U.grid.w;
  let mudOn = U.flags.x > 0.5;
  let worldSize = U.volc.z;

  let wx = (f32(ix) / f32(N - 1) - 0.5) * worldSize;
  let wz = (f32(iz) / f32(N - 1) - 0.5) * worldSize;

  let gC = geoIn[idx];
  let dC = dynIn[idx];
  let fC = fluxIn[idx];
  var aux = auxBuf[idx];

  var rock = gC.x;
  var soil = gC.y;
  var mud = gC.z;
  var water = gC.w;
  var lava = dC.x;
  var veg = dC.y;

  let iL = cellIdx(ix - 1, iz, N);
  let iR = cellIdx(ix + 1, iz, N);
  let iT = cellIdx(ix, iz - 1, N);
  let iB = cellIdx(ix, iz + 1, N);

  let gL = geoIn[iL]; let gR = geoIn[iR]; let gT = geoIn[iT]; let gB = geoIn[iB];
  let dL = dynIn[iL]; let dR = dynIn[iR]; let dT = dynIn[iT]; let dB = dynIn[iB];
  let fL = fluxIn[iL]; let fR = fluxIn[iR]; let fT = fluxIn[iT]; let fB = fluxIn[iB];

  // 1. Shallow-water volume balance from virtual pipes
  let inFlow = fL.y + fR.x + fT.w + fB.z;
  let outFlow = fC.x + fC.y + fC.z + fC.w;
  water = max(0.0, water + (inFlow - outFlow) * dt);

  // Smoothed horizontal velocity field (for erosion, transport & X-Ray flow lines)
  let rawVx = 0.5 * ((fL.y - fC.x) + (fC.y - fR.x));
  let rawVz = 0.5 * ((fT.w - fC.z) + (fC.w - fB.z));
  let invDepth = 1.0 / max(0.04, water + 0.03);
  let vx = mix(dC.z, clamp(rawVx * invDepth * 0.45, -6.0, 6.0), 0.42);
  let vz = mix(dC.w, clamp(rawVz * invDepth * 0.45, -6.0, 6.0), 0.42);
  let speed = length(vec2<f32>(vx, vz));

  // Local solid heights
  let sC = solidHeight(gC);
  let sL = solidHeight(gL); let sR = solidHeight(gR);
  let sT = solidHeight(gT); let sB = solidHeight(gB);
  let gradX = (sR - sL) / (2.0 * dx);
  let gradZ = (sB - sT) / (2.0 * dx);
  let slope = length(vec2<f32>(gradX, gradZ));

  // 2. THE HIDDEN GAME-DESIGN TRICK [T]: Viscous Mud + Angle of Repose vs Raw Grid Erosion
  var sedActivity = 0.0;
  let adjWaterPre = max(max(gL.w, gR.w), max(gT.w, gB.w));
  if (mudOn) {
    // ON: Active rivers mobilize erodible soil into honey-like viscous mud ONLY along wet channels & deltas!
    let wetFlow = smoothstep(0.014, 0.075, water) * smoothstep(0.05, 0.30, speed);
    let shear = speed * wetFlow * (0.26 + clamp(slope, 0.0, 2.2));
    let mobilize = min(soil * 0.20, shear * dt * 0.34);
    soil -= mobilize;
    mud += mobilize;
    sedActivity += mobilize * 40.0;

    // Viscous mud flows smoothly downslope when wet (8-neighbor isotropic diffusion -> meandering deltas!)
    let iTL = cellIdx(ix - 1, iz - 1, N);
    let iTR = cellIdx(ix + 1, iz - 1, N);
    let iBL = cellIdx(ix - 1, iz + 1, N);
    let iBR = cellIdx(ix + 1, iz + 1, N);
    let gTL = geoIn[iTL]; let gTR = geoIn[iTR]; let gBL = geoIn[iBL]; let gBR = geoIn[iBR];
    let sTL = solidHeight(gTL); let sTR = solidHeight(gTR);
    let sBL = solidHeight(gBL); let sBR = solidHeight(gBR);

    // [H] Demo-tuned wetness-gated conservative mud flux so mud stays in rivers, wet banks & coastal deltas
    let mudMob = smoothstep(0.010, 0.055, max(water, adjWaterPre * 0.55) + mud * 0.25);
    let mudRate = clamp(dt * 3.8, 0.0, 0.13) * mudMob; // [H] viscous mud diffusion gain
    let mudThresh = 0.014; // [H] mud yield threshold
    var dMud = 0.0;
    // Cardinal neighbors (weight 1.0)
    let diffL = sL - sC;
    dMud += select(-min(mud * 0.12, max(0.0, -diffL - mudThresh) * mudRate), min(gL.z * 0.12, max(0.0, diffL - mudThresh) * mudRate), diffL > 0.0);
    let diffR = sR - sC;
    dMud += select(-min(mud * 0.12, max(0.0, -diffR - mudThresh) * mudRate), min(gR.z * 0.12, max(0.0, diffR - mudThresh) * mudRate), diffR > 0.0);
    let diffT = sT - sC;
    dMud += select(-min(mud * 0.12, max(0.0, -diffT - mudThresh) * mudRate), min(gT.z * 0.12, max(0.0, diffT - mudThresh) * mudRate), diffT > 0.0);
    let diffB = sB - sC;
    dMud += select(-min(mud * 0.12, max(0.0, -diffB - mudThresh) * mudRate), min(gB.z * 0.12, max(0.0, diffB - mudThresh) * mudRate), diffB > 0.0);
    // Diagonal neighbors (weight 0.72 -> eliminates square grid bias!)
    let mudDiag = mudRate * 0.72;
    let diffTL = sTL - sC;
    dMud += select(-min(mud * 0.08, max(0.0, -diffTL - mudThresh) * mudDiag), min(gTL.z * 0.08, max(0.0, diffTL - mudThresh) * mudDiag), diffTL > 0.0);
    let diffTR = sTR - sC;
    dMud += select(-min(mud * 0.08, max(0.0, -diffTR - mudThresh) * mudDiag), min(gTR.z * 0.08, max(0.0, diffTR - mudThresh) * mudDiag), diffTR > 0.0);
    let diffBL = sBL - sC;
    dMud += select(-min(mud * 0.08, max(0.0, -diffBL - mudThresh) * mudDiag), min(gBL.z * 0.08, max(0.0, diffBL - mudThresh) * mudDiag), diffBL > 0.0);
    let diffBR = sBR - sC;
    dMud += select(-min(mud * 0.08, max(0.0, -diffBR - mudThresh) * mudDiag), min(gBR.z * 0.08, max(0.0, diffBR - mudThresh) * mudDiag), diffBR > 0.0);

    // Extra advective push of mud along water flow into flatter coastal basins
    let advIn = (fL.y * gL.z + fR.x * gR.z + fT.w * gT.z + fB.z * gB.z) * dt * 0.18;
    let advOut = outFlow * mud * dt * 0.18;
    mud = clamp(mud + dMud + clamp(advIn - advOut, -mud * 0.35, 0.08), 0.0, 2.2);
    sedActivity += abs(dMud) * 28.0;

    // Dry calm mud consolidates back into fertile soil (so hills stay lush green, deltas stay muddy!)
    if (water < 0.018 && adjWaterPre < 0.028 && mud > 0.002) {
      let drySettle = mud * min(1.0, dt * 0.65);
      mud -= drySettle;
      soil += drySettle;
    } else if (speed < 0.30 && mud > 0.012 && slope < 0.30) {
      let settle = mud * dt * 0.22;
      mud -= settle;
      soil += settle;
    }

    // [H] Demo-tuned angle-of-repose soil relaxation (talus ratio 0.62*dx -> rounded natural riverbanks)
    let talus = dx * 0.62;
    let repRate = clamp(dt * 3.8, 0.0, 0.11);
    var dSoil = 0.0;
    dSoil += select(-min(soil * 0.10, max(0.0, -diffL - talus) * repRate), min(gL.y * 0.10, max(0.0, diffL - talus) * repRate), diffL > 0.0);
    dSoil += select(-min(soil * 0.10, max(0.0, -diffR - talus) * repRate), min(gR.y * 0.10, max(0.0, diffR - talus) * repRate), diffR > 0.0);
    dSoil += select(-min(soil * 0.10, max(0.0, -diffT - talus) * repRate), min(gT.y * 0.10, max(0.0, diffT - talus) * repRate), diffT > 0.0);
    dSoil += select(-min(soil * 0.10, max(0.0, -diffB - talus) * repRate), min(gB.y * 0.10, max(0.0, diffB - talus) * repRate), diffB > 0.0);
    let talusD = talus * 1.414;
    let repD = repRate * 0.72;
    dSoil += select(-min(soil * 0.07, max(0.0, -diffTL - talusD) * repD), min(gTL.y * 0.07, max(0.0, diffTL - talusD) * repD), diffTL > 0.0);
    dSoil += select(-min(soil * 0.07, max(0.0, -diffTR - talusD) * repD), min(gTR.y * 0.07, max(0.0, diffTR - talusD) * repD), diffTR > 0.0);
    dSoil += select(-min(soil * 0.07, max(0.0, -diffBL - talusD) * repD), min(gBL.y * 0.07, max(0.0, diffBL - talusD) * repD), diffBL > 0.0);
    dSoil += select(-min(soil * 0.07, max(0.0, -diffBR - talusD) * repD), min(gBR.y * 0.07, max(0.0, diffBR - talusD) * repD), diffBR > 0.0);
    soil = max(0.0, soil + dSoil);
  } else {
    // OFF: Raw Grid Erosion! [H] Zero viscosity, zero repose -> razor-sharp axis-aligned square grid canyons!
    // Existing mud hardens immediately into spiky dry soil.
    if (mud > 0.0) {
      soil += mud * min(1.0, dt * 6.0);
      mud *= max(0.0, 1.0 - dt * 6.0);
    }
    // [H] Axis-locked incision (prefers cardinal axis with strongest flow, cuts steep narrow slot canyons!)
    let axisFlux = max(max(fC.x, fC.y), max(fC.z, fC.w));
    let carve = min(soil * 0.55, axisFlux * dt * 0.92 * (0.45 + min(slope, 3.2)));
    // Neighbouring bank piles up spiky ridge debris while channel cuts down sharply
    let bankDep = max(0.0, (max(max(fL.y, fR.x), max(fT.w, fB.z)) - axisFlux) * dt * 0.38);
    soil = clamp(soil - carve + bankDep * step(0.02, soil), 0.0, 5.5);
    sedActivity += carve * 55.0;
  }

  // 3. Viscous Molten Lava Flow (heavy slow spreading downslope)
  let lvC = sC + lava;
  let lvL = sL + dL.x; let lvR = sR + dR.x; let lvT = sT + dT.x; let lvB = sB + dB.x;
  let lavaRate = clamp(dt * 1.95, 0.0, 0.10);
  let lavaYield = 0.018; // Bingham yield stress makes thick molten tongues
  var dLava = 0.0;
  let dlL = lvL - lvC;
  dLava += select(-min(lava * 0.15, max(0.0, -dlL - lavaYield) * lavaRate), min(dL.x * 0.15, max(0.0, dlL - lavaYield) * lavaRate), dlL > 0.0);
  let dlR = lvR - lvC;
  dLava += select(-min(lava * 0.15, max(0.0, -dlR - lavaYield) * lavaRate), min(dR.x * 0.15, max(0.0, dlR - lavaYield) * lavaRate), dlR > 0.0);
  let dlT = lvT - lvC;
  dLava += select(-min(lava * 0.15, max(0.0, -dlT - lavaYield) * lavaRate), min(dT.x * 0.15, max(0.0, dlT - lavaYield) * lavaRate), dlT > 0.0);
  let dlB = lvB - lvC;
  dLava += select(-min(lava * 0.15, max(0.0, -dlB - lavaYield) * lavaRate), min(dB.x * 0.15, max(0.0, dlB - lavaYield) * lavaRate), dlB > 0.0);
  lava = clamp(lava + dLava, 0.0, 3.5);

  // 4. LAVA MEETS WATER -> Solid Dark Basalt Rock + Billowing Steam Burst!
  let adjWater = max(max(gL.w, gR.w), max(gT.w, gB.w));
  let contactWater = max(water, adjWater * 0.55);
  var steam = max(0.0, aux.x - dt * 0.85);
  var freshBasalt = aux.y;
  if (lava > 0.004 && contactWater > 0.006) {
    let cool = min(lava, contactWater * 1.5) * min(1.0, dt * 6.5);
    lava = max(0.0, lava - cool);
    water = max(0.0, water - cool * 0.72);
    rock = min(6.5, rock + cool * 0.94);
    steam = min(1.0, steam + cool * 24.0);
    freshBasalt = min(1.0, freshBasalt + cool * 12.0);
  } else if (lava > 0.003 && lava < 0.032) {
    // Thin lava edges slowly crust into solid dark basalt rock
    let crust = lava * dt * 0.16;
    lava -= crust;
    rock = min(6.5, rock + crust * 0.90);
    freshBasalt = min(1.0, freshBasalt + crust * 5.0);
  }
  // Slowly dim fresh basalt glow cracks over time while preserving dark rock identity
  freshBasalt = max(freshBasalt * (1.0 - dt * 0.012), 0.0);

  // 5. Lush Vegetation Growth on Calm Fertile Slopes & Deltas (and Lava Burning!)
  let wetness = clamp(max(aux.w * (1.0 - dt * 0.045), clamp(water * 3.8 + mud * 2.6 + adjWater * 1.6, 0.0, 1.0)), 0.0, 1.0);
  if (lava > 0.006) {
    veg = max(0.0, veg - dt * (3.5 + lava * 14.0));
  } else if (water > 0.20 || sC < sea + 0.04) {
    veg = max(0.0, veg - dt * 0.42);
  } else if (soil > 0.08 && slope < 0.78 && freshBasalt < 0.35) {
    let fert = clamp(soil * (0.55 + wetness * 0.85) + mud * 0.9, 0.0, 1.0);
    veg = min(1.0, veg + dt * (0.12 + wetness * 0.34) * fert);
  }

  // 6. Natural Springs, Volcanic Eruption & Monsoon Rain
  let dSpring = length(vec2<f32>(wx - U.brush2.y, wz - U.brush2.z));
  if (dSpring < 0.65 && U.volc.y > 0.0) {
    let wSpring = (1.0 - dSpring / 0.65);
    water = min(0.65, water + U.volc.y * wSpring * dt);
  }

  let dVolc = length(vec2<f32>(wx - U.brush2.w, wz - U.volc.x));
  if (dVolc < 0.76) {
    let wVolc = (1.0 - dVolc / 0.76);
    // Warm living magma cauldron in crater + dramatic surge during [V] eruption
    let targetLava = 0.36 * wVolc;
    if (lava < targetLava) { lava += (targetLava - lava) * dt * 1.4; }
    if (U.flags.z > 0.001) {
      lava = min(1.4, lava + U.flags.z * wVolc * dt);
    }
  }

  // Monsoon rain falls across upper slopes & ridges when [V] active (river surge, never submerges the island)
  if (U.flags.y > 0.001 && sC > sea + 0.18 && water < 0.45) {
    let drop = 0.65 + 0.35 * hash21(vec2<f32>(f32(ix) + U.flags.w * 13.7, f32(iz) - U.flags.w * 7.3));
    water += U.flags.y * drop * dt;
  }

  // 7. Interactive Sculpting Brush
  let bStr = U.brush.w;
  if (abs(bStr) > 0.0005) {
    let bRad = max(0.25, U.brush.z);
    let bd = length(vec2<f32>(wx - U.brush.x, wz - U.brush.y));
    if (bd < bRad) {
      let falloff = pow(1.0 - bd / bRad, 1.5);
      let kind = i32(U.brush2.x + 0.5);
      if (kind == 0) {
        // [1] Scoop & Pile Mud / Soil
        if (bStr > 0.0) {
          soil = min(5.2, soil + bStr * falloff * dt * 2.55);
          if (mudOn) { mud = min(2.2, mud + bStr * falloff * dt * 0.85); }
        } else {
          let rem = -bStr * falloff * dt * 2.5;
          let takeMud = min(mud, rem);
          mud -= takeMud;
          let rem2 = rem - takeMud;
          let takeSoil = min(soil, rem2);
          soil -= takeSoil;
          let rem3 = (rem2 - takeSoil) * 0.45;
          rock = max(0.06, rock - rem3);
        }
      } else if (kind == 1) {
        // [2] Pour Water Spring (Shift drains)
        if (bStr > 0.0) {
          water = min(0.85, water + bStr * falloff * dt * 0.78);
        } else {
          water = max(0.0, water + bStr * falloff * dt * 1.6);
        }
      } else if (kind == 2) {
        // [3] Pour Lava (Shift cools into basalt)
        if (bStr > 0.0) {
          lava = min(1.4, lava + bStr * falloff * dt * 0.92);
          veg = max(0.0, veg - falloff * dt * 5.0);
        } else {
          let cool = min(lava, -bStr * falloff * dt * 3.0);
          lava -= cool;
          rock = min(6.5, rock + cool * 0.9);
          steam = min(1.0, steam + cool * 15.0);
          freshBasalt = min(1.0, freshBasalt + cool * 10.0);
        }
      } else {
        // [4] Flatten / Smooth (Shift roughens)
        let avgSolid = (sL + sR + sT + sB) * 0.25;
        let diff = avgSolid - sC;
        if (bStr > 0.0) {
          let shift = diff * clamp(falloff * dt * 14.0, 0.0, 0.65);
          soil = clamp(soil + shift, 0.0, 5.2);
          if (mudOn && sC > sea + 0.05) { mud = min(2.2, mud + falloff * dt * 0.14); }
        } else {
          let bump = (hash21(vec2<f32>(f32(ix) * 0.5, f32(iz) * 0.5)) - 0.45) * 0.35 * falloff * dt * 3.0;
          soil = clamp(soil + bump, 0.0, 5.2);
        }
      }
    }
  }

  // 8. Ocean perimeter boundary & gentle evaporation
  let rNorm = length(vec2<f32>(wx, wz)) / (worldSize * 0.5);
  if (rNorm > 0.88 || ix <= 1 || iz <= 1 || ix >= N - 2 || iz >= N - 2) {
    let targetW = max(0.0, sea - (rock + soil + mud));
    water = mix(water, targetW, min(1.0, dt * 6.0));
    lava *= max(0.0, 1.0 - dt * 5.0);
    mud *= max(0.0, 1.0 - dt * 1.2);
  } else {
    // Evaporation keeps inland rivers crisp and prevents water from piling into a dome
    if (sC > sea + 0.04) {
      water = max(0.0, water - dt * (0.022 + max(0.0, water - 0.35) * 0.35));
    }
  }

  // Final safety clamps (NaN / blowup impossible)
  rock = clamp(rock, 0.05, 6.5);
  soil = clamp(soil, 0.0, 5.5);
  mud = clamp(mud, 0.0, 2.2);
  water = clamp(water, 0.0, 2.0);
  lava = clamp(lava, 0.0, 2.0);
  veg = clamp(veg, 0.0, 1.0);

  geoOut[idx] = vec4<f32>(rock, soil, mud, water);
  dynOut[idx] = vec4<f32>(lava, veg, vx, vz);
  auxBuf[idx] = vec4<f32>(steam, freshBasalt, mix(aux.z, clamp(sedActivity, 0.0, 1.0), 0.25), wetness);
}
`;

// Pass 3: Downsample 256x256 -> 32x32 readback + live metrics (4 storage buffers)
const DOWNSAMPLE_WGSL = SIM_COMMON_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> U: SimUni;
@group(0) @binding(1) var<storage, read> geoIn: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> dynIn: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> auxIn: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> outSamples: array<vec4<f32>>;

// Each 32x32 cell writes 2 vec4<f32>:
//   outSamples[k*2 + 0] = (solidH, water, lava, mud)
//   outSamples[k*2 + 1] = (veg, basaltFrac, canyonRoughness, flatDeltaFrac)
@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let sx = i32(gid.x);
  let sz = i32(gid.y);
  if (sx >= 32 || sz >= 32) { return; }

  let N = i32(U.grid.x + 0.5);
  let sea = U.grid.w;
  let stepN = N / 32;
  let x0 = sx * stepN;
  let z0 = sz * stepN;

  var sumH = 0.0;
  var sumW = 0.0;
  var sumL = 0.0;
  var sumM = 0.0;
  var sumV = 0.0;
  var sumB = 0.0;
  var sumCanyon = 0.0;
  var sumFlat = 0.0;
  var landCount = 0.0;

  // Sample a 4x4 stride-2 grid inside each 8x8 tile (16 exact samples/tile)
  for (var dz = 1; dz < stepN; dz += 2) {
    for (var dx2 = 1; dx2 < stepN; dx2 += 2) {
      let ix = clamp(x0 + dx2, 1, N - 2);
      let iz = clamp(z0 + dz, 1, N - 2);
      let idx = u32(iz * N + ix);
      let g = geoIn[idx];
      let d = dynIn[idx];
      let a = auxIn[idx];
      let h = g.x + g.y + g.z;
      sumH += h;
      sumW += g.w;
      sumL += d.x;
      sumM += g.z;
      sumV += d.y;
      if (a.y > 0.22 && h > sea - 0.05) { sumB += 1.0; }

      if (h > sea + 0.02) {
        landCount += 1.0;
        let hL = solidHeight(geoIn[cellIdx(ix - 1, iz, N)]);
        let hR = solidHeight(geoIn[cellIdx(ix + 1, iz, N)]);
        let hT = solidHeight(geoIn[cellIdx(ix, iz - 1, N)]);
        let hB = solidHeight(geoIn[cellIdx(ix, iz + 1, N)]);
        let gx = abs(hR - hL);
        let gz = abs(hB - hT);
        let lap = abs(hL + hR + hT + hB - 4.0 * h);
        // [H] Canyon/angularity index measures erodible soil+mud cliff walls steeper than repose (0.65) + axis anisotropy
        let smC = g.y + g.z;
        if (smC > 0.04) {
          let gL = geoIn[cellIdx(ix - 1, iz, N)];
          let gR = geoIn[cellIdx(ix + 1, iz, N)];
          let gT = geoIn[cellIdx(ix, iz - 1, N)];
          let gB = geoIn[cellIdx(ix, iz + 1, N)];
          let smL = gL.y + gL.z;
          let smR = gR.y + gR.z;
          let smT = gT.y + gT.z;
          let smB = gB.y + gB.z;
          let invDx = 1.0 / max(U.grid.y, 0.04);
          let maxBank = max(max(abs(smR - smC), abs(smL - smC)), max(abs(smT - smC), abs(smB - smC))) * invDx;
          let steepExcess = max(0.0, maxBank - 0.65);
          let sAniso = abs(abs(smR - smL) - abs(smB - smT)) * invDx * 0.5;
          let sLap = abs(smL + smR + smT + smB - 4.0 * smC) * invDx;
          sumCanyon += sAniso * 0.45 + steepExcess * 5.8 + sLap * 0.25;
        }
        let slopeLocal = max(gx, gz) / max(U.grid.y * 2.0, 0.05);
        if (slopeLocal < 0.28 && g.w < 0.14 && d.x < 0.01 && (g.y + g.z) > 0.12 && h < sea + 1.55) {
          sumFlat += 1.0;
        }
      }
    }
  }

  let inv = 1.0 / 16.0;
  let k = u32(sz * 32 + sx) * 2u;
  outSamples[k + 0u] = vec4<f32>(sumH * inv, sumW * inv, sumL * inv, sumM * inv);
  outSamples[k + 1u] = vec4<f32>(sumV * inv, sumB * inv, sumCanyon / max(1.0, landCount), sumFlat * inv);
}
`;

// ============================================================================
// WGSL RENDER SHADERS
// ============================================================================

const FRAME_UNI_WGSL = /* wgsl */ `
struct FrameUni {
  viewProj: mat4x4<f32>,
  camPos: vec4<f32>,     // xyz = camera world pos, w = time
  lightDir: vec4<f32>,   // xyz = unit sun dir, w = seaLevel
  flags: vec4<f32>,      // x = xray, y = sliceActive, z = sliceZ, w = mudOn
  grid: vec4<f32>,       // x = N, y = worldSize, z = brushX, w = brushZ
  cursor: vec4<f32>,     // x = brushRadius, y = brushKind, z = cursorActive, w = cursorShift
  camRight: vec4<f32>,   // xyz = cam right, w = viewportWidth
  camUp: vec4<f32>,      // xyz = cam up, w = viewportHeight
  guide: vec4<f32>,      // x = guideX, y = guideZ, z = guideRadius, w = guideKind (0=off, 1=gold dam, 2=turquoise river)
};

fn aces(x: vec3<f32>) -> vec3<f32> {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0));
}

// Golden-hour tropical sky & sparkling cerulean ocean horizon (exact match between SKY_WGSL and TERRAIN_WGSL!)
fn evalSky(uv: vec2<f32>, clinical: f32) -> vec3<f32> {
  let deepSea    = mix(vec3<f32>(0.05, 0.25, 0.48), vec3<f32>(0.020, 0.048, 0.095), clinical);
  let midSea     = mix(vec3<f32>(0.10, 0.42, 0.68), vec3<f32>(0.024, 0.058, 0.112), clinical);
  let skyHorizon = mix(vec3<f32>(0.46, 0.72, 0.88), vec3<f32>(0.030, 0.072, 0.135), clinical);
  let zenith     = mix(vec3<f32>(0.18, 0.52, 0.84), vec3<f32>(0.014, 0.032, 0.070), clinical);
  var col = mix(deepSea, midSea, smoothstep(0.06, 0.48, uv.y));
  col = mix(col, skyHorizon, smoothstep(0.42, 0.72, uv.y));
  col = mix(col, zenith, smoothstep(0.70, 1.0, uv.y));
  let sunD = length((uv - vec2<f32>(0.83, 0.86)) * vec2<f32>(1.25, 1.0));
  let sunWarm = vec3<f32>(1.0, 0.84, 0.50) * exp(-sunD * 3.4) * 0.44
              + vec3<f32>(1.0, 0.96, 0.84) * exp(-sunD * 14.0) * 0.52;
  let horizGold = vec3<f32>(1.0, 0.84, 0.58) * exp(-abs(uv.y - 0.70) * 9.0) * 0.16;
  let cloudBand = smoothstep(0.72, 0.86, uv.y) * smoothstep(0.99, 0.86, uv.y);
  let cloudWisp = smoothstep(0.28, 0.84, sin(uv.x * 7.2 + 0.7) * cos(uv.x * 3.1 - uv.y * 5.2) * 0.5 + 0.5);
  col += (sunWarm + horizGold + vec3<f32>(0.24, 0.25, 0.26) * cloudBand * cloudWisp * 0.48) * (1.0 - clinical * 0.90);
  return clamp(col, vec3<f32>(0.0), vec3<f32>(1.0));
}
`;

// 1. Sky Backdrop Shader
const SKY_WGSL = FRAME_UNI_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;
struct VsOut { @builtin(position) pos: vec4<f32>, @location(0) uv: vec2<f32> };

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VsOut {
  var p = array<vec2<f32>, 4>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0),
    vec2<f32>(-1.0, 1.0),  vec2<f32>(1.0, 1.0)
  );
  let xy = p[vid];
  return VsOut(vec4<f32>(xy, 0.9999, 1.0), xy * 0.5 + 0.5);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  let clinical = max(F.flags.x, F.flags.y * 0.55);
  return vec4<f32>(evalSky(in.uv, clinical), 1.0);
}
`;

// 2. Zero-Copy 256x256 Terrain + Water + Lava + Mud Mesh Shader (3 read-only storage buffers, Metal-3 safe!)
const TERRAIN_WGSL = FRAME_UNI_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;
@group(0) @binding(1) var<storage, read> geoBuf: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> dynBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> auxBuf: array<vec4<f32>>;

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) wPos: vec3<f32>,
  @location(1) wNorm: vec3<f32>,
  @location(2) geo: vec4<f32>,   // rock, soil, mud, water
  @location(3) dyn: vec4<f32>,   // lava, veg, vx, vz
  @location(4) aux: vec4<f32>,   // steam, freshBasalt, sedFlux, wetness
  @location(5) waterNorm: vec3<f32>,
};

fn surfH(idx: u32) -> f32 {
  let g = geoBuf[idx];
  let d = dynBuf[idx];
  return g.x + g.y + g.z + d.x + g.w;
}

fn solidH(idx: u32) -> f32 {
  let g = geoBuf[idx];
  let d = dynBuf[idx];
  return g.x + g.y + g.z + d.x;
}

fn sampleSolidWorld(wx: f32, wz: f32, N: i32, worldSize: f32) -> f32 {
  let fx = clamp((wx / worldSize + 0.5) * f32(N - 1), 0.0, f32(N - 1));
  let fz = clamp((wz / worldSize + 0.5) * f32(N - 1), 0.0, f32(N - 1));
  let ix = clamp(i32(fx + 0.5), 0, N - 1);
  let iz = clamp(i32(fz + 0.5), 0, N - 1);
  return solidH(u32(iz * N + ix));
}

fn hash21f(p: vec2<f32>) -> f32 {
  return fract(sin(dot(p, vec2<f32>(127.1, 311.7))) * 43758.5453);
}

fn vnoise(p: vec2<f32>) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  let a = hash21f(i);
  let b = hash21f(i + vec2<f32>(1.0, 0.0));
  let c = hash21f(i + vec2<f32>(0.0, 1.0));
  let d = hash21f(i + vec2<f32>(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VsOut {
  let N = u32(F.grid.x + 0.5);
  let ix = vid % N;
  let iz = vid / N;
  let worldSize = F.grid.y;
  let dx = worldSize / f32(N - 1u);

  let wx = (f32(ix) / f32(N - 1u) - 0.5) * worldSize;
  let wz = (f32(iz) / f32(N - 1u) - 0.5) * worldSize;

  let idx = iz * N + ix;
  let g = geoBuf[idx];
  let d = dynBuf[idx];
  let a = auxBuf[idx];

  let ixL = select(0u, ix - 1u, ix > 0u);
  let ixR = min(N - 1u, ix + 1u);
  let izT = select(0u, iz - 1u, iz > 0u);
  let izB = min(N - 1u, iz + 1u);

  let iL = iz * N + ixL;
  let iR = iz * N + ixR;
  let iT = izT * N + ix;
  let iB = izB * N + ix;

  let hSolL = solidH(iL); let hSolR = solidH(iR);
  let hSolT = solidH(iT); let hSolB = solidH(iB);
  let sNorm = normalize(vec3<f32>(hSolL - hSolR, 2.0 * dx, hSolT - hSolB));

  let hWatL = surfH(iL); let hWatR = surfH(iR);
  let hWatT = surfH(iT); let hWatB = surfH(iB);
  let wNorm = normalize(vec3<f32>(hWatL - hWatR, 2.0 * dx, hWatT - hWatB));

  let wy = g.x + g.y + g.z + d.x + g.w;
  let wp = vec3<f32>(wx, wy, wz);
  return VsOut(F.viewProj * vec4<f32>(wp, 1.0), wp, sNorm, g, d, a, wNorm);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  // Live Geological Cross-Section Slice [C]
  var sliceRim = 0.0;
  if (F.flags.y > 0.5) {
    let sd = in.wPos.z - F.flags.z;
    if (sd > 0.015) { discard; }
    sliceRim = exp(-abs(sd) * 18.0);
  }

  let rock = in.geo.x;
  let soil = in.geo.y;
  let mud = in.geo.z;
  let water = in.geo.w;
  let lava = in.dyn.x;
  let veg = in.dyn.y;
  let speed = length(in.dyn.zw);
  let steam = in.aux.x;
  let freshBasalt = in.aux.y;
  let sedFlux = in.aux.z;
  let wetness = in.aux.w;
  let sea = F.lightDir.w;
  let t = F.camPos.w;
  let N = i32(F.grid.x + 0.5);
  let worldSize = F.grid.y;
  let halfW = worldSize * 0.5;

  let screenUv = vec2<f32>(in.clip.x / max(1.0, F.camRight.w), 1.0 - in.clip.y / max(1.0, F.camUp.w));
  let clinical = max(F.flags.x, F.flags.y * 0.55);
  let skyBg = evalSky(screenUv, clinical);

  // Seamless outer ocean-to-horizon fade (eliminates square tile silhouette completely!)
  let edgeBox = max(abs(in.wPos.x), abs(in.wPos.z)) / halfW;
  let edgeRad = length(in.wPos.xz) / halfW;
  let rFade = smoothstep(0.74, 0.99, max(edgeBox, edgeRad * 0.94));

  let Ns = normalize(in.wNorm);
  let Nw = normalize(in.waterNorm);
  let V = normalize(F.camPos.xyz - in.wPos);
  let L = normalize(F.lightDir.xyz);

  // Local terrain slope (rise/run) & subtle contour lines
  let solidY = rock + soil + mud + lava;
  let slopeVal = length(Ns.xz) / max(0.08, Ns.y);
  let cFrac = abs(fract(solidY * 3.0 + 0.5) - 0.5);
  let contour = 1.0 - smoothstep(0.0, 0.050, cFrac);

  // ---- [X] FLOW / SEDIMENT / THERMAL X-RAY LENS ----
  if (F.flags.x > 0.5) {
    let baseSlope = 1.0 - Ns.y;
    var xCol = vec3<f32>(0.045, 0.068, 0.115) * (0.75 + 0.5 * Ns.y);
    xCol += vec3<f32>(0.06, 0.14, 0.22) * contour * 0.55;
    xCol = mix(xCol, vec3<f32>(0.82, 0.24, 0.34), smoothstep(0.28, 0.68, baseSlope) * 0.65);
    let mudGlow = clamp(mud * 5.2 + sedFlux * 0.85, 0.0, 1.0);
    xCol = mix(xCol, vec3<f32>(0.98, 0.74, 0.16), mudGlow * 0.88);
    let flowMag = clamp(speed * 0.75, 0.0, 1.0) * smoothstep(0.008, 0.06, water);
    let flowPulse = 0.5 + 0.5 * sin(dot(in.wPos.xz, normalize(in.dyn.zw + vec2<f32>(0.001, 0.0))) * 12.0 - t * 9.0);
    xCol += vec3<f32>(0.10, 0.86, 1.0) * flowMag * (0.65 + 0.65 * flowPulse);
    xCol += vec3<f32>(0.03, 0.18, 0.30) * smoothstep(0.02, 0.35, water);
    xCol = mix(xCol, vec3<f32>(0.55, 0.48, 0.92), clamp(freshBasalt * 0.85, 0.0, 0.75));
    let lavaGlow = clamp(lava * 5.0, 0.0, 1.0);
    xCol = mix(xCol, vec3<f32>(1.0, 0.32, 0.08) + vec3<f32>(0.4, 0.35, 0.0) * lavaGlow, lavaGlow);
    xCol += vec3<f32>(0.35, 0.92, 1.0) * sliceRim * 0.6;
    let xOut = mix(clamp(xCol, vec3<f32>(0.0), vec3<f32>(1.0)), skyBg, rFade);
    return vec4<f32>(xOut, 1.0);
  }

  // ---- REAL-TIME GPU HEIGHTMAP SUN SHADOWS (10-STEP RAYMARCH) + LAPLACIAN AO ----
  let fx0 = clamp((in.wPos.x / worldSize + 0.5) * f32(N - 1), 0.0, f32(N - 1));
  let fz0 = clamp((in.wPos.z / worldSize + 0.5) * f32(N - 1), 0.0, f32(N - 1));
  let ix0 = clamp(i32(fx0 + 0.5), 2, N - 3);
  let iz0 = clamp(i32(fz0 + 0.5), 2, N - 3);

  let hAvg2 = 0.25 * (
    solidH(u32(iz0 * N + (ix0 - 2))) +
    solidH(u32(iz0 * N + (ix0 + 2))) +
    solidH(u32((iz0 - 2) * N + ix0)) +
    solidH(u32((iz0 + 2) * N + ix0))
  );
  let lapCurv = hAvg2 - solidY;
  let ao = clamp(1.0 - max(0.0, lapCurv) * 6.2, 0.48, 1.0);

  var shadow = 1.0;
  if (rFade < 0.96 && solidY > sea - 0.15) {
    for (var s: i32 = 1; s <= 10; s = s + 1) {
      let sf = f32(s);
      let stepD = 0.14 * sf + 0.042 * sf * sf;
      let sx = in.wPos.x + L.x * stepD;
      let sz = in.wPos.z + L.z * stepD;
      if (abs(sx) > halfW || abs(sz) > halfW) { break; }
      let hOcc = sampleSolidWorld(sx, sz, N, worldSize);
      let rayY = solidY + L.y * stepD + 0.032;
      let diff = hOcc - rayY;
      if (diff > 0.0) {
        let pen = clamp(1.0 - diff * 3.8 / (0.28 + stepD * 0.36), 0.30, 1.0);
        shadow = min(shadow, pen);
      }
    }
  }

  // ---- SUNLIT VOLCANIC PARADISE PALETTE (LINEAR SPACE) ----
  let detailN = vnoise(in.wPos.xz * 3.6);
  let microN = vnoise(in.wPos.xz * 12.5);
  let strata = 0.86 + 0.14 * sin(solidY * 22.0 + in.wPos.x * 1.6 + detailN * 1.8);

  // 1. Dark Glossy Volcanic Basalt Cliffs with Glowing Orange Magma Veins
  let basaltBase = vec3<f32>(0.046, 0.050, 0.062) * (0.88 + 0.26 * detailN) * strata;
  let cliffSlate = vec3<f32>(0.11, 0.098, 0.092) * strata;
  let basaltFactor = clamp(freshBasalt * 1.25 + smoothstep(0.32, 0.72, slopeVal) * 0.75, 0.0, 1.0);
  var matCol = mix(cliffSlate, basaltBase, basaltFactor);
  var rough = mix(0.62, 0.38, basaltFactor);
  var emissive = vec3<f32>(0.0);

  // Glowing orange-gold magma crack veins on cooling dark basalt
  if (freshBasalt > 0.08 && lava < 0.030) {
    let c1 = abs(sin(in.wPos.x * 13.5 + in.wPos.z * 9.0 + detailN * 3.2));
    let c2 = abs(cos(in.wPos.z * 15.5 - in.wPos.x * 8.2 - detailN * 2.6));
    let crack = smoothstep(0.84, 0.985, max(1.0 - c1, 1.0 - c2));
    let emberPulse = 0.85 + 0.15 * sin(t * 3.6 + in.wPos.x * 2.4 - in.wPos.z * 2.1);
    let crackCol = mix(vec3<f32>(1.0, 0.42, 0.06), vec3<f32>(1.0, 0.90, 0.45), crack * 0.65);
    emissive += crackCol * 2.6 * crack * smoothstep(0.08, 0.72, freshBasalt) * emberPulse;
  }

  // 2. Warm Terracotta-Ochre Dry Soil & Sunlit Coastal Golden Sand
  let cliffExpose = smoothstep(0.36, 0.80, slopeVal);
  let soilMask = smoothstep(0.025, 0.20, soil) * (1.0 - cliffExpose * 0.84) * (1.0 - smoothstep(0.45, 0.85, freshBasalt) * 0.78);
  let beachMask = smoothstep(sea + 0.32, sea - 0.03, solidY);
  // Warm terracotta-ochre (renders sRGB ~vec3(0.68, 0.44, 0.26)) -> glossy wet chocolate-sienna when wet
  let dryTerra  = vec3<f32>(0.42, 0.175, 0.064) * (0.90 + 0.20 * microN);
  let wetSienna = vec3<f32>(0.18, 0.075, 0.032) * (0.90 + 0.18 * detailN);
  let inlandSoil = mix(dryTerra, wetSienna, wetness * 0.72);
  // Coastal golden sand (renders sRGB ~vec3(0.92, 0.82, 0.56))
  let beachSand = vec3<f32>(0.78, 0.60, 0.27) * (0.92 + 0.14 * microN) * mix(1.0, 0.76, wetness * 0.55);
  let soilCol = mix(inlandSoil, beachSand, beachMask * 0.90);
  matCol = mix(matCol, soilCol, soilMask);
  rough = mix(rough, mix(0.76, 0.24, wetness * 0.75), soilMask);

  // 3. Vibrant Sunlit Emerald Jungle with Dappled Canopy Highlights
  let vegMask = clamp(veg * (1.0 - cliffExpose * 0.88) * smoothstep(sea + 0.07, sea + 0.24, solidY), 0.0, 1.0);
  let canopyN = 0.55 * vnoise(in.wPos.xz * 7.8) + 0.45 * microN;
  let vegDeep   = vec3<f32>(0.036, 0.21, 0.046);
  let vegBright = vec3<f32>(0.165, 0.48, 0.072);
  let vegCol = mix(vegDeep, vegBright, smoothstep(0.16, 0.84, canopyN));
  matCol = mix(matCol, vegCol, vegMask * 0.96);
  rough = mix(rough, 0.78, vegMask);

  // 4. Rich Warm Terracotta-Ochre Mud -> Glossy Wet Chocolate-Sienna in Rivers & Deltas
  let mudMask = smoothstep(0.025, 0.13, mud);
  let mudDry = vec3<f32>(0.40, 0.165, 0.060);
  let mudWet = vec3<f32>(0.19, 0.082, 0.034);
  let mudCol = mix(mudDry, mudWet, clamp(wetness * 0.85 + 0.20, 0.0, 1.0)) * (0.88 + 0.24 * detailN);
  matCol = mix(matCol, mudCol, mudMask * 0.96);
  rough = mix(rough, 0.16, mudMask);

  // Crisp subtle contour hint (enhances [T] Mud vs Rigid Stone comparison readability!)
  matCol = mix(matCol, matCol * 0.86, contour * 0.14 * (1.0 - smoothstep(0.02, 0.10, water)));

  // 5. Incandescent Molten Lava & Caldera Ember Glow (vec3(1.0, 0.42, 0.06) -> vec3(1.0, 0.90, 0.45))
  let lavaMask = smoothstep(0.005, 0.040, lava);
  if (lavaMask > 0.01) {
    let flowWarp = vnoise(in.wPos.xz * 4.8 - vec2<f32>(t * 0.48, t * 0.36));
    let crustPattern = vnoise(in.wPos.xz * 10.5 + vec2<f32>(flowWarp * 2.2, -t * 0.62));
    let pulse = 0.88 + 0.12 * sin(t * 4.8 + in.wPos.x * 3.2 - in.wPos.z * 2.8);
    let coreHeat = clamp(lava * 3.8, 0.0, 1.0) * pulse;
    let crustRidge = smoothstep(0.60, 0.86, crustPattern) * (1.0 - coreHeat * 0.54);
    let crustCol = vec3<f32>(0.045, 0.016, 0.010);
    let magmaCore = mix(vec3<f32>(2.4, 0.58, 0.05), vec3<f32>(4.2, 2.55, 0.58), smoothstep(0.18, 0.88, coreHeat));
    matCol = mix(matCol, crustCol, lavaMask);
    emissive = mix(emissive, magmaCore * (1.0 - crustRidge * 0.78), lavaMask * (0.68 + 0.32 * coreHeat));
    rough = mix(rough, 0.28, lavaMask);
  }

  // ---- GOLDEN-HOUR PBR LIGHTING WITH REAL-TIME SHADOWS & AO ----
  let canopyBump = vec3<f32>((microN - 0.5) * 0.14, 0.0, (detailN - 0.5) * 0.14) * vegMask;
  let Nlit = normalize(Ns + canopyBump);
  let ndl = max(dot(Nlit, L), 0.0);
  let H = normalize(L + V);
  let specPow = mix(18.0, 108.0, 1.0 - rough);
  let spec = pow(max(dot(Nlit, H), 0.0), specPow) * (1.0 - rough) * (0.56 + 0.46 * mudMask) * shadow;
  // Luminous tropical azure sky fill + warm golden ground bounce
  let skyAmb = mix(vec3<f32>(0.11, 0.21, 0.34), vec3<f32>(0.30, 0.48, 0.66), Nlit.y * 0.5 + 0.5);
  let bounce = vec3<f32>(0.11, 0.085, 0.052) * (1.0 - Nlit.y);
  let sunLit = vec3<f32>(2.05, 1.82, 1.44) * ndl * shadow;
  let rim = pow(1.0 - max(dot(Nlit, V), 0.0), 3.0) * basaltFactor * 0.18 * (0.40 + 0.60 * shadow);
  var lit = matCol * ((skyAmb + bounce) * ao + sunLit) + vec3<f32>(1.0, 0.96, 0.86) * spec + vec3<f32>(0.62, 0.44, 0.28) * rim + emissive;

  // 6. Sparkling Mediterranean Sapphire Ocean -> Bright Turquoise Reef + Animated Surf Foam
  if (water > 0.005) {
    let wAlpha = smoothstep(0.005, 0.048, water);
    let rip1 = sin(in.wPos.x * 5.2 + t * 2.6 + in.dyn.z * 2.2) * cos(in.wPos.z * 4.8 - t * 2.2 + in.dyn.w * 2.2);
    let rip2 = sin((in.wPos.x - in.wPos.z) * 8.4 - t * 3.4);
    let Nrip = normalize(Nw + vec3<f32>(rip1 * 0.045, 0.0, rip2 * 0.045));
    let fresnel = pow(1.0 - max(dot(Nrip, V), 0.0), 3.4);
    let depthTint = smoothstep(0.02, 0.58, water);
    // Bright reef turquoise -> rich Mediterranean sapphire (linear space!)
    let shallowCol = vec3<f32>(0.028, 0.52, 0.58);
    let deepCol    = vec3<f32>(0.012, 0.105, 0.32);
    let siltCol    = vec3<f32>(0.32, 0.19, 0.085);
    var waterCol = mix(shallowCol, deepCol, depthTint);
    waterCol = mix(waterCol, siltCol, clamp(mud * 2.4 + sedFlux * 0.32, 0.0, 0.48));
    // Sunlit seabed caustics shimmer in the shallow turquoise lagoon
    let causA = sin(in.wPos.x * 9.5 + t * 2.2) * cos(in.wPos.z * 9.2 - t * 1.9);
    let causB = sin((in.wPos.x + in.wPos.z) * 7.8 - t * 2.6);
    let caustics = pow(clamp(0.5 + 0.5 * causA * causB, 0.0, 1.0), 3.0) * (1.0 - depthTint) * 0.38;
    let wNdl = max(dot(Nrip, L), 0.0);
    let wShadow = mix(shadow, 1.0, smoothstep(0.12, 0.50, water));
    let wH = normalize(L + V);
    let wSpec = pow(max(dot(Nrip, wH), 0.0), 112.0) * 1.85 * wShadow;
    // Crisp animated white shoreline surf foam around h ~ seaLevel + fast river rapids
    let surfPhase = sin(t * 2.9 - water * 40.0 + in.wPos.x * 2.1 + in.wPos.z * 2.3);
    let surfEdge = smoothstep(0.082, 0.010, water) * smoothstep(0.002, 0.012, water);
    let surfWave2 = smoothstep(0.068, 0.036, water) * smoothstep(0.018, 0.036, water) * smoothstep(0.15, 0.85, surfPhase);
    let shoreFoam = clamp(surfEdge * (0.68 + 0.32 * surfPhase) + surfWave2 * 0.62, 0.0, 0.94);
    let rapidFoam = clamp((speed - 0.95) * 0.28, 0.0, 0.45);
    let foam = clamp(shoreFoam + rapidFoam, 0.0, 0.95);
    let refractMix = clamp(0.36 + depthTint * 0.58, 0.0, 0.94);
    let wLit = mix(lit, (waterCol + vec3<f32>(0.18, 0.52, 0.54) * caustics) * (0.46 + 1.05 * wNdl * wShadow), refractMix);
    let skyRefl = vec3<f32>(0.34, 0.64, 0.86);
    let wFinal = mix(wLit, skyRefl, fresnel * 0.46) + vec3<f32>(1.0, 0.97, 0.88) * wSpec + vec3<f32>(1.05, 1.08, 1.12) * foam * 0.82;
    lit = mix(lit, wFinal, wAlpha);
  }

  // Localized white steam where lava meets water
  if (steam > 0.04) {
    let puff = 0.78 + 0.22 * sin(in.wPos.x * 9.0 + t * 7.0) * cos(in.wPos.z * 9.0 - t * 6.0);
    lit = mix(lit, vec3<f32>(1.05, 1.08, 1.12), clamp(steam * 0.55 * puff, 0.0, 0.62));
  }

  // Crisp cyan rim along the geological slice edge
  lit += vec3<f32>(0.25, 0.90, 1.0) * sliceRim * 0.55;

  let mapped = aces(lit);
  let srgb = pow(mapped, vec3<f32>(1.0 / 2.2));
  // Blend outer ocean seamlessly into exact sky/horizon backdrop (zero hard square edge!)
  let finalCol = mix(srgb, skyBg, rFade);
  return vec4<f32>(finalCol, 1.0);
}
`;

// 3. Live Geological Cross-Section Stratigraphy Wall Shader (3 read-only storage buffers)
const SLICE_CAP_WGSL = FRAME_UNI_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;
@group(0) @binding(1) var<storage, read> geoBuf: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> dynBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> auxBuf: array<vec4<f32>>;

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) wPos: vec3<f32>,
  @location(1) layerId: f32,
  @location(2) freshBasalt: f32,
};

fn sampleGeoZ(ix: u32, iz0: u32, iz1: u32, frac: f32, N: u32) -> vec4<f32> {
  return mix(geoBuf[iz0 * N + ix], geoBuf[iz1 * N + ix], frac);
}
fn sampleDynZ(ix: u32, iz0: u32, iz1: u32, frac: f32, N: u32) -> vec4<f32> {
  return mix(dynBuf[iz0 * N + ix], dynBuf[iz1 * N + ix], frac);
}
fn sampleAuxZ(ix: u32, iz0: u32, iz1: u32, frac: f32, N: u32) -> vec4<f32> {
  return mix(auxBuf[iz0 * N + ix], auxBuf[iz1 * N + ix], frac);
}

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VsOut {
  let N = u32(F.grid.x + 0.5);
  let worldSize = F.grid.y;
  let quadIdx = vid / 6u;
  let corner = vid % 6u;
  let seg = quadIdx / 5u;
  let layer = quadIdx % 5u;

  var cRight = 0u;
  var cTop = 0u;
  if (corner == 1u || corner == 3u || corner == 4u) { cRight = 1u; }
  if (corner == 2u || corner == 4u || corner == 5u) { cTop = 1u; }

  let ix = min(N - 1u, seg + cRight);
  let fz = clamp((F.flags.z / worldSize + 0.5) * f32(N - 1u), 0.0, f32(N) - 1.001);
  let iz0 = u32(fz);
  let iz1 = min(N - 1u, iz0 + 1u);
  let frac = fz - f32(iz0);

  let g = sampleGeoZ(ix, iz0, iz1, frac, N);
  let d = sampleDynZ(ix, iz0, iz1, frac, N);
  let a = sampleAuxZ(ix, iz0, iz1, frac, N);

  let y0 = 0.0;
  let y1 = g.x;                      // bedrock + cooled basalt
  let y2 = y1 + g.y;                 // erodible soil
  let y3 = y2 + g.z;                 // viscous mud
  let y4 = y3 + d.x;                 // molten lava
  let y5 = y4 + g.w;                 // water column

  var yBot = y0;
  var yTop = y1;
  if (layer == 1u) { yBot = y1; yTop = y2; }
  else if (layer == 2u) { yBot = y2; yTop = y3; }
  else if (layer == 3u) { yBot = y3; yTop = y4; }
  else if (layer == 4u) { yBot = y4; yTop = y5; }

  let wx = (f32(ix) / f32(N - 1u) - 0.5) * worldSize;
  let wy = select(yBot, yTop, cTop == 1u);
  let wp = vec3<f32>(wx, wy, F.flags.z);
  return VsOut(F.viewProj * vec4<f32>(wp, 1.0), wp, f32(layer), a.y);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  let layer = u32(in.layerId + 0.5);
  var col = vec3<f32>(0.20, 0.21, 0.25); // 0: bedrock
  if (layer == 0u) {
    let band = 0.88 + 0.12 * sin(in.wPos.y * 16.0 + in.wPos.x * 0.8);
    col = mix(vec3<f32>(0.22, 0.23, 0.28), vec3<f32>(0.09, 0.09, 0.12), clamp(in.freshBasalt, 0.0, 1.0)) * band;
  } else if (layer == 1u) {
    col = vec3<f32>(0.72, 0.51, 0.27); // 1: ochre soil
  } else if (layer == 2u) {
    col = vec3<f32>(0.85, 0.58, 0.18); // 2: golden-brown viscous mud
  } else if (layer == 3u) {
    let p = 0.85 + 0.15 * sin(F.camPos.w * 5.0 + in.wPos.x * 3.0);
    col = vec3<f32>(1.0, 0.38, 0.06) * p; // 3: glowing magma
  } else {
    col = vec3<f32>(0.16, 0.68, 0.92); // 4: translucent blue water
  }

  // Elevation ruler grid on the geological cross-section wall
  let gy = abs(fract(in.wPos.y * 2.0 + 0.5) - 0.5);
  let gx = abs(fract(in.wPos.x * 0.5 + 0.5) - 0.5);
  let ruler = 1.0 - smoothstep(0.0, 0.035, min(gy, gx));
  col = mix(col, col * 0.78 + vec3<f32>(0.09), ruler * 0.32);

  let alpha = select(1.0, 0.78, layer == 4u);
  return vec4<f32>(col, alpha);
}
`;

// 4. Instanced 3D Props Shader (Villages, Windmill, 3-Tier Tropical Trees, Curved Trunks, Boats, Settlers & Sparkles)
const PROP_WGSL = FRAME_UNI_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;

struct VertIn {
  @location(0) pos: vec3<f32>,
  @location(1) norm: vec3<f32>,
};
struct InstIn {
  @location(2) posScale: vec4<f32>, // xyz = world origin, w = yaw
  @location(3) sizeKind: vec4<f32>, // xyz = scale, w = kind (0 box, 1 roof, 2 emissive, 3 foliage tier, 4 curved trunk, 5 boat hull)
  @location(4) color: vec4<f32>,    // rgb + alpha
};

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) wPos: vec3<f32>,
  @location(1) wNorm: vec3<f32>,
  @location(2) color: vec4<f32>,
  @location(3) kind: f32,
  @location(4) localY: f32,
};

@vertex
fn vs(v: VertIn, inst: InstIn) -> VsOut {
  var p = v.pos;
  var n = v.norm;
  let k = inst.sizeKind.w;
  if (k > 0.5 && k < 1.5 && p.y > 0.5) {
    // Pitched roof / pyramid spire
    p.x *= 0.06;
    p.z *= 0.06;
    n = normalize(vec3<f32>(v.pos.x, 0.68, v.pos.z));
  } else if (k >= 2.5 && k < 3.5) {
    // Lush layered tropical canopy tier with gentle breeze sway
    if (p.y > 0.5) {
      p.x *= 0.36;
      p.z *= 0.36;
      let sway = sin(F.camPos.w * 2.2 + inst.posScale.x * 1.4 + inst.posScale.z * 0.9) * 0.085;
      p.x += sway;
      n = normalize(vec3<f32>(v.pos.x * 0.65, 0.84, v.pos.z * 0.65));
    } else {
      p.x *= 0.96;
      p.z *= 0.96;
      n = normalize(vec3<f32>(v.pos.x, 0.32, v.pos.z));
    }
  } else if (k >= 3.5 && k < 4.5) {
    // Curved & tapered tropical palm/jungle trunk
    let taper = mix(1.05, 0.48, p.y);
    let curve = sin(p.y * 1.5708) * 0.42;
    p.x = p.x * taper + curve;
    p.z *= taper;
  } else if (k >= 4.5) {
    // Tapered wooden fishing boat hull (flared top, pointed bow/stern along local Z)
    let flare = mix(0.68, 1.08, p.y);
    let endTaper = mix(0.56, 1.0, 1.0 - abs(v.pos.z) * 1.15);
    p.x *= flare * endTaper;
    p.y += select(0.0, 0.14 * abs(v.pos.z), p.y > 0.5);
  }
  p = p * inst.sizeKind.xyz;
  let cy = cos(inst.posScale.w);
  let sy = sin(inst.posScale.w);
  let rp = vec3<f32>(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  let rn = normalize(vec3<f32>(n.x * cy + n.z * sy, n.y, -n.x * sy + n.z * cy));
  let wp = rp + inst.posScale.xyz;
  return VsOut(F.viewProj * vec4<f32>(wp, 1.0), wp, rn, inst.color, k, v.pos.y);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  if (F.flags.y > 0.5 && in.wPos.z > F.flags.z + 0.02) { discard; }
  if (in.kind > 1.5 && in.kind < 2.5) {
    return in.color;
  }
  let N = normalize(in.wNorm);
  let L = normalize(F.lightDir.xyz);
  let ndl = max(dot(N, L), 0.0);
  let baseAo = mix(0.82, 1.08, in.localY);
  if (in.kind >= 2.5 && in.kind < 3.5) {
    // Bright sunlit tropical foliage with warm leaf translucency
    let wrap = max(0.0, dot(N, L) * 0.62 + 0.38);
    let amb = vec3<f32>(0.34, 0.46, 0.44);
    let sun = vec3<f32>(1.04, 0.96, 0.78) * wrap;
    return vec4<f32>(clamp(in.color.rgb * (amb + sun) * baseAo, vec3<f32>(0.0), vec3<f32>(1.0)), in.color.a);
  }
  let amb = mix(vec3<f32>(0.36, 0.44, 0.56), vec3<f32>(0.54, 0.60, 0.68), N.y * 0.5 + 0.5);
  let sun = vec3<f32>(1.06, 0.96, 0.82) * ndl;
  return vec4<f32>(clamp(in.color.rgb * (amb + sun) * baseAo, vec3<f32>(0.0), vec3<f32>(1.0)), in.color.a);
}
`;

// 5. Terrain-Hugging 3D Glowing Brush Ring + Pulsing Quest Guide Rings (reads geoBuf directly on GPU!)
const RING_WGSL = FRAME_UNI_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;
@group(0) @binding(1) var<storage, read> geoBuf: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> dynBuf: array<vec4<f32>>;

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) col: vec4<f32>,
};

fn heightAtWorld(wx: f32, wz: f32) -> f32 {
  let N = u32(F.grid.x + 0.5);
  let worldSize = F.grid.y;
  let fx = clamp((wx / worldSize + 0.5) * f32(N - 1u), 0.0, f32(N - 1u));
  let fz = clamp((wz / worldSize + 0.5) * f32(N - 1u), 0.0, f32(N - 1u));
  let idx = u32(fz) * N + u32(fx);
  let g = geoBuf[idx];
  let d = dynBuf[idx];
  return g.x + g.y + g.z + d.x + g.w;
}

@vertex
fn vs(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VsOut {
  let off = VsOut(vec4<f32>(2.0, 2.0, 2.0, 1.0), vec4<f32>(0.0));
  let segs = 64u;
  let seg = vid / 6u;
  let c = vid % 6u;
  let a0 = (f32(seg) / f32(segs)) * 6.2831853;
  let a1 = (f32(seg + 1u) / f32(segs)) * 6.2831853;
  let ang = select(a0, a1, c == 1u || c == 3u || c == 4u);
  let outer = (c == 2u || c == 4u || c == 5u);
  let t = F.camPos.w;

  if (iid == 0u) {
    // Player sculpting brush cursor ring
    if (F.cursor.z < 0.5) { return off; }
    let r = F.cursor.x + select(-0.075, 0.075, outer);
    let wx = F.grid.z + cos(ang) * r;
    let wz = F.grid.w + sin(ang) * r;
    let wy = heightAtWorld(wx, wz) + 0.09;

    var col = vec3<f32>(1.0, 0.78, 0.24); // 0: mud/earth gold
    let kind = u32(F.cursor.y + 0.5);
    if (kind == 1u) { col = vec3<f32>(0.14, 0.92, 1.0); }      // 1: water turquoise
    else if (kind == 2u) { col = vec3<f32>(1.0, 0.40, 0.10); } // 2: lava orange
    if (F.cursor.w > 0.5) { col = mix(col, vec3<f32>(1.0, 0.24, 0.36), 0.68); }
    let pulse = 0.80 + 0.20 * sin(t * 6.5 + ang * 4.0);
    return VsOut(F.viewProj * vec4<f32>(wx, wy, wz, 1.0), vec4<f32>(col * pulse, 0.94));
  }

  // Pulsing Quest Target Guide Rings (iid == 1u outer ring, iid == 2u inner rotating dashed arc)
  if (F.guide.w < 0.5) { return off; }
  let isWaterGuide = F.guide.w > 1.5;
  let baseCol = select(vec3<f32>(1.0, 0.84, 0.16), vec3<f32>(0.14, 0.95, 0.96), isWaterGuide);

  if (iid == 1u) {
    let breath = 0.94 + 0.08 * sin(t * 4.2);
    let r = F.guide.z * breath + select(-0.14, 0.14, outer);
    let wx = F.guide.x + cos(ang) * r;
    let wz = F.guide.y + sin(ang) * r;
    let wy = heightAtWorld(wx, wz) + 0.12;
    let glow = 0.82 + 0.18 * sin(t * 5.0 - ang * 3.0);
    return VsOut(F.viewProj * vec4<f32>(wx, wy, wz, 1.0), vec4<f32>(baseCol * glow, 0.94));
  } else {
    // Rotating inner dashed beacon arc hovering gently above the terrain target
    // Test segment-constant a0 so all 6 vertices of a skipped quad discard together cleanly
    let dash = sin(a0 * 6.0 - t * 3.6);
    if (dash < -0.15) { return off; }
    let r = F.guide.z * 0.64 + select(-0.085, 0.085, outer);
    let wx = F.guide.x + cos(ang) * r;
    let wz = F.guide.y + sin(ang) * r;
    let wy = heightAtWorld(wx, wz) + 0.26 + 0.07 * sin(t * 4.2);
    return VsOut(F.viewProj * vec4<f32>(wx, wy, wz, 1.0), vec4<f32>(mix(baseCol, vec3<f32>(1.0), 0.35), 0.86));
  }
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  return in.col;
}
`;

function unitCubeMesh() {
  const p = [
    // +Y
    -0.5, 1, 0.5, 0, 1, 0,   0.5, 1, 0.5, 0, 1, 0,   0.5, 1, -0.5, 0, 1, 0,
    -0.5, 1, 0.5, 0, 1, 0,   0.5, 1, -0.5, 0, 1, 0,  -0.5, 1, -0.5, 0, 1, 0,
    // +Z
    -0.5, 0, 0.5, 0, 0, 1,   0.5, 0, 0.5, 0, 0, 1,   0.5, 1, 0.5, 0, 0, 1,
    -0.5, 0, 0.5, 0, 0, 1,   0.5, 1, 0.5, 0, 0, 1,  -0.5, 1, 0.5, 0, 0, 1,
    // -Z
     0.5, 0, -0.5, 0, 0, -1, -0.5, 0, -0.5, 0, 0, -1, -0.5, 1, -0.5, 0, 0, -1,
     0.5, 0, -0.5, 0, 0, -1, -0.5, 1, -0.5, 0, 0, -1,  0.5, 1, -0.5, 0, 0, -1,
    // +X
     0.5, 0, 0.5, 1, 0, 0,   0.5, 0, -0.5, 1, 0, 0,   0.5, 1, -0.5, 1, 0, 0,
     0.5, 0, 0.5, 1, 0, 0,   0.5, 1, -0.5, 1, 0, 0,   0.5, 1, 0.5, 1, 0, 0,
    // -X
    -0.5, 0, -0.5, -1, 0, 0, -0.5, 0, 0.5, -1, 0, 0, -0.5, 1, 0.5, -1, 0, 0,
    -0.5, 0, -0.5, -1, 0, 0, -0.5, 1, 0.5, -1, 0, 0, -0.5, 1, -0.5, -1, 0, 0,
  ];
  return new Float32Array(p);
}

// ============================================================================
// WEBGPU GEOPHYSICAL ENGINE + RENDERER FACTORY
// ============================================================================

export function createWebGpuIslandSim(device, glCanvas, { onLost } = {}) {
  const N = GPU_GRID_N;
  const cells = N * N;

  // Dedicated WebGPU canvas stacked directly over #c and directly under #ov (matches #47)
  const canvas = document.createElement("canvas");
  canvas.className = "wgpu-overlay";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    display: "none",
    pointerEvents: "none",
    zIndex: "-2",
  });
  glCanvas.insertAdjacentElement("afterend", canvas);

  const ctx = canvas.getContext("webgpu");
  if (!ctx) {
    canvas.remove();
    throw new Error("WebGPU canvas context unavailable");
  }
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: "opaque" });

  const SAMPLE_COUNT = 4;
  let msaaTex = null, depthTex = null, curW = 0, curH = 0;

  function ensureTargets(w, h) {
    if (destroyed || lost) return;
    if (w === curW && h === curH && msaaTex && depthTex) return;
    curW = w; curH = h;
    canvas.width = w; canvas.height = h;
    try { msaaTex?.destroy(); } catch {}
    try { depthTex?.destroy(); } catch {}
    msaaTex = device.createTexture({
      size: [w, h], sampleCount: SAMPLE_COUNT, format,
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    depthTex = device.createTexture({
      size: [w, h], sampleCount: SAMPLE_COUNT, format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
  }

  const mkBuf = (dataOrSize, usage) => {
    const isNum = typeof dataOrSize === "number";
    const size = Math.max(16, ((isNum ? dataOrSize : dataOrSize.byteLength) + 15) & ~15);
    const buf = device.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST });
    if (!isNum) device.queue.writeBuffer(buf, 0, dataOrSize);
    return buf;
  };

  // Ping-pong geophysical storage buffers
  const vec4Bytes = cells * 16;
  const geoA = mkBuf(vec4Bytes, GPUBufferUsage.STORAGE);
  const geoB = mkBuf(vec4Bytes, GPUBufferUsage.STORAGE);
  const dynA = mkBuf(vec4Bytes, GPUBufferUsage.STORAGE);
  const dynB = mkBuf(vec4Bytes, GPUBufferUsage.STORAGE);
  const fluxA = mkBuf(vec4Bytes, GPUBufferUsage.STORAGE);
  const fluxB = mkBuf(vec4Bytes, GPUBufferUsage.STORAGE);
  const auxBuf = mkBuf(vec4Bytes, GPUBufferUsage.STORAGE);

  // 32x32 downsampled readback buffer (1024 * 2 * vec4 = 32 KB)
  const sampleFloats = SAMPLE_N * SAMPLE_N * 8;
  const sampleBytes = sampleFloats * 4;
  const sampleGpuBuf = mkBuf(sampleBytes, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
  const sampleReadBuf = device.createBuffer({
    size: sampleBytes,
    usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
  });
  const sampleCpu = new Float32Array(sampleFloats);
  let readbackBusy = false;
  let readbackSeq = 0;

  // Uniform buffers
  const SIM_UNI_BYTES = 5 * 16;
  const simUniBuf = mkBuf(SIM_UNI_BYTES, GPUBufferUsage.UNIFORM);
  const simUniData = new Float32Array(SIM_UNI_BYTES / 4);

  const FRAME_UNI_BYTES = 64 + 8 * 16;
  const frameUniBuf = mkBuf(FRAME_UNI_BYTES, GPUBufferUsage.UNIFORM);
  const frameUniData = new Float32Array(FRAME_UNI_BYTES / 4);

  // Static 256x256 terrain triangle index buffer (zero CPU vertex upload!)
  const numIndices = (N - 1) * (N - 1) * 6;
  const terrainIndices = new Uint32Array(numIndices);
  {
    let k = 0;
    for (let iz = 0; iz < N - 1; iz++) {
      for (let ix = 0; ix < N - 1; ix++) {
        const a = iz * N + ix;
        const b = (iz + 1) * N + ix;
        const c = iz * N + (ix + 1);
        const d = (iz + 1) * N + (ix + 1);
        terrainIndices[k++] = a; terrainIndices[k++] = b; terrainIndices[k++] = c;
        terrainIndices[k++] = c; terrainIndices[k++] = b; terrainIndices[k++] = d;
      }
    }
  }
  const terrainIdxBuf = mkBuf(terrainIndices, GPUBufferUsage.INDEX);

  // Instanced 3D props (settlements, tropical trees, boats, settlers, sparkles & steam puffs)
  const cubeVerts = unitCubeMesh();
  const cubeVertBuf = mkBuf(cubeVerts, GPUBufferUsage.VERTEX);
  const MAX_PROPS = 1024;
  const propInstBuf = mkBuf(MAX_PROPS * 48, GPUBufferUsage.VERTEX);

  // ---- Compute Pipelines ----
  const fluxMod = device.createShaderModule({ label: "stepFlux", code: STEP_FLUX_WGSL });
  const fluxPipe = device.createComputePipeline({
    label: "fluxPipe", layout: "auto",
    compute: { module: fluxMod, entryPoint: "main" },
  });

  const geoMod = device.createShaderModule({ label: "stepGeo", code: STEP_GEO_WGSL });
  const geoPipe = device.createComputePipeline({
    label: "geoPipe", layout: "auto",
    compute: { module: geoMod, entryPoint: "main" },
  });

  const dsMod = device.createShaderModule({ label: "downsample", code: DOWNSAMPLE_WGSL });
  const dsPipe = device.createComputePipeline({
    label: "dsPipe", layout: "auto",
    compute: { module: dsMod, entryPoint: "main" },
  });

  // Ping-pong compute bind groups (phase 0: A->B, phase 1: B->A)
  const bgFlux = [0, 1].map((p) => device.createBindGroup({
    layout: fluxPipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: simUniBuf } },
      { binding: 1, resource: { buffer: p === 0 ? geoA : geoB } },
      { binding: 2, resource: { buffer: p === 0 ? dynA : dynB } },
      { binding: 3, resource: { buffer: p === 0 ? fluxA : fluxB } },
      { binding: 4, resource: { buffer: p === 0 ? fluxB : fluxA } },
    ],
  }));

  const bgGeo = [0, 1].map((p) => device.createBindGroup({
    layout: geoPipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: simUniBuf } },
      { binding: 1, resource: { buffer: p === 0 ? geoA : geoB } },
      { binding: 2, resource: { buffer: p === 0 ? dynA : dynB } },
      { binding: 3, resource: { buffer: p === 0 ? fluxB : fluxA } },
      { binding: 4, resource: { buffer: p === 0 ? geoB : geoA } },
      { binding: 5, resource: { buffer: p === 0 ? dynB : dynA } },
      { binding: 6, resource: { buffer: auxBuf } },
    ],
  }));

  const bgDownsample = [0, 1].map((p) => device.createBindGroup({
    layout: dsPipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: simUniBuf } },
      { binding: 1, resource: { buffer: p === 0 ? geoA : geoB } },
      { binding: 2, resource: { buffer: p === 0 ? dynA : dynB } },
      { binding: 3, resource: { buffer: auxBuf } },
      { binding: 4, resource: { buffer: sampleGpuBuf } },
    ],
  }));

  // ---- Render Pipelines ----
  const alphaBlend = {
    color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  };

  const skyMod = device.createShaderModule({ label: "islandSky", code: SKY_WGSL });
  const skyPipe = device.createRenderPipeline({
    label: "islandSkyPipe", layout: "auto",
    vertex: { module: skyMod, entryPoint: "vs" },
    fragment: { module: skyMod, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "triangle-strip" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "always" },
    multisample: { count: SAMPLE_COUNT },
  });

  const terrainMod = device.createShaderModule({ label: "islandTerrain", code: TERRAIN_WGSL });
  const terrainPipe = device.createRenderPipeline({
    label: "islandTerrainPipe", layout: "auto",
    vertex: { module: terrainMod, entryPoint: "vs" },
    fragment: { module: terrainMod, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    multisample: { count: SAMPLE_COUNT },
  });

  const sliceMod = device.createShaderModule({ label: "islandSliceCap", code: SLICE_CAP_WGSL });
  const slicePipe = device.createRenderPipeline({
    label: "islandSlicePipe", layout: "auto",
    vertex: { module: sliceMod, entryPoint: "vs" },
    fragment: { module: sliceMod, entryPoint: "fs", targets: [{ format, blend: alphaBlend }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less-equal" },
    multisample: { count: SAMPLE_COUNT },
  });

  const propMod = device.createShaderModule({ label: "islandProps", code: PROP_WGSL });
  const propPipe = device.createRenderPipeline({
    label: "islandPropPipe", layout: "auto",
    vertex: {
      module: propMod, entryPoint: "vs",
      buffers: [
        {
          arrayStride: 24,
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x3" },
            { shaderLocation: 1, offset: 12, format: "float32x3" },
          ],
        },
        {
          arrayStride: 48,
          stepMode: "instance",
          attributes: [
            { shaderLocation: 2, offset: 0, format: "float32x4" },
            { shaderLocation: 3, offset: 16, format: "float32x4" },
            { shaderLocation: 4, offset: 32, format: "float32x4" },
          ],
        },
      ],
    },
    fragment: { module: propMod, entryPoint: "fs", targets: [{ format, blend: alphaBlend }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    multisample: { count: SAMPLE_COUNT },
  });

  const ringMod = device.createShaderModule({ label: "brushRing", code: RING_WGSL });
  const ringPipe = device.createRenderPipeline({
    label: "brushRingPipe", layout: "auto",
    vertex: { module: ringMod, entryPoint: "vs" },
    fragment: { module: ringMod, entryPoint: "fs", targets: [{ format, blend: alphaBlend }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less-equal" },
    multisample: { count: SAMPLE_COUNT },
  });

  // Render bind groups
  const bgSky = device.createBindGroup({
    layout: skyPipe.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: frameUniBuf } }],
  });
  const bgTerrain = [0, 1].map((p) => device.createBindGroup({
    layout: terrainPipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frameUniBuf } },
      { binding: 1, resource: { buffer: p === 0 ? geoA : geoB } },
      { binding: 2, resource: { buffer: p === 0 ? dynA : dynB } },
      { binding: 3, resource: { buffer: auxBuf } },
    ],
  }));
  const bgSlice = [0, 1].map((p) => device.createBindGroup({
    layout: slicePipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frameUniBuf } },
      { binding: 1, resource: { buffer: p === 0 ? geoA : geoB } },
      { binding: 2, resource: { buffer: p === 0 ? dynA : dynB } },
      { binding: 3, resource: { buffer: auxBuf } },
    ],
  }));
  const bgProps = device.createBindGroup({
    layout: propPipe.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: frameUniBuf } }],
  });
  const bgRing = [0, 1].map((p) => device.createBindGroup({
    layout: ringPipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frameUniBuf } },
      { binding: 1, resource: { buffer: p === 0 ? geoA : geoB } },
      { binding: 2, resource: { buffer: p === 0 ? dynA : dynB } },
    ],
  }));

  let ping = 0; // active readable state index (0 -> A, 1 -> B)
  let stepCounter = 0;
  let destroyed = false;
  let lost = false;

  function handleFatal(err) {
    if (lost) return;
    lost = true;
    readbackBusy = false;
    if (!destroyed) onLost?.(err);
  }

  const metrics = {
    canyonScore: 16,
    mudPct: 6,
    flatDeltaPct: 24,
    lavaRockPct: 4,
    steamActive: 0,
  };

  // Match DOWNSAMPLE_WGSL 4x4 stride-2 sampling so initial baseline matches first GPU readback
  function seedCpuSamplesFromInitial(init) {
    const stepN = N / SAMPLE_N;
    const dx = WORLD_SIZE / (N - 1);
    const invDx = 1 / Math.max(dx, 0.04);
    const solidAt = (ix, iz) => {
      const cx = Math.max(0, Math.min(N - 1, ix));
      const cz = Math.max(0, Math.min(N - 1, iz));
      const o = (cz * N + cx) * 4;
      return init.geo[o] + init.geo[o + 1] + init.geo[o + 2];
    };
    const soilMudAt = (ix, iz) => {
      const cx = Math.max(0, Math.min(N - 1, ix));
      const cz = Math.max(0, Math.min(N - 1, iz));
      const o = (cz * N + cx) * 4;
      return init.geo[o + 1] + init.geo[o + 2];
    };
    for (let sz = 0; sz < SAMPLE_N; sz++) {
      const z0 = sz * stepN;
      for (let sx = 0; sx < SAMPLE_N; sx++) {
        const x0 = sx * stepN;
        let sumH = 0, sumW = 0, sumL = 0, sumM = 0, sumV = 0, sumB = 0, sumCanyon = 0, sumFlat = 0, landCount = 0;
        for (let dz = 1; dz < stepN; dz += 2) {
          for (let dx2 = 1; dx2 < stepN; dx2 += 2) {
            const ix = Math.max(1, Math.min(N - 2, x0 + dx2));
            const iz = Math.max(1, Math.min(N - 2, z0 + dz));
            const o = (iz * N + ix) * 4;
            const h = init.geo[o] + init.geo[o + 1] + init.geo[o + 2];
            sumH += h;
            sumW += init.geo[o + 3];
            sumL += init.dyn[o];
            sumM += init.geo[o + 2];
            sumV += init.dyn[o + 1];
            if (init.aux[o + 1] > 0.22 && h > SEA_LEVEL - 0.05) sumB += 1;
            if (h > SEA_LEVEL + 0.02) {
              landCount++;
              const hL = solidAt(ix - 1, iz), hR = solidAt(ix + 1, iz);
              const hT = solidAt(ix, iz - 1), hB = solidAt(ix, iz + 1);
              const gx = Math.abs(hR - hL), gz = Math.abs(hB - hT);
              const smC = init.geo[o + 1] + init.geo[o + 2];
              if (smC > 0.04) {
                const smL = soilMudAt(ix - 1, iz), smR = soilMudAt(ix + 1, iz);
                const smT = soilMudAt(ix, iz - 1), smB = soilMudAt(ix, iz + 1);
                const maxBank = Math.max(Math.abs(smR - smC), Math.abs(smL - smC), Math.abs(smT - smC), Math.abs(smB - smC)) * invDx;
                const steepExcess = Math.max(0, maxBank - 0.65);
                const sAniso = Math.abs(Math.abs(smR - smL) - Math.abs(smB - smT)) * invDx * 0.5;
                const sLap = Math.abs(smL + smR + smT + smB - 4 * smC) * invDx;
                sumCanyon += sAniso * 0.45 + steepExcess * 5.8 + sLap * 0.25;
              }
              const slopeLocal = Math.max(gx, gz) / Math.max(dx * 2, 0.05);
              if (slopeLocal < 0.28 && init.geo[o + 3] < 0.14 && init.dyn[o] < 0.01 && (init.geo[o + 1] + init.geo[o + 2]) > 0.12 && h < SEA_LEVEL + 1.55) {
                sumFlat += 1;
              }
            }
          }
        }
        const inv = 1 / 16;
        const k = (sz * SAMPLE_N + sx) * 8;
        sampleCpu[k + 0] = sumH * inv;
        sampleCpu[k + 1] = sumW * inv;
        sampleCpu[k + 2] = sumL * inv;
        sampleCpu[k + 3] = sumM * inv;
        sampleCpu[k + 4] = sumV * inv;
        sampleCpu[k + 5] = sumB * inv;
        sampleCpu[k + 6] = sumCanyon / Math.max(1, landCount);
        sampleCpu[k + 7] = sumFlat * inv;
      }
    }
    computeMetricsFromSamples();
  }

  function reset() {
    if (destroyed || lost) return;
    const init = generateInitialIsland(N);
    const zeros = new Float32Array(cells * 4);
    try {
      device.queue.writeBuffer(geoA, 0, init.geo);
      device.queue.writeBuffer(geoB, 0, init.geo);
      device.queue.writeBuffer(dynA, 0, init.dyn);
      device.queue.writeBuffer(dynB, 0, init.dyn);
      device.queue.writeBuffer(fluxA, 0, zeros);
      device.queue.writeBuffer(fluxB, 0, zeros);
      device.queue.writeBuffer(auxBuf, 0, init.aux);
    } catch (err) {
      handleFatal(err);
      return;
    }
    ping = 0;
    readbackSeq++; // Discard any outstanding samples from the previous slope.
    stepCounter = 0;
    seedCpuSamplesFromInitial(init);
  }

  function computeMetricsFromSamples() {
    let landTiles = 0, canyonSum = 0, mudTiles = 0, flatTiles = 0, basaltTiles = 0;
    for (let i = 0; i < SAMPLE_N * SAMPLE_N; i++) {
      const k = i * 8;
      const h = sampleCpu[k + 0];
      const mud = sampleCpu[k + 3];
      const basalt = sampleCpu[k + 5];
      const canyon = sampleCpu[k + 6];
      const flat = sampleCpu[k + 7];
      if (h > SEA_LEVEL + 0.02) {
        landTiles++;
        canyonSum += canyon;
        if (mud > 0.028) mudTiles++;
        flatTiles += flat;
        basaltTiles += basalt;
      }
    }
    const denom = Math.max(1, landTiles);
    const meanC = canyonSum / denom;
    metrics.canyonScore = Math.min(99, Math.max(10, Math.round(11 + meanC * 46)));
    metrics.mudPct = Math.min(100, Math.round((mudTiles / denom) * 100));
    metrics.flatDeltaPct = Math.min(100, Math.round((flatTiles / denom) * 100));
    metrics.lavaRockPct = Math.min(100, Math.round((basaltTiles / denom) * 100));
  }

  function step(substeps, dt, opts) {
    if (destroyed || lost) return;
    const dx = WORLD_SIZE / (N - 1);
    simUniData[0] = N;
    simUniData[1] = dx;
    simUniData[2] = dt;
    simUniData[3] = SEA_LEVEL;

    simUniData[4] = opts.mudOn ? 1 : 0;
    simUniData[5] = opts.rainRate || 0;
    simUniData[6] = opts.eruptRate || 0;
    simUniData[7] = opts.time || 0;

    simUniData[8] = opts.brushX || 0;
    simUniData[9] = opts.brushZ || 0;
    simUniData[10] = opts.brushRadius || 1.25;
    simUniData[11] = opts.brushStrength || 0;

    simUniData[12] = opts.brushKind || 0;
    simUniData[13] = SPRING_POS[0];
    simUniData[14] = SPRING_POS[1];
    simUniData[15] = VOLCANO_POS[0];

    simUniData[16] = VOLCANO_POS[1];
    simUniData[17] = opts.springRate ?? 0.55;
    simUniData[18] = WORLD_SIZE;
    simUniData[19] = 0;

    let doReadback = false;
    try {
      device.queue.writeBuffer(simUniBuf, 0, simUniData);

      const enc = device.createCommandEncoder({ label: "islandSimStep" });
      const wg = Math.ceil(N / 8);

      for (let s = 0; s < substeps; s++) {
        const p1 = enc.beginComputePass();
        p1.setPipeline(fluxPipe);
        p1.setBindGroup(0, bgFlux[ping]);
        p1.dispatchWorkgroups(wg, wg);
        p1.end();

        const p2 = enc.beginComputePass();
        p2.setPipeline(geoPipe);
        p2.setBindGroup(0, bgGeo[ping]);
        p2.dispatchWorkgroups(wg, wg);
        p2.end();

        ping = 1 - ping;
      }

      stepCounter++;
      doReadback = !readbackBusy && (stepCounter % 4 === 0);
      if (doReadback) {
        const p3 = enc.beginComputePass();
        p3.setPipeline(dsPipe);
        p3.setBindGroup(0, bgDownsample[ping]);
        p3.dispatchWorkgroups(4, 4);
        p3.end();
        enc.copyBufferToBuffer(sampleGpuBuf, 0, sampleReadBuf, 0, sampleBytes);
      }

      device.queue.submit([enc.finish()]);
    } catch (err) {
      handleFatal(err);
      return;
    }

    if (doReadback && !destroyed && !lost) {
      readbackBusy = true;
      const mySeq = ++readbackSeq;
      try {
        sampleReadBuf.mapAsync(GPUMapMode.READ).then(() => {
          if (destroyed || lost || mySeq !== readbackSeq) {
            try { sampleReadBuf.unmap(); } catch {}
            readbackBusy = false;
            return;
          }
          try {
            const view = new Float32Array(sampleReadBuf.getMappedRange());
            sampleCpu.set(view);
            sampleReadBuf.unmap();
          } catch (err) {
            try { sampleReadBuf.unmap(); } catch {}
            handleFatal(err);
            return;
          }
          readbackBusy = false;
          if (!lost && mySeq === readbackSeq) computeMetricsFromSamples();
        }).catch((err) => {
          readbackBusy = false;
          if (!destroyed && !lost && err && /lost|destroyed|invalid/i.test(String(err.message || err))) {
            handleFatal(err);
          }
        });
      } catch (err) {
        handleFatal(err);
      }
    }
  }

  // Bilinear sample from the 32x32 readback grid for settlers & cursor ray-marching
  function sampleAtWorld(wx, wz) {
    const u = Math.max(0, Math.min(SAMPLE_N - 1.001, (wx / WORLD_SIZE + 0.5) * (SAMPLE_N - 1)));
    const v = Math.max(0, Math.min(SAMPLE_N - 1.001, (wz / WORLD_SIZE + 0.5) * (SAMPLE_N - 1)));
    const x0 = Math.floor(u), z0 = Math.floor(v);
    const x1 = Math.min(SAMPLE_N - 1, x0 + 1), z1 = Math.min(SAMPLE_N - 1, z0 + 1);
    const fx = u - x0, fz = v - z0;
    const i00 = (z0 * SAMPLE_N + x0) * 8;
    const i10 = (z0 * SAMPLE_N + x1) * 8;
    const i01 = (z1 * SAMPLE_N + x0) * 8;
    const i11 = (z1 * SAMPLE_N + x1) * 8;
    const bi = (off) => {
      const a = sampleCpu[i00 + off] * (1 - fx) + sampleCpu[i10 + off] * fx;
      const b = sampleCpu[i01 + off] * (1 - fx) + sampleCpu[i11 + off] * fx;
      return a * (1 - fz) + b * fz;
    };
    const solidH = bi(0);
    const water = bi(1);
    const lava = bi(2);
    const mud = bi(3);
    const veg = bi(4);
    // Estimate local slope from adjacent 32x32 cells
    const hL = sampleCpu[(z0 * SAMPLE_N + Math.max(0, x0 - 1)) * 8];
    const hR = sampleCpu[(z0 * SAMPLE_N + Math.min(SAMPLE_N - 1, x0 + 1)) * 8];
    const hT = sampleCpu[(Math.max(0, z0 - 1) * SAMPLE_N + x0) * 8];
    const hB = sampleCpu[(Math.min(SAMPLE_N - 1, z0 + 1) * SAMPLE_N + x0) * 8];
    const cellW = WORLD_SIZE / (SAMPLE_N - 1);
    const slope = Math.hypot(hR - hL, hB - hT) / (2 * cellW);
    return { solidH, surfaceH: solidH + water + lava, water, lava, mud, veg, slope };
  }

  function setVisible(v) {
    canvas.style.display = v ? "block" : "none";
  }

  function drawFrame(w, h, cam, s) {
    if (destroyed || lost) return { viewProj: new Float32Array(16), basis: null };
    try {
      ensureTargets(w, h);
      const aspect = w / Math.max(1, h);
      const basis = cameraBasisFromOrbit(cam.yaw, cam.pitch, cam.dist, cam.targetX, cam.targetY, cam.targetZ);
      const proj = makePerspectiveWgpu((cam.fovDeg * Math.PI) / 180, aspect, 0.2, 140.0);
      const viewProj = mulMat4(proj, makeLookAt(basis.pos, basis.target, [0, 1, 0]));
      const light = [0.80, 0.54, -0.26];
      const ll = Math.hypot(...light);

      frameUniData.set(viewProj, 0);
      frameUniData[16] = basis.pos[0]; frameUniData[17] = basis.pos[1]; frameUniData[18] = basis.pos[2]; frameUniData[19] = s.time || 0;
      frameUniData[20] = light[0] / ll; frameUniData[21] = light[1] / ll; frameUniData[22] = light[2] / ll; frameUniData[23] = SEA_LEVEL;
      frameUniData[24] = s.xray ? 1 : 0;
      frameUniData[25] = s.sliceMode ? 1 : 0;
      frameUniData[26] = s.sliceZ ?? 0;
      frameUniData[27] = s.mudOn ? 1 : 0;
      frameUniData[28] = N;
      frameUniData[29] = WORLD_SIZE;
      frameUniData[30] = s.cursorX ?? 0;
      frameUniData[31] = s.cursorZ ?? 0;
      frameUniData[32] = s.brushRadius ?? 1.25;
      frameUniData[33] = s.brushKind ?? 0;
      frameUniData[34] = s.cursorActive ? 1 : 0;
      frameUniData[35] = s.cursorShift ? 1 : 0;
      frameUniData[36] = basis.right[0]; frameUniData[37] = basis.right[1]; frameUniData[38] = basis.right[2]; frameUniData[39] = w;
      frameUniData[40] = basis.up[0]; frameUniData[41] = basis.up[1]; frameUniData[42] = basis.up[2]; frameUniData[43] = h;
      frameUniData[44] = s.guideX ?? 0;
      frameUniData[45] = s.guideZ ?? 0;
      frameUniData[46] = s.guideRadius ?? 1.5;
      frameUniData[47] = s.guideKind ?? 0;
      device.queue.writeBuffer(frameUniBuf, 0, frameUniData);

      let propCount = 0;
      if (s.propData && s.propCount > 0) {
        propCount = Math.min(MAX_PROPS, s.propCount);
        device.queue.writeBuffer(propInstBuf, 0, s.propData.subarray(0, propCount * 12));
      }

      const enc = device.createCommandEncoder({ label: "islandRender" });
      const pass = enc.beginRenderPass({
        colorAttachments: [{
          view: msaaTex.createView(),
          resolveTarget: ctx.getCurrentTexture().createView(),
          loadOp: "clear",
          storeOp: "discard",
          clearValue: { r: 0.08, g: 0.34, b: 0.58, a: 1 },
        }],
        depthStencilAttachment: {
          view: depthTex.createView(),
          depthLoadOp: "clear",
          depthStoreOp: "discard",
          depthClearValue: 1.0,
        },
      });

      // 1. Sky backdrop
      pass.setPipeline(skyPipe);
      pass.setBindGroup(0, bgSky);
      pass.draw(4);

      // 2. 256x256 Zero-Copy GPU Terrain Mesh
      pass.setPipeline(terrainPipe);
      pass.setBindGroup(0, bgTerrain[ping]);
      pass.setIndexBuffer(terrainIdxBuf, "uint32");
      pass.drawIndexed(numIndices);

      // 3. Live Geological Cross-Section Stratigraphy Wall [C]
      if (s.sliceMode) {
        pass.setPipeline(slicePipe);
        pass.setBindGroup(0, bgSlice[ping]);
        pass.draw((N - 1) * 5 * 6);
      }

      // 4. Instanced 3D Settlements, Settlers & Steam Puffs
      if (propCount > 0) {
        pass.setPipeline(propPipe);
        pass.setBindGroup(0, bgProps);
        pass.setVertexBuffer(0, cubeVertBuf);
        pass.setVertexBuffer(1, propInstBuf);
        pass.draw(cubeVerts.length / 6, propCount);
      }

      // 5. Terrain-Hugging Glowing Brush Ring + Pulsing Quest Guide Rings
      if (s.cursorActive || (s.guideKind ?? 0) > 0) {
        pass.setPipeline(ringPipe);
        pass.setBindGroup(0, bgRing[ping]);
        pass.draw(64 * 6, 3);
      }

      pass.end();
      device.queue.submit([enc.finish()]);
      return { viewProj, basis };
    } catch (err) {
      handleFatal(err);
      return { viewProj: new Float32Array(16), basis: null };
    }
  }

  reset();

  return {
    N,
    cells,
    metrics,
    get isLost() { return lost; },
    markLost() { lost = true; readbackBusy = false; },
    sampleAtWorld,
    reset,
    step,
    setVisible,
    drawFrame,
    destroy() {
      destroyed = true;
      lost = true;
      readbackBusy = false;
      const safeDestroy = (r) => { try { r?.destroy?.(); } catch {} };
      safeDestroy(msaaTex);
      safeDestroy(depthTex);
      safeDestroy(geoA); safeDestroy(geoB);
      safeDestroy(dynA); safeDestroy(dynB);
      safeDestroy(fluxA); safeDestroy(fluxB);
      safeDestroy(auxBuf);
      safeDestroy(sampleGpuBuf); safeDestroy(sampleReadBuf);
      safeDestroy(simUniBuf); safeDestroy(frameUniBuf);
      safeDestroy(terrainIdxBuf); safeDestroy(cubeVertBuf); safeDestroy(propInstBuf);
      try { canvas.remove(); } catch {}
    },
  };
}

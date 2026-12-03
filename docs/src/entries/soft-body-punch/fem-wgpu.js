// WebGPU high-resolution volumetric FEM solver for "Soft-Body Punch" (#47).
// Solves a ~6 mm tetrahedral head (~31.6k nodes, ~150k live tets) live on the GPU using:
//  - 8-color regular-grid Vertex Block Descent (VBD) with exact Stable Neo-Hookean 3x3 Hessians
//    and strain-rate viscosity (zero atomics in soft-tissue solve, displacement formulation u = x - X0
//    for full f32 precision).
//  - True rigid-body skull and mandible coupled via implicit-Euler force/torque/stiffness impulses,
//    plus TMJ cartilage & compression-only tooth-occlusion joint springs.
//  - Momentum-conserving shape matching for cervical vertebrae C1..C7.
//  - Zero-copy GPU barycentric embedding + normal recomputation for high-res skin (41k tris) and brain (16.7k tris).
//  - Exact GPU Marching-Tetrahedra live anatomical cross-section slicing across all 168k tets.
//  - Inertial GPU sweat & saliva droplets detaching from cheek/lip vertices at peak impact g-force.

export const MAT = { SKIN: 1, FAT: 2, MUSCLE: 3, BONE: 4, BRAIN: 5, CSF: 6, EYE: 7, DISC: 8, OCCL: 9, TOOTH: 10 };

// Layered material moduli tuned for 6 mm VBD:
// Keeps true skin/fat/muscle/brain/CSF layer contrast while avoiding linear-tet volumetric locking.
// [mu (Pa), K (Pa), density (kg/m^3), viscosity (Pa*s)]
const MAT_PROPS = [
  [0, 0, 0, 0],
  [1.0e5, 1.4e6, 1100, 2.2],     // 1 SKIN (distinct outer dermal layer at 6 mm)
  [2.0e4, 4.5e5, 920, 1.6],      // 2 FAT (soft jowls & cheek cushion)
  [2.8e4, 7.5e5, 1060, 2.2],     // 3 MUSCLE
  [5.8e8, 1.25e9, 1900, 200.0],  // 4 BONE (rigid bodies in solver)
  [4.0e3, 3.2e5, 1040, 2.2],     // 5 BRAIN (soft in shear, 80x stiffer in compression)
  [2.5e3, 4.5e5, 1000, 0.8],     // 6 CSF (fluid shear cushion around brain)
  [6.0e3, 4.5e5, 1010, 1.2],     // 7 EYE
  [1.8e5, 1.8e6, 1100, 6.0],     // 8 DISC / TMJ cartilage (stable under 1-iter VBD + C1..C7 shape matching!)
  [0.0, 2.5e6, 1900, 6.0],       // 9 OCCL (compression-only bite layer; rigid bite handled by solveJoints)
  [5.8e8, 1.25e9, 2100, 200.0],  // 10 TOOTH
];

const PAINT_RGBA = [
  [0.94, 0.77, 0.62, 1.0],  // 0 skin
  [0.50, 0.33, 0.19, 0.0],  // 1 hair
  [0.78, 0.60, 0.50, 0.4],  // 2 eye socket
  [0.66, 0.33, 0.33, 0.35], // 3 lips
  [0.36, 0.23, 0.13, 0.0],  // 4 brow
];

const MAX_SLICE_VERTS = 196608; // up to 65,536 cut triangles
const NUM_PARTICLES = 4096;

// Fixed-point scales for deterministic atomic accumulation on GPU (sized for zero i32 overflow!).
const F_SCALE = 16.0;    // forces (N) -> 1/16 N precision, ±134 MN range
const T_SCALE = 256.0;   // torques (N*m) -> 0.004 N*m precision, ±8.3 MN*m range
const K_SCALE = 0.001;   // stiffness (N/m) -> 1 kN/m units, up to 2.1e12 N/m range
const KR_SCALE = 0.25;   // rot stiffness (N*m/rad) -> 4 N*m/rad units, up to 8.5e9 N*m/rad range
const NORM_SCALE = 32768.0;

async function fetchGzipBinary(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  const raw = await res.arrayBuffer();
  const u8 = new Uint8Array(raw);
  // Some dev servers or CDNs may auto-decompress .gz; check gzip magic 1f 8b.
  if (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("DecompressionStream unavailable");
    }
    const ds = new DecompressionStream("gzip");
    const stream = new Response(raw).body.pipeThrough(ds);
    return await new Response(stream).arrayBuffer();
  }
  return raw;
}

function parseBinaryAsset(buf) {
  const dv = new DataView(buf);
  const magic = dv.getUint32(0, true);
  if (magic !== 0x53425031) throw new Error(`Bad fem-hi magic: 0x${magic.toString(16)}`);
  const h = new Uint32Array(buf, 0, 16);
  const N = h[2], T_all = h[3], T_live = h[4];
  const nSkinV = h[5], nSkinT = h[6];
  const nBoneV = h[7], nBoneT = h[8];
  const nBrainV = h[9], nBrainT = h[10];
  const femH = h[11] / 1e6;

  let off = 64;
  const take = (Ctor, count) => {
    const bytes = count * Ctor.BYTES_PER_ELEMENT;
    const view = new Ctor(buf, off, count);
    off += (bytes + 3) & ~3;
    return view;
  };

  const posI16 = take(Int16Array, N * 3);
  const mass = take(Float32Array, N);
  const nodeBone = take(Uint8Array, N);
  const nodeFixed = take(Uint8Array, N);
  const nodeColor = take(Uint8Array, N);
  const nodeSurface = take(Uint8Array, N);
  const tetsU16 = take(Uint16Array, T_all * 4);
  const tetMat = take(Uint8Array, T_all);
  const tetTone = take(Uint8Array, T_all);

  const skinPosI16 = take(Int16Array, nSkinV * 3);
  const skinIdx = take(Uint16Array, nSkinT * 3);
  const skinPaint = take(Uint8Array, nSkinV);
  const skinTet = take(Uint32Array, nSkinV);
  const skinBaryI16 = take(Int16Array, nSkinV * 3);

  const bonePosI16 = take(Int16Array, nBoneV * 3);
  const boneIdx = take(Uint16Array, nBoneT * 3);
  const bonePart = take(Uint8Array, nBoneV);
  const boneTooth = take(Uint8Array, nBoneV);
  const boneNode = take(Uint16Array, nBoneV);

  const brainPosI16 = take(Int16Array, nBrainV * 3);
  const brainIdx = take(Uint16Array, nBrainT * 3);
  const brainTet = take(Uint32Array, nBrainV);
  const brainBaryI16 = take(Int16Array, nBrainV * 3);

  const toMetres = (arr) => {
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) out[i] = arr[i] / 100000;
    return out;
  };
  const toBary = (arr) => {
    const out = new Float32Array(arr.length);
    for (let i = 0; i < arr.length; i++) out[i] = arr[i] / 10000;
    return out;
  };

  return {
    N, T_all, T_live, femH,
    X0: toMetres(posI16),
    mass, nodeBone, nodeFixed, nodeColor, nodeSurface,
    tets: tetsU16, tetMat, tetTone,
    nSkinV, nSkinT, skinPos: toMetres(skinPosI16), skinIdx, skinPaint, skinTet, skinBary: toBary(skinBaryI16),
    nBoneV, nBoneT, bonePos: toMetres(bonePosI16), boneIdx, bonePart, boneTooth, boneNode,
    nBrainV, nBrainT, brainPos: toMetres(brainPosI16), brainIdx, brainTet, brainBary: toBary(brainBaryI16),
  };
}

function computeStaticNormals(pos, idx) {
  const out = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2];
    const e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    out[a] += nx; out[a + 1] += ny; out[a + 2] += nz;
    out[b] += nx; out[b + 1] += ny; out[b + 2] += nz;
    out[c] += nx; out[c + 1] += ny; out[c + 2] += nz;
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
    out[i] /= l; out[i + 1] /= l; out[i + 2] /= l;
  }
  return out;
}

// ============================================================================
// WGSL COMPUTE SHADERS
// ============================================================================

const COMMON_STRUCTS_WGSL = /* wgsl */ `
struct SimParams {
  dt: f32,
  invDt: f32,
  invDt2: f32,
  dragKeep: f32,

  neckTone: f32,
  limp: f32,
  discLimp: f32,
  headDamp: f32,

  kContact: f32,
  viscScale: f32,
  swellRate: f32,
  peakDecay: f32,

  N: u32,
  T_live: u32,
  T_all: u32,
  nJoints: u32,

  colorOffset: u32,
  colorCount: u32,
  adjItemsBase: u32,
  colorListBase: u32,

  heavyListBase: u32,
  heavyCount: u32,
  vertListBase: u32,
  nSkinV: u32,

  nSkinT: u32,
  nBrainV: u32,
  nBrainT: u32,
  nBoneV: u32,

  sliceNormal: vec4<f32>, // xyz = unit normal, w = offset (model m)
  sliceFlags: vec4<f32>,  // x = active (0/1), y = peakMode (0/1), z = time (s), w = frameDt (s)
  resetFlags: vec4<u32>,  // x = particleReset, y = clearPeak, z = nSurfaceEmit, w = pad
};

struct NodeStatic {
  x0: vec3<f32>,
  invMass: f32,
  mass: f32,
  boneId: u32,
  flags: u32,   // bit0=fixed, bit1=surface, bit2=brainPure
  pad: u32,
};

struct TetData {
  n: vec4<u32>,      // a, b, c, d
  d0: vec4<f32>,     // Dinv row 0 (d0,d1,d2), w = vol
  d1: vec4<f32>,     // Dinv row 1 (d3,d4,d5), w = mu0
  d2: vec4<f32>,     // Dinv row 2 (d6,d7,d8), w = K0
  props: vec4<f32>,  // x = visc, y = mat (f32), z = tone (f32), w = restVolScale
};

struct BoneStatic {
  c0: vec4<f32>,      // xyz = rest COM, w = mass M
  iinv0: vec4<f32>,   // row 0 of I^-1 in rest axes, w = Madj
  iinv1: vec4<f32>,   // row 1
  iinv2: vec4<f32>,   // row 2
  range: vec4<u32>,   // x = start in boneNodeIds, y = count, z = heavy (0/1), w = boneId (1..9)
};

struct BoneDyn {
  c: vec4<f32>,       // xyz = COM, w = boneAngle
  cPrev: vec4<f32>,   // xyz = prev COM, w = load
  vel: vec4<f32>,     // xyz = vel, w = pad
  acc: vec4<f32>,     // xyz = acc (low-passed), w = pad
  quat: vec4<f32>,    // xyzw
  qPrev: vec4<f32>,   // xyzw
  r0: vec4<f32>,      // R row 0
  r1: vec4<f32>,      // R row 1
  r2: vec4<f32>,      // R row 2
  om: vec4<f32>,      // xyz = angular vel, w = pad
  alpha: vec4<f32>,   // xyz = angular acc, w = pad
};

struct GloveDyn {
  p: vec4<f32>,       // xyz = center, w = radius
  pp: vec4<f32>,      // xyz = prev center, w = invMass
  v: vec4<f32>,       // xyz = vel, w = active (0/1)
  f: vec4<f32>,       // xyz = contact force (N), w = filtered |f|
  dir: vec4<f32>,     // xyz = punch dir, w = peakPen
};

struct BodyState {
  bones: array<BoneDyn, 9>,
  gloves: array<GloveDyn, 2>,
  brainShift: vec4<f32>,  // xyz = brain shift in skull axes, w = brainShiftMag
  jawShift: vec4<f32>,    // xyz = jaw shift in skull axes, w = jawShiftMag
  scalars: vec4<f32>,     // x = ke, y = minJ, z = invertedCount, w = skullG
};

struct JointSpring {
  i: u32,       // skull node id
  j: u32,       // mandible node id
  mat: u32,     // 8=disc, 9=occl, else soft
  pad: u32,
  L: f32,       // rest length
  aBase: f32,   // compliance base
  force: f32,
  pad2: f32,
};

fn quatToMat3(q: vec4<f32>) -> mat3x3<f32> {
  let x = q.x; let y = q.y; let z = q.z; let w = q.w;
  // Columns of mat3x3 in WGSL: col0, col1, col2
  let r00 = 1.0 - 2.0 * (y * y + z * z);
  let r01 = 2.0 * (x * y - z * w);
  let r02 = 2.0 * (x * z + y * w);
  let r10 = 2.0 * (x * y + z * w);
  let r11 = 1.0 - 2.0 * (x * x + z * z);
  let r12 = 2.0 * (y * z - x * w);
  let r20 = 2.0 * (x * z - y * w);
  let r21 = 2.0 * (y * z + x * w);
  let r22 = 1.0 - 2.0 * (x * x + y * y);
  return mat3x3<f32>(
    vec3<f32>(r00, r10, r20),
    vec3<f32>(r01, r11, r21),
    vec3<f32>(r02, r12, r22)
  );
}

fn qMul(a: vec4<f32>, b: vec4<f32>) -> vec4<f32> {
  return vec4<f32>(
    a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    a.w * b.y + a.y * b.w + a.z * b.x - a.x * b.z,
    a.w * b.z + a.z * b.w + a.x * b.y - a.y * b.x,
    a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z
  );
}

fn qConj(q: vec4<f32>) -> vec4<f32> {
  return vec4<f32>(-q.x, -q.y, -q.z, q.w);
}

fn rotateQuatBy(q: vec4<f32>, t: vec3<f32>) -> vec4<f32> {
  let dq = vec4<f32>(
    0.5 * (t.x * q.w + t.y * q.z - t.z * q.y),
    0.5 * (t.y * q.w + t.z * q.x - t.x * q.z),
    0.5 * (t.z * q.w + t.x * q.y - t.y * q.x),
    0.5 * (-t.x * q.x - t.y * q.y - t.z * q.z)
  );
  let qn = q + dq;
  let l = length(qn);
  return select(vec4<f32>(0.0, 0.0, 0.0, 1.0), qn / l, l > 1e-6);
}

fn boneRotMat(b: BoneDyn) -> mat3x3<f32> {
  return mat3x3<f32>(
    vec3<f32>(b.r0.x, b.r1.x, b.r2.x),
    vec3<f32>(b.r0.y, b.r1.y, b.r2.y),
    vec3<f32>(b.r0.z, b.r1.z, b.r2.z)
  );
}

fn solveSym3x3(h00: f32, h01: f32, h02: f32, h11: f32, h12: f32, h22: f32, rhs: vec3<f32>) -> vec3<f32> {
  // Cofactors of symmetric 3x3 matrix H
  let c00 = h11 * h22 - h12 * h12;
  let c01 = h02 * h12 - h01 * h22;
  let c02 = h01 * h12 - h02 * h11;
  let c11 = h00 * h22 - h02 * h02;
  let c12 = h01 * h02 - h00 * h12;
  let c22 = h00 * h11 - h01 * h01;
  let det = h00 * c00 + h01 * c01 + h02 * c02;
  if (abs(det) < 1e-18) {
    return rhs / max(vec3<f32>(h00, h11, h22), vec3<f32>(1e-6));
  }
  let idet = 1.0 / det;
  return vec3<f32>(
    (c00 * rhs.x + c01 * rhs.y + c02 * rhs.z) * idet,
    (c01 * rhs.x + c11 * rhs.y + c12 * rhs.z) * idet,
    (c02 * rhs.x + c12 * rhs.y + c22 * rhs.z) * idet
  );
}

fn evalTetMats(td: TetData, P: SimParams, swell: f32) -> vec4<f32> {
  // Returns (mu, lam, gamma, visc)
  let matId = u32(td.props.y + 0.5);
  let tone = td.props.z;
  var mu = td.d1.w;
  var K = td.d2.w;
  var visc = td.props.x;
  if (matId == 3u && tone > 0.5) {
    mu = mu * P.neckTone * P.limp;
    K = K * (1.0 + 1.5 * P.limp);
    visc = visc * (1.0 + 3.0 * P.limp);
  } else if (matId == 8u) {
    mu = mu * P.discLimp;
  }
  let lam = max(1e3, K - (2.0 * mu) / 3.0);
  let gam = select(1.0, 1.0 + mu / lam, mu > 0.0);
  return vec4<f32>(mu, lam, gam, visc);
}
`;

// 1. Predict free nodes + clear impulse accumulators (5 storage buffers)
const PREDICT_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read_write> uBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read_write> uPrevBuf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> vBuf: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read_write> accum: array<atomic<i32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i < 64u) {
    atomicStore(&accum[i], 0);
  }
  if (i >= P.N) { return; }
  let ns = nodes[i];
  let u = uBuf[i];
  let up = uPrevBuf[i];
  uPrevBuf[i] = vec4<f32>(u.xyz, up.w);
  if (ns.invMass > 0.0) {
    let v = vBuf[i].xyz;
    uBuf[i] = vec4<f32>(u.xyz + v * P.dt, u.w);
  }
}
`;

// 2. Predict heavy rigid bodies (skull, mandible) + active gloves (1 storage buffer)
const PREDICT_BODIES_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read_write> body: BodyState;

@compute @workgroup_size(1)
fn main() {
  let dt = P.dt;
  for (var b = 0u; b < 2u; b++) {
    var bd = body.bones[b];
    bd.cPrev = vec4<f32>(bd.c.xyz, bd.cPrev.w);
    bd.qPrev = bd.quat;
    bd.c = vec4<f32>(bd.c.xyz + bd.vel.xyz * dt, bd.c.w);
    bd.quat = rotateQuatBy(bd.quat, bd.om.xyz * dt);
    let R = quatToMat3(bd.quat);
    bd.r0 = vec4<f32>(R[0].x, R[1].x, R[2].x, 0.0);
    bd.r1 = vec4<f32>(R[0].y, R[1].y, R[2].y, 0.0);
    bd.r2 = vec4<f32>(R[0].z, R[1].z, R[2].z, 0.0);
    body.bones[b] = bd;
  }
  for (var g = 0u; g < 2u; g++) {
    var gl = body.gloves[g];
    if (gl.v.w > 0.5) {
      gl.pp = vec4<f32>(gl.p.xyz, gl.pp.w);
      gl.p = vec4<f32>(gl.p.xyz + gl.v.xyz * dt, gl.p.w);
      body.gloves[g] = gl;
    } else {
      gl.f = vec4<f32>(0.0, 0.0, 0.0, gl.f.w * 0.5);
      body.gloves[g] = gl;
    }
  }
}
`;

// 3. Sync heavy bone nodes (skull & mandible) to their rigid transforms (4 storage buffers)
const SYNC_HEAVY_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read> boneStat: array<BoneStatic, 9>;
@group(0) @binding(3) var<storage, read> body: BodyState;
@group(0) @binding(4) var<storage, read_write> uBuf: array<vec4<f32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.N) { return; }
  let ns = nodes[i];
  if (ns.boneId != 1u && ns.boneId != 2u) { return; }
  if ((ns.flags & 1u) != 0u) { return; }
  let b = ns.boneId - 1u;
  let bs = boneStat[b];
  let bd = body.bones[b];
  let R = boneRotMat(bd);
  let rel = ns.x0 - bs.c0.xyz;
  let xNew = bd.c.xyz + R * rel;
  uBuf[i] = vec4<f32>(xNew - ns.x0, uBuf[i].w);
}
`;

// 3b. Compliant glove contact BEFORE VBD (exact match to fem.js order: pushes overlapping nodes out,
// gathers true reaction force on active gloves, and gathers direct contact impulses on bones!) (6 storage buffers)
const GLOVE_CONTACT_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read_write> uBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> body: BodyState;
@group(0) @binding(4) var<storage, read_write> accum: array<atomic<i32>>;

fn addI32c(idx: u32, val: f32) {
  let iv = i32(clamp(val, -1e9, 1e9));
  if (iv != 0) { atomicAdd(&accum[idx], iv); }
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.N) { return; }
  let ns = nodes[i];
  if ((ns.flags & 1u) != 0u) { return; }

  var u0 = uBuf[i].xyz;
  var xWorld = ns.x0 + u0;
  var moved = false;

  for (var g = 0u; g < 2u; g++) {
    let gl = body.gloves[g];
    if (gl.v.w < 0.5) { continue; }
    let dvec = xWorld - gl.p.xyz;
    let d2 = dot(dvec, dvec);
    let r = gl.p.w;
    if (d2 >= r * r) { continue; }
    let d = max(sqrt(d2), 1e-6);
    let pen = r - d;
    let nrm = dvec / d;
    // Progressive padded boxing glove stiffness (resolution-scaled per node)
    let k = P.kContact * (1.0 + pen / 0.01);
    let wNode = ns.invMass;
    let wGlove = gl.pp.w;
    let dl = pen / (wNode + wGlove + P.invDt2 / k);
    let fMag = dl * P.invDt2;
    let fNode = fMag * nrm;

    if (wNode > 0.0) {
      let push = (wNode * dl) * nrm;
      u0 += push;
      xWorld += push;
      moved = true;
    } else if (ns.boneId == 1u || ns.boneId == 2u) {
      let b = ns.boneId - 1u;
      let boff = b * 8u;
      let rRel = xWorld - body.bones[b].c.xyz;
      let tau = cross(rRel, fNode);
      addI32c(boff + 0u, fNode.x * ${F_SCALE});
      addI32c(boff + 1u, fNode.y * ${F_SCALE});
      addI32c(boff + 2u, fNode.z * ${F_SCALE});
      addI32c(boff + 3u, tau.x * ${T_SCALE});
      addI32c(boff + 4u, tau.y * ${T_SCALE});
      addI32c(boff + 5u, tau.z * ${T_SCALE});
      addI32c(boff + 6u, k * ${K_SCALE});
      addI32c(boff + 7u, (k * dot(rRel, rRel)) * ${KR_SCALE});
    }

    // Equal and opposite reaction impulse on glove!
    let goff = 16u + g * 8u;
    addI32c(goff + 0u, -fNode.x * ${F_SCALE});
    addI32c(goff + 1u, -fNode.y * ${F_SCALE});
    addI32c(goff + 2u, -fNode.z * ${F_SCALE});
    addI32c(goff + 3u, k * ${K_SCALE});
    atomicMax(&accum[goff + 4u], i32(pen * 1e6));
  }

  if (moved) {
    uBuf[i] = vec4<f32>(u0, uBuf[i].w);
  }
}
`;

// 4. 8-color Vertex Block Descent (VBD) pass over free soft-tissue nodes (7 storage buffers!)
const VBD_COLOR_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read_write> uBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> uPrevBuf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read> vBuf: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> tets: array<TetData>;
@group(0) @binding(6) var<storage, read> adj: array<u32>;
@group(0) @binding(7) var<storage, read> body: BodyState;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= P.colorCount) { return; }
  let i = adj[P.colorListBase + P.colorOffset + idx];
  let ns = nodes[i];
  if (ns.invMass <= 0.0) { return; }

  let u0 = uBuf[i].xyz;
  let up0 = uPrevBuf[i].xyz;
  let v0 = vBuf[i];
  let yTarget = up0 + v0.xyz * P.dt;
  let swell = v0.w;

  // Inertia energy: (m / dt^2) * 0.5 * |u - yTarget|^2
  let mIdt2 = ns.mass * P.invDt2;
  var grad = mIdt2 * (u0 - yTarget);
  var h00 = mIdt2;
  var h01 = 0.0;
  var h02 = 0.0;
  var h11 = mIdt2;
  var h12 = 0.0;
  var h22 = mIdt2;

  let start = adj[i];
  let end = adj[i + 1u];
  let base = P.adjItemsBase;
  let invDt = P.invDt;

  for (var ptr = start; ptr < end; ptr++) {
    let packed = adj[base + ptr];
    let tk = packed >> 2u;
    let lc = packed & 3u;
    let td = tets[tk];
    let matId = u32(td.props.y + 0.5);
    if (matId == 4u) { continue; }

    let na = td.n.x; let nb = td.n.y; let nc = td.n.z; let nd = td.n.w;
    let ua = uBuf[na].xyz; let ub = uBuf[nb].xyz; let uc = uBuf[nc].xyz; let ud = uBuf[nd].xyz;
    let du1 = ub - ua; let du2 = uc - ua; let du3 = ud - ua;

    // F = I + [du1 du2 du3] * Dinv  (displacement formulation -> full f32 precision!)
    let r0 = td.d0.xyz; let r1 = td.d1.xyz; let r2 = td.d2.xyz;
    let f00 = 1.0 + du1.x * r0.x + du2.x * r1.x + du3.x * r2.x;
    let f01 =       du1.x * r0.y + du2.x * r1.y + du3.x * r2.y;
    let f02 =       du1.x * r0.z + du2.x * r1.z + du3.x * r2.z;
    let f10 =       du1.y * r0.x + du2.y * r1.x + du3.y * r2.x;
    let f11 = 1.0 + du1.y * r0.y + du2.y * r1.y + du3.y * r2.y;
    let f12 =       du1.y * r0.z + du2.y * r1.z + du3.y * r2.z;
    let f20 =       du1.z * r0.x + du2.z * r1.x + du3.z * r2.x;
    let f21 =       du1.z * r0.y + du2.z * r1.y + du3.z * r2.y;
    let f22 = 1.0 + du1.z * r0.z + du2.z * r1.z + du3.z * r2.z;

    var gc: vec3<f32>;
    if (lc == 0u) { gc = -(r0 + r1 + r2); }
    else if (lc == 1u) { gc = r0; }
    else if (lc == 2u) { gc = r1; }
    else { gc = r2; }

    let mp = evalTetMats(td, P, swell);
    let mu = mp.x; let lam = mp.y; let gam = mp.z; let visc = mp.w * P.viscScale;
    let vol = td.d0.w;

    // Cofactor matrix of F
    let c00 = f11 * f22 - f12 * f21; let c01 = f12 * f20 - f10 * f22; let c02 = f10 * f21 - f11 * f20;
    let c10 = f02 * f21 - f01 * f22; let c11 = f00 * f22 - f02 * f20; let c12 = f01 * f20 - f00 * f21;
    let c20 = f01 * f12 - f02 * f11; let c21 = f02 * f10 - f00 * f12; let c22 = f00 * f11 - f01 * f10;
    let J = f00 * c00 + f01 * c01 + f02 * c02;

    if (matId == 9u && J >= gam) { continue; } // tooth occlusion resists closing only

    let gc2 = dot(gc, gc);
    // q = cof(F) * gc = dJ / dx_c
    let q = vec3<f32>(
      c00 * gc.x + c01 * gc.y + c02 * gc.z,
      c10 * gc.x + c11 * gc.y + c12 * gc.z,
      c20 * gc.x + c21 * gc.y + c22 * gc.z
    );
    // F * gc
    let Fg = vec3<f32>(
      f00 * gc.x + f01 * gc.y + f02 * gc.z,
      f10 * gc.x + f11 * gc.y + f12 * gc.z,
      f20 * gc.x + f21 * gc.y + f22 * gc.z
    );

    let ph = lam * (J - gam);
    grad += vol * (mu * Fg + ph * q);

    let diagMu = vol * mu * gc2;
    let vl = vol * lam;
    h00 += diagMu + vl * q.x * q.x;
    h01 += vl * q.x * q.y;
    h02 += vl * q.x * q.z;
    h11 += diagMu + vl * q.y * q.y;
    h12 += vl * q.y * q.z;
    h22 += diagMu + vl * q.z * q.z;

    // Momentum-conserving strain-rate viscosity: P_visc = (visc / dt) * (F - F_prev)
    if (visc > 0.0) {
      let upa = uPrevBuf[na].xyz; let upb = uPrevBuf[nb].xyz; let upc = uPrevBuf[nc].xyz; let upd = uPrevBuf[nd].xyz;
      let de1 = (ub - upb) - (ua - upa);
      let de2 = (uc - upc) - (ua - upa);
      let de3 = (ud - upd) - (ua - upa);
      let df00 = de1.x * r0.x + de2.x * r1.x + de3.x * r2.x;
      let df01 = de1.x * r0.y + de2.x * r1.y + de3.x * r2.y;
      let df02 = de1.x * r0.z + de2.x * r1.z + de3.x * r2.z;
      let df10 = de1.y * r0.x + de2.y * r1.x + de3.y * r2.x;
      let df11 = de1.y * r0.y + de2.y * r1.y + de3.y * r2.y;
      let df12 = de1.y * r0.z + de2.y * r1.z + de3.y * r2.z;
      let df20 = de1.z * r0.x + de2.z * r1.x + de3.z * r2.x;
      let df21 = de1.z * r0.y + de2.z * r1.y + de3.z * r2.y;
      let df22 = de1.z * r0.z + de2.z * r1.z + de3.z * r2.z;
      let dFg = vec3<f32>(
        df00 * gc.x + df01 * gc.y + df02 * gc.z,
        df10 * gc.x + df11 * gc.y + df12 * gc.z,
        df20 * gc.x + df21 * gc.y + df22 * gc.z
      );
      let vCoeff = vol * visc * invDt;
      grad += vCoeff * dFg;
      let dv = vCoeff * gc2;
      h00 += dv; h11 += dv; h22 += dv;
    }
  }

  // Progressive padded glove contact on this node
  let xWorld = ns.x0 + u0;
  for (var g = 0u; g < 2u; g++) {
    let gl = body.gloves[g];
    if (gl.v.w < 0.5) { continue; }
    let dvec = xWorld - gl.p.xyz;
    let d2 = dot(dvec, dvec);
    let r = gl.p.w;
    if (d2 < r * r) {
      let d = max(sqrt(d2), 1e-6);
      let pen = r - d;
      let nrm = dvec / d;
      let k = P.kContact * (1.0 + pen / 0.01);
      grad -= (k * pen) * nrm;
      h00 += k * nrm.x * nrm.x;
      h01 += k * nrm.x * nrm.y;
      h02 += k * nrm.x * nrm.z;
      h11 += k * nrm.y * nrm.y;
      h12 += k * nrm.y * nrm.z;
      h22 += k * nrm.z * nrm.z;
    }
  }

  let du = solveSym3x3(h00, h01, h02, h11, h12, h22, -grad);
  // Clamp extreme single-iteration step for stability (do NOT clamp total |u| below crown swing arc ~0.25 m!)
  let maxStep = 0.004;
  let duLen = length(du);
  var uNext = u0 + select(du, du * (maxStep / duLen), duLen > maxStep);
  let uLen = length(uNext);
  if (uLen > 0.35) { uNext = uNext * (0.35 / uLen); }
  uBuf[i] = vec4<f32>(uNext, uBuf[i].w);
}
`;

// 5. Collect elastic + viscous impulses from soft tissue onto Skull (bone 1) & Mandible (bone 2) (7 storage buffers!)
const COLLECT_IMPULSES_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read> uBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> uPrevBuf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read> tets: array<TetData>;
@group(0) @binding(5) var<storage, read> adj: array<u32>;
@group(0) @binding(6) var<storage, read> body: BodyState;
@group(0) @binding(7) var<storage, read_write> accum: array<atomic<i32>>;

// accum layout (64 x i32):
// Bone 0 (skull):    [0..2]=force*F_SCALE, [3..5]=torque*T_SCALE, [6]=kTrans*K_SCALE, [7]=kRot*KR_SCALE
// Bone 1 (mandible): [8..10]=force,        [11..13]=torque,       [14]=kTrans,       [15]=kRot
// Glove 0:           [16..18]=force,       [19]=kGlove,           [20]=maxPen*1e6
// Glove 1:           [24..26]=force,       [27]=kGlove,           [28]=maxPen*1e6

fn addI32(idx: u32, val: f32) {
  let iv = i32(clamp(val, -1e9, 1e9));
  if (iv != 0) { atomicAdd(&accum[idx], iv); }
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.N) { return; }
  let ns = nodes[i];
  if ((ns.flags & 1u) != 0u) { return; }
  // Heavy bone nodes (skull = 1, mandible = 2): gather elastic + viscous force from incident soft tets
  if (ns.boneId != 1u && ns.boneId != 2u) { return; }

  let u0 = uBuf[i].xyz;
  let xWorld = ns.x0 + u0;
  var fTotal = vec3<f32>(0.0);
  var kTotal = 0.0;
  let start = adj[i];
  let end = adj[i + 1u];
  let base = P.adjItemsBase;
  let invDt = P.invDt;

  for (var ptr = start; ptr < end; ptr++) {
    let packed = adj[base + ptr];
    let tk = packed >> 2u;
    let lc = packed & 3u;
    let td = tets[tk];
    let matId = u32(td.props.y + 0.5);
    if (matId == 4u) { continue; }
    // Skip pure skull<->mandible joint tets here (handled directly by solveJoints)
    let na = td.n.x; let nb = td.n.y; let nc = td.n.z; let nd = td.n.w;
    if (nodes[na].invMass == 0.0 && nodes[nb].invMass == 0.0 && nodes[nc].invMass == 0.0 && nodes[nd].invMass == 0.0) {
      continue;
    }

    let ua = uBuf[na].xyz; let ub = uBuf[nb].xyz; let uc = uBuf[nc].xyz; let ud = uBuf[nd].xyz;
    let du1 = ub - ua; let du2 = uc - ua; let du3 = ud - ua;
    let r0 = td.d0.xyz; let r1 = td.d1.xyz; let r2 = td.d2.xyz;
    let f00 = 1.0 + du1.x * r0.x + du2.x * r1.x + du3.x * r2.x;
    let f01 =       du1.x * r0.y + du2.x * r1.y + du3.x * r2.y;
    let f02 =       du1.x * r0.z + du2.x * r1.z + du3.x * r2.z;
    let f10 =       du1.y * r0.x + du2.y * r1.x + du3.y * r2.x;
    let f11 = 1.0 + du1.y * r0.y + du2.y * r1.y + du3.y * r2.y;
    let f12 =       du1.y * r0.z + du2.y * r1.z + du3.y * r2.z;
    let f20 =       du1.z * r0.x + du2.z * r1.x + du3.z * r2.x;
    let f21 =       du1.z * r0.y + du2.z * r1.y + du3.z * r2.y;
    let f22 = 1.0 + du1.z * r0.z + du2.z * r1.z + du3.z * r2.z;

    var gc: vec3<f32>;
    if (lc == 0u) { gc = -(r0 + r1 + r2); }
    else if (lc == 1u) { gc = r0; }
    else if (lc == 2u) { gc = r1; }
    else { gc = r2; }

    let mp = evalTetMats(td, P, 0.0);
    let mu = mp.x; let lam = mp.y; let gam = mp.z; let visc = mp.w * P.viscScale;
    let vol = td.d0.w;

    let c00 = f11 * f22 - f12 * f21; let c01 = f12 * f20 - f10 * f22; let c02 = f10 * f21 - f11 * f20;
    let c10 = f02 * f21 - f01 * f22; let c11 = f00 * f22 - f02 * f20; let c12 = f01 * f20 - f00 * f21;
    let c20 = f01 * f12 - f02 * f11; let c21 = f02 * f10 - f00 * f12; let c22 = f00 * f11 - f01 * f10;
    let J = f00 * c00 + f01 * c01 + f02 * c02;
    if (matId == 9u && J >= gam) { continue; }

    let q = vec3<f32>(
      c00 * gc.x + c01 * gc.y + c02 * gc.z,
      c10 * gc.x + c11 * gc.y + c12 * gc.z,
      c20 * gc.x + c21 * gc.y + c22 * gc.z
    );
    let Fg = vec3<f32>(
      f00 * gc.x + f01 * gc.y + f02 * gc.z,
      f10 * gc.x + f11 * gc.y + f12 * gc.z,
      f20 * gc.x + f21 * gc.y + f22 * gc.z
    );
    // Elastic + viscous force on bone node, Schur-complement coupled to the tet's free corners
    // so stiff/incompressible tets never overshoot AND never add fake flywheel mass to the skull!
    var fTet = -vol * (mu * Fg + lam * (J - gam) * q);
    let gc2 = dot(gc, gc);
    var kTet = vol * (mu * gc2 + lam * dot(q, q) / 3.0);

    if (visc > 0.0) {
      let upa = uPrevBuf[na].xyz; let upb = uPrevBuf[nb].xyz; let upc = uPrevBuf[nc].xyz; let upd = uPrevBuf[nd].xyz;
      let de1 = (ub - upb) - (ua - upa);
      let de2 = (uc - upc) - (ua - upa);
      let de3 = (ud - upd) - (ua - upa);
      let df00 = de1.x * r0.x + de2.x * r1.x + de3.x * r2.x;
      let df01 = de1.x * r0.y + de2.x * r1.y + de3.x * r2.y;
      let df02 = de1.x * r0.z + de2.x * r1.z + de3.x * r2.z;
      let df10 = de1.y * r0.x + de2.y * r1.x + de3.y * r2.x;
      let df11 = de1.y * r0.y + de2.y * r1.y + de3.y * r2.y;
      let df12 = de1.y * r0.z + de2.y * r1.z + de3.y * r2.z;
      let df20 = de1.z * r0.x + de2.z * r1.x + de3.z * r2.x;
      let df21 = de1.z * r0.y + de2.z * r1.y + de3.z * r2.y;
      let df22 = de1.z * r0.z + de2.z * r1.z + de3.z * r2.z;
      let dFg = vec3<f32>(
        df00 * gc.x + df01 * gc.y + df02 * gc.z,
        df10 * gc.x + df11 * gc.y + df12 * gc.z,
        df20 * gc.x + df21 * gc.y + df22 * gc.z
      );
      let vc = vol * visc * invDt;
      fTet -= vc * dFg;
      kTet += vc * gc2;
    }

    var mFree = 0.0;
    if (nodes[na].invMass > 0.0) { mFree += nodes[na].mass; }
    if (nodes[nb].invMass > 0.0) { mFree += nodes[nb].mass; }
    if (nodes[nc].invMass > 0.0) { mFree += nodes[nc].mass; }
    if (nodes[nd].invMass > 0.0) { mFree += nodes[nd].mass; }
    let kInert = mFree * P.invDt2;
    let schur = kInert / max(kInert + kTet, 1e-6);
    fTotal += fTet * schur;
    kTotal += kTet * schur;
  }

  let b = ns.boneId - 1u;
  let boff = b * 8u;
  let rRel = xWorld - body.bones[b].c.xyz;
  let tau = cross(rRel, fTotal);
  addI32(boff + 0u, fTotal.x * ${F_SCALE});
  addI32(boff + 1u, fTotal.y * ${F_SCALE});
  addI32(boff + 2u, fTotal.z * ${F_SCALE});
  addI32(boff + 3u, tau.x * ${T_SCALE});
  addI32(boff + 4u, tau.y * ${T_SCALE});
  addI32(boff + 5u, tau.z * ${T_SCALE});
  addI32(boff + 6u, kTotal * ${K_SCALE});
  addI32(boff + 7u, (kTotal * dot(rRel, rRel)) * ${KR_SCALE});
}
`;

// 6. Solve Skull, Mandible, Gloves, TMJ/Tooth Joints, and C1..C7 Shape Matching (6 storage buffers!)
const SOLVE_RIGID_JOINTS_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> boneStat: array<BoneStatic, 9>;
@group(0) @binding(2) var<storage, read_write> body: BodyState;
@group(0) @binding(3) var<storage, read_write> accum: array<atomic<i32>>;
@group(0) @binding(4) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(5) var<storage, read_write> uBuf: array<vec4<f32>>;
@group(0) @binding(6) var<storage, read_write> joints: array<JointSpring>;
@group(0) @binding(7) var<storage, read> boneNodeIds: array<u32>;

fn applyIinv(bs: BoneStatic, R: mat3x3<f32>, tau: vec3<f32>, kRot: f32, invDt2: f32) -> vec3<f32> {
  // Transform torque to rest bone axes, apply physical inverse inertia (+ light implicit stabilization).
  let b = transpose(R) * tau;
  let Iinv = mat3x3<f32>(
    vec3<f32>(bs.iinv0.x, bs.iinv1.x, bs.iinv2.x),
    vec3<f32>(bs.iinv0.y, bs.iinv1.y, bs.iinv2.y),
    vec3<f32>(bs.iinv0.z, bs.iinv1.z, bs.iinv2.z)
  );
  let avgIinv = (bs.iinv0.x + bs.iinv1.y + bs.iinv2.z) / 3.0;
  let scale = 1.0 / (invDt2 + kRot * avgIinv);
  let o = (Iinv * b) * scale;
  return R * o;
}

fn applyIinvRaw(bs: BoneStatic, R: mat3x3<f32>, v: vec3<f32>) -> vec3<f32> {
  let b = transpose(R) * v;
  let Iinv = mat3x3<f32>(
    vec3<f32>(bs.iinv0.x, bs.iinv1.x, bs.iinv2.x),
    vec3<f32>(bs.iinv0.y, bs.iinv1.y, bs.iinv2.y),
    vec3<f32>(bs.iinv0.z, bs.iinv1.z, bs.iinv2.z)
  );
  return R * (Iinv * b);
}

@compute @workgroup_size(1)
fn main() {
  let dt = P.dt;
  let invDt2 = P.invDt2;

  // 1. Apply implicit-Euler tissue + contact + braced-neck impulses to Skull (0) and Mandible (1)
  for (var b = 0u; b < 2u; b++) {
    let boff = b * 8u;
    var f = vec3<f32>(
      f32(atomicExchange(&accum[boff + 0u], 0)) / ${F_SCALE},
      f32(atomicExchange(&accum[boff + 1u], 0)) / ${F_SCALE},
      f32(atomicExchange(&accum[boff + 2u], 0)) / ${F_SCALE}
    );
    var tau = vec3<f32>(
      f32(atomicExchange(&accum[boff + 3u], 0)) / ${T_SCALE},
      f32(atomicExchange(&accum[boff + 4u], 0)) / ${T_SCALE},
      f32(atomicExchange(&accum[boff + 5u], 0)) / ${T_SCALE}
    );
    var kTrans = max(0.0, f32(atomicExchange(&accum[boff + 6u], 0)) / ${K_SCALE});
    var kRot = max(0.0, f32(atomicExchange(&accum[boff + 7u], 0)) / ${KR_SCALE});

    let bs = boneStat[b];
    var bd = body.bones[b];
    let R = boneRotMat(bd);

    // Physiological braced neck support on skull (true conservative ball-socket spring at neck pivot!)
    if (b == 0u) {
      let pivot = vec3<f32>(0.0, -0.030, -0.095);
      let lRest = bs.c0.xyz - pivot;
      let rArm = -(R * lRest); // vector from skull COM to neck pivot point on skull
      let pNeck = bd.c.xyz + rArm;
      let vNeck = bd.vel.xyz + cross(bd.om.xyz, rArm);
      let limp = max(P.limp, 0.30);
      // Conservative ball-socket spring + damper at neck pivot (both force AND exact conjugate torque rArm x f!)
      let kPivot = 2.6e4 * limp;
      let cPivot = 180.0;
      let fPivot = -kPivot * (pNeck - pivot) - cPivot * vNeck;
      f += fPivot;
      tau += cross(rArm, fPivot);
      let rArm2 = dot(rArm, rArm);
      kTrans += kPivot + cPivot * P.invDt;
      kRot += (kPivot + cPivot * P.invDt) * rArm2;

      // Rotational neck muscle bracing + nonlinear cervical ligament stop above ~28 deg
      let q = bd.quat;
      let qvLen = length(q.xyz);
      var rotVec = vec3<f32>(0.0);
      var ang = 0.0;
      if (qvLen > 1e-6) {
        ang = 2.0 * atan2(qvLen, abs(q.w));
        let sgn = select(-1.0, 1.0, q.w >= 0.0);
        rotVec = (q.xyz / qvLen) * (ang * sgn);
      }
      let excess = max(0.0, ang - 0.48);
      let kNeckRot = 52.0 * limp + 380.0 * excess * excess;
      let cNeckRot = 3.2;
      tau += -kNeckRot * rotVec - cNeckRot * bd.om.xyz;
      kRot += kNeckRot + cNeckRot * P.invDt;
    }

    // Exact Schur-complement coupled implicit update (physical mass + series tissue impedance!)
    let mEff = bs.c0.w;
    let dc = f / (mEff * invDt2 + kTrans);
    let dth = applyIinv(bs, R, tau, kRot, invDt2);

    // Clamp single-step bone displacement/rotation for safety
    let dcLen = length(dc);
    let dcClamped = select(dc, dc * (0.004 / dcLen), dcLen > 0.004);
    let dthLen = length(dth);
    let dthClamped = select(dth, dth * (0.05 / dthLen), dthLen > 0.05);

    var nextC = bd.c.xyz + dcClamped;
    var nextQ = rotateQuatBy(bd.quat, dthClamped);

    // Hard physiological cervical spine range-of-motion limit on skull (max 48 deg, seated on neck arc)
    if (b == 0u) {
      let qvLen2 = length(nextQ.xyz);
      if (qvLen2 > 1e-6) {
        let ang2 = 2.0 * atan2(qvLen2, abs(nextQ.w));
        let maxAng = 0.84; // ~48 deg max human cervical flexion/extension/tilt
        if (ang2 > maxAng) {
          let sgn = select(-1.0, 1.0, nextQ.w >= 0.0);
          let axis = (nextQ.xyz / qvLen2) * sgn;
          let half = maxAng * 0.5;
          nextQ = vec4<f32>(axis * sin(half), cos(half));
        }
      }
      let Rlim = quatToMat3(nextQ);
      let pivot = vec3<f32>(0.0, -0.030, -0.095);
      let cArc2 = pivot + Rlim * (bs.c0.xyz - pivot);
      let offArc = nextC - cArc2;
      let offLen = length(offArc);
      if (offLen > 0.022) { nextC = cArc2 + offArc * (0.022 / offLen); }
      let offRest = nextC - bs.c0.xyz;
      let restLen = length(offRest);
      if (restLen > 0.068) { nextC = bs.c0.xyz + offRest * (0.068 / restLen); }
    }

    bd.c = vec4<f32>(nextC, bd.c.w);
    bd.quat = nextQ;
    let R2 = quatToMat3(bd.quat);
    bd.r0 = vec4<f32>(R2[0].x, R2[1].x, R2[2].x, 0.0);
    bd.r1 = vec4<f32>(R2[0].y, R2[1].y, R2[2].y, 0.0);
    bd.r2 = vec4<f32>(R2[0].z, R2[1].z, R2[2].z, 0.0);
    body.bones[b] = bd;
  }

  // 2. Apply implicit-Euler reaction impulses to active Gloves (0, 1)
  for (var g = 0u; g < 2u; g++) {
    let goff = 16u + g * 8u;
    let fg = vec3<f32>(
      f32(atomicExchange(&accum[goff + 0u], 0)) / ${F_SCALE},
      f32(atomicExchange(&accum[goff + 1u], 0)) / ${F_SCALE},
      f32(atomicExchange(&accum[goff + 2u], 0)) / ${F_SCALE}
    );
    let kg = max(0.0, f32(atomicExchange(&accum[goff + 3u], 0)) / ${K_SCALE});
    let pen = f32(atomicExchange(&accum[goff + 4u], 0)) * 1e-6;
    var gl = body.gloves[g];
    if (gl.v.w > 0.5) {
      let mg = 1.0 / max(gl.pp.w, 1e-4);
      let dp = fg / (mg * invDt2 + 0.05 * kg);
      let dpLen = length(dp);
      let dpClamped = select(dp, dp * (0.006 / dpLen), dpLen > 0.006);
      gl.p = vec4<f32>(gl.p.xyz + dpClamped, gl.p.w);
      let fMag = length(fg);
      let alpha = min(1.0, dt / 0.0005);
      // gl.f.w = smoothed contact force; gl.dir.w = peak force in N across the entire strike!
      gl.f = vec4<f32>(fg, gl.f.w + alpha * (fMag - gl.f.w));
      gl.dir.w = max(gl.dir.w, max(fMag, gl.f.w));
      body.gloves[g] = gl;
    }
  }

  // 3. Solve Skull <-> Mandible TMJ cartilage & tooth occlusion springs (4 XPBD iterations)
  var A = body.bones[0];
  var B = body.bones[1];
  let bsA = boneStat[0];
  let bsB = boneStat[1];
  let wLinA = 1.0 / bsA.c0.w;
  let wLinB = 1.0 / bsB.c0.w;

  for (var it = 0u; it < 4u; it++) {
    var RA = boneRotMat(A);
    var RB = boneRotMat(B);
    for (var jIdx = 0u; jIdx < P.nJoints; jIdx++) {
      let e = joints[jIdx];
      let qa = nodes[e.i].x0 - bsA.c0.xyz;
      let qb = nodes[e.j].x0 - bsB.c0.xyz;
      let ra = RA * qa;
      let rb = RB * qb;
      let dv = (A.c.xyz + ra) - (B.c.xyz + rb);
      var C = 0.0;
      var n = vec3<f32>(0.0, 0.0, 1.0);
      if (e.mat == 9u) {
        // Signed unilateral tooth-occlusion plane along skull-rotated rest axis so lower jaw can NEVER trap above upper teeth!
        let d0 = nodes[e.i].x0 - nodes[e.j].x0;
        let l0 = max(length(d0), 1e-6);
        n = RA * (d0 / l0);
        C = dot(dv, n) - e.L;
        if (C >= 0.0) { continue; }
      } else {
        let l = max(length(dv), 1e-7);
        C = l - e.L;
        n = dv / l;
      }
      let ca = cross(ra, n);
      let ta = applyIinvRaw(bsA, RA, ca);
      let wA = wLinA + dot(ca, ta);
      let cb = cross(rb, n);
      let tb = applyIinvRaw(bsB, RB, cb);
      let wB = wLinB + dot(cb, tb);
      var comp = e.aBase;
      if (e.mat != 9u && e.mat != 8u) { comp = comp / max(P.limp, 0.08); }
      let dl = -C / (wA + wB + comp * invDt2);
      if (it == 3u) { joints[jIdx].force = abs(dl) * invDt2; }
      A.c = vec4<f32>(A.c.xyz + (dl * wLinA) * n, A.c.w);
      B.c = vec4<f32>(B.c.xyz - (dl * wLinB) * n, B.c.w);
      A.quat = rotateQuatBy(A.quat, ta * dl);
      B.quat = rotateQuatBy(B.quat, -tb * dl);
      RA = quatToMat3(A.quat);
      RB = quatToMat3(B.quat);
    }
    A.r0 = vec4<f32>(RA[0].x, RA[1].x, RA[2].x, 0.0);
    A.r1 = vec4<f32>(RA[0].y, RA[1].y, RA[2].y, 0.0);
    A.r2 = vec4<f32>(RA[0].z, RA[1].z, RA[2].z, 0.0);
    B.r0 = vec4<f32>(RB[0].x, RB[1].x, RB[2].x, 0.0);
    B.r1 = vec4<f32>(RB[0].y, RB[1].y, RB[2].y, 0.0);
    B.r2 = vec4<f32>(RB[0].z, RB[1].z, RB[2].z, 0.0);
  }
  // Gentle symmetric masticatory pull + physiological clamp on mandible relative to skull (zero net torque on neck!)
  {
    let Rsk = boneRotMat(A);
    let restRel = bsB.c0.xyz - bsA.c0.xyz;
    let targetMandC = A.c.xyz + Rsk * restRel;
    let dm = B.c.xyz - targetMandC;
    // Light viscous-elastic centering (returns jaw cleanly to occlusion after impact without stiffening bounce)
    let pull = min(0.06, 2.5 * dt * max(P.limp, 0.30));
    let wSum = wLinA + wLinB;
    A.c = vec4<f32>(A.c.xyz + dm * (pull * (wLinA / wSum)), A.c.w);
    B.c = vec4<f32>(B.c.xyz - dm * (pull * (wLinB / wSum)), B.c.w);

    let dm2 = B.c.xyz - (A.c.xyz + Rsk * restRel);
    let dmLen = length(dm2);
    if (dmLen > 0.014) {
      let excess = dm2 * (1.0 - 0.014 / dmLen);
      A.c = vec4<f32>(A.c.xyz + excess * (wLinA / wSum), A.c.w);
      B.c = vec4<f32>(B.c.xyz - excess * (wLinB / wSum), B.c.w);
    }

    let qRel = qMul(qConj(A.quat), B.quat);
    let qvLen = length(qRel.xyz);
    if (qvLen > 1e-6) {
      let angRel = 2.0 * atan2(qvLen, abs(qRel.w));
      let sgn = select(-1.0, 1.0, qRel.w >= 0.0);
      let axis = (qRel.xyz / qvLen) * sgn;
      let maxJawAng = 0.28; // ~16 deg max jaw hinge/lateral deviation
      let nextAng = min(angRel * (1.0 - pull), maxJawAng);
      let half = nextAng * 0.5;
      let qClamped = vec4<f32>(axis * sin(half), cos(half));
      B.quat = normalize(qMul(A.quat, qClamped));
      let RB2 = quatToMat3(B.quat);
      B.r0 = vec4<f32>(RB2[0].x, RB2[1].x, RB2[2].x, 0.0);
      B.r1 = vec4<f32>(RB2[0].y, RB2[1].y, RB2[2].y, 0.0);
      B.r2 = vec4<f32>(RB2[0].z, RB2[1].z, RB2[2].z, 0.0);
    }
  }
  body.bones[0] = A;
  body.bones[1] = B;

  // 4. Shape matching for cervical vertebrae C1..C7 (bones 2..8, Mueller et al. 2016)
  for (var b = 2u; b < 9u; b++) {
    let bs = boneStat[b];
    let start = bs.range.x;
    let cnt = bs.range.y;
    if (cnt == 0u) { continue; }
    var bd = body.bones[b];
    var com = vec3<f32>(0.0);
    for (var k = 0u; k < cnt; k++) {
      let ni = boneNodeIds[start + k];
      let ns = nodes[ni];
      com += ns.mass * (ns.x0 + uBuf[ni].xyz);
    }
    com = com / max(bs.c0.w, 1e-6);

    var a0 = vec3<f32>(0.0); var a1 = vec3<f32>(0.0); var a2 = vec3<f32>(0.0);
    for (var k = 0u; k < cnt; k++) {
      let ni = boneNodeIds[start + k];
      let ns = nodes[ni];
      let p = ns.mass * ((ns.x0 + uBuf[ni].xyz) - com);
      let q = ns.x0 - bs.c0.xyz;
      a0 += p * q.x;
      a1 += p * q.y;
      a2 += p * q.z;
    }
    var quat = bd.quat;
    for (var it = 0u; it < 4u; it++) {
      let R = quatToMat3(quat);
      let om = (cross(R[0], a0) + cross(R[1], a1) + cross(R[2], a2)) /
               (abs(dot(R[0], a0) + dot(R[1], a1) + dot(R[2], a2)) + 1e-12);
      let ang = length(om);
      if (ang < 1e-7) { break; }
      let axis = om / ang;
      let half = ang * 0.5;
      let dq = vec4<f32>(axis * sin(half), cos(half));
      // q_new = dq * quat
      let nq = vec4<f32>(
        dq.w * quat.x + dq.x * quat.w + dq.y * quat.z - dq.z * quat.y,
        dq.w * quat.y + dq.y * quat.w + dq.z * quat.x - dq.x * quat.z,
        dq.w * quat.z + dq.z * quat.w + dq.x * quat.y - dq.y * quat.x,
        dq.w * quat.w - dq.x * quat.x - dq.y * quat.y - dq.z * quat.z
      );
      quat = normalize(nq);
    }
    // Keep cervical vertebrae within physiological range so rapid combos can never flip C1..C7
    {
      let qvLen = length(quat.xyz);
      if (qvLen > 1e-6) {
        let angC = 2.0 * atan2(qvLen, abs(quat.w));
        if (angC > 0.85) {
          let sgn = select(-1.0, 1.0, quat.w >= 0.0);
          let axis = (quat.xyz / qvLen) * sgn;
          quat = vec4<f32>(axis * sin(0.425), cos(0.425));
        }
      }
    }
    let R = quatToMat3(quat);
    bd.quat = quat;
    bd.c = vec4<f32>(com, 2.0 * acos(min(1.0, abs(quat.w))));
    bd.r0 = vec4<f32>(R[0].x, R[1].x, R[2].x, 0.0);
    bd.r1 = vec4<f32>(R[0].y, R[1].y, R[2].y, 0.0);
    bd.r2 = vec4<f32>(R[0].z, R[1].z, R[2].z, 0.0);
    body.bones[b] = bd;

    for (var k = 0u; k < cnt; k++) {
      let ni = boneNodeIds[start + k];
      let ns = nodes[ni];
      let dstPos = com + R * (ns.x0 - bs.c0.xyz);
      uBuf[ni] = vec4<f32>(dstPos - ns.x0, uBuf[ni].w);
    }
  }
}
`;

// 7. Finish substep: update rigid-body velocities & accelerations + glove velocities (2 storage buffers)
const FINISH_BODIES_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> boneStat: array<BoneStatic, 9>;
@group(0) @binding(2) var<storage, read_write> body: BodyState;

@compute @workgroup_size(1)
fn main() {
  let dt = P.dt;
  let invDt = P.invDt;
  let s = min(1.0, dt / 0.0015);
  for (var b = 0u; b < 2u; b++) {
    var bd = body.bones[b];
    let vNew = (bd.c.xyz - bd.cPrev.xyz) * invDt;
    bd.acc = vec4<f32>(bd.acc.xyz + s * ((vNew - bd.vel.xyz) * invDt - bd.acc.xyz), 0.0);

    // omega from dq = q * conj(qPrev)
    let q = bd.quat; let p = bd.qPrev;
    let dqv = vec3<f32>(
      p.w * q.x - q.w * p.x - (q.y * p.z - q.z * p.y),
      p.w * q.y - q.w * p.y - (q.z * p.x - q.x * p.z),
      p.w * q.z - q.w * p.z - (q.x * p.y - q.y * p.x)
    );
    let dqw = dot(q, p);
    let sg = select(-2.0, 2.0, dqw >= 0.0) * invDt;
    let wNew = dqv * sg;
    bd.alpha = vec4<f32>(bd.alpha.xyz + s * ((wNew - bd.om.xyz) * invDt - bd.alpha.xyz), 0.0);

    let damp = select(3.5, 2.5 + P.headDamp, b == 0u);
    let keep = max(0.0, 1.0 - damp * dt);
    let vClampLen = length(vNew);
    let vSafe = select(vNew, vNew * (8.0 / vClampLen), vClampLen > 8.0);
    let wClampLen = length(wNew);
    let wSafe = select(wNew, wNew * (35.0 / wClampLen), wClampLen > 35.0);
    bd.vel = vec4<f32>(vSafe * keep, 0.0);
    bd.om = vec4<f32>(wSafe * keep, 0.0);
    bd.c.w = 2.0 * acos(min(1.0, abs(bd.quat.w)));
    body.bones[b] = bd;
  }

  for (var g = 0u; g < 2u; g++) {
    var gl = body.gloves[g];
    if (gl.v.w > 0.5) {
      gl.v = vec4<f32>((gl.p.xyz - gl.pp.xyz) * invDt, 1.0);
      body.gloves[g] = gl;
    }
  }

  // Update jaw relative shift at chin probe point (0, 0.07, -0.06) in skull axes
  let A = body.bones[1]; let bsA = boneStat[1]; // mandible
  let B = body.bones[0]; let bsB = boneStat[0]; // skull
  let pt = vec3<f32>(0.0, 0.07, -0.06);
  let RA = boneRotMat(A); let RB = boneRotMat(B);
  let worldPt = A.c.xyz + RA * (pt - bsA.c0.xyz);
  let relSkull = transpose(RB) * (worldPt - B.c.xyz) - (pt - bsB.c0.xyz);
  body.jawShift = vec4<f32>(relSkull, length(relSkull));
  body.scalars.w = length(B.acc.xyz) / 9.81;
}
`;

// 8. Finish free-node velocities & sync heavy bone nodes in one pass (5 storage buffers)
const FINISH_NODES_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read> boneStat: array<BoneStatic, 9>;
@group(0) @binding(3) var<storage, read> body: BodyState;
@group(0) @binding(4) var<storage, read_write> uBuf: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> uPrevBuf: array<vec4<f32>>;
@group(0) @binding(6) var<storage, read_write> vBuf: array<vec4<f32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.N) { return; }
  let ns = nodes[i];
  if ((ns.flags & 1u) != 0u) { return; }

  if (ns.boneId == 1u || ns.boneId == 2u) {
    let b = ns.boneId - 1u;
    let bs = boneStat[b];
    let bd = body.bones[b];
    let R = boneRotMat(bd);
    let xNew = bd.c.xyz + R * (ns.x0 - bs.c0.xyz);
    uBuf[i] = vec4<f32>(xNew - ns.x0, uBuf[i].w);
    return;
  }

  if (ns.invMass > 0.0) {
    let u = uBuf[i].xyz;
    let up = uPrevBuf[i].xyz;
    let vNew = (u - up) * (P.invDt * P.dragKeep);
    // Clamp insane velocity spikes
    let sp = length(vNew);
    let vClamp = select(vNew, vNew * (16.0 / sp), sp > 16.0);
    vBuf[i] = vec4<f32>(vClamp, 0.0);
  }
}
`;

// 9a. Clear per-node measure accumulators + telemetry accumulators (2 storage buffers)
const CLEAR_MEASURE_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read_write> nodeAccum: array<atomic<i32>>;
@group(0) @binding(2) var<storage, read_write> telAccum: array<atomic<i32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i < 16u) {
    // telAccum: [0..2]=brainCOM*1e6, [3]=brainMass*1e6, [4]=ke*1e5, [5]=minJ*1e5 (init 1e7), [6]=inverted
    atomicStore(&telAccum[i], select(0, 10000000, i == 5u));
  }
  if (i >= P.N) { return; }
  // nodeAccum: 4 ints per node: [0]=strainSum, [1]=volSum, [2]=forceMagSum, [3]=compSum (J-1 compression)
  let o = i * 4u;
  atomicStore(&nodeAccum[o + 0u], 0);
  atomicStore(&nodeAccum[o + 1u], 0);
  atomicStore(&nodeAccum[o + 2u], 0);
  atomicStore(&nodeAccum[o + 3u], 0);
}
`;

// 9b. Per-tet strain & elastic force measurement (6 storage buffers)
const MEASURE_TETS_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> uBuf: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> tets: array<TetData>;
@group(0) @binding(3) var<storage, read_write> tetStrain: array<vec2<f32>>; // x = live strain, y = peak strain
@group(0) @binding(4) var<storage, read_write> nodeAccum: array<atomic<i32>>;
@group(0) @binding(5) var<storage, read_write> telAccum: array<atomic<i32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let k = gid.x;
  if (k >= P.T_live) { return; }
  let td = tets[k];
  let na = td.n.x; let nb = td.n.y; let nc = td.n.z; let nd = td.n.w;
  let ua = uBuf[na].xyz; let ub = uBuf[nb].xyz; let uc = uBuf[nc].xyz; let ud = uBuf[nd].xyz;
  let du1 = ub - ua; let du2 = uc - ua; let du3 = ud - ua;
  let r0 = td.d0.xyz; let r1 = td.d1.xyz; let r2 = td.d2.xyz;

  let f00 = 1.0 + du1.x * r0.x + du2.x * r1.x + du3.x * r2.x;
  let f01 =       du1.x * r0.y + du2.x * r1.y + du3.x * r2.y;
  let f02 =       du1.x * r0.z + du2.x * r1.z + du3.x * r2.z;
  let f10 =       du1.y * r0.x + du2.y * r1.x + du3.y * r2.x;
  let f11 = 1.0 + du1.y * r0.y + du2.y * r1.y + du3.y * r2.y;
  let f12 =       du1.y * r0.z + du2.y * r1.z + du3.y * r2.z;
  let f20 =       du1.z * r0.x + du2.z * r1.x + du3.z * r2.x;
  let f21 =       du1.z * r0.y + du2.z * r1.y + du3.z * r2.y;
  let f22 = 1.0 + du1.z * r0.z + du2.z * r1.z + du3.z * r2.z;

  let c00 = f11 * f22 - f12 * f21; let c01 = f12 * f20 - f10 * f22; let c02 = f10 * f21 - f11 * f20;
  let c10 = f02 * f21 - f01 * f22; let c11 = f00 * f22 - f02 * f20; let c12 = f01 * f20 - f00 * f21;
  let c20 = f01 * f12 - f02 * f11; let c21 = f02 * f10 - f00 * f12; let c22 = f00 * f11 - f01 * f10;
  let J = f00 * c00 + f01 * c01 + f02 * c02;

  atomicMin(&telAccum[5u], i32(clamp(J * 1e5, -1e9, 1e9)));
  if (J <= 0.0) { atomicAdd(&telAccum[6u], 1); }

  let I1 = f00*f00 + f01*f01 + f02*f02 + f10*f10 + f11*f11 + f12*f12 + f20*f20 + f21*f21 + f22*f22;
  let j23 = pow(max(J * J, 1e-4), 1.0 / 3.0);
  let s = sqrt(max(0.0, I1 / j23 - 3.0)) + abs(J - 1.0);

  let prev = tetStrain[k];
  let nextPeak = select(max(prev.y * P.peakDecay, s), 0.0, P.resetFlags.y != 0u);
  tetStrain[k] = vec2<f32>(s, nextPeak);

  let vw = td.d0.w * 1e9; // mm^3 scale so integer weights have plenty of precision
  let sw = i32(clamp(s * vw * 2048.0, 0.0, 1e8));
  let iw = i32(clamp(vw * 2048.0, 1.0, 1e8));
  // Compression indicator: positive when tet is compressed (J < 1 -> wrinkles), negative when stretched
  let comp = i32(clamp((1.0 - J) * vw * 4096.0, -1e8, 1e8));

  // Elastic force magnitude for bone load heatmap
  let mp = evalTetMats(td, P, 0.0);
  let mu = mp.x; let lam = mp.y; let gam = mp.z;
  let ph = lam * (J - gam);
  let pMag = sqrt(
    (mu*f00 + ph*c00)*(mu*f00 + ph*c00) + (mu*f01 + ph*c01)*(mu*f01 + ph*c01) + (mu*f02 + ph*c02)*(mu*f02 + ph*c02) +
    (mu*f10 + ph*c10)*(mu*f10 + ph*c10) + (mu*f11 + ph*c11)*(mu*f11 + ph*c11) + (mu*f12 + ph*c12)*(mu*f12 + ph*c12) +
    (mu*f20 + ph*c20)*(mu*f20 + ph*c20) + (mu*f21 + ph*c21)*(mu*f21 + ph*c21) + (mu*f22 + ph*c22)*(mu*f22 + ph*c22)
  );
  // Characteristic nodal force ~ vol * |P| / h
  let fNode = i32(clamp(td.d0.w * pMag * 160.0 * 32.0, 0.0, 1e8));

  let ids = array<u32, 4>(na, nb, nc, nd);
  for (var j = 0u; j < 4u; j++) {
    let o = ids[j] * 4u;
    atomicAdd(&nodeAccum[o + 0u], sw);
    atomicAdd(&nodeAccum[o + 1u], iw);
    atomicAdd(&nodeAccum[o + 2u], fNode);
    atomicAdd(&nodeAccum[o + 3u], comp);
  }
}
`;

// 9c. Finalize per-node strain, peakStrain, local swelling, bone force, brain COM & KE (7 storage buffers)
const MEASURE_NODES_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read_write> uBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read_write> uPrevBuf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> vBuf: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> nodeAccum: array<i32>;
@group(0) @binding(6) var<storage, read_write> nodeExtra: array<vec2<f32>>; // x = boneForce, y = compression
@group(0) @binding(7) var<storage, read_write> telAccum: array<atomic<i32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.N) { return; }
  let ns = nodes[i];
  let o = i * 4u;
  let wSum = f32(nodeAccum[o + 1u]);
  let s = select(0.0, f32(nodeAccum[o + 0u]) / wSum, wSum > 0.0);
  let comp = select(0.0, f32(nodeAccum[o + 3u]) / (wSum * 2.0), wSum > 0.0);
  let fForce = f32(nodeAccum[o + 2u]) / 32.0;

  let u = uBuf[i];
  let up = uPrevBuf[i];
  let v = vBuf[i];

  let smoothStrain = u.w + 0.55 * (s - u.w);
  let peak = select(max(up.w * P.peakDecay, smoothStrain), 0.0, P.resetFlags.y != 0u);
  uBuf[i] = vec4<f32>(u.xyz, smoothStrain);
  uPrevBuf[i] = vec4<f32>(up.xyz, peak);
  vBuf[i] = vec4<f32>(v.xyz, 0.0);
  let prevComp = nodeExtra[i].y;
  nodeExtra[i] = vec2<f32>(fForce, prevComp + 0.5 * (comp - prevComp));

  // Accumulate KE and brain COM
  if (ns.invMass > 0.0) {
    let ke = 0.5 * ns.mass * dot(v.xyz, v.xyz);
    atomicAdd(&telAccum[4u], i32(clamp(ke * 1e5, 0.0, 1e8)));
  }
  if ((ns.flags & 4u) != 0u) {
    let xw = ns.x0 + u.xyz;
    let m = ns.mass;
    atomicAdd(&telAccum[0u], i32(clamp(m * xw.x * 1e7, -1e9, 1e9)));
    atomicAdd(&telAccum[1u], i32(clamp(m * xw.y * 1e7, -1e9, 1e9)));
    atomicAdd(&telAccum[2u], i32(clamp(m * xw.z * 1e7, -1e9, 1e9)));
    atomicAdd(&telAccum[3u], i32(clamp(m * 1e7, 0.0, 1e9)));
  }
}
`;

// 9d. Finalize telemetry struct on GPU (3 storage buffers)
const FINALIZE_TELEMETRY_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<storage, read> boneStat: array<BoneStatic, 9>;
@group(0) @binding(1) var<storage, read> telAccum: array<i32>;
@group(0) @binding(2) var<storage, read_write> body: BodyState;

@compute @workgroup_size(1)
fn main() {
  let mBrain = max(f32(telAccum[3u]) * 1e-7, 1e-6);
  let brainCom = vec3<f32>(
    f32(telAccum[0u]) * 1e-7,
    f32(telAccum[1u]) * 1e-7,
    f32(telAccum[2u]) * 1e-7
  ) / mBrain;
  let sk = body.bones[0];
  let bsSk = boneStat[0];
  let Rsk = boneRotMat(sk);
  // Brain rest COM stored in boneStat[0].iinv1.w, iinv2.w? Even simpler: brainRest is approx (0, -0.01, 0.056)
  // Actually stored accurately in brainShiftRest uniform or computed relative to skull rest!
  // We pass exact brainRest offset inside P.sliceNormal? No, keep it in boneStat[8] unused fields or body!
  // Even better: boneStat[1].iinv1.w, boneStat[1].iinv2.w, boneStat[2].iinv0.w store exact brainRest xyz!
  let brainRest = vec3<f32>(boneStat[1].iinv1.w, boneStat[1].iinv2.w, boneStat[2].iinv0.w);
  let shift = transpose(Rsk) * (brainCom - sk.c.xyz) - (brainRest - bsSk.c0.xyz);
  body.brainShift = vec4<f32>(shift, length(shift));
  body.scalars.x = f32(telAccum[4u]) * 1e-5; // KE
  body.scalars.y = f32(telAccum[5u]) * 1e-5; // minJ
  body.scalars.z = f32(telAccum[6u]);        // inverted count
}
`;

// 10a. Zero-copy GPU barycentric embedding for Skin & Brain (7 storage buffers)
const EMBED_MESH_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
struct EmbedVertIn {
  restPos: vec3<f32>,
  tetIdx: u32,
  bary: vec3<f32>,    // w1, w2, w3
  paintOrFlag: f32,
};

struct RenderVertOut {
  pos: vec3<f32>,
  strain: f32,
  norm: vec3<f32>,
  peak: f32,
  col: vec4<f32>,     // rgb + flushMask (for skin) or comp/wrinkle in a for brain
  extra: vec4<f32>,   // x = compression (for wrinkles), y = swell, z = restZ, w = paintId
};

@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> embedIn: array<EmbedVertIn>;
@group(0) @binding(2) var<storage, read> tets: array<TetData>;
@group(0) @binding(3) var<storage, read> uBuf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read> uPrevBuf: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> nodeExtra: array<vec2<f32>>;
@group(0) @binding(6) var<storage, read_write> vertsOut: array<RenderVertOut>;
@group(0) @binding(7) var<storage, read_write> normAccum: array<atomic<i32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  // Pass count via P.colorCount (reused per dispatch!) and gain via P.viscScale (1.15 skin, 2.8 brain)
  if (i >= P.colorCount) { return; }
  let ev = embedIn[i];
  let td = tets[ev.tetIdx];
  let w1 = ev.bary.x; let w2 = ev.bary.y; let w3 = ev.bary.z;
  let w0 = 1.0 - w1 - w2 - w3;

  let na = td.n.x; let nb = td.n.y; let nc = td.n.z; let nd = td.n.w;
  let ua = uBuf[na]; let ub = uBuf[nb]; let uc = uBuf[nc]; let ud = uBuf[nd];
  let upa = uPrevBuf[na]; let upb = uPrevBuf[nb]; let upc = uPrevBuf[nc]; let upd = uPrevBuf[nd];

  // Displacement-based barycentric interpolation preserves exact rest marching-cubes smoothness!
  let disp = w0 * ua.xyz + w1 * ub.xyz + w2 * uc.xyz + w3 * ud.xyz;
  let pos = ev.restPos + disp;

  let gain = P.viscScale;
  let sRaw = max(max(ua.w, ub.w), max(uc.w, ud.w)) * 0.45 + (ua.w + ub.w + uc.w + ud.w) * 0.1375;
  let pRaw = max(max(upa.w, upb.w), max(upc.w, upd.w)) * 0.45 + (upa.w + upb.w + upc.w + upd.w) * 0.1375;
  let sVal = clamp((sRaw - 0.04) * gain, 0.0, 1.0);
  let pVal = clamp((pRaw - 0.06) * gain * 0.9, 0.0, 1.0);
  let comp = (nodeExtra[na].y + nodeExtra[nb].y + nodeExtra[nc].y + nodeExtra[nd].y) * 0.25;

  let pid = u32(ev.paintOrFlag + 0.5);
  var col = vec4<f32>(0.94, 0.77, 0.62, 1.0);
  if (pid == 1u) { col = vec4<f32>(0.50, 0.33, 0.19, 0.0); }
  else if (pid == 2u) { col = vec4<f32>(0.78, 0.60, 0.50, 0.4); }
  else if (pid == 3u) { col = vec4<f32>(0.66, 0.33, 0.33, 0.35); }
  else if (pid == 4u) { col = vec4<f32>(0.36, 0.23, 0.13, 0.0); }
  else if (pid == 9u) { col = vec4<f32>(0.90, 0.62, 0.74, 1.0); } // brain

  vertsOut[i].pos = pos;
  vertsOut[i].strain = sVal;
  vertsOut[i].peak = pVal;
  vertsOut[i].col = col;
  vertsOut[i].extra = vec4<f32>(comp, 0.0, ev.restPos.z, ev.paintOrFlag);

  let o = i * 3u;
  atomicStore(&normAccum[o + 0u], 0);
  atomicStore(&normAccum[o + 1u], 0);
  atomicStore(&normAccum[o + 2u], 0);
}
`;

// 10b. GPU smooth triangle normal accumulation (3 storage buffers)
const ACCUM_NORMALS_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
struct RenderVertOut {
  pos: vec3<f32>,
  strain: f32,
  norm: vec3<f32>,
  peak: f32,
  col: vec4<f32>,
  extra: vec4<f32>,
};

@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> verts: array<RenderVertOut>;
@group(0) @binding(2) var<storage, read> indices: array<u32>;
@group(0) @binding(3) var<storage, read_write> normAccum: array<atomic<i32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let t = gid.x;
  if (t >= P.colorCount) { return; }
  let ia = indices[t * 3u + 0u];
  let ib = indices[t * 3u + 1u];
  let ic = indices[t * 3u + 2u];
  let pa = verts[ia].pos;
  let pb = verts[ib].pos;
  let pc = verts[ic].pos;
  let n = cross(pb - pa, pc - pa);
  let len = length(n);
  if (len < 1e-12) { return; }
  // Area-weighted unit-scaled normal
  let nn = (n / len) * ${NORM_SCALE};
  let nx = i32(clamp(nn.x, -1e6, 1e6));
  let ny = i32(clamp(nn.y, -1e6, 1e6));
  let nz = i32(clamp(nn.z, -1e6, 1e6));

  let ids = array<u32, 3>(ia, ib, ic);
  for (var k = 0u; k < 3u; k++) {
    let o = ids[k] * 3u;
    atomicAdd(&normAccum[o + 0u], nx);
    atomicAdd(&normAccum[o + 1u], ny);
    atomicAdd(&normAccum[o + 2u], nz);
  }
}
`;

// 10c. Normalize accumulated vertex normals (2 storage buffers)
const NORMALIZE_NORMALS_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
struct RenderVertOut {
  pos: vec3<f32>,
  strain: f32,
  norm: vec3<f32>,
  peak: f32,
  col: vec4<f32>,
  extra: vec4<f32>,
};

@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> normAccum: array<i32>;
@group(0) @binding(2) var<storage, read_write> verts: array<RenderVertOut>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.colorCount) { return; }
  let o = i * 3u;
  let n = vec3<f32>(f32(normAccum[o]), f32(normAccum[o + 1u]), f32(normAccum[o + 2u]));
  let l = length(n);
  verts[i].norm = select(vec3<f32>(0.0, 1.0, 0.0), n / l, l > 1e-6);
}
`;

// 10d. Bone heat load update on GPU (3 storage buffers)
const BONE_LOAD_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> boneNodeMap: array<u32>;
@group(0) @binding(2) var<storage, read> nodeExtra: array<vec2<f32>>;
@group(0) @binding(3) var<storage, read_write> boneLoad: array<f32>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= P.nBoneV) { return; }
  let ni = boneNodeMap[i];
  let f = nodeExtra[ni].x;
  let dstLoad = min(1.0, sqrt(max(0.0, f) / 260.0));
  let cur = boneLoad[i];
  boneLoad[i] = cur + 0.5 * (dstLoad - cur);
}
`;

// 11. Exact GPU Marching-Tetrahedra Live Cross-Section Slice across ALL 168k tets (7 storage buffers!)
const SLICE_TETS_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
struct SliceVert {
  pos: vec3<f32>,
  matId: f32,
  strain: f32,
  peak: f32,
  pad0: f32,
  pad1: f32,
};

@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read> uBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> uPrevBuf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read> tets: array<TetData>;
@group(0) @binding(5) var<storage, read> tetStrain: array<vec2<f32>>;
@group(0) @binding(6) var<storage, read_write> sliceVerts: array<SliceVert>;
@group(0) @binding(7) var<storage, read_write> indirect: array<atomic<u32>>;

fn interpEdge(p0: vec3<f32>, p1: vec3<f32>, d0: f32, d1: f32) -> vec3<f32> {
  let denom = d0 - d1;
  let t = select(0.5, clamp(d0 / denom, 0.0, 1.0), abs(denom) > 1e-9);
  return mix(p0, p1, t);
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let k = gid.x;
  if (k >= P.T_all) { return; }
  let td = tets[k];
  let ids = array<u32, 4>(td.n.x, td.n.y, td.n.z, td.n.w);
  let sn = P.sliceNormal.xyz;
  let soff = P.sliceNormal.w;

  var p: array<vec3<f32>, 4>;
  var d: array<f32, 4>;
  var nPos = 0u;
  var posIdx: array<u32, 4>;
  var negIdx: array<u32, 4>;
  var nNeg = 0u;

  for (var j = 0u; j < 4u; j++) {
    let ni = ids[j];
    let pw = nodes[ni].x0 + uBuf[ni].xyz;
    p[j] = pw;
    let dj = dot(pw, sn) - soff;
    d[j] = dj;
    if (dj >= 0.0) { posIdx[nPos] = j; nPos++; }
    else { negIdx[nNeg] = j; nNeg++; }
  }
  if (nPos == 0u || nNeg == 0u) { return; }

  let matF = td.props.y;
  var liveS = 0.0;
  var peakS = 0.0;
  if (k < P.T_live) {
    let ts = tetStrain[k];
    liveS = ts.x;
    peakS = ts.y;
  } else {
    // Bone interior tet: average nodal strain/load from nearby surface
    liveS = (uBuf[ids[0]].w + uBuf[ids[1]].w + uBuf[ids[2]].w + uBuf[ids[3]].w) * 0.25;
    peakS = (uPrevBuf[ids[0]].w + uPrevBuf[ids[1]].w + uPrevBuf[ids[2]].w + uPrevBuf[ids[3]].w) * 0.25;
  }

  if (nPos == 1u || nNeg == 1u) {
    // 1 triangle
    let a = select(negIdx[0], posIdx[0], nPos == 1u);
    let b0 = select(posIdx[0], negIdx[0], nPos == 1u);
    let b1 = select(posIdx[1], negIdx[1], nPos == 1u);
    let b2 = select(posIdx[2], negIdx[2], nPos == 1u);
    var v0 = interpEdge(p[a], p[b0], d[a], d[b0]);
    var v1 = interpEdge(p[a], p[b1], d[a], d[b1]);
    var v2 = interpEdge(p[a], p[b2], d[a], d[b2]);
    // Orient triangle normal along +sliceNormal
    if (dot(cross(v1 - v0, v2 - v0), sn) < 0.0) {
      let tmp = v1; v1 = v2; v2 = tmp;
    }
    let base = atomicAdd(&indirect[0u], 3u);
    if (base + 3u > ${MAX_SLICE_VERTS}u) { return; }
    sliceVerts[base + 0u] = SliceVert(v0, matF, liveS, peakS, 0.0, 0.0);
    sliceVerts[base + 1u] = SliceVert(v1, matF, liveS, peakS, 0.0, 0.0);
    sliceVerts[base + 2u] = SliceVert(v2, matF, liveS, peakS, 0.0, 0.0);
  } else {
    // 2 positive, 2 negative -> quad -> 2 triangles
    let a0 = posIdx[0]; let a1 = posIdx[1];
    let b0 = negIdx[0]; let b1 = negIdx[1];
    let q0 = interpEdge(p[a0], p[b0], d[a0], d[b0]);
    let q1 = interpEdge(p[a0], p[b1], d[a0], d[b1]);
    let q2 = interpEdge(p[a1], p[b1], d[a1], d[b1]);
    let q3 = interpEdge(p[a1], p[b0], d[a1], d[b0]);
    let base = atomicAdd(&indirect[0u], 6u);
    if (base + 6u > ${MAX_SLICE_VERTS}u) { return; }
    let flip = dot(cross(q1 - q0, q2 - q0), sn) < 0.0;
    if (!flip) {
      sliceVerts[base + 0u] = SliceVert(q0, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 1u] = SliceVert(q1, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 2u] = SliceVert(q2, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 3u] = SliceVert(q0, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 4u] = SliceVert(q2, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 5u] = SliceVert(q3, matF, liveS, peakS, 0.0, 0.0);
    } else {
      sliceVerts[base + 0u] = SliceVert(q0, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 1u] = SliceVert(q2, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 2u] = SliceVert(q1, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 3u] = SliceVert(q0, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 4u] = SliceVert(q3, matF, liveS, peakS, 0.0, 0.0);
      sliceVerts[base + 5u] = SliceVert(q2, matF, liveS, peakS, 0.0, 0.0);
    }
  }
}
`;

// 12. GPU Inertial Sweat & Saliva Droplets (6 storage buffers)
const PARTICLES_WGSL = COMMON_STRUCTS_WGSL + /* wgsl */ `
struct Particle {
  pos: vec3<f32>,
  life: f32,      // >0 = airborne flying droplet, 0 = resting on skin
  vel: vec3<f32>,
  size: f32,
  anchor: u32,    // surface node index
  kind: u32,      // 0 = sweat, 1 = saliva (from lips/mouth)
  seed: u32,
  pad: u32,
};

@group(0) @binding(0) var<uniform> P: SimParams;
@group(0) @binding(1) var<storage, read> nodes: array<NodeStatic>;
@group(0) @binding(2) var<storage, read> uBuf: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> vBuf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read> surfaceList: array<u32>;
@group(0) @binding(5) var<storage, read_write> particles: array<Particle>;
@group(0) @binding(6) var<storage, read> body: BodyState;

fn hash1(x_in: u32) -> f32 {
  var x = x_in;
  x ^= x >> 16u;
  x *= 0x7feb352du;
  x ^= x >> 15u;
  x *= 0x846ca68bu;
  x ^= x >> 16u;
  return f32(x & 0x00ffffffu) / 16777216.0;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= ${NUM_PARTICLES}u) { return; }
  var pt = particles[i];
  let fdt = P.sliceFlags.w; // simulated frame dt

  if (P.resetFlags.x != 0u) {
    let nSurf = max(1u, P.resetFlags.z);
    let anchor = surfaceList[i % nSurf];
    let ns = nodes[anchor];
    pt.anchor = anchor;
    pt.pos = ns.x0;
    pt.vel = vec3<f32>(0.0);
    pt.life = 0.0;
    pt.size = 0.00042 + hash1(i * 73u + 11u) * 0.00062;
    pt.kind = select(0u, 1u, abs(ns.x0.z + 0.038) < 0.018 && abs(ns.x0.x) < 0.032 && ns.x0.y > 0.068);
    pt.seed = i * 1664525u + 1013904223u;
    particles[i] = pt;
    return;
  }

  let anchor = pt.anchor;
  let ns = nodes[anchor];
  let nodePos = ns.x0 + uBuf[anchor].xyz;
  let nodeVel = vBuf[anchor].xyz;
  let nodeStrain = uBuf[anchor].w;

  if (pt.life > 0.0) {
    // Airborne droplet: gravity along -Z (model Z is up!) + air drag
    pt.vel.z -= 9.81 * fdt;
    pt.vel *= max(0.0, 1.0 - 1.8 * fdt);
    pt.pos += pt.vel * fdt;
    pt.life = max(0.0, pt.life - fdt * 1.45);
  } else {
    // Detach ONLY on sharp local impact snap; scale probability by fdt so 66x slow-mo emits the same crisp mist!
    let relSpeed = length(nodeVel - body.bones[0].vel.xyz);
    let r0 = hash1(pt.seed ^ u32(P.sliceFlags.z * 4096.0));
    let spawnProb = min(0.06, fdt * 28.0);
    let trigger = relSpeed > (3.2 + r0 * 2.5) && nodeStrain > 0.28 && r0 < spawnProb;
    if (trigger && fdt > 0.0) {
      let jitter = vec3<f32>(
        hash1(pt.seed + 17u) - 0.5,
        hash1(pt.seed + 31u) - 0.5,
        hash1(pt.seed + 53u) - 0.25
      );
      let outward = normalize(nodePos - body.bones[0].c.xyz);
      pt.pos = nodePos + outward * 0.003;
      pt.vel = nodeVel * (1.1 + r0 * 0.5) + outward * (0.65 + r0 * 0.85) + jitter * 0.65;
      pt.life = 0.42 + r0 * 0.45;
      pt.seed += 19937u;
    } else {
      pt.pos = nodePos;
    }
  }
  particles[i] = pt;
}
`;

// ============================================================================
// MAIN WEBGPU FEM FACTORY
// ============================================================================

export async function createWebGpuFem(device, binUrl) {
  const rawBuf = await fetchGzipBinary(binUrl);
  const A = parseBinaryAsset(rawBuf);
  const { N, T_all, T_live, X0, mass, nodeBone, nodeFixed, nodeColor, nodeSurface, tets, tetMat, tetTone } = A;

  const HEAVY = 2;

  // Identify pure brain nodes (all incident live tets are BRAIN) for exact brain COM shift telemetry.
  const isBrain = new Uint8Array(N).fill(1);
  const seen = new Uint8Array(N);
  for (let k = 0; k < T_live; k++) {
    const m = tetMat[k];
    for (let j = 0; j < 4; j++) {
      const ni = tets[k * 4 + j];
      seen[ni] = 1;
      if (m !== MAT.BRAIN) isBrain[ni] = 0;
    }
  }
  let brainM = 0;
  const brainRest = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    if (seen[i] && isBrain[i] && !nodeBone[i]) {
      brainM += mass[i];
      brainRest[0] += mass[i] * X0[i * 3];
      brainRest[1] += mass[i] * X0[i * 3 + 1];
      brainRest[2] += mass[i] * X0[i * 3 + 2];
    }
  }
  brainRest[0] /= brainM || 1;
  brainRest[1] /= brainM || 1;
  brainRest[2] /= brainM || 1;

  // 1. NodeStatic buffer (32 bytes per node)
  const nodeStaticBufData = new ArrayBuffer(N * 32);
  const nsF32 = new Float32Array(nodeStaticBufData);
  const nsU32 = new Uint32Array(nodeStaticBufData);
  const wInv = new Float32Array(N);
  const colorBuckets = Array.from({ length: 8 }, () => []);
  const surfaceEmitList = [];

  for (let i = 0; i < N; i++) {
    const isHeavy = nodeBone[i] >= 1 && nodeBone[i] <= HEAVY;
    const isFix = nodeFixed[i] !== 0;
    const invM = isFix || isHeavy ? 0 : 1 / Math.max(mass[i], 1e-6);
    wInv[i] = invM;
    const isBrainPure = seen[i] && isBrain[i] && !nodeBone[i];
    const flags = (isFix ? 1 : 0) | (nodeSurface[i] ? 2 : 0) | (isBrainPure ? 4 : 0);
    const o = i * 8;
    nsF32[o + 0] = X0[i * 3 + 0];
    nsF32[o + 1] = X0[i * 3 + 1];
    nsF32[o + 2] = X0[i * 3 + 2];
    nsF32[o + 3] = invM;
    nsF32[o + 4] = mass[i];
    nsU32[o + 5] = nodeBone[i];
    nsU32[o + 6] = flags;
    nsU32[o + 7] = 0;
    if (invM > 0) colorBuckets[nodeColor[i] & 7].push(i);
    // Sweat/saliva emitters: front & side face surface nodes (cheeks, jaw, lips, forehead)
    if (nodeSurface[i] && invM > 0 && X0[i * 3 + 2] > -0.105 && X0[i * 3 + 1] > -0.025) {
      surfaceEmitList.push(i);
    }
  }

  // 2. TetData buffer (80 bytes per tet = 20 floats/u32s) + CSR node->tet adjacency for live tets
  const tetBufData = new ArrayBuffer(T_all * 80);
  const tdF32 = new Float32Array(tetBufData);
  const tdU32 = new Uint32Array(tetBufData);
  const deg = new Uint32Array(N);

  for (let k = 0; k < T_all; k++) {
    const a = tets[k * 4 + 0], b = tets[k * 4 + 1], c = tets[k * 4 + 2], d = tets[k * 4 + 3];
    const ax = X0[a * 3], ay = X0[a * 3 + 1], az = X0[a * 3 + 2];
    const m00 = X0[b * 3] - ax, m10 = X0[b * 3 + 1] - ay, m20 = X0[b * 3 + 2] - az;
    const m01 = X0[c * 3] - ax, m11 = X0[c * 3 + 1] - ay, m21 = X0[c * 3 + 2] - az;
    const m02 = X0[d * 3] - ax, m12 = X0[d * 3 + 1] - ay, m22 = X0[d * 3 + 2] - az;
    const det = m00 * (m11 * m22 - m12 * m21) - m01 * (m10 * m22 - m12 * m20) + m02 * (m10 * m21 - m11 * m20);
    const id = 1 / (det || 1e-18);
    const d0 = (m11 * m22 - m12 * m21) * id, d1 = (m02 * m21 - m01 * m22) * id, d2 = (m01 * m12 - m02 * m11) * id;
    const d3 = (m12 * m20 - m10 * m22) * id, d4 = (m00 * m22 - m02 * m20) * id, d5 = (m02 * m10 - m00 * m12) * id;
    const d6 = (m10 * m21 - m11 * m20) * id, d7 = (m01 * m20 - m00 * m21) * id, d8 = (m00 * m11 - m01 * m10) * id;
    const vol = det / 6;
    const m = tetMat[k];
    const prop = MAT_PROPS[m] || MAT_PROPS[2];
    const o = k * 20;
    tdU32[o + 0] = a; tdU32[o + 1] = b; tdU32[o + 2] = c; tdU32[o + 3] = d;
    tdF32[o + 4] = d0; tdF32[o + 5] = d1; tdF32[o + 6] = d2; tdF32[o + 7] = vol;
    tdF32[o + 8] = d3; tdF32[o + 9] = d4; tdF32[o + 10] = d5; tdF32[o + 11] = prop[0];
    tdF32[o + 12] = d6; tdF32[o + 13] = d7; tdF32[o + 14] = d8; tdF32[o + 15] = prop[1];
    tdF32[o + 16] = prop[3]; tdF32[o + 17] = m; tdF32[o + 18] = tetTone[k]; tdF32[o + 19] = 1.0;

    if (k < T_live) {
      deg[a]++; deg[b]++; deg[c]++; deg[d]++;
    }
  }

  // Pack adjOffs (N+1) + adjItems (T_live*4) + colorLists (sum of 8 buckets) into ONE u32 buffer!
  const adjOffs = new Uint32Array(N + 1);
  for (let i = 0; i < N; i++) adjOffs[i + 1] = adjOffs[i] + deg[i];
  const adjItemsLen = adjOffs[N];
  const colorOffsets = new Uint32Array(8);
  const colorCounts = new Uint32Array(8);
  let colorTotal = 0;
  for (let c = 0; c < 8; c++) {
    colorOffsets[c] = colorTotal;
    colorCounts[c] = colorBuckets[c].length;
    colorTotal += colorCounts[c];
  }
  const adjItemsBase = N + 1;
  const colorListBase = adjItemsBase + adjItemsLen;
  const adjPacked = new Uint32Array(colorListBase + colorTotal);
  adjPacked.set(adjOffs, 0);
  const cursor = new Uint32Array(adjOffs);
  for (let k = 0; k < T_live; k++) {
    for (let j = 0; j < 4; j++) {
      const ni = tets[k * 4 + j];
      adjPacked[adjItemsBase + cursor[ni]++] = (k << 2) | j;
    }
  }
  for (let c = 0; c < 8; c++) {
    adjPacked.set(colorBuckets[c], colorListBase + colorOffsets[c]);
  }

  // 3. Bones (1..9) static inertia & node id lists + adjacent tissue mass
  const bonesMeta = [];
  const allBoneNodeIds = [];
  const adjSets = [new Set(), new Set()];
  for (let k = 0; k < T_live; k++) {
    for (let j = 0; j < 4; j++) {
      const ni = tets[k * 4 + j];
      const bj = nodeBone[ni];
      if (bj >= 1 && bj <= HEAVY && !nodeFixed[ni]) {
        for (let q = 0; q < 4; q++) {
          const nj = tets[k * 4 + q];
          if (wInv[nj] > 0) adjSets[bj - 1].add(nj);
        }
      }
    }
  }

  const boneStatBufData = new ArrayBuffer(9 * 80); // 9 * 5 * vec4 = 720 bytes
  const bsF32 = new Float32Array(boneStatBufData);
  const bsU32 = new Uint32Array(boneStatBufData);

  for (let b = 1; b <= 9; b++) {
    const ids = [];
    for (let i = 0; i < N; i++) if (nodeBone[i] === b && !nodeFixed[i]) ids.push(i);
    let M = 0;
    const c0 = [0, 0, 0];
    for (const i of ids) {
      M += mass[i];
      c0[0] += mass[i] * X0[i * 3];
      c0[1] += mass[i] * X0[i * 3 + 1];
      c0[2] += mass[i] * X0[i * 3 + 2];
    }
    c0[0] /= M || 1; c0[1] /= M || 1; c0[2] /= M || 1;
    let i00 = 0, i01 = 0, i02 = 0, i11 = 0, i12 = 0, i22 = 0;
    for (const i of ids) {
      const m = mass[i];
      const qx = X0[i * 3] - c0[0], qy = X0[i * 3 + 1] - c0[1], qz = X0[i * 3 + 2] - c0[2];
      i00 += m * (qy * qy + qz * qz);
      i11 += m * (qx * qx + qz * qz);
      i22 += m * (qx * qx + qy * qy);
      i01 -= m * qx * qy; i02 -= m * qx * qz; i12 -= m * qy * qz;
    }
    const det = i00 * (i11 * i22 - i12 * i12) - i01 * (i01 * i22 - i12 * i02) + i02 * (i01 * i12 - i11 * i02) || 1;
    const Iinv = [
      (i11 * i22 - i12 * i12) / det, (i02 * i12 - i01 * i22) / det, (i01 * i12 - i02 * i11) / det,
      (i02 * i12 - i01 * i22) / det, (i00 * i22 - i02 * i02) / det, (i01 * i02 - i00 * i12) / det,
      (i01 * i12 - i02 * i11) / det, (i01 * i02 - i00 * i12) / det, (i00 * i11 - i01 * i01) / det,
    ];
    let Madj = 0;
    if (b <= HEAVY) for (const i of adjSets[b - 1]) Madj += mass[i];
    const start = allBoneNodeIds.length;
    for (const i of ids) allBoneNodeIds.push(i);
    bonesMeta.push({ b, c0, M, Madj, start, count: ids.length });

    const o = (b - 1) * 20;
    bsF32[o + 0] = c0[0]; bsF32[o + 1] = c0[1]; bsF32[o + 2] = c0[2]; bsF32[o + 3] = M || 1;
    bsF32[o + 4] = Iinv[0]; bsF32[o + 5] = Iinv[1]; bsF32[o + 6] = Iinv[2]; bsF32[o + 7] = Madj;
    bsF32[o + 8] = Iinv[3]; bsF32[o + 9] = Iinv[4]; bsF32[o + 10] = Iinv[5]; bsF32[o + 11] = 0;
    bsF32[o + 12] = Iinv[6]; bsF32[o + 13] = Iinv[7]; bsF32[o + 14] = Iinv[8]; bsF32[o + 15] = 0;
    bsU32[o + 16] = start; bsU32[o + 17] = ids.length; bsU32[o + 18] = b <= HEAVY ? 1 : 0; bsU32[o + 19] = b;
  }
  // Tuck exact brainRest COM into unused .w slots of boneStat[1..2] for finalizeTelemetry shader.
  bsF32[1 * 20 + 11] = brainRest[0];
  bsF32[1 * 20 + 15] = brainRest[1];
  bsF32[2 * 20 + 7] = brainRest[2];

  // 4. Skull <-> Mandible joint springs (TMJ cartilage, tooth occlusion, soft masseter/jaw tissue)
  const EP = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
  const jointMap = new Map();
  for (let k = 0; k < T_live; k++) {
    let free = 0;
    for (let j = 0; j < 4; j++) if (wInv[tets[k * 4 + j]] > 0) free++;
    if (free) continue;
    const m = tetMat[k];
    for (const [p, q] of EP) {
      const i = tets[k * 4 + p], j = tets[k * 4 + q];
      const bi = nodeBone[i], bj = nodeBone[j];
      if (nodeFixed[i] || nodeFixed[j] || bi === bj || bi > HEAVY || bj > HEAVY || !bi || !bj) continue;
      const lo = bi === 1 ? i : j, hi = bi === 1 ? j : i;
      const key = lo * 65536 + hi;
      const cur = jointMap.get(key) || { i: lo, j: hi, mat: 0 };
      const rank = (mm) => (mm === MAT.DISC ? 3 : mm === MAT.OCCL ? 2 : mm ? 1 : 0);
      if (rank(m) > rank(cur.mat)) cur.mat = m;
      jointMap.set(key, cur);
    }
  }
  // Subsample slightly if > 320 joints so single-workgroup solveJoints stays ultra-fast (< 0.04 ms)
  let jointsArr = [...jointMap.values()];
  if (jointsArr.length > 360) {
    const stride = Math.ceil(jointsArr.length / 360);
    jointsArr = jointsArr.filter((_, idx) => idx % stride === 0);
  }
  const nJoints = jointsArr.length;
  const jointBufData = new ArrayBuffer(Math.max(1, nJoints) * 32);
  const jU32 = new Uint32Array(jointBufData);
  const jF32 = new Float32Array(jointBufData);
  const jointScale = Math.max(1, nJoints / 18);
  for (let k = 0; k < nJoints; k++) {
    const e = jointsArr[k];
    const L = Math.hypot(
      X0[e.i * 3] - X0[e.j * 3],
      X0[e.i * 3 + 1] - X0[e.j * 3 + 1],
      X0[e.i * 3 + 2] - X0[e.j * 3 + 2]
    );
    // Scale compliance by joint count so total TMJ / bite stiffness matches 12 mm reference!
    const aBase =
      e.mat === MAT.OCCL
        ? jointScale / 2.2e6
        : jointScale / (0.7 * (e.mat === MAT.DISC ? 2.4e6 : 6.0e4) * Math.max(L, 0.003));
    const o = k * 8;
    jU32[o + 0] = e.i; jU32[o + 1] = e.j; jU32[o + 2] = e.mat; jU32[o + 3] = 0;
    jF32[o + 4] = L; jF32[o + 5] = aBase; jF32[o + 6] = 0; jF32[o + 7] = 0;
  }

  // 5. Display mesh embedding input buffers (Skin & Brain) + Bone static buffers
  function buildEmbedIn(restPos, tetIds, bary, paintArr, fixedPaint) {
    const nv = restPos.length / 3;
    const ab = new ArrayBuffer(nv * 32);
    const f32 = new Float32Array(ab);
    const u32 = new Uint32Array(ab);
    for (let i = 0; i < nv; i++) {
      const o = i * 8;
      f32[o + 0] = restPos[i * 3 + 0];
      f32[o + 1] = restPos[i * 3 + 1];
      f32[o + 2] = restPos[i * 3 + 2];
      u32[o + 3] = tetIds[i];
      f32[o + 4] = bary[i * 3 + 0];
      f32[o + 5] = bary[i * 3 + 1];
      f32[o + 6] = bary[i * 3 + 2];
      f32[o + 7] = paintArr ? paintArr[i] : fixedPaint;
    }
    return ab;
  }

  const skinEmbedInData = buildEmbedIn(A.skinPos, A.skinTet, A.skinBary, A.skinPaint, 0);
  const brainEmbedInData = buildEmbedIn(A.brainPos, A.brainTet, A.brainBary, null, 9);
  const skinIdxU32 = Uint32Array.from(A.skinIdx);
  const brainIdxU32 = Uint32Array.from(A.brainIdx);
  const boneIdxU32 = Uint32Array.from(A.boneIdx);
  const boneNorm = computeStaticNormals(A.bonePos, A.boneIdx);
  // Bone vertex buffer: 8 floats per vert (pos3, part1, norm3, tooth1) = 32 bytes
  const boneVertData = new Float32Array(A.nBoneV * 8);
  for (let i = 0; i < A.nBoneV; i++) {
    const o = i * 8;
    boneVertData[o + 0] = A.bonePos[i * 3 + 0];
    boneVertData[o + 1] = A.bonePos[i * 3 + 1];
    boneVertData[o + 2] = A.bonePos[i * 3 + 2];
    boneVertData[o + 3] = A.bonePart[i];
    boneVertData[o + 4] = boneNorm[i * 3 + 0];
    boneVertData[o + 5] = boneNorm[i * 3 + 1];
    boneVertData[o + 6] = boneNorm[i * 3 + 2];
    boneVertData[o + 7] = A.boneTooth[i];
  }
  const boneNodeMapU32 = Uint32Array.from(A.boneNode);

  // Helper to create & upload GPU buffer
  const mkBuf = (dataOrSize, usage) => {
    const isNum = typeof dataOrSize === "number";
    const size = Math.max(16, ((isNum ? dataOrSize : dataOrSize.byteLength) + 15) & ~15);
    const buf = device.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST });
    if (!isNum) {
      const src = ArrayBuffer.isView(dataOrSize)
        ? new Uint8Array(dataOrSize.buffer, dataOrSize.byteOffset, dataOrSize.byteLength)
        : new Uint8Array(dataOrSize);
      device.queue.writeBuffer(buf, 0, src);
    }
    return buf;
  };

  const ST = GPUBufferUsage.STORAGE;
  const VTX = GPUBufferUsage.VERTEX;
  const IDX = GPUBufferUsage.INDEX;
  const UNI = GPUBufferUsage.UNIFORM;
  const SRC = GPUBufferUsage.COPY_SRC;
  const IND = GPUBufferUsage.INDIRECT;

  // Buffers
  const paramsBuf = mkBuf(176, UNI);
  const nodeStaticBuf = mkBuf(nodeStaticBufData, ST);
  const tetDataBuf = mkBuf(tetBufData, ST);
  const adjBuf = mkBuf(adjPacked, ST);
  const boneStatBuf = mkBuf(boneStatBufData, ST);
  const boneNodeIdsBuf = mkBuf(Uint32Array.from(allBoneNodeIds), ST);
  const jointBuf = mkBuf(jointBufData, ST);

  const uBuf = mkBuf(N * 16, ST);
  const uPrevBuf = mkBuf(N * 16, ST);
  const vBuf = mkBuf(N * 16, ST);
  const accumBuf = mkBuf(64 * 4, ST);

  // BodyState size: 9 * BoneDyn(11*16=176) + 2 * GloveDyn(5*16=80) + 3 * vec4(48) = 1584 + 160 + 48 = 1792 bytes!
  const BODY_BYTES = 9 * 176 + 2 * 80 + 48;
  const bodyBuf = mkBuf(BODY_BYTES, ST | SRC);
  const bodyReadBufs = [
    device.createBuffer({ size: BODY_BYTES, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
    device.createBuffer({ size: BODY_BYTES, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }),
  ];

  const tetStrainBuf = mkBuf(T_live * 8, ST);
  const nodeAccumBuf = mkBuf(N * 16, ST);
  const nodeExtraBuf = mkBuf(N * 8, ST);
  const telAccumBuf = mkBuf(16 * 4, ST);

  // Display GPU buffers (zero-copy STORAGE | VERTEX!)
  const skinEmbedInBuf = mkBuf(skinEmbedInData, ST);
  const skinVertsBuf = mkBuf(A.nSkinV * 64, ST | VTX);
  const skinNormAccumBuf = mkBuf(A.nSkinV * 12, ST);
  const skinIdxBuf = mkBuf(skinIdxU32, ST | IDX);

  const brainEmbedInBuf = mkBuf(brainEmbedInData, ST);
  const brainVertsBuf = mkBuf(A.nBrainV * 64, ST | VTX);
  const brainNormAccumBuf = mkBuf(A.nBrainV * 12, ST);
  const brainIdxBuf = mkBuf(brainIdxU32, ST | IDX);

  const boneVertBuf = mkBuf(boneVertData, VTX);
  const boneIdxBuf = mkBuf(boneIdxU32, IDX);
  const boneNodeMapBuf = mkBuf(boneNodeMapU32, ST);
  const boneLoadBuf = mkBuf(A.nBoneV * 4, ST | VTX);

  // Live Cross-Section buffers
  const sliceVertsBuf = mkBuf(MAX_SLICE_VERTS * 32, ST | VTX);
  const sliceIndirectBuf = mkBuf(16, ST | IND);

  // Sweat & Saliva GPU Particle buffers
  const surfaceListBuf = mkBuf(Uint32Array.from(surfaceEmitList.length ? surfaceEmitList : [0]), ST);
  const particlesBuf = mkBuf(NUM_PARTICLES * 48, ST | VTX);

  // Compile compute pipelines
  const mkPipe = (code, label) =>
    device.createComputePipeline({
      label,
      layout: "auto",
      compute: { module: device.createShaderModule({ label, code }), entryPoint: "main" },
    });

  const pPredict = mkPipe(PREDICT_WGSL, "predict");
  const pPredictBodies = mkPipe(PREDICT_BODIES_WGSL, "predictBodies");
  const pSyncHeavy = mkPipe(SYNC_HEAVY_WGSL, "syncHeavy");
  const pGloveContact = mkPipe(GLOVE_CONTACT_WGSL, "gloveContact");
  const pVbd = mkPipe(VBD_COLOR_WGSL, "vbdColor");
  const pCollect = mkPipe(COLLECT_IMPULSES_WGSL, "collectImpulses");
  const pRigidJoints = mkPipe(SOLVE_RIGID_JOINTS_WGSL, "solveRigidJoints");
  const pFinishBodies = mkPipe(FINISH_BODIES_WGSL, "finishBodies");
  const pFinishNodes = mkPipe(FINISH_NODES_WGSL, "finishNodes");
  const pClearMeasure = mkPipe(CLEAR_MEASURE_WGSL, "clearMeasure");
  const pMeasureTets = mkPipe(MEASURE_TETS_WGSL, "measureTets");
  const pMeasureNodes = mkPipe(MEASURE_NODES_WGSL, "measureNodes");
  const pFinalizeTel = mkPipe(FINALIZE_TELEMETRY_WGSL, "finalizeTel");
  const pEmbed = mkPipe(EMBED_MESH_WGSL, "embedMesh");
  const pAccumNorm = mkPipe(ACCUM_NORMALS_WGSL, "accumNormals");
  const pNormNorm = mkPipe(NORMALIZE_NORMALS_WGSL, "normNormals");
  const pBoneLoad = mkPipe(BONE_LOAD_WGSL, "boneLoad");
  const pSlice = mkPipe(SLICE_TETS_WGSL, "sliceTets");
  const pParticles = mkPipe(PARTICLES_WGSL, "particles");

  const mkBG = (pipe, bufs) =>
    device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: bufs.map((buffer, binding) => ({ binding, resource: { buffer } })),
    });

  // For VBD color passes we need 8 separate small uniform buffers (one per color) so all 8 colors
  // can be dispatched inside a single command encoder without overwriting uniforms mid-encoder!
  // Plus separate param buffers for contact/free substep and embed (skin/brain)!
  const colorParamsBufs = Array.from({ length: 8 }, () => mkBuf(176, UNI));
  const skinEmbedParamsBuf = mkBuf(176, UNI);
  const skinNormParamsBuf = mkBuf(176, UNI);
  const brainEmbedParamsBuf = mkBuf(176, UNI);
  const brainNormParamsBuf = mkBuf(176, UNI);

  const bgPredict = mkBG(pPredict, [paramsBuf, nodeStaticBuf, uBuf, uPrevBuf, vBuf, accumBuf]);
  const bgPredictBodies = mkBG(pPredictBodies, [paramsBuf, bodyBuf]);
  const bgSyncHeavy = mkBG(pSyncHeavy, [paramsBuf, nodeStaticBuf, boneStatBuf, bodyBuf, uBuf]);
  const bgGloveContact = mkBG(pGloveContact, [paramsBuf, nodeStaticBuf, uBuf, bodyBuf, accumBuf]);
  const bgVbd = colorParamsBufs.map((cb) =>
    mkBG(pVbd, [cb, nodeStaticBuf, uBuf, uPrevBuf, vBuf, tetDataBuf, adjBuf, bodyBuf])
  );
  const bgCollect = mkBG(pCollect, [paramsBuf, nodeStaticBuf, uBuf, uPrevBuf, tetDataBuf, adjBuf, bodyBuf, accumBuf]);
  const bgRigidJoints = mkBG(pRigidJoints, [paramsBuf, boneStatBuf, bodyBuf, accumBuf, nodeStaticBuf, uBuf, jointBuf, boneNodeIdsBuf]);
  const bgFinishBodies = mkBG(pFinishBodies, [paramsBuf, boneStatBuf, bodyBuf]);
  const bgFinishNodes = mkBG(pFinishNodes, [paramsBuf, nodeStaticBuf, boneStatBuf, bodyBuf, uBuf, uPrevBuf, vBuf]);
  const bgClearMeasure = mkBG(pClearMeasure, [paramsBuf, nodeAccumBuf, telAccumBuf]);
  const bgMeasureTets = mkBG(pMeasureTets, [paramsBuf, uBuf, tetDataBuf, tetStrainBuf, nodeAccumBuf, telAccumBuf]);
  const bgMeasureNodes = mkBG(pMeasureNodes, [paramsBuf, nodeStaticBuf, uBuf, uPrevBuf, vBuf, nodeAccumBuf, nodeExtraBuf, telAccumBuf]);
  const bgFinalizeTel = mkBG(pFinalizeTel, [boneStatBuf, telAccumBuf, bodyBuf]);

  const bgSkinEmbed = mkBG(pEmbed, [skinEmbedParamsBuf, skinEmbedInBuf, tetDataBuf, uBuf, uPrevBuf, nodeExtraBuf, skinVertsBuf, skinNormAccumBuf]);
  const bgSkinAccumN = mkBG(pAccumNorm, [skinNormParamsBuf, skinVertsBuf, skinIdxBuf, skinNormAccumBuf]);
  const bgSkinNormN = mkBG(pNormNorm, [skinEmbedParamsBuf, skinNormAccumBuf, skinVertsBuf]);

  const bgBrainEmbed = mkBG(pEmbed, [brainEmbedParamsBuf, brainEmbedInBuf, tetDataBuf, uBuf, uPrevBuf, nodeExtraBuf, brainVertsBuf, brainNormAccumBuf]);
  const bgBrainAccumN = mkBG(pAccumNorm, [brainNormParamsBuf, brainVertsBuf, brainIdxBuf, brainNormAccumBuf]);
  const bgBrainNormN = mkBG(pNormNorm, [brainEmbedParamsBuf, brainNormAccumBuf, brainVertsBuf]);

  const bgBoneLoad = mkBG(pBoneLoad, [paramsBuf, boneNodeMapBuf, nodeExtraBuf, boneLoadBuf]);
  const bgSlice = mkBG(pSlice, [paramsBuf, nodeStaticBuf, uBuf, uPrevBuf, tetDataBuf, tetStrainBuf, sliceVertsBuf, sliceIndirectBuf]);
  const bgParticles = mkBG(pParticles, [paramsBuf, nodeStaticBuf, uBuf, vBuf, surfaceListBuf, particlesBuf, bodyBuf]);

  // CPU-side mirror of simulation parameters & telemetry
  const P = {
    neckTone: 7.5,
    limp: 1.0,
    discLimp: 1.0,
    headDamp: 14.0,
    // Resolution-scaled per-node glove contact stiffness (6 mm has ~6x more nodes in glove volume than 12 mm)
    kContact: 1.6e4,
    viscScale: 1.15,
    swellRate: 0.06,
    peakDecay: 0.9985,
  };

  // CPU-side mirror of telemetry (updated asynchronously from GPU without ever stalling!)
  const bones = bonesMeta.map((bm) => ({
    c0: bm.c0.slice(),
    c: bm.c0.slice(),
    vel: [0, 0, 0],
    acc: [0, 0, 0],
    quat: [0, 0, 0, 1],
    R: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    om: [0, 0, 0],
    angle: 0,
  }));

  const gloves = [0, 1].map(() => ({
    r: 0.06,
    w: 0.5,
    p: [0, 0.4, -0.1],
    v: [0, 0, 0],
    f: [0, 0, 0],
    force: 0,
    peakForce: 0,
    active: false,
    dir: [0, -1, 0],
    peakPen: 0,
    epoch: 0,
    dirtyUpload: false,
  }));

  const stats = { minJ: 1, inverted: 0, ke: 0, skullG: 0, jawMm: 0, brainMm: 0, brainShift: [0, 0, 0], jawShift: [0, 0, 0] };

  const paramsAB = new ArrayBuffer(176);
  const pF32 = new Float32Array(paramsAB);
  const pU32 = new Uint32Array(paramsAB);

  function fillParams(dt, opts = {}) {
    pF32[0] = dt;
    pF32[1] = 1 / dt;
    pF32[2] = 1 / (dt * dt);
    pF32[3] = Math.max(0, 1 - 1.5 * dt);
    pF32[4] = P.neckTone;
    pF32[5] = P.limp;
    pF32[6] = P.discLimp;
    pF32[7] = P.headDamp;
    pF32[8] = P.kContact;
    pF32[9] = opts.viscScale ?? P.viscScale;
    pF32[10] = P.swellRate;
    pF32[11] = opts.peakDecay ?? P.peakDecay;

    pU32[12] = N;
    pU32[13] = T_live;
    pU32[14] = T_all;
    pU32[15] = nJoints;

    pU32[16] = opts.colorOffset ?? 0;
    pU32[17] = opts.colorCount ?? 0;
    pU32[18] = adjItemsBase;
    pU32[19] = colorListBase;

    pU32[20] = 0;
    pU32[21] = 0;
    pU32[22] = 0;
    pU32[23] = A.nSkinV;

    pU32[24] = A.nSkinT;
    pU32[25] = A.nBrainV;
    pU32[26] = A.nBrainT;
    pU32[27] = A.nBoneV;

    const sn = opts.sliceNormal || [1, 0, 0];
    pF32[28] = sn[0]; pF32[29] = sn[1]; pF32[30] = sn[2]; pF32[31] = opts.sliceOffset ?? 0;
    pF32[32] = opts.sliceActive ? 1 : 0;
    pF32[33] = opts.peakMode ? 1 : 0;
    pF32[34] = opts.time ?? 0;
    pF32[35] = opts.frameDt ?? 0;

    pU32[36] = opts.particleReset ? 1 : 0;
    pU32[37] = opts.clearPeak ? 1 : 0;
    pU32[38] = surfaceEmitList.length;
    pU32[39] = 0;
  }

  function writeRestBodyState() {
    const ab = new ArrayBuffer(BODY_BYTES);
    const f = new Float32Array(ab);
    for (let b = 0; b < 9; b++) {
      const o = b * 44; // 176 bytes / 4
      const c0 = bonesMeta[b].c0;
      f[o + 0] = c0[0]; f[o + 1] = c0[1]; f[o + 2] = c0[2]; f[o + 3] = 0;
      f[o + 4] = c0[0]; f[o + 5] = c0[1]; f[o + 6] = c0[2]; f[o + 7] = 0;
      // vel (8..11), acc (12..15) = 0
      f[o + 16] = 0; f[o + 17] = 0; f[o + 18] = 0; f[o + 19] = 1; // quat
      f[o + 20] = 0; f[o + 21] = 0; f[o + 22] = 0; f[o + 23] = 1; // qPrev
      f[o + 24] = 1; f[o + 25] = 0; f[o + 26] = 0; f[o + 27] = 0; // r0
      f[o + 28] = 0; f[o + 29] = 1; f[o + 30] = 0; f[o + 31] = 0; // r1
      f[o + 32] = 0; f[o + 33] = 0; f[o + 34] = 1; f[o + 35] = 0; // r2
    }
    const gBase = (9 * 176) / 4;
    for (let g = 0; g < 2; g++) {
      const o = gBase + g * 20;
      const gl = gloves[g];
      f[o + 0] = gl.p[0]; f[o + 1] = gl.p[1]; f[o + 2] = gl.p[2]; f[o + 3] = gl.r;
      f[o + 4] = gl.p[0]; f[o + 5] = gl.p[1]; f[o + 6] = gl.p[2]; f[o + 7] = gl.w;
      f[o + 8] = 0; f[o + 9] = 0; f[o + 10] = 0; f[o + 11] = 0;
    }
    device.queue.writeBuffer(bodyBuf, 0, ab);
  }

  function uploadGloveState(g) {
    const gl = gloves[g];
    const data = new Float32Array([
      gl.p[0], gl.p[1], gl.p[2], gl.r,
      gl.p[0], gl.p[1], gl.p[2], gl.w,
      gl.v[0], gl.v[1], gl.v[2], gl.active ? 1 : 0,
      gl.f[0], gl.f[1], gl.f[2], gl.force,
      gl.dir[0], gl.dir[1], gl.dir[2], gl.peakForce,
    ]);
    device.queue.writeBuffer(bodyBuf, 9 * 176 + g * 80, data);
    gl.dirtyUpload = false;
  }

  let readSlot = 0;
  const readPending = [false, false];
  let clearPeakNext = false;
  let resetParticlesNext = true;

  function reset() {
    const z4 = new Float32Array(N * 4);
    device.queue.writeBuffer(uBuf, 0, z4);
    device.queue.writeBuffer(uPrevBuf, 0, z4);
    device.queue.writeBuffer(vBuf, 0, z4);
    device.queue.writeBuffer(tetStrainBuf, 0, new Float32Array(T_live * 2));
    device.queue.writeBuffer(nodeExtraBuf, 0, new Float32Array(N * 2));
    device.queue.writeBuffer(boneLoadBuf, 0, new Float32Array(A.nBoneV));
    for (let b = 0; b < 9; b++) {
      bones[b].c = bones[b].c0.slice();
      bones[b].vel = [0, 0, 0]; bones[b].acc = [0, 0, 0];
      bones[b].quat = [0, 0, 0, 1];
      bones[b].R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      bones[b].om = [0, 0, 0]; bones[b].angle = 0;
    }
    for (const gl of gloves) {
      gl.active = false; gl.force = 0; gl.f = [0, 0, 0]; gl.v = [0, 0, 0]; gl.peakPen = 0;
    }
    stats.minJ = 1; stats.inverted = 0; stats.ke = 0; stats.skullG = 0; stats.jawMm = 0; stats.brainMm = 0;
    writeRestBodyState();
    clearPeakNext = true;
    resetParticlesNext = true;
    // Run one zero-step embed so display buffers are initialized immediately
    runPostFrame({ dt: 0.00025, frameDt: 0, time: 0, sliceActive: false, sliceNormal: [1, 0, 0], sliceOffset: 0, peakMode: false, readback: false });
  }

  function clearPeakMemory() {
    clearPeakNext = true;
  }

  function freeze() {
    device.queue.writeBuffer(vBuf, 0, new Float32Array(N * 4)); // Note: keeps swelling clear only on full reset; here ok if sleep
  }

  // Run `numSubsteps` full VBD+Rigid+Joints substeps + post-frame embed/normals/slice/particles in ONE GPU submission!
  function stepBatch(numSubsteps, dt, opts = {}) {
    for (let g = 0; g < 2; g++) {
      if (gloves[g].dirtyUpload) uploadGloveState(g);
    }

    // Write shared params + 8 color params before encoding
    fillParams(dt, {
      ...opts,
      particleReset: resetParticlesNext,
      clearPeak: clearPeakNext,
    });
    device.queue.writeBuffer(paramsBuf, 0, paramsAB);
    for (let c = 0; c < 8; c++) {
      pU32[16] = colorOffsets[c];
      pU32[17] = colorCounts[c];
      device.queue.writeBuffer(colorParamsBufs[c], 0, paramsAB);
    }

    // Embed & normal params
    fillParams(dt, { ...opts, colorCount: A.nSkinV, viscScale: 1.25 });
    device.queue.writeBuffer(skinEmbedParamsBuf, 0, paramsAB);
    pU32[17] = A.nSkinT;
    device.queue.writeBuffer(skinNormParamsBuf, 0, paramsAB);

    fillParams(dt, { ...opts, colorCount: A.nBrainV, viscScale: 3.2 });
    device.queue.writeBuffer(brainEmbedParamsBuf, 0, paramsAB);
    pU32[17] = A.nBrainT;
    device.queue.writeBuffer(brainNormParamsBuf, 0, paramsAB);

    // Reset indirect draw count for slice before pass
    const initIndirect = new Uint32Array([0, 1, 0, 0]);
    device.queue.writeBuffer(sliceIndirectBuf, 0, initIndirect);

    const enc = device.createCommandEncoder({ label: "femStepBatch" });
    const pass = enc.beginComputePass({ label: "femCompute" });

    const wgN = Math.ceil(N / 64);
    const wgTlive = Math.ceil(T_live / 64);
    const wgTall = Math.ceil(T_all / 64);
    const vbdIters = opts.vbdIters ?? 2;

    for (let s = 0; s < numSubsteps; s++) {
      pass.setPipeline(pPredict);
      pass.setBindGroup(0, bgPredict);
      pass.dispatchWorkgroups(wgN);

      pass.setPipeline(pPredictBodies);
      pass.setBindGroup(0, bgPredictBodies);
      pass.dispatchWorkgroups(1);

      pass.setPipeline(pSyncHeavy);
      pass.setBindGroup(0, bgSyncHeavy);
      pass.dispatchWorkgroups(wgN);

      // 1. Glove contact BEFORE VBD so gloves feel true reaction force & rebound naturally!
      pass.setPipeline(pGloveContact);
      pass.setBindGroup(0, bgGloveContact);
      pass.dispatchWorkgroups(wgN);

      // 2. 8-color VBD soft-tissue solve (2 iters during ultra slow-mo contact -> crisp cheek compression!)
      pass.setPipeline(pVbd);
      for (let it = 0; it < vbdIters; it++) {
        for (let c = 0; c < 8; c++) {
          if (colorCounts[c] === 0) continue;
          pass.setBindGroup(0, bgVbd[c]);
          pass.dispatchWorkgroups(Math.ceil(colorCounts[c] / 64));
        }
      }

      // 3. Gather tissue impulses onto skull & mandible, solve rigid bodies + TMJ/tooth joints + C1..C7!
      pass.setPipeline(pCollect);
      pass.setBindGroup(0, bgCollect);
      pass.dispatchWorkgroups(wgN);

      pass.setPipeline(pRigidJoints);
      pass.setBindGroup(0, bgRigidJoints);
      pass.dispatchWorkgroups(1);

      pass.setPipeline(pFinishBodies);
      pass.setBindGroup(0, bgFinishBodies);
      pass.dispatchWorkgroups(1);

      pass.setPipeline(pFinishNodes);
      pass.setBindGroup(0, bgFinishNodes);
      pass.dispatchWorkgroups(wgN);
    }

    // Post-frame measure, zero-copy embedding, GPU normals, bone load, slice & sweat particles!
    pass.setPipeline(pClearMeasure);
    pass.setBindGroup(0, bgClearMeasure);
    pass.dispatchWorkgroups(wgN);

    pass.setPipeline(pMeasureTets);
    pass.setBindGroup(0, bgMeasureTets);
    pass.dispatchWorkgroups(wgTlive);

    pass.setPipeline(pMeasureNodes);
    pass.setBindGroup(0, bgMeasureNodes);
    pass.dispatchWorkgroups(wgN);

    pass.setPipeline(pFinalizeTel);
    pass.setBindGroup(0, bgFinalizeTel);
    pass.dispatchWorkgroups(1);

    // Skin embed + normals
    pass.setPipeline(pEmbed);
    pass.setBindGroup(0, bgSkinEmbed);
    pass.dispatchWorkgroups(Math.ceil(A.nSkinV / 64));
    pass.setPipeline(pAccumNorm);
    pass.setBindGroup(0, bgSkinAccumN);
    pass.dispatchWorkgroups(Math.ceil(A.nSkinT / 64));
    pass.setPipeline(pNormNorm);
    pass.setBindGroup(0, bgSkinNormN);
    pass.dispatchWorkgroups(Math.ceil(A.nSkinV / 64));

    // Brain embed + normals
    pass.setPipeline(pEmbed);
    pass.setBindGroup(0, bgBrainEmbed);
    pass.dispatchWorkgroups(Math.ceil(A.nBrainV / 64));
    pass.setPipeline(pAccumNorm);
    pass.setBindGroup(0, bgBrainAccumN);
    pass.dispatchWorkgroups(Math.ceil(A.nBrainT / 64));
    pass.setPipeline(pNormNorm);
    pass.setBindGroup(0, bgBrainNormN);
    pass.dispatchWorkgroups(Math.ceil(A.nBrainV / 64));

    // Bone heat load
    pass.setPipeline(pBoneLoad);
    pass.setBindGroup(0, bgBoneLoad);
    pass.dispatchWorkgroups(Math.ceil(A.nBoneV / 64));

    // Live cross-section slice across ALL 168k tets (when active)
    if (opts.sliceActive) {
      pass.setPipeline(pSlice);
      pass.setBindGroup(0, bgSlice);
      pass.dispatchWorkgroups(wgTall);
    }

    // Inertial sweat & saliva particles
    pass.setPipeline(pParticles);
    pass.setBindGroup(0, bgParticles);
    pass.dispatchWorkgroups(Math.ceil(NUM_PARTICLES / 64));

    pass.end();

    // Non-blocking double-buffered async telemetry readback (only 1.79 KB!)
    let copySlot = -1;
    if (opts.readback !== false && !readPending[readSlot]) {
      copySlot = readSlot;
      readSlot = 1 - readSlot;
      enc.copyBufferToBuffer(bodyBuf, 0, bodyReadBufs[copySlot], 0, BODY_BYTES);
    }

    device.queue.submit([enc.finish()]);
    resetParticlesNext = false;
    clearPeakNext = false;

    if (copySlot >= 0) {
      readPending[copySlot] = true;
      const snapEpoch = [gloves[0].epoch, gloves[1].epoch];
      const rb = bodyReadBufs[copySlot];
      rb.mapAsync(GPUMapMode.READ).then(() => {
        const f = new Float32Array(rb.getMappedRange());
        for (let b = 0; b < 9; b++) {
          const o = b * 44;
          const B = bones[b];
          B.c[0] = f[o + 0]; B.c[1] = f[o + 1]; B.c[2] = f[o + 2]; B.angle = f[o + 3];
          B.vel[0] = f[o + 8]; B.vel[1] = f[o + 9]; B.vel[2] = f[o + 10];
          B.acc[0] = f[o + 12]; B.acc[1] = f[o + 13]; B.acc[2] = f[o + 14];
          B.quat[0] = f[o + 16]; B.quat[1] = f[o + 17]; B.quat[2] = f[o + 18]; B.quat[3] = f[o + 19];
          B.R[0] = f[o + 24]; B.R[1] = f[o + 25]; B.R[2] = f[o + 26];
          B.R[3] = f[o + 28]; B.R[4] = f[o + 29]; B.R[5] = f[o + 30];
          B.R[6] = f[o + 32]; B.R[7] = f[o + 33]; B.R[8] = f[o + 34];
          B.om[0] = f[o + 36]; B.om[1] = f[o + 37]; B.om[2] = f[o + 38];
        }
        const gBase = (9 * 176) / 4;
        for (let g = 0; g < 2; g++) {
          const o = gBase + g * 20;
          const gl = gloves[g];
          // Epoch guard prevents stale pre-launch readbacks from clobbering a freshly launched glove!
          if (gl.epoch === snapEpoch[g] && !gl.dirtyUpload) {
            if (gl.active) {
              gl.p[0] = f[o + 0]; gl.p[1] = f[o + 1]; gl.p[2] = f[o + 2];
              gl.v[0] = f[o + 8]; gl.v[1] = f[o + 9]; gl.v[2] = f[o + 10];
            }
            gl.f[0] = f[o + 12]; gl.f[1] = f[o + 13]; gl.f[2] = f[o + 14];
            gl.force = f[o + 15];
            gl.peakForce = Math.max(gl.peakForce, f[o + 19]);
          }
        }
        const tBase = gBase + 40;
        stats.brainShift[0] = f[tBase + 0]; stats.brainShift[1] = f[tBase + 1]; stats.brainShift[2] = f[tBase + 2];
        stats.brainMm = f[tBase + 3] * 1000;
        stats.jawShift[0] = f[tBase + 4]; stats.jawShift[1] = f[tBase + 5]; stats.jawShift[2] = f[tBase + 6];
        stats.jawMm = f[tBase + 7] * 1000;
        stats.ke = f[tBase + 8];
        stats.minJ = f[tBase + 9];
        stats.inverted = Math.round(f[tBase + 10]);
        stats.skullG = f[tBase + 11];
        rb.unmap();
        readPending[copySlot] = false;
      }).catch(() => {
        readPending[copySlot] = false;
      });
    }
  }

  function runPostFrame(opts) {
    stepBatch(0, opts.dt || 0.00025, opts);
  }

  function boneMat4(b, out) {
    const B = bones[b], R = B.R, c0 = B.c0, c = B.c;
    out[0] = R[0]; out[1] = R[3]; out[2] = R[6]; out[3] = 0;
    out[4] = R[1]; out[5] = R[4]; out[6] = R[7]; out[7] = 0;
    out[8] = R[2]; out[9] = R[5]; out[10] = R[8]; out[11] = 0;
    out[12] = c[0] - (R[0] * c0[0] + R[1] * c0[1] + R[2] * c0[2]);
    out[13] = c[1] - (R[3] * c0[0] + R[4] * c0[1] + R[5] * c0[2]);
    out[14] = c[2] - (R[6] * c0[0] + R[7] * c0[1] + R[8] * c0[2]);
    out[15] = 1;
    return out;
  }

  // Approximate distance from glove center to skull-transformed head bounding ellipsoid (fast CPU check for nearClock)
  function sphereGapApprox(gl) {
    const sk = bones[0];
    const dx = gl.p[0] - sk.c[0];
    const dy = gl.p[1] - (sk.c[1] + 0.02);
    const dz = gl.p[2] - (sk.c[2] - 0.02);
    return Math.hypot(dx / 0.095, dy / 0.11, dz / 0.12) * 0.105 - 0.105 - gl.r;
  }

  reset();

  return {
    N, T: T_live, T_all, femH: A.femH, nJoints,
    P, bones, gloves, stats,
    skinPosRest: A.skinPos,
    nSkinV: A.nSkinV, nSkinT: A.nSkinT,
    nBoneV: A.nBoneV, nBoneT: A.nBoneT,
    nBrainV: A.nBrainV, nBrainT: A.nBrainT,
    numParticles: NUM_PARTICLES,
    buffers: {
      skinVertsBuf, skinIdxBuf,
      brainVertsBuf, brainIdxBuf,
      boneVertBuf, boneIdxBuf, boneLoadBuf,
      sliceVertsBuf, sliceIndirectBuf,
      particlesBuf,
      bodyBuf, boneStatBuf,
    },
    reset, freeze, clearPeakMemory, stepBatch, runPostFrame,
    uploadGloveState, boneMat4, sphereGapApprox,
    destroy() {
      [
        paramsBuf, nodeStaticBuf, tetDataBuf, adjBuf, boneStatBuf, boneNodeIdsBuf, jointBuf,
        uBuf, uPrevBuf, vBuf, accumBuf, bodyBuf, ...bodyReadBufs,
        tetStrainBuf, nodeAccumBuf, nodeExtraBuf, telAccumBuf,
        skinEmbedInBuf, skinVertsBuf, skinNormAccumBuf, skinIdxBuf,
        brainEmbedInBuf, brainVertsBuf, brainNormAccumBuf, brainIdxBuf,
        boneVertBuf, boneIdxBuf, boneNodeMapBuf, boneLoadBuf,
        sliceVertsBuf, sliceIndirectBuf, surfaceListBuf, particlesBuf,
        ...colorParamsBufs, skinEmbedParamsBuf, skinNormParamsBuf, brainEmbedParamsBuf, brainNormParamsBuf,
      ].forEach((b) => b.destroy());
    },
  };
}

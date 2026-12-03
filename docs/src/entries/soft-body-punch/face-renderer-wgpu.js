// Dedicated WebGPU renderer for "Soft-Body Punch" (#47):
//  - Zero-copy high-res skin (41k tris) with fake-SSS, compression micro-wrinkles, live flush & bruising
//  - High-res bones (34k tris: skull, mandible, teeth, C1..C7) with solver heat load
//  - High-res deforming brain (16.7k tris) showing live/peak internal shear strain
//  - Deformable padded boxing gloves (cushion flattens on impact)
//  - Live GPU Marching-Tetrahedra anatomical cross-section cap (drawIndirect)
//  - 3D motion trails (glove, skull, jaw, brain, spine) & 4,096 inertial sweat/saliva droplets

import { makeLookAt, mulMat4, cameraBasisFromOrbit } from "../../gl-utils.js";
import { WORLD_SCALE, BASE_Y, MODEL_Z0 } from "./face-renderer.js";

// Column-major matrix taking model metres (x=left, y=fwd, z=up) to world units (y=up).
const M2W = new Float32Array([
  WORLD_SCALE, 0, 0, 0,
  0, 0, WORLD_SCALE, 0,
  0, WORLD_SCALE, 0, 0,
  0, BASE_Y - MODEL_Z0 * WORLD_SCALE, 0, 1,
]);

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

function sphereMesh(seg = 24, ring = 16) {
  const v = [], idx = [];
  for (let r = 0; r <= ring; r++) {
    const ph = (r / ring) * Math.PI;
    for (let s = 0; s <= seg; s++) {
      const th = (s / seg) * Math.PI * 2;
      v.push(Math.sin(ph) * Math.cos(th), Math.sin(ph) * Math.sin(th), Math.cos(ph));
    }
  }
  for (let r = 0; r < ring; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s, b = a + seg + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  return { v: new Float32Array(v), idx: new Uint16Array(idx) };
}

// ============================================================================
// WGSL RENDER SHADERS
// ============================================================================

const FRAME_UNIFORM_WGSL = /* wgsl */ `
struct FrameUni {
  viewProj: mat4x4<f32>,
  model: mat4x4<f32>,
  rigidMat: mat4x4<f32>,
  camPos: vec4<f32>,       // xyz = cam world pos, w = time
  lightDir: vec4<f32>,     // xyz = unit light dir, w = flash
  flags: vec4<f32>,        // x = xray (0/1), y = rigid (0/1), z = sliceActive (0/1), w = peakMode (0/1)
  slicePlane: vec4<f32>,   // xyz = unit normal (model space), w = offset (model m)
  camRight: vec4<f32>,     // xyz = world right, w = aspect
  camUp: vec4<f32>,        // xyz = world up, w = pad
};

fn heatRamp(t_in: f32) -> vec3<f32> {
  let t = clamp(t_in, 0.0, 1.0);
  let a = vec3<f32>(0.24, 0.10, 0.44);
  let b = vec3<f32>(0.86, 0.24, 0.28);
  let c = vec3<f32>(0.98, 0.72, 0.22);
  let d = vec3<f32>(1.00, 0.97, 0.78);
  if (t < 0.33) { return mix(a, b, t / 0.33); }
  if (t < 0.66) { return mix(b, c, (t - 0.33) / 0.33); }
  return mix(c, d, clamp((t - 0.66) / 0.34, 0.0, 1.0));
}
`;

// 1. Studio Sky Backdrop
const SKY_WGSL = FRAME_UNIFORM_WGSL + /* wgsl */ `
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
  let clinical = max(F.flags.x, F.flags.z * 0.75);
  let top = mix(vec3<f32>(0.045, 0.055, 0.105), vec3<f32>(0.018, 0.038, 0.085), clinical);
  let mid = mix(vec3<f32>(0.155, 0.105, 0.125), vec3<f32>(0.038, 0.085, 0.165), clinical);
  let bot = mix(vec3<f32>(0.29, 0.145, 0.098),  vec3<f32>(0.028, 0.115, 0.195), clinical);
  var col = mix(bot, mid, smoothstep(0.0, 0.5, in.uv.y));
  col = mix(col, top, smoothstep(0.45, 1.0, in.uv.y));
  let spot = 1.0 - smoothstep(0.0, 0.78, length((in.uv - vec2<f32>(0.5, 0.60)) * vec2<f32>(1.45, 1.0)));
  col += vec3<f32>(0.16, 0.12, 0.08) * spot * (1.0 - clinical * 0.65);
  col += vec3<f32>(0.50, 0.38, 0.24) * F.lightDir.w * spot;
  return vec4<f32>(col, 1.0);
}
`;

// 2. High-Res Skin + Brain Shader (SSS, dynamic compression wrinkles, persistent bruising, clip-plane, X-Ray)
const SKIN_WGSL = FRAME_UNIFORM_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;
struct ModeUni { mode: vec4<f32> }; // x: 0=opaque skin, 1=xray glass skin, 2=brain
@group(0) @binding(1) var<uniform> M: ModeUni;

struct VsIn {
  @location(0) pos: vec3<f32>,
  @location(1) strain: f32,
  @location(2) norm: vec3<f32>,
  @location(3) peak: f32,
  @location(4) col: vec4<f32>,
  @location(5) extra: vec4<f32>, // x = compression, y = swell, z = restZ, w = paintId
};

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) wPos: vec3<f32>,
  @location(1) wNorm: vec3<f32>,
  @location(2) mPos: vec3<f32>,
  @location(3) col: vec4<f32>,
  @location(4) metrics: vec4<f32>, // x = strain, y = peak, z = comp, w = paintId
};

@vertex
fn vs(in: VsIn) -> VsOut {
  var mp = in.pos;
  var mn = in.norm;
  if (F.flags.y > 0.5 && M.mode.x < 1.5) {
    mp = (F.rigidMat * vec4<f32>(mp, 1.0)).xyz;
    mn = normalize((F.rigidMat * vec4<f32>(mn, 0.0)).xyz);
  }
  let wp = (F.model * vec4<f32>(mp, 1.0)).xyz;
  let wn = normalize((F.model * vec4<f32>(mn, 0.0)).xyz);
  return VsOut(
    F.viewProj * vec4<f32>(wp, 1.0),
    wp, wn, mp, in.col,
    vec4<f32>(in.strain, in.peak, in.extra.x, in.extra.w)
  );
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  // Interactive live cross-section clipping!
  var sliceRim = 0.0;
  if (F.flags.z > 0.5) {
    let sd = dot(in.mPos, F.slicePlane.xyz) - F.slicePlane.w;
    if (sd > 0.0004) { discard; }
    sliceRim = exp(-abs(sd) * 280.0);
  }

  var n = normalize(in.wNorm);
  let v = normalize(F.camPos.xyz - in.wPos);
  let L = F.lightDir.xyz;
  let s = clamp(in.metrics.x, 0.0, 1.0);
  let pk = clamp(in.metrics.y, 0.0, 1.0);
  let comp = in.metrics.z;
  let isRigid = F.flags.y;
  let peakMode = F.flags.w;

  // Dynamic compression micro-wrinkles right ahead of the glove (procedural normal perturbation!)
  let wrinkleAmp = clamp(comp * 4.5, 0.0, 1.0) * in.col.a * (1.0 - isRigid);
  if (M.mode.x < 0.5 && wrinkleAmp > 0.02) {
    let wave = sin(in.mPos.x * 260.0 + in.mPos.z * 180.0) * cos(in.mPos.y * 220.0 - in.mPos.z * 140.0);
    let wave2 = sin(in.mPos.z * 340.0 - in.mPos.x * 130.0);
    let pert = vec3<f32>(wave, wave2, -wave * 0.6) * (0.28 * wrinkleAmp);
    n = normalize(n + pert);
  }

  let ndl = dot(n, L);
  let wrap = clamp(ndl * 0.58 + 0.42, 0.0, 1.0);
  let rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  let h = normalize(L + v);

  // Brain rendering (mode == 2)
  if (M.mode.x > 1.5) {
    let metric = select(s, max(s, pk * 0.95), peakMode > 0.5);
    let gyri = 0.92 + 0.08 * sin(in.mPos.x * 210.0) * cos(in.mPos.y * 190.0 + in.mPos.z * 170.0);
    var bc = mix(vec3<f32>(0.90, 0.60, 0.72), heatRamp(metric * 1.15), clamp(metric * 1.1, 0.0, 1.0));
    bc = bc * gyri * mix(0.56, 1.08, wrap) + rim * vec3<f32>(0.25, 0.14, 0.20);
    let alpha = select(0.46 + 0.44 * metric, 0.96, F.flags.z > 0.5);
    return vec4<f32>(bc, alpha);
  }

  // Glass X-Ray Skin (mode == 1)
  if (M.mode.x > 0.5) {
    let metric = select(s, max(s, pk * 0.9), peakMode > 0.5);
    let a = clamp(0.065 + rim * 0.54 + metric * 0.48, 0.0, 0.92);
    let glass = mix(vec3<f32>(0.42, 0.76, 0.96), heatRamp(metric), clamp(metric * 1.25, 0.0, 1.0));
    return vec4<f32>(glass + vec3<f32>(0.3, 0.9, 1.0) * sliceRim * 0.5, a);
  }

  // Opaque High-Res Skin with Fake Subsurface Scattering (SSS), Live Flush, Bruising & Stretch Sheen!
  var base = in.col.rgb;
  let flushMask = in.col.a;

  // Persistent subtle bruising from peak strain + vivid live impact flush
  let bruise = clamp((pk - 0.18) * 1.35, 0.0, 0.85) * flushMask * (1.0 - isRigid);
  base = mix(base, vec3<f32>(0.46, 0.20, 0.34), bruise * 0.58);
  base = mix(base, vec3<f32>(0.84, 0.20, 0.26), s * 0.78 * flushMask * (1.0 - isRigid));
  if (peakMode > 0.5 && isRigid < 0.5) {
    base = mix(base, heatRamp(pk), clamp(pk * 0.85, 0.0, 0.82) * flushMask);
  }
  base = mix(base, base * vec3<f32>(0.92, 0.95, 1.0) + 0.04, isRigid * 0.5);

  // Subsurface crimson scatter band right along the shadow terminator (ndl ~ 0)
  let sssBand = exp(-pow((ndl + 0.08) * 2.6, 2.0)) * flushMask * (1.0 - isRigid);
  let sssCol = vec3<f32>(0.92, 0.28, 0.20) * (0.20 * sssBand);

  // Subtle back-lit translucency on ears/nose rim
  let earNose = clamp((abs(in.mPos.x) - 0.065) * 28.0 + (in.mPos.y - 0.082) * 24.0, 0.0, 1.0) * flushMask;
  let rimCol = mix(vec3<f32>(0.30, 0.20, 0.16), vec3<f32>(0.85, 0.26, 0.18), earNose * 0.65);

  // Stretch sheen: stretched skin gets tighter/glossier, compressed wrinkled skin gets matte
  let stretch = clamp(-comp * 4.0, 0.0, 1.0) * (1.0 - isRigid);
  let specPow = mix(mix(24.0, 56.0, stretch), 72.0, isRigid);
  let specStr = mix(mix(0.15, 0.32, stretch) * (1.0 - 0.5 * wrinkleAmp), 0.50, isRigid);
  let spec = pow(max(dot(n, h), 0.0), specPow) * specStr;

  // Soft crevice darkening inside compression wrinkles
  let wrinkleAo = 1.0 - 0.18 * wrinkleAmp;
  let shade = mix(vec3<f32>(0.48, 0.31, 0.31), vec3<f32>(1.06, 1.00, 0.95), wrap);
  var col = base * shade * wrinkleAo + sssCol + rim * rimCol + spec;
  col += vec3<f32>(0.35, 0.88, 1.0) * sliceRim * 0.45;
  return vec4<f32>(col, 1.0);
}
`;

// 3. High-Res Bones Shader (zero-copy direct GPU read of bodyBuf -> 0-frame lag vs skin!)
const BONE_WGSL = FRAME_UNIFORM_WGSL + /* wgsl */ `
struct BoneStatic {
  c0: vec4<f32>, iinv0: vec4<f32>, iinv1: vec4<f32>, iinv2: vec4<f32>, range: vec4<u32>,
};
struct BoneDyn {
  c: vec4<f32>, cPrev: vec4<f32>, vel: vec4<f32>, acc: vec4<f32>,
  quat: vec4<f32>, qPrev: vec4<f32>,
  r0: vec4<f32>, r1: vec4<f32>, r2: vec4<f32>,
  om: vec4<f32>, alpha: vec4<f32>,
};
struct GloveDyn {
  p: vec4<f32>, pp: vec4<f32>, v: vec4<f32>, f: vec4<f32>, dir: vec4<f32>,
};
struct BodyState {
  bones: array<BoneDyn, 9>,
  gloves: array<GloveDyn, 2>,
  brainShift: vec4<f32>, jawShift: vec4<f32>, scalars: vec4<f32>,
};

@group(0) @binding(0) var<uniform> F: FrameUni;
struct BoneMats { parts: array<mat4x4<f32>, 9> };
@group(0) @binding(1) var<uniform> B: BoneMats;
@group(0) @binding(2) var<storage, read> boneStat: array<BoneStatic, 9>;
@group(0) @binding(3) var<storage, read> body: BodyState;

struct VsIn {
  @location(0) pos: vec3<f32>,
  @location(1) part: f32,
  @location(2) norm: vec3<f32>,
  @location(3) tooth: f32,
  @location(4) load: f32,
};

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) wPos: vec3<f32>,
  @location(1) wNorm: vec3<f32>,
  @location(2) mPos: vec3<f32>,
  @location(3) tooth: f32,
  @location(4) heat: f32,
};

@vertex
fn vs(in: VsIn) -> VsOut {
  let pid = min(8u, u32(in.part + 0.5));
  var mp: vec3<f32>;
  var mn: vec3<f32>;
  if (F.flags.y > 0.5) {
    let pm = B.parts[pid];
    mp = (pm * vec4<f32>(in.pos, 1.0)).xyz;
    mn = normalize((pm * vec4<f32>(in.norm, 0.0)).xyz);
  } else {
    let bs = boneStat[pid];
    let bd = body.bones[pid];
    let R = mat3x3<f32>(
      vec3<f32>(bd.r0.x, bd.r1.x, bd.r2.x),
      vec3<f32>(bd.r0.y, bd.r1.y, bd.r2.y),
      vec3<f32>(bd.r0.z, bd.r1.z, bd.r2.z)
    );
    mp = bd.c.xyz + R * (in.pos - bs.c0.xyz);
    mn = normalize(R * in.norm);
  }
  let wp = (F.model * vec4<f32>(mp, 1.0)).xyz;
  let wn = normalize((F.model * vec4<f32>(mn, 0.0)).xyz);
  return VsOut(F.viewProj * vec4<f32>(wp, 1.0), wp, wn, mp, in.tooth, in.load);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  if (F.flags.z > 0.5) {
    let sd = dot(in.mPos, F.slicePlane.xyz) - F.slicePlane.w;
    if (sd > 0.0005) { discard; }
  }
  let n = normalize(in.wNorm);
  let v = normalize(F.camPos.xyz - in.wPos);
  let wrap = clamp(dot(n, F.lightDir.xyz) * 0.55 + 0.45, 0.0, 1.0);
  let base = mix(vec3<f32>(0.85, 0.82, 0.73), vec3<f32>(0.99, 0.98, 0.92), in.tooth);
  var col = base * mix(vec3<f32>(0.38, 0.40, 0.50), vec3<f32>(1.0), wrap);
  col += pow(1.0 - max(dot(n, v), 0.0), 3.0) * vec3<f32>(0.10, 0.16, 0.22);
  let h = clamp(in.heat, 0.0, 1.0);
  col = mix(col, heatRamp(h) * (0.92 + 0.48 * h), clamp(h * 1.45, 0.0, 0.92));
  return vec4<f32>(col, 1.0);
}
`;

// 4. Live Anatomical Cross-Section Cap Shader (exact Marching-Tetrahedra triangles!)
const SLICE_CAP_WGSL = FRAME_UNIFORM_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;

struct VsIn {
  @location(0) pos: vec3<f32>,
  @location(1) matId: f32,
  @location(2) strain: f32,
  @location(3) peak: f32,
};

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) wPos: vec3<f32>,
  @location(1) mPos: vec3<f32>,
  @location(2) matId: f32,
  @location(3) strain: f32,
  @location(4) peak: f32,
};

@vertex
fn vs(in: VsIn) -> VsOut {
  let wp = (F.model * vec4<f32>(in.pos, 1.0)).xyz;
  return VsOut(F.viewProj * vec4<f32>(wp, 1.0), wp, in.pos, in.matId, in.strain, in.peak);
}

fn matColor(m: u32) -> vec3<f32> {
  if (m == 1u) { return vec3<f32>(0.86, 0.64, 0.50); } // skin dermis
  if (m == 2u) { return vec3<f32>(0.84, 0.68, 0.34); } // subcutaneous fat
  if (m == 3u) { return vec3<f32>(0.62, 0.17, 0.20); } // muscle tissue
  if (m == 4u) { return vec3<f32>(0.90, 0.88, 0.80); } // cortical bone
  if (m == 5u) { return vec3<f32>(0.82, 0.50, 0.64); } // brain cortex
  if (m == 6u) { return vec3<f32>(0.14, 0.62, 0.88); } // CSF fluid cushion
  if (m == 7u) { return vec3<f32>(0.78, 0.88, 0.96); } // eyeball
  if (m == 8u) { return vec3<f32>(0.16, 0.78, 0.68); } // TMJ / intervertebral discs
  if (m == 9u) { return vec3<f32>(0.98, 0.96, 0.84); } // tooth occlusion
  return vec3<f32>(0.95, 0.94, 0.86);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  let m = u32(in.matId + 0.5);
  var base = matColor(m);

  // Subtle 10 mm anatomical measurement grid on the slice plane (like face-impact render.py!)
  let g1 = abs(fract(in.mPos.x * 100.0 + 0.5) - 0.5);
  let g2 = abs(fract(in.mPos.y * 100.0 + 0.5) - 0.5);
  let g3 = abs(fract(in.mPos.z * 100.0 + 0.5) - 0.5);
  let gridLine = 1.0 - smoothstep(0.0, 0.045, min(min(g1, g2), g3));
  base = mix(base, base * 0.86 + vec3<f32>(0.06), gridLine * 0.32);

  // Strain & shear wave visualization right on the slice while preserving distinct tissue layers!
  let gain = select(1.45, 3.2, m == 5u || m == 6u); // highlight brain & CSF shear clearly!
  let sLive = clamp((in.strain - 0.045) * gain, 0.0, 1.0);
  let sPeak = clamp((in.peak - 0.055) * gain * 0.85, 0.0, 1.0);
  let sMix = select(sLive, max(sLive, sPeak), F.flags.w > 0.5);

  if (m != 4u) {
    base = mix(base, heatRamp(sMix), clamp(sMix * 0.78, 0.0, 0.78));
  } else {
    // Subtle bone load glow on cut skull/mandible/vertebrae
    base = mix(base, heatRamp(sMix * 1.15), clamp(sMix * 0.58, 0.0, 0.58));
  }

  let wn = normalize((F.model * vec4<f32>(F.slicePlane.xyz, 0.0)).xyz);
  let wrap = clamp(abs(dot(wn, F.lightDir.xyz)) * 0.35 + 0.68, 0.65, 1.05);
  return vec4<f32>(base * wrap, 1.0);
}
`;

// 5. Solids Shader (Deformable padded boxing gloves, tracksuit shoulders, zero-latency GPU-synced eyes!)
const SOLID_WGSL = FRAME_UNIFORM_WGSL + /* wgsl */ `
struct BoneStatic {
  c0: vec4<f32>, iinv0: vec4<f32>, iinv1: vec4<f32>, iinv2: vec4<f32>, range: vec4<u32>,
};
struct BoneDyn {
  c: vec4<f32>, cPrev: vec4<f32>, vel: vec4<f32>, acc: vec4<f32>,
  quat: vec4<f32>, qPrev: vec4<f32>,
  r0: vec4<f32>, r1: vec4<f32>, r2: vec4<f32>,
  om: vec4<f32>, alpha: vec4<f32>,
};
struct GloveDyn {
  p: vec4<f32>, pp: vec4<f32>, v: vec4<f32>, f: vec4<f32>, dir: vec4<f32>,
};
struct BodyState {
  bones: array<BoneDyn, 9>,
  gloves: array<GloveDyn, 2>,
  brainShift: vec4<f32>, jawShift: vec4<f32>, scalars: vec4<f32>,
};

@group(0) @binding(0) var<uniform> F: FrameUni;
struct SolidUni {
  xf: mat4x4<f32>,
  color: vec4<f32>,    // rgb + alpha
  color2: vec4<f32>,   // rgb + split
  axis: vec4<f32>,     // xyz + w (bit0=clipSlice, bit1=followSkullGpu, bit2=followGlove0, bit3=followGlove1)
  squish: vec4<f32>,   // xyz = impact inward dir, w = squish amount (0..0.38)
};
@group(0) @binding(1) var<uniform> S: SolidUni;
@group(0) @binding(2) var<storage, read> boneStat: array<BoneStatic, 9>;
@group(0) @binding(3) var<storage, read> body: BodyState;

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) wPos: vec3<f32>,
  @location(1) wNorm: vec3<f32>,
  @location(2) lPos: vec3<f32>,
  @location(3) mPos: vec3<f32>,
};

@vertex
fn vs(@location(0) aPos: vec3<f32>) -> VsOut {
  var lp = aPos;
  var ln = aPos;
  let modeBits = u32(S.axis.w + 0.5);
  var sq = S.squish.w;
  var sqDir = S.squish.xyz;

  // Live GPU glove cushion squish from exact current-frame contact force (glove sphere only: split > 0.1)!
  if ((modeBits & 12u) != 0u && S.color2.w > 0.1 && F.flags.y < 0.5) {
    let gi = select(0u, 1u, (modeBits & 8u) != 0u);
    let gl = body.gloves[gi];
    if (gl.v.w > 0.5) {
      let fm = length(gl.f.xyz);
      let liveSq = clamp(max(fm, gl.f.w) / 4200.0, 0.0, 0.34);
      if (liveSq > 0.01) {
        sq = liveSq;
        if (fm > 10.0) { sqDir = -gl.f.xyz / fm; }
      }
    }
  }

  if (sq > 0.001) {
    let dir = normalize(sqDir);
    let proj = dot(lp, dir);
    if (proj > 0.0) {
      let flat = proj * (1.0 - sq * (0.65 + 0.35 * proj));
      let rad = lp - dir * proj;
      let bulge = 1.0 + sq * 0.35 * proj;
      lp = dir * flat + rad * bulge;
      ln = normalize(dir * (proj / max(1.0 - sq, 0.45)) + rad / bulge);
    }
  }

  var mp = (S.xf * vec4<f32>(lp, 1.0)).xyz;
  var mn = normalize((S.xf * vec4<f32>(ln, 0.0)).xyz);

  // Zero-latency GPU skull sync for eyeballs (0-frame lag vs high-res skin!)
  if ((modeBits & 2u) != 0u) {
    if (F.flags.y > 0.5) {
      mp = (F.rigidMat * vec4<f32>(mp, 1.0)).xyz;
      mn = normalize((F.rigidMat * vec4<f32>(mn, 0.0)).xyz);
    } else {
      let bs = boneStat[0];
      let bd = body.bones[0];
      let R = mat3x3<f32>(
        vec3<f32>(bd.r0.x, bd.r1.x, bd.r2.x),
        vec3<f32>(bd.r0.y, bd.r1.y, bd.r2.y),
        vec3<f32>(bd.r0.z, bd.r1.z, bd.r2.z)
      );
      mp = bd.c.xyz + R * (mp - bs.c0.xyz);
      mn = normalize(R * mn);
    }
  }

  // Zero-latency GPU position sync for striking glove + cuff + sleeve!
  if ((modeBits & 12u) != 0u && F.flags.y < 0.5) {
    let gi = select(0u, 1u, (modeBits & 8u) != 0u);
    let gl = body.gloves[gi];
    if (gl.v.w > 0.5) {
      // S.xf was built in local glove-relative coordinates when followGlove bit is set
      mp += gl.p.xyz;
    }
  }

  let wp = (F.model * vec4<f32>(mp, 1.0)).xyz;
  let wn = normalize((F.model * vec4<f32>(mn, 0.0)).xyz);
  return VsOut(F.viewProj * vec4<f32>(wp, 1.0), wp, wn, aPos, mp);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  let modeBits = u32(S.axis.w + 0.5);
  if (F.flags.z > 0.5 && (modeBits & 1u) != 0u) {
    let sd = dot(in.mPos, F.slicePlane.xyz) - F.slicePlane.w;
    if (sd > 0.0005) { discard; }
  }
  let n = normalize(in.wNorm);
  let v = normalize(F.camPos.xyz - in.wPos);
  let wrap = clamp(dot(n, F.lightDir.xyz) * 0.6 + 0.4, 0.0, 1.0);
  let t = clamp(dot(normalize(in.lPos), S.axis.xyz) * 0.5 + 0.5, 0.0, 1.0);
  let base = mix(S.color.rgb, mix(S.color2.rgb, S.color.rgb, smoothstep(0.25, 0.75, t)), S.color2.w);
  var col = base * mix(vec3<f32>(0.38, 0.34, 0.40), vec3<f32>(1.06), wrap);
  let h = normalize(F.lightDir.xyz + v);
  col += pow(max(dot(n, h), 0.0), 42.0) * 0.38;
  col += pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.14;
  return vec4<f32>(col, S.color.w);
}
`;

// 6. Inertial Sweat & Saliva Spray Shader (instanced velocity-stretched glowing droplets!)
const PARTICLE_WGSL = FRAME_UNIFORM_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;

struct ParticleIn {
  @location(0) pos: vec3<f32>,
  @location(1) life: f32,
  @location(2) vel: vec3<f32>,
  @location(3) size: f32,
  @location(4) kind: u32,
};

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) alpha: f32,
  @location(2) kind: f32,
};

@vertex
fn vs(p: ParticleIn, @builtin(vertex_index) vid: u32) -> VsOut {
  if (p.life <= 0.01) {
    return VsOut(vec4<f32>(2.0, 2.0, 2.0, 1.0), vec2<f32>(0.0), 0.0, 0.0);
  }
  var q = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0),
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, 1.0),  vec2<f32>(-1.0, 1.0)
  );
  let c = q[vid];
  let wp = (F.model * vec4<f32>(p.pos, 1.0)).xyz;
  let wv = (F.model * vec4<f32>(p.vel, 0.0)).xyz;
  let sp = length(wv);

  // Align quad major axis along droplet velocity for crisp slow-mo motion streak!
  let camFwd = normalize(wp - F.camPos.xyz);
  let rWorld = p.size * ${WORLD_SCALE.toFixed(1)};
  var axisA = F.camRight.xyz;
  var axisB = F.camUp.xyz;
  var stretch = 1.0;
  if (sp > 2.5) {
    let vProj = wv - camFwd * dot(wv, camFwd);
    let vl = length(vProj);
    if (vl > 0.1) {
      axisA = vProj / vl;
      axisB = normalize(cross(camFwd, axisA));
      stretch = clamp(1.0 + sp * 0.035, 1.0, 2.6);
    }
  }
  let offset = axisA * (c.x * rWorld * stretch) + axisB * (c.y * rWorld);
  let alpha = smoothstep(0.0, 0.2, p.life) * 0.62;
  return VsOut(F.viewProj * vec4<f32>(wp + offset, 1.0), c, alpha, f32(p.kind));
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  let d2 = dot(in.uv, in.uv);
  if (d2 > 1.0) { discard; }
  let core = exp(-d2 * 3.5);
  let tint = mix(vec3<f32>(0.88, 0.95, 1.0), vec3<f32>(1.0, 0.96, 0.92), in.kind);
  return vec4<f32>(tint * (0.95 + 0.55 * core), in.alpha * (1.0 - d2));
}
`;

// 7. 3D Motion Trails Shader (glowing trajectory lines inspired by traces.py!)
const TRAIL_WGSL = FRAME_UNIFORM_WGSL + /* wgsl */ `
@group(0) @binding(0) var<uniform> F: FrameUni;

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) col: vec4<f32>,
};

@vertex
fn vs(@location(0) pos: vec3<f32>, @location(1) col: vec4<f32>) -> VsOut {
  let wp = (F.model * vec4<f32>(pos, 1.0)).xyz;
  return VsOut(F.viewProj * vec4<f32>(wp, 1.0), col);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  return in.col;
}
`;

// ============================================================================
// WEBGPU RENDERER FACTORY
// ============================================================================

export function createWebGpuFaceRenderer(device, glCanvas, gpuFem) {
  // Stack dedicated WebGPU canvas directly over #c and directly under #ov.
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
  const format = navigator.gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: "opaque" });

  const SAMPLE_COUNT = 4;
  let msaaTex = null, depthTex = null, curW = 0, curH = 0;

  function ensureTargets(w, h) {
    if (w === curW && h === curH && msaaTex && depthTex) return;
    curW = w; curH = h;
    canvas.width = w; canvas.height = h;
    msaaTex?.destroy();
    depthTex?.destroy();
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

  // Uniform buffers
  const FRAME_BYTES = 3 * 64 + 6 * 16; // 288 bytes
  const frameUniBuf = mkBuf(FRAME_BYTES, GPUBufferUsage.UNIFORM);
  const boneMatsBuf = mkBuf(9 * 64, GPUBufferUsage.UNIFORM);
  const modeOpaqueBuf = mkBuf(new Float32Array([0, 0, 0, 0]), GPUBufferUsage.UNIFORM);
  const modeXrayBuf = mkBuf(new Float32Array([1, 0, 0, 0]), GPUBufferUsage.UNIFORM);
  const modeBrainBuf = mkBuf(new Float32Array([2, 0, 0, 0]), GPUBufferUsage.UNIFORM);

  // Up to 24 solids per frame (torso, collar, 2x3 glove/cuff/sleeve, 2x2 eyes, extras), 256-byte aligned dynamic offsets!
  const MAX_SOLIDS = 24;
  const SOLID_STRIDE = 256;
  const solidUniBuf = mkBuf(MAX_SOLIDS * SOLID_STRIDE, GPUBufferUsage.UNIFORM);
  const solidScratch = new Float32Array((MAX_SOLIDS * SOLID_STRIDE) / 4);

  const sph = sphereMesh();
  const sphVertBuf = mkBuf(sph.v, GPUBufferUsage.VERTEX);
  const sphIdxBuf = mkBuf(sph.idx, GPUBufferUsage.INDEX);

  // Dynamic 3D motion trail line segments (up to 4096 vertices = 2048 line segments)
  const MAX_TRAIL_VERTS = 4096;
  const trailVertBuf = mkBuf(MAX_TRAIL_VERTS * 28, GPUBufferUsage.VERTEX); // pos3 + rgba4 = 28B

  const alphaBlend = {
    color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha", operation: "add" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  };
  const addBlend = {
    color: { srcFactor: "src-alpha", dstFactor: "one", operation: "add" },
    alpha: { srcFactor: "one", dstFactor: "one", operation: "add" },
  };

  // Pipelines
  const skyMod = device.createShaderModule({ label: "sky", code: SKY_WGSL });
  const skyPipe = device.createRenderPipeline({
    label: "skyPipe", layout: "auto",
    vertex: { module: skyMod, entryPoint: "vs" },
    fragment: { module: skyMod, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "triangle-strip" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "always" },
    multisample: { count: SAMPLE_COUNT },
  });

  const skinMod = device.createShaderModule({ label: "skin", code: SKIN_WGSL });
  const skinVertLayout = [{
    arrayStride: 64,
    attributes: [
      { shaderLocation: 0, offset: 0, format: "float32x3" },
      { shaderLocation: 1, offset: 12, format: "float32" },
      { shaderLocation: 2, offset: 16, format: "float32x3" },
      { shaderLocation: 3, offset: 28, format: "float32" },
      { shaderLocation: 4, offset: 32, format: "float32x4" },
      { shaderLocation: 5, offset: 48, format: "float32x4" },
    ],
  }];
  // Note: M2W mirrors Y/Z so model-space meshes wind clockwise ("cw"); in slice mode disable cull so interior walls look solid!
  const makeSkinPipe = (label, { blend = null, depthWrite = true, depthCompare = "less", cullMode = "back" } = {}) =>
    device.createRenderPipeline({
      label, layout: "auto",
      vertex: { module: skinMod, entryPoint: "vs", buffers: skinVertLayout },
      fragment: { module: skinMod, entryPoint: "fs", targets: [{ format, ...(blend ? { blend } : {}) }] },
      primitive: { topology: "triangle-list", frontFace: "cw", cullMode },
      depthStencil: { format: "depth24plus", depthWriteEnabled: depthWrite, depthCompare },
      multisample: { count: SAMPLE_COUNT },
    });

  const skinOpaquePipe = makeSkinPipe("skinOpaque", { cullMode: "back" });
  const skinSlicePipe = makeSkinPipe("skinSlice", { cullMode: "none" });
  const skinXrayPipe = makeSkinPipe("skinXray", { blend: alphaBlend, depthWrite: false, cullMode: "back" });
  const brainXrayPipe = makeSkinPipe("brainXray", { blend: alphaBlend, depthWrite: false, depthCompare: "always", cullMode: "back" });
  const brainSlicePipe = makeSkinPipe("brainSlice", { depthWrite: true, depthCompare: "less", cullMode: "none" });

  const boneMod = device.createShaderModule({ label: "bone", code: BONE_WGSL });
  const bonePipe = device.createRenderPipeline({
    label: "bonePipe", layout: "auto",
    vertex: {
      module: boneMod, entryPoint: "vs",
      buffers: [
        {
          arrayStride: 32,
          attributes: [
            { shaderLocation: 0, offset: 0, format: "float32x3" },
            { shaderLocation: 1, offset: 12, format: "float32" },
            { shaderLocation: 2, offset: 16, format: "float32x3" },
            { shaderLocation: 3, offset: 28, format: "float32" },
          ],
        },
        {
          arrayStride: 4,
          attributes: [{ shaderLocation: 4, offset: 0, format: "float32" }],
        },
      ],
    },
    fragment: { module: boneMod, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "triangle-list", frontFace: "cw", cullMode: "none" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    multisample: { count: SAMPLE_COUNT },
  });

  const sliceMod = device.createShaderModule({ label: "sliceCap", code: SLICE_CAP_WGSL });
  const sliceCapPipe = device.createRenderPipeline({
    label: "sliceCapPipe", layout: "auto",
    vertex: {
      module: sliceMod, entryPoint: "vs",
      buffers: [{
        arrayStride: 32,
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32" },
          { shaderLocation: 2, offset: 16, format: "float32" },
          { shaderLocation: 3, offset: 20, format: "float32" },
        ],
      }],
    },
    fragment: { module: sliceMod, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less-equal" },
    multisample: { count: SAMPLE_COUNT },
  });

  const solidMod = device.createShaderModule({ label: "solid", code: SOLID_WGSL });
  const solidBgl = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform" } },
      { binding: 1, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: "uniform", hasDynamicOffset: true } },
      { binding: 2, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } },
      { binding: 3, visibility: GPUShaderStage.VERTEX, buffer: { type: "read-only-storage" } },
    ],
  });
  const solidPipe = device.createRenderPipeline({
    label: "solidPipe",
    layout: device.createPipelineLayout({ bindGroupLayouts: [solidBgl] }),
    vertex: {
      module: solidMod, entryPoint: "vs",
      buffers: [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] }],
    },
    fragment: { module: solidMod, entryPoint: "fs", targets: [{ format }] },
    primitive: { topology: "triangle-list", cullMode: "none" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: true, depthCompare: "less" },
    multisample: { count: SAMPLE_COUNT },
  });

  const partMod = device.createShaderModule({ label: "particles", code: PARTICLE_WGSL });
  const partPipe = device.createRenderPipeline({
    label: "partPipe", layout: "auto",
    vertex: {
      module: partMod, entryPoint: "vs",
      buffers: [{
        arrayStride: 48,
        stepMode: "instance",
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32" },
          { shaderLocation: 2, offset: 16, format: "float32x3" },
          { shaderLocation: 3, offset: 28, format: "float32" },
          { shaderLocation: 4, offset: 36, format: "uint32" },
        ],
      }],
    },
    fragment: { module: partMod, entryPoint: "fs", targets: [{ format, blend: addBlend }] },
    primitive: { topology: "triangle-list" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "less" },
    multisample: { count: SAMPLE_COUNT },
  });

  const trailMod = device.createShaderModule({ label: "trails", code: TRAIL_WGSL });
  const trailPipe = device.createRenderPipeline({
    label: "trailPipe", layout: "auto",
    vertex: {
      module: trailMod, entryPoint: "vs",
      buffers: [{
        arrayStride: 28,
        attributes: [
          { shaderLocation: 0, offset: 0, format: "float32x3" },
          { shaderLocation: 1, offset: 12, format: "float32x4" },
        ],
      }],
    },
    fragment: { module: trailMod, entryPoint: "fs", targets: [{ format, blend: alphaBlend }] },
    primitive: { topology: "line-list" },
    depthStencil: { format: "depth24plus", depthWriteEnabled: false, depthCompare: "always" },
    multisample: { count: SAMPLE_COUNT },
  });

  // Bind groups
  const bgSky = device.createBindGroup({
    layout: skyPipe.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: frameUniBuf } }],
  });
  const mkSkinBG = (pipe, modeBuf) => device.createBindGroup({
    layout: pipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frameUniBuf } },
      { binding: 1, resource: { buffer: modeBuf } },
    ],
  });
  const bgSkinOpaque = mkSkinBG(skinOpaquePipe, modeOpaqueBuf);
  const bgSkinSlice = mkSkinBG(skinSlicePipe, modeOpaqueBuf);
  const bgSkinXray = mkSkinBG(skinXrayPipe, modeXrayBuf);
  const bgBrainXray = mkSkinBG(brainXrayPipe, modeBrainBuf);
  const bgBrainSlice = mkSkinBG(brainSlicePipe, modeBrainBuf);

  const bgBone = device.createBindGroup({
    layout: bonePipe.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: frameUniBuf } },
      { binding: 1, resource: { buffer: boneMatsBuf } },
      { binding: 2, resource: { buffer: gpuFem.buffers.boneStatBuf } },
      { binding: 3, resource: { buffer: gpuFem.buffers.bodyBuf } },
    ],
  });
  const bgSliceCap = device.createBindGroup({
    layout: sliceCapPipe.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: frameUniBuf } }],
  });
  const bgSolid = device.createBindGroup({
    layout: solidBgl,
    entries: [
      { binding: 0, resource: { buffer: frameUniBuf } },
      { binding: 1, resource: { buffer: solidUniBuf, size: 128 } },
      { binding: 2, resource: { buffer: gpuFem.buffers.boneStatBuf } },
      { binding: 3, resource: { buffer: gpuFem.buffers.bodyBuf } },
    ],
  });
  const bgParticles = device.createBindGroup({
    layout: partPipe.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: frameUniBuf } }],
  });
  const bgTrails = device.createBindGroup({
    layout: trailPipe.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: frameUniBuf } }],
  });

  const frameData = new Float32Array(FRAME_BYTES / 4);
  const boneMatsScratch = new Float32Array(9 * 16);
  const IDENT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  function setVisible(v) {
    canvas.style.display = v ? "block" : "none";
  }

  function drawFrame(w, h, cam, s) {
    ensureTargets(w, h);
    const aspect = w / Math.max(1, h);
    const basis = cameraBasisFromOrbit(cam.yaw, cam.pitch, cam.dist, cam.targetX, cam.targetY, cam.targetZ);
    const proj = makePerspectiveWgpu((cam.fovDeg * Math.PI) / 180, aspect, 0.2, 130.0);
    const viewProj = mulMat4(proj, makeLookAt(basis.pos, basis.target, [0, 1, 0]));
    const light = [0.42, 0.62, 0.66];
    const ll = Math.hypot(...light);
    const L = light.map((x) => x / ll);

    // Pack FrameUni
    frameData.set(viewProj, 0);
    frameData.set(M2W, 16);
    frameData.set(s.rigidMat || IDENT, 32);
    frameData[48] = basis.pos[0]; frameData[49] = basis.pos[1]; frameData[50] = basis.pos[2]; frameData[51] = s.time || 0;
    frameData[52] = L[0]; frameData[53] = L[1]; frameData[54] = L[2]; frameData[55] = s.flash || 0;
    frameData[56] = s.xray ? 1 : 0;
    frameData[57] = s.rigid ? 1 : 0;
    frameData[58] = s.sliceActive ? 1 : 0;
    frameData[59] = s.peakMode ? 1 : 0;
    const sn = s.sliceNormal || [1, 0, 0];
    frameData[60] = sn[0]; frameData[61] = sn[1]; frameData[62] = sn[2]; frameData[63] = s.sliceOffset ?? 0;
    frameData[64] = basis.right[0]; frameData[65] = basis.right[1]; frameData[66] = basis.right[2]; frameData[67] = aspect;
    frameData[68] = basis.up[0]; frameData[69] = basis.up[1]; frameData[70] = basis.up[2]; frameData[71] = 0;
    device.queue.writeBuffer(frameUniBuf, 0, frameData);

    // Pack 9 bone matrices
    for (let i = 0; i < 9; i++) boneMatsScratch.set(s.parts[i], i * 16);
    device.queue.writeBuffer(boneMatsBuf, 0, boneMatsScratch);

    // Pack solids into dynamic uniform buffer
    const nSolids = Math.min(MAX_SOLIDS, s.solids.length);
    for (let i = 0; i < nSolids; i++) {
      const o = s.solids[i];
      const f = (i * SOLID_STRIDE) / 4;
      solidScratch.set(o.xf, f);
      const c1 = o.color, c2 = o.color2 || c1, ax = o.axis || [0, 0, 1], sq = o.squish || [0, 0, 1, 0];
      solidScratch[f + 16] = c1[0]; solidScratch[f + 17] = c1[1]; solidScratch[f + 18] = c1[2]; solidScratch[f + 19] = o.alpha ?? 1;
      solidScratch[f + 20] = c2[0]; solidScratch[f + 21] = c2[1]; solidScratch[f + 22] = c2[2]; solidScratch[f + 23] = o.split ?? 0;
      const bits = (o.clipSlice ? 1 : 0) | (o.followSkull ? 2 : 0) | (o.followGlove === 0 ? 4 : 0) | (o.followGlove === 1 ? 8 : 0);
      solidScratch[f + 24] = ax[0]; solidScratch[f + 25] = ax[1]; solidScratch[f + 26] = ax[2]; solidScratch[f + 27] = bits;
      solidScratch[f + 28] = sq[0]; solidScratch[f + 29] = sq[1]; solidScratch[f + 30] = sq[2]; solidScratch[f + 31] = sq[3];
    }
    if (nSolids > 0) device.queue.writeBuffer(solidUniBuf, 0, solidScratch.subarray(0, (nSolids * SOLID_STRIDE) / 4));

    // Upload 3D motion trails if active
    let trailVertCount = 0;
    if (s.trailVerts && s.trailVertCount > 0) {
      trailVertCount = Math.min(MAX_TRAIL_VERTS, s.trailVertCount);
      device.queue.writeBuffer(trailVertBuf, 0, s.trailVerts.subarray(0, trailVertCount * 7));
    }

    const enc = device.createCommandEncoder({ label: "wgpuRender" });
    const pass = enc.beginRenderPass({
      colorAttachments: [{
        view: msaaTex.createView(),
        resolveTarget: ctx.getCurrentTexture().createView(),
        loadOp: "clear",
        storeOp: "discard",
        clearValue: { r: 0.05, g: 0.06, b: 0.11, a: 1 },
      }],
      depthStencilAttachment: {
        view: depthTex.createView(),
        depthLoadOp: "clear",
        depthStoreOp: "discard",
        depthClearValue: 1.0,
      },
    });

    // 1. Studio Sky
    pass.setPipeline(skyPipe);
    pass.setBindGroup(0, bgSky);
    pass.draw(4);

    // 2. Solids (torso, gloves with cushion squish, eyes)
    pass.setPipeline(solidPipe);
    pass.setVertexBuffer(0, sphVertBuf);
    pass.setIndexBuffer(sphIdxBuf, "uint16");
    for (let i = 0; i < nSolids; i++) {
      pass.setBindGroup(0, bgSolid, [i * SOLID_STRIDE]);
      pass.drawIndexed(sph.idx.length);
    }

    const bufs = gpuFem.buffers;

    // 3. Bones (shown in X-Ray or Live Slice mode!)
    if (s.xray || s.sliceActive) {
      pass.setPipeline(bonePipe);
      pass.setBindGroup(0, bgBone);
      pass.setVertexBuffer(0, bufs.boneVertBuf);
      pass.setVertexBuffer(1, bufs.boneLoadBuf);
      pass.setIndexBuffer(bufs.boneIdxBuf, "uint32");
      pass.drawIndexed(gpuFem.nBoneT * 3);
    }

    // 4. Live Anatomical Cross-Section Cap (exact GPU Marching-Tetrahedra triangles!)
    if (s.sliceActive) {
      pass.setPipeline(sliceCapPipe);
      pass.setBindGroup(0, bgSliceCap);
      pass.setVertexBuffer(0, bufs.sliceVertsBuf);
      pass.drawIndirect(bufs.sliceIndirectBuf, 0);
    }

    // 5. High-Res Skin (41k tris, zero-copy from compute!)
    if (s.xray) {
      pass.setPipeline(skinXrayPipe);
      pass.setBindGroup(0, bgSkinXray);
    } else if (s.sliceActive) {
      pass.setPipeline(skinSlicePipe);
      pass.setBindGroup(0, bgSkinSlice);
    } else {
      pass.setPipeline(skinOpaquePipe);
      pass.setBindGroup(0, bgSkinOpaque);
    }
    pass.setVertexBuffer(0, bufs.skinVertsBuf);
    pass.setIndexBuffer(bufs.skinIdxBuf, "uint32");
    pass.drawIndexed(gpuFem.nSkinT * 3);

    // 6. High-Res Brain (16.7k tris, visible through skull in X-Ray!)
    if (s.xray) {
      pass.setPipeline(brainXrayPipe);
      pass.setBindGroup(0, bgBrainXray);
      pass.setVertexBuffer(0, bufs.brainVertsBuf);
      pass.setIndexBuffer(bufs.brainIdxBuf, "uint32");
      pass.drawIndexed(gpuFem.nBrainT * 3);
    }

    // 7. Inertial Sweat & Saliva Spray (4,096 droplets!)
    if (!s.rigid) {
      pass.setPipeline(partPipe);
      pass.setBindGroup(0, bgParticles);
      pass.setVertexBuffer(0, bufs.particlesBuf);
      pass.draw(6, gpuFem.numParticles);
    }

    // 8. 3D Motion Trails (glove, skull, jaw, brain, C1..C7)
    if (trailVertCount > 1) {
      pass.setPipeline(trailPipe);
      pass.setBindGroup(0, bgTrails);
      pass.setVertexBuffer(0, trailVertBuf);
      pass.draw(trailVertCount);
    }

    pass.end();
    device.queue.submit([enc.finish()]);
    return { viewProj, basis };
  }

  return {
    canvas,
    setVisible,
    drawFrame,
    destroy() {
      msaaTex?.destroy();
      depthTex?.destroy();
      frameUniBuf.destroy();
      boneMatsBuf.destroy();
      modeOpaqueBuf.destroy();
      modeXrayBuf.destroy();
      modeBrainBuf.destroy();
      solidUniBuf.destroy();
      sphVertBuf.destroy();
      sphIdxBuf.destroy();
      trailVertBuf.destroy();
      canvas.remove();
    },
  };
}

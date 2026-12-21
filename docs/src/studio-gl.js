// Shared Studio WebGL2 PCF-Shadow & FX Engine for Game Design Codex dioramas (#15+).
// Provides 1024x1024 3x3 PCF shadow maps, Linear PBR + ACES filmic shading, Blender mesh rendering
// (with articulated limbs + translucent ghost/wire overlay support), dynamic 3D FX (beams, dashed lines,
// rings, X-Ray boxes, cones, sparks), and crisp world-space 3D callout pills + mobile-safe HUD shell!
import {
  clamp,
  makeLookAt,
  makePerspective,
  makeOrtho,
  mulMat4,
  cameraBasisFromOrbit,
  FULL_VS,
  linkPrograms,
} from "./gl-utils.js";

const SHADOW_RES = 1024;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uBot;
out vec4 fragColor;
void main() {
  vec3 col = mix(uBot, uMid, smoothstep(0.0, 0.50, vUv.y));
  col = mix(col, uTop, smoothstep(0.46, 1.0, vUv.y));
  fragColor = vec4(col, 1.0);
}
`;

const SHADOW_WORLD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uLightVP;
void main() { gl_Position = uLightVP * vec4(aPos, 1.0); }
`;

const SHADOW_MESH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=4) in float aPart;
layout(location=5) in vec4 aInstOrigin; // xyz: origin, w: unused
layout(location=6) in vec4 aInstPose;   // x: yaw, y: partAnimA, z: partAnimB, w: scale
layout(location=7) in vec4 aInstPivot;  // xyz: part1 pivot, w: animMode
uniform mat4 uLightVP;
vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
void main() {
  vec3 p = aPos;
  int part = int(aPart + 0.5);
  int mode = int(aInstPivot.w + 0.5);
  if (mode == 1 && part == 1) { p.z -= aInstPose.y; p = rotY(p, aInstPose.x); }
  else {
    if (mode == 2) {
      float sw = sin(aInstPose.y) * 0.58 * aInstPose.z;
      if (part == 1) { vec3 pv = vec3(0.12, 0.54, 0.0); p = rotX(p - pv, sw) + pv; }
      else if (part == 2) { vec3 pv = vec3(-0.12, 0.54, 0.0); p = rotX(p - pv, -sw) + pv; }
      p.y += abs(sin(aInstPose.y)) * 0.05 * aInstPose.z;
    } else if (mode == 3 && part == 1) {
      p = rotY(p - aInstPivot.xyz, aInstPose.y) + aInstPivot.xyz;
    } else if (mode == 4) {
      vec3 pv = vec3(0.0, 0.72, 0.0);
      p = rotX(p - pv, aInstPose.y) + pv;
    } else if (mode == 5) {
      p = rotX(p - aInstPivot.xyz, aInstPose.y) + aInstPivot.xyz;
    }
    p = rotY(p, aInstPose.x);
  }
  gl_Position = uLightVP * vec4(p * aInstPose.w + aInstOrigin.xyz, 1.0);
}
`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}
`;

const WORLD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec3 aCol;
layout(location=3) in float aMat;
uniform mat4 uViewProj;
uniform mat4 uLightVP;
out vec3 vPos; out vec3 vNorm; out vec3 vCol; out float vMat; out vec4 vShadow;
void main() {
  vPos = aPos; vNorm = aNorm; vCol = aCol; vMat = aMat;
  vShadow = uLightVP * vec4(aPos, 1.0);
  gl_Position = uViewProj * vec4(aPos, 1.0);
}
`;

const WORLD_FS = (extraMaterials) => `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNorm; in vec3 vCol; in float vMat; in vec4 vShadow;
uniform sampler2D uShadowMap;
uniform vec3 uCamPos;
uniform float uTime;
uniform vec3 uLightDir;
uniform vec3 uAmbLow;
uniform vec3 uAmbHigh;
uniform vec4 uFog; // rgb = fog color (sRGB), a = fogStart (>0 enables horizon fog)
uniform float uFogEnd;
uniform vec4 uOceanTint; // rgb = ocean mood tint, a = blend strength (0 = default sunlit)
out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm2(vec2 p) {
  float v = 0.0;
  v += 0.55 * vnoise(p);
  p = mat2(0.80, -0.60, 0.60, 0.80) * p * 2.03;
  v += 0.30 * vnoise(p);
  p = mat2(0.80, -0.60, 0.60, 0.80) * p * 2.07;
  v += 0.15 * vnoise(p);
  return v;
}

float calcShadow(vec4 sp, float ndl) {
  vec3 p = sp.xyz / sp.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  float bias = max(0.0022 * (1.0 - ndl), 0.0008);
  vec2 tex = 1.0 / vec2(textureSize(uShadowMap, 0));
  float s = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      s += (p.z - bias <= texture(uShadowMap, p.xy + vec2(x, y) * tex).r) ? 1.0 : 0.0;
    }
  }
  return s / 9.0;
}

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vPos);
  vec3 base = pow(max(vCol, vec3(0.001)), vec3(2.2));
  vec3 albedo = base;
  float rough = 0.48;
  vec3 emissive = vec3(0.0);

  ${extraMaterials}
  if (vMat < 0.5) {
    // 0: Clean tiled floor with crisp panel grout
    vec2 cell = floor(vPos.xz * 0.8);
    float chk = mod(cell.x + cell.y, 2.0);
    vec2 f = fract(vPos.xz * 0.8);
    float grout = 1.0 - smoothstep(0.014, 0.036, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
    albedo = mix(base * 0.90, base * 1.10, chk);
    albedo = mix(albedo, base * 0.42, grout * 0.55);
    rough = mix(0.36, 0.62, grout);
  } else if (vMat < 1.5) {
    // 1: Brick / stone masonry wall
    if (N.y > 0.7) {
      albedo = base * 1.06;
      rough = 0.54;
    } else {
      float row = floor(vPos.y * 3.8);
      float bx = fract((vPos.x + vPos.z) * 1.2 + mod(row, 2.0) * 0.5);
      float by = fract(vPos.y * 3.8);
      float m = 1.0 - smoothstep(0.03, 0.075, min(min(bx, 1.0 - bx), min(by, 1.0 - by)));
      albedo = mix(base * 1.05, base * 0.36, m * 0.62);
      rough = 0.62;
    }
  } else if (vMat < 2.5) {
    // 2: Emissive neon / torch / goal accent
    float p = 0.86 + 0.14 * sin(uTime * 5.0 + vPos.x * 1.2);
    emissive = base * 1.25 * p;
    rough = 0.14;
  } else if (vMat < 3.5) {
    // 3: Stylized organic sunlit ocean (non-periodic FBM ripples, Fresnel sky tint & crisp specular glints)
    vec2 wp = vPos.xz;
    vec2 flowA = wp * 0.42 + vec2(uTime * 0.22, -uTime * 0.16);
    vec2 flowB = wp * 0.88 + vec2(-uTime * 0.28, uTime * 0.21);
    float nA = fbm2(flowA);
    float nB = fbm2(flowB);
    float eps = 0.18;
    float nx = fbm2(flowA + vec2(eps, 0.0)) - nA + 0.55 * (fbm2(flowB + vec2(eps, 0.0)) - nB);
    float nz = fbm2(flowA + vec2(0.0, eps)) - nA + 0.55 * (fbm2(flowB + vec2(0.0, eps)) - nB);
    N = normalize(vec3(-nx * 0.45, 1.0, -nz * 0.45));
    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    float distCenter = length(wp);
    float depthTint = smoothstep(5.5, 22.0, distCenter);
    vec3 shallowCol = mix(base * vec3(0.86, 1.18, 1.12), vec3(0.08, 0.46, 0.56), 0.38);
    vec3 deepCol = mix(base * vec3(0.42, 0.66, 0.92), vec3(0.03, 0.16, 0.34), 0.45);
    albedo = mix(shallowCol, deepCol, depthTint);
    albedo *= 0.92 + 0.16 * nA;
    albedo = mix(albedo, uAmbHigh * 0.92 + vec3(0.10, 0.22, 0.34), fres * 0.52);
    // Subtle sun-glitter crests (sharp, never polka dots)
    float crest = smoothstep(0.68, 0.86, nB) * smoothstep(0.50, 0.72, nA);
    emissive = vec3(0.32, 0.46, 0.52) * crest * (0.28 + 0.40 * (1.0 - depthTint));
    if (uOceanTint.a > 0.001) {
      vec3 moodCol = pow(max(uOceanTint.rgb, vec3(0.001)), vec3(2.2));
      albedo = mix(albedo, moodCol * (0.72 + 0.28 * nA), clamp(uOceanTint.a, 0.0, 1.0));
      emissive *= (1.0 - 0.75 * clamp(uOceanTint.a, 0.0, 1.0));
    }
    rough = 0.11;
  } else if (vMat < 4.5) {
    // 4: Organic painterly terrain with soft meadow FBM & warm stratified cliff sides
    float n1 = fbm2(vPos.xz * 0.65);
    float n2 = vnoise(vPos.xz * 2.4);
    if (N.y > 0.62) {
      albedo = base * (0.88 + 0.20 * n1 + 0.06 * n2);
      // Warm sunlit slope tint + subtle coastal darkening
      rough = 0.82;
    } else {
      float strata = 0.82 + 0.20 * sin(vPos.y * 13.5 + n1 * 3.2);
      vec3 earthSide = mix(base * 0.58, vec3(0.28, 0.21, 0.15), 0.48);
      albedo = earthSide * strata;
      rough = 0.88;
    }
  } else {
    // 5: Safety chevron trim
    float stripe = step(0.5, fract((vPos.x + vPos.z) * 1.25));
    albedo = mix(vec3(0.05, 0.06, 0.09), vec3(0.92, 0.62, 0.08), stripe);
    rough = 0.42;
  }

  vec3 L = normalize(uLightDir);
  float ndl = max(dot(N, L), 0.0);
  float sh = calcShadow(vShadow, ndl);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), mix(14.0, 68.0, 1.0 - rough)) * (1.0 - rough) * 0.56;
  vec3 amb = mix(uAmbLow, uAmbHigh, N.y * 0.5 + 0.5);
  vec3 lit = albedo * (amb + vec3(1.14, 1.10, 1.06) * ndl * (0.28 + 0.72 * sh))
           + vec3(1.0, 0.98, 0.94) * spec * (0.35 + 0.65 * sh)
           + emissive;
  lit = (lit * (2.51 * lit + 0.03)) / (lit * (2.43 * lit + 0.59) + 0.14);
  vec3 srgb = pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2));
  if (uFog.a > 0.001) {
    float camBase = max(uFog.a, length(uCamPos) + 6.0);
    float camSpan = max(14.0, uFogEnd - uFog.a);
    float camD = length(vPos - uCamPos);
    float radD = length(vPos.xz);
    float fogF = max(
      smoothstep(camBase, camBase + camSpan, camD),
      smoothstep(uFog.a * 0.85, uFogEnd * 0.85, radD)
    );
    srgb = mix(srgb, uFog.rgb, clamp(fogF, 0.0, 1.0));
  }
  fragColor = vec4(srgb, 1.0);
}
`;

const MESH_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec3 aCol;
layout(location=3) in float aRough;
layout(location=4) in float aPart;
layout(location=5) in vec4 aInstOrigin;
layout(location=6) in vec4 aInstPose;   // x: yaw, y: partAnimA, z: partAnimB, w: scale
layout(location=7) in vec4 aInstPivot;  // xyz: part1 pivot, w: animMode
layout(location=8) in vec4 aInstTint;   // rgb + mix strength
uniform mat4 uViewProj;
uniform mat4 uLightVP;
out vec3 vPos; out vec3 vNorm; out vec3 vCol; out float vRough; out vec4 vShadow;
vec3 rotY(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
vec3 rotX(vec3 v, float a) { float c = cos(a), s = sin(a); return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c); }
void main() {
  vec3 p = aPos, n = aNorm;
  int part = int(aPart + 0.5);
  int mode = int(aInstPivot.w + 0.5);
  if (mode == 1 && part == 1) {
    p.z -= aInstPose.y; p = rotY(p, aInstPose.x); n = rotY(n, aInstPose.x);
  } else {
    if (mode == 2) {
      float sw = sin(aInstPose.y) * 0.58 * aInstPose.z;
      if (part == 1) { vec3 pv = vec3(0.12, 0.54, 0.0); p = rotX(p - pv, sw) + pv; n = rotX(n, sw); }
      else if (part == 2) { vec3 pv = vec3(-0.12, 0.54, 0.0); p = rotX(p - pv, -sw) + pv; n = rotX(n, -sw); }
      p.y += abs(sin(aInstPose.y)) * 0.05 * aInstPose.z;
    } else if (mode == 3 && part == 1) {
      p = rotY(p - aInstPivot.xyz, aInstPose.y) + aInstPivot.xyz;
      n = rotY(n, aInstPose.y);
    } else if (mode == 4) {
      vec3 pv = vec3(0.0, 0.72, 0.0);
      p = rotX(p - pv, aInstPose.y) + pv;
      n = rotX(n, aInstPose.y);
    } else if (mode == 5) {
      p = rotX(p - aInstPivot.xyz, aInstPose.y) + aInstPivot.xyz;
      n = rotX(n, aInstPose.y);
    }
    p = rotY(p, aInstPose.x);
    n = rotY(n, aInstPose.x);
  }
  vec3 wp = p * aInstPose.w + aInstOrigin.xyz;
  vPos = wp;
  vNorm = normalize(n);
  vCol = mix(aCol, aInstTint.rgb, clamp(aInstTint.a, 0.0, 1.0));
  vRough = aRough;
  vShadow = uLightVP * vec4(wp, 1.0);
  gl_Position = uViewProj * vec4(wp, 1.0);
}
`;

const MESH_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNorm; in vec3 vCol; in float vRough; in vec4 vShadow;
uniform sampler2D uShadowMap;
uniform vec3 uCamPos;
uniform vec3 uLightDir;
uniform vec3 uAmbLow;
uniform vec3 uAmbHigh;
uniform float uAlpha;
uniform vec4 uFog;
uniform float uFogEnd;
out vec4 fragColor;

float calcShadow(vec4 sp, float ndl) {
  vec3 p = sp.xyz / sp.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  float bias = max(0.0024 * (1.0 - ndl), 0.0009);
  vec2 tex = 1.0 / vec2(textureSize(uShadowMap, 0));
  float s = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      s += (p.z - bias <= texture(uShadowMap, p.xy + vec2(x, y) * tex).r) ? 1.0 : 0.0;
    }
  }
  return s / 9.0;
}

void main() {
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vPos);
  vec3 base = pow(max(vCol, vec3(0.001)), vec3(2.2));
  vec3 L = normalize(uLightDir);
  float ndl = max(dot(N, L), 0.0);
  float sh = calcShadow(vShadow, ndl);
  vec3 H = normalize(L + V);
  float rough = clamp(vRough, 0.04, 0.90);
  float spec = pow(max(dot(N, H), 0.0), mix(16.0, 72.0, 1.0 - rough)) * (1.0 - rough) * 0.68;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.2) * 0.48;
  vec3 amb = mix(uAmbLow, uAmbHigh, N.y * 0.5 + 0.5);
  vec3 lit = base * (amb + vec3(1.18, 1.14, 1.12) * ndl * (0.35 + 0.65 * sh))
           + vec3(1.0, 0.98, 0.95) * spec * (0.4 + 0.6 * sh)
           + mix(vec3(0.42, 0.72, 1.0), base * 1.4, 1.0 - uAlpha) * rim;
  if (vRough < 0.08 && uAlpha > 0.85) lit += pow(max(vCol, vec3(0.01)), vec3(1.5)) * 1.75;
  if (uAlpha < 0.95) lit += base * 0.75;
  lit = (lit * (2.51 * lit + 0.03)) / (lit * (2.43 * lit + 0.59) + 0.14);
  vec3 srgb = pow(clamp(lit, 0.0, 1.0), vec3(1.0 / 2.2));
  if (uFog.a > 0.001) {
    float camBase = max(uFog.a, length(uCamPos) + 8.0);
    float camSpan = max(16.0, uFogEnd - uFog.a);
    float fogF = smoothstep(camBase, camBase + camSpan, length(vPos - uCamPos));
    srgb = mix(srgb, uFog.rgb, clamp(fogF * 0.65, 0.0, 1.0));
  }
  fragColor = vec4(srgb, uAlpha);
}
`;

const FX_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
layout(location=2) in vec4 aCol;
layout(location=3) in float aKind; // 0=solid beam, 1=ring, 2=orb/spark, 3=cone, 4=dashed beam, 5=xray box face
uniform mat4 uViewProj;
out vec2 vUv; out vec4 vCol; out float vKind;
void main() { vUv = aUv; vCol = aCol; vKind = aKind; gl_Position = uViewProj * vec4(aPos, 1.0); }
`;

const FX_FS = `#version 300 es
precision highp float;
in vec2 vUv; in vec4 vCol; in float vKind;
uniform float uTime;
out vec4 fragColor;
void main() {
  vec4 c = vCol;
  if (vKind < 0.5) {
    float edge = 1.0 - smoothstep(0.24, 0.50, abs(vUv.x - 0.5));
    float a = c.a * edge;
    if (a < 0.01) discard;
    fragColor = vec4(mix(c.rgb, vec3(1.0), edge * 0.45), clamp(a, 0.0, 0.96));
  } else if (vKind < 1.5) {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float ring = smoothstep(0.99, 0.85, r) * smoothstep(0.68, 0.82, r);
    float fill = smoothstep(0.80, 0.0, r) * 0.12;
    float a = (ring + fill) * c.a;
    if (a < 0.01) discard;
    fragColor = vec4(mix(c.rgb, vec3(1.0), ring * 0.38), clamp(a, 0.0, 0.94));
  } else if (vKind < 2.5) {
    vec2 p = vUv * 2.0 - 1.0;
    float s = smoothstep(1.0, 0.10, length(p));
    if (s < 0.01) discard;
    fragColor = vec4(mix(c.rgb, vec3(1.0), smoothstep(0.45, 0.0, length(p)) * 0.72), s * c.a);
  } else if (vKind < 3.5) {
    float distFade = 1.0 - smoothstep(0.15, 1.0, vUv.y);
    float border = 1.0 - smoothstep(0.015, 0.075, min(vUv.x, 1.0 - vUv.x));
    float a = c.a * distFade * (0.20 + 0.70 * border);
    if (a < 0.01) discard;
    fragColor = vec4(mix(c.rgb, vec3(1.0), border * 0.42), clamp(a, 0.0, 0.88));
  } else if (vKind < 4.5) {
    float edge = 1.0 - smoothstep(0.24, 0.50, abs(vUv.x - 0.5));
    float dash = smoothstep(0.30, 0.44, fract(vUv.y * 12.0));
    float a = c.a * edge * dash;
    if (a < 0.01) discard;
    fragColor = vec4(mix(c.rgb, vec3(1.0), edge * 0.30), clamp(a, 0.0, 0.92));
  } else {
    // 5: Crisp translucent 3D X-Ray Box Face (bright glowing wireframe border + subtle tinted interior!)
    float border = 1.0 - smoothstep(0.035, 0.095, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
    float a = c.a * (0.18 + 0.82 * border);
    if (a < 0.01) discard;
    fragColor = vec4(mix(c.rgb, vec3(1.0), border * 0.45), clamp(a, 0.0, 0.95));
  }
}
`;

export function pushBox(buf, x0, x1, y0, y1, z0, z1, col, matId) {
  const faces = [
    [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]],
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
    [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]],
    [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]],
    [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]],
  ];
  for (const [a, b, c, d, n] of faces) {
    for (const v of [a, b, c, a, c, d]) buf.push(v[0], v[1], v[2], n[0], n[1], n[2], col[0], col[1], col[2], matId);
  }
}

export function projectToScreen(vp, x, y, z, w, h) {
  const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
  const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
  const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
  if (cw <= 0.01) return null;
  return { x: (cx / cw * 0.5 + 0.5) * w, y: (0.5 - cy / cw * 0.5) * h };
}

export function drawWorldPill(ctx, x, y, text, color, cssW, cssH, fontPx = 10.5) {
  ctx.save();
  ctx.font = `800 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const tw = ctx.measureText(text).width;
  const pw = tw + 14;
  const ph = fontPx + 10;
  const px = clamp(x - pw * 0.5, 8, cssW - pw - 8);
  const py = clamp(y - ph * 0.5, 56, cssH - ph - 8);
  ctx.fillStyle = "rgba(10, 13, 26, 0.90)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, px + pw * 0.5, py + ph * 0.5 + 0.5);
  ctx.restore();
}

let lastMissionPillBottom = 0;
let lastMissionPillTime = 0;

export function drawBanner(ctx, text, color, timer, cssW) {
  if (document.body.classList.contains("no-hud") || timer <= 0 || !text) return;
  const a = clamp(timer / 0.35, 0, 1);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = "800 13px ui-monospace, SFMono-Regular, Menlo, monospace";
  const tw = ctx.measureText(text).width;
  const bw = Math.min(cssW - 24, tw + 26);
  const bx = (cssW - bw) * 0.5;
  const pillActive = performance.now() - lastMissionPillTime < 120 && lastMissionPillBottom > 0;
  const by = pillActive ? Math.round(lastMissionPillBottom + 8) : (cssW < 640 ? 86 : 74);
  ctx.fillStyle = "rgba(10, 13, 26, 0.92)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, 30, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cssW * 0.5, by + 15.5, bw - 16);
  ctx.restore();
}

export function drawMobilePill(ctx, text, color, cssW) {
  const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 52;
  const py = Math.max(54, Math.round(hdrBottom) + 6);
  ctx.save();
  ctx.font = "800 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
  const tw = Math.min(cssW - 18, ctx.measureText(text).width + 18);
  const px = (cssW - tw) * 0.5;
  ctx.fillStyle = "rgba(10, 13, 26, 0.88)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(px, py, tw, 24, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cssW * 0.5, py + 12.5, tw - 12);
  ctx.restore();
}

// Clean single-objective progression pill (top-right / top-center clear of left card).
export function drawMissionPill(ctx, {
  step = 1,
  total = 3,
  title = "",
  sub = "",
  progress = null, // 0..1 optional bar
  accent = "#fbbf24",
  done = false,
  cssW = 1280,
} = {}) {
  if (document.body.classList.contains("no-hud") || !title) return;
  const compact = cssW < 760;
  ctx.save();
  const cardRight = compact ? 12 : 346;
  const availW = Math.max(220, cssW - cardRight - 20);
  const w = Math.min(compact ? cssW - 24 : 440, availW);
  const h = sub ? (progress != null ? 58 : 48) : (progress != null ? 44 : 36);
  const hdrBottom = document.querySelector("header")?.getBoundingClientRect().bottom || 54;
  const x = compact ? (cssW - w) * 0.5 : cardRight + (availW - w) * 0.5;
  const y = Math.max(compact ? 62 : 66, Math.round(hdrBottom) + 10);
  lastMissionPillBottom = y + h;
  lastMissionPillTime = performance.now();

  // Soft translucent obsidian glass pill
  ctx.fillStyle = "rgba(11, 16, 30, 0.84)";
  ctx.strokeStyle = done ? "rgba(74, 222, 128, 0.85)" : accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();

  // Step dots on the left
  const dotX0 = x + 16;
  const dotY = y + 18;
  for (let i = 0; i < total; i++) {
    const filled = done || i < step;
    const active = !done && i === step - 1;
    ctx.beginPath();
    ctx.arc(dotX0 + i * 13, dotY, active ? 4.2 : 3.2, 0, Math.PI * 2);
    ctx.fillStyle = done ? "#4ade80" : (filled ? accent : "rgba(148, 163, 184, 0.30)");
    ctx.fill();
  }

  // Title text
  const textX = dotX0 + total * 13 + 8;
  const textMaxW = x + w - textX - 14;
  ctx.font = "800 12.5px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = done ? "#86efac" : "#f8fafc";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, textX, dotY + 0.5, textMaxW);

  if (sub) {
    ctx.font = "600 11px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "rgba(203, 213, 225, 0.88)";
    ctx.fillText(sub, textX, dotY + 18, textMaxW);
  }

  if (progress != null) {
    const barX = textX;
    const barY = y + h - 10;
    const barW = textMaxW;
    ctx.fillStyle = "rgba(148, 163, 184, 0.20)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 4, 2);
    ctx.fill();
    ctx.fillStyle = done ? "#4ade80" : accent;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * clamp(progress, 0, 1), 4, 2);
    ctx.fill();
  }
  ctx.restore();
}

export function createStudioRenderer(gl, {
  skyTop = [0.025, 0.036, 0.075],
  skyMid = [0.058, 0.072, 0.135],
  skyBot = [0.100, 0.075, 0.135],
  fogColor = null,
  fogStart = 0,
  fogEnd = 62,
  lightDir = [0.34, 0.88, 0.34],
  ambLow = [0.11, 0.12, 0.19],
  ambHigh = [0.34, 0.38, 0.52],
  orthoHalf = 11.5,
  lightPos = [6.6, 17.0, 6.6],
  lightTarget = [0, 0, 0],
  extraMaterials = "",
  maxWorldVerts = 28000,
  maxFxVerts = 14000,
} = {}) {
  const [skyProg, shWorldProg, shMeshProg, worldProg, meshProg, fxProg] = linkPrograms(gl, [
    [FULL_VS, SKY_FS],
    [SHADOW_WORLD_VS, SHADOW_FS],
    [SHADOW_MESH_VS, SHADOW_FS],
    [WORLD_VS, WORLD_FS(extraMaterials)],
    [MESH_VS, MESH_FS],
    [FX_VS, FX_FS],
  ]);

  const shadowTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_RES, SHADOW_RES, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shadowFbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const lightVP = mulMat4(
    makeOrtho(-orthoHalf, orthoHalf, -orthoHalf * 0.86, orthoHalf * 0.86, 1.0, 38.0),
    makeLookAt(lightPos, lightTarget, [0, 1, 0])
  );

  const emptyVao = gl.createVertexArray();
  const worldVao = gl.createVertexArray();
  const worldVbo = gl.createBuffer();
  gl.bindVertexArray(worldVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, worldVbo);
  gl.bufferData(gl.ARRAY_BUFFER, 4 * 10 * maxWorldVerts, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 40, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 40, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 40, 36);

  const fxVao = gl.createVertexArray();
  const fxVbo = gl.createBuffer();
  gl.bindVertexArray(fxVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, fxVbo);
  gl.bufferData(gl.ARRAY_BUFFER, 4 * 10 * maxFxVerts, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 40, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 40, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 40, 20);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 40, 36);
  gl.bindVertexArray(null);

  const MAX_INSTANCES = 512;
  const instData = new Float32Array(MAX_INSTANCES * 16);
  const instVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
  gl.bufferData(gl.ARRAY_BUFFER, instData.byteLength, gl.DYNAMIC_DRAW);

  const U = {
    skyTop: gl.getUniformLocation(skyProg, "uTop"),
    skyMid: gl.getUniformLocation(skyProg, "uMid"),
    skyBot: gl.getUniformLocation(skyProg, "uBot"),
    shWVP: gl.getUniformLocation(shWorldProg, "uLightVP"),
    shMVP: gl.getUniformLocation(shMeshProg, "uLightVP"),
    wVP: gl.getUniformLocation(worldProg, "uViewProj"),
    wLVP: gl.getUniformLocation(worldProg, "uLightVP"),
    wSh: gl.getUniformLocation(worldProg, "uShadowMap"),
    wCam: gl.getUniformLocation(worldProg, "uCamPos"),
    wTime: gl.getUniformLocation(worldProg, "uTime"),
    wLDir: gl.getUniformLocation(worldProg, "uLightDir"),
    wALow: gl.getUniformLocation(worldProg, "uAmbLow"),
    wAHigh: gl.getUniformLocation(worldProg, "uAmbHigh"),
    wFog: gl.getUniformLocation(worldProg, "uFog"),
    wFogEnd: gl.getUniformLocation(worldProg, "uFogEnd"),
    wOceanTint: gl.getUniformLocation(worldProg, "uOceanTint"),
    mVP: gl.getUniformLocation(meshProg, "uViewProj"),
    mLVP: gl.getUniformLocation(meshProg, "uLightVP"),
    mSh: gl.getUniformLocation(meshProg, "uShadowMap"),
    mAlpha: gl.getUniformLocation(meshProg, "uAlpha"),
    mCam: gl.getUniformLocation(meshProg, "uCamPos"),
    mLDir: gl.getUniformLocation(meshProg, "uLightDir"),
    mALow: gl.getUniformLocation(meshProg, "uAmbLow"),
    mAHigh: gl.getUniformLocation(meshProg, "uAmbHigh"),
    mFog: gl.getUniformLocation(meshProg, "uFog"),
    mFogEnd: gl.getUniformLocation(meshProg, "uFogEnd"),
    fVP: gl.getUniformLocation(fxProg, "uViewProj"),
    fTime: gl.getUniformLocation(fxProg, "uTime"),
  };

  let worldVertCount = 0;
  const fxBuf = [];
  const shadowBatches = new Map();
  const opaqueBatches = new Map();

  function uploadMesh(m) {
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ibo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.indices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 44, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 44, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 44, 24);
    gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 44, 36);
    gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 44, 40);
    // Bind shared per-instance attribute buffer (4 x vec4 = 64 bytes/instance)
    gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
    gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 64, 0); gl.vertexAttribDivisor(5, 1);
    gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 64, 16); gl.vertexAttribDivisor(6, 1);
    gl.enableVertexAttribArray(7); gl.vertexAttribPointer(7, 4, gl.FLOAT, false, 64, 32); gl.vertexAttribDivisor(7, 1);
    gl.enableVertexAttribArray(8); gl.vertexAttribPointer(8, 4, gl.FLOAT, false, 64, 48); gl.vertexAttribDivisor(8, 1);
    gl.bindVertexArray(null);
    return { vao, count: m.indices.length };
  }

  function packInstances(list) {
    const n = Math.min(list.length, MAX_INSTANCES);
    for (let i = 0; i < n; i++) {
      const it = list[i];
      const o = i * 16;
      const pv = it.pivot;
      const tn = it.tint;
      instData[o + 0] = it.x;
      instData[o + 1] = it.y;
      instData[o + 2] = it.z;
      instData[o + 3] = 0;
      instData[o + 4] = it.yaw || 0;
      instData[o + 5] = it.animA || 0;
      instData[o + 6] = it.animB || 0;
      instData[o + 7] = it.scale == null ? 1 : it.scale;
      instData[o + 8] = pv ? pv[0] : 0;
      instData[o + 9] = pv ? pv[1] : 0;
      instData[o + 10] = pv ? pv[2] : 0;
      instData[o + 11] = it.animMode || 0;
      instData[o + 12] = tn ? tn[0] : 1;
      instData[o + 13] = tn ? tn[1] : 1;
      instData[o + 14] = tn ? tn[2] : 1;
      instData[o + 15] = tn ? tn[3] : 0;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, instData.subarray(0, n * 16));
    return n;
  }

  function setWorldData(arr) {
    const f = arr instanceof Float32Array ? arr : new Float32Array(arr);
    worldVertCount = Math.min(maxWorldVerts, Math.floor(f.length / 10));
    gl.bindBuffer(gl.ARRAY_BUFFER, worldVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, f.subarray(0, worldVertCount * 10));
  }

  const fx = {
    clear() { fxBuf.length = 0; },
    beam(x0, y0, z0, x1, y1, z1, width, col, kind = 0) {
      const dx = x1 - x0, dz = z1 - z0;
      const l = Math.hypot(dx, dz) || 1;
      const px = (-dz / l) * width * 0.5, pz = (dx / l) * width * 0.5;
      const [r, g, b, a] = col;
      fxBuf.push(
        x0 - px, y0, z0 - pz, 0, 0, r, g, b, a, kind,
        x0 + px, y0, z0 + pz, 1, 0, r, g, b, a, kind,
        x1 + px, y1, z1 + pz, 1, 1, r, g, b, a, kind,
        x0 - px, y0, z0 - pz, 0, 0, r, g, b, a, kind,
        x1 + px, y1, z1 + pz, 1, 1, r, g, b, a, kind,
        x1 - px, y1, z1 - pz, 0, 1, r, g, b, a, kind
      );
    },
    ringXZ(cx, y, cz, rad, col) {
      const [r, g, b, a] = col;
      const x0 = cx - rad, x1 = cx + rad, z0 = cz - rad, z1 = cz + rad;
      fxBuf.push(
        x0, y, z0, 0, 0, r, g, b, a, 1, x1, y, z0, 1, 0, r, g, b, a, 1, x1, y, z1, 1, 1, r, g, b, a, 1,
        x0, y, z0, 0, 0, r, g, b, a, 1, x1, y, z1, 1, 1, r, g, b, a, 1, x0, y, z1, 0, 1, r, g, b, a, 1
      );
    },
    billboard(cx, cy, cz, rad, right, up, col, kind = 2) {
      const [r, g, b, a] = col;
      const rx = right[0] * rad, ry = right[1] * rad, rz = right[2] * rad;
      const ux = up[0] * rad, uy = up[1] * rad, uz = up[2] * rad;
      const p0 = [cx - rx - ux, cy - ry - uy, cz - rz - uz];
      const p1 = [cx + rx - ux, cy + ry - uy, cz + rz - uz];
      const p2 = [cx + rx + ux, cy + ry + uy, cz + rz + uz];
      const p3 = [cx - rx + ux, cy - ry + uy, cz - rz + uz];
      fxBuf.push(
        p0[0], p0[1], p0[2], 0, 0, r, g, b, a, kind, p1[0], p1[1], p1[2], 1, 0, r, g, b, a, kind, p2[0], p2[1], p2[2], 1, 1, r, g, b, a, kind,
        p0[0], p0[1], p0[2], 0, 0, r, g, b, a, kind, p2[0], p2[1], p2[2], 1, 1, r, g, b, a, kind, p3[0], p3[1], p3[2], 0, 1, r, g, b, a, kind
      );
    },
    coneXZ(ox, y, oz, yaw, halfRad, len, col) {
      const [r, g, b, a] = col;
      const segs = 16;
      for (let i = 0; i < segs; i++) {
        const u0 = i / segs, u1 = (i + 1) / segs;
        const a0 = yaw - halfRad + u0 * halfRad * 2;
        const a1 = yaw - halfRad + u1 * halfRad * 2;
        fxBuf.push(
          ox, y, oz, 0.5 * (u0 + u1), 0, r, g, b, a, 3,
          ox + Math.sin(a0) * len, y, oz + Math.cos(a0) * len, u0, 1, r, g, b, a, 3,
          ox + Math.sin(a1) * len, y, oz + Math.cos(a1) * len, u1, 1, r, g, b, a, 3
        );
      }
    },
    xrayBox(x0, x1, y0, y1, z0, z1, col) {
      const [r, g, b, a] = col;
      const faces = [
        [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]],
        [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]],
        [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]],
        [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]],
        [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]],
      ];
      for (const [p0, p1, p2, p3] of faces) {
        fxBuf.push(
          p0[0], p0[1], p0[2], 0, 0, r, g, b, a, 5, p1[0], p1[1], p1[2], 1, 0, r, g, b, a, 5, p2[0], p2[1], p2[2], 1, 1, r, g, b, a, 5,
          p0[0], p0[1], p0[2], 0, 0, r, g, b, a, 5, p2[0], p2[1], p2[2], 1, 1, r, g, b, a, 5, p3[0], p3[1], p3[2], 0, 1, r, g, b, a, 5
        );
      }
    },
    quadXZ(x0, x1, y, z0, z1, col) {
      const [r, g, b, a] = col;
      fxBuf.push(
        x0, y, z1, 0, 0, r, g, b, a, 5, x1, y, z1, 1, 0, r, g, b, a, 5, x1, y, z0, 1, 1, r, g, b, a, 5,
        x0, y, z1, 0, 0, r, g, b, a, 5, x1, y, z0, 1, 1, r, g, b, a, 5, x0, y, z0, 0, 1, r, g, b, a, 5
      );
    },
  };

  function drawFrame(w, h, cam, { time = 0, meshes = [], buildFx = null, sky = null } = {}) {
    const aspect = w / Math.max(1, h);
    const basis = cameraBasisFromOrbit(cam.yaw, cam.pitch, cam.dist, cam.targetX, cam.targetY, cam.targetZ);
    const proj = makePerspective((cam.fovDeg * Math.PI) / 180, aspect, 0.2, 160.0);
    const view = makeLookAt(basis.pos, basis.target, [0, 1, 0]);
    const viewProj = mulMat4(proj, view);
    const curSkyTop = sky?.top || skyTop;
    const curSkyMid = sky?.mid || skyMid;
    const curSkyBot = sky?.bot || skyBot;
    const curFogCol = sky?.fog || fogColor || curSkyBot;
    const curFogStart = sky?.fogStart ?? fogStart;
    const curFogEnd = sky?.fogEnd ?? fogEnd;
    const curLightDir = sky?.lightDir || lightDir;
    const curAmbLow = sky?.ambLow || ambLow;
    const curAmbHigh = sky?.ambHigh || ambHigh;
    const curOceanTint = sky?.oceanTint || [1, 1, 1, 0];

    // Group opaque meshes by GPU handle for automatic WebGL2 instancing (cuts draw calls 10x!)
    shadowBatches.clear();
    opaqueBatches.clear();
    const translucentList = [];
    for (const item of meshes) {
      const a = item.alpha == null ? 1.0 : item.alpha;
      if (item.castShadow !== false && a >= 0.85) {
        let sb = shadowBatches.get(item.gpu);
        if (!sb) { sb = []; shadowBatches.set(item.gpu, sb); }
        sb.push(item);
      }
      if (a >= 0.99) {
        let ob = opaqueBatches.get(item.gpu);
        if (!ob) { ob = []; opaqueBatches.set(item.gpu, ob); }
        ob.push(item);
      } else {
        translucentList.push(item);
      }
    }

    // 1. Dynamic 1024x1024 PCF Shadow Map Pass (Instanced!)
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo);
    gl.viewport(0, 0, SHADOW_RES, SHADOW_RES);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);

    if (worldVertCount > 0) {
      gl.useProgram(shWorldProg);
      gl.uniformMatrix4fv(U.shWVP, false, lightVP);
      gl.bindVertexArray(worldVao);
      gl.drawArrays(gl.TRIANGLES, 0, worldVertCount);
    }

    if (shadowBatches.size > 0) {
      gl.useProgram(shMeshProg);
      gl.uniformMatrix4fv(U.shMVP, false, lightVP);
      for (const [gpu, list] of shadowBatches) {
        const n = packInstances(list);
        gl.bindVertexArray(gpu.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0, n);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // 2. Sky Backdrop
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(skyProg);
    gl.uniform3fv(U.skyTop, curSkyTop);
    gl.uniform3fv(U.skyMid, curSkyMid);
    gl.uniform3fv(U.skyBot, curSkyBot);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 3. Shadow-Mapped World
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowTex);

    if (worldVertCount > 0) {
      gl.useProgram(worldProg);
      gl.uniformMatrix4fv(U.wVP, false, viewProj);
      gl.uniformMatrix4fv(U.wLVP, false, lightVP);
      gl.uniform1i(U.wSh, 0);
      gl.uniform3fv(U.wCam, basis.pos);
      gl.uniform1f(U.wTime, time);
      gl.uniform3fv(U.wLDir, curLightDir);
      gl.uniform3fv(U.wALow, curAmbLow);
      gl.uniform3fv(U.wAHigh, curAmbHigh);
      gl.uniform4f(U.wFog, curFogCol[0], curFogCol[1], curFogCol[2], curFogStart);
      gl.uniform1f(U.wFogEnd, curFogEnd);
      gl.uniform4f(U.wOceanTint, curOceanTint[0], curOceanTint[1], curOceanTint[2], curOceanTint[3]);
      gl.bindVertexArray(worldVao);
      gl.drawArrays(gl.TRIANGLES, 0, worldVertCount);
    }

    // 4. Opaque Blender Meshes (Instanced!), then Translucent Ghost Meshes
    if (opaqueBatches.size > 0 || translucentList.length > 0) {
      gl.useProgram(meshProg);
      gl.uniformMatrix4fv(U.mVP, false, viewProj);
      gl.uniformMatrix4fv(U.mLVP, false, lightVP);
      gl.uniform1i(U.mSh, 0);
      gl.uniform3fv(U.mCam, basis.pos);
      gl.uniform3fv(U.mLDir, curLightDir);
      gl.uniform3fv(U.mALow, curAmbLow);
      gl.uniform3fv(U.mAHigh, curAmbHigh);
      gl.uniform4f(U.mFog, curFogCol[0], curFogCol[1], curFogCol[2], curFogStart);
      gl.uniform1f(U.mFogEnd, curFogEnd);

      gl.uniform1f(U.mAlpha, 1.0);
      for (const [gpu, list] of opaqueBatches) {
        const n = packInstances(list);
        gl.bindVertexArray(gpu.vao);
        gl.drawElementsInstanced(gl.TRIANGLES, gpu.count, gl.UNSIGNED_SHORT, 0, n);
      }

      if (translucentList.length > 0) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        const single = [null];
        for (const item of translucentList) {
          single[0] = item;
          packInstances(single);
          gl.bindVertexArray(item.gpu.vao);
          gl.uniform1f(U.mAlpha, item.alpha == null ? 1.0 : item.alpha);
          gl.drawElementsInstanced(gl.TRIANGLES, item.gpu.count, gl.UNSIGNED_SHORT, 0, 1);
        }
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }

    // 5. Dynamic 3D Translucent FX
    fx.clear();
    if (buildFx) buildFx(fx, basis);
    if (fxBuf.length > 0) {
      const verts = Math.min(maxFxVerts, Math.floor(fxBuf.length / 10));
      gl.disable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.useProgram(fxProg);
      gl.uniformMatrix4fv(U.fVP, false, viewProj);
      gl.uniform1f(U.fTime, time);
      gl.bindVertexArray(fxVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, fxVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(fxBuf.slice(0, verts * 10)));
      gl.drawArrays(gl.TRIANGLES, 0, verts);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.enable(gl.CULL_FACE);
    }

    gl.bindVertexArray(null);
    return { viewProj, basis };
  }

  return { uploadMesh, setWorldData, drawFrame };
}

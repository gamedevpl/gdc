// Dedicated WebGL2 renderer for "Soft-Body Punch" (#47): a deforming skin mesh, rigid bone parts
// (skull, jaw, 7 neck vertebrae) heated by the load the solver puts on them, a deforming brain, gloves,
// and an X-ray mode that turns the skin to glass.
import { makeLookAt, makePerspective, mulMat4, cameraBasisFromOrbit, FULL_VS, linkPrograms } from "../../gl-utils.js";

// Model space is metres with x = his left, y = forward, z = up. World: 12 units per metre, y up.
export const WORLD_SCALE = 12.0;
export const BASE_Y = 0.9;
export const MODEL_Z0 = -0.172;
export function modelToWorld(p) {
  return [p[0] * WORLD_SCALE, (p[2] - MODEL_Z0) * WORLD_SCALE + BASE_Y, p[1] * WORLD_SCALE];
}
export function worldToModel(p) {
  return [p[0] / WORLD_SCALE, p[2] / WORLD_SCALE, (p[1] - BASE_Y) / WORLD_SCALE + MODEL_Z0];
}
// Column-major matrix taking model metres to world units.
const M2W = new Float32Array([
  WORLD_SCALE, 0, 0, 0,
  0, 0, WORLD_SCALE, 0,
  0, WORLD_SCALE, 0, 0,
  0, BASE_Y - MODEL_Z0 * WORLD_SCALE, 0, 1,
]);

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uXray;
uniform float uFlash;
out vec4 fragColor;
void main() {
  vec3 top = mix(vec3(0.05, 0.06, 0.11), vec3(0.02, 0.04, 0.09), uXray);
  vec3 mid = mix(vec3(0.16, 0.11, 0.13), vec3(0.04, 0.09, 0.17), uXray);
  vec3 bot = mix(vec3(0.30, 0.15, 0.10), vec3(0.03, 0.12, 0.20), uXray);
  vec3 col = mix(bot, mid, smoothstep(0.0, 0.5, vUv.y));
  col = mix(col, top, smoothstep(0.45, 1.0, vUv.y));
  float spot = 1.0 - smoothstep(0.0, 0.75, length((vUv - vec2(0.5, 0.62)) * vec2(1.5, 1.0)));
  col += vec3(0.16, 0.12, 0.08) * spot * (1.0 - uXray * 0.6);
  col += vec3(0.5, 0.4, 0.25) * uFlash * spot;
  fragColor = vec4(col, 1.0);
}`;

const SKIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec4 aCol;
layout(location=3) in float aStrain;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vN;
out vec3 vW;
out vec4 vCol;
out float vStrain;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz;
  vN = mat3(uModel) * aNorm;
  vCol = aCol;
  vStrain = aStrain;
  gl_Position = uViewProj * w;
}`;

const SKIN_FS = `#version 300 es
precision highp float;
in vec3 vN;
in vec3 vW;
in vec4 vCol;
in float vStrain;
uniform vec3 uCam;
uniform vec3 uLight;
uniform float uXray;
uniform float uRigid;
out vec4 fragColor;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(uCam - vW);
  float ndl = dot(n, uLight);
  float wrap = clamp(ndl * 0.6 + 0.4, 0.0, 1.0);
  vec3 base = vCol.rgb;
  // Strain flushes the skin; in rigid mode the head is waxy plastic.
  float s = clamp(vStrain, 0.0, 1.0);
  base = mix(base, vec3(0.80, 0.22, 0.30), s * 0.75 * vCol.a);
  base = mix(base, base * vec3(0.92, 0.95, 1.0) + 0.04, uRigid * 0.5);
  vec3 shade = mix(vec3(0.52, 0.34, 0.33), vec3(1.06, 1.0, 0.94), wrap);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 h = normalize(uLight + v);
  float spec = pow(max(dot(n, h), 0.0), mix(26.0, 70.0, uRigid)) * mix(0.16, 0.5, uRigid);
  vec3 col = base * shade + rim * vec3(0.30, 0.20, 0.16) + spec;
  if (uXray > 1.5) {
    // Brain seen through the skull: soft pink, hot where it is strained.
    vec3 bc = mix(vec3(0.90, 0.62, 0.74), vec3(1.0, 0.30, 0.20), s) * mix(0.62, 1.05, wrap);
    fragColor = vec4(bc, 0.40 + 0.45 * s);
  } else if (uXray > 0.5) {
    float a = 0.07 + rim * 0.55 + s * 0.5;
    vec3 glass = mix(vec3(0.45, 0.75, 0.95), vec3(1.0, 0.45, 0.35), s);
    fragColor = vec4(glass, a);
  } else {
    fragColor = vec4(col, 1.0);
  }
}`;

const BONE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in float aPart;
layout(location=3) in float aTooth;
layout(location=4) in float aLoad;   // force the tissue and joints put on this spot, 0..1
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat4 uParts[9];
out vec3 vN;
out vec3 vW;
out float vHeat;
out float vTooth;
void main() {
  mat4 pm = uParts[int(aPart + 0.5)];
  vec4 m = pm * vec4(aPos, 1.0);
  vec4 w = uModel * m;
  vW = w.xyz;
  vN = mat3(uModel) * mat3(pm) * aNorm;
  vHeat = aLoad;
  vTooth = aTooth;
  gl_Position = uViewProj * w;
}`;

const BONE_FS = `#version 300 es
precision highp float;
in vec3 vN;
in vec3 vW;
in float vHeat;
in float vTooth;
uniform vec3 uCam;
uniform vec3 uLight;
out vec4 fragColor;
vec3 heatRamp(float t) {
  vec3 a = vec3(0.42, 0.16, 0.48), b = vec3(0.85, 0.31, 0.29), c = vec3(0.97, 0.76, 0.29), d = vec3(1.0, 0.96, 0.75);
  if (t < 0.33) return mix(a, b, t / 0.33);
  if (t < 0.66) return mix(b, c, (t - 0.33) / 0.33);
  return mix(c, d, clamp((t - 0.66) / 0.34, 0.0, 1.0));
}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(uCam - vW);
  float wrap = clamp(dot(n, uLight) * 0.55 + 0.45, 0.0, 1.0);
  vec3 base = mix(vec3(0.84, 0.81, 0.72), vec3(0.98, 0.97, 0.90), vTooth);
  vec3 col = base * mix(vec3(0.38, 0.40, 0.50), vec3(1.0), wrap);
  col += pow(1.0 - max(dot(n, v), 0.0), 3.0) * vec3(0.10, 0.16, 0.22);
  float h = clamp(vHeat, 0.0, 1.0);
  col = mix(col, heatRamp(h) * (0.9 + 0.5 * h), clamp(h * 1.5, 0.0, 0.95));
  fragColor = vec4(col, 1.0);
}`;

// One program for simple solid things: gloves, brain, torso. Positions are unit shapes scaled by uniforms.
const SOLID_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uViewProj;
uniform mat4 uModel;
uniform mat4 uXf;      // model-space transform of the unit shape
out vec3 vN;
out vec3 vW;
out vec3 vL;
void main() {
  vec4 m = uXf * vec4(aPos, 1.0);
  vec4 w = uModel * m;
  vW = w.xyz;
  vL = aPos;
  vN = mat3(uModel) * normalize(mat3(uXf) * aPos);
  gl_Position = uViewProj * w;
}`;

const SOLID_FS = `#version 300 es
precision highp float;
in vec3 vN;
in vec3 vW;
in vec3 vL;
uniform vec3 uCam;
uniform vec3 uLight;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform vec3 uAxis;     // local direction used for two-tone / pressure split
uniform float uSplit;   // 0 = flat colour, >0 = blend strength along uAxis
uniform float uAlpha;
out vec4 fragColor;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(uCam - vW);
  float wrap = clamp(dot(n, uLight) * 0.6 + 0.4, 0.0, 1.0);
  float t = clamp(dot(normalize(vL), uAxis) * 0.5 + 0.5, 0.0, 1.0);
  vec3 base = mix(uColor, mix(uColor2, uColor, smoothstep(0.25, 0.75, t)), uSplit);
  vec3 col = base * mix(vec3(0.40, 0.36, 0.42), vec3(1.05), wrap);
  vec3 h = normalize(uLight + v);
  col += pow(max(dot(n, h), 0.0), 40.0) * 0.35;
  col += pow(1.0 - max(dot(n, v), 0.0), 3.0) * 0.12;
  fragColor = vec4(col, uAlpha);
}`;

function sphereMesh(seg = 20, ring = 14) {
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

function mat4From(cols) { return new Float32Array(cols); }

// Scale + translate (model metres), optional basis for oriented ellipsoids.
export function xfEllipsoid(c, r, bx = [1, 0, 0], by = [0, 1, 0], bz = [0, 0, 1]) {
  return mat4From([
    bx[0] * r[0], bx[1] * r[0], bx[2] * r[0], 0,
    by[0] * r[1], by[1] * r[1], by[2] * r[1], 0,
    bz[0] * r[2], bz[1] * r[2], bz[2] * r[2], 0,
    c[0], c[1], c[2], 1,
  ]);
}

export function createFaceRenderer(gl, face) {
  const [skyProg, skinProg, boneProg, solidProg] = linkPrograms(gl, [
    [FULL_VS, SKY_FS],
    [SKIN_VS, SKIN_FS],
    [BONE_VS, BONE_FS],
    [SOLID_VS, SOLID_FS],
  ]);
  const loc = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
  const uSky = loc(skyProg, ["uXray", "uFlash"]);
  const uSkin = loc(skinProg, ["uViewProj", "uModel", "uCam", "uLight", "uXray", "uRigid"]);
  const uBone = loc(boneProg, ["uViewProj", "uModel", "uParts", "uCam", "uLight"]);
  const uSolid = loc(solidProg, ["uViewProj", "uModel", "uXf", "uCam", "uLight", "uColor", "uColor2", "uAxis", "uSplit", "uAlpha"]);

  const emptyVao = gl.createVertexArray();

  // Skin: dynamic positions/normals/strain, static paint.
  const nSkin = face.skinPos.length / 3;
  const skinVao = gl.createVertexArray();
  gl.bindVertexArray(skinVao);
  const skinPosBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skinPosBuf);
  gl.bufferData(gl.ARRAY_BUFFER, face.skinPos, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const skinNormBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skinNormBuf);
  gl.bufferData(gl.ARRAY_BUFFER, nSkin * 12, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  const skinPaintBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skinPaintBuf);
  gl.bufferData(gl.ARRAY_BUFFER, face.skinCol, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0);
  const skinStrainBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skinStrainBuf);
  gl.bufferData(gl.ARRAY_BUFFER, nSkin * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);
  const skinIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, skinIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, face.skinIdx, gl.STATIC_DRAW);

  // Bones: static, moved per part in the vertex shader.
  const boneVao = gl.createVertexArray();
  gl.bindVertexArray(boneVao);
  const mk = (data, locIdx, size) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(locIdx); gl.vertexAttribPointer(locIdx, size, gl.FLOAT, false, 0, 0);
  };
  mk(face.bonePos, 0, 3);
  mk(face.boneNorm, 1, 3);
  mk(new Float32Array(face.bonePart), 2, 1);
  mk(new Float32Array(face.boneTooth), 3, 1);
  const nBone = face.bonePos.length / 3;
  const boneLoadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, boneLoadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, nBone * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 1, gl.FLOAT, false, 0, 0);
  const boneIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, boneIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, face.boneIdx, gl.STATIC_DRAW);

  // Brain: same layout as the skin, drawn through the skull in x-ray.
  const nBrain = face.brainPos.length / 3;
  const brainVao = gl.createVertexArray();
  gl.bindVertexArray(brainVao);
  const dyn = (bytes, locIdx, size) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(locIdx); gl.vertexAttribPointer(locIdx, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  const brainPosBuf = dyn(nBrain * 12, 0, 3), brainNormBuf = dyn(nBrain * 12, 1, 3);
  mk(new Float32Array(nBrain * 4).fill(1), 2, 4);
  const brainStrainBuf = dyn(nBrain * 4, 3, 1);
  const brainIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, brainIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, face.brainIdx, gl.STATIC_DRAW);

  const sph = sphereMesh();
  const sphVao = gl.createVertexArray();
  gl.bindVertexArray(sphVao);
  mk(sph.v, 0, 3);
  const sphIdx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sphIdx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sph.idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const partMats = new Float32Array(16 * 9);

  function drawSolid(xf, color, { color2 = color, axis = [0, 0, 1], split = 0, alpha = 1 } = {}) {
    gl.uniformMatrix4fv(uSolid.uXf, false, xf);
    gl.uniform3fv(uSolid.uColor, color);
    gl.uniform3fv(uSolid.uColor2, color2);
    gl.uniform3fv(uSolid.uAxis, axis);
    gl.uniform1f(uSolid.uSplit, split);
    gl.uniform1f(uSolid.uAlpha, alpha);
    gl.drawElements(gl.TRIANGLES, sph.idx.length, gl.UNSIGNED_SHORT, 0);
  }

  function drawFrame(w, h, cam, s) {
    const aspect = w / Math.max(1, h);
    const basis = cameraBasisFromOrbit(cam.yaw, cam.pitch, cam.dist, cam.targetX, cam.targetY, cam.targetZ);
    const proj = makePerspective((cam.fovDeg * Math.PI) / 180, aspect, 0.2, 130.0);
    const viewProj = mulMat4(proj, makeLookAt(basis.pos, basis.target, [0, 1, 0]));
    const light = [0.42, 0.62, 0.66];
    const ll = Math.hypot(...light);
    const L = light.map((x) => x / ll);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.useProgram(skyProg);
    gl.uniform1f(uSky.uXray, s.xray ? 1 : 0);
    gl.uniform1f(uSky.uFlash, s.flash || 0);
    gl.bindVertexArray(emptyVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);

    // Solids: torso, gloves (and brain in x-ray).
    gl.useProgram(solidProg);
    gl.uniformMatrix4fv(uSolid.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(uSolid.uModel, false, M2W);
    gl.uniform3fv(uSolid.uCam, basis.pos);
    gl.uniform3fv(uSolid.uLight, L);
    gl.bindVertexArray(sphVao);
    gl.disable(gl.CULL_FACE);
    for (const o of s.solids) drawSolid(o.xf, o.color, o);
    // Model -> world mirrors an axis, so model-space meshes wind clockwise on screen.
    gl.enable(gl.CULL_FACE);
    gl.frontFace(gl.CW);

    if (s.xray) {
      gl.useProgram(boneProg);
      gl.uniformMatrix4fv(uBone.uViewProj, false, viewProj);
      gl.uniformMatrix4fv(uBone.uModel, false, M2W);
      for (let i = 0; i < 9; i++) partMats.set(s.parts[i], i * 16);
      gl.uniformMatrix4fv(uBone.uParts, false, partMats);
      gl.uniform3fv(uBone.uCam, basis.pos);
      gl.uniform3fv(uBone.uLight, L);
      gl.bindVertexArray(boneVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, boneLoadBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.boneLoad);
      gl.drawElements(gl.TRIANGLES, face.boneIdx.length, gl.UNSIGNED_SHORT, 0);
    }

    // Skin last so it can be glass in x-ray.
    gl.useProgram(skinProg);
    gl.uniformMatrix4fv(uSkin.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(uSkin.uModel, false, M2W);
    gl.uniform3fv(uSkin.uCam, basis.pos);
    gl.uniform3fv(uSkin.uLight, L);
    gl.uniform1f(uSkin.uXray, s.xray ? 1 : 0);
    gl.uniform1f(uSkin.uRigid, s.rigid ? 1 : 0);
    gl.bindVertexArray(skinVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, skinPosBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.skinPos);
    gl.bindBuffer(gl.ARRAY_BUFFER, skinNormBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.skinNorm);
    gl.bindBuffer(gl.ARRAY_BUFFER, skinStrainBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.skinStrain);
    if (s.xray) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
    }
    gl.drawElements(gl.TRIANGLES, face.skinIdx.length, gl.UNSIGNED_SHORT, 0);
    if (s.xray) {
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    // The brain shows through skull and skin alike.
    if (s.xray && s.brainPos) {
      gl.uniform1f(uSkin.uXray, 2);
      gl.bindVertexArray(brainVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, brainPosBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.brainPos);
      gl.bindBuffer(gl.ARRAY_BUFFER, brainNormBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.brainNorm);
      gl.bindBuffer(gl.ARRAY_BUFFER, brainStrainBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.brainStrain);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disable(gl.DEPTH_TEST);
      gl.drawElements(gl.TRIANGLES, face.brainIdx.length, gl.UNSIGNED_SHORT, 0);
      gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    }
    // Translucent solids (ghost markers).
    if (s.ghosts && s.ghosts.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.disable(gl.DEPTH_TEST);   // seen through the skull
      gl.useProgram(solidProg);
      gl.bindVertexArray(sphVao);
      gl.disable(gl.CULL_FACE);
      for (const o of s.ghosts) drawSolid(o.xf, o.color, o);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.frontFace(gl.CCW);
    gl.bindVertexArray(null);
    return { viewProj, basis };
  }

  return { drawFrame };
}

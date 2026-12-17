// Winter FX Lab's fire, smoke and snow pass in world metres. Birth time
// and seed come from the impact, so orbiting or pausing never respawns it.
import { mulberry32, smoothstep } from "./gl-utils.js";
import { height } from "./landscape.js";
const { sin, cos, min, max, exp, PI } = Math,
  tau = 2 * PI;
export function bursts(cam, mesh, events, time, lights) {
  const sprites = [];
  const { basis, half, center } = cam.view;
  function puff(x, y, z, r, kind, opacity, heat, angle, seed, stage) {
    if (opacity <= 0.003 || r <= 0 || (kind === 3 && cam.span > 330)) return;
    if (
      Math.abs((x - center[0]) * basis[0] + (z - center[2]) * basis[2]) > half[0] + r ||
      Math.abs((x - center[0]) * basis[3] + (y - center[1]) * basis[4] + (z - center[2]) * basis[5]) > half[1] + r
    )
      return;
    const depth = x * basis[6] + y * basis[7] + z * basis[8];
    sprites.push([x, y, z, r, kind, opacity, heat, angle, seed, stage, depth]);
  }
  // Common crosswind integrated over a particle's lifetime. Using birth
  // time keeps every streak continuous when changing speed or pausing.
  const wind = (t) => 0.88 * t + 0.42 * (cos((time - t) * 1.21) - cos(time * 1.21));
  function burst({ x, y, z, age: t, size: k, seed }) {
    const random = mulberry32(seed);
    if (t < 1.6) {
      const flash = exp(-t * 7) * 146 + exp(-t * 1.98) * 45;
      lights.unshift(x, y + k, z, k * flash);
      lights.length = min(lights.length, 16);
    }
    if (t < 0.67) puff(x, y + 0.66 * k, z, k * (2.5 + 3 * t), 0, exp(-t * 6), 1, 0, 0, 3);
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4 + random(),
        speed = k * (1 + random() * 5);
      const up = (3 + random() * 8) * k,
        vx = cos(a) * speed,
        vz = sin(a) * speed;
      const s = (0.038 + random() ** 3 * 0.19) * k,
        spin = random() * 11;
      if (t > 2.7) continue;
      const px = x + vx * t,
        py = y + t * (up - 4.91 * t),
        pz = z + vz * t;
      if (py > height(px, pz))
        mesh.add("box", px, py, pz, s, s * 0.66, s * 1.72, 0x423930, spin * t, a + t * 8, t * 13, 8);
      if (i < 12 && t < 1.86) {
        // Wind pulls the trail away from the core. Larger chunks carry
        // a denser trail than the light splinters.
        const mass = min(1, (s / k) * 5),
          duration = 0.19 + 0.26 * mass;
        for (let l = 0; l < 18; l++) {
          const dt = (l * duration) / 18,
            u = t - dt;
          if (u < 0) break;
          const swirl = sin(l * 2.43 + i) * dt * 0.34;
          const radius = k * (0.066 + 0.062 * mass + dt * 0.54) * (1 + 0.23 * sin(i * 4.6 + l * 3.1));
          puff(
            x + vx * u + swirl + dt * 0.43,
            y + u * (up - 4.91 * u) + swirl,
            z + vz * u - swirl,
            radius,
            2,
            (0.29 + 0.44 * mass) * (1 - dt / duration) * (1 - smoothstep(0.52, 1.73, t)),
            0.48 + 0.38 * sin(i * 7),
            a + l * 1.72 + u,
            seed + i + l,
            5,
          );
        }
      }
    }
    for (let i = 0; i < 80; i++) {
      const a = random() * tau,
        v = k * (1 + random() * 9),
        u = t / (1 + 0.53 * t);
      const px = x + cos(a) * v * u,
        py = y + u * (1 + random() * 10) - t * t * 3.65,
        pz = z + sin(a) * v * u;
      const r = 0.028 + random() * 0.071;
      if (py > height(px, pz) + 0.04) {
        puff(px, py, pz, r, 3, 1 - smoothstep(0.25, 1.44, t), 1, a, 0, 4);
        if (t < 0.58 && i % 3 === 0) {
          const streak = 0.042 * (1 - t);
          mesh.beam(
            [px, py, pz],
            [px - streak * cos(a) * v, py - (streak * (py - y)) / Math.max(t, 0.05), pz - streak * sin(a) * v],
            0.019,
            0.018,
            0xff963c,
            8,
          );
        }
      }
    }
    // Rolling fireball: fast lateral expansion, slower convection and cooling.
    for (let i = 0; i < 28; i++) {
      const a = tau * random(),
        band = i % 3,
        delay = 0.026 * band + random() * 0.12;
      const u = max(0, t - delay),
        grow = 1 - exp(-4.7 * u),
        drift = wind(u) * min(1.46, u * 0.61);
      const radius = k * (0.51 + random() * 0.65 + u * 0.33) * grow;
      const ring = (0.22 + random() * 0.63 + band * 0.49) * grow * k;
      const py = y + k * ((0.22 + random() * 1.14) * grow + u * (1.71 - 0.44 * band + random() * 0.91));
      const heat = 1 - smoothstep(0.18 + random() * 0.4, 1.04 + random() * 0.89, u);
      const alpha = 0.96 * (1 - smoothstep(1.7 + random() * 1.14, 4.7 + random() * 2.6, u));
      puff(
        x + cos(a) * ring + drift,
        py,
        z + sin(a) * ring + drift * 0.29,
        radius,
        1,
        alpha,
        heat,
        a + 0.39 * u,
        seed + i * 3,
        5,
      );
    }
    for (let i = 0; i < 26; i++) {
      const a = (tau * i) / 26,
        r = k * (0.6 + (2.6 + random() * 1.5) * (1 - exp(-1.68 * t)));
      puff(
        x + r * cos(a),
        height(x + r * cos(a), z + r * sin(a)) + 0.18 + 0.36 * t + random() * 0.33,
        z + r * sin(a),
        k * (0.35 + 0.73 * t) * min(1, 6 * t),
        2,
        0.73 * (1 - smoothstep(0.42, 2.52, t)),
        0.96,
        a + t * 0.5,
        i,
        5,
      );
    }
  }
  for (const e of events) {
    const age = time - e.time;
    if (age < 0 || age > 7.5) continue;
    for (const { x, z } of e.points) {
      if (Math.hypot(x - cam.x, z - cam.z) > Math.hypot(...half) / sin(cam.pitch) + 80) continue;
      burst({ x, y: height(x, z) + 0.2, z, age, size: 3.3, seed: (e.time * 337 + Math.round(x + 12 * z)) % 32767 });
    }
  }
  sprites.sort((a, b) => a[10] - b[10]);
  return new Float32Array(sprites.flat());
}

export function plumePass(gl, keep, program, bind, noise, volume) {
  const vao = keep(gl.createVertexArray(), "VertexArray");
  const buffer = keep(gl.createBuffer(), "Buffer");
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 2 ? 2 : 4, gl.FLOAT, false, 44, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  gl.bindVertexArray(null);
  return (view, sprites, clock) => {
    if (!sprites.length) return;
    gl.useProgram(program.program);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, sprites, gl.STREAM_DRAW);
    gl.uniform3fv(program.uCenter, view.center);
    gl.uniformMatrix3fv(program.uBasis, false, view.basis);
    gl.uniform2fv(program.uHalf, view.half);
    gl.uniform1f(program.uTime, clock);
    bind(2, noise);
    gl.uniform1i(program.uNoise, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_3D, volume);
    gl.uniform1i(program.uVolume, 3);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sprites.length / 11);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.bindVertexArray(null);
  };
}

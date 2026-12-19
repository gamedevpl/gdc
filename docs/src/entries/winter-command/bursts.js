// Winter FX Lab's fire, smoke and snow pass in world metres. Birth time
// and seed come from the impact, so orbiting or pausing never respawns it.
import { mulberry32, smoothstep } from "./gl-utils.js";
import { visible } from "./camera.js";
import { height } from "./landscape.js";
const { sin, cos, min, max, exp, PI } = Math,
  tau = 2 * PI;
export function bursts(cam, mesh, events, time, lights, fires = [], heightAt = height, trails = [], snowLevel = 0) {
  const sprites = [];
  const view = cam.view;
  const { basis, half, center } = view;
  function puff(x, y, z, r, kind, opacity, heat, angle, seed, stage) {
    if (opacity <= 0.003 || r <= 0 || (kind === 3 && cam.span > 330)) return;
    if (view.persp) {
      if (!visible(view, { x, z }, y, r)) return;
      const e = view.eye;
      const depth = (x - e[0]) * basis[6] + (y - e[1]) * basis[7] + (z - e[2]) * basis[8];
      if (-depth < (view.clip?.[0] ?? 0.2) + r * 0.25) return;
      sprites.push([x, y, z, r, kind, opacity, heat, angle, seed, stage, depth]);
      return;
    }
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
  function burst({ x, y, z, age: t, size, seed }) {
    const random = mulberry32(seed);
    const k = size * (1 + 0.14 * sin(seed * 3.1));
    const churn = 0.5 + 0.5 * cos(seed * 1.72);
    // Cold powder breaks out sideways while soil rises on steeper arcs.
    // Keep this stream independent from the persistent fragments.
    if (t < 2.8 && cam.span < 520) {
      const roll = mulberry32(seed + 91);
      const fans = cam.span > 190 ? 4 : 9;
      for (let arm = 0; arm < fans; arm++) {
        const a = arm * 2.39 + roll(),
          up = 4.7 + roll() * 8.7,
          lateral = 2.7 + roll() * 5.2;
        const u = t / (1 + 0.95 * t),
          life = 1 - smoothstep(0.42 + roll() * 0.5, 2.4, t);
        for (let i = 0; i < 6; i++) {
          const v = (i + 1) / 6;
          const reach = k * v * lateral * u;
          const tilt = a + (roll() - 0.5) * 0.24;
          const h = y + 0.27 + k * up * u * v - 3.85 * t * t * v;
          const r = k * (0.09 + 0.26 * (1 - v) + roll() * 0.13) * (1 + 0.46 * t) * min(1, t * 18);
          if (h + r < y) continue;
          puff(
            x + reach * cos(tilt) + wind(t) * 0.5,
            h,
            z + reach * sin(tilt),
            r,
            2,
            life * (0.98 - 0.26 * v),
            0,
            tilt + t * 0.67,
            seed + i + arm * 9,
            6,
          );
        }
      }
    }
    if (t < 1.6) {
      const flash = exp(-t * 24) * 22 + exp(-t * 5.8) * 9;
      lights.unshift(x, y + k, z, k * flash);
      lights.length = min(lights.length, 16);
    }
    if (t < 0.44) puff(x, y + 0.71 * k, z, k * (1.07 + 2.2 * t), 0, exp(-t * 14.6), 1, 0, 0, 3);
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
      if (py > heightAt(px, pz))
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
      if (t < 2.1 && py > heightAt(px, pz) + 0.04) {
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
    // Hot gas rolls over quickly. Soil stalls and falls back while a
    // broader, translucent veil of snow keeps travelling downwind.
    const lift = 0.62 + 0.64 * churn;
    const shear = cos(seed * 0.82),
      veer = sin(seed * 1.64);
    for (let i = 0; i < 15; i++) {
      const a = tau * random(),
        band = i % 3,
        delay = 0.034 * band + 0.16 * random();
      const u = max(0, t - delay),
        grow = 1 - exp(-5.3 * u);
      const speed = 0.7 + random() * 0.83;
      const rise = (0.76 + random() * 1.7 - 0.23 * band) * lift;
      const h = (rise * u) / (1 + 0.24 * u);
      const drift = wind(u) * min(3.2, 1 + 0.69 * h);
      const curl = sin(a + u * 0.88) * 0.33 * grow;
      const ring = (0.34 + 0.44 * band + random() * 0.58) * k * grow * (1 + u * speed * 0.27);
      const radius = k * (0.72 + random() * 0.86 + u * 0.34 * speed) * grow;
      const heat = 1 - smoothstep(0.04 + random() * 0.13, 0.56 + random() * 0.76, u);
      const alpha = (0.81 + 0.16 * heat) * exp(-0.19 * u) * (1 - smoothstep(0.85 + random(), 4.3 + random() * 2.9, u));
      puff(
        x + ring * cos(a + curl) + drift + shear * h,
        y + k * (0.58 * grow + h) + 0.35 * u,
        z + ring * sin(a + curl) + drift * 0.47 + veer * h,
        radius,
        1,
        alpha,
        heat,
        a + 0.39 * u,
        seed + i * 3,
        5,
      );
    }
    for (let i = 0; i < 9; i++) {
      const a = tau * random(),
        v = random(),
        u = t * (0.72 + random() * 0.41);
      const d = k * (1 + v * 1.7) * (1 - exp(-1.64 * u)) + 0.48 * u;
      const drift = wind(u) * (1.25 + 1.92 * v);
      const fade = smoothstep(0.09, 0.85, t) * (1 - smoothstep(1.1 + v * 2, 6.6 + v * 3.1, t));
      puff(
        x + cos(a) * d + drift,
        y + 0.36 + k * (1 - v) * Math.log1p(u),
        z + sin(a) * d + drift * 0.47,
        k * (0.86 + 0.44 * u),
        2,
        0.185 * fade,
        0.28 + 0.36 * v,
        a + 0.08 * u,
        seed + 7 * i,
        5,
      );
    }
    // A fast, low front of snow outruns the dirt and combustion products.
    if (t < 1.46)
      for (let j = 0; j < 29; j++) {
        const a = (tau * j) / 29 + seed * 0.382,
          speed = 1 + 0.088 * sin(seed + j * 1.7);
        const d = k * speed * (0.67 + 5.33 * (1 - exp(-4.3 * t)));
        const px = x + d * cos(a),
          pz = z + d * sin(a);
        puff(
          px,
          heightAt(px, pz) + 0.18 + 0.59 * t,
          pz,
          k * (0.42 + 0.94 * t),
          2,
          0.46 * (1 - smoothstep(0.04, 1.43, t)),
          0.9,
          a + 0.21 * t,
          j + seed,
          8,
        );
      }
    if (t > 3.1) return;
    for (let i = 0; i < 26; i++) {
      const a = (tau * i) / 26 + 0.39 * sin(seed + i * 11),
        r = k * (0.6 + (1.7 + random() * 2.67) * (1 - exp(-1.97 * t)));
      puff(
        x + r * cos(a),
        heightAt(x + r * cos(a), z + r * sin(a)) + 0.18 + (0.49 + 0.87 * random()) * t,
        z + r * sin(a),
        k * (0.42 + 0.78 * t) * min(1, 6 * t) * (1 + 0.34 * sin(i * 9.39 + seed)),
        2,
        0.43 * (1 - smoothstep(0.31, 2.66, t)),
        0.51 + 0.34 * (1 - churn) + 0.14 * cos(i * 5),
        a + t * 0.5,
        i,
        5,
      );
    }
  }
  for (const [x, y, z, r, alpha, seed, brightness = 0.43, kind = 2] of trails)
    puff(x, y, z, r, kind, alpha, brightness, kind === 4 ? time : seed * 1.72, seed, 5);
  // 3D world-space wind-drifted snow flurries around perspective feeds (intensifies during a squall).
  if (view.persp && view.eye) {
    const [ex, ey, ez] = view.eye;
    const cell = 28;
    const ox = Math.floor(ex / cell) * cell,
      oz = Math.floor(ez / cell) * cell;
    const flurryCount = Math.round(24 + 42 * snowLevel);
    const windSpeed = 1 + 2.4 * snowLevel;
    for (let i = 0; i < flurryCount; i++) {
      const s1 = (i * 0.75487766 + 0.13) % 1,
        s2 = (i * 0.56984029 + 0.47) % 1,
        s3 = (i * 0.38196601 + 0.29) % 1;
      const wx = ox + ((((s1 * cell + time * (1.2 + s3 * 0.8) * windSpeed + sin(time + i) * 0.5) % cell) + cell) % cell) - cell * 0.5;
      const wz = oz + ((((s2 * cell + time * (0.5 + s1 * 0.35) * windSpeed) % cell) + cell) % cell) - cell * 0.5;
      const wy = ey - 1.5 + ((((s3 * 11 - time * (0.85 + s2 * 0.5) * (1 + snowLevel)) % 11) + 11) % 11);
      const dx = wx - ex,
        dz = wz - ez;
      if (dx * dx + dz * dz < 16) continue;
      puff(wx, wy, wz, (0.015 + s3 * 0.014) * (1 + 0.45 * snowLevel), 2, (0.13 + 0.11 * s2) * (1 + 0.75 * snowLevel), 0.88, time + i, i * 17, 5);
    }
  }
  for (const e of events) {
    const age = time - e.time;
    if (age < 0 || age >= 25) continue;
    for (const point of e.points) {
      const { x, z } = point;
      const y = e.y ?? heightAt(x, z) + 0.2;
      if (!visible(cam.view, point, y, 60 + age * 3.4)) continue;
      const size = e.size ?? 3.3 * (e.power ?? 1),
        seed = (e.time * 337 + Math.round(x + 12 * z)) % 32767;
      const life = e.size ? age * 2.7 : age;
      if (life < 9.7) burst({ x, y, z, age: life, size, seed });
      if (e.size || age < 0.19) continue;
      // The tumbling head and its trailing stem advect along the same
      // wind vector used by smokeBetween. No camera-ranked plume slots.
      const k = size / 3.3;
      const grow = 1 - exp(-age * 1.46);
      const alpha = smoothstep(0.19, 1.39, age) * (1 - smoothstep(3, 25, age));
      const lift = (4.86 * grow + 0.68 * age) * k * (1 + 0.16 * sin(seed));
      for (let i = 0; i < 3; i++) {
        const a = seed * 0.71 + i * 2.4;
        const u = 1 - i * 0.34;
        const radius = (1.34 + 5.97 * grow + 0.73 * age) * k * (0.74 + 0.26 * u) * (0.96 + 0.15 * cos(seed + 7 * i));
        const d = (0.26 + 0.8 * u) * age;
        puff(
          x + 2.85 * d + cos(a) * radius * 0.27,
          y + 0.78 + lift * u,
          z + 1.35 * d + sin(a) * radius * 0.29,
          radius,
          4,
          alpha * (0.39 + 0.38 * u),
          i === 2 ? 0.46 : 0.04,
          age,
          seed + i * 179,
          9,
        );
      }
    }
  }
  // FX Lab's continuous fire column. Keep smaller flames at the engine
  // after a penetration and vent a destroyed hull through the open ring.
  for (const p of fires) {
    const age = time - p.at,
      k = p.wreck ? 1.17 : 0.66;
    const fade = smoothstep(0, 0.37, age) * (1 - smoothstep(39, 77, age));
    if (!fade) continue;
    const y = heightAt(p.x, p.z) + 1.85;
    if (lights.length < 16 && cam.span < 330)
      lights.push(p.x, y + 0.56, p.z, k * fade * (1.9 + 0.68 * sin(age * 14) + 0.49 * cos(age * 21)));
    const count = cam.span > 320 ? 9 : 28;
    for (let i = 0; i < count; i++) {
      const u = (age * 0.29 + i / count) % 1,
        t = u / 0.29;
      if (t > age) continue;
      const drift = wind(t) * u;
      puff(
        p.x + drift + (0.35 + 0.61 * u) * sin(i * 17),
        y + 7.5 * k * u,
        p.z + 0.49 * cos(9 * i) + drift * 0.31,
        k * (0.61 + u * 1.76),
        1,
        0.94 * (1 - u * u) * fade,
        1 - smoothstep(0.04, 0.37, u),
        i + u,
        i * 13,
        5,
      );
    }
    // Glowing sparks and rising embers swirling out of burning wrecks up close.
    if (cam.persp || cam.span < 200) {
      for (let j = 0; j < 10; j++) {
        const eu = (age * 0.62 + j * 0.1 + (p.x * 0.13 % 1)) % 1;
        const ex = p.x + wind(eu * 1.4) * eu * 1.3 + sin(j * 11 + age * 4.5) * (0.45 + eu * 1.1);
        const ey = y + 0.3 + eu * 5.8 * k;
        const ez = p.z + cos(j * 13 + age * 3.8) * (0.45 + eu * 1.1) + eu * 0.55;
        const es = (0.045 + 0.03 * (j % 3)) * (1 - eu * 0.65);
        mesh.add("ball", ex, ey, ez, es, es, es, j % 2 ? 0xffae3a : 0xff621a, 0, 0, 0, 7);
      }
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
  return (view, sprites, clock, depth) => {
    if (!sprites.length) return;
    gl.useProgram(program.program);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, sprites, gl.STREAM_DRAW);
    gl.uniform3fv(program.uCenter, view.center);
    gl.uniformMatrix3fv(program.uBasis, false, view.basis);
    gl.uniform2fv(program.uHalf, view.half);
    gl.uniform1f(program.uPersp, view.persp ? 1 : 0);
    gl.uniform3fv(program.uEye, view.eye ?? view.center);
    gl.uniform2fv(program.uFov, view.fov ?? [1, 1]);
    gl.uniform2fv(program.uClip, view.clip ?? [0.22, 1400]);
    gl.uniform1f(program.uTime, clock);
    bind(1, depth);
    gl.uniform1i(program.uOpaque, 1);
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

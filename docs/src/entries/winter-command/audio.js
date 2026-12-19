import { obstruction } from "./sight.js";
import { clamp, smoothstep } from "./gl-utils.js";
const clips = ["wind", "diesel", "rifle", "cannon", "shell", "snow", "hull", "metal", "fire", "ramp", "incoming"];
const hqClips = ["thump", "tail", "grit", "pass"];
// An orthographic projection has no eye position. Put the listener just
// behind the focal plane, along its normal, and back away on zoom-out.
export function position(view, point) {
  if (!view || !point) return { pan: 0, gain: 1, distance: 0, cutoff: 20000, send: 0, delay: 0 };
  const { basis, center, half } = view;
  if (view.persp && view.eye) {
    const x = point[0] - view.eye[0],
      y = point[1] - view.eye[1],
      z = point[2] - view.eye[2];
    const lateral = x * basis[0] + y * basis[1] + z * basis[2];
    const distance = Math.hypot(x, y, z);
    const pan = clamp((1.48 * lateral) / Math.hypot(1.1, distance), -0.96, 0.96);
    const isHelmet = view.opticMode === 1;
    const isVehicle = view.opticMode === 2;
    // Helmet mic has strong near-field presence and steep rolloff so distant sectors stay background ambience.
    const gain = isHelmet
      ? 1.52 / (1 + (distance / 4.8) ** 2) ** 0.72
      : 1.24 / (1 + (distance / 6.2) ** 2) ** 0.55;
    const rawCutoff = isHelmet
      ? 900 + 14800 / (1 + (distance / 11) ** 1.85)
      : 1150 + 17200 / (1 + (distance / 14) ** 1.65);
    // Enclosed APC armour muffles outside air; helmet mic preserves razor-crisp close transients.
    const cutoff = isVehicle ? Math.min(1850, rawCutoff * 0.44) : isHelmet ? Math.min(13800, rawCutoff) : rawCutoff;
    const send = isVehicle
      ? 0.12 + 0.22 * smoothstep(1.8, 22, distance)
      : isHelmet
        ? 0.045 + 0.48 * smoothstep(2.2, 26, distance)
        : 0.065 + 0.44 * smoothstep(1.8, 28, distance);
    // True speed-of-sound propagation delay (343 m/s, up to 1.65 s across the snow valley).
    return { pan, gain: isVehicle ? gain * 0.66 : gain, distance, cutoff, send, delay: Math.min(1.65, distance / 343) };
  }
  const x = point[0] - center[0],
    y = point[1] - center[1],
    z = point[2] - center[2];
  // Mix the optical feed with the airborne microphone. A zoomed-in
  // target retains more local detail than a pass at map scale.
  const eye = 0.42 + 0.85 * half[1] * Math.sqrt(view.magnification ?? 1);
  const lateral = x * basis[0] + y * basis[1] + z * basis[2];
  const distance = Math.hypot(x - eye * basis[6], y - eye * basis[7], z - eye * basis[8]);
  const pan = clamp((1.34 * lateral) / Math.hypot(1.5, distance), -0.94, 0.94);
  const gain = 1.18 / (1 + (distance / 5.3) ** 2) ** 0.53;
  const cutoff = 1150 + 17200 / (1 + (distance / 11) ** 1.76);
  const send = 0.055 + 0.36 * smoothstep(1.4, 18, distance);
  return { pan, gain, distance, cutoff, send, delay: Math.min(0.18, distance / 343) };
}

// Closest point along a shot, measured from the perspective eye or the plane under the drone.
export function flyPast(shot, view) {
  if (!shot.to || !shot.flight) return;
  const [x, y, z] = shot.pos,
    dx = shot.to[0] - x,
    dy = shot.to[1] - y,
    dz = shot.to[2] - z;
  const d = dx * dx + dz * dz;
  if (d < 36) return;
  if (view.persp && view.eye) {
    const [ex, ey, ez] = view.eye;
    const len2 = d + dy * dy;
    const u = ((ex - x) * dx + (ey - y) * dy + (ez - z) * dz) / len2;
    const age = shot.age - u * shot.flight;
    if (u < 0.05 || u > 0.96 || age < 0 || age > 0.12) return;
    const p = [x + u * dx, y + u * dy, z + u * dz];
    if (Math.hypot(ex - p[0], ey - p[1], ez - p[2]) < 9.8) return p;
    return;
  }
  if (view.half[1] > 40) return;
  const u = ((view.center[0] - x) * dx + (view.center[2] - z) * dz) / d;
  const age = shot.age - u * shot.flight;
  if (u < 0.08 || u > 0.95 || age < 0 || age > 0.1) return;
  const p = [x + u * dx, y + (shot.to[1] - y) * u, z + u * dz];
  if (Math.hypot(view.center[0] - p[0], view.center[2] - p[2]) < 4.8) return p;
}
export function createWinterAudio(host) {
  let ctx,
    view,
    enabled = false,
    field,
    lastStep = -Infinity;
  const rounds = new Map();
  const samples = new Map(),
    pending = new Map(),
    active = new Set(),
    beds = new Map(),
    played = {};
  let lastOpticMode = 0,
    lastLost = false,
    lastTurretYaw = 0,
    lastFoley = -Infinity,
    lastIdleFoley = -Infinity,
    stepSide = 1,
    lastEye = null,
    lastClock = -Infinity,
    shotSeq = 0;
  // Deterministic PRNG noise for procedural impulse responses & foley synthesis.
  function pNoise(i, seed) {
    let n = Math.imul(i ^ seed, 374761393) + Math.imul(seed + 17, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return (((n ^ (n >>> 16)) >>> 0) / 4294967295) * 2 - 1;
  }
  function makeIR(mode) {
    const sr = ctx.sampleRate;
    const dur = mode === "cabin" ? 0.38 : mode === "trench" ? 0.95 : 1.55;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(2, len, sr);
    const taps =
      mode === "cabin"
        ? [
            [0.003, 0.72, -0.5],
            [0.009, 0.54, 0.6],
            [0.017, 0.38, -0.7],
            [0.029, 0.24, 0.5],
          ]
        : mode === "trench"
          ? [
              [0.006, 0.68, -0.75],
              [0.014, 0.52, 0.72],
              [0.028, 0.36, -0.58],
              [0.062, 0.25, 0.65],
              [0.125, 0.16, -0.45],
            ]
          : [
              [0.018, 0.52, -0.82],
              [0.041, 0.44, 0.78],
              [0.078, 0.34, -0.68],
              [0.135, 0.24, 0.71],
              [0.215, 0.17, -0.55],
            ];
    const decayRate = mode === "cabin" ? 11.5 : mode === "trench" ? 4.4 : 2.65;
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp1 = 0,
        lp2 = 0;
      const seed = (ch + 1) * 9137 + (mode === "cabin" ? 101 : mode === "trench" ? 211 : 307);
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * decayRate);
        const raw = pNoise(i, seed);
        // Snow absorbs highs progressively over time; armoured hull resonates in low-mids.
        const alpha = mode === "cabin" ? 0.24 : Math.max(0.055, 0.36 * Math.exp(-t * 2.2));
        lp1 = lp1 + alpha * (raw - lp1);
        lp2 = lp2 + alpha * (lp1 - lp2);
        const body = mode === "cabin" ? lp2 + 0.14 * Math.sin(2 * Math.PI * t * 145) * Math.exp(-t * 14) : lp2;
        data[i] = body * env * 0.46;
      }
      for (const [sec, amp, pan] of taps) {
        const idx = Math.floor(sec * sr);
        const gainCh = amp * (ch === 0 ? Math.max(0.2, 0.5 - pan * 0.5) : Math.max(0.2, 0.5 + pan * 0.5));
        for (let k = 0; k < 24 && idx + k < len; k++) {
          data[idx + k] += gainCh * Math.exp(-k * 0.22) * pNoise(k + idx, seed + 53) * 0.65;
        }
      }
    }
    return buf;
  }
  // Multi-environment procedural ConvolverNode reverb bus (Valley / Trench / Armoured BTR).
  let reflections,
    reverbEnv = "valley";
  function returns() {
    if (reflections) return reflections.input;
    const input = ctx.createBiquadFilter(),
      nodes = [input];
    input.type = "lowpass";
    input.frequency.value = 3400;
    input.Q.value = -2;
    if (typeof ctx.createConvolver === "function") {
      const envs = {};
      for (const mode of ["valley", "trench", "cabin"]) {
        const conv = ctx.createConvolver();
        conv.buffer = makeIR(mode);
        const wet = ctx.createGain();
        wet.gain.value = mode === "valley" ? 0.85 : 0;
        input.connect(conv).connect(wet).connect(host.getSfxBus());
        envs[mode] = wet;
        nodes.push(conv, wet);
      }
      reflections = { input, nodes, envs };
    } else {
      for (const [seconds, pan] of [
        [0.031, -0.83],
        [0.071, 0.79],
      ]) {
        const delay = ctx.createDelay(0.1),
          side = ctx.createStereoPanner();
        delay.delayTime.value = seconds;
        side.pan.value = pan;
        input.connect(delay).connect(side).connect(host.getSfxBus());
        nodes.push(delay, side);
      }
      reflections = { input, nodes, envs: null };
    }
    return input;
  }
  function setReverbEnv(optic) {
    const mode = optic === 2 ? "cabin" : optic === 1 ? "trench" : "valley";
    reverbEnv = mode;
    if (!reflections?.envs) return;
    const t = ctx.currentTime;
    for (const [k, g] of Object.entries(reflections.envs)) {
      g.gain.setTargetAtTime(k === mode ? (mode === "cabin" ? 0.62 : 0.88) : 0, t, 0.08);
    }
    reflections.input.frequency.setTargetAtTime(mode === "cabin" ? 1950 : mode === "trench" ? 3100 : 3800, t, 0.08);
  }
  function reset() {
    rounds.clear();
    lastStep = -Infinity;
    lastFoley = -Infinity;
    lastIdleFoley = -Infinity;
    lastEye = null;
    lastClock = -Infinity;
    beds.clear();
    for (const voice of active) stop(voice);
    for (const node of reflections?.nodes || []) node.disconnect();
    reflections = null;
  }
  function stop(voice) {
    const t = ctx.currentTime;
    voice.gain.gain.setTargetAtTime(0, t, 0.008);
    voice.send?.gain.setTargetAtTime(0, t, 0.008);
    voice.source.stop(t + 0.04);
    active.delete(voice);
  }
  function load(name, decoder) {
    if (pending.has(name) || samples.has(name)) return;
    const url = new URL("./audio/" + name + ".mp3", import.meta.url);
    const task = fetch(url)
      .then(async (response) => {
        if (!response.ok) throw new Error(response.status);
        const buffer = await decoder.decodeAudioData(await response.arrayBuffer());
        samples.set(name, buffer);
      })
      .catch(() => {})
      .finally(() => pending.delete(name));
    pending.set(name, task);
  }

  function sync(paused) {
    const on = host.getSfxOn() && host.isUnlocked() && !paused && !document.hidden;
    if (enabled && !on) reset();
    enabled = on;
    if (!enabled) return;
    ctx = host.getContext();
    if (!pending.size && !samples.size) for (const name of [...clips, ...hqClips]) load(name, ctx);
  }
  // Follow camera moves even during the tail of an impact. Transients
  // stay at their emission point while continuous engines move with the hull.
  function place(voice, initial = false) {
    const { gain, stereo, tone, send, point, level } = voice;
    const pos = position(view, point),
      t = ctx.currentTime;
    function set(param, value) {
      if (initial) param.value = value;
      else param.setTargetAtTime(value, t, 0.032);
    }
    if (field && point && pos.distance > 6.5 && pos.distance < 180) {
      const eye =
        view.persp && view.eye
          ? view.eye
          : view.center.map(
              (v, k) => v + view.basis[k + 6] * Math.min(180, view.half[1] * 0.85 * Math.sqrt(view.magnification ?? 1)),
            );
      if (obstruction(point, eye, field, 0.55)) {
        pos.gain *= 0.46;
        pos.cutoff *= 0.38;
      }
    }
    const amplitude = level * pos.gain;
    set(gain.gain, amplitude);
    set(stereo.pan, pos.pan);
    if (tone) {
      set(tone.frequency, Math.min(ctx.sampleRate * 0.46, pos.cutoff));
      set(send.gain, amplitude * pos.send);
    }
    return pos.delay;
  }
  function start(name, point, level, rate = 1, loop = false, extraDelay = 0, priority = false) {
    const buffer = samples.get(name);
    if (!buffer || active.size >= 48) return;
    // Reserve the top 12 voice slots for close-range / headset cues so distant fire never starves Helmet Cam.
    if (!loop && !priority && active.size >= 36) return;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      stereo = ctx.createStereoPanner();
    source.buffer = buffer;
    source.loop = loop;
    source.playbackRate.value = rate;
    const voice = { source, gain, stereo, point: point?.slice(), level: loop ? 0 : level };
    if (point) {
      // A point source has one position. Leave the wind in native stereo.
      const tone = (voice.tone = ctx.createBiquadFilter()),
        send = (voice.send = ctx.createGain());
      tone.type = "lowpass";
      tone.channelCount = 1;
      tone.channelCountMode = "explicit";
      tone.Q.value = -3;
      source.connect(tone).connect(stereo);
      tone.connect(send).connect(returns());
    } else source.connect(stereo);
    stereo.connect(gain).connect(host.getSfxBus());
    const delay = place(voice, true);
    active.add(voice);
    source.onended = () => {
      active.delete(voice);
      for (const node of [source, voice.tone, voice.send, stereo, gain]) node?.disconnect();
    };
    source.start(ctx.currentTime + (loop ? 0 : delay + extraDelay));
    played[name] = (played[name] || 0) + 1;
    return voice;
  }
  function bed(name, point, level, rate = 1, slot = name) {
    let voice = beds.get(slot);
    if (level <= 0) {
      if (voice) stop(voice);
      beds.delete(slot);
      return;
    }
    if (!voice) {
      voice = start(name, point, level, rate, true);
      if (!voice) return;
      beds.set(slot, voice);
    }
    voice.point = point;
    voice.level = level;
    place(voice);
    voice.source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.06);
  }

  function ensureProc(name) {
    if (samples.has(name) || pending.has(name)) return;
    const sr = ctx.sampleRate;
    if (name === "rotor" || name === "cabin" || name === "ewBuzz" || name === "fpvDive") {
      const dur = name === "cabin" ? 2 : 1;
      const buf = ctx.createBuffer(1, sr * dur, sr),
        data = buf.getChannelData(0);
      let lp = 0,
        lp2 = 0,
        bp = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr,
          w = 2 * Math.PI * t;
        const rnd = pNoise(i, 419);
        lp = lp * 0.88 + rnd * 0.12;
        lp2 = lp2 * 0.96 + lp * 0.04;
        if (name === "rotor") {
          // Gentle seamless distant drone air hum (integer Hz cycles over 1 s, soft low-pass).
          const beat = 0.85 + 0.15 * Math.sin(w * 4);
          const hum = 0.14 * Math.sin(w * 114) + 0.11 * Math.sin(w * 118 + 0.7) + 0.05 * Math.sin(w * 232);
          data[i] = hum * beat + 0.34 * lp2;
        } else if (name === "cabin") {
          // Seamless low-passed armoured hull diesel hum (all integer harmonics over 2 s).
          const cycle = 0.78 + 0.22 * Math.sin(w * 12);
          const eng =
            0.38 * Math.sin(w * 28) +
            0.28 * Math.sin(w * 56 + 0.4) +
            0.14 * Math.sin(w * 84) +
            0.06 * Math.sin(w * 112);
          data[i] = eng * cycle + 0.42 * lp2;
        } else if (name === "ewBuzz") {
          // Subtle intermittent electronic warfare carrier hum.
          const gate = Math.sin(w * 8) > 0 ? 0.85 : 0.22;
          data[i] = gate * (0.18 * Math.sin(w * 480 + 2 * Math.sin(w * 16)) + 0.26 * lp);
        } else {
          // Aerodynamic FPV airframe wind shear + smooth brushless motor hum.
          bp = bp * 0.86 + (rnd - lp) * 0.14;
          data[i] = 0.16 * Math.sin(w * 240) + 0.13 * Math.sin(w * 252) + 0.06 * Math.sin(w * 492) + 0.38 * bp;
        }
      }
      samples.set(name, buf);
      return;
    }
    if (["servo", "grit", "staticBurst", "bolt", "thump", "tail", "foley", "hullPing"].includes(name)) {
      const durMap = {
        servo: 0.22,
        grit: 0.68,
        staticBurst: 0.22,
        bolt: 0.095,
        thump: 0.42,
        tail: 1.75,
        foley: 0.24,
        hullPing: 0.44,
      };
      const dur = durMap[name];
      const buf = ctx.createBuffer(1, Math.floor(sr * dur), sr),
        data = buf.getChannelData(0);
      let prev = 0,
        low = 0,
        hp = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr,
          u = i / data.length,
          w = 2 * Math.PI * t;
        const rnd = pNoise(i, 733);
        prev = prev * 0.65 + rnd * 0.35;
        low = low * 0.94 + rnd * 0.06;
        hp = rnd - prev;
        if (name === "servo") {
          // Flat mechanical electric turret gear whirr (filtered broadband motor noise + faint 310 Hz hum, no vocal pitch sweep).
          const env = Math.sin(Math.PI * u) ** 1.1;
          const gear = (prev - low) * 0.55 + hp * 0.12;
          data[i] = env * (gear * 0.65 + 0.06 * Math.sin(w * 310) + 0.04 * Math.sin(w * 620));
        } else if (name === "grit") {
          // Frozen dirt clods and ice pellets pattering on helmet & sandbags after a nearby blast.
          const pat = Math.abs(rnd) > 0.68 ? rnd * 1.9 : rnd * 0.12;
          data[i] = (prev * 0.35 + pat * 0.65) * Math.exp(-2.8 * t) * Math.min(1, u * 10);
        } else if (name === "staticBurst") {
          data[i] = prev * (0.65 * Math.exp(-7 * t) + 0.15);
        } else if (name === "bolt") {
          // Tight crisp rifle action cycle & brief supersonic snap (no loud metallic clatter).
          const snap = (prev * 0.5 + hp * 0.35) * Math.exp(-t * 140);
          const bt = Math.max(0, t - 0.022);
          const mech = t > 0.022 ? (0.28 * Math.sin(2 * Math.PI * bt * 2150) + 0.32 * hp) * Math.exp(-bt * 95) : 0;
          data[i] = Math.max(-1, Math.min(1, snap * 0.75 + mech * 0.5));
        } else if (name === "thump") {
          // Concussive sub-bass chest thump (88 Hz -> 26 Hz pressure drop) + sharp initial shock snap.
          const freq = 26 + 62 * Math.exp(-t * 11);
          const sub = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 5.8) * Math.min(1, t * 240);
          const snap = rnd * Math.exp(-t * 85) * 0.72;
          data[i] = Math.max(-1, Math.min(1, sub * 0.92 + snap + low * Math.exp(-t * 9) * 0.55));
        } else if (name === "tail") {
          // Deep rolling snow-valley thunder tail after heavy artillery/tank blasts.
          const swell = Math.min(1, t * 5.5) * Math.exp(-t * 1.45);
          const roll = 0.65 + 0.35 * Math.sin(w * 2.4 + 0.7 * Math.sin(w * 5.1));
          data[i] = low * swell * roll * 1.65;
        } else if (name === "foley") {
          // Soft low-passed winter jacket cloth rustle (no harsh high-frequency static).
          const env = Math.sin(Math.PI * u) ** 1.6;
          data[i] = (prev * 0.75 - low * 0.55) * env * 0.52;
        } else {
          // Heavy armoured hull metallic shock resonance inside BTR when a shell hits close.
          const ring =
            (0.45 * Math.sin(w * 112) + 0.32 * Math.sin(w * 248) + 0.18 * Math.sin(w * 465)) * Math.exp(-t * 8.5);
          data[i] = Math.max(-1, Math.min(1, ring + low * Math.exp(-t * 11) * 0.85));
        }
      }
      samples.set(name, buf);
    }
  }
  function cue(name, point, rate, levelOverride = null, extraDelay = 0) {
    if (pending.has(name)) return;
    if (!samples.has(name)) {
      if (["servo", "grit", "staticBurst", "bolt", "thump", "tail", "foley", "hullPing"].includes(name)) {
        ensureProc(name);
      } else {
        const radio = name === "radio";
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * (radio ? 0.115 : 0.125)), ctx.sampleRate);
        const data = buf.getChannelData(0);
        let bp1 = 0,
          bp2 = 0;
        for (let i = 0; i < data.length; i++) {
          const t = i / ctx.sampleRate,
            u = i / data.length;
          const phase = 2 * Math.PI * t;
          const hiss = pNoise(i, 911);
          if (radio) {
            // Subtle crisp military VHF PTT click + brief soft FM squelch tail (zero voice).
            const ptt = u < 0.1 ? Math.sin(phase * 1450) * Math.exp(-t * 280) * 0.42 : 0;
            bp1 = bp1 * 0.72 + hiss * 0.28;
            bp2 = bp2 * 0.92 + bp1 * 0.08;
            const squelch = (bp1 - bp2) * Math.sin(Math.PI * u) ** 1.4 * 0.34;
            const release = u > 0.78 ? Math.sin(phase * 1850) * Math.exp(-(t - 0.09) * 320) * 0.28 : 0;
            data[i] = ptt + squelch + release;
          } else {
            // Crisp supersonic ballistic crack + shock whip.
            data[i] =
              0.42 * Math.sin(phase * (2180 - 1150 * u)) * Math.sin(Math.PI * u) ** 2 + 0.92 * hiss * Math.exp(-48 * t);
          }
        }
        samples.set(name, buf);
      }
    }
    start(name, point, levelOverride ?? (name === "radio" ? 0.34 : 1.08), rate, false, extraDelay, true);
  }
  function ensureStepSample() {
    if (samples.has("step") || pending.has("step")) return;
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.145), ctx.sampleRate),
      data = b.getChannelData(0);
    let lp1 = 0,
      lp2 = 0,
      low = 0;
    for (let j = 0; j < data.length; j++) {
      const t = j / ctx.sampleRate;
      const u = j / data.length;
      const rnd = pNoise(j, 521);
      lp1 = 0.76 * lp1 + 0.24 * rnd;
      lp2 = 0.92 * lp2 + 0.08 * lp1;
      low = 0.96 * low + 0.04 * rnd;
      // Dry powdery winter snow compression crunch + soft muffled boot heel.
      const env = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.3 * Math.exp(-t * 14);
      const grain = (lp1 - lp2) * (0.7 + 0.3 * Math.sin(t * 135)) * env;
      const heel = (Math.sin(2 * Math.PI * 64 * t) * 0.22 + low * 0.45) * Math.exp(-t * 28);
      data[j] = Math.max(-1, Math.min(1, grain * 0.92 + heel));
    }
    samples.set("step", b);
  }
  function airborne(
    camera,
    vehicles,
    height,
    shots,
    impactEvent,
    ground,
    trails,
    clock,
    aircraft = [],
    fires = [],
    camState = null,
  ) {
    field = ground;
    view = camera;
    if (!enabled) return;
    const optic = camera.opticMode ?? 0;
    const isPersp = !!camera.persp && !!camera.eye;
    const listener = isPersp ? camera.eye : camera.center;
    const opticChanged = optic !== lastOpticMode;
    // Purge lingering distant voices from the previous camera so Helmet/BTR acoustics snap in cleanly.
    if (opticChanged) {
      for (const voice of [...active]) {
        if (voice.source.loop) continue;
        if (!voice.point || Math.hypot(voice.point[0] - listener[0], voice.point[2] - listener[2]) > 34) {
          stop(voice);
        }
      }
      lastEye = null;
    }
    for (const voice of active) if (!voice.source.loop) place(voice);
    setReverbEnv(optic);
    // Gait-synced soldier boot snow-crunch & gear foley directly beneath Helmet Cam.
    if (isPersp && optic === 1) {
      const dtEye = clock - lastClock;
      if (lastEye && dtEye > 0.015 && dtEye < 1.5) {
        const speed = Math.hypot(listener[0] - lastEye[0], listener[2] - lastEye[2]) / dtEye;
        const stride = speed > 2.4 ? 0.34 : 0.48;
        if (speed > 0.3 && speed < 14 && clock - lastFoley > stride) {
          lastFoley = clock;
          stepSide = -stepSide;
          const b = camera.basis;
          const bootPt = [
            listener[0] + b[0] * 0.22 * stepSide,
            listener[1] - 1.45,
            listener[2] + b[2] * 0.22 * stepSide,
          ];
          const pitch = 0.9 + 0.22 * (((shotSeq++ * 7) % 5) / 4);
          ensureStepSample();
          start("step", bootPt, Math.min(0.46, 0.28 + speed * 0.045), pitch, false, 0, true);
          cue("foley", null, 0.92 + 0.18 * (((shotSeq * 5) % 4) / 3), Math.min(0.2, 0.11 + speed * 0.025));
        } else if (speed <= 0.3 && clock - lastIdleFoley > 4.2) {
          lastIdleFoley = clock;
          cue("foley", null, 0.84 + 0.12 * (((shotSeq++ * 3) % 4) / 3), 0.08);
        }
      }
      lastEye = [listener[0], listener[1], listener[2]];
      lastClock = clock;
    } else {
      lastEye = null;
    }
    const snowAmt = ground?.combined?.snow || 0;
    const windGain =
      optic === 4
        ? 0.14 + 0.1 * snowAmt // Exposed OP mast wind
        : optic === 2
          ? 0.02 + 0.018 * snowAmt // Muffled inside BTR/tank hull
          : optic === 1
            ? 0.052 + 0.068 * snowAmt // Close helmet mic winter air (keeps footsteps & close snaps prominent)
            : 0.082 + 0.068 * snowAmt;
    bed("wind", null, windGain, optic === 4 ? 1.24 : optic === 2 ? 0.68 : optic === 1 ? 0.88 : 1);

    // Distinct per-camera acoustic beds (Drone rotor / EW buzz / APC cabin / FPV dive scream).
    const ew = camState?.ewStrength ?? 0;
    const lowAlt = camState?.altitudeMode === "low";
    const lost = !!camState?.lost;
    if (optic === 0) {
      ensureProc("rotor");
      bed("rotor", null, lowAlt ? 0.032 : 0.014, lowAlt ? 1.04 : 0.9);
    } else bed("rotor", null, 0);
    if (ew > 0.12 || lost) {
      ensureProc("ewBuzz");
      bed("ewBuzz", null, lost ? 0.2 : Math.min(0.18, ew * 0.22), 0.92 + 0.25 * Math.sin(clock * 7));
    } else bed("ewBuzz", null, 0);
    if (optic === 2) {
      ensureProc("cabin");
      const speedK = Math.min(1, (camState?.speed ?? 0) / 35);
      bed("cabin", null, 0.15 + 0.06 * speedK, 0.88 + 0.32 * speedK);
      const yawNow = camState?.lookYaw ?? 0;
      if (Math.abs(yawNow - lastTurretYaw) > 0.06) {
        const lastS = rounds.get("servo");
        if (!lastS || ctx.currentTime - lastS > 0.32) {
          rounds.set("servo", ctx.currentTime);
          cue("servo", null, 0.95 + 0.15 * Math.random(), 0.15);
        }
        lastTurretYaw = yawNow;
      }
    } else bed("cabin", null, 0);
    if (optic === 3 && !lost) {
      ensureProc("fpvDive");
      const diveT = Math.max(0, Math.min(1, 1 - (camState?.eta ?? 4) / 8));
      bed("fpvDive", null, 0.24 + 0.16 * diveT, 0.88 + 0.62 * diveT * diveT);
    } else bed("fpvDive", null, 0);
    if ((lost && !lastLost) || (opticChanged && optic > 0)) {
      if (lost && !lastLost) cue("staticBurst", null, 1, 0.28);
      else if (optic === 2) cue("servo", null, 0.9, 0.16);
      else if (optic > 0) cue("radio", null, 1.08, 0.16);
    }
    lastOpticMode = optic;
    lastLost = lost;

    const call = ground?.combined?.log?.at(-1);
    if (call && clock - call.time < 0.38 && call !== rounds.get("radio")) {
      rounds.set("radio", call);
      cue("radio", null, ["lostSector", "regroup", "denied"].includes(call.type) ? 0.74 : 1);
    }
    for (let i = 0; i < 4; i++) {
      const car = vehicles[i];
      const point = car ? [car.x, height(car.x, car.z) + 1, car.z] : listener;
      const carLevel = car ? (optic === 2 ? 0.12 : 0.19) : 0;
      bed("diesel", point, carLevel, 0.89 + i * 0.067, "motor" + i);
    }
    const jet = aircraft
      .filter((p) => !p.scout && !p.heli && !p.fpv)
      .sort(
        (a, b) =>
          Math.hypot(a.x - listener[0], a.z - listener[2]) - Math.hypot(b.x - listener[0], b.z - listener[2]),
      )[0];
    // Blade pulses and the higher four-motor buzz follow the 3D emitters.
    for (const type of ["heli", "fpv"]) {
      const vehicle = aircraft
        .filter((p) => p[type])
        .sort(
          (a, b) =>
            Math.hypot(a.x - listener[0], a.z - listener[2]) - Math.hypot(b.x - listener[0], b.z - listener[2]),
        )[0];
      const fast = type === "fpv";
      if (vehicle && !samples.has(type)) {
        const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate),
          data = buf.getChannelData(0);
        let air = 0;
        for (let i = 0; i < data.length; i++) {
          const t = (i / ctx.sampleRate) * Math.PI * 2;
          air = air * 0.72 + (Math.random() - 0.5) * 0.49;
          const pulse = (0.5 + 0.5 * Math.cos(t * 18)) ** 4;
          data[i] = fast
            ? 0.13 * Math.sin(t * 198 + Math.sin(t * 7)) +
              0.13 * Math.sin(t * 213) +
              0.07 * Math.sin(t * 403) +
              0.22 * air
            : (0.19 + 0.8 * pulse) * (0.46 * Math.sin(t * 74) + 0.26 * Math.sin(t * 112) + air * 0.7) +
              0.13 * Math.sin(t * 35);
        }
        samples.set(type, buf);
      }
      bed(
        type,
        vehicle ? [vehicle.x, vehicle.y ?? height(vehicle.x, vehicle.z) + vehicle.h, vehicle.z] : camera.center,
        vehicle ? (fast ? 0.53 : 1.75) : 0,
        fast ? 1 + 0.07 * Math.sin(clock * 4) : 1 + 0.04 * Math.cos(clock * 2),
      );
    }
    bed(
      "wind",
      jet ? [jet.x, jet.y ?? height(jet.x, jet.z) + jet.h, jet.z] : camera.center,
      jet ? 1.7 : 0,
      2.3,
      "flyby",
    );
    const burning = fires[0];
    const flame = burning ? [burning.x, height(burning.x, burning.z) + 2.5, burning.z] : null;
    bed("fire", flame, burning?.at != null ? 0.35 * (1 - smoothstep(39, 77, clock - burning.at)) : 0);
    // Sort eligible shots by distance to listener so close-up squad fire & snaps ALWAYS win voice priority!
    const distanceTo = (point) => Math.hypot(point[0] - listener[0], point[2] - listener[2]);
    const maxRifle = optic === 1 ? 155 : optic === 2 ? 120 : 265;
    const maxHeavy = optic === 1 ? 380 : optic === 2 ? 360 : 540;
    const nearbyShots = [];
    for (const shot of shots) {
      if (shot.age < 0) continue;
      const d = distanceTo(shot.pos);
      if (d > (shot.vehicle || shot.sample ? maxHeavy : maxRifle)) continue;
      nearbyShots.push({ shot, d });
    }
    nearbyShots.sort((a, b) => a.d - b.d);
    for (const { shot, d: sDist } of nearbyShots) {
      if (ground?.combined || isPersp) {
        const pass = flyPast(shot, view),
          last = rounds.get("pass");
        const passGap = isPersp ? 0.09 : 0.14;
        if (pass && shot.at !== last?.at && (!last || ctx.currentTime - last.time > passGap)) {
          rounds.set("pass", { at: shot.at, time: ctx.currentTime });
          cue("pass", pass, shot.vehicle ? 0.69 : 1.03, isPersp ? 1.18 : 1.02);
        }
      }
      const prev = rounds.get(shot.id);
      if (shot.age < 0.12 && shot.at !== prev?.at && (!prev || ctx.currentTime - prev.time > (shot.mg ? 0.071 : 0.2))) {
        rounds.set(shot.id, { at: shot.at, time: ctx.currentTime });
        const rr = 0.93 + 0.14 * ((((++shotSeq) * 13) % 7) / 6);
        const isClose = isPersp && sDist < 42;
        if (shot.sample)
          start(
            shot.sample,
            shot.pos,
            shot.sample === "incoming" ? 0.22 : 0.73,
            (shot.sample === "metal" ? 1.22 : 1) * rr,
            false,
            0,
            isClose,
          );
        else if (shot.vehicle) {
          start(shot.rocket ? "shell" : "cannon", shot.pos, 1.14, (shot.rocket ? 1.1 : 1.45) * rr, false, 0, isClose);
          if (isPersp && sDist < 85) cue("thump", shot.pos, 0.95 * rr, 0.72);
        } else {
          start("rifle", shot.pos, shot.mg ? 1.64 : 2.1, (shot.mg ? 0.81 : 1) * rr, false, 0, isClose);
          if (isPersp && sDist < 28) cue("bolt", shot.pos, (shot.mg ? 0.9 : 1.04) * rr, 0.26);
        }
      }
    }
    // Nearby squadmates' boots crunching in stereo snow (scan recent entries without premature break across groups).
    if (samples.size >= clips.length && clock > lastStep + 0.16 && (isPersp || view.half[1] < 36)) {
      const stepRad = isPersp ? 12 : 12;
      const minStep = isPersp && optic === 1 ? 1.1 : 0;
      const startIdx = Math.max(0, trails.length - 220);
      for (let i = trails.length - 1; i >= startIdx; i--) {
        const [x, z, , , at] = trails[i];
        if (at < clock - 0.14 || at > clock) continue;
        const sd = Math.hypot(x - listener[0], z - listener[2]);
        if (sd < minStep || sd > stepRad) continue;
        ensureStepSample();
        start("step", [x, height(x, z) + 0.34, z], isPersp ? 0.34 : 0.26, 0.92 + 0.18 * Math.abs(Math.sin(at * 53)), false, 0, isPersp);
        lastStep = clock;
        break;
      }
    }
    if (impactEvent) {
      const { point, serial } = impactEvent;
      const pitch = 0.88 + 0.045 * ((serial * 3) % 5);
      const blast = ["hull", "shell", "cannon"][serial % 3];
      const bDist = distanceTo(point);
      const isNearBlast = isPersp && bDist < 95;
      start(blast, point, blast === "hull" ? 0.92 : 0.8, pitch, false, 0, isNearBlast);
      start("snow", point, 0.24, pitch, false, 0, isNearBlast);
      // Multi-layer physical explosion: sub-bass chest thump up close + rolling winter valley thunder tail.
      if (isPersp && bDist < 115) cue("thump", point, 0.92 + 0.04 * (serial % 4), 0.78);
      if (bDist < 420) cue("tail", point, 0.86 + 0.06 * (serial % 5), isPersp ? 0.52 : 0.34, 0.09);
      if (isPersp && optic === 1 && bDist < 58) {
        // Close blast rains frozen dirt and snow across the soldier's helmet and sandbags after the wave passes.
        cue("grit", null, 0.88 + 0.22 * ((serial * 7) % 3), 0.42, Math.min(0.45, bDist / 343 + 0.16));
      }
      if (isPersp && optic === 2 && bDist < 78) {
        // Armoured BTR chassis rings with dull steel concussion from nearby blasts.
        cue("hullPing", null, 0.9 + 0.06 * (serial % 4), 0.36, Math.min(0.45, bDist / 343));
      }
    }
  }
  return {
    airborne,
    pingRadio(rate = 1.06) {
      if (enabled) cue("radio", null, rate, 0.26);
    },
    reset,
    sync,
    debug: () => ({
      enabled,
      loaded: clips.filter((k) => samples.has(k)).length,
      hqLoaded: hqClips.filter((k) => samples.has(k)).length,
      active: active.size,
      reverb: reverbEnv,
      loops: [...new Set([...beds.keys()].map((k) => (k.startsWith("motor") ? "diesel" : k)))],
      played: { ...played },
    }),
  };
}

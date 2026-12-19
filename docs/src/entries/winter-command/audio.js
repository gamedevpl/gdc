import { obstruction } from "./sight.js";
import { clamp, smoothstep } from "./gl-utils.js";
const clips = ["wind", "diesel", "rifle", "cannon", "shell", "snow", "hull", "metal", "fire", "ramp", "incoming"];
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
    const pan = clamp((1.42 * lateral) / Math.hypot(1.2, distance), -0.95, 0.95);
    const gain = 1.24 / (1 + (distance / 6.2) ** 2) ** 0.55;
    const isHelmet = view.opticMode === 1;
    const isVehicle = view.opticMode === 2;
    const rawCutoff = 1150 + 17200 / (1 + (distance / 13) ** 1.7);
    // Helmet mic softens piercing highs slightly; enclosed APC armour muffles outside air.
    const cutoff = isVehicle ? Math.min(2600, rawCutoff * 0.55) : isHelmet ? Math.min(7200, rawCutoff * 0.84) : rawCutoff;
    const send = 0.045 + 0.34 * smoothstep(1.4, 15, distance);
    return { pan, gain: isVehicle ? gain * 0.72 : gain, distance, cutoff, send, delay: Math.min(0.085, distance / 343) };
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
  const send = 0.045 + 0.34 * smoothstep(1.4, 15, distance);
  return { pan, gain, distance, cutoff, send, delay: Math.min(0.085, distance / 343) };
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
    if (Math.hypot(ex - p[0], ey - p[1], ez - p[2]) < 7.2) return p;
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
  // One pair of short, dark returns for the field. No feedback loop.
  let reflections;
  function returns() {
    if (reflections) return reflections.input;
    const input = ctx.createBiquadFilter(),
      nodes = [input];
    input.type = "lowpass";
    input.frequency.value = 2650;
    input.Q.value = -3;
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
    reflections = { input, nodes };
    return input;
  }
  function reset() {
    rounds.clear();
    lastStep = -Infinity;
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
    if (!pending.size && !samples.size) for (const name of clips) load(name, ctx);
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
    if (field && point && pos.distance < 180) {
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
  function start(name, point, level, rate = 1, loop = false) {
    const buffer = samples.get(name);
    if (!buffer || active.size >= 32) return;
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
    source.start(ctx.currentTime + (loop ? 0 : delay));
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
    if (samples.has(name)) return;
    const sr = ctx.sampleRate;
    if (name === "rotor" || name === "cabin" || name === "ewBuzz" || name === "fpvDive") {
      const buf = ctx.createBuffer(1, sr, sr),
        data = buf.getChannelData(0);
      let lp = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr,
          w = 2 * Math.PI * t;
        const rnd = Math.sin(i * 19.37) * Math.sin(i * 0.7131) * Math.sin(i * 0.419);
        lp = lp * 0.86 + rnd * 0.14;
        if (name === "rotor") {
          // Subtle four-rotor drone whirr + air rush.
          data[i] = 0.22 * Math.sin(w * 118) + 0.16 * Math.sin(w * 124 + 0.7) + 0.09 * Math.sin(w * 242) + 0.34 * lp;
        } else if (name === "cabin") {
          // Enclosed armoured hull diesel throb + low chassis resonance.
          data[i] =
            (0.65 + 0.35 * Math.sin(w * 17)) * (0.44 * Math.sin(w * 46) + 0.28 * Math.sin(w * 92) + 0.16 * Math.sin(w * 138)) +
            0.22 * lp;
        } else if (name === "ewBuzz") {
          // Sweeping electronic warfare interference buzz.
          const gate = Math.sin(w * 11) > -0.25 ? 1 : 0.18;
          data[i] = gate * (0.3 * Math.sin(w * 640 + 4 * Math.sin(w * 29)) + 0.48 * rnd);
        } else {
          // High-RPM brushless FPV quad dive scream.
          data[i] =
            0.22 * Math.sin(w * 340 + Math.sin(w * 13)) +
            0.2 * Math.sin(w * 362) +
            0.14 * Math.sin(w * 710) +
            0.18 * lp;
        }
      }
      samples.set(name, buf);
      return;
    }
    if (name === "servo" || name === "grit" || name === "staticBurst") {
      const dur = name === "servo" ? 0.24 : name === "grit" ? 0.55 : 0.32;
      const buf = ctx.createBuffer(1, Math.floor(sr * dur), sr),
        data = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < data.length; i++) {
        const t = i / sr,
          u = i / data.length,
          w = 2 * Math.PI * t;
        const rnd = Math.sin(i * 23.17) * Math.sin(i * 0.618) * Math.sin(i * 0.293);
        if (name === "servo") {
          const env = Math.sin(Math.PI * u);
          data[i] = env * (0.28 * Math.sin(w * (260 + 180 * u)) + 0.14 * Math.sin(w * (520 + 360 * u)) + 0.12 * rnd);
        } else if (name === "grit") {
          // Clods and snow pattering on helmet and sandbags after a nearby blast.
          const grain = Math.abs(rnd) > 0.42 ? rnd * 1.4 : rnd * 0.15;
          prev = prev * 0.6 + grain * 0.4;
          data[i] = prev * Math.exp(-3.2 * t) * Math.min(1, u * 12);
        } else {
          // Analog signal cut static burst.
          data[i] = rnd * (0.78 * Math.exp(-4.8 * t) + 0.22);
        }
      }
      samples.set(name, buf);
    }
  }
  function cue(name, point, rate, levelOverride = null) {
    if (!samples.has(name)) {
      if (["servo", "grit", "staticBurst"].includes(name)) {
        ensureProc(name);
      } else {
        const radio = name === "radio";
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * (radio ? 0.26 : 0.125)), ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          const t = i / ctx.sampleRate,
            u = i / data.length;
          const phase = 2 * Math.PI * t;
          const hiss = Math.sin(i * 17.98) * Math.sin(i * 0.71061) * Math.sin(i * 0.395);
          if (radio) {
            // Military VHF PTT key-up click + dual-tone roger beep + band-limited squelch tail.
            const ptt = u < 0.08 ? Math.sin(u * 40) * 0.45 : 0;
            const tone =
              u > 0.12 && u < 0.68
                ? Math.sin(Math.PI * (((u - 0.12) / 0.56) * 2 % 1)) * 0.18 * Math.sin(phase * (u < 0.4 ? 780 : 1120))
                : 0;
            const squelch = u > 0.64 ? hiss * 0.22 * (1 - (u - 0.64) / 0.36) : hiss * 0.07;
            data[i] = ptt + tone + squelch;
          } else {
            // Crisp supersonic crack + ballistic whip.
            data[i] =
              0.42 * Math.sin(phase * (2180 - 1150 * u)) * Math.sin(Math.PI * u) ** 2 + 0.92 * hiss * Math.exp(-48 * t);
          }
        }
        samples.set(name, buf);
      }
    }
    start(name, point, levelOverride ?? (name === "radio" ? 0.34 : 1.08), rate);
  }
  let lastOpticMode = 0,
    lastLost = false,
    lastTurretYaw = 0;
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
    for (const voice of active) if (!voice.source.loop) place(voice);
    const optic = camera.opticMode ?? 0;
    const isPersp = !!camera.persp && !!camera.eye;
    const listener = isPersp ? camera.eye : camera.center;
    const snowAmt = ground?.combined?.snow || 0;
    const windGain =
      optic === 4
        ? 0.125 + 0.095 * snowAmt // Exposed OP mast wind
        : optic === 2
          ? 0.025 + 0.02 * snowAmt // Muffled inside BTR/tank hull
          : optic === 1
            ? 0.088 + 0.085 * snowAmt // Ground-level helmet mic
            : 0.076 + 0.067 * snowAmt;
    bed("wind", null, windGain, optic === 4 ? 1.18 : optic === 2 ? 0.7 : 1);

    // Distinct per-camera acoustic beds (Drone rotor / EW buzz / APC cabin / FPV dive scream).
    const ew = camState?.ewStrength ?? 0;
    const lowAlt = camState?.altitudeMode === "low";
    const lost = !!camState?.lost;
    if (optic === 0) {
      ensureProc("rotor");
      bed("rotor", null, lowAlt ? 0.095 : 0.042, lowAlt ? 1.08 : 0.88);
    } else bed("rotor", null, 0);
    if (ew > 0.12 || lost) {
      ensureProc("ewBuzz");
      bed("ewBuzz", null, lost ? 0.2 : Math.min(0.18, ew * 0.22), 0.92 + 0.25 * Math.sin(clock * 7));
    } else bed("ewBuzz", null, 0);
    if (optic === 2) {
      ensureProc("cabin");
      const speedK = Math.min(1, (camState?.speed ?? 0) / 35);
      bed("cabin", null, 0.22 + 0.08 * speedK, 0.85 + 0.34 * speedK);
      const yawNow = camState?.lookYaw ?? 0;
      if (Math.abs(yawNow - lastTurretYaw) > 0.06) {
        const lastS = rounds.get("servo");
        if (!lastS || ctx.currentTime - lastS > 0.32) {
          rounds.set("servo", ctx.currentTime);
          cue("servo", null, 0.95 + 0.15 * Math.random(), 0.24);
        }
        lastTurretYaw = yawNow;
      }
    } else bed("cabin", null, 0);
    if (optic === 3 && !lost) {
      ensureProc("fpvDive");
      const diveT = Math.max(0, Math.min(1, 1 - (camState?.eta ?? 4) / 8));
      bed("fpvDive", null, 0.24 + 0.16 * diveT, 0.88 + 0.62 * diveT * diveT);
    } else bed("fpvDive", null, 0);
    if ((lost && !lastLost) || (optic !== lastOpticMode && optic > 0)) {
      if (lost && !lastLost) cue("staticBurst", null, 1, 0.42);
      else if (optic !== lastOpticMode && optic > 0) cue("radio", null, 1.15, 0.16);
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
      const point = car ? [car.x, height(car.x, car.z) + 1, car.z] : camera.center;
      bed("diesel", point, car ? 0.19 : 0, 0.89 + i * 0.067, "motor" + i);
    }
    const jet = aircraft
      .filter((p) => !p.scout && !p.heli && !p.fpv)
      .sort(
        (a, b) =>
          Math.hypot(a.x - camera.center[0], a.z - camera.center[2]) -
          Math.hypot(b.x - camera.center[0], b.z - camera.center[2]),
      )[0];
    // Blade pulses and the higher four-motor buzz follow the 3D emitters.
    for (const type of ["heli", "fpv"]) {
      const vehicle = aircraft
        .filter((p) => p[type])
        .sort(
          (a, b) =>
            Math.hypot(a.x - camera.center[0], a.z - camera.center[2]) -
            Math.hypot(b.x - camera.center[0], b.z - camera.center[2]),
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
    // Distant rifles must not exhaust the voices needed by the local fight.
    const distanceTo = (point) => Math.hypot(point[0] - listener[0], point[2] - listener[2]);
    for (const shot of shots) {
      if (shot.age < 0 || distanceTo(shot.pos) > (shot.vehicle || shot.sample ? 540 : 265)) continue;
      if (ground?.combined || isPersp) {
        const pass = flyPast(shot, view),
          last = rounds.get("pass");
        if (pass && shot.at !== last?.at && (!last || ctx.currentTime - last.time > 0.14)) {
          rounds.set("pass", { at: shot.at, time: ctx.currentTime });
          cue("pass", pass, shot.vehicle ? 0.69 : 1.03);
        }
      }
      const prev = rounds.get(shot.id);
      if (shot.age < 0.12 && shot.at !== prev?.at && (!prev || ctx.currentTime - prev.time > (shot.mg ? 0.071 : 0.2))) {
        rounds.set(shot.id, { at: shot.at, time: ctx.currentTime });
        if (shot.sample)
          start(shot.sample, shot.pos, shot.sample === "incoming" ? 0.19 : 0.73, shot.sample === "metal" ? 1.22 : 1);
        else if (shot.vehicle) start(shot.rocket ? "shell" : "cannon", shot.pos, 1.14, shot.rocket ? 1.1 : 1.45);
        else start("rifle", shot.pos, shot.mg ? 1.64 : 2.1, shot.mg ? 0.81 : 1);
      }
    }
    if (samples.size >= clips.length && clock > lastStep + 0.1 && (isPersp || view.half[1] < 36)) {
      const stepRad = isPersp ? 9.5 : 12;
      for (let i = trails.length - 1; i >= 0; i--) {
        const [x, z, , , at] = trails[i];
        if (at < clock - 0.12) break;
        if (at > clock || Math.hypot(x - listener[0], z - listener[2]) > stepRad) continue;
        if (!samples.has("step")) {
          const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.145), ctx.sampleRate),
            data = b.getChannelData(0);
          let grit = 0;
          for (let j = 0; j < data.length; j++) {
            const t = j / ctx.sampleRate;
            grit = 0.76 * grit + (Math.random() - 0.5) * 0.49;
            data[j] = grit * Math.sin(135 * t) ** 2 * Math.exp(-t * 27) + 0.14 * Math.sin(490 * t) * Math.exp(-t * 48);
          }
          samples.set("step", b);
        }
        start("step", [x, height(x, z) + 0.34, z], isPersp ? 0.56 : 0.41, 1 + 0.11 * Math.sin(at * 53));
        lastStep = clock;
        break;
      }
    }
    if (impactEvent) {
      const { point, serial } = impactEvent;
      const pitch = 0.88 + 0.045 * ((serial * 3) % 5);
      const blast = ["hull", "shell", "cannon"][serial % 3];
      start(blast, point, blast === "hull" ? 0.9 : 0.78, pitch);
      start("snow", point, 0.21, pitch);
      if (isPersp && optic === 1 && distanceTo(point) < 58) {
        // Close blast rains frozen dirt and snow across the soldier's helmet and sandbags.
        cue("grit", null, 0.88 + 0.22 * ((serial * 7) % 3), 0.38);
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
      active: active.size,
      loops: [...new Set([...beds.keys()].map((k) => (k.startsWith("motor") ? "diesel" : k)))],
      played: { ...played },
    }),
  };
}

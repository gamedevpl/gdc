import { clamp, smoothstep } from "./gl-utils.js";
const clips = ["wind", "diesel", "rifle", "cannon", "shell", "snow", "hull"];
// An orthographic projection has no eye position. Put the listener just
// behind the focal plane, along its normal, and back away on zoom-out.
export function position(view, point) {
  if (!view || !point) return { pan: 0, gain: 1, distance: 0, cutoff: 20000, send: 0, delay: 0 };
  const { basis, center, half } = view;
  const x = point[0] - center[0],
    y = point[1] - center[1],
    z = point[2] - center[2];
  const eye = 0.42 + 0.85 * half[1] * (view.magnification ?? 1);
  const lateral = x * basis[0] + y * basis[1] + z * basis[2];
  const distance = Math.hypot(x - eye * basis[6], y - eye * basis[7], z - eye * basis[8]);
  const pan = clamp((1.34 * lateral) / Math.hypot(1.5, distance), -0.94, 0.94);
  const gain = 1.18 / (1 + (distance / 4.15) ** 2) ** 0.64;
  const cutoff = 1050 + 17500 / (1 + (distance / 4.7) ** 2.4);
  const send = 0.045 + 0.34 * smoothstep(1.4, 15, distance);
  return { pan, gain, distance, cutoff, send, delay: Math.min(0.085, distance / 343) };
}

export function createWinterAudio(host) {
  let ctx,
    view,
    enabled = false,
    lastShot = -Infinity,
    lastRound;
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
    lastShot = -Infinity;
    lastRound = undefined;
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
  function bed(name, point, level, rate = 1) {
    let voice = beds.get(name);
    if (level <= 0) {
      if (voice) stop(voice);
      beds.delete(name);
      return;
    }
    if (!voice) {
      voice = start(name, point, level, rate, true);
      if (!voice) return;
      beds.set(name, voice);
    }
    voice.point = point;
    voice.level = level;
    place(voice);
    voice.source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.06);
  }

  function airborne(camera, vehicle, height, shots, impactEvent) {
    view = camera;
    if (!enabled) return;
    for (const voice of active) if (!voice.source.loop) place(voice);
    bed("wind", null, 0.076);
    const point = vehicle ? [vehicle.x, height(vehicle.x, vehicle.z) + 1, vehicle.z] : camera.center;
    bed("diesel", point, vehicle ? 0.29 : 0, 1.04);
    for (const shot of shots) {
      if (shot.age < 0.12 && shot.at !== lastRound && ctx.currentTime - lastShot > 0.15) {
        lastShot = ctx.currentTime;
        lastRound = shot.at;
        start("rifle", shot.pos, 2.1, 1);
      }
    }

    if (impactEvent) {
      const { point, serial } = impactEvent;
      const pitch = 0.88 + 0.045 * ((serial * 3) % 5);
      const blast = ["hull", "shell", "cannon"][serial % 3];
      start(blast, point, blast === "hull" ? 0.88 : 0.51, pitch);
      start("snow", point, 0.21, pitch);
    }
  }
  return {
    airborne,
    reset,
    sync,
    debug: () => ({
      enabled,
      loaded: samples.size,
      active: active.size,
      loops: [...beds.keys()],
      played: { ...played },
    }),
  };
}

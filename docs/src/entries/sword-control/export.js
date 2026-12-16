import { Muxer, ArrayBufferTarget } from './vendor/mp4-muxer.js';
import { createRenderer } from './renderer.js';
import { roundReplay } from './replay.js';
import { clipSounds } from './clip-sounds.js';
import { mix, STEP } from './model.js';

const width = 1280,
  height = 720,
  fps = 30,
  sampleRate = 48000;
const ticksPerFrame = 0.5 / (STEP * fps);
const videoConfig = {
  codec: 'avc1.42001f',
  width,
  height,
  framerate: fps,
  bitrate: 6_000_000,
  avc: { format: 'avc' },
  latencyMode: 'quality',
};
const audioConfig = { codec: 'mp4a.40.2', sampleRate, numberOfChannels: 2, bitrate: 128000 };
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

// Use the simulation event stream only. No microphone, UI sounds, screen
// capture, or dependence on the playback volume of the live game.
async function soundtrack(events, samples, signal) {
  const ctx = new OfflineAudioContext(2, samples, sampleRate);
  const files = new Map();
  const last = new Map();
  for (const [t, id] of events) {
    if (t - (last.get(id) ?? -1) < (id === 'armourLand' ? 0.25 : 0.08)) continue;
    last.set(id, t);
    for (const [name, level, rate] of clipSounds[id] ?? []) {
      if (!files.has(name)) {
        const url = new URL('../../../assets/sfx/' + name + '.mp3', import.meta.url);
        const res = await fetch(url, { signal });
        if (!res.ok) throw new Error('Missing sound ' + name);
        files.set(name, await ctx.decodeAudioData(await res.arrayBuffer()));
      }
      const node = ctx.createBufferSource(),
        gain = ctx.createGain();
      node.buffer = files.get(name);
      node.playbackRate.value = rate;
      gain.gain.value = level;
      node.connect(gain).connect(ctx.destination);
      node.start(t);
    }
  }
  signal.throwIfAborted();
  const wave = await ctx.startRendering();
  let peak = 0;
  for (let c = 0; c < 2; c++) for (const s of wave.getChannelData(c)) peak = Math.max(peak, Math.abs(s));
  const scale = Math.min(2.5, 0.73 / peak);
  for (let c = 0; c < 2; c++) {
    const data = wave.getChannelData(c);
    for (let i = 0; i < samples; i++) data[i] *= scale * Math.min(1, (samples - i) / 2400);
  }
  return wave;
}

function shot(game, yaw, progress) {
  const a = game.player,
    b = game.rival;
  const gap = Math.hypot(a.pos[0] - b.pos[0], a.pos[2] - b.pos[2]);
  const p = mix(a.pos, game.focus ?? b.pos, 0.5);
  const lift = Math.max(a.lift + a.floor, b.lift + b.floor);
  const target = 1.04 + 0.65 * progress - game.bearing;
  const delta = target - yaw;
  return {
    yaw: yaw == null ? target : yaw + 0.12 * Math.atan2(Math.sin(delta), Math.cos(delta)),
    pitch: 0.12 + 0.14 * progress,
    dist:
      (game.pairs ? 5.25 : 4.15) + Math.max(0, gap - 2) * 0.73 + lift * 0.54 + Math.max(0, b.size - 1) * 1.5,
    targetX: p[0],
    targetY: 1.12 + 0.4 * lift,
    targetZ: p[2],
    fovDeg: 37,
  };
}

async function encodeSounds(encoder, wave, check) {
  for (let i = 0; i < wave.length; i += 4096) {
    check();
    const n = Math.min(4096, wave.length - i);
    const data = new Float32Array(2 * n);
    for (let c = 0; c < 2; c++) data.set(wave.getChannelData(c).subarray(i, i + n), c * n);
    const block = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfChannels: 2,
      numberOfFrames: n,
      timestamp: Math.round((i * 1e6) / sampleRate),
      data,
    });
    try {
      encoder.encode(block);
    } finally {
      block.close();
    }
    if (encoder.encodeQueueSize > 8) await pause();
  }
  await encoder.flush();
}

export async function exportClip(source, progress, signal) {
  signal.throwIfAborted();
  if (
    !globalThis.VideoEncoder ||
    !globalThis.AudioEncoder ||
    !(await VideoEncoder.isConfigSupported(videoConfig)).supported ||
    !(await AudioEncoder.isConfigSupported(audioConfig)).supported
  )
    throw new DOMException('H.264 / AAC unavailable', 'NotSupportedError');
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height, frameRate: fps },
    audio: { codec: 'aac', sampleRate, numberOfChannels: 2 },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  const replay = roundReplay(source.tape, source.duel, source.gear, source.reference, source.finishAt);
  const start = replay.finishStart;
  const frames = Math.ceil((replay.tape.length - start) / ticksPerFrame);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL unavailable');
  let failure,
    video,
    audio,
    written = 0;
  const error = (e) => {
    failure = e;
  };
  const check = () => {
    signal.throwIfAborted();
    if (failure) throw failure;
    if (gl.isContextLost()) throw new Error('Lost render context');
  };
  try {
    video = new VideoEncoder({
      error,
      output: (chunk, meta) => {
        try {
          muxer.addVideoChunk(chunk, meta);
          written++;
        } catch (e) {
          error(e);
        }
      },
    });
    const packets = [];
    audio = new AudioEncoder({ error, output: (chunk) => packets.push(chunk) });
    video.configure(videoConfig);
    audio.configure(audioConfig);
    const draw = createRenderer(gl);
    let yaw;
    const events = [];
    // Seek in batches to keep Cancel responsive even for a long round.
    while (replay.frame < start) {
      check();
      replay.seek(Math.min(start, replay.frame + 360));
      await pause();
    }
    for (let i = 0; i < frames; i++) {
      check();
      replay.sounds.length = 0;
      replay.seek(start + (i + 1) * ticksPerFrame, true);
      for (const sound of replay.sounds) events.push([i / fps, sound]);
      const g = replay.game;
      const cam = shot(g, yaw, i / frames);
      yaw = cam.yaw;
      draw(width, height, cam, { ...g, locked: true }, { cx: 0.5, cy: 0.5 }, g.time);
      const timestamp = Math.round((i * 1e6) / fps);
      const frame = new VideoFrame(canvas, {
        timestamp,
        duration: Math.round(((i + 1) * 1e6) / fps) - timestamp,
      });
      try {
        video.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      } finally {
        frame.close();
      }
      if (i % 4 === 0) {
        // The detached canvas has no display refresh of its own.
        gl.flush();
        progress(Math.round((90 * (i + 1)) / frames));
        await pause();
      }
      // Some encoders buffer a full group before returning any frames.
      // Flush a backed-up queue instead of waiting for it to drain itself.
      if (video.encodeQueueSize >= 10) await video.flush();
    }
    await video.flush();
    check();
    if (written !== frames) throw new Error('Missing frames');
    progress(92);
    const wave = await soundtrack(events, (frames * sampleRate) / fps, signal);
    progress(96);
    await encodeSounds(audio, wave, check);
    check();
    // Account for AAC encoder priming. Mac encoders emit up to two
    // leading packets and can append a padded packet at the end.
    const count = Math.ceil(wave.length / 1024);
    if (packets.length < count) throw new Error('Missing audio');
    const first = Math.min(2, packets.length - count);
    // WebKit supplies a whole ES descriptor, not just AudioSpecificConfig.
    // Let the muxer build the latter from the fixed AAC-LC settings.
    for (const packet of packets.slice(first, first + count)) muxer.addAudioChunk(packet);
    muxer.finalize();
    progress(100);
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    if (video?.state === 'configured') video.close();
    if (audio?.state === 'configured') audio.close();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

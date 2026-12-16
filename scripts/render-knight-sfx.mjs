// Offline render. The five ElevenLabs Sound Effects v2 takes live in
// media/knight-arena. Rebuilding the mix never calls the API.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const hz = 48000;
const tau = 2 * Math.PI;
function sound(name, seed, seconds, score) {
  const bus = new Float32Array(Math.round(hz * seconds));
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function layer(start, life, fn) {
    const from = Math.round(start * hz);
    for (let i = 0; i < hz * life && i + from < bus.length; i++) {
      const t = i / hz;
      bus[from + i] += fn(t, i) * Math.min(1, (life - t) * 100);
    }
  }
  function noise(start, span, volume, low, high, attack = 0.001) {
    let a = 0,
      b = 0;
    layer(start, span * 6, (t) => {
      const x = random() * 2 - 1;
      a += (x - a) * (1 - Math.exp((-tau * high) / hz));
      b += (x - b) * (1 - Math.exp((-tau * low) / hz));
      return volume * (a - b) * Math.exp(-t / span) * (1 - Math.exp(-t / attack));
    });
  }
  function tone(start, freq, end, fall, decay, amp) {
    layer(
      start,
      decay * 8,
      (t) =>
        amp *
        Math.sin(tau * (end * t + (freq - end) * fall * (1 - Math.exp(-t / fall)))) *
        Math.exp(-t / decay) *
        Math.min(1, t * 1200),
    );
  }
  function metal(start, tune, volume) {
    for (const [f, d, a] of [
      [782, 0.052, 0.25],
      [1335, 0.13, 0.28],
      [2312, 0.094, 0.18],
      [3717, 0.061, 0.14],
      [5045, 0.04, 0.12],
    ]) {
      const detune = tune * f;
      tone(start, detune * 1.03, detune, 0.003, d, a * volume);
      tone(start + 0.0017, detune + 7, detune + 7, 0.003, d * 1.2, a * volume * 0.6);
    }
  }
  score({ noise, tone, metal });
  for (let i = 0; i < bus.length; i++) {
    let x = bus[i];
    for (const [delay, gain] of [
      [0.031, 0.15],
      [0.066, -0.12],
      [0.088, 0.08],
      [0.127, 0.074],
      [0.204, -0.045],
    ]) {
      const j = i - Math.round(hz * delay);
      if (j >= 0) x += bus[j] * gain;
    }
    bus[i] = 0.68 * Math.tanh(x * 1.4) * Math.min(1, (bus.length - i) / (hz * 0.04));
  }
  const file = fileURLToPath(new URL('../docs/assets/sfx/' + name + '.mp3', import.meta.url));
  execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'f32le',
      '-ar',
      String(hz),
      '-ac',
      '1',
      '-i',
      'pipe:0',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '160k',
      file,
    ],
    { input: Buffer.from(bus.buffer) },
  );
}
// Keep the initial bite, then bring up the tension and release as it fades.
// Keep the armour sound separate so that it follows the actual landing.
const layers = [
  { name: 'chomp', trim: 0, speed: 0.68, delay: 0, gain: 2.4 },
  { name: 'crunch', trim: 0.05, speed: 0.6, delay: 12, gain: 0.75 },
  { name: 'rip', trim: 0.01, speed: 0.59, delay: 55, gain: 1.3 },
  { name: 'pull', trim: 0.29, end: 0.585, speed: 0.72, delay: 195, gain: 5.1 },
  // Two distinct fragments of the same take, ending with the final snap.
  { name: 'tear', trim: 0.031, end: 0.23, speed: 0.6, delay: 277, gain: 2.4 },
  { name: 'tear', trim: 0.31, end: 0.456, speed: 0.84, delay: 486, gain: 1.35 },
];
const sources = [...new Set(layers.map(({ name }) => name))];
const filters = layers.map(({ name, trim, end, speed, delay, gain }, i) => {
  // Fade both cut edges of the pull and tear before delaying them.
  const taper = end
    ? `afade=t=in:d=0.005,afade=t=out:st=${((end - trim) / speed - 0.024).toFixed(3)}:d=0.024,`
    : '';
  return (
    `[${sources.indexOf(name)}:a]atrim=start=${trim}:end=${end ?? 0.48},asetpts=PTS-STARTPTS,` +
    `asetrate=${Math.round(44100 * speed)},aresample=44100,${taper}adelay=${delay}:all=1,volume=${gain}[l${i}]`
  );
});
filters.push(
  '[l0][l1][l2]amix=inputs=3:normalize=0,afade=t=out:st=0.30:d=0.18[main]',
  '[main][l3][l4][l5]amix=inputs=4:normalize=0,highpass=f=58,equalizer=f=235:t=q:w=0.9:g=3,lowpass=f=10100,' +
    'alimiter=limit=0.79:attack=3:release=50:level=false:latency=true,afade=t=out:st=0.56:d=0.09,atrim=end=0.65',
);
execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  ...sources.flatMap((name) => [
    '-i',
    fileURLToPath(new URL('../media/knight-arena/' + name + '.mp3', import.meta.url)),
  ]),
  '-filter_complex',
  filters.join(';'),
  '-ac',
  '1',
  '-ar',
  '44100',
  '-c:a',
  'libmp3lame',
  '-b:a',
  '192k',
  fileURLToPath(new URL('../docs/assets/sfx/knight_chomp.mp3', import.meta.url)),
]);

sound('knight_scatter', 93, 0.64, ({ noise, tone, metal }) => {
  for (const [start, v, f] of [
    [0, 1, 0.71],
    [0.058, 0.48, 1.09],
    [0.171, 0.36, 0.83],
    [0.258, 0.19, 1.33],
  ]) {
    noise(start, 0.025, 2.25 * v, 160, 7700);
    noise(start, 0.04, 2 * v, 30, 720);
    tone(start, 240, 64, 0.009, 0.052, 0.41 * v);
    metal(start, f, v);
  }
});

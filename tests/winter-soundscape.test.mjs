import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { banks } from "../docs/src/entries/winter-command/audio-banks.js";
import { createLibrary, groupFor, shuffleBag, unpack } from "../docs/src/entries/winter-command/sound-bank.js";
import { createSoundscape, weatherSpace } from "../docs/src/entries/winter-command/soundscape.js";
import { createSmallArms } from "../docs/src/entries/winter-command/infantry-audio.js";

test("the bank layout matches the shipped mono and stereo MP3s", () => {
  const keys = new Set();
  for (const [file, groups] of Object.entries(banks)) {
    const bytes = readFileSync(new URL("../docs/src/entries/winter-command/audio/" + file + ".mp3", import.meta.url));
    const stereo = ["reflections", "weather"].includes(file);
    const header = bytes.indexOf(Buffer.from([0xff, 0xfb]));
    assert.ok(header >= 0, file);
    assert.equal((bytes[header + 3] >> 6) !== 3, stereo, file);
    const units = Object.values(groups)
      .flat()
      .reduce((sum, length) => sum + length + 6, 0);
    // LAME Info includes the frame count and size of the audio stream.
    const info = bytes.indexOf("Info", header);
    assert.ok(info > header, file);
    const frames = bytes.readUInt32BE(info + 8);
    assert.equal(bytes.readUInt32BE(info + 12), bytes.length - header, file);
    assert.ok(Math.abs(frames * 1152 - units * 441) < 2304, file);
    for (const [name, lengths] of Object.entries(groups)) {
      assert.ok(!keys.has(name) && lengths.length >= 2, name);
      keys.add(name);
    }
  }
});

test("every take plays once per cycle and repeated trigger aliases share history", () => {
  assert.equal(groupFor("impact-1"), groupFor("impact-2"));
  assert.equal(groupFor("carbine-a", "red"), groupFor("carbine-b", "red"));
  for (const lengths of Object.values(banks).flatMap(Object.values)) {
    const items = lengths.map((_, i) => i);
    for (const random of [() => 0, () => 0.9999]) {
      const draw = shuffleBag(items, random);
      let prev;
      for (let cycle = 0; cycle < 6; cycle++) {
        const picks = items.map(draw);
        assert.equal(new Set(picks).size, items.length);
        assert.notEqual(picks[0], prev);
        prev = picks.at(-1);
      }
    }
  }
});

function buffer(numberOfChannels, length, sampleRate) {
  const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  return {
    numberOfChannels,
    length,
    sampleRate,
    getChannelData: (i) => channels[i],
    copyToChannel: (data, i) => channels[i].set(data),
  };
}

test("decoding preserves both channels and drops the guards at native and resampled rates", () => {
  for (const rate of [44100, 48000, 22050]) {
    const frame = (u) => Math.round((u * rate) / 100);
    const input = buffer(2, frame(19), rate);
    for (let ch = 0; ch < 2; ch++)
      input
        .getChannelData(ch)
        .fill(-1)
        .fill(ch + 1, frame(3), frame(6))
        .fill(ch + 3, frame(12), frame(16));
    const decoded = unpack({ createBuffer: buffer }, input, { one: [3], two: [4] });
    for (let ch = 0; ch < 2; ch++) {
      assert.ok(
        decoded
          .get("one")()
          .getChannelData(ch)
          .every((v) => v === ch + 1),
      );
      assert.ok(
        decoded
          .get("two")()
          .getChannelData(ch)
          .every((v) => v === ch + 3),
      );
    }
    assert.throws(() => unpack({ createBuffer: buffer }, input, { invalid: [3, 17] }), RangeError);
  }
});

test("failed banks fall back independently while healthy banks stay playable", async () => {
  const library = createLibrary(),
    failed = [];
  await library.load(
    { createBuffer: buffer },
    async (name) => {
      if (name === "calls") throw new Error("offline");
      return buffer(1, name === "artillery" ? 50 : 10000, 100);
    },
    (layout) => failed.push(layout),
  );
  assert.equal(failed.length, 2);
  assert.ok(failed.includes(banks.calls) && failed.includes(banks.artillery));
  assert.equal(library.stats().banks, 4);
  assert.equal(library.has("impact-2"), false);
  assert.ok(library.pick("carbine-a", "blue"));
  assert.ok(library.pick("carbine-b", "red"));
  assert.ok(library.pick("pines"));
});

test("infantry side follows soldier IDs across brigades and vehicles use their explicit side", () => {
  const heard = [];
  const mixer = createSmallArms(
    (name, p, l, r, profile) => {
      if (!profile.echo) heard.push(groupFor(name, profile.side));
      return true;
    },
    () => true,
  );
  for (const [id, vehicle, side] of [
    [2050, false],
    [2562, false],
    [1024, true, "red"],
  ])
    mixer.discharge({ at: 1, id, pos: [0, 0, 0], vehicle, contact: { id, side, at: 1 } }, 3, {}, 0, 1, 1);
  assert.deepEqual(heard, ["carbine-blue", "carbine-red", "autogun-red"]);
});

test("blowing snow and wind soften the far field while leaving the close crack intact", () => {
  const base = { gain: 1, cutoff: 8000, send: 0.4 };
  const tone = (d, snow) => {
    const value = { ...base, distance: Math.abs(d) };
    weatherSpace(value, [d, 0, 0], [0, 0, 0], 0, snow);
    return value;
  };
  assert.deepEqual(tone(12, 1), tone(12, 0));
  for (const k of ["cutoff", "gain", "send"]) assert.ok(tone(350, 1)[k] < tone(350, 0)[k]);
  assert.ok(tone(-350, 0).cutoff > tone(350, 0).cutoff);
});

const pos = [-4, 1, 2],
  ally = { id: 0, point: pos };
function setup() {
  const cues = [];
  const sound = createSoundscape(
    (...args) => cues.push(args),
    (p) => Math.hypot(...p),
  );
  const tick = (time, extra = {}, optic = 1, speed = 1) =>
    sound.tick(time, { lang: "pl", warActive: false, allies: [ally], ...extra }, optic, speed, 0, false);
  return { cues, sound, tick };
}

test("local warnings require a living ally near both mic and impact and respect language and cooldown", () => {
  const { tick, cues, sound } = setup();
  for (const args of [
    [0, { allies: [] }],
    [0, { allies: [{ ...ally, injured: true }] }],
    [0, { lost: true }],
    [0, {}, 2],
    [0, {}, 1, 5],
  ]) {
    tick(...args);
    sound.warn(pos);
  }
  tick(1);
  sound.warn([52, 1, 2]);
  assert.equal(cues.length, 0);
  sound.warn(pos);
  sound.warn(pos);
  tick(2);
  sound.shot({ pos, id: 0, contact: {} }, 6, "blue");
  assert.deepEqual(
    cues.filter((c) => c[5]).map((c) => c.slice(0, 2)),
    [["warning-pl", pos]],
  );
  tick(16, { lang: "en" });
  sound.warn(pos);
  assert.equal(cues.at(-1)[0], "warning-en");
});

test("hidden hits, fatal hits and enemy casualties never trigger a call for help", () => {
  const { tick, cues, sound } = setup();
  tick(0);
  const mixer = createSmallArms(
    () => true,
    () => true,
    sound,
  );
  const hit = { id: 514, to: pos, target: 0, wounded: true };
  mixer.contact({ ...hit, at: 1 }, 5, {}, { sees: () => false }, 1, 1);
  mixer.contact({ ...hit, at: 2, lethal: true }, 5, {}, null, 2, 1);
  mixer.contact({ ...hit, at: 3, target: 513 }, 5, {}, null, 3, 1);
  assert.equal(cues.length, 0);
  mixer.contact({ ...hit, at: 4 }, 5, {}, null, 4, 1);
  assert.equal(cues[0][0], "wounded-pl");
});

test("magazine, bolt and brass follow close fire with a break and don't survive a reset", () => {
  const { tick, cues, sound } = setup();
  const burst = () => {
    for (let i = 0; i < 16; i++) {
      tick(i * 0.4);
      sound.shot({ id: 0, pos, contact: {} }, 4, "blue");
    }
  };
  burst();
  tick(6.32);
  assert.ok(["contact-pl", "action", "brass"].every((name) => cues.some((c) => c[0] === name)));
  assert.ok(!cues.some((c) => c[0] === "reload"));
  tick(6.7);
  assert.deepEqual(
    cues.slice(-2).map((c) => c[0]),
    ["reload", "mag-pl"],
  );
  sound.reset();
  burst();
  sound.reset();
  tick(6.7);
  assert.equal(cues.filter((c) => c[0] === "reload").length, 1);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  battleClips,
  batteryTime,
  blastSpace,
  createReports,
  shellPath,
} from "../docs/src/entries/winter-command/artillery-audio.js";
import { battleView } from "../docs/src/entries/winter-command/battle-view.js";
import { Drone } from "../docs/src/entries/winter-command/drone.js";
import { Operation } from "../docs/src/entries/winter-command/operation.js";
import { columns, forces } from "../docs/src/entries/winter-command/sector.js";

test("the battery fires after the order even for a shorter laser mission", () => {
  const cam = new Drone({});
  cam.fly([2600, 778], 135);
  cam.step(2, 0);
  for (const laser of [true, false]) {
    const op = new Operation({ stage: 1 });
    op.command("start");
    op.time = 350;
    assert.ok(op.command("artillery", "F2", { x: 2600, z: 778, rounds: 3, laser }));
    assert.equal(op.shell.at, laser ? 369 : 372);
    assert.deepEqual(
      op.shell.points.map((_, i) => batteryTime(op.shell, i)),
      [351.5, 352.5, 353.5],
    );
    const shots = () => forces(op, cam, columns(op)).shots.filter((s) => s.sample === "battery");
    assert.equal(shots().length, 0);
    op.time = 352;
    assert.equal(shots().length, 1);
    assert.equal(shots()[0].age, 0.5);
    assert.ok(op.command("abort", "F2", "shell"));
    assert.equal(shots().length, 0);
  }
});

test("inbound audio follows the visible shell from either side", () => {
  const p = [520, 6, 44];
  for (const sign of [-1, 1]) {
    const far = shellPath(p, sign, 1);
    const near = shellPath(p, sign, 0.1);
    assert.ok((far[0] - near[0]) * sign > 0 && far[1] > near[1]);
    assert.deepEqual(shellPath(p, sign, 0), p);
  }
});

test("distant fire carries, arrives later and loses treble, with a wider return and muffled cabin", () => {
  const space = (distance, mode = 1, layer = "impact", rate = 1) =>
    blastSpace({ distance, pan: -0.8 }, mode, layer, rate);
  const close = space(34.3),
    far = space(3000),
    cabin = space(34.3, 2);
  assert.ok(close.gain > far.gain && far.gain > 0.1 && close.cutoff > far.cutoff);
  assert.ok(cabin.gain < close.gain && cabin.cutoff < close.cutoff);
  assert.ok(Math.abs(close.delay - 0.1) < 1e-6);
  assert.equal(far.delay, 1.65);
  assert.equal(space(3000, 1, "impact", 5).delay, far.delay / 5);
  assert.ok(close.pan < space(34.3, 1, "echo").pan && space(34.3, 1, "echo").pan < 0);
});

test("salvos share echoes but keep distinct hits, cabin detail and legacy fallback", () => {
  const names = [];
  const mixer = createReports(
    (name) => names.push(name),
    () => true,
  );
  const point = [10, 0, 10];
  mixer.report("impact", point, 21, 1, 10, 1, 1);
  mixer.report("impact", point, 21, 2, 10.1, 1, 2);
  assert.deepEqual(names, ["impact-1", "thump", "debris", "ridge", "impact-2", "thump", "hullPing"]);
  mixer.report("gun", point, 2500, 4, 11, 1, 0);
  assert.deepEqual(names.slice(-2), ["gun-far", "ridge"]);
  mixer.report("armour", point, 45, 1, 12, 1, 0);
  assert.deepEqual(names.slice(-5), ["impact-1", "metal", "thump", "debris", "ridge"]);
  mixer.reset();
  mixer.report("gun", point, 14, 1, 1, 1, 1);
  assert.deepEqual(names.slice(-2), ["gun-close", "ridge"]);
  const fallback = createReports(
    (name) => names.push(name),
    () => false,
  );
  fallback.report("impact", point, 900, 2, 12, 1, 1);
  assert.deepEqual(names.slice(-2), ["blast", "tail"]);
});

test("blind fire gives the battery an audio mark without exposing damage or hidden enemy strikes", () => {
  const op = new Operation({ stage: 1 });
  const cam = { sight: { sees: () => false, sites: new Set() } };
  const points = [{ x: 2600, z: 778 }];
  op.impacts.push(
    { time: op.time, source: "shell", points, hits: 3, armour: [{ side: "red", group: 4, car: 1 }] },
    { time: op.time, source: "enemy", points },
    { time: op.time - 2, source: "shell", points },
  );
  const view = battleView(op, cam);
  assert.equal(view.reports.length, 1);
  assert.deepEqual(view.reports[0].points, points);
  assert.ok(!("hits" in view.reports[0]) && !("armour" in view.reports[0]));
  assert.equal(view.impacts.length, 0);
  assert.equal(view.terrainImpacts.length, 0);
  assert.ok(!view.reports[0].metal);
  cam.sight.sees = () => true;
  cam.sight.motors = new Set();
  assert.ok(!battleView(op, cam).reports[0].metal);
  cam.sight.motors.add("red4-1");
  assert.equal(battleView(op, cam).reports[0].metal, true);
});

test("every additional cue ships locally with the game", () => {
  for (const name of battleClips) {
    const bytes = readFileSync(new URL("../docs/src/entries/winter-command/audio/" + name + ".mp3", import.meta.url));
    assert.ok(bytes.length > 1000 && (bytes[0] === 255 || bytes.toString("ascii", 0, 3) === "ID3"), name);
  }
});

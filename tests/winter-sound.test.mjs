import {
  canopy,
  createSmallArms,
  infantryClips,
  infantrySpace,
  strikeMaterial,
} from "../docs/src/entries/winter-command/infantry-audio.js";
import { Ground } from "../docs/src/entries/winter-command/navigation.js";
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
  // Our own recent rounds stay visible as blasts, without hits, armour or the enemy strike.
  assert.ok(view.impacts.every((e) => e.source === "shell" && !("hits" in e) && !e.armour.length));
  assert.equal(view.terrainImpacts.length, 0);
  assert.ok(!view.reports[0].metal);
  cam.sight.sees = () => true;
  cam.sight.motors = new Set();
  assert.ok(!battleView(op, cam).reports[0].metal);
  cam.sight.motors.add("red4-1");
  assert.equal(battleView(op, cam).reports[0].metal, true);
});

test("every additional cue ships locally with the game", () => {
  for (const name of [...battleClips, ...infantryClips]) {
    const bytes = readFileSync(new URL("../docs/src/entries/winter-command/audio/" + name + ".mp3", import.meta.url));
    assert.ok(bytes.length > 1000 && (bytes[0] === 255 || bytes.toString("ascii", 0, 3) === "ID3"), name);
  }
});

test("the forest edge blends two acoustic spaces and responds to tree loss", () => {
  const field = new Ground();
  const forest = [2425, 48, 3238],
    open = [4100, 62, 1310];
  assert.ok(canopy(field, forest) > 0.9);
  assert.equal(canopy(field, open), 0);
  assert.equal(canopy({ damage: field.damage, hasImpactNear: () => true }, forest), 0);
  const names = [];
  const mixer = createSmallArms(
    (name) => names.push(name),
    () => true,
  );
  mixer.discharge({ at: 1, id: 2, pos: forest }, 18, field, 1, 1, 1);
  assert.equal(names.at(-1), "pines");
  mixer.discharge({ at: 2, id: 2, pos: open }, 18, field, 0, 2, 1);
  assert.equal(names.at(-1), "plain");
  mixer.discharge({ at: 3, id: 2, pos: forest }, 18, field, 0, 3, 1);
  assert.deepEqual(names.slice(-2), ["plain", "pines"]);
});

test("distant rifles have a later, darker report that is softened further by woodland", () => {
  const space = (distance, woods) => infantrySpace({ distance, pan: 0.8 }, 1, { woods }, 1);
  const near = space(10, 0),
    far = space(343, 0),
    trees = space(343, 1);
  assert.ok(near.gain > far.gain && far.gain > trees.gain);
  assert.ok(near.cutoff > far.cutoff && far.cutoff > trees.cutoff);
  assert.equal(far.delay, 1);
  const names = [];
  const mixer = createSmallArms(
    (name) => names.push(name),
    () => true,
  );
  mixer.discharge({ at: 1, id: 1, pos: [343, 0, 0] }, 343, {}, 0, 0, 1);
  assert.equal(names[0], "report");
});

test("contacts use the same surface as sight lines and never confirm an unseen casualty", () => {
  const field = new Ground();
  function material(x, z, rise = 0.045, extra = {}, sight) {
    return strikeMaterial({ to: [x, field.height(x, z) + rise, z], ...extra }, field, sight);
  }
  assert.equal(material(4100, 1310), "snow");
  assert.equal(material(2600, 778), "earth");
  assert.equal(material(2430.86, 3238.01, 1), "wood");
  assert.equal(material(4100, 1310, 1), undefined);
  field.wreck({ x: 4100, z: 1310, yaw: 0 });
  assert.equal(material(4100, 1310, 1), "steel");
  for (const result of [{ wounded: true }, { lethal: true }]) {
    assert.equal(material(4100, 1310, 1, result), "gear");
    assert.equal(material(4100, 1310, 1, result, { sees: () => false }), undefined);
  }
  assert.equal(material(4100, 1310, 1, { he: true }), undefined);
  assert.equal(material(4100, 1310, 1, { hit: true }), undefined);
});

test("one machine gun report per round and one contact per impact across overlapping frames", () => {
  const names = [];
  const mixer = createSmallArms(
    (name) => names.push(name),
    () => true,
  );
  const field = { height: () => 0, materialAt: () => "stone" };
  for (const time of [1, 1.084, 1.168]) {
    const shot = { pos: [0, 1, 1], id: 5, at: time, mg: true };
    const impact = { id: 5, at: time, to: [0, 1, 2] };
    for (const t of [time, time + 0.02]) {
      mixer.discharge(shot, 20, field, 0, t, 1);
      mixer.contact(impact, 10, field, null, t, 1);
    }
  }
  assert.equal(names.filter((n) => n === "machine").length, 3);
  assert.equal(names.filter((n) => n === "hit-stone").length, 3);
  assert.equal(names.filter((n) => n === "plain").length, 1);
});

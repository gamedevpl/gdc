import test from "node:test";
import assert from "node:assert/strict";
import { Operation, duration } from "../docs/src/entries/winter-command/operation.js";
import { Drone } from "../docs/src/entries/winter-command/drone.js";
import { loadAutosave, saveAutosave, stageStatus } from "../docs/src/entries/winter-command/campaign.js";
import { aimPoint, coachStrike, trenchMark } from "../docs/src/entries/winter-command/coach.js";

function opening(stage) {
  const op = new Operation({ stage });
  assert.ok(op.command("start"));
  op.advance(345);
  return op;
}

test("F2 guide ignores ambient fire, recon and distant strikes", () => {
  const state = { coach: { step: 0 }, weapon: "scout", op: { selected: "F2" }, drone: { span: 168 }, mode: "aim" };
  coachStrike(state, trenchMark);
  assert.equal(state.coach.step, 0);
  state.weapon = "rockets";
  const distant = [3220, 2010];
  coachStrike(state, distant);
  assert.equal(state.coach.step, 0);
  assert.deepEqual(aimPoint(state, distant), distant);
  assert.deepEqual(aimPoint(state, [2589, 783]), trenchMark);
  coachStrike(state, trenchMark);
  assert.equal(state.coach.step, 1);
  assert.deepEqual(aimPoint(state, [2589, 783]), [2589, 783]);
});

for (const laser of [true, false]) {
  test("Stage 1 opens the trench with the marked salvo and assault, laser " + laser, () => {
    const op = opening(1);
    assert.equal(op.status("F2").owner, "red");
    const [x, z] = trenchMark;
    assert.ok(op.command("rockets", "F2", { x, z, laser }));
    op.advance(2);
    assert.ok(op.command("objective", "F2", "push"));
    op.advance(270);
    assert.equal(op.phase, "won");
    assert.equal(op.stageHold, 15);
  });
}

test("Stage 2 defends F2 and requires taking G5 with live units", () => {
  const op = opening(2);
  assert.equal(op.selected, "G5");
  assert.equal(op.status("F2").owner, "blue");
  assert.equal(op.status("G5").owner, "red");
  assert.match(stageStatus(op).text, /CAPTURE G5/);
  assert.ok(op.command("rockets", "G5", { x: 3093, z: 1966, laser: true }));
  op.advance(2);
  assert.ok(op.command("objective", "G5", "push"));
  op.advance(270);
  assert.equal(op.phase, "won");
  assert.equal(op.stageHold, 20);
  assert.equal(stageStatus(op).allOwned, true);
});

test("Stage 3 can win at the deadline by deploying infantry from reserve", () => {
  const op = opening(3);
  for (const key of ["G4", "G6", "G3"]) assert.ok(op.command("objective", key, "hold"));
  op.advance(duration - op.time);
  assert.equal(op.time, duration);
  assert.equal(op.phase, "won");
  assert.equal(stageStatus(op).allOwned, true);
});

test("Interrupted holds start over and partial holds at the deadline lose", () => {
  const op = new Operation({ stage: 2 });
  op.command("start");
  op.time = duration - 2;
  op.orders.F2.owner = "blue";
  op.stageHold = 19;
  op.checkObjectives();
  assert.equal(op.stageHold, 0);
  op.orders.G5.owner = "blue";
  op.time++;
  op.checkObjectives();
  assert.equal(op.stageHold, 1);
  op.time++;
  op.checkObjectives();
  assert.equal(op.phase, "lost");
});

test("Autosave preserves lost aircraft and the replacement flight", () => {
  const op = opening(1);
  const makeDrone = () => new Drone({}, { tactical: true, orbitGround: true, altitudeMode: "low" });
  const drone = makeDrone();
  drone.fly([2616, 780], 168);
  drone.step(2, 0);
  drone.basePitch = 0.78;
  drone.thermal = true;
  for (let i = 0; i < 145 && !drone.inbound; i++) op.advance(1, () => drone.tick(op));
  assert.ok(drone.inbound > 1);
  assert.ok(drone.fleet.every((u) => u.status === "down"));
  const data = new Map();
  const storage = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
  assert.ok(saveAutosave({ stage: 1, time: op.time, camera: drone.snapshot() }, storage));
  const resumed = makeDrone();
  assert.ok(resumed.restoreCamera(loadAutosave(storage).camera, op));
  assert.deepEqual(resumed.fleet, drone.fleet);
  assert.equal(resumed.activeDrone, drone.activeDrone);
  assert.equal(resumed.thermal, true);
  assert.equal(resumed.serial, drone.serial);
  assert.equal(resumed.laserActive, false);
  assert.deepEqual(resumed.returnFlight, drone.returnFlight);
  const wait = drone.inbound;
  op.advance(1, () => resumed.tick(op));
  assert.equal(resumed.inbound, wait - 1);
});

test("Defending F2 alone does not clear the village stage", () => {
  const op = opening(2);
  assert.ok(op.command("objective", "F2", "hold"));
  op.advance(120);
  assert.notEqual(op.phase, "won");
  assert.equal(op.stageHold, 0);
});

test("Campaign stages deploy a full-width north-to-south frontline with 2nd-echelon reserves", async () => {
  const { keys } = await import("../docs/src/entries/winter-command/operation.js");
  const op = opening(1);
  op.advance(15);
  const fighting = keys.filter((k) => op.status(k).front > 0 && op.status(k).enemy > 0);
  const blueRear = keys.filter((k) => op.status(k).front > 0 && op.status(k).enemy === 0);
  const redRear = keys.filter((k) => op.status(k).enemy > 0 && op.status(k).front === 0);
  const hqReserves = op.available.reduce((n, g) => n + g.strength, 0);
  const totalMen = op.forces.reduce((n, g) => n + g.strength, 0);
  assert.ok(fighting.length >= 6, `expected >= 6 active frontline clashes across map, got ${fighting.length} (${fighting.join(",")})`);
  assert.ok(blueRear.length >= 2 && redRear.length >= 2, `expected 2nd-echelon reserves on both sides, got blue=${blueRear.join(",")} red=${redRear.join(",")}`);
  assert.ok(hqReserves >= 120, `expected >= 120 HQ reserves, got ${hqReserves}`);
  assert.ok(totalMen >= 800, `expected brigade-scale >= 800 troops, got ${totalMen}`);
});

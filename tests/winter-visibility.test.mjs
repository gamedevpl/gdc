import test from "node:test";
import assert from "node:assert/strict";
import { Operation } from "../docs/src/entries/winter-command/operation.js";
import { Drone } from "../docs/src/entries/winter-command/drone.js";
import { observe, intel, confirmedLock, lensColumns } from "../docs/src/entries/winter-command/intelligence.js";
import { battleView, sectorReport } from "../docs/src/entries/winter-command/battle-view.js";
import { groundFor } from "../docs/src/entries/winter-command/navigation.js";
import { basisFromForward } from "../docs/src/entries/winter-command/camera.js";
import { linkCamera } from "../docs/src/entries/winter-command/observers.js";
import { columns, forces } from "../docs/src/entries/winter-command/sector.js";
import { sectors } from "../docs/src/entries/winter-command/routes.js";
import { locate } from "../docs/src/entries/winter-command/positions.js";

function fixture() {
  const op = new Operation({ stage: 1 });
  op.command("start");
  const cam = new Drone({}, { tactical: true, altitudeMode: "low" });
  cam.resize(1366, 768);
  function visit(x, z, span = 130) {
    cam.fly([x, z], span);
    cam.step(2, 0);
    linkCamera(cam, op);
  }
  return { op, cam, visit };
}

// A flat test lane with a target on either side of the observer.
function lane() {
  const { op, cam } = fixture();
  op.time = 10;
  const field = groundFor(op.impacts);
  field.now = op.time;
  field.height = () => 0;
  field.raster = null;
  field.top = () => 0;
  const lens = {
    persp: true, signal: 1, meta: { mode: "helmet" },
    view: { persp: true, eye: [2000, 2.4, 2500], basis: basisFromForward([1, 0, 0]), fov: [1, 1] },
  };
  const vehicles = {
    g: { side: "red", id: 8, strength: 16, to: "F2" }, age: -1,
    cars: [2040, 1960].map((x, i) => ({ x, z: 2500, motor: "red8-" + i })),
  };
  return { op, cam, field, lens, vehicles };
}

test("a map zoom is not a scout, and firing blind cannot auto-acquire an unseen launcher", () => {
  const { op, cam, visit } = fixture();
  op.advance(345);
  const site = op.storm.sites[0];
  const { x, z, key } = site;
  visit(x, z);
  observe(cam, op);
  assert.equal(cam.sight.linked, false);
  assert.equal(cam.sight.designate(x, z), false);
  assert.equal(cam.guides(x, z, op.time), false);
  assert.equal(confirmedLock(cam, op, [x, z]), undefined);
  const fuel = cam.currentUnit.battery;
  cam.tick(op);
  assert.equal(cam.currentUnit.battery, fuel);
  assert.equal(cam.ewStrength, 0);
  assert.ok(op.command("fpv", key, { x, z, contact: null }));
  assert.equal(op.fpv.lock, undefined);
  op.advance(5);
  assert.equal(op.combined.intercepts.length, 1);
  observe(cam, op);
  const view = battleView(op, cam);
  assert.deepEqual(view.storm.sites, []);
  assert.deepEqual(view.combined.intercepts, []);
  assert.equal(op.storm.sites.includes(site), true);
  assert.equal(sectorReport(op, cam, key).enemyEta, null);
});

test("inset reports stay in frame, lost video and a map inset contribute no eyes", () => {
  const { op, cam, lens, vehicles } = lane();
  const visible = () => observe(cam, op, null, lens, [vehicles]);
  assert.deepEqual(visible()[0].cars.map((p) => p.motor), ["red8-0"]);
  const fix = { ...cam.reports.get(8) };
  assert.equal(fix.strength, 0);
  assert.notEqual(fix.key, vehicles.g.to);
  lens.meta.lost = true;
  vehicles.cars[0].x += 10;
  op.time++;
  assert.equal(visible().length, 0);
  assert.deepEqual(cam.reports.get(8), fix);
  const map = { meta: { mode: "minimap" } };
  assert.equal(observe(cam, op, null, map, [vehicles]).length, 0);
  op.time += 50;
  visible();
  assert.equal(cam.reports.size, 0);
});

test("thermal pierces smoke but a wall blocks both optics and radio", () => {
  const { op, cam, field, lens, vehicles } = lane();
  const crew = {
    g: { side: "blue", strength: 1, to: "E6" },
    cars: [{ x: 2000, z: 2500, yaw: 0, bearing: 0 }],
  };
  const read = () => observe(cam, op, lens, null, [crew, vehicles]).filter((c) => c.g.side === "red");
  assert.equal(read()[0].cars.length, 1);
  op.combined.smoke.push({ x: 2017, z: 2499, at: 5, until: 30 });
  assert.equal(read().length, 0);
  lens.thermalPalette = 1;
  assert.equal(read()[0].cars.length, 1);
  assert.equal(cam.flirSpots.length, 1);
  field.top = (x) => Math.abs(x - 2020) < 1 ? 8 : 0;
  assert.equal(read().length, 0);
  field.top = () => 0;
  op.combined.smoke.length = 0;
  lens.view.basis = basisFromForward([0, 0, 1]);
  const radio = read();
  assert.equal(radio[0].cars.length, 1);
  assert.equal(lensColumns(radio, lens, cam.sight).length, 0);
  crew.cars[0].damage = { disabled: true };
  assert.equal(read().length, 0);
});

test("patrol has transit time, radius, vertical occlusion and an expiry on the staff map", () => {
  const { op, cam, vehicles, field } = lane();
  op.scout = { at: 17, x: 2240, z: 2500 };
  const read = () => observe(cam, op, null, null, [vehicles]);
  assert.equal(read().length, 0);
  op.time = 17;
  assert.equal(read()[0].cars.length, 1);
  field.top = () => 7;
  assert.equal(read().length, 0);
  field.top = () => 0;
  op.combined.smoke.push({ x: 2037, z: 2499, at: 5, until: 30 });
  assert.equal(read().length, 0);
  op.combined.smoke.length = 0;
  assert.equal(read().length, 1);
  op.time = 82;
  assert.equal(read().length, 0);
});

test("a close frame on real infantry reports only individual sightings and never labels the full platoon", () => {
  const { op, cam, visit } = fixture();
  op.advance(345);
  const all = columns(op);
  const red = all.find(({ g }) => g.side === "red" && g.to === "F2" && g.members);
  const soldier = red.g.members.map((_, i) => locate(red.g, i, op.time)).find(Boolean);
  visit(soldier.x, soldier.z, 10);
  // Isolate this drone by withholding the radio patrols from the observation pass.
  const groups = observe(cam, op, null, null, [red]);
  const count = intel(cam, "F2").count;
  assert.ok(cam.sight.linked && count > 0 && count < red.g.strength);
  assert.equal(count, groups[0].members.size);
  assert.equal(count, cam.sight.people.size);
  assert.equal(sectorReport(op, cam, "F2").enemy, count);
  assert.equal(groups[0].cars.length, 0);
  forces(battleView(op, cam), cam, groups);
  cam.offline = 4;
  assert.equal(observe(cam, op, null, null, [red]).length, 0);
  assert.deepEqual(intel(cam, "F2"), { count, current: false, seen: true });
  assert.equal(sectorReport(op, cam, "F2").enemy, null);
  visit(...sectors.E7.at);
  observe(cam, op);
  assert.equal(intel(cam, "E7").current, false);
});

test("the map learns blind damage on observation, then remembers the crater across a save", () => {
  const { op, cam } = fixture();
  op.time = 35;
  const [x, z] = sectors.E7.at;
  const hit = { key: "E7", time: 12, points: [{ x, z }] };
  op.impacts.push(hit);
  op.wrecks.push({ x, z, side: "red", serial: 1 });
  op.fire.push({ id: 516, from: [x, 2, z] });
  const read = (d) => {
    observe(d, op, null, null, []);
    return battleView(op, d);
  };
  const unseen = read(cam);
  assert.deepEqual(unseen.impacts, []);
  assert.deepEqual(unseen.terrainImpacts, []);
  assert.deepEqual(unseen.wrecks, []);
  assert.deepEqual(unseen.fire, []);
  assert.equal(groundFor(op.impacts).version, 1);
  op.scout = { kind: "scout", key: "E7", at: 35, x, z, points: [] };
  const observed = read(cam);
  assert.equal(observed.terrainImpacts.length, 1);
  assert.equal(observed.wrecks.length, 1);
  op.scout = null;
  const restored = new Drone({}, { tactical: true });
  assert.ok(restored.restoreCamera(JSON.parse(JSON.stringify(cam.snapshot())), op));
  const memory = read(restored);
  assert.deepEqual(memory.terrainImpacts, [hit]);
  assert.deepEqual(memory.impacts, []);
  assert.deepEqual(memory.wrecks, []);
  assert.equal(op.wrecks.length, 1);
});

test("friendly helicopters and strike jets reveal fog of war, and friendly barrages show blasts in fog and over parapets", () => {
  const { op, cam, field, lens, vehicles } = lane();
  // Move red target well behind fog and place a low trench wall between Helmet Cam and the impact crater.
  const far = {
    g: { side: "red", id: 9, strength: 16, to: "D6" },
    age: -1,
    cars: [{ x: 1400, z: 2500, motor: "red9-0" }],
  };
  assert.equal(observe(cam, op, null, null, [far]).length, 0);

  // Friendly helicopter sweeping over D6 parts fog of war and spots the target.
  op.heli = { kind: "heli", key: "D6", x: 1400, z: 2500, at: op.time, points: [{ x: 1400, z: 2500 }] };
  const heliSeen = observe(cam, op, null, null, [far]);
  assert.equal(heliSeen.length, 1);
  assert.ok(cam.sight.areas.some((a) => Math.hypot(a.x - 1400, a.z - 2500) < 120 && a.radius >= 280));
  op.heli = null;

  // Friendly strike jet sweeping over D6 also reveals fog of war.
  op.air = { kind: "air", key: "D6", x: 1400, z: 2500, at: op.time - 0.75, points: [{ x: 1400, z: 2500 }] };
  const jetSeen = observe(cam, op, null, null, [far]);
  assert.equal(jetSeen.length, 1);
  op.air = null;

  // Friendly artillery landing inside fog of war still shows its active explosion without leaking hidden armour/craters.
  op.impacts.push({ key: "D6", time: op.time - 0.4, source: "shell", points: [{ x: 1400, z: 2500 }], armour: [{ side: "red", group: 9, car: 0, result: "damaged" }] });
  observe(cam, op, null, null, [far]);
  const fogView = battleView(op, cam);
  assert.equal(fogView.impacts.length, 1);
  assert.deepEqual(fogView.impacts[0].armour, []);
  assert.equal(fogView.terrainImpacts.length, 0);

  // Helmet Cam behind a 4 m parapet/berm still sees a towering 16 m artillery explosion column ahead.
  field.top = (x) => (Math.abs(x - 2020) < 1 ? 4 : 0);
  op.impacts.push({ key: "F2", time: op.time - 0.3, source: "enemy", red: true, points: [{ x: 2060, z: 2500 }] });
  observe(cam, op, lens, null, [vehicles]);
  assert.equal(cam.sight.sees({ x: 2060, z: 2500 }, 2.4), false);
  assert.equal(cam.sight.seesBlast({ x: 2060, z: 2500 }), true);
  const helmetView = battleView(op, cam);
  assert.ok(helmetView.impacts.some((e) => e.red && e.points[0].x === 2060));
});

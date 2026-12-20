import { linkCamera, feedPins, tune, downlink, sectorDroneStatus } from "../docs/src/entries/winter-command/observers.js";
import { footprint, visible as inFrame, basisFromForward, project } from "../docs/src/entries/winter-command/camera.js";
import { OpticsController, rayGround } from "../docs/src/entries/winter-command/optics.js";
import { buildHighlights, RadioChatter } from "../docs/src/entries/winter-command/cinema.js";
import { gunship, fixedWing, fallTime } from "../docs/src/entries/winter-command/ordnance.js";
import { airbornePose, hardpoint, fallingBomb, rack } from "../docs/src/entries/winter-command/flight-path.js";
import { playTo, simulate, checkpoint, restore } from "../docs/src/entries/winter-command/replay.js";
import { canOrder, fieldTick, winch } from "../docs/src/entries/winter-command/theatre.js";
import { arrivalPlanner, predict } from "../docs/src/entries/winter-command/arrival-planner.js";
import { farm, farmPoint, crossing, crossingHold } from "../docs/src/entries/winter-command/crossroads.js";
import { batch, primitives } from "../docs/src/entries/winter-command/primitives.js";
import { drawStrike } from "../docs/src/entries/winter-command/strike-aircraft.js";
import { airCombat } from "../docs/src/entries/winter-command/air-cavalry.js";
import { drawBattery } from "../docs/src/entries/winter-command/launchers.js";
import { chassis, runningGear, truck } from "../docs/src/entries/winter-command/motor-pool.js";
import { flyPast } from "../docs/src/entries/winter-command/audio.js";
import { flightLimit } from "../docs/src/entries/winter-command/wreckage.js";
import { flights } from "../docs/src/entries/winter-command/support.js";
import { arc, liftAt } from "../docs/src/entries/winter-command/assault.js";
import { report, focus, spottedColumn } from "../docs/src/entries/winter-command/dispatch-view.js";
import { Ground, groundFor, walkTo, clear } from "../docs/src/entries/winter-command/navigation.js";
import { resolution } from "../docs/src/entries/winter-command/resolution.js";
import { worldGeometry, height, relief } from "../docs/src/entries/winter-command/landscape.js";
import { standingBuildings } from "../docs/src/entries/winter-command/damage.js";
import { observe, intel, confirmedLock } from "../docs/src/entries/winter-command/intelligence.js";
import { obstruction, muzzle, smokeBetween, shielded } from "../docs/src/entries/winter-command/sight.js";
import { artillery, visible } from "../docs/src/entries/winter-command/contact-fire.js";
import { rally } from "../docs/src/entries/winter-command/posts.js";
import { onTrenchFloor, trenchSlot, wallContact, nearTrench } from "../docs/src/entries/winter-command/trench.js";
import { hullOverlap } from "../docs/src/entries/winter-command/traffic.js";
import { Road, cellAt, front, goal, sectors, roadPoint } from "../docs/src/entries/winter-command/routes.js";
import { blastDamage, topple } from "../docs/src/entries/winter-command/blowdown.js";
import test from "node:test";
import { advanceTeam, locate, makeRoom } from "../docs/src/entries/winter-command/positions.js";
import { dangerClose, pattern } from "../docs/src/entries/winter-command/battery.js";
import { position } from "../docs/src/entries/winter-command/audio.js";
import assert from "node:assert/strict";
import {
  Operation,
  keys,
  location,
  hq,
  west,
  distance,
  duration,
  fireDelay,
  routes,
  speed,
  unitSize,
} from "../docs/src/entries/winter-command/operation.js";
import { Drone, convoyPoint, safeAltitude } from "../docs/src/entries/winter-command/drone.js";
import { hamlets, across } from "../docs/src/entries/winter-command/hamlets.js";
import { columns, forces, soldier } from "../docs/src/entries/winter-command/sector.js";

test("planning assigns finite groups without moving them or exposing individual orders", () => {
  const op = new Operation();
  assert.ok(distance(hq, west) > 5000);
  assert.equal(
    op.blue.reduce((n, g) => n + g.strength, 0),
    208,
  );
  assert.ok(op.blue.every((g) => distance(location(g), hq) === 0));
  assert.ok(op.red.every((g) => distance(location(g), west) === 0));
  for (const k of keys) {
    const s = op.status(k);
    assert.equal(s.front + s.enemy, 0);
    assert.ok(s.travel > 0);
    assert.equal(s.travel, Math.ceil(routes[k].blue.length / speed));
  }
  assert.equal(op.command("select", 0), false);
  assert.equal(op.command("move", "F2", { id: 0 }), false);
  assert.equal(op.command("artillery", "F2"), false);
  assert.ok(op.command("add", "G5", "line"));
  assert.equal(op.status("G5").inbound, 72);
  assert.ok(op.command("add", "I4", "line"));
  assert.ok(op.command("add", "H7", "line"));
  assert.equal(op.command("add", "G8", "line"), false);
  assert.ok(op.command("remove", "G5", "line"));
  assert.ok(op.command("add", "G8", "line"));
  assert.ok(op.command("add", "G8", "support"));
  assert.equal(op.status("G8").inbound, 48 + unitSize.support);
  op.advance(3600);
  assert.equal(op.time, 0);
});

test("road length governs arrival, then infantry must occupy the objective", () => {
  const op = new Operation();
  const { travel } = op.status("G5");
  op.command("start");
  op.advance(travel - 1);
  assert.equal(op.status("G5").front, 0);
  assert.equal(op.status("G5").eta, 1);
  op.advance(1);
  assert.equal(op.status("G5").front, 48);
  assert.equal(op.owned, 0);
  op.advance(39);
  assert.equal(op.orders.G5.owner, "blue");
  op.command("withdraw", "G5");
  op.advance(1);
  assert.equal(op.orders.G5.owner, "blue");
  assert.ok(op.status("G5").departing > 0);
  const muster = Math.min(...op.blue.filter((g) => g.to === "G5").map((g) => g.boarding));
  assert.ok(muster > 0);
  assert.equal(op.returning.eta, travel + muster);
  op.advance(muster + 1);
  assert.equal(op.returning.eta, travel - 1);
});

test("turning back does not teleport reinforcements into reserve", () => {
  const op = new Operation();
  op.command("add", "F2", "line");
  op.command("add", "G6", "line");
  op.command("add", "H9", "line");
  op.command("start");
  op.advance(72);
  assert.equal(op.blue[0].position, 720);
  assert.ok(op.command("withdraw", "F2"));
  assert.equal(op.status("F2").inbound, 0);
  assert.deepEqual(op.returning, { count: 48, eta: 72 });
  op.advance(71);
  assert.equal(op.command("add", "G5", "line"), false);
  op.advance(1);
  assert.deepEqual(op.returning, { count: 0, eta: null });
  assert.ok(op.command("add", "G5", "line"));
  assert.equal(op.status("G5").front, 0);
  assert.equal(op.blue.find((g) => g.to === "G5" && !g.position).strength, 24);
});

test("the hold deadline recalls surviving groups, and a new deadline reopens dispatch", () => {
  const op = new Operation();
  assert.equal(op.command("until", "G5", 481), false);
  assert.ok(op.command("until", "G5", 480));
  op.command("start");
  op.advance(479);
  assert.ok(op.status("G5").front);
  assert.equal(op.command("add", "G5", "support"), false);
  op.advance(1);
  assert.equal(op.status("G5").front, 0);
  assert.ok(op.returning.count > 0);
  assert.equal(op.command("until", "G5", 480), false);
  assert.ok(op.command("until", "G5", duration));
  assert.ok(op.command("add", "G5", "support"));
});
test("loss limits recall a damaged platoon while fresh platoons stay on station", () => {
  const op = new Operation();
  op.command("threshold", "F2", 0.25);
  op.command("add", "F2", "line");
  op.command("start");
  // Check when the first platoon actually crosses its threshold.
  while (op.time < 650 && !op.blue.some((g) => g.to === "F2" && g.back)) op.advance(1);
  assert.ok(op.blue.some((g) => g.to === "F2" && g.back && g.strength === 18));
  assert.deepEqual(op.orders.F2.lastWithdrawal, { time: op.time, limit: 0.25 });
  assert.ok(op.status("F2").front > 0);
});
test("machine guns need infantry to take ground", () => {
  const op = new Operation();
  op.command("withdraw", "G5");
  op.command("add", "G5", "support");
  op.command("start");
  op.advance(290);
  assert.equal(op.status("G5").front, 8);
  assert.deepEqual(report(op, "G5"), { stage: "needInfantry" });
  assert.equal(op.status("G5").owner, null);
});

test("the battery accepts only terrain coordinates and spends real rounds", () => {
  const op = new Operation();
  op.command("start");
  const aim = { x: 1340, z: 1000, rounds: 6 };
  for (const value of [undefined, { ...aim, x: NaN }, { ...aim, z: -3 }, { ...aim, x: 6010 }, { ...aim, rounds: 2 }])
    assert.equal(op.command("artillery", "F2", value), false);
  assert.equal(op.ammo, 24);
  assert.ok(op.command("artillery", "G5", aim));
  assert.equal(op.ammo, 18);
  assert.equal(op.command("artillery", "F2", aim), false);
  aim.x = 0;
  op.advance(fireDelay - 1);
  assert.equal(op.impacts.length, 0);
  op.advance(1);
  assert.deepEqual(op.impacts[0].points, [{ x: 1340, z: 1000 }]);
  op.advance(5);
  assert.deepEqual(
    op.impacts.flatMap((e) => e.points),
    pattern([1340, 1000], 6),
  );
  assert.equal(
    op.impacts.reduce((sum, e) => sum + e.hits + e.friendly, 0),
    0,
  );
  assert.equal(op.shell, null);
  assert.equal(op.readyAt, 36);
  op.advance(36);
  assert.ok(op.command("artillery", "F2", { ...aim, rounds: 1 }));
  op.advance(fireDelay + 35);
  assert.equal(op.command("artillery", "F2", aim), false);
  op.advance(duration - op.time - fireDelay);
  assert.equal(op.command("artillery", "F2", { ...aim, rounds: 3 }), false);
  assert.ok(op.command("artillery", "F2", { ...aim, rounds: 1 }));
  op.advance(fireDelay);
  assert.equal(op.impacts.filter((e) => e.source === "shell").length, 8);
});
test("a moving column leaves the mark, and either side can be hit", () => {
  for (const side of ["red", "blue"]) {
    const op = new Operation();
    op.command("start");
    op.advance(84);
    const g = op[side][0],
      before = convoyPoint(g);
    const predicted = convoyPoint({ ...g, position: g.position + fireDelay * speed });
    if (side === "blue") assert.ok(dangerClose(op, [predicted]));
    assert.ok(op.command("artillery", "G8", { ...predicted, rounds: 1 }));
    op.advance(fireDelay - 1);
    assert.equal(g.strength, 24);
    if (side === "blue") assert.ok(dangerClose(op, op.shell.points));
    op.advance(1);
    assert.ok(g.strength < 24 && g.dead.every((i) => i < 16));
    assert.equal(op.impacts[0][side === "red" ? "hits" : "friendly"], g.dead.length);
    assert.ok(Math.hypot(before.x - predicted.x, before.z - predicted.z) > 0.85 * fireDelay * speed);
  }
});
test("only the chosen sector advances in bounds, and a hold reverses the path", () => {
  const op = new Operation();
  op.command("start");
  op.advance(280);
  assert.equal(op.command("stance", "G5", "charge"), false);
  assert.ok(op.command("stance", "G5", "push"));
  op.advance(14);
  const moving = op.blue.filter((g) => g.members?.some((m) => m.post >= 60));
  assert.ok(moving.length && moving.every((g) => g.to === "G5" && g.role === "line"));
  const g = moving[0],
    i = g.members.findIndex((m) => m.post >= 60);
  const m = g.members[i];
  assert.notEqual(m.post, m.home);
  const start = m.path[0].p;
  const a = locate(g, i, op.time);
  op.command("stance", "G5", "hold");
  for (let j = 0; j < 7; j++) {
    const old = locate(g, i, op.time);
    op.advance(1);
    const b = locate(g, i, op.time);
    assert.ok(Math.hypot(old.x - b.x, old.z - b.z) < 4.01);
  }
  assert.equal(m.post, m.home);
  assert.deepEqual(m.path[0].p, start);
  assert.ok(a.x < locate(g, i, op.time + 20).x);
  assert.equal(op.status("G8").stance, "hold");
});
function play(chunk, fire) {
  const op = new Operation();

  op.command("start");
  while (!op.finished) {
    for (let remaining = 15; remaining > 0; remaining -= chunk) op.advance(Math.min(chunk, remaining));
    if (op.time === 345) {
      op.command("add", "G5", "support");
      op.command("add", "H3", "support");
    }
    if (fire && op.time === 495) for (const k of ["G4", "G7", "H9"]) assert.ok(op.command("objective", k, "hold"));
    if (fire && [360, 495, 630, 765].includes(op.time))
      assert.ok(
        op.command(
          "artillery",
          "G5",
          op.time === 360 || op.time === 630 ? { x: 2599, z: 762, rounds: 3 } : { x: 3160, z: 2012, rounds: 3 },
        ),
      );
  }
  return op;
}
test("a full battle can be won or lost and chunk size does not affect the result", () => {
  const win = play(60, true);
  assert.equal(win.phase, "won");
  assert.equal(win.ammo, 12);
  assert.deepEqual(play(0.25, true), win);
  assert.equal(play(5, false).phase, "lost");
  win.advance(30);
  assert.equal(win.time, duration);
  assert.equal(win.command("withdraw", "F2"), false);
});

test("carriers move continuously with the operation, then unload at their own objective", () => {
  const op = new Operation(),
    cam = new Drone({});
  op.command("start");
  op.advance(120);
  const road = op.blue.filter((g) => g.to === "G5");
  const [a, b] = road.map((g) => convoyPoint(g));
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 48);
  cam.fly(null, 35, road[0]);
  cam.step(1.5, op.fraction);
  assert.equal(cam.x, a.x);
  op.advance(0.5);
  cam.step(0.1, op.fraction);
  assert.ok(Math.abs(Math.hypot(cam.x - a.x, cam.z - a.z) - 5) < 0.01);
  assert.equal(
    soldier(
      columns(op).find((c) => c.g === road[0]),
      0,
    ),
    null,
  );
  op.advance(op.status("G5").travel - 120.5 + 1.25);
  const first = columns(op).find((c) => c.g === road[0]);
  assert.ok(soldier(first, 0));
  assert.equal(soldier(first, 1), null);
  op.advance(32);
  const dismounted = columns(op).find((c) => c.g === road[0]);
  for (let i = 0; i < 24; i++) assert.ok(soldier(dismounted, i));
});
test("zoom and rotation keep terrain coordinates under the pointer", () => {
  const d = new Drone({});
  d.resize(1240, 760);
  d.drag(-80, 18, 1240, 760, true);
  const initial = d.ground(-0.17, 0.23);
  d.zoom(-0.17, 0.23, 1240, 760, 2715);
  for (let i = 0; i < 100; i++) d.step(0.03, 0);
  assert.ok(distance(d.ground(-0.17, 0.23), initial) < 0.3);
  const [x, y] = d.screen(...initial);
  assert.ok(Math.abs(x - 1240 * 0.415) < 0.25);
  assert.ok(Math.abs(y - 760 * 0.385) < 0.25);
  d.home();
  d.step(2, 0);
  assert.equal(d.span, d.wide);
  assert.equal(d.yaw, 0);
});
test("automatic escape keeps a close-up and the aim point while the aircraft climbs", () => {
  const d = new Drone({}),
    op = new Operation();
  op.command("start");
  op.advance(305);
  d.fly([3220, 2010], 45);
  d.step(2, 0);
  const old = d.debug();
  const nearSound = position(d.view, d.view.center);
  op.advance(2, () => d.tick(op));
  assert.ok(d.signal > 0 && d.signal < 1);
  op.advance(10, () => d.tick(op));
  assert.equal(d.signal, 1);
  assert.equal(d.serial, 1);
  assert.ok(d.altitude >= safeAltitude && d.pitch < old.pitch - 0.3 && d.magnification > 5);
  assert.equal(d.span, old.span);
  assert.ok(position(d.view, d.view.center).gain < nearSound.gain);
  assert.ok(distance(d.aircraft, old.aircraft) > 280);
  assert.deepEqual(d.ground(0, 0), [3220, 2010]);
  const p = d.ground(0.25, -0.3);
  assert.ok(distance(d.screen(...p), [750, 520]) < 1);
  d.home();
  d.step(2, 0);
  assert.equal(d.magnification, 1);
  assert.equal(d.pitch, 1.09);
});
test("crossfire switches straight to a moving live feed and preserves orders, lens and mark", () => {
  const d = new Drone({}),
    op = new Operation();
  op.command("start");
  op.advance(330);
  const at = [3060, 2010];
  d.fly(at, 45);
  d.step(2, 0);
  const tick = () => d.tick(op);
  op.advance(3, tick);
  const wait = Math.ceil(distance(hq, at) / 46);
  assert.equal(d.serial, 2);
  assert.equal(d.inbound, wait);
  assert.ok(d.signal > 0 && distance(d.aircraft, hq) < 0.1);
  const start = d.x;
  assert.ok(op.command("add", "G5", "support"));
  assert.ok(op.command("artillery", "G5", { x: 3160, z: 2012, rounds: 1 }));
  d.drag(48, 200, 1250, 800, false);
  d.zoom(0, 0, 1250, 800, 4000);
  d.home();
  assert.equal(d.x, start);
  op.advance(3, tick);
  assert.ok(d.x < start - 100);
  const midway = d.x;
  d.step(0.03, 0.5);
  assert.ok(d.x < midway);
  op.advance(wait - 3, tick);
  assert.equal(op.status("G5").support, 8);
  assert.deepEqual(op.impacts[0].points, [{ x: 3160, z: 2012 }]);
  assert.equal(d.inbound, 0);
  assert.equal(d.serial, 2);
  assert.ok(d.altitude > safeAltitude);
  assert.equal(d.span, 45);
  assert.deepEqual([d.x, d.z], at);
  op.advance(15, tick);
  assert.equal(d.serial, 2);
});
test("the same simulation supplies the overview, ground fire and artillery scars", () => {
  const op = new Operation(),
    cam = new Drone({});
  op.command("start");
  op.advance(340);
  op.command("artillery", "G5", { x: 3160, z: 2012, rounds: 1 });
  op.advance(fireDelay + 0.25);
  assert.equal(op.impacts.length, 1);
  const snapshot = JSON.stringify(op);
  for (const span of [4340, 260, 86, 33]) {
    cam.fly([3220, 2010], span);
    cam.step(2, op.fraction);
    const { mesh: models, marks } = forces(op, cam, columns(op));
    assert.equal(marks.length, 3);
    if (span >= 260) assert.ok(models.plate.length > 0);
    else assert.ok(models.helmet.length > 0);
    if (span === 33) assert.equal(models.tyre, undefined);
    for (const values of Object.values(models)) assert.ok(values.every(Number.isFinite));
  }
  const car = columns(op).find((c) => c.g.to === "G5" && c.g.side === "blue").cars[0];
  cam.fly([car.x, car.z], 33);
  cam.step(2, op.fraction);
  const close = forces(op, cam, columns(op)).mesh;
  assert.ok(close.plate.length && close.tyre.length);
  assert.equal(JSON.stringify(op), snapshot);
});

test("the road fight splits into fire teams and leaves the junction clear", () => {
  const op = new Operation();
  op.command("start");
  op.advance(352);
  const b = columns(op).filter((c) => c.g.to === "G5" && c.age > 0);
  const blue = b.find((c) => c.g.side === "blue"),
    red = b.find((c) => c.g.side === "red");
  assert.ok(distance([blue.cars[0].x, blue.cars[0].z], [red.cars[0].x, red.cars[0].z]) > 200);
  const people = b.flatMap((c) => c.g.members.map((_, i) => soldier(c, i)).filter(Boolean));
  assert.ok(people.length > 45);
  assert.ok(new Set(people.filter((a) => a.settled).map((a) => a.post)).size >= 5);
  assert.ok(people.filter((p) => Math.hypot(p.x - 3220, p.z - 2010) < 14).length < 5);
  assert.ok(people.some((p) => p.shock && p.shock.start + 2 > op.time));
  assert.ok(op.trails.length > 100);
  assert.ok(op.fire.some((e) => e.key === "G5" && Number.isFinite(e.id) && e.id !== e.target));
});
test("suppression stalls a rush, casualties retain their seats and the other carriers stay", () => {
  const op = new Operation();
  op.command("start");
  op.advance(300);
  while (op.time < 320 && !op.red[1].members) op.advance(1);
  assert.ok(op.red[1].members);
  let stopped = false,
    relieved = false;
  for (let i = 0; i < 200; i++) {
    const group = op.red.find((g) => g.to === "G5");
    const column = columns(op).find((c) => c.g === group);
    const k = group.members.findIndex((m, j) => m.halt && !group.dead.includes(j));
    if (k >= 0) {
      const first = soldier(column, k),
        next = soldier({ ...column, age: column.age + 0.5 }, k);
      assert.deepEqual([first.x, first.z], [next.x, next.z]);
      stopped = true;
    }
    for (const seat of group.dead) assert.equal(soldier(column, seat), null);
    assert.equal(column.cars.length, 3);
    assert.equal(group.strength + group.dead.length, 24);
    relieved ||= op.forces.some((g) => g.members?.some((m) => m.shifted));
    op.advance(1);
  }
  assert.ok(stopped && relieved);
  assert.ok(op.falls.length > 0);
});
test("a strike changes the local defenders and leaves a scar after the camera returns", () => {
  const op = new Operation();
  op.command("start");
  op.advance(340);
  op.command("artillery", "G5", { x: 3160, z: 2012, rounds: 1 });
  op.advance(fireDelay);
  const hit = op.impacts[0].points[0];
  const nearby = op.falls.filter((f) => f.blast && Math.hypot(hit.x - f.actor.x, hit.z - f.actor.z) < 16);
  assert.ok(nearby.length);
  assert.ok(op.red.some((g) => g.to === "G5" && g.members?.some((m) => m.shock?.hold > 3 && m.shock.start >= op.time)));
  const drone = new Drone({});
  drone.fly([hit.x, hit.z], 20);
  drone.step(2, 0);
  const scene = forces(op, drone, columns(op));
  assert.deepEqual(scene.marks.slice(0, 2), [hit.x, hit.z]);
  op.advance(120);
  assert.deepEqual(forces(op, drone, columns(op)).marks.slice(0, 2), [hit.x, hit.z]);
});
test("withdrawal brings the same people back to the ramp before their APC leaves", () => {
  const op = new Operation();
  op.command("start");
  op.advance(287);
  const lead = () => columns(op).find((c) => c.g.to === "G5" && c.g.side === "blue");
  const before = soldier(lead(), 0),
    car = lead().cars[0];
  op.command("withdraw", "G5");
  let a = soldier(lead(), 0);
  assert.deepEqual([a.x, a.z], [before.x, before.z]);
  op.advance(1);
  const parked = lead().cars[0];
  assert.deepEqual([parked.x, parked.z, parked.yaw], [car.x, car.z, car.yaw]);
  let ramp = false;
  while (lead().g.boarding) {
    a = soldier(lead(), 0);
    ramp ||= a?.ramp > 0.1;
    op.advance(0.25);
  }
  assert.ok(ramp);
  assert.equal(soldier(lead(), 0), null);
});

test("squads route around the walls of every sector house", () => {
  const op = new Operation();
  op.command("start");
  op.advance(duration);
  let segments = 0;
  for (const g of op.forces) {
    if (!g.members) continue;
    const key = g.to || Object.keys(hamlets).find((k) => routes[k][g.side].length === g.turnAt);
    if (!key) continue;
    for (const { path } of g.members) {
      for (let i = 1; i < path.length; i++) {
        segments++;
        assert.ok(
          !hamlets[key].some((o) => across(path[i - 1].p, path[i].p, o)),
          g.side + " " + g.id + " " + key + " " + path[i].p,
        );
      }
    }
  }
  assert.ok(segments > 500);
});

test("the tactical grid covers the battlefield including its outer edges", () => {
  assert.equal(keys.length, 108);
  assert.equal(front.length, 54);
  assert.equal(goal, 5);
  for (const key of keys) {
    assert.equal(cellAt(sectors[key].center), key);
    assert.equal(cellAt(sectors[key].at), key);
  }
  assert.equal(cellAt([0, 0]), "A1");
  assert.equal(cellAt([6000, 4000]), "L9");
  assert.equal(cellAt([6000.1, 4000]), null);
  assert.equal(cellAt([NaN, 123]), null);
  const op = new Operation();
  for (const k of ["A", "B", "C", "M0"]) assert.equal(op.command("objective", k, "push"), false);
  op.orders.C4.owner = "blue";
  op.orders.J4.owner = "blue";
  assert.equal(op.owned, 0);
  for (const k of ["D1", "H5", "I9", "G3", "F7"]) op.orders[k].owner = "blue";
  assert.equal(op.owned, goal);
});

test("capture and hold send available platoons once and can be changed on the road", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  const spare = op.available.length;
  assert.ok(op.command("objective", "I6", "hold"));
  assert.equal(op.status("I6").front, 0);
  assert.equal(op.status("I6").inbound, 24);
  assert.ok(op.command("objective", "I6", "push"));
  assert.equal(op.available.length, spare - 1);
  assert.equal(op.status("I6").stance, "push");
  assert.ok(op.command("objective", "F3", "push"));
  assert.ok(op.command("march", "H4", { from: cellAt(hq), via: [[4850, 1750]] }));
  assert.equal(op.command("objective", "D4", "push"), false);
  assert.equal(op.status("D4").stance, "hold");
  assert.equal(op.status("D4").line, 0);
});

test("an order drawn from a contested cell boards a platoon and follows the bends at convoy speed", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  const via = [
    [2860, 2220],
    [2540, 2060],
    [2330, 1760],
  ];
  const before = op.status("G5").line;
  assert.ok(op.command("march", "E4", { from: "G5", via }));
  const g = op.blue.find((g) => g.transfer);
  assert.ok(g.boarding > 0);
  const start = convoyPoint(g),
    strength = g.strength,
    eta = op.status("E4").eta;
  assert.equal(op.status("G5").line, before - strength);
  assert.equal(op.status("E4").inbound, strength);
  assert.equal(op.status("E4").front, 0);
  op.advance(g.boarding - 1);
  assert.deepEqual(convoyPoint(g), start);
  op.advance(1);
  const departing = convoyPoint(g);
  assert.ok(Math.hypot(departing.x - start.x, departing.z - start.z) < 5);
  assert.equal(g.members, null);
  const near = via.map(() => Infinity);
  op.advance(op.status("E4").eta, () => {
    const { x, z } = convoyPoint(g);
    via.forEach(([a, b], i) => (near[i] = Math.min(near[i], Math.hypot(x - a, z - b))));
  });
  assert.ok(
    near.every((d) => d < 9),
    near.join(","),
  );
  assert.equal(op.time, 345 + eta);
  assert.equal(g.arrived, op.time);
  assert.equal(g.seats, strength);
  assert.equal(g.members.length, strength);
  assert.equal(op.status("E4").inbound, 0);
  assert.equal(op.status("E4").front, strength);
});

test("invalid strokes are inert and a recall while boarding cancels the detour", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  const before = op.status("G5");
  for (const via of [[[0, 4400]], [[1, Infinity]], Array(33).fill([3100, 1900])]) {
    assert.equal(op.command("march", "E4", { from: "G5", via }), false);
  }
  assert.deepEqual(op.status("G5"), before);
  assert.ok(op.command("march", "E4", { from: "G5" }));
  const g = op.blue.find((g) => g.transfer);
  assert.ok(op.command("withdraw", "E4"));
  assert.equal(op.status("E4").line, 0);
  op.advance(op.returning.eta);
  assert.ok(op.available.includes(g));
});

test("blast sprites share a paused clock, cool, cast a shadow and leave persistent craters", () => {
  const op = new Operation(),
    cam = new Drone({});
  const x = 3220,
    z = 2010;
  cam.fly([x, z], 76);
  cam.step(2, 0);
  op.impacts = [{ time: 0, key: "G5", points: [{ x, z }] }];
  const frame = (t) => {
    op.time = Math.floor(t);
    op.fraction = t - op.time;
    return forces(op, cam, columns(op));
  };
  const blast = frame(0.48);
  assert.deepEqual(frame(0.48).sprites, blast.sprites);
  assert.ok(blast.sprites.length > 11 * 100);
  const kinds = new Set();
  for (let i = 0; i < blast.sprites.length; i += 11) {
    kinds.add(blast.sprites[i + 4]);
    if (i) assert.ok(blast.sprites[i + 10] >= blast.sprites[i - 1]);
  }
  assert.ok(frame(0.05).sprites.some((n, i) => i % 11 === 4 && n === 0));
  assert.deepEqual(kinds, new Set([1, 2, 3, 4]));
  assert.ok(blast.lights[3] > 0);
  const smoke = frame(3.5);
  assert.ok(smoke.shadows[3] > 0);
  assert.ok(smoke.sprites.length > 0);
  assert.equal(smoke.lights[3], 0);
  const late = frame(12);
  assert.ok(late.sprites.length);
  for (let i = 4; i < late.sprites.length; i += 11) assert.equal(late.sprites[i], 4);
  assert.equal(frame(25).sprites.length, 0);
  assert.equal(late.shadows[3], 0);
  assert.deepEqual(late.marks, blast.marks);
});

test("trees fall away from the first blast and reset restores the stand", () => {
  const trees = [
    [2, 0, 1, 12],
    [18, 0, 1, 15],
  ];
  const impacts = [
    { time: 1, points: [{ x: 0, z: 1 }] },
    { time: 2, points: [{ x: 4, z: 1 }] },
  ];
  const { standing, fallen } = blastDamage(trees, impacts);
  assert.deepEqual(standing, [trees[1]]);
  assert.equal(fallen.length, 1);
  const early = topple(fallen, 1, () => 0),
    late = topple(fallen, 8, () => 0);
  assert.ok(late.round[19] > early.round[19] + 3);
  assert.ok(late.round[23] < early.round[23] - 3);
  assert.deepEqual(
    topple(fallen, 1, () => 0),
    early,
  );
  assert.deepEqual(blastDamage(trees, []).standing, trees);
});

test("crossing a defended position stops a convoy, a drawn detour reaches the next sector", () => {
  function launch(via) {
    const op = new Operation();
    op.command("start");
    op.advance(345);
    assert.equal(op.orders.F6.owner, "red");
    assert.ok(op.command("march", "E6", { from: "G5", via }));
    const unit = op.blue.find((g) => g.transfer);
    const eta = op.status("E6").eta;
    op.advance(eta + 4);
    return { op, unit, eta };
  }
  const direct = launch([sectors.F6.at]);
  assert.equal(direct.op.blocked.key, "F6");
  assert.equal(direct.op.blocked.target, "E6");
  assert.equal(direct.unit.to, "F6");
  assert.ok(direct.unit.members);
  assert.equal(direct.op.status("E6").inbound, 0);
  const flank = launch([
    [2940, 1810],
    [2260, 1790],
  ]);
  assert.equal(flank.op.blocked, undefined);
  assert.ok(flank.eta > direct.eta);
  assert.equal(flank.unit.to, "E6");
  // Contact on the final approach can force an earlier dismount.
  assert.ok(flank.unit.arrived && flank.unit.arrived <= 345 + flank.eta + 4);
  const p = convoyPoint(flank.unit);
  assert.ok(distance([p.x, p.z], sectors.E6.at) < 245);
  assert.ok(flank.unit.members.some((m) => cellAt(m.path.at(-1).p) === "E6"));
});

test("the entire command area stays above the bottom controls on short screens", () => {
  const drone = new Drone({});
  for (const [w, h] of [
    [844, 390],
    [1200, 630],
    [1240, 760],
    [390, 844],
  ]) {
    drone.resize(w, h);
    drone.home(true);
    for (const key of front) {
      const [x, y] = drone.screen(...sectors[key].center);
      assert.ok(x > 0 && x < w && y >= 48 && y < h - (h <= 500 ? 68 : 86), key + " at " + w + "×" + h);
    }
  }
});

test("sector orders move every assigned group and respect facing and limits", () => {
  for (const [command, dest] of Object.entries({ advance: "F5", fallback: "H5", rightFlank: "G4", leftFlank: "G6" })) {
    const op = new Operation();
    op.command("add", "G5", "support");
    op.command("start");
    op.advance(345);
    const before = op.status("G5"),
      spare = op.available.length;
    assert.equal(op.command("direction", "G5", command), true);
    assert.equal(op.selected, dest);
    assert.equal(op.status(dest).stance, command === "fallback" ? "hold" : "push");
    assert.equal(op.status(dest).inbound, before.line + before.support);
    assert.equal(op.status("G5").line, 0);
    assert.equal(op.available.length, spare);
    assert.ok(op.blue.filter((g) => g.transfer?.key === dest).every((g) => g.boarding > 0));
    if (command === "rightFlank") {
      op.advance(160);
      assert.equal(op.status(dest).inbound, 0);
      assert.ok(op.status(dest).front > 0);
    }
  }
  const op = new Operation();
  assert.equal(op.command("direction", "G5", "spin"), false);
  assert.equal(op.command("direction", "B6", "advance"), false);
  assert.ok(op.command("objective", "A4", "hold"));
  assert.equal(op.command("direction", "A4", "advance"), false);
  assert.equal(op.status("A4").line, 24);
});
test("turning back while boarding restores the original post without a teleport", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345.4);
  const g = op.blue.find((g) => g.to === "G5");
  const slot = g.members.findIndex((m, i) => !g.dead.includes(i) && locate(g, i, 345.4)?.settled);
  assert.ok(slot >= 0);
  assert.ok(op.command("direction", "G5", "advance"));
  op.advance(3);
  const a = locate(g, slot, 348.4);
  assert.ok(op.command("direction", "F5", "fallback"));
  const b = locate(g, slot, 348.4);
  assert.equal(g.back, false);
  assert.equal(g.transfer, null);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.001);
});
test("trench walkways support the entire section and leave gaps passable", () => {
  const field = new Ground();
  for (const sign of [-1, 1])
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 4; j++) {
        const [x, z] = trenchSlot(sign, i, j);
        assert.ok(!field.blocked(x, z), [sign, i, j, x, z].join(" "));
        const h = height(x, z);
        assert.ok(Math.abs(height(x - 0.45, z) - h) < 0.14 && Math.abs(height(x + 0.45, z) - h) < 0.14);
        const p = [x, h, z];
        wallContact(p, p.slice(), 0.2);
        assert.equal(p[0], x);
      }
    }
});
test("a fallen trunk still diverts foot traffic but no longer blocks standing fire", () => {
  const field = new Ground();
  const [x, , z] = worldGeometry().trees.find(([x, , z, h]) => x > 2000 && z > 1000 && x < 5000 && z < 2000 && h > 7);
  const a = [x - 3, z],
    b = [x + 3, z];
  const canSee = () => visible({ x: x - 3, z, kneel: 0 }, { x: x + 3, z, kneel: 0 }, field);
  assert.equal(canSee(), false);
  const path = walkTo(field, a, b);
  assert.ok(path.length > 1);
  assert.deepEqual(path.at(-1), b);
  for (const [i, p] of path.entries()) assert.ok(clear(field, i ? path[i - 1] : a, p));
  field.impacts.push({ points: [{ x, z }], time: 1 });
  assert.ok(canSee());
  const after = walkTo(field, a, b);
  assert.ok(field.blocked(...b));
  assert.ok(!field.blocked(...after.at(-1)));
  assert.ok(distance(after.at(-1), b) < 1);
  assert.ok(field.damage.blocks.some((p) => p.type === "log"));
  assert.ok(after.every((p, i) => clear(field, i ? after[i - 1] : a, p)));
  assert.equal(new Ground().blocked(x, z), true);
});
test("parked transports block movement and sight, leaving releases the route", () => {
  const op = new Operation();
  op.command("start");
  op.advance(320);
  const g = op.blue.find((g) => g.to === "G5");
  const field = groundFor(op.impacts);
  const { x, z } = convoyPoint(g);
  assert.ok(field.blocked(x, z));
  assert.ok(field.top(x, z) > height(x, z) + 1.8);
  op.command("withdraw", "G5");
  op.advance(g.boarding + 4);
  assert.equal(field.blocked(x, z), false);
});
test("F2 paths stay in the passages through repeated advances and withdrawals", () => {
  const op = new Operation();
  op.command("start");
  op.advance(285);
  const previous = new Map();
  let samples = 0;
  for (let i = 0; i < 1500; i++) {
    if (i % 200 === 0) op.command("stance", "F2", i % 400 === 0 ? "push" : "hold");
    op.advance(0.2);
    for (const g of op.forces.filter((g) => g.to === "F2" && g.members))
      for (let n = 0; n < g.seats; n++) {
        const a = locate(g, n, op.time + Math.max(0, op.fraction));
        if (!a) continue;
        const p = [a.x, 0, a.z],
          old = previous.get(a.id);
        wallContact(p, p.slice(), 0.18);
        assert.equal(a.x, p[0]);
        if (old?.i === i - 1) assert.ok(Math.hypot(old.x - a.x, old.z - a.z) < 0.96);
        previous.set(a.id, { i, x: a.x, z: a.z });
        samples++;
      }
  }
  assert.ok(samples > 20000);
});

test("at a crossing only one runner yields and then resumes without skipping ahead", () => {
  const members = [
    [
      [-14, 0],
      [6, 0],
    ],
    [
      [0, -14],
      [0, 6],
    ],
  ].map(([a, b], id) => ({
    id,
    start: 0,
    delay: 0,
    walk: 5,
    approach: 2,
    path: [
      { p: a, end: 0 },
      { p: b, end: 5 },
    ],
  }));
  const g = { members, dead: [], arrived: 0 };
  const team = members.map((m, i) => ({ m, g, i, a: locate(g, i, 3) }));
  makeRoom(team, 3);
  assert.equal(team.filter((t) => t.m.yielding).length, 1);
  const { i, a } = team.find((t) => t.m.yielding);
  assert.equal(locate(g, i, 3.5).pace, 0);
  assert.equal(locate(g, 1 - i, 3.5).pace, 1);
  advanceTeam(g, 4);
  const start = locate(g, i, 4),
    next = locate(g, i, 4.5);
  assert.equal(Math.hypot(start.x - a.x, start.z - a.z), 0);
  assert.equal(Math.hypot(next.x - a.x, next.z - a.z), 2);
});

test("a single platoon can flank while both still defend their departure point", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  const before = op.status("G5");
  op.split = true;
  assert.ok(op.command("direction", "G5", "rightFlank"));
  op.advance(1);
  const after = op.status("G5");
  assert.ok(after.departing > 0 && after.line > 0 && after.present >= before.present - 1);
  assert.equal(op.status("G4").inbound, after.departing);
  assert.equal(op.status("G4").present, 0);
  assert.equal(after.owner, "blue");
  assert.equal(op.split, false);
});
test("drone reports age on the map and expire outside radio contact", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  const cam = new Drone({});
  cam.resize(1200, 800);
  cam.fly(sectors.E7.at);
  cam.step(2, 0);
  observe(cam, op);
  assert.ok(intel(cam, "E7").current);
  cam.home(true);
  observe(cam, op);
  const last = intel(cam, "E7");
  assert.ok(last.seen && !last.current && last.count > 0);
  op.advance(51);
  observe(cam, op);
  assert.equal(intel(cam, "E7").seen, false);
});
test("a direct hit replaces a building with rubble, changes elevation and screens sight until smoke clears", () => {
  const op = new Operation();
  op.command("start");
  const field = groundFor(op.impacts);
  const [x, z, , , building] = worldGeometry().lots[0];
  const h = field.height(x, z);
  artillery(op, cellAt([x, z]), { x, z });
  assert.ok(field.damage.broken.has(building));
  assert.ok(field.height(x, z) < h - 1);
  assert.equal(new Ground().height(x, z), h);
  const a = [x - 21, h + 1, z],
    b = [x + 21, h + 1, z];
  op.advance(3);
  assert.ok(smokeBetween(a, b, field));
  op.advance(23);
  assert.ok(!smokeBetween(a, b, field));
  assert.ok(field.height(x, z) < h - 1);
});
test("a wreck blocks the road after the convoy leaves", () => {
  const op = new Operation();
  op.command("start");
  op.advance(100);
  const g = op.blue[0],
    { x, z } = convoyPoint(g);
  artillery(op, cellAt([x, z]), { x, z });
  assert.ok(g.lostCars.includes(0));
  assert.ok(g.driveDamage[0].engine);
  op.advance(12);
  assert.ok(op.wrecks.length && groundFor(op.impacts).blocked(x, z));
});
test("three rear orders cannot win the battle", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  for (const key of ["I1", "I5", "I9"]) {
    assert.ok(op.command("objective", key, "hold"));
    op.advance(2);
  }
  op.advance(900 - op.time);
  assert.equal(op.phase, "lost");
  assert.ok(op.advanced < 3);
});
test("F2 movement, fire and impacts stay aligned during the initial assault", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  op.command("objective", "F2", "push");
  const field = groundFor(op.impacts);
  let prev = new Map(),
    shots = 0,
    lethal = 0;
  for (let t = 345; t < 445; t++) {
    const troops = op.forces.filter((g) => g.to === "F2" && g.members && g.strength);
    op.advance(0.99999);
    for (let j = 0; j < 10; j++) {
      const actors = new Map();
      for (const g of troops)
        for (let i = 0; i < g.seats; i++) {
          const a = locate(g, i, t + j / 10);
          if (!a || a.ramp > 0) continue;
          const old = prev.get(a.id);
          if (old) assert.ok(Math.cos(a.dir - old.dir) > 0.5);
          for (const b of actors.values())
            if (Math.abs(a.x - b.x) < 0.4) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.4);
          actors.set(a.id, a);
        }
      prev = actors;
    }
    for (const e of op.fire.filter((e) => !e.vehicle && e.key === "F2" && Math.floor(e.at) === t)) {
      if (e.lethal) {
        assert.equal(obstruction(e.from, e.to, field), null);
        assert.ok(e.at + e.flight <= t + 1);
        lethal++;
      }
      if (e.n !== 0) continue;
      const g = troops.find((g) => g.members.some((m) => m.id === e.id));
      // A shooter may be killed later in the same simulated second.
      const seat = g.members.findIndex((m) => m.id === e.id);
      if (g.dead.includes(seat)) assert.ok(op.falls.some((f) => f.actor.id === e.id && f.at > e.at));
      const a = locate({ ...g, dead: g.dead.filter((i) => i !== seat) }, seat, e.at);
      const tip = muzzle(a, field, e.at);
      assert.ok(Math.hypot(...tip.map((v, k) => v - e.from[k])) < 0.5);
      shots++;
    }
    op.advance(0.00001);
  }
  assert.ok(shots > 20 && lethal > 0);
});

test("the lens can identify a visible trench even when the centre is out of frame", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  op.command("objective", "F2", "push");
  op.advance(319);
  const d = new Drone({});
  d.resize(1510, 900);
  d.fly([2600, 799], 14);
  d.step(2, 0);
  d.basePitch = 0.42;
  assert.ok(d.screen(...sectors.F2.at)[0] > d.width);
  observe(d, op);
  assert.ok(intel(d, "F2").current);
});
test("engine damage slows the column and changes the arrival estimate", () => {
  const op = new Operation();
  op.command("start");
  op.advance(100);
  const g = op.blue[0],
    { x, z, yaw } = convoyPoint(g),
    before = g.position;
  const p = { x: x + 6 * Math.sin(yaw), z: z + 6 * Math.cos(yaw) };
  const eta = op.status(g.to).eta;
  artillery(op, cellAt([p.x, p.z]), p);
  assert.ok(g.driveDamage[0].engine && !g.lostCars.includes(0));
  assert.ok(op.status(g.to).eta > eta);
  op.advance(3);
  assert.ok(g.position - before > 0 && g.position - before < 3 * speed);
});

test("resolution responds to sustained slow frames and never upscales a small viewport", () => {
  const mode = resolution();
  assert.equal(mode.scale(900, 600), 1);
  const first = mode.scale(3274, 1992);
  assert.ok(first > 0 && first < 1);
  mode.sample(132);
  for (let i = 0; i < 23; i++) mode.sample(16.7);
  assert.equal(mode.scale(3274, 1992), first);
  for (let i = 0; i < 24; i++) mode.sample(38);
  const lower = mode.scale(3274, 1992);
  assert.ok(lower < first);
  for (let i = 0; i < 1200; i++) mode.sample(16.67);
  assert.ok(mode.scale(3274, 1992) > lower);
  assert.equal(mode.scale(720, 420), 1);
});
test("terrain uploads only dirty tiles, including at the map edge, and restores them on reset", () => {
  const mesh = relief(),
    world = { x: 3000, z: 2000, radius: Infinity },
    area = { x: 2600, z: 760, radius: 160 };
  const size = mesh.select(world).length;
  assert.ok(mesh.select(area).length < size * 0.3);
  assert.equal(mesh.select(area), null);
  const field = new Ground(),
    writes = [];
  const write = (offset, array) => {
    assert.ok(offset + array.length <= mesh.capacity);
    assert.equal(array.length, 21 * 21 * 6);
    writes.push({ offset, array });
  };
  for (const [x, z] of [
    [2600, 760],
    [2601, 760],
    [0, 0],
    [6020, 4020],
    [3000, 2240],
  ]) {
    field.impacts.push({ points: [{ x, z }], time: 1 });
    field.refresh();
    writes.length = 0;
    mesh.update(field.impacts, field.height, write);
    assert.ok(writes.length > 0 && writes.length <= 4);
    let found = false;
    for (const { array } of writes)
      for (let i = 0; i < array.length; i += 6) {
        if (array[i] !== x || array[i + 2] !== z) continue;
        assert.ok(Math.abs(array[i + 1] - field.height(x, z)) < 0.0001);
        found = true;
      }
    assert.ok(found);
  }
  mesh.update(field.impacts, field.height, () => assert.fail("no edits for an unchanged frame"));
  assert.ok(mesh.select(world).length > size);
  writes.length = 0;
  mesh.update([], height, write);
  assert.equal(mesh.select(world).length, size);
  assert.ok(writes.length > 0);
  for (const { array, offset } of writes)
    assert.deepEqual(array, mesh.vertices.subarray(offset, offset + array.length));
});
test("camera projection cache tracks position, rotation, lens and shell craters", () => {
  const drone = new Drone({});
  drone.resize(1240, 760);
  drone.fly([2600, 760], 56);
  drone.step(2, 0);
  const frame = drone.view;
  assert.equal(drone.view, frame);
  drone.yaw += 0.25;
  assert.notEqual(drone.view, frame);
  const afterTurn = drone.view;
  drone.x += 1;
  assert.notEqual(afterTurn, drone.view);
  const beforeZoom = drone.view;
  drone.span = 26;
  assert.notDeepEqual(drone.view.half, beforeZoom.half);
  const field = new Ground([{ time: 2, points: [{ x: drone.x, z: drone.z }] }]);
  drone.floor = field.height;
  assert.ok(drone.view.center[1] < height(drone.x, drone.z) - 1);
});

test("advance goes around live G5 fire even if the sector is friendly", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  assert.equal(op.orders.G5.owner, "blue");
  assert.ok(op.command("direction", "G5", "advance"));
  let closest = Infinity;
  op.advance(220, () => {
    const groups = columns(op);
    for (const a of groups.filter((c) => [2, 3].includes(c.g.id) && c.g.side === "blue"))
      for (const b of groups.filter((c) => c.g.to === "G5" && c.g.side === "red"))
        for (const v of a.cars) for (const e of b.cars) closest = Math.min(closest, Math.hypot(v.x - e.x, v.z - e.z));
  });
  assert.ok(closest > 160);
  assert.ok(op.blue.slice(2, 4).every((g) => g.to === "F5" && g.arrived));
  assert.equal(op.pendingOrder("F5"), undefined);
});
test("cancelling while boarding or en route preserves the platoons and the hull transforms", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  assert.ok(op.command("direction", "G5", "advance"));
  op.advance(1.25);
  const g = op.blue[2],
    m = g.members.findIndex((_, i) => locate(g, i, 346.25));
  const before = locate(g, m, 346.25);
  assert.ok(op.command("cancel", "G5"));
  assert.equal(op.status("F5").inbound, 0);
  assert.equal(g.back, false);
  const after = locate(g, m, 346.25);
  assert.ok(Math.hypot(before.x - after.x, before.z - after.z) < 0.001);
  assert.equal(op.command("cancel", "G5"), false);
  assert.ok(op.command("direction", "G5", "advance"));
  op.advance(82);
  const p = convoyPoint(g, op.fraction);
  assert.ok(op.command("cancel", "F5"));
  assert.equal(op.selected, "G5");
  assert.equal(g.to, "G5");
  assert.deepEqual(convoyPoint(g, op.fraction), p);
  op.advance(130);
  assert.ok(g.arrived);
  assert.equal(g.to, "G5");
});
test("U-turns follow an arc with forward travel and separated hulls", () => {
  const op = new Operation();
  op.command("start");
  op.advance(110);
  const g = op.blue[2],
    yaw = convoyPoint(g).yaw;
  op.command("withdraw", "G5");
  op.advance(5, () => {
    for (const path of g.drive.frames)
      for (let i = 1; i < path.length; i++) {
        const p = path[i - 1],
          q = path[i],
          a = (q.yaw + p.yaw) / 2;
        const run = Math.hypot(q.x - p.x, q.z - p.z);
        assert.ok(Math.abs(q.yaw - p.yaw) <= run / 6 + 0.001);
        assert.ok((q.x - p.x) * Math.cos(a) - (q.z - p.z) * Math.sin(a) > run * 0.93);
      }
    const a = convoyPoint(g),
      b = convoyPoint(g, 0, 1);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 12);
  });
  assert.ok(Math.cos(convoyPoint(g).yaw - yaw) < -0.85);
});
test("both sides engage from turrets, launchers damage armour and medium detail retains the vehicles", () => {
  const op = new Operation();
  op.command("start");
  op.advance(260);
  const shots = new Set();
  op.advance(100, () => {
    for (const e of op.fire) if (e.vehicle && e.at <= op.time) shots.add(e);
  });
  for (const side of ["blue", "red"]) assert.ok([...shots].some((e) => e.side === side && !e.rocket && e.hit));
  assert.ok([...shots].some((e) => e.rocket && e.hit));
  assert.ok(op.forces.some((g) => Object.values(g.driveDamage ?? {}).some((d) => d.disabled && d.engine)));
  const cam = new Drone({});
  cam.fly([3330, 1990], 165);
  cam.step(2, 0);
  const { mesh } = forces(op, cam, columns(op));
  assert.ok(mesh.plate.length && mesh.round.length > 16 * 8);
  assert.equal(mesh.nut, undefined);
});
test("barrage, air support and reconnaissance can be called and aborted independently", () => {
  const op = new Operation();
  op.command("start");
  const mark = { x: 2120, z: 1650, rounds: 6 };
  assert.ok(op.command("artillery", "F5", mark));
  assert.ok(op.command("air", "F5", mark));
  assert.ok(op.command("scout", "F5", mark));
  assert.ok(!op.command("air", "F5", mark));
  assert.ok(op.command("abort", "F5", "shell"));
  assert.equal(op.ammo, 24);
  assert.ok(!op.command("abort", "F5", "shell"));
  assert.ok(op.command("abort", "F5", "air"));
  assert.ok(!op.command("air", "F5", { x: 10, z: 30 }));
  assert.ok(op.command("air", "F5", mark));
  assert.ok(op.command("artillery", "F5", mark));
  op.advance(fireDelay + 1);
  assert.equal(op.impacts.filter((e) => e.source === "air").length, 4);
  assert.equal(op.impacts.filter((e) => e.source === "shell").length, 2);
  assert.ok(op.command("abort", "F5", "shell"));
  assert.equal(op.readyAt, 36);
  assert.equal(op.ammo, 22);
  assert.ok(op.scout);
  assert.ok(op.command("abort", "F5", "scout"));
  op.advance(30);
  assert.equal(op.impacts.length, 6);
  assert.ok(!op.command("scout", "F5", mark));
});
test("recon reports a distant column on the tactical map and enemy strikes are announced first", () => {
  const op = new Operation(),
    cam = new Drone({});
  op.command("start");
  op.advance(80);
  const g = op.red[0],
    p = convoyPoint(g);
  observe(cam, op);
  assert.ok(!cam.live.has(g.id));
  assert.ok(op.command("scout", "G5", p));
  op.advance(7);
  observe(cam, op);
  assert.ok(cam.live.has(g.id));
  op.advance(283);
  assert.equal(op.scout, null);
  assert.ok(op.incoming?.red);
  const job = op.incoming;
  op.advance(job.at - op.time - 1);
  assert.equal(op.impacts.length, 0);
  op.advance(1);
  assert.equal(op.impacts.at(-1).source, "enemy");
  assert.deepEqual(op.impacts.at(-1).points[0], job.points[0]);
});

test("head-on columns exchange fire, brake together and deploy without crossing on unclaimed ground", () => {
  const op = new Operation(),
    b = op.blue[0],
    r = op.red[0];
  op.blue = [b];
  op.red = [r];
  for (const g of [b, r]) {
    g.to = g === b ? "G5" : "K5";
    g.route = new Road(
      g === b
        ? [
            [5150, 2045],
            [4100, 2045],
          ]
        : [
            [4740, 2045],
            [5620, 2045],
          ],
    );
    g.slot = g.wait = 0;
    g.position = 106;
  }
  op.command("start");
  op.advance(2);
  assert.ok(!b.members && !r.members);
  const shots = op.fire.filter((e) => e.vehicle && e.at <= op.time);
  assert.deepEqual(new Set(shots.map((e) => e.side)), new Set(["blue", "red"]));
  op.advance(2);
  assert.equal(b.arrived, r.arrived);
  assert.ok(b.members && r.members);
  assert.equal(b.to, r.to);
  const a = convoyPoint(b),
    e = convoyPoint(r);
  assert.ok(a.x - e.x > 95);
  op.advance(3);
  assert.deepEqual(convoyPoint(b), a);
  assert.deepEqual(convoyPoint(r), e);
});

test("F2 assault commits the platoon, reaches the far trench and obeys hold", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  assert.ok(op.command("objective", "F2", "push"));
  op.advance(25);
  const g = op.blue.find((g) => g.to === "F2" && g.members);
  const active = () => g.members.filter((m, i) => !g.dead.includes(i));
  assert.ok(active().filter((m) => m.post >= rally).length > g.seats / 2);
  op.advance(25);
  const men = g.members.map((_, i) => locate(g, i, op.time)).filter(Boolean);
  assert.ok(men.some((a) => a.x < sectors.F2.at[0] && nearTrench(a.x, a.z)));
  assert.ok(op.command("objective", "F2", "hold"));
  op.advance(1);
  assert.ok(!g.back && active().length > 0);
  assert.ok(active().every((m) => m.post === m.home));
});

test("the 05:45 opening can win both objectives with the available reserves", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  assert.ok(op.command("add", "G5", "support"));
  for (const key of ["G4", "G3", "H9"]) assert.ok(op.command("objective", key, "push"));
  op.advance(duration - op.time);
  assert.equal(op.phase, "won");
  assert.ok(op.owned >= goal && op.advanced >= 3);
});

test("support opens a real opportunity in F2 and the enemy uses its field reserves", () => {
  const opening = () => {
    const op = new Operation();
    op.command("start");
    op.advance(345);
    return op;
  };
  const attack = (op) => op.command("objective", "F2", "push");
  const unsupported = opening();
  assert.ok(attack(unsupported));
  unsupported.advance(100);
  assert.ok(unsupported.orders.F2.lastWithdrawal);
  assert.equal(unsupported.status("F2").owner, "red");

  const op = opening();
  assert.ok(op.command("artillery", "F2", { x: 2589, z: 783, rounds: 6 }));
  assert.ok(attack(op));
  assert.deepEqual(report(op, "F2"), { stage: "waiting", n: 27 });
  const platoon = op.blue.find((g) => g.to === "F2");
  op.advance(26);
  assert.ok(platoon.members.every((m) => m.post < rally));
  const held = op.status("F2").activity;
  assert.ok(held.suppressed >= 5);
  assert.ok(op.impacts.some((e) => e.source === "shell" && !e.hits));
  op.advance(1);
  assert.ok(platoon.members.some((m) => m.post >= rally));
  assert.equal(report(op, "F2").stage, "rush");
  let grenade, relief;
  op.advance(73, () => {
    grenade ??= op.grenades.find((b) => b.key === "F2" && b.side === "blue");
    relief ??= op.red.find((g) => g.transfer?.key === "F2");
  });
  assert.ok(grenade);
  assert.deepEqual(arc(grenade, 0), grenade.from);
  assert.ok(arc(grenade, 0.5)[1] > grenade.from[1] + 1);
  assert.ok(groundFor(op.impacts).height(grenade.to[0], grenade.to[2]) < grenade.to[1]);
  assert.ok(relief && relief.boarding > 0 && relief.to !== "F2");
  assert.equal(op.status("F2").owner, "blue");
  assert.ok(op.status("F2").front > 12);
  assert.equal(op.status("F2").enemy, 0);
});
test("abort, distant fire and orders to hold do not leave a queued rush", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  const target = { x: 2599, z: 762, rounds: 3 };
  op.command("artillery", "F2", target);
  op.command("air", "F2", target);
  op.command("objective", "F2", "push");
  assert.equal(liftAt(op, "F2"), 369);
  op.command("abort", "F2", "shell");
  assert.equal(liftAt(op, "F2"), 364);
  op.command("abort", "F2", "air");
  assert.equal(liftAt(op, "F2"), 0);
  op.command("artillery", "F2", { x: 2940, z: 560, rounds: 6 });
  assert.equal(liftAt(op, "F2"), 0);
  op.command("objective", "F2", "hold");
  op.advance(32);
  assert.ok(op.blue.find((g) => g.to === "F2").members.every((m) => m.post === m.home));
});

test("ramp reveal is interruptible and close focus respects the current order", () => {
  const op = new Operation();
  op.command("start");
  op.advance(345);
  const cam = new Drone({});
  cam.openOn(
    op.blue.find((g) => g.to === "F2"),
    sectors.F2.at,
  );
  cam.reveal(2);
  assert.ok(cam.span < 20);
  cam.home(true);
  cam.reveal(6);
  assert.equal(cam.span, cam.wide);
  op.command("artillery", "F2", { x: 2599, z: 762, rounds: 3 });
  focus(op, cam, "F2", true);
  cam.step(2, 0);
  assert.deepEqual([cam.x, cam.z], [2599, 762]);
  assert.equal(cam.span, 48);
});

test("burning wrecks retain their detached assemblies and cool on the simulation clock", () => {
  const op = new Operation();
  op.command("start");
  op.advance(84);
  const p = convoyPoint(op.red[0]);
  const cam = new Drone({});
  cam.fly([p.x, p.z], 26);
  cam.step(2, 0);
  artillery(op, "F2", { x: p.x, z: p.z });
  const shot = () => forces(op, cam, columns(op));
  op.advance(12);
  const a = shot();
  assert.ok(a.fires.some((f) => f.wreck));
  assert.ok(a.sprites.length && a.lights[3] > 0);
  assert.deepEqual(shot().sprites, a.sprites);
  assert.ok(a.mesh.round.every(Number.isFinite));
  op.advance(70);
  assert.ok(!shot().fires.some((f) => f.wreck && f.at === 84));
});

test("a relief column needs a current sighting near the objective before it can draw the camera", () => {
  const op = new Operation();
  const drone = new Drone({});
  const [x, z] = sectors.F2.at;
  const r = { key: "F2", x: x - 196, z, landed: false };
  drone.reports = new Map([[0, r]]);
  drone.live = new Set();
  assert.equal(spottedColumn(op, drone, "F2"), undefined);
  drone.live.add(0);
  assert.equal(spottedColumn(op, drone, "G5"), undefined);
  assert.equal(spottedColumn(op, drone, "F2"), r);
  focus(op, drone, "F2", true);
  drone.step(2, 0);
  assert.deepEqual([drone.x, drone.z], [r.x, r.z]);
  r.x -= 250;
  assert.equal(spottedColumn(op, drone, "F2"), undefined);
  r.x = x;
  r.landed = true;
  assert.equal(spottedColumn(op, drone, "F2"), undefined);
});

function stormAt(t) {
  const op = new Operation({ storm: true });
  op.command("start");
  op.advance(t);
  return op;
}

test("rocket ripples and the return pass share their actual release time with the assault", () => {
  const op = stormAt(345);
  const mark = { x: 2589, z: 783 };
  assert.ok(op.command("rockets", "F2", mark));
  assert.ok(op.command("heli", "F2", mark));
  assert.ok(op.command("objective", "F2", "push"));
  assert.equal(liftAt(op, "F2"), 365);
  const rockets = op.rockets.points.slice();
  assert.equal(rockets.length, 12);
  op.advance(13);
  assert.equal(op.impacts.filter((e) => e.source === "rockets").length, 3);
  assert.ok(op.command("abort", "F2", "heli"));
  assert.equal(liftAt(op, "F2"), 361);
  assert.ok(!op.command("heli", "F2", mark));
  op.advance(3);
  assert.equal(op.rockets, null);
  assert.deepEqual(
    op.impacts.filter((e) => e.source === "rockets").map((e) => e.points[0]),
    rockets,
  );
  assert.ok(op.blue.find((g) => g.to === "F2").members.some((m) => m.post >= rally));
  assert.ok(op.storm.exits.some((j) => j.kind === "heli" && j.exit === 358));
});

test("FPV follows a moving vehicle, destroys the hull and triggers one secondary explosion", () => {
  const op = stormAt(84);
  const enemy = op.red[0],
    p = convoyPoint(enemy);
  assert.ok(op.command("fpv", "G5", p));
  op.advance(5);
  assert.ok(Math.hypot(op.fpv.x - p.x, op.fpv.z - p.z) > 28);
  assert.equal(op.fpv.lock.group, enemy.id);
  op.advance(3);
  assert.equal(op.fpv, null);
  assert.ok(enemy.lostCars.includes(0));
  assert.equal(op.wrecks.length, 1);
  op.advance(6);
  assert.equal(op.blasts.filter((b) => b.source === "secondary").length, 1);
  assert.equal(op.wrecks.length, 1);
});

test("an early FPV cancels the battery and a late FPV cannot recall rockets already airborne", () => {
  for (const [launch, count] of [
    [417, 0],
    [430, 6],
  ]) {
    const op = stormAt(launch);
    const { site, at, points } = op.incoming;
    assert.equal(at, 439);
    assert.ok(site?.reported);
    assert.equal(points.length, 12);
    assert.ok(op.command("fpv", site.key, site));
    op.advance(8);
    assert.equal(site.destroyed, launch + 8);
    assert.equal(op.incoming?.points.length ?? 0, count);
    assert.ok(op.events.some((e) => e.type === "launcher" && e.n === 12 - count));
    op.advance(446 - op.time);
    assert.equal(op.impacts.filter((e) => e.weapon === "rockets" && e.red).length, count);
    assert.equal(op.incoming, null);
  }
});

test("gunship, mortar and smoke remain finite in both camera passes and while paused", () => {
  const op = stormAt(352);
  assert.ok(op.storm.strikes.some((j) => j.kind === "mortar" && j.crew));
  const cam = new Drone({});
  cam.fly([2514, 766], 133);
  cam.step(2, 0);
  for (const t of [359.6, 362.9, 367.6]) {
    op.advance(t - op.time - op.fraction);
    const frame = forces(op, cam, columns(op));
    assert.ok(frame.aircraft.some((p) => p.heli));
    assert.ok(frame.sprites.length > 0 && frame.sprites.every(Number.isFinite));
    assert.ok(Object.values(frame.mesh).every((a) => a.every(Number.isFinite)));
    assert.deepEqual(forces(op, cam, columns(op)).sprites, frame.sprites);
  }
});

test("late barrages grow the ground buffer without dropping the earlier tiles or breaking reset", () => {
  const mesh = relief(),
    world = { x: 3000, z: 2000, radius: Infinity };
  const base = mesh.select(world).length;
  let capacity = mesh.capacity,
    first,
    restored = false;
  const impacts = Array.from({ length: 115 }, (_, i) => ({
    time: i,
    points: [{ x: 60 + (i % 40) * 120, z: 3400 + Math.floor(i / 40) * 100 }],
  }));
  const write = (offset, array) => {
    if (first == null) first = offset;
    else if (first === offset) restored = true;
    assert.ok(offset + array.length <= capacity);
  };
  mesh.update(impacts.slice(0, 1), height, write);
  mesh.update(impacts, height, write, (next, original) => {
    assert.ok(next > capacity && original === mesh.vertices);
    capacity = next;
  });
  assert.equal(capacity, mesh.capacity);
  assert.ok(restored && mesh.select(world).length > base);
  mesh.update([], height, write);
  assert.equal(mesh.select(world).length, base);
});

function northernAssault() {
  const op = stormAt(345);
  assert.ok(op.command("rockets", "F2", { x: 2589, z: 783 }));
  assert.ok(op.command("objective", "F2", "push"));
  for (const k of ["G4", "H2", "I7"]) assert.ok(op.command("objective", k, "hold"));
  for (const k of ["G5", "F2"]) assert.ok(op.command("add", k, "support"));
  return op;
}

test("unopposed relief reaches G5 and can reverse a successful northern assault", () => {
  const op = northernAssault();
  op.advance(755 - op.time);
  assert.equal(op.orders.F2.owner, "blue");
  assert.equal(op.orders.G5.owner, "blue");
  const relief = op.red.filter((g) => g.to === "G5" && !g.back && !g.members && g.strength);
  assert.ok(relief.length >= 2);
  op.advance(duration - op.time);
  assert.ok(relief.every((g) => g.arrived >= 755 && g.arrived < 800));
  assert.equal(op.orders.G5.owner, "red");
  assert.equal(op.phase, "lost");
});

test("Storm keeps pressure on an idle player and the northern rocket assault can win", () => {
  const idle = stormAt(duration);
  assert.equal(idle.phase, "lost");
  assert.ok(idle.wrecks.length >= 2);
  assert.ok(idle.impacts.some((e) => e.red && e.weapon === "rockets"));
  assert.ok(idle.impacts.some((e) => e.red && e.weapon === "heli"));
  const op = northernAssault();
  // The relief column no longer stalls behind its unloading point.
  // Stop the two late approaches to the junction while holding F2.
  op.advance(755 - op.time);
  assert.equal(op.orders.F2.owner, "blue");
  assert.ok(op.status("G5").incoming >= 24);
  assert.ok(op.command("rockets", "G5", { x: 3048, z: 2026 }));
  assert.ok(op.command("artillery", "G5", { x: 3030, z: 2168, rounds: 6 }));
  op.advance(duration - op.time);
  assert.equal(op.phase, "won");
  assert.equal(op.orders.G5.owner, "blue");
  assert.equal(op.orders.F2.owner, "blue");
});

test("the escort crosses the former cut-off and leaves the battlefield before cleanup", () => {
  const op = stormAt(368);
  const escort = (t) => flights(op, t).find((p) => p.heli && !p.red && p.job.at === 360);
  const before = escort(368.99);
  op.advance(1);
  const after = escort(369);
  assert.ok(after && Math.hypot(before.x - after.x, before.z - after.z) < 0.3);
  assert.ok(after.job.exit === 369);
  op.advance(12);
  assert.ok(escort(381).x > after.x + 260);
  assert.ok(escort(381).h > after.h);
  op.advance(50);
  assert.ok(escort(431).x > 5000);
  op.advance(52);
  assert.equal(escort(483), undefined);
});

test("aborting on approach keeps the helicopter visible but cancels the strike", () => {
  const op = stormAt(345);
  assert.ok(op.command("heli", "F2", { x: 2589, z: 783 }));
  op.advance(6.25);
  const pose = () => flights(op, op.time + op.fraction).find((p) => p.heli && p.job.at === 356);
  const from = pose();
  assert.ok(op.command("abort", "F2", "heli"));
  const to = pose();
  for (const field of ["x", "z", "h", "yaw", "bank"]) assert.equal(to[field], from[field]);
  op.advance(2);
  assert.ok(pose().x < from.x - 20);
  op.advance(9);
  assert.ok(!op.impacts.some((e) => e.weapon === "heli" && e.time >= 356 && e.time < 360));
});

test("Storm trench entry draws short-range bursts from both sides and clears the firing steps", () => {
  const op = stormAt(345);
  assert.ok(op.command("rockets", "F2", { x: 2589, z: 783 }));
  assert.ok(op.command("objective", "F2", "push"));
  const bursts = new Set();
  let incoming = false,
    outgoing = false,
    halt = false,
    hit = false;
  op.advance(73, () => {
    const now = op.time;
    for (const g of op.blue.filter((g) => g.to === "F2" && g.members)) {
      for (const [i, m] of g.members.entries()) {
        if (!m.yielding || !m.aim?.close || m.aim.at !== now) continue;
        const a = locate(g, i, now),
          b = locate(g, i, now + 0.8);
        if (a && b && Math.hypot(b.x - a.x, b.z - a.z) < 0.05) halt = true;
      }
    }
    for (const e of op.fire)
      if (e.close && e.key === "F2") {
        assert.notEqual(e.id >= 512, e.target >= 512);
        bursts.add(e);
        if (e.id >= 512) incoming = true;
        else outgoing = true;
        hit ||= e.lethal;
      }
  });
  assert.ok(halt && incoming && outgoing && hit);
  assert.ok(bursts.size >= 10);
  assert.equal(op.status("F2").owner, "blue");
  for (let i = 0; i < 4; i++) {
    const a = trenchSlot(-1, 0, i),
      b = trenchSlot(-1, 0, i, true);
    assert.ok(distance(a, b) > 0.8);
  }
});

test("late rocket exhaust drifts after impact, cools and expires with no new shells", () => {
  const op = stormAt(345);
  const x = 2589,
    z = 783;
  const cam = new Drone({});
  cam.fly([x, z], 130);
  cam.step(2, 0);
  assert.ok(op.command("rockets", "F2", { x, z }));
  op.advance(16.2);
  assert.equal(op.rockets, null);
  assert.ok(op.storm.exits.some((j) => j.kind === "rockets"));
  const frame = () => forces(op, cam, columns(op)).sprites;
  const sprites = frame();
  assert.ok(sprites.every(Number.isFinite));
  assert.deepEqual(frame(), sprites);
  let plume = false,
    ejecta = false;
  for (let i = 0; i < sprites.length; i += 11) {
    if (sprites[i + 9] === 6) ejecta = true;
    if (sprites[i + 4] === 2 && Math.abs(sprites[i + 6] - 0.91) < 0.0001) plume = true;
  }
  assert.ok(plume && ejecta);
  op.advance(3);
  assert.ok(!op.storm.exits.some((j) => j.kind === "rockets"));
  assert.equal(op.impacts.filter((e) => e.source === "rockets").length, 12);
});

function attackFromG2() {
  const op = stormAt(274);
  assert.ok(op.command("direction", "F2", "fallback"));
  op.advance(1);
  assert.ok(op.command("direction", "G2", "advance"));
  assert.equal(op.selected, "F2");
  op.advance(70);
  assert.equal(op.blue[0].arrived, 345);
  assert.ok(op.command("rockets", "F2", { x: 2584, z: 783 }));
  return op;
}

test("the F2 breach team separates, then one bounds while the partner fires", () => {
  const op = attackFromG2();
  op.advance(58);
  const squad = op.blue[0],
    field = groundFor(op.impacts);
  const left = (t) => locate(squad, 5, t),
    right = (t) => locate(squad, 6, t);
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const start = op.time;
  assert.ok(gap(left(start), right(start)) < 1);
  assert.ok(gap(left(start + 1), right(start + 1)) > 1.2);
  assert.ok(left(start + 0.4).kneel > 0.8);
  for (let i = 1; i <= 10; i++) {
    const a = left(start + i / 10),
      prev = left(start + (i - 1) / 10);
    assert.ok(!field.blocked(a.x, a.z));
    assert.ok(gap(a, prev) < 0.24);
  }
  op.advance(3);
  assert.ok(gap(left(op.time), right(op.time)) > 3);
  assert.ok(op.fire.some((e) => e.id === right(op.time).id && e.close && e.at >= op.time - 1));
});

test("a rocket ripple can be interrupted between two impacts without resetting the launcher", () => {
  const op = stormAt(345);
  op.command("rockets", "F2", { x: 2584, z: 783 });
  const rounds = () => op.impacts.filter((e) => e.source === "rockets");
  op.advance(12.6);
  assert.equal(rounds().length, 1);
  assert.ok(rounds()[0].time > 357 && rounds()[0].time < 357.6);
  assert.ok(op.command("abort", "F2", "rockets"));
  op.advance(4);
  assert.equal(rounds().length, 1);
  assert.ok(op.cooldown.rockets > op.time);
});

test("a pinned partner pulls the forward soldier out of the hit, leaving a track", () => {
  const op = stormAt(345);
  op.command("rockets", "F2", { x: 2584, z: 783 });
  op.command("objective", "F2", "push");
  op.advance(21);
  const squad = op.blue[0];
  const at = (i) => locate(squad, i, op.time + op.fraction);
  const before = at(4);
  op.advance(1.2);
  assert.ok(at(4).stumble > 0.8 && at(2).aid > 0.8);
  assert.ok(op.trails.some((q) => q[3] === 2));
  op.advance(1);
  const after = at(4);
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 1.5);
  assert.ok(!after.stumble);
});

test("fresh suppression interrupts both members of the F2 breach team", () => {
  const op = stormAt(345);
  op.command("rockets", "F2", { x: 2589, z: 783 });
  op.command("objective", "F2", "push");
  op.advance(44);
  const squad = op.blue[0];
  for (const i of [0, 1]) {
    const start = locate(squad, i, op.time);
    const end = locate(squad, i, op.time + 0.7);
    assert.ok(squad.members[i].halt);
    assert.ok(Math.hypot(start.x - end.x, start.z - end.z) < 0.1);
  }
});

test("an advance from G2 meets return fire and cannot capture a manned trench from the road", () => {
  const op = attackFromG2();
  const shots = new Set(),
    guards = new Set();
  let challenged = false;
  op.advance(72, () => {
    const occupants = (troops) =>
      troops
        .filter((g) => g.to === "F2" && !g.back && g.members && g.role === "line")
        .flatMap((g) => g.members.map((_, i) => locate(g, i, op.time)))
        .filter((a) => a?.ready && onTrenchFloor(a.x, a.z, -1));
    if (occupants(op.red).some((a) => a.settled) && occupants(op.blue).length < 2 && op.orders.F2.control >= 30) {
      assert.notEqual(op.orders.F2.owner, "blue");
      challenged = true;
    }
    for (const e of op.fire) {
      if (e.key !== "F2" || e.id < 512 || !e.close || e.at < 345) continue;
      if (Math.hypot(e.from[0] - e.to[0], e.from[2] - e.to[2]) >= 7) continue;
      if (!onTrenchFloor(e.from[0], e.from[2], -1)) continue;
      assert.ok(e.target < 512);
      guards.add(e.id);
      shots.add(e);
    }
  });
  assert.ok(challenged);
  assert.ok(guards.size >= 3);
  assert.ok(shots.size >= 10);
  assert.ok([...shots].some((e) => e.lethal));
  assert.equal(op.orders.F2.owner, "blue");
});

test("a rocket ripple centred on the parked F2 column damages the flanks and wrecks the middle hull", () => {
  const op = stormAt(345);
  const g = op.red.find((g) => g.to === "F2" && g.strength);
  const mark = convoyPoint(g, 0, 1);
  assert.ok(op.command("rockets", "F2", mark));
  const preview = op.rockets.points.slice();
  op.advance(17);
  const impacts = op.impacts.filter((e) => e.source === "rockets");
  assert.deepEqual(
    impacts.flatMap((e) => e.points),
    preview,
  );
  const damage = impacts.flatMap((e) => e.armour ?? []).filter((hit) => hit.side === "red" && hit.group === g.id);
  assert.deepEqual(new Set(damage.map((h) => h.car)), new Set([0, 1, 2]));
  assert.deepEqual(
    damage.filter((h) => h.result === "wreck").map((h) => h.car),
    [1],
  );
  assert.ok(g.lostCars.includes(1));
  assert.equal(g.strength, 24); // Already in the trench, clear of the parked column.
});

test("blast distance follows the oriented hull at impact, including between ticks", () => {
  const op = stormAt(100);
  const g = op.blue[0];
  const p = convoyPoint(g, 0.83);
  const x = p.x + 5 * Math.cos(p.yaw),
    z = p.z - 5 * Math.sin(p.yaw);
  const first = artillery(op, g.to, { x, z }, 1, "shell", op.time + 0.83);
  assert.ok(first.armour.some((t) => t.side === g.side && t.group === g.id && t.car === 0 && t.result === "wreck"));
  const wreck = op.wrecks.at(-1);
  assert.equal(wreck.x, p.x);
  assert.equal(wreck.z, p.z);
  assert.ok(g.dead.every((i) => i < 8) && g.dead.length === 8);
  const n = op.wrecks.length;
  artillery(op, g.to, { x, z }, 1, "shell", op.time + 0.9);
  assert.equal(op.wrecks.length, n);
});

test("glancing fragments cannot undo a broken engine and repeated hits silence the gun", () => {
  const op = stormAt(100);
  const g = op.blue[0],
    p = convoyPoint(g);
  const near = (d) => artillery(op, g.to, { x: p.x + d * Math.sin(p.yaw), z: p.z + d * Math.cos(p.yaw) });
  near(20);
  assert.equal(g.driveDamage[0], undefined);
  near(6);
  const part = g.driveDamage[0];
  assert.ok(part.engine && part.wheels && !part.disabled);
  near(12);
  assert.ok(part.engine && part.wheels && !part.disabled);
  near(12);
  assert.ok(part.disabled && !g.lostCars.includes(0));
  const burnAt = part.burnAt;
  near(6);
  assert.ok(g.lostCars.includes(0));
  assert.equal(part.burnAt, burnAt);
});

test("wheel travel and steering follow actual movement through congested bends", () => {
  const op = new Operation();
  op.command("start");
  let count = 0;
  op.advance(345, () => {
    for (const g of op.forces)
      if (g.to && g.drive && !g.members && !g.wait && g.strength) {
        for (const path of g.drive.frames) {
          if (!path) continue;
          for (let i = 1; i < path.length; i++) {
            const a = path[i - 1],
              b = path[i],
              yaw = (a.yaw + b.yaw) * 0.5;
            const dx = b.x - a.x,
              dz = b.z - a.z;
            assert.ok(Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) < 0.35);
            assert.ok(Math.abs(Math.abs((b.travel ?? 0) - (a.travel ?? 0)) - Math.hypot(dx, dz)) < 1e-8);
            count++;
          }
        }
      }
  });
  assert.ok(count > 1000);
  assert.ok(
    columns(op)
      .filter((c) => c.age >= 0)
      .every((c) => c.cars.every((p) => !p.speed)),
  );
});

test("exposed sentries duck before a grenade lands and survivors recover", () => {
  const op = stormAt(345);
  op.command("rockets", "F2", { x: 2584, z: 783 });
  op.command("objective", "F2", "push");
  const seen = new Map();
  op.advance(48, () => {
    for (const g of op.red.filter((g) => g.to === "F2" && g.members))
      for (const [i, m] of g.members.entries()) {
        if (m.braceAt > op.time && m.braceUntil > op.time + 0.65 && !g.dead.includes(i)) {
          const a = locate(g, i, op.time + 0.6);
          if (!a) continue;
          assert.ok(a.duck > 0.9 && a.kneel > 0.9);
          assert.ok(m.pinUntil >= m.braceUntil);
          assert.ok(!m.aim);
          seen.set(m.id, { g, i });
        }
      }
  });
  assert.ok(seen.size > 0);
  op.advance(2);
  const survivors = [...seen.values()].map(({ g, i }) => locate(g, i, op.time)).filter(Boolean);
  assert.ok(survivors.length > 0 && survivors.every((a) => a.duck === 0));
});

test("jets and scouts keep their position on abort and leave the battlefield before cleanup", () => {
  for (const kind of ["air", "scout"]) {
    const op = stormAt(50);
    assert.ok(op.command(kind, "G5", { x: 3200, z: 2000 }));
    op.advance(4.5);
    const now = op.time + op.fraction;
    const pick = (t) => flights(op, t).find((f) => !f.red && !f.heli && !!f.scout === (kind === "scout"));
    const before = pick(now);
    assert.ok(op.command("abort", "G5", kind));
    assert.deepEqual(pick(now), before);
    const next = pick(now + 0.05);
    // No jump on abort: at most one 0.05 s step of a ~190 m/s jet.
    assert.ok(Math.hypot(next.x - before.x, next.z - before.z) < 12);
    const job = op.storm.exits.find((j) => j.kind === kind);
    assert.ok(job);
    op.advance(26);
    assert.ok(op.storm.exits.includes(job));
    op.advance(80);
    assert.ok(!op.storm.exits.includes(job));
  }
});

test("a short interception does not put the unloading bay behind the convoy", () => {
  const route = new Road([
    [2800, 2020],
    [3000, 2020],
    [3180, 2020],
  ]);
  const g = { id: 2, side: "red", to: "G5", route, start: 200, slot: 2 };
  for (let i = 0; i < 3; i++) {
    let last = -Infinity;
    for (let position = g.start; position <= route.length; position += 2) {
      const { x } = roadPoint({ ...g, position }, 0, i);
      assert.ok(x >= last);
      last = x;
    }
  }
});

test("crossing columns clear parked hulls and both platoons reach F5", () => {
  assert.ok(hullOverlap({ x: 0, z: 0, yaw: 0 }, { x: 4, z: 0, yaw: Math.PI / 2 }) > 0);
  assert.ok(hullOverlap({ x: 0, z: 0, yaw: 0 }, { x: 0, z: 3.1, yaw: 0 }) < 0);
  const op = new Operation({ storm: true });
  op.command("start");
  function check() {
    const tanks = [];
    for (const g of op.forces) {
      if (!g.to || g.wait || !g.strength || !g.drive) continue;
      g.drive.frames.forEach((path, i) => {
        if (!g.lostCars.includes(i)) tanks.push(path);
      });
    }
    for (const [i, a] of tanks.entries())
      for (let j = i + 1; j < tanks.length; j++) {
        const b = tanks[j];
        if (a.length === 1 && b.length === 1) continue;
        for (let k = 1; k < Math.max(a.length, b.length); k++) {
          const p = a[k] ?? a[0],
            q = b[k] ?? b[0];
          if (Math.abs(p.x - q.x) > 8 || Math.abs(p.z - q.z) > 8) continue;
          assert.ok(hullOverlap(p, q) < 0.05, "hull overlap at " + op.time);
        }
      }
  }
  op.advance(345, check);
  assert.ok(op.command("direction", "G5", "advance"));
  op.advance(290, check);
  for (const g of op.blue.slice(2, 4)) {
    assert.equal(g.to, "F5");
    assert.ok(g.arrived);
  }
});

test("under fire, a runner finds real shelter and a teammate stops to fire without shooting through allies", () => {
  const op = stormAt(345),
    field = groundFor(op.impacts);
  op.command("rockets", "F2", { x: 2584, z: 783 });
  op.command("objective", "F2", "push");
  let shelter = false,
    cover = false,
    withheld = false;
  for (let t = 345; t < 420; t++) {
    // Inspect each round before the next tick replaces the resolved paths.
    op.advance(0.97);
    const squad = op.blue[0];
    for (const [i, m] of squad.members.entries()) {
      withheld ||= m.maskedAt >= t;
      if (m.motion?.cover && !squad.dead.includes(i)) {
        const start = locate(squad, i, t),
          end = locate(squad, i, t + 1);
        assert.ok(!shielded(start, m.threat.x, m.threat.z, field));
        assert.ok(shielded(end, m.threat.x, m.threat.z, field));
        assert.ok(!field.blocked(end.x, end.z));
        shelter = true;
      }
    }
    for (const e of op.fire) {
      if (e.key !== "F2" || e.vehicle || e.at < t) continue;
      const [x, y, z] = e.from,
        dx = e.to[0] - x,
        dz = e.to[2] - z,
        d = Math.hypot(dx, dz);
      if (e.id < squad.members.length) {
        const m = squad.members[e.id];
        if (m.aim?.covering && m.aim.at === t && m.yielding) {
          const a = locate(squad, e.id, t),
            b = locate(squad, e.id, e.at);
          if (
            a &&
            b &&
            Math.hypot(a.x - b.x, a.z - b.z) < 0.05 &&
            squad.members.some((p) => p.home === m.home && p !== m && p.halt && p.threat?.id === e.target)
          )
            cover = true;
        }
      }
      const troops = e.id >= 512 ? op.red : op.blue;
      for (const g of troops.filter((g) => g.to === "F2" && g.members && (!g.back || g.boarding)))
        for (const [i, m] of g.members.entries()) {
          const a = locate(g, i, e.at);
          if (!a || m.id === e.id) continue;
          const along = ((a.x - x) * dx + (a.z - z) * dz) / d;
          if (along < 0 || along >= Math.min(d, 10) || Math.abs((a.x - x) * dz - (a.z - z) * dx) > 0.32 * d) continue;
          const height = y + ((e.to[1] - y) * along) / d - field.height(a.x, a.z) - 0.712 * a.ramp;
          assert.ok(height < 0 || height >= 1.62 - 0.39 * a.kneel);
        }
    }
    op.advance(0.03);
  }
  assert.ok(shelter && cover && withheld);
});

test("combined arms: field orders, jamming and smoke affect the battlefield", () => {
  const op = new Operation({ combined: true });
  assert.equal(op.command("dig", "G5"), false);
  op.command("start");
  op.advance(345);
  const field = groundFor(op.impacts);
  assert.ok(op.command("screen", "F2"));
  assert.ok(!op.command("screen", "G5"));
  assert.ok(canOrder(op, "dig", "G5"));
  assert.ok(op.command("dig", "G5"));
  assert.ok(op.command("jam", "G5"));
  op.incoming = { red: true, kind: "air", key: "G5", x: 3220, z: 2010, at: 349, points: [] };
  op.advance(4);
  assert.equal(op.incoming, null);
  assert.equal(op.combined.stats.intercepts, 1);
  assert.ok(op.storm.exits.some((e) => e.screened));
  const [x, z] = sectors.F2.at;
  const y = field.height(x, z) + 1;
  assert.ok(smokeBetween([x - 33, y, z], [x, y, z], field));
  op.advance(8);
  assert.equal(op.combined.mines.length, 5);
  const wall = op.combined.works[0];
  assert.ok(field.blocked(wall.x, wall.z));
  artillery(op, "G5", wall);
  op.advance(1);
  assert.ok(wall.broken);
  op.advance(22);
  assert.equal(op.combined.smoke.length, 0);
});
test("combined arms: the G5 farmhouse has doorways and a strike closes the crossing", () => {
  const op = new Operation({ combined: true }),
    field = groundFor(op.impacts);
  const [x, z] = farmPoint(0, 0);
  assert.equal(field.blocked(x, z), false);
  assert.ok(field.blocked(...farmPoint(farm.w / 2, farm.d * 0.32)));
  assert.equal(field.blocked(...farmPoint(farm.w / 2, 0)), false);
  op.command("start");
  artillery(op, "G5", { x, z });
  artillery(op, "G5", crossing);
  fieldTick(op, field, artillery);
  assert.ok(field.farmLost);
  assert.ok(op.combined.burns.some((b) => b.x === x));
  const g = {
    to: "G5",
    position: 100,
    strength: 1,
    drive: { to: "G5", at: 100, frames: [[{ ...crossing, x: crossing.x + 20 }]] },
  };
  assert.ok(crossingHold(op, g));
  assert.equal(op.combined.bridgeUntil, 36);
  g.role = "truck";
  assert.ok(crossingHold(op, g));
  assert.equal(op.combined.bridgeUntil, 9);
  op.time = 9;
  assert.equal(crossingHold(op, g), false);
});
test("combined arms: suspension, near misses, wall collision and recovery depend on geometry", () => {
  const p = { x: 0, z: 0, yaw: 0, speed: 5 };
  const tilt = chassis(p, (x, z) => 0.16 * z + (x > 2 && z > 0 ? 0.31 : 0));
  assert.equal(Object.keys(tilt.hubs).length, 8);
  assert.ok(tilt.tilt > 0.1 && tilt.hubs["2.18:1"] > 0.05);
  const steering = runningGear([p, { ...p, x: 1, yaw: 0.22 }], 0.4);
  assert.ok(steering.steer > 0);
  const shot = { pos: [-10, 1, 1], to: [10, 1, 1], flight: 0.1, age: 0.05 };
  const view = { center: [0, 0, 0], half: [20, 10] };
  assert.deepEqual(flyPast(shot, view), [0, 1, 1]);
  assert.equal(flyPast(shot, { ...view, half: [500, 300] }), undefined);
  assert.ok(
    flightLimit(
      { startX: 0, startZ: 0, y: 1, up: 2, speed: 10, angle: 0 },
      { height: () => 0, top: (x) => (x > 3 ? 5 : 0) },
      0.8,
    ) < 0.4,
  );
  const parked = (x) => ({
    to: "G5",
    position: 30,
    members: [],
    drive: { at: 30, to: "G5", frames: [[{ x, z: 0, yaw: 0 }]] },
  });
  const op = new Operation({ combined: true }),
    hull = parked(10);
  assert.equal(winch(op, { blocked: () => true }, parked(30), hull, 0), false);
  assert.ok(winch(op, { blocked: () => false }, parked(30), hull, 0));
  assert.equal(convoyPoint(hull, 1).x, 11.6);
});
test("combined arms: live worker routes and replay agree through a full battle", () => {
  const op = new Operation({ combined: true });
  op.command("start");
  op.advance(345);
  for (const role of ["tank", "truck"]) assert.ok(op.command("add", "G5", role));
  assert.ok(!op.command("add", "F2", "truck"));
  op.command("screen", "F2");
  op.command("dig", "G5");
  op.command("rockets", "F2", { x: 2589, z: 783 });
  op.command("objective", "F2", "push");
  for (const key of ["G4", "H2", "I7"]) op.command("objective", key, "hold");
  for (const key of ["G5", "F2"]) op.command("add", key, "support");
  const planner = arrivalPlanner(() => ({
    postMessage(msg) {
      this.onmessage({ data: predict(restore(structuredClone(msg)).op) });
    },
    terminate() {},
  }));
  let snowfall = 0;
  const stages = new Set();
  while (!op.finished) {
    planner.prepare(op, groundFor(op.impacts));
    op.advance(0.25);
    op.advance(0.75);
    snowfall = Math.max(snowfall, op.combined.snow);
    if (op.combined.operation) stages.add(op.combined.operation.stage);
  }
  assert.ok(planner.used(op) > 0);
  assert.ok(snowfall === 1 && op.combined.light < 0.4);
  assert.ok(stages.has("attack") && stages.has("reserve"));
  assert.ok(op.combined.tracks.length > 100);
  const stats = op.combined.stats;
  assert.ok(stats.wounded && stats.treated && stats.crawls && stats.regroups);
  assert.ok(stats.deliveries && stats.repairs && stats.mineHits);
  const actions = op.combined.actions;
  const snapshot = structuredClone(checkpoint(simulate(actions, 840)));
  const { op: r, cursor } = restore(snapshot);
  playTo(r, actions, cursor, 900);
  assert.deepEqual(r.combined.history, op.combined.history);
  assert.deepEqual(r.combined.stats, stats);
  assert.deepEqual(r.wrecks, op.wrecks);
  assert.equal(r.phase, op.phase);
  assert.equal(op.phase, "won");
});

test("Q/E and tilt rotate the gimbal at a stationary aircraft above sloping ground", () => {
  for (const escape of [0, 1]) {
    const cam = new Drone({});
    cam.fly([3050, 2000], 52);
    cam.step(2, 0);
    cam.floor = (x, z) => 0.16 * (x - 3000) + 0.07 * (z - 2000);
    cam.escape = cam.lift = cam.previousEscape = escape;
    const eye = cam.aircraft,
      level = cam.view.center[1] + cam.altitude,
      x = cam.x;
    cam.key({ code: "KeyE" });
    for (let i = 0; i < 30; i++) cam.step(1 / 60, 0);
    cam.clear();
    assert.ok(cam.x > x && cam.x - x < cam.span * 0.5);
    cam.drag(15, 24, 1200, 800, true);
    assert.ok(distance(cam.aircraft, eye) < 0.001);
    assert.ok(Math.abs(level - cam.view.center[1] - cam.altitude) < 0.001);
    cam.home(true);
    cam.drag(-100, 0, 1200, 800, true);
    assert.deepEqual([cam.x, cam.z], [3000, 2000]);
  }
});

test("oblique footprint contains the far corner and elevated objects in portrait and landscape", () => {
  const cam = new Drone({});
  for (const width of [400, 1260, 2250]) {
    cam.resize(width, 900);
    cam.fly([3000, 2000], 405);
    cam.step(2, 0);
    cam.basePitch = 0.42;
    cam.lift = 1;
    for (const yaw of [-1.6, 0.38, 1.91]) {
      cam.yaw = yaw;
      for (const dy of [-165, 0, 175]) {
        const along = (cam.span * 0.499 + dy * Math.cos(cam.pitch)) / Math.sin(cam.pitch);
        const side = cam.span * cam.ratio * 0.499;
        const x = cam.x + side * Math.cos(yaw) + along * Math.sin(yaw);
        const z = cam.z - side * Math.sin(yaw) + along * Math.cos(yaw);
        assert.ok(inFrame(cam.view, { x, z }, cam.view.center[1] + dy));
        assert.ok(Math.hypot(x - cam.x, z - cam.z) < footprint(cam));
      }
    }
  }
});

test("a lost sector feed can be left for the staff map and another live camera without skipping replacement time", () => {
  const op = new Operation({ combined: true }),
    cam = new Drone({});
  op.command("start");
  op.orders.F2.owner = op.orders.G5.owner = "blue";
  cam.fly(sectors.F2.at, 44);
  cam.step(2, 0);
  linkCamera(cam, op);
  assert.equal(cam.channel, "F2");
  const first = [cam.x, cam.z];
  cam.replace();
  downlink(cam, op);
  const wait = cam.inbound;
  cam.home(true);
  linkCamera(cam, op);
  assert.equal(cam.channel, "MAP");
  assert.equal(cam.inbound, 0);
  assert.equal(feedPins(cam, op).find((p) => p.key === "F2").wait, wait);
  // Scrolling out or pressing Minus during a replacement flight also steps straight back to the staff map.
  cam.fly(sectors.F2.at, 44);
  cam.step(2, 0);
  cam.replace();
  downlink(cam, op);
  assert.ok(cam.inbound > 0);
  cam.zoom(0, 0, 1200, 800, cam.cam.dist * 1.5);
  cam.step(2, 0);
  linkCamera(cam, op);
  assert.equal(cam.channel, "MAP");
  assert.equal(cam.inbound, 0);
  assert.equal(cam.offline, 0);
  cam.fly(sectors.F2.at, 44);
  cam.step(2, 0);
  cam.replace();
  downlink(cam, op);
  assert.ok(cam.inbound > 0);
  cam.key({ code: "Minus" });
  cam.step(2, 0);
  linkCamera(cam, op);
  assert.equal(cam.channel, "MAP");
  assert.equal(cam.inbound, 0);
  assert.equal(cam.offline, 0);
  tune(cam, "G5");
  cam.step(2, 0);
  linkCamera(cam, op);
  assert.equal(cam.channel, "G5");
  assert.equal(cam.offline, 0);
  op.time += 3;
  tune(cam, "F2");
  cam.step(2, 0);
  linkCamera(cam, op);
  assert.deepEqual([cam.x, cam.z], first);
  assert.equal(cam.span, 44);
  assert.equal(cam.offline, wait - 3);
  op.time += wait - 3;
  linkCamera(cam, op);
  assert.equal(cam.offline, 0);
  assert.equal(cam.signal, 1);
});

test("scout supplies a separate live feed and detects a silent launcher only in its patrol circle", () => {
  const op = new Operation({ combined: true }),
    cam = new Drone({});
  op.command("start");
  const [x, z] = sectors.G5.at;
  op.storm.sites = [
    { x, z, destroyed: null },
    { x: x + 260, z, destroyed: null },
  ];
  cam.fly([x, z], 80);
  cam.step(2, 0);
  assert.ok(op.command("scout", "G5", { x, z }));
  const read = () => {
    linkCamera(cam, op);
    observe(cam, op);
    return cam.scanned.filter((c) => c.site).length;
  };
  assert.equal(read(), 0);
  assert.equal(cam.channel, "HQ");
  cam.home(true);
  assert.equal(confirmedLock(cam, op, [x, z]), undefined);
  op.advance(7);
  assert.equal(read(), 1);
  assert.ok(confirmedLock(cam, op, [x, z])?.site);
  cam.fly([x, z], 80);
  cam.step(2, 0);
  linkCamera(cam, op);
  assert.equal(cam.channel, "ISR");
  assert.equal(op.command("abort", "G5", "scout"), true);
  assert.equal(read(), 0);
  assert.equal(cam.channel, "HQ");
});

test("gunship velocity follows its nose throughout both runs and the bank", () => {
  for (const red of [true, false]) {
    const job = { x: 1700, z: 2400, red };
    for (let t = -8; t < 10; t += 0.037) {
      const p = gunship(job, t),
        q = gunship(job, t + 0.001);
      const forward = ((q.x - p.x) * Math.cos(p.yaw) - (q.z - p.z) * Math.sin(p.yaw)) / 0.001;
      assert.ok(Math.abs(forward - 27) < 0.001);
    }
  }
});

test("bombs fall from the moving racks to scheduled hits and recall leaves released stores live", () => {
  const op = new Operation({ combined: true });
  op.command("start");
  assert.ok(op.command("air", "F2", { x: 2600, z: 778 }));
  const job = op.air;
  for (const [i, p] of job.points.entries()) {
    const end = job.at + i,
      start = end - fallTime,
      pose = airbornePose(job, fixedWing(job, start));
    assert.deepEqual(fallingBomb(job, i, start, height).pos, hardpoint(pose)(...rack(i)));
    const [x, y, z] = fallingBomb(job, i, end, height).pos;
    assert.ok(Math.hypot(x - p.x, z - p.z, y - height(x, z) - 0.15) < 1e-6);
  }
  op.advance(14.55);
  assert.ok(op.command("abort", "F2", "air"));
  assert.equal(op.air.points.length, 2);
  op.advance(6);
  assert.equal(op.impacts.filter((e) => e.source === "air").length, 2);
  assert.equal(op.air, null);
});

test("all visible impacts retain drifting smoke across a camera cell change", () => {
  const op = new Operation(),
    cam = new Drone({});
  cam.fly([2600, 780], 140);
  cam.step(2, 0);
  op.impacts = Array.from({ length: 9 }, (_, i) => ({
    time: i * 0.15,
    key: "F2",
    points: [{ x: 2550 + i * 10, z: 776 }],
  }));
  op.time = 8;
  const clouds = () => {
    const s = forces(op, cam, columns(op)).sprites,
      ids = new Set();
    for (let i = 0; i < s.length; i += 11) if (s[i + 4] === 4) ids.add(s[i + 8]);
    return ids;
  };
  const before = clouds();
  assert.equal(before.size, 27);
  cam.x += 23;
  assert.deepEqual(clouds(), before);
});

function materialCount(stream, kind) {
  let count = 0;
  for (let i = 15; i < stream.length; i += 16) if (Math.floor(stream[i]) === kind) count++;
  return count;
}

test("flat glass belongs to cab and house windows and disappears on burnt wrecks", () => {
  for (const destroyed of [false, true]) {
    const transport = batch(),
      launcher = batch();
    truck(
      transport,
      {
        age: destroyed ? 5 : -1,
        x: 0,
        offset: 0,
        band: 0x33b6e4,
        sections: new Set(destroyed ? [1, 4, 6] : []),
        lost: new Set(),
      },
      75,
    );
    drawBattery({ x: 0, z: 0, yaw: 0, destroyed: destroyed ? 0 : null }, null, launcher, () => 0, 15, [], []);
    assert.equal(materialCount(transport.data.box, 16), destroyed ? 0 : 3);
    assert.equal(materialCount(launcher.data.box, 16), destroyed ? 0 : 1);
  }
  const { objects, lots } = worldGeometry();
  const { first, end } = lots[0][4];
  assert.equal(materialCount(objects.box.slice(first, end), 16), 6);
});

test("curved flight glazing has outward unit normals and follows both aircraft", () => {
  const models = primitives();
  const op = new Operation({ combined: true });
  op.command("start");
  const target = { x: 2514, z: 758 };
  assert.ok(op.command("air", "F2", target));
  assert.ok(op.command("heli", "F2", target));
  const mesh = batch(),
    time = op.heli.at,
    visible = () => true;
  drawStrike(mesh, op.air, time, height, visible, []);
  airCombat(op, mesh, flights(op, time), height, time, [], [], visible);
  for (const shape of ["canopy", "windscreen"]) {
    const { vertices } = models[shape];
    for (let i = 0; i < vertices.length; i += 6) {
      const [x, y, z, nx, ny, nz] = vertices.slice(i, i + 6);
      assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-5);
      assert.ok(x * nx + y * ny + z * nz > 0);
    }
    assert.ok(mesh.data[shape].every(Number.isFinite));
    assert.ok(materialCount(mesh.data[shape], 11) > 0);
  }
});

test("ground-orbit drone keeps watched target locked while orbiting and toggles LOW/HIGH + fleet swap", () => {
  const op = new Operation({ storm: true, combined: true });
  op.command("select", "G5");
  op.command("start");
  op.advance(345);
  const d = new Drone({}, { orbitGround: true, tactical: true, altitudeMode: "low" });
  d.fly(sectors.F2.at, 120);
  d.step(2, 0);
  const before = [d.x, d.z];
  d.drag(80, 20, 1280, 720, true);
  assert.deepEqual([d.x, d.z], before);
  assert.notEqual(d.yaw, 0);
  assert.equal(d.altitudeMode, "low");
  assert.ok(d.laserActive);
  d.toggleAltitudeMode();
  assert.equal(d.altitudeMode, "high");
  assert.ok(!d.laserActive);
  d.setAltitudeMode("low");
  const bat0 = d.currentUnit.battery;
  for (let i = 0; i < 6; i++) d.tick(op);
  assert.ok(d.currentUnit.battery < bat0);
  const firstUnit = d.activeDrone;
  assert.ok(d.swapDrone());
  assert.notEqual(d.activeDrone, firstUnit);
  assert.equal(d.currentUnit.status, "active");
});

test("EW jamming from an active enemy battery degrades drone signal", () => {
  const op = new Operation({ storm: true, combined: true });
  op.command("select", "G5");
  op.command("start");
  op.advance(345);
  const site = op.storm.sites.find((s) => s.destroyed == null);
  assert.ok(site);
  const d = new Drone({}, { orbitGround: true, tactical: true, altitudeMode: "high" });
  d.fly([site.x, site.z], 140);
  d.step(2, 0);
  d.tick(op);
  assert.ok(d.ewStrength > 0.6);
  assert.ok(d.signal < 0.7);
});

test("laser designation tightens artillery and rocket spread and cuts strike delay", () => {
  const opBase = new Operation({ storm: true, combined: true });
  const opLaser = new Operation({ storm: true, combined: true });
  for (const op of [opBase, opLaser]) {
    op.command("select", "G5");
    op.command("start");
    op.advance(345);
  }
  const aim = { x: 2595, z: 750, rounds: 3 };
  assert.ok(opBase.command("artillery", "F2", aim));
  assert.ok(opLaser.command("artillery", "F2", { ...aim, laser: true }));
  assert.ok(opLaser.shell.at < opBase.shell.at);
  const spread = (pts) => Math.max(...pts.map((p) => Math.hypot(p.x - aim.x, p.z - aim.z)));
  assert.ok(spread(opLaser.shell.points) < spread(opBase.shell.points) * 0.7);

  assert.ok(opBase.command("rockets", "F2", { x: 2595, z: 750 }));
  assert.ok(opLaser.command("rockets", "F2", { x: 2595, z: 750, laser: true }));
  assert.ok(opLaser.rockets.at < opBase.rockets.at);
  assert.ok(spread(opLaser.rockets.points) < spread(opBase.rockets.points) * 0.7);
});

test("perspective optics resolve Helmet Cam, APC Thermal, OP Mast, FPV Nose-Cam and PiP", () => {
  const op = new Operation({ storm: true, combined: true });
  op.command("select", "G5");
  op.command("start");
  op.advance(352);
  op.command("select", "F2");
  const field = groundFor(op.impacts);
  field.refresh();
  const drone = new Drone({}, { orbitGround: true, tactical: true });
  drone.resize(1280, 720);
  const groups = columns(op);
  const optics = new OpticsController();

  // Helmet Cam
  optics.setMode("helmet");
  const hc = optics.resolve(op, drone, groups, field, 10, "en");
  assert.ok(hc && hc.persp && hc.view.persp);
  assert.equal(hc.meta.mode, "helmet");
  assert.ok(hc.excludeTrooperId != null);
  const [sx, sy] = hc.screen(hc.x, hc.z);
  assert.ok(sx > 0 && sx < 1280 && sy > 0 && sy < 720);
  const hit = rayGround(hc.view, field.height, 0, -0.2);
  assert.ok(hit && Number.isFinite(hit[0]) && Number.isFinite(hit[1]));
  assert.ok(inFrame(hc.view, { x: hc.x, z: hc.z }, field.height(hc.x, hc.z)));

  // APC Thermal
  optics.setMode("vehicle");
  const vc = optics.resolve(op, drone, groups, field, 10, "en");
  assert.ok(vc && vc.persp && vc.thermalPalette === 1);
  assert.equal(vc.meta.mode, "vehicle");
  assert.equal(optics.cyclePalette(), 2);

  // OP Mast
  optics.setMode("op");
  const oc = optics.resolve(op, drone, groups, field, 10, "en");
  assert.ok(oc && oc.persp && oc.ewStrength === 0);
  assert.equal(oc.meta.mode, "op");

  // FPV Live + PiP auto-switch
  optics.setMode("drone");
  const pipBefore = optics.resolvePiP(op, drone, groups, field, 10, "en");
  assert.ok(pipBefore && pipBefore.persp);
  assert.ok(op.command("fpv", "F2", { x: 2595, z: 750 }));
  const pipFpv = optics.resolvePiP(op, drone, groups, field, 10, "en");
  assert.ok(pipFpv && pipFpv.meta.mode === "fpv");
  optics.setMode("fpv");
  const fc = optics.resolve(op, drone, groups, field, 10, "en");
  assert.ok(fc && fc.persp && fc.meta.mode === "fpv");
  const b = basisFromForward([1, 0, 0]);
  assert.ok(Math.abs(b[6] + 1) < 1e-6);
  const behind = project(fc.view, [
    fc.view.eye[0] + fc.view.basis[6] * 5,
    fc.view.eye[1] + fc.view.basis[7] * 5,
    fc.view.eye[2] + fc.view.basis[8] * 5,
  ]);
  assert.ok(behind[0] > 9000);
});

test("close-up primitives have finite geometry, unit normals and valid indices", () => {
  const shapes = primitives();
  for (const name of [
    "bark",
    "drift",
    "tuft",
    "bough",
    "cone",
    "round",
    "ball",
    "pad",
    "helmet",
    "sleeve",
    "lens",
    "gable",
    "wire",
    "stump",
  ]) {
    const geo = shapes[name];
    assert.ok(geo && geo.vertices.length >= 18 && geo.indices.length >= 6, name);
    const vCount = geo.vertices.length / 6;
    for (let i = 0; i < geo.vertices.length; i += 6) {
      for (let k = 0; k < 6; k++) assert.ok(Number.isFinite(geo.vertices[i + k]), name);
      const nl = Math.hypot(geo.vertices[i + 3], geo.vertices[i + 4], geo.vertices[i + 5]);
      assert.ok(Math.abs(nl - 1) < 0.06, `${name} normal length ${nl}`);
    }
    for (const idx of geo.indices) assert.ok(idx >= 0 && idx < vCount, `${name} index ${idx}`);
  }
});

test("perspective flyPast detects close supersonic rounds beside helmet eye", () => {
  const view = {
    persp: true,
    eye: [100, 12, 50],
    center: [140, 12, 50],
    half: [30, 20],
  };
  const closeShot = { pos: [80, 13, 48], to: [140, 13, 52], flight: 0.2, age: 0.08 };
  const hit = flyPast(closeShot, view);
  assert.ok(hit && Math.hypot(hit[0] - 100, hit[1] - 12, hit[2] - 50) < 7.2);
  const farShot = { pos: [80, 13, 10], to: [140, 13, 10], flight: 0.2, age: 0.08 };
  assert.equal(flyPast(farShot, view), undefined);
});

test("Helmet Cam locks to soldier gaze, Highlights uses real feeds, and RadioChatter tracks events", () => {
  const op = new Operation({ storm: true, combined: true });
  op.command("start");
  op.advance(362);
  const field = groundFor(op.impacts);
  const drone = new Drone({}, { orbitGround: true, tactical: true });
  drone.resize(1280, 720);
  const groups = columns(op);
  const optics = new OpticsController();

  // Helmet Cam is physically fixed to the soldier's helmet: pan/zoom must not rotate it.
  optics.setMode("helmet");
  const hc1 = optics.resolve(op, drone, groups, field, 1, "en");
  optics.pan(180, -80);
  optics.zoomBy(2);
  const hc2 = optics.resolve(op, drone, groups, field, 1, "en");
  assert.ok(hc1 && hc2 && Math.abs(hc1.yaw - hc2.yaw) < 1e-6 && hc2.magnification === 1);

  // Remote-slewed OP Mast still pans and zooms normally.
  optics.setMode("op");
  optics.pan(120, 0);
  optics.zoomBy(2);
  assert.ok(Math.abs(optics.lookYaw) > 0.1 && optics.opticZoom > 1.5);

  const cuts = buildHighlights(op, "pl");
  assert.equal(cuts.length, 4);
  assert.ok(cuts.every((c) => ["helmet", "vehicle", "fpv", "op", "drone"].includes(c.feed)));

  const radio = new RadioChatter();
  op.combined.snow = 0.5;
  op.combined.light = 0.6;
  radio.sync(op, drone, 1000);
  const active = radio.active(1200, "pl");
  assert.ok(active.length >= 2);
});

test("BTR FLIR observe pierces smoke screen and records thermal spots", () => {
  const op = new Operation({ storm: true, combined: true });
  op.command("start");
  op.advance(355);
  assert.ok(op.command("screen", "F2"));
  const field = groundFor(op.impacts);
  const drone = new Drone({}, { orbitGround: true, tactical: true });
  drone.resize(1280, 720);
  drone.home();
  const optics = new OpticsController();
  optics.setMode("vehicle");
  optics.thermalPalette = 1;
  const groups = columns(op);
  const flirCam = optics.resolve(op, drone, groups, field, 10, "en");
  assert.ok(flirCam && flirCam.thermalPalette === 1);
  observe(drone, op, flirCam);
  assert.ok(Array.isArray(drone.flirSpots));
});

test("close-up 9/10 houses use pitched gables and perspective audio applies true speed-of-sound delay", async () => {
  const scene = worldGeometry();
  assert.ok(scene.objects.gable?.length > 0);
  const firstLot = scene.lots[0][4];
  assert.ok(firstLot.gableEnd > firstLot.gableFirst);
  const afterCollapse = standingBuildings(scene, { broken: new Set([firstLot]) });
  assert.ok(afterCollapse.gable.slice(firstLot.gableFirst, firstLot.gableEnd).every((v) => v === 0));
  assert.ok(afterCollapse.drift.slice(firstLot.driftFirst, firstLot.driftEnd).every((v) => v === 0));

  const helmetView = { persp: true, opticMode: 1, eye: [0, 2, 0], center: [10, 2, 0], basis: [0, 0, 1, 0, 1, 0, -1, 0, 0], half: [10, 10] };
  const btrView = { ...helmetView, opticMode: 2 };
  const near = position(helmetView, [12, 2, 0]);
  const far = position(helmetView, [171.5, 2, 0]);
  const veryFar = position(helmetView, [900, 2, 0]);
  assert.ok(near.delay < 0.05 && far.delay > 0.45 && far.delay < 0.55);
  assert.equal(veryFar.delay, 1.65);
  assert.ok(far.send > near.send);
  assert.ok(position(btrView, [12, 2, 0]).cutoff < near.cutoff);
});

test("Helmet/BTR/OP feeds expose live overhead Drone & Tactical Map PiP with FOV tracking, and infantry sustain active firefights", () => {
  const op = new Operation({ storm: true, combined: true });
  op.command("start");
  op.advance(355);
  let suppressiveCount = 0,
    totalShots = 0;
  for (let i = 0; i < 20; i++) {
    op.advance(1);
    for (const e of op.fire) {
      if (e.key === "F2" && !e.vehicle && Math.floor(e.at) === op.time - 1) {
        totalShots++;
        if (e.suppressive) suppressiveCount++;
      }
    }
  }
  assert.ok(totalShots >= 35 && suppressiveCount >= 15, `expected lively firefight, got ${totalShots} (${suppressiveCount} suppressive)`);

  const field = groundFor(op.impacts);
  const drone = new Drone({}, { orbitGround: true, tactical: true });
  drone.resize(1280, 720);
  const groups = columns(op);
  const optics = new OpticsController();
  optics.setMode("helmet");
  const hc = optics.resolve(op, drone, groups, field, 10, "pl");
  assert.ok(hc && hc.persp);
  const pipDrone = optics.resolvePiP(op, drone, groups, field, 10, "pl");
  assert.ok(pipDrone && !pipDrone.persp && pipDrone.meta.mode === "overwatch");
  assert.ok(Math.hypot(pipDrone.meta.targetX - hc.view.eye[0], pipDrone.meta.targetZ - hc.view.eye[2]) < 0.01);
  assert.ok(pipDrone.meta.fovRad > 0.3 && pipDrone.meta.fovRad < 2.2);

  // Toggle PiP to Tactical Map and back to Overhead Drone
  assert.equal(optics.cyclePiPMode(), "map");
  const pipMap = optics.resolvePiP(op, drone, groups, field, 10, "pl");
  assert.ok(pipMap && pipMap.meta.mode === "minimap" && pipMap.meta.channel === "MAPA");
  assert.equal(optics.cyclePiPMode(), "drone");
});

test("campaign progression unlocks stages 1->2->3, persists autosave in storage, and resumes deterministically", async () => {
  const {
    loadProgress,
    recordStageWin,
    resetProgress,
    saveAutosave,
    loadAutosave,
    clearAutosave,
    stageStatus,
  } = await import("../docs/src/entries/winter-command/campaign.js");
  const { simulate } = await import("../docs/src/entries/winter-command/replay.js");

  const mem = new Map();
  const store = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };

  // Fresh progress starts on Stage 1
  const p0 = loadProgress(store);
  assert.equal(p0.unlockedStage, 1);
  assert.deepEqual(p0.completedStages, []);

  // Winning Stage 1 unlocks Stage 2 and records bestTime; winning Stage 2 unlocks Stage 3
  const p1 = recordStageWin(p0, 1, 94, store);
  assert.equal(p1.unlockedStage, 2);
  assert.deepEqual(p1.completedStages, [1]);
  assert.equal(p1.bestTime[1], 94);
  const p2 = recordStageWin(loadProgress(store), 2, 132, store);
  assert.equal(p2.unlockedStage, 3);
  assert.deepEqual(p2.completedStages, [1, 2]);

  // Run Stage 1 live battle with real commands, autosave, and verify deterministic resume
  const live = new Operation({ combined: true, stage: 1 });
  live.command("start");
  live.advance(345);
  assert.equal(live.stage, 1);
  assert.equal(live.selected, "F2");
  assert.ok(live.status("F2").front >= 45, "Stage 1 should open with strong blue presence in F2");
  assert.ok(live.status("F2").enemy >= 35, "Stage 1 should open with strong red presence in F2");

  // Compare Stage 1 intensity against Stage 0 baseline over 30 s
  const base = new Operation({ combined: true, stage: 0 });
  base.command("start");
  base.advance(345);
  let s1Veh = 0,
    s0Veh = 0;
  live.command("objective", "F2", "push");
  for (let i = 0; i < 30; i++) {
    live.advance(1);
    base.advance(1);
    s1Veh += live.fire.filter((e) => e.vehicle && Math.floor(e.at) === live.time - 1).length;
    s0Veh += base.fire.filter((e) => e.vehicle && Math.floor(e.at) === base.time - 1).length;
  }
  assert.ok(s1Veh > s0Veh * 2, `Stage 1 should have far heavier armour fire (${s1Veh} vs ${s0Veh})`);
  assert.ok(live.impacts.length > base.impacts.length, "Stage 1 should have heavier artillery/mortar impacts");

  // Save autosave and reconstruct exact state via simulate(..., { stage: 1 })
  assert.equal(
    saveAutosave(
      {
        stage: live.stage,
        time: live.time + live.fraction,
        rate: 1,
        selected: live.selected,
        actions: live.combined.actions.slice(),
        camera: { x: 2550, z: 980, span: 168, yaw: 0.2, optic: "drone", thermal: false },
      },
      store,
    ),
    true,
  );
  const loaded = loadAutosave(store);
  assert.ok(loaded && loaded.stage === 1 && loaded.actions.length >= 1);
  const { op: resumed } = simulate(loaded.actions, loaded.time, { stage: loaded.stage });
  assert.equal(resumed.time, live.time);
  assert.equal(resumed.stage, 1);
  assert.equal(resumed.status("F2").front, live.status("F2").front);
  assert.equal(resumed.status("F2").enemy, live.status("F2").enemy);
  assert.equal(resumed.impacts.length, live.impacts.length);

  assert.equal(stageStatus(live, "pl").allOwned, false);
  assert.deepEqual(recordStageWin(p0, 2, 1, store), p0);

  // Corrupt storage resilience + reset
  store.setItem("wc-autosave-v1", "{bad-json");
  assert.equal(loadAutosave(store), null);
  clearAutosave(store);
  const resetP = resetProgress(store);
  assert.equal(resetP.unlockedStage, 1);
  assert.deepEqual(resetP.completedStages, []);
});

test("Helmet Cam spatial audio balances near-field presence with long-range battlefield propagation", () => {
  const helmetView = { persp: true, opticMode: 1, eye: [0, 2, 0], center: [42, 2, 0], basis: [0, 0, 1, 0, 1, 0, -1, 0, 0], half: [40, 40] };
  const btrView = { ...helmetView, opticMode: 2 };

  const hNear = position(helmetView, [3, 2, 0]);
  const hMid = position(helmetView, [120, 2, 0]);
  const hFar = position(helmetView, [900, 2, 0]);
  const bNear = position(btrView, [12, 2, 0]);

  assert.ok(hNear.gain / hMid.gain > 8 && hMid.gain > 0.08, `expected vivid near (${hNear.gain.toFixed(2)}) and clearly audible 120m fight (${hMid.gain.toFixed(3)})`);
  assert.ok(hFar.gain > 0.01 && hFar.cutoff < 650, `distant 900m battle should still carry as dark low-passed war thunder (${hFar.gain.toFixed(4)}, ${hFar.cutoff.toFixed(0)}Hz)`);
  assert.ok(hNear.cutoff > 11000 && hMid.cutoff < 2600, `expected crisp close (${hNear.cutoff.toFixed(0)}) and snow-damped mid (${hMid.cutoff.toFixed(0)}) cutoff`);
  assert.ok(bNear.cutoff <= 1850, `expected heavy enclosed BTR hull cutoff, got ${bNear.cutoff}`);
});

test("Strike jets emit afterburner lights, flares & wingtip trails; incoming 155mm shells whistle from extended range", async () => {
  const { footprint } = await import("../docs/src/entries/winter-command/camera.js");
  assert.ok(footprint({ persp: true, view: { clip: [0.24, 2200] } }) >= 1000);

  const op = new Operation({ combined: true });
  op.command("start");
  assert.ok(op.command("air", "F2", { x: 2600, z: 778 }));
  const mesh = batch(),
    smoke = [],
    lights = [],
    shots = [];
  drawStrike(mesh, op.air, op.air.at + 0.34, height, () => true, smoke, lights, shots);
  assert.ok(lights.length >= 4, "jet afterburner and flares should emit dynamic lights");
  assert.ok(smoke.length > 24, "jet exhaust, wingtip condensation, and flares should emit trails");
  assert.ok(shots.some((s) => s.sample === "flare"), "jet egress should emit countermeasure flare audio cues");

  assert.ok(op.command("artillery", "F2", { x: 2600, z: 778, rounds: 3 }));
  const cam = new Drone({});
  cam.fly([2950, 900], 110);
  cam.step(2, 0);
  op.time = op.shell.at - 1.8;
  op.fraction = 0;
  const f = forces(op, cam, columns(op));
  assert.ok(f.shots.some((s) => s.sample === "incoming" && s.kind === "shell"), "incoming 155mm whistle should fire at extended range");
});

test("auto risk-boundary drone climbs under fire, steps optical->digital zoom, and reports sector drone status", () => {
  const op = new Operation({ storm: true, combined: true });
  op.command("select", "F2");
  op.command("start");
  op.advance(345);
  const d = new Drone({}, { orbitGround: true, tactical: true, altitudeMode: "auto" });

  // Safe friendly HQ hover: low altitude, native 1x optics, laser active.
  d.fly([hq[0], hq[1]], 110);
  d.step(2, 0);
  d.tick(op);
  assert.equal(d.zoomStage, "native");
  assert.equal(d.opticalFactor, 0);
  assert.equal(d.digitalFactor, 0);
  assert.ok(d.altitude < safeAltitude);
  assert.ok(d.laserActive);

  // Sector drone status distinguishes live local drone vs blind enemy sector vs ISR patrol vs downed feed.
  assert.equal(sectorDroneStatus(d, op, "F2").state, "live");
  assert.equal(sectorDroneStatus(d, op, "E3").state, "blind");
  assert.ok(op.command("scout", "E3", { x: sectors.E3.at[0], z: sectors.E3.at[1] }));
  op.advance(9);
  assert.equal(sectorDroneStatus(d, op, "E3").state, "isr");

  // Zoom in directly over the contested F2 clash: drone automatically climbs to safe standoff height.
  d.fly([sectors.F2.at[0] - 80, sectors.F2.at[1]], 140);
  d.step(2, 0);
  for (let i = 0; i < 8; i++) {
    d.tick(op);
    d.step(0.05, 0.5);
  }
  assert.equal(d.channel, "F2");
  assert.ok(d.altitude >= safeAltitude, `expected climb above ${safeAltitude}m, got ${d.altitude.toFixed(1)}m`);
  assert.ok(!d.laserActive, "laser must disengage once drone climbs to safe standoff altitude");
  assert.equal(sectorDroneStatus(d, op, "F2").state, "climbing");

  // Two-stage zoom at standoff height: moderate span uses optical lens (1x-4x), tight zoom enters digital (>4x).
  d.span = d.cam.dist = 180;
  assert.equal(d.zoomStage, "optical");
  assert.ok(d.opticalFactor > 0.25 && d.opticalFactor <= 1);
  assert.equal(d.digitalFactor, 0);

  d.span = d.cam.dist = 52;
  assert.equal(d.zoomStage, "digital");
  assert.equal(d.opticalZoom, 4);
  assert.ok(d.digitalZoom > 1.8 && d.digitalFactor > 0.35);

  // Airframe kinematics respond to panning/orbiting while keeping deterministic ground projection intact.
  const before = d.ground(0, 0);
  d.drag(60, 0, 1280, 720, true);
  d.step(0.05, 0);
  assert.ok(Math.abs(d.yawRate) > 0.1 && Math.abs(d.bankVisual) > 0.01);
  assert.ok(distance(d.ground(0, 0), before) < 0.05);

  // Downed sector feed reports offline state with remaining cooldown.
  d.feeds.set("F2", { at: op.time, exposure: 0, until: op.time + 30 });
  const downStatus = sectorDroneStatus(d, op, "F2");
  assert.equal(downStatus.state, "offline");
  assert.equal(downStatus.wait, 30);
});

test("strike jets fly a fast high-altitude attack dive and steep afterburner break-turn egress", () => {
  const job = { kind: "air", x: 2600, z: 778, at: 400, red: false };
  const pApproach = fixedWing(job, 395);
  const pApproach2 = fixedWing(job, 395.1);
  const speedIn = Math.hypot(pApproach2.x - pApproach.x, pApproach2.z - pApproach.z) * 10;
  assert.ok(speedIn >= 130, `expected fast jet ingress >= 130 m/s, got ${speedIn.toFixed(1)}`);
  assert.ok(pApproach.h >= 165, `expected high ingress >= 165 m, got ${pApproach.h.toFixed(1)}`);
  assert.ok(pApproach.pitch < -0.05, `expected tactical dive pitch < 0, got ${pApproach.pitch.toFixed(3)}`);

  const pRelease = fixedWing(job, 400);
  assert.ok(pRelease.h >= 105, `expected safe release altitude >= 105 m, got ${pRelease.h.toFixed(1)}`);

  const pEgress = fixedWing(job, 403);
  const pEgress2 = fixedWing(job, 403.1);
  const speedOut = Math.hypot(pEgress2.x - pEgress.x, pEgress2.z - pEgress.z) * 10;
  assert.ok(speedOut > speedIn + 15, `expected afterburner egress acceleration (${speedOut.toFixed(1)} vs ${speedIn.toFixed(1)})`);
  assert.ok(pEgress.h > pRelease.h + 80, `expected steep egress climb, got ${pEgress.h.toFixed(1)} m`);
  assert.ok(pEgress.pitch > 0.22 && Math.abs(pEgress.bank) > 0.35);
});




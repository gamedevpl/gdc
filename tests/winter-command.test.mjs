import { Ground, groundFor, walkTo, clear } from "../docs/src/entries/winter-command/navigation.js";
import { resolution } from "../docs/src/entries/winter-command/resolution.js";
import { worldGeometry, height, relief } from "../docs/src/entries/winter-command/landscape.js";
import { observe, intel } from "../docs/src/entries/winter-command/intelligence.js";
import { obstruction, muzzle, smokeBetween } from "../docs/src/entries/winter-command/sight.js";
import { artillery, visible } from "../docs/src/entries/winter-command/contact-fire.js";
import { rally } from "../docs/src/entries/winter-command/posts.js";
import { trenchSlot, wallContact, nearTrench } from "../docs/src/entries/winter-command/trench.js";
import { Road, cellAt, front, goal, sectors } from "../docs/src/entries/winter-command/routes.js";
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
  assert.deepEqual(kinds, new Set([0, 1, 2, 3]));
  assert.ok(blast.lights[3] > 0);
  const smoke = frame(3.5);
  assert.ok(smoke.shadows[3] > 0);
  assert.ok(smoke.sprites.length > 0);
  assert.equal(smoke.lights[3], 0);
  const late = frame(12);
  assert.equal(late.sprites.length, 0);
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

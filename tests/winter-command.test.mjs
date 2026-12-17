import test from "node:test";
import { locate } from "../docs/src/entries/winter-command/positions.js";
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
    160,
  );
  assert.ok(op.blue.every((g) => distance(location(g), hq) === 0));
  assert.ok(op.red.every((g) => distance(location(g), west) === 0));
  for (const k of keys) {
    const s = op.status(k);
    assert.equal(s.front + s.enemy, 0);
    assert.ok(s.travel > 220);
    assert.equal(s.travel, Math.ceil(routes[k].blue.length / speed));
  }
  assert.equal(op.command("select", 0), false);
  assert.equal(op.command("move", "A", { id: 0 }), false);
  assert.equal(op.command("artillery", "A"), false);
  assert.ok(op.command("add", "B", "line"));
  assert.equal(op.status("B").inbound, 72);
  assert.equal(op.command("add", "C", "line"), false);
  assert.ok(op.command("remove", "B", "line"));
  assert.ok(op.command("add", "C", "line"));
  assert.ok(op.command("add", "C", "support"));
  assert.equal(op.status("C").inbound, 48 + unitSize.support);
  op.advance(3600);
  assert.equal(op.time, 0);
});

test("road length governs arrival, then infantry must occupy the objective", () => {
  const op = new Operation();
  const { travel } = op.status("B");
  op.command("start");
  op.advance(travel - 1);
  assert.equal(op.status("B").front, 0);
  assert.equal(op.status("B").eta, 1);
  op.advance(1);
  assert.equal(op.status("B").front, 48);
  assert.equal(op.owned, 0);
  op.advance(39);
  assert.equal(op.owned, 1);
  op.command("withdraw", "B");
  op.advance(1);
  assert.equal(op.owned, 0);
  const muster = Math.min(...op.blue.filter((g) => g.to === "B").map((g) => g.boarding));
  assert.ok(muster > 0);
  assert.equal(op.returning.eta, travel + muster);
  op.advance(muster + 1);
  assert.equal(op.returning.eta, travel - 1);
});

test("turning back does not teleport reinforcements into reserve", () => {
  const op = new Operation();
  op.command("add", "A", "line");
  op.command("start");
  op.advance(72);
  assert.equal(op.blue[0].position, 720);
  assert.ok(op.command("withdraw", "A"));
  assert.equal(op.status("A").inbound, 0);
  assert.deepEqual(op.returning, { count: 72, eta: 72 });
  op.advance(71);
  assert.equal(op.command("add", "B", "line"), false);
  op.advance(1);
  assert.deepEqual(op.returning, { count: 0, eta: null });
  assert.ok(op.command("add", "B", "line"));
  assert.equal(op.status("B").front, 0);
  assert.equal(op.blue.find((g) => g.to === "B" && !g.position).strength, 24);
});

test("the hold deadline recalls surviving groups, and a new deadline reopens dispatch", () => {
  const op = new Operation();
  assert.equal(op.command("until", "B", 481), false);
  assert.ok(op.command("until", "B", 480));
  op.command("start");
  op.advance(479);
  assert.ok(op.status("B").front);
  assert.equal(op.command("add", "B", "support"), false);
  op.advance(1);
  assert.equal(op.status("B").front, 0);
  assert.ok(op.returning.count > 0);
  assert.equal(op.command("until", "B", 480), false);
  assert.ok(op.command("until", "B", duration));
  assert.ok(op.command("add", "B", "support"));
});
test("loss limits recall a damaged platoon while fresh platoons stay on station", () => {
  const op = new Operation();
  op.command("threshold", "A", 0.25);
  op.command("start");
  // Check when the first platoon actually crosses its threshold.
  while (op.time < 475 && !op.blue.some((g) => g.to === "A" && g.back)) op.advance(1);
  assert.ok(op.blue.some((g) => g.to === "A" && g.back && g.strength === 18));
  assert.ok(op.status("A").front > 0);
});
test("machine guns need infantry to take ground", () => {
  const op = new Operation();
  op.command("withdraw", "B");
  op.command("add", "B", "support");
  op.command("start");
  op.advance(290);
  assert.equal(op.status("B").front, 8);
  assert.equal(op.status("B").owner, null);
});

test("the battery accepts only terrain coordinates and spends real rounds", () => {
  const op = new Operation();
  op.command("start");
  const aim = { x: 1340, z: 1000, rounds: 6 };
  for (const value of [undefined, { ...aim, x: NaN }, { ...aim, z: -3 }, { ...aim, x: 6010 }, { ...aim, rounds: 2 }])
    assert.equal(op.command("artillery", "A", value), false);
  assert.equal(op.ammo, 12);
  assert.ok(op.command("artillery", "B", aim));
  assert.equal(op.ammo, 6);
  assert.equal(op.command("artillery", "A", aim), false);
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
  assert.equal(op.readyAt, 90);
  op.advance(90);
  assert.ok(op.command("artillery", "A", { ...aim, rounds: 1 }));
  op.advance(125);
  assert.equal(op.command("artillery", "A", aim), false);
  op.advance(duration - op.time - fireDelay);
  assert.equal(op.command("artillery", "A", { ...aim, rounds: 3 }), false);
  assert.ok(op.command("artillery", "A", { ...aim, rounds: 1 }));
  op.advance(fireDelay);
  assert.equal(op.impacts.length, 8);
});
test("a moving column leaves the mark, and either side can be hit", () => {
  for (const side of ["red", "blue"]) {
    const op = new Operation();
    op.command("start");
    op.advance(84);
    const g = op[side][0],
      before = convoyPoint(g);
    const predicted = convoyPoint({ ...g, position: g.position + fireDelay * speed });
    assert.ok(op.command("artillery", "C", { ...predicted, rounds: 1 }));
    op.advance(34);
    assert.equal(g.strength, 24);
    if (side === "blue") assert.ok(dangerClose(op, op.shell.points));
    op.advance(1);
    assert.ok(g.strength < 24 && g.dead.every((i) => i < 16));
    assert.equal(op.impacts[0][side === "red" ? "hits" : "friendly"], g.dead.length);
    assert.ok(Math.hypot(before.x - predicted.x, before.z - predicted.z) > 300);
  }
});
test("only the chosen sector advances in bounds, and a hold reverses the path", () => {
  const op = new Operation();
  op.command("start");
  op.advance(280);
  assert.equal(op.command("stance", "B", "charge"), false);
  assert.ok(op.command("stance", "B", "push"));
  op.advance(14);
  const moving = op.blue.filter((g) => g.members?.some((m) => m.post >= 60));
  assert.ok(moving.length && moving.every((g) => g.to === "B" && g.role === "line"));
  const g = moving[0],
    i = g.members.findIndex((m) => m.post >= 60);
  const m = g.members[i];
  assert.notEqual(m.post, m.home);
  const start = m.path[0].p;
  const a = locate(g, i, op.time);
  op.command("stance", "B", "hold");
  for (let j = 0; j < 7; j++) {
    const old = locate(g, i, op.time);
    op.advance(1);
    const b = locate(g, i, op.time);
    assert.ok(Math.hypot(old.x - b.x, old.z - b.z) < 4.01);
  }
  assert.equal(m.post, m.home);
  assert.deepEqual(m.path[0].p, start);
  assert.ok(a.x < locate(g, i, op.time + 20).x);
  assert.equal(op.status("C").stance, "hold");
});
function play(chunk, fire) {
  const op = new Operation();
  op.command("add", "A", "line");
  op.command("add", "A", "support");
  op.command("add", "B", "support");
  op.command("start");
  while (!op.finished) {
    for (let remaining = 60; remaining > 0; remaining -= chunk) op.advance(Math.min(chunk, remaining));
    if (fire && [300, 480, 660, 840].includes(op.time))
      assert.ok(
        op.command(
          "artillery",
          "B",
          op.time === 300 || op.time === 660 ? { x: 2599, z: 762, rounds: 3 } : { x: 3160, z: 2012, rounds: 3 },
        ),
      );
  }
  return op;
}
test("a full battle can be won or lost and chunk size does not affect the result", () => {
  const win = play(60, true);
  assert.equal(win.phase, "won");
  assert.equal(win.ammo, 0);
  assert.deepEqual(play(0.25, true), win);
  assert.equal(play(5, false).phase, "lost");
  win.advance(30);
  assert.equal(win.time, duration);
  assert.equal(win.command("withdraw", "A"), false);
});

test("carriers move continuously with the operation, then unload at their own objective", () => {
  const op = new Operation(),
    cam = new Drone({});
  op.command("start");
  op.advance(120);
  const road = op.blue.filter((g) => g.to === "B");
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
  op.advance(op.status("B").travel - 120.5 + 1.25);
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
  assert.ok(op.command("add", "B", "support"));
  assert.ok(op.command("artillery", "B", { x: 3160, z: 2012, rounds: 1 }));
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
  assert.equal(op.status("B").support, 8);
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
  op.command("artillery", "B", { x: 3160, z: 2012, rounds: 1 });
  op.advance(fireDelay + 0.25);
  assert.equal(op.impacts.length, 1);
  const snapshot = JSON.stringify(op);
  for (const span of [4340, 260, 86, 33]) {
    cam.fly([3220, 2010], span);
    cam.step(2, op.fraction);
    const models = forces(op, cam, columns(op)).mesh;
    assert.ok(models.plate.length > 0);
    for (const values of Object.values(models)) assert.ok(values.every(Number.isFinite));
  }
  assert.equal(JSON.stringify(op), snapshot);
});

test("the road fight splits into fire teams and leaves the junction clear", () => {
  const op = new Operation();
  op.command("start");
  op.advance(352);
  const b = columns(op).filter((c) => c.g.to === "B" && c.age > 0);
  const blue = b.find((c) => c.g.side === "blue"),
    red = b.find((c) => c.g.side === "red");
  assert.ok(distance([blue.cars[0].x, blue.cars[0].z], [red.cars[0].x, red.cars[0].z]) > 200);
  const people = b.flatMap((c) => c.g.members.map((_, i) => soldier(c, i)).filter(Boolean));
  assert.ok(people.length > 45);
  assert.ok(new Set(people.filter((a) => a.settled).map((a) => a.post)).size >= 5);
  assert.ok(people.filter((p) => Math.hypot(p.x - 3220, p.z - 2010) < 14).length < 5);
  assert.ok(people.some((p) => p.shock && p.shock.start + 2 > op.time));
  assert.ok(op.trails.length > 100);
  assert.ok(op.fire.some((e) => e.key === "B" && Number.isFinite(e.id) && e.id !== e.target));
});
test("suppression stalls a rush, casualties retain their seats and the other carriers stay", () => {
  const op = new Operation();
  op.command("start");
  op.advance(300);
  let stopped = false,
    relieved = false;
  for (let i = 0; i < 200; i++) {
    const group = op.red.find((g) => g.to === "B");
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
  op.command("artillery", "B", { x: 3160, z: 2012, rounds: 1 });
  op.advance(fireDelay);
  const hit = op.impacts[0].points[0];
  const nearby = op.falls.filter((f) => f.blast && Math.hypot(hit.x - f.actor.x, hit.z - f.actor.z) < 16);
  assert.ok(nearby.length);
  assert.ok(op.red.some((g) => g.to === "B" && g.members?.some((m) => m.shock?.hold > 3 && m.shock.start >= op.time)));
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
  const lead = () => columns(op).find((c) => c.g.to === "B" && c.g.side === "blue");
  const before = soldier(lead(), 0),
    car = lead().cars[0];
  op.command("withdraw", "B");
  let a = soldier(lead(), 0);
  assert.deepEqual([a.x, a.z], [before.x, before.z]);
  op.advance(1);
  assert.deepEqual(lead().cars[0], car);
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

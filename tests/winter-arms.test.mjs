import test from "node:test";
import assert from "node:assert/strict";
import { soldierId, platoonIndex, redSoldier } from "../docs/src/entries/winter-command/actor-id.js";
import { Operation } from "../docs/src/entries/winter-command/operation.js";
import { convoyPoint } from "../docs/src/entries/winter-command/routes.js";
import { penetration } from "../docs/src/entries/winter-command/armour.js";
import { defendAirspace, jammed, liveRadar } from "../docs/src/entries/winter-command/air-defence.js";
import { flights, supportPattern } from "../docs/src/entries/winter-command/support.js";
import { checkpoint, restore, simulate } from "../docs/src/entries/winter-command/replay.js";
import { resolveFire } from "../docs/src/entries/winter-command/contact-fire.js";
import { boardingPlan } from "../docs/src/entries/winter-command/positions.js";
import { groundFor } from "../docs/src/entries/winter-command/navigation.js";
import { battleView } from "../docs/src/entries/winter-command/battle-view.js";
import { fieldEffects } from "../docs/src/entries/winter-command/battlefield-fx.js";
import { batch } from "../docs/src/entries/winter-command/primitives.js";

test("brigade reserves have distinct IDs from the opposing platoons and vehicle weapons", () => {
  const ids = new Set();
  for (const side of ["blue", "red"])
    for (let id = 0; id < 32; id++)
      for (let seat = 0; seat < 24; seat++) {
        const n = soldierId({ side, id }, seat);
        assert.equal(redSoldier(n), side === "red");
        assert.equal(platoonIndex(n), id);
        assert.equal(n % 32, seat);
        assert.ok(n < 1024 || n >= 2048);
        assert.ok(!ids.has(n));
        ids.add(n);
      }
});

function lane() {
  const op = new Operation({ stage: 1 });
  op.command("start");
  op.time = 350;
  const radar = op.blue.find((g) => g.role === "flak");
  radar.members = [];
  radar.wait = 0;
  radar.arrived = 340;
  radar.drive = { at: radar.position, to: radar.to, frames: [[{ x: 3250, z: 670, yaw: Math.PI }]] };
  return { op, radar };
}

function raid(op, kind, x, z, eta) {
  return (op.incoming = {
    kind,
    x,
    z,
    red: true,
    key: "G2",
    at: op.time + eta,
    points: supportPattern(kind, [x, z], 1, true),
  });
}

test("turret facing does not rotate hull armour, AT hits on the flank matter", () => {
  const p = { x: 20, z: 10, yaw: Math.PI / 2, bearing: Math.PI };
  const front = { from: [20, 2, -40], at: 5, id: 8, target: 1100 };
  const flank = { ...front, from: [60, 2, 10] };
  assert.equal(penetration(p, true, front), 0);
  assert.ok(penetration(p, true, { ...flank, rocket: true }) > penetration(p, true, { ...front, rocket: true }));
  assert.ok(penetration(p, true, { ...front, cannon: true }) < penetration(p, false, { ...front, cannon: true }));
});

test("direct hits wreck a loaded carrier once and spare the other sections", () => {
  const { op } = lane();
  const g = op.blue[0];
  const p = convoyPoint(g);
  for (const at of [350.1, 350.2, 350.3]) {
    const armour = { side: "red", to: [p.x, 2, p.z], from: [p.x - 100, 2, p.z], key: g.to, cannon: true };
    op.pending.push({ at, armour, group: g.id, car: 0 });
  }
  resolveFire(op, 351);
  assert.deepEqual(g.lostCars, [0]);
  assert.equal(g.strength, 16);
  assert.equal(op.wrecks.length, 1);
  assert.equal(groundFor(op.impacts).wrecks.length, 1);
});

for (const kind of ["air", "heli"]) {
  test(kind + " is tracked without revealing ground units, intercepted at its actual pose and lost on impact", () => {
    const { op, radar } = lane();
    const j = raid(op, kind, 3370, 670, 7);
    defendAirspace(op);
    assert.deepEqual(Object.keys(op.combined.airTracks[0]).sort(), ["kind", "x", "yaw", "z"]);
    const cam = { sight: { sees: () => false, sites: new Set() } };
    const picture = battleView(op, cam);
    assert.equal(picture.incoming, null);
    assert.equal(picture.combined.airTracks[0].kind, kind);
    // A fast jet is still outside the kill zone when first tracked: the battery holds fire.
    while (!op.combined.intercepts.length && op.time < j.at) {
      op.time++;
      defendAirspace(op);
    }
    const shot = op.combined.intercepts[0],
      hit = flights(op, shot.at + 1, [j])[0];
    assert.deepEqual([shot.tx, shot.ty, shot.tz], [hit.x, hit.y, hit.z]);
    assert.ok(radar.aaReady > op.time);
    op.time++;
    defendAirspace(op);
    assert.equal(op.incoming, null);
    assert.equal(op.combined.stats.intercepts, 1);
    const [exit] = op.storm.exits;
    assert.equal(flights(op, op.time)[0].x, hit.x);
    assert.ok(flights(op, op.time + 0.9)[0].y < hit.y);
    assert.deepEqual(flights(op, exit.loss.end), []);
    const [w] = op.combined.airWrecks;
    assert.equal(w.at, exit.loss.end);
    assert.deepEqual(battleView(op, cam).combined.airWrecks, []);
    const fires = [],
      shots = [];
    fieldEffects(
      op,
      { span: 300 },
      batch(),
      w.at + 0.1,
      groundFor(op.impacts).height,
      () => true,
      [],
      fires,
      [],
      shots,
    );
    assert.equal(fires[0].x, w.x);
    assert.ok(shots.some((s) => s.sample === "blast"));
    raid(op, kind, 3370, 670, 7);
    defendAirspace(op);
    assert.equal(op.combined.intercepts.length, 1, "battery cannot fire again while reloading");
  });
}

test("outer radar coverage gives warning, not a kill or cancellation after release", () => {
  const { op, radar } = lane();
  // Inside the radar ring, outside missile range, still before release.
  raid(op, "air", 2600, 670, 5);
  defendAirspace(op);
  assert.equal(op.combined.airTracks.length, 1);
  assert.equal(op.combined.intercepts.length, 0);
  raid(op, "air", 3350, 670, 2);
  defendAirspace(op);
  assert.equal(op.combined.intercepts.length, 0);
  radar.driveDamage[0] = { disabled: true };
  raid(op, "air", 3350, 670, 7);
  defendAirspace(op);
  assert.deepEqual(op.combined.airTracks, []);
  assert.equal(op.combined.intercepts.length, 0);
});

test("EW degrades aim, protects a friendly flight and fails with its emitter", () => {
  const { op, radar } = lane();
  assert.ok(op.command("jam", "F2"));
  assert.equal(op.command("jam", "G2"), false);
  assert.ok(jammed(op, { x: 2620, z: 780 }));
  assert.ok(!jammed(op, { x: 3220, z: 2010 }));
  radar.aaReady = op.time + 20;
  const j = raid(op, "heli", 2610, 780, 7);
  const x = j.points[0].x;
  op.storm.sites.push({ x: 2650, z: 780, key: "F2", destroyed: null });
  assert.ok(op.command("air", "F2", { x: 2620, z: 780 }));
  // Fast jets reach the site's 650 m ring about four seconds before release.
  op.air.at = op.time + 5;
  defendAirspace(op);
  assert.equal(j.disrupted, true);
  assert.notEqual(j.points[0].x, x);
  assert.equal(op.incoming, j);
  assert.deepEqual(op.combined.intercepts, []);
  radar.lostCars.push(0);
  op.time++;
  defendAirspace(op);
  assert.ok(!jammed(op, j));
  assert.equal(op.combined.intercepts[0].side, "red");
  assert.ok(!liveRadar(radar));
});

test("F2 armour moves under cover, reboards at its new ramp and replays player deployments", () => {
  const op = simulate([], 345, { stage: 1 }).op;
  const tank = op.blue.find((g) => g.role === "tank" && g.to === "F2");
  const x = convoyPoint(tank).x;
  assert.ok(op.command("add", "F2", "tank"));
  assert.ok(op.command("add", "F2", "flak"));
  assert.ok(op.command("jam", "F2"));
  op.advance(41);
  assert.ok(convoyPoint(tank).x < x - 30);
  const g = op.blue.find(
    (g) =>
      g.to === "F2" &&
      g.role === "line" &&
      g.bounds?.[0] &&
      !g.lostCars.includes(0) &&
      Math.abs(g.bounds[0].x - convoyPoint(g).x) > 6,
  );
  assert.ok(g);
  const p = convoyPoint(g);
  const plan = boardingPlan(g, op.time, 0, op.impacts);
  assert.ok(
    plan.members.slice(0, 8).some((m) => {
      const node = m?.returnPath?.[1].p;
      return node && Math.abs(Math.hypot(p.x - node[0], p.z - node[1]) - 5.28) < 0.01;
    }),
  );
  const again = simulate(op.combined.actions, op.time, { stage: 1 }).op;
  assert.deepEqual(again.wrecks, op.wrecks);
  assert.deepEqual(again.combined.tracks, op.combined.tracks);
  assert.deepEqual(again.combined.jammer, op.combined.jammer);
  const saved = restore(structuredClone(checkpoint({ op, cursor: 3 }))).op;
  saved.advance(3);
  op.advance(3);
  assert.deepEqual(saved.fire, op.fire);
});

test("village battle exchanges tank fire, dismounted rockets and HE against troops", () => {
  const op = simulate([], 345, { stage: 2 }).op;
  assert.ok(op.command("rockets", "G5", { x: 3093, z: 1966, laser: true }));
  op.advance(2);
  assert.ok(op.command("objective", "G5", "push"));
  const events = new Set();
  op.advance(64, () => {
    for (const shot of op.fire) if (shot.vehicle && shot.from[2] > 1700 && shot.from[2] < 2250) events.add(shot);
  });
  const shots = [...events];
  for (const side of ["red", "blue"]) assert.ok(shots.some((e) => e.side === side && e.cannon && e.hit));
  assert.ok(shots.some((e) => e.cannon && e.he));
  assert.ok(shots.some((e) => e.rocket && e.hit));
  assert.ok(shots.some((e) => e.vehicle && !e.cannon && !e.rocket && (e.hit || e.lethal)));
  assert.ok(op.wrecks.some((w) => w.role === "line"));
});

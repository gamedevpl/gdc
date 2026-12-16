import test from 'node:test';
import assert from 'node:assert/strict';
import {
  defaults,
  shieldDuel,
  weapons,
  builds,
  settings,
} from '../docs/src/entries/sword-control/equipment.js';
import {
  armTarget,
  readPad,
  armTrack,
  keypad,
  JumpInput,
  laptopHeld,
  keyboardLayout,
} from '../docs/src/entries/sword-control/input.js';
import { damageMotor, effort, recovery, impulse } from '../docs/src/entries/sword-control/motors.js';
import { ruins, arenaRadius } from '../docs/src/entries/sword-control/terrain.js';
import { dot, distance } from '../docs/src/entries/sword-control/math.js';
import { traceWidth } from '../docs/src/entries/sword-control/hud.js';
import { shieldOverlap } from '../docs/src/entries/sword-control/contacts.js';
import { clipSounds } from '../docs/src/entries/sword-control/clip-sounds.js';
import {
  Replay,
  simulate,
  exampleTape,
  example,
  roundReplay,
  landingTicks,
} from '../docs/src/entries/sword-control/replay.js';
import { Batch, knight, debris } from '../docs/src/entries/sword-control/geometry.js';
import {
  STEP,
  createGame,
  advance,
  setMode,
  trigger,
  closest,
  pose,
  sub,
  MIN_SPEED,
} from '../docs/src/entries/sword-control/model.js';

function pass(g, y = 0, duration = 0.25, extend = false) {
  g.aim = [1, y];
  advance(g, 0.45, { extend });
  const frames = Math.round(duration * 120);
  for (let i = 1; i <= frames; i++) {
    g.aim = [1 - (2 * i) / frames, y];
    advance(g, 1 / 120, { extend });
  }
  advance(g, 0.2, { extend });
}

test('sword input leaves feet in place and the rig stays connected at the limits', () => {
  const g = createGame(),
    a = g.player;
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const reach of [0, 1]) {
        const p = pose({ ...a, x, y, reach }, 0.75);
        for (const [u, v, len] of [
          [p.shoulder, p.elbow, 0.375],
          [p.hand, p.elbow, 0.375],
          [p.base, p.tip, 1.2],
        ]) {
          assert.ok(Math.abs(Math.hypot(...sub(u, v)) - len) < 1e-6);
        }
        assert.ok(p.tip[1] > 0);
      }
  pass(g);
  assert.deepEqual(a.pos, [0, 0, 0.99]);
  assert.equal(g.rival.health, 100);
  assert.equal(g.hits, 1);
});

test('same endpoints at different speeds produce a slow touch and two distinct scores', () => {
  const slow = createGame(),
    brisk = createGame(),
    fast = createGame();
  pass(slow, 0, 2.4);
  pass(brisk, 0, 0.75);
  pass(fast, 0, 0.2);
  assert.equal(slow.hits, 0);
  assert.equal(slow.last.kind, 'slow');
  assert.ok(slow.last.speed < MIN_SPEED);
  assert.equal(brisk.hits, 1);
  assert.ok(brisk.last.amount < fast.last.amount);
  assert.equal(fast.hits, 1);
  advance(fast, 3);
  assert.equal(fast.hits, 1);
});

test('the arc must intersect a contact volume and both walking and reach matter', () => {
  for (const [y, zone] of [
    [0.23, 'head'],
    [0, 'leftArm'],
    [-0.34, 'leftLeg'],
    [0.86, undefined],
  ]) {
    const g = createGame();
    pass(g, y);
    // A high pass can meet the other blade above the head.
    if (!zone) {
      assert.equal(g.hits, 0);
      if (g.last) assert.equal(g.last.material, 'steel');
    } else assert.equal(g.last?.zone, zone);
  }
  for (const [back, extend, hits] of [
    [0.2, false, 0],
    [0.2, true, 1],
    [0.6, true, 0],
  ]) {
    const g = createGame();
    advance(g, back, { z: -1 });
    pass(g, 0, 0.2, extend);
    assert.equal(g.hits, hits);
  }
});

test('walking, circling and free turns do not overwrite a held arm input', () => {
  const g = createGame();
  const aim = [...g.aim];
  advance(g, 0.6, { x: 1 });
  assert.ok(g.player.pos[0] > 0.7);
  assert.ok(g.player.yaw < -0.4);
  assert.deepEqual(g.aim, aim);
  advance(g, 1);
  g.locked = false;
  const before = g.player.pos;
  advance(g, 0.6, { turn: 1 });
  assert.ok(Math.abs(g.player.yaw - g.bearing) > 1.5);
  assert.ok(Math.hypot(...sub(before, g.player.pos)) < 1e-6);
  g.locked = true;
  advance(g, 0.7);
  assert.ok(Math.abs(g.player.yaw - g.bearing) < 1e-6);
  assert.equal(g.hits, 0);
});

test('an Arcade click plays one swing and idle time cannot trigger another', () => {
  const g = createGame();
  trigger(g);
  assert.equal(g.clip, 0);
  setMode(g, true);
  advance(g, 1);
  assert.equal(g.hits, 0);
  trigger(g);
  advance(g, 0.14);
  const clip = g.clip;
  trigger(g);
  assert.equal(g.clip, clip);
  advance(g, 3);
  assert.equal(g.hits, 1);
  assert.equal(g.clip, 0);
  setMode(g, false);
  assert.deepEqual(g.aim, [g.player.x, g.player.y]);
});

test('finite segments distinguish a crossing, a parallel offset and an endpoint', () => {
  const a = [0, 0, 0],
    b = [1, 0, 0];
  assert.equal(closest(a, b, [0.4, 1, 0], [0.4, -1, 0]).gap, 0);
  assert.equal(closest(a, b, [0.5, 1, 0], [2, 1, 0]).gap, 1);
  assert.equal(closest(a, b, [2, 0, 0], [2, 0, 0]).gap, 1);
});

test('duel resolves a crossing once and supports both end states', () => {
  const guard = createGame(true);
  guard.aim = [-0.5, 0];
  advance(guard, 2);
  assert.equal(guard.clashes, 1);
  assert.equal(guard.player.health, 100);
  const idle = createGame(true);
  // A cautious opponent now gives ground and circles between attempts.
  advance(idle, 65);
  assert.equal(idle.result, 'loss');
  assert.equal(idle.player.health, 0);
  const g = createGame(true, true);
  for (let i = 0; i < 8; i++) {
    trigger(g);
    advance(g, 0.83);
  }
  assert.equal(g.result, 'win');
  assert.equal(g.rival.health, 0);
  assert.ok(g.player.health > 0);
  const score = g.hits;
  advance(g, 4);
  assert.equal(g.hits, score);
});

test('fixed simulation ticks preserve the result at different display rates', () => {
  function run(hz) {
    const g = createGame(true);
    for (let i = 0; i < 3 * hz; i++) {
      g.aim = [i < hz ? 1 : -1, 0];
      advance(g, 1 / hz, { x: i < hz ? 1 : 0 });
    }
    return [g.hits, g.player.health, g.rival.health, g.player.pos, g.player.pose.tip];
  }
  for (const hz of [30, 60, 144]) assert.deepEqual(run(hz), run(120));
});

test('the Classic shield intercepts a contact, then leaves with its arm', () => {
  const g = createGame(true, true, true, { ...shieldDuel, active: false });
  trigger(g);
  advance(g, 105 * STEP);
  assert.equal(g.clashes, 1);
  assert.equal(g.last.shield, true);
  assert.equal(g.rival.health, 100);
  // Rim contact now holds the blade off the arm until the shield turns.
  for (let i = 0; i < 7 * 105 && g.rival.parts.leftArm; i++) {
    if (i % 88 === 0) trigger(g);
    advance(g, STEP);
  }
  assert.equal(g.last.lost, 'leftArm');
  assert.equal(g.rival.parts.leftArm, 0);
  assert.equal(g.rival.shield, false);
  assert.equal(g.rival.pose.shield, null);
  assert.deepEqual(
    g.pieces.map((p) => p.part),
    ['leftArm', 'shield'],
  );
  assert.ok(!g.rival.pose.zones.some((z) => z.part === 'leftArm'));
  assert.ok(g.rival.pose.armed);
  advance(g, 3);
  assert.ok(g.player.health < 100);
  assert.ok(g.pieces.every((p) => p.landed));
});

test('head damage accumulates independently and ends a round before global HP runs out', () => {
  const g = createGame(true, true);
  trigger(g, 0.23);
  advance(g, 0.85);
  assert.equal(g.last.zone, 'head');
  assert.ok(g.rival.parts.head > 0 && g.rival.parts.head < 32);
  assert.ok(g.rival.health > 60);
  trigger(g, 0.23);
  advance(g, 0.85);
  assert.equal(g.reason, 'head');
  assert.equal(g.result, 'win');
  assert.deepEqual(
    g.pieces.map((p) => p.part),
    ['head', 'weapon'],
  );
  assert.ok(!g.rival.pose.armed);
  advance(g, 2);
  assert.equal(g.rival.down, 1);
  assert.ok(g.pieces.every((p) => p.landed));
});

test('the missing leg leaves a single support with slower movement and a hopping gait', () => {
  const g = createGame(false);
  pass(g, -0.34);
  assert.equal(g.last.lost, 'leftLeg');
  assert.deepEqual(Object.keys(g.rival.pose.legs), ['rightLeg']);
  const baseline = createGame(false, false, true, { moving: true });
  g.moving = true;
  const start = g.rival.pos;
  advance(g, 0.45);
  advance(baseline, 0.45);
  assert.ok(Math.hypot(...sub(start, g.rival.pos)) < Math.hypot(...sub([0, 0, -0.99], baseline.rival.pos)));
  assert.ok(g.rival.pose.legs.rightLeg.foot[1] > 0.11);
});

test('a moving rival can register contact when the player holds still', () => {
  for (const moving of [false, true]) {
    const g = createGame(false, false, true, { moving });
    g.player.pos[2] += 0.79;
    g.player.x = -0.4;
    g.player.y = 0;
    g.aim = [-0.4, 0];
    g.player.pose = pose(g.player, 0);
    advance(g, 0.95);
    assert.deepEqual(g.aim, [-0.4, 0]);
    assert.deepEqual(g.player.pos, [0, 0, 1.78]);
    // The moving volume displaces the hand despite the constant command.
    if (moving) assert.ok(g.player.speed > 0.1);
    else assert.ok(g.player.speed < 0.1);
    assert.equal(g.hits, moving ? 1 : 0);
    if (moving) assert.ok(g.last.speed > MIN_SPEED);
  }
});

test('the four-cut demo disarms the rival and finishes at full power upside down', () => {
  const demo = example('combo');
  const replay = roundReplay(demo.tape, demo.duel, demo.gear, null, demo.finishAt);
  assert.deepEqual(demo.gear, defaults);
  assert.equal(demo.finishAt, demo.invertedAt);
  replay.invertedFrame();
  const g = replay.game;
  assert.equal(replay.frame, demo.finishAt);
  assert.equal(g.result, 'win');
  assert.equal(g.hits, 4);
  assert.equal(g.clashes, 0);
  assert.equal(g.rival.parts.rightArm, 0);
  assert.equal(g.last.lost, 'head');
  assert.equal(g.last.face, 'edge');
  assert.equal(g.last.might, 100);
  assert.ok(g.player.lift > 0.6 && g.player.pose.bodyUp[1] < -0.99);
  replay.seek(replay.tape.length);
  assert.equal(g.player.lift, 0);
  assert.equal(g.player.flip, 0);
});

test('the boar counter replays one steel clash, four clean hits and a full-power KO', () => {
  const demo = example('counter');
  const replay = roundReplay(demo.tape, demo.duel, demo.gear, null, demo.finishAt);
  assert.equal(demo.finishAt, 391);
  const g = replay.game;
  const hp = [g.player.health];
  let contactTicks = 0;
  let previous = g.last;
  for (let i = 1; i <= replay.finishAt; i++) {
    replay.seek(i, true);
    if (!g.freeze && (g.player.contact || g.rival.contact)) contactTicks++;
    if (g.last === previous) continue;
    previous = g.last;
    if (g.last.kind === 'clash') {
      assert.equal(g.last.material, 'steel');
      assert.deepEqual(g.sounds, ['parry']);
    } else {
      assert.equal(g.last.kind, 'hurt');
      assert.equal(g.last.face, 'edge');
      hp.push(g.player.health);
    }
  }
  assert.ok(contactTicks < 30);
  assert.deepEqual(hp, [100, 72, 42, 13, 0]);
  assert.equal(g.clashes, 1);
  assert.equal(g.hits, 0);
  assert.equal(g.result, 'loss');
  assert.equal(g.reason, 'ko');
  assert.equal(g.last.critical, true);
  assert.equal(replay.actor, g.rival);
  assert.equal(replay.strongest.power, 100);
  assert.equal(replay.actor.latest.impact.power, 100);
  assert.equal(g.trace.at(-1).power, 100);
  assert.deepEqual(armTrack(replay).at(-1).aim, replay.tape[replay.frame - 1].rival.aim);
  assert.ok(replay.sounds.includes('bluntHit'));
  assert.equal(g.last.might, 100);
  assert.ok(Object.values(g.player.parts).every((v) => v > 0));
  assert.deepEqual(
    g.pieces.map((p) => p.part),
    ['weapon', 'shield'],
  );
  assert.ok(g.player.pose.head[1] > 1);
  replay.seek(replay.tape.length, true);
  demo.seek(demo.tape.length);
  assert.ok(replay.sounds.includes('armourLand'));
  assert.ok(g.player.pose.head[1] < 0.3 && g.player.pose.chest[1] < 0.3);
  assert.deepEqual(g.rival.pose.tip, demo.game.rival.pose.tip);
  assert.deepEqual(g.player.pose.head, demo.game.player.pose.head);
  const batch = new Batch();
  debris(batch, g);
  const y = batch.data.slice(0, batch.size).filter((_, i) => i % 7 === 1);
  assert.ok(Math.max(...y) < 0.35 && Math.min(...y) >= 0);
});

test('immediate and delayed exports reproduce the same finish, sounds and landing', () => {
  const full = example('finish');
  assert.equal(full.finishAt, 240);
  assert.equal(full.frame, 0);
  const atContact = full.tape.slice(0, full.finishAt);
  const immediate = roundReplay(atContact, true, shieldDuel, null, full.finishAt);
  const late = roundReplay(full.tape, true, shieldDuel, null, full.finishAt);
  assert.equal(atContact.length, full.finishAt);
  assert.equal(immediate.tape.length, full.finishAt + landingTicks);
  assert.equal(immediate.finishStart, 0);
  immediate.seek(full.finishAt - 1);
  assert.equal(immediate.game.result, null);
  immediate.seek(full.finishAt, true);
  assert.equal(immediate.game.reason, 'head');
  assert.deepEqual(immediate.sounds, ['helmBreak']);
  immediate.playFinish();
  immediate.update(2 * STEP * immediate.tape.length);
  late.seek(late.tape.length, true);
  assert.equal(immediate.playing, false);
  assert.deepEqual(immediate.sounds, late.sounds);
  assert.equal(immediate.sounds.filter((x) => x === 'helmBreak').length, 1);
  assert.ok(immediate.sounds.includes('armourLand'));
  assert.ok(immediate.sounds.every((id) => clipSounds[id]));
  const landedPieces = (r) => r.game.pieces.map(({ part, p, angle, landed }) => ({ part, p, angle, landed }));
  assert.deepEqual(landedPieces(immediate), landedPieces(late));
  assert.ok(immediate.game.pieces.every((p) => p.landed));
  assert.equal(full.frame, 0);
  assert.equal(full.game.result, null);
});

test('long losses retain the full round and replay only the last four seconds before the finish', () => {
  const tape = Array.from({ length: 3000 }, () => ({
    aim: [0.13, 0.74],
    locked: true,
    attack: null,
    arcade: true,
  }));
  const full = new Replay(tape, true, shieldDuel);
  full.seek(tape.length);
  assert.equal(full.game.result, 'loss');
  const clip = roundReplay(tape, true, shieldDuel, null, full.finishAt);
  clip.playFinish();
  assert.ok(clip.frame > 0);
  assert.equal(clip.frame, full.finishAt - 480);
  assert.deepEqual(clip.sounds, []);
  clip.update(8);
  assert.equal(clip.frame, full.finishAt);
  assert.equal(clip.game.result, 'loss');
  assert.equal(clip.game.reason, full.game.reason);
  clip.seek(0);
  assert.equal(clip.game.result, null);
  assert.equal(clip.finishAt, full.finishAt);
});

test('a replay can seek, rewind and change the outcome with one change of equipment', () => {
  const g = createGame(true, true, true, shieldDuel);
  const tape = Array.from({ length: 1500 }, (_, i) => ({
    arcade: true,
    locked: true,
    aim: g.aim,
    attack: i % 100 === 0 ? 0 : null,
  }));
  for (const input of tape) simulate(g, input);
  const replay = new Replay(tape, true, shieldDuel);
  replay.firstContact();
  assert.ok(replay.game.last.shield);
  const at = replay.frame;
  replay.firstContact(1);
  assert.equal(replay.frame, at + 120);
  replay.seek(tape.length);
  assert.equal(replay.game.result, 'win');
  replay.seek(20);
  assert.equal(replay.game.clashes, 0);
  replay.seek(tape.length);
  assert.deepEqual(replay.game.player.parts, g.player.parts);
  assert.deepEqual(
    replay.game.pieces.map((p) => p.p),
    g.pieces.map((p) => p.p),
  );
  const alternative = new Replay(tape, true, { ...shieldDuel, guard: false });
  alternative.firstContact();
  assert.equal(alternative.game.last.kind, 'hit');
  assert.equal(g.first.kind, 'clash');
});

test('the same trajectory misses the smaller build and each loadout has its own reach', () => {
  const lengths = new Set();
  for (const weapon of Object.keys(weapons)) {
    const g = createGame(false, false, true, { weapon });
    const p = g.player.pose;
    lengths.add(Math.hypot(...sub(p.tip, p.hand)).toFixed(2));
  }
  assert.equal(lengths.size, 4);
  for (const build of ['squire', 'knight']) {
    const g = createGame(false, false, true, { build });
    pass(g, 0.23);
    assert.equal(g.hits, build === 'squire' ? 0 : 1);
  }
  const bad = settings(new URLSearchParams('enemy=constructor&build=unknown&shield=0'));
  assert.deepEqual(bad, { ...defaults, shield: false });
});

test('the sword arm can be lost separately and the surviving arm remains controllable', () => {
  const g = createGame(false);
  g.aim = [-1, 0];
  advance(g, 0.45);
  g.aim = [1, 0];
  advance(g, 0.45);
  assert.equal(g.rival.parts.rightArm, 0);
  assert.equal(g.rival.pose.armed, false);
  assert.deepEqual(
    g.pieces.map((p) => p.part),
    ['rightArm', 'weapon'],
  );
  const before = pose({ ...g.rival, x: -0.8 }, 0);
  const after = pose({ ...g.rival, x: 0.8 }, 0);
  assert.ok(Math.hypot(...sub(before.fist, after.fist)) > 0.5);
});

test('opponent selection is bounded, explicit, and leaves practice one-on-one', () => {
  for (const [query, n] of [
    ['', 1],
    ['opponents=2', 2],
    ['opponents=3', 3],
    ['opponents=-1', 1],
    ['opponents=4', 1],
    ['opponents=abc', 1],
  ]) {
    const gear = settings(new URLSearchParams(query));
    assert.equal(gear.opponents, n);
    const game = createGame(true, false, true, gear);
    assert.equal(new Set(game.rivals).size, n);
    assert.equal(new Set(game.rivals.map((r) => r.pos.join(','))).size, n);
    assert.equal(createGame(false, false, true, gear).rivals.length, 1);
  }
});

test('both rigs keep the shared handle and left arm capsule together through motion and contacts', () => {
  for (const active of [false, true]) {
    const g = createGame(false, false, false, {
      ...defaults,
      active,
      weapon: 'axe',
      shield: false,
      enemy: 'axe',
    });
    for (let i = 0; i < 330; i++) {
      g.aim = [Math.cos(i * 0.058), Math.sin(i * 0.058)];
      advance(g, STEP, { extend: true, jump: i === 150, flip: i === 169 });
      for (const a of g.actors) {
        const p = a.pose;
        if (!a.health || !a.parts.leftArm || !p.armed || a.motor?.leftArm.signal < 0.7) continue;
        assert.ok(p.grip > 0.2);
        const offset = sub(p.hand, p.fist);
        assert.ok(Math.abs(distance(p.hand, p.fist) - p.grip) < 0.004);
        assert.ok(Math.abs(dot(offset, p.dir) - p.grip) < 0.004);
        const forearm = p.zones.filter((z) => z.part === 'leftArm').at(-1);
        assert.deepEqual(forearm.q, p.fist);
      }
    }
  }
});

test('shield, stowing, independent controls and an interrupted arm release the second grip', () => {
  const g = createGame(false, false, true, { ...defaults, weapon: 'axe', shield: false });
  const a = g.player;
  assert.ok(a.pose.grip);
  advance(g, 0.12, { off: [-1, 1] });
  assert.equal(a.pose.grip, 0);
  advance(g, 0.31);
  assert.ok(a.pose.grip);
  advance(g, 0.13, { stowed: true });
  assert.equal(a.pose.grip, 0);
  a.shield = true;
  advance(g, STEP);
  assert.ok(a.pose.shield && !a.pose.grip);
  a.shield = false;
  a.motor.leftArm.signal = 0;
  a.motor.leftArm.delay = 0.2;
  advance(g, STEP);
  assert.equal(a.pose.grip, 0);
  a.parts.leftArm = 0;
  advance(g, 0.5);
  assert.equal(a.pose.grip, 0);
  assert.ok(!a.pose.zones.some((z) => z.part === 'leftArm'));
});

test('free hands move relative to both shoulders with gait and balance', () => {
  const g = createGame(false, false, true, { ...defaults, shield: false });
  for (const a of g.actors) {
    const wrist = () => {
      // Let the active motors settle on each new target.
      for (let i = 0; i < 36; i++) a.pose = pose(a, 0.2, STEP);
      return sub(a.pose.fist, a.pose.left);
    };
    const idle = wrist();
    a.gait = Math.PI / 2;
    a.run = 1;
    const first = wrist();
    a.gait = -Math.PI / 2;
    const second = wrist();
    assert.ok(distance(first, second) > 0.26);
    a.run = 0;
    a.vx = 6;
    assert.ok(distance(wrist(), idle) > 0.2);
  }
});

test('three boars take different arcs, exchange the lead and regroup when a teammate falls', () => {
  const g = createGame(true, false, false, { ...defaults, opponents: 3 });
  advance(g, STEP);
  const old = g.formation.lead;
  const [middle, left, right] = g.rivals;
  assert.equal(old.rival, middle);
  assert.equal(left.intent, 'flank');
  assert.equal(right.intent, 'flank');
  for (let i = 0; i < 179; i++) advance(g, STEP);
  const bearing = (b) => {
    const d = sub(b.pos, g.player.pos);
    return Math.atan2(d[0], -d[2]);
  };
  assert.ok(bearing(left) < -1.6 && bearing(right) > 1.12);
  for (const b of g.rivals) for (const o of ruins) assert.ok(distance(b.pos, o.pos) >= o.r + 0.31);
  const leads = new Set([old]);
  for (let i = 0; i < 700 && !g.result; i++) {
    advance(g, STEP);
    leads.add(g.formation.lead);
  }
  assert.ok(leads.size >= 2);
  const h = createGame(true, false, false, { ...defaults, opponents: 3 });
  advance(h, STEP);
  h.formation.lead.rival.health = 0;
  advance(h, STEP);
  assert.ok(h.formation.lead.rival.health);
  h.formation.lead.rival.health = 0;
  advance(h, STEP);
  assert.equal(h.formation, null);
  assert.ok(h.rival.health);
});

test('each opponent moves in the same round and the final defeat alone triggers the result', () => {
  for (const opponents of [2, 3]) {
    const gear = { ...defaults, opponents };
    const g = createGame(true, true, true, gear);
    const initial = g.rivals.map((r) => [...r.pos]);
    const tape = [];
    const seen = new Set();
    let wins = 0;
    for (let i = 0; i < 3200 && !g.result; i++) {
      // Vary the recorded input as the group changes positions.
      const attack = [0.23, 0, -0.34][Math.floor(i / 90) % 3];
      const command = { arcade: true, locked: true, aim: [0, 0], attack };
      tape.push(command);
      simulate(g, command);
      if (i === 90) {
        for (const [n, b] of g.rivals.entries()) {
          assert.ok(distance(b.pos, initial[n]) > 0.04);
          assert.ok(b.intent);
        }
      }
      const alive = g.rivals.filter((b) => b.health);
      seen.add(alive.length);
      if (alive.length) {
        assert.equal(g.result, null);
        assert.ok(alive.includes(g.rival));
      }
      wins += g.sounds.filter((sound) => sound === 'goalWin').length;
    }
    assert.equal(g.result, 'win');
    assert.equal(seen.size, opponents + 1);
    assert.equal(wins, 0);
    const replay = roundReplay(tape, true, gear, null, tape.length);
    replay.seek(replay.tape.length, true);
    const finish = replay.game;
    assert.equal(finish.result, 'win');
    assert.ok(finish.rivals.every((b) => !b.health && b.down === 1));
    assert.equal(replay.sounds.filter((s) => s === 'goalWin').length, 1);
    replay.seek(0);
    replay.seek(tape.length);
    assert.deepEqual(
      replay.game.rivals.map((r) => r.pos),
      g.rivals.map((r) => r.pos),
    );
    assert.equal(replay.game.player.health, g.player.health);
    assert.equal(replay.game.reason, g.reason);
  }
});

test('the arena starts with the boar warrior, a hatchet and a free off hand', () => {
  const equipment = settings(new URLSearchParams());
  assert.equal(equipment.enemy, 'hatchet');
  assert.equal(equipment.guard, false);
  assert.equal(builds[equipment.build].pl, 'Człeko-dzik');
  const g = createGame(true, false, false, equipment);
  const batch = new Batch();
  for (const [actor, rival] of [
    [g.player, false],
    [g.rival, true],
  ]) {
    batch.size = 0;
    knight(batch, actor, 0, rival);
    const rest = batch.data.slice(0, batch.size);
    assert.ok(rest.length && rest.every(Number.isFinite));
    batch.size = 0;
    knight(batch, actor, 0.35, rival);
    assert.ok(batch.data.subarray(0, batch.size).some((v, i) => Math.abs(v - rest[i]) > 0.01));
  }
});
test('the fallen torso no longer stretches to the detached head in a finish replay', () => {
  const replay = example('finish');
  replay.seek(replay.tape.length);
  const { rival, time } = replay.game;
  assert.equal(replay.game.reason, 'head');
  const batch = new Batch();
  knight(batch, rival, time, true);
  const fallen = batch.data.slice(0, batch.size);
  batch.size = 0;
  const pose = { ...rival.pose, head: [0, 10, 0] };
  knight(batch, { ...rival, pose }, time, true);
  assert.equal(batch.size, fallen.length);
  assert.ok(fallen.every((value, i) => value === batch.data[i]));
});

test('all build, weapon and shield combinations yield finite mesh vertices in motion', () => {
  const batch = new Batch();
  for (const build of Object.keys(builds))
    for (const enemy of Object.keys(weapons))
      for (const guard of [true, false]) {
        const g = createGame(true, true, true, { ...defaults, enemy, guard, build });
        for (let i = 0; i < 4; i++) {
          trigger(g, [0, -0.34, 0.23, 0][i]);
          advance(g, 0.84);
          batch.size = 0;
          knight(batch, g.rival, g.time, true);
          debris(batch, g);
          assert.ok(batch.data.subarray(0, batch.size).every(Number.isFinite));
        }
      }
});

test('an active arm loses signal, hangs loose, then regains control with lower strength', () => {
  const g = createGame(false, true, true, { ...defaults, guard: false });
  const b = g.rival;
  trigger(g);
  advance(g, 0.5);
  assert.equal(g.first.effect, 'offline');
  assert.equal(g.first.zone, 'leftArm');
  assert.ok(b.parts.leftArm > 0);
  assert.equal(b.motor.leftArm.signal, 0);
  const force = b.motor.leftArm.strength;
  assert.ok(force > 0 && force < 0.6);
  assert.equal(effort(b, 'leftArm'), 0);
  assert.equal(effort(b, 'rightArm'), 1);
  assert.ok(b.rig.balance < 0.9);
  advance(g, 0.8);
  assert.ok(b.pose.fist[1] < 0.7);
  assert.ok(b.pose.zones.some((z) => z.part === 'leftArm' && z.q === b.pose.fist));
  advance(g, 1.3);
  assert.equal(b.motor.leftArm.signal, 1);
  assert.equal(effort(b, 'leftArm'), force);
  assert.ok(b.pose.fist[1] > 0.75);
  assert.ok(b.rig.balance > 0.99);
  const pos = b.pos;
  advance(g, 2);
  assert.ok(Math.hypot(...sub(pos, b.pos)) < 0.001, 'the recovery step must come to a stop');
});

test('weakness and a brief loss of control are independent and localized', () => {
  const a = createGame(false, false, true, defaults).player;
  a.parts.rightArm -= 11;
  assert.equal(damageMotor(a, 'rightArm', 11), 'weak');
  assert.equal(a.motor.rightArm.signal, 1);
  assert.ok(effort(a, 'rightArm') < 1);
  recovery(a, 0.05);
  a.parts.rightArm -= 10;
  assert.equal(damageMotor(a, 'rightArm', 10), 'offline');
  assert.equal(effort(a, 'rightArm'), 0);
  assert.equal(effort(a, 'leftArm'), 1);
  a.parts.rightArm = 0;
  damageMotor(a, 'rightArm', 18);
  for (let i = 0; i < 600; i++) recovery(a, STEP);
  assert.equal(a.motor.rightArm.signal, 0);
  assert.equal(effort(a, 'rightArm'), 0);
});

test('the shield recoils, the damaged arm leaves with it, and each event has its own sound', () => {
  const g = createGame(true, true, true, shieldDuel),
    sounds = [];
  let recoiled = false;
  // The stationary attacker has to wait for the recovery and reapproach.
  for (let i = 0; i < 1100; i++) {
    if (i % 88 === 0) trigger(g);
    advance(g, STEP);
    if (g.player.rig.blocked > 0) recoiled = true;
    if (g.sounds.includes('limbBreak')) {
      assert.ok(!g.sounds.includes('hitEnemy') && !g.sounds.includes('goalWin'));
      assert.equal(g.last.lost, 'leftArm');
    }
    sounds.push(...g.sounds);
  }
  assert.ok(recoiled);
  assert.equal(g.rival.pose.shield, null);
  assert.ok(!g.rival.pose.zones.some((z) => z.part === 'leftArm'));
  assert.deepEqual(
    g.pieces.map((p) => p.part),
    ['leftArm', 'shield'],
  );
  assert.deepEqual(
    sounds.filter((x) => ['limbBreak', 'armourLand'].includes(x)),
    ['limbBreak', 'armourLand'],
  );
});

test('the active body goes limp after a round, with a separate helmet cue before the result', () => {
  const g = createGame(true, true, true, shieldDuel);
  const sounds = [];
  for (let i = 0; i < 3; i++) {
    trigger(g, 0.23);
    advance(g, 100 * STEP);
    sounds.push(...g.sounds);
  }
  assert.equal(g.reason, 'head');
  assert.equal(g.result, 'win');
  advance(g, 2);
  sounds.push(...g.sounds);
  assert.ok(sounds.includes('helmBreak') && sounds.indexOf('goalWin') > sounds.indexOf('helmBreak'));
  const r = g.rival;
  assert.ok(r.pose.chest[1] < 0.31 && r.pose.hip[1] < 0.31);
  assert.ok(!r.pose.zones.some((z) => z.part === 'head'));
  assert.ok(g.pieces.every((p) => p.landed));
  assert.ok(Math.abs(Math.hypot(...sub(r.pose.chest, r.pose.hip)) - 0.42) < 0.01);
});

test('the demo re-simulates every contact and stays silent when scrubbing', () => {
  const tape = exampleTape();
  const r = new Replay(tape, true, shieldDuel);
  r.firstContact();
  assert.equal(r.game.first.effect, 'offline');
  assert.deepEqual(r.sounds, []);
  r.playing = true;
  const heard = [];
  for (let n = 0; n < tape.length && r.playing; n++) {
    r.update(1 / 60);
    heard.push(...r.sounds);
  }
  assert.equal(heard.filter((x) => x === 'limbBreak').length, 1);
  assert.ok(heard.includes('armourLand'));
  const end = r.game.rival.pose.chest;
  r.seek(60);
  r.seek(tape.length);
  assert.deepEqual(r.sounds, []);
  assert.deepEqual(r.game.rival.pose.chest, end);
  assert.equal(r.game.result, 'win');
  const classic = new Replay(tape, true, { ...shieldDuel, active: false });
  classic.firstContact();
  assert.notDeepEqual(classic.game.rival.parts, r.game.rival.parts);
  assert.ok(!classic.game.rival.rig);
});

test('laptop directions share keypad ordering, release and dual-arm selection', () => {
  const keys = new Set(['KeyW', 'KeyN', 'Digit7']);
  const mapped = laptopHeld(keys, 'digits');
  assert.deepEqual([...mapped], ['KeyW', 'Numpad0', 'Numpad7']);
  const left = keypad(mapped, true, null);
  assert.deepEqual(left, { owner: 'left', dir: [-1, 1] });
  keys.add('KeyO');
  assert.deepEqual(keypad(laptopHeld(keys, 'digits'), true, left.owner), { owner: 'left', dir: [1, 0] });
  keys.delete('KeyO');
  assert.deepEqual(keypad(laptopHeld(keys, 'digits'), true, left.owner), left);
  keys.delete('Digit7');
  assert.deepEqual(keypad(laptopHeld(keys, 'digits'), true, left.owner), { owner: null, dir: null });
  assert.deepEqual(
    [...laptopHeld(['KeyJ', 'KeyK', 'KeyL', 'Slash', 'Semicolon', 'KeyY'], 'digits')],
    ['Numpad1', 'Numpad2', 'Numpad3', 'NumpadDivide', 'KeyK', 'KeyL'],
  );
});

test('manual input can move two arms, retain keypad ownership and save a gesture without footwork', () => {
  const keys = new Set(['Numpad4']);
  const l = keypad(keys, true, null);
  assert.equal(l.owner, 'left');
  keys.add('Numpad6');
  assert.deepEqual(keypad(keys, true, l.owner), { owner: 'left', dir: [1, 0] });
  assert.equal(keypad([], true, l.owner).owner, null);
  assert.deepEqual(keypad(['Numpad5'], true, null), { owner: 'right', dir: [0, -1] });
  assert.equal(keypad(keys, false, null).owner, 'right');
  const g = createGame(false, false, true, defaults);
  const left = g.player.pose.fist,
    right = g.player.pose.hand;
  advance(g, 0.45, { off: [-1, 1] });
  assert.ok(Math.hypot(...sub(g.player.pose.fist, left)) > 0.35);
  assert.ok(Math.hypot(...sub(g.player.pose.hand, right)) < 0.1);
  const tape = Array.from({ length: 200 }, (_, i) => ({
    aim: [0.5, 0.4],
    off: [0, 1],
    extend: true,
    block: false,
    level: 0,
    x: 1,
    z: 1,
    arcade: i === 89,
  }));
  assert.equal(armTrack({ tape, frame: 190 }).length, 100);
  const [cmd] = armTrack({ tape, frame: 190 });
  assert.deepEqual(cmd, { aim: [0.5, 0.4], off: [0, 1], extend: true, block: false, level: 0 });
  assert.equal(armTrack({ tape: exampleTape(), frame: 200 }).length, 120);
});

test('gamepad, joystick and relative mouse input respect dead zones, axes and limits', () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 1 || i === 5 || i === 15 }));
  const pad = readPad({ axes: [1, -1, 0.08, 0], buttons });
  assert.equal(pad.x, 1);
  assert.equal(pad.z, 1);
  assert.ok(!pad.dir && pad.jump && pad.extend);
  const stick = readPad({ axes: [-1, -1], buttons });
  assert.deepEqual(stick.dir, [-1, 1]);
  assert.ok(stick.stow && stick.x === 1);
  const frame = { cx: 0.5, cy: 0.5, span: 500 };
  assert.deepEqual(armTarget([0.5, 0], { dx: 180, dy: -90 }, frame, 1200, 900, true), [1, 0.5]);
  assert.deepEqual(armTarget([0.5, 0], { x: 420, y: 450 }, frame, 1200, 900, false), [-1, 0]);
});

test('stowing and drawing never count as a swing or a hit', () => {
  const g = createGame(false, false, true, defaults);
  for (const stowed of [true, false]) {
    advance(g, STEP, { stowed });
    assert.equal(g.player.pose.armed, !stowed);
    assert.equal(g.player.speed, 0);
    assert.equal(g.hits, 0);
    assert.deepEqual(g.sounds, []);
    const mesh = new Batch();
    knight(mesh, g.player, g.time, false);
    assert.ok(mesh.data.subarray(0, mesh.size).every(Number.isFinite));
  }
});

test('interrupted legs reduce travel and a limp arm cannot register phantom hits', () => {
  function exercise(part, side) {
    const game = createGame(false, false, true, { ...defaults, guard: false });
    if (part) {
      game.player.parts[part] -= 25;
      damageMotor(game.player, part, 25);
    }
    game.aim = [1, 0];
    advance(game, 0.35, { x: side });
    game.aim = [-1, 0];
    advance(game, 0.38);
    return game;
  }
  const moving = exercise(null, 1),
    impaired = exercise('leftLeg', 1);
  assert.ok(impaired.player.pos[0] > 0 && impaired.player.pos[0] < moving.player.pos[0] * 0.8);
  const normal = exercise(null, 0),
    limp = exercise('rightArm', 0);
  assert.equal(normal.hits, 1);
  assert.equal(limp.hits, 0);
  assert.ok(limp.player.pose.hand[1] < normal.player.pose.hand[1] - 0.3);
  assert.ok(limp.player.pose.armed);
});

test('slow sustained pressure resists continuously, releases and never farms hits', () => {
  const r = example('press');
  r.firstContact();
  assert.equal(r.game.first.kind, 'slow');
  const start = r.frame;
  for (let i = start; i <= 380; i++) {
    r.seek(i);
    const { player: a, rival: b } = r.game;
    assert.ok(a.contact);
    assert.equal(r.game.hits, 0);
    assert.equal(b.parts.leftArm, 39);
    for (const z of b.pose.zones) {
      assert.ok(closest(a.pose.base, a.pose.tip, z.p, z.q).gap >= a.pose.radius + z.r - 0.001);
    }
    assert.ok(Math.abs(Math.hypot(...sub(a.pose.hand, a.pose.tip)) - weapons.long.length) < 0.002);
  }
  assert.ok(r.game.player.speed < 0.05);
  r.seek(r.tape.length);
  assert.equal(r.game.player.contact, null);
  assert.equal(r.game.hits, 0);
});

test('all three material pairs resolve contact, ring once and replay without damage', () => {
  for (const [id, sound] of [
    ['steel', 'parry'],
    ['shield', 'block'],
    ['shields', 'shieldClash'],
  ]) {
    const r = example(id);
    const heard = [];
    let pressure = 0;
    while (r.playing) {
      r.update(2 * STEP);
      heard.push(...r.sounds);
      const { player: a, rival: b } = r.game;
      if (a.contact) pressure++;
      if (id === 'steel') {
        assert.ok(closest(a.pose.base, a.pose.tip, b.pose.base, b.pose.tip).gap >= 0.119);
      }
      if (id === 'shields') assert.equal(shieldOverlap(a.pose.shield, b.pose.shield), null);
    }
    assert.ok(pressure > 10);
    assert.equal(r.game.first.material, id);
    assert.equal(r.game.clashes, 1);
    assert.equal(r.game.hits, 0);
    assert.deepEqual(
      heard.filter((x) => x !== 'slash'),
      [sound],
    );
    const tip = r.game.player.pose.tip;
    r.seek(0);
    r.seek(r.tape.length);
    assert.deepEqual(r.game.player.pose.tip, tip);
    assert.deepEqual(r.sounds, []);
  }
});

test('an intact target keeps resisting through the hit cooldown without taking more damage', () => {
  const g = createGame(false, false, true, { ...defaults, enemy: 'long', guard: false });
  g.aim = [1, 0];
  advance(g, 54 * STEP);
  g.aim = [-0.1, 0];
  for (let i = 0; i < 540; i++) {
    advance(g, STEP);
    const p = g.player.pose;
    for (const z of g.rival.pose.zones)
      assert.ok(closest(p.base, p.tip, z.p, z.q).gap >= p.radius + z.r - 0.003);
  }
  assert.equal(g.hits, 1);
  assert.equal(g.player.cooldown, 0);
  assert.ok(g.player.contact);
  assert.ok(g.rival.parts.leftArm > 0);
});

test('the remaining foot takes off, lands and repeats while stationary on either side', () => {
  const r = example('hop');
  r.seek(290);
  assert.equal(r.game.rival.parts.leftLeg, 0);
  assert.ok(r.game.rival.run < 0.01);
  for (const active of [true, false]) {
    for (const left of [true, false]) {
      const g = createGame(false, false, true, { ...defaults, active });
      const a = left ? g.rival : g.player;
      a.parts[left ? 'rightLeg' : 'leftLeg'] = 0;
      const key = left ? 'leftLeg' : 'rightLeg';
      let airborne = false,
        landings = 0,
        lo = 10,
        hi = 0;
      for (let i = 0; i < 300; i++) {
        advance(g, STEP);
        const y = a.pose.legs[key].foot[1];
        lo = Math.min(lo, a.pose.hip[1]);
        hi = Math.max(hi, a.pose.hip[1]);
        if (y > 0.23) airborne = true;
        if (airborne && y < 0.12) {
          airborne = false;
          landings++;
        }
      }
      assert.ok(hi - lo > 0.15);
      assert.ok(landings >= 4);
      assert.equal(a.run, 0);
    }
  }
});

test('a short tap survives hit stop, simultaneous inputs and cancellation do not queue extra jumps', () => {
  const button = new JumpInput();
  button.press('Space', false);
  button.press('pad', false);
  button.release('Space');
  assert.equal(button.consume().jump, false);
  button.release('pad', true);
  assert.equal(button.consume().jump, false);
  button.press('Space', false);
  button.release('Space');
  const g = createGame(false, false, false, defaults);
  g.freeze = STEP * 4;
  advance(g, STEP / 2, button.consume());
  assert.equal(g.player.lift, 0);
  assert.equal(button.consume().jump, false);
  advance(g, STEP * 15);
  assert.ok(g.player.lift > 0.25);
  button.press('Space', true);
  advance(g, STEP, button.consume());
  assert.ok(g.player.flip > 0);
  advance(g, 1);
  button.release('Space');
  advance(g, STEP, button.consume());
  assert.equal(g.player.lift, 0);
  assert.equal(g.player.flip, 0);
});

test('crouch only lowers the joints and hit zones, jumping retains independent movement and arm control', () => {
  for (const active of [false, true]) {
    const g = createGame(false, false, false, { ...defaults, active });
    const a = g.player;
    const initial = a.pose.head[1];
    advance(g, 0.4, { crouch: true });
    assert.ok(a.pose.head[1] < initial - 0.4);
    assert.deepEqual(a.pose.zones.find((z) => z.part === 'head').p, a.pose.head);
    assert.ok(a.pose.legs.leftLeg.foot[1] < 0.12);
    advance(g, 0.36);
    assert.ok(Math.abs(a.pose.head[1] - initial) < 0.04);
    assert.equal(a.lift, 0);
    advance(g, 0.18, { jump: true });
    assert.ok(a.pose.legs.leftLeg.foot[1] > 0.4);
    g.aim = [0.83, 0.65];
    advance(g, 0.28, { x: -1, turn: 1, flip: true });
    assert.ok(a.yaw > 0.67 && a.pos[0] < -0.43 && a.x > 0.8);
    assert.ok(a.pose.head[1] < a.pose.hip[1] && a.pose.legs.rightLeg.foot[1] > a.pose.hip[1]);
    assert.deepEqual(a.pose.zones.find((z) => z.part === 'head').p, a.pose.head);
    advance(g, 0.55);
    assert.equal(a.lift, 0);
    assert.equal(a.flip, 0);
    assert.ok(a.pose.head[1] > a.pose.hip[1] + 0.72);
    assert.ok(a.pose.legs.rightLeg.foot[1] < 0.12);
  }
});

function flipGame(active, backwards) {
  const g = createGame(false, false, false, { ...defaults, active });
  // Start on clear ground, away from both the plinth and the sparring partner.
  g.player.pos = [0, 0, 0];
  g.rival.pos = [3.5, 0, 1];
  for (const a of [g.player, g.rival]) {
    if (a.rig) a.rig.nodes = {};
    a.pose = pose(a, 0);
  }
  advance(g, STEP * 22, { jump: true });
  advance(g, STEP, { flip: true, z: backwards ? -1 : 0 });
  return g;
}

test('the arm remains steerable relative to the body throughout forward and backward flips', () => {
  for (const active of [false, true])
    for (const backwards of [false, true]) {
      const g = flipGame(active, backwards);
      const a = g.player;
      g.aim = [1, 1];
      advance(g, STEP * 31);
      assert.ok(a.flip > 0.4 && a.flip < 0.5 && a.pose.dir[0] > 0.25);
      g.aim = [-1, 1];
      advance(g, STEP * 2);
      const p = a.pose;
      assert.ok(p.bodyUp[1] < -0.99 && p.tip[1] < p.hand[1] && p.hand[1] < p.shoulder[1]);
      assert.ok(dot(p.dir, p.bodyUp) > 0.7 && dot(sub(p.hand, p.shoulder), p.bodyForward) > 0.25);
      advance(g, STEP * 22);
      assert.ok(a.flip > 0.7 && a.flip < 1 && a.pose.dir[0] < -0.2);
      assert.equal(g.clashes + g.hits, 0);
    }
});

test('the active arm trails the turn in both directions and settles smoothly on landing', () => {
  for (const backwards of [false, true]) {
    const g = flipGame(true, backwards),
      classic = flipGame(false, backwards);
    const a = g.player;
    advance(g, STEP * 15);
    advance(classic, STEP * 15);
    const elevation = (p) => dot(p.dir, p.bodyUp);
    const lag = elevation(a.pose) - elevation(classic.player.pose);
    assert.ok((backwards ? -lag : lag) > 0.07);
    for (let i = 0; i < 115; i++) {
      const before = a.pose;
      advance(g, STEP);
      const p = a.pose;
      assert.ok(p.tip[1] >= 0.039);
      assert.ok(Math.abs(distance(p.hand, p.tip) - weapons[a.weapon].length) < 0.002);
      assert.ok(Math.abs(distance(p.shoulder, p.elbow) - 0.375) < 0.002);
      assert.ok(Math.abs(distance(p.hand, p.elbow) - 0.375) < 0.002);
      if (!a.flip) assert.ok(distance(p.tip, before.tip) < 0.12);
    }
    assert.equal(a.lift, 0);
    assert.equal(a.flip, 0);
    assert.ok(Math.abs(elevation(a.pose) - elevation(classic.player.pose)) < 0.015);
  }
});

test('MAX includes a forward or backward flip with stationary arm input', () => {
  for (const active of [false, true])
    for (const backwards of [false, true]) {
      const g = flipGame(active, backwards);
      const a = g.player;
      advance(g, STEP * 85);
      assert.equal(a.vx, 0);
      assert.equal(a.vy, 0);
      assert.equal(a.flip, 0);
      assert.ok(a.latest.peak.power > 0 && a.latest.peak.power <= 100);
      assert.equal(a.latest.peak.power, Math.max(...a.latest.path.map((s) => s.power)));
      assert.equal(a.latest.impact, null);
      assert.equal(a.power, 0);
    }
});

test('MAX counts a body turn in either direction and ignores translation, crouching and jumping alone', () => {
  for (const active of [false, true]) {
    for (const input of [{}, { x: 1 }, { z: -1 }, { crouch: true }, { jump: true }]) {
      const g = createGame(false, false, false, { ...defaults, active });
      advance(g, STEP * 68, input);
      advance(g, STEP * 50);
      assert.equal(g.player.latest, null);
    }
    for (const turn of [-1, 1]) {
      const g = createGame(false, false, false, { ...defaults, active });
      advance(g, STEP * 45, { turn });
      assert.ok(g.player.latest.peak.power > 0);
      assert.equal(g.player.vx, 0);
      assert.equal(g.player.vy, 0);
    }
  }
});

test('a contact freezes the rotation peak until the turn ends', () => {
  const g = createGame(false, false, false, defaults);
  const a = g.player;
  advance(g, STEP * 22, { jump: true });
  advance(g, STEP * 20, { flip: true });
  const swing = a.latest;
  assert.ok(a.flip > 0 && swing.impact.power > 0);
  const peak = { ...swing.peak };
  assert.ok(peak.power >= swing.impact.power && peak.time <= swing.impact.time);
  advance(g, STEP * 74);
  assert.equal(a.latest, swing);
  assert.deepEqual(a.latest.peak, peak);
  assert.equal(a.flip, 0);
  assert.equal(a.followThrough, null);
  advance(g, STEP * 50, { turn: 1 });
  assert.notEqual(a.latest, swing);
  assert.ok(a.latest.peak.time > swing.impact.time);
});

test('the fixed-input example can seek to MAX and replay the same peak', () => {
  const r = example('spin');
  assert.ok(r.tape.every((c) => c.aim[0] === 0.13 && c.aim[1] === 0.74 && !c.turn));
  r.seek(102);
  assert.equal(r.game.player.latest, null);
  r.peakFrame();
  const peak = r.game.player.latest.peak;
  assert.ok(r.game.player.flip > 0 && r.game.player.flip < 1);
  assert.equal(peak.time, r.game.time);
  assert.equal(peak.power, r.strongest.power);
  assert.equal(r.playing, false);
  r.seek(r.tape.length);
  assert.equal(r.game.first, null);
  r.peakFrame();
  assert.deepEqual(r.game.player.latest.peak, peak);
  const control = new Replay(
    r.tape.map((c) => ({ ...c, flip: false })),
    false,
    r.gear,
  );
  control.seek(control.tape.length);
  assert.equal(control.game.player.latest, null);
});

test('a turning shield respects height without lifting the other fighter', () => {
  const horizontal = { p: [0, 1, 0], n: [0, 1, 0], r: 0.425 };
  const vertical = { p: [0, 1.6, 0.4], n: [0, 0, 1], r: 0.425 };
  assert.equal(shieldOverlap(horizontal, vertical), null);
  vertical.p[1] = 1.1;
  const hit = shieldOverlap(horizontal, vertical);
  assert.ok(hit.depth > 0 && hit.depth < 0.14);
  assert.equal(Math.abs(hit.normal[1]), 0);
  assert.ok(Math.abs(Math.hypot(...hit.normal) - 1) < 1e-6);
});

test('the jump example steers the arm through a full flip and replays the inverted pose', () => {
  const replay = example('jump');
  replay.seek(136);
  const a = replay.game.player;
  assert.ok(a.flip > 0.45 && a.flip < 0.55 && a.pose.dir[1] < -0.5);
  assert.ok(a.pose.tip[1] < a.pose.hand[1] && a.pose.hand[1] < a.pose.shoulder[1]);
  const { head, tip } = a.pose;
  replay.seek(replay.tape.length);
  assert.equal(replay.game.hits, 0);
  assert.equal(replay.game.clashes, 0);
  assert.equal(a.lift, 0);
  replay.seek(39);
  assert.ok(replay.game.player.crouch > 0.85);
  replay.invertedFrame();
  assert.equal(replay.frame, 136);
  assert.equal(replay.playing, false);
  assert.deepEqual(replay.game.player.pose.head, head);
  assert.deepEqual(replay.game.player.pose.tip, tip);
});

test('laptop grids keep movement, second arm and native keypad separate', () => {
  assert.equal(keyboardLayout('auto', true, false), 'right');
  assert.equal(keyboardLayout('auto', true, true), 'pad');
  assert.equal(keyboardLayout('auto', false, false), 'pad');
  assert.equal(keyboardLayout('left', true, true), 'left');
  for (const [layout, codes] of Object.entries({
    left: 'QWEASDZXC'.split('').map((k) => 'Key' + k),
    right: [...'UIOJKLM'.split('').map((k) => 'Key' + k), 'Comma', 'Period'],
  })) {
    for (const [i, code] of codes.entries()) {
      const native = 'Numpad' + '789456123'[i];
      assert.deepEqual([...laptopHeld([code], layout)], [native]);
      assert.deepEqual([...laptopHeld([native], layout)], [native]);
    }
  }
  assert.deepEqual(
    [...laptopHeld(['KeyW', 'ArrowUp', 'ArrowLeft', 'KeyJ', 'KeyL', 'KeyK', 'KeyH'], 'left')],
    ['Numpad8', 'KeyW', 'KeyA', 'KeyQ', 'KeyE', 'KeyZ', 'KeyH'],
  );
});

test('a worn helmet survives incidental contact and only a committed current swing can detach it', () => {
  for (const active of [false, true]) {
    const mild = createGame(false, false, false, { active });
    mild.rival.parts.head = 1;
    pass(mild, 0.23, 0.75);
    assert.equal(mild.last.zone, 'head');
    assert.ok(mild.last.amount > 0 && mild.last.might < 30);
    assert.equal(mild.rival.parts.head, 1);
    assert.equal(mild.result, null);
    assert.equal(mild.pieces.length, 0);
    const hard = createGame(false, false, false, { active });
    hard.rival.parts.head = 1;
    pass(hard, 0.23, 0.2);
    assert.ok(hard.last.might > 70);
    assert.equal(hard.reason, 'head');
  }
});

test('trace width follows the recorded swing score across the peak and back down', () => {
  const r = example('spin');
  r.peakFrame();
  r.seek(r.frame + 50); // Land with the whole swing still in the one-second history.
  const { path, peak } = r.game.player.latest;
  const samples = r.game.trace.filter((s) => s.time >= path[0].time && s.time <= path.at(-1).time);
  // Inspect and replay must use the same power samples, even after landing.
  assert.deepEqual(
    samples.map((s) => s.power),
    path.map((s) => s.power),
  );
  assert.equal(r.game.trace.at(-1).power, 0);
  for (const small of [false, true]) {
    const widths = path.map((s) => traceWidth(s.power, small));
    const max = Math.max(...widths);
    assert.equal(path[widths.indexOf(max)].time, peak.time);
    assert.ok(widths[0] < max && widths.at(-1) < max);
    for (let i = 1; i <= 100; i++) assert.ok(traceWidth(i, small) > traceWidth(i - 1, small));
  }
  r.seek(r.tape.length);
  assert.deepEqual(r.game.player.latest.path, path);
  r.peakFrame();
  assert.equal(r.game.trace.at(-1).power, peak.power);
  assert.equal(r.game.time, peak.time);
});

test('a recorded peak can be revisited independently of the contact frame', () => {
  const r = example('1');
  r.firstContact();
  const swing = r.game.player.latest;
  assert.ok(swing.impact.power > 0 && swing.peak.power >= swing.impact.power);
  assert.ok(swing.peak.time <= swing.impact.time);
  assert.deepEqual(swing.impact.point, r.game.first.point);
  assert.equal(swing.peak.power, Math.max(...swing.path.map((p) => p.power)));
  r.peakFrame();
  const expected = r.game.player.latest.peak;
  assert.equal(r.time, r.frame * STEP);
  assert.equal(expected.time, r.game.time);
  assert.deepEqual(r.sounds, []);
  r.seek(4);
  r.peakFrame();
  assert.deepEqual(r.game.player.latest.peak, expected);
  assert.equal(r.playing, false);
});

test('the arena supports a landing on stone and a smooth step off the other edge', () => {
  const g = createGame(false, false, false, defaults);
  let onTop = false;
  for (let i = 0; i < 320; i++) {
    const p = g.player.pos;
    advance(g, STEP, { z: -1, jump: i === 24 });
    const a = g.player;
    assert.ok(Math.hypot(...sub(a.pos, p)) < 0.04);
    assert.ok(Math.hypot(...a.pos) <= arenaRadius + 1e-7);
    if (a.floor === 0.46 && !a.lift) {
      assert.ok(a.pose.legs.leftLeg.foot[1] > 0.55);
      onTop = true;
    }
  }
  assert.ok(onTop);
  assert.equal(g.player.floor, 0);
  assert.equal(g.player.lift, 0);
});

test('columns obstruct traversal and swings, and the rival can navigate around them', () => {
  const g = createGame(false, false, false, defaults);
  let stone = false;
  for (let i = 0; i < 320; i++) {
    advance(g, STEP, { x: 1 });
    if (g.player.contact?.stone) stone = true;
    for (const o of ruins) assert.ok(Math.hypot(...sub(g.player.pos, o.pos)) >= o.r + 0.319);
  }
  assert.ok(stone);
  assert.equal(g.hits, 0);
  const d = createGame(true, false, false);
  d.player.pos = [4.5, 0, -0.62];
  d.rival.pos = [0.2, 0, -0.62];
  d.rival.yaw = Math.PI / 2;
  for (const a of [d.player, d.rival]) a.pose = pose(a, 0);
  advance(d, STEP);
  assert.equal(d.rival.intent, 'detour');
  advance(d, 3.8);
  assert.ok(d.rival.pos[0] > 2.7);
});

test('normal duel decisions can chain three distinct contacts and survive a replay rewind', () => {
  const tape = Array.from({ length: 550 }, () => ({
    arcade: false,
    aim: [1, 0],
    locked: true,
    attack: null,
  }));
  const r = new Replay(tape, true, defaults);
  const hits = [];
  let previous = null;
  for (let i = 1; i <= tape.length; i++) {
    r.seek(i, true);
    const { combo, last, rival } = r.game;
    if (last && last !== previous && last.kind === 'hurt') {
      assert.equal(rival.intent, 'combo');
      assert.equal(combo.index, hits.length);
      hits.push(last);
    }
    previous = last;
  }
  assert.equal(r.game.first.material, 'shield');
  assert.equal(hits.length, 3);
  assert.equal(r.game.player.health, 100 - hits.reduce((sum, h) => sum + h.amount, 0));
  assert.equal(r.game.combo, null);
  assert.ok(r.game.comboReady > r.game.time);
  assert.equal(r.sounds.filter((s) => s === 'playerHurt').length, 3);
  const health = r.game.player.health,
    final = r.game.last;
  r.seek(0);
  r.seek(tape.length);
  assert.equal(r.game.player.health, health);
  assert.deepEqual(r.game.last, final);
  assert.deepEqual(r.sounds, []);
});

test('a missed swing or a steel clash can open the longer counter without a scripted opponent', () => {
  for (const miss of [true, false]) {
    const g = createGame(true, false, true, defaults);
    const change = miss ? 121 : 67;
    const start = miss ? [1, -0.4] : [0.8, 1];
    for (let i = 0; i < 180 && !g.combo; i++) {
      simulate(g, {
        arcade: false,
        aim: i < change ? start : [-1, 1],
        x: miss && i < change ? 1 : 0,
        locked: true,
        attack: null,
      });
    }
    assert.equal(g.combo?.limit, 4);
    assert.equal(g.rival.intent, 'windup');
    assert.equal(g.player.health, 100);
    if (miss) {
      assert.ok(!g.last && !g.player.latest.impact);
      assert.ok(g.player.latest.peak.power >= 66);
    } else assert.equal(g.last.material, 'steel');
  }
});

test('the player can break the sequence even after its first hit', () => {
  for (const response of ['guard', 'leave', 'stagger']) {
    const g = createGame(true, false, false, defaults);
    for (let i = 0; i < 350 && g.last?.kind !== 'hurt'; i++) advance(g, STEP);
    assert.ok(g.combo);
    const hp = g.player.health;
    assert.ok(hp < 100);
    if (response === 'stagger') impulse(g.rival, 'body', g.rival.pose.right, 5);
    for (let i = 0; i < 155; i++)
      advance(g, STEP, { block: response === 'guard', z: response === 'leave' ? -1 : 0 });
    assert.equal(g.player.health, hp, response);
    assert.equal(g.combo, null, response);
    assert.ok(g.comboReady > g.time, response);
  }
});

test('practice, classic and shield loadouts stay outside the reactive boar routine', () => {
  for (const [duel, gear] of [
    [false, defaults],
    [true, { ...defaults, active: false }],
    [true, { ...defaults, guard: true }],
  ]) {
    const g = createGame(duel, false, false, gear);
    for (let i = 0; i < 360; i++) advance(g, STEP);
    assert.equal(g.combo, null);
    assert.equal(g.comboReady, 0);
  }
});

test('the opponent yields to pressure and varies the rhythm of subsequent exchanges', () => {
  const d = createGame(true, false, false, defaults);
  advance(d, 0.16, { z: 1 });
  assert.equal(d.rival.intent, 'yield');
  const g = createGame(true, false, false, defaults);
  const actions = new Set();
  for (let i = 0; i < 1800; i++) {
    advance(g, STEP);
    actions.add(g.rival.intent);
  }
  for (const kind of ['strike', 'recover', 'circle', 'feint', 'yield']) assert.ok(actions.has(kind), kind);
});

test('the rival sticks to a detour near a grazing edge and can intercept a circling player', () => {
  for (const input of [{ z: 1 }, { z: -1 }, { x: -1 }]) {
    const g = createGame(true, false, true, shieldDuel);
    let transitions = 0,
      passedObstacle = false,
      resumed = false;
    for (let frame = 0; frame < 120 * 10; frame++) {
      const previous = g.rival.intent;
      advance(g, STEP, input);
      if (previous !== g.rival.intent) transitions++;
      if (frame % 120 === 119) {
        assert.ok(transitions < 9, 'excessive changes of direction near a stone');
        transitions = 0;
      }
      if (g.rival.intent === 'detour') passedObstacle = true;
      if (passedObstacle && g.rival.intent === 'strike') resumed = true;
    }
    if (input.x) assert.ok(resumed, 'the rival never broke out of the chase');
  }
});

test('a catch step anchors the support foot, leads with either side, then restores control', () => {
  for (const side of [-1, 1]) {
    const g = createGame(false, false, false, defaults),
      a = g.player;
    advance(g, 0.25);
    const lead = side > 0 ? 'rightLeg' : 'leftLeg';
    const trail = side > 0 ? 'leftLeg' : 'rightLeg';
    const planted = a.pose.legs[trail].foot;
    impulse(a, 'body', [side, 0, 0], 4.7);
    advance(g, 0.15, { x: -side, turn: side, jump: true });
    const s = a.rig.reaction;
    assert.equal(s.lead, lead);
    assert.equal(s.phase, 'step');
    assert.equal(a.yaw, 0);
    assert.equal(a.lift, 0);
    assert.ok(a.pos[0] * side > 0.06);
    assert.ok(Math.hypot(...sub(planted, a.pose.legs[trail].foot)) < 0.005);
    assert.ok(a.pose.legs[lead].foot[1] > 0.28);
    assert.ok(a.rig.balance < 0.5);
    advance(g, 0.255);
    assert.ok(a.pose.legs[lead].foot[1] < 0.12 && a.pose.legs[trail].foot[1] > 0.18);
    advance(g, 0.8);
    assert.equal(a.rig.reaction, null);
    assert.ok(a.rig.balance > 0.99);
    const pos = a.pos;
    advance(g, 0.25, { x: -side, turn: side });
    assert.ok(side * a.yaw > 0.5 && side * (pos[0] - a.pos[0]) > 0.2);
  }
});

test('loss of balance cancels an ongoing action for either fighter', () => {
  const g = createGame(true, true, false, defaults);
  g.phase = 1.42;
  trigger(g);
  assert.ok(g.clip > 0);
  for (const a of [g.player, g.rival]) impulse(a, 'body', a.pose.right, 5);
  advance(g, 0.12, { block: true });
  assert.equal(g.phase, 0);
  assert.equal(g.clip, 0);
  assert.equal(g.rival.intent, 'step');
  assert.equal(g.player.guard, 0);
  trigger(g);
  assert.equal(g.clip, 0);
  assert.equal(g.hits, 0);
  advance(g, 0.88);
  assert.ok(g.phase > 0);
  trigger(g);
  assert.ok(g.clip > 0);
});

test('a blocked step buckles and a one-legged rig only uses its surviving foot', () => {
  const g = createGame(false, false, false, defaults),
    a = g.player;
  a.pos = [arenaRadius, 0, 0];
  a.rig.nodes = {};
  a.rig.plant = {};
  a.pose = pose(a, 0);
  impulse(a, 'body', [1, 0, 0], 4.7);
  advance(g, 0.43);
  assert.equal(a.rig.reaction.phase, 'buckle');
  assert.ok(Math.hypot(...a.pos) <= arenaRadius + 1e-6);
  assert.ok(a.pose.hip[1] < 0.61);
  for (const lost of ['leftLeg', 'rightLeg']) {
    const h = createGame(false, false, false, defaults),
      p = h.player;
    p.parts[lost] = 0;
    advance(h, 0.1);
    impulse(p, 'body', [0, 0, 1], 4.7);
    advance(h, 0.1);
    assert.notEqual(p.rig.reaction.lead, lost);
    assert.equal(p.rig.reaction.trail, undefined);
    assert.ok(!p.pose.legs[lost]);
    advance(h, 2);
    assert.equal(p.rig.reaction, null);
    assert.ok(p.pose.hip.every(Number.isFinite));
  }
});

test('a small impulse allows normal motion and an airborne catch waits for landing', () => {
  const g = createGame(false, false, false, defaults),
    a = g.player;
  impulse(a, 'body', [1, 0, 0], 1.3);
  advance(g, 0.1);
  assert.equal(a.rig.count, 0);
  advance(g, 0.16, { jump: true });
  impulse(a, 'body', [1, 0, 0], 4.7);
  advance(g, 0.16);
  assert.ok(a.lift > 0.4 && !a.rig.reaction);
  advance(g, 0.49);
  assert.ok(!a.lift && a.rig.reaction);
});

test('paired replays share inputs except roll and distinguish the actual surfaces', () => {
  for (const [one, two] of [
    ['edge', 'flat'],
    ['blade', 'back'],
  ]) {
    const a = example(one),
      b = example(two);
    const withoutRoll = ({ roll, ...cmd }) => cmd;
    assert.deepEqual(a.tape.map(withoutRoll), b.tape.map(withoutRoll));
    a.catchFrame();
    b.catchFrame();
    assert.equal(a.game.first.face, 'edge');
    assert.equal(b.game.first.face, two);
    assert.ok(a.game.first.amount > b.game.first.amount);
    assert.equal(a.game.rival.rig.reaction.phase, 'step');
    assert.equal(b.game.rival.rig.reaction.phase, 'buckle');
    assert.ok(b.game.rival.pose.hip[1] < a.game.rival.pose.hip[1] - 0.2);
    const foot = b.game.rival.pose.legs.leftLeg.foot;
    b.seek(0);
    b.catchFrame();
    assert.deepEqual(b.sounds, []);
    assert.deepEqual(b.game.rival.pose.legs.leftLeg.foot, foot);
    assert.ok(b.game.player.latest.impact && b.game.player.latest.peak.power >= b.game.first.might);
    const heard = [];
    b.seek(0);
    b.seek(b.tape.length, true);
    heard.push(...b.sounds);
    assert.equal(heard.filter((id) => id === 'catchStep').length, 1);
    assert.equal(heard.filter((id) => id === 'bluntHit').length, 1);
    assert.ok(!b.game.rival.rig.reaction);
  }
});

test('flat and poll contacts cannot detach a worn part, and a double head has two edges', () => {
  for (const id of ['flat', 'back']) {
    const r = example(id);
    r.game.rival.parts.leftArm = 1;
    while (!r.game.first && r.frame < r.tape.length) r.seek(r.frame + 1);
    assert.equal(r.game.first.face, id);
    assert.equal(r.game.rival.parts.leftArm, 1);
    assert.equal(r.game.pieces.length, 0);
  }
  for (const roll of [0, Math.PI]) {
    const g = createGame(false, false, true, { ...defaults, weapon: 'axe', guard: false });
    for (const input of example('edge').tape) simulate(g, { ...input, roll });
    assert.equal(g.first.face, 'edge');
  }
});

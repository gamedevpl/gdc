import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SIZE,
  at,
  bit,
  solid,
  arcades,
  anchored,
  linkPath,
  MAX_HEIGHT,
  neighbours,
  hash,
  harbour,
  scene,
  solve,
  maskAt,
  bridgeAxis,
  elevation,
} from '../docs/src/entries/wfc-autotiling/model.js';
import { buildScene, point, STRIDE } from '../docs/src/entries/wfc-autotiling/geometry.js';
import { route, ferryPose } from '../docs/src/entries/wfc-autotiling/ferry.js';
import { townHash, readTown } from '../docs/src/entries/wfc-autotiling/town-link.js';
import { pickFloor, pickPlane } from '../docs/src/entries/wfc-autotiling/picking.js';

const empty = () => new Uint32Array(SIZE ** 2);
const pick = (...args) => pickFloor(...args).i;
const center = at(0, 0);

test('all horizontal masks combine with above and below, without wrapping at an edge', () => {
  for (let mask = 0; mask < 64; mask++) {
    const heights = empty();
    const level = mask & 16 ? 2 : 1;
    heights[center] = solid(level + Number(Boolean(mask & 32)));
    neighbours[center].forEach((j, d) => {
      if (mask & (1 << d)) heights[j] = solid(level);
    });
    assert.equal(maskAt(heights, center, level), mask);
  }
  assert.equal(maskAt(empty().fill(solid(6)), 0, 6), 16 | 3);
});

test('one open canal cell adapts to both banks and to an obstructed channel', () => {
  for (const axis of [0, 1]) {
    const h = empty();
    const n = neighbours[center];
    h[n[axis]] = solid(3);
    h[n[axis + 2]] = solid(2);
    assert.equal(bridgeAxis(h, center), -1);
    h[n[axis + 2]] |= bit(3);
    assert.deepEqual(solve(h, 12).bridges, [{ i: center, axis }]);
    h[n[axis + 1]] = 1;
    assert.equal(bridgeAxis(h, center), -1);
    h[n[axis + 1]] = 0;
    h[center] = 1;
    assert.equal(bridgeAxis(h, center), -1);
  }
});

test('propagation repairs the starting breaks on exactly the same footprint', () => {
  const h = harbour(),
    before = h.slice();
  const local = solve(h, 690, false),
    wfc = solve(h, 690);
  assert.equal(local.seams.length, 5);
  assert.equal(local.pruned, 0);
  assert.equal(wfc.seams.length, 0);
  assert.equal(wfc.trace[0].options, 5);
  assert.ok(wfc.pruned > 0);
  assert.deepEqual(h, before);
  assert.deepEqual(wfc, solve(h, 690));
  assert.notDeepEqual(wfc.tiles, solve(h, 691).tiles);
});

test('all storeys settle, match vertically and meet horizontal colour and ridge rules', () => {
  for (let seed = 0; seed < 100; seed++) {
    const h = Uint32Array.from(empty(), (_, i) => {
      const n = hash(i + seed * 131);
      if (seed <= MAX_HEIGHT) return solid(seed);
      return seed % 2 ? n & solid(MAX_HEIGHT) : solid(n % (MAX_HEIGHT + 1));
    });
    const { columns, tiles, trace, pruned, seams } = solve(h, seed);
    assert.equal(seams.length, 0);
    assert.equal(
      tiles.length,
      h.reduce((a, b) => a + (b >>> 1).toString(2).split('1').length - 1, 0),
    );
    // Each lost possibility is counted once, at observation or propagation.
    assert.equal(
      trace.reduce((a, t) => a + t.pruned, 0),
      pruned,
    );
    assert.equal(
      trace.reduce((a, t) => a + t.options - 1, pruned),
      tiles.reduce((a, t) => a + (t.top ? 9 : 4), 0),
    );
    for (const t of tiles) {
      assert.ok(t.bits && !(t.bits & (t.bits - 1)) && trace[t.resolved]);
      assert.equal(!!(t.mask & 16), !!(h[t.i] & bit(t.level - 1)));
      assert.equal(!!(t.mask & 32), !!(h[t.i] & bit(t.level + 1)));
      assert.equal(t.paint, columns[t.i].find(Boolean).paint);
      for (const [d, j] of neighbours[t.i].entries()) {
        const other = columns[j]?.[t.level];
        assert.equal(!!(t.mask & (1 << d)), !!other);
        assert.equal(!!(t.ridges & (1 << d)), !!(t.top && other?.top));
        if (other) assert.notEqual(t.paint, other.paint);
        if (t.top && other?.top) assert.equal(t.copper, other.copper);
      }
    }
  }
});

test('shared warped edges coincide and upward edits hit a roof before the water behind it', () => {
  const h = empty(),
    sea = buildScene(solve(h, 7));
  for (let i = 0; i < h.length; i++) {
    const p = point(i, 0, 0, 0);
    assert.equal(pick(p, [0, 9, 10], sea), i);
    for (const [d, j] of neighbours[i].entries())
      if (j >= 0) {
        assert.deepEqual(point(i, 0.25, 1, 0.5, d), point(j, -0.25, 1, 0.5, (d + 2) % 4));
      }
  }
  assert.equal(pick([20, 0, 0], [0, 9, 10], sea), -1);
  h[center] = solid(3);
  const [x, y, z] = point(center, 0, elevation(3) + 0.2, 0);
  for (const eye of [
    [0, 7, 9],
    [-8, 10, 0],
    [3, 6, -6],
  ]) {
    const behind = [x + ((x - eye[0]) * y) / (eye[1] - y), 0, z + ((z - eye[2]) * y) / (eye[1] - y)];
    assert.notEqual(pick(behind, eye, sea), center);
    assert.equal(pick(behind, eye, buildScene(solve(h, 7))), center);
  }
});

test('a hole keeps the storeys above and opens a continuous arch between supported jambs', () => {
  const h = empty();
  for (let x = -2; x <= 2; x++) h[at(x, 0)] = solid(6);
  for (let x = -1; x <= 1; x++) h[at(x, 0)] &= ~bit(3);
  assert.ok(anchored(h));
  const m = solve(h, 490);
  assert.equal(m.arches.length, 1);
  assert.deepEqual(m.arches[0].run, [at(-1, 0), center, at(1, 0)]);
  assert.equal(m.columns[center][3], undefined);
  assert.equal(m.columns[center][2].top, false);
  assert.equal(m.columns[center][4].mask & 16, 0);
  assert.equal(m.columns[center][6].top, true);
  h[center] |= bit(3);
  assert.equal(solve(h, 490).arches.length, 2);
  h[at(-2, 0)] &= ~bit(3);
  h[center] &= ~bit(3);
  h[at(2, 0)] &= ~bit(3);
  assert.equal(anchored(h), false);
});

test('two chosen towers get a walkable level, keeping water and existing floors intact', () => {
  const h = empty();
  h[at(-2, 0)] = solid(14);
  h[at(2, 0)] = solid(17);
  const from = { i: at(-2, 0), level: 13 };
  const link = linkPath(h, from, at(2, 0));
  assert.deepEqual(link, [at(-1, 0), center, at(1, 0)]);
  for (const i of link) h[i] |= bit(13);
  assert.equal(h[center], bit(13));
  assert.ok(anchored(h));
  const m = solve(h, 42);
  assert.equal(m.arches.length, 1);
  assert.equal(m.heights[center], 13);
  assert.equal(m.seams.length, 0);
  assert.equal(m.bridges.length, 0);
  assert.equal(m.tiles.length, 32);
  assert.deepEqual(linkPath(h, from, at(2, 0)), []);
  assert.deepEqual(linkPath(h, from, at(-1, 1)), []);
  assert.ok(buildScene(m).vertices.every(Number.isFinite));
  assert.ok(anchored(arcades()));
  assert.equal(solve(arcades(), 690).arches.length, 3);
});

test('picking hits a chosen floor and a ray through its opening hits the house behind', () => {
  const h = empty();
  h[center] = solid(6);
  h[at(-1, 0)] = solid(6);
  h[at(0, -2)] = solid(5);
  const [x, , z] = point(center, 0, 0, 0);
  const y = elevation(2) + 0.32;
  const eye = [x, y + 0.75, z + 7.5];
  const ground = [x, 0, z - 10 * y];
  const hit = () => pickFloor(ground, eye, buildScene(solve(h, 33)));
  assert.deepEqual(hit(), { i: center, level: 3 });
  h[center] &= ~bit(3);
  assert.equal(hit().i, at(0, -2));
});

test('a corner link chooses the unobstructed route at the chosen height', () => {
  const h = empty();
  const from = { i: center, level: 4 };
  const to = at(2, 2);
  h[center] = h[to] = solid(5);
  h[at(1, 0)] = solid(4);
  h[at(0, 1)] = solid(2);
  const path = linkPath(h, from, to);
  assert.deepEqual(path, [at(0, 1), at(0, 2), at(1, 2)]);
  for (const i of path) h[i] |= bit(from.level);
  assert.ok(anchored(h));
  assert.equal(h[at(0, 1)], solid(2) | bit(4));
  assert.deepEqual(linkPath(h, { ...from, level: 6 }, to), []);
});

test('the slice selects its own plane at the map edges and at maximum height', () => {
  const eye = [3, 35, 18];
  for (const level of [0, 2, MAX_HEIGHT]) {
    for (const i of [0, SIZE - 1, center, SIZE * (SIZE - 1), SIZE ** 2 - 1]) {
      const [x, y, z] = point(i, 0, elevation(level), 0);
      const scale = y / (eye[1] - y);
      const ground = [x + (x - eye[0]) * scale, 0, z + (z - eye[2]) * scale];
      assert.deepEqual(pickPlane(ground, eye, level), { i, level });
    }
  }
});

test('garden roofs join only at equal height and interrupt ridge propagation', () => {
  const h = empty();
  const gardens = new Uint8Array(h.length);
  for (let x = -2; x <= 2; x++) h[at(x, 0)] = solid(5);
  for (let x = 0; x <= 2; x++) gardens[at(x, 0)] = 1;
  h[at(2, 0)] = solid(4);
  const m = solve(h, 123, true, gardens);
  assert.equal(m.seams.length, 0);
  assert.equal(m.columns[at(-1, 0)][5].ridges, 8);
  assert.equal(m.columns[center][5].ridges, 0);
  assert.equal(m.columns[center][5].paths, 2);
  assert.equal(m.columns[at(1, 0)][5].paths, 8);
  assert.equal(m.columns[at(2, 0)][4].paths, 0);
  for (const t of m.tiles.filter((t) => t.garden)) {
    assert.ok(t.top && !t.copper && !t.pitched);
    assert.equal(t.paint, m.columns[t.i][2].paint);
  }
});

test('the ferry detours around new quays and resumes once the canal reopens', () => {
  const { world, docks, gardens } = scene('lagoon');
  assert.ok(anchored(world));
  const straight = route(world, docks);
  assert.equal(straight.length, 7);
  assert.ok(straight.includes(center));
  assert.equal(world[center], bit(5));
  const model = solve(world, 690, true, gardens);
  const mesh = buildScene(model, false, 0, straight);
  assert.equal(model.seams.length, 0);
  assert.ok(mesh.lights.length && mesh.lights.every(Number.isFinite));
  assert.ok(mesh.staticCount < mesh.vertices.length / STRIDE);
  assert.ok(mesh.vertices.every(Number.isFinite));
  world[at(0, 2)] = 1;
  const detour = route(world, docks);
  assert.equal(detour.length, 9);
  assert.ok(!detour.includes(at(0, 2)));
  world[at(0, 2)] = 0;
  for (let x = 0; x < SIZE; x++) world[(Math.floor(SIZE / 2) + 1) * SIZE + x] = solid(4);
  assert.deepEqual(route(world, docks), []);
  world[at(0, 1)] = bit(3) | bit(4);
  assert.deepEqual(route(world, docks), []);
  world[at(0, 1)] = bit(4);
  assert.ok(route(world, docks).length);
  world[docks[0]] = 1;
  assert.deepEqual(route(world, docks), []);
});

test('the ferry turns around at the docks and rounds bends without discontinuities', () => {
  const path = [center, at(1, 0), at(1, 1)];
  assert.equal(ferryPose([], 2), null);
  const start = ferryPose(path, 0);
  assert.deepEqual(start, ferryPose(path, 6));
  assert.deepEqual(ferryPose(path, 2).slice(0, 2), ferryPose(path, 3).slice(0, 2));
  let prev = start;
  for (let tick = 1; tick <= 600; tick++) {
    const pose = ferryPose(path, tick / 100);
    assert.ok(Math.abs(Math.hypot(pose[2], pose[3]) - 1) < 1e-8);
    assert.ok(Math.hypot(pose[0] - prev[0], pose[1] - prev[1]) < 0.02);
    assert.ok(Math.hypot(pose[2] - prev[2], pose[3] - prev[3]) < 0.1);
    prev = pose;
  }
});

test('town links round-trip sparse floors and reject invalid or detached buildings', () => {
  for (const name of ['port', 'arcades', 'lagoon', 'empty']) {
    const state = { seed: 853, docks: undefined, ...scene(name) };
    state.world[0] = solid(MAX_HEIGHT);
    state.gardens[0] = 1;
    state.world[SIZE ** 2 - 1] = 1;
    assert.deepEqual(readTown(townHash(state)), state);
    state.world[0] = bit(4);
    assert.equal(readTown(townHash(state)), undefined);
  }
  for (const bad of ['', '#town1=1.2.2', '#town1=123.1.2.5', '#town1=0.1.2.0.abcde', '#town1=0.2.3.1.0'])
    assert.equal(readTown(bad), undefined);
});

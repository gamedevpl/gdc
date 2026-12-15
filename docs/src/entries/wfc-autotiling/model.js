// Each column stores a bit for the quay and a bit for each storey above it.
// Heights are derived. An empty storey can have solid neighbours on all six sides.
export const SIZE = 25;
export const MAX_HEIGHT = 17;
export const QUAY = 0.24;
export const FLOOR = 0.78;
export const elevation = (h) => (h ? QUAY + (h - 1) * FLOOR : 0);
export const bit = (level) => (level > 0 && level <= MAX_HEIGHT ? 1 << (level - 1) : 0);
export const solid = (height) => (1 << height) - 1;
export const heightOf = (column) => 32 - Math.clz32(column);
export const cell = (x, z) => (x < 0 || z < 0 || x >= SIZE || z >= SIZE ? -1 : z * SIZE + x);
const origin = SIZE >> 1;
export const at = (x, z) => cell(origin + x, origin + z);
export const sides = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
export const near = (i, d) => cell((i % SIZE) + sides[d][0], Math.floor(i / SIZE) + sides[d][1]);
export const neighbours = Array.from({ length: SIZE ** 2 }, (_, i) => sides.map((_, d) => near(i, d)));

// Preserve the original harbour's layout, colours and decoration when the board expands.
export function siteKey(i) {
  const x = (i % SIZE) - origin,
    z = Math.floor(i / SIZE) - origin;
  return Math.max(Math.abs(x), Math.abs(z)) <= 5 ? (z + 5) * 11 + x + 5 : i + 121;
}

export function harbour() {
  const world = new Uint32Array(SIZE ** 2);
  ['00013101100', '00133314310', '01346002310', '01333034410', '00121002210', '00111000100'].forEach((row, z) =>
    [...row].forEach((h, x) => (world[at(x - 5, z - 3)] = solid(Number(h)))),
  );
  return world;
}

export function arcades() {
  const world = new Uint32Array(SIZE ** 2);
  const rows = [
    '0000333333100',
    '0013410003410',
    '0124510002510',
    '0135100001431',
    '0124700006721',
    '0013400003110',
    '0012100001210',
    '0001100001100',
  ];
  rows.forEach((row, z) => [...row].forEach((h, x) => (world[at(x - 6, z - 4)] = solid(Number(h)))));
  world[at(-2, 0)] = solid(10);
  world[at(3, 0)] = solid(9);
  for (let x = -1; x < 3; x++) world[at(x, 0)] = bit(6);
  for (let x = -1; x <= 1; x++) world[at(x, -4)] &= ~bit(2);
  for (let z = 1; z <= 2; z++) world[at(-2, z)] |= bit(4);
  world[at(-2, 2)] |= bit(3);
  world[at(-2, 1)] &= ~(bit(2) | bit(3));
  return world;
}

// Coordinates in the centre of the board leave room to expand in every direction.
export function scene(name) {
  const gardens = new Uint8Array(SIZE ** 2);
  if (name === 'port') return { world: harbour(), gardens };
  if (name === 'arcades') return { world: arcades(), gardens };
  const world = new Uint32Array(SIZE ** 2);
  if (name !== 'lagoon') return { world, gardens };
  const rows = [
    '000001333310000',
    '000013555432100',
    '001345653333410',
    '012431000003310',
    '013510000000000',
    '001470000630000',
    '013333000443210',
    '123111000134310',
    '010000000011210',
    '000000000001100',
  ];
  rows.forEach((row, z) => [...row].forEach((h, x) => (world[at(x - 7, z - 5)] = solid(Number(h)))));
  world[at(-1, -3)] = solid(11);
  world[at(-4, -1)] = solid(8);
  world[at(2, 0)] = solid(8);
  for (let x = -2; x <= 1; x++) world[at(x, 0)] = bit(5);
  for (let z = -1; z <= 0; z++) world[at(4, z)] = bit(3);
  for (let x = -4; x <= -2; x++) gardens[at(x, 1)] = 1;
  for (let x = -2; x <= 1; x++) gardens[at(x, 0)] = 1;
  for (let x = 1; x <= 3; x++) gardens[at(x, -3)] = 1;
  gardens[at(4, 2)] = 1;
  return { world, gardens, docks: [at(0, 4), at(0, -2)] };
}

export function hash(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

// Bits 0..3 face +Z, +X, -Z, -X. Bits 4 and 5 are below and above.
export function maskAt(world, i, level) {
  let mask = world[i] & bit(level - 1) ? 16 : 0;
  if (world[i] & bit(level + 1)) mask |= 32;
  for (const [d, j] of neighbours[i].entries()) if (world[j] & bit(level)) mask |= 1 << d;
  return mask;
}

// Auto bridges are decorative. Real links are editable occupied cells.
export function bridgeAxis(world, i) {
  if (world[i]) return -1;
  const n = neighbours[i];
  for (const d of [0, 1]) {
    const banks = world[n[d]] & world[n[d + 2]];
    if ((banks & solid(3)) === solid(3) && !world[n[d + 1]] && !world[n[(d + 3) % 4]]) return d;
  }
  return -1;
}

// Flood from all quays through shared faces to test connectivity.
// This does not estimate material strength or loads.
export function anchored(world) {
  const visited = new Uint32Array(world.length);
  const queue = [];
  function reach(i, mask) {
    const added = world[i] & mask & ~visited[i];
    if (!added) return;
    visited[i] |= added;
    queue.push(i);
  }
  for (let i = 0; i < world.length; i++) reach(i, 1);
  while (queue.length) {
    const i = queue.pop(),
      seen = visited[i];
    reach(i, (seen << 1) | (seen >>> 1));
    for (const j of neighbours[i]) reach(j, seen);
  }
  return world.every((mask, i) => visited[i] === mask);
}

// Return new cells only, in construction order. Take the less obstructed
// of the two shortest elbow paths. An entire link is one undoable edit.
export function linkPath(world, from, to) {
  const { i, level } = from,
    layer = bit(level);
  if (level < 2 || !(world[i] & world[to] & layer) || i === to) return [];
  const dx = (to % SIZE) - (i % SIZE),
    dz = Math.floor(to / SIZE) - Math.floor(i / SIZE);
  const x = Array(Math.abs(dx)).fill(Math.sign(dx));
  const z = Array(Math.abs(dz)).fill(Math.sign(dz) * SIZE);
  function path(steps) {
    let j = i;
    return steps.map((delta) => (j += delta)).filter((k) => !(world[k] & layer));
  }
  const a = path(x.concat(z)),
    b = path(z.concat(x));
  return a.length >= b.length ? a : b;
}

// A contiguous row above an opening gets one arch from jamb to jamb.
// Sample each segment on its own deformed quad, with a shared curve parameter.
function findArches(world, tiles) {
  const arches = [];
  const claimed = new Uint32Array(world.length);
  for (const t of tiles) {
    if (t.mask & 16 || claimed[t.i] & bit(t.level)) continue;
    for (const axis of [1, 0]) {
      const wall = bit(t.level) | bit(t.level - 1);
      const left = near(t.i, axis + 2);
      if ((world[left] & wall) !== wall) continue;
      const run = [];
      let j = t.i;
      while (world[j] & bit(t.level) && !(world[j] & bit(t.level - 1))) {
        run.push(j);
        j = near(j, axis);
      }
      if ((world[j] & wall) !== wall || run.some((k) => claimed[k] & bit(t.level))) continue;
      let clearance = Infinity;
      for (const k of run) {
        claimed[k] |= bit(t.level);
        const lower = heightOf(world[k] & solid(t.level - 1));
        clearance = Math.min(clearance, elevation(t.level - 1) - elevation(lower));
      }
      const rise = Math.min(clearance * 0.66, 0.45 + 0.25 * (run.length - 1));
      arches.push({ run, axis, level: t.level, rise });
    }
  }
  return arches;
}

// Each bit is a complete module. Five plaster families, two roof profiles.
// Lower floors have no roof and only use the first five bits.
const PAINTS = 5;
const WALLS = (1 << PAINTS) - 1;
const CAPS = WALLS | (WALLS << PAINTS);
const count = (x) => {
  let n = 0;
  while (x) {
    x &= x - 1;
    n++;
  }
  return n;
};
function pick(mask, random) {
  let k = random % count(mask);
  while (k-- > 0) mask &= mask - 1;
  return mask & -mask;
}

function support(bits, vertical, joined) {
  const paints = (bits | (bits >> PAINTS)) & WALLS;
  if (vertical) return paints | (paints << PAINTS);
  // A wall colour is ruled out only when every option next door uses it.
  if (!joined) return count(paints) > 1 ? CAPS : CAPS ^ (paints | (paints << PAINTS));
  // A joined roof must also match both the height and the material of its ridge.
  let allowed = 0;
  for (const shift of [0, PAINTS]) {
    const group = (bits >> shift) & WALLS;
    if (group) allowed |= (count(group) > 1 ? WALLS : WALLS ^ group) << shift;
  }
  return allowed;
}

export function solve(world, seed, wfc = true, gardens = []) {
  const heights = Uint8Array.from(world, heightOf);
  const columns = Array.from(world, () => []);
  const tiles = [];
  const bridges = [];
  for (let i = 0; i < heights.length; i++) {
    const axis = bridgeAxis(world, i);
    if (axis >= 0) bridges.push({ i, axis });
    let previous;
    for (let level = 2; level <= heights[i]; level++) {
      if (!(world[i] & bit(level))) continue;
      const mask = maskAt(world, i, level);
      const top = heights[i] === level;
      const garden = top && !!gardens[i];
      const pitched = top && !garden;
      const tile = { i, level, top, mask, garden, pitched, ridges: 0, paths: 0, bits: pitched ? CAPS : WALLS };
      columns[i][level] = tile;
      // Share a finish along each building line, even across a carved opening.
      // Keep these paint links independent of the physical occupancy mask.
      if (previous) {
        tile.lower = previous.level;
        previous.upper = level;
      }
      previous = tile;
      tile.key = siteKey(i);
      tiles.push(tile);
    }
  }
  for (const t of tiles) {
    if (!t.top) continue;
    neighbours[t.i].forEach((j, d) => {
      const other = columns[j]?.[t.level];
      if (t.pitched && other?.pitched) t.ridges |= 1 << d;
      if (t.garden && other?.garden) t.paths |= 1 << d;
    });
  }

  const arches = findArches(world, tiles);
  for (const arch of arches)
    arch.run.forEach((i, k) => {
      columns[i][arch.level].arch = { axis: arch.axis, length: arch.run.length, segment: k, rise: arch.rise };
    });
  const trace = [];
  let pruned = 0;
  if (wfc) {
    function reduce(source, other, vertical) {
      if (!other) return;
      const next = other.bits & support(source.bits, vertical, source.pitched && other.pitched);
      if (next === other.bits) return;
      if (!next) throw Error('Contradiction in harbour tile rules');
      pruned += count(other.bits) - count(next);
      moveDomain(other, next);
      if (count(next) === 1) other.resolved = trace.length;
      queue.push(other);
    }
    const queue = [];
    // Uniform weights make log2(popcount) the entropy. Break ties in a
    // stable seeded order, so a change on another island cannot reshuffle us.
    const order = (t) => hash(seed * 31337 + t.key * 11 + t.level);
    const sorted = [...tiles].sort((a, b) => order(a) - order(b));
    // Each entropy bucket is a bitset indexed by the seeded tie-break
    // order. A reduction moves one bit instead of rescanning every floor.
    const buckets = Array.from({ length: 11 }, () => new Uint32Array(Math.ceil(sorted.length / 32)));
    sorted.forEach((t, index) => {
      t.rank = index;
      buckets[count(t.bits)][index >>> 5] |= 1 << (index & 31);
    });
    function moveDomain(t, next) {
      const word = t.rank >>> 5,
        flag = 1 << (t.rank & 31);
      buckets[count(t.bits)][word] &= ~flag;
      t.bits = next;
      if (count(next) > 1) buckets[count(next)][word] |= flag;
    }
    function lowest() {
      for (let n = 2; n < buckets.length; n++) {
        const words = buckets[n];
        for (let i = 0; i < words.length; i++) {
          const word = words[i];
          if (word) return sorted[32 * i + 31 - Math.clz32(word & -word)];
        }
      }
    }
    while (true) {
      const chosen = lowest();
      if (!chosen) break;
      const min = count(chosen.bits);
      moveDomain(chosen, pick(chosen.bits, hash(order(chosen) ^ 7193)));
      chosen.resolved = trace.length;
      const before = pruned;
      queue.push(chosen);
      while (queue.length) {
        const t = queue.pop();
        reduce(t, columns[t.i][t.lower], true);
        reduce(t, columns[t.i][t.upper], true);
        for (const j of neighbours[t.i]) reduce(t, columns[j]?.[t.level], false);
      }
      trace.push({ i: chosen.i, level: chosen.level, options: min, pruned: pruned - before });
    }
  } else {
    // Same geometry, independently picked colours per column and roof profiles.
    for (const t of tiles) {
      const n = hash(seed * 31337 + t.key);
      t.bits = 1 << ((n % PAINTS) + (t.pitched && n & 256 ? PAINTS : 0));
    }
  }

  const seams = [];
  for (const t of tiles) {
    t.paint = Math.log2(t.bits) % PAINTS;
    t.copper = t.bits > WALLS;
    if (!t.top) continue;
    for (const d of [0, 1]) {
      if (!(t.ridges & (1 << d))) continue;
      const other = columns[near(t.i, d)][t.level];
      if (t.copper !== other.bits > WALLS) seams.push({ i: t.i, d, level: t.level });
    }
  }
  return { world, heights, tiles, columns, bridges, arches, trace, pruned, seams };
}

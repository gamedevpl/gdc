import { farmParts, isFarm } from "./crossroads.js";
import { surface, debris } from "./damage.js";
import { height, worldGeometry } from "./landscape.js";
import { convoyPoint, distance } from "./routes.js";
const { abs, min, max, floor, ceil, hypot } = Math;
// A terrain tile stores sight and shoulder clearance separately. Only
// tiles actually visited by a route or a sight line are rasterised.
const size = 16,
  step = 0.4,
  n = 40;
const key = (x, z) => x + z * 65536;
const tile = (x, z) => key(floor(x / size), floor(z / size));
const cell = (x, z) => floor(x / step) - n * floor(x / size) + n * (floor(z / step) - n * floor(z / size));
// Keep the material of the obstacle that actually won the height test.
const surfaces = [null, "wood", "earth", "stone", "steel"];
function material(o) {
  if (o.type === "tree" || o.type === "log" || o.kind === 18 || o.kind === 17.8) return 1;
  if (o.kind === 10 || o.type === "hull") return 4;
  if (o.type === "bank" || o.type === "barricade" || (o.kind >= 1 && o.kind < 2)) return 2;
  if (o.type === "cover" && o.shape !== "pad") return 1;
  return 3;
}
let index;
function objects() {
  if (index) return index;
  index = new Map();
  function insert(o) {
    const r = hypot(o.w, o.d) + 0.65;
    for (let i = floor((o.x - r) / size); i <= floor((o.x + r) / size); i++)
      for (let j = floor((o.z - r) / size); j <= floor((o.z + r) / size); j++) {
        const k = key(i, j);
        if (!index.has(k)) index.set(k, []);
        index.get(k).push(o);
      }
  }
  const scene = worldGeometry(),
    parts = new Map();
  for (const [, , , , house] of scene.lots) for (let i = house.first; i < house.end; i += 16) parts.set(i, house);
  for (const [x, y, z, h] of scene.trees)
    insert({ x, z, top: y + h * 0.86, c: 1, s: 0, w: 0.13, d: 0.13, radius: 10 - 0.14 * h, type: "tree" });
  for (const batch of [scene.objects, scene.cover]) {
    for (const [shape, data] of Object.entries(batch))
      for (let i = 0; i < data.length; i += 16) {
        const x = data[i + 3],
          z = data[i + 11],
          y = data[i + 7];
        const half = (abs(data[i + 1]) + abs(data[i + 5]) + abs(data[i + 9])) * 0.5;
        const ground = height(x, z);
        if (y + half < ground + 0.32 || y - half > ground + 1.86) continue;
        // Project the instance onto its longest horizontal axis, including
        // horizontal timbers which are modelled along the local Y axis.
        let c = 1,
          s = 0,
          longest = 0;
        for (let j = i; j < i + 12; j += 4) {
          const len = hypot(data[j], data[j + 2]);
          if (len > longest) {
            longest = len;
            c = data[j] / len;
            s = data[j + 2] / len;
          }
        }
        let w = 0,
          d = 0;
        for (let j = i; j < i + 12; j += 4) {
          w += abs(c * data[j] + s * data[j + 2]) * 0.5;
          d += abs(c * data[j + 2] - s * data[j]) * 0.5;
        }
        const breakable = batch === scene.cover;
        insert({
          x,
          z,
          c,
          s,
          w,
          d,
          top: y + half,
          kind: data[i + 15],
          shape,
          house: !breakable && shape === "box" ? parts.get(i) : null,
          radius: breakable ? 5.4 : 0,
          type: breakable ? "cover" : w > 4 ? "house" : shape,
        });
      }
  }
  return index;
}
const EMPTY_TILE = { walk: new Uint8Array(n * n), tops: new Float32Array(n * n), empty: true };
const fields = new WeakMap();
export function groundFor(impacts) {
  if (!fields.has(impacts)) fields.set(impacts, new Ground(impacts));
  return fields.get(impacts);
}
export class Ground {
  constructor(impacts = []) {
    this.impacts = impacts;
    this.tiles = new Map();
    this.version = -1;
    this.wrecks = [];
    this.refresh();
    this.parked = new Map();
  }
  configure(combined) {
    this.combined = combined;
    this.rooms = farmParts(this.height);
    this.farmLost = [...this.damage.broken].some(isFarm);
    this.tiles.clear();
    this.lastKey = null;
  }
  refresh() {
    if (this.version === this.impacts.length) return;
    // Damage is append-only. A new blast can scatter rubble or fell a tree
    // into neighbouring tiles, but never changes a path kilometres away.
    if (this.version < 0 || this.version > this.impacts.length) this.tiles.clear();
    else
      for (let i = this.version; i < this.impacts.length; i++)
        for (const p of this.impacts[i].points) {
          const k = tile(p.x, p.z);
          for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) this.tiles.delete(k + x + z * 65536);
        }
    this.version = this.impacts.length;
    this.lastKey = null;
    this._smokeCache = null;
    const allPts = [];
    const impactBins = new Map();
    for (let i = 0; i < this.impacts.length; i++) {
      const pts = this.impacts[i].points;
      for (let j = 0; j < pts.length; j++) {
        const p = pts[j];
        allPts.push(p);
        for (let dx = -1; dx <= 1; dx++)
          for (let dz = -1; dz <= 1; dz++) {
            const bk = key(floor(p.x / size) + dx, floor(p.z / size) + dz);
            let list = impactBins.get(bk);
            if (!list) impactBins.set(bk, (list = []));
            list.push(p);
          }
      }
    }
    this.impactBins = impactBins;
    this.height = surface(allPts);
    this.damage = debris(this.impacts, this.height);
    if (this.combined) this.farmLost = [...this.damage.broken].some(isFarm);
    this.rubble = new Map();
    for (const h of this.damage.blocks) {
      for (let x = floor((h.x - 5) / size); x <= floor((h.x + 5) / size); x++)
        for (let z = floor((h.z - 5) / size); z <= floor((h.z + 5) / size); z++) {
          const k = key(x, z);
          if (!this.rubble.has(k)) this.rubble.set(k, []);
          this.rubble.get(k).push(h);
        }
    }
  }
  wreck(w) {
    this.wrecks.push({
      type: "hull",
      x: w.x,
      z: w.z,
      w: 3.18,
      d: 1.55,
      top: this.height(w.x, w.z) + 1.78,
      c: Math.cos(w.yaw),
      s: -Math.sin(w.yaw),
    });
    this.invalidate([w]);
  }
  foot(x, z) {
    const y = this.height(x, z),
      h = this.top(x, z);
    return h > y && h < y + (this.combined ? 0.56 : 0.37) ? h : y;
  }
  park(g) {
    const hulls = [];
    for (let i = 0; i < ceil(g.seats / 8); i++) {
      if (g.lostCars?.includes(i)) continue;
      const { x, z, yaw } = convoyPoint(g, 0, i);
      hulls.push({ x, z, type: "hull", c: Math.cos(yaw), s: -Math.sin(yaw), w: 3.26, d: 1.47, top: this.height(x, z) + 2.05 });
    }
    this.parked.set(g, hulls);
    this.invalidate(hulls);
  }
  leave(g) {
    const hulls = this.parked.get(g);
    if (!hulls) return;
    this.parked.delete(g);
    this.invalidate(hulls);
  }
  invalidate(hulls) {
    this.lastKey = null;
    for (const { x, z } of hulls)
      for (const dx of [-5, 5]) for (const dz of [-5, 5]) this.tiles.delete(tile(x + dx, z + dz));
  }
  raster(x, z) {
    const k = tile(x, z);
    if (this.version !== this.impacts.length) this.refresh();
    if (this.lastKey === k) return this.lastTile;
    this.lastKey = k;
    const cached = this.tiles.get(k);
    if (cached) return (this.lastTile = cached);
    const a = floor(x / size) * size,
      b = floor(z / size) * size;
    const shapes = [...(objects().get(k) ?? [])];
    if (this.combined && !this.farmLost) {
      for (const h of this.rooms)
        if (
          abs(h.x - a - size / 2) < size / 2 + 12 &&
          abs(h.z - b - size / 2) < size / 2 + 12 &&
          h.top - h.h < this.height(h.x, h.z) + 1.85
        )
          shapes.push(h);
    }
    for (const wall of this.combined?.works ?? [])
      if (!wall.broken && abs(wall.x - a - size / 2) < size / 2 + 4 && abs(wall.z - b - size / 2) < size / 2 + 4)
        shapes.push(wall);
    for (const hulls of this.parked.values())
      for (const h of hulls)
        if (abs(h.x - a - size / 2) < size / 2 + 5 && abs(h.z - b - size / 2) < size / 2 + 5) shapes.push(h);
    for (const h of this.rubble.get(k) ?? []) shapes.push(h);
    for (const h of this.wrecks)
      if (abs(h.x - a - size / 2) < size / 2 + 5 && abs(h.z - b - size / 2) < size / 2 + 5) shapes.push(h);
    if (!shapes.length) {
      this.lastTile = EMPTY_TILE;
      this.tiles.set(k, EMPTY_TILE);
      return EMPTY_TILE;
    }
    const walk = new Uint8Array(n * n),
      materials = new Uint8Array(n * n),
      tops = new Float32Array(n * n);
    const localImpacts = this.impactBins?.get(k);
    for (const o of shapes) {
      if (o.house && (this.damage.broken.has(o.house) || (this.combined && isFarm(o.house)))) continue;
      if (o.radius && localImpacts) {
        let destroyed = false;
        const r = o.radius,
          r2 = r * r;
        for (let pi = 0; pi < localImpacts.length; pi++) {
          const p = localImpacts[pi];
          const pdx = p.x - o.x;
          if (abs(pdx) >= r) continue;
          const pdz = p.z - o.z;
          if (pdx * pdx + pdz * pdz < r2) {
            destroyed = true;
            break;
          }
        }
        if (destroyed) continue;
      }
      const surfaceId = material(o);
      const hard =
        !(o.type === "rubble" || o.type === "log") || o.top > this.height(o.x, o.z) + (this.combined ? 0.55 : 0.36);
      const dx = o.w * abs(o.c) + o.d * abs(o.s) + 0.65,
        dz = o.w * abs(o.s) + o.d * abs(o.c) + 0.65;
      const i0 = max(0, floor((o.x - a - dx) / step)),
        i1 = min(n - 1, floor((o.x - a + dx) / step));
      const j0 = max(0, floor((o.z - b - dz) / step)),
        j1 = min(n - 1, floor((o.z - b + dz) / step));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const u = a + (i + 0.5) * step - o.x,
            v = b + (j + 0.5) * step - o.z;
          const outside = max(abs(u * o.c + v * o.s) - o.w, abs(v * o.c - u * o.s) - o.d);
          const pos = j * n + i;
          if (outside < 0.38 && hard) walk[pos] = 1;
          if (outside < 0.14 && o.top > tops[pos]) {
            tops[pos] = o.top;
            materials[pos] = surfaceId;
          }
        }
    }
    const field = { walk, tops, materials, empty: false };
    this.lastTile = field;
    this.tiles.set(k, field);
    return field;
  }
  materialAt(x, y, z) {
    const data = this.raster(x, z);
    if (data.empty) return null;
    const i = cell(x, z);
    return data.tops[i] > y - 0.018 ? surfaces[data.materials[i]] : null;
  }
  near(x, z) {
    const nearby = objects().get(tile(x, z)) ?? [];
    return nearby;
  }
  hasImpactNear(x, z, r = 5) {
    if (this.version !== this.impacts.length) this.refresh();
    const list = this.impactBins?.get(tile(x, z));
    if (!list) return false;
    const r2 = r * r;
    for (let i = 0; i < list.length; i++) {
      const dx = list[i].x - x;
      if (abs(dx) > r) continue;
      const dz = list[i].z - z;
      if (dx * dx + dz * dz <= r2) return true;
    }
    return false;
  }
  blocked(x, z) {
    return this.raster(x, z).walk[cell(x, z)] === 1;
  }
  top(x, z) {
    return this.raster(x, z).tops[cell(x, z)];
  }
}
// A shoulder-width grid also keeps the path out of shell-hole lips.
export function clear(field, a, b) {
  // Visit every crossed cell, including glancing cuts past a corner.
  const dx = b[0] - a[0],
    dz = b[1] - a[1];
  let i = floor(a[0] / step),
    j = floor(a[1] / step);
  const u = floor(b[0] / step),
    v = floor(b[1] / step);
  const sx = Math.sign(dx),
    sz = Math.sign(dz);
  const dtX = dx ? abs(step / dx) : Infinity,
    dtZ = dz ? abs(step / dz) : Infinity;
  let tx = dx ? ((i + (dx > 0 ? 1 : 0)) * step - a[0]) / dx : Infinity;
  let tz = dz ? ((j + (dz > 0 ? 1 : 0)) * step - a[1]) / dz : Infinity;
  let y = field.height(...a);
  while (i !== u || j !== v) {
    if (i !== u && (j === v || tx < tz)) {
      i += sx;
      tx += dtX;
    } else {
      j += sz;
      tz += dtZ;
    }
    const x = center(i),
      z = center(j);
    if (field.blocked(x, z)) return false;
    const h = field.height(x, z);
    if (abs(h - y) > 0.45) return false;
    y = h;
  }
  return true;
}
const center = (i) => (i + 0.5) * step;
function empty(field, p, claimed) {
  if (!field.blocked(...p) && !claimed?.some((q) => distance(q, p) < 0.96)) return p;
  const i = floor(p[0] / step),
    j = floor(p[1] / step);
  for (let r = 1; r < 32; r++) {
    let best = null,
      score = Infinity;
    for (let u = -r; u <= r; u++)
      for (let v = -r; v <= r; v++) {
        if (abs(u) !== r && abs(v) !== r) continue;
        const q = [center(i + u), center(j + v)],
          d = distance(p, q);
        if (d >= score || field.blocked(...q) || claimed?.some((k) => distance(k, q) < 0.96)) continue;
        best = q;
        score = d;
      }
    if (best) return best;
  }
  return p;
}
function enqueue(heap, item) {
  let i = heap.length;
  while (i) {
    const parent = (i - 1) >> 1;
    if (heap[parent].rank <= item.rank) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = item;
}
function pop(heap) {
  const result = heap[0],
    last = heap.pop();
  if (!heap.length) return result;
  let i = 0;
  while (i * 2 + 1 < heap.length) {
    let j = i * 2 + 1;
    if (heap[j + 1]?.rank < heap[j].rank) j++;
    if (heap[j].rank >= last.rank) break;
    heap[i] = heap[j];
    i = j;
  }
  heap[i] = last;
  return result;
}
// Weighted A* with local smoothing. An unreachable order stops at the
// nearest reachable point instead of cutting through the obstacle.
export function walkTo(field, start, point, claimed) {
  const goal = empty(field, point, claimed);
  if (clear(field, start, goal)) return [goal];
  const begin = empty(field, start);
  const queue = [],
    best = new Map();
  let nearest;
  const targetX = floor(goal[0] / step),
    targetZ = floor(goal[1] / step);
  function visit(x, z, parent, cost) {
    const id = key(x, z);
    if ((best.get(id) ?? Infinity) <= cost) return;
    const px = center(x),
      pz = center(z);
    if (field.blocked(px, pz)) return;
    const y = field.height(px, pz);
    if (parent) {
      const rise = abs(y - parent.y);
      if (rise > 0.45) return;
      cost += rise * 0.85;
      if ((best.get(id) ?? Infinity) <= cost) return;
    }
    const p = [px, pz],
      h = distance(p, goal);
    const node = { x, z, p, y, id, parent, cost, h, rank: cost + 1.18 * h };
    best.set(id, cost);
    enqueue(queue, node);
  }
  visit(floor(begin[0] / step), floor(begin[1] / step), null, 0);
  for (let attempts = 0; queue.length && attempts < 6400; attempts++) {
    const node = pop(queue);
    if (node.cost > best.get(node.id)) continue;
    if (!nearest || node.h < nearest.h) nearest = node;
    const { x, z, cost } = node;
    if (x === targetX && z === targetZ) break;
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        if (dx && dz && (field.blocked(center(x + dx), center(z)) || field.blocked(center(x), center(z + dz))))
          continue;
        visit(x + dx, z + dz, node, cost + step * (dx && dz ? Math.SQRT2 : 1));
      }
  }
  if (!nearest) return [start];
  const path = [];
  if (nearest.x === targetX && nearest.z === targetZ) path.push(goal);
  for (let p = nearest; p; p = p.parent) path.push(p.p);
  const out = [];
  if (begin !== start) out.push(begin);
  for (let i = path.length - 1; i >= 0; ) {
    const anchor = out.at(-1) ?? start;
    let j = i;
    for (let test = i - 1; test >= 0; test--) {
      if (clear(field, anchor, path[test])) j = test;
      else if (test < j - 5) break;
    }
    if (distance(anchor, path[j]) > 0.001) out.push(path[j]);
    i = j - 1;
  }
  return out.length ? out : [start];
}

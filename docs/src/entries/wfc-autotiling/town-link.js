import { SIZE, MAX_HEIGHT, solid, anchored } from './model.js';

// Share a snapshot in the URL fragment. Each occupied site needs just the
// gap since the last site and a packed value for its floors and garden.
const prefix = '#town1=';
const limit = SIZE ** 2;
const gardenFlag = 1 << MAX_HEIGHT;
export function townHash({ world, gardens, docks, seed }) {
  const values = [seed, ...(docks || [limit, limit])];
  let next = 0;
  world.forEach((column, i) => {
    if (!column) return;
    values.push(i - next, column | (gardens[i] ? gardenFlag : 0));
    next = i + 1;
  });
  return prefix + values.map((n) => n.toString(36)).join('.');
}

export function readTown(hash) {
  if (!hash.startsWith(prefix) || hash.length > 8 * limit + 64) return;
  const fields = hash.slice(prefix.length).split('.');
  if (fields.length < 3 || fields.length % 2 !== 1 || fields.some((s) => !/^[a-z0-9]{1,7}$/.test(s))) return;
  const [seed, start, end, ...values] = fields.map((s) => parseInt(s, 36));
  if (seed > 0xffffffff || start > limit || end > limit) return;
  if ((start === limit) !== (end === limit) || (start < limit && start === end)) return;
  const world = new Uint32Array(limit);
  const gardens = new Uint8Array(limit);
  let next = 0;
  for (let k = 0; k < values.length; k += 2) {
    const i = next + values[k];
    const packed = values[k + 1];
    if (i >= limit || packed > solid(MAX_HEIGHT + 1)) return;
    world[i] = packed & solid(MAX_HEIGHT);
    gardens[i] = packed >>> MAX_HEIGHT;
    if (!world[i] || (gardens[i] && world[i] === 1)) return;
    next = i + 1;
  }
  if (!anchored(world)) return;
  return { world, gardens, seed, docks: start === limit ? undefined : [start, end] };
}

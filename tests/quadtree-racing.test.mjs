import test from 'node:test';
import assert from 'node:assert/strict';
import {race} from '../docs/src/entries/quadtree-racing/field.js';

test('same start, finer cells reduce departure from the centre',()=>{
  const large=race(false), small=race(true);
  assert.deepEqual(large.cars,small.cars);
  for(const s of [large,small]){
    for(const c of s.field.leaves) assert.equal(s.field.lookup(c.x,c.z),c);
    s.update(12);
  }
  assert.ok(small.cars[0].peak < large.cars[0].peak*.6);
  assert.deepEqual([...new Set(small.field.leaves.map(c=>c.w))].sort(),[16,32]);
  small.update(48);
  for(const car of small.cars) assert.ok(car.peak<22);
});

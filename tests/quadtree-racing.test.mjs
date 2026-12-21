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

test('after a sideways skid the field brakes, steers back and accelerates',()=>{
  const sim=race(true), car=sim.cars[0];
  sim.update(.4);
  sim.skid();
  let shoulder=false, returned=false;
  for(let n=0;n<200;n++){
    sim.update(1/120);
    const cell=sim.field.lookup(car.x,car.z);
    assert.ok(car.brake*car.throttle===0);
    assert.ok(Math.abs(car.steer)<=.56);
    if(cell.offroad && car.brake>.9 && car.steer<-.05){
      assert.ok(sim.field.shoulders.includes(cell));
      shoulder=true;
    }
    if(shoulder && !cell.offroad && car.throttle>.9 && !car.slip) returned=true;
  }
  assert.ok(shoulder && returned);
  assert.ok(Math.abs(car.z-112)<15);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {race} from '../docs/src/entries/quadtree-racing/field.js';
import {applyEdits,changes,cellKey,storageKey} from '../docs/src/entries/quadtree-racing/map-edits.js';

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


test('saved flow overrides steer and slow a driver without changing grid geometry',()=>{
  const sim=race(),car=sim.cars[0],field=sim.field;
  const defaults=field.visible.map(c=>({...c}));
  const cell=field.lookup(car.x,car.z);
  const shoulder=field.shoulders[0];
  const edits={[cellKey(cell)]:[.7,55],[cellKey(shoulder)]:[-1,80]};
  applyEdits(field,edits);
  assert.deepEqual(changes(field.visible,defaults),edits);
  assert.equal(field.lookup(shoulder.x,shoulder.z).speed,80);
  sim.update(.04);
  assert.ok(car.brake>.9 && car.steer>0);
  assert.notEqual(storageKey(true),storageKey(false));
  assert.deepEqual(race().field.visible,defaults);
});

test('invalid stored overrides are ignored',()=>{
  const field=race().field;
  const c=field.visible[0],before={...c};
  for(const value of [null,[Infinity,80],[0,0],[0,500],[4,100],['1',50]]){
    applyEdits(field,{[cellKey(c)]:value});
    assert.deepEqual(c,before);
  }
});

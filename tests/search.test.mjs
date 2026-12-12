import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridSearch } from '../docs/src/grid-search.js';

const dirs = [[1,0,1],[-1,0,1],[0,1,1],[0,-1,1]];
const manhattan = (x,y,gx,gy) => Math.abs(x-gx)+Math.abs(y-gy);
const search = (map, opts={}) => gridSearch({
  cols:map[0].length, rows:map.length, start:{c:0,r:0}, goal:{c:map[0].length-1,r:map.length-1},
  dirs, isWalkable:(x,y)=>map[y]?.[x]==='.', ...opts,
});

test('A*, BFS and Dijkstra agree for all 128 obstacle layouts on a 3×3 grid', () => {
  for (let mask=0;mask<128;mask++) {
    const cells = '.'+Array.from({length:7},(_,i)=>mask&(1<<i)?'#':'.').join('')+'.';
    const map = cells.match(/.../g);
    const bfs = search(map,{fifo:true});
    for (const result of [search(map),search(map,{heuristic:manhattan})]) {
      assert.equal(result.found,bfs.found);
      assert.equal(result.cost,bfs.cost);
      assert.equal(result.path.length,bfs.found?bfs.cost+1:0);
      assert.ok(result.steps.every(s => s.f===s.g+s.h && map[s.r][s.c]==='.'));
      result.path.slice(1).forEach(({x,z},i)=>assert.equal(manhattan(x,z,result.path[i].x,result.path[i].z),1));
    }
  }
});
test('a heuristic changes expansion order while preserving an optimal route',()=>{
  const map = ['....','....','....'];
  const a = search(map,{heuristic:manhattan});
  assert.equal(a.cost,5);
  assert.equal(a.steps[0].h,5);
  assert.ok(a.expanded < search(map).expanded);
  assert.equal(search(['.']).cost,0);
  assert.equal(search(['.#.']).found,false);
});
test('diagonals respect blocked corners and the supplied movement cost',()=>{
  const options = {dirs:dirs.concat([[1,1,Math.SQRT2]])};
  assert.equal(search(['.#','#.'],options).found,false);
  assert.equal(search(['..','..'],options).cost,Math.SQRT2);
});
test('Dijkstra improves a previously discovered expensive path',()=>{
  const result = search(['...'],{dirs:[[2,0,9],[1,0,1]]});
  assert.equal(result.cost,2);
});

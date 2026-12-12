// Shared by the 4-neighbour maze and the 8-neighbour JPS reference.
// FIFO requires unit edges. A closed node is final for a consistent heuristic.
export function gridSearch({ cols: COLS, rows: ROWS, start, goal, isWalkable, dirs,
  heuristic = () => 0, fifo = false, cellToWorld = (c, r) => ({ x: c, z: r }) }) {
  const idxOf = (c, r) => r * COLS + c;
  const N = COLS * ROWS;
  const gScore = new Float64Array(N).fill(Infinity);
  const fScore = new Float64Array(N).fill(Infinity);
  const parent = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const steps = [];

  const sIdx = idxOf(start.c, start.r);
  const gIdx = idxOf(goal.c, goal.r);
  gScore[sIdx] = 0;
  fScore[sIdx] = heuristic(start.c, start.r, goal.c, goal.r);
  const open = [sIdx];

  let found = false;
  while (open.length > 0) {
    let bestI = 0;
    for (let i = 1; !fifo && i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestI]] - 1e-9 ||
         (Math.abs(fScore[open[i]] - fScore[open[bestI]]) <= 1e-9 && gScore[open[i]] > gScore[open[bestI]])) {
        bestI = i;
      }
    }
    const cur = open.splice(bestI, 1)[0];
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cc = cur % COLS, cr = Math.floor(cur / COLS);
    steps.push({ c: cc, r: cr, g: gScore[cur], h: fScore[cur] - gScore[cur], f: fScore[cur] });

    if (cur === gIdx) { found = true; break; }

    for (const [dc, dr, cost] of dirs) {
      const nc = cc + dc, nr = cr + dr;
      if (!isWalkable(nc, nr)) continue;
      if (dc !== 0 && dr !== 0 && (!isWalkable(cc + dc, cr) || !isWalkable(cc, cr + dr))) continue;
      const nIdx = idxOf(nc, nr);
      if (closed[nIdx]) continue;
      const tentG = gScore[cur] + cost;
      if (tentG < gScore[nIdx] - 1e-9) {
        parent[nIdx] = cur;
        gScore[nIdx] = tentG;
        fScore[nIdx] = tentG + heuristic(nc, nr, goal.c, goal.r);
        if (!open.includes(nIdx)) open.push(nIdx);
      }
    }
  }

  const path = [];
  if (found) {
    let cur = gIdx;
    while (cur !== -1) {
      path.push(cellToWorld(cur % COLS, Math.floor(cur / COLS)));
      cur = parent[cur];
    }
    path.reverse();
  }
  return {
    found,
    cost: found ? gScore[gIdx] : 0,
    expanded: steps.length,
    steps,
    path,
  };
}

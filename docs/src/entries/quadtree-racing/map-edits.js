// Store just the overrides. The two quadtree resolutions have different leaves.
export const cellKey=c=>[c.x,c.z,c.w].join(',');
export const storageKey=fine=>'gdc.flow.v1.'+(fine?'fine':'coarse');

export function applyEdits(field,edits){
  if(!edits || typeof edits!=='object') return;
  for(const cell of field.visible){
    const pair=edits[cellKey(cell)];
    if(!Array.isArray(pair)) continue;
    const [angle,speed]=pair;
    if(Number.isFinite(angle) && Math.abs(angle)<=Math.PI &&
       Number.isFinite(speed) && speed>=25 && speed<=218){
      Object.assign(cell,{angle,speed});
    }
  }
}

export function changes(cells,defaults){
  const edits={};
  cells.forEach((cell,i)=>{
    const original=defaults[i];
    if(cell.angle!==original.angle || cell.speed!==original.speed)
      edits[cellKey(cell)]=[cell.angle,cell.speed];
  });
  return edits;
}

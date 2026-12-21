// Track coordinates in map units. One map unit is 2/9 metre.
const anchors = [[260,112],[480,112],[700,112],[822,143],[858,233],[808,312],[701,307],[583,261],[489,296],[475,380],[552,429],[714,465],[772,547],[726,615],[545,625],[435,574],[344,482],[277,501],[219,598],[130,586],[99,500],[149,353],[103,229],[137,143]];
const loop = (a,i) => a[(i+a.length)%a.length];
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const clamp = (x,r) => Math.max(-r,Math.min(x,r));

// Resample the closed Catmull-Rom curve at roughly unit intervals.
export const road = [];
for(let i=0;i<anchors.length;i++){
  const points = [-1,0,1,2].map(j=>loop(anchors,i+j));
  for(let n=0;n<800;n++){
    const t=n/800;
    function axis(k){
      const [a,b,c,d]=points.map(p=>p[k]);
      return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*b-a-3*c+d)));
    }
    const p={x:axis(0),z:axis(1)};
    if(!road.length || distance(p,road.at(-1))>=1) road.push(p);
  }
}
road.forEach((p,i)=>{
  const a=loop(road,i-10), b=loop(road,i+10), length=distance(a,b);
  p.dx=(b.x-a.x)/length;
  p.dz=(b.z-a.z)/length;
});
road.forEach((p,i)=>{
  const a=loop(road,i-16), b=loop(road,i+16);
  p.curve=Math.hypot(a.dx-b.dx,a.dz-b.dz)/distance(a,b);
  p.speed=Math.max(85,Math.min(218,Math.sqrt(190/(p.curve+.0001))));
});
// Back-propagate braking distance through the seam.
for(let i=road.length*2-1;i>=0;i--){
  const p=loop(road,i), next=loop(road,i+1);
  p.speed=Math.min(p.speed,Math.sqrt(next.speed**2+245*distance(p,next)));
}

export function nearest(x,z){
  let best=Infinity, point;
  for(const p of road){
    const d=(p.x-x)**2+(p.z-z)**2;
    if(d<best){ best=d; point=p; }
  }
  return {point,d:Math.sqrt(best)};
}
export function buildField(adaptive){
  const leaves=[],shoulders=[];
  function split(x,z,w){
    const {point:p,d}=nearest(x,z);
    const near=d<90+w*Math.SQRT1_2;
    if(near && (w>64 || (adaptive && (w>32 || (w>16 && (d<54 && (p.curve>.007 || d>22))))))){
      const children=[0,1,2,3].map(i=>split(x+(i%2?1:-1)*w/4,z+(i>1?1:-1)*w/4,w/2));
      return {x,z,children};
    }
    const angle=Math.atan2(p.dz+(p.z-z)/60,p.dx+(p.x-x)/60);
    const cell={x,z,w,angle,speed:d>42?Math.min(89,p.speed):p.speed,offroad:d>42};
    if(d<=42) leaves.push(cell);
    else if(d<=92) shoulders.push(cell);
    return cell;
  }
  const root=split(512,512,1024);
  function lookup(x,z){
    let node=root;
    while(node.children) node=node.children[Number(x>=node.x)+2*Number(z>=node.z)];
    return node;
  }
  return {lookup,leaves,shoulders,visible:leaves.concat(shoulders)};
}

export function race(adaptive=true){
  const field=buildField(adaptive);
  const cars=[0,0.31,0.64].map(f=>{
    const p=road[Math.floor(f*road.length)];
    return {x:p.x,z:p.z,angle:Math.atan2(p.dz,p.dx),speed:p.speed,steer:0,throttle:0,brake:0,peak:0,trail:[],slip:0};
  });
  let elapsed=0, ticks=0;
  function update(dt){
    elapsed+=dt;
    while(elapsed>=1/120){
      elapsed-=1/120;
      ticks++;
      for(const car of cars){
        const cell=field.lookup(car.x,car.z);
        const delta=cell.angle-car.angle;
        // A bicycle model with a 19-unit wheelbase and rate-limited front wheels.
        const yaw=clamp(Math.atan2(Math.sin(delta),Math.cos(delta))*15,2.76);
        const wanted=clamp(Math.atan(19*yaw/car.speed),.56);
        car.steer+=clamp(wanted-car.steer,.047);
        car.angle+=Math.tan(car.steer)*car.speed/(120*19);
        // Longitudinal controller balances rolling resistance at the target.
        const drag=.10+.12*(car.speed/218)**2;
        const effort=(cell.speed-car.speed)*.07+drag;
        car.throttle=Math.max(0,Math.min(1,effort/(.88+drag)));
        car.brake=Math.max(0,Math.min(1,-effort/(1.55-drag)));
        car.speed+=car.throttle*(.88+drag)-car.brake*(1.55-drag)-drag;
        car.z+=car.slip/120;
        car.slip=Math.max(0,car.slip-5);
        car.x+=Math.cos(car.angle)*car.speed/120;
        car.z+=Math.sin(car.angle)*car.speed/120;
        if(ticks%5===0){
          const corner=Math.abs(car.steer)*car.speed/35;
          const load=Math.min(1,Math.max(car.slip/125,car.brake,corner));
          car.trail.push({x:car.x,z:car.z,angle:car.angle,load});
          if(car.trail.length>32) car.trail.shift();
          car.peak=Math.max(car.peak,nearest(car.x,car.z).d);
        }
      }
    }
  }
  // Single sideways impulse on the opening straight. The controller stays active.
  function skid(){ cars[0].slip=365; }
  return {cars,field,update,adaptive,skid};
}

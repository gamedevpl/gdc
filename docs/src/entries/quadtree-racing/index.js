import {createStudioRenderer,pushBox} from '../../studio-gl.js';
import {makeCars,surfaces} from './materials.js';
import {editMap} from './editor.js';
import {applyEdits,storageKey} from './map-edits.js';
import {road,race} from './field.js';
import {X,Z,buildCity,streetLights,carEffects} from './night.js';

const colors=[[.02,.92,.91],[1,.06,.12],[.03,.47,1]];
const white=[1,1,1], dark=[.015,.026,.043];
function landscape(){
  const data=[];
  pushBox(data,-40,40,-1,-.05,-40,40,[.195,.145,.22],7);
  function offset(p,d){return [X(p.x-p.dz*d),Z(p.z+p.dx*d)];}
  const path=road.filter((_,i)=>i%8===0);
  path.forEach((p,i)=>{
    const q=path[(i+1)%path.length];
    function strip(a,b,col,y=0,material=8){
      const A=offset(p,a),B=offset(q,a),C=offset(q,b),D=offset(p,b);
      for(const [x,z] of [A,D,C,A,C,B]) data.push(x,y,z,0,1,0,...col,material);
    }
    strip(-42,42,[.195,.18,.236],0,6);
    for(const side of [-1,1]){
      const d=side*1.2;
      strip(d-.32,d+.32,[.88,.51,.22],.005);
      if(i%3===0) strip(side*21-.55,side*21+.55,[.72,.61,.59],.005);
    }
    const edge=i%4<2 && p.curve>.004?[.96,.07,.045]:[.82,.84,.83];
    strip(-47,-42,edge);strip(42,47,edge);
  });
  for(let i=0;i<14;i++) for(let j=0;j<2;j++)
    pushBox(data,X(228+j*6),X(234+j*6),0,.012,Z(70+i*6),Z(76+i*6),(i+j)%2?white:dark,1);
  const lamps=buildCity(data);
  return {base:new Float32Array(data),lamps};
}
export function createEntry(gl){
  const {base,lamps}=landscape();
  const studio=createStudioRenderer(gl,{extraMaterials:surfaces,lightDir:[.59,.48,.65],ambHigh:[.23,.18,.36],orthoHalf:14,maxWorldVerts:base.length/10,maxFxVerts:48000});
  studio.setWorldData(base);
  const vehicle=makeCars(studio,colors);
  const saved=new Map();
  function restart(fine=true){
    if(!saved.has(fine)){
      try{saved.set(fine,JSON.parse(localStorage.getItem(storageKey(fine))));}
      catch{saved.set(fine,null);}
    }
    const next=race(fine);
    applyEdits(next.field,saved.get(fine));
    return next;
  }
  let sim=restart(),follow=true,show=true,time=0,language='en',editing=false;
  function finishEditing(edits,start){
    editing=false;
    if(!edits)return;
    const fine=sim.adaptive;
    saved.set(fine,edits);
    try{localStorage.setItem(storageKey(fine),JSON.stringify(edits));}
    catch{window.alert(language==='pl'?'Zmiany tylko na czas sesji.':'Changes saved for this session only.');}
    const next=restart(fine);
    if(start){
      sim=next;
      Object.assign(sim.cars[0],{x:start.x,z:start.z,angle:start.angle,speed:start.speed});
    }else{
      // Keep all drivers in motion and restore any cells removed from the draft.
      sim.field.visible.forEach((cell,i)=>Object.assign(cell,next.field.visible[i]));
    }
  }
  function action(id){
    if(id==='edit'){
      editing=true;
      editMap(sim,language,finishEditing);
    }
    if(id==='fine'||id==='coarse') sim=restart(id==='fine');
    if(id==='skid'){
      sim=restart(sim.adaptive);
      sim.update(.4);
      sim.skid();
      follow=show=true;
    }
    if(id==='camera') follow=!follow;
    if(id==='field') show=!show;
  }
  function current(){
    const car=sim.cars[0];
    return sim.field.lookup(car.x,car.z);
  }
  function drawField(fx,basis){
    streetLights(fx,basis,lamps);
    const active=current();
    function line(x,z,u,v,width,col){
      fx.beam(X(x),.035,Z(z),X(u),.035,Z(v),width/48,col);
    }
    if(show) for(const cell of sim.field.visible){
      const {x,z,w,angle,speed}=cell,r=w*.49;
      const col=cell.offroad?[1,.61,.12]:speed<135?[1,.45,.12]:speed<175?[1,.85,.39]:[.12,.96,.84];
      fx.quadXZ(X(x-r),X(x+r),.022,Z(z-r),Z(z+r),cell===active?[1,1,1,1]:[...col,cell.offroad ? .12 : .21]);
      const a=Math.cos(angle)*r*.64,b=Math.sin(angle)*r*.64;
      for(const [u,v] of [[-a,-b],[a*.25+b*.54,b*.25-a*.54],[a*.25-b*.54,b*.25+a*.54]])
        line(x+u,z+v,x+a,z+b,w*.076,[...col,cell.offroad ? .78 : .95]);
    }
    sim.cars.forEach(({trail},i)=>trail.slice(1).forEach((p,j)=>{
      const q=trail[j];
      line(p.x,p.z,q.x,q.z,4,[...colors[i],(j+1)/32]);
    }));
    for(const car of sim.cars){
      carEffects(fx,basis,car);
      const c=Math.cos(car.angle),s=Math.sin(car.angle);
      const a=car.angle+car.steer;
      for(const side of [-.29,.29]){
        const x=X(car.x)+.22*c-side*s,z=Z(car.z)+.22*s+side*c;
        fx.beam(x,.12,z,x+.17*Math.cos(a),.12,z+.17*Math.sin(a),.026,[1,.84,.16,.95]);
      }
    }
  }
  return {
    id:'quadtree-racing',
    defaultCam:{yaw:0,pitch:1.28,dist:23,targetX:0,targetY:0,targetZ:0,fovDeg:43},
    getCameraOverride(cam){
      const car=sim.cars[0];
      const aspect=gl.canvas.width/gl.canvas.height;
      const dist=follow ? cam.dist*.34 : cam.dist*Math.max(1,1.22/aspect);
      const pitch=follow ? Math.max(.35,cam.pitch-.32) : cam.pitch;
      // Leave space for the lesson card below the track or to its left.
      const shift=aspect<1 ? dist*(follow ? .16 : .115)/Math.sin(pitch) : 0;
      const side=follow && aspect>=1 ? dist*.125 : 0;
      return {
        targetX:(follow ? X(car.x) : cam.targetX)+shift*Math.sin(cam.yaw)-side*Math.cos(cam.yaw),
        targetZ:(follow ? Z(car.z) : cam.targetZ)+shift*Math.cos(cam.yaw)+side*Math.sin(cam.yaw),
        dist,pitch
      };
    },
    getActions(lang){
      language=lang;
      const pl=lang==='pl';
      return [['coarse',pl?'Duże pola':'Large cells',!sim.adaptive],['fine','Quadtree',sim.adaptive],
        ['edit',pl?'Edytuj mapę':'Edit map',false],['skid',pl?'Poślizg':'Skid',false],['field',pl?'Strzałki':'Arrows',show],['camera',pl?'Śledź auto':'Follow car',follow]]
        .map(([id,label,pressed])=>({id,label,pressed}));
    },
    onAction:action,
    reset(){sim=restart();follow=show=true;time=0;},
    update(dt){if(editing)return;time+=dt;sim.update(dt);},
    getDebugState(){
      const car=sim.cars[0],cell=current();
      return {editing,heading:cell.angle,steer:car.steer,throttle:car.throttle,brake:car.brake,offroad:cell.offroad,adaptive:sim.adaptive,follow,show,peak:car.peak,speed:car.speed,target:cell.speed,size:cell.w,x:car.x,z:car.z};
    },
    render(w,h,cam,ctx,W,H,lang){
      const meshes=sim.cars.flatMap((car,i)=>vehicle(car,i,X(car.x),Z(car.z)));
      studio.drawFrame(w,h,cam,{time,meshes,buildFx:drawField});
      const car=sim.cars[0],cell=current(),pl=lang==='pl';
      ctx.save();
      ctx.translate(W/2,Math.max(85,H*.14));
      ctx.scale(Math.min(1,W/365),Math.min(1,W/365));
      ctx.fillStyle='#061521ed';ctx.beginPath();ctx.roundRect(-165,-22,330,100,12);ctx.fill();
      ctx.textAlign='center';
      [pl?'AUTO → CEL':'CAR → TARGET',pl?'POLE':'CELL',pl?'MAKS. ODCH.':'PEAK OFFSET'].forEach((label,i)=>{
        const x=[-94,17,110][i];
        ctx.font='bold 10px sans-serif';ctx.fillStyle='#afc7d6';ctx.fillText(label,x,-7);
        ctx.font='bold 15px sans-serif';ctx.fillStyle=i?'#69f6df':'#ffdb54';
        ctx.fillText([Math.round(car.speed*.8)+' → '+Math.round(cell.speed*.8)+' km/h',cell.w+' × '+cell.w,(car.peak/4.5).toFixed(1)+' m'][i],x,14);
      });
      ctx.fillStyle='#ffda48';ctx.font='bold 12px sans-serif';
      ctx.fillText((pl?'Skręt ':'Steer ')+Math.round(Math.abs(car.steer)*180/Math.PI)+'°',-114,34);
      ctx.fillRect(-142,54,56,2);
      for(const x of [-142,-86]){
        ctx.save();ctx.translate(x,55);ctx.rotate(car.steer);
        ctx.fillRect(-5,-13,10,26);ctx.restore();
      }
      [[pl?'Gaz':'Throttle',car.throttle,'#69f6df'],[pl?'Hamulec':'Brake',car.brake,'#ff815e']].forEach(([name,value,color],i)=>{
        const y=30+22*i;
        ctx.fillStyle='#cedbe7';ctx.fillText(name,-39,y+10);
        ctx.fillStyle='#284655';ctx.fillRect(-5,y,110,10);
        ctx.fillStyle=color;ctx.fillRect(-5,y,110*value,10);
        ctx.fillText(Math.round(value*100)+'%',132,y+10);
      });
      ctx.restore();
    }
  };
}

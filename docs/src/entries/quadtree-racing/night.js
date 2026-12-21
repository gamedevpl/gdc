import {pushBox} from '../../studio-gl.js';
import {nearest,road} from './field.js';

export const X=x=>(x-480)/48, Z=z=>(z-360)/48;
const amber=[1,.56,.21], pink=[1,.09,.35], ice=[.12,.93,1];

export function buildCity(data){
  const lamps=[];
  for(let i=0;i<road.length;i+=64){
    const p=road[i];
    for(const side of [-54,54]){
      const x=X(p.x-side*p.dz),z=Z(p.z+side*p.dx);
      pushBox(data,x-.017,x+.017,-.05,.48,z-.017,z+.017,[.18,.13,.2],1);
      pushBox(data,x-.041,x+.041,.48,.56,z-.041,z+.041,amber,2);
      lamps.push([x,z]);
    }
  }
  // Keep the entire shoulder field clear, even at building corners.
  for(let u=-90;u<1080;u+=68) for(let v=-90;v<840;v+=68){
    if(nearest(u,v).d<134) continue;
    const x=X(u),z=Z(v),seed=Math.abs(u*17+v*31),r=.56;
    const floors=2+seed%3,h=.23*floors+.08;
    pushBox(data,x-r,x+r,-.05,h,z-r,z+r,[.17,.115,.20],1);
    pushBox(data,x-r-.01,x+r+.01,h,h+.025,z-r-.01,z+r+.01,seed%5===0?ice:pink,2);
    pushBox(data,x-r+.02,x+r-.02,h+.025,h+.05,z-r+.02,z+r-.02,[.11,.085,.16],1);
    pushBox(data,x-.36,x-.09,h+.05,h+.16,z-.35,z-.08,[.23,.18,.27],1);
    for(const [nx,nz] of [[1,0],[0,1],[-1,0],[0,-1]]){
      for(let j=0;j<floors;j++) for(let k=0;k<4;k++){
        if((seed+7*j+3*k+nx+nz*2)%5<2) continue;
        for(const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
          const d=(k-1.5)*.24+(a-.5)*.15;
          data.push(x+nx*(r+.002)+nz*d,.04+j*.23+b*.12,z+nz*(r+.002)-nx*d,nx,0,nz,...amber,2);
        }
      }
    }
  }
  return lamps;
}

export function streetLights(fx,{right,up},lamps){
  for(const [x,z] of lamps){
    fx.billboard(x,-.025,z,1.05,[1,0,0],[0,0,-1],[1,.44,.11,.34]);
    fx.billboard(x,.54,z,.42,right,up,[1,.43,.09,.48]);
    fx.billboard(x,.55,z,.13,right,up,[1,.89,.53,.9]);
  }
}

export function carEffects(fx,{right,up},car){
  const c=Math.cos(car.angle),s=Math.sin(car.angle);
  for(const side of [-1,1]){
    const x=X(car.x)-side*.14*s,z=Z(car.z)+side*.14*c;
    fx.billboard(x-.39*c,.17,z-.39*s,.18+car.brake*.13,right,up,[1,.03,.13,.9]);
    fx.billboard(x+.39*c,.18,z+.39*s,.19,right,up,[.7,.96,1,.85]);
    fx.billboard(x+.82*c,.04,z+.82*s,1,[.65*s,0,-.65*c],[.93*c,0,.93*s],[1,.92,.65,.31]);
    // Fixed-rate samples anchor smoke to the rear tyres, independent of render FPS.
    const {trail}=car;
    let last;
    for(let i=0;i<trail.length;i++){
      const p=trail[i],age=(trail.length-1-i)/24;
      const u=Math.cos(p.angle),v=Math.sin(p.angle);
      const tx=X(p.x)-.24*u-side*.21*v,tz=Z(p.z)-.24*v+side*.21*u;
      if(last && p.load>.12) fx.beam(...last,tx,.016,tz,.047,[.03,.01,.05,.68*(1-age/1.35)]);
      last=[tx,.016,tz];
      if(age>.85 || p.load<.12) continue;
      const wobble=Math.sin(p.x*7+p.z*3+side);
      const spread=age*(.19*side+.24*wobble);
      const radius=(.12+.53*age)*(.9+.21*wobble)*Math.sqrt(p.load);
      const alpha=p.load*(1-age/.86);
      const px=tx-spread*v,pz=tz+spread*u,py=.11+.42*age;
      fx.billboard(px,py,pz,radius*1.35,right,up,[1,.32,.045,alpha*.85]);
      fx.billboard(px,py+radius*.26,pz,radius*.91,right,up,[1,.72,.16,alpha]);
    }
  }
}

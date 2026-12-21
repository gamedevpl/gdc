import {getCarMesh} from '../../car-mesh.js';

// World-space textures stay anchored as the camera moves. Filter distant details
// to keep the overview legible. Material IDs 6–9 are local to this renderer.
export const surfaces = `
  if (vMat > 5.5) {
    vec2 uv = vPos.xz;
    float footprint = max(fwidth(uv.x), fwidth(uv.y));
    float detail = 1.0-smoothstep(.008,.045,footprint);
    float grain = (hash21(floor(uv*175.0))-.5)*detail;
    if(vMat < 6.5){
      float wet = smoothstep(.29,.81,fbm2(uv*vec2(2.4,4.7))+.13*grain);
      albedo = base*(.82 + .39*grain + .31*vnoise(uv*38.0) - .32*wet);
      rough = mix(.84,.24,wet);
      vec3 R = reflect(-V,N);
      float streak = pow(vnoise(vec2((uv.x+R.x*.85)*4.0,uv.y*.7)),4.0);
      emissive = mix(vec3(.016,.09,.16),vec3(.27,.076,.026),vnoise(uv*.82))
                 * wet*(.15+streak*2.7)*(1.0+.45*grain);
    } else if(vMat < 7.5){
      vec2 tile = uv*2.75;
      float joint = min(abs(fract(tile.x)-.5),abs(fract(tile.y)-.5));
      float grout = smoothstep(.0,.017+footprint,joint);
      albedo = base*(.44+.56*grout+.44*grain+.36*hash21(floor(tile+.5)));
      rough = .76;
    } else if(vMat < 8.5){
      float wear = smoothstep(.34,.7,vnoise(uv*35.0)+grain*.7);
      albedo = base*(.62+wear*.36);
      rough = .68;
    } else {
      vec2 facade = vec2(vPos.x+vPos.z,vPos.y);
      float rib = smoothstep(.04,.12,abs(fract(facade.x*8.33)-.5));
      albedo = base*(.73+.27*rib+.24*vnoise(facade*24.0));
      emissive = vec3(.024,.009,.022)*smoothstep(.0,.9,facade.y);
      rough = .45;
    }
  } else
`;

// Upload the GT body and independent front wheels once. The shared mesh
// shader rotates each wheel about its own hub, in both colour and shadow passes.
export function makeCars(studio,colors){
  const {idx,pos,norm,part,col,rough}=getCarMesh();
  const groups=new Map();
  for(let t=0;t<idx.length;t+=3){
    const first=idx[t],id=part[first];
    const group=id===0?'paint':id===2?Math.sign(pos[first*3]):'trim';
    if(!groups.has(group)) groups.set(group,{verts:[],indices:[],remap:new Map()});
    const {verts,indices,remap}=groups.get(group);
    for(let k=t;k<t+3;k++){
      const i=idx[k],p=i*3;
      if(!remap.has(i)){
        remap.set(i,remap.size);
        verts.push(pos[p],pos[p+1],pos[p+2],norm[p],norm[p+1],norm[p+2],
          col[p],col[p+1],col[p+2],id>=4?.05:id===0?.19:rough[i],id===2?1:0);
      }
      indices.push(remap.get(i));
    }
  }
  const parts=Array.from(groups,([group,{verts,indices}])=>({
    group,gpu:studio.uploadMesh({verts:new Float32Array(verts),indices:new Uint16Array(indices)})
  }));
  return (car,i,x,z)=>parts.map(({group,gpu})=>({
    gpu,x,y:.01,z,yaw:Math.PI/2-car.angle,scale:.355,
    tint:group==='paint'?[...colors[i],1]:null,
    ...(typeof group==='number'?{animMode:3,pivot:[group*.57,.23,.62],animA:-car.steer}:{})
  }));
}

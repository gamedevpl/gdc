import { sectors } from "./routes.js";
import { topple } from "./blowdown.js";
import { plumePass } from "./bursts.js";
import { snow } from "./snow.js";
import { pine } from "./geometry.js";
import { noiseMap, turbulence } from "./noise.js";
import { hdrFormat, mulberry32 } from "./gl-utils.js";
import { FULL_VS, linkPrograms, makeTex2D } from "./gl-utils.js";
import { createPbrAtlas, applyAnisotropy } from "./pbr-atlas.js";
import { primitives, batch } from "./primitives.js";
import { basis, footprint, visible, project } from "./camera.js";
import {
  meshVertex,
  PUFF_VS,
  PUFF_FS,
  DEPTH_FS,
  PBR_HELPERS,
  MATERIAL_INPUTS,
  OBJECT_FINISH,
  PBR_LIGHTING,
  GLAZING,
  CONTACT,
} from "./shaders.js";
import { isFarm, crossing, farm } from "./crossroads.js";
import { standingBuildings } from "./damage.js";
import { groundFor } from "./navigation.js";
import { damaged } from "./fieldworks.js";
import { relief, landscape, distantPine, forestMesh, nearbyRoads, height } from "./landscape.js";

// The terrain mesh stores churned soil in the length of its input normal.
const vertex = meshVertex("12000.", true);
const surface = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
precision highp sampler2DArray;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vLocal;
in vec4 vFace;
uniform mat3 uBasis;
uniform highp sampler3D uVolume;
uniform sampler2D uNoise,uBoots;
uniform vec2 uOrigin;
uniform vec4 uHull[8],uFlash[4];
uniform vec3 uMark[16];
uniform int uMarkCount,uHullCount;
uniform vec4 uSmoke[6];
uniform float uDeck[8],uMetres;
flat in vec4 vMat;
uniform sampler2D uGround;
uniform sampler2DShadow uShadow,uNearShadow;
uniform mat3 uSun;
uniform vec3 uCenter,uEye,uNearCenter,uFarCenter;
uniform float uSpan,uShadowRange,uNearRange,uTime,uPersp,uViewH;
uniform vec2 uFov;
uniform float uThermal,uMoving,uCombined;
uniform vec3 uWeather;
uniform vec4 uRoad[8];
${PBR_HELPERS}
${GLAZING}
out vec4 color;
float hash(vec2 p){
 vec3 t=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 t+=dot(t,t.yzx+33.33);
 return fract((t.x+t.y)*t.z);
}
float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
}
void main(){
 vec3 n=normalize(vNormal),p=vWorld;
 vec2 xz=p.xz;
 float kind=floor(vMat.a);
 vec3 base=vMat.rgb,albedo=base;
 float mat=kind;
 ${MATERIAL_INPUTS}
 float slope=dot(n,uSun[2]);
 float ang=hash(gl_FragCoord.xy)*6.283185;
 float ca=cos(ang),sa=sin(ang);
 mat2 rot=mat2(ca,-sa,sa,ca);
 float shadow=1.;
 if(uPersp>.5 && uNearRange>1.){
   vec3 nsc=(vWorld-uNearCenter)*uSun;
   float nEdge=max(abs(nsc.x),abs(nsc.y))/uNearRange;
   float nearS=1., farS=1.;
   if(nEdge<1.){
     float nBias=.004+uNearRange*(.00028+.00062*(1.-slope));
     vec3 nUV=vec3(.5+.5*nsc.xy/uNearRange,.5-(nsc.z+nBias)/24000.);
     float sum=0.;
     for(int i=0;i<6;i++){
       float fi=float(i);
       float r=sqrt((fi+.5)/6.)*.0012;
       float th=fi*2.399963;
       vec2 off=rot*(vec2(cos(th),sin(th))*r);
       sum+=texture(uNearShadow,nUV+vec3(off,0.));
     }
     nearS=sum/6.;
   }
   if(nEdge>.76){
     vec3 fsc=(vWorld-uFarCenter)*uSun;
     float fBias=.008+uShadowRange*(.00034+.00068*(1.-slope));
     vec3 fUV=vec3(.5+.5*fsc.xy/uShadowRange,.5-(fsc.z+fBias)/24000.);
     float sum=0.;
     for(int i=0;i<4;i++){
       float fi=float(i);
       float r=sqrt((fi+.5)/4.)*.00072;
       float th=fi*2.399963;
       vec2 off=rot*(vec2(cos(th),sin(th))*r);
       sum+=texture(uShadow,fUV+vec3(off,0.));
     }
     farS=mix(sum*.25,1.,smoothstep(.88,.996,max(abs(fsc.x),abs(fsc.y))/uShadowRange));
   }
   shadow=mix(nearS,farS,smoothstep(.76,.98,nEdge));
 }else{
   vec3 sc=(vWorld-uFarCenter)*uSun;
   float bias=.008+uShadowRange*(.00038+.00072*(1.-slope));
   vec3 shadowUV=vec3(.5+.5*sc.xy/uShadowRange,.5-(sc.z+bias)/24000.);
   float rad=uPersp>.5 ? .00068 : .00046;
   float sum=0.;
   if(uPersp>.5 || uSpan<140.){
     for(int i=0;i<5;i++){
       float fi=float(i);
       float r=sqrt((fi+.5)/5.)*rad;
       float th=fi*2.399963;
       vec2 off=rot*(vec2(cos(th),sin(th))*r);
       sum+=texture(uShadow,shadowUV+vec3(off,0.));
     }
     sum*=.2;
   }else{
     for(int i=0;i<4;i++){
       float fi=float(i);
       float r=sqrt((fi+.5)/4.)*rad;
       float th=fi*2.399963;
       vec2 off=rot*(vec2(cos(th),sin(th))*r);
       sum+=texture(uShadow,shadowUV+vec3(off,0.));
     }
     sum*=.25;
   }
   shadow=mix(sum,1.,smoothstep(.88,.996,max(abs(sc.x),abs(sc.y))/uShadowRange));
 }
 float eyeDist=length(p-uEye);
 float pxMetres=uPersp>.5 ? eyeDist/max(300.,uFov.y*max(240.,uViewH)*.5) : uMetres;
 float variation=noise(xz*.13)+.6*noise(xz*.51)+.38*noise(xz*2.);
 if(kind==21.){
    // Grazing-safe 4-step Steep POM with continuous post-refinement self-shadowing (zero contour rings).
    float pomFade=uPersp>.5 ? (1.-smoothstep(14.,24.,eyeDist))*smoothstep(.08,.42,abs(viewDir.y)) : 0.;
    vec2 xzS=xz;
    float pomSelf=1.;
    if(pomFade>.01){
      vec2 vTS=viewDir.xz/max(.45,abs(viewDir.y)+.32);
      vec2 stepUV=vTS*(.042*pomFade*.25);
      float curH=1., prevH=1., hTap=1.;
      vec2 curP=xzS;
      for(int i=0;i<4;i++){
        curP-=stepUV;
        curH-=.25;
        vec2 wC=vec2(dot(curP,vec2(.86,.51)),dot(curP,vec2(-.51,.86)))*.22;
        hTap=textureLod(uPbrNhr,vec3(wC,5.),0.).b;
        if(curH<=hTap){
          vec2 pC=curP+stepUV;
          vec2 wP=vec2(dot(pC,vec2(.86,.51)),dot(pC,vec2(-.51,.86)))*.22;
          float prevTap=textureLod(uPbrNhr,vec3(wP,5.),0.).b;
          float w=clamp((hTap-curH)/max(.001,(hTap-curH)+(prevH-prevTap)),0.,1.);
          curP+=stepUV*w;
          break;
        }
        prevH=curH;
      }
      xzS=curP;
      vec2 wF=vec2(dot(xzS,vec2(.86,.51)),dot(xzS,vec2(-.51,.86)))*.22;
      float hFin=textureLod(uPbrNhr,vec3(wF,5.),0.).b;
      vec2 sP=xzS+uSun[2].xz*.14;
      vec2 wS=vec2(dot(sP,vec2(.86,.51)),dot(sP,vec2(-.51,.86)))*.22;
      float hSun=textureLod(uPbrNhr,vec3(wS,5.),0.).b;
      pomSelf=1.-clamp((hSun-hFin)*1.6,0.,1.)*.26*pomFade;
    }
    vec2 at=(xzS+vec2(1096,1072))/vec2(8192,6144);
    vec3 surface=texture(uGround,at).rgb;
    float borders=smoothstep(.0,.06,min(min(at.x,at.y),min(1.-at.x,1.-at.y)));
    base=mix(vec3(.71,.76,.8),surface,borders);
    float fields=noise(.008*xz)+.5*noise(.023*xz)+.25*noise(.057*xz);
    base+=.14*(fields-.85)+.085*(variation-.97);
    float bare=smoothstep(.01,.13,base.r-base.b);
    base-=bare*.09*noise(xz*4.4);
    base+=.04*(noise(xz*11.)-.5);
    pbrRough=.62;
    if(uSpan<680. || uPersp>.5){
      float track=200.,along=0.;
      for(int i=0;i<8;i++){
        vec2 d=uRoad[i].zw, delta=xzS-uRoad[i].xy;
        float t=clamp(dot(delta,d)/max(.001,dot(d,d)),0.,1.);
        float dist=length(delta-t*d);
        if(dist<track){track=dist;along=t*length(d);}
      }
      float crust=texture(uNoise,xzS*.18).r;
      float powder=texture(uNoise,xzS*.74).g;
      // Snow settles unevenly in the remnants of parallel plough lines.
      float till=dot(xzS,vec2(.31,.95))+.18*broad+.06*variation;
      float fur=cos(till*8.15+1.21*grain.r);
      float fallow=smoothstep(.27,.75,noise(xz*.036)+.32*(broad-.5));
      float rows=(1.-smoothstep(.064,.22,pxMetres))*smoothstep(.22,.74,fields-.15*variation)*(1.-smoothstep(.48,.84,crust));
      float drift=texture(uNoise,xz*.0078).r;
      float earth=.93*rough+.22*(broad-.5)+.28*(variation-1.)+.33*(drift-.5);
      float shoulder=1.-smoothstep(4.5,8.,track+2.7*(crust-.5));
      float mud=smoothstep(.65,.97,earth+.11*shoulder+.07*crust);
      float rut=abs(abs(track-3.)-1.14)+.058*(grain.r-.5);
      float wheel=1.-smoothstep(.16,.33,rut);
      float phase=(along+.34*rut)*(24./.61)+.42*(grain.b-.5);
      float lug=smoothstep(-.4,.21,cos(phase)+.42*(speck-.5))*(1.-smoothstep(.022,.095,pxMetres));
      float ridge=1.-smoothstep(.014,.089,abs(rut-.28));
      vec2 grit=texture(uNoise,xzS*.46).gb-.5;
      float fidelity=uPersp>.5 ? 1.-smoothstep(65.,620.,eyeDist) : 1.-smoothstep(140.,680.,uSpan);
      vec3 snow=vec3(.826,.865,.923)*(.94+.21*(rough-.5)+.028*fur*fallow+.088*(powder-.5)+.17*(drift-.5)+.17*(fields-.85));
      snow*=.84+.16*smoothstep(.27,.75,surface.r);
      snow*=1.-.19*smoothstep(.5,.8,grain.r*.55+crust*.45+fur*.09);
      snow=mix(snow,mix(vec3(.19,.16,.15),vec3(.52,.46,.41),crust),mud);
      snow*=1.-shoulder*(.11+.14*rough)-wheel*(.15+.21*lug+.061*crust);
      snow+=vec3(.067,.08,.105)*ridge;
      snow*=1.-.106*rows*fallow*(1.-shoulder)*smoothstep(.25,1.,fur);
      snow+=.029*rows*fallow*sin(till*8.15+1.21*grain.r);
      float cut=smoothstep(.30,.65,wheel+.18*grit.y);
      snow=mix(snow,vec3(.39,.34,.31)*(.65+.88*crust),cut*(.41+.38*lug));
      snow+=.065*(1.-smoothstep(.025,.19,abs(rut-.39)))*crust;
      albedo=mix(base,snow,fidelity*(1.-smoothstep(.035,.18,surface.g-surface.r)));
      // Close-up PBR Layer 5 snow sastrugi & frozen clods tangent-space relief + POM self-shadowing.
      float closeDetail=1.-smoothstep(.018,.11,pxMetres);
      vec2 windUV=vec2(dot(xzS,vec2(.86,.51)),dot(xzS,vec2(-.51,.86)));
      if(closeDetail>.02){
        vec2 sUv=windUV*.22;
        vec4 sAlb=texture(uPbrAlbedo,vec3(sUv,5.));
        vec4 sNhr=texture(uPbrNhr,vec3(sUv,5.));
        albedo*=mix(vec3(1.),sAlb.rgb,.40*closeDetail);
        ao*=mix(1.,sAlb.a,.48*closeDetail)*pomSelf;
        n=perturbNormal(n,p,sUv,sNhr.xy*2.-1.,.68*closeDetail);
      }
      // Smooth distant 20m hill polygon creases into gentle organic winter dunes.
      if(eyeDist>35.){
        float farWave=smoothstep(35.,175.,eyeDist);
        vec2 duneN=vec2(noise(xz*.038)-.5,noise(xz*.038+11.3)-.5)*.16;
        n=normalize(mix(n,normalize(vec3(duneN.x,1.,duneN.y)),farWave*.18));
      }
      float sasA=texture(uNoise,windUV*vec2(.09,.36)).r;
      float sasB=texture(uNoise,windUV*vec2(.32,1.18)+.21*sasA).g;
      float ripple=(.14+.24*mud+.25*lug)*fidelity;
      n=normalize(n+vec3(grit.x,0.,grit.y)*ripple+vec3(.09,0.,-.13)*(crust-.5)+vec3((sasA-.5)*.20,0.,(sasB-.5)*.24)*fidelity);
      vec2 uvBoot=(xzS-uOrigin)/80.+.5;
      float fade=1.-smoothstep(.42,.497,max(abs(uvBoot.x-.5),abs(uvBoot.y-.5)));
      float sole=texture(uBoots,uvBoot).r;
      float bank=textureOffset(uBoots,uvBoot,ivec2(-1,1)).r-sole;
      albedo*=1.-fade*(sole*(.42+.26*crust)-.29*bank);
      n=normalize(n+vec3(bank*.32,0.,-bank*.24)*fade);
      // Pockets of older damage show through windblown snow along churned ground.
      vec2 cell=xzS/2.95, tile=floor(cell);
      vec2 pocket=fract(cell)-.5+.45*(vec2(hash(tile+6.),hash(tile+2.))-.5);
      float worn=smoothstep(.57,.81,.45*earth+.12*shoulder+.65*hash(tile+19.));
      float size=.086+.385*hash(tile+64.);
      float radius=length(pocket)*2.95/size+.64*(powder-.5)+.57*(crust-.5);
      float scar=worn*fidelity*(1.-smoothstep(.20,.28,length(pocket)));
      float pit=scar*(1.-smoothstep(.24,1.08,radius));
      float lip=scar*(1.-smoothstep(.0,.48,abs(radius-1.)));
      albedo=mix(albedo,vec3(.31,.245,.201)*(.52+.92*crust),pit);
      albedo+=.085*lip;
      n=normalize(n-vec3(pocket.x,0.,pocket.y)*(3.1*lip+pit));
      pbrRough=mix(.54,.76,mud);
      pbrRough=mix(pbrRough,.24,wheel*(1.-mud*.55));
      pbrRough=mix(pbrRough,.38,smoothstep(.76,.98,powder)*.5);
      sheen=.055+.24*wheel*(1.-mud*.45)+.19*smoothstep(.78,.99,powder);
      // Ultra-fine sub-pixel sun-glint snow crystal micro-sparkles strictly up close in perspective.
      if(uPersp>.5 && closeDetail>.2 && uThermal<.5){
        float nearGlint=1.-smoothstep(4.,22.,length(p-uEye));
        if(nearGlint>.01){
          vec2 scell=floor(xz*115.+viewDir.xz*16.);
          float glint=step(.9955,hash(scell))*nearGlint*closeDetail*(1.-mud)*(1.-wheel*.8)*smoothstep(.2,.8,slope)*shadow;
          emit+=vec3(.95,1.02,1.12)*glint*.26;
        }
      }
      float detailFade=uPersp>.5 ? 1.-smoothstep(260.,780.,eyeDist) : 1.-smoothstep(420.,680.,uSpan);
      if(detailFade>.005){
        for(int i=0;i<uHullCount;i++){
          vec2 d=p.xz-uHull[i].xy, r=uHull[i].zw;
          vec2 q=vec2(dot(d,r),dot(d,vec2(-r.y,r.x)));
          vec2 dist=max(abs(q)-vec2(2.84,1.08),vec2(0));
          ao*=1.-.72*detailFade*exp(-dot(dist,dist)*1.76);
          float lamp=abs(q.y)-.92;
          float lampBoost=(1.+1.5*(1.-uWeather.y)+.5*uWeather.x)*detailFade;
          emit+=vec3(.22,.125,.042)*lampBoost*exp(-.46*(q.x-5.2)*(q.x-5.2)-lamp*lamp/.52);
        }
        for(int i=0;i<uMarkCount;i++){
          vec3 mark=uMark[i];
          vec2 away=(p.xz-mark.xy)/max(.001,mark.z);
          if(dot(away,away)>10.)continue;
          float radius=length(away);
          vec2 ray=away/max(.1,radius);
          vec3 soil=textureLod(uNoise,p.xz*.31,0.).rgb;
          float fingers=textureLod(uNoise,ray*.14+mark.xy*.012,1.).g;
          float radial=.38*(fingers-.5)+.57*(grain.r-.5)+.44*(soil.r-.5);
          float d=radius+radial;
          float scar=(1.-smoothstep(.85,1.21,d))*detailFade;
          float spray=smoothstep(.56,.72,soil.g+.31*fingers+.16*(grain.r-.5)-.14*radius)
              *(1.-smoothstep(1.13,2.94,d))*detailFade;
          float dust=(1.-smoothstep(.64,2.29,d))*detailFade;
          vec3 earth=vec3(.284,.237,.204)*(.25+.49*rough+.8*soil.b);
          albedo=mix(albedo,earth,.36*dust+.61*spray);
          albedo=mix(albedo,earth,scar);
          ao*=1.-.62*detailFade*(1.-smoothstep(.18,.96,d));
          n=normalize(n+vec3(soil.r-.5,0.,soil.g-.5)*(scar+spray)*1.3);
          float rim=(smoothstep(.34,.81,d)-smoothstep(.8,1.24,d))*detailFade;
          n=normalize(n+vec3(away.x,0.,away.y)*rim*(.81+1.25*(speck-.5)));
        }
      }
    }else albedo=base;
    float scar=smoothstep(.08,.99,vLocal.y+1.39*(rough-.5)+.53*(1.-n.y));
    vec3 scree=texture(uNoise,p.xz*.47).rgb;
    float crustBreak=smoothstep(.22,.74,scar+.68*(scree.r-.5)+.43*(grain.r-.5));
    albedo=mix(albedo,vec3(.31,.27,.25)*(.25+.68*rough+.83*scree.b),crustBreak);
    n=normalize(n+vec3(scree.r-.5,0.,scree.g-.5)*crustBreak);
    ao*=1.-.33*scar;
    if(uCombined>.5){
      vec2 rel=xz-vec2(${crossing.x.toFixed(5)},${crossing.z.toFixed(5)});
      mat2 rot=mat2(${Math.cos(crossing.yaw)},${Math.sin(crossing.yaw)},${-Math.sin(crossing.yaw)},${Math.cos(crossing.yaw)});
      vec2 river=rot*rel;
      if(abs(river.x)<16.&&abs(river.y)<112.){
        float along=abs(river.y);
        float bend=1.6*sin(.08*river.y)+.07*river.y;
        float bank=abs(river.x-bend)+2.*(rough-.5)+.78*(scree.b-.5);
        float mask=(1.-smoothstep(4.55,6.45,bank))*(1.-smoothstep(65.,108.,along));
        vec3 ice=mix(vec3(.20,.35,.40),vec3(.69,.8,.83),smoothstep(.15,.83,rough*.73+variation*.12+.1*grain.r));
        ice+=vec3(.13)*smoothstep(3.,6.,bank)+.05*scree;
        albedo=mix(albedo,ice,mask*(1.-scar));
        pbrRough=mix(pbrRough,.14,mask*(1.-scar));
      }
      vec2 barn=xz-vec2(${farm.x.toFixed(4)},${farm.z.toFixed(4)});
      vec2 floorUV=mat2(${farm.c},${farm.s},${-farm.s},${farm.c})*barn;
      if(abs(floorUV.x)<${(farm.w * 0.5).toFixed(4)}&&abs(floorUV.y)<${(farm.d * 0.5).toFixed(4)}){
        float plank=floor(floorUV.x*3.1);
        float stain=noise(vec2(floorUV.x*54.,floorUV.y*1.7));
        float seam=smoothstep(.02,.07,abs(fract(floorUV.x*3.1)-.5));
        vec3 boards=vec3(.46,.345,.258)*(.5+.32*hash(vec2(plank,31.))+.4*stain)*(.65+.35*seam);
        albedo=mix(albedo,boards,(1.-scar)*(.88+.12*grain.g));
      }
    }
    // Worn boards and muddy verges are part of the cut itself.
    vec2 local=xzS-vec2(${sectors.F2.at[0]}.,${sectors.F2.at[1]}.);
    if(abs(local.x)<44.&&abs(local.y)<135.){
      float t=local.y, side=sign(local.x);
      float u=local.x-side*(21.+5.25*sin(t*.097+side)+2.*sin(t*.177));
      float trench=(1.-smoothstep(1.66,2.52,abs(u)+.32*(variation-1.)))*
        smoothstep(8.,11.,abs(t))*(1.-smoothstep(115.,119.,abs(t)));
      float lip = smoothstep(1.22,1.66,abs(u))*(1.-smoothstep(3.2,5.1,abs(u)+.65*(scree.r-.5)));
      ao*=1.-.44*lip*trench-.34*lip*smoothstep(10.,17.,abs(t))*(1.-smoothstep(112.,120.,abs(t)));
      float v=3.78*t+.04*u+.013*(grain.b-.5);
      float row=floor(v);
      float rim=abs(fract(v)-.5);
      float timber=(1.-smoothstep(.415,.49,rim))*(1.-smoothstep(.83,.88,abs(u)+.12*hash(vec2(row,side))));
      timber*=1.-smoothstep(.035,.12,pxMetres);
      float fibre=noise(vec2(u*2.,t*96.));
      vec3 wood=vec3(.39,.30,.218)*(.61+.41*hash(vec2(row,3.))+.23*fibre+.19*rough);
      float pin=length(vec2(abs(u)-.61,(fract(v)-.5)*.24));
      wood*=.63+.37*smoothstep(.011,.026,pin);
      vec3 dirt=vec3(.24,.194,.155)*(.58+.44*rough+.21*variation);
      float verge=(1.-smoothstep(3.,7.7,abs(u)+1.62*(variation-1.)+2.55*(grain.r-.5)))
        *smoothstep(5.,14.,abs(t))*(1.-smoothstep(114.,126.,abs(t)));
      float churn=smoothstep(.32,.68,.39*scree.r+.42*grain.g+.43*rough);
      albedo=mix(albedo,dirt*(.66+.85*scree.g),verge*(.15+.81*churn));
      float spoil=verge*smoothstep(.31,.82,rough+.74*(scree.r-.25)+.19*variation);
      albedo=mix(albedo,dirt*(.53+.66*scree.b),.66*spoil);
      n=normalize(n+spoil*.97*(scree-.5));
      float wet=.55+.54*scree.b+.24*grain.r;
      timber*=.72+.28*smoothstep(.34,.59,churn+.28*speck);
      albedo=mix(albedo,mix(dirt,wood,timber)*wet,trench);
      n=normalize(n+vec3(0.,0.,(fract(v)-.5)*.45)*timber*trench);
      pbrRough=mix(pbrRough,mix(.82,.62,timber),trench);
      ao*=1.-trench*(.09+.34*smoothstep(1.,1.61,abs(u)));
    }
 }else if(mat==11.||mat==16.){
    // Leave the glazing free of the paint, snow and mud finish.
    albedo=base;
 }else if(uSpan<480. || uPersp>.5){
    float deck=0.,nearest=1e8;
    if(vehicle)for(int i=0;i<8;i++){
      vec2 delta=p.xz-uHull[i].xy;
      float d=dot(delta,delta);
      if(d<nearest){nearest=d;deck=uDeck[i];}
    }
    ${OBJECT_FINISH("p.y-deck")}
    if(mat==3.) emit=albedo*1.38;
    if(mat==7.) emit=albedo*2.28;
 }else{
    albedo*=.91+.1*variation;
    if(mat==13.)albedo=mix(albedo,vec3(.82,.87,.90),smoothstep(.04,.64,n.y+.34*(variation-1.)+.18*(fract(vMat.w)-.5)));
    if(mat==3.)emit=albedo*1.32;
    if(mat==7.)emit=albedo*2.28;
 }
 float cover=smoothstep(.23,.83,noise(xz*.00115+uTime*vec2(.004,.001))+.3*noise(xz*.0025)-.16);
 float fxFade=uPersp>.5 ? 1. : 1.-smoothstep(850.,1400.,uSpan);
 if(fxFade>.005)for(int i=0;i<6;i++){
   vec4 plume=uSmoke[i];
   if(plume.w<=0.)break;
   vec2 offset=(xz-plume.xy)/plume.z;
   float d=dot(offset,offset);
   shadow*=1.-plume.w*fxFade*(1.-smoothstep(.06,1.08,d+.24*(variation-1.)));
 }
 float dusk=1.-clamp(uWeather.y,0.,1.);
 float squall=clamp(uWeather.x,0.,1.);
 float lit=shadow*(1.-.155*cover)*(1.-.38*squall);
 vec3 sunTint=mix(vec3(1.298,1.143,.878),vec3(.92,.62,.42),dusk*.78);
 vec3 ambLo=mix(vec3(.28,.33,.41),vec3(.14,.20,.31),dusk);
 vec3 ambHi=mix(vec3(.50,.56,.69),vec3(.24,.33,.49),dusk);
 ${PBR_LIGHTING}
 bool glass=(mat==11.||mat==16.) && uThermal<.5;
 if(glass){
   rgb=glazing(p,n,viewDir,base,lit,mat==16.);
   // Lit village windows glow warmly into the polar dusk.
   if(mat==16. && base.r>.65) emit+=base*(.32+1.25*dusk);
 }
 if(fxFade>.005) for(int i=0;i<4;i++){
    vec4 light=uFlash[i];
    vec3 d=light.xyz-p;
    float bounce=1.;
    if(glass && light.w>0.){
      float sunward=max(0.,dot(reflect(-viewDir,n),d*inversesqrt(max(.001,dot(d,d)))));
      bounce=.1+7.*pow(sunward,33.);
    }
    emit+=vec3(1.,.415,.116)*light.w*fxFade*(1.+.75*dusk)*bounce/(1.3+dot(d,d));
 }
 rgb+=emit;
 float fogDist=uPersp>.5 ? length(p-uEye) : length(p-uCenter);
 // Snow squalls cut daylight visibility sharply while FLIR cuts straight through the whiteout.
 float fogFar=uThermal>.5 ? 1680. : mix(1520.,310.,squall);
 float fogNear=uThermal>.5 ? 85. : mix(65.,18.,squall);
 float fogAmt=uPersp>.5 ? smoothstep(fogNear,fogFar,fogDist)*.98 : smoothstep(80.,2900.,fogDist)*(.22+.32*squall);
 vec3 fogCol=mix(vec3(.73,.79,.85),vec3(.82,.86,.90),squall*.6)*mix(vec3(1.),vec3(.52,.60,.74),dusk);
 rgb=mix(rgb,fogCol,fogAmt);
 vec2 border=abs(xz-vec2(3000.,2000.))-vec2(2950.,1980.);
 float haze=smoothstep(100.,1800.,max(border.x,border.y));
 float mist=noise(xz*.0023+uTime*.012)+.5*noise(xz*.008);
 rgb=mix(rgb,vec3(.57,.65,.71)+.11*mist,haze);
 if(uThermal>.5){
   float luma=dot(rgb,vec3(.21,.72,.07));
   float heat=max(max(emit.r,emit.g),emit.b);
   float value=.06+.31*luma+heat;
   if(uMoving>.5 && (kind==0.||kind==1.||kind==6.||kind==12.||kind==15.||kind==2.||kind==9.))
     value+=.56;
   if(uThermal>2.5){
     // Phosphor NVG green
     float nv=clamp(.12+.95*luma+heat*1.6+(uMoving>.5?.14:0.),0.,1.6);
     rgb=vec3(.14,.92,.29)*nv+smoothstep(.85,1.4,nv)*vec3(.6,.95,.6);
   }else if(uThermal>1.5){
     // FLIR Black-Hot
     float inv=clamp(1.-value*.92,.04,.96);
     rgb=vec3(.88,.93,.96)*inv;
   }else{
     // FLIR White-Hot
     rgb=vec3(.84,.96,1.)*value+smoothstep(.68,1.,value)*vec3(.16,.04,0.);
   }
 }
 color=vec4(rgb,1.);
}`;
const skyFs = `#version 300 es
precision highp float;
in vec2 vUv;
uniform highp sampler2D uDepth;
uniform mat3 uBasis,uSun;
uniform vec2 uFov;
uniform float time;
uniform vec3 uWeather;
out vec4 color;
float h2(vec2 p){
 vec3 t=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
 t+=dot(t,t.yzx+33.33);
 return fract((t.x+t.y)*t.z);
}
float n2(vec2 p){
 vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
 return mix(mix(h2(a),h2(a+vec2(1,0)),b.x),mix(h2(a+vec2(0,1)),h2(a+1.),b.x),b.y);
}
void main(){
 float d=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r;
 if(d<.99992) discard;
 vec2 ndc=vUv*2.-1.;
 vec3 ray=normalize(uBasis*vec3(ndc/max(vec2(.1),uFov),-1.));
 float up=clamp(ray.y,-.12,1.);
 vec3 horiz=mix(vec3(.73,.79,.85),vec3(.82,.86,.90),uWeather.x*.6)*mix(vec3(1.),vec3(.52,.60,.74),1.-clamp(uWeather.y,0.,1.));
 vec3 zenith=mix(vec3(.31,.43,.56),vec3(.11,.17,.29),1.-clamp(uWeather.y,0.,1.));
 vec3 sky=mix(horiz,zenith,pow(max(0.,up),.56));
 if(ray.y>.005){
   vec2 cuv=ray.xz/(ray.y+.17)*.32+vec2(time*.007,time*.002);
   float c1=n2(cuv*3.2)+.5*n2(cuv*7.8)+.25*n2(cuv*16.);
   float c2=n2(cuv*1.5-vec2(time*.004,.003));
   float deck=smoothstep(.65,1.45,c1)*smoothstep(.01,.24,ray.y);
   sky=mix(sky,vec3(.84,.89,.93),deck*.6);
   sky=mix(sky,vec3(.60,.67,.74),smoothstep(.45,.95,c2)*smoothstep(.06,.35,ray.y)*.24);
 }
 float sunDot=max(0.,dot(ray,normalize(uSun[2])));
 sky+=vec3(1.,.90,.74)*(pow(sunDot,16.)*.20+pow(sunDot,180.)*.55)*(1.-.65*uWeather.x);
 float az=atan(ray.x,ray.z);
 float farRidge=.028+.019*sin(az*3.+.7)+.012*sin(az*7.4+2.1)+.006*n2(vec2(az*14.,1.7));
 if(ray.y<farRidge && ray.y>-.025){
   float mistBase=smoothstep(-.018,.012,ray.y);
   float crest=smoothstep(farRidge-.016,farRidge,ray.y);
   vec3 mtn=mix(horiz,mix(vec3(.61,.69,.77),vec3(.84,.89,.94),crest*.7),mistBase*.68);
   sky=mix(sky,mtn,smoothstep(farRidge+.003,farRidge-.005,ray.y));
 }
 float nearRidge=.010+.008*sin(az*5.3-1.4)+.005*n2(vec2(az*28.,5.1));
 if(ray.y<nearRidge && ray.y>-.025){
   float mistBase=smoothstep(-.015,.006,ray.y);
   vec3 woods=mix(horiz,vec3(.53,.60,.67),mistBase*.55);
   sky=mix(sky,woods,smoothstep(nearRidge+.002,nearRidge-.004,ray.y));
 }
 if(uWeather.z>.5){
   if(uWeather.z>2.5) sky=vec3(.07,.28,.12)*(dot(sky,vec3(.3,.5,.2))+.2);
   else if(uWeather.z>1.5) sky=vec3(.78,.83,.86);
   else sky=vec3(.10,.13,.16);
 }
 color=vec4(sky,1.);
}`;
const finish = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uImage;
uniform highp sampler2D uDepth;
uniform float uMetres,uPersp,uOpticMode,uEw;
uniform mat3 uBasis,uSun;
uniform vec2 uFov,uClip;
uniform vec2 uPx;
${CONTACT("24000.")}
uniform vec2 pixel,uSway;
uniform float time,signal,optical,digital;
uniform vec3 uWeather;
uniform vec4 uShock;
out vec4 color;
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
float linZ(float d){
 float n=uClip.x,f=uClip.y;
 return (2.*n*f)/max(.001,f+n-(d*2.-1.)*(f-n));
}
float perspContact(vec2 uv,float dRaw,float jitter){
 float z=linZ(dRaw);
 if(z>64. || z<uClip.x+.1) return 0.;
 float fade=1.-smoothstep(22.,64.,z);
 float stepA=clamp(8./max(1.2,z),1.5,6.5);
 float stepB=clamp(22./max(1.5,z),4.,14.);
 float occ=0.;
 float a0=jitter*1.570796;
 vec2 dir=vec2(cos(a0),sin(a0));
 for(int i=0;i<4;i++){
   float sp=(i%2==0) ? stepA : stepB;
   vec2 off=dir*sp*pixel;
   float zA=linZ(texture(uDepth,clamp(uv+off,vec2(.001),vec2(.999))).r);
   float zB=linZ(texture(uDepth,clamp(uv-off,vec2(.001),vec2(.999))).r);
   float dA=z-zA,dB=z-zB;
   float maxD=(i%2==0) ? .65 : 1.55;
   if(dA>.025 && dA<maxD) occ+=smoothstep(.025,.24,dA)*(1.-smoothstep(maxD*.48,maxD,dA));
   if(dB>.025 && dB<maxD) occ+=smoothstep(.025,.24,dB)*(1.-smoothstep(maxD*.48,maxD,dB));
   dir=mat2(.707107,.707107,-.707107,.707107)*dir;
 }
 float aoOut=min(.38,occ*.098*fade);
 // 4-step true 3D view-space sun contact shadow (zero flat-plane banding rings, crisp grounding).
 if(z<24.){
   vec3 sunL=normalize(uSun[2]);
   vec3 sunV=vec3(dot(sunL,uBasis[0]),dot(sunL,uBasis[1]),dot(sunL,uBasis[2]));
   vec2 ndc=uv*2.-1.;
   vec3 posV=vec3((ndc/max(vec2(.1),uFov))*z,-z);
   float cHit=0.;
   for(int i=1;i<=4;i++){
     float distStep=(float(i)-.35*jitter)*.11;
     vec3 sampV=posV+sunV*distStep;
     float sampZ=-sampV.z;
     if(sampZ<=uClip.x+.05) break;
     vec2 suv=.5+.5*(sampV.xy/sampZ)*uFov;
     if(suv.x<.002||suv.x>.998||suv.y<.002||suv.y>.998) break;
     float sz=linZ(texture(uDepth,suv).r);
     float diff=sampZ-sz;
     if(diff>.035 && diff<.42) cHit=max(cHit,smoothstep(.035,.14,diff)*(1.-smoothstep(.24,.42,diff)));
   }
   aoOut=min(.50,aoOut+cHit*.25*(1.-smoothstep(14.,24.,z))*(1.-.5*uWeather.x));
 }
 return aoOut;
}
void main(){
 float g=grain(gl_FragCoord.xy+floor(time*17.));
 float line=grain(vec2(floor(gl_FragCoord.y/5.),floor(time*20.)));
 float ewBand=uEw>0.01 ? step(.72-uEw*.35,grain(vec2(floor(gl_FragCoord.y/3.),floor(time*28.))))*uEw : 0.;
 float glitch=pow(1.-signal,3.)+ewBand*.42;
 vec2 baseUv=vUv;
 if(uPersp<.5) baseUv=clamp(baseUv+uSway,vec2(.001),vec2(.999));
 // Subtle wide-angle GoPro / FPV barrel warp normalized so all four corners stay strictly in-bounds.
 if(uPersp>.5 && (uOpticMode==1. || uOpticMode==3.)){
   vec2 d=baseUv-.5;
   float r2=dot(d,d);
   float k=uOpticMode==3. ? .09 : .055;
   baseUv=.5+d*(1.+k*r2)/(1.+k*.5);
 }
 // Expanding supersonic blast shockwave air-refraction ring (N-wave radial lens warp).
 if(uPersp>.5 && uShock.w>.001){
   vec2 sd=(baseUv-uShock.xy)*vec2(pixel.y/max(1e-6,pixel.x),1.);
   float sr=length(sd);
   float delta=sr-uShock.z;
   float ring=exp(-delta*delta*420.)*(delta*38.)*uShock.w;
   baseUv=clamp(baseUv+normalize(sd+vec2(1e-5))*ring*.014,vec2(.001),vec2(.999));
 }
 vec2 uv=clamp(baseUv+vec2((.038*glitch+.028*ewBand)*(line-.5)*step(.76,line),0.),vec2(.001),vec2(.999));
 vec2 sampleUv=uv;
 if(digital>.001 && uPersp<.5){
   float pxStep=mix(1.,4.2,pow(digital,.82));
   vec2 cell=pixel*pxStep;
   vec2 qUv=clamp((floor(uv/cell)+.5)*cell,vec2(.001),vec2(.999));
   sampleUv=mix(uv,qUv,smoothstep(0.,.18,digital));
 }
 float depthRaw=texture(uDepth,sampleUv).r;
 vec3 a=texture(uImage,sampleUv).rgb;
 vec3 rgb=a;
 if(!(uPersp>.5 && depthRaw>=.99992)){
   float aaW=uPersp<.5 ? 1.-smoothstep(.04,.24,digital) : 1.;
   if(aaW>.01){
     vec3 b=texture(uImage,sampleUv+vec2(pixel.x,0)).rgb;
     vec3 c=texture(uImage,sampleUv+vec2(0,pixel.y)).rgb;
     vec3 d=texture(uImage,sampleUv-pixel).rgb;
     float contrast=length(b+c-d-a);
     rgb=mix(a,(a+b+c+d)*.25,smoothstep(.12,.75,contrast)*.58*aaW);
   }
 }
 if(uPersp>.5 && uOpticMode==1.){
   // Very subtle edge-only optical lens dispersion on consistent pre-composited sky+plumes image.
   float edgeR=smoothstep(.18,.68,length(uv-.5));
   vec2 off=(uv-.5)*.0014*edgeR;
   rgb.r=mix(rgb.r,texture(uImage,clamp(uv+off,vec2(.001),vec2(.999))).r,.4);
   rgb.b=mix(rgb.b,texture(uImage,clamp(uv-off,vec2(.001),vec2(.999))).b,.4);
 }
 if(uPersp>.5 && uOpticMode==3.){
   // Analog FPV chroma bleed & rolling scanlines
   float scan=.91+.09*sin(gl_FragCoord.y*1.9+time*18.);
   rgb.r=texture(uImage,clamp(uv+vec2(pixel.x*2.4,0.),vec2(.001),vec2(.999))).r;
   rgb*=scan;
 }
 float detail=uPersp>.5 ? 0. : 1.-smoothstep(.08,.31,uMetres);
 if(uPersp>.5){
   if(depthRaw<.99992) rgb*=1.-perspContact(uv,depthRaw,g);
   // Fast 6-tap HDR bloom in perspective cameras so jets, flares, shells, tracers & blasts glow cinematically.
   if(uWeather.z<.5){
     vec3 pGlow=vec3(0.);
     for(int i=0;i<6;i++){
       float ba=1.0472*float(i)+g*.5;
       vec2 bo=vec2(cos(ba),sin(ba))*pixel*8.5;
       pGlow+=max(vec3(0.),texture(uImage,clamp(uv+bo,vec2(.001),vec2(.999))).rgb-1.06);
     }
     rgb+=min(pGlow,vec3(16.,10.,5.))*.052;
   }
 }
 if(detail>0.){
   float z=(.5-depthRaw)*24000.;
   float focus=abs((uv.y-.51)*1.1-z*.29/max(8.,uMetres/pixel.y));
   float blur=smoothstep(.24,.91,focus)*detail;
   float occ=contact(z)*detail*(1.-.84*blur);
   vec3 soft=a,glow=vec3(0.);
   vec2 dir=vec2(1.,0.);
   for(int i=1;i<=6;i++) {
     dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
     vec2 offset=dir*sqrt(float(i)/6.)*pixel;
     if(blur>.02) soft+=texture(uImage,uv+offset*(.94+.0043*blur/pixel.y)).rgb;
     glow+=max(vec3(0.),texture(uImage,uv+offset*(.011/pixel.y)).rgb-1.08);
   }
   if(blur>.02) rgb=mix(rgb,soft/7.,detail*(.23+.6*blur));
   rgb+=min(glow,vec3(19.,12.,6.))*.058;
   rgb*=1.-occ;
 }

 vec2 p=uv-.5;
 rgb=(rgb-.42)*1.115+.42;
 float vig=uPersp>.5 ? (uOpticMode==2. ? .92 : .72) : .51;
 rgb*=1.-vig*dot(p,p);
 float noiseAmt=.019+.34*glitch+(uOpticMode==3. ? .055 : uOpticMode==2. ? .026 : 0.)+ewBand*.24;
 rgb+=vec3(.002,.003,.001)+(g-.5)*noiseAmt;
 // Two-stage UAV optics: Stage 1 optical telephoto lens (1x-4x), Stage 2 digital sensor crop (>4x).
 if(optical>0. && uPersp<.5){
   vec3 low=vec3(0.);
   float rad=1.+optical*1.45+digital*1.2;
   for(int i=0;i<6;i++){
     float ang=1.0472*float(i);
     low+=texture(uImage,clamp(sampleUv+vec2(cos(ang),sin(ang))*pixel*rad,vec2(.001),vec2(.999))).rgb;
   }
   low/=6.;
   float edgeR=smoothstep(.20,.72,length(uv-.5));
   vec2 caOff=(uv-.5)*(.0012*optical+.0018*digital)*edgeR;
   rgb.r=mix(rgb.r,texture(uImage,clamp(sampleUv+caOff,vec2(.001),vec2(.999))).r,.32*optical);
   rgb.b=mix(rgb.b,texture(uImage,clamp(sampleUv-caOff,vec2(.001),vec2(.999))).b,.32*optical);
   rgb=mix(rgb,low,optical*.18*(1.-.55*digital));
   rgb=mix(rgb,vec3(.68,.75,.81),optical*.065)+(g-.5)*optical*.032;
   if(digital>.001){
     // Stage 2: authentic UAV CMOS digital sensor crop — stepped pixels, mild 4:2:0 chroma soft bleed,
     // subtle unsharp-mask edge ringing, and high-ISO luminance/chroma sensor noise (no artificial CRT bars).
     float pxStep=mix(1.,4.2,pow(digital,.82));
     vec2 cOff=vec2(pixel.x*pxStep*.42,0.);
     rgb.r=mix(rgb.r,texture(uImage,clamp(sampleUv+cOff,vec2(.001),vec2(.999))).r,.26*digital);
     rgb.b=mix(rgb.b,texture(uImage,clamp(sampleUv-cOff,vec2(.001),vec2(.999))).b,.22*digital);
     vec3 halo=clamp((rgb-low)*(.36*digital),vec3(-.065),vec3(.065));
     rgb+=halo;
     vec2 blk=floor(gl_FragCoord.xy/max(1.5,pxStep));
     float gBlk=grain(blk+floor(time*15.));
     float gChroma=grain(blk+vec2(31.7,11.3)+floor(time*15.));
     rgb=mix(rgb,vec3(.65,.72,.78),digital*.095);
     rgb+=vec3(gBlk-.5,(gBlk-.5)*.94,(gChroma-.5)*1.06)*(.072*digital);
     rgb*=1.-(.14*digital)*dot(p,p);
   }
 }
 if(uWeather.z<.5){
   rgb*=mix(vec3(.44,.55,.77),vec3(1.),uWeather.y);
   rgb+=max(vec3(0.),rgb-.52)*.36*(1.-uWeather.y);
 }
 float storm=uWeather.x*(uPersp>.5 ? 1. : 1.-smoothstep(.45,1.3,uMetres));
 if(storm>.001 && uWeather.z<.5){
   if(uPersp>.5){
     // World-ray-locked fine windblown snow flurries during squalls (no flat screen-glued dots).
     rgb=mix(rgb,vec3(.78,.83,.88),.11*storm);
     vec2 ndc=uv*2.-1.;
     vec3 ray=normalize(uBasis*vec3(ndc/max(vec2(.1),uFov),-1.));
     vec2 ang=vec2(atan(ray.x,ray.z),asin(clamp(ray.y,-.95,.95)));
     for(int i=0;i<2;i++){
       float li=float(i);
       vec2 cell=ang*(34.+li*24.)-time*vec2(1.45+li*.65,-.75-li*.42);
       vec2 fl=floor(cell), fr=fract(cell);
       vec2 ctr=vec2(grain(fl),grain(fl+17.31))*.64+.18;
       vec2 df=fr-ctr;
       float streak=length(vec2(df.x-.38*df.y,df.y*1.65+df.x*.35));
       float softFlake=(1.-smoothstep(.02,.095,streak))*step(.42,grain(fl+9.1));
       rgb+=vec3(.13*storm*(1.-.3*li)*softFlake);
     }
   }else{
     rgb=mix(rgb,vec3(.78,.83,.88),.17*storm);
     for(int i=0;i<3;i++){
       float layer=float(i);
       vec2 cell=gl_FragCoord.xy/(19.+layer*14.)-time*vec2(4.+layer,-2.1-.6*layer);
       vec2 center=vec2(grain(floor(cell)),grain(floor(cell)+19.71))*.7+.15;
       vec2 delta=fract(cell)-center;
       float flake=length(vec2(delta.x-.45*delta.y,delta.y*2.+delta.x));
       rgb+=vec3(.31*storm*(1.-smoothstep(.01,.105,flake)));
     }
   }
 }
 // Volumetric winter sunbeams / god-rays when looking toward the low sun through trees & smoke.
 if(uPersp>.5 && uWeather.z<.5){
   vec3 sunL=normalize(uSun[2]);
   vec3 sunV=vec3(dot(sunL,uBasis[0]),dot(sunL,uBasis[1]),dot(sunL,uBasis[2]));
   if(sunV.z<-.12){
     vec2 sunUv=.5+.5*(sunV.xy/(-sunV.z))*uFov;
     vec2 ndc=uv*2.-1.;
     vec3 ray=normalize(uBasis*vec3(ndc/max(vec2(.1),uFov),-1.));
     float sunAlign=pow(max(0.,dot(ray,sunL)),4.5);
     if(sunAlign>.02){
       vec2 delta=(sunUv-uv)*.11;
       vec2 sUv=uv+delta*g;
       float shaft=0.;
       for(int i=0;i<5;i++){
         sUv+=delta;
         if(sUv.x>0.&&sUv.x<1.&&sUv.y>0.&&sUv.y<1.){
           shaft+=step(.99985,texture(uDepth,sUv).r);
         }
       }
       shaft*=.2;
       vec3 beamCol=mix(vec3(1.,.90,.74),vec3(1.,.64,.38),1.-clamp(uWeather.y,0.,1.));
       rgb+=beamCol*shaft*sunAlign*(.20+.12*uWeather.x)*(1.-.38*uWeather.x);
     }
   }
 }
 // Linear-space ACES Filmic tone mapping preserves crisp bright snow and silky fire highlights.
 if(uWeather.z<.5){
   vec3 lin=pow(max(vec3(0.),rgb),vec3(2.2))*.84;
   vec3 aces=(lin*(2.51*lin+.03))/(lin*(2.43*lin+.59)+.14);
   vec3 filmic=pow(clamp(aces,0.,1.),vec3(1./2.2));
   color=vec4(mix(min(rgb,vec3(1.)),filmic,.82),1.);
 }else{
   vec3 high=max(vec3(0.),rgb-.85);
   color=vec4(min(rgb,vec3(.85))+.15*(1.-exp(-high/.23)),1.);
 }
}`;

// Cache small rim clods and stubble with the near forest. Sample the live
// ground so a later impact cannot leave clumps suspended over the new pit.
function rimDetails(group, cam, craters, floor, range) {
  for (const [x, z, r] of craters) {
    if (Math.abs(x - cam.x) > range || Math.abs(z - cam.z) > range) continue;
    const random = mulberry32(Math.floor(x * 781 + z * 573));
    for (let i = 0; i < 42; i++) {
      const angle = i * 2.39 + random(),
        spread = random();
      const d = r * (0.83 + spread * spread * 1.36),
        u = x + d * Math.cos(angle),
        v = z + d * Math.sin(angle);
      const size = (0.08 + random() ** 3 * 0.4) * (1 - 0.52 * spread);
      const h = floor(u, v);
      group.add(
        "plate",
        u,
        h,
        v,
        size * 1.45,
        size * 0.76,
        size,
        i % 3 ? 0x594638 : 0x352f2d,
        angle,
        random() - 0.5,
        random() - 0.5,
      );
      if (i % 8 === 0 && d > r) {
        for (let j = 0; j < 4; j++) {
          const a = angle + j * 1.71;
          const dx = Math.cos(a) * random() * 0.24,
            dz = Math.sin(a) * random() * 0.26;
          group.beam(
            [u, h - 0.045, v],
            [u + dx, h + 0.14 + random() * 0.35, v + dz],
            0.023,
            0.022,
            0x645239,
            0,
            "cone",
          );
        }
      }
    }
  }
}
// Scatter dry winter grass tufts, snowdrifts, stones and twigs near the camera
// so eye-level perspective and close drone views feel grounded and tactile.
function nearProps(group, cam, floor) {
  const view = cam.view;
  const cx = cam.persp ? view.eye[0] : cam.x;
  const cz = cam.persp ? view.eye[2] : cam.z;
  const rad = cam.persp ? 52 : 48;
  const cell = 7;
  const roads = nearbyRoads(cx, cz);
  const onRoad = (px, pz) => {
    for (let i = 0; i < roads.length; i += 4) {
      const rx = roads[i],
        rz = roads[i + 1],
        dx = roads[i + 2],
        dz = roads[i + 3];
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((px - rx) * dx + (pz - rz) * dz) / l2));
      if (Math.hypot(px - (rx + dx * t), pz - (rz + dz * t)) < 6.2) return true;
    }
    return false;
  };
  // Scatter concertina barbed-wire entanglements & wooden ammo crates along F2 trench parapets (visual-only, zero nav impact).
  const [tcx, tcz] = sectors.F2.at;
  if (Math.hypot(cx - tcx, cz - tcz) < rad + 130) {
    const gates = [-97, -79, -60, -43, -27, 21, 35, 50, 67, 86, 105];
    const ends = [
      [-113, -12],
      [12, 115],
    ];
    for (const side of [-1, 1]) {
      for (const [a, b] of ends) {
        for (let t = a; t <= b; t += 4.2) {
          if (gates.some((g) => Math.abs(t - g) < 3.1)) continue;
          const x0 = tcx + side * (21 + 5.25 * Math.sin(t * 0.097 + side) + 2 * Math.sin(t * 0.177));
          const x1 = tcx + side * (21 + 5.25 * Math.sin((t + 2) * 0.097 + side) + 2 * Math.sin((t + 2) * 0.177));
          const wx = x0 + side * 4.55;
          const wz = tcz + t;
          const dist = Math.hypot(wx - cx, wz - cz);
          if (dist > rad || onRoad(wx, wz)) continue;
          const wy = floor(wx, wz);
          const yaw = Math.atan2(-(2), x1 - x0);
          // Concertina steel wire coil + supporting timber pickets.
          group.add("wire", wx, wy + 0.42, wz, 3.6, 0.88, 0.88, 0x3b4043, yaw, 0, 0, 10);
          group.add("bark", wx + side * 0.25, wy + 0.46, wz - 1.4, 0.09, 1.05, 0.09, 0x4b3b2e, 0.1, 0.15 * side, 0, 18);
          group.add("bark", wx - side * 0.2, wy + 0.46, wz + 1.4, 0.09, 1.05, 0.09, 0x4b3b2e, 0.1, -0.12 * side, 0, 18);
          // Wooden ammunition crate tucked safely against inner trench fire-step every ~16 m.
          if (Math.abs(Math.round(t)) % 16 < 4) {
            const ax = x0 + side * 1.15,
              az = wz + 0.45,
              ay = floor(ax, az);
            group.add("box", ax, ay + 0.19, az, 0.72, 0.36, 0.42, 0x555b43, yaw + 0.25, 0, 0, 0);
            group.add("box", ax, ay + 0.37, az, 0.75, 0.05, 0.44, 0x3a4031, yaw + 0.25, 0, 0, 0);
            group.add("box", ax, ay + 0.25, az, 0.14, 0.08, 0.46, 0x262b2c, yaw + 0.25, 0, 0, 10);
          }
        }
      }
    }
  }
  const i0 = Math.floor((cx - rad) / cell),
    i1 = Math.floor((cx + rad) / cell);
  const j0 = Math.floor((cz - rad) / cell),
    j1 = Math.floor((cz + rad) / cell);
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const rng = mulberry32(((i * 73856093) ^ (j * 19349663)) >>> 0);
      const bx = (i + 0.15 + rng() * 0.7) * cell;
      const bz = (j + 0.15 + rng() * 0.7) * cell;
      const d = Math.hypot(bx - cx, bz - cz);
      if (d > rad || d < 2.2) continue;
      const by = floor(bx, bz);
      if (!cam.persp && !visible(view, { x: bx, z: bz }, by + 0.4, 3.5)) continue;
      if (onRoad(bx, bz)) continue;
      const roll = rng();
      if (roll < 0.50) {
        const count = d < 32 ? 3 : 2;
        for (let k = 0; k < count; k++) {
          const ux = bx + (rng() - 0.5) * 1.4,
            uz = bz + (rng() - 0.5) * 1.4;
          const uy = floor(ux, uz);
          const s = 0.34 + rng() * 0.42;
          group.add("tuft", ux, uy + s * 0.38, uz, s, s * (0.85 + rng() * 0.45), s, 0x8f7a55, rng() * 6.28, 0, 0, 19);
        }
      } else if (roll < 0.78) {
        const w = 1.2 + rng() * 2.1,
          h = 0.14 + rng() * 0.22;
        group.add("drift", bx, by + h * 0.22, bz, w, h, w * (0.65 + rng() * 0.4), 0xdde5ec, rng() * 6.28, 0, 0, 20);
      } else if (roll < 0.83) {
        // Occasional cut tree stump with snow-dusted top near forest edges.
        const st = 0.34 + rng() * 0.26;
        group.add("stump", bx, by + st * 0.32, bz, st * 0.95, st * 0.85, st * 0.95, 0x4f3d30, rng() * 6.28, 0, 0, 18);
      } else {
        const s = 0.14 + rng() * 0.24;
        group.add("plate", bx, by + s * 0.25, bz, s * 1.5, s * 0.68, s * 1.2, 0x4b423a, rng() * 6.28, 0.2 * (rng() - 0.5), 0.2 * (rng() - 0.5), 4);
        if (d < 34) {
          group.add("bark", bx + 0.35, by + 0.05, bz - 0.2, 0.045, 0.65 + rng() * 0.6, 0.045, 0x45372d, rng() * 6.28, 1.48, 0, 18);
        }
      }
    }
  }
}

// Cache an expanded projected rectangle. Its margin covers motion within
// the cell, tilt and azimuth buckets, tree crowns and off-screen casters.
function details(trees, cam, craters, floor, lite = false, farOut = null) {
  const { sin, cos } = Math;
  const group = batch();
  const spanBucket = cam.span < 95 ? 85 : cam.span < 190 ? 165 : cam.span < 310 ? 285 : 410;
  const bucket = {
    span: spanBucket,
    ratio: cam.ratio,
    pitch: Math.max(0.45, Math.floor(cam.pitch * 6) / 6),
    persp: !!cam.persp,
    view: cam.view,
  };
  const nearRange = lite ? 240 : cam.persp ? 255 : Math.min(540, footprint(bucket, 185, 20) + 96);
  const maxRange = !lite && cam.persp && farOut ? 760 : nearRange;
  if (!lite && (spanBucket < 200 || cam.persp)) rimDetails(group, cam, craters, floor, cam.persp ? 250 : nearRange);
  if (!lite && (cam.persp || spanBucket < 120)) nearProps(group, cam, floor);
  const view = cam.view;
  const refX = cam.persp ? view.eye[0] : cam.x;
  const refZ = cam.persp ? view.eye[2] : cam.z;
  for (const [x, y, z, h] of trees) {
    const d = Math.hypot(x - refX, z - refZ);
    if (d > maxRange) continue;
    if (d > nearRange) {
      distantPine(farOut, x, y, z, h);
      continue;
    }
    // Distance-based 360-degree LOD in both perspective & ortho so orbiting/yawing NEVER rebuilds forest VBOs!
    const dEye = cam.persp ? Math.max(12, d) : bucket.span;
    const effSpan = cam.persp ? dEye * 1.05 : bucket.span;
    const pixels = (h * Math.min(960, cam.height)) / effSpan;
    const blend = 0.5 + 0.5 * sin(x * 31 + z * 13);
    if (effSpan >= (lite ? 140 : cam.persp ? 215 : 320) + blend * 90) {
      distantPine(farOut && cam.persp && d > 170 ? farOut : group, x, y, z, h);
      continue;
    }
    if (!lite && ((cam.persp && dEye < 64 + blend * 22) || (pixels > 58 + blend * 22 && effSpan < 150 + blend * 48))) {
      pine(group.add, mulberry32((x * 313 + z * 681) | 0), () => y, x, z, h);
      group.add("cone", x, y + h * 0.54, z, h * 0.22, h * 0.72, h * 0.22, 0x1e332f, blend * 6, 0, 0, 13.2);
      continue;
    }
    // Rich organic mid-range bough cluster (eliminates flat stacked white cones).
    group.add("bark", x, y + h * 0.36, z, 0.16 + h * 0.015, h * 0.85, 0.16 + h * 0.015, 0x453529, blend * 6, 0, 0, 18);
    group.add("cone", x, y + h * 0.54, z, h * 0.34, h * 0.86, h * 0.34, 0x223834, blend * 6, 0, 0, 13.3);
    const boughs = lite ? 8 : cam.persp && dEye < 125 ? 12 : 10;
    for (let j = 0; j < boughs; j++) {
      const u = j / boughs;
      const a = j * 2.39 + z,
        l = h * (0.32 - 0.24 * u) * (0.86 + 0.14 * sin(x + j));
      group.add(
        "bough",
        x + 0.38 * l * cos(a),
        y + h * (0.19 + 0.72 * u),
        z - 0.38 * l * sin(a),
        l * 1.24,
        l * 0.62,
        l * 1.44,
        j % 2 ? 0x264038 : 0x2f4b41,
        a,
        -0.31 + 0.16 * sin(a),
        0.22 * cos(j),
        13.52,
      );
    }
  }
  return group.data;
}

// A guard band covers oblique views, long shadows and camera motion.
// Reuse the same buffers as long as that footprint stays inside the window.
const whole = { x: 3000, z: 2000, radius: Infinity };
function windowFor(cam, region) {
  if (cam.span >= 1200) return whole;
  const need = footprint(cam, 185, 24) + 64;
  if (
    region &&
    region !== whole &&
    region.radius < need * 2.2 &&
    Math.max(Math.abs(cam.x - region.x), Math.abs(cam.z - region.z)) + need < region.radius
  )
    return region;
  return { x: cam.x, z: cam.z, radius: need * 1.35 };
}
function clipped(data, area) {
  if (area === whole) return data;
  const out = {};
  for (const [name, source] of Object.entries(data)) {
    const a = (out[name] = []);
    for (let i = 0; i < source.length; i += 16) {
      if (Math.abs(source[i + 3] - area.x) > area.radius || Math.abs(source[i + 11] - area.z) > area.radius) continue;
      for (let j = 0; j < 16; j++) a.push(source[i + j]);
    }
  }
  return out;
}
export function aerial(gl) {
  const land = landscape(),
    resources = [];
  const keep = (v, type) => {
    resources.push(() => gl["delete" + type](v));
    return v;
  };
  const programs = linkPrograms(gl, [
    [vertex, DEPTH_FS],
    [vertex, surface],
    [FULL_VS, skyFs],
    [FULL_VS, finish],
    [PUFF_VS, PUFF_FS],
  ]);
  const [shadow, field, sky, post, puff] = programs.map((program) => {
    const loc = { program: keep(program, "Program") };
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
      const n = gl.getActiveUniform(program, i).name.replace("[0]", "");
      loc[n] = gl.getUniformLocation(program, n);
    }
    return loc;
  });
  const bind = (unit, texture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  };
  const texture = keep(gl.createTexture(), "Texture");
  bind(0, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, land.texture);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  applyAnisotropy(gl, gl.TEXTURE_2D);
  land.texture.width = land.texture.height = 1;
  const hdr = hdrFormat(gl),
    prints = snow(gl);
  const grain = keep(noiseMap(gl), "Texture"),
    volume = keep(turbulence(gl), "Texture"),
    pbr = createPbrAtlas(gl, 256);
  bind(2, grain);
  applyAnisotropy(gl, gl.TEXTURE_2D);
  bind(2, null);
  const drawPlumes = plumePass(gl, keep, puff, bind, grain, volume);
  function buffer(type, data) {
    const b = keep(gl.createBuffer(), "Buffer");
    gl.bindBuffer(type, b);
    if (data) gl.bufferData(type, data, gl.STATIC_DRAW);
    return b;
  }
  gl.bindVertexArray(null);
  const shapes = {};
  const terrain = relief();
  for (const [name, geo] of Object.entries(primitives())) {
    if (name === "ground") {
      const v = buffer(gl.ARRAY_BUFFER);
      gl.bufferData(gl.ARRAY_BUFFER, terrain.capacity * 4, gl.DYNAMIC_DRAW);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, terrain.vertices);
      shapes.ground = { v, i: buffer(gl.ELEMENT_ARRAY_BUFFER), n: 0 };
      continue;
    }
    const v = buffer(gl.ARRAY_BUFFER, new Float32Array(geo.vertices)),
      i = buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.indices));
    shapes[name] = { v, i, n: geo.indices.length };
  }
  function instances() {
    const streams = {};
    function attach(name) {
      const shape = shapes[name],
        vao = keep(gl.createVertexArray(), "VertexArray");
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, shape.v);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shape.i);
      for (let j = 0; j < 2; j++) {
        gl.enableVertexAttribArray(j);
        gl.vertexAttribPointer(j, 3, gl.FLOAT, false, 24, j * 12);
      }
      const stream = buffer(gl.ARRAY_BUFFER);
      for (let j = 0; j < 4; j++) {
        gl.enableVertexAttribArray(2 + j);
        gl.vertexAttribPointer(2 + j, 4, gl.FLOAT, false, 64, j * 16);
        gl.vertexAttribDivisor(2 + j, 1);
      }
      return { vao, stream, shape, count: 0, cap: 0, buf: null };
    }
    return {
      upload(data, usage = gl.STREAM_DRAW) {
        for (const entry of Object.values(streams)) entry.count = 0;
        for (const [name, items] of Object.entries(data)) {
          const n = items.length;
          if (!n) continue;
          const e = (streams[name] ??= attach(name));
          gl.bindBuffer(gl.ARRAY_BUFFER, e.stream);
          if (usage === gl.STREAM_DRAW) {
            if (n > e.cap) {
              e.cap = Math.max(n, e.cap * 2, 1024);
              e.buf = new Float32Array(e.cap);
              gl.bufferData(gl.ARRAY_BUFFER, e.cap * 4, gl.STREAM_DRAW);
            }
            e.buf.set(items);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, e.buf.subarray(0, n));
          } else {
            e.cap = n;
            e.buf = new Float32Array(items);
            gl.bufferData(gl.ARRAY_BUFFER, e.buf, usage);
          }
          e.count = n / 16;
        }
      },
      draw() {
        for (const e of Object.values(streams))
          if (e.count) {
            gl.bindVertexArray(e.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, e.shape.n, gl.UNSIGNED_INT, 0, e.count);
          }
      },
    };
  }
  const ground = instances(),
    world = instances(),
    forts = instances(),
    ruins = instances(),
    moving = instances(),
    forest = instances(),
    horizon = instances(),
    timber = instances(),
    near = instances(),
    pipNear = instances();
  const surfaceMesh = batch();
  surfaceMesh.add("ground", 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 21);
  ground.upload(surfaceMesh.data, gl.STATIC_DRAW);
  let area, forestDirty, buildings, defences, defencesDirty = true, lastBrokenCount = -1, lastForestAt = -Infinity, lastBackdropAt = -Infinity;

  const sunSize = 1536,
    sun = basis(-1.99, 0.447);
  function target(w, h, depthOnly = false) {
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const depth = makeTex2D(
      gl,
      w,
      h,
      gl.DEPTH_COMPONENT24,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      depthOnly ? gl.LINEAR : gl.NEAREST,
    );
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    let color;
    if (depthOnly) {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    } else {
      color = makeTex2D(gl, w, h, hdr.internalFmt, hdr.fmt, hdr.type, gl.LINEAR);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error("Drone framebuffer");
    // Share HDR colour with a second framebuffer. Its missing depth attachment
    // lets the transparent pass read the original depth texture without feedback.
    const haze = color && gl.createFramebuffer();
    if (haze) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, haze);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error("Smoke framebuffer");
    }
    return {
      fbo,
      haze,
      color,
      depth,
      w,
      h,
      dispose() {
        if (haze) gl.deleteFramebuffer(haze);
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(depth);
        if (color) gl.deleteTexture(color);
      },
    };
  }
  const sunMap = target(sunSize, sunSize, true),
    nearSunMap = target(768, 768, true),
    pipSunMap = target(512, 512, true);
  function latestShock(view, dynamic, floor) {
    const impacts = dynamic.visibleImpacts ?? dynamic.impacts;
    if (!view.persp || !impacts?.length) return [0.5, 0.5, 0, 0];
    const eye = view.eye ?? view.center;
    for (let k = impacts.length - 1; k >= 0; k--) {
      const e = impacts[k];
      if (dynamic.clock - e.time > 4) break;
      for (let i = e.points.length - 1; i >= 0; i--) {
        const pt = e.points[i];
        const age = dynamic.clock - e.time - i * 0.28;
        if (age <= 0.01 || age >= 0.44) continue;
        const dist = Math.hypot(pt.x - eye[0], pt.z - eye[2]);
        if (dist > 175) continue;
        const y = floor(pt.x, pt.z) + 1.8;
        const [cx, cy] = project(view, [pt.x, y, pt.z]);
        if (Math.abs(cx) > 2.2 || Math.abs(cy) > 2.2) continue;
        const p = age / 0.44;
        const rad = p * (0.28 + Math.min(0.65, 24 / Math.max(10, dist)));
        const amp = Math.sin(p * Math.PI) * Math.min(1, 52 / Math.max(14, dist));
        return [cx * 0.5 + 0.5, cy * 0.5 + 0.5, rad, amp];
      }
    }
    return [0.5, 0.5, 0, 0];
  }
  let frame, pipFrame, treeCache, pipTreeCache, lastImpact, standing, fallen, fallUntil, pipShadowTick = 0;
  let backdrop, cachedView, previousView;
  function thermalValue(cam) {
    if (cam.offline || (!cam.persp && cam.span >= 650)) return 0;
    if (cam.thermalPalette != null) return cam.thermalPalette;
    return cam.thermal ? 1 : 0;
  }
  function drawSky(dst, view, t, dynamic, therm) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.haze);
    gl.viewport(0, 0, dst.w, dst.h);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.useProgram(sky.program);
    bind(0, dst.depth);
    gl.uniform1i(sky.uDepth, 0);
    gl.uniformMatrix3fv(sky.uBasis, false, view.basis);
    gl.uniformMatrix3fv(sky.uSun, false, sun);
    gl.uniform2fv(sky.uFov, view.fov ?? [1, 1]);
    gl.uniform1f(sky.time, t);
    gl.uniform3f(sky.uWeather, dynamic.snow ?? 0, dynamic.light ?? 1, therm);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    bind(0, null);
  }
  function render(w, h, cam, dynamic, time) {
    if (frame?.w !== w || frame?.h !== h) {
      backdrop?.dispose();
      backdrop = null;
      cachedView = null;
      frame?.dispose();
      frame = target(w, h);
    }
    const view = cam.view,
      isPersp = !!view.persp,
      range = isPersp ? 165 : Math.max(26, Math.hypot(...view.half) * 1.24),
      nearRange = isPersp ? 22 : 0,
      shadowRange = isPersp ? 148 : Math.max(range, footprint(cam, Math.min(45, cam.span * 0.16)) * 1.13);
    const eyePos = view.eye ?? view.center;
    let fx = -view.basis[6],
      fz = -view.basis[8];
    const fl = Math.hypot(fx, fz) || 1;
    fx /= fl;
    fz /= fl;
    const nearCenter = isPersp ? [eyePos[0] + fx * 11, eyePos[1], eyePos[2] + fz * 11] : view.center;
    const farCenter = isPersp ? [eyePos[0] + fx * 58, eyePos[1], eyePos[2] + fz * 58] : view.center;
    const event = dynamic.impacts.at(-1) ?? null;
    const next = windowFor(cam, area);
    const change = event !== lastImpact;
    const groundField = groundFor(dynamic.impacts);
    if (change) {
      groundField.refresh();
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, shapes.ground.v);
      terrain.update(
        dynamic.impacts,
        groundField.height,
        (start, data) => gl.bufferSubData(gl.ARRAY_BUFFER, 4 * start, data),
        (capacity, base) => {
          gl.bufferData(gl.ARRAY_BUFFER, capacity * 4, gl.DYNAMIC_DRAW);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, base);
        },
      );
      const impactPts = event?.points ?? [];
      const refX = isPersp ? eyePos[0] : cam.x;
      const refZ = isPersp ? eyePos[2] : cam.z;
      const nearImpact = !lastImpact || impactPts.some((pt) => Math.hypot(pt.x - refX, pt.z - refZ) < 460);
      lastImpact = event;
      const forestState = groundField.damage.forest;
      if (
        !fallen ||
        fallen.length !== forestState.fallen.length ||
        fallen.some((f, i) => f.tree !== forestState.fallen[i].tree)
      ) {
        if (nearImpact || !treeCache) {
          treeCache = null;
          pipTreeCache = null;
        }
        forestDirty = true;
      }
      ({ standing, fallen } = forestState);
      fallUntil = fallen.length ? Math.max(...fallen.map((f) => f.start + 0.8 * Math.sqrt(f.tree[3]))) : 0;
      if (!fallUntil) timber.upload({});
      ruins.upload(groundField.damage.scraps, gl.STATIC_DRAW);
      const brokenCount = groundField.damage.broken.size;
      if (brokenCount !== lastBrokenCount || !buildings) {
        lastBrokenCount = brokenCount;
        const farm = groundField.combined && land.lots.find((p) => isFarm(p[4]))?.[4];
        buildings = standingBuildings(
          land,
          farm ? { broken: new Set([...groundField.damage.broken, farm]) } : groundField.damage,
        );
        world.upload(clipped(buildings, next), gl.STATIC_DRAW);
      }
      if (!defences || nearImpact) {
        defences = damaged(land.cover, dynamic.impacts, groundField.height);
        defencesDirty = false;
        forts.upload(clipped(defences, next), gl.STATIC_DRAW);
      } else {
        defencesDirty = true;
      }
    }
    if (area !== next || change) {
      const moved = area !== next;
      area = next;
      const indices = terrain.select(area);
      if (indices) {
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shapes.ground.i);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.DYNAMIC_DRAW);
        shapes.ground.n = indices.length;
      }
      if (moved) {
        if (defencesDirty) {
          defences = damaged(land.cover, dynamic.impacts, groundField.height);
          defencesDirty = false;
        }
        if (buildings) world.upload(clipped(buildings, area), gl.STATIC_DRAW);
        if (defences) forts.upload(clipped(defences, area), gl.STATIC_DRAW);
      }
    }
    if (forestDirty && cam.span >= 435 && !isPersp && (lastForestAt < 0 || time - lastForestAt > 3.0)) {
      forest.upload(forestMesh(standing), gl.STATIC_DRAW);
      forestDirty = false;
      lastForestAt = time;
    }
    const isMapCacheEligible = !isPersp && cam.span >= 1200;
    if ((change && (!isMapCacheEligible || time - lastBackdropAt > 2.5)) || (fallUntil && !isMapCacheEligible)) {
      cachedView = null;
    }
    if (fallUntil && !isMapCacheEligible) {
      timber.upload(topple(fallen, dynamic.clock, height));
      if (dynamic.clock >= fallUntil) fallUntil = 0;
    }
    const trees = cam.span < 435 || isPersp ? near : forest;
    if (trees === near) {
      // 360-degree radial detail caches in both Perspective & Ortho so orbiting, pitching, and smooth zoom never stutter!
      const spanTier = cam.span < 95 ? 0 : cam.span < 190 ? 1 : cam.span < 310 ? 2 : 3;
      const key = isPersp
        ? [
            "P",
            Math.round(view.eye[0] / 28),
            Math.round(view.eye[2] / 28),
            fallen?.length ?? 0,
          ].join("/")
        : [
            "O",
            Math.round(cam.x / 36),
            Math.round(cam.z / 36),
            spanTier,
            fallen?.length ?? 0,
          ].join("/");
      if (key !== treeCache) {
        const farBatch = isPersp ? batch() : null;
        near.upload(details(standing, cam, land.craters, groundField.height, false, farBatch));
        if (farBatch) horizon.upload(farBatch.data, gl.STATIC_DRAW);
        else horizon.upload({});
        treeCache = key;
      }
    }
    const marks = dynamic.marks.slice();
    while (marks.length < 48) marks.push(-9000, -9000, 1);
    moving.upload(dynamic.mesh);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.clearDepth(1);
    const therm = thermalValue(cam);
    function scene(p, dst, axes, half, onlyMoving = false, usePersp = false, customCenter = view.center) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, dst.w, dst.h);
      gl.clearColor(0.65, 0.73, 0.79, 1);
      if (!onlyMoving) gl.clear(gl.DEPTH_BUFFER_BIT | (dst.color ? gl.COLOR_BUFFER_BIT : 0));
      gl.useProgram(p.program);
      gl.uniform3fv(p.uCenter, customCenter);
      gl.uniformMatrix3fv(p.uBasis, false, axes);
      gl.uniform2fv(p.uHalf, half);
      gl.uniform1f(p.uPersp, usePersp ? 1 : 0);
      gl.uniform3fv(p.uEye, view.eye ?? view.center);
      gl.uniform2fv(p.uFov, view.fov ?? [1, 1]);
      gl.uniform2fv(p.uClip, view.clip ?? [0.22, 1400]);
      gl.uniform1f(p.uWindTime, time);
      if (dst.color) {
        gl.uniformMatrix3fv(p.uSun, false, sun);
        gl.uniform1f(p.uSpan, range);
        gl.uniform1f(p.uShadowRange, shadowRange);
        gl.uniform1f(p.uNearRange, nearRange);
        gl.uniform3fv(p.uNearCenter, nearCenter);
        gl.uniform3fv(p.uFarCenter, farCenter);
        gl.uniform1f(p.uTime, time);
        gl.uniform1f(p.uViewH, dst.h);
        gl.uniform1f(p.uThermal, therm);
        gl.uniform3f(p.uWeather, dynamic.snow ?? 0, dynamic.light ?? 1, therm);
        gl.uniform1f(p.uMoving, 0);
        gl.uniform1f(p.uCombined, groundField.combined ? 1 : 0);
        gl.uniform4fv(p.uRoad, nearbyRoads(isPersp ? eyePos[0] : cam.x, isPersp ? eyePos[2] : cam.z));
        bind(0, texture);
        gl.uniform1i(p.uGround, 0);
        bind(1, sunMap.depth);
        gl.uniform1i(p.uShadow, 1);
        bind(5, isPersp ? nearSunMap.depth : sunMap.depth);
        gl.uniform1i(p.uNearShadow, 5);
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, pbr.albedo);
        gl.uniform1i(p.uPbrAlbedo, 6);
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, pbr.nhr);
        gl.uniform1i(p.uPbrNhr, 7);
        gl.uniform1f(p.uMetres, cam.span / h);
        gl.uniform4fv(p.uHull, dynamic.hulls);
        gl.uniform1fv(p.uDeck, dynamic.decks);
        gl.uniform3fv(p.uMark, marks);
        gl.uniform1i(p.uMarkCount, dynamic.marks.length / 3);
        gl.uniform1i(p.uHullCount, dynamic.hullCount);
        gl.uniform4fv(p.uSmoke, dynamic.shadows);
        gl.uniform4fv(p.uFlash, dynamic.lights);
        bind(2, grain);
        gl.uniform1i(p.uNoise, 2);
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_3D, volume);
        gl.uniform1i(p.uVolume, 3);
        prints.bind(cam, p, dynamic);
        if (!onlyMoving) ground.draw();
      }
      if (!onlyMoving) {
        world.draw();
        forts.draw();
        ruins.draw();
        trees.draw();
        if (dst.color && usePersp) horizon.draw();
        timber.draw();
      }
      if (dst.color) gl.uniform1f(p.uMoving, 1);
      if (!cacheMap || onlyMoving) moving.draw();
    }
    // A stationary tactical camera can reuse the static colour and depth.
    // Vehicles, combat, snow, smoke and the command overlay remain live.
    const mapView =
      !isPersp && cam.span >= 1200 ? [cam.x, cam.z, cam.pitch, cam.yaw, cam.span, cam.ratio].join("/") : null;
    const cacheMap = mapView !== null && mapView === previousView;
    previousView = mapView;
    if (cacheMap) {
      if (cachedView !== mapView) {
        backdrop ??= target(w, h);
        scene(shadow, sunMap, sun, [shadowRange, shadowRange], false, false, farCenter);
        scene(field, backdrop, view.basis, view.half, false, false);
        cachedView = mapView;
        lastBackdropAt = time;
      }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, backdrop.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame.fbo);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      scene(field, frame, view.basis, view.half, true, false);
    } else {
      cachedView = null;
      if (isPersp) scene(shadow, nearSunMap, sun, [nearRange, nearRange], false, false, nearCenter);
      scene(shadow, sunMap, sun, [shadowRange, shadowRange], false, false, farCenter);
      scene(field, frame, view.basis, view.half, false, isPersp);
    }
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    bind(5, null);
    if (isPersp) drawSky(frame, view, dynamic.snow ? dynamic.clock : time, dynamic, therm);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame.haze);
    gl.disable(gl.DEPTH_TEST);
    drawPlumes(view, dynamic.sprites, dynamic.clock, frame.depth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.bindVertexArray(null);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(post.program);
    bind(0, frame.color);
    gl.uniform1i(post.uImage, 0);
    bind(1, frame.depth);
    gl.uniform1i(post.uDepth, 1);
    gl.uniform1f(post.uMetres, cam.span / h);
    gl.uniform2f(post.uPx, 1 / w, 1 / h);
    gl.uniform2f(post.pixel, 1 / w, 1 / h);
    gl.uniform1f(post.time, dynamic.snow ? dynamic.clock : time);
    gl.uniform1f(post.uPersp, isPersp ? 1 : 0);
    gl.uniformMatrix3fv(post.uBasis, false, view.basis);
    gl.uniformMatrix3fv(post.uSun, false, sun);
    gl.uniform2fv(post.uFov, view.fov ?? [1, 1]);
    gl.uniform2fv(post.uClip, view.clip ?? [0.22, 1400]);
    gl.uniform1f(post.uOpticMode, view.opticMode ?? 0);
    gl.uniform1f(post.uEw, cam.ewStrength ?? 0);
    gl.uniform3f(post.uWeather, dynamic.snow ?? 0, dynamic.light ?? 1, therm);
    const shock = latestShock(view, dynamic, groundField.height);
    gl.uniform4f(post.uShock, shock[0], shock[1], shock[2], shock[3]);
    gl.uniform1f(post.signal, cam.signal);
    const optF = !isPersp && cam.span < 650 ? (cam.opticalFactor ?? Math.min(1, Math.max(0, (cam.magnification - 1) / 3))) : 0;
    const digF = !isPersp && cam.span < 650 ? (cam.digitalFactor ?? (cam.magnification > 4 ? Math.min(1, Math.log2(cam.magnification / 4) / 2.2) : 0)) : 0;
    gl.uniform1f(post.optical, optF);
    gl.uniform1f(post.digital, digF);
    if (!isPersp && cam.span < 650 && (optF > 0.02 || cam.attacker)) {
      const swayT = cam.flightClock ?? time;
      const amp = optF * 0.0005 + digF * 0.0014 + (cam.attacker ? 0.0013 : 0);
      const sx = (Math.sin(swayT * 1.9) * 0.62 + Math.sin(swayT * 4.7 + 1.1) * 0.38) * amp;
      const sy = (Math.cos(swayT * 1.5 + 0.7) * 0.58 + Math.sin(swayT * 5.3 + 2.4) * 0.42) * amp;
      gl.uniform2f(post.uSway, sx, sy);
    } else {
      gl.uniform2f(post.uSway, 0, 0);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_3D, null);
    bind(2, null);
    bind(1, null);
    bind(0, null);
  }
  function renderPiP(targetCanvas, pipCam, dynamic, time) {
    if (!targetCanvas || !pipCam?.view || !standing || !area) return;
    const pw = targetCanvas.width,
      ph = targetCanvas.height;
    if (pw < 32 || ph < 32 || gl.canvas.width < pw || gl.canvas.height < ph) return;
    if (pipFrame?.w !== pw || pipFrame?.h !== ph) {
      pipFrame?.dispose();
      pipFrame = target(pw, ph);
    }
    const view = pipCam.view,
      isPersp = !!view.persp,
      groundField = groundFor(dynamic.impacts);
    // Ensure the clipped static terrain/building window actually covers the PiP camera (prevents missing houses/terrain!).
    const pipRefX = isPersp ? view.eye[0] : pipCam.x;
    const pipRefZ = isPersp ? view.eye[2] : pipCam.z;
    if (area !== whole && Math.max(Math.abs(pipRefX - area.x), Math.abs(pipRefZ - area.z)) > area.radius - 260) {
      const mx = (area.x + pipRefX) * 0.5,
        mz = (area.z + pipRefZ) * 0.5;
      const expanded = {
        x: mx,
        z: mz,
        radius: Math.max(area.radius, Math.hypot(pipRefX - area.x, pipRefZ - area.z) * 0.5 + 420),
      };
      area = expanded.radius > 2200 ? whole : expanded;
      const indices = terrain.select(area);
      if (indices) {
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shapes.ground.i);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.DYNAMIC_DRAW);
        shapes.ground.n = indices.length;
      }
      if (buildings) world.upload(clipped(buildings, area), gl.STATIC_DRAW);
      if (defences) forts.upload(clipped(defences, area), gl.STATIC_DRAW);
    }
    const pKey = [
      Math.round(pipCam.x / 18),
      Math.round(pipCam.z / 18),
      Math.round(pipCam.yaw * 3),
      dynamic.impacts.length,
    ].join("/");
    if (pKey !== pipTreeCache) {
      pipNear.upload(details(standing, pipCam, land.craters, groundField.height, true));
      pipTreeCache = pKey;
    }
    const marks = dynamic.marks.slice();
    while (marks.length < 48) marks.push(-9000, -9000, 1);
    moving.upload(dynamic.mesh);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.clearDepth(1);
    const therm = thermalValue(pipCam);
    // Dedicated 512x512 lightweight shadow pass for the 320x180 PiP monitor (refreshed every 2nd PiP draw).
    if (pipShadowTick++ % 2 === 0 || pKey !== pipTreeCache) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, pipSunMap.fbo);
      gl.viewport(0, 0, pipSunMap.w, pipSunMap.h);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(shadow.program);
      gl.uniform3fv(shadow.uCenter, view.center);
      gl.uniformMatrix3fv(shadow.uBasis, false, sun);
      gl.uniform2fv(shadow.uHalf, [110, 110]);
      gl.uniform1f(shadow.uPersp, 0);
      gl.uniform3fv(shadow.uEye, view.center);
      gl.uniform2fv(shadow.uFov, [1, 1]);
      gl.uniform2fv(shadow.uClip, [0.22, 1400]);
      gl.uniform1f(shadow.uWindTime, time);
      world.draw();
      forts.draw();
      pipNear.draw();
      moving.draw();
    }
    // Color pass into 320x180 pipFrame
    gl.bindFramebuffer(gl.FRAMEBUFFER, pipFrame.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0.65, 0.73, 0.79, 1);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.useProgram(field.program);
    gl.uniform3fv(field.uCenter, view.center);
    gl.uniformMatrix3fv(field.uBasis, false, view.basis);
    gl.uniform2fv(field.uHalf, view.half);
    gl.uniform1f(field.uPersp, isPersp ? 1 : 0);
    gl.uniform3fv(field.uEye, view.eye ?? view.center);
    gl.uniform2fv(field.uFov, view.fov ?? [1, 1]);
    gl.uniform2fv(field.uClip, view.clip ?? [0.22, 1200]);
    gl.uniform1f(field.uWindTime, time);
    gl.uniformMatrix3fv(field.uSun, false, sun);
    gl.uniform1f(field.uSpan, pipCam.span || 180);
    gl.uniform1f(field.uShadowRange, 110);
    gl.uniform1f(field.uNearRange, 0);
    gl.uniform3fv(field.uNearCenter, view.center);
    gl.uniform3fv(field.uFarCenter, view.center);
    gl.uniform1f(field.uTime, time);
    gl.uniform1f(field.uViewH, ph);
    gl.uniform1f(field.uThermal, therm);
    gl.uniform3f(field.uWeather, dynamic.snow ?? 0, dynamic.light ?? 1, therm);
    gl.uniform1f(field.uMoving, 0);
    gl.uniform1f(field.uCombined, groundField.combined ? 1 : 0);
    gl.uniform4fv(field.uRoad, nearbyRoads(pipRefX, pipRefZ));
    bind(0, texture);
    gl.uniform1i(field.uGround, 0);
    bind(1, pipSunMap.depth);
    gl.uniform1i(field.uShadow, 1);
    bind(5, pipSunMap.depth);
    gl.uniform1i(field.uNearShadow, 5);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, pbr.albedo);
    gl.uniform1i(field.uPbrAlbedo, 6);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, pbr.nhr);
    gl.uniform1i(field.uPbrNhr, 7);
    gl.uniform1f(field.uMetres, pipCam.span / ph);
    gl.uniform4fv(field.uHull, dynamic.hulls);
    gl.uniform1fv(field.uDeck, dynamic.decks);
    gl.uniform3fv(field.uMark, marks);
    gl.uniform1i(field.uMarkCount, dynamic.marks.length / 3);
    gl.uniform1i(field.uHullCount, dynamic.hullCount);
    gl.uniform4fv(field.uSmoke, dynamic.shadows);
    gl.uniform4fv(field.uFlash, dynamic.lights);
    bind(2, grain);
    gl.uniform1i(field.uNoise, 2);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_3D, volume);
    gl.uniform1i(field.uVolume, 3);
    prints.bind(pipCam, field, dynamic);
    ground.draw();
    world.draw();
    forts.draw();
    ruins.draw();
    pipNear.draw();
    timber.draw();
    gl.uniform1f(field.uMoving, 1);
    moving.draw();
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    bind(5, null);
    if (isPersp) drawSky(pipFrame, view, dynamic.snow ? dynamic.clock : time, dynamic, therm);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pipFrame.haze);
    gl.disable(gl.DEPTH_TEST);
    drawPlumes(view, dynamic.sprites, dynamic.clock, pipFrame.depth);
    // Post-process into bottom-left pw x ph corner of main gl.canvas, then GPU-blit to PiP canvas!
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, pw, ph);
    gl.viewport(0, 0, pw, ph);
    gl.bindVertexArray(null);
    gl.useProgram(post.program);
    bind(0, pipFrame.color);
    gl.uniform1i(post.uImage, 0);
    bind(1, pipFrame.depth);
    gl.uniform1i(post.uDepth, 1);
    gl.uniform1f(post.uMetres, pipCam.span / ph);
    gl.uniform2f(post.uPx, 1 / pw, 1 / ph);
    gl.uniform2f(post.pixel, 1 / pw, 1 / ph);
    gl.uniform1f(post.time, dynamic.snow ? dynamic.clock : time);
    gl.uniform1f(post.uPersp, isPersp ? 1 : 0);
    gl.uniformMatrix3fv(post.uBasis, false, view.basis);
    gl.uniformMatrix3fv(post.uSun, false, sun);
    gl.uniform2fv(post.uFov, view.fov ?? [1, 1]);
    gl.uniform2fv(post.uClip, view.clip ?? [0.22, 1400]);
    gl.uniform1f(post.uOpticMode, view.opticMode ?? 0);
    gl.uniform1f(post.uEw, pipCam.ewStrength ?? 0);
    gl.uniform3f(post.uWeather, dynamic.snow ?? 0, dynamic.light ?? 1, therm);
    gl.uniform4f(post.uShock, 0.5, 0.5, 0, 0);
    gl.uniform1f(post.signal, pipCam.signal);
    gl.uniform1f(post.optical, 0);
    gl.uniform1f(post.digital, 0);
    gl.uniform2f(post.uSway, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.SCISSOR_TEST);
    bind(1, null);
    bind(0, null);
    const ctx2d = targetCanvas.getContext("2d");
    if (ctx2d) ctx2d.drawImage(gl.canvas, 0, gl.canvas.height - ph, pw, ph, 0, 0, pw, ph);
  }
  return {
    render,
    renderPiP,
    smoke: land.smoke,
    dispose() {
      frame?.dispose();
      pipFrame?.dispose();
      backdrop?.dispose();
      sunMap.dispose();
      nearSunMap.dispose();
      pipSunMap.dispose();
      prints.dispose();
      gl.deleteTexture(pbr.albedo);
      gl.deleteTexture(pbr.nhr);
      resources.forEach((f) => f());
    },
  };
}

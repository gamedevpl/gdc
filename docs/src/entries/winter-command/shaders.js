const view = (range = "120.") => `
uniform mat3 uBasis;
uniform vec3 uCenter;
uniform vec2 uHalf;
uniform float uPersp;
uniform vec3 uEye;
uniform vec2 uFov;
uniform vec2 uClip;
uniform float uWindTime;
vec4 project(vec3 p) {
  if (uPersp > .5) {
    vec3 q = (p - uEye) * uBasis;
    float z = -q.z;
    float n = uClip.x, f = uClip.y;
    return vec4(q.x * uFov.x, q.y * uFov.y, (z * (f + n) - 2. * f * n) / max(.001, f - n), z);
  }
  vec3 q = (p - uCenter) * uBasis;
  return vec4(q.xy / uHalf, -q.z / ${range}, 1.);
}`;
const split = `
uniform vec3 uSplit;
float chapter() { return gl_FragCoord.x < uSplit.x ? uSplit.y : uSplit.z; }
`;
export const meshVertex = (range, terrain = false) => `#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 axisX;
layout(location=3) in vec4 axisY;
layout(location=4) in vec4 axisZ;
layout(location=5) in vec4 material;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vFace;
out vec3 vLocal;
flat out vec4 vMat;
${view(range)}
void main() {
  mat3 m=mat3(axisX.xyz,axisY.xyz,axisZ.xyz);
  vWorld=vec3(axisX.w,axisY.w,axisZ.w)+m*point;
  float mk=floor(material.a);
  vec3 len2=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
  vec3 size=sqrt(len2);
  if(uWindTime>0. && (mk==13. || mk==14. || mk==19. || (mk==10. && size.y>1.2 && max(size.x,size.z)<.08))){
    float tip=(mk==19. || mk==10.) ? clamp(point.y+.5,0.,1.) : clamp(point.x+.5,0.,1.);
    float gust=sin(uWindTime*1.85+vWorld.x*.21+vWorld.z*.17)+.45*sin(uWindTime*4.2+vWorld.z*.53);
    float amp=mk==19. ? .074 : mk==10. ? .095 : .042;
    vWorld.xz+=vec2(1.,.42)*gust*amp*tip*tip;
  }
  vNormal=normalize(m*(normal/max(len2,vec3(1e-8))));
  // A slight bow across a flat pane keeps the reflection continuous
  // in an orthographic view, even on a single rectangular face.
  if(floor(material.a)==16.){
    vec3 curvature=point*(1.-abs(normal));
    vNormal=normalize(vNormal+.23*m*(curvature/max(size,vec3(.001))));
  }
  // Face coordinates and half-extents in metres, independent of world pose.
  vec3 q=point*size, a=abs(normal);
  vFace=a.y>max(a.x,a.z)?vec4(q.xz,size.xz*.5):
        a.z>a.x?vec4(q.xy,size.xy*.5):vec4(q.zy,size.zy*.5);
  vLocal=q;${terrain ? " if(material.a==21.)vLocal.y=length(normal)-1.;" : ""}
  vMat=material;
  gl_Position=project(vWorld);
}`;

export const MESH_VS = meshVertex();
export const DEPTH_FS = `#version 300 es
precision highp float;
void main() {}`;

export const PBR_HELPERS = `
uniform highp sampler2DArray uPbrAlbedo;
uniform highp sampler2DArray uPbrNhr;
mat3 cotangentFrame(vec3 N,vec3 p,vec2 uv){
  vec3 dp1=dFdx(p),dp2=dFdy(p);
  vec2 duv1=dFdx(uv),duv2=dFdy(uv);
  vec3 dp2perp=cross(dp2,N);
  vec3 dp1perp=cross(N,dp1);
  vec3 T=dp2perp*duv1.x+dp1perp*duv2.x;
  vec3 B=dp2perp*duv1.y+dp1perp*duv2.y;
  float m2=max(dot(T,T),dot(B,B));
  if(m2<1e-8) return mat3(vec3(1.,0.,0.),vec3(0.,0.,1.),N);
  float inv=inversesqrt(m2);
  return mat3(T*inv,B*inv,N);
}
vec3 perturbNormal(vec3 N,vec3 p,vec2 uv,vec2 nxy,float strength){
  vec3 mapN=vec3(nxy*strength,1.);
  mapN.z=sqrt(max(.08,1.-min(.92,dot(mapN.xy,mapN.xy))));
  return normalize(cotangentFrame(N,p,uv)*mapN);
}
`;
export const MATERIAL_INPUTS = `  vec2 uv=p.xz+vec2(.31,.52)*p.y;
  bool vehicle=mat==2. || mat==9. || mat==10.;
  if(vehicle) uv=vFace.xy+fract(vMat.w)*vec2(8.7,4.2);
  if(mat==9.) uv=vLocal.xz+.6*vLocal.y;
  if(mat==6. || mat==12.) uv=vLocal.xy+vec2(.76,-.58)*vLocal.z;
  vec3 grain=texture(uNoise,uv*.088).rgb;
  float broad=texture(uNoise,uv*.021).r;
  float speck=texture(uNoise,uv*.29).g;
  float rough=.64*grain.r+.23*speck+.13*broad;
  vec3 emit=vec3(0.);
  float ao=1., sheen=0., edge=0., pbrRough=.82, pbrMetal=0.;
  vec3 viewDir=uPersp>.5 ? normalize(uEye-p) : uBasis[2];
`;
export const OBJECT_FINISH = (elevation = "p.y") => `      albedo*=.78+.46*rough;
      if(mat==0.){
        vec2 tuv=vFace.xy*.78+fract(vMat.w)*vec2(1.3,.7);
        vec4 pAlb=texture(uPbrAlbedo,vec3(tuv,1.));
        vec4 pNhr=texture(uPbrNhr,vec3(tuv,1.));
        albedo*=mix(vec3(1.),pAlb.rgb,.68);
        ao*=mix(1.,pAlb.a,.65);
        n=perturbNormal(n,p,tuv,pNhr.xy*2.-1.,.65);
        pbrRough=pNhr.a;
      }
      if(mat==17.){
        // Close-up village architecture: clapboard siding (.1), brick/stone (.3), corrugated metal roof (.6), painted trim/shutters (.8).
        float sub=fract(vMat.w);
        if(sub>.75){
          vec2 wuv=vFace.xy*.95;
          vec4 pAlb=texture(uPbrAlbedo,vec3(wuv,3.));
          vec4 pNhr=texture(uPbrNhr,vec3(wuv,3.));
          albedo*=mix(vec3(1.),pAlb.rgb,.72);
          ao*=mix(1.,pAlb.a,.65);
          n=perturbNormal(n,p,wuv,pNhr.xy*2.-1.,.55);
          pbrRough=.66;
        }else if(sub>.5){
          float rib=sin(vFace.x*26.);
          float seam=smoothstep(.88,1.,abs(sin(vFace.y*2.4)));
          vec2 muv=vFace.xy*.48;
          vec4 pNhr=texture(uPbrNhr,vec3(muv,2.));
          albedo*=.90+.10*rib-.08*seam;
          n=normalize(n+vec3(rib*.26,0.,seam*.18));
          n=perturbNormal(n,p,muv,pNhr.xy*2.-1.,.34);
          float snowRoof=smoothstep(.38,.78,n.y*.65+rough*.55+.24*(broad-.5));
          albedo=mix(albedo,vec3(.86,.89,.93)*(.92+.14*rough),snowRoof*.82);
          pbrRough=mix(mix(.36,.52,pNhr.a),.58,snowRoof);
          pbrMetal=.54*(1.-snowRoof);
          sheen=.16*(1.-snowRoof*.7)+snowRoof*.08;
        }else if(sub>.25){
          float row=floor(vFace.y*4.5);
          float mortarY=smoothstep(.04,.13,abs(fract(vFace.y*4.5)-.5));
          float mortarX=smoothstep(.03,.11,abs(fract(vFace.x*2.1+mod(row,2.)*.5)-.5));
          float m=mortarY*mortarX;
          float blockShade=.84+.30*fract(sin(dot(vec2(floor(vFace.x*2.1+mod(row,2.)*.5),row),vec2(12.9,78.2)))*43758.5);
          vec2 suv=vFace.xy*.62;
          vec4 pNhr=texture(uPbrNhr,vec3(suv,3.));
          albedo=mix(albedo*.52,albedo*blockShade,m);
          ao*=mix(.72,1.,m);
          n=normalize(n+vec3((1.-mortarX)*.28,(1.-mortarY)*.28,(grain.r-.5)*.18));
          n=perturbNormal(n,p,suv,pNhr.xy*2.-1.,.48);
          pbrRough=.86;
        }else{
          float plank=abs(fract(vFace.y*4.2)-.5);
          float bevel=smoothstep(.02,.12,plank);
          vec2 wuv=vFace.xy*vec2(.38,.65);
          vec4 pAlb=texture(uPbrAlbedo,vec3(wuv,3.));
          vec4 pNhr=texture(uPbrNhr,vec3(wuv,3.));
          albedo*=(.74+.26*bevel)*mix(vec3(1.),pAlb.rgb,.76);
          ao*=mix(1.,pAlb.a,.65)*(.82+.18*bevel);
          n=normalize(n+vec3(0.,(plank-.25)*.34,0.));
          n=perturbNormal(n,p,wuv,pNhr.xy*2.-1.,.72);
          float baseSplash=1.-smoothstep(.0,1.2,vLocal.y+vFace.w);
          albedo=mix(albedo,vec3(.76,.80,.85),baseSplash*.22*grain.r);
          pbrRough=mix(pNhr.a,.62,baseSplash*.35);
        }
      }
      if(mat==18.){
        // Deep furrowed pine bark, weathered timber poles & cut stumps with snow caps on top.
        vec2 buv=vec2(atan(vLocal.z,vLocal.x)*.68+vLocal.y*.05,vLocal.y*.58);
        vec4 pAlb=texture(uPbrAlbedo,vec3(buv,1.));
        vec4 pNhr=texture(uPbrNhr,vec3(buv,1.));
        albedo*=mix(vec3(1.),pAlb.rgb,.88);
        ao*=mix(1.,pAlb.a,.84);
        n=perturbNormal(n,p,buv,pNhr.xy*2.-1.,.95);
        float topCap=smoothstep(.68,.92,n.y);
        float frost=max(topCap*.92,smoothstep(.60,.88,n.y*.58+pNhr.b*.45+.18*(rough-.5)));
        albedo=mix(albedo,vec3(.86,.89,.94),frost*.80);
        pbrRough=mix(pNhr.a,.52,frost*.75);
        sheen=frost*.08;
      }
      if(mat==20.){
        // Pure wind-sculpted winter snowdrifts blending smoothly with snow ground.
        vec2 duv=vec2(dot(p.xz,vec2(.86,.51)),dot(p.xz,vec2(-.51,.86)))*.22;
        vec4 dAlb=texture(uPbrAlbedo,vec3(duv,5.));
        vec4 dNhr=texture(uPbrNhr,vec3(duv,5.));
        albedo=vec3(.85,.885,.935)*mix(vec3(1.),dAlb.rgb,.32)*(.94+.12*(rough-.5));
        ao*=mix(1.,dAlb.a,.32);
        n=perturbNormal(n,p,duv,dNhr.xy*2.-1.,.46);
        pbrRough=.52;
      }
      if(mat==19.){
        // Dry winter sedge & grass stalks poking out of snowdrifts.
        float h=clamp(vLocal.y+.5,0.,1.);
        vec3 stalk=mix(vec3(.24,.19,.13),vec3(.68,.57,.39),h)*(.82+.36*grain.g);
        float frost=smoothstep(.58,.95,h*grain.r+.18);
        albedo=mix(stalk,vec3(.86,.89,.92),frost*.55);
        float backLit=pow(max(0.,dot(-viewDir,uSun[2])),3.5)*h*.26;
        emit+=vec3(.78,.68,.48)*backLit;
        pbrRough=.84;
        sheen=.06;
      }
      if(mat==15.) {
        // Narrow cloth identification panels stay readable on the shaded side.
        albedo*=.98+.15*grain.r;
        emit=.29*albedo;
        pbrRough=.76;
      }
      if(mat==6.) {
        // Solid 3D camo dye + ripstop tactical combat fabric weave PBR normal/roughness.
        vec3 st=vLocal*2.7+fract(vMat.w)*vec3(.19,1.3,1.7);
        float dye=texture(uVolume,st).r;
        float flecks=texture(uVolume,st*3.47).r;
        float print=dye+.27*(flecks-.5);
        albedo=mix(albedo,albedo*vec3(.49,.59,.63),1.-smoothstep(.358,.428,print));
        albedo=mix(albedo,albedo*vec3(1.34,1.29,1.21),smoothstep(.61,.67,print));
        vec2 fuv=uv*2.35;
        vec4 pAlb=texture(uPbrAlbedo,vec3(fuv,4.));
        vec4 pNhr=texture(uPbrNhr,vec3(fuv,4.));
        albedo*=mix(vec3(1.),pAlb.rgb,.62);
        ao*=mix(1.,pAlb.a,.58);
        n=perturbNormal(n,p,fuv,pNhr.xy*2.-1.,.62);
        pbrRough=pNhr.a;
        sheen=.042;
      }
      if(mat==12.){
        // The goggles reflect a pale sky above a dark tree line.
        vec3 ray=reflect(-viewDir,n);
        float sky=smoothstep(-.24,.5,ray.y);
        float line=1.-smoothstep(.01,.11,abs(ray.y-.28));
        albedo=mix(vec3(.065,.108,.122),vec3(.43,.655,.754),sky);
        emit=vec3(.18,.28,.34)*(.09+.45*sky+line*.39);
        pbrRough=.08;
        pbrMetal=.18;
        sheen=.76;
      }
      if(mat==13. || mat==14.){
        vec3 needle=texture(uNoise,uv*.44).rgb;
        float fine=texture(uNoise,uv*1.75).g;
        float dust=needle.r*.65+fine*.35;
        float cap=smoothstep(.49,.75,n.y*.52+.58*rough+.48*(dust-.5)+.46*(fract(vMat.w)-.5));
        if(mat==14.) cap*=.12+.32*dust;
        vec3 spruce=albedo*(.58+.72*dust)*(1.-.16*(1.-fine));
        albedo=mix(spruce,vec3(.87,.905,.945)*(.9+.15*rough),cap);
        n=normalize(n+vec3(needle.r-.5,.25*(fine-.5),needle.b-.5)*.38);
        float sss=pow(max(0.,dot(-viewDir,uSun[2])),3.6)*(1.-cap)*.21;
        emit+=vec3(.18,.34,.25)*sss;
        pbrRough=mix(.78,.48,cap);
        sheen=cap*.15;
      }
      if(mat==5.) {
        float fabric=texture(uNoise,uv*.4).r;
        vec2 fuv=vFace.xy*1.6;
        vec4 pNhr=texture(uPbrNhr,vec3(fuv,4.));
        albedo=mix(albedo,vec3(.907,.918,.907),smoothstep(.33,.6,rough+.29*(fabric-.5)));
        n=perturbNormal(n,p,fuv,pNhr.xy*2.-1.,.45);
        pbrRough=.86;
      }
      if(mat==1.) {
        // Woven burlap jute PBR on sandbags; frozen earth clods + wind-scoured snow on banks.
        float isBag=step(.25,fract(vMat.w));
        if(isBag>.5){
          float seam=abs(vLocal.y+.007*(grain.r-.5));
          albedo*=.62+.38*smoothstep(.005,.016,seam);
          float sackCrimp=abs(fract(vLocal.z*1.75+.25)-.5);
          float pinch=smoothstep(.02,.16,sackCrimp);
          albedo*=.70+.30*pinch;
          vec2 buv=vLocal.xz*1.95+vec2(.35,.65)*vLocal.y;
          vec4 pAlb=texture(uPbrAlbedo,vec3(buv,0.));
          vec4 pNhr=texture(uPbrNhr,vec3(buv,0.));
          albedo*=mix(vec3(1.),pAlb.rgb,.84);
          ao*=mix(1.,pAlb.a,.78)*(.76+.24*pinch);
          n=perturbNormal(n,p,buv,pNhr.xy*2.-1.,.88);
          n=normalize(n+vec3(0.,0.,(1.-pinch)*.38*sign(fract(vLocal.z*1.75+.25)-.5)));
          pbrRough=pNhr.a;
        }
        float coat=smoothstep(.685,.755,n.y*.54+rough*.74+.18*(broad-.5));
        if(isBag>.5){
          float wear=texture(uNoise,p.xz*.17).r;
          coat*=smoothstep(.24,.62,wear+.18*(rough-.45));
        }
        float clods=texture(uNoise,p.xz*.38+vLocal.y*.063).g;
        float bank=1.-isBag;
        float snowPatch=smoothstep(.49,.69,.41*broad+.41*grain.r+.32*clods);
        coat*=mix(.29+.64*snowPatch,.13+.56*snowPatch,bank);
        if(bank>.5){
          vec2 euv=p.xz*.44+vec2(.22,-.18)*p.y;
          vec4 eAlb=texture(uPbrAlbedo,vec3(euv,5.));
          vec4 eNhr=texture(uPbrNhr,vec3(euv,5.));
          albedo*=mix(vec3(1.),eAlb.rgb,.65);
          ao*=mix(1.,eAlb.a,.65);
          n=perturbNormal(n,p,euv,eNhr.xy*2.-1.,.78);
          pbrRough=mix(.88,.54,coat);
        } else {
          pbrRough=mix(pbrRough,.54,coat*.75);
        }
        vec3 muck=texture(uNoise,p.xz*.87+vec2(.62,-1.7)*p.y).rgb;
        n=normalize(n+bank*.45*vec3(muck.r-.5,.16*(muck.g-.5),muck.b-.5));
        albedo*=1.+bank*.85*(muck.g-.56);
        coat*=smoothstep(.15,.55,muck.r+.14*grain.b);
        albedo*=mix(.70+clods*.42,.34+.64*clods,bank);
        albedo=mix(albedo,vec3(.86,.88,.91)*(.84+.30*speck),coat*.87);
      }
      if(vehicle){
        vec3 grit=texture(uNoise,uv*.74).rgb;
        float wear=texture(uNoise,uv*.39).r;
        float scrape=texture(uNoise,uv*vec2(.21,1.63)).r;
        vec2 rim=vFace.zw-abs(vFace.xy);
        float bevel=min(rim.x,rim.y);
        float exposed=smoothstep(.017,.062,min(vFace.z,vFace.w));
        edge=exposed*(1.-smoothstep(.002,.021,bevel))*(.33+.67*wear);
        float mud=1.-smoothstep(.21,.93,${elevation}-.49*wear);
        if(mat==9.){
          albedo=mix(albedo,vec3(.32,.276,.23),mud*(.24+.46*speck));
          float frost=smoothstep(.71,.93,.62*wear+.38*grit.y);
          albedo=mix(albedo,vec3(.64,.65,.66),frost*mix(.44,.108,mud));
          pbrRough=mix(.84,.52,frost*.42);
          pbrMetal=0.;
          sheen=.096;
          edge=0.;
        }else{
          vec2 muv=vFace.xy*.52+fract(vMat.w)*vec2(1.7,2.3);
          vec4 pAlb=texture(uPbrAlbedo,vec3(muv,2.));
          vec4 pNhr=texture(uPbrNhr,vec3(muv,2.));
          float fleck=grit.y*.4+grit.r*.6;
          float chip=smoothstep(.683,.834,scrape*.67+fleck*.33+.29*edge);
          float runoff=texture(uNoise,uv*vec2(1.81,.16)).r;
          float seamLine=smoothstep(.015,.05,min(abs(fract(vFace.x*.85)-.5),abs(fract(vFace.y*.85)-.5)));
          albedo*=(.72+.30*wear+.12*grain.r+.10*fleck+.10*runoff)*(.92+.08*seamLine)*mix(vec3(1.),pAlb.rgb,.62);
          albedo*=1.-.22*smoothstep(.56,.8,runoff)*smoothstep(.2,.8,1.-abs(n.y));
          ao*=mix(1.,pAlb.a,.55);
          n=perturbNormal(n,p,muv,pNhr.xy*2.-1.,.66);
          n=normalize(n+(1.-seamLine)*vec3(.07,.05,.07));
          albedo=mix(albedo,vec3(.28,.225,.17),mud*(.17+.46*speck));
          albedo=mix(albedo,vec3(.62,.59,.53),chip*.66);
          float coat=mat==2.?smoothstep(.606,.794,n.y*.32+rough*.61+.18*(broad-.5)+.13*(fleck-.5)):0.;
          albedo=mix(albedo,vec3(.84,.89,.95),coat*.86);
          if(mat==10.){
            pbrRough=mix(.28,.48,pNhr.a);
            pbrMetal=.74;
          }else{
            pbrRough=mix(mix(pNhr.a,.26,chip),.58,coat);
            pbrMetal=mix(.20+.56*chip+.32*edge,0.,coat);
          }
          sheen=(.13+.25*wear+.28*chip)*(1.-.84*coat);
        }
      }
`;
// A winter sky and snowfield sampled along the reflected world ray.
// Reflections survive in shade. Only the solar highlight needs direct light.
export const GLAZING = `
vec3 glazing(vec3 p,vec3 n,vec3 eye,vec3 tint,float sunlight,bool flatPane){
  float fresnel=pow(1.-clamp(dot(eye,n),0.,1.),4.);
  vec3 ray=reflect(-eye,n);
  vec2 at=ray.xz/(.36+abs(ray.y));
  vec2 skyUV=at*.24+p.xz*.00036;
  float clouds=textureLod(uNoise,skyUV,0.).r*.72+textureLod(uNoise,skyUV*3.43,0.).r*.28;
  // An oblique bank of bright cloud sweeps across the curved canopies.
  float bank=ray.y+.29*ray.x-.18*ray.z-.39*(clouds-.5);
  float brightSide=smoothstep(-.63,.69,dot(ray.xz,uSun[2].xz));
  vec3 sky=mix(vec3(.84,.92,1.03),vec3(.07,.17,.27),smoothstep(.06,.68,ray.y));
  sky+=mix(vec3(.18,.22,.26),vec3(1.48,1.37,1.25),brightSide)*(1.-smoothstep(.01,.17,abs(bank-.57)));
  sky+=vec3(.29,.32,.36)*smoothstep(.42,.64,clouds);
  // A low camera sees a dark treeline. A high camera sees the snow
  // beyond it, particularly in the lower half of a vertical windshield.
  vec2 snowUV=(p.xz+at*9.)*.015;
  float drift=textureLod(uNoise,snowUV,1.).r;
  vec3 snow=mix(vec3(.29,.44,.55),vec3(.94,1.04,1.12),smoothstep(.22,.72,drift));
  snow+=vec3(.32,.3,.28)*brightSide;
  float trees=textureLod(uNoise,ray.xz*.82+p.xz*.005,1.).r;
  float skyline=.09+.22*(trees-.5);
  float lower=(flatPane ? -.42 : -.18)+.14*(trees-.5)+.1*ray.z;
  vec3 scene=mix(snow,vec3(.038,.088,.112),smoothstep(lower-.16,lower+.08,ray.y));
  scene=mix(scene,sky,smoothstep(skyline-.045,skyline+.067,ray.y));
  float sun=clamp(dot(ray,uSun[2]),0.,1.);
  float glint=7.*pow(sun,225.)+1.65*pow(sun,23.);
  vec3 reflection=scene*vec3(.91,.97,1.)+vec3(1.,.876,.63)*glint*sunlight;
  vec3 interior=tint*(flatPane ? .66 : .33);
  float reflectance=mix(flatPane ? .49 : .58,.88,fresnel);
  return mix(interior,reflection,reflectance);
}
`;
export const SPECULAR = (out = "color") => `    vec3 halfVector=normalize(uSun[2]+viewDir);
    float gloss=pow(clamp(dot(n,halfVector),0.,1.),mat==12.?74.:24.);
    float grazing=pow(1.-clamp(dot(n,viewDir),0.,1.),3.);
    ${out}+=sheen*(vec3(.94,.82,.62)*gloss*lit+.27*vec3(.54,.72,.95)*grazing*ao);
    ${out}+=edge*vec3(.22,.23,.24)*(.48+.52*lit);
`;
export const PBR_LIGHTING = `  vec3 pbrV=viewDir;
  vec3 pbrL=normalize(uSun[2]);
  vec3 pbrH=normalize(pbrL+pbrV);
  float NdotL=max(dot(n,pbrL),0.);
  float NdotV=max(dot(n,pbrV),.001);
  float NdotH=max(dot(n,pbrH),0.);
  float VdotH=max(dot(pbrV,pbrH),0.);
  float rP=clamp(pbrRough,.06,.98);
  float a2=rP*rP*rP*rP;
  float dDen=NdotH*NdotH*(a2-1.)+1.;
  float D_ggx=a2/(3.14159265*dDen*dDen+1e-5);
  float kG=(rP+1.); kG=(kG*kG)*.125;
  float G_sm=(NdotV/(NdotV*(1.-kG)+kG))*(NdotL/(NdotL*(1.-kG)+kG));
  vec3 F0=mix(vec3(.04),albedo,pbrMetal);
  vec3 F_sch=F0+(1.-F0)*pow(1.-VdotH,5.);
  vec3 kD=(1.-F_sch)*(1.-pbrMetal);
  vec3 specDirect=((D_ggx*G_sm*F_sch)/(4.*NdotV*NdotL+.001))*.72;
  vec3 directSun=(kD*albedo+specDirect)*sunTint*NdotL*lit;
  vec3 R_env=reflect(-pbrV,n);
  float upH=clamp(n.y*.5+.5,0.,1.);
  vec3 diffIBL=mix(ambLo,ambHi,upH)+vec3(.14,.18,.23)*(1.-upH)*(1.-.55*dusk)*(1.-.3*squall);
  float envUp=smoothstep(-.18,.58,R_env.y);
  vec3 envGround=mix(vec3(.30,.36,.42),vec3(.12,.17,.25),dusk);
  vec3 envSky=mix(vec3(.66,.79,.93),vec3(.22,.33,.53),dusk);
  vec3 envSun=sunTint*pow(max(0.,dot(R_env,pbrL)),mix(58.,4.,rP))*(1.-rP)*.32*(1.-.5*squall);
  vec3 specEnv=mix(envGround,envSky,envUp)+envSun;
  vec3 F_ibl=F0+(max(vec3(1.-rP),F0)-F0)*pow(1.-NdotV,5.);
  float specOcc=clamp(ao*(.65+.35*lit),.15,1.);
  vec3 rgb=kD*albedo*diffIBL*ao+directSun+F_ibl*specEnv*specOcc*(1.-.45*rP);
  rgb+=edge*vec3(.24,.26,.28)*(.45+.55*lit);
`;
export const CONTACT = (
  depthScale = "240.",
) => `// Opposing depth samples cancel on a sloping plane. Short-range concavity
// darkens the seams under armour and boots without a halo across distant edges.
float horizon(vec2 dir,float z,float radius){
  float dz=(.5-texture(uDepth,vUv+dir*uPx).r)*${depthScale}-z;
  return dz*inversesqrt(radius*radius+dz*dz)*(1.-smoothstep(.21,.56,abs(dz)));
}
float contact(float z){
  float pixels=clamp(.078/uMetres,2.,12.);
  float sum=0.;
  vec2 dir=vec2(1.,0.);
  for(int i=0;i<4;i++){
    vec2 d=round(dir*pixels*(i%2==0?.66:1.39));
    float r=length(d)*uMetres;
    sum+=max(0.,horizon(d,z,r)+horizon(-d,z,r)-.065);
    dir=mat2(.707107,.707107,-.707107,.707107)*dir;
  }
  return min(.31,sum*.113);
}
`;

export const PUFF_VS = `#version 300 es
precision highp float;
layout(location=0) in vec4 posRad;
layout(location=1) in vec4 prop;
layout(location=2) in vec2 seedStage;
out vec2 vCoord;
flat out vec4 vProp;
flat out vec2 vSeedStage;
flat out float vRadius;
out float vCamZ;
${view("12000.")}
void main(){
  vec2 p=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1);
  vCoord=p;
  vRadius=posRad.w;
  vProp=prop;
  vSeedStage=seedStage;
  vec3 wp=posRad.xyz+uBasis*vec3(p*posRad.w,0.);
  vCamZ=-dot(posRad.xyz-uEye,uBasis[2]);
  gl_Position=project(wp);
}`;

export const PUFF_FS = `#version 300 es
precision highp float;
in vec2 vCoord;
flat in vec4 vProp;
flat in vec2 vSeedStage;
flat in float vRadius;
in float vCamZ;
uniform highp sampler2D uOpaque;
uniform sampler2D uNoise;
uniform float uTime,uPersp;
uniform vec2 uClip;
uniform mat3 uBasis;
uniform highp sampler3D uVolume;
out vec4 outColor;

void main(){

  float kind=vProp.x, opacity=vProp.y, heat=vProp.z, a=vProp.w;
  float r=length(vCoord);
  if(r>1.) discard;
  // Integrate only the part of a cloud in front of solid geometry on this ray.
  float solid=texelFetch(uOpaque,ivec2(gl_FragCoord.xy),0).r;
  float limit;
  if(uPersp>.5){
    if(vCamZ<uClip.x+.05) discard;
    float ndcS=solid*2.-1.;
    float solidZ=(2.*uClip.x*uClip.y)/max(.001,uClip.y+uClip.x-ndcS*(uClip.y-uClip.x));
    float bias=kind==0. ? vRadius*.38 : 0.;
    limit=(vCamZ-solidZ-bias)/max(.05,vRadius);
    // Soft near-camera volumetric fade prevents harsh billboard clipping near Helmet Cam.
    opacity*=smoothstep(.45,3.2,vCamZ);
  }else{
    limit=(gl_FragCoord.z-solid)*24000./vRadius;
  }
  float span=sqrt(max(0.,1.-r*r));
  if(limit>=span) discard;
  vec3 rgb;
  if(kind==0.){
    opacity*=exp(-4.3*r*r)*(1.-smoothstep(.6,1.,r));
    rgb=vec3(5.,2.63,.93);
  } else if(kind==3.){
    rgb=vec3(4.,1.44,.24)+vec3(1.,.82,.35)*(1.-r);
    opacity*=1.-smoothstep(.13,1.,r);

  } else if(kind==4.){
    vec3 seed=fract(vSeedStage.x*vec3(.417,.763,.317));
    float age=a;
    float stepLen=(span-max(limit,-span))/12.;
    vec3 sum=vec3(0.);
    float trans=1.;
    vec3 sun=vec3(-.82,.43,-.37);
    for(int i=0;i<12;i++){
      vec3 p=uBasis*vec3(vCoord,span-(float(i)+.5)*stepLen);
      // Curl the rim into the shear layer. Noise moves relative to the
      // growing envelope while the sample coordinates stay world-aligned.
      vec3 q=p;
      q.xz-=vec2(.38,.17)*p.y;
      q.y+=.105*cos(q.x*4.+age*.69)*sin(q.z*5.-age*.53);
      vec3 uvw=seed+q*.53+vec3(-.019,-.048,-.011)*age;
      vec2 n=textureLod(uVolume,uvw,0.).rg;
      float detail=textureLod(uVolume,uvw*2.83+n.g*.21+vec3(0.,-.062*age,0.),0.).r;
      float d=.64-dot(q,q)+1.79*(n.x-.51)+.81*(detail-.52);
      float rho=smoothstep(.04,.69,d)*(1.-smoothstep(.64,1.,dot(p,p)));
      if(rho<.004)continue;
      float shade=textureLod(uVolume,uvw+sun*.114,0.).r;
      float silver=pow(max(0.,dot(-uBasis[2],sun)),4.)*(1.-rho)*.36;
      float rim=clamp(.24+dot(p,sun)*.48+.92*(n.g-.5)+.73*(n.x-shade)+.4*(detail-.5)+silver,0.,1.25);
      float light=.95*rim+.17*(1.-rho);
      vec3 soot=mix(vec3(.092,.082,.08),vec3(.74,.69,.64),min(1.,light))+vec3(.24,.20,.16)*max(0.,light-1.);
      soot=mix(soot,vec3(.42,.46,.54)+.58*light,heat);
      float scatter=1.-exp(-stepLen*rho*3.35);
      sum+=trans*scatter*soot;
      trans*=1.-scatter;
      if(trans<.02)break;
    }
    rgb=sum/max(.001,1.-trans);
    opacity*=1.-trans;
  } else if(kind==1.){
    // Integrate extinction and hot emission along the view ray inside
    // each expanding sphere. Sample in world space, including during orbit.
    float stepLen=(span-max(limit,-span))/7.;
    vec3 seed=fract(vSeedStage.x*vec3(.431,.762,.143));
    seed+=vec3(.019,-.062,.007)*uTime;
    vec3 sum=vec3(0.);
    float trans=1.;
    for(int i=0;i<7;i++){
      vec3 p=uBasis*vec3(vCoord,span-(float(i)+.5)*stepLen);
      vec2 n=textureLod(uVolume,seed+p*.49,0.).rg;
      float f=textureLod(uVolume,seed*1.67+p*1.13+vec3(0.,-.046*uTime,0.),0.).r;
      float billow=.74*n.r+.26*f;
      float rho=smoothstep(.06,.48,.81-dot(p,p)+1.89*(billow-.5));
      float alpha=1.-exp(-(1.47+1.5*heat)*rho*stepLen);
      float sun=dot(p,vec3(-.82,.43,-.37));
      float light=sun+1.16*(n.g-.5)+.77*(billow-.5);
      float rim=smoothstep(.12,.79,sun+1.28*(n.g-.5)+.52*(f-.5));
      vec3 soot=mix(vec3(.106,.098,.098),vec3(.53,.49,.445),smoothstep(-.36,.91,light));
      soot+=rim*vec3(.29,.27,.25)*(.55+.8*f);
      soot+=vec3(.41,.14,.037)*heat*(1.-smoothstep(-.65,.23,p.y));
      float t=heat*.863+(billow-.51)*1.39+.19*(1.-r)-.13*p.y;
      vec3 flame=mix(vec3(.38,.045,.009),vec3(1.75,.39,.042),smoothstep(.48,.88,t));
      flame+=vec3(1.63,1.51,.92)*smoothstep(.77,1.24,t);
      sum+=trans*alpha*mix(soot,flame,smoothstep(.48,.708,t)*smoothstep(.04,.31,heat));
      trans*=1.-alpha;
    }
    rgb=sum/max(.001,1.-trans);
    opacity*=(1.-trans)*(1.-smoothstep(.76,1.,r));
  } else {
    // Advect two noise bands at different rates within each rotating puff.
    float c=cos(a), s=sin(a);
    vec2 uv=mat2(c,s,-s,c)*vCoord;
    vec2 off=vec2(.41,.761)*vSeedStage.x;
    vec3 n=texture(uNoise,uv*.25+off+vec2(0.,-.051*uTime)).rgb;
    float f=texture(uNoise,uv*.68+off+n.r*.102+vec2(.04,-.093)*uTime).r;
    float billow=.74*n.r+.26*f;
    float shape=1.-r+(billow-.5)*.8;
    opacity*=smoothstep(.01,.38,shape)*(1.-smoothstep(.78,1.,r));
    float ridge=texture(uNoise,uv*.25+off+vec2(-.024,.028-.051*uTime)).r;
    float light=dot(vCoord,vec2(-.41,.63))+.36*(n.b-.5)+.66*(billow-.5)+1.2*(n.r-ridge);
    vec3 soot=mix(vec3(.068,.063,.078),vec3(.56,.537,.515),smoothstep(-.5,.94,light));
    rgb=mix(soot,vec3(.95,.954,.98)+.46*light,heat);
    if(vSeedStage.y==6.){
      rgb=mix(vec3(.068,.056,.046),vec3(.51,.413,.321),smoothstep(-.45,.75,light+.29*billow));
      rgb*=.52+.81*billow;
    }
  }
  if(kind!=4. && kind!=1.)opacity*=uPersp>.5 ? smoothstep(-.78,.28,-limit) : smoothstep(-.21,.43,-limit);
  outColor=vec4(rgb,opacity);
}`;

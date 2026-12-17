const view = (range = "120.") => `
uniform mat3 uBasis;
uniform vec3 uCenter;
uniform vec2 uHalf;
vec4 project(vec3 p) {
  vec3 q = (p-uCenter)*uBasis;
  return vec4(q.xy/uHalf,-q.z/${range},1.);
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
  vec3 len2=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));
  vNormal=normalize(m*(normal/max(len2,vec3(1e-8))));
  // Face coordinates and half-extents in metres, independent of world pose.
  vec3 size=sqrt(len2), q=point*size, a=abs(normal);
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

export const MATERIAL_INPUTS = `  vec2 uv=p.xz+vec2(.31,.52)*p.y;
  bool vehicle=mat==2. || mat==9. || mat==10. || mat==11.;
  if(vehicle) uv=vFace.xy+fract(vMat.w)*vec2(8.7,4.2);
  if(mat==9.) uv=vLocal.xz+.6*vLocal.y;
  if(mat==6. || mat==12.) uv=vLocal.xy+vec2(.76,-.58)*vLocal.z;
  vec3 grain=texture(uNoise,uv*.088).rgb;
  float broad=texture(uNoise,uv*.021).r;
  float speck=texture(uNoise,uv*.29).g;
  float rough=.64*grain.r+.23*speck+.13*broad;
  vec3 emit=vec3(0.);
  float ao=1., sheen=0., edge=0.;
  vec3 viewDir=uBasis[2];
`;
export const OBJECT_FINISH = (elevation = "p.y") => `      albedo*=.74+.53*rough;
      if(mat==0. || mat==1.){
        float fibre=texture(uNoise,vLocal.xy*vec2(2.07,.2)+vLocal.z*.22).g;
        albedo*=.913+.174*fibre;
      }
      if(mat==6.) {
        // Solid texture through the garment avoids UV seams at the elbow.
        vec3 st=vLocal*2.7+fract(vMat.w)*vec3(.19,1.3,1.7);
        float dye=texture(uVolume,st).r;
        float flecks=texture(uVolume,st*3.47).r;
        float print=dye+.27*(flecks-.5);
        albedo=mix(albedo,albedo*vec3(.49,.59,.63),1.-smoothstep(.358,.428,print));
        albedo=mix(albedo,albedo*vec3(1.34,1.29,1.21),smoothstep(.61,.67,print));
        albedo*=.914+.17*texture(uNoise,uv*.85).g;
        sheen=.043;
      }
      if(mat==12.){
        // The goggles reflect a pale sky above a dark tree line.
        vec3 ray=reflect(-viewDir,n);
        float sky=smoothstep(-.24,.5,ray.y);
        float line=1.-smoothstep(.01,.11,abs(ray.y-.28));
        albedo=mix(vec3(.065,.108,.122),vec3(.43,.655,.754),sky);
        emit=vec3(.18,.28,.34)*(.09+.45*sky+line*.39);
        sheen=.76;
      }
      if(mat==13. || mat==14.){
        float dust=texture(uNoise,uv*.44).r;
        float cap=smoothstep(.51,.762,n.y*.49+.63*rough+.49*(dust-.5)+.48*(fract(vMat.w)-.5));
        if(mat==14.) cap*=.12+.32*dust;
        albedo=mix(albedo*(.62+.69*dust),vec3(.86,.894,.93)*(.9+.16*rough),cap);
        sheen=cap*.094;
      }
      if(mat==5.) {
        float fabric=texture(uNoise,uv*.4).r;
        albedo=mix(albedo,vec3(.907,.918,.907),smoothstep(.33,.6,rough+.29*(fabric-.5)));
      }
      if(mat==1.) {
        // The seam belongs to the canvas, including on an airborne bag.
        if(fract(vMat.w)>.25){
          float seam=abs(vLocal.y+.007*(grain.r-.5));
          albedo*=.58+.42*smoothstep(.005,.016,seam);
        }
        float coat=smoothstep(.705,.76,n.y*.54+rough*.74+.18*(broad-.5));
        albedo=mix(albedo,vec3(.87,.899,.91),coat*.94);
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
          sheen=.096;
          edge=0.;
        }else if(mat==11.){
          float fresnel=pow(1.-clamp(dot(viewDir,n),0.,1.),3.);
          albedo=mix(albedo,vec3(.58,.85,.96),.28+.57*fresnel);
          sheen=.6;
        }else{
          float fleck=grit.y*.4+grit.r*.6;
          float chip=smoothstep(.683,.834,scrape*.67+fleck*.33+.29*edge);
          float runoff=texture(uNoise,uv*vec2(1.81,.16)).r;
          albedo*=.68+.34*wear+.14*grain.r+.12*fleck+.124*runoff;
          albedo*=1.-.25*smoothstep(.56,.8,runoff)*smoothstep(.2,.8,1.-abs(n.y));
          n=normalize(n+.064*(grit-.5));
          albedo=mix(albedo,vec3(.28,.225,.17),mud*(.17+.46*speck));
          albedo=mix(albedo,vec3(.599,.571,.493),chip*.69);
          float coat=mat==2.?smoothstep(.606,.794,n.y*.32+rough*.61+.18*(broad-.5)+.13*(fleck-.5)):0.;
          albedo=mix(albedo,vec3(.83,.88,.94),coat*.86);
          sheen=(.103+.235*wear+.24*chip)*(1.-.86*coat);
        }
      }
`;
export const SPECULAR = (out = "color") => `    vec3 halfVector=normalize(uSun[2]+viewDir);
    float gloss=pow(clamp(dot(n,halfVector),0.,1.),(mat==11. || mat==12.)?74.:24.);
    float grazing=pow(1.-clamp(dot(n,viewDir),0.,1.),3.);
    ${out}+=sheen*(vec3(.94,.82,.62)*gloss*lit+.27*vec3(.54,.72,.95)*grazing*ao);
    ${out}+=edge*vec3(.22,.23,.24)*(.48+.52*lit);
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

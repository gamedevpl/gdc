import {
  cameraBasisFromOrbit,
  makeLookAt,
  makeOrtho,
  makePerspective,
  mulMat4,
  linkPrograms,
  FULL_VS,
} from '../../gl-utils.js';
import { Batch, courtyard, obstacles, atmosphere, knight, debris, effects } from './geometry.js';

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 color;
layout(location=2) in float surface;
uniform mat4 vp;
out vec3 world,paint;
flat out float mat;
void main(){
  world=position;
  paint=color;
  mat=surface;
  gl_Position=vp*vec4(position,1.);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 world,paint;
flat in float mat;
uniform mat4 sun;
uniform highp sampler2DShadow depth;
uniform vec3 eye;
uniform float orbit;
uniform vec4 feet;
out vec4 fragColor;

float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.1021,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);
  u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float visibility(vec3 p){
  vec3 uv=(sun*vec4(p,1.)).xyz*.5+.5;
  if(any(greaterThan(abs(uv-.5),vec3(.495)))) return 1.;
  float lit=0.;
  for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y+=2){
    lit+=texture(depth,uv+vec3(vec2(x,y)*.0004,-.00026));
  }
  return lit*.25;
}
bool obscures(vec2 foot){
  vec2 v=foot-eye.xz;
  float t=dot(world.xz-eye.xz,v)/max(dot(v,v),.001);
  return t>0. && t<1. && distance(eye.xz+v*t,world.xz)<.83
    && world.y > mix(eye.y,.13,t)-.15;
}
void main(){
  float material=mat;
  if(mat>=10.){
    material-=10.;
    if(world.y>.55 && (obscures(feet.xy)||obscures(feet.zw))) discard;
  }
  vec3 N=normalize(cross(dFdx(world),dFdy(world)));
  // Remove near-side battlements when the camera backs through the wall.
  if(world.y>.06 && dot(world.xz,world.xz)>49. && gl_FragCoord.w*(orbit-2.8)>1.) discard;
  if(mat<0.){
    fragColor=vec4(paint,-mat);
    return;
  }
  vec3 V=normalize(eye-world);
  vec3 L=normalize(vec3(-7.,9.,-5.));
  float d=distance(eye,world);
  float lit=visibility(world+N*.008);
  float diffuse=max(0.,dot(N,L))*lit;
  float edge=pow(1.-max(0.,dot(N,V)),3.);
  vec3 c=paint*(mix(vec3(.29,.27,.39),vec3(.72,.79,1.04),N.y*.5+.5)
           +vec3(1.,.72,.38)*diffuse);
  c+=vec3(.038,.027,.072);
  if(material==1. || material==4.){
    vec3 R=reflect(-V,N);
    float band=exp(-abs(R.y-.13)*5.);
    vec3 sky=mix(vec3(.08,.09,.2),vec3(.38,.62,.86),smoothstep(.0,.45,R.y));
    sky+=vec3(1.,.73,.46)*band;
    c=c*.73+sky*paint*.66;
    c+=pow(max(0.,dot(R,L)),42.)*lit*vec3(1.,.92,.76);
    c+=edge*vec3(.48,.58,.77);
  }
  if(material==2.) c=paint+vec3(.13,.04,.05);
  if(material==3.){
    float grain=noise(world.xz*4.)+.4*noise(world.xz*23.);
    c*=.81+.21*grain;
    c+=vec3(.17,.13,.09)*pow(max(0.,dot(reflect(-L,N),V)),6.)*lit*grain;
  }
  if(material>=5.){
    float facingLight = .62+.23*N.y+.18*max(0.,dot(N,V));
    float bounce = (.82 + .18*lit);
    vec3 fill=vec3(.87,.86,.96)*facingLight*bounce;
    vec3 key=vec3(1.,.75,.48)*diffuse;
    vec3 rim=vec3(.82,.53,.31)*edge;
    c=paint*(fill+.81*key)+.17*rim+vec3(.018,.012,.026);
    if(material==5.) c+=paint*vec3(.21,.105,.04)+vec3(.05,.024,.016);
    if(material==6.) c+=vec3(.19,.13,.09)*pow(max(0.,dot(reflect(-L,N),V)),12.)*lit;
    if(material==7.) c=c*.83+.15*rim;
    if(material==8.) c=paint;
    if(material==9.){
      // Staggered links, resolving to a muted steel grey in wide shots.
      // Wrap 56 links around the sleeve or coif, with the seam at the back.
      vec2 uv=vec2(atan(paint.x,paint.z)*8.912677,paint.y*92.);
      float lod=1.-smoothstep(.42,1.3,max(fwidth(uv.x),fwidth(uv.y)));
      uv.x+=.5*mod(floor(uv.y),2.);
      vec2 q=fract(uv)-.5;
      float ring=1.-smoothstep(.075,.17,abs(length(q*vec2(1.,.88))-.343));
      float shade=mix(.8,.41+ring*(.86-q.y),lod);
      c=vec3(.29,.335,.384)*shade*(fill+key*.69)+.15*rim;
    }
  }
  if(world.y<.03){
    float r=min(distance(world.xz,feet.xy),distance(world.xz,feet.zw));
    c*=.53+.47*smoothstep(.03,.75,r);
  }
  float mist=smoothstep(6.,27.,d);
  vec3 haze=mix(vec3(.36,.29,.49),vec3(.97,.55,.44),smoothstep(17.,62.,d));
  c=mix(c,haze,mist*.71);
  c+=vec3(.016)*(hash(gl_FragCoord.xy)-.5);
  fragColor=vec4(c,1.);
}`;

const sky = `#version 300 es
precision highp float;
in vec2 vUv;
uniform mat3 rays;
out vec4 fragColor;
void main(){
  vec3 ray=normalize(rays*vec3(vUv*2.-1.,1.));
  float h=smoothstep(.0,.43,ray.y);
  vec3 col=mix(vec3(1.,.69,.42),vec3(.94,.38,.35),smoothstep(-.02,.18,ray.y));
  col=mix(col,vec3(.20,.18,.45),h);
  float r=distance(ray,normalize(vec3(-.78,.125,-.65)));
  col+=vec3(.68,.58,.21)*exp(-r*5.);
  col+=vec3(1.,.97,.8)*(1.-smoothstep(.049,.052,r));
  fragColor=vec4(col,1.);
}`;

function buffer(gl) {
  const vao = gl.createVertexArray(),
    vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12);
  }
  let count = 0;
  return {
    upload(batch, usage) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.size), usage);
      count = batch.size / 7;
    },
    draw(start = 0, end = count) {
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, start, end - start);
    },
  };
}

export function createRenderer(gl) {
  const [solid, depth, skybox] = linkPrograms(gl, [
    [vertex, fragment],
    [vertex, '#version 300 es\nvoid main(){}'],
    [FULL_VS, sky],
  ]);
  const uniform = (p, n) => gl.getUniformLocation(p, n);
  const u = Object.fromEntries(
    ['vp', 'eye', 'depth', 'sun', 'feet', 'orbit'].map((n) => [n, uniform(solid, n)]),
  );
  const depthVP = uniform(depth, 'vp'),
    rays = uniform(skybox, 'rays');
  const sun = mulMat4(makeOrtho(-6, 6, -6, 6, 0.1, 30), makeLookAt([-7, 9, -5], [0, 0, 0], [0, 1, 0]));
  const size = 1536,
    shadow = gl.createTexture(),
    fbo = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D, shadow);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadow, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const backdrop = buffer(gl),
    dynamic = buffer(gl),
    batch = new Batch();
  backdrop.upload(courtyard(), gl.STATIC_DRAW);
  const stone = buffer(gl);
  stone.upload(obstacles(), gl.STATIC_DRAW);

  return function draw(width, height, cam, g, frame, ambience) {
    const { pos, target, right, up, fwd } = cameraBasisFromOrbit(
      cam.yaw,
      cam.pitch,
      cam.dist,
      cam.targetX,
      cam.targetY,
      cam.targetZ,
    );
    const proj = makePerspective((cam.fovDeg * Math.PI) / 180, width / height, 0.09, 100);
    // Off-axis projection keeps the horizon level while reserving space
    // for the shared GDC card. The sky rays use the same shifted centre.
    proj[8] = 1 - 2 * frame.cx;
    proj[9] = 2 * frame.cy - 1;
    const vp = mulMat4(proj, makeLookAt(pos, target, [0, 1, 0]));
    batch.size = 0;
    knight(batch, g.player, ambience, false);
    for (const enemy of g.rivals) knight(batch, enemy, ambience, true);
    debris(batch, g);
    const casters = batch.size / 7;
    atmosphere(batch, ambience);
    const opaque = batch.size / 7;
    effects(batch, g);
    dynamic.upload(batch, gl.STREAM_DRAW);

    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, size, size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth);
    gl.uniformMatrix4fv(depthVP, false, sun);
    stone.draw();
    dynamic.draw(0, casters);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(skybox);
    gl.uniformMatrix3fv(rays, false, [
      ...right.map((v) => v / proj[0]),
      ...up.map((v) => v / proj[5]),
      ...fwd.map((v, i) => v + (right[i] * proj[8]) / proj[0] + (up[i] * proj[9]) / proj[5]),
    ]);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(solid);
    gl.uniformMatrix4fv(u.vp, false, vp);
    gl.uniformMatrix4fv(u.sun, false, sun);
    gl.uniform3fv(u.eye, pos);
    gl.uniform1f(u.orbit, cam.dist);
    gl.uniform4f(u.feet, g.player.pos[0], g.player.pos[2], g.rival.pos[0], g.rival.pos[2]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadow);
    gl.uniform1i(u.depth, 0);
    backdrop.draw();
    stone.draw();
    dynamic.draw(0, opaque);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    dynamic.draw(opaque);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    return vp;
  };
}

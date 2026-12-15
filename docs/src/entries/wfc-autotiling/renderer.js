import {
  cameraBasisFromOrbit,
  makeLookAt,
  makeOrtho,
  makePerspective,
  mulMat4,
  linkPrograms,
} from '../../gl-utils.js';

import { STRIDE } from './geometry.js';

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 color;
layout(location=2) in float id;
layout(location=3) in float resolved;
layout(location=4) in float emission;
uniform vec4 ferry;
uniform float decision;
uniform mat4 vp;
uniform float time;
uniform float mirror;
uniform vec3 edit; // column, animated floor, displacement
uniform vec2 focus; // hovered and currently collapsing columns
out vec3 world, paint;
out float lit;
void main(){
  world=position;
  if(id==-1000.) {
    world.xz=ferry.xy+mat2(ferry.z,ferry.w,-ferry.w,ferry.z)*position.xz;
  }
  if(id<0.) world.y+=.018*sin(time*2.7+id+position.x*2.);
  if(id==edit.x) world.y+=edit.z*clamp((position.y-edit.y)*1.6,0.,1.);
  paint=color;
  lit=resolved>decision ? 0. : emission;
  if(id==focus.x) paint=mix(paint,vec3(1.,.96,.68),.28);
  if(resolved>decision) paint=mix(paint,vec3(.63,.77,.84),.89);
  else if(id==focus.y && resolved==decision) paint=mix(paint,vec3(.49,1.,.88),.73);
  gl_Position=vp*vec4(world.x,world.y*mirror,world.z,1.);
}`;

const lighting = `
precision highp float;
uniform mat4 sun;
uniform highp sampler2D depth;
uniform float time;
uniform float night;
in vec3 world;
out vec4 fragColor;
float shadow(vec3 p){
  vec3 q=(sun*vec4(p,1.)).xyz*.5+.5;
  if(any(greaterThan(abs(q.xy-.5),vec2(.499)))) return 1.;
  float lit=0.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    lit+=step(q.z-.00015,texture(depth,q.xy+vec2(x,y)/1536.).r);
  }
  return lit/9.;
}
float hash(vec2 p){
  vec3 t=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  t+=dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
`;
const town = `#version 300 es
${lighting}
in vec3 paint;
in float lit;
uniform float mirror;
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)))*mirror;
  float key=max(0.,dot(n,normalize(vec3(-6,10,5))));
  float direct=key*shadow(world+n*.009);
  vec3 light=mix(vec3(.48,.44,.53),vec3(.73,.80,.91),.5+.5*n.y);
  light+=vec3(.50,.40,.25)*direct;
  light+=vec3(.0,.09,.095)*exp(-world.y*1.6);
  vec3 c=paint*light;
  c+=vec3(.036,.024,.052)*(1.-direct);
  c*=.81+.19*smoothstep(-.025,.18,world.y);
  if(night>0.){
    vec3 moonlight=vec3(.23,.28,.49)+vec3(.28,.29,.32)*direct;
    vec3 dusk=paint*moonlight+vec3(.045,.044,.123);
    dusk+=vec3(.0,.13,.16)*exp(-2.2*world.y);
    vec3 amber=mix(vec3(1.,.51,.13),vec3(1.,.94,.62),smoothstep(.68,1.,lit));
    dusk=mix(dusk,amber,step(.01,lit));
    c=mix(c,dusk,night);
  }
  c+=.018*(hash(gl_FragCoord.xy)-.5);
  fragColor=vec4(c,1.);
}`;

const sea = `#version 300 es
${lighting}
uniform sampler2D reflection;
uniform vec2 viewport;
uniform vec3 ripple;
uniform vec4 ferry;
void main(){
  vec2 uv=gl_FragCoord.xy/viewport;
  vec2 p=world.xz;
  float deep=smoothstep(2.,11.,length(p));
  float a=noise(p*vec2(1.7,4.4)+vec2(.34,-.53)*time);
  float b=noise(p*vec2(4.,8.)+vec2(-.29,.94)*time);
  float w=.62*a+.38*b;
  vec3 col=mix(vec3(.22,.80,.77),vec3(.095,.55,.72),deep);
  vec3 moon=mix(vec3(.032,.39,.455),vec3(.04,.119,.265),deep);
  col=mix(col,moon,night);
  col+=.082*(noise(p*.69+time*.08)-.5)+.086*(w-.5);
  float radius=distance(p,ripple.xy);
  float ring=(1.-smoothstep(.0,.047,abs(radius-ripple.z*1.5)))*(1.-smoothstep(.2,1.,ripple.z));
  vec2 off=vec2(w-.5,.48*(b-.5)+.29*(a-.5))*.021;
  vec2 refUV=uv+off+vec2(0.,ring*.012);
  vec4 refl=texture(reflection,refUV);
  col=mix(col,refl.rgb,clamp((.415+night*.21)*refl.a,0.,1.));
  if(night>0.){
    // Smear the bright windows into broken vertical streaks on the waves.
    float glint=0.;
    for(int k=-3;k<=3;k++){
      vec4 r=texture(reflection,refUV+vec2(0.,float(k)*.006));
      glint+=smoothstep(.51,.89,r.r)*r.a;
    }
    col+=night*vec3(.152,.091,.028)*glint*(.42+w);
  }
  col*=mix(vec3(.48,.71,.83),vec3(1),shadow(world));
  col+=smoothstep(.776,.842,w)*mix(vec3(.45,.32,.24),vec3(.23,.36,.48),night);
  if(ferry.z!=0. || ferry.w!=0.){
    vec2 delta=p-ferry.xy;
    float aft=-dot(delta,ferry.zw);
    float side=abs(dot(delta,vec2(-ferry.w,ferry.z)));
    float wake=1.-smoothstep(.014,.092,abs(side-.156-max(0.,aft)*.21+.068*(b-.5)));
    col+=vec3(.43,.64,.59)*wake*smoothstep(-.28,.08,aft)*(1.-smoothstep(.2,1.35,aft))*w;
    col+=vec3(1.,.47,.07)*night*exp(-7.*length(delta))*(.9+w);
  }
  col+=.29*ring;
  col+=.012*(hash(gl_FragCoord.xy)-.5);
  fragColor=vec4(col,1.);
}`;

// Small, depth-tested halos keep the light local to exposed façades.
const lightVertex = `#version 300 es
layout(location=0) in vec4 lamp;
uniform mat4 vp;
uniform float scale;
void main(){
  gl_Position=vp*vec4(lamp.xyz,1.);
  gl_PointSize=clamp(scale*lamp.w/gl_Position.w,1.,154.);
}`;
const halo = `#version 300 es
precision highp float;
out vec4 fragColor;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=dot(p,p);
  float light=.18*exp(-5.*d)+.57*exp(-33.*d);
  fragColor=vec4(vec3(1.,.51,.12)*light,0.);
}`;

// A fixed light and a planar reflection make the water respond to each edit.
// Refresh the two auxiliary passes only when their inputs change.
export function createRenderer(gl) {
  const [solid, shadow, water, halos] = linkPrograms(gl, [
    [vertex, town],
    [vertex, '#version 300 es\nvoid main(){}'],
    [vertex, sea],
    [lightVertex, halo],
  ]);
  let sun;
  function fitSun(radius) {
    sun = mulMat4(
      makeOrtho(-radius, radius, -radius, radius, 0.1, 95),
      makeLookAt([-24, 40, 20], [0, 0, 0], [0, 1, 0]),
    );
  }
  const vao = gl.createVertexArray(),
    vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  for (let k = 0; k < 5; k++) {
    gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(k, k >= 2 ? 1 : 3, gl.FLOAT, false, 4 * STRIDE, [0, 12, 24, 28, 32][k]);
  }
  gl.bindVertexArray(null);
  const lamps = gl.createVertexArray();
  const lampBuffer = gl.createBuffer();
  const lightVP = gl.getUniformLocation(halos, 'vp');
  const lightScale = gl.getUniformLocation(halos, 'scale');
  gl.bindVertexArray(lamps);
  gl.bindBuffer(gl.ARRAY_BUFFER, lampBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  function target(size, depth) {
    const fbo = gl.createFramebuffer(),
      tex = gl.createTexture();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      depth ? gl.DEPTH_COMPONENT24 : gl.RGBA8,
      size,
      size,
      0,
      depth ? gl.DEPTH_COMPONENT : gl.RGBA,
      depth ? gl.UNSIGNED_INT : gl.UNSIGNED_BYTE,
      null,
    );
    for (const dir of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, dir, gl.CLAMP_TO_EDGE);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, filter, depth ? gl.NEAREST : gl.LINEAR);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      depth ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    );
    if (depth) {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    } else {
      const buf = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buf);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, size, size);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, buf);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, size };
  }
  const shade = target(1536, true),
    mirror = target(768, false);
  const surface = Float32Array.from(
    [
      [-320, -320],
      [320, -320],
      [320, 320],
      [-320, -320],
      [320, 320],
      [-320, 320],
    ].flatMap(([x, z]) => [x, 0, z, 0, 0, 0, 999, -1, 0]),
  );
  let count = 0,
    lampCount = 0,
    staticCount = 0,
    dirty = true,
    lastVP,
    lastNight,
    lastDecision;
  function upload({ vertices, staticCount: fixed, lights }) {
    let radius = 9;
    for (let k = 0; k < vertices.length; k += STRIDE) {
      radius = Math.max(radius, Math.hypot(vertices[k], vertices[k + 1], vertices[k + 2]) + 0.5);
    }
    fitSun(radius);
    count = vertices.length / STRIDE;
    staticCount = fixed;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength + surface.byteLength, gl.DYNAMIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
    gl.bufferSubData(gl.ARRAY_BUFFER, vertices.byteLength, surface);
    lampCount = lights.length / 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, lampBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, lights, gl.DYNAMIC_DRAW);
    dirty = true;
  }

  const names = [
    'vp',
    'sun',
    'time',
    'night',
    'ferry',
    'decision',
    'mirror',
    'edit',
    'focus',
    'depth',
    'reflection',
    'viewport',
    'ripple',
  ];
  const uniforms = new Map(
    [solid, shadow, water].map((program) => [
      program,
      Object.fromEntries(names.map((name) => [name, gl.getUniformLocation(program, name)])),
    ]),
  );
  function draw(width, height, cam, { time, night, ferry, edit, focus, ripple, decision }) {
    const { pos, target } = cameraBasisFromOrbit(
      cam.yaw,
      cam.pitch,
      cam.dist,
      cam.targetX,
      cam.targetY,
      cam.targetZ,
    );
    const vp = mulMat4(
      makePerspective((cam.fovDeg * Math.PI) / 180, width / height, 0.2, 350),
      makeLookAt(pos, target, [0, 1, 0]),
    );
    gl.bindVertexArray(vao);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LESS);
    gl.clearColor(0.15, 0.64, 0.76, 0);
    function pass(program, dest, transform, flip = 1) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dest?.fbo || null);
      gl.viewport(0, 0, dest?.size || width, dest?.size || height);
      if (program !== water) gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      const u = uniforms.get(program);
      gl.uniformMatrix4fv(u.vp, false, transform);
      gl.uniformMatrix4fv(u.sun, false, sun);
      gl.uniform1f(u.time, time);
      gl.uniform1f(u.night, night);
      gl.uniform4fv(u.ferry, ferry || [0, 0, 0, 0]);
      gl.uniform1f(u.decision, decision);
      gl.uniform1f(u.mirror, flip);
      gl.uniform3fv(u.edit, edit);
      gl.uniform2fv(u.focus, dest ? [-999, -999] : focus);
      gl.uniform1i(u.depth, 0);
      gl.uniform1i(u.reflection, 1);
      gl.uniform2f(u.viewport, width, height);
      gl.uniform3fv(u.ripple, ripple);
      gl.drawArrays(
        gl.TRIANGLES,
        program === water ? count : 0,
        program === water ? 6 : dest ? staticCount : count,
      );
    }
    const rebuild = dirty || edit[2] !== 0;
    gl.activeTexture(gl.TEXTURE0);
    if (rebuild) pass(shadow, shade, sun);
    gl.bindTexture(gl.TEXTURE_2D, shade.tex);
    if (
      rebuild ||
      !lastVP ||
      night !== lastNight ||
      decision !== lastDecision ||
      vp.some((v, i) => v !== lastVP[i])
    )
      pass(solid, mirror, vp, -1);
    lastNight = night;
    lastDecision = decision;
    lastVP = vp;
    dirty = edit[2] !== 0;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mirror.tex);
    gl.activeTexture(gl.TEXTURE0);
    pass(solid, null, vp);
    pass(water, null, vp);
    if (night && lampCount) {
      gl.bindVertexArray(lamps);
      gl.useProgram(halos);
      gl.uniformMatrix4fv(lightVP, false, vp);
      gl.uniform1f(lightScale, height / (2 * Math.tan((cam.fovDeg * Math.PI) / 360)));
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.drawArrays(gl.POINTS, 0, lampCount);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.bindVertexArray(null);
    return { vp, pos };
  }
  return { draw, upload };
}

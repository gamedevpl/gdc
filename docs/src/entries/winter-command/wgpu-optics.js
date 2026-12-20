// Optional WebGPU compute + render optical sensor enhancement.
// Uses GPU-to-GPU copy from the WebGL2 canvas (#c) into a stacked WebGPU canvas
// beneath #ov, running live compute auto-exposure, half-res bloom + Sobel FLIR
// edge extraction, and per-feed sensor grading. Falls back cleanly to WebGL2.

const PARAMS_WGSL = `
struct Params {
  time: f32,
  opticMode: f32,
  thermal: f32,
  ew: f32,
  signal: f32,
  persp: f32,
  width: f32,
  height: f32,
};
struct Exposure {
  avgLuma: f32,
  peakLuma: f32,
  gain: f32,
  flash: f32,
};
`;

const LUMA_CS = /* wgsl */ `
${PARAMS_WGSL}
@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> E: Exposure;

var<workgroup> wgSum: array<f32, 256>;
var<workgroup> wgPeak: array<f32, 256>;

@compute @workgroup_size(16, 16)
fn main(@builtin(local_invocation_id) lid: vec3<u32>, @builtin(local_invocation_index) idx: u32) {
  let dims = textureDimensions(srcTex);
  let sx = min(dims.x - 1u, (lid.x * dims.x) / 16u + dims.x / 32u);
  let sy = min(dims.y - 1u, (lid.y * dims.y) / 16u + dims.y / 32u);
  let c = textureLoad(srcTex, vec2<i32>(i32(sx), i32(sy)), 0).rgb;
  let luma = dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
  wgSum[idx] = luma;
  wgPeak[idx] = max(c.r, max(c.g, c.b));
  workgroupBarrier();

  var stride = 128u;
  loop {
    if (stride == 0u) { break; }
    if (idx < stride) {
      wgSum[idx] = wgSum[idx] + wgSum[idx + stride];
      wgPeak[idx] = max(wgPeak[idx], wgPeak[idx + stride]);
    }
    workgroupBarrier();
    stride = stride >> 1u;
  }

  if (idx == 0u) {
    let avg = wgSum[0] / 256.0;
    let peak = wgPeak[0];
    let prevGain = select(1.0, E.gain, E.gain > 0.25 && E.gain < 2.0);
    let targetGain = clamp(0.56 / max(0.24, avg), 0.84, 1.18);
    E.avgLuma = mix(E.avgLuma, avg, 0.14);
    E.peakLuma = mix(E.peakLuma, peak, 0.24);
    E.gain = mix(prevGain, targetGain, 0.09);
    let flashNow = smoothstep(0.84, 1.0, peak) * smoothstep(0.45, 0.85, avg);
    E.flash = max(flashNow, E.flash * 0.86);
  }
}
`;

const FX_CS = /* wgsl */ `
${PARAMS_WGSL}
@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var fxOut: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(2) var<uniform> P: Params;

fn loadPx(p: vec2<i32>, dims: vec2<i32>) -> vec3<f32> {
  let c = clamp(p, vec2<i32>(0, 0), dims - vec2<i32>(1, 1));
  return textureLoad(srcTex, c, 0).rgb;
}

@compute @workgroup_size(16, 16)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let outDims = textureDimensions(fxOut);
  if (gid.x >= outDims.x || gid.y >= outDims.y) { return; }
  let inDims = vec2<i32>(textureDimensions(srcTex));
  let base = vec2<i32>(i32(gid.x * 2u), i32(gid.y * 2u));

  // Wide bright-pass bloom tap kernel
  var bloom = vec3<f32>(0.0);
  let offs = array<vec2<i32>, 9>(
    vec2<i32>(0, 0), vec2<i32>(-4, 0), vec2<i32>(4, 0),
    vec2<i32>(0, -4), vec2<i32>(0, 4), vec2<i32>(-3, -3),
    vec2<i32>(3, -3), vec2<i32>(-3, 3), vec2<i32>(3, 3)
  );
  let thresh = select(0.90, 0.62, P.thermal > 0.5);
  for (var i = 0; i < 9; i = i + 1) {
    let s = loadPx(base + offs[i], inDims);
    let lum = dot(s, vec3<f32>(0.2126, 0.7152, 0.0722));
    let w = smoothstep(thresh, 1.04, max(lum, max(s.r, max(s.g, s.b))));
    bloom = bloom + s * w;
  }
  bloom = min(vec3<f32>(1.0), (bloom / 9.0) * 1.15);

  // Sobel edge magnitude for FLIR thermal / telephoto clarity
  let lTL = dot(loadPx(base + vec2<i32>(-2, -2), inDims), vec3<f32>(0.3, 0.59, 0.11));
  let lTC = dot(loadPx(base + vec2<i32>(0, -2), inDims), vec3<f32>(0.3, 0.59, 0.11));
  let lTR = dot(loadPx(base + vec2<i32>(2, -2), inDims), vec3<f32>(0.3, 0.59, 0.11));
  let lML = dot(loadPx(base + vec2<i32>(-2, 0), inDims), vec3<f32>(0.3, 0.59, 0.11));
  let lMR = dot(loadPx(base + vec2<i32>(2, 0), inDims), vec3<f32>(0.3, 0.59, 0.11));
  let lBL = dot(loadPx(base + vec2<i32>(-2, 2), inDims), vec3<f32>(0.3, 0.59, 0.11));
  let lBC = dot(loadPx(base + vec2<i32>(0, 2), inDims), vec3<f32>(0.3, 0.59, 0.11));
  let lBR = dot(loadPx(base + vec2<i32>(2, 2), inDims), vec3<f32>(0.3, 0.59, 0.11));
  let gx = -lTL - 2.0 * lML - lBL + lTR + 2.0 * lMR + lBR;
  let gy = -lTL - 2.0 * lTC - lTR + lBL + 2.0 * lBC + lBR;
  let edge = clamp(length(vec2<f32>(gx, gy)) * 0.95, 0.0, 1.0);

  textureStore(fxOut, vec2<i32>(gid.xy), vec4<f32>(bloom, edge));
}
`;

const PRESENT_WGSL = /* wgsl */ `
${PARAMS_WGSL}
@group(0) @binding(0) var srcTex: texture_2d<f32>;
@group(0) @binding(1) var fxTex: texture_2d<f32>;
@group(0) @binding(2) var linSamp: sampler;
@group(0) @binding(3) var<uniform> P: Params;
@group(0) @binding(4) var<storage, read> E: Exposure;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VsOut {
  var pts = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0),
    vec2<f32>(3.0, -1.0),
    vec2<f32>(-1.0, 3.0)
  );
  let p = pts[vid];
  var out: VsOut;
  out.pos = vec4<f32>(p, 0.0, 1.0);
  out.uv = vec2<f32>(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

fn hash12(p: vec2<f32>) -> f32 {
  var p3 = fract(vec3<f32>(p.xyx) * 0.1031);
  p3 = p3 + dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

@fragment
fn fs(in: VsOut) -> @location(0) vec4<f32> {
  var uv = in.uv;
  let row = floor(uv.y * P.height / 4.0);
  let lineNoise = hash12(vec2<f32>(row, floor(P.time * 24.0)));

  // RF / EW tearing & FPV sync hum bar
  let ewTear = select(0.0, (lineNoise - 0.5) * 0.032 * P.ew * step(0.72 - 0.28 * P.ew, lineNoise), P.ew > 0.04);
  let isFpv = P.opticMode > 2.5 && P.opticMode < 3.5;
  let humBar = select(0.0, exp(-pow((fract(uv.y + P.time * 0.35) - 0.5) * 9.0, 2.0)), isFpv);
  uv.x = clamp(uv.x + ewTear + humBar * (lineNoise - 0.5) * 0.012, 0.001, 0.999);

  var col = textureSample(srcTex, linSamp, uv).rgb;
  let fx = textureSample(fxTex, linSamp, uv);
  let bloom = fx.rgb;
  let edge = fx.a;

  // GPU-computed auto-exposure adaptation (subtle in ortho, expressive in first-person)
  let expMix = select(0.18, 0.58, P.persp > 0.5);
  col = col * mix(1.0, E.gain, expMix);

  // Optical bloom / lens halation from half-res compute pass
  let bloomGain = select(0.19, select(0.28, 0.36, P.thermal > 0.5), P.persp > 0.5);
  col = col + bloom * bloomGain + vec3<f32>(1.0, 0.92, 0.82) * E.flash * select(0.03, 0.14, P.persp > 0.5);

  // FLIR thermal / NVG Sobel edge enhancement & cooled-sensor micro-banding
  if (P.thermal > 0.5) {
    let signEdge = select(1.0, -1.0, P.thermal > 1.5 && P.thermal < 2.5);
    let edgeTint = select(vec3<f32>(0.85, 0.95, 1.0), vec3<f32>(0.25, 1.0, 0.38), P.thermal > 2.5);
    col = col + edgeTint * (edge * 0.22 * signEdge);
    let band = 0.985 + 0.015 * sin(uv.y * P.height * 1.57 + P.time * 6.0);
    col = col * band;
  } else if (P.opticMode > 0.5 && P.opticMode < 1.5) {
    // Helmet cam subtle crispness & organic edge highlight
    col = col + col * edge * 0.07;
  } else if (isFpv) {
    // Analog FPV chroma bleed + hum lift
    let lagR = textureSample(srcTex, linSamp, vec2<f32>(clamp(uv.x + 0.0035, 0.0, 1.0), uv.y)).r;
    col.r = mix(col.r, lagR, 0.45);
    col = col + vec3<f32>(0.08) * humBar * lineNoise;
  }

  // EW static burst overlay
  if (P.ew > 0.08) {
    let grain = hash12(uv * vec2<f32>(P.width, P.height) + fract(P.time * 31.7) * 100.0);
    let staticMask = step(0.84 - 0.35 * P.ew, lineNoise) * P.ew * 0.45;
    col = mix(col, vec3<f32>(grain), staticMask);
  }

  return vec4<f32>(clamp(col, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
`;

export function createWebGpuOptics(glCanvas) {
  const state = {
    available: false,
    enabled: true,
    active: false,
    ready: false,
    failed: false,
    adapterName: "",
  };
  let canvas = null,
    ctx = null,
    device = null,
    format = null;
  let lumaPipe = null,
    fxPipe = null,
    presentPipe = null;
  let paramsBuf = null,
    exposureBuf = null,
    sampler = null;
  let srcTex = null,
    fxTex = null,
    lumaBG = null,
    fxBG = null,
    presentBG = null;
  let texW = 0,
    texH = 0,
    disposed = false;
  const paramsArr = new Float32Array(8);

  function rebuildTargets(w, h) {
    if (!device || (w === texW && h === texH && srcTex && fxTex)) return;
    texW = w;
    texH = h;
    canvas.width = w;
    canvas.height = h;
    srcTex?.destroy();
    fxTex?.destroy();
    srcTex = device.createTexture({
      size: [w, h],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const hw = Math.max(16, w >> 1),
      hh = Math.max(16, h >> 1);
    fxTex = device.createTexture({
      size: [hw, hh],
      format: "rgba8unorm",
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
    });
    lumaBG = device.createBindGroup({
      layout: lumaPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: srcTex.createView() },
        { binding: 1, resource: { buffer: exposureBuf } },
      ],
    });
    fxBG = device.createBindGroup({
      layout: fxPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: srcTex.createView() },
        { binding: 1, resource: fxTex.createView() },
        { binding: 2, resource: { buffer: paramsBuf } },
      ],
    });
    presentBG = device.createBindGroup({
      layout: presentPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: srcTex.createView() },
        { binding: 1, resource: fxTex.createView() },
        { binding: 2, resource: sampler },
        { binding: 3, resource: { buffer: paramsBuf } },
        { binding: 4, resource: { buffer: exposureBuf } },
      ],
    });
  }

  async function init() {
    try {
      if (typeof navigator === "undefined" || !navigator.gpu || !glCanvas) {
        state.failed = true;
        return;
      }
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (!adapter || disposed) {
        state.failed = true;
        return;
      }
      state.adapterName = adapter.info?.description || adapter.info?.architecture || "WebGPU";
      device = await adapter.requestDevice();
      if (disposed) {
        device.destroy();
        return;
      }
      device.lost.then(() => {
        state.active = false;
        state.ready = false;
        if (canvas) canvas.style.display = "none";
      });
      device.addEventListener("uncapturederror", () => {
        state.active = false;
        state.ready = false;
        state.failed = true;
        if (canvas) canvas.style.display = "none";
      });
      canvas = document.createElement("canvas");
      canvas.className = "wc-wgpu";
      canvas.setAttribute("aria-hidden", "true");
      Object.assign(canvas.style, {
        position: "fixed",
        inset: "0",
        width: "100%",
        height: "100%",
        display: "none",
        pointerEvents: "none",
        zIndex: "-2",
      });
      glCanvas.insertAdjacentElement("afterend", canvas);
      ctx = canvas.getContext("webgpu");
      if (!ctx) {
        state.failed = true;
        canvas.remove();
        return;
      }
      format = navigator.gpu.getPreferredCanvasFormat();
      ctx.configure({ device, format, alphaMode: "opaque" });

      paramsBuf = device.createBuffer({
        size: 32,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      exposureBuf = device.createBuffer({
        size: 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      device.queue.writeBuffer(exposureBuf, 0, new Float32Array([0.5, 0.6, 1.0, 0.0]));
      sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });

      lumaPipe = device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code: LUMA_CS }), entryPoint: "main" },
      });
      fxPipe = device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code: FX_CS }), entryPoint: "main" },
      });
      const presMod = device.createShaderModule({ code: PRESENT_WGSL });
      presentPipe = device.createRenderPipeline({
        layout: "auto",
        vertex: { module: presMod, entryPoint: "vs" },
        fragment: { module: presMod, entryPoint: "fs", targets: [{ format }] },
        primitive: { topology: "triangle-list" },
      });
      state.available = true;
      state.ready = true;
    } catch {
      state.failed = true;
      if (canvas) canvas.style.display = "none";
    }
  }

  init();

  function composite(w, h, opts) {
    // Only pay the WebGL2->WebGPU copy cost on first-person optics or thermal FLIR feeds;
    // standard drone/map views present directly from WebGL2 at full 60 FPS with zero sync stall.
    const needed = !!opts?.persp || (opts?.thermal ?? 0) > 0.5;
    if (!state.ready || !state.enabled || !needed || !ctx || !device || w < 16 || h < 16) {
      if (canvas && canvas.style.display !== "none") canvas.style.display = "none";
      state.active = false;
      return false;
    }
    try {
      rebuildTargets(w, h);
      device.queue.copyExternalImageToTexture({ source: glCanvas }, { texture: srcTex }, [w, h]);
      paramsArr[0] = opts.time ?? 0;
      paramsArr[1] = opts.opticMode ?? 0;
      paramsArr[2] = opts.thermal ?? 0;
      paramsArr[3] = opts.ew ?? 0;
      paramsArr[4] = opts.signal ?? 1;
      paramsArr[5] = opts.persp ? 1 : 0;
      paramsArr[6] = w;
      paramsArr[7] = h;
      device.queue.writeBuffer(paramsBuf, 0, paramsArr);

      const enc = device.createCommandEncoder();
      const c1 = enc.beginComputePass();
      c1.setPipeline(lumaPipe);
      c1.setBindGroup(0, lumaBG);
      c1.dispatchWorkgroups(1, 1, 1);
      c1.end();

      const c2 = enc.beginComputePass();
      c2.setPipeline(fxPipe);
      c2.setBindGroup(0, fxBG);
      c2.dispatchWorkgroups(Math.ceil((w >> 1) / 16), Math.ceil((h >> 1) / 16), 1);
      c2.end();

      const view = ctx.getCurrentTexture().createView();
      const rp = enc.beginRenderPass({
        colorAttachments: [
          { view, loadOp: "clear", storeOp: "store", clearValue: { r: 0.1, g: 0.14, b: 0.18, a: 1 } },
        ],
      });
      rp.setPipeline(presentPipe);
      rp.setBindGroup(0, presentBG);
      rp.draw(3, 1, 0, 0);
      rp.end();

      device.queue.submit([enc.finish()]);
      if (canvas.style.display !== "block") canvas.style.display = "block";
      state.active = true;
      return true;
    } catch {
      state.active = false;
      if (canvas) canvas.style.display = "none";
      return false;
    }
  }

  return {
    composite,
    get output() {
      return state.active ? canvas : glCanvas;
    },
    setEnabled(v) {
      state.enabled = !!v;
      if (!state.enabled && canvas) {
        canvas.style.display = "none";
        state.active = false;
      }
    },
    toggle() {
      this.setEnabled(!state.enabled);
      return state.enabled;
    },
    debug() {
      return {
        available: state.available,
        enabled: state.enabled,
        active: state.active,
        backend: state.active ? "webgpu" : "webgl2",
        adapter: state.adapterName,
      };
    },
    dispose() {
      disposed = true;
      srcTex?.destroy();
      fxTex?.destroy();
      paramsBuf?.destroy();
      exposureBuf?.destroy();
      device?.destroy();
      canvas?.remove();
    },
  };
}

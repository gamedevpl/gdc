import { cameraBasisFromOrbit } from "./gl-utils.js";

export function basis(yaw, pitch) {
  const { right, up, fwd } = cameraBasisFromOrbit(yaw, pitch, 1, 0);
  return new Float32Array([...right, ...up, ...fwd.map((v) => -v)]);
}

// Build an orthonormal [right, up, back] basis matching shaders.js for a perspective camera.
export function basisFromForward(fwd, roll = 0) {
  const fl = Math.hypot(fwd[0], fwd[1], fwd[2]) || 1;
  const fx = fwd[0] / fl,
    fy = fwd[1] / fl,
    fz = fwd[2] / fl;
  let rx = -fz,
    ry = 0,
    rz = fx;
  const rl = Math.hypot(rx, rz);
  if (rl < 1e-4) {
    rx = 1;
    rz = 0;
  } else {
    rx /= rl;
    rz /= rl;
  }
  let ux = ry * fz - rz * fy;
  let uy = rz * fx - rx * fz;
  let uz = rx * fy - ry * fx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux /= ul;
  uy /= ul;
  uz /= ul;
  if (roll) {
    const c = Math.cos(roll),
      s = Math.sin(roll);
    const nrX = rx * c + ux * s,
      nrY = ry * c + uy * s,
      nrZ = rz * c + uz * s;
    const nuX = ux * c - rx * s,
      nuY = uy * c - ry * s,
      nuZ = uz * c - rz * s;
    rx = nrX;
    ry = nrY;
    rz = nrZ;
    ux = nuX;
    uy = nuY;
    uz = nuZ;
  }
  return new Float32Array([rx, ry, rz, ux, uy, uz, -fx, -fy, -fz]);
}

// The inverse of the ray origin used for terrain picking, in clip coordinates.
export function project(view, [x, y, z]) {
  const { basis: b, half, center } = view;
  if (view.persp) {
    const e = view.eye;
    const dx = x - e[0],
      dy = y - e[1],
      dz = z - e[2];
    const qx = b[0] * dx + b[1] * dy + b[2] * dz;
    const qy = b[3] * dx + b[4] * dy + b[5] * dz;
    const depth = -(b[6] * dx + b[7] * dy + b[8] * dz);
    if (depth <= (view.clip?.[0] ?? 0.2)) return [9999, 9999];
    return [(qx * view.fov[0]) / depth, (qy * view.fov[1]) / depth];
  }
  const dx = x - center[0],
    dy = y - center[1],
    dz = z - center[2];
  return [
    (b[0] * dx + b[1] * dy + b[2] * dz) / half[0],
    (b[3] * dx + b[4] * dy + b[5] * dz) / half[1],
  ];
}

// A ground circle enclosing the projected viewport in every azimuth.
// Extra vertical separation includes relief, elevated objects and smoke.
export function footprint(cam, rise = 185, pad = 0) {
  if (cam.persp) return Math.min(1150, (cam.view?.clip?.[1] ?? 1400) * 0.72) + pad;
  return Math.hypot(
    cam.span * cam.ratio * 0.5 + pad,
    (cam.span * 0.5 + rise * Math.cos(cam.pitch) + pad) / Math.sin(cam.pitch),
  );
}

export function visible(view, a, y, pad = 0) {
  const b = view.basis;
  if (view.persp) {
    const e = view.eye;
    const dx = a.x - e[0],
      dy = y - e[1],
      dz = a.z - e[2];
    const depth = -(b[6] * dx + b[7] * dy + b[8] * dz);
    if (depth < -pad || depth > (view.clip?.[1] ?? 1200) + pad) return false;
    const zSafe = Math.max(0.5, depth);
    const qx = b[0] * dx + b[1] * dy + b[2] * dz;
    const qy = b[3] * dx + b[4] * dy + b[5] * dz;
    return Math.abs(qx) <= zSafe / view.fov[0] + pad && Math.abs(qy) <= zSafe / view.fov[1] + pad;
  }
  const x = a.x - view.center[0],
    z = a.z - view.center[2],
    h = y - view.center[1];
  return (
    Math.abs(x * b[0] + z * b[2]) <= view.half[0] + pad &&
    Math.abs(x * b[3] + h * b[4] + z * b[5]) <= view.half[1] + pad
  );
}

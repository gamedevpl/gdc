import { cameraBasisFromOrbit } from "./gl-utils.js";

export function basis(yaw, pitch) {
  const { right, up, fwd } = cameraBasisFromOrbit(yaw, pitch, 1, 0);
  return new Float32Array([...right, ...up, ...fwd.map((v) => -v)]);
}

// The inverse of the ray origin used for terrain picking, in clip coordinates.
export function project({ basis, half, center }, [x, y, z]) {
  const dx = x - center[0],
    dy = y - center[1],
    dz = z - center[2];
  return [
    (basis[0] * dx + basis[1] * dy + basis[2] * dz) / half[0],
    (basis[3] * dx + basis[4] * dy + basis[5] * dz) / half[1],
  ];
}

// A ground circle enclosing the projected viewport in every azimuth.
// Extra vertical separation includes relief, elevated objects and smoke.
export function footprint(cam, rise = 185, pad = 0) {
  return Math.hypot(
    cam.span * cam.ratio * 0.5 + pad,
    (cam.span * 0.5 + rise * Math.cos(cam.pitch) + pad) / Math.sin(cam.pitch),
  );
}

export function visible(view, a, y, pad = 0) {
  const x = a.x - view.center[0],
    z = a.z - view.center[2],
    h = y - view.center[1],
    b = view.basis;
  return (
    Math.abs(x * b[0] + z * b[2]) <= view.half[0] + pad &&
    Math.abs(x * b[3] + h * b[4] + z * b[5]) <= view.half[1] + pad
  );
}

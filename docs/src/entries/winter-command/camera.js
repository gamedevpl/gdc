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

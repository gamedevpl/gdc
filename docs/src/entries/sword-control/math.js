import { clamp } from '../../gl-utils.js';
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const mix = (a, b, t) => add(a, mul(sub(b, a), t));
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const distance = (a, b) => Math.hypot(...sub(a, b));
export const up = [0, 1, 0];
export const unit = (x) => clamp(x, 0, 1);
// Closest pair on two finite segments. Also handles a zero-length second
// segment (a sphere centre) and nearly parallel blades.
export function closest(a, b, c, d) {
  const u = sub(b, a),
    v = sub(d, c),
    w = sub(a, c);
  const uu = dot(u, u),
    vv = dot(v, v),
    uv = dot(u, v),
    uw = dot(u, w),
    vw = dot(v, w);
  const det = uu * vv - uv * uv;
  let s = det > 1e-8 ? unit((uv * vw - vv * uw) / det) : 0;
  const t = vv ? unit((uv * s + vw) / vv) : 0;
  s = uu ? unit((uv * t - uw) / uu) : 0;
  const p = mix(a, b, s),
    q = mix(c, d, t);
  return { p, s, t, gap: distance(p, q) };
}

import { norm3 } from "./gl-utils.js";
export const STEP = 1 / 90;

export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const plus = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k];
export const length = (v) => Math.hypot(...v);
export const unit = (v) => norm3(...v);
export const midpoint = (a, b) => plus(a, sub(b, a), 0.5);

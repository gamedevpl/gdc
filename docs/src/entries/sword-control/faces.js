import { cross3, norm3 } from '../../gl-utils.js';
import { add, sub, dot, mul, mix, up } from './math.js';

export const faces = {
  edge: { pl: 'Ostrze', en: 'Edge' },
  flat: { pl: 'Płaz', en: 'Flat' },
  back: { pl: 'Obuch', en: 'Poll' },
  hub: { pl: 'Głowica', en: 'Hub' },
  shove: { pl: 'Pchnięcie', en: 'Shove' },
};

// Rendering and contacts use the same local frame, including a player
// controlled roll. The two sides of the small axe have different geometry.
export function edgeAxis(dir, roll = 0, normal = up) {
  const pole =
    Math.abs(dot(dir, normal)) > 0.9999 ? (Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]) : normal;
  const horizontal = norm3(...cross3(pole, dir));
  if (!roll) return horizontal;
  return add(mul(horizontal, Math.cos(roll)), mul(cross3(dir, horizontal), Math.sin(roll)));
}

export function headShapes(base, tip, axis, gear) {
  const hub = mix(base, tip, 0.52);
  const half = mul(sub(tip, base), 0.48);
  const shapes = [{ a: base, b: tip, r: 0.082, face: 'hub', offset: 0 }];
  const rim = (sign) => {
    const offset = sign * gear.axe * 0.81;
    const c = add(hub, mul(axis, offset));
    shapes.push({ a: sub(c, half), b: add(c, half), r: gear.axe * 0.19, face: 'edge', offset });
    shapes.push({ a: hub, b: c, r: 0.061, face: 'flat', offset, radial: true });
  };
  rim(1);
  if (gear.double) rim(-1);
  else
    shapes.push({
      a: hub,
      b: add(hub, mul(axis, -0.14)),
      r: 0.074,
      face: 'back',
      offset: -0.14,
      radial: true,
    });
  return shapes;
}

export function contactFace(axis, dir, normal, velocity, shape) {
  if (shape?.face === 'hub' || shape?.face === 'back') return shape.face;
  const flat = cross3(dir, axis);
  const approach = norm3(...velocity);
  const score = (v) => Math.abs(dot(approach, v)) + 0.45 * Math.abs(dot(normal, v));
  if (shape?.face === 'flat' || score(flat) > score(axis)) return 'flat';
  return 'edge';
}

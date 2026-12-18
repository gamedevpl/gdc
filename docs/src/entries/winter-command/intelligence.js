import { lock } from "./storm.js";
import { scanned } from "./support.js";
import { sectors, convoyPoint, distance } from "./routes.js";
import { locate } from "./positions.js";
import { project, footprint } from "./camera.js";
import { groundFor } from "./navigation.js";
import { smokeBetween, obstruction } from "./sight.js";
// Last reports are stored in the observer, never in the combat simulation.
export function observe(cam, op) {
  const reports = (cam.reports ??= new Map());
  const active = (cam.live ??= new Set());
  active.clear();
  const field = groundFor(op.impacts);
  const patrols = op.blue.filter((g) => g.to && g.strength && g.members && (!g.back || g.boarding));
  const lens = !cam.offline && cam.span < 650,
    view = cam.view;
  function inSight(x, z, h) {
    const target = [x, field.height(x, z) + h, z];
    const [u, v] = project(view, target);
    if (Math.abs(u) > 1 || Math.abs(v) > 1) return false;
    const origin = target.map((a, k) => a + view.basis[k + 6] * Math.min(140, cam.range));
    return !smokeBetween(origin, target, field) && !obstruction(origin, target, field, 0.55);
  }
  const contacts = (cam.scanned ??= []);
  contacts.length = 0;
  if (op.scout && op.time >= op.scout.at) {
    for (const site of op.storm?.sites ?? [])
      if (site.destroyed == null && scanned(op, [site.x, site.z])) contacts.push({ x: site.x, z: site.z, site: true });
  }
  for (const g of op.red) {
    if (!g.to || !g.strength) continue;
    const deployed = g.members && (!g.back || g.boarding);
    const car = convoyPoint(g, op.fraction);
    let p = deployed ? sectors[g.to].at : [car.x, car.z];
    let fix;
    if (op.scout && op.time >= op.scout.at) {
      for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
        if (g.lostCars?.includes(i) || g.wait) continue;
        const v = convoyPoint(g, op.fraction, i);
        if (!scanned(op, [v.x, v.z])) continue;
        contacts.push({ x: v.x, z: v.z, site: false });
        fix ??= [v.x, v.z];
      }
      if (deployed && !fix)
        for (let i = 0; i < g.seats; i++) {
          const a = locate(g, i, op.time + op.fraction);
          if (a && scanned(op, [a.x, a.z])) {
            fix = [a.x, a.z];
            break;
          }
        }
    }
    if (fix) p = fix;
    const radio = fix || patrols.some((b) => distance(sectors[b.to].at, p) < 255);
    if (!radio) {
      if (!lens) continue;
      let seen = false;
      // At high magnification the sector centre can be well outside the frame.
      if (deployed && distance([cam.x, cam.z], p) < footprint(cam) + 420) {
        for (let i = 0; i < g.seats; i++) {
          const a = locate(g, i, op.time + op.fraction);
          if (a && inSight(a.x, a.z, 1.56 - 0.34 * a.kneel)) {
            p = [a.x, a.z];
            seen = true;
            break;
          }
        }
      }
      if (!deployed)
        for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
          if (g.lostCars?.includes(i)) continue;
          const v = convoyPoint(g, op.fraction, i);
          if (inSight(v.x, v.z, 2.4)) {
            p = [v.x, v.z];
            seen = true;
            break;
          }
        }
      if (!seen) continue;
    }
    active.add(g.id);
    reports.set(g.id, {
      at: op.time,
      key: g.to,
      x: p[0],
      z: p[1],
      strength: g.strength,
      landed: !!deployed,
    });
  }
  for (const [id, r] of reports) if (op.time - r.at > 50) reports.delete(id);
}
export function intel(cam, key) {
  let count = 0,
    current = false,
    seen = false;
  for (const [id, r] of cam.reports ?? []) {
    if (!r.landed || r.key !== key) continue;
    seen = true;
    count += r.strength;
    current ||= cam.live.has(id);
  }
  return { count, current, seen };
}

// Do not turn a targeting cursor into a free detector on the staff map.
// Unconfirmed targets can still be found by the FPV's own terminal search.
export function confirmedLock(cam, op, mark) {
  const fix = lock(op, ...mark);
  if (!fix) return;
  if (cam.span < 650 && !cam.offline) return fix;
  if (fix.site) return fix.site.reported || scanned(op, [fix.site.x, fix.site.z]) ? fix : undefined;
  return cam.live?.has(fix.group) ? fix : undefined;
}

import { project } from "./camera.js";
import { locate } from "./positions.js";
import { eye, obstruction, smokeBetween } from "./sight.js";
import { groundFor } from "./navigation.js";
import { patrolRadius, patrolTime, flights } from "./support.js";
import { station } from "./observers.js";

// A view is an output, not a sensor. Only live lenses and deployed crews
// contribute sightings. The minimap and the overhead PiP never spot units.
export function sightNetwork(cam, op, columns, main, inset) {
  const field = groundFor(op.impacts);
  field.refresh();
  const clock = op.time + op.fraction;
  const patrol = op.scout;
  const scout = patrol && clock >= patrol.at && clock < patrol.at + patrolTime ? patrol : null;
  const optics = [main, inset].filter((c) => c?.persp && !c.meta?.lost && c.signal !== 0);
  const anchor = !main && !cam.inbound && !cam.offline && !cam.flight && cam.span < 650 &&
    (!cam.currentUnit || cam.currentUnit.status === "active") && station(cam, op);
  const lens = anchor && cam.view;
  const areas = [];
  if (scout) areas.push({ x: scout.x, z: scout.z, radius: patrolRadius });
  if (anchor) areas.push({ x: anchor[0], z: anchor[1], radius: patrolRadius });
  // Friendly manned helicopters and strike jets reveal fog of war as they sweep over the battlefield.
  const friendlyAir = [];
  for (const plane of flights(op, clock)) {
    if (plane.red || plane.scout || plane.fpv || plane.job?.loss) continue;
    const radius = plane.heli ? 295 : 365;
    friendlyAir.push({ x: plane.x, y: plane.y, z: plane.z, radius, r2: radius * radius });
    areas.push({ x: plane.x, z: plane.z, radius });
  }

  // Bin eyes, not platoon destinations. One query touches at most nine bins.
  const bins = new Map();
  const stride = 256;
  const weather = (1 - 0.39 * (op.combined?.snow ?? 0)) * (0.6 + 0.4 * (op.combined?.light ?? 1));
  const thermalLens = (c) => c.thermalPalette === 1 || c.thermalPalette === 2;
  const reach = (c) => thermalLens(c) ? 560 : 340 * weather;
  for (const c of optics) {
    const { eye, basis, fov } = c.view;
    areas.push({ x: eye[0], z: eye[2], radius: reach(c), dx: -basis[6], dz: -basis[8], halfAngle: Math.atan(1 / fov[0]) });
  }
  const forward = 0.28;
  function observer(origin, range, dir) {
    const [x, , z] = origin;
    const k = Math.floor(x / stride) + 64 * Math.floor(z / stride);
    if (!bins.has(k)) bins.set(k, []);
    const radius = range * weather;
    const watcher = { x, z, origin, radius, dx: Math.cos(dir), dz: -Math.sin(dir), halfAngle: Math.acos(forward) };
    bins.get(k).push(watcher);
    areas.push(watcher);
  }
  for (const { g, cars } of columns) {
    if (g.side !== "blue" || !g.strength || !g.to || g.wait) continue;
    for (const car of cars) {
      if (car.absent || car.damage?.disabled) continue;
      observer([car.x, field.height(car.x, car.z) + 2.5, car.z], 235, car.yaw + car.bearing);
    }
    if (!g.members || (g.back && !g.boarding)) continue;
    for (let i = 0; i < g.seats; i++) {
      const a = locate(g, i, clock);
      if (a?.ready && a.wounded < 0.65) observer(eye(a, field), 165, a.dir + a.scan);
    }
  }

  function clear(from, to, thermal = false) {
    return (thermal || !smokeBetween(from, to, field)) && !obstruction(from, to, field, 0.5);
  }
  function inFrame(view, p) {
    const [u, v] = project(view, p);
    return Math.abs(u) <= 1 && Math.abs(v) <= 1;
  }
  function through(c, p) {
    if (!c?.persp || c.meta?.lost || c.signal === 0) return false;
    const view = c.view;
    const flir = thermalLens(c);
    const limit = reach(c);
    if ((p[0] - view.eye[0]) ** 2 + (p[2] - view.eye[2]) ** 2 > limit ** 2 || !inFrame(view, p)) return false;
    return clear(view.eye, p, flir) && (flir ? "flir" : "optic");
  }
  function overhead(p) {
    const [x, y, z] = p;
    if (scout && (x - scout.x) ** 2 + (z - scout.z) ** 2 < patrolRadius ** 2 &&
        field.top(x, z) <= y && clear(p, [x, y + 100, z])) return "scout";
    for (let i = 0; i < friendlyAir.length; i++) {
      const a = friendlyAir[i];
      if ((x - a.x) ** 2 + (z - a.z) ** 2 < a.r2 && field.top(x, z) <= y && clear(p, [a.x, a.y, a.z])) return "air";
    }
    if (!lens || (x - anchor[0]) ** 2 + (z - anchor[1]) ** 2 > patrolRadius ** 2 || !inFrame(lens, p)) return false;
    const ray = Math.min(140, cam.range);
    const origin = p.map((a, k) => a + lens.basis[k + 6] * ray);
    return clear(origin, p, cam.thermal) && (cam.thermal ? "thermal" : "drone");
  }
  function ground(p) {
    const cx = Math.floor(p[0] / stride), cz = Math.floor(p[2] / stride);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const cell = bins.get(cx + dx + 64 * (cz + dz));
      if (!cell) continue;
      for (const b of cell) {
        const x = p[0] - b.x, z = p[2] - b.z, d2 = x * x + z * z;
        if (d2 > b.radius * b.radius) continue;
        // Nearby crews have peripheral awareness. Farther away, facing matters.
        if (d2 > 18 * 18 && x * b.dx + z * b.dz < forward * Math.sqrt(d2)) continue;
        if (clear(b.origin, p)) return "radio";
      }
    }
    return false;
  }
  function detect(p) {
    for (const c of optics) {
      const source = through(c, p);
      if (source) return source;
    }
    return overhead(p) || ground(p);
  }
  function point(x, z, rise = 1.5) {
    return [x, field.height(x, z) + rise, z];
  }
  function sees(p, rise) {
    if (!p) return false;
    return !!detect(p.y == null ? point(p.x, p.z, rise) : [p.x, p.y, p.z]);
  }
  // Towering artillery/bomb fireballs and 20 m smoke columns stay visible over trench parapets and smoke screens.
  function seesBlast(p) {
    if (!p) return false;
    if (sees(p, 2.4)) return true;
    const plume = point(p.x, p.z, 16);
    for (const c of optics) {
      const view = c.view;
      const dx = plume[0] - view.eye[0],
        dz = plume[2] - view.eye[2];
      if (dx * dx + dz * dz > 580 * 580 || !inFrame(view, plume)) continue;
      if (!obstruction(view.eye, plume, field, 0.9)) return true;
    }
    const cx = Math.floor(plume[0] / stride),
      cz = Math.floor(plume[2] / stride);
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const cell = bins.get(cx + dx + 64 * (cz + dz));
        if (!cell) continue;
        for (let i = 0; i < cell.length; i++) {
          const b = cell[i];
          const rx = plume[0] - b.x,
            rz = plume[2] - b.z;
          const lim = b.radius + 95;
          if (rx * rx + rz * rz <= lim * lim && !obstruction(b.origin, plume, field, 0.9)) return true;
        }
      }
    return false;
  }
  function designate(x, z) {
    const p = point(x, z, 0.65);
    return main ? !!through(main, p) : !!overhead(p);
  }
  return { areas, scout, linked: !!anchor, detect, through, point, sees, seesBlast, designate, field };
}

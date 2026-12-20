import { lock } from "./storm.js";
import { cellAt } from "./routes.js";
import { locate } from "./positions.js";
import { columns } from "./sector.js";
import { eye } from "./sight.js";
import { sightNetwork } from "./visibility.js";

export const reportLifetime = 50;

// Only immutable positions and observed headcounts survive a lost contact.
// Never save the opposing plan, destination or the remaining platoon strength.
export function observe(cam, op, main = null, inset = null, all = columns(op)) {
  const net = (cam.sight = sightNetwork(cam, op, all, main, inset));
  const reports = (cam.reports ??= new Map());
  const live = (cam.live ??= new Set());
  live.clear();
  cam.scanned = [];
  cam.flirSpots = [];
  const sites = (net.sites = new Set());
  const motors = (net.motors = new Set());
  const people = (net.people = new Set());
  const visible = [];
  const clock = op.time + op.fraction;
  const scan = (p, site) => cam.scanned.push({ x: p.x, z: p.z, site });
  for (const site of op.storm?.sites ?? []) {
    const source = net.detect(net.point(site.x, site.z, 2.5));
    if (!source) continue;
    sites.add(site);
    if (source === "scout" && site.destroyed == null) scan(site, true);
  }
  for (const column of all) {
    const { g, age } = column;
    if (g.side === "blue") {
      visible.push(column);
      continue;
    }
    if (!g.to || g.wait) continue;
    const members = new Set();
    let first, thermal;
    if (age >= 0) {
      for (let i = 0; i < g.seats; i++) {
        const a = locate(g, i, clock);
        if (!a) continue;
        const source = net.detect(eye(a, net.field));
        if (!source) continue;
        members.add(i);
        people.add(a.id);
        first ??= a;
        if (source === "flir") thermal ??= a;
      }
    }
    const cars = column.cars.filter((car) => {
      if (car.absent) return false;
      const source = net.detect(net.point(car.x, car.z, 2.4));
      if (!source) return false;
      motors.add(car.motor);
      if (source === "scout") scan(car, false);
      if (source === "flir") thermal ??= car;
      return true;
    });
    const fix = first ?? cars[0];
    if (!fix) continue;
    const key = cellAt([fix.x, fix.z]);
    visible.push({ ...column, cars, members, fix, key });
    live.add(g.id);
    reports.set(g.id, {
      at: op.time, key, x: fix.x, z: fix.z, strength: members.size, landed: !!first, flir: !!thermal,
    });
    if (thermal) cam.flirSpots.push({
      id: g.id, key: cellAt([thermal.x, thermal.z]), x: thermal.x, z: thermal.z, strength: members.size,
    });
  }
  for (const [id, r] of reports) {
    if (op.time < r.at || op.time - r.at > reportLifetime || (!live.has(id) && net.sees(r))) reports.delete(id);
  }
  return visible;
}

// A contact reported by radio belongs on the staff map. A lens still
// needs its own clear line to draw that contact in a first-person feed.
export function lensColumns(groups, cam, net) {
  if (!cam?.persp) return groups;
  const result = [];
  for (const col of groups) {
    if (!col.members) {
      result.push(col);
      continue;
    }
    const { g, age } = col;
    const cars = col.cars.filter((p) => net.through(cam, net.point(p.x, p.z, 2.4)));
    const members = new Set();
    for (const i of col.members) {
      const a = locate(g, i, g.arrived + age);
      if (a && net.through(cam, eye(a, net.field))) members.add(i);
    }
    if (members.size || cars.length) result.push({ ...col, cars, members });
  }
  return result;
}

export function intel(cam, key) {
  let count = 0, last = 0, current = false, seen = false;
  for (const [id, r] of cam.reports ?? []) {
    if (!r.landed || r.key !== key) continue;
    seen = true;
    if (cam.live?.has(id)) {
      count += r.strength;
      current = true;
    } else last += r.strength;
  }
  return { count: current ? count : last, current, seen };
}

export function knownTarget(cam, fix) {
  if (!fix || !cam.sight) return false;
  return fix.site ? cam.sight.sites.has(fix.site) : cam.sight.motors.has("red" + fix.group + "-" + fix.car);
}

export function confirmedLock(cam, op, mark) {
  if (!cam.sight || !op.storm) return;
  return lock(op, ...mark, (fix) => knownTarget(cam, fix));
}

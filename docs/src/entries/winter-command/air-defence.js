import { convoyPoint, sectors } from "./routes.js";
import { groundFor } from "./navigation.js";
import { lossPath } from "./flight-path.js";
import { flights } from "./support.js";
import { exitFlight } from "./storm.js";
import { fallTime } from "./ordnance.js";
import { locate } from "./positions.js";

const { hypot, round } = Math;
export const radarRange = 1490,
  missileRange = 1100,
  killRange = 785,
  jamRange = 495;
const distance = (a, b) => hypot(a.x - b.x, a.z - b.z);
const deployed = (g) => g.to && g.strength && g.members && !g.back;
export const liveRadar = (g) => g.role === "flak" && deployed(g) && !g.driveDamage[0]?.disabled && !g.lostCars.length;

// A mobile EW array can project a screen onto the next part of the map.
// Without one the local platoon can only protect its own sector.
export function transmitter(op, key) {
  const [x, z] = sectors[key].at;
  return (
    op.blue.find((g) => liveRadar(g) && distance(convoyPoint(g), { x, z }) <= radarRange) ??
    op.blue.find((g) => deployed(g) && g.members.length && g.to === key)
  );
}
export function jammed(op, point) {
  const j = op.combined?.jammer;
  return j?.until > op.time && distance(j, point) < jamRange;
}

function batteries(op, side) {
  const guns = [];
  for (const g of op[side]) {
    if (liveRadar(g)) guns.push({ source: g, p: convoyPoint(g), radar: true });
    if (g.role !== "support" || !deployed(g)) continue;
    // The short-range launcher travels with a living support team.
    const crew = g.members.findIndex(
      (m, i) => !m.injury && !m.halt && !g.dead.includes(i) && locate(g, i, op.time)?.ready,
    );
    if (crew >= 0) guns.push({ source: g, p: locate(g, crew, op.time), crew });
  }
  if (side === "red")
    for (const p of op.storm.sites) if (p.destroyed == null && !jammed(op, p)) guns.push({ source: p, p, radar: true });
  return guns;
}

function repel(op, j, hostile) {
  j.screened = true;
  if (j.direct) {
    const { job, ...pose } = flights(op, op.time, [j])[0];
    const next = flights(op, op.time + 0.1, [j])[0];
    const loss = (j.loss = lossPath(pose, next, op.time, groundFor(op.impacts).height));
    op.combined.airWrecks.push({
      x: loss.x,
      z: loss.z,
      yaw: loss.yaw,
      at: loss.end,
      kind: j.kind,
      side: hostile ? "red" : "blue",
    });
  }
  exitFlight(op, j);
  for (const k of ["air", "incoming", "fpv", "heli", "scout"]) if (op[k] === j) op[k] = null;
  op.storm.strikes = op.storm.strikes.filter((x) => x !== j);
  op.combined.stats.intercepts++;
  op.event(j.direct ? (hostile ? "shotDown" : "airLoss") : hostile ? "intercepted" : "denied", j.key);
}

function scramble(op, j) {
  if (j.disrupted || j.at - op.time < 4 || !jammed(op, j)) return;
  if (!["heli", "air", "rockets"].includes(j.kind)) return;
  // Spoil the aim before release, leaving the aircraft and its salvo in play.
  j.disrupted = true;
  const dir = j.at * 0.71;
  for (const [i, p] of j.points.entries()) {
    p.x += 38 * Math.cos(dir + 0.15 * i);
    p.z += 38 * Math.sin(dir + 0.15 * i);
  }
  op.event("disrupted", j.key);
}

// Radar tracks only aircraft. Do not copy the job (target, weapons, site)
// into intelligence or expose ground positions through the radar return.
export function defendAirspace(op) {
  const now = op.time,
    c = op.combined,
    j = c.jammer;
  if (j && j.until > now) {
    const source = op.blue[j.source];
    if (!source || (source.role === "flak" ? !liveRadar(source) : !deployed(source) || source.to !== j.key))
      j.until = now;
  }
  const blue = batteries(op, "blue"),
    red = batteries(op, "red");
  c.airTracks = [];
  const jobs = [op.incoming, ...op.storm.strikes, op.air, op.fpv, op.heli, op.scout];
  for (const job of jobs) {
    if (!job || job.screened) continue;
    const hostile = !!job.red || job === op.incoming;
    if (job.interceptAt === now) {
      repel(op, job, hostile);
      continue;
    }
    const radar = hostile ? blue : red;
    const plane = flights(op, now, [job])[0];
    const eta = job.at - now;
    if (hostile && job.kind === "rockets") scramble(op, job);
    if (!plane && job.kind !== "fpv") continue;
    const target = plane ?? job;
    const detected = radar.some((b) => b.radar && distance(target, b.p) <= radarRange);
    if (detected && plane && hostile)
      c.airTracks.push({ x: round(plane.x / 25) * 25, z: round(plane.z / 25) * 25, kind: job.kind, yaw: plane.yaw });
    // Do not cancel ordnance already on the way.
    if (eta <= (job.kind === "air" ? fallTime + 1 : 2) || eta > 10) continue;
    if (hostile) scramble(op, job);
    else if (jammed(op, target) || jammed(op, job)) continue;
    if (job.kind === "fpv") {
      // EW severs the link only inside a surviving enemy site's footprint.
      const site = red.find((b) => b.radar && distance(job, b.p) < 460);
      if (site && eta === 3) {
        c.intercepts.push({ at: now, x: site.p.x, z: site.p.z, side: "red", key: job.key, ew: true });
        repel(op, job, false);
      }
      continue;
    }
    const b = radar.find(({ source, p, radar }) => {
      if (source.aaReady > now) return false;
      if (radar) {
        const d = distance(target, p);
        if (!detected || d > (hostile ? missileRange : 650)) return false;
        // A fast jet crosses the outer missile ring in a few seconds. Hold fire
        // until it is close enough to bring down, unless it would release first.
        return !(hostile && job.kind === "air" && d >= killRange && eta - 1 > fallTime + 1);
      }
      return job.kind === "heli" && distance(target, p) <= 235;
    });
    if (!b) continue;
    const end = flights(op, now + 1, [job])[0];
    b.source.aaReady = now + (b.radar ? 32 : 46);
    if (b.crew != null) b.source.members[b.crew].aaLaunch = { at: now, x: end.x, z: end.z, y: end.y };
    job.interceptAt = now + 1;
    job.direct = job.kind !== "scout" && distance(target, b.p) < (b.radar ? killRange : 160);
    c.intercepts.push({
      at: now,
      x: b.p.x,
      z: b.p.z,
      h: b.radar ? 3 : 1.4,
      tx: end.x,
      tz: end.z,
      ty: end.y,
      side: hostile ? "blue" : "red",
      key: job.key,
    });
  }
}

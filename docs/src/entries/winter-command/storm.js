import { batteries, attachBattery } from "./launchers.js";
import { artillery } from "./contact-fire.js";
import { cellAt, convoyPoint, sectors, duration } from "./routes.js";
import { locate } from "./positions.js";
import { arrival, strikePattern, lastImpact, airborne } from "./ordnance.js";
import { onMap, dangerClose } from "./battery.js";

const { sin, cos, hypot, min, max } = Math;
const hostile = (g, other) => other.some((b) => b.to === g.to && b.members && b.strength && !b.back);
const deployed = (g) => g.to && g.strength && g.members && !g.back;
function cars(g) {
  const list = [];
  for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
    if (g.lostCars.includes(i)) continue;
    list.push({ ...convoyPoint(g, 0, i), group: g.id, car: i });
  }
  return list;
}
// The quadcopter acquires a vehicle in the marked search circle. Once
// airborne it cannot jump to another vehicle or another deployment.
export function lock(op, x, z, allowed = null) {
  let best,
    range = 52;
  for (const site of op.storm.sites) {
    const d = hypot(site.x - x, site.z - z);
    if (site.destroyed == null && d < range && (!allowed || allowed({ site }))) {
      best = { site };
      range = d;
    }
  }
  for (const g of op.red) {
    if (!g.to || !g.strength || g.wait) continue;
    for (const p of cars(g)) {
      const d = hypot(x - p.x, z - p.z);
      if (d < range && (!allowed || allowed(p))) {
        range = d;
        best = { group: g.id, car: p.car, to: g.to, route: g.route };
      }
    }
  }
  return best;
}
export function track(op, job) {
  const target = job.lock;
  if (!target) return;
  if (target.site) {
    if (target.site.destroyed == null) {
      const { x, z, key } = target.site;
      Object.assign(job, { x, z, key });
      job.points[0] = { x, z };
    } else job.lock = null;
    return;
  }
  const g = op.red[target.group];
  if (!g?.strength || g.to !== target.to || g.route !== target.route || g.lostCars.includes(target.car)) {
    job.lock = null;
    return;
  }
  const { x, z } = convoyPoint(g, 0, target.car);
  Object.assign(job, { x, z, key: cellAt([x, z]) });
  job.points[0] = { x, z };
}
export function exitFlight(op, job, exit = op.time) {
  if (job.kind === "heli" || job.kind === "air" || job.kind === "scout" || job.kind === "rockets") {
    if (op.storm) op.storm.exits.push({ ...job, exit });
    else (op.flyouts ??= []).push({ ...job, exit });
  }
}
export function resolveMission(op, job) {
  if (job.kind === "fpv") track(op, job);
  if (job.kind === "rockets" && op.time >= job.at - 1) {
    for (const [i, point] of job.points.entries()) {
      const at = arrival(job, i);
      if (at > op.time && at < op.time + 1) op.pending.push({ at, salvo: job, point });
    }
  }
  if (op.time < job.at) return false;
  const power = { rockets: 0.82, heli: 0.74, fpv: 0.58, mortar: 0.38 }[job.kind] ?? 1;
  for (const [i, p] of job.points.entries()) {
    if (op.time !== arrival(job, i)) continue;
    const source = job.red ? "enemy" : job.kind;
    const event = artillery(op, job.key, p, power, source);
    if (op.storm) {
      event.weapon = job.kind;
      event.red = !!job.red;
    }
  }
  if (op.time < lastImpact(job)) return false;
  exitFlight(op, job, job.exit ?? op.time);
  return true;
}
function sideOf(op, red) {
  return red ? [op.red, op.blue] : [op.blue, op.red];
}

// Mortar crews stay with their section. Only a settled, unsuppressed pair
// can start a mission. Once fired, the rounds fall on the reported position.
function mortar(op) {
  const s = op.storm;
  const turn = s.turn++,
    red = turn % 2 === 0;
  const [ours, theirs] = sideOf(op, red);
  const contacts = ours.filter((g) => deployed(g) && hostile(g, theirs));
  if (!contacts.length) return;
  for (let j = 0; j < contacts.length; j++) {
    const g = contacts[(j + turn) % contacts.length];
    if (!turn && g.to !== "F2") continue;
    if (op.time < (g.mortarReady ?? 0)) continue;
    const man = (i) => locate(g, i, op.time);
    let crew;
    for (let i = g.seats - 2; i >= 0; i -= 2) {
      const a = man(i),
        b = man(i + 1);
      if (a?.settled && b?.settled && !g.members[i].halt && !g.members[i + 1].halt && hypot(a.x - b.x, a.z - b.z) < 9) {
        crew = { i, x: a.x, z: a.z };
        break;
      }
    }
    if (!crew) continue;
    const targets = theirs
      .filter((t) => deployed(t) && t.to === g.to)
      .flatMap((t) => t.members.map((_, i) => locate(t, i, op.time)))
      .filter((a) => a?.ready);
    const choice = targets[(turn * 7 + 3) % targets.length];
    if (!choice) continue;
    const x = choice.x + (turn ? sin(turn * 12) * 14 : 7),
      z = choice.z + (turn ? cos(turn * 47) * 17 : 29);
    const points = Array.from({ length: 3 }, (_, i) => ({ x: x + sin(4.1 * i + turn) * 10, z: z + i * 6 - 7 }));
    if (
      hypot(crew.x - x, crew.z - z) < 48 ||
      points.some((p) => !onMap([p.x, p.z])) ||
      dangerClose(op, points, 5, ours)
    )
      continue;
    const job = { kind: "mortar", red, key: g.to, x, z, points, at: op.time + 5, crew };
    s.strikes.push(job);
    op.event("mortar", g.to);
    g.mortarReady = op.time + 47;
    for (const m of [g.members[crew.i], g.members[crew.i + 1]]) m.next = op.time + 3;
    return;
  }
}

// Strike parked armour and road columns as well as active infantry fights.
// Prioritise a fresh contact, rotate sectors, keep the same mark once announced.
export function raid(op, red, kind, delay, opening = false) {
  const [ours, theirs] = sideOf(op, red);
  const choices = [];
  for (const g of theirs) {
    if (!deployed(g) || (opening && g.to !== (op.stage === 2 ? "G5" : "F2"))) continue;
    // Keep background friendly air/rocket raids on the flanking fronts during Stage 2 until the player assaults G5.
    if (!opening && !red && op.stage === 2 && g.to === "G5" && op.orders.G5.stance !== "push") continue;
    const active = hostile(g, ours);
    const vehicles = cars(g);
    if (!vehicles.length) continue;
    const cycle = op.storm.raid + op.strikeNumber;
    const p = vehicles[opening ? 0 : cycle % vehicles.length];
    // A warning gives the player time to move. Long-range attacks
    // on rear positions are less precise than a spotted contact.
    const error = opening ? 0 : active ? 4 : 12;
    const x = p.x + error * sin(cycle * 73 + g.id),
      z = p.z + error * cos(cycle * 37 - g.id);
    const points = strikePattern(kind, [x, z], red);
    if (points.some((p) => !onMap([p.x, p.z])) || dangerClose(op, points, delay, ours, kind)) continue;
    const key = g.to;
    const prior = red ? op.lastStrike : op.storm.lastAid;
    const plan = red && op.combined?.operation;
    const support = plan && plan.stage !== "probe" && plan.primary === key ? 4 : 0;
    const supply = red && g.role === "truck" && active ? 3 : 0;
    const score =
      support +
      supply +
      (active ? 4 : 0) +
      (key === prior ? -7 : 0) +
      sin(g.id * 7 + op.time * 0.61) +
      (g.role === "support" ? -1 : 0);
    choices.push({ score, job: { kind, x, z, key, red, at: op.time + delay, points } });
  }
  const pick = choices.sort((a, b) => b.score - a.score)[0];
  if (!pick || lastImpact(pick.job) > duration) return false;
  const job = pick.job;
  if (red) {
    if (kind === "rockets" && !attachBattery(op, job)) return false;
    op.lastStrike = job.key;
    op.incoming = job;
    op.event("incoming", job.key);
  } else {
    op.storm.lastAid = job.key;
    op.storm.strikes.push(job);
    op.event("escort", job.key);
  }
  return true;
}

export function stormTick(op) {
  const s = op.storm,
    now = op.time;
  if (now === 310) s.sites = batteries(op);
  op.blasts = op.blasts.filter((b) => now - b.time < 9);
  s.exits = s.exits.filter((job) => airborne(job, now));
  if (now === 345) raid(op, false, "heli", 15, true);
  if (op.stage > 0 && now === 349) raid(op, false, "rockets", 12, false);
  if (op.stage > 0 && now === 353) raid(op, false, "heli", 13, false);
  if (now >= s.nextMortar && now + 7 <= duration) {
    mortar(op);
    if (op.stage > 0) mortar(op);
    s.nextMortar = now + (op.stage > 0 ? 5 + ((s.turn * 5) % 4) : 14 + ((s.turn * 11) % 8));
  }
  if (now >= s.nextRaid && now < duration - 20) {
    const kind = ["heli", "rockets", "heli"][s.raid++ % 3];
    raid(op, false, kind, 12);
    s.nextRaid = now + (op.stage > 0 ? 16 + ((s.raid * 7) % 9) : 68 + ((s.raid * 17) % 19));
  }
  // An idle garrison can reinforce a neighbouring lost section, but it
  // must board and drive there, and gives up the post it leaves behind.
  if (now >= 552 && now <= 704 && now % 71 === 0 && now >= (op.nextRelief ?? 0)) {
    const weak = op.blue.filter(
      (g) => deployed(g) && op.orders[g.to].owner === "blue" && !hostile(g, op.red) && sectors[g.to].front,
    );
    for (const g of weak.sort((a, b) => op.status(a.to).front - op.status(b.to).front)) {
      op.relieve(g.to);
      if (op.nextRelief > now) break;
    }
  }
  s.strikes = s.strikes.filter((job) => !resolveMission(op, job));
  // Hot wrecks vent in sequence. Debris hits nearby infantry once, and
  // only destruction of another real vehicle can start another chain.
  while (s.processed < op.wrecks.length) {
    const w = op.wrecks[s.processed++];
    s.secondary.push({ x: w.x, z: w.z, at: now + 2 + (s.processed % 4), key: cellAt([w.x, w.z]) });
  }
  s.secondary = s.secondary.filter((p) => {
    if (now < p.at) return true;
    artillery(op, p.key, { x: p.x, z: p.z }, 0.52, "secondary");
    op.event("secondary", p.key);
    return false;
  });
}

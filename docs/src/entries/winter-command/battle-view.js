import { redSoldier } from "./actor-id.js";
import { crossing } from "./crossroads.js";
import { flights, sorties } from "./support.js";
import { intel, knownTarget } from "./intelligence.js";
import { cellAt } from "./routes.js";
import { groundFor } from "./navigation.js";

// The renderer builds an append-only terrain mesh. Learn damage in the
// order it is discovered, independently of the simulation's collision map.
function survey(op, cam) {
  if (cam.survey?.source !== op.impacts) {
    const known = new Set((cam.savedSurvey ?? []).filter((i) => Number.isInteger(i) && op.impacts[i]));
    cam.savedSurvey = null;
    cam.survey = { source: op.impacts, known, events: Array.from(known, (i) => op.impacts[i]) };
    if (op.combined) groundFor(cam.survey.events).configure(op.combined);
  }
  return cam.survey;
}

// The simulation, physics queries and replay keep their original history.
// This read-only view is shared by the HUD, both render passes and audio.
export function battleView(op, cam) {
  const net = cam.sight;
  const view = Object.create(op);
  const terrain = survey(op, cam);
  view.terrainImpacts = terrain.events;
  const now = op.time + op.fraction;
  const friendly = (p) => p.side === "blue";
  const seen = (p) => net.sees(p, 2.4);
  const knownWreck = new Set();
  view.wrecks = op.wrecks.filter((w) => {
    if (!friendly(w) && !seen(w)) return false;
    if (!friendly(w)) knownWreck.add(w.serial);
    return true;
  });
  view.falls = op.falls.filter((p) => friendly(p) || net.sees(p.actor, 0.43));
  view.grenades = op.grenades.filter((b) => friendly(b) || net.detect(b.from));
  view.fire = op.fire.filter((e) => {
    if (e.vehicle ? friendly(e) : !redSoldier(e.id)) return true;
    return e.vehicle ? net.detect(e.from) : net.people.has(e.id);
  });
  const friendlyStrike = (e) => !e.red && ["shell", "rockets", "air", "heli", "fpv", "mortar"].includes(e.source);
  const visibleImpact = (e) =>
    e.points.some((p) => seen(p) || (now - e.time < 26 && net.seesBlast?.(p)));
  view.blasts = op.blasts?.filter((e) => visibleImpact(e) || (friendlyStrike(e) && now - e.time < 26));
  view.impacts = [];
  view.reports = [];
  for (let i = 0; i < op.impacts.length; i++) {
    const e = op.impacts[i];
    const old = now - e.time > 115;
    if ((old && terrain.known.has(i)) || now < e.time) continue;
    // Our battery knows the fall of its own rounds, never the damage behind fog.
    const visible = visibleImpact(e);
    const activeOwnStrike = friendlyStrike(e) && now - e.time < 26;
    const recent = now - e.time <= 1.6;
    const mark = recent && (visible || e.source === "shell")
      ? { time: e.time, points: e.points, weapon: e.weapon, power: e.power }
      : null;
    if (mark) view.reports.push(mark);
    if (!visible && !activeOwnStrike) continue;
    if (visible && !terrain.known.has(i)) {
      terrain.known.add(i);
      terrain.events.push(e);
    }
    if (old) continue;
    const armour = visible
      ? e.armour?.filter((p) => friendly(p) || knownTarget(cam, p) || knownWreck.has(4 * p.group + p.car))
      : [];
    if (mark && armour?.length) mark.metal = true;
    if (!visible) {
      // Our own strike lands in fog: show the blast, never the damage it did.
      const { hits, ...blind } = e;
      view.impacts.push({ ...blind, armour: [] });
      continue;
    }
    view.impacts.push({ ...e, armour });
  }
  groundFor(terrain.events).refresh();
  // An incoming warning over friendly ground is not a fix on its launcher.
  const sighted = new Set();
  for (const job of sorties(op)) {
    if (!job.red || !["air", "heli"].includes(job.kind)) continue;
    const plane = flights(op, now, [job])[0];
    if (plane && seen(plane)) sighted.add(job);
  }
  const knownJob = (job) => {
    if (!job.red) return true;
    if (job.kind === "air" || job.kind === "heli") return sighted.has(job);
    if (job.crew) return net.sees(job.crew);
    return seen(job) || net.sites.has(job.site);
  };
  view.incoming = op.incoming && knownJob(op.incoming) ? op.incoming : null;
  if (view.incoming?.site && !net.sites.has(view.incoming.site)) view.incoming = { ...view.incoming, site: null };
  if (op.flyouts) view.flyouts = op.flyouts.filter(knownJob);
  if (op.storm) {
    view.storm = {
      ...op.storm,
      sites: op.storm.sites.filter((s) => net.sites.has(s)),
      strikes: op.storm.strikes.filter(knownJob),
      exits: op.storm.exits.filter(knownJob),
    };
  }
  if (op.fpv?.lock && !knownTarget(cam, op.fpv.lock)) {
    const [x, z] = op.fpv.mark ?? [op.fpv.origin[0] - 154, op.fpv.origin[1] - 66];
    view.fpv = { ...op.fpv, lock: null, x, z, key: cellAt([x, z]), points: [{ x, z }] };
  }
  if (op.combined) {
    const bridgeSeen = net.sees(crossing);
    if (bridgeSeen) terrain.bridgeUntil = op.combined.bridgeUntil;
    view.combined = {
      ...op.combined,
      bridgeUntil: terrain.bridgeUntil ?? 0,
      burns: op.combined.burns.filter(seen),
      airWrecks: op.combined.airWrecks.filter((e) => now >= e.at && (friendly(e) || seen(e))),
      intercepts: op.combined.intercepts.filter((e) => friendly(e) || seen(e)),
      log: op.combined.log.filter((e) => e.type !== "bridge" || bridgeSeen),
    };
  }
  view.events = op.events.filter((e) => e.type !== "launcher" ||
    view.storm?.sites.some((s) => s.key === e.key && s.destroyed != null));
  view.sight = net;
  return view;
}

// Debug and UI consumers may inspect own orders, never a hidden convoy's ETA.
export function sectorReport(op, cam, key) {
  const s = op.status(key);
  const r = intel(cam, key);
  const own = s.owner === "blue" || s.present > 0;
  return {
    ...s,
    owner: s.owner === "blue" || r.current ? s.owner : null,
    control: own || r.current ? s.control : null,
    activity: own && s.activity
      ? { ...s.activity, counter: r.current && s.activity.counter, suppressed: r.current ? Math.min(s.activity.suppressed, r.count) : 0 }
      : null,
    enemy: r.current ? r.count : null,
    incoming: null, enemyEta: null, enemyNext: null,
  };
}

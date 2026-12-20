import { cohesion } from "./cohesion.js";
import { prepareArrival, nearParking } from "./arrival-planner.js";
import { crossingHold } from "./crossroads.js";
import { theatre, fieldTick, fieldOrder, fieldOrders, campaignTarget, recordTick, vehicleOnly } from "./theatre.js";
import { manoeuvre, settleArmour } from "./manoeuvre.js";
import { armourFire, roadContact } from "./armour.js";
import { dispatch, pendingOrder, resumePost, cancelOrder } from "./orders.js";
import { groundFor } from "./navigation.js";
import { movement } from "./movement.js";
import { traffic, releaseRoad, parkHere, approach, advancePath } from "./traffic.js";
import { dismount, recall, advanceTeam, boardingPlan, pathTime } from "./positions.js";
import { support, abort, requestSupport } from "./support.js";
import { contact, resolveFire, artillery } from "./contact-fire.js";
import {
  duration,
  keys,
  speed,
  travelSpeed,
  routes,
  eta,
  convoyPoint,
  routeOf,
  leadGap,
  perimeter,
  neighbor,
  front,
  goal,
  sectors,
  distance,
  cellAt,
  Road,
  hq,
} from "./routes.js";
export { duration, keys, speed, routes, eta, hq, west, location, sectors, distance, goal } from "./routes.js";
import { fireDelay, requestFire, canLoad, stock } from "./battery.js";
import { stageConfig } from "./campaign.js";
export { fireDelay };
export const unitSize = { line: 24, support: 8 };
export const limits = { until: [480, 660, 780, duration], threshold: [0.25, 0.5, 0.75, 1] };
const count = (groups) => groups.reduce((n, g) => n + g.strength, 0);
function group(id, side, role) {
  return {
    id,
    side,
    role,
    strength: unitSize[role] ?? 1,
    to: null,
    position: 0,
    back: false,
    seats: unitSize[role] ?? 1,
    dead: [],
  };
}
const reserve = (g) => !g.to && g.strength > 0;
const line = (g) => g.role === "line";
export const destination = (g) => g.transfer?.key ?? g.to;
const active = (g, key) => destination(g) === key && g.strength > 0 && (!g.back || !!g.transfer);
const arrival = (g) =>
  g.transfer ? g.boarding + Math.ceil((g.transfer.route.length - g.transfer.start) / travelSpeed(g)) : eta(g);
export const clock = (t) =>
  String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(Math.floor(t % 60)).padStart(2, "0");

export class Operation {
  constructor({ storm = false, combined = false, stage = 0 } = {}) {
    if (stage > 0) combined = true;
    if (combined) storm = true;
    this.stage = stage;
    this.stageHold = 0;
    this.combined = combined ? theatre() : null;
    this.time = 0;
    this.sequence = 0;
    this.fraction = 0;
    this.phase = "planning";
    this.selected = stageConfig(stage)?.focus ?? "G5";
    this.rate = 5;
    this.ammo = stage > 0 ? stock + 24 : stock;
    this.cooldown = { air: 0, scout: 0 };
    this.air = this.scout = this.incoming = null;
    this.nextStrike = stage > 0 ? 350 : 370;
    this.storm = storm
      ? {
          nextMortar: stage > 0 ? 346 : 351,
          nextRaid: stage > 0 ? 364 : 415,
          turn: 0,
          raid: 0,
          sites: [],
          exits: [],
          strikes: [],
          rewards: new Set(),
          secondary: [],
          processed: 0,
        }
      : null;
    if (storm) {
      Object.assign(this.cooldown, { rockets: 0, heli: 0, fpv: 0 });
      this.rockets = this.heli = this.fpv = null;
      this.blasts = [];
    }
    this.strikeNumber = 0;
    this.gunsReady = 0;
    this.shell = null;
    this.events = [];
    this.impacts = [];
    this.fire = [];
    this.grenades = [];
    this.pending = [];
    this.wrecks = [];
    this.nextWave = stage > 0 ? 52 : 92;
    this.split = false;
    this.falls = [];
    this.trails = [];
    this.scuffs = [];
    this.orders = Object.fromEntries(
      keys.map((k) => [k, { until: duration, threshold: 0.5, stance: "hold", control: 0, owner: null }]),
    );
    const blueLine = stage > 0 ? 18 : 8;
    const blueSup = stage > 0 ? 3 : 2;
    this.blue = Array.from({ length: blueLine + blueSup }, (_, i) => group(i, "blue", i < blueLine ? "line" : "support"));
    if (combined) groundFor(this.impacts).configure(this.combined);
    if (combined) {
      const roles = stage > 0 ? ["tank", "tank", "tank", "truck", "truck", "flak", "flak"] : ["tank", "truck"];
      if (stage === 3) roles.push("tank");
      for (const role of roles) this.blue.push(group(this.blue.length, "blue", role));
    }
    this.red = [];
    // Advance distant flank and 2nd-echelon columns along their opening roads so all 7 battlefronts
    // and both reserve echelons are already deployed and fighting at 05:45 (t = 345).
    const stageFlanks = (skip) => {
      for (const g of this.forces) {
        if (!g.to || skip(g)) continue;
        const len = routes[g.to][g.side].length;
        if (len > 2500) g.position = Math.max(g.position, Math.min(1150, len - 2300));
        g.wait = Math.min(g.wait, 22);
      }
    };
    if (stage === 1) {
      // Stage 1 (Breakthrough F2): full-width 7-sector brigade front (rows 2..8: F2, F3, F4, G5, F6, F7, E8)
      // plus 2nd-echelon reserves on off-highway spurs (H3/H6/H8 vs D3/D6/D8) and fresh blue HQ reserves.
      for (const k of ["F2", "F2", "F3", "F4", "G5", "F6", "F7", "E8", "H3", "H6", "H8"]) this.assign(k, "line");
      for (const k of ["F2", "G5"]) this.assign(k, "support");
      for (const k of ["F2", "G5"]) this.assign(k, "tank");
      for (const k of ["F2", "F2", "F3", "F4", "G5", "F6", "F7", "E8", "D3", "D6", "D8"]) this.enemy(k);
      for (const k of ["G5", "E8"]) this.enemy(k, "support");
      for (const k of ["F2", "G5"]) this.enemy(k, "tank");
      stageFlanks((g) => g.to === "F2");
      // A fresh platoon follows the assault instead of stacking on the first ramp.
      this.assign("F2", "line", 44);
    } else if (stage === 2) {
      // Stage 2 (Crossroads G5): full-width 7-sector winter war with heavy armoured push on Village G5 & reserves.
      // Send the tank ahead of the loaded carriers.
      this.assign("G5", "tank");
      for (const k of ["F2", "F2", "G5", "G5", "F3", "F4", "F6", "F7", "E8", "H3", "H6", "H8"]) this.assign(k, "line");
      for (const k of ["F2", "G5"]) this.assign(k, "support");
      this.assign("F2", "tank");
      for (const k of ["G5", "G5", "F2", "F3", "F4", "F6", "F7", "E8", "D3", "D6", "D8"]) this.enemy(k);
      for (const k of ["G5", "E8"]) this.enemy(k, "support");
      for (const k of ["G5", "F2", "E8"]) this.enemy(k, "tank");
      stageFlanks((g) => g.to === "F2" || g.to === "G5");
      // During pre-roll F2's garrison arrives first. Red digs in at G5
      // before the assault column reaches the village from the east.
      for (const g of this.blue) {
        if (g.to === "F2") g.position = 1200;
        if (g.to === "G5") g.wait = 98;
      }
      this.assign("G5", "line", 128);
    } else if (stage === 3) {
      // Stage 3 (Full Front D-I): maximum brigade-scale combined-arms war across the entire 6x4 km front!
      for (const k of ["F2", "F2", "F3", "F4", "G5", "G5", "F6", "F7", "E8", "H3", "H6", "H8"]) this.assign(k, "line");
      for (const k of ["F2", "G5", "E8"]) this.assign(k, "support");
      for (const k of ["F2", "G5", "E8"]) this.assign(k, "tank");
      for (const k of ["F2", "F2", "F3", "F4", "G5", "G5", "F6", "F7", "E8", "D3", "D6", "D8"]) this.enemy(k);
      for (const k of ["F2", "G5"]) this.enemy(k, "support");
      for (const k of ["F2", "G5", "E8"]) this.enemy(k, "tank");
      stageFlanks((g) => g.to === "F2" || g.to === "G5");
    } else {
      for (const k of ["F2", "H3", "G5", "G5", "G8"]) this.assign(k, "line");
      for (const k of ["E7", "G5", "F2", "F6", "G5"]) this.enemy(k);
    }
    if (stage > 0) this.assign(stage === 1 ? "G2" : "H5", "flak");
  }
  get finished() {
    return this.phase === "won" || this.phase === "lost";
  }
  get running() {
    return this.phase === "running";
  }
  get forces() {
    return [...this.blue, ...this.red];
  }
  get owned() {
    return front.filter((k) => this.orders[k].owner === "blue").length;
  }
  get advanced() {
    return front.filter((k) => sectors[k].col <= 6 && this.orders[k].owner === "blue").length;
  }
  get available() {
    return this.blue.filter(reserve);
  }
  get readyAt() {
    return Math.max(0, this.gunsReady - this.time);
  }
  get canFire() {
    return canLoad(this, 1);
  }
  get returning() {
    const units = this.blue.filter((g) => g.back && !g.transfer);
    return { count: count(units), eta: units.length ? Math.min(...units.map(eta)) : null };
  }
  event(type, key, n = 0) {
    const prev = this.events.at(-1);
    if (prev && prev.time === this.time && prev.key === key && prev.type === type) {
      prev.n += n;
      return;
    }
    this.events.push({ time: this.time, type, key, n });
    if (this.events.length > 24) this.events.shift();
  }
  delay(side, key) {
    const road = routes[key][side],
      peers = this[side].filter((g) => g.to && g.strength && !g.back && g.position === 0);
    const same = peers.find((g) => g.to === key);
    if (same) return same.wait;
    const queued = peers.filter((g) => distance(routeOf(g).points[1], road.points[1]) < 10);
    return queued.length ? Math.max(...queued.map((g) => g.wait)) + 11 : 0;
  }
  canArrive(key) {
    return this.time + this.delay("blue", key) + Math.ceil(routes[key].blue.length / speed) < this.orders[key].until;
  }
  deploy(g, key) {
    if (!g.to && g.side === "blue" && this.time > 0) {
      g.departing = Array.from({ length: Math.ceil(g.strength / 8) }, (_, i) => convoyPoint(g, 0, i));
    }
    const used = new Set(this[g.side].filter((u) => u.to === key && u.strength).map((u) => u.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    g.wait = this.delay(g.side, key);
    g.drive = null;
    g.mounts = [];
    g.parkingWait = 0;
    g.bounds = null;
    g.bounding = false;
    g.lostCars = [];
    g.driveDamage = {};
    g.maxSpeed = null;
    g.slot = slot;
    if (this.combined) {
      g.morale = 1;
      g.lastCount = g.strength;
      g.rallyUntil = 0;
      g.delivered = false;
      g.evacuate = false;
    }
    g.route = null;
    g.leaving = null;
    if (!g.to) g.spent = [];
    g.start = 0;
    g.transfer = null;
    g.back = false;
    g.to = key;
    g.seats = g.strength;
    g.dead = [];
    g.members = null;
    g.arrived = null;
    g.boarding = 0;
    if (g.departing) g.drive = { at: 0, to: key, frames: g.departing.map((p) => [p]) };
  }
  assign(key, role, earliestDeparture = 0) {
    if (!this.canArrive(key)) return false;
    const unit = this.available.filter((g) => g.role === role).sort((a, b) => b.strength - a.strength)[0];
    if (!unit) return false;
    this.deploy(unit, key);
    unit.wait = Math.max(unit.wait, earliestDeparture - this.time);
    if (this.running) dispatch(this, [unit], null, key);
    unit.committed = unit.strength;
    unit.arrived = null;
    return true;
  }
  enemy(key, role = "line") {
    const g = group(this.red.length, "red", role);
    this.deploy(g, key);
    g.committed = g.strength;
    this.red.push(g);
  }
  // Waypoint plans are also used internally for maneuvers and interception.
  march(key, { from, via = [] } = {}) {
    const fromBase = from === cellAt(hq);
    if (
      !keys.includes(from) ||
      key === from ||
      !Array.isArray(via) ||
      via.length > 32 ||
      via.some((p) => !Array.isArray(p) || p.length !== 2 || !cellAt(p))
    )
      return false;
    const g = fromBase
      ? this.available.find(line)
      : this.blue.filter((g) => active(g, from) && !g.back && line(g)).sort((a, b) => a.position - b.position)[0];
    if (!g) return false;
    const departure =
      g.members &&
      via.length &&
      via[0][0] < convoyPoint(g).x - 120 &&
      this.red.some((e) => e.to === g.to && e.members && e.strength);
    const p = convoyPoint(g);
    // Leave on the friendly side of the road before turning across the settlement.
    const plan = this.plan(g, key, departure ? [[p.x + 58, p.z + Math.sign(via[0][1] - p.z || 1) * 193], ...via] : via);
    if (!plan) return false;
    dispatch(this, [g], fromBase ? null : from, key);
    this.move(g, plan);
    return true;
  }
  plan(g, key, via, fraction = this.fraction) {
    const points = !g.to ? [hq] : routeOf(g).prefix(Math.max(0, g.position - leadGap(g, g.position)));
    const start = new Road(points).length;
    const route = new Road([...points, ...via.map((p) => p.slice()), sectors[key].at]);
    const returnTrip = g.members && !g.transfer ? boardingPlan(g, this.time, fraction, this.impacts) : undefined;
    const boarding = g.transfer ? g.boarding : (returnTrip?.boarding ?? 0);
    if (
      this.time + boarding + Math.ceil((route.length - start) / travelSpeed(g)) >=
      (g.side === "blue" ? this.orders[key].until : duration)
    )
      return false;
    return { key, start, route, returnTrip };
  }
  move(g, plan) {
    if (g.transfer) {
      if (plan.key === g.to) {
        // A counter-order while the section is boarding sends it back to its post.
        resumePost(this, g);
        g.dispatch = null;
      } else g.transfer = plan;
    } else if (g.members) {
      recall(g, this.time, this.fraction, this.impacts, plan.returnTrip);
      g.back = true;
      g.transfer = plan;
    } else this.depart(g, plan, this.fraction);
    this.event("march", plan.key, g.strength);
  }
  // The default order moves all platoons, including attached machine guns.
  // Choose the approach automatically and validate all travel times first.
  direct(from, heading) {
    const key = neighbor(from, heading);
    let groups = this.blue.filter((g) => active(g, from));
    if (this.split && groups.filter(line).length > 1)
      groups = [groups.filter(line).sort((a, b) => b.strength - a.strength)[0]];
    if (!key || !groups.length) return false;
    this.blocked = null;
    const flank = heading === "leftFlank" || heading === "rightFlank";
    const plans = groups.map((g, i) => {
      const via = flank
        ? approach(this, g, key, heading, i)
        : heading === "advance"
          ? advancePath(this, g, key, i)
          : [];
      if (!via) {
        this.blocked = { key: from, target: key, time: this.time };
        return false;
      }
      return this.plan(g, key, via);
    });
    if (plans.some((p) => !p)) return false;
    dispatch(this, groups, from, key);
    groups.forEach((g, i) => this.move(g, plans[i]));
    this.orders[key].stance = heading === "fallback" ? "hold" : "push";
    this.orders[from].stance = "hold";
    this.split = false;
    this.selected = key;
    return true;
  }
  depart(g, { key, start, route }, fraction = g.members ? 0 : 1) {
    releaseRoad(g, fraction);
    // Keep serviceable hulls in their original order when the column diverts.
    const damaged = {},
      mounts = [],
      maxSpeed = g.maxSpeed;
    if (g.departing) g.departing = g.departing.filter((_, i) => !g.lostCars?.includes(i));
    let next = 0;
    for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
      if (g.lostCars?.includes(i)) continue;
      if (g.driveDamage?.[i]) damaged[next] = g.driveDamage[i];
      if (g.mounts?.[i]) mounts[next] = g.mounts[i];
      next++;
    }
    const leaving = g.members ? g.to : null;
    this.deploy(g, key);
    g.leaving = leaving;
    g.driveDamage = damaged;
    g.mounts = mounts;
    g.maxSpeed = maxSpeed;
    g.wait = 0;
    g.position = start;
    if (g.drive) g.drive.at = start;
    g.start = start;
    g.route = route;
    g.committed = g.strength;
  }
  // A retreating platoon radios its last contact. A neighbouring garrison
  // can abandon its own sector and approach from a flank, at normal speed.
  relieve(key) {
    const [x, z] = sectors[key].at;
    const reserves = this.red.filter(
      (g) =>
        g.to &&
        g.to !== key &&
        g.members &&
        !g.back &&
        g.strength >= 18 &&
        this.time - g.arrived > 55 &&
        this.orders[g.to].owner === "red" &&
        !this.blue.some((b) => b.strength && b.members && b.to === g.to),
    );
    const range = (g) => distance(sectors[g.to].at, [x, z]);
    for (const g of reserves.sort((a, b) => range(a) - range(b))) {
      if (range(g) > 1850) break;
      const sign = Math.sign(sectors[g.to].at[1] - z) || 1;
      const plan = this.plan(
        g,
        key,
        [
          [x - 195, z + 155 * sign],
          [x - 90, z + 133 * sign],
        ],
        0,
      );
      if (!plan) continue;
      recall(g, this.time, 0, this.impacts, plan.returnTrip);
      g.back = true;
      g.transfer = plan;
      this.nextRelief = this.time + 140;
      this.event("relief", key, g.strength);
      return;
    }
  }
  // A column entering a hostile perimeter deploys for local combat.
  // Check entry only, so a platoon can also break out of a contested cell.
  intercept(g, road, posts) {
    const nose = (d) => Math.max(0, d - leadGap(g, d));
    const previous = nose(g.position);
    const next = nose(Math.min(road.length, g.position + travelSpeed(g)));
    const a = road.at(previous),
      b = road.at(next);
    for (const key of posts) {
      if (key === g.to || this.orders[key].owner === g.side) continue;
      const center = sectors[key].at;
      if (distance(b, center) > perimeter || distance(a, center) <= perimeter) continue;
      const target = g.to;
      this.depart(g, { key, start: previous, route: new Road([...road.prefix(previous), center]) });
      this.event(g.side === "blue" ? "blocked" : "intercept", key, g.strength);
      if (g.side === "blue") this.blocked = { key, target, time: this.time };
      return true;
    }
    return false;
  }
  objective(key, stance) {
    if (stance !== "hold" && stance !== "push") return false;
    if (!this.blue.some((g) => active(g, key) && line(g)) && !this.assign(key, "line")) return false;
    const settled = this.blue.filter((g) => active(g, key) && g.members && !g.back);
    if (settled.length && this.orders[key].stance !== stance) dispatch(this, settled, key, key, "stance");
    this.orders[key].stance = stance;
    this.event(stance, key);
    return true;
  }
  withdraw(g, fraction = this.fraction) {
    if (g.transfer) {
      g.transfer = null;
      g.turnAt = g.position;
      return;
    }
    if (g.dispatch?.kind !== "recall") g.dispatch = null;
    if (g.position === 0) {
      g.dispatch = null;
      g.to = null;
      g.drive = null;
    } else {
      if (g.members) recall(g, this.time, fraction, this.impacts);
      g.back = true;
      g.turnAt = g.position;
    }
  }
  pendingOrder(key = this.selected) {
    return this.finished ? null : pendingOrder(this, key);
  }
  command(type, key = this.selected, value) {
    const c = this.combined;
    const split = this.split;
    const ok = this.applyCommand(type, key, value);
    if (ok && c && type !== "select" && type !== "start")
      c.actions.push({ t: this.time + this.fraction, type, key, value: structuredClone(value), split });
    return ok;
  }
  applyCommand(type, key, value) {
    if (!keys.includes(key)) return false;
    if (type === "select") {
      this.selected = key;
      return true;
    }
    if (this.finished) return false;
    if (this.combined && fieldOrders.includes(type)) return fieldOrder(this, type, key);
    const order = this.orders[key];
    const assigned = this.blue.filter((g) => active(g, key));
    switch (type) {
      case "cancel":
        return cancelOrder(this, key);
      case "objective":
        return this.objective(key, value);
      case "direction":
        return this.direct(key, value);
      case "march":
        if (!value || !this.march(key, value)) return false;
        order.stance = "push";
        return true;
      case "start":
        if (this.phase !== "planning") return false;
        this.phase = "running";
        break;
      case "add":
        return this.assign(key, value);
      case "remove": {
        const unit = assigned
          .filter((g) => g.role === value)
          .sort((a, b) => a.position - b.position)
          .at(0);
        if (!unit) return false;
        dispatch(this, [unit], key, key, "recall");
        this.withdraw(unit);
        break;
      }
      case "until":
        if (!limits.until.includes(value) || value <= this.time) return false;
        order.until = value;
        break;
      case "threshold":
        if (!limits.threshold.includes(value)) return false;
        order.threshold = value;
        break;
      case "withdraw":
        if (!assigned.length) return false;
        dispatch(this, assigned, key, key, "recall");
        for (const g of assigned) this.withdraw(g);
        if (this.running) this.event("withdraw", key, count(assigned));
        break;
      case "stance":
        if (value !== "push" && value !== "hold") return false;
        order.stance = value;
        break;
      case "abort":
        return abort(this, value);
      case "rockets":
      case "heli":
      case "fpv":
      case "air":
      case "scout":
        return requestSupport(this, type, value);
      case "artillery":
        return requestFire(this, value);
      default:
        return false;
    }
    return true;
  }
  status(key) {
    const assigned = this.blue.filter((g) => active(g, key)),
      arrived = assigned.filter((g) => !arrival(g));
    const leaving = this.blue.filter((g) => g.to === key && g.strength && g.back && g.boarding);
    const onFoot = (g) =>
      g.members?.reduce(
        (n, m, i) =>
          n + Number(!g.dead.includes(i) && pathTime(g, m, this.time + Math.min(0.999999, this.fraction)) >= 0),
        0,
      ) || 0;
    const departing = leaving.reduce((n, g) => n + onFoot(g), 0);
    const hostiles = this.red.filter((g) => active(g, key));
    const inbound = assigned.filter((g) => arrival(g) > 0);
    const foe = hostiles.filter((g) => eta(g) > 0);
    const next = (groups) => (groups.length ? Math.min(...groups.map(arrival)) : null);
    const first = (groups) => {
      const t = next(groups);
      return count(groups.filter((g) => arrival(g) === t));
    };
    return {
      ...this.orders[key],
      front: count(arrived),
      present: arrived.reduce((n, g) => n + onFoot(g), 0) + departing,
      departing,
      line: count(assigned.filter(line)),
      support: count(assigned.filter((g) => g.role === "support")),
      vehicles: count(assigned.filter(vehicleOnly)),
      inbound: count(inbound),
      eta: next(inbound),
      next: first(inbound),
      enemy: count(hostiles) - count(foe),
      incoming: count(foe),
      enemyEta: next(foe),
      enemyNext: first(foe),
      travel: Math.ceil(routes[key].blue.length / speed),
    };
  }
  advance(seconds, afterTick) {
    if (!this.running || !Number.isFinite(seconds) || seconds <= 0) return;
    this.fraction += seconds;
    while (this.fraction >= 1 - 1e-8 && this.running) {
      // Do not leak the unprocessed part of a long frame to the AI.
      const remainder = this.fraction - 1;
      this.fraction = this.combined ? 0 : remainder;
      resolveFire(this, this.time + 1);
      this.tick();
      if (this.combined && this.running) this.fraction = Math.max(0, remainder);
      afterTick?.(this);
    }
    resolveFire(this, this.time + this.fraction);
  }
  tick() {
    this.time++;
    const field = groundFor(this.impacts);
    field.now = this.time;
    if (this.stage) settleArmour(this, field);
    this.grenades = this.grenades.filter((b) => this.time < b.at + b.flight + 4);
    this.fire = this.fire.filter((e) => this.time - e.at < 2.8);
    // Prefer gaps adjacent to the line, then react to lightly defended advances.
    const redCap = this.stage === 3 ? 28 : this.stage > 0 ? 26 : 15;
    if (this.time >= this.nextWave && this.time < (this.stage > 0 ? 740 : 665) && this.red.length < redCap) {
      const occupied = front.filter((k) => this.orders[k].owner === "red");
      const priority = (k) => {
        const s = this.status(k),
          p = sectors[k];
        const support = occupied.some((n) => distance(p.at, sectors[n].at) < 710);
        const reachable = this.time + Math.ceil(routes[k].red.length / speed) + 45 < duration;
        return (
          (reachable ? 0 : 1000) +
          (s.line > 0 ? -36 : 0) +
          s.line * 0.55 +
          1.6 * s.support +
          (s.enemy + s.incoming) * 2 +
          (support ? -12 : 0) +
          8 * Math.sin(p.row * 123 + p.col + this.time) +
          Math.abs(5 - p.col) * 4
        );
      };
      const ranked = front
        .filter((k) => !(this.stage === 1 && this.time < 345 && k === "F2") && !(this.stage === 2 && this.time < 345 && (k === "F2" || k === "G5")))
        .sort((a, b) => priority(a) - priority(b));
      const candidate = ranked[0];
      const target =
        this.stage === 1 && this.time >= 345 && this.red.length % 3 === 0 && this.status("F2").enemy + this.status("F2").incoming < 42
          ? "F2"
          : this.combined && this.time >= 345
            ? campaignTarget(this, candidate)
            : candidate;
      if (this.time + Math.ceil(routes[target].red.length / speed) + 45 < duration) {
        const role = this.stage > 0 && this.red.length % 3 === 0 ? "tank" : "line";
        this.enemy(target, role);
      }
      // In brigade-scale campaign stages, alternate twin-axis flank waves so multiple fronts stay hot.
      if (this.stage > 0 && this.time >= 345 && this.red.length + 1 < redCap && this.red.length % 3 === 0) {
        const flank = ranked.find((k) => k !== target && this.time + Math.ceil(routes[k].red.length / speed) + 45 < duration);
        if (flank) this.enemy(flank, this.red.length % 4 === 0 ? "support" : "line");
      }
      this.nextWave =
        this.time +
        (this.stage > 0
          ? Math.max(26, 56 - this.owned * 4 - (this.advanced >= 2 ? 6 : 0))
          : Math.max(46, 102 - this.owned * 8 - (this.advanced >= 3 ? 13 : 0)));
      this.event("wave", target);
    }
    // Resolve the previous second's pause before testing retreat limits.
    for (const g of this.forces) if (g.members && g.to && !g.back) advanceTeam(g, this.time);
    const posts = keys.filter((k) => this.orders[k].owner);
    // Both sides see the same crossing before either route changes.
    const encounters = new Map();
    for (const g of this.forces)
      if (g.to && g.strength && !g.members && !g.back && !g.wait) {
        const key = roadContact(this, g);
        if (key === g.leaving && g.position - g.start < perimeter) continue;
        if (key) encounters.set(g, key);
      }
    for (const g of this.forces) {
      if (!g.strength || !g.to) continue;
      const road = routeOf(g);
      if (g.side === "red" && !g.back && g.strength <= g.committed * 0.48) {
        const contested = g.members && this.blue.some((b) => b.to === g.to && b.members && b.strength && !b.back);
        if (
          contested &&
          this.time >= (this.nextRelief ?? 0) &&
          this.orders[g.to].activity?.inside >= 2 &&
          !this.red.some((u) => u !== g && active(u, g.to) && (!eta(u) || eta(u) < 110))
        )
          this.relieve(g.to);
        this.withdraw(g, 0);
      }
      if (g.side === "blue" && !g.back) {
        const { until, threshold } = this.orders[g.to];
        if ((until < duration && this.time >= until) || g.strength <= g.committed * (1 - threshold)) {
          this.orders[g.to].lastWithdrawal = { time: this.time, limit: this.time >= until ? null : threshold };
          this.event("withdraw", g.to, g.strength);
          this.withdraw(g, 0);
          if (!g.to) continue;
        }
      }
      if (this.combined && (g.bridgeHold = crossingHold(this, g))) continue;
      if (g.wait) {
        g.wait--;
        continue;
      }
      if (g.back) {
        if (g.boarding) {
          g.boarding--;
          if (!g.boarding) groundFor(this.impacts).leave(g);
          if (!g.boarding && g.transfer) this.depart(g, g.transfer);
          continue;
        }
        g.position = Math.max(0, g.position - travelSpeed(g));
        if (!g.position) {
          this.event("returned", g.to, g.strength);
          g.to = null;
          g.dispatch = null;
          g.back = false;
        }
      } else if (g.position < road.length) {
        const stalled =
          this.combined && Object.entries(g.driveDamage).some(([i, d]) => d.disabled && !g.lostCars.includes(+i));
        const pointOfStop = stalled ? convoyPoint(g, 1) : null;
        const contactKey = stalled ? cellAt([pointOfStop.x, pointOfStop.z]) : encounters.get(g);
        if (stalled && !vehicleOnly(g)) {
          g.evacuate = true;
          this.combined.stats.bailouts++;
          if (g.side === "blue") this.event("bailout", contactKey);
        }
        if (contactKey) {
          const target = g.to;
          const d = Math.max(0, g.position - leadGap(g, g.position));
          const point = convoyPoint(g, 1);
          if (!g.drive)
            g.drive = { frames: Array.from({ length: Math.ceil(g.seats / 8) }, (_, i) => [convoyPoint(g, 1, i)]) };
          g.route = new Road([...road.prefix(d), [point.x, point.z], sectors[contactKey].at]);
          if (contactKey !== target) {
            g.slot = this[g.side].filter((u) => u.to === contactKey && u.strength && !u.back).length;
            g.to = contactKey;
          }
          g.position = g.route.length;
          this.event("contact", contactKey, g.strength);
          if (g.side === "blue" && contactKey !== target) this.blocked = { key: contactKey, target, time: this.time };
        } else {
          if (posts.length && this.intercept(g, road, posts)) continue;
          if (g.position + travelSpeed(g) >= road.length && !nearParking(g)) {
            // A blocked slot should not trap a whole platoon at the kerb.
            if (!this.stage || ++g.parkingWait < 9 || !nearParking(g, 32)) continue;
          }
          g.position = Math.min(road.length, g.position + travelSpeed(g));
        }
        if (g.position === routeOf(g).length) {
          g.dispatch = null;
          g.priorRoad = null;
          g.arrived = this.time;
          parkHere(g);
          const claimed = this.forces
            .filter((other) => other.to === g.to && other !== g && !other.back && other.members)
            .flatMap((other) => other.members.filter((_, i) => !other.dead.includes(i)).map((m) => m.path.at(-1).p));
          groundFor(this.impacts).park(g);
          if (vehicleOnly(g)) g.members = [];
          else prepareArrival(this, g, claimed, () => dismount(g, this.impacts, claimed));
          if (g.side === "blue") this.event("arrival", g.to, g.strength);
        }
      }
    }
    traffic(this);
    if (this.combined && (this.time >= 345 || this.combined.actions.length)) fieldTick(this, field, artillery);
    support(this);
    if (this.combined && this.time >= 345) for (const g of this.forces) cohesion(this, g, field);
    const engagements = new Set(
      this.forces.filter((g) => g.to && g.members && (!g.back || g.boarding) && g.strength).map((g) => g.to),
    );
    for (const key of keys)
      if (engagements.has(key) || this.orders[key].control || this.orders[key].owner) this.fight(key);
    if (this.stage && this.time >= 345) manoeuvre(this, field);
    armourFire(this);
    movement(this);
    if (this.combined) recordTick(this);
    this.checkObjectives();
  }
  checkObjectives() {
    const sCfg = stageConfig(this.stage);
    if (sCfg?.required && this.time > 345) {
      const held = sCfg.required.every((k) => this.orders[k]?.owner === "blue");
      this.stageHold = held ? this.stageHold + 1 : 0;
      if (this.stageHold >= sCfg.holdNeed) {
        this.fraction = 0;
        this.phase = "won";
        return;
      }
    }
    if (this.time >= duration) {
      this.fraction = 0;
      // A last-second capture still needs the full, uninterrupted hold.
      this.phase = !sCfg?.required && this.owned >= goal && this.advanced >= 3 ? "won" : "lost";
    }
  }
  fight(key) {
    const order = this.orders[key];
    const present = (g) => g.to === key && g.strength > 0 && g.members && (!g.back || g.boarding);
    const blue = this.blue.filter(present),
      red = this.red.filter(present);
    const prior = order.owner;
    const field = contact(this, key, blue, red);
    const balance = field.blue - field.red;
    if ((!field.blue && order.owner === "blue") || (!field.red && order.owner === "red")) {
      order.owner = null;
      order.control = 0;
      this.event("vacant", key);
    }
    if (Math.abs(balance) > 0.35) {
      const limit = balance > 0 ? field.holdsWest : field.holdsEast;
      const progress = Math.sign(balance) * order.control;
      const cap = limit ? Math.max(progress, 30) : 40;
      order.control = Math.sign(balance) * Math.min(cap, progress + Math.min(3, Math.abs(balance)));
      const owner = order.control === 40 ? "blue" : order.control === -40 ? "red" : null;
      if (owner && owner !== order.owner) {
        order.owner = owner;
        this.event(owner, key);
        if (this.storm && owner === "blue" && this.time >= 345 && sectors[key].front && !this.storm.rewards.has(key)) {
          this.storm.rewards.add(key);
          const cap = this.stage > 0 ? stock + 24 : stock;
          const rounds = Math.min(3, cap - this.ammo - (this.shell?.points.length || 0));
          if (rounds > 0) {
            this.ammo += rounds;
            this.event("resupply", key, rounds);
          }
        }
      }
    }
    if (prior === "blue" && order.owner !== "blue") this.event("lostSector", key);
  }
}

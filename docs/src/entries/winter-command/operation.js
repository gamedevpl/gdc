import { groundFor } from "./navigation.js";
import { movement } from "./movement.js";
import { traffic, releaseRoad, parkHere, approach } from "./traffic.js";
import { dismount, recall, advanceTeam, boardingTime, cancelReturn, pathTime } from "./positions.js";
import { contact, artillery, resolveFire } from "./contact-fire.js";
import {
  duration,
  keys,
  speed,
  travelSpeed,
  routes,
  eta,
  roadPoint,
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
import { fireDelay, requestFire, canLoad } from "./battery.js";
export { fireDelay };
export const unitSize = { line: 24, support: 8 };
export const limits = { until: [480, 660, 780, duration], threshold: [0.25, 0.5, 0.75, 1] };
const count = (groups) => groups.reduce((n, g) => n + g.strength, 0);
function group(id, side, role) {
  return {
    id,
    side,
    role,
    strength: unitSize[role],
    to: null,
    position: 0,
    back: false,
    seats: unitSize[role],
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
  constructor() {
    this.time = 0;
    this.fraction = 0;
    this.phase = "planning";
    this.selected = "G5";
    this.rate = 5;
    this.ammo = 12;
    this.gunsReady = 0;
    this.shell = null;
    this.events = [];
    this.impacts = [];
    this.fire = [];
    this.pending = [];
    this.wrecks = [];
    this.nextWave = 92;
    this.split = false;
    this.falls = [];
    this.trails = [];
    this.orders = Object.fromEntries(
      keys.map((k) => [k, { until: duration, threshold: 0.5, stance: "hold", control: 0, owner: null }]),
    );
    this.blue = Array.from({ length: 10 }, (_, i) => group(i, "blue", i < 8 ? "line" : "support"));
    this.red = [];
    for (const k of ["F2", "H3", "G5", "G5", "G8"]) this.assign(k, "line");
    for (const k of ["E7", "G5", "F2", "F6", "G5"]) this.enemy(k);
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
    g.lostCars = [];
    g.driveDamage = {};
    g.maxSpeed = null;
    g.slot = slot;
    g.route = null;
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
  assign(key, role) {
    if (!this.canArrive(key)) return false;
    const unit = this.available.filter((g) => g.role === role).sort((a, b) => b.strength - a.strength)[0];
    if (!unit) return false;
    this.deploy(unit, key);
    unit.committed = unit.strength;
    unit.arrived = null;
    return true;
  }
  enemy(key) {
    const g = group(this.red.length, "red", "line");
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
    const plan = this.plan(g, key, via);
    if (!plan) return false;
    this.move(g, plan);
    return true;
  }
  plan(g, key, via) {
    const points = !g.to ? [hq] : routeOf(g).prefix(Math.max(0, g.position - leadGap(g, g.position)));
    const start = new Road(points).length;
    const route = new Road([...points, ...via.map((p) => p.slice()), sectors[key].at]);
    const boarding = g.transfer ? g.boarding : boardingTime(g, this.time, this.fraction);
    if (this.time + boarding + Math.ceil((route.length - start) / travelSpeed(g)) >= this.orders[key].until)
      return false;
    return { key, start, route };
  }
  move(g, plan) {
    if (g.transfer) {
      if (plan.key === g.to) {
        // A counter-order while the section is boarding sends it back to its post.
        cancelReturn(g, this.time + this.fraction, this.impacts);
        g.transfer = null;
        g.back = false;
        g.boarding = 0;
      } else g.transfer = plan;
    } else if (g.members) {
      recall(g, this.time, this.fraction, this.impacts);
      g.back = true;
      g.transfer = plan;
    } else this.depart(g, plan);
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
    const flank = heading === "leftFlank" || heading === "rightFlank";
    const plans = groups.map((g, i) => {
      return this.plan(g, key, flank ? approach(this, g, key, heading, i) : []);
    });
    if (plans.some((p) => !p)) return false;
    groups.forEach((g, i) => this.move(g, plans[i]));
    this.orders[key].stance = heading === "fallback" ? "hold" : "push";
    this.orders[from].stance = "hold";
    this.split = false;
    this.selected = key;
    return true;
  }
  depart(g, { key, start, route }) {
    releaseRoad(g, g.members ? 0 : 1);
    // Keep serviceable hulls in their original order when the column diverts.
    const damaged = {},
      maxSpeed = g.maxSpeed;
    if (g.departing) g.departing = g.departing.filter((_, i) => !g.lostCars?.includes(i));
    let next = 0;
    for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
      if (g.lostCars?.includes(i)) continue;
      if (g.driveDamage?.[i]) damaged[next] = g.driveDamage[i];
      next++;
    }
    this.deploy(g, key);
    g.driveDamage = damaged;
    g.maxSpeed = maxSpeed;
    g.wait = 0;
    g.position = start;
    g.start = start;
    g.route = route;
    g.committed = g.strength;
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
    if (g.position === 0) {
      g.to = null;
      g.drive = null;
    } else {
      if (g.members) recall(g, this.time, fraction, this.impacts);
      g.back = true;
      g.turnAt = g.position;
    }
  }
  command(type, key = this.selected, value) {
    if (!keys.includes(key)) return false;
    if (type === "select") {
      this.selected = key;
      return true;
    }
    if (this.finished) return false;
    const order = this.orders[key];
    const assigned = this.blue.filter((g) => active(g, key));
    switch (type) {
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
        for (const g of assigned) this.withdraw(g);
        if (this.running) this.event("withdraw", key, count(assigned));
        break;
      case "stance":
        if (value !== "push" && value !== "hold") return false;
        order.stance = value;
        break;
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
      support: count(assigned.filter((g) => !line(g))),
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
      this.fraction -= 1;
      resolveFire(this, this.time + 1);
      this.tick();
      afterTick?.(this);
    }
    resolveFire(this, this.time + this.fraction);
  }
  tick() {
    this.time++;
    const field = groundFor(this.impacts);
    field.now = this.time;
    this.fire = this.fire.filter((e) => this.time - e.at < 2.8);
    // Prefer gaps adjacent to the line, then react to lightly defended advances.
    if (this.time >= this.nextWave && this.time < 665 && this.red.length < 15) {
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
      const target = front.slice().sort((a, b) => priority(a) - priority(b))[0];
      if (this.time + Math.ceil(routes[target].red.length / speed) + 45 < duration) this.enemy(target);
      this.nextWave = this.time + Math.max(46, 102 - this.owned * 8 - (this.advanced >= 3 ? 13 : 0));
      this.event("wave", target);
    }
    // Resolve the previous second's pause before testing retreat limits.
    for (const g of this.forces) if (g.members && g.to && !g.back) advanceTeam(g, this.time);
    const posts = keys.filter((k) => this.orders[k].owner);
    for (const g of this.forces) {
      if (!g.strength || !g.to) continue;
      const road = routeOf(g);
      if (g.side === "red" && !g.back && g.strength <= g.committed * 0.48) this.withdraw(g, 0);
      if (g.side === "blue" && !g.back) {
        const { until, threshold } = this.orders[g.to];
        if ((until < duration && this.time >= until) || g.strength <= g.committed * (1 - threshold)) {
          this.event("withdraw", g.to, g.strength);
          this.withdraw(g, 0);
          if (!g.to) continue;
        }
      }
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
          g.back = false;
        }
      } else if (g.position < road.length) {
        if (posts.length && this.intercept(g, road, posts)) continue;
        if (
          g.drive &&
          g.position + travelSpeed(g) >= road.length &&
          g.drive.frames.some((path, i) => {
            const spot = roadPoint(g, 1, i),
              actual = path.at(-1);
            return Math.hypot(spot.x - actual.x, spot.z - actual.z) > 14;
          })
        )
          continue;
        g.position = Math.min(road.length, g.position + travelSpeed(g));
        if (g.position === road.length) {
          g.arrived = this.time;
          parkHere(g);
          const claimed = this.forces
            .filter((other) => other.to === g.to && other !== g && !other.back && other.members)
            .flatMap((other) => other.members.filter((_, i) => !other.dead.includes(i)).map((m) => m.path.at(-1).p));
          groundFor(this.impacts).park(g);
          dismount(g, this.impacts, claimed);
          if (g.side === "blue") this.event("arrival", g.to, g.strength);
        }
      }
    }
    traffic(this);
    if (this.shell && this.time >= this.shell.at) {
      const { key, points, at } = this.shell;
      const n = this.time - at;
      artillery(this, key, points[n]);
      if (n + 1 === points.length) this.shell = null;
    }
    const engagements = new Set(
      this.forces.filter((g) => g.to && g.members && (!g.back || g.boarding) && g.strength).map((g) => g.to),
    );
    for (const key of keys)
      if (engagements.has(key) || this.orders[key].control || this.orders[key].owner) this.fight(key);
    movement(this);
    if (this.time >= duration) {
      this.fraction = 0;
      this.phase = this.owned >= goal && this.advanced >= 3 ? "won" : "lost";
    }
  }
  fight(key) {
    const order = this.orders[key];
    const present = (g) => g.to === key && g.strength > 0 && g.members && (!g.back || g.boarding);
    const blue = this.blue.filter(present),
      red = this.red.filter(present);
    const [defenders, attackers] = contact(this, key, blue, red);
    const balance = defenders - attackers;
    if ((!defenders && order.owner === "blue") || (!attackers && order.owner === "red")) {
      order.owner = null;
      order.control = 0;
      this.event("vacant", key);
    }
    if (Math.abs(balance) > 0.35) {
      order.control = Math.max(-40, Math.min(40, order.control + Math.sign(balance) * Math.min(3, Math.abs(balance))));
      const owner = order.control === 40 ? "blue" : order.control === -40 ? "red" : null;
      if (owner && owner !== order.owner) {
        order.owner = owner;
        this.event(owner, key);
      }
    }
  }
}

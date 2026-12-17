import { dismount, recall, advanceTeam } from "./positions.js";
import { contact, artillery } from "./contact-fire.js";
import { duration, keys, speed, routes, eta } from "./routes.js";
export { duration, keys, speed, routes, eta, hq, west, location, sectors, distance } from "./routes.js";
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
const active = (g, key) => g.to === key && g.strength > 0 && !g.back;
export const clock = (t) =>
  String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(Math.floor(t % 60)).padStart(2, "0");

export class Operation {
  constructor() {
    this.time = 0;
    this.fraction = 0;
    this.phase = "planning";
    this.selected = "A";
    this.rate = 5;
    this.ammo = 12;
    this.gunsReady = 0;
    this.shell = null;
    this.events = [];
    this.impacts = [];
    this.fire = [];
    this.falls = [];
    this.trails = [];
    this.orders = Object.fromEntries(
      keys.map((k) => [k, { until: duration, threshold: 0.5, stance: "hold", control: 0, owner: null }]),
    );
    this.blue = Array.from({ length: 8 }, (_, i) => group(i, "blue", i < 6 ? "line" : "support"));
    this.red = [];
    for (const k of ["A", "A", "B", "B", "C"]) this.assign(k, "line");
    for (const k of ["C", "B", "A", "A", "B"]) this.enemy(k);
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
    return keys.filter((k) => this.orders[k].owner === "blue").length;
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
    const units = this.blue.filter((g) => g.back);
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
  canArrive(key) {
    return this.time + Math.ceil(routes[key].blue.length / speed) < this.orders[key].until;
  }
  deploy(g, key) {
    const used = new Set(this[g.side].filter((u) => u.to === key && u.strength).map((u) => u.slot));
    let slot = 0;
    while (used.has(slot)) slot++;
    g.slot = slot;
    g.to = key;
    g.seats = g.strength;
    g.dead = [];
    g.members = null;
    g.arrived = null;
    g.boarding = 0;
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
    this.red.push(g);
  }
  withdraw(g) {
    if (g.position === 0) g.to = null;
    else {
      if (g.members) recall(g, this.time);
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
      arrived = assigned.filter((g) => !eta(g));
    const hostiles = this.red.filter((g) => active(g, key));
    const inbound = assigned.filter((g) => eta(g) > 0);
    const foe = hostiles.filter((g) => eta(g) > 0);
    const next = (groups) => (groups.length ? Math.min(...groups.map(eta)) : null);
    const first = (groups) => {
      const t = next(groups);
      return count(groups.filter((g) => eta(g) === t));
    };
    return {
      ...this.orders[key],
      front: count(arrived),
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
      this.tick();
      afterTick?.(this);
    }
  }
  tick() {
    this.time++;
    this.fire = this.fire.filter((e) => this.time - e.at < 2.8);
    // Enemy reserves choose the weakest defended route when the convoy leaves.
    if ([92, 178, 262, 355, 422].includes(this.time)) {
      const priority = (k) => {
        const s = this.status(k);
        return s.line + 1.6 * s.support + 1.3 * (s.enemy + s.incoming) + (s.owner === "red" ? 44 : 0);
      };
      const target = keys.slice().sort((a, b) => priority(a) - priority(b))[0];
      this.enemy(target);
      this.event("wave", target);
    }
    for (const g of this.forces) {
      if (!g.strength || !g.to) continue;
      const road = routes[g.to][g.side];
      if (g.side === "blue" && !g.back) {
        const { until, threshold } = this.orders[g.to];
        if ((until < duration && this.time >= until) || g.strength <= g.committed * (1 - threshold)) {
          this.event("withdraw", g.to, g.strength);
          this.withdraw(g);
          if (!g.to) continue;
        }
      }
      if (g.back) {
        if (g.boarding) {
          g.boarding--;
          continue;
        }
        g.position = Math.max(0, g.position - speed);
        if (!g.position) {
          this.event("returned", g.to, g.strength);
          g.to = null;
          g.back = false;
        }
      } else if (g.position < road.length) {
        g.position = Math.min(road.length, g.position + speed);
        if (g.position === road.length) {
          g.arrived = this.time;
          dismount(g);
          if (g.side === "blue") this.event("arrival", g.to, g.strength);
        }
      }
    }
    for (const g of this.forces) if (g.members && g.to && !g.back) advanceTeam(g, this.time);
    if (this.shell && this.time >= this.shell.at) {
      const { key, points, at } = this.shell;
      const n = this.time - at;
      artillery(this, key, points[n]);
      if (n + 1 === points.length) this.shell = null;
    }
    for (const key of keys) this.fight(key);
    if (this.time >= duration) {
      this.fraction = 0;
      this.phase = this.owned >= 2 ? "won" : "lost";
    }
  }
  fight(key) {
    const order = this.orders[key];
    const present = (g) => active(g, key) && !eta(g);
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

import { linkCamera, downlink } from "./observers.js";
import { clamp, lerp, smoothstep } from "./gl-utils.js";
import { basis, project } from "./camera.js";
import { distance, hq, convoyPoint } from "./routes.js";
import { groundFor } from "./navigation.js";
import { obstruction } from "./sight.js";
import { height } from "./landscape.js";

const { cos, sin, abs, exp, min, max } = Math;
export const exposureLimit = 12;
const climbTime = 6,
  cruiseHeight = 172;
export const safeAltitude = 135;
const keysHeld = [
  "KeyW",
  "KeyS",
  "KeyA",
  "KeyD",
  "KeyQ",
  "KeyE",
  "ArrowUp",
  "ArrowDown",
  "ArrowRight",
  "ArrowLeft",
  "Equal",
  "Minus",
];

export { convoyPoint };
export class Drone {
  held = new Set();
  clear = () => this.held.clear();
  constructor(cam) {
    this.cam = cam;
    this.width = 1200;
    this.height = 800;
    this.x = 3000;
    this.z = 2000;
    this.yaw = 0;
    this.basePitch = 1.09;
    this.escape = 0;
    this.lift = 0;
    this.span = 4300;
    this.cam.dist = this.span;
    this.serial = 1;
    this.exposure = 0;
    this.returnFlight = null;
    this.home(true);
  }
  // The reticle is a ground point. The aircraft can back away along
  // the view ray without changing the lens footprint on that point.
  get standoff() {
    return this.lift * (1 - smoothstep(220, 445, this.span));
  }
  get pitch() {
    return lerp(this.basePitch, clamp(0.42 + (this.basePitch - 0.78) * 0.42, 0.34, 0.78), this.standoff);
  }
  get range() {
    return max(1, this.nominalRange + (this.trim ?? 0));
  }
  get nominalRange() {
    const normal = 0.82 * this.span;
    return lerp(normal, max(normal, cruiseHeight / sin(this.pitch)), this.standoff);
  }
  get altitude() {
    return this.range * sin(this.pitch);
  }
  get aircraft() {
    const offset = this.range * cos(this.pitch);
    return [this.x + offset * sin(this.yaw), this.z + offset * cos(this.yaw)];
  }
  get magnification() {
    return this.range / (0.82 * this.span);
  }
  get ratio() {
    return this.width / this.height;
  }
  get portrait() {
    return this.ratio < 0.75;
  }
  get wide() {
    if (this.portrait) return max(7400, 4200 / this.ratio);
    // Keep the last row of the overview above the command rail.
    const bottom = this.height <= 500 || this.width <= 620 ? 72 : 94;
    const visible = max(0.48, 1 - (2 * bottom) / this.height);
    return max(4340, 6320 / this.ratio, 3570 / visible);
  }
  get inbound() {
    return this.returnFlight?.remaining || 0;
  }
  get signal() {
    return 1 - this.exposure / exposureLimit;
  }
  resize(w, h) {
    const wasWide = this.cam.dist === this.wide;
    const wasPortrait = this.portrait;
    this.width = w;
    this.height = h;
    if (wasWide) {
      if (wasPortrait !== this.portrait) this.yaw = this.portrait ? Math.PI / 2 : 0;
      this.cam.dist = this.wide;
      this.span = this.wide;
    }
  }
  get view() {
    // All map markers in a frame share the same projection.
    const { x, z, span, yaw, pitch, ratio, floor, magnification } = this;
    const before = this.projection;
    if (
      before &&
      before.x === x &&
      before.z === z &&
      before.yaw === yaw &&
      before.pitch === pitch &&
      before.floor === floor &&
      before.span === span &&
      before.ratio === ratio &&
      before.value.magnification === magnification
    )
      return before.value;
    const value = {
      basis: basis(yaw, pitch),
      center: [x, (floor ?? height)(x, z), z],
      half: [ratio * span * 0.5, span * 0.5],
      magnification,
    };
    this.projection = { x, z, yaw, pitch, span, ratio, floor, value };
    return value;
  }
  screen(x, z, y = (this.floor ?? height)(x, z)) {
    const [u, v] = project(this.view, [x, y, z]);
    return [((1 + u) * this.width) / 2, ((1 - v) * this.height) / 2];
  }
  ground(u, v, span = this.span, referenceY) {
    const dx = u * span * 0.5 * this.ratio;
    // March from the camera side of the ray. Oblique views may cross
    // both lips of a crater, so a fixed-point height estimate can oscillate.
    const s = sin(this.yaw),
      c = cos(this.yaw);
    const y = referenceY ?? (this.floor ?? height)(this.x, this.z),
      slope = Math.tan(this.pitch);
    const flat = (-v * span * 0.5) / sin(this.pitch);
    const point = (t) => [this.x + dx * c + t * s, this.z - dx * s + t * c];
    const above = (t) => y + (t - flat) * slope - (this.floor ?? height)(...point(t));
    let center = flat;
    for (let i = 0; i < 3; i++) center -= above(center) / slope;
    let hi = center + 5 / slope;
    for (let i = 0; i < 32 && above(hi) < 0; i++) hi += 5 / slope;
    let lo = hi;
    for (let i = 0; i < 140 && above(lo) > 0; i++) lo -= 0.5;
    for (let i = 0; i < 22; i++) {
      const mid = (hi + lo) / 2;
      if (above(mid) > 0) hi = mid;
      else lo = mid;
    }
    const t = (hi + lo) / 2;
    return point(abs(t - flat) < 1e-5 ? flat : t);
  }
  // Start at the actual unloading ramp, then reveal both banks. A manual
  // camera move immediately releases the shot and never snaps back.
  openOn(g, objective) {
    this.cancel();
    const p = convoyPoint(g);
    this.opening = { ramp: [p.x - 4.1 * cos(p.yaw), p.z + 4.1 * sin(p.yaw)], objective };
    this.reveal(0);
  }
  reveal(age) {
    if (!this.opening) return;
    const { ramp, objective } = this.opening;
    const u = smoothstep(3, 14, age),
      v = smoothstep(0, 7, age);
    this.basePitch = lerp(0.64, 0.99, u);
    this.yaw = lerp(0.96, 0, u);
    this.x = lerp(ramp[0] - v * 8, objective[0] + 23, u);
    this.z = lerp(ramp[1] + 2.4 * v, objective[1], u);
    this.cam.dist = this.span = lerp(11 + v * 15, Math.max(127, 149 / this.ratio), u);
    if (u >= 1) this.opening = null;
  }
  home(instant = false) {
    if (this.inbound && !this.feeds) return;
    this.fly([3000, 2000], this.wide);
    this.flight.home = true;
    if (instant) this.step(2, 0);
  }
  fly(point, span = 135, group = null) {
    if (this.inbound && !this.feeds) return;
    this.returnFlight = null;
    this.trim = 0;
    const align = !!this.opening;
    this.opening = null;
    this.follow = group;
    this.anchor = null;
    this.flight = { point, align, age: 0, x: this.x, z: this.z, span: this.span, yaw: this.yaw, pitch: this.basePitch };
    this.cam.dist = span;
  }
  cancel() {
    this.opening = null;
    this.flight = null;
    this.anchor = null;
    this.follow = null;
    this.cam.dist = this.span;
  }
  constrain() {
    this.x = clamp(this.x, -170, 6170);
    this.z = clamp(this.z, -165, 4165);
  }
  drag(dx, dy, w, h, rotate) {
    if (this.inbound) return;
    this.opening = null;
    if (rotate) {
      this.cancel();
      const map = this.span >= 650;
      const eye = this.aircraft,
        alt = this.altitude,
        datum = (this.floor ?? height)(this.x, this.z);
      const reach = this.range * cos(this.pitch);
      // A long lens should sweep comparable screen distances at every zoom.
      const gain = map ? 1 : min(1, this.span / max(1, reach * 1.6));
      const yaw = this.yaw,
        pitch = this.basePitch;
      this.yaw -= dx * 0.004 * gain;
      this.basePitch = clamp(pitch + dy * 0.004 * gain, 0.42, 1.53);
      if (map) return;
      // The gimbal turns at the aircraft, not at the ground reticle.
      const offset = alt / Math.tan(this.pitch);
      const oldX = this.x,
        oldZ = this.z;
      this.x = eye[0] - offset * sin(this.yaw);
      this.z = eye[1] - offset * cos(this.yaw);
      // Re-intersect the terrain along the new ray, including at a ridge.
      const [x, z] = this.ground(0, 0, this.span, datum);
      const range = (datum + alt - (this.floor ?? height)(x, z)) / sin(this.pitch);
      if (range < 1 || x < -170 || x > 6170 || z < -165 || z > 4165) {
        this.x = oldX;
        this.z = oldZ;
        this.yaw = yaw;
        this.basePitch = pitch;
        return;
      }
      this.x = x;
      this.z = z;
      this.trim = range - this.nominalRange;
      return;
    }
    this.cancel();
    const [x, z] = this.ground((-2 * dx) / w, (2 * dy) / h);
    this.x = x;
    this.z = z;
    this.constrain();
  }
  zoom(u, v, w, h, d) {
    if (this.inbound) return;
    this.flight = null;
    this.opening = null;
    this.cam.dist = clamp(d, 9, this.wide);
    if (!this.follow) this.anchor = { u, v, at: this.ground(u, v) };
  }
  key(ev) {
    if (ev.metaKey || ev.altKey || ev.ctrlKey || !keysHeld.includes(ev.code)) return false;
    if (!this.inbound) this.held.add(ev.code);
    return true;
  }
  step(dt, fraction) {
    if (this.inbound) {
      this.approach(fraction);
      return;
    }
    const lift = lerp(this.previousEscape ?? this.escape, this.escape, fraction);
    if (this.trim && (lift !== this.lift || this.cam.dist !== this.span)) this.trim *= exp(-11 * dt);
    this.lift = lift;
    const axis = (a, b) => +this.held.has(a) - this.held.has(b);
    const dx = axis("KeyA", "KeyD") + axis("ArrowLeft", "ArrowRight");
    const dz = axis("KeyW", "KeyS") + axis("ArrowUp", "ArrowDown");
    if (dx || dz) this.drag(dx * dt * this.height * 0.67, dz * dt * this.height * 0.67, this.width, this.height, false);
    const turn = axis("KeyE", "KeyQ");
    if (turn) this.drag(turn * dt * 210, 0, this.width, this.height, true);
    const zoom = axis("Minus", "Equal");
    if (zoom) this.zoom(0, 0, this.width, this.height, this.cam.dist * exp(zoom * dt * 2));
    if (this.follow && (!this.follow.strength || !this.follow.to)) this.cancel();
    const target = this.follow && convoyPoint(this.follow, fraction);
    const f = this.flight;
    if (f) {
      f.age += dt;
      const t = min(1, f.age / 1.35),
        u = t * t * (3 - 2 * t);
      this.x = f.x + ((target?.x ?? f.point[0]) - f.x) * u;
      this.z = f.z + ((target?.z ?? f.point[1]) - f.z) * u;
      this.span = f.span * (this.cam.dist / f.span) ** (u * u);
      if (f.observe) {
        const lift = Math.min(1150, Math.hypot(f.point[0] - f.x, f.point[1] - f.z) * 0.46);
        this.span += lift * Math.sin(Math.PI * u) ** 2;
      }
      this.basePitch = f.pitch + ((f.home ? 1.09 : 0.78) - f.pitch) * u;
      if (f.home || f.align) this.yaw = f.yaw * (1 - u) + (f.home && this.portrait ? Math.PI / 2 : 0) * u;
      if (f.restore) {
        const delta = f.restore.yaw - f.yaw;
        this.yaw = f.yaw + Math.atan2(sin(delta), cos(delta)) * u;
        this.basePitch = lerp(f.pitch, f.restore.pitch, u);
        this.trim = f.restore.trim * u;
        this.previousEscape = this.escape = this.lift = lerp(f.initialLift, f.restore.lift, u);
      }
      if (t >= 1) this.flight = null;
    } else {
      this.span += (this.cam.dist - this.span) * (1 - exp(-11 * dt));
      if (abs(this.span - this.cam.dist) < 0.003) this.span = this.cam.dist;
      if (target) {
        this.x = target.x;
        this.z = target.z;
      }
      if (this.anchor) {
        const { u, v, at } = this.anchor;
        const [x, z] = this.ground(u, v);
        this.x += at[0] - x;
        this.z += at[1] - z;
        if (this.span === this.cam.dist) this.anchor = null;
      }
    }
    this.constrain();
  }

  replace() {
    this.cancel();
    this.clear();
    this.attacker = null;
    this.serial++;
    this.trim = 0;
    this.exposure = this.lift = this.previousEscape = this.escape = 0;
    const dest = [this.x, this.z];
    const duration = max(1, Math.ceil(distance(hq, dest) / 46));
    const yaw = Math.atan2(hq[0] - this.x, hq[1] - this.z);
    const turn = this.yaw - yaw;
    this.opening = null;
    this.returnFlight = {
      dest,
      duration,
      remaining: duration,
      yaw,
      turn: Math.atan2(sin(turn), cos(turn)),
      pitch: this.basePitch,
      span: this.span,
    };
    this.approach(0);
  }
  // Start broadcasting over HQ. Look down the route, then reacquire
  // the original framing from a safe height during the last eight seconds.
  approach(fraction) {
    const f = this.returnFlight;
    const t = clamp(1 - (f.remaining - fraction) / f.duration, 0, 1);
    const settle = smoothstep(max(0, 1 - 8 / f.duration), 1, t);
    const cruiseSpan = 345;
    const lead = cruiseSpan * 0.82 * cos(0.55);
    this.yaw = f.yaw + f.turn * settle;
    this.basePitch = lerp(0.55, f.pitch, settle);
    this.span = this.cam.dist = cruiseSpan * (f.span / cruiseSpan) ** settle;
    this.lift = settle;
    const along = min(1, t + lead / max(1, distance(hq, f.dest)));
    this.x = lerp(hq[0], f.dest[0], along);
    this.z = lerp(hq[1], f.dest[1], along);
  }
  tick(op) {
    linkCamera(this, op);
    if ((op.combined && this.flight) || this.offline || this.channel === "ISR" || this.channel === "MAP") return;
    if (this.returnFlight) {
      const f = this.returnFlight;
      if (op.finished) f.remaining = 1;
      f.remaining--;
      this.approach(0);
      if (!f.remaining) {
        this.returnFlight = null;
        this.escape = this.previousEscape = this.lift = 1;
      }
      return;
    }
    if (op.finished) {
      this.attacker = null;
      this.exposure = 0;
      return;
    }
    const eye = this.aircraft;
    const low = this.span * 0.82 * sin(this.basePitch) < safeAltitude;
    let danger = false,
      nearby = 0,
      nearest = 235;
    this.attacker = null;
    if (low)
      for (const g of op.red) {
        if (!g.strength) continue;
        const { x, z } = convoyPoint(g);
        const range = distance(eye, [x, z]);
        // Keep the lens extended over a dangerous focus after gaining height.
        if (distance([this.x, this.z], [x, z]) < 235 || range < 235) danger = true;
        if (this.altitude >= safeAltitude) continue;
        if (range < 235 && op.impacts) {
          const field = groundFor(op.impacts);
          if (
            obstruction(
              [x, field.height(x, z) + 2.75, z],
              [eye[0], field.height(this.x, this.z) + this.altitude, eye[1]],
              field,
              0.85,
            )
          )
            continue;
        }
        if (range < 120) nearby++;
        if (range < nearest) {
          nearest = range;
          this.attacker = g;
        }
      }
    this.previousEscape = this.escape;
    this.escape = clamp(this.escape + (danger ? 1 / climbTime : -1 / 9), 0, 1);
    this.lift = this.escape;
    // Crossfire directly over a column can outrun the climb.
    const delta = this.attacker ? (nearby >= 2 ? 4 : 1) : -3;
    this.exposure = clamp(this.exposure + delta, 0, exposureLimit);
    if (this.exposure === exposureLimit) {
      this.replace();
      downlink(this, op);
    }
  }
  debug() {
    const { x, z, altitude, span, signal, inbound, serial, yaw, pitch, magnification, aircraft } = this;
    return {
      x,
      z,
      altitude,
      span,
      signal,
      inbound,
      serial,
      yaw,
      pitch,
      magnification,
      aircraft,
      channel: this.channel,
      offline: this.offline,
      tracking: this.follow?.side ?? null,
    };
  }
}

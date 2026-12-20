import { jammed } from "./air-defence.js";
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
export const opticalZoomLimit = 4;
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

function createFleet() {
  return [
    { id: 1, name: "SPOT-1", battery: 100, status: "active", cooldown: 0 },
    { id: 2, name: "SPOT-2", battery: 100, status: "ready", cooldown: 0 },
    { id: 3, name: "SPOT-3", battery: 100, status: "ready", cooldown: 0 },
  ];
}

export { convoyPoint };
export class Drone {
  held = new Set();
  clear = () => this.held.clear();
  constructor(cam, opts = {}) {
    this.cam = cam;
    this.orbitGround = !!opts.orbitGround;
    this.altitudeMode = opts.altitudeMode ?? "auto";
    this.fleet = opts.tactical ? createFleet() : null;
    this.activeDrone = 0;
    this.ewStrength = 0;
    this.laserMark = null;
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
    this.riskDanger = false;
    this.flightSpeed = 0;
    this.climbRate = 0;
    this.yawRate = 0;
    this.bankVisual = 0;
    this.pitchVisual = 0;
    this.flightClock = 0;
    this._kinPrev = null;
    this.home(true);
  }
  // Airframes and observation history depend on player camera movement,
  // so replaying battlefield orders alone cannot reconstruct them.
  snapshot() {
    return {
      x: this.x, z: this.z, yaw: this.yaw, span: this.span, dist: this.cam.dist,
      basePitch: this.basePitch, trim: this.trim, thermal: !!this.thermal,
      altitudeMode: this.altitudeMode, lift: this.lift, escape: this.escape,
      previousEscape: this.previousEscape, exposure: this.exposure, serial: this.serial,
      channel: this.channel, offline: this.offline, ewStrength: this.ewStrength,
      fleet: this.fleet?.map((u) => ({ ...u })), activeDrone: this.activeDrone,
      laserMark: this.laserMark, returnFlight: this.returnFlight, flight: this.flight,
      follow: this.follow && { side: this.follow.side, id: this.follow.id },
      surveyed: [...(this.survey?.known ?? this.savedSurvey ?? [])],
      feeds: [...(this.feeds ?? [])], views: [...(this.views ?? [])], reports: [...(this.reports ?? [])],
    };
  }
  restoreCamera(saved, op) {
    if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.z)) return false;
    this.cancel();
    this.x = saved.x;
    this.z = saved.z;
    this.constrain();
    this.span = clamp(Number(saved.span) || 168, 9, this.wide);
    this.cam.dist = clamp(Number(saved.dist) || this.span, 9, this.wide);
    this.thermal = !!saved.thermal;
    this.setAltitudeMode(saved.altitudeMode);
    for (const key of ["yaw", "basePitch", "trim", "lift", "escape", "previousEscape", "exposure",
      "serial", "offline", "ewStrength"]) {
      if (Number.isFinite(saved[key])) this[key] = saved[key];
    }
    // Older saves only stored the lens. Preserve those framing values.
    if (!saved.fleet) return true;
    if (saved.fleet.length !== this.fleet?.length || !Number.isInteger(saved.activeDrone) ||
        !this.fleet[saved.activeDrone]) throw new Error("Invalid drone fleet");
    this.activeDrone = saved.activeDrone;
    for (const [i, unit] of this.fleet.entries()) {
      const { battery, cooldown, status } = saved.fleet[i];
      if (!Number.isFinite(battery) || !Number.isFinite(cooldown) ||
          !["down", "rtb", "ready", "active"].includes(status)) throw new Error("Invalid drone");
      Object.assign(unit, { status, battery: clamp(battery, 0, 100), cooldown: max(0, cooldown) });
    }
    this.channel = saved.channel;
    this.feeds = new Map(saved.feeds);
    this.views = new Map(saved.views);
    this.reports = new Map(saved.reports);
    this.survey = null;
    this.savedSurvey = Array.isArray(saved.surveyed) ? saved.surveyed : [];
    this.laserMark = saved.laserMark?.until > op.time ? saved.laserMark : null;
    this.returnFlight = saved.returnFlight ?? null;
    this.flight = saved.flight ?? null;
    if (saved.follow) this.follow = op.forces.find((g) => g.side === saved.follow.side && g.id === saved.follow.id);
    return true;
  }
  get currentUnit() {
    return this.fleet ? this.fleet[this.activeDrone] : null;
  }
  setAltitudeMode(mode) {
    if (!["auto", "low", "high"].includes(mode)) return;
    this.altitudeMode = mode;
    if (mode === "high") {
      this.escape = this.previousEscape = 1;
    } else if (mode === "low") {
      this.escape = this.previousEscape = 0;
    }
  }
  toggleAltitudeMode() {
    const nextMode = this.altitudeMode === "low" ? "high" : "low";
    this.setAltitudeMode(nextMode);
    return nextMode;
  }
  swapDrone(index = -1) {
    if (!this.fleet) return false;
    let pick = index;
    if (pick < 0) {
      let bestBat = -1;
      for (let i = 0; i < this.fleet.length; i++) {
        const u = this.fleet[i];
        if (i === this.activeDrone || u.status !== "ready" || u.battery < 18) continue;
        if (u.battery > bestBat) {
          bestBat = u.battery;
          pick = i;
        }
      }
    }
    if (pick < 0 || pick >= this.fleet.length || pick === this.activeDrone) return false;
    const target = this.fleet[pick];
    if (target.status !== "ready" || target.battery < 10) return false;
    const prev = this.fleet[this.activeDrone];
    if (prev.status === "active") prev.status = "rtb";
    this.activeDrone = pick;
    target.status = "active";
    this.returnFlight = null;
    this.offline = 0;
    this.exposure = 0;
    this.attacker = null;
    this.serial++;
    return true;
  }
  get laserActive() {
    return (
      !this.offline &&
      !this.inbound &&
      (!this.sight || this.sight.linked) &&
      (!this.fleet || this.currentUnit.status === "active") &&
      this.span < 420 &&
      this.altitudeMode !== "high" &&
      this.altitude < safeAltitude &&
      this.ewStrength < 0.72
    );
  }
  guides(x, z, time) {
    const mark = this.laserMark;
    if (mark && time < mark.until && Math.hypot(x - mark.x, z - mark.z) < 38) return true;
    return this.laserActive && Math.hypot(x - this.x, z - this.z) < 165 && !!this.sight?.designate(x, z);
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
  get opticalZoom() {
    return clamp(this.magnification, 1, opticalZoomLimit);
  }
  get digitalZoom() {
    return this.magnification > opticalZoomLimit ? this.magnification / opticalZoomLimit : 1;
  }
  get opticalFactor() {
    return clamp((this.opticalZoom - 1) / (opticalZoomLimit - 1), 0, 1);
  }
  get digitalFactor() {
    return this.digitalZoom > 1 ? clamp(Math.log2(this.digitalZoom) / 2.2, 0, 1) : 0;
  }
  get zoomStage() {
    if (this.magnification <= 1.08) return "native";
    if (this.magnification <= opticalZoomLimit + 0.05) return "optical";
    return "digital";
  }
  get riskState() {
    if (this.inbound || this.offline) return "lost";
    if (this.attacker) return "underFire";
    if (this.riskDanger && this.escape > (this.previousEscape ?? this.escape) + 0.005) return "climbing";
    if (this.riskDanger || (this.altitude >= safeAltitude && this.magnification > 1.08)) return "standoff";
    return "low";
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
    const expSig = 1 - this.exposure / exposureLimit;
    const ewPen = this.ewStrength ? this.ewStrength * 0.68 : 0;
    const batPen = this.currentUnit && this.currentUnit.battery < 12 ? (12 - this.currentUnit.battery) / 24 : 0;
    return clamp(expSig - ewPen - batPen, 0.04, 1);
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
      if (this.orbitGround && !map) {
        // Orbit smoothly around the watched ground point instead of sweeping away from the fight.
        this.yaw -= dx * 0.0052;
        this.basePitch = clamp(this.basePitch + dy * 0.0044, 0.36, 1.48);
        this.trim = 0;
        return;
      }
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
    if (this.inbound) {
      // Zooming out while waiting for a replacement drone steps straight back to the staff map.
      if (this.feeds && d > this.cam.dist * 1.02) this.home();
      return;
    }
    this.flight = null;
    this.opening = null;
    this.cam.dist = clamp(d, 9, this.wide);
    if (!this.follow) this.anchor = { u, v, at: this.ground(u, v) };
  }
  key(ev) {
    if (ev.metaKey || ev.altKey || ev.ctrlKey || !keysHeld.includes(ev.code)) return false;
    if (this.inbound) {
      if (this.feeds && ev.code === "Minus") this.home();
      return true;
    }
    this.held.add(ev.code);
    return true;
  }
  step(dt, fraction) {
    const dtKin = dt > 0.001 && dt <= 0.25 ? dt : 0;
    const prevAir = this._kinPrev ? this._kinPrev : { air: this.aircraft, yaw: this.yaw, alt: this.altitude };
    if (this.inbound) {
      this.approach(fraction);
      this._updateKinematics(dtKin, prevAir);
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
    this._updateKinematics(dtKin, prevAir);
  }
  _updateKinematics(dt, prev) {
    const air = this.aircraft;
    const alt = this.altitude;
    if (dt > 0 && this.span < 650) {
      this.flightClock += dt;
      const vx = (air[0] - prev.air[0]) / dt;
      const vz = (air[1] - prev.air[1]) / dt;
      const dYaw = Math.atan2(sin(this.yaw - prev.yaw), cos(this.yaw - prev.yaw));
      const yr = dYaw / dt;
      const climb = (alt - prev.alt) / dt;
      const spd = min(90, Math.hypot(vx, vz));
      // Project airframe velocity into camera-local right/forward for authentic quadcopter bank/pitch telemetry.
      const lat = vx * cos(this.yaw) - vz * sin(this.yaw);
      const fwd = vx * sin(this.yaw) + vz * cos(this.yaw);
      const blend = 1 - exp(-7.5 * dt);
      this.flightSpeed = lerp(this.flightSpeed, spd, blend);
      this.climbRate = lerp(this.climbRate, clamp(climb, -40, 40), blend);
      this.yawRate = lerp(this.yawRate, clamp(yr, -3.5, 3.5), blend);
      const targetBank = clamp(-lat * 0.0042 - yr * 0.24, -0.34, 0.34);
      const targetPitch = clamp(fwd * 0.0026 + climb * 0.014, -0.24, 0.24);
      this.bankVisual = lerp(this.bankVisual, targetBank, 1 - exp(-6.2 * dt));
      this.pitchVisual = lerp(this.pitchVisual, targetPitch, 1 - exp(-6.2 * dt));
    } else if (dt > 0) {
      const decay = exp(-8 * dt);
      this.flightSpeed *= decay;
      this.climbRate *= decay;
      this.yawRate *= decay;
      this.bankVisual *= decay;
      this.pitchVisual *= decay;
    }
    this._kinPrev = { air, yaw: this.yaw, alt };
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
    if (this.laserMark && op.time >= this.laserMark.until) this.laserMark = null;
    // A map cursor or a different camera is not an airborne SPOT.
    const watching = !this.sight || this.sight.linked;
    // Update EW interference from active enemy rocket/EW batteries and rear sectors.
    if (watching && this.fleet && !op.finished && this.span < 650 && this.channel !== "ISR") {
      let ew = 0;
      for (const site of op.storm?.sites ?? []) {
        if (site.destroyed != null) continue;
        const d = distance([this.x, this.z], [site.x, site.z]);
        if (d < 460) ew = max(ew, 1 - smoothstep(120, 460, d));
      }
      if (this.x < 1750) ew = max(ew, (1 - smoothstep(900, 1750, this.x)) * 0.55);
      this.ewStrength = op.stage && jammed(op, this) ? ew * 0.18 : ew;
    } else {
      this.ewStrength = 0;
    }
    // Tick tactical drone pool batteries and recharge parked/RTB airframes.
    if (this.fleet && !op.finished) {
      for (let i = 0; i < this.fleet.length; i++) {
        const u = this.fleet[i];
        if (u.status === "down") {
          u.cooldown = max(0, u.cooldown - 1);
          if (u.cooldown === 0) {
            u.status = "ready";
            u.battery = 100;
          }
        } else if (u.status === "rtb") {
          u.battery = min(100, u.battery + 3.4);
          if (u.battery >= 99.5) u.status = "ready";
        } else if (u.status === "ready") {
          u.battery = min(100, u.battery + 2.2);
        } else if (u.status === "active" && watching && this.span < 650 && this.channel !== "ISR" && !this.offline && !this.inbound) {
          const lowFlight = this.altitudeMode === "low" || (this.altitudeMode === "auto" && this.altitude < safeAltitude);
          const climbStrain = this.escape > (this.previousEscape ?? this.escape) + 0.005 ? 0.24 : 0;
          const drain = (lowFlight ? 0.78 : 0.3) + climbStrain + this.ewStrength * 0.65;
          u.battery = max(0, u.battery - drain);
          if (u.battery <= 0) {
            u.status = "rtb";
            if (!this.swapDrone()) {
              u.status = "active";
              this.replace();
              downlink(this, op);
            }
          }
        }
      }
    }
    if (this.fleet && !this.inbound && this.currentUnit.status !== "active") {
      if (this.currentUnit.status === "ready") this.currentUnit.status = "active";
      else this.swapDrone();
    }
    if ((op.combined && this.flight) || this.offline || this.channel === "ISR" || this.channel === "MAP") {
      this.riskDanger = false;
      return;
    }
    if (this.returnFlight) {
      const f = this.returnFlight;
      if (op.finished) f.remaining = 1;
      f.remaining--;
      this.approach(0);
      if (!f.remaining) {
        this.returnFlight = null;
        this.escape = this.previousEscape = this.lift = this.altitudeMode === "low" ? 0 : 1;
      }
      return;
    }
    if (op.finished || !watching) {
      this.attacker = null;
      this.exposure = 0;
      this.riskDanger = false;
      return;
    }
    const eye = this.aircraft;
    const forcedHigh = this.altitudeMode === "high";
    const forcedLow = this.altitudeMode === "low";
    const low = !forcedHigh && (forcedLow || this.span * 0.82 * sin(this.basePitch) < safeAltitude);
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
        if (!forcedLow && this.altitude >= safeAltitude) continue;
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
    this.riskDanger = danger;
    this.previousEscape = this.escape;
    if (forcedHigh) this.escape = clamp(this.escape + 1 / 3, 0, 1);
    else if (forcedLow) this.escape = clamp(this.escape - 1 / 3, 0, 1);
    else this.escape = clamp(this.escape + (danger ? 1 / climbTime : -1 / 9), 0, 1);
    this.lift = this.escape;
    // Crossfire directly over a column can outrun the climb.
    const delta = this.attacker ? (nearby >= 2 ? 4 : forcedLow ? 1.5 : 1) : -3;
    this.exposure = clamp(this.exposure + delta, 0, exposureLimit);
    if (this.exposure === exposureLimit) {
      if (this.currentUnit) {
        this.currentUnit.status = "down";
        this.currentUnit.battery = 0;
        this.currentUnit.cooldown = 42;
        if (this.swapDrone()) return;
      }
      this.replace();
      downlink(this, op);
    }
  }
  debug() {
    const {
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
      opticalZoom,
      digitalZoom,
      opticalFactor,
      digitalFactor,
      zoomStage,
      riskState,
      flightSpeed,
      climbRate,
      aircraft,
    } = this;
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
      opticalZoom,
      digitalZoom,
      opticalFactor,
      digitalFactor,
      zoomStage,
      riskState,
      flightSpeed,
      climbRate,
      aircraft,
      channel: this.channel,
      offline: this.offline,
      tracking: this.follow?.side ?? null,
    };
  }
}

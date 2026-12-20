import { basis, basisFromForward, project } from "./camera.js";
import { clamp, lerp } from "./gl-utils.js";
import { sectors, convoyPoint, keys } from "./routes.js";
import { farm } from "./crossroads.js";
import { grounded } from "./sight.js";
import { pose } from "./rig.js";
import { locate } from "./positions.js";
import { height as baseHeight } from "./landscape.js";
import { delays } from "./support.js";

const { sin, cos, atan2, hypot, max, min, PI, tan } = Math;

const CALLSIGNS = [
  "KOWALSKI",
  "NOWAK",
  "MAZUR",
  "WÓJCIK",
  "KAMIŃSKI",
  "LEWANDOWSKI",
  "ZIELIŃSKI",
  "SZYMAŃSKI",
  "WOŹNIAK",
  "DĄBROWSKI",
  "KOZŁOWSKI",
  "JANKOWSKI",
  "KWIATKOWSKI",
  "KACZMAREK",
  "PIOTROWSKI",
  "GRABOWSKI",
];

const RANKS_PL = ["KPR.", "ST. SZER.", "PLUT.", "SZER."];
const RANKS_EN = ["CPL.", "PFC.", "SGT.", "PVT."];

export const OPTIC_MODE_ID = { drone: 0, helmet: 1, vehicle: 2, fpv: 3, op: 4 };

// Raycast a perspective NDC coordinate (u, v in [-1, 1]) onto the terrain heightmap.
export function rayGround(view, floor, u, v) {
  const b = view.basis,
    e = view.eye;
  const lx = u / view.fov[0],
    ly = v / view.fov[1],
    lz = -1;
  const rx = b[0] * lx + b[3] * ly + b[6] * lz;
  const ry = b[1] * lx + b[4] * ly + b[7] * lz;
  const rz = b[2] * lx + b[5] * ly + b[8] * lz;
  const len = hypot(rx, ry, rz) || 1;
  const dx = rx / len,
    dy = ry / len,
    dz = rz / len;
  if (dy > 0.25) return null;
  let prevT = 0.5;
  let prevAbove = e[1] + dy * prevT - floor(e[0] + dx * prevT, e[2] + dz * prevT);
  for (let step = 1; step <= 95; step++) {
    const t = step < 30 ? step * 1.4 : 42 + (step - 30) * 14;
    const px = e[0] + dx * t,
      pz = e[2] + dz * t;
    const above = e[1] + dy * t - floor(px, pz);
    if (above <= 0) {
      let lo = prevT,
        hi = t;
      for (let k = 0; k < 10; k++) {
        const mid = (lo + hi) * 0.5;
        if (e[1] + dy * mid - floor(e[0] + dx * mid, e[2] + dz * mid) > 0) lo = mid;
        else hi = mid;
      }
      const hit = (lo + hi) * 0.5;
      return [e[0] + dx * hit, e[2] + dz * hit];
    }
    prevT = t;
    prevAbove = above;
    if (prevAbove > 400 && dy >= 0) return null;
  }
  return null;
}

function makeFeedCamera({
  eye,
  fwd,
  roll = 0,
  fovDeg = 66,
  width,
  height,
  floor,
  opticMode,
  thermalPalette = 0,
  signal = 1,
  ewStrength = 0,
  magnification = 1,
  excludeTrooperId = null,
  excludeVehicleMotor = null,
  meta = null,
  clipFar = 2200,
}) {
  const ratio = width / max(1, height);
  const fRad = (fovDeg * PI) / 180;
  const fy = 1 / tan(fRad * 0.5);
  const fx = fy / ratio;
  const b = basisFromForward(fwd, roll);
  const fl = hypot(fwd[0], fwd[1], fwd[2]) || 1;
  const lookDist = 42;
  const cx = clamp(eye[0] + (fwd[0] / fl) * lookDist, 10, 5990);
  const cz = clamp(eye[2] + (fwd[2] / fl) * lookDist, 10, 3990);
  const cy = floor(cx, cz);
  const pitch = clamp(-Math.asin(clamp(fwd[1] / fl, -0.95, 0.95)), 0.15, 1.45);
  const yaw = atan2(-fwd[0], -fwd[2]);
  const span = clamp(86 / max(0.7, magnification), 18, 120);
  const view = {
    persp: true,
    eye: [eye[0], eye[1], eye[2]],
    basis: b,
    center: [cx, cy, cz],
    half: [ratio * span * 0.5, span * 0.5],
    fov: [fx, fy],
    clip: [0.24, clipFar],
    magnification,
    opticMode,
  };
  return {
    persp: true,
    view,
    x: cx,
    z: cz,
    yaw,
    pitch,
    span,
    width,
    height,
    ratio,
    floor,
    altitude: max(1, eye[1] - floor(eye[0], eye[2])),
    range: lookDist,
    magnification,
    thermal: thermalPalette > 0,
    thermalPalette,
    signal,
    ewStrength,
    offline: 0,
    inbound: 0,
    channel: meta?.channel ?? "OPTIC",
    live: new Set(),
    reports: new Map(),
    excludeTrooperId,
    excludeVehicleMotor,
    feedMode: meta?.mode ?? "helmet",
    meta,
    screen(x, z, y = floor(x, z)) {
      const [u, v] = project(view, [x, y, z]);
      if (u > 9000) return [-9999, -9999];
      return [((1 + u) * width) / 2, ((1 - v) * height) / 2];
    },
    ground(u, v) {
      return rayGround(view, floor, u, v);
    },
  };
}

export function listHelmetSources(op, field, clock) {
  const list = [];
  for (const g of op.blue) {
    if (!g.to || !g.strength || !g.members || (g.back && !g.boarding)) continue;
    for (let i = 0; i < g.seats; i++) {
      if (g.dead.includes(i)) continue;
      const a = locate(g, i, clock);
      if (!a) continue;
      const inSelected = g.to === op.selected ? 1 : 0;
      const advancing = op.orders[g.to]?.stance === "push" ? 1 : 0;
      const pinned = !!(g.members[i]?.halt || g.members[i]?.shaken > clock);
      const score = inSelected * 200 + advancing * 50 + (a.pace > 0.1 ? 35 : 0) + (pinned ? 0 : 28) - a.x * 0.01;
      list.push({ g, i, a, key: g.to, id: a.id, score });
    }
  }
  list.sort((a, b) => b.score - a.score);
  return list;
}

export function listVehicleSources(op, groups) {
  const list = [];
  for (const col of groups) {
    if (col.g.side !== "blue" || !col.g.strength) continue;
    for (let idx = 0; idx < col.cars.length; idx++) {
      const car = col.cars[idx];
      if (car.absent || car.damage?.disabled) continue;
      const inSelected = col.g.to === op.selected ? 1 : 0;
      const isTank = car.role === "tank" ? 1 : 0;
      const score = inSelected * 200 + isTank * 60 + (col.g.to ? 20 : 0) - car.x * 0.01;
      list.push({ g: col.g, car, idx, key: col.g.to ?? "HQ", id: car.motor, score });
    }
  }
  list.sort((a, b) => b.score - a.score);
  return list;
}

export function listOpPosts(op, field) {
  const posts = [];
  for (const key of keys) {
    const owned = op.orders[key]?.owner === "blue";
    const present = op.blue.some((g) => g.to === key && g.strength && g.members && !g.back);
    if (!owned && !present) continue;
    const isG5 = key === "G5" && op.combined && !field.farmLost;
    const base = sectors[key].at;
    const x = isG5 ? farm.x : base[0] + 34;
    const z = isG5 ? farm.z : base[1] - 18;
    const y = field.height(x, z) + (isG5 ? 8.2 : 6.4);
    const wrecked = op.impacts.some((e) => e.points.some((p) => hypot(p.x - x, p.z - z) < 14));
    const score = (key === op.selected ? 200 : 0) + (owned ? 40 : 10);
    posts.push({ key, id: "OP-" + key, x, y, z, wrecked, score, label: isG5 ? "OP-G5 ROOF" : "OP-" + key });
  }
  posts.sort((a, b) => b.score - a.score);
  return posts;
}

export function fpvPose(fpv, clock, floor) {
  const dur = delays.fpv || 8;
  const origin = fpv.origin ?? [fpv.x + 154, fpv.z + 66];
  const raw = (clock - (fpv.at - dur)) / dur;
  const t = clamp(raw, 0, 1);
  const tNext = clamp(raw + 0.03, 0, 1);
  const posAt = (u) => {
    const x = lerp(origin[0], fpv.x, u);
    const z = lerp(origin[1], fpv.z, u);
    const g = floor(x, z);
    const alt = lerp(34, 1.35, u * u) + 5.5 * sin(PI * u);
    return [x, g + alt, z];
  };
  const eye = posAt(t);
  const target = [fpv.x, floor(fpv.x, fpv.z) + 1.15, fpv.z];
  const ahead = t < 0.94 ? posAt(tNext) : target;
  const fwd = [
    lerp(ahead[0] - eye[0], target[0] - eye[0], 0.55),
    lerp(ahead[1] - eye[1], target[1] - eye[1], 0.55),
    lerp(ahead[2] - eye[2], target[2] - eye[2], 0.55),
  ];
  const dist = hypot(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]);
  const roll = 0.22 * sin(t * PI * 2.2) * (1 - t);
  return { eye, fwd, roll, dist, t, remaining: max(0, fpv.at - clock) };
}

function makeOverwatchCamera({ x, z, span, width, height, floor, meta }) {
  const ratio = width / max(1, height);
  const b = basis(0, 1.24);
  const cy = floor(x, z);
  const half = [span * ratio * 0.5, span * 0.5];
  const view = {
    persp: false,
    basis: b,
    center: [x, cy, z],
    half,
    magnification: 1,
    opticMode: OPTIC_MODE_ID.drone,
  };
  return {
    persp: false,
    view,
    x,
    z,
    yaw: 0,
    pitch: 1.24,
    span,
    width,
    height,
    ratio,
    floor,
    altitude: span * 0.9,
    range: span,
    magnification: 1,
    thermal: false,
    thermalPalette: 0,
    signal: 1,
    ewStrength: 0,
    offline: 0,
    inbound: 0,
    channel: meta?.channel ?? "DRON",
    live: new Set(),
    reports: new Map(),
    feedMode: meta?.mode ?? "overwatch",
    meta,
    screen(px, pz, py = floor(px, pz)) {
      const [u, v] = project(view, [px, py, pz]);
      return [((1 + u) * width) / 2, ((1 - v) * height) / 2];
    },
  };
}

export class OpticsController {
  constructor() {
    this.mode = "drone"; // "drone" | "helmet" | "vehicle" | "fpv" | "op"
    this.sourceId = null;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.opticZoom = 1;
    this.thermalPalette = 1; // default White-Hot for APC Thermal
    this.pipOpen = true;
    this.pipMode = "auto"; // "auto" | "helmet" | "vehicle" | "fpv" | "op"
    this.opticPipMode = "drone"; // "drone" | "map"
    this.signalLossUntil = 0;
    this.signalLossReason = "";
    this.lastPose = null;
    this.lastFpvAt = 0;
    this.prevModeBeforeFpv = "drone";
  }

  reset() {
    this.mode = "drone";
    this.sourceId = null;
    this.lookYaw = 0;
    this.lookPitch = 0;
    this.opticZoom = 1;
    this.thermalPalette = 1;
    this.signalLossUntil = 0;
    this.signalLossReason = "";
    this.lastPose = null;
    this.lastFpvAt = 0;
  }

  setMode(mode, sourceId = null) {
    if (!["drone", "helmet", "vehicle", "fpv", "op"].includes(mode)) return;
    if (mode !== this.mode) {
      if (mode === "fpv" && this.mode !== "fpv") this.prevModeBeforeFpv = this.mode;
      this.mode = mode;
      this.sourceId = sourceId;
      this.lookYaw = 0;
      this.lookPitch = 0;
      this.opticZoom = mode === "vehicle" ? 1.5 : 1;
      this.signalLossUntil = 0;
    } else if (sourceId != null) {
      this.sourceId = sourceId;
      this.lookYaw = 0;
      this.lookPitch = 0;
    }
  }

  cyclePalette() {
    this.thermalPalette = (this.thermalPalette + 1) % 4;
    return this.thermalPalette;
  }

  togglePiP() {
    this.pipOpen = !this.pipOpen;
    return this.pipOpen;
  }

  cyclePiPMode() {
    if (this.mode !== "drone") {
      this.opticPipMode = this.opticPipMode === "drone" ? "map" : "drone";
      return this.opticPipMode;
    }
    const order = ["auto", "helmet", "vehicle", "op"];
    this.pipMode = order[(order.indexOf(this.pipMode) + 1) % order.length];
    return this.pipMode;
  }

  pan(dx, dy) {
    // Only remote-slewed optics (BTR/Tank turret & OP Mast gimbal) can be panned by the commander.
    if (this.mode !== "vehicle" && this.mode !== "op") return;
    const sens = 0.0042 / max(1, this.opticZoom * 0.75);
    this.lookYaw -= dx * sens;
    this.lookPitch = clamp(this.lookPitch - dy * sens, -0.48, 0.44);
  }

  zoomBy(factor) {
    if (this.mode !== "vehicle" && this.mode !== "op") return;
    const maxZ = this.mode === "op" ? 5.0 : 4.2;
    this.opticZoom = clamp(this.opticZoom * factor, 1, maxZ);
  }

  cycleSource(delta, op, groups, field) {
    const clock = op.time + op.fraction;
    if (this.mode === "helmet") {
      const list = listHelmetSources(op, field, clock);
      if (!list.length) return false;
      const cur = list.findIndex((x) => x.id === this.sourceId);
      const nextIdx = ((cur < 0 ? 0 : cur) + delta + list.length) % list.length;
      this.sourceId = list[nextIdx].id;
      this.lookYaw = this.lookPitch = 0;
      return true;
    }
    if (this.mode === "vehicle") {
      const list = listVehicleSources(op, groups);
      if (!list.length) return false;
      const cur = list.findIndex((x) => x.id === this.sourceId);
      const nextIdx = ((cur < 0 ? 0 : cur) + delta + list.length) % list.length;
      this.sourceId = list[nextIdx].id;
      this.lookYaw = this.lookPitch = 0;
      return true;
    }
    if (this.mode === "op") {
      const list = listOpPosts(op, field).filter((p) => !p.wrecked);
      if (!list.length) return false;
      const cur = list.findIndex((x) => x.id === this.sourceId);
      const nextIdx = ((cur < 0 ? 0 : cur) + delta + list.length) % list.length;
      this.sourceId = list[nextIdx].id;
      this.lookYaw = this.lookPitch = 0;
      return true;
    }
    return false;
  }

  resolve(op, drone, groups, field, time, lang = "en", overrideMode = null, overrideW = null, overrideH = null) {
    const mode = overrideMode ?? this.mode;
    if (mode === "drone") return null;
    const floor = field?.height ?? baseHeight;
    const width = overrideW ?? drone.width;
    const height = overrideH ?? drone.height;
    const clock = op.time + op.fraction;
    const isMain = overrideMode == null;

    if (mode === "fpv") {
      if (op.fpv) {
        this.lastFpvAt = op.fpv.at;
        const p = fpvPose(op.fpv, clock, floor);
        const sig = clamp(0.92 - 0.32 * p.t * p.t - (drone.ewStrength ?? 0) * 0.18, 0.25, 0.96);
        const cam = makeFeedCamera({
          eye: p.eye,
          fwd: p.fwd,
          roll: p.roll,
          fovDeg: 78,
          width,
          height,
          floor,
          opticMode: OPTIC_MODE_ID.fpv,
          thermalPalette: 0,
          signal: sig,
          ewStrength: 0.18 + 0.3 * p.t * p.t,
          magnification: 1,
          meta: {
            mode: "fpv",
            channel: "FPV-LIVE",
            callsign: op.fpv.lock ? "FPV LOCK" : "FPV STRIKE",
            sector: op.fpv.key,
            dist: Math.round(p.dist),
            eta: p.remaining.toFixed(1),
            locked: !!op.fpv.lock,
            count: 1,
            index: 1,
          },
        });
        if (isMain) this.lastPose = cam;
        return cam;
      }
      if (isMain && this.lastPose && this.lastFpvAt > 0 && clock - this.lastFpvAt < 1.6) {
        return {
          ...this.lastPose,
          signal: 0.04,
          ewStrength: 0.95,
          meta: { ...this.lastPose.meta, lost: true, lostReason: lang === "pl" ? "UDERZENIE · BRAK SYGNAŁU" : "IMPACT · NO SIGNAL" },
        };
      }
      if (isMain) this.setMode(this.prevModeBeforeFpv === "fpv" ? "drone" : this.prevModeBeforeFpv);
      return null;
    }

    if (mode === "helmet") {
      const list = listHelmetSources(op, field, clock);
      if (!list.length) {
        if (isMain) this.setMode("drone");
        return null;
      }
      let idx = isMain && this.sourceId != null ? list.findIndex((x) => x.id === this.sourceId) : 0;
      if (idx < 0) {
        if (isMain && this.lastPose && this.signalLossUntil === 0) {
          this.signalLossUntil = time + 1.5;
          this.signalLossReason = lang === "pl" ? "BRAK SYGNAŁU · RANNY" : "NO SIGNAL · CASUALTY";
        }
        if (isMain && time < this.signalLossUntil && this.lastPose) {
          return {
            ...this.lastPose,
            signal: 0.05,
            ewStrength: 0.9,
            meta: { ...this.lastPose.meta, lost: true, lostReason: this.signalLossReason },
          };
        }
        this.signalLossUntil = 0;
        idx = 0;
      }
      const pick = list[idx];
      if (isMain) this.sourceId = pick.id;
      const ga = grounded(pick.a, field);
      const joints = pose(ga, ga.shock, clock);
      const head = joints[2];
      // Physically fixed to the soldier's helmet — follows his real gaze and head scan.
      const glance = (ga.scan || 0) + 0.12 * sin(ga.phase * 0.39 + pick.id);
      const baseYaw = ga.dir + glance;
      const bob = ga.pace * 0.045 * sin(ga.phase * 2);
      // Visceral damped concussion jolt when heavy artillery/bombs/rockets detonate nearby.
      let blastPitch = 0,
        blastRoll = 0;
      for (let k = op.impacts.length - 1; k >= 0; k--) {
        const imp = op.impacts[k];
        const age = clock - imp.time;
        if (age > 0.52) break;
        if (age < 0) continue;
        const p0 = imp.points[0];
        if (!p0) continue;
        const dist = hypot(p0.x - head[0], p0.z - head[2]);
        if (dist > 145) continue;
        const env = Math.exp(-age * 7.5) * Math.min(1, 36 / Math.max(10, dist));
        blastPitch += env * 0.085 * sin(age * 46 + k);
        blastRoll += env * 0.11 * cos(age * 38 + k * 3);
      }
      const pitch = clamp(-0.075 - ga.kneel * 0.055 + blastPitch, -0.45, 0.35);
      const fx = cos(baseYaw) * cos(pitch),
        fy = sin(pitch),
        fz = -sin(baseYaw) * cos(pitch);
      const eye = [
        head[0] + fx * 0.26,
        head[1] + 0.18 + ga.kneel * 0.26 + bob,
        head[2] + fz * 0.26,
      ];
      const roll = ga.pace * 0.032 * sin(ga.phase) + blastRoll;
      const ranks = lang === "pl" ? RANKS_PL : RANKS_EN;
      const callsign = ranks[pick.id % ranks.length] + " " + CALLSIGNS[pick.id % CALLSIGNS.length];
      const suppressed = !!(pick.g.members[pick.i]?.halt || pick.g.members[pick.i]?.shaken > clock);
      const cam = makeFeedCamera({
        eye,
        fwd: [fx, fy, fz],
        roll,
        fovDeg: 72,
        width,
        height,
        floor,
        opticMode: OPTIC_MODE_ID.helmet,
        thermalPalette: 0,
        signal: suppressed ? 0.72 : 0.94,
        ewStrength: 0,
        magnification: 1,
        excludeTrooperId: pick.id,
        meta: {
          mode: "helmet",
          channel: "CAM-" + String((pick.id % 99) + 1).padStart(2, "0"),
          callsign,
          sector: pick.key,
          stance: suppressed ? (lang === "pl" ? "POD OGNIEM" : "PINNED") : ga.pace > 0.1 ? (lang === "pl" ? "RUCH" : "MOVING") : (lang === "pl" ? "OSŁONA" : "COVER"),
          count: list.length,
          index: idx + 1,
        },
      });
      cam.live = drone.live;
      cam.reports = drone.reports;
      if (isMain) this.lastPose = cam;
      return cam;
    }

    if (mode === "vehicle") {
      const list = listVehicleSources(op, groups);
      if (!list.length) {
        if (isMain) this.setMode("drone");
        return null;
      }
      let idx = isMain && this.sourceId != null ? list.findIndex((x) => x.id === this.sourceId) : 0;
      if (idx < 0) idx = 0;
      const pick = list[idx];
      if (isMain) this.sourceId = pick.id;
      const car = pick.car;
      // Turret azimuth in world coordinates + user gunner traverse
      const baseAz = car.yaw + (car.bearing ?? 0) + (isMain ? this.lookYaw : 0);
      const pitch = clamp(-0.045 + (isMain ? this.lookPitch : 0), -0.42, 0.36);
      const fx = cos(baseAz) * cos(pitch),
        fy = sin(pitch),
        fz = -sin(baseAz) * cos(pitch);
      const baseY = floor(car.x, car.z);
      const eyeH = car.role === "tank" ? 3.1 : 3.05;
      const eye = [car.x + fx * 0.95, baseY + eyeH, car.z + fz * 0.95];
      const zoom = isMain ? this.opticZoom : 1.5;
      const pal = isMain ? this.thermalPalette : 1;
      const kindLbl = car.role === "tank" ? (lang === "pl" ? "CZOŁG" : "MBT") : car.role === "flak" ? (lang === "pl" ? "OPL" : "SAM") : car.role === "truck" ? "LOGI" : "BTR";
      const palName = ["DAY", "FLIR W-HOT", "FLIR B-HOT", "NVG"][pal] ?? "FLIR";
      const cam = makeFeedCamera({
        eye,
        fwd: [fx, fy, fz],
        roll: 0,
        fovDeg: 48 / zoom,
        width,
        height,
        floor,
        opticMode: OPTIC_MODE_ID.vehicle,
        thermalPalette: pal,
        signal: 0.98,
        ewStrength: 0,
        magnification: zoom,
        excludeVehicleMotor: car.motor,
        meta: {
          mode: "vehicle",
          channel: kindLbl + "-" + ((car.serial ?? idx) % 9 + 1),
          callsign: kindLbl + " " + palName,
          sector: pick.key,
          zoom: zoom.toFixed(1) + "×",
          palette: palName,
          speed: Math.round((car.speed ?? 0) * 3.6) + " km/h",
          count: list.length,
          index: idx + 1,
        },
      });
      cam.live = drone.live;
      cam.reports = drone.reports;
      if (isMain) this.lastPose = cam;
      return cam;
    }

    if (mode === "op") {
      const list = listOpPosts(op, field).filter((p) => !p.wrecked);
      if (!list.length) {
        if (isMain) this.setMode("drone");
        return null;
      }
      let idx = isMain && this.sourceId != null ? list.findIndex((x) => x.id === this.sourceId) : 0;
      if (idx < 0) idx = 0;
      const pick = list[idx];
      if (isMain) this.sourceId = pick.id;
      const az = PI + (isMain ? this.lookYaw : 0);
      const pitch = clamp(-0.11 + (isMain ? this.lookPitch : 0), -0.55, 0.35);
      const fx = cos(az) * cos(pitch),
        fy = sin(pitch),
        fz = -sin(az) * cos(pitch);
      const zoom = isMain ? this.opticZoom : 1.4;
      const cam = makeFeedCamera({
        eye: [pick.x, pick.y, pick.z],
        fwd: [fx, fy, fz],
        roll: 0,
        fovDeg: 52 / zoom,
        width,
        height,
        floor,
        opticMode: OPTIC_MODE_ID.op,
        thermalPalette: isMain && drone.thermal ? 1 : 0,
        signal: 1,
        ewStrength: 0,
        magnification: zoom,
        meta: {
          mode: "op",
          channel: pick.id,
          callsign: pick.label,
          sector: pick.key,
          zoom: zoom.toFixed(1) + "×",
          count: list.length,
          index: idx + 1,
        },
      });
      cam.live = drone.live;
      cam.reports = drone.reports;
      if (isMain) this.lastPose = cam;
      return cam;
    }
    return null;
  }

  resolvePiP(op, drone, groups, field, time, lang = "en") {
    if (!this.pipOpen) return null;
    if (this.mode !== "drone") {
      const pose = this.lastPose;
      if (!pose?.view?.eye) return null;
      const eye = pose.view.eye,
        b = pose.view.basis;
      const fx = -b[6],
        fz = -b[8];
      const fovRad = 2 * Math.atan(1 / max(0.3, pose.view.fov?.[0] ?? 1.2));
      const span = this.mode === "helmet" ? 92 : this.mode === "op" ? 155 : 120;
      const isMap = this.opticPipMode === "map";
      const floor = field?.height ?? baseHeight;
      const cam = makeOverwatchCamera({
        x: eye[0],
        z: eye[2],
        span,
        width: 320,
        height: 180,
        floor,
        meta: {
          mode: isMap ? "minimap" : "overwatch",
          channel: isMap ? (lang === "pl" ? "MAPA" : "MAP") : lang === "pl" ? "DRON" : "DRONE",
          sector: pose.meta?.sector ?? op.selected,
          callsign: pose.meta?.callsign ?? pose.meta?.channel ?? "",
          targetX: eye[0],
          targetZ: eye[2],
          fwdX: fx,
          fwdZ: fz,
          fovRad,
          range: span,
          opticMode: this.mode,
        },
      });
      cam.live = drone.live;
      cam.reports = drone.reports;
      return cam;
    }
    if (op.fpv) return this.resolve(op, drone, groups, field, time, lang, "fpv", 320, 180);
    const wanted = this.pipMode === "auto" ? "helmet" : this.pipMode;
    return (
      this.resolve(op, drone, groups, field, time, lang, wanted, 320, 180) ??
      this.resolve(op, drone, groups, field, time, lang, "vehicle", 320, 180) ??
      this.resolve(op, drone, groups, field, time, lang, "op", 320, 180)
    );
  }
}

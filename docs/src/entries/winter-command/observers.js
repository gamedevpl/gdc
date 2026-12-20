import { cellAt, sectors, keys, convoyPoint, hq } from "./routes.js";
import { scanned, patrolRadius, patrolTime } from "./support.js";

// The observer network belongs to the player. Switching cameras must never
// consume a simulation action or change a replay's outcome.
export function localFeed(op, key) {
  return (
    !!key &&
    (op.orders[key]?.owner === "blue" || op.blue.some((g) => g.to === key && g.strength && g.members && !g.back))
  );
}

// The map cursor cannot relocate the SPOT fleet. A close feed belongs to
// a local post, the convoy it escorts or HQ. Remote scouting needs V.
export function station(cam, op) {
  if (!cam.fleet && !op.combined) return [cam.x, cam.z];
  const key = cellAt([cam.x, cam.z]);
  const near = (x, z) => (cam.x - x) ** 2 + (cam.z - z) ** 2 < patrolRadius ** 2;
  if (near(...hq)) return hq;
  if (localFeed(op, key) && near(...sectors[key].at)) return sectors[key].at;
  for (const g of op.blue) {
    if (!g.to || g.wait || !g.strength) continue;
    for (let i = 0; i < Math.ceil(g.seats / 8); i++) {
      if (g.lostCars?.includes(i) || g.driveDamage?.[i]?.disabled) continue;
      const { x, z } = convoyPoint(g, op.fraction, i);
      if (near(x, z)) return [x, z];
    }
  }
  return null;
}

export function linkCamera(cam, op) {
  if (!op.combined || cam.inbound) return;
  if (cam.flight && cam.channel) {
    // Do not sample intermediate sectors during the animated handover.
    cam.attacker = null;
    return;
  }
  const point = [cam.x, cam.z],
    key = cellAt(point);
  const channel = cam.span >= 650 ? "MAP" : scanned(op, point) ? "ISR" : localFeed(op, key) ? key : "HQ";
  const feeds = (cam.feeds ??= new Map());
  if (channel === key) {
    cam.views ??= new Map();
    cam.views.set(key, {
      point,
      span: cam.span,
      yaw: cam.yaw,
      pitch: cam.basePitch,
      lift: cam.lift,
      trim: cam.trim ?? 0,
    });
  }
  if (channel !== cam.channel) {
    if (cam.channel && !cam.offline && cam.channel !== "IN")
      feeds.set(cam.channel, { at: op.time, exposure: cam.exposure });
    cam.channel = channel;
    const prev = feeds.get(channel);
    const elapsed = prev ? Math.max(0, op.time - prev.at) : 0;
    cam.exposure = prev ? Math.max(0, prev.exposure - 3 * elapsed) : 0;
    cam.attacker = null;
    // Keep the current framing until the next simulated climb or descent.
    cam.previousEscape = cam.escape = cam.lift;
  }
  cam.offline = Math.max(0, (feeds.get(channel)?.until ?? 0) - op.time);
  if (cam.offline || channel === "ISR") {
    cam.exposure = 0;
    cam.attacker = null;
    cam.previousEscape = cam.escape = cam.lift = 1;
  }
}

export function downlink(cam, op) {
  if (!op.combined && !cam.feeds) return;
  cam.feeds ??= new Map();
  if (cam.channel && cam.channel !== "MAP" && cam.channel !== "IN")
    cam.feeds.set(cam.channel, { at: op.time, exposure: 0, until: op.time + cam.inbound });
  cam.channel = "IN";
  cam.offline = 0;
}

export function sectorDroneStatus(cam, op, key) {
  if (!key || !sectors[key]) {
    return { state: "blind", wait: 0, isrLeft: 0, hasFeed: false, active: false };
  }
  const hasLocal = localFeed(op, key);
  const wait = Math.max(0, (cam?.feeds?.get(key)?.until ?? 0) - op.time);
  const isrActive = scanned(op, sectors[key].center) || scanned(op, sectors[key].at);
  const isrLeft = isrActive && op.scout ? Math.max(0, Math.ceil(op.scout.at + patrolTime - op.time)) : 0;
  const active = !!cam && cam.span < 650 && cam.channel === key && !cam.inbound && !cam.offline;
  if (hasLocal && wait > 0) {
    return { state: "offline", wait: Math.ceil(wait), isrLeft, hasFeed: true, active: false };
  }
  if (hasLocal) {
    if (active && cam.attacker) {
      return { state: "underFire", wait: 0, isrLeft, hasFeed: true, active: true };
    }
    const savedLift = cam?.views?.get(key)?.lift ?? 0;
    const savedExp = cam?.feeds?.get(key)?.exposure ?? 0;
    if (
      (active && (cam.riskState === "climbing" || cam.riskState === "standoff" || cam.lift > 0.16)) ||
      (!active && (savedLift > 0.35 || savedExp > 2))
    ) {
      return { state: "climbing", wait: 0, isrLeft, hasFeed: true, active };
    }
    return { state: "live", wait: 0, isrLeft, hasFeed: true, active };
  }
  if (isrActive) {
    return { state: "isr", wait: 0, isrLeft, hasFeed: true, active: cam?.channel === "ISR" };
  }
  return { state: "blind", wait: 0, isrLeft: 0, hasFeed: false, active: false };
}

// Draw and hit-test the exact same projected locations at all map rotations.
export function feedPins(cam, op) {
  if (!op.combined || cam.span < 650) return [];
  const pins = [];
  const compact = (cam.height * 440) / cam.span < 65;
  for (const key of keys) {
    if (!localFeed(op, key) || (compact && key !== op.selected)) continue;
    const [u, v] = sectors[key].center;
    const [x, y] = cam.screen(u + 157, v - 148);
    const wait = Math.max(0, (cam.feeds?.get(key)?.until ?? 0) - op.time);
    const status = sectorDroneStatus(cam, op, key);
    pins.push({ key, x, y, wait, state: status.state, selected: key === op.selected });
  }
  return pins;
}
export function tune(cam, key) {
  const view = cam.views?.get(key);
  cam.fly(view?.point ?? sectors[key].at, view?.span ?? 118);
  if (view && cam.flight) {
    cam.flight.initialLift = cam.lift;
    cam.flight.restore = view;
  }
}

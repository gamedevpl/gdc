import { eta, convoyPoint, roadPoint } from "./routes.js";

// Predict the expensive unloading routes in a worker. The actual tick
// remains authoritative if an intervening order, hit or roadblock changes it.
const forecasts = new WeakMap();
export function nearParking(g, tolerance = 0) {
  return (
    !g.drive ||
    g.drive.frames.every((path, i) => {
      const spot = roadPoint(g, 1, i),
        actual = path.at(-1);
      return Math.hypot(spot.x - actual.x, spot.z - actual.z) <= (tolerance || (actual.stop ? 18 : 14));
    })
  );
}
export function forecastKey(op, g, claimed) {
  const cars = Array.from({ length: Math.ceil(g.seats / 8) }, (_, i) => convoyPoint(g, 0, i));
  return JSON.stringify([
    op.time,
    op.combined.actions.length,
    g.side,
    g.id,
    g.seats,
    g.slot,
    g.to,
    g.evacuate,
    cars,
    claimed,
    op.impacts.length,
    op.wrecks.length,
    op.combined.works,
  ]);
}
export function prepareArrival(op, g, claimed, calculate) {
  const forecast = forecasts.get(op);
  if (!forecast) return calculate();
  const key = forecastKey(op, g, claimed);
  if (forecast.capture) {
    calculate();
    forecast.result.push({ key, members: structuredClone(g.members) });
    return;
  }
  const plan = forecast.result.find((p) => p.key === key);
  if (!plan) return calculate();
  g.members = plan.members;
  forecast.used++;
}
export function predict(op) {
  const result = [];
  forecasts.set(op, { capture: true, result });
  op.advance(1 - op.fraction);
  return result;
}
export function arrivalPlanner(create) {
  let worker,
    disabled = false,
    last,
    orders,
    busy = false;
  function stop() {
    worker?.terminate();
    worker = null;
    busy = false;
    last = orders = null;
  }
  function prepare(op, field) {
    if (disabled || busy || !op.combined || !op.running || op.fraction > 0.72) return;
    const count = op.combined.actions.length;
    if (last === op.time && orders === count) return;
    last = op.time;
    orders = count;
    if (!op.forces.some((g) => g.to && g.strength && !g.members && !g.back && eta(g) === 1 && nearParking(g))) return;
    if (!forecasts.has(op)) forecasts.set(op, { result: [], used: 0 });
    const forecast = forecasts.get(op);
    forecast.result = [];
    const time = op.time;
    function failed(e) {
      e?.preventDefault();
      stop();
      disabled = true;
    }
    try {
      worker ??= create();
      busy = true;
      worker.onerror = failed;
      worker.onmessage = ({ data }) => {
        busy = false;
        if (op.time === time && op.combined.actions.length === count) forecast.result = data;
      };
      // Keep the exact parked footprint, including hulls hit after parking.
      const lean = {
        ...op,
        trails: [],
        scuffs: [],
        falls: [],
        combined: { ...op.combined, tracks: [], history: [], log: [] },
      };
      worker.postMessage({ op: lean, parked: field.parked, wrecks: field.wrecks });
    } catch {
      failed();
    }
  }
  return { prepare, stop, used: (op) => forecasts.get(op)?.used ?? 0 };
}

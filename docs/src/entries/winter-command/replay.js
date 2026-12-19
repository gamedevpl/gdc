import { Operation } from "./operation.js";
import { Road } from "./routes.js";
import { groundFor } from "./navigation.js";

// Time in the log is simulation time, independent of frame rate or camera.
export function playTo(op, actions, cursor, end, tick) {
  const advance = (t) => op.advance(t - op.time - op.fraction, tick);
  while (cursor < actions.length && actions[cursor].t <= end) {
    const a = actions[cursor++];
    advance(a.t);
    op.split = a.split;
    if (!op.command(a.type, a.key, a.value)) throw new Error("Cannot replay " + a.type + " at " + a.t);
  }
  advance(end);
  return cursor;
}
export function simulate(actions, until, { stage = 0 } = {}) {
  const op = new Operation({ combined: true, stage });
  op.command("start");
  const cursor = playTo(op, actions, 0, until);
  return { op, cursor };
}
export function checkpoint({ op, cursor }) {
  const field = groundFor(op.impacts);
  return { op, cursor, parked: field.parked, wrecks: field.wrecks };
}
export function restore({ op, cursor, parked, wrecks }) {
  if (op instanceof Operation) return { op, cursor };
  Object.setPrototypeOf(op, Operation.prototype);
  const field = groundFor(op.impacts);
  field.now = op.time;
  field.configure(op.combined);
  if (parked) {
    field.parked = parked;
    field.wrecks = wrecks;
  } else for (const w of [...op.storm.sites, ...op.wrecks]) field.wreck(w);
  for (const g of op.forces) {
    for (const road of [g.route, g.transfer?.route, g.priorRoad]) if (road) Object.setPrototypeOf(road, Road.prototype);
    if (!parked && g.to && g.members && (!g.back || g.boarding)) field.park(g);
  }
  return { op, cursor };
}

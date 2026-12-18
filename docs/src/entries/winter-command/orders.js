import { convoyPoint, routeOf, leadGap, Road, sectors } from "./routes.js";
import { cancelReturn } from "./positions.js";

// A dispatch belongs to the actual platoons that received it. Later
// reinforcements in the same sector must not be sent back with them.
export function dispatch(op, groups, from, to, kind = "move") {
  const order = { id: ++op.sequence, from, to, kind, stance: op.orders[to].stance, original: op.orders[from]?.stance };
  for (const g of groups) {
    // Diverting a column on the road must not send it back through HQ.
    g.priorRoad = kind === "move" && from && !g.members ? routeOf(g) : null;
    g.dispatch = order;
  }
}
export function pendingOrder(op, key) {
  let last;
  for (const g of op.blue) {
    const d = g.dispatch;
    if (g.strength && d && (d.to === key || d.from === key) && (!last || last.id < d.id)) last = d;
  }
  return last;
}
export function resumePost(op, g) {
  cancelReturn(g, op.time + op.fraction, op.impacts);
  g.transfer = null;
  g.back = false;
  g.boarding = 0;
}
export function cancelOrder(op, key) {
  const order = pendingOrder(op, key);
  if (!order) return false;
  const { from, to, kind } = order;
  for (const g of op.blue) {
    if (g.dispatch !== order) continue;
    g.dispatch = null;
    if (!g.strength || kind === "stance") continue;
    if (g.boarding) resumePost(op, g);
    else if (kind === "recall") {
      g.back = false;
      g.members = null;
      g.arrived = null;
    } else if (!from) op.withdraw(g);
    else {
      // Return along the cleared leg rather than shortcutting the front.
      const current = convoyPoint(g, op.fraction);
      const old = routeOf(g);
      const nose = Math.max(0, g.position - leadGap(g, g.position));
      const prefix = old.prefix(nose);
      const returnPath = old.points.filter((p, i) => old.ends[i] > g.start && old.ends[i] < nose).reverse();
      const onward = g.priorRoad
        ? g.priorRoad.points.filter((_, i) => g.priorRoad.ends[i] > g.start)
        : [sectors[from].at];
      const route = new Road([...prefix, [current.x, current.z], ...returnPath, old.at(g.start), ...onward]);
      g.priorRoad = null;
      op.depart(g, { key: from, start: new Road(prefix).length, route }, op.fraction);
    }
  }
  op.orders[to].stance = order.stance;
  if (from) op.orders[from].stance = order.original;
  op.selected = from ?? to;
  op.split = false;
  op.event("cancel", to);
  return true;
}

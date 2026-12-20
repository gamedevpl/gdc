import { locate } from "./positions.js";
import { missions, lastImpact, gunship, fixedWing } from "./ordnance.js";
import { airbornePose } from "./flight-path.js";
import { focus } from "./dispatch-view.js";
import { smoothstep } from "./gl-utils.js";

// The observer selects a sector and frames real events. It issues no
// orders, advances no clocks and never follows an unreported enemy.
export function manual(state) {
  if (!state.director) return;
  state.director = null;
  if (!state.drone.inbound) state.drone.cancel();
}
export function watch(state, wall) {
  const { drone, director: d } = state;
  const op = drone.picture ?? state.op;
  if (!d || op.finished || drone.inbound || state.mode !== "normal" || state.help) return;
  const now = op.time + op.fraction;
  if (drone.opening && now < 354) return;
  if (now >= d.next && wall >= d.dwell) {
    const jobs = [
      ...missions(op)
        .filter((k) => k !== "scout")
        .map((k) => op[k]),
      op.incoming,
      ...(op.storm?.strikes ?? []),
    ].filter(Boolean);
    const imminence = (j) => j.at - now - (j.kind === "heli" ? 6 : 0);
    const job = jobs
      .filter((j) => imminence(j) <= 4 && lastImpact(j) >= now)
      .sort((a, b) => imminence(a) - imminence(b))[0];
    const hit = op.impacts.findLast((e) => now - e.time < 3);
    const active = op.blue.filter(
      (g) => g.to && g.strength && g.members && !g.back && op.orders[g.to].activity?.at === op.time,
    );
    const urgency = (g) => {
      const a = op.orders[g.to].activity;
      return (
        (g.to === op.selected ? -3 : 0) +
        (a.counter ? 10 : 0) +
        Math.min(7, a.moving) +
        (op.fire.some((f) => f.key === g.to) ? 5 : 0)
      );
    };
    const contact = active.sort((a, b) => urgency(b) - urgency(a))[0];
    const key = job?.key ?? hit?.key ?? contact?.to;
    d.next = now + 1;
    if (!key) return;
    d.dwell = wall + 3200;
    d.next = job ? Math.max(now + 4, lastImpact(job) + 1.85) : now + 5.4;
    state.op.command("select", key);
    d.job = job;
    if (job) {
      const size = { heli: 94, mortar: 52, rockets: 109, air: 136, fpv: 36 }[job.kind] ?? 82;
      drone.fly([job.x, job.z], Math.max(size, (size * 1.1) / drone.ratio));
    } else if (hit) {
      const p = hit.points[0];
      drone.fly([p.x, p.z], 49);
    } else if (op.combined && contact) {
      const helper = contact.members.findIndex((m) => m.tending === op.time);
      const runner = contact.members.findIndex((m) => m.lowUntil > now || m.signalAt === op.time);
      const a = locate(contact, helper >= 0 ? helper : runner >= 0 ? runner : 0, now);
      if (a?.ready && (helper >= 0 || runner >= 0)) drone.fly([a.x, a.z], helper >= 0 ? 14 : 22);
      else focus(op, drone, key, true);
    } else focus(op, drone, key, true);
    if (drone.flight) drone.flight.observe = true;
  }
  if (!d.job || (drone.flight && !drone.flight.observe)) return;
  if (d.job.red && d.job !== op.incoming && !op.storm?.strikes.includes(d.job)) {
    d.job = null;
    return;
  }
  const j = d.job;
  let x = j.x,
    z = j.z;
  if (j.kind === "heli" || j.kind === "air") {
    const jet = j.kind === "air";
    const t = now - j.at,
      p = airbornePose(j, jet ? fixedWing(j, now) : gunship(j, t)),
      weight = jet
        ? 0.87 * (1 - smoothstep(-3.2, -0.25, t))
        : 0.86 - 0.53 * smoothstep(-4.3, -0.65, t) + 0.25 * Math.sin(Math.PI * smoothstep(1, 6, t));
    const offset = (p.y - (drone.floor?.(p.x, p.z) ?? p.y - p.h)) / Math.tan(drone.pitch);
    x += (p.x - x - offset * Math.sin(drone.yaw)) * weight;
    z += (p.z - z - offset * Math.cos(drone.yaw)) * weight;
  }
  if (drone.flight) drone.flight.point = [x, z];
  else if (now <= lastImpact(j) + 2) {
    drone.x = x;
    drone.z = z;
  }
}

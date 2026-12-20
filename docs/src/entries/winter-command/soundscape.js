import { redSoldier } from "./actor-id.js";
import { smoothstep } from "./gl-utils.js";

// A slowly shifting crosswind darkens upwind reports. Only a long
// path through blowing snow should soften a shot's leading edge.
export function weatherSpace(pos, point, ear, time, snow) {
  if (!point || !ear || pos.distance <= 18) return;
  const x = point[0] - ear[0],
    z = point[2] - ear[2];
  const heading = 0.62 + 0.58 * Math.sin(time * 0.061);
  const upwind = (x * Math.cos(heading) + z * Math.sin(heading)) / Math.max(1, Math.hypot(x, z));
  const path = smoothstep(18, 255, pos.distance);
  const gust = 0.5 + 0.5 * Math.sin(time * 0.83);
  const loss = path * (snow * (0.29 + 0.12 * gust) + 0.085 * upwind * (1 + gust));
  pos.cutoff *= 1 - loss;
  pos.gain *= 1 - loss * 0.52;
  pos.send *= 1 - snow * path * 0.37;
}

const separation = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// All timers below use the audio clock. No simulation or ammunition state
// is changed. Only observed events and living friendly voices reach here.
export function createSoundscape(play, distance) {
  const magazines = new Map(),
    next = new Map();
  let now, lang, allies, local, lastContact;
  function reset() {
    magazines.clear();
    next.clear();
    lastContact = -Infinity;
  }
  reset();

  function ready(kind) {
    return now >= (next.get(kind) ?? -Infinity);
  }
  function speak(kind, point, delay = 0) {
    if (!local || !ready("voice") || !ready(kind) || distance(point) > 32) return;
    if (play(kind + "-" + lang, point, kind === "warning" ? 0.88 : 0.76, 1, delay, true)) {
      next.set("voice", now + delay + 5.2);
      next.set(kind, now + (kind === "contact" ? 22 : 13));
    }
  }
  function tick(time, cam, optic, rate, snow, changed, density = 0) {
    now = time;
    lang = cam?.lang === "pl" ? "pl" : "en";
    allies = cam?.allies ?? [];
    local = rate === 1 && optic !== 2 && !cam?.lost;
    if (changed || !local) magazines.clear();
    if (changed) {
      next.delete("ambience");
      next.delete("wind");
    }
    if (
      snow > 0.08 &&
      ready("wind") &&
      play("gust", null, (optic === 2 ? 0.016 : 0.096) * snow, 0.87 + 0.19 * Math.random())
    ) {
      next.set("wind", now + 4.4 + Math.random() * 5.6);
    }
    if ((cam?.warActive ?? true) && ready("ambience")) {
      const amount = optic === 2 ? 0.053 : optic === 1 ? 0.137 : 0.163;
      const level = (amount * (0.77 + 0.34 * Math.random())) / Math.sqrt(1 + density);
      const played = play("horizon-bed", null, level, 0.82 + 0.19 * Math.random());
      next.set("ambience", now + (played ? 4.75 + Math.random() * 4.6 : 0.35));
    }
    for (const [id, m] of magazines) {
      if (now - m.at > 9) {
        magazines.delete(id);
        continue;
      }
      if (m.count < m.limit || now - m.at < 0.55 || now - m.at > 1.3) continue;
      magazines.delete(id);
      const soldier = allies.find((a) => a.id === id);
      if (!soldier || soldier.injured || distance(soldier.point) > 18 || !ready("magazine")) continue;
      play("reload", soldier.point, 0.39, 0.95 + 0.11 * Math.random());
      speak("mag", soldier.point);
      next.set("magazine", now + 2.4);
    }
  }
  function shot(shot, d, side) {
    if (!local || shot.vehicle || !shot.contact || d > 32) return;
    const p = shot.pos;
    if (side === "blue") {
      if (now - lastContact > 8 && !shot.contact.suppressive) speak("contact", p, 0.27);
      lastContact = now;
      if (d < 18) {
        const m = magazines.get(shot.id) ?? { count: 0, limit: shot.mg ? 28 : 16 };
        m.count++;
        m.at = now;
        magazines.set(shot.id, m);
      }
    }
    if (d > 13) return;
    if (ready("mechanism")) {
      play("action", p, 0.14, 0.96 + Math.random() * 0.16, 0.046);
      next.set("mechanism", now + 0.16);
    }
    if (ready("case")) {
      const floor = [p[0] + 0.37, p[1] - 0.59, p[2] + 0.2];
      play("brass", floor, 0.089, 0.92 + Math.random() * 0.23, 0.21 + Math.random() * 0.14);
      next.set("case", now + 0.39);
    }
  }
  function warn(pos) {
    if (!local || !ready("voice") || !ready("warning") || distance(pos) > 65) return;
    let nearest,
      best = 32;
    for (const a of allies) {
      if (a.injured || separation(a.point, pos) > 43) continue;
      const d = distance(a.point);
      if (d < best) {
        best = d;
        nearest = a.point;
      }
    }
    if (nearest) speak("warning", nearest);
  }
  function wound(e) {
    if (!local || !e.wounded || e.lethal || e.target == null || redSoldier(e.target)) return;
    magazines.delete(e.target);
    if (ready("voice")) speak("wounded", e.to, 0.085);
    else if (ready("effort") && distance(e.to) < 12) {
      play("effort", e.to, 0.31, 0.98, 0.05);
      next.set("effort", now + 3);
    }
  }
  function flinch(eye) {
    if (!local || !ready("breath") || !ready("voice")) return;
    play("breath", eye, 0.15, 0.94 + Math.random() * 0.11, 0.23);
    next.set("breath", now + 4.4);
  }
  return { reset, tick, shot, warn, wound, flinch };
}

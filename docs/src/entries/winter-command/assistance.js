import { smoothstep } from "./gl-utils.js";
const { hypot, abs, atan2, cos, sin } = Math;

// Two nearby soldiers pinned by the same burst can use the interruption
// to pull the forward man back. Only live members participate.
export function assist(entries, field, now, reserve, trails) {
  // A conscious helper can drag a casualty before dressing the wound.
  const helpers = entries.filter((e) => e.standing && e.m.tending === now);
  for (const a of entries) {
    if (!a.standing || !a.m.injury || a.m.injury.care !== 1 || a.g.back) continue;
    const b = helpers.find((e) => e.g === a.g && e.m.aidPoint?.[0] === a.old.x && e.m.aidPoint[2] === a.old.z);
    if (!b) continue;
    const gap = hypot(a.old.x - b.old.x, a.old.z - b.old.z);
    if (gap < 0.65) continue;
    const dx = (b.old.x - a.old.x) / gap,
      dz = (b.old.z - a.old.z) / gap;
    const aimedBack = dx * (a.g.side === "blue" ? 1 : -1) > 0.25;
    if (!aimedBack) continue;
    let clear = true;
    for (let d = 0; d < gap + 1.7; d += 0.16) {
      const x = a.old.x + d * dx,
        z = a.old.z + d * dz;
      if (
        field.blocked(x, z) ||
        abs(field.height(x, z) - field.height(a.old.x, a.old.z)) > 0.36 ||
        entries.some((e) => e !== a && e !== b && e.old && hypot(e.old.x - x, e.old.z - z) < 0.59)
      ) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    const action = { at: now, x: a.old.x, z: a.old.z, dx, dz, gap };
    a.m.pull = { ...action, patient: true, partner: b.i };
    b.m.pull = { ...action, patient: false, partner: a.i };
    move(a, b, action);
    field.combined.stats.recovered++;
  }
  const stopped = entries.filter(
    (e) => e.standing && e.m.halt && (!e.old.settled || e.m.pull?.at === now - 1) && e.old.ready && !e.g.back,
  );
  for (const a of stopped) {
    const b = stopped.find((e) => e.g === a.g && e.i === a.m.pull?.partner);
    if (!b || b.m.pull?.partner !== a.i || a.m.pull.at !== now - 1) continue;
    if (a.m.pull.patient) move(a, b, a.m.pull);
  }
  for (const a of stopped) {
    if (!fresh(a)) continue;
    const sign = a.g.side === "blue" ? 1 : -1;
    for (const b of stopped) {
      if (a.g !== b.g || !fresh(b) || (b.old.x - a.old.x) * sign < 0.32) continue;
      const x = a.old.x,
        z = a.old.z;
      const gap = hypot(b.old.x - x, b.old.z - z);
      if (gap < 0.68 || gap > 1.46) continue;
      const dx = (b.old.x - x) / gap,
        dz = (b.old.z - z) / gap;
      let clear = true;
      for (let d = -0.68; d < gap + 1.68; d += 0.17) {
        const u = x + dx * d,
          v = z + dz * d;
        if (
          field.blocked(u, v) ||
          abs(field.height(u, v) - field.height(x, z)) > 0.43 ||
          entries.some((e) => e !== a && e !== b && e.old && hypot(e.old.x - u, e.old.z - v) < 0.5)
        ) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      const action = { at: now, x, z, dx, dz, gap };
      a.m.pull = { ...action, patient: true, partner: b.i };
      b.m.pull = { ...action, patient: false, partner: a.i };
      move(a, b, action);
      break;
    }
  }
  function fresh(e) {
    const shock = e.m.shock;
    return (
      !e.m.injury &&
      !e.motion.pull &&
      shock?.force > 0.52 &&
      shock.start > now - 1 &&
      shock.start + shock.hold > now + 1.62
    );
  }
  function move(a, b, p) {
    const { x, z, dx, dz, gap } = p;
    const dir = atan2(dz, -dx);
    for (const e of [a, b]) {
      const motion = e.motion;
      motion.steps = 10;
      motion.pull = e.m.pull;
      for (let j = 0; j <= 10; j++) {
        const t = now + j / 10 - p.at;
        const drag = 1.62 * smoothstep(0.43, 1.71, t);
        const length = drag + (e === a ? 0 : gap + (1.01 - gap) * smoothstep(0, 0.39, t));
        const turn = smoothstep(0, 0.43, t) * atan2(sin(dir - e.old.dir), cos(dir - e.old.dir));
        const q = { x: x + length * dx, z: z + length * dz, dir: e.old.dir + turn };
        motion.frames[j] = q;
        if (j % 3 === 0) reserve({ ...q, id: e.old.id });
        if (e === a && j && t > 0.43 && t < 1.73) trails.push([q.x, q.z, dir, 2, now + j / 10, e.old.id]);
      }
    }
  }
}

// Once down, the hips slide on the snow with the boots trailing. Blend
// from the walking rig on both ends so a hit can still release this pose.
export function casualty(j, a, time) {
  const { dx, dz, at } = a.pull;
  const t = time - at,
    w = a.stumble;
  const p = (u, v, r) => {
    const x = a.x + dx * u - dz * r,
      z = a.z + dz * u + dx * r;
    return [x, Math.max(a.floor(x, z) + 0.07, a.base + v), z];
  };
  const dj = [p(0, 0.18, 0), p(0.43, 0.45, 0), p(0.58, 0.61, 0.03)];
  for (const s of [-1, 1]) {
    const slide = 0.055 * sin(7 * t + s);
    dj.push(
      p(0, 0.18, s * 0.11),
      p(-0.34, 0.38 + slide, s * 0.19),
      p(-0.76 + slide, 0.11, s * 0.15),
      p(0.44, 0.44, s * 0.187),
      p(0.23, 0.26, s * 0.3),
      p(0.02, 0.36, s * 0.16),
    );
  }
  return j.map((q, i) => q.map((v, k) => v + (dj[i][k] - v) * w));
}

import { redSoldier } from "./actor-id.js";
import { getTreeBins } from "./blowdown.js";
import { nearRoad, worldGeometry } from "./landscape.js";
import { nearTrench } from "./trench.js";
import { smoothstep } from "./gl-utils.js";

export const infantryClips = [
  "carbine-a",
  "carbine-b",
  "machine",
  "autogun",
  "report",
  "pines",
  "plain",
  "flyby",
  "hit-snow",
  "hit-earth",
  "hit-wood",
  "hit-stone",
  "hit-steel",
  "hit-gear",
];

// Use the same tree bins and fall radii as blowdown. No full forest scan per shot.
export function canopy(field, [x, , z]) {
  if (!field?.damage?.forest) return 0;
  const { trees } = worldGeometry();
  const bins = getTreeBins(trees);
  const a = Math.floor(x / 32),
    b = Math.floor(z / 32);
  let count = 0;
  for (let i = a - 1; i <= a + 1; i++) {
    for (let j = b - 1; j <= b + 1; j++) {
      const ids = bins.get(i + 65536 * j);
      if (!ids) continue;
      for (const id of ids) {
        const [u, , v, h] = trees[id];
        const d2 = (u - x) ** 2 + (v - z) ** 2;
        if (d2 >= 1024 || field.hasImpactNear(u, v, 10 - 0.14 * h)) continue;
        count += 1 - d2 / 1024;
      }
    }
  }
  return smoothstep(1.5, 9.5, count);
}

export function strikeMaterial(e, field, sight) {
  // Hull hits and high explosive shells have dedicated events.
  if (!e || e.hit || e.he || e.rocket) return;
  const [x, y, z] = e.to;
  if (sight && !sight.sees({ x, z }, 1.2)) return;
  if (e.lethal || e.wounded) return "gear";
  const surface = field.materialAt?.(x, y, z);
  if (surface) return surface;
  // A missed round can end in mid-air at the end of the tracer.
  if (y - field.height(x, z) > 0.2) return;
  return nearRoad(x, z, 4) || nearTrench(x, z) || field.hasImpactNear?.(x, z, 4) ? "earth" : "snow";
}

export function infantrySpace(base, optic, profile, rate) {
  const d = base.distance;
  const { woods, echo, hit, vehicle } = profile;
  const cabin = optic === 2;
  const reach = profile.speech ? 18 : hit ? 12 : vehicle ? 41 : 24;
  const gain = (1 + (d / reach) ** 1.7) ** (hit ? -0.61 : -0.435);
  const foliage = woods * smoothstep(8, 118, d);
  const cutoff = (790 + 15600 / (1 + (d / 61) ** 1.36)) * (1 - 0.54 * foliage);
  return {
    distance: d,
    gain: gain * (cabin ? 0.57 : 1) * (1 - 0.34 * foliage),
    pan: base.pan * (echo ? 0.36 : 1),
    cutoff: Math.min(cutoff, cabin ? 1600 : echo ? 5400 : 15500),
    send: echo ? 0 : (0.13 + 0.13 * smoothstep(20, 200, d)) * (1 - 0.52 * woods),
    delay: Math.min(d / 343, 1.65) / rate,
  };
}

export function createSmallArms(play, loaded, detail) {
  let lastReflection = -Infinity;
  const seen = new Set(),
    lastHit = new Map(),
    fastFire = new Map();
  function remember(key) {
    if (seen.has(key)) return false;
    seen.add(key);
    if (seen.size > 768) seen.delete(seen.values().next().value);
    return true;
  }
  function discharge(shot, distance, field, listenerWoods, now, rate) {
    if (!remember("f" + shot.at + ":" + shot.id)) return;
    if (rate > 1) {
      if (now - (fastFire.get(shot.id) ?? -Infinity) < 0.12) return;
      fastFire.set(shot.id, now);
    }
    const vehicle = !!shot.vehicle;
    const seed = Math.abs(Math.round((shot.contact?.at ?? Number(shot.at)) * 1429) + (Number(shot.id) || 0) * 67) || 0;
    const pitch = 0.93 + 0.014 * (seed % 11);
    const woods = 0.66 * canopy(field, shot.pos) + 0.34 * listenerWoods;
    const far = smoothstep(52, 180, distance);
    const side = shot.contact?.side ?? (redSoldier(shot.id) ? "red" : "blue");
    const profile = { woods, vehicle, side };
    // Offset the change of perspective across a section, so a zoom never switches every rifle at once.
    const distant = !vehicle && loaded("report") && far > ((seed % 29) + 0.5) / 29;
    const clip = vehicle ? "autogun" : distant ? "report" : shot.mg ? "machine" : seed % 2 ? "carbine-a" : "carbine-b";
    const fallback = vehicle ? "cannon" : shot.mg ? "mg" : "rifle";
    const level = (vehicle ? 1.08 : shot.mg ? 0.97 : 0.84) * (rate > 1 ? 0.66 : 1);
    const speed = pitch * (distant && shot.mg ? 0.82 : 1);
    const voice = play(loaded(clip) ? clip : fallback, shot.pos, level, speed, profile, distance < 95);
    if (voice) detail?.shot(shot, distance, side);
    // One shared stereo tail per cluster of shots, crossfaded at the forest edge.
    if (!voice || now - lastReflection < (rate === 1 ? 0.19 : 0.33)) return;
    lastReflection = now;
    const reflection = { ...profile, echo: true };
    const gain = level * (0.48 + 0.23 * far);
    const tailPitch = pitch * (vehicle ? 0.72 : 1);
    if (woods < 0.96) play("plain", shot.pos, gain * Math.sqrt(1 - woods), tailPitch, reflection);
    if (woods > 0.04) play("pines", shot.pos, 1.14 * gain * Math.sqrt(woods), tailPitch, reflection);
  }
  function contact(e, distance, field, sight, now, rate) {
    if (!e || rate > 1 || distance > 105 || !remember("h" + e.at + ":" + e.id)) return;
    const mat = strikeMaterial(e, field, sight);
    if (!mat || (mat === "gear" && distance > 43)) return;
    if (now - (lastHit.get(mat) ?? -Infinity) < (mat === "gear" ? 0.05 : 0.08)) return;
    lastHit.set(mat, now);
    const pitch = 0.87 + (Math.floor(e.at * 479) % 17) * 0.016;
    const level = (mat === "gear" ? 0.84 : mat === "snow" ? 0.54 : 0.62) * (e.vehicle ? 1.35 : 1);
    if (mat === "gear") detail?.wound(e);
    play("hit-" + mat, e.to, level, pitch, { hit: true, woods: 0 }, distance < 32);
  }
  return {
    discharge,
    contact,
    reset() {
      seen.clear();
      lastHit.clear();
      fastFire.clear();
      lastReflection = -Infinity;
    },
  };
}

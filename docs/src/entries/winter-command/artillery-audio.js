import { smoothstep } from "./gl-utils.js";
import { shellDelay } from "./battery.js";

export const battleClips = ["gun-close", "gun-far", "impact-1", "impact-2", "ridge", "shell-pass", "debris", "front"];

// The laser shortens the mission. Keep the report after the order on both clocks.
export function batteryTime(job, i) {
  const lead = job.red ? 20.5 : shellDelay(job.laser) - 1.5;
  return job.at + i - lead;
}

// The terminal trajectory also drives the moving whistle's stereo position.
export function shellPath(point, sign, t) {
  return [point[0] + sign * (105 * t + 14 * t * t), point[1] + 178 * t + 26 * t * t, point[2] - 22 * t];
}

// The tactical mix compresses very long travel times. The distant report
// retains its low mids, even when the close crack is no longer audible.
export function blastSpace(pos, optic, layer, rate) {
  const d = pos.distance;
  const cabin = optic === 2;
  const echo = layer === "echo";
  const pass = layer === "pass";
  const distanceGain = (1 + (d / (pass ? 64 : 105)) ** 1.55) ** -0.37;
  const cutoff = 440 + 14600 / (1 + (d / 154) ** 1.34);
  return {
    distance: d,
    gain: distanceGain * (cabin ? 0.6 : 1),
    pan: pos.pan * (echo ? 0.28 : 0.94),
    cutoff: Math.min(echo ? 2200 : 15000, cabin ? Math.min(1750, cutoff * 0.55) : cutoff),
    send: echo ? 0 : 0.07 + 0.19 * smoothstep(25, 480, d),
    delay: Math.min(d / 343, 1.65) / rate,
  };
}

// One report per discharge or hit. Subsequent rounds share the lingering
// outdoor return during rapid ripples instead of multiplying the entire tail.
export function createReports(emit, loaded) {
  let lastEcho = -Infinity;
  function report(type, point, distance, seed, clock, rate, optic, scale = 1) {
    const pitch = 0.92 + 0.038 * (seed % 5);
    const gun = type === "gun",
      tank = type === "tank";
    const far = smoothstep(120, 970, distance);
    const punch = gun ? "gun-close" : tank ? "cannon" : seed % 2 ? "impact-1" : "impact-2";
    const volume = scale * (rate > 1 ? 0.68 : 1);
    const layer = (name, gain, speed = pitch, after = 0, kind = type) =>
      emit(name, point, gain * volume, speed, after, kind);
    const farMix = loaded("gun-far") ? far * (gun ? 1 : 0.78) : 0;
    if (farMix < 1) {
      const sample = loaded(punch) ? punch : gun ? "battery" : "blast";
      layer(sample, (tank ? 0.72 : gun ? 1.3 : 1.58) * (1 - farMix), pitch * (tank ? 0.8 : 1));
    }
    if (farMix > 0) layer("gun-far", (tank ? 1.08 : gun ? 2.45 : 1.97) * farMix, pitch * (gun ? 1 : 0.89));
    if (type === "armour" && distance < 240 && rate === 1) {
      // A late steel strike cuts through the blast after the initial pressure hit.
      layer("metal", 0.67 * (1 - smoothstep(75, 240, distance)), pitch * 0.76, 0.24, "detail");
    }
    if (distance < 175 && !gun && rate === 1) {
      layer("thump", (tank ? 0.28 : 0.56) * (1 - smoothstep(55, 175, distance)), pitch, 0.027, "detail");
      if (!tank && distance < 110) {
        if (optic === 2) layer("hullPing", 0.56, pitch, 0.045, "detail");
        else layer(loaded("debris") ? "debris" : "grit", optic === 1 ? 0.42 : 0.25, 1.1 * pitch, 0.17, "detail");
      }
    }
    if (clock - lastEcho >= (tank ? 1.1 : 0.62) * rate) {
      lastEcho = clock;
      const gain = (tank ? 0.25 : gun ? 0.51 : 0.63) + 0.44 * far;
      layer(loaded("ridge") ? "ridge" : "tail", gain, 0.97 * pitch, 0.14 + 0.035 * (seed % 4), "echo");
    }
  }
  return {
    report,
    reset: () => {
      lastEcho = -Infinity;
    },
  };
}

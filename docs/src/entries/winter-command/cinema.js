import { sectors } from "./routes.js";
import { clamp } from "./gl-utils.js";

const { cos, sin, max, min, PI } = Math;

// Build a deterministic 4-cut highlight reel from real events recorded during the battle.
export function buildHighlights(op, lang = "en") {
  const pl = lang === "pl";
  const now = op.time;
  const minT = Math.min(345, op.combined?.actions?.[0]?.t ?? 345);
  const span = Math.max(8, now - minT);
  const cuts = [];

  // 1. Hottest infantry fight or opening breach via Helmet Cam
  const firstHit = op.impacts.find((e) => e.time >= minT + 4);
  const cut1Start = clamp((firstHit?.time ?? minT + 6) - 2.4, minT, max(minT, now - 5.5));
  const cut1Key = firstHit?.key ?? op.selected ?? "F2";
  cuts.push({
    start: cut1Start,
    duration: min(5.5, max(3.5, now - cut1Start)),
    feed: "helmet",
    key: cut1Key,
    title: pl ? `SZTURM PIECHOTY · ${cut1Key}` : `INFANTRY BREACH · ${cut1Key}`,
  });

  // 2. FPV Nose-Cam if launched, else BTR Thermal FLIR engagement / wreck
  const fpvAction = op.combined?.actions?.find((a) => a.type === "fpv");
  const wreck = op.wrecks.find((w) => w.at >= minT + 5) ?? op.wrecks.at(-1);
  if (fpvAction && fpvAction.t + 2 < now) {
    cuts.push({
      start: clamp(fpvAction.t + 0.5, minT, max(minT, now - 5.5)),
      duration: 6.2,
      feed: "fpv",
      key: fpvAction.key ?? cut1Key,
      title: pl ? `ATAK FPV · ${fpvAction.key ?? cut1Key}` : `FPV STRIKE · ${fpvAction.key ?? cut1Key}`,
    });
  } else {
    const t2 = clamp((wreck?.at ?? minT + span * 0.42) - 2.6, minT, max(minT, now - 5.2));
    const k2 = wreck?.key ?? op.selected ?? "F2";
    cuts.push({
      start: t2,
      duration: min(5.4, max(3.5, now - t2)),
      feed: "vehicle",
      key: k2,
      palette: 1,
      title: pl ? `OGIEŃ Z BTR FLIR · ${k2}` : `BTR THERMAL ENGAGEMENT · ${k2}`,
    });
  }

  // 3. Biggest barrage / impact panorama from OP Mast
  const heavyHit =
    [...op.impacts].sort((a, b) => (b.points?.length ?? 0) - (a.points?.length ?? 0))[0] ?? op.impacts.at(-1);
  const t3 = clamp((heavyHit?.time ?? minT + span * 0.68) - 1.8, minT, max(minT, now - 5.0));
  const k3 = heavyHit?.key ?? op.selected ?? "F2";
  cuts.push({
    start: t3,
    duration: min(5.4, max(3.5, now - t3)),
    feed: "op",
    key: k3,
    title: pl ? `NAWAŁA OGNIOWA · OP-${k3}` : `FIRE SUPPORT · OP-${k3}`,
  });

  // 4. Low cinematic Free-Cam dolly orbit across the decisive sector
  const t4 = clamp(now - 6.2, minT, max(minT, now - 4.0));
  const k4 = heavyHit?.key ?? wreck?.key ?? op.selected ?? "F2";
  const focusPt = heavyHit?.points?.[0]
    ? [heavyHit.points[0].x, heavyHit.points[0].z]
    : wreck
      ? [wreck.x, wreck.z]
      : sectors[k4]?.at ?? sectors.F2.at;
  cuts.push({
    start: t4,
    duration: min(6.0, max(3.8, now - t4)),
    feed: "free",
    key: k4,
    orbit: { x: focusPt[0], z: focusPt[1], radius: 38, alt: 13.5, startYaw: 0.45, sweep: 0.85 },
    title: pl ? `PRZELOT NAD POLEM WALKI · ${k4}` : `BATTLEFIELD DOLLY · ${k4}`,
  });

  return cuts;
}

// Compute smooth orbital Free-Cam pose for highlight dolly cuts.
export function dollyPose(orbit, progress, floor) {
  const u = clamp(progress, 0, 1);
  const ang = orbit.startYaw + orbit.sweep * u;
  const ex = clamp(orbit.x + cos(ang) * orbit.radius, 35, 5965);
  const ez = clamp(orbit.z + sin(ang) * orbit.radius, 35, 3965);
  const ey = floor(ex, ez) + orbit.alt * (1 - 0.18 * u);
  const ty = floor(orbit.x, orbit.z) + 2.4;
  const dx = orbit.x - ex,
    dy = ty - ey,
    dz = orbit.z - ez;
  const horiz = Math.hypot(dx, dz) || 1;
  return {
    pos: [ex, ey, ez],
    yaw: Math.atan2(-dz, dx),
    pitch: clamp(Math.atan2(dy, horiz), -0.95, 0.45),
    fov: 54 - 6 * u,
  };
}

// Observer-side military VHF radio chatter strip driven strictly by real simulation events.
export class RadioChatter {
  constructor() {
    this.lines = [];
    this.seen = new Set();
    this.lastSquall = false;
    this.lastDusk = false;
    this.lastFlirAt = -99;
  }

  reset() {
    this.lines.length = 0;
    this.seen.clear();
    this.lastSquall = false;
    this.lastDusk = false;
    this.lastFlirAt = -99;
  }

  push(callsign, textPl, textEn, now, urgent = false) {
    this.lines.push({ callsign, textPl, textEn, at: now, urgent });
    if (this.lines.length > 3) this.lines.shift();
  }

  sync(op, drone, now, onCue) {
    if (!op) return;
    const c = op.combined;
    // Sync discrete battle log events
    for (const ev of c?.log ?? []) {
      const key = `${ev.time}:${ev.type}:${ev.key}`;
      if (this.seen.has(key)) continue;
      this.seen.add(key);
      if (op.time - ev.time > 3) continue;
      const map = {
        blue: [ev.key, `Sektor ${ev.key} zdobyty!`, `Sector ${ev.key} secured!`, false],
        lostSector: [ev.key, `Tracimy ${ev.key}!`, `Losing ${ev.key}!`, true],
        bailout: ["BTR", `Załoga opuszcza wóz w ${ev.key}`, `Crew bailing out at ${ev.key}`, true],
        intercepted: ["OPL", `Przechwycono nalot nad ${ev.key}`, `Intercepted strike over ${ev.key}`, false],
        denied: ["WRE", `Obrona wroga odrzuciła nalot (${ev.key})`, `Enemy AA denied strike (${ev.key})`, true],
        delivered: ["LOGI", `Zaopatrzenie dotarło do ${ev.key} (+6)`, `Resupply arrived at ${ev.key} (+6)`, false],
        repaired: ["REMONT", `Naprawiono pojazd w ${ev.key}`, `Vehicle repaired in ${ev.key}`, false],
        dug: [ev.key, `Umocnienia gotowe w ${ev.key}`, `Fieldworks dug in ${ev.key}`, false],
        bridge: ["G5", `Przeprawa w G5 pod ostrzałem!`, `G5 river crossing hit!`, true],
        regroup: [ev.key, `Przegrupowanie oddziału w ${ev.key}`, `Squad regrouping in ${ev.key}`, false],
      };
      const entry = map[ev.type];
      if (entry) {
        this.push(entry[0], entry[1], entry[2], now, entry[3]);
        onCue?.(entry[3] ? 0.78 : 1.04);
      }
    }
    // Weather transitions (squall & dusk)
    const squall = (c?.snow ?? 0) > 0.25;
    if (squall && !this.lastSquall) {
      this.push("METEO", "Nadciąga zawieja śnieżna — przełącz na FLIR", "Snow squall closing in — switch to FLIR", now, true);
      onCue?.(0.92);
    }
    this.lastSquall = squall;
    const dusk = (c?.light ?? 1) < 0.78;
    if (dusk && !this.lastDusk) {
      this.push("METEO", "Zapada zmierzch polarny — reflektory i FLIR aktywne", "Polar dusk falling — headlamps & FLIR active", now, false);
      onCue?.(0.96);
    }
    this.lastDusk = dusk;
    // Live FLIR spotting announcement (rate-limited)
    if (drone?.flirSpots?.length && now - this.lastFlirAt > 14000) {
      const s = drone.flirSpots[0];
      this.lastFlirAt = now;
      this.push("FLIR", `Wykryto cel w termowizji (${s.key})`, `Thermal contact spotted (${s.key})`, now, false);
      onCue?.(1.12);
    }
    // Expire old lines after 6.8 s
    this.lines = this.lines.filter((l) => now - l.at < 6800);
  }

  active(now, lang) {
    return this.lines
      .filter((l) => now - l.at < 6800)
      .slice(-2)
      .map((l) => ({
        callsign: l.callsign,
        text: lang === "pl" ? l.textPl : l.textEn,
        urgent: l.urgent,
        fade: clamp(1 - (now - l.at - 5200) / 1600, 0, 1),
      }));
  }
}

// In-browser WebM clip recorder (up to 15 s) capturing the live 3D canvas.
export class ClipRecorder {
  constructor(canvas, maxSeconds = 15) {
    this.canvas = canvas;
    this.maxSeconds = maxSeconds;
    this.recorder = null;
    this.chunks = [];
    this.startedAt = 0;
    this.savedAt = 0;
    this.supported = typeof MediaRecorder !== "undefined" && typeof canvas?.captureStream === "function";
  }

  get active() {
    return this.recorder?.state === "recording";
  }

  get elapsed() {
    return this.active ? (performance.now() - this.startedAt) / 1000 : 0;
  }

  toggle() {
    if (this.active) {
      this.stop();
      return false;
    }
    return this.start();
  }

  start() {
    if (!this.supported || this.active) return false;
    try {
      const stream = this.canvas.captureStream(30);
      const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((t) =>
        MediaRecorder.isTypeSupported(t),
      );
      this.chunks = [];
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6_000_000 } : undefined);
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      rec.onstop = () => {
        const tracks = stream.getTracks();
        for (const t of tracks) t.stop();
        if (!this.chunks.length) return;
        const blob = new Blob(this.chunks, { type: mime || "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `winter-command-${new Date().toISOString().slice(11, 19).replace(/:/g, "")}.webm`;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        this.savedAt = performance.now();
        this.chunks = [];
      };
      rec.start(250);
      this.recorder = rec;
      this.startedAt = performance.now();
      return true;
    } catch {
      this.recorder = null;
      return false;
    }
  }

  tick() {
    if (this.active && this.elapsed >= this.maxSeconds) this.stop();
  }

  stop() {
    try {
      if (this.recorder && this.recorder.state !== "inactive") this.recorder.stop();
    } catch {}
  }

  dispose() {
    this.stop();
    this.recorder = null;
  }
}

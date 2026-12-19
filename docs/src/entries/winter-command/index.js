import { arrivalPlanner } from "./arrival-planner.js";
import { playTo, restore, simulate } from "./replay.js";
import { fieldOrders } from "./theatre.js";
import { watch, manual } from "./director.js";
import { missions, heavy } from "./ordnance.js";
import { focus, report } from "./dispatch-view.js";
import { resolution } from "./resolution.js";
import { Operation, sectors, keys, limits, goal } from "./operation.js";
import { linkCamera } from "./observers.js";
import { Drone } from "./drone.js";
import { aerial } from "./aerial.js";
import { columns, forces } from "./sector.js";
import { observe } from "./intelligence.js";
import { groundFor } from "./navigation.js";
import { overview } from "./command-map.js";
import { telemetry } from "./recon.js";
import { gestures } from "./gestures.js";
import { ready } from "./support.js";
import { canLoad, loads } from "./battery.js";
import { mountHud } from "./hud.js";
import { createWinterAudio } from "./audio.js";
import { OpticsController } from "./optics.js";
import { createWebGpuOptics } from "./wgpu-optics.js";
import { buildHighlights, dollyPose, RadioChatter, ClipRecorder } from "./cinema.js";

const next = (values, v) => values[(values.indexOf(v) + 1) % values.length];
export function createEntry(gl, host) {
  const quality = resolution();
  const sound = createWinterAudio(host.audio);
  const radio = new RadioChatter();
  const freeHeld = new Set();
  const state = {};
  let world, hud, controller, previous, time, lastBlast, style, wgpuOptics, recorder;
  let pipTick = 0;
  function close() {
    Object.assign(state, { mode: "normal", target: null, hover: null, help: false, directions: false, failedUntil: 0 });
  }
  const createWorker = () => new Worker(new URL("./replay-worker.js", import.meta.url), { type: "module" });
  const planner = arrivalPlanner(createWorker);
  let worker;
  function cancelReplay() {
    planner.stop();
    worker?.terminate();
    worker = null;
    state.pendingReplay = false;
    state.replay = null;
  }
  function replay(until) {
    const original = state.op;
    if (!original.combined || !original.finished || state.pendingReplay) return;
    const actions = original.combined.actions;
    state.pendingReplay = true;
    const begin = (snapshot) => {
      if (!state.pendingReplay || original !== state.op) return;
      cancelReplay();
      const { op, cursor } = restore(snapshot);
      close();
      state.op = op;
      state.replay = { cursor, actions, original };
      const drone = (state.drone = new Drone({}));
      op.rate = 1;
      op.command("select", actions[cursor - 1]?.key ?? "F2");
      focus(op, drone, op.selected, true);
      state.director = { next: op.time + 2, dwell: 0 };
      lastBlast = op.impacts.length;
      sound.reset();
      if (host.isPaused()) document.getElementById("pauseBtn")?.click();
    };
    const local = () => {
      if (!state.pendingReplay || original !== state.op) return;
      worker?.terminate();
      begin(simulate(actions, until));
    };
    try {
      worker = createWorker();
      worker.onmessage = (e) => begin(e.data);
      worker.onerror = (e) => {
        e.preventDefault();
        local();
      };
      worker.postMessage({ actions, until });
    } catch {
      local();
    }
  }
  function endReplay() {
    if (state.highlights) return stopHighlights();
    state.op = state.replay.original;
    state.director = null;
    cancelReplay();
    close();
    sound.reset();
    lastBlast = state.op.impacts.length;
  }
  function loadHighlightCut(hl, idx) {
    const cut = hl.cuts[idx];
    if (!cut) return stopHighlights();
    const { op, cursor } = simulate(hl.actions, cut.start);
    hl.idx = idx;
    hl.cutElapsed = 0;
    hl.cut = cut;
    state.op = op;
    state.replay = { cursor, actions: hl.actions, original: hl.original };
    op.rate = 1;
    op.command("select", cut.key);
    const field = groundFor(op.impacts);
    const groups = columns(op);
    if (cut.feed === "free") {
      state.optics.setMode("free", null, state.drone, field.height);
      const p = dollyPose(cut.orbit, 0, field.height);
      state.optics.freePos = p.pos;
      state.optics.freeYaw = p.yaw;
      state.optics.freePitch = p.pitch;
      state.optics.freeFov = p.fov;
    } else if (cut.feed === "fpv" && !op.fpv) {
      state.optics.setMode("vehicle");
      state.optics.thermalPalette = 1;
    } else {
      state.optics.setMode(cut.feed);
      if (cut.palette != null) state.optics.thermalPalette = cut.palette;
    }
    focus(op, state.drone, cut.key, true);
    state.director = null;
    lastBlast = op.impacts.length;
    sound.reset();
  }
  function startHighlights(lang = "en") {
    const original = state.highlights?.original ?? state.replay?.original ?? state.op;
    if (!original.combined || original.time < 350 || state.pendingReplay) return;
    const cuts = buildHighlights(original, lang);
    if (!cuts.length) return;
    cancelReplay();
    close();
    const hl = (state.highlights = {
      cuts,
      idx: 0,
      cut: cuts[0],
      cutElapsed: 0,
      original,
      prevOptic: state.optics?.mode ?? "drone",
      actions: original.combined.actions.slice(),
    });
    if (host.isPaused()) document.getElementById("pauseBtn")?.click();
    loadHighlightCut(hl, 0);
  }
  function stopHighlights() {
    const hl = state.highlights;
    if (!hl) return;
    state.highlights = null;
    state.op = hl.original;
    state.director = null;
    cancelReplay();
    close();
    state.optics?.setMode(hl.prevOptic === "fpv" ? "drone" : (hl.prevOptic ?? "drone"));
    sound.reset();
    lastBlast = state.op.impacts.length;
  }
  function initCoach(opening) {
    if (!opening) return null;
    try {
      if (sessionStorage.getItem("wc-coach-done") === "1") return null;
    } catch {}
    return { step: 0, doneAt: 0 };
  }
  function dismissCoach() {
    state.coach = null;
    try {
      sessionStorage.setItem("wc-coach-done", "1");
    } catch {}
  }
  function syncCoach(now) {
    const c = state.coach;
    if (!c) return;
    const { op, drone } = state;
    if (op.finished || state.replay) {
      state.coach = null;
      return;
    }
    const fired = Boolean(op.shell || op.rockets || op.air || op.heli || op.fpv || op.impacts.some((e) => e.time >= 345));
    const assaulting = op.orders.F2?.stance === "push" || keys.some((k) => k !== "G5" && op.orders[k].stance === "push");
    if (c.step === 0) {
      if (fired) c.step = assaulting ? 2 : 1;
      else if (assaulting) c.step = 2;
    } else if (c.step === 1) {
      if (assaulting) c.step = 2;
    } else if (c.step === 2) {
      if (overview(drone)) {
        c.step = 3;
        c.doneAt = now;
        try {
          sessionStorage.setItem("wc-coach-done", "1");
        } catch {}
      }
    } else if (c.step === 3 && c.doneAt && now - c.doneAt > 7500) {
      state.coach = null;
    }
  }
  function focusF2Battlefield(drone) {
    // Frame both our unloading blue APCs on the east and the red enemy trench on the west!
    const span = Math.max(152, 168 / Math.max(0.55, drone.ratio));
    drone.fly([sectors.F2.at[0] - 4, sectors.F2.at[1]], span);
    if (drone.flight) drone.flight.align = true;
  }
  function reset(opening = false) {
    state.highlights = null;
    state.cleanHud = false;
    freeHeld.clear();
    radio.reset();
    cancelReplay();
    sound.reset();
    close();
    const battle = new URLSearchParams(location.search).get("battle");
    const op = (state.op = new Operation({
        storm: battle !== "classic",
        combined: battle !== "classic" && battle !== "storm",
      })),
      drone = (state.drone = new Drone({}, { orbitGround: true, tactical: true, altitudeMode: "low" }));
    state.optics ??= new OpticsController();
    state.optics.reset();
    state.activeCam = drone;
    state.pipMeta = null;
    op.command("select", "G5");
    op.command("start");
    if (opening) {
      op.advance(345);
      op.rate = 1;
      op.command("select", "F2");
      drone.openOn(
        op.blue.find((g) => g.to === "F2"),
        sectors.F2.at,
      );
    }
    state.briefing = opening;
    state.coach = initCoach(opening);
    // Do not hijack the camera with auto-director while the guided first-3-moves coach is active.
    state.director = opening && op.storm && !state.coach ? { next: 354, dwell: 0 } : null;
    time = lastBlast = 0;
    state.rounds = 3;
    state.weapon = "shell";
  }
  reset(true);
  function action(id, value) {
    const { op, drone } = state;
    const k = op.selected;
    if (id === "skipCoach") {
      dismissCoach();
      return;
    }
    if (id === "restartCoach") {
      try {
        sessionStorage.removeItem("wc-coach-done");
      } catch {}
      state.help = false;
      state.coach = { step: 0, doneAt: 0 };
      manual(state);
      op.command("select", "F2");
      focusF2Battlefield(drone);
      return;
    }
    if (id === "coachDo") {
      const step = state.coach?.step;
      if (step === 0) {
        if (overview(drone)) {
          op.command("select", "F2");
          focusF2Battlefield(drone);
        }
        if (state.mode !== "aim") action(op.storm && ready(op, "rockets") ? "quick-rockets" : "gun");
        else if (state.target) action("send");
      } else if (step === 1) {
        op.command("select", "F2");
        action("push");
      } else if (step === 2) {
        action("map");
      } else if (step === 3) {
        dismissCoach();
      }
      return;
    }
    if (state.briefing && !["lang", "catalog", "sound"].includes(id)) {
      state.briefing = false;
      const run = id === "start" || id === "startMap" || id === "pause";
      if (host.isPaused() === run) document.getElementById("pauseBtn")?.click();
      if (id === "startMap") {
        manual(state);
        drone.home();
        return;
      }
      if (id === "start" || id === "plan") {
        // Immediately frame the full F2 fight (blue APCs + red western trench) instead of staying stuck on an APC ramp.
        focusF2Battlefield(drone);
        return;
      }
      if (run || id === "close") return;
    }
    if (id === "stopReplay" && (state.replay || state.highlights)) return endReplay();
    if (id === "highlights") {
      if (state.highlights) return stopHighlights();
      return startHighlights(document.documentElement.lang === "pl" ? "pl" : "en");
    }
    if (id === "toggleRec") {
      recorder?.toggle();
      return;
    }
    if (id === "toggleCleanHud") {
      state.cleanHud = !state.cleanHud;
      return;
    }
    if (
      state.replay &&
      ![
        "plus",
        "minus",
        "thermal",
        "map",
        "rate",
        "pause",
        "sound",
        "lang",
        "inspect",
        "reset",
        "director",
        "close",
        "contact",
        "jump",
        "catalog",
        "toggleRec",
        "toggleCleanHud",
        "highlights",
        "stopReplay",
      ].includes(id)
    )
      return;
    if (id === "replay" || id === "lastMinute")
      return replay(id === "replay" ? Math.min(345, op.combined.actions[0]?.t ?? 345) : op.time - 60);
    if (id === "thermal" && op.combined) {
      if (state.optics?.mode === "vehicle") {
        state.optics.cyclePalette();
      } else {
        drone.thermal = !drone.thermal;
      }
      return;
    }
    if (id === "altMode") {
      drone.toggleAltitudeMode();
      return;
    }
    if (id === "swapDrone") {
      if (!drone.swapDrone()) state.failedUntil = performance.now() + 1400;
      return;
    }
    if (id === "toggleGpu") {
      wgpuOptics?.toggle();
      return;
    }
    if (id === "togglePip") {
      state.optics?.togglePiP();
      return;
    }
    if (id === "cyclePip") {
      state.optics?.cyclePiPMode();
      return;
    }
    if (id === "expandPip") {
      const m = state.pipMeta?.mode;
      if (m && m !== "drone") {
        manual(state);
        state.optics.setMode(m);
      }
      return;
    }
    if (id.startsWith("feed-")) {
      const targetFeed = id.slice(5);
      manual(state);
      state.directions = false;
      freeHeld.clear();
      if (targetFeed === "fpv" && !op.fpv) return;
      const field = groundFor(op.impacts);
      state.optics?.setMode(targetFeed, null, state.activeCam ?? drone, field.height);
      return;
    }
    if (id === "helmetSmoke") {
      const sec = state.activeCam?.meta?.sector ?? op.selected;
      if (op.command("screen", sec)) {
        const cs = state.activeCam?.meta?.callsign ?? sec;
        radio.push(cs, `Zasłona dymna postawiona w ${sec}!`, `Smoke screen popped at ${sec}!`, performance.now(), false);
        sound.pingRadio(1.08);
      } else {
        state.failedUntil = performance.now() + 1200;
      }
      return;
    }
    if (id === "helmetFire") {
      const pt = state.activeCam?.ground?.(0, 0);
      if (pt) {
        drone.laserMark = { x: pt[0], z: pt[1], until: op.time + 18, source: state.optics?.mode ?? "helmet" };
        const weapon = op.storm && ready(op, "rockets") ? "rockets" : ready(op, "shell") ? "shell" : null;
        if (weapon) {
          close();
          state.mode = "aim";
          state.weapon = weapon;
          state.target = pt;
          radio.push("OGIEŃ", `Namierzono cel z optyki (${state.activeCam?.meta?.sector ?? op.selected})`, `Target lased from optic (${state.activeCam?.meta?.sector ?? op.selected})`, performance.now(), false);
          sound.pingRadio(1.14);
          return;
        }
      }
      state.failedUntil = performance.now() + 1200;
      return;
    }
    if (id === "feedPrev" || id === "feedNext") {
      const field = groundFor(op.impacts);
      const groups = columns(op);
      state.optics?.cycleSource(id === "feedPrev" ? -1 : 1, op, groups, field);
      return;
    }
    if (id === "pingMode") {
      if (state.mode === "ping") close();
      else {
        close();
        state.mode = "ping";
      }
      return;
    }
    if (id === "placePing" && Array.isArray(value)) {
      const isFlir = state.optics?.mode === "vehicle" && (state.optics.thermalPalette === 1 || state.optics.thermalPalette === 2);
      drone.laserMark = {
        x: value[0],
        z: value[1],
        until: op.time + 18,
        source: isFlir ? "flir" : (state.optics?.mode ?? "drone"),
      };
      radio.push(
        isFlir ? "FLIR" : "LASER",
        isFlir ? "Cel podświetlony w termowizji (18s)" : "Oznaczono cel laserem (18s)",
        isFlir ? "Thermal target lased for fire support (18s)" : "Target lased for precision fire (18s)",
        performance.now(),
        false,
      );
      sound.pingRadio(isFlir ? 1.16 : 1.06);
      if (state.mode === "ping") close();
      return;
    }
    if (id === "director") {
      if (state.director) manual(state);
      else {
        close();
        state.director = { next: 0, dwell: 0 };
      }
      return;
    }
    const automatic = !!state.director;
    if (!["pause", "rate", "help", "sound", "lang", "catalog"].includes(id)) manual(state);
    state.directions = false;
    if (id === "close") {
      if (state.cleanHud) {
        state.cleanHud = false;
        return;
      }
      if (state.highlights) {
        stopHighlights();
        return;
      }
      if (state.mode === "normal" && !state.help && !state.directions && state.optics && state.optics.mode !== "drone") {
        freeHeld.clear();
        state.optics.setMode("drone");
        return;
      }
      return close();
    }
    if (id === "undo") {
      if (state.mode !== "normal" || state.help || state.directions) return close();
      if (op.pendingOrder()) action("cancel");
      return;
    }
    if (id === "help") {
      state.help = !state.help;
      return;
    }
    if (["reset", "pause", "lang", "sound", "catalog"].includes(id)) {
      const button = { reset: "resetBtn", pause: "pauseBtn", lang: "lang", sound: "sfxBtn", catalog: "catalogBtn" }[id];
      document.getElementById(button)?.click();
      return;
    }
    if (id === "launcher") {
      const site = op.incoming?.site;
      if (!site || site.destroyed != null) return;
      close();
      op.command("select", site.key);
      drone.fly([site.x, site.z], 38);
      if (ready(op, "fpv")) {
        state.mode = "aim";
        state.weapon = "fpv";
        state.target = [site.x, site.z];
      }
      return;
    }
    if (id === "map") {
      if (state.optics && state.optics.mode !== "drone") state.optics.setMode("drone");
      return drone.home();
    }
    if (id === "plus" || id === "minus")
      return drone.zoom(0, 0, drone.width, drone.height, drone.cam.dist * (id === "plus" ? 0.5 : 2));
    if (id === "rate") {
      op.rate = next([1, 5, 15], op.rate);
      return;
    }
    if (id === "inspect" || id === "contact" || id === "jump") {
      if (id === "jump" && state.jump) op.command("select", state.jump);
      return focus(op, drone, op.selected, id !== "inspect" || drone.span <= 240);
    }
    if (id.startsWith("digit")) {
      const n = Number(id.slice(-1)) - 1;
      return action(state.mode === "aim" ? "load" + loads[n] : ["hold", "push", "units"][n]);
    }
    if (op.finished) return;
    if (op.combined && ["truck", "tank", ...fieldOrders].includes(id)) {
      const ok = fieldOrders.includes(id) ? op.command(id, k) : op.command("add", k, id);
      if (ok) close();
      else state.failedUntil = performance.now() + 2400;
      return;
    }
    if (id === "split") {
      op.split = !op.split;
      state.directions = true;
      return;
    }
    if (id.startsWith("dir-")) {
      const heading = id.slice(4);
      const ok = heading === "defend" ? op.command("objective", k, "hold") : op.command("direction", k, heading);
      state.failedUntil = ok ? 0 : performance.now() + 2400;
      state.hover = null;
      host.requestHudRefresh();
      return;
    }
    if (id === "push" || id === "hold") {
      state.failedUntil = op.command("objective", k, id) ? 0 : performance.now() + 2400;
      host.requestHudRefresh();
      return;
    }
    if (id === "cancel" || id.startsWith("abort-")) {
      if (id === "cancel") op.command("cancel", k);
      else op.command("abort", k, id.slice(6));
      close();
      host.requestHudRefresh();
      return;
    }
    if (id === "quick-scout" && op.scout) {
      close();
      op.command("select", op.scout.key);
      return drone.fly([op.scout.x, op.scout.z], 260);
    }
    if (id === "quick-scout" && !ready(op, "scout")) {
      state.failedUntil = performance.now() + 1400;
      return;
    }
    if (id.startsWith("quick-") && ready(op, id.slice(6))) {
      close();
      state.mode = "aim";
      state.weapon = id.slice(6);
      if (automatic && !drone.inbound) {
        drone.fly(sectors[k].at, Math.max(186, 226 / drone.ratio));
        drone.flight.align = true;
      }
      return;
    }
    if (id === "gun" && missions(op).some((kind) => ready(op, kind))) {
      if (state.mode === "aim") return close();
      close();
      state.mode = "aim";
      if (drone.opening || automatic) {
        drone.fly(sectors[k].at, Math.max(143, 147 / drone.ratio));
        if (drone.flight) drone.flight.align = true;
      }
      state.weapon = missions(op).find((kind) => ready(op, kind));
      if (!canLoad(op, state.rounds)) state.rounds = 1;
      return;
    }
    if (state.mode === "aim") {
      if (id.startsWith("load") && canLoad(op, Number(id.slice(4)))) {
        state.rounds = Number(id.slice(4));
        state.weapon = "shell";
      }
      if ((id === "air" || id === "scout" || heavy.includes(id)) && ready(op, id)) state.weapon = id;
      if (id === "send" && state.target) {
        const [x, z] = state.target;
        const lm = drone.laserMark;
        const laser = Boolean(
          (lm && op.time < lm.until && Math.hypot(x - lm.x, z - lm.z) < 38) ||
            (drone.laserActive && Math.hypot(x - drone.x, z - drone.z) < 165),
        );
        if (op.command(state.weapon === "shell" ? "artillery" : state.weapon, k, { x, z, rounds: state.rounds, laser }))
          close();
      }
      return;
    }
    if (id === "units") {
      close();
      state.mode = "units";
      return;
    }
    if (state.mode !== "units") return;
    if (id === "withdraw") {
      op.command(id, k);
      close();
    }
    if (id === "until" || id === "threshold") {
      const choices = limits[id].filter((v) => id === "threshold" || v > op.time);
      op.command(id, k, next(choices, op.orders[k][id]));
    }
    if (["line", "support", "addline", "addsupport"].includes(id)) op.command("add", k, id.replace("add", ""));
    if (["offLine", "offSupport"].includes(id)) op.command("remove", k, id === "offLine" ? "line" : "support");
  }
  function update(dt) {
    const { drone, op } = state;
    if (state.briefing || !op.running) return;
    time += dt;
    if (!state.replay) planner.prepare(op, groundFor(op.impacts));
    const serial = drone.serial;
    if (state.replay) {
      const r = state.replay;
      r.cursor = playTo(op, r.actions, r.cursor, op.time + op.fraction + dt * op.rate, () => drone.tick(op));
      if (state.highlights) {
        const hl = state.highlights;
        hl.cutElapsed += dt;
        if (hl.cut?.orbit && state.optics?.mode === "free") {
          const p = dollyPose(hl.cut.orbit, hl.cutElapsed / Math.max(0.1, hl.cut.duration), groundFor(op.impacts).height);
          state.optics.freePos = p.pos;
          state.optics.freeYaw = p.yaw;
          state.optics.freePitch = p.pitch;
          state.optics.freeFov = p.fov;
        }
        if (hl.cutElapsed >= (hl.cut?.duration ?? 5) || op.finished) {
          loadHighlightCut(hl, hl.idx + 1);
          return;
        }
      } else if (op.finished) return endReplay();
    } else op.advance(dt * op.rate, () => drone.tick(op));
    if (drone.serial !== serial) {
      sound.reset();
      state.hover = null;
    }
    if (op.finished || (state.mode === "aim" && !ready(op, state.weapon))) close();
    if (state.mode === "aim" && !canLoad(op, state.rounds)) state.rounds = 1;
  }
  function render(w, h, cam, c, width, heightCss, lang) {
    const { op, drone } = state;
    const now = performance.now();
    drone.resize(width, heightCss);
    drone.reveal(op.time + op.fraction - 345);
    if (!host.isPaused() && !state.briefing) watch(state, now);
    const dtWall = Math.min(0.1, (now - previous) / 1000);
    drone.step(dtWall, op.fraction);
    previous = now;
    const field = groundFor(op.impacts);
    field.refresh();
    const height = (drone.floor = field.height);
    // Free Cam responds smoothly even when simulation time is paused!
    if (state.optics?.mode === "free" && !state.highlights) state.optics.stepFree(dtWall, freeHeld, height);
    linkCamera(drone, op);
    const groupsAll = columns(op);
    // Resolve active perspective feed first so FLIR / Helmet / OP spotting feeds directly into observe().
    const optics = state.optics;
    const perspCam = optics && optics.mode !== "drone" ? optics.resolve(op, drone, groupsAll, field, time, lang) : null;
    observe(drone, op, perspCam);
    const groups = groupsAll.filter(
      (c) => c.g.side === "blue" || drone.live.has(c.g.id) || (!drone.offline && drone.span < 650) || !!perspCam,
    );
    sound.sync(state.briefing || host.isPaused() || op.finished);
    const activeCam = (state.activeCam = perspCam ?? drone);
    recorder?.tick();
    radio.sync(op, drone, now, (rate) => sound.pingRadio(rate));
    state.radioLines = radio.active(now, lang);
    state.rec = recorder ? { active: recorder.active, elapsed: recorder.elapsed, supported: recorder.supported, saved: now - recorder.savedAt < 2600 } : null;

    // Live PiP Watch Monitor pass (20 Hz when visible on Map or Drone view).
    const pipCanvas = hud?.getPipCanvas?.();
    const pipCam =
      !state.briefing && !op.finished && !perspCam && pipCanvas && width >= 760
        ? optics?.resolvePiP(op, drone, groups, field, time, lang)
        : null;
    state.pipMeta = pipCam?.meta ?? null;
    if (pipCam && pipCanvas) {
      pipTick++;
      if (pipTick % 3 === 1) {
        const pipFrame = forces(op, pipCam, groups);
        world.renderPiP(pipCanvas, pipCam, pipFrame, time);
      }
    }

    const frame = forces(op, activeCam, groups);
    world.render(w, h, activeCam, frame, time);
    const thermMode =
      !activeCam.offline && (activeCam.persp || activeCam.span < 650)
        ? (activeCam.thermalPalette ?? (activeCam.thermal ? 1 : 0))
        : 0;
    wgpuOptics?.composite(w, h, {
      time: frame.snow ? frame.clock : time,
      opticMode: activeCam.view?.opticMode ?? 0,
      thermal: thermMode,
      ew: activeCam.ewStrength ?? 0,
      signal: activeCam.signal ?? 1,
      persp: !!activeCam.persp,
    });
    const event = op.impacts.length > lastBlast ? op.impacts.at(-1) : null;
    const { x, z } = event?.points[0] || {};
    sound.airborne(
      activeCam.view,
      frame.engines,
      height,
      frame.shots,
      event && { point: [x, height(x, z), z], serial: op.impacts.length },
      field,
      op.trails,
      frame.clock,
      frame.aircraft,
      frame.fires,
      {
        ewStrength: activeCam.ewStrength ?? drone.ewStrength ?? 0,
        altitudeMode: drone.altitudeMode,
        lost: !!activeCam.meta?.lost,
        speed: parseFloat(activeCam.meta?.speed) || 0,
        lookYaw: state.optics?.lookYaw ?? 0,
        eta: parseFloat(activeCam.meta?.eta) || 0,
      },
    );

    lastBlast = op.impacts.length;
    syncCoach(now);
    telemetry(c, state, groups, world.smoke, time, lang, activeCam);
    gl.canvas.style.cursor = state.mode === "aim" || state.mode === "ping" ? "crosshair" : "grab";
    state.wgpu = wgpuOptics?.debug() ?? { available: false, enabled: false, active: false, backend: "webgl2" };
    hud.update(state, lang);
  }
  function onActivate() {
    if (controller) return;
    world = aerial(gl);
    wgpuOptics = createWebGpuOptics(gl.canvas);
    recorder = new ClipRecorder(gl.canvas, 15);
    if (!document.getElementById("winter-style")) {
      style = document.createElement("link");
      style.rel = "stylesheet";
      style.href = new URL("./hud.css", import.meta.url).href;
      document.head.append(style);
    }
    hud = mountHud(host, action);
    controller = new AbortController();
    gestures(gl.canvas, state, host, action, controller.signal);
    previous = performance.now();
  }
  function onDeactivate() {
    cancelReplay();
    controller?.abort();
    controller = null;
    state.drone.clear();
    freeHeld.clear();
    gl.canvas.style.cursor = "";
    sound.sync(true);
    recorder?.dispose();
    recorder = null;
    wgpuOptics?.dispose();
    wgpuOptics = null;
    world?.dispose();
    world = null;
    hud?.remove();
    style?.remove();
  }
  function getDebugState() {
    const { op, drone, mode, rounds, target } = state;
    const { phase, time, fraction, selected, rate, ammo, shell, owned, impacts } = op;
    return {
      phase,
      time,
      fraction,
      selected,
      rate,
      ammo,
      shell,
      weapon: state.weapon,
      air: op.air,
      scout: op.scout,
      incoming: op.incoming,
      briefing: state.briefing,
      replay: !!state.replay,
      plannedArrivals: planner.used(op),
      thermal: !!drone.thermal,
      combined: op.combined && {
        ...op.combined.stats,
        snow: op.combined.snow,
        light: op.combined.light,
        smoke: op.combined.smoke.length,
        mines: op.combined.mines.filter((m) => !m.spent).length,
        orders: op.combined.actions.length,
      },
      director: !!state.director,
      storm: !!op.storm,
      rockets: op.rockets,
      heli: op.heli,
      fpv: op.fpv && { x: op.fpv.x, z: op.fpv.z, lock: !!op.fpv.lock, at: op.fpv.at },
      strikes: op.storm?.strikes,
      wrecks: op.wrecks.length,
      order: op.pendingOrder(),
      shots: op.fire
        .filter((e) => e.vehicle && e.at <= time + fraction)
        .map((e) => ({ side: e.side, rocket: e.rocket, hit: e.hit })),
      owned,
      goal,
      advanced: op.advanced,
      split: op.split,
      impacts,
      mode,
      rounds,
      target,
      routes: op.blue
        .filter((g) => g.to && g.strength)
        .map((g) => ({
          to: g.transfer?.key ?? g.to,
          via: (g.transfer?.route ?? g.route)?.points ?? [],
          boarding: g.boarding,
        })),
      directions: state.directions,
      blocked: op.blocked,
      report: report(op, selected, drone),
      pushing: op.orders[selected].stance === "push",
      drone: {
        ...drone.debug(),
        altitudeMode: drone.altitudeMode,
        ewStrength: drone.ewStrength,
        laserActive: drone.laserActive,
        laserMark: drone.laserMark,
        fleet: drone.fleet?.map((u) => ({ ...u })) ?? null,
      },
      optics: {
        mode: state.optics?.mode ?? "drone",
        pipOpen: !!state.optics?.pipOpen,
        pipMode: state.optics?.pipMode ?? "auto",
        pipActive: !!state.pipMeta,
        thermalPalette: state.optics?.thermalPalette ?? 0,
        flirSpots: drone.flirSpots?.length ?? 0,
        highlights: !!state.highlights,
        cleanHud: !!state.cleanHud,
        meta: state.activeCam?.meta ?? null,
      },
      radio: state.radioLines ?? [],
      rec: state.rec ?? null,
      wgpu: wgpuOptics?.debug() ?? { available: false, enabled: false, active: false, backend: "webgl2" },
      audio: sound.debug(),
      sectors: Object.fromEntries(keys.map((k) => [k, op.status(k)])),
    };
  }
  const hotkeys = {
    KeyT: "thermal",
    KeyC: "director",
    KeyF: "gun",
    KeyV: "quick-scout",
    KeyH: "altMode",
    KeyU: "swapDrone",
    KeyG: "pingMode",
    KeyO: "togglePip",
    KeyX: "toggleGpu",
    BracketLeft: "feedPrev",
    BracketRight: "feedNext",
    Digit4: "feed-drone",
    Digit5: "feed-helmet",
    Digit6: "feed-vehicle",
    Digit7: "feed-op",
    Digit8: "feed-fpv",
    Digit9: "feed-free",
    KeyM: "helmetSmoke",
    KeyB: "toggleCleanHud",
    Enter: "send",
    Escape: "close",
    KeyZ: "undo",
    Home: "map",
    Digit1: "digit1",
    Digit2: "digit2",
    Digit3: "digit3",
    Space: "pause",
    KeyP: "pause",
  };
  return {
    sampleFrame: quality.sample,
    renderScale: quality.scale,
    defaultCam: { targetX: 0, targetY: 0, targetZ: 0, yaw: 0, pitch: 1, dist: 24 },
    onActivate,
    onDeactivate,
    update,
    render,
    getDebugState,
    reset: () => reset(),
    extraKeys: [
      "KeyV",
      "KeyP",
      "KeyT",
      "KeyC",
      "KeyZ",
      "KeyH",
      "KeyU",
      "KeyG",
      "KeyO",
      "KeyX",
      "BracketLeft",
      "BracketRight",
      "Digit4",
      "Digit5",
      "Digit6",
      "Digit7",
      "Digit8",
      "Digit9",
      "KeyM",
      "KeyB",
      "Home",
      "Equal",
      "Minus",
      "Escape",
    ],
    onAction: action,
    getActions(lang) {
      return ["push", "hold"].map((id, i) => ({
        id,
        label: (lang === "pl" ? ["Szturm", "Obrona"] : ["Assault", "Hold"])[i],
        pressed: state.op.orders[state.op.selected].stance === id,
      }));
    },
    onKeyDown(code, repeat) {
      if (state.briefing && code === "Enter") {
        if (!repeat) action("start");
        return;
      }
      if (state.briefing && !hotkeys[code]) return;
      if (hotkeys[code]) {
        if (!repeat) action(hotkeys[code]);
        return;
      }
      if (state.optics && state.optics.mode === "free") {
        if (/^(Key[WASDQERC]|Arrow.+|Shift.+)$/.test(code)) {
          freeHeld.add(code);
          return;
        }
        if (code === "Equal") state.optics.zoomBy(1.18);
        else if (code === "Minus") state.optics.zoomBy(0.85);
        return;
      }
      if (state.optics && state.optics.mode !== "drone") {
        if (code === "KeyQ" || code === "ArrowLeft") state.optics.pan(28, 0);
        else if (code === "KeyE" || code === "ArrowRight") state.optics.pan(-28, 0);
        else if (code === "ArrowUp" || code === "KeyW") state.optics.pan(0, 18);
        else if (code === "ArrowDown" || code === "KeyS") state.optics.pan(0, -18);
        else if (code === "Equal") state.optics.zoomBy(1.18);
        else if (code === "Minus") state.optics.zoomBy(0.85);
        return;
      }
      if (/^(Key[WASDQE]|Arrow.+|Equal|Minus)$/.test(code)) manual(state);
      state.drone.key({ code });
    },
    onKeyUp(code) {
      freeHeld.delete(code);
      state.drone.held.delete(code);
    },
  };
}

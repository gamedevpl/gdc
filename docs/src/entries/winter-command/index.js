import { redSoldier } from "./actor-id.js";
import { coachStrike } from "./coach.js";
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
import { observe, lensColumns, confirmedLock } from "./intelligence.js";
import { battleView, sectorReport } from "./battle-view.js";
import { groundFor } from "./navigation.js";
import { overview } from "./command-map.js";
import { telemetry } from "./recon.js";
import { gestures } from "./gestures.js";
import { ready } from "./support.js";
import { canLoad, loads } from "./battery.js";
import { mountHud } from "./hud.js";
import { createWinterAudio } from "./audio.js";
import { OpticsController } from "./optics.js";
import { drawOverwatchOverlay, drawTacticalMinimap } from "./pip-overlay.js";
import { createWebGpuOptics } from "./wgpu-optics.js";
import { buildHighlights, RadioChatter, ClipRecorder } from "./cinema.js";
import {
  stageConfig,
  stageStatus,
  loadProgress,
  saveProgress,
  recordStageWin,
  resetProgress,
  saveAutosave,
  loadAutosave,
  clearAutosave,
} from "./campaign.js";

const next = (values, v) => values[(values.indexOf(v) + 1) % values.length];
export function createEntry(gl, host) {
  const quality = resolution();
  const sound = createWinterAudio(host.audio);
  const radio = new RadioChatter();
  const state = {};
  let world, hud, controller, previous, time, lastBlast, style, wgpuOptics, recorder;
  let pipTick = 0,
    lastPipMode = "",
    lastSavedAt = 0,
    lastSavedActions = 0,
    stageRecorded = false,
    obsCache = null;
  function parseUrlStage() {
    const raw = Number(new URLSearchParams(location.search).get("stage"));
    return raw === 1 || raw === 2 || raw === 3 ? raw : null;
  }
  function persistSave(showToast = false) {
    const { op, drone } = state;
    if (
      !op ||
      state.briefing ||
      state.replay ||
      state.highlights ||
      !op.combined ||
      op.stage <= 0 ||
      op.finished ||
      op.time < 345
    )
      return false;
    const saved = saveAutosave({
      stage: op.stage,
      time: op.time + op.fraction,
      rate: op.rate,
      selected: op.selected,
      actions: op.combined.actions.slice(),
      camera: {
        ...drone.snapshot(),
        optic: state.optics.mode,
        source: state.optics.sourceId,
        palette: state.optics.thermalPalette,
      },
    });
    if (saved) {
      state.autosave = loadAutosave();
      lastSavedAt = op.time;
      lastSavedActions = op.combined.actions.length;
      if (showToast) state.savedToastUntil = performance.now() + 2600;
    }
    return saved;
  }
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
    state.pendingResume = false;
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
      state.replay = { cursor, actions, original, originalDrone: state.drone };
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
      begin(simulate(actions, until, { stage: original.stage }));
    };
    try {
      worker = createWorker();
      worker.onmessage = (e) => begin(e.data);
      worker.onerror = (e) => {
        e.preventDefault();
        local();
      };
      worker.postMessage({ actions, until, stage: original.stage });
    } catch {
      local();
    }
  }
  function endReplay() {
    if (state.highlights) return stopHighlights();
    state.op = state.replay.original;
    state.drone = state.replay.originalDrone;
    state.director = null;
    cancelReplay();
    close();
    sound.reset();
    lastBlast = state.op.impacts.length;
  }
  function loadHighlightCut(hl, idx) {
    const cut = hl.cuts[idx];
    if (!cut) return stopHighlights();
    const { op, cursor } = simulate(hl.actions, cut.start, { stage: hl.original.stage });
    hl.idx = idx;
    hl.cutElapsed = 0;
    hl.cut = cut;
    state.op = op;
    state.replay = { cursor, actions: hl.actions, original: hl.original, originalDrone: hl.originalDrone };
    state.drone = new Drone({}, { tactical: true, orbitGround: true });
    op.rate = 1;
    op.command("select", cut.key);
    if (cut.feed === "fpv" && !op.fpv) {
      state.optics.setMode("vehicle");
      state.optics.thermalPalette = 1;
    } else {
      state.optics.setMode(cut.feed);
      if (cut.palette != null) state.optics.thermalPalette = cut.palette;
    }
    if (cut.feed === "drone" && cut.focus) state.drone.fly(cut.focus, 86);
    else state.drone.fly(sectors[cut.key].at, 106);
    state.director = null;
    lastBlast = op.impacts.length;
    sound.reset();
  }
  function startHighlights(lang = "en") {
    const original = state.highlights?.original ?? state.replay?.original ?? state.op;
    if (!original.combined || original.time < 350 || state.pendingReplay) return;
    const originalDrone = state.replay?.originalDrone ?? state.drone;
    const cuts = buildHighlights(originalDrone.picture ?? original, lang);
    if (!cuts.length) return;
    cancelReplay();
    close();
    const hl = (state.highlights = {
      cuts,
      idx: 0,
      cut: cuts[0],
      cutElapsed: 0,
      original,
      originalDrone,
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
    state.drone = hl.originalDrone;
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
    if (c.step === 1) {
      if (op.orders.F2.stance === "push") c.step = 2;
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
  function focusBattlefield(drone, key = state.op?.selected ?? "F2") {
    const pt = sectors[key]?.at ?? sectors.F2.at;
    const ox = key === "F2" ? -4 : 0;
    const span = Math.max(152, 168 / Math.max(0.55, drone.ratio));
    drone.fly([pt[0] + ox, pt[1]], span);
    if (drone.flight) drone.flight.align = true;
  }
  function resumeSaved() {
    const save = loadAutosave();
    if (!state.briefing || !save || save.stage > state.progress.unlockedStage || state.pendingResume) return;
    cancelReplay();
    state.pendingResume = true;
    const finish = (snapshot) => {
      if (!state.pendingResume) return;
      cancelReplay();
      try {
        const { op } = restore(snapshot ?? simulate(save.actions, save.time, { stage: save.stage }));
        if (op.finished) throw new Error("Battle already ended");
        resumeBattle(save, op);
      } catch {
        // Old orders can be incompatible with a rebalanced deployment.
        state.resumeError = true;
      }
    };
    try {
      worker = createWorker();
      worker.onmessage = (e) => finish(e.data);
      worker.onerror = (e) => {
        e.preventDefault();
        finish();
      };
      worker.postMessage({ actions: save.actions, until: save.time, stage: save.stage });
    } catch {
      finish();
    }
  }
  function resumeBattle(save, op) {
    const drone = new Drone({}, { orbitGround: true, tactical: true, altitudeMode: "auto" });
    drone.resize(state.drone.width, state.drone.height);
    const restored = drone.restoreCamera(save.camera, op);
    // Keep live flight automatic on the risk boundary even when resuming older saves.
    if (drone.altitudeMode !== "auto") drone.setAltitudeMode("auto");
    state.drone = drone;
    radio.reset();
    sound.reset();
    close();
    state.op = op;
    state.stage = save.stage;
    state.progress = loadProgress();
    state.autosave = save;
    state.optics ??= new OpticsController();
    state.optics.reset();
    op.rate = [1, 5, 15].includes(save.rate) ? save.rate : 1;
    const focusKey = keys.includes(save.selected) ? save.selected : (stageConfig(save.stage)?.focus ?? "F2");
    op.command("select", focusKey);
    if (!restored) focusBattlefield(drone, focusKey);
    else {
      const { optic, source, palette } = save.camera;
      if (optic !== "fpv" || op.fpv) state.optics.setMode(optic, source);
      if ([0, 1, 2, 3].includes(palette)) state.optics.thermalPalette = palette;
    }
    state.activeCam = drone;
    state.pipMeta = null;
    state.briefing = false;
    state.coach = null;
    state.director = null;
    time = 0;
    lastBlast = op.impacts.length;
    lastSavedAt = op.time;
    lastSavedActions = op.combined?.actions.length ?? 0;
    stageRecorded = false;
    state.savedToastUntil = performance.now() + 2600;
    state.rounds = 3;
    state.weapon = "shell";
    if (host.isPaused()) document.getElementById("pauseBtn")?.click();
  }
  function reset(opening = false, stageOverride = null, { clearSave = false } = {}) {
    state.highlights = null;
    state.cleanHud = false;
    radio.reset();
    cancelReplay();
    sound.reset();
    close();
    const battle = new URLSearchParams(location.search).get("battle");
    state.progress = loadProgress();
    state.resumeError = false;
    if (clearSave) {
      clearAutosave();
      state.autosave = null;
    } else {
      state.autosave = loadAutosave();
      if (state.autosave?.stage > state.progress.unlockedStage) state.autosave = null;
    }
    const classicOrStorm = battle === "classic" || battle === "storm";
    const requested = stageOverride ?? state.stage ?? parseUrlStage() ?? state.progress.lastStage;
    const stage = classicOrStorm ? 0 : Math.min(requested, state.progress.unlockedStage);
    state.stage = stage;
    const focusKey = stageConfig(stage)?.focus ?? "F2";
    const op = (state.op = new Operation({
        storm: battle !== "classic",
        combined: !classicOrStorm,
        stage,
      })),
      drone = (state.drone = new Drone({}, { orbitGround: true, tactical: true, altitudeMode: "auto" }));
    state.optics ??= new OpticsController();
    state.optics.reset();
    state.activeCam = drone;
    state.pipMeta = null;
    op.command("select", focusKey);
    op.command("start");
    if (opening) {
      op.advance(345);
      op.rate = 1;
      op.command("select", focusKey);
      drone.openOn(
        op.blue.find((g) => g.to === focusKey) ?? op.blue.find((g) => g.to === "F2"),
        sectors[focusKey].at,
      );
    }
    state.briefing = opening;
    state.coach = stage <= 1 ? initCoach(opening) : null;
    // Do not hijack the camera with auto-director while the guided first-3-moves coach is active.
    state.director = opening && op.storm && !state.coach ? { next: 354, dwell: 0 } : null;
    time = lastBlast = 0;
    lastSavedAt = 0;
    lastSavedActions = 0;
    stageRecorded = false;
    state.savedToastUntil = 0;
    state.rounds = 3;
    state.weapon = "shell";
  }
  reset(true);
  function action(id, value) {
    const { op, drone } = state;
    const k = op.selected;
    if (state.pendingResume) return;
    if (id === "resumeSave") {
      resumeSaved();
      return;
    }
    if (id === "stage-1" || id === "stage-2" || id === "stage-3") {
      const nextStage = Number(id.slice(6));
      if (nextStage <= state.progress.unlockedStage) {
        if (state.progress) {
          state.progress = { ...state.progress, lastStage: nextStage };
          saveProgress(state.progress);
        }
        reset(true, nextStage);
      }
      return;
    }
    if (id === "nextStage") {
      const nextStage = op.stage + 1;
      if (op.phase !== "won" || nextStage > state.progress.unlockedStage) return;
      if (state.progress) {
        state.progress = { ...state.progress, lastStage: nextStage };
        saveProgress(state.progress);
      }
      reset(true, nextStage, { clearSave: true });
      return;
    }
    if (id === "resetProgress") {
      state.progress = resetProgress();
      state.autosave = null;
      reset(true, 1, { clearSave: true });
      return;
    }
    if (id === "skipCoach") {
      dismissCoach();
      return;
    }
    if (id === "restartCoach" && op.stage <= 1) {
      try {
        sessionStorage.removeItem("wc-coach-done");
      } catch {}
      state.help = false;
      state.coach = { step: 0, doneAt: 0 };
      manual(state);
      const focusKey = stageConfig(op.stage)?.focus ?? "F2";
      op.command("select", focusKey);
      focusBattlefield(drone, focusKey);
      return;
    }
    if (id === "coachDo") {
      const step = state.coach?.step;
      const focusKey = stageConfig(op.stage)?.focus ?? "F2";
      if (step === 0) {
        if (state.optics.mode !== "drone") state.optics.setMode("drone");
        if (op.selected !== focusKey || drone.span > 520) {
          op.command("select", focusKey);
          focusBattlefield(drone, focusKey);
        }
        if (state.mode !== "aim") action(op.storm && ready(op, "rockets") ? "quick-rockets" : "gun");
        else if (state.target) action("send");
      } else if (step === 1) {
        op.command("select", focusKey);
        action("push");
      } else if (step === 2) {
        action("map");
      } else if (step === 3) {
        dismissCoach();
      }
      return;
    }
    if (state.briefing && !["lang", "catalog", "sound", "help"].includes(id)) {
      if (state.help) return close();
      state.briefing = false;
      const run = id === "start" || id === "startMap" || id === "pause";
      if (host.isPaused() === run) document.getElementById("pauseBtn")?.click();
      const focusKey = stageConfig(op.stage)?.focus ?? "F2";
      if (id === "startMap") {
        manual(state);
        drone.home();
        persistSave(false);
        return;
      }
      if (id === "start" || id === "plan") {
        // Immediately frame the active sector clash instead of staying stuck on an APC ramp.
        focusBattlefield(drone, focusKey);
        persistSave(false);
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
      if (m === "overwatch" || m === "minimap") {
        manual(state);
        drone.fly([state.pipMeta.targetX, state.pipMeta.targetZ], 88);
        state.optics.setMode("drone");
      } else if (m && m !== "drone") {
        manual(state);
        state.optics.setMode(m);
      }
      return;
    }
    if (id.startsWith("feed-")) {
      const targetFeed = id.slice(5);
      manual(state);
      state.directions = false;
      if (targetFeed === "fpv" && !op.fpv) return;
      state.optics?.setMode(targetFeed);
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
      if (pt && drone.sight?.designate(...pt)) {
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
      if (!drone.sight?.designate(...value)) {
        state.failedUntil = performance.now() + 1800;
        return;
      }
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
        state.optics.setMode("drone");
        return;
      }
      if (state.mode === "normal" && !state.help && !state.directions && drone.inbound && drone.feeds) {
        drone.home();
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
      if (!site || site.destroyed != null || !drone.sight?.sites.has(site)) return;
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
      return focus(drone.picture ?? op, drone, op.selected, id !== "inspect" || drone.span <= 240);
    }
    if (id.startsWith("digit")) {
      const n = Number(id.slice(-1)) - 1;
      return action(state.mode === "aim" ? "load" + loads[n] : ["hold", "push", "units"][n]);
    }
    if (op.finished) return;
    if (op.combined && ["truck", "tank", "flak", ...fieldOrders].includes(id)) {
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
        const laser = drone.guides(x, z, op.time);
        const order = { x, z, rounds: state.rounds, laser };
        if (state.weapon === "fpv") {
          const fix = confirmedLock(drone, op, state.target);
          order.contact = fix?.site ? { site: fix.site.id } : fix ? { group: fix.group, car: fix.car } : null;
        }
        if (op.command(state.weapon === "shell" ? "artillery" : state.weapon, k, order)) {
          coachStrike(state, state.target);
          close();
        }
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
    const stepDt = Math.min(0.05, dt);
    time += stepDt;
    if (!state.replay) planner.prepare(op, groundFor(op.impacts));
    const serial = drone.serial;
    if (state.replay) {
      const r = state.replay;
      r.cursor = playTo(op, r.actions, r.cursor, op.time + op.fraction + stepDt * op.rate, () => drone.tick(op));
      if (state.highlights) {
        const hl = state.highlights;
        hl.cutElapsed += stepDt;
        if (hl.cutElapsed >= (hl.cut?.duration ?? 5) || op.finished) {
          loadHighlightCut(hl, hl.idx + 1);
          return;
        }
      } else if (op.finished) return endReplay();
    } else op.advance(stepDt * op.rate, () => drone.tick(op));
    if (!state.replay && !state.highlights && op.combined && op.stage > 0) {
      if (op.finished) {
        if (!stageRecorded) {
          stageRecorded = true;
          if (op.phase === "won") {
            state.progress = recordStageWin(state.progress ?? loadProgress(), op.stage, Math.max(1, op.time - 345));
          }
          clearAutosave();
          state.autosave = null;
        }
      } else {
        const actionCount = op.combined.actions.length;
        if (actionCount !== lastSavedActions) {
          persistSave(true);
        } else if (op.time - lastSavedAt >= 6) {
          persistSave(false);
        }
      }
    }
    // The listener moves with the replacement drone. Keep the battlefield and echoes running.
    if (drone.serial !== serial) state.hover = null;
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
    linkCamera(drone, op);
    const groupsAll = columns(op);
    // Resolve active perspective feed first so FLIR / Helmet / OP spotting feeds directly into observe().
    const optics = state.optics;
    const perspCam = optics && optics.mode !== "drone" ? optics.resolve(op, drone, groupsAll, field, time, lang) : null;
    const pipCanvas = hud?.getPipCanvas?.();
    const pipCam = !state.briefing && !op.finished && pipCanvas && width >= 680
      ? optics?.resolvePiP(op, drone, groupsAll, field, time, lang)
      : null;
    // Refresh sight network at ~15 Hz (and immediately on every sim tick, camera move, or optics/effect change)
    // while keeping smooth 60 FPS interpolated vehicle/troop positions on intermediate sub-frames.
    const obsKey =
      op.time +
      "|" +
      (optics?.mode ?? "drone") +
      "|" +
      (drone.thermal ? 1 : 0) +
      "|" +
      (optics?.thermalPalette ?? 0) +
      "|" +
      (op.impacts.length) +
      "|" +
      (op.combined?.smoke?.length ?? 0) +
      "|" +
      (op.scout ? 1 : 0) +
      "|" +
      (op.heli || op.air ? Math.floor(op.fraction * 8) : 0) +
      "|" +
      Math.round(drone.x / 6) +
      "|" +
      Math.round(drone.z / 6) +
      "|" +
      Math.round(drone.yaw * 24) +
      "|" +
      Math.round(drone.span / 12) +
      "|" +
      (perspCam ? Math.round(perspCam.yaw * 20) + ":" + Math.round(perspCam.view.eye[0] / 2) : "");
    let groups;
    if (obsCache && obsCache.op === op && obsCache.drone === drone && obsCache.key === obsKey && obsCache.skip < 3 && drone.sight) {
      obsCache.skip++;
      const byId = new Map();
      for (const c of obsCache.groups) if (c.g.side === "red") byId.set(c.g.id, c);
      groups = [];
      const motors = drone.sight.motors;
      for (const col of groupsAll) {
        if (col.g.side === "blue") {
          groups.push(col);
        } else {
          const prev = byId.get(col.g.id);
          if (!prev) continue;
          const cars = col.cars.filter((car) => !car.absent && motors?.has(car.motor));
          if (prev.members?.size || cars.length) groups.push({ ...col, cars, members: prev.members, fix: prev.fix, key: prev.key });
        }
      }
    } else {
      groups = observe(drone, op, perspCam, pipCam, groupsAll);
      obsCache = { op, drone, key: obsKey, groups, skip: 0 };
    }
    const scene = (drone.picture = battleView(op, drone));
    for (const feed of [perspCam, pipCam]) {
      if (feed?.meta?.mode === "fpv" && !scene.fpv?.lock) {
        feed.meta.locked = false;
        feed.meta.callsign = "FPV STRIKE";
      }
    }
    // Prepare the first exchange while orders are being placed in planning mode.
    sound.sync(state.briefing || host.isPaused() || op.finished, !state.briefing && !op.finished);
    const activeCam = (state.activeCam = perspCam ?? drone);
    radio.sync(scene, drone, now, (rate) => sound.pingRadio(rate));
    state.radioLines = radio.active(now, lang);
    state.rec = recorder ? { active: recorder.active, elapsed: recorder.elapsed, supported: recorder.supported, saved: now - recorder.savedAt < 2600 } : null;

    // Live PiP Watch Monitor pass: Helmet/BTR/FPV preview in Drone mode, or Overhead Drone / Tactical Map with FOV cone in Optic mode.
    state.pipMeta = pipCam?.meta ?? null;
    if (pipCam && pipCanvas) {
      pipTick++;
      const pMode = pipCam.meta?.mode ?? "";
      const modeChanged = pMode !== lastPipMode;
      lastPipMode = pMode;
      const ctx2d = pipCanvas.getContext("2d");
      if (pMode === "minimap") {
        if (modeChanged || pipTick % 3 === 1) drawTacticalMinimap(ctx2d, pipCam, scene, groups, field, time);
      } else if (modeChanged || pipTick % 6 === 1) {
        const pipFrame = forces(scene, pipCam, lensColumns(groups, pipCam, drone.sight));
        world.renderPiP(pipCanvas, pipCam, pipFrame, time);
        if (pMode === "overwatch") drawOverwatchOverlay(ctx2d, pipCam, scene, groups, field, time);
      }
    } else {
      lastPipMode = "";
    }

    const frame = forces(scene, activeCam, lensColumns(groups, activeCam, drone.sight));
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
    // Copy before returning control to the browser. Both swap chains
    // may discard their drawing buffers after presentation.
    recorder?.tick(wgpuOptics?.output ?? gl.canvas);
    sound.airborne(
      activeCam.view,
      frame.engines,
      height,
      frame.shots,
      scene.reports,
      field,
      op.trails.slice(-220).filter((t) => !redSoldier(t[5]) || drone.sight.people.has(t[5])),
      frame.clock,
      frame.aircraft,
      frame.fires,
      {
        ewStrength: activeCam.ewStrength ?? drone.ewStrength ?? 0,
        altitudeMode: drone.altitudeMode,
        altitude: drone.altitude,
        flightSpeed: drone.flightSpeed ?? 0,
        climbRate: drone.climbRate ?? 0,
        yawRate: drone.yawRate ?? 0,
        underFire: !!drone.attacker,
        lost: !!activeCam.meta?.lost,
        speed: parseFloat(activeCam.meta?.speed) || 0,
        lookYaw: state.optics?.lookYaw ?? 0,
        eta: parseFloat(activeCam.meta?.eta) || 0,
        sight: scene.sight,
        warActive: op.time >= 345,
        lang,
        allies: frame.allies,
        rate: op.rate,
      },
    );

    lastBlast = op.impacts.length;
    syncCoach(now);
    telemetry(c, { ...state, op: scene }, groups, world.smoke, time, lang, activeCam);
    gl.canvas.style.cursor = state.mode === "aim" || state.mode === "ping" ? "crosshair" : "grab";
    state.wgpu = wgpuOptics?.debug() ?? { available: false, enabled: false, active: false, backend: "webgl2" };
    hud.update(state, lang, scene);
  }
  function onActivate() {
    if (controller) return;
    world = aerial(gl);
    wgpuOptics = createWebGpuOptics(gl.canvas);
    recorder = new ClipRecorder(gl.canvas, host.audio, 15);
    hud = mountHud(host, action);
    if (!document.getElementById("winter-style")) {
      const hudEl = document.getElementById("winter");
      if (hudEl) hudEl.style.visibility = "hidden";
      const reveal = () => {
        if (hudEl) hudEl.style.visibility = "";
      };
      style = document.createElement("link");
      style.id = "winter-style";
      style.rel = "stylesheet";
      style.href = new URL("./hud.css", import.meta.url).href;
      style.onload = style.onerror = reveal;
      document.head.append(style);
      setTimeout(reveal, 600);
    }
    controller = new AbortController();
    gestures(gl.canvas, state, host, action, controller.signal);
    const flushSave = () => persistSave(false);
    window.addEventListener("pagehide", flushSave, { signal: controller.signal });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.visibilityState === "hidden") flushSave();
      },
      { signal: controller.signal },
    );
    previous = performance.now();
  }
  function onDeactivate() {
    persistSave(false);
    cancelReplay();
    controller?.abort();
    controller = null;
    state.drone.clear();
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
    const { phase, time, fraction, selected, rate, ammo, shell, owned } = op;
    const scene = drone.picture;
    const net = drone.sight;
    return {
      stage: op.stage,
      stageHold: op.stageHold ?? 0,
      stageStatus: stageStatus(op, "en"),
      progress: state.progress ?? null,
      autosave: state.autosave ? { stage: state.autosave.stage, time: state.autosave.time, actions: state.autosave.actions.length } : null,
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
      incoming: scene?.incoming ?? null,
      visibility: {
        linked: !!net?.linked,
        scouting: !!net?.scout,
        infantry: net?.people.size ?? 0,
        vehicles: net?.motors.size ?? 0,
        sites: net?.sites.size ?? 0,
        contacts: [...(drone.reports ?? [])].map(([id, r]) => ({ ...r, live: drone.live?.has(id) ?? false })),
      },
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
        airTracks: op.combined.airTracks,
        ewUntil: op.combined.jammer?.until ?? 0,
        armour: op.blue.filter((g) => g.to && g.strength && ["tank", "flak"].includes(g.role))
          .map((g) => ({ role: g.role, to: g.to, deployed: !!g.members && !g.back,
            disabled: !!g.driveDamage[0]?.disabled, reload: Math.max(0, (g.aaReady ?? 0) - op.time) })),
      },
      director: !!state.director,
      storm: !!op.storm,
      rockets: op.rockets,
      heli: op.heli,
      fpv: scene?.fpv && { x: scene.fpv.x, z: scene.fpv.z, lock: !!scene.fpv.lock, at: scene.fpv.at },
      strikes: scene?.storm?.strikes,
      wrecks: scene?.wrecks.length ?? 0,
      order: op.pendingOrder(),
      shots: (scene?.fire ?? [])
        .filter((e) => e.vehicle && e.at <= time + fraction)
        .map((e) => ({ side: e.side, rocket: e.rocket, hit: e.hit })),
      owned,
      goal,
      advanced: op.advanced,
      split: op.split,
      impacts: scene?.impacts.map(({ key, points, time, source }) => ({ key, points, time, source })) ?? [],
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
      sectors: Object.fromEntries(keys.map((k) => [k, sectorReport(op, drone, k)])),
    };
  }
  const hotkeys = {
    KeyT: "thermal",
    KeyC: "director",
    KeyF: "gun",
    KeyV: "quick-scout",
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
    reset: () => reset(true, state.stage, { clearSave: true }),
    extraKeys: [
      "KeyV",
      "KeyP",
      "KeyT",
      "KeyC",
      "KeyZ",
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
      if (code === "KeyM" && state.optics?.mode !== "helmet") {
        if (!repeat) action("sound");
        return;
      }
      if (state.briefing && !hotkeys[code]) return;
      if (hotkeys[code]) {
        if (!repeat) action(hotkeys[code]);
        return;
      }
      if (state.optics && state.optics.mode !== "drone") {
        // Helmet Cam is physically strapped to the soldier's helmet; only BTR turret & OP Mast pan/zoom.
        if (state.optics.mode === "vehicle" || state.optics.mode === "op") {
          if (code === "KeyQ" || code === "ArrowLeft") state.optics.pan(28, 0);
          else if (code === "KeyE" || code === "ArrowRight") state.optics.pan(-28, 0);
          else if (code === "ArrowUp" || code === "KeyW") state.optics.pan(0, 18);
          else if (code === "ArrowDown" || code === "KeyS") state.optics.pan(0, -18);
          else if (code === "Equal") state.optics.zoomBy(1.18);
          else if (code === "Minus") state.optics.zoomBy(0.85);
        }
        return;
      }
      if (/^(Key[WASDQE]|Arrow.+|Equal|Minus)$/.test(code)) manual(state);
      state.drone.key({ code });
    },
    onKeyUp(code) {
      state.drone.held.delete(code);
    },
  };
}

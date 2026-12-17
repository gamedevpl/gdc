import { resolution } from "./resolution.js";
import { Operation, sectors, keys, limits, goal } from "./operation.js";
import { Drone } from "./drone.js";
import { aerial } from "./aerial.js";
import { columns, forces } from "./sector.js";
import { observe } from "./intelligence.js";
import { groundFor } from "./navigation.js";
import { telemetry } from "./recon.js";
import { gestures } from "./gestures.js";
import { ready } from "./support.js";
import { canLoad, loads } from "./battery.js";
import { mountHud } from "./hud.js";
import { createWinterAudio } from "./audio.js";

const next = (values, v) => values[(values.indexOf(v) + 1) % values.length];
export function createEntry(gl, host) {
  const quality = resolution();
  const sound = createWinterAudio(host.audio);
  const state = {};
  let world, hud, controller, previous, time, lastBlast, style;
  function close() {
    Object.assign(state, { mode: "normal", target: null, hover: null, help: false, directions: false, failedUntil: 0 });
  }
  function reset(opening = false) {
    sound.reset();
    close();
    const op = (state.op = new Operation()),
      drone = (state.drone = new Drone({}));
    op.command("select", "G5");
    op.command("start");
    if (opening) {
      op.advance(345);
      op.rate = 1;
      drone.home();
      drone.step(2, 0);
    }
    time = lastBlast = 0;
    state.rounds = 3;
    state.weapon = "shell";
  }
  reset(true);
  function action(id, value) {
    const { op, drone } = state;
    const k = op.selected;
    state.directions = false;
    if (id === "close") return close();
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
    if (id === "map") return drone.home();
    if (id === "plus" || id === "minus")
      return drone.zoom(0, 0, drone.width, drone.height, drone.cam.dist * (id === "plus" ? 0.5 : 2));
    if (id === "rate") {
      op.rate = next([1, 5, 15], op.rate);
      return;
    }
    if (id === "inspect") {
      const focus = sectors[k].at;
      drone.fly(focus, drone.span <= 240 ? 76 : 236);
      return;
    }
    if (id.startsWith("digit")) {
      const n = Number(id.slice(-1)) - 1;
      return action(state.mode === "aim" ? "load" + loads[n] : ["hold", "push", "units"][n]);
    }
    if (op.finished) return;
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
    if (id === "gun" && ["shell", "air", "scout"].some((kind) => ready(op, kind))) {
      if (state.mode === "aim") return close();
      close();
      state.mode = "aim";
      state.weapon = ["shell", "air", "scout"].find((kind) => ready(op, kind));
      if (!canLoad(op, state.rounds)) state.rounds = 1;
      return;
    }
    if (state.mode === "aim") {
      if (id.startsWith("load") && canLoad(op, Number(id.slice(4)))) {
        state.rounds = Number(id.slice(4));
        state.weapon = "shell";
      }
      if ((id === "air" || id === "scout") && ready(op, id)) state.weapon = id;
      if (id === "send" && state.target) {
        const [x, z] = state.target;
        if (op.command(state.weapon === "shell" ? "artillery" : state.weapon, k, { x, z, rounds: state.rounds }))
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
    if (!op.running) return;
    time += dt;
    const serial = drone.serial;
    op.advance(dt * op.rate, () => drone.tick(op));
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
    drone.step(Math.min(0.1, (now - previous) / 1000), op.fraction);
    previous = now;
    const field = groundFor(op.impacts);
    field.refresh();
    const height = (drone.floor = field.height);
    observe(drone, op);
    const groups = columns(op).filter((c) => c.g.side === "blue" || drone.live.has(c.g.id) || drone.span < 650);
    sound.sync(host.isPaused() || op.finished);

    const frame = forces(op, drone, groups);
    world.render(w, h, drone, frame, time);
    const event = op.impacts.length > lastBlast ? op.impacts.at(-1) : null;
    const { x, z } = event?.points[0] || {};
    sound.airborne(
      drone.view,
      frame.engines,
      height,
      frame.shots,
      event && { point: [x, height(x, z), z], serial: op.impacts.length },
      field,
      op.trails,
      frame.clock,
      frame.aircraft,
    );

    lastBlast = op.impacts.length;
    telemetry(c, state, groups, world.smoke, time);
    gl.canvas.style.cursor = state.mode === "aim" ? "crosshair" : "grab";
    hud.update(state, lang);
  }
  function onActivate() {
    if (controller) return;
    world = aerial(gl);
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
    controller?.abort();
    controller = null;
    state.drone.clear();
    gl.canvas.style.cursor = "";
    sound.sync(true);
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
      pushing: op.orders[selected].stance === "push",
      drone: drone.debug(),
      audio: sound.debug(),
      sectors: Object.fromEntries(keys.map((k) => [k, op.status(k)])),
    };
  }
  const hotkeys = {
    KeyF: "gun",
    Enter: "send",
    Escape: "close",
    KeyZ: "undo",
    Home: "map",
    Digit1: "digit1",
    Digit2: "digit2",
    Digit3: "digit3",
    Space: "pause",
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
    extraKeys: ["KeyZ", "Home", "Equal", "Minus", "Escape"],
    onAction: action,
    getActions(lang) {
      return ["push", "hold"].map((id, i) => ({
        id,
        label: (lang === "pl" ? ["Natarcie", "Obrona"] : ["Advance", "Hold"])[i],
        pressed: state.op.orders[state.op.selected].stance === id,
      }));
    },
    onKeyDown(code, repeat) {
      if (hotkeys[code]) {
        if (!repeat) action(hotkeys[code]);
        return;
      }
      state.drone.key({ code });
    },
    onKeyUp(code) {
      state.drone.held.delete(code);
    },
  };
}

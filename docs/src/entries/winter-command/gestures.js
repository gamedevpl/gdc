import { aimPoint } from "./coach.js";
import { feedPins, tune } from "./observers.js";
import { manual } from "./director.js";
import { onMap } from "./battery.js";
import { overview } from "./command-map.js";
import { cellAt, distance } from "./routes.js";

export function gestures(canvas, state, host, dispatch, signal) {
  const active = new Map();
  let lastTap;
  function listen(type, handler) {
    canvas.addEventListener(
      type,
      (e) => {
        e.stopImmediatePropagation();
        handler(e);
      },
      { capture: true, signal, passive: false },
    );
  }
  function ndc(x, y) {
    return [(2 * x) / canvas.clientWidth - 1, 1 - (2 * y) / canvas.clientHeight];
  }
  function camOf() {
    return state.activeCam ?? state.drone;
  }
  function look(x, y) {
    const p = camOf().ground(...ndc(x, y));
    return p && onMap(p) ? aimPoint(state, p) : null;
  }
  function tap(x, y) {
    const { drone, op, optics } = state;
    if (state.help) {
      dispatch("close");
      return;
    }
    const pt = look(x, y);
    if (state.mode === "aim") {
      if (pt) state.target = pt;
      return;
    }
    if (state.mode === "ping") {
      if (pt) dispatch("placePing", pt);
      return;
    }
    if (state.mode === "units") {
      dispatch("close");
      return;
    }
    state.directions = false;
    // In first-person perspective feeds (Helmet/Vehicle/OP/FPV), tapping terrain sets a tactical laser/spotter ping!
    if (optics && optics.mode !== "drone") {
      if (pt) dispatch("placePing", pt);
      return;
    }
    const pin = feedPins(drone, op).find((p) => Math.hypot(p.x - x, p.y - y) < 14);
    if (pin) {
      op.command("select", pin.key);
      tune(drone, pin.key);
      return;
    }
    if (!pt) return;
    const key = cellAt(pt);
    const now = performance.now();
    const isDouble = lastTap?.key === key && now - lastTap.time < 380;
    if (key !== op.selected) op.split = false;
    op.command("select", key);
    if (!overview(drone)) {
      // Single click selects without jarring 3x dive; double-click flies closer smoothly.
      if (isDouble) drone.fly(pt, Math.max(22, drone.span * 0.48));
    } else if (isDouble) {
      drone.fly(pt, 236);
    } else if (!op.finished) {
      const s = op.status(key);
      state.directions = !!(s.line + s.support);
    }
    lastTap = { key, time: now };
  }
  listen("pointerdown", (e) => {
    manual(state);
    host.audio.unlock();
    canvas.setPointerCapture(e.pointerId);
    const at = [e.clientX, e.clientY];
    // Support Right-click, Middle-click, Shift+Left-click, or Alt+Left-click for easy orbit.
    const rotate = e.button === 2 || e.button === 1 || e.shiftKey || e.altKey;
    active.set(e.pointerId, { at, origin: at, moved: false, rotate });
    if (active.size > 1) {
      state.directions = false;
      for (const p of active.values()) p.moved = true;
    }
  });
  listen("pointermove", (e) => {
    const { drone, optics } = state;
    const pt = [e.clientX, e.clientY],
      a = active.get(e.pointerId);
    if (!a) {
      if (state.mode === "aim" || state.mode === "ping" || overview(drone) || (optics && optics.mode !== "drone"))
        state.hover = look(...pt);
      return;
    }
    const { width: w, height: h } = drone;
    if (active.size === 2) {
      const b = [...active.values()].find((p) => p !== a);
      const prior = distance(b.at, a.at),
        next = distance(b.at, pt);
      if (prior > 3 && next > 3) {
        if (optics && optics.mode !== "drone") optics.zoomBy(next / prior);
        else drone.zoom(...ndc((pt[0] + b.at[0]) / 2, (pt[1] + b.at[1]) / 2), w, h, (drone.cam.dist * prior) / next);
      }
    } else {
      a.moved ||= distance(a.origin, pt) > 5;
      if (a.moved) {
        state.directions = false;
        state.hover = null;
        const dx = pt[0] - a.at[0],
          dy = pt[1] - a.at[1];
        if (optics && optics.mode !== "drone") optics.pan(dx, dy);
        else drone.drag(dx, dy, w, h, a.rotate);
      }
    }
    a.at = pt;
  });
  listen("pointerup", (e) => {
    const p = active.get(e.pointerId);
    active.delete(e.pointerId);
    if (!p || p.moved) return;
    if (p.rotate) dispatch("close");
    else tap(e.clientX, e.clientY);
  });
  listen("pointerleave", () => (state.hover = null));
  for (const type of ["pointercancel", "lostpointercapture"])
    listen(type, (e) => {
      active.delete(e.pointerId);
    });
  listen("wheel", (e) => {
    e.preventDefault();
    manual(state);
    state.directions = false;
    state.hover = null;
    const { drone: d, optics } = state;
    if (optics && optics.mode !== "drone") {
      optics.zoomBy(Math.exp(-Math.max(-0.4, Math.min(0.4, e.deltaY * (e.deltaMode ? 0.1 : 0.0022)))));
      return;
    }
    d.zoom(
      ...ndc(e.clientX, e.clientY),
      d.width,
      d.height,
      d.cam.dist * Math.exp(Math.max(-0.51, Math.min(0.51, e.deltaY * (e.deltaMode ? 0.12 : 0.003)))),
    );
  });
  window.addEventListener(
    "blur",
    () => {
      state.drone.clear();
      active.clear();
      state.directions = false;
    },
    { signal },
  );
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
}

import { onMap } from "./battery.js";
import { sectors, keys, distance } from "./routes.js";

export function gestures(canvas, state, host, dispatch, signal) {
  const active = new Map();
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
  function look(x, y) {
    const p = state.drone.ground(...ndc(x, y));
    return onMap(p) ? p : null;
  }
  function tap(x, y) {
    const { drone, op } = state;
    if (state.help) {
      dispatch("close");
      return;
    }

    const pt = look(x, y);
    if (state.mode === "aim") {
      state.target = pt;
      return;
    }
    if (state.mode === "units") {
      dispatch("close");
      return;
    }
    if (!pt) return;
    const key = keys.find((k) => distance(sectors[k].at, pt) < Math.max(145, (drone.span / drone.height) * 22));
    if (key) op.command("select", key);
    if (drone.span >= 650) drone.fly(key ? sectors[key].at : pt, 210);
    else drone.fly(pt, Math.max(14, drone.span * 0.35));
  }
  listen("pointerdown", (e) => {
    host.audio.unlock();
    canvas.setPointerCapture(e.pointerId);
    const at = [e.clientX, e.clientY];
    active.set(e.pointerId, { at, origin: at, moved: false, rotate: e.button === 2 || e.shiftKey });
    if (active.size > 1) for (const p of active.values()) p.moved = true;
  });
  listen("pointermove", (e) => {
    const { drone } = state;
    const pt = [e.clientX, e.clientY],
      a = active.get(e.pointerId);
    if (!a) {
      if (state.mode === "aim") state.hover = look(...pt);
      return;
    }
    const { width: w, height: h } = drone;
    if (active.size === 2) {
      const b = [...active.values()].find((p) => p !== a);
      const prior = distance(b.at, a.at),
        next = distance(b.at, pt);
      if (prior > 3 && next > 3)
        drone.zoom(...ndc((pt[0] + b.at[0]) / 2, (pt[1] + b.at[1]) / 2), w, h, (drone.cam.dist * prior) / next);
    } else {
      a.moved ||= distance(a.origin, pt) > 5;
      if (a.moved) drone.drag(pt[0] - a.at[0], pt[1] - a.at[1], w, h, a.rotate);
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
  for (const type of ["pointercancel", "lostpointercapture"]) listen(type, (e) => active.delete(e.pointerId));
  listen("wheel", (e) => {
    e.preventDefault();
    const d = state.drone;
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
    },
    { signal },
  );
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
}

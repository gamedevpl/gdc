import { onMap } from "./battery.js";
import { overview } from "./command-map.js";
import { cellAt, distance, hq } from "./routes.js";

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
    const key = cellAt(pt);
    op.command("select", key);
    if (!overview(drone)) drone.fly(pt, Math.max(14, drone.span * 0.35));
    else if (lastTap?.key === key && performance.now() - lastTap.time < 380) drone.fly(pt, 236);
    lastTap = { key, time: performance.now() };
  }
  listen("pointerdown", (e) => {
    host.audio.unlock();
    canvas.setPointerCapture(e.pointerId);
    const at = [e.clientX, e.clientY];
    active.set(e.pointerId, { at, origin: at, moved: false, rotate: e.button === 2 || e.shiftKey });
    const point = look(...at),
      key = point && cellAt(point);
    if (active.size > 1) {
      state.stroke = null;
      for (const p of active.values()) p.moved = true;
    } else if (
      key &&
      state.mode === "normal" &&
      !state.help &&
      !state.op.finished &&
      overview(state.drone) &&
      e.button === 0 &&
      !e.shiftKey &&
      (state.op.status(key).line || key === cellAt(hq))
    ) {
      state.stroke = { from: key, points: [point] };
    }
  });
  listen("pointermove", (e) => {
    const { drone } = state;
    const pt = [e.clientX, e.clientY],
      a = active.get(e.pointerId);
    if (!a) {
      if (state.mode === "aim" || overview(drone)) state.hover = look(...pt);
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
      if (a.moved && state.stroke) {
        const world = look(...pt);
        if (world) {
          const points = state.stroke.points;
          if (points.length < 2 || distance(points.at(-2), world) > 115) points.push(world);
          else points[points.length - 1] = world;
        }
      } else if (a.moved) drone.drag(pt[0] - a.at[0], pt[1] - a.at[1], w, h, a.rotate);
    }
    a.at = pt;
  });
  listen("pointerup", (e) => {
    const p = active.get(e.pointerId);
    active.delete(e.pointerId);
    const stroke = state.stroke;
    state.stroke = null;
    if (p?.moved && stroke) {
      const world = look(e.clientX, e.clientY);
      if (world && cellAt(world) !== stroke.from) {
        const via = stroke.points
          .slice(1, -1)
          .filter((_, i) => i % Math.max(1, Math.ceil(stroke.points.length / 32)) === 0);
        dispatch("march", { key: cellAt(world), from: stroke.from, via });
      }
    }
    if (!p || p.moved) return;
    if (p.rotate) dispatch("close");
    else tap(e.clientX, e.clientY);
  });
  listen("pointerleave", () => (state.hover = null));
  for (const type of ["pointercancel", "lostpointercapture"])
    listen(type, (e) => {
      if (active.delete(e.pointerId)) state.stroke = null;
    });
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
      state.stroke = null;
    },
    { signal },
  );
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
}

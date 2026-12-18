import { intel } from "./intelligence.js";
import { headings, neighbor, sectors } from "./routes.js";
import { overview } from "./command-map.js";
import { icon } from "./symbols.js";
import { goal, clock } from "./operation.js";
import { ready, delays, supportPattern, patrolTime } from "./support.js";
import { loads, canLoad, fireDelay, dangerClose, onMap, stock, reload } from "./battery.js";

const words = {
  cancel: ["Anuluj rozkaz · Z", "Cancel order · Z"],
  "abort-shell": ["Przerwij ostrzał", "Cancel barrage"],
  "abort-air": ["Odwołaj nalot", "Cancel airstrike"],
  "abort-scout": ["Odwołaj rozpoznanie", "Recall scout"],
  air: ["Nalot", "Airstrike"],
  scout: ["Dron rozpoznawczy", "Scout drone"],
  incoming: ["Ostrzał wroga", "Incoming fire"],
  raid: ["Wrogi nalot", "Enemy airstrike"],
  edge: ["Przesuń cel w głąb mapy", "Move the mark away from the border"],
  split: ["Przenieś tylko jeden pluton", "Move one platoon only"],
  "dir-advance": ["Naprzód", "Advance"],
  "dir-fallback": ["Cofnij", "Fall back"],
  "dir-leftFlank": ["Lewa flanka", "Left flank"],
  "dir-rightFlank": ["Prawa flanka", "Right flank"],
  "dir-defend": ["Broń tutaj", "Hold here"],
  inspect: ["Zbliżenie", "Inspect"],
  losses: ["Odwrót po stratach", "Withdrawal at loss limit"],
  expired: ["Odwrót o wyznaczonej porze", "Scheduled withdrawal"],
  blocked: ["Zatrzymani w", "Stopped at"],
  failed: ["Brak wolnej piechoty lub czasu na dojazd", "No spare infantry or time to reach this sector"],
  catalog: ["Katalog GDC", "GDC catalog"],
  lang: ["English", "Polski"],
  pause: ["Pauza / wznów · P", "Pause / resume · P"],
  reset: ["Od początku · R", "Restart · R"],
  rate: ["Tempo symulacji", "Simulation speed"],
  sound: ["Dźwięk · M", "Sound · M"],
  help: ["Jak grać", "Field guide"],
  plus: ["Przybliż", "Zoom in"],
  minus: ["Oddal", "Zoom out"],
  map: ["Cały front · Home", "Entire front · Home"],
  push: ["Szturm piechoty · 2", "Infantry assault · 2"],
  attack: ["Szturm", "Assault"],
  guard: ["Broń", "Defend"],
  control: ["Kontrola sektora", "Sector control"],
  objective: [
    "O 15:00 utrzymaj piechotą 5 sektorów D–I, w tym 3 w D–G.",
    "At 15:00 hold 5 sectors in D–I with infantry, including 3 in D–G.",
  ],
  resume: ["▶ Wznów · P", "▶ Resume · P"],
  hold: ["Broń pozycji · 1", "Hold ground · 1"],
  gun: ["Artyleria, nalot i rozpoznanie · F", "Artillery, airstrike and recon · F"],
  units: ["Odwody i warunki odwrotu", "Reserves and fallback orders"],
  line: ["Wyślij piechotę", "Send infantry"],
  support: ["Wyślij wsparcie KM", "Send machine guns"],
  offLine: ["Wycofaj pluton", "Recall infantry"],
  offSupport: ["Wycofaj KM", "Recall machine guns"],
  until: ["Utrzymaj do", "Hold until"],
  threshold: ["Odwrót po stratach", "Withdraw at losses of"],
  withdraw: ["Wycofaj cały sektor", "Withdraw all forces"],
  close: ["Anuluj · Esc", "Cancel · Esc"],
  send: ["Ognia · Enter", "Fire · Enter"],
  aim: ["Wskaż cel w terenie", "Mark a target"],
  danger: ["Uwaga, swoi w zasięgu", "Friendly troops in range"],
  lost: ["Dolot", "En route"],
  won: ["Utrzymano front", "Front held"],
  defeat: ["Front przełamany", "Front lost"],
};
const text = (el, v) => {
  if (el.textContent !== String(v)) el.textContent = v;
};
const pressed = (el, on) => {
  if (el.getAttribute("aria-pressed") !== String(on)) el.setAttribute("aria-pressed", on);
};
const label = (el, v) => {
  if (el.ariaLabel !== v) el.setAttribute("aria-label", v);
};
function picture(el, name) {
  if (el.dataset.symbol === name) return;
  el.dataset.symbol = name;
  el.querySelector("svg").outerHTML = icon(name);
}

export function mountHud(host, dispatch) {
  const root = document.createElement("section");
  root.id = "winter";
  document.querySelector("main").append(root);
  document.body.classList.add("winter-session");
  let lang, mode, tip, hover, delay;
  const word = (id) => words[id]?.[lang === "pl" ? 0 : 1] || id;
  const find = (selector) => root.querySelector(selector);
  const btn = (id) => find(`[data-cmd="${id}"]`);
  function button(id, name = id, extra = "", cls = "") {
    return `<button type="button" class="${cls}" data-cmd="${id}" aria-label="${word(id)}">${name ? icon(name) : ""}${extra}</button>`;
  }
  function rail(mode) {
    const plate = (html) => `<div class="plate">${html}</div>`;
    const close = button("close");
    if (mode === "aim")
      return plate(
        loads.map((n) => button("load" + n, "salvo" + n, `<b>×${n}</b>`)).join("") +
          "<hr>" +
          button("air", "air", "<b></b>") +
          button("scout", "drone", "<b></b>") +
          "<hr>" +
          button("send", "fire", `<b>${fireDelay}s</b>`) +
          close,
      );
    if (mode === "units")
      return plate(
        ["line", "support"]
          .map(
            (role) =>
              button(role === "line" ? "offLine" : "offSupport", "minus", "", "small") +
              button(role, role, "<b></b>", "unit") +
              button("add" + role, "plus", "", "small") +
              "<hr>",
          )
          .join("") +
          button("until", "timer", "<b></b>") +
          button("threshold", "loss", "<b></b>") +
          button("withdraw", "retreat") +
          close,
      );
    return (
      plate(
        button("inspect", "inspect", "<span></span>", "sector") +
          '<div class="strength"><b></b><small></small></div><i class="control" role="meter" aria-valuemin="-40" aria-valuemax="40"></i>',
      ) +
      plate(
        button("hold", "shield", "<b>" + word("guard") + "</b>", "order") +
          button("push", "push", "<b>" + word("attack") + "</b>", "order") +
          "<hr>" +
          button("units", "truck", "<b></b>", "reserves"),
      ) +
      plate(button("gun", "gun", '<b></b><i class="meter"></i>', "gun"))
    );
  }
  function build() {
    root.innerHTML = `<div class="top">
 <div class="plate">${document.getElementById("catalogBtn") ? button("catalog", "grid") : ""}
 <div class="watch">${icon("timer")}<span class="time"><b></b><small> / 15:00</small></span></div>
 ${button("rate", "speed", "<b></b>")}<div class="beacons"></div></div>
 <div class="plate">${button("pause") + button("reset") + button("sound") + button("help") + (document.getElementById("lang") ? button("lang", null, lang === "pl" ? "EN" : "PL") : "")}</div>
 </div>
 <div class="flight plate">${button("map")}<div class="alt">${icon("drone")}<span></span><i></i><b></b></div>${button("plus") + button("minus")}</div>

 <div class="directions" hidden>${
   button("split", "line", "<b>1</b>") +
   button("dir-defend", "shield") +
   Object.keys(headings)
     .map((id) => button("dir-" + id, id.endsWith("Flank") ? "flank" : id))
     .join("")
 }</div>
 <div class="recalls plate" hidden>${button("cancel", "undo", "<b></b>") + ["shell", "air", "scout"].map((kind, i) => button("abort-" + kind, ["gun", "air", "drone"][i], "<b></b>" + icon("close"))).join("")}</div>
 <div class="rail"></div><div class="banner" role="status" hidden></div><div class="tip" hidden></div>`;
    tip = find(".tip");
    mode = null;
  }
  function hide() {
    clearTimeout(delay);
    hover = null;
    if (tip) tip.hidden = true;
  }
  function show() {
    if (!hover?.isConnected || hover.disabled || !hover.getClientRects().length) return hide();
    const b = hover.getBoundingClientRect();
    text(tip, hover.ariaLabel);
    tip.hidden = false;
    const w = tip.offsetWidth / 2 + 8;
    tip.style.left = Math.max(w, Math.min(innerWidth - w, b.left + b.width / 2)) + "px";
    tip.style.top = (b.top < 65 ? b.bottom + tip.offsetHeight + 6 : b.top - (find(".banner").hidden ? 8 : 46)) + "px";
  }
  function point(e) {
    const b = e.target.closest("button");
    if (!b || b === hover || b.matches(":disabled")) return;
    hide();
    hover = b;
    delay = setTimeout(show, e.type === "focusin" ? 50 : 370);
  }
  root.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "touch") point(e);
  });
  root.addEventListener("pointerout", (e) => {
    if (!e.relatedTarget || !hover?.contains(e.relatedTarget)) hide();
  });
  root.addEventListener("focusin", point);
  root.addEventListener("focusout", hide);
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    hide();
    host.audio.unlock();
    dispatch(b.dataset.cmd);
  });
  function compass(state, stats) {
    const { op, drone, mode, help } = state;
    const ring = find(".directions");
    if (!overview(drone) || op.finished || !(stats.line || stats.support)) state.directions = false;
    ring.hidden = !state.directions || mode !== "normal" || help;
    if (ring.hidden) return;
    const k = op.selected;
    const [x, y] = drone.screen(...sectors[k].center);
    ring.style.left = x + "px";
    ring.style.top = y + "px";
    btn("split").hidden = op.blue.filter((g) => g.to === k && g.strength && g.role === "line" && !g.back).length < 2;
    pressed(btn("split"), op.split);
    label(btn("dir-defend"), word("dir-defend") + " · " + k);
    for (const id of Object.keys(headings)) {
      const dest = neighbor(k, id),
        b = btn("dir-" + id);
      b.hidden = !dest;
      if (!dest) continue;
      label(b, word("dir-" + id) + " · " + dest);
      const [u, v] = drone.screen(...sectors[dest].center);
      const angle = Math.atan2(v - y, u - x);
      const r = Math.max(45, Math.min(86, Math.hypot(u - x, v - y) * 0.63));
      b.style.left = r * Math.cos(angle) + "px";
      b.style.top = r * Math.sin(angle) + "px";
      b.style.setProperty("--turn", angle + "rad");
    }
  }
  function update(state, locale) {
    const { op, drone, mode: panel, rounds, target, help } = state;
    if (lang !== locale) {
      hide();
      lang = locale;
      build();
    }
    if (mode !== panel) {
      hide();
      mode = panel;
      find(".rail").className = "rail " + mode;
      find(".rail").innerHTML = rail(mode);
    }
    document.body.classList.toggle("winter-help", help);
    pressed(btn("help"), help);
    const paused = host.isPaused();
    picture(btn("pause"), paused ? "play" : "pause");
    pressed(btn("pause"), paused);
    picture(btn("sound"), host.audio.getSfxOn() ? "sound" : "mute");
    text(find(".time b"), clock(op.time));
    text(btn("rate").querySelector("b"), op.rate + "×");
    const alt = find(".alt");
    alt.classList.toggle("risk", !!drone.attacker);
    const lens = alt.querySelector("b");
    lens.hidden = drone.magnification < 1.1 && !drone.inbound;
    text(lens, drone.inbound ? "#" + drone.serial : drone.magnification.toFixed(1) + "×");
    for (const id of ["map", "plus", "minus"]) btn(id).disabled = !!drone.inbound;
    alt.style.setProperty("--charge", 100 * drone.signal + "%");
    text(find(".alt span"), Math.round(drone.altitude) + "m");
    const selected = op.selected,
      order = op.orders[selected];
    const stats = op.status(selected);
    compass(state, stats);
    text(find(".beacons"), "D–I " + op.owned + "/" + goal + " · D–G " + op.advanced + "/3");
    const total = (role) => op.available.filter((g) => !role || g.role === role).reduce((s, g) => s + g.strength, 0);
    const banner = find(".banner");
    let message = "",
      warn = false;
    const ticket = op.pendingOrder(),
      undo = btn("cancel");
    undo.hidden = !ticket;
    if (ticket) {
      const title = ticket.from && ticket.from !== ticket.to ? ticket.from + "→" + ticket.to : ticket.to;
      label(undo, word("cancel") + " · " + title);
      text(undo.querySelector("b"), title);
    }
    const tasks = ["shell", "air", "scout"];
    for (const kind of tasks) {
      const job = op[kind],
        b = btn("abort-" + kind);
      b.hidden = !job;
      if (!job) continue;
      const left = job.at - op.time;
      label(b, word("abort-" + kind) + " · " + job.key);
      text(
        b.querySelector("b"),
        left > 0 ? left + "s" : kind === "scout" ? left + patrolTime + "s" : "×" + (job.points.length + left - 1),
      );
    }
    find(".recalls").hidden = mode !== "normal" || op.finished || help || (!ticket && !tasks.some((k) => op[k]));
    if (mode === "normal") {
      text(btn("inspect").querySelector("span"), selected);
      const report = intel(drone, selected);
      text(
        find(".strength b"),
        stats.present + (stats.inbound ? " ↑" + stats.inbound : "") + (stats.departing ? " ↓" + stats.departing : ""),
      );
      text(find(".strength small"), report.current ? report.count : report.seen ? "~" + report.count : "?");
      const bar = find(".control");
      bar.hidden = !(stats.present || order.owner === "blue" || report.current);
      if (!bar.hidden) {
        const value = Math.round(order.control);
        label(bar, word("control") + " · " + selected);
        if (bar.getAttribute("aria-valuenow") !== String(value)) {
          bar.setAttribute("aria-valuenow", String(value));
          bar.style.setProperty("--position", 50 + value * 1.25 + "%");
        }
      }
      for (const name of ["push", "hold"]) {
        const b = btn(name);
        pressed(b, stats.line > 0 && name === order.stance);
        label(b, selected + " · " + word(name));
        b.disabled = op.finished;
      }
      text(btn("units").querySelector("b"), total());
      const gun = btn("gun");
      gun.classList.toggle("cooling", !!op.readyAt);
      gun.disabled = !tasks.some((k) => ready(op, k));
      text(gun.querySelector("b"), op.readyAt ? op.readyAt + "s" : op.ammo);
      gun
        .querySelector(".meter")
        .style.setProperty(
          "--charge",
          (op.readyAt ? 100 * (1 - op.readyAt / (fireDelay + reload + 5)) : (100 * op.ammo) / stock) + "%",
        );
    } else if (mode === "aim") {
      for (const n of loads) {
        const b = btn("load" + n);
        pressed(b, state.weapon === "shell" && n === rounds);
        label(b, `${word("gun")} · ×${n} / ${op.ammo}`);
        b.disabled = !canLoad(op, n);
      }
      const kind = state.weapon;
      for (const name of ["air", "scout"]) {
        const b = btn(name);
        pressed(b, kind === name);
        b.disabled = !ready(op, name);
        text(b.querySelector("b"), (b.disabled ? Math.max(0, op.cooldown[name] - op.time) : delays[name]) + "s");
      }
      const points = target ? supportPattern(kind, target, rounds) : [];
      const edge = points.some((p) => !onMap([p.x, p.z]));
      text(btn("send").querySelector("b"), delays[kind] + "s");
      picture(btn("send"), kind === "scout" ? "drone" : kind === "air" ? "air" : "fire");
      btn("send").disabled = !target || edge || !ready(op, kind);
      warn = !!target && (edge || (kind !== "scout" && dangerClose(op, points, delays[kind])));
      btn("send").classList.toggle("danger", warn);
      if (!target) message = word("aim");
      else if (edge) message = word("edge");
      else if (warn) message = word("danger");
    } else {
      for (const role of ["line", "support"]) {
        const b = btn(role),
          add = btn("add" + role),
          remove = btn(role === "line" ? "offLine" : "offSupport");
        const n = stats[role];
        text(b.querySelector("b"), n + "/" + total(role));
        label(add, word(role));
        label(b, word(role));
        add.disabled = b.disabled = !total(role) || !op.canArrive(selected);
        remove.disabled = !n;
      }
      for (const id of ["until", "threshold"]) {
        const v = id === "until" ? clock(order[id]) : order[id] * 100 + "%";
        text(btn(id).querySelector("b"), v);
        label(btn(id), word(id) + " " + v);
      }
      btn("withdraw").disabled = !(stats.line || stats.support);
      message = selected + "   + " + clock(stats.travel);
    }
    const withdrawal = order.lastWithdrawal;
    if (mode === "normal" && withdrawal && op.time - withdrawal.time < 7 * Math.sqrt(op.rate)) {
      message =
        selected + " · " + (withdrawal.limit ? word("losses") + " " + withdrawal.limit * 100 + "%" : word("expired"));
      warn = true;
    }
    if (mode === "normal" && op.blocked && op.time - op.blocked.time < 6 * Math.sqrt(op.rate)) {
      message = word("blocked") + " " + op.blocked.key;
      warn = true;
    }
    if (op.incoming && mode === "normal") {
      const job = op.incoming;
      message =
        word(job.kind === "air" ? "raid" : "incoming") + " · " + job.key + " · " + clock(Math.max(0, job.at - op.time));
      warn = true;
    }
    if (state.failedUntil > performance.now() && mode === "normal") {
      message = op.blocked?.time === op.time ? word("blocked") + " " + op.blocked.key : word("failed");
      warn = true;
    }
    const brief =
      !message && mode === "normal" && paused && !help && !op.finished && (innerWidth >= 1160 || !op.sequence);
    if (brief) message = word("objective") + "  " + word("resume");
    banner.classList.toggle("brief", brief);
    if (drone.inbound && !message) message = word("lost") + " · " + clock(drone.inbound);
    if (op.finished) {
      message =
        (op.phase === "won" ? word("won") : word("defeat")) +
        " · " +
        op.owned +
        "/" +
        goal +
        " · D–G " +
        op.advanced +
        "/3";
      warn = op.phase === "lost";
    }
    banner.hidden = !message;
    banner.classList.toggle("warn", warn);
    banner.classList.toggle("end", op.finished);
    text(banner, message);
    if (!tip.hidden) show();
  }
  return {
    update,
    remove() {
      hide();
      root.remove();
      document.body.classList.remove("winter-session", "winter-help");
    },
  };
}

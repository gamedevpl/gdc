import { canOrder, fieldOrders } from "./theatre.js";
import { missions, heavy, symbols, remaining, fallTime } from "./ordnance.js";
import { report, spottedColumn } from "./dispatch-view.js";
import { intel, confirmedLock } from "./intelligence.js";
import { headings, neighbor, sectors } from "./routes.js";
import { overview } from "./command-map.js";
import { icon } from "./symbols.js";
import { goal, clock } from "./operation.js";
import { ready, delays, supportPattern, patrolTime } from "./support.js";
import { loads, canLoad, fireDelay, dangerClose, onMap, stock, reload } from "./battery.js";

const words = {
  sweep: ["V · Rozpoznanie 240 m przez 65 s · wskaż teren", "V · Scout 240 m for 65 s · mark ground"],
  radio: ["Tylko meldunki · nowy dron za", "Radio only · replacement in"],
  link: ["Q/E · obrót kamery · Home · mapa sztabowa · V · zwiad", "Q/E · turn camera · Home · command map · V · scout"],
  fpvLock: ["FPV · śledzenie celu", "FPV · tracking target"],
  fpvPoint: ["FPV · brak potwierdzenia celu", "FPV · no confirmed lock"],
  viewScout: ["V · Podgląd patrolu", "V · View patrol"],
  local: ["Dron sektora", "Sector drone"],
  reconFeed: ["Zwiad", "Scout"],
  strategic: ["Mapa sztabowa · Q/E obraca mapę", "Command map · Q/E rotates map"],
  reserveFeed: ["Dron dowództwa", "HQ drone"],
  bridge: ["Zerwana przeprawa · opóźnienie do 36 s", "Bridge down · up to 36 s delay"],
  bailout: ["Awaryjne opuszczenie pojazdów", "Emergency dismount"],
  breakthrough: ["Operacja Przełamanie", "Operation Breakthrough"],
  thermal: ["Termowizja drona · T · zbliż widok", "Thermal camera · T · zoom in"],
  tank: ["Wyślij czołg", "Send a tank"],
  truck: ["Zaopatrzenie i naprawy · +6 pocisków", "Supply and repair truck · +6 shells"],
  screen: ["Zasłona dymna · 32 s", "Smoke screen · 32 s"],
  dig: [
    "Umocnij pozycję i rozstaw miny · wymaga piechoty w obronie",
    "Dig in and lay mines · requires infantry holding ground",
  ],
  jam: ["Zakłócanie · osłoń obecny oddział na 42 s", "Jamming · protect a deployed unit for 42 s"],
  kit: [
    "3 · Czołg, zaopatrzenie, dym, miny i zakłócanie.  T · Termowizja",
    "3 · Tank, supplies, smoke, mines and jamming.  T · Thermal camera",
  ],
  lastMinute: ["Ostatnia minuta", "Last minute"],
  replay: ["Powtórka", "Replay"],
  stopReplay: ["Wróć do wyniku", "Return to results"],
  waitingReplay: ["Odtwarzanie rozkazów…", "Rebuilding battle…"],
  treated: ["Opatrzeni", "Treated"],
  regroups: ["Przegrupowania", "Regroups"],
  regroup: ["Oddział pod ostrzałem · przegrupowanie", "Unit under fire · regrouping"],
  delivered: ["Dostawa amunicji", "Ammunition delivered"],
  intercepted: ["Przechwycono atak", "Attack intercepted"],
  denied: ["Wróg przechwycił wsparcie", "Air support intercepted"],
  repaired: ["Naprawa pojazdu", "Vehicle repaired"],
  dug: ["Pozycja umocniona", "Position fortified"],
  lostSector: ["Utracony sektor", "Sector lost"],
  wreck: ["Wrak", "Wreck"],
  disabled: ["Unieruchomiony", "Disabled"],
  damaged: ["Uszkodzony", "Damaged"],
  wrecks: ["Wraki", "Wrecks"],
  hitReport: ["Skutki ostrzału", "Fire report"],
  needHold: ["Brakuje sektorów w głębi frontu D–G", "Advance farther into D–G"],
  needMore: ["Brakuje utrzymanych sektorów D–I", "Hold more sectors in D–I"],
  secureFront: ["Utrzymano obie linie", "Both objectives secured"],
  start: ["Start", "Start"],
  plan: ["Wydaj rozkazy na pauzie", "Plan while paused"],
  storm: ["Operacja Burza", "Operation Storm"],
  origin: ["Sektor F2", "Sector F2"],
  target: ["Wskaż okop", "Mark trench"],
  attackNow: ["Szturm", "Assault"],
  holdNow: ["Obrona", "Defend"],
  objectiveShort: [
    "O 15:00 utrzymaj 5 sektorów w D–I, w tym 3 w D–G.",
    "At 15:00 hold 5 sectors in D–I, including 3 in D–G.",
  ],
  fireNow: ["Ognia", "Fire"],
  tip: [
    "Ostrzelaj lewy okop przy drodze i wydaj rozkaz szturmu. Piechota zaczeka na koniec salwy.",
    "Shell the left trench by the road and order an assault. Infantry waits for the last shell.",
  ],
  director: ["Śledź akcję · C", "Follow action · C"],
  rockets: ["Salwa rakietowa ×12", "Rocket barrage ×12"],
  heli: ["Śmigłowiec · 2 podejścia", "Gunship · 2 runs"],
  fpv: ["FPV · wskaż pojazd lub wyrzutnię", "FPV · mark a vehicle or launcher"],
  salvoIn: ["Rakiety wroga", "Hostile rockets"],
  heliIn: ["Wrogi śmigłowiec", "Hostile gunship"],
  escort: ["Wsparcie z powietrza", "Air support"],
  shellsIn: ["Moździerze", "Mortars"],
  resupply: ["Amunicja +", "Ammunition +"],
  launcher: ["Wyrzutnia", "Launcher"],
  neutralized: ["Wyrzutnia zniszczona", "Launcher destroyed"],
  shooting: ["Odpala rakiety", "Launching"],
  contact: ["Pokaż walkę", "Watch contact"],
  jump: ["Leć do meldunku", "Fly to report"],
  wonGround: ["Zajęto", "Captured"],
  lostGround: ["Utracono", "Lost"],
  more: ["Wybierz sektor w D–G i wyślij piechotę", "Pick a sector in D–G and send infantry"],
  expand: ["Wyślij piechotę do wolnego sektora w D–I", "Send infantry to an open D–I sector"],
  needInfantry: ["Potrzebna piechota", "Infantry needed"],
  deploy: ["Desant", "Unloading"],
  travel: ["Dojazd", "En route"],
  waiting: ["Szturm po salwie", "Assault after barrage"],
  advance: ["Natarcie", "Advancing"],
  cover: ["Ogień osłonowy", "Covering fire"],
  pinned: ["Przygwożdżeni", "Pinned down"],
  opening: ["Wróg pod ogniem · Szturm", "Enemy pinned · Assault"],
  holdLine: ["Wymiana ognia", "Exchanging fire"],
  rush: ["Szturm · wróg pod ogniem", "Rush · enemy suppressed"],
  breach: ["Na pozycji wroga", "Inside enemy line"],
  counter: ["Kontratak wroga", "Enemy counterattack"],
  column: ["Nadciąga kolumna", "Column approaching"],
  retreat: ["Odwrót", "Falling back"],
  secure: ["Przejmowanie", "Capturing"],
  secured: ["Utrzymujemy", "Holding"],
  prepare: ["Ostrzelaj pozycje wroga · F   →   Szturm · 2", "Shell enemy positions · F   →   Assault · 2"],
  cancel: ["Anuluj rozkaz · Z", "Cancel order · Z"],
  "abort-shell": ["Przerwij ostrzał", "Cancel barrage"],
  "abort-air": ["Odwołaj nalot", "Cancel airstrike"],
  "abort-scout": ["Odwołaj rozpoznanie", "Recall scout"],
  air: ["Nalot", "Airstrike"],
  scout: ["V · Wykrywa pojazdy i wyrzutnie · 65 s", "V · Reveals vehicles and launchers · 65 s"],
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
  function rail(mode, op) {
    const plate = (html) => `<div class="plate">${html}</div>`;
    const close = button("close");
    if (mode === "aim")
      return plate(
        loads.map((n) => button("load" + n, "salvo" + n, `<b>×${n}</b>`)).join("") +
          "<hr>" +
          button("air", "air", "<b></b>") +
          button("scout", "drone", "<b></b>") +
          (op.storm ? heavy.map((k) => button(k, k, "<b></b>")).join("") : "") +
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
      plate(button("gun", "gun", '<b></b><i class="meter"></i>', "gun")) +
      (op.storm
        ? '<div class="plate quick">' + heavy.map((k) => button("quick-" + k, k, "<b></b>")).join("") + "</div>"
        : "")
    );
  }
  function build(op) {
    const step = (symbol, title, key) => `<span>${icon(symbol)}${word(title)}<kbd>${key}</kbd></span>`;
    root.innerHTML = `<div class="briefing" hidden>
      <section aria-labelledby="wc-title">
        <div class="call-sign">${icon("drone")}${op.storm ? word(op.combined ? "breakthrough" : "storm") + " / " : ""}${word("origin")}</div>
        <h1 id="wc-title">Winter Command</h1>
        <p>${word("objectiveShort")}</p>
        ${button("start", "play", "<strong>" + word("start") + "</strong>")}
        <div class="steps">${step("gun", "target", "F")}${step("fire", "fireNow", "Enter")}${step("push", "attackNow", "2")}${step("shield", "holdNow", "1")}</div>
        <p>${word("tip")}</p>${op.combined ? "<small>" + word("kit") + "</small>" : ""}
        ${button("plan", "pause", word("plan"))}
      </section>
    </div><div class="top">
 <div class="plate">${document.getElementById("catalogBtn") ? button("catalog", "grid") : ""}
 <div class="watch">${icon("timer")}<span class="time"><b></b><small> / 15:00</small></span></div>
 ${button("rate", "speed", "<b></b>")}<div class="beacons"></div></div>
 <div class="plate">${button("pause") + button("reset") + button("sound") + button("help") + (document.getElementById("lang") ? button("lang", null, lang === "pl" ? "EN" : "PL") : "")}</div>
 </div>
 <div class="flight plate">${button("map") + button("director") + (op.combined ? button("thermal") : "")}<button type="button" class="alt" data-cmd="quick-scout"><strong></strong>${icon("drone")}<span></span><i></i><b></b></button>${button("plus") + button("minus")}</div>

 ${button("contact", "inspect", "<b></b>", "contact plate")}
 ${button("jump", "target", "<b></b>", "jump plate")}
 ${button("launcher", "rockets", "<b></b>", "launcher plate")}
 <div class="directions" hidden>${
   button("split", "line", "<b>1</b>") +
   button("dir-defend", "shield") +
   Object.keys(headings)
     .map((id) => button("dir-" + id, id.endsWith("Flank") ? "flank" : id))
     .join("")
 }</div>
 <div class="recalls plate" hidden>${
   button("cancel", "undo", "<b></b>") +
   missions(op)
     .map((kind) => button("abort-" + kind, symbols[kind], "<b></b>" + icon("close")))
     .join("")
 }</div>
 ${
   op.combined
     ? `<div class="field-kit plate" hidden>${["tank", "truck", ...fieldOrders].map((k) => button(k, k, "<b></b>")).join("")}</div>
 <div class="debrief plate" hidden><strong></strong><svg viewBox="0 0 320 60" aria-hidden="true"><path stroke="#52787b" stroke-dasharray="3 3" d="M0 22H320"/><polyline fill="none" stroke="#83f4dc" stroke-width="2"/><polyline fill="none" stroke="#ffca72" stroke-width="2"/></svg><span></span><small></small>
 <div>${button("replay", "play", word("replay")) + button("lastMinute", "lastMinute", word("lastMinute")) + button("reset", "reset")}</div></div>
 ${button("stopReplay", "close", word("stopReplay"), "leave-replay plate")}`
     : ""
 }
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
    if (b?.matches(".contact,.jump,.briefing button")) return hide();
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
      build(op);
    }
    if (mode !== panel) {
      hide();
      mode = panel;
      find(".rail").className = "rail " + mode;
      find(".rail").innerHTML = rail(mode, op);
      root.classList.toggle("storm", !!op.storm);
    }
    root.classList.toggle("before-start", state.briefing);
    root.classList.toggle("watching", !!state.replay);
    if (op.combined) {
      btn("stopReplay").hidden = !state.replay;
      pressed(btn("thermal"), !!drone.thermal && !drone.offline && !overview(drone));
      btn("thermal").disabled = !!drone.offline;
      const debrief = find(".debrief");
      debrief.hidden = !op.finished;
      if (op.finished) {
        const c = op.combined,
          stats = c.stats;
        text(
          debrief.querySelector("strong"),
          word(
            state.pendingReplay
              ? "waitingReplay"
              : op.advanced < 3
                ? "needHold"
                : op.owned < goal
                  ? "needMore"
                  : "secureFront",
          ),
        );
        const graph = debrief.querySelectorAll("polyline");
        if (debrief.session !== op) {
          debrief.session = op;
          for (const [i, name] of ["held", "advanced"].entries())
            graph[i].setAttribute(
              "points",
              c.history.map((p) => (320 * p.t) / op.time + "," + (57 - Math.min(8, p[name]) * 7)).join(" "),
            );
        }
        text(debrief.querySelector("span"), "D–I  " + op.owned + "/5    ·    D–G  " + op.advanced + "/3");
        text(
          debrief.querySelector("small"),
          [
            word("treated") + " " + stats.treated + "/" + stats.wounded,
            word("regroups") + " " + stats.regroups,
            word("wrecks") + " " + op.wrecks.length,
          ].join("  ·  "),
        );
        btn("replay").disabled = btn("lastMinute").disabled = state.pendingReplay;
      }
    }
    find(".briefing").hidden = !state.briefing;
    document.body.classList.toggle("winter-help", help);
    pressed(btn("help"), help);
    pressed(btn("director"), !!state.director);
    btn("director").disabled = op.finished;
    const paused = state.briefing || host.isPaused();
    picture(btn("pause"), paused ? "play" : "pause");
    pressed(btn("pause"), paused);
    picture(btn("sound"), host.audio.getSfxOn() ? "sound" : "mute");
    text(find(".time b"), clock(op.time));
    text(btn("rate").querySelector("b"), op.rate + "×");
    const alt = find(".alt");
    const map = overview(drone),
      channel = drone.channel;
    alt.classList.toggle("risk", !!drone.attacker || !!drone.offline);
    const feed = map ? "strategic" : channel === "ISR" ? "reconFeed" : channel === "HQ" ? "reserveFeed" : "local";
    const available = ready(op, "scout");
    const scoutHint = op.scout
      ? word("viewScout")
      : word("scout") + (available ? "" : " · " + Math.max(0, op.cooldown.scout - op.time) + "s");
    label(alt, word(feed) + " · " + scoutHint);
    alt.classList.toggle("live", !!op.scout);
    alt.disabled = op.finished || !!state.replay;
    text(alt.querySelector("strong"), map ? "MAP" : channel === "IN" ? "↗" : (channel ?? "HQ"));
    alt.querySelector("svg").style.transform = "rotate(" + -drone.yaw + "rad)";
    const lens = alt.querySelector("b");
    lens.hidden = map || (drone.magnification < 1.1 && !drone.inbound && !drone.offline);
    text(
      lens,
      drone.offline ? drone.offline + "s" : drone.inbound ? "#" + drone.serial : drone.magnification.toFixed(1) + "×",
    );
    for (const id of ["map", "plus", "minus"]) btn(id).disabled = !!drone.inbound && (id !== "map" || !op.combined);
    alt.style.setProperty("--charge", 100 * drone.signal + "%");
    text(find(".alt span"), map ? "Q/E" : Math.round(drone.altitude) + "m");
    label(btn("map"), word("map") + " · " + (map ? word("strategic") : word("link")));
    const selected = op.selected,
      order = op.orders[selected];
    const stats = op.status(selected);
    compass(state, stats);
    text(find(".beacons"), "D–I " + op.owned + "/" + goal + " · D–G " + op.advanced + "/3");
    const contact = btn("contact");
    // A single jump to the selected action or the most urgent radio call.
    const key = selected;
    const event = report(op, key, drone);
    const alarm = op.incoming?.key === key;
    const warning = { heli: "heliIn", rockets: "salvoIn", air: "raid" }[op.incoming?.kind] ?? "incoming";
    const action = op.storm?.strikes.find(
      (j) => j.key === key && !op.shell && !op.heli && !op.fpv && !op.rockets && !op.air,
    );
    const urgent = op.blue.find(
      (g) =>
        g.to &&
        g.to !== key &&
        g.members &&
        !g.back &&
        g.strength &&
        ((op.orders[g.to].activity?.counter && op.orders[g.to].activity.at === op.time) ||
          spottedColumn(op, drone, g.to)),
    );
    const news = op.events.findLast(
      (e) => op.time - e.time < 8 * Math.sqrt(op.rate) && (e.type === "blue" || e.type === "lostSector"),
    );
    const launcher = btn("launcher");
    const site = op.incoming?.site;
    launcher.hidden =
      !site || site.destroyed != null || mode !== "normal" || help || op.finished || op.time >= op.incoming.at;
    if (!launcher.hidden) {
      const seconds = op.incoming.at - 3 - op.time;
      const title = site.key + " · " + (seconds > 0 ? word("launcher") + " " + clock(seconds) : word("shooting"));
      text(launcher.querySelector("b"), title);
      label(launcher, title + (ready(op, "fpv") ? " · FPV" : ""));
    }
    const jump = btn("jump");
    const other = op.storm?.strikes.find((j) => j.key !== key && (j.kind !== "mortar" || j.red));
    const remote = op.incoming && !alarm ? op.incoming.key : (urgent?.to ?? other?.key);
    state.jump = remote || news?.key;
    jump.hidden = mode !== "normal" || help || op.finished || !state.jump;
    if (!jump.hidden) {
      const alert = remote && remote === op.incoming?.key;
      const title = alert
        ? word(warning) + " " + clock(Math.max(0, op.incoming.at - op.time))
        : remote
          ? !urgent && other
            ? word(other.kind === "mortar" ? "shellsIn" : "escort")
            : word(spottedColumn(op, drone, remote) ? "column" : "counter")
          : word(news.type === "blue" ? "wonGround" : "lostGround");
      const caption = state.jump + " · " + title;
      text(jump.querySelector("b"), caption);
      picture(jump, alert ? "target" : remote ? "fire" : "shield");
      jump.classList.toggle("alarm", !!remote || news?.type !== "blue");
      label(jump, word("jump") + " · " + caption);
    }
    contact.hidden = mode !== "normal" || help || op.finished || (!event && !alarm && !action);
    if (!contact.hidden) {
      const stage = alarm ? warning : action ? (action.kind === "mortar" ? "shellsIn" : "escort") : event.stage;
      const urgent =
        alarm ||
        action?.red ||
        ["pinned", "counter", "column", "retreat", "needInfantry", "raid", "incoming"].includes(stage);
      const n = alarm ? Math.max(0, op.incoming.at - op.time) : action ? Math.max(0, action.at - op.time) : event.n;
      const seconds = alarm || (action && n > 0) || stage === "travel" || stage === "waiting";
      const caption =
        key + " · " + word(stage === "hold" ? "holdLine" : stage) + (seconds ? " " + clock(n) : n ? " ×" + n : "");
      text(contact.querySelector("b"), caption);
      picture(
        contact,
        alarm ? "target" : stage === "waiting" ? "gun" : urgent ? "fire" : stage === "secured" ? "shield" : "inspect",
      );
      contact.classList.toggle("alarm", urgent);
      contact.classList.toggle("ready", stage === "rush" || stage === "opening");
      label(contact, word("contact") + " · " + caption);
    }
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
    const tasks = missions(op);
    for (const kind of tasks) {
      const job = op[kind],
        b = btn("abort-" + kind);
      b.hidden = !job;
      if (!job) continue;
      if (kind === "air" && op.time + op.fraction >= job.at + job.points.length - 1 - fallTime) {
        b.hidden = true;
        continue;
      }
      const left = job.at - op.time;
      label(b, (heavy.includes(kind) ? word("close") + " · " + word(kind) : word("abort-" + kind)) + " · " + job.key);
      text(
        b.querySelector("b"),
        left > 0
          ? left + "s"
          : kind === "scout"
            ? left + patrolTime + "s"
            : "×" + remaining(job, op.time + op.fraction).length,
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
      if (op.storm)
        for (const kind of heavy) {
          const quick = btn("quick-" + kind);
          quick.disabled = !ready(op, kind);
          label(quick, word(kind));
          text(
            quick.querySelector("b"),
            quick.disabled
              ? Math.max(0, op.cooldown[kind] - op.time) + "s"
              : kind === "rockets"
                ? "×12"
                : kind === "heli"
                  ? "×2"
                  : "FPV",
          );
        }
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
      for (const name of tasks.slice(1)) {
        const b = btn(name);
        pressed(b, kind === name);
        b.disabled = !ready(op, name);
        text(b.querySelector("b"), (b.disabled ? Math.max(0, op.cooldown[name] - op.time) : delays[name]) + "s");
      }
      const points = target ? supportPattern(kind, target, rounds) : [];
      const edge = points.some((p) => !onMap([p.x, p.z]));
      text(btn("send").querySelector("b"), delays[kind] + "s");
      picture(btn("send"), kind === "shell" ? "fire" : symbols[kind]);
      btn("send").disabled = !target || edge || !ready(op, kind);
      warn = !!target && (edge || (kind !== "scout" && dangerClose(op, points, delays[kind], op.blue, kind)));
      btn("send").classList.toggle("danger", warn);
      if (!target) message = kind === "scout" ? word("sweep") : heavy.includes(kind) ? word(kind) : word("aim");
      else if (edge) message = word("edge");
      else if (warn) message = word("danger");
      else if (kind === "fpv") message = word(confirmedLock(drone, op, target) ? "fpvLock" : "fpvPoint");
      else if (kind === "scout") message = word("sweep");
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
      btn("withdraw").disabled = !(stats.line || stats.support || stats.vehicles);
      message = selected + "   + " + clock(stats.travel);
    }
    if (op.combined) {
      const kit = find(".field-kit");
      kit.hidden = mode !== "units" || op.finished || help;
      if (!kit.hidden) {
        for (const role of ["tank", "truck"]) {
          const b = btn(role);
          b.disabled = !total(role) || !op.canArrive(selected);
          text(b.querySelector("b"), total(role));
        }
        for (const id of fieldOrders) {
          const b = btn(id),
            left = op.combined.next[id] - op.time;
          b.disabled = !canOrder(op, id, selected);
          text(b.querySelector("b"), left > 0 ? left + "s" : "");
        }
      }
      if (mode === "normal" && !op.finished && !help) {
        const recent = op.combined.log?.findLast(
          (e) => e.time >= op.time - 5 && e.key === selected && words[e.type] && e.type !== "withdraw",
        );
        const hit = op.impacts.findLast((e) => e.key === selected && op.time - e.time < 4 && e.armour?.length);
        if (recent) message = selected + " · " + word(recent.type);
        if (hit)
          message =
            selected +
            " · " +
            word("hitReport") +
            " · " +
            hit.armour.map((a) => (a.side === "blue" ? "◆ " : "◇ ") + word(a.result)).join(" / ");
      }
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
    if (
      !message &&
      mode === "normal" &&
      !help &&
      !op.finished &&
      !paused &&
      op.time >= 345 &&
      op.time < 362 &&
      !op.sequence &&
      !op.shell &&
      !op.air &&
      selected === "F2"
    ) {
      message = op.time < 352 ? word("objective") : word("prepare");
    }
    if (state.failedUntil > performance.now() && mode === "normal") {
      message = op.blocked?.time === op.time ? word("blocked") + " " + op.blocked.key : word("failed");
      warn = true;
    }
    if (
      !message &&
      !paused &&
      !op.finished &&
      !help &&
      mode === "normal" &&
      overview(drone) &&
      !stats.line &&
      !stats.support &&
      sectors[selected].front
    ) {
      if (op.advanced < 3) message = word("more");
      else if (op.owned < goal) message = word("expand");
    }
    const reward = op.events.findLast((e) => e.type === "resupply" && op.time - e.time < 5);
    if (reward && !message && mode === "normal" && !op.finished)
      message = reward.key + " · " + word("resupply") + reward.n;
    const killed = op.events.findLast((e) => e.type === "launcher" && op.time - e.time < 7);
    if (killed && mode === "normal" && !op.finished)
      message = killed.key + " · " + word("neutralized") + (killed.n ? " −" + killed.n : "");
    const brief =
      !message && mode === "normal" && paused && !help && !op.finished && (innerWidth >= 1160 || !op.sequence);
    if (brief) message = word("objective") + "  " + word("resume");
    banner.classList.toggle(
      "brief",
      brief ||
        message === word("objective") ||
        message === word("prepare") ||
        message === word("more") ||
        message === word("expand"),
    );
    if (drone.inbound && mode === "normal")
      message = word("lost") + " · " + clock(drone.inbound) + (op.combined ? " · Home" : "");
    if (drone.offline && mode === "normal") message = word("radio") + " " + clock(drone.offline);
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
    banner.hidden = !message || !!state.replay;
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

import { lessons } from "./lessons.js?v=35";

// Keep progress with cached scenes. Only a user action changing the required
// state can advance a step. Repaints, autoplay and opening a panel never do.
const progress = new WeakMap();
const read = (entry, field) => field.split(".").reduce((v,k) => v?.[k], entry.getDebugState());
const labels = {
  live: ["LIVE", "Liczniki algorytmu", "Algorithm counters"],
  frame: ["LIVE", "Odstęp klatek całej strony", "Whole-page frame interval"],
  sim: ["SIMULATED", "Wartości w symulacji", "Simulation state"],
  estimate: ["ESTIMATED", "Wskaźniki modelu", "Model-based estimates"],
  demo: ["DEMO", "Parametry przykładu", "Example settings"],
};

export function resetGuide(entry) {
  progress.delete(entry);
}

export function observe(entry, meta, run) {
  const phase = progress.get(entry) ?? 0;
  const step = lessons[meta.id]?.steps[phase];
  if (!step) return run();
  const field = step[1];
  const before = read(entry, field);
  run();
  const after = read(entry, field);
  if (before !== undefined && after !== undefined && before !== after) {
    progress.set(entry, phase + 1);
  }
}

export function renderGuide(entry, meta, lang, renderHud) {
  const pl = lang === "pl";
  const lesson = lessons[meta.id];
  let panel = document.getElementById("guide");
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "guide";
    panel.innerHTML = '<div class="guide-head"><span class="guide-metric"></span><b></b><button type="button"></button></div><div class="guide-text" aria-live="polite"></div><div class="guide-model"></div>';
    document.querySelector(".card .row").before(panel);
  }
  panel.hidden = !lesson;
  if (!lesson) return;
  const [label, polish, english] = labels[lesson.metric];
  panel.dataset.metric = lesson.metric;
  const metric = panel.querySelector(".guide-metric");
  metric.textContent = label;
  metric.title = pl ? polish : english;
  const phase = progress.get(entry) ?? 0;
  const current = lesson.steps[phase];
  const caption = panel.querySelector("b");
  const description = panel.querySelector(".guide-text");
  const skip = panel.querySelector("button");
  const native = lesson.steps.length === 0;
  const state = native ? entry.getDebugState() : null;
  const finished = native ? state.questStep === 3 : phase === 2;
  caption.textContent = pl ? polish : english;
  skip.hidden = native;
  skip.textContent = phase === 0 || phase === 1 ? (pl ? "Pomiń" : "Skip") : (pl ? "Powtórz" : "Replay");
  skip.onclick = () => {
    if (phase < 2) progress.set(entry,3);
    else {
      entry.reset();
      resetGuide(entry);
    }
    renderHud();
  };
  panel.querySelector(".guide-model").textContent = entry.explain?.(lang) || "";
  if (current) {
    const action = id => document.querySelector(`[data-action="${id}"]`);
    const [target, , alternate] = current;
    let button = action(target);
    if (alternate && button?.matches('[aria-pressed="true"]')) button = action(alternate);
    if (button) button.classList.add("guide-target");
    const verb = phase === 0 ? (pl ? "Wypróbuj" : "Try") : (pl ? "Porównaj" : "Compare");
    description.textContent = (phase+1) + "/3 · " + verb + " → " + (button?.textContent || "") + ". " + lesson.task[lang];
  } else if (native && !finished) {
    description.textContent = lesson.task[lang];
  } else {
    description.textContent = finished ? "3/3 · " + (pl ? "Eksperymentuj. " : "Explore. ") + lesson.result[lang] : "";
  }
}

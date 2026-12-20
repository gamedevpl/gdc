// Campaign progression (3 escalating stages) and localStorage persistence
// (campaign unlocks + lightweight deterministic battle autosave).

export const PROGRESS_KEY = "wc-progress-v1";
export const AUTOSAVE_KEY = "wc-autosave-v1";

export const STAGES = [
  {
    id: 1,
    code: "F2",
    focus: "F2",
    required: ["F2"],
    holdNeed: 15,
    titlePl: "Etap 1 · Przełamanie F2",
    titleEn: "Stage 1 · Breakthrough F2",
    shortPl: "ETAP 1/3 · F2",
    shortEn: "STAGE 1/3 · F2",
    goalPl: "Zdobądź pierwszy sektor F2 i utrzymaj go przez 15 s.",
    goalEn: "Capture the first sector F2 and hold it for 15 s.",
    ctxPl: "Ostrzelaj zachodni okop rakietami i wydaj rozkaz szturmu. Za pierwszymi dwoma plutonami jedzie trzeci.",
    ctxEn: "Hit the western trench with rockets and order an assault. A third platoon follows the first two.",
    winPl: "ETAP 1 ZALICZONY — F2 ZDOBYTE",
    winEn: "STAGE 1 CLEARED — F2 CAPTURED",
  },
  {
    id: 2,
    code: "G5",
    focus: "G5",
    required: ["F2", "G5"],
    holdNeed: 20,
    titlePl: "Etap 2 · Wioska i most G5",
    titleEn: "Stage 2 · Crossroads G5",
    shortPl: "ETAP 2/3 · F2+G5",
    shortEn: "STAGE 2/3 · F2+G5",
    goalPl: "Utrzymaj F2 oraz zdobądź węzeł G5 (utrzymaj oba 20 s).",
    goalEn: "Hold F2 and capture village crossroads G5 (hold 20 s).",
    ctxPl: "Bronimy F2. Kolumna zbliża się do G5 od wschodu. Wykryj obrońców na zachodzie wioski w termowizji, wezwij wsparcie i szturmuj.",
    ctxEn: "We hold F2. Our column is approaching G5 from the east. Locate defenders on the west side with FLIR, call in support and assault.",
    winPl: "ETAP 2 ZALICZONY — WĘZEŁ G5 OPANOWANY",
    winEn: "STAGE 2 CLEARED — G5 SECURED",
  },
  {
    id: 3,
    code: "FRONT",
    focus: "F2",
    required: null,
    holdNeed: 0,
    titlePl: "Etap 3 · Pełny front D–I",
    titleEn: "Stage 3 · Full Front D–I",
    shortPl: "ETAP 3/3 · FRONT D–I",
    shortEn: "STAGE 3/3 · FRONT D–I",
    goalPl: "Do 15:00 utrzymaj 5 sektorów w pasie D–I (w tym 3 w głębi D–G).",
    goalEn: "By 15:00 hold 5 sectors in D–I (including 3 deep in D–G).",
    ctxPl: "Pełnoskalowa bitwa połączonych broni o cały 6-kilometrowy front. Maksymalne siły pancerne i ciągłe ostrzały.",
    ctxEn: "Full-scale combined-arms clash across the entire 6 km winter front. Heavy armour, dense barrages and raids.",
    winPl: "KAMPANIA WYGRANA — FRONT PRZEŁAMANY",
    winEn: "CAMPAIGN VICTORY — FRONT BROKEN",
  },
];

export function stageConfig(stage) {
  return STAGES.find((s) => s.id === stage) ?? null;
}

export function stageStatus(op, lang = "en") {
  const cfg = stageConfig(op.stage);
  if (!cfg) return null;
  if (cfg.required) {
    const owned = cfg.required.filter((k) => op.orders[k]?.owner === "blue");
    const allOwned = owned.length === cfg.required.length;
    const hold = Math.min(cfg.holdNeed, Math.floor(op.stageHold ?? 0));
    const missing = cfg.required.filter((k) => op.orders[k]?.owner !== "blue");
    const text = allOwned
      ? lang === "pl"
        ? `${cfg.shortPl} · UTRZYMAJ ${hold}/${cfg.holdNeed}s`
        : `${cfg.shortEn} · HOLD ${hold}/${cfg.holdNeed}s`
      : lang === "pl"
        ? `${cfg.shortPl} · ZDOBĄDŹ ${missing.join("+")}`
        : `${cfg.shortEn} · CAPTURE ${missing.join("+")}`;
    return {
      stage: cfg.id,
      cfg,
      allOwned,
      hold,
      holdNeed: cfg.holdNeed,
      progress: allOwned ? hold / cfg.holdNeed : owned.length / cfg.required.length * 0.5,
      text,
      nextStage: cfg.id < 3 ? cfg.id + 1 : null,
    };
  }
  const text =
    lang === "pl"
      ? `${cfg.shortPl} · ${op.owned}/5 (D–G ${op.advanced}/3)`
      : `${cfg.shortEn} · ${op.owned}/5 (D–G ${op.advanced}/3)`;
  return {
    stage: cfg.id,
    cfg,
    allOwned: op.owned >= 5 && op.advanced >= 3,
    hold: 0,
    holdNeed: 0,
    progress: Math.min(1, (op.owned / 5) * 0.6 + (op.advanced / 3) * 0.4),
    text,
    nextStage: null,
  };
}

function getStore(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function defaultProgress() {
  return { version: 1, unlockedStage: 1, completedStages: [], bestTime: {}, totalWins: 0, lastStage: 1 };
}

export function loadProgress(storage = null) {
  const store = getStore(storage);
  if (!store) return defaultProgress();
  try {
    const raw = store.getItem(PROGRESS_KEY);
    if (!raw) return defaultProgress();
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return defaultProgress();
    const unlockedStage = Math.max(1, Math.min(3, Math.floor(Number(data.unlockedStage) || 1)));
    const completedStages = Array.isArray(data.completedStages)
      ? [...new Set(data.completedStages.filter((n) => n === 1 || n === 2 || n === 3))].sort()
      : [];
    const lastStage = Math.max(1, Math.min(unlockedStage, Math.floor(Number(data.lastStage) || 1)));
    return {
      version: 1,
      unlockedStage,
      completedStages,
      bestTime: data.bestTime && typeof data.bestTime === "object" ? { ...data.bestTime } : {},
      totalWins: Math.max(0, Math.floor(Number(data.totalWins) || 0)),
      lastStage,
    };
  } catch {
    return defaultProgress();
  }
}

export function saveProgress(progress, storage = null) {
  const store = getStore(storage);
  if (!store) return false;
  try {
    store.setItem(PROGRESS_KEY, JSON.stringify({ ...progress, version: 1 }));
    return true;
  } catch {
    return false;
  }
}

export function recordStageWin(progress, stageId, elapsedSec, storage = null) {
  if (!stageConfig(stageId) || stageId > progress.unlockedStage) return progress;
  const next = {
    ...progress,
    completedStages: [...new Set([...(progress.completedStages ?? []), stageId])].sort(),
    unlockedStage: Math.max(progress.unlockedStage ?? 1, Math.min(3, stageId + 1)),
    bestTime: { ...(progress.bestTime ?? {}) },
    totalWins: (progress.totalWins ?? 0) + 1,
    lastStage: Math.min(3, stageId + 1),
  };
  const prev = next.bestTime[stageId];
  if (elapsedSec > 0 && (!prev || elapsedSec < prev)) next.bestTime[stageId] = Math.round(elapsedSec);
  saveProgress(next, storage);
  return next;
}

export function resetProgress(storage = null) {
  const fresh = defaultProgress();
  saveProgress(fresh, storage);
  clearAutosave(storage);
  return fresh;
}

export function saveAutosave(snapshot, storage = null) {
  const store = getStore(storage);
  if (!store || !snapshot) return false;
  try {
    const actions = Array.isArray(snapshot.actions) ? snapshot.actions : [];
    const lastActionT = actions.reduce((m, a) => (Number.isFinite(a?.t) && a.t > m ? a.t : m), 345);
    const payload = {
      version: 1,
      savedAt: Date.now(),
      stage: snapshot.stage ?? 1,
      time: Math.max(345, Number(snapshot.time ?? 345), lastActionT),
      rate: [1, 5, 15].includes(snapshot.rate) ? snapshot.rate : 1,
      selected: snapshot.selected ?? "F2",
      actions,
      camera: snapshot.camera ?? null,
    };
    store.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadAutosave(storage = null) {
  const store = getStore(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (
      !data ||
      data.version !== 1 ||
      ![1, 2, 3].includes(data.stage) ||
      !Number.isFinite(data.time) ||
      data.time < 345 || data.time > 900 ||
      !Array.isArray(data.actions)
    )
      return null;
    return data;
  } catch {
    return null;
  }
}

export function clearAutosave(storage = null) {
  const store = getStore(storage);
  if (!store) return;
  try {
    store.removeItem(AUTOSAVE_KEY);
  } catch {}
}

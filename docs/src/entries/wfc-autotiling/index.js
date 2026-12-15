import { projectToScreen } from '../../studio-gl.js';
import { SIZE, MAX_HEIGHT, elevation, scene, solve, maskAt, bit, anchored, linkPath } from './model.js';
import { ferryPose, openChannel, route } from './ferry.js';
import { townHash, readTown } from './town-link.js';
import { point, buildScene } from './geometry.js';
import { pickFloor, pickPlane } from './picking.js';
import { createRenderer } from './renderer.js';

export function createEntry(gl, { audio } = {}) {
  const renderer = createRenderer(gl);
  const card = document.querySelector('.card');
  const clean = document.body.classList.contains('no-hud');
  const history = [],
    future = [];
  const query = new URLSearchParams(location.search);
  const scenes = ['port', 'arcades', 'lagoon'];
  const initialScene = [...scenes, 'empty'].includes(query.get('scene')) ? query.get('scene') : 'port';
  const initialHash = location.hash;
  const nextScene = () => scenes[(scenes.indexOf(scenario) + 1) % scenes.length];
  let gardens,
    docks,
    night,
    passage = [],
    sailing = 0;
  let world,
    scenario,
    tool,
    anchor,
    hoverLevel = 0;
  let slice = 0,
    overview = false,
    panX = 0,
    panZ = 0,
    renderedX = 0,
    renderedZ = 0,
    drag = null,
    yaw = 0;
  let heights,
    seed,
    mode,
    model,
    mesh,
    eye,
    time = 0;
  let manual = null,
    comparison = 0;
  let notice = null;
  let hover = -1,
    edit = -1,
    editTime = 2,
    base = 0,
    waveTime = Infinity;
  const defaultCam = {
    yaw: 0.47,
    pitch: 0.565,
    dist: 20,
    targetX: 0,
    targetY: 1.31,
    targetZ: -0.54,
    fovDeg: 25,
    portraitScale: 1,
    portraitMaxBoost: 1,
  };

  function rebuild() {
    model = solve(world, seed, mode !== 'local', gardens);
    heights = model.heights;
    anchor = null;
    const path = route(world, docks);
    if (path.length !== passage.length || path.some((i, k) => passage[k] !== i)) {
      // Rejoin a changed route at the nearest point shared with the old one.
      const progress = sailing % (passage.length || 1);
      const returning = passage.length && Math.floor(sailing / passage.length) % 2;
      const k = Math.min(Math.round(progress), passage.length - 1);
      const here = passage[returning ? passage.length - 1 - k : k];
      const j = path.indexOf(here);
      sailing = j < 0 ? 0 : returning ? path.length * 2 - 1 - j : j;
    }
    passage = path;
    mesh = buildScene(model, mode === 'blocks', slice, passage);
    renderer.upload(mesh);
    notice = null;
    waveTime = Infinity;
    edit = -1;
    manual = null;
    editTime = 2;
    hover = -1;
  }
  function reset() {
    scenario = initialScene;
    const shared = readTown(initialHash);
    ({ world, gardens, docks } = shared || scene(scenario));
    night = query.get('night') === '1';
    home();
    seed = shared?.seed ?? 690;
    comparison = 0;
    mode = 'wfc';
    tool = 'build';
    future.length = 0;
    history.length = 0;
    rebuild();
    if (!shared && initialHash.startsWith('#town')) message('Nieprawidłowy zapis miasta', 'Invalid town link');
  }
  reset();

  function snapshot() {
    return { world: world.slice(), gardens: gardens.slice(), docks, seed, scenario };
  }
  function save() {
    if (history.length === 120) history.shift();
    history.push(snapshot());
    future.length = 0;
  }
  function restore(from, to) {
    if (!from.length) return;
    to.push(snapshot());
    const before = scenario;
    ({ world, gardens, docks, seed, scenario } = from.pop());
    if (before !== scenario) home();
    rebuild();
    audio?.ruleSwitch();
  }
  function home() {
    sailing = 0;
    passage = [];
    panX = 0;
    panZ = 0;
    overview = false;
    slice = 0;
  }
  function message(pl, en) {
    notice = { until: time + 2, text: { pl, en } };
  }
  function commit(next, i, level, adding) {
    if (!anchored(next)) {
      message('Brak połączenia z nabrzeżem', 'Keep a connection to a quay');
      return;
    }
    save();
    world = next;
    for (let k = 0; k < gardens.length; k++) if (world[k] < 2) gardens[k] = 0;
    rebuild();
    edit = i;
    base = elevation(level - 1);
    editTime = 0;
    if (level === 1) audio?.waterRipple();
    else audio?.wallClick(adding);
    if (docks && !passage.length) message('Kanał zablokowany', 'Channel blocked');
  }
  function sail(hit) {
    if (!openChannel(world, hit.i))
      return message('Potrzeba dwóch wolnych pięter nad wodą', 'Clear two storeys above the water');
    if (!anchor) {
      anchor = hit;
      notice = null;
      audio?.waterRipple();
      return;
    }
    if (anchor.i === hit.i) {
      anchor = null;
      return;
    }
    save();
    docks = [anchor.i, hit.i];
    passage = [];
    rebuild();
    if (!passage.length) message('Brak trasy · Otwórz kanał', 'No route · Open a channel');
    audio?.waterRipple();
  }
  function connect(hit) {
    if (hit.level < 2 || !(world[hit.i] & bit(hit.level)))
      return message('Wskaż piętro budynku', 'Pick a building floor');
    if (!anchor) {
      anchor = hit;
      audio?.stepTone(hit.level);
      return;
    }
    if (anchor.i === hit.i) {
      anchor = null;
      return;
    }
    if (!(world[hit.i] & bit(anchor.level))) {
      message('Drugi dom nie sięga tego piętra', 'That floor is missing at the other end');
      return;
    }
    const path = linkPath(world, anchor, hit.i);
    if (!path.length) return message('Te domy są już połączone', 'Already connected');
    const next = world.slice();
    for (const i of path) next[i] |= bit(anchor.level);
    commit(next, path[0], anchor.level, true);
  }
  function change(hit, forceErase, cut) {
    const { i, level } = hit;
    if (i < 0) return message('Poza mapą · Buduj bliżej środka', 'Outside the grid · Move closer to the centre');
    if (overview) {
      [panX, , panZ] = point(i, 0, 0, 0);
      overview = false;
      hover = -1;
      return;
    }
    if (tool === 'link' && !forceErase && !cut) return connect(hit);
    if (tool === 'ferry' && !forceErase && !cut) return sail(hit);
    if (tool === 'garden' && !forceErase && !cut) {
      if (heights[i] < 2) return message('Wybierz dach domu', 'Pick a rooftop');
      save();
      gardens[i] ^= 1;
      rebuild();
      audio?.stepTone(gardens[i] ? 3 : 6);
      return;
    }
    const carve = cut || (!forceErase && tool === 'cut');
    const adding = !forceErase && !carve && tool !== 'erase';
    let selected = carve ? level : heights[i];
    if (slice) {
      selected = slice;
      const occupied = !!(world[i] & bit(slice));
      if (adding === occupied)
        return message(adding ? 'Pole jest zajęte' : 'Pole jest puste', adding ? 'Already occupied' : 'Empty cell');
    } else if (adding) {
      // Floors can also grow upward from the exposed terrace inside a gap.
      selected = level + 1;
      if (world[i] & bit(selected)) selected = heights[i] + 1;
    }
    if (!selected) return message('Wybierz nabrzeże lub budynek', 'Choose a quay or building');
    if (selected > MAX_HEIGHT) return message('Limit wysokości · 16 kondygnacji', 'Height limit · 16 floors');
    const next = world.slice();
    if (adding && slice === 2 && !world[i]) next[i] |= bit(1);
    if (adding) next[i] |= bit(selected);
    else next[i] &= ~bit(selected);
    commit(next, i, selected, adding);
  }
  function action(id) {
    notice = null;
    if (id === 'night') {
      night = !night;
      audio?.ruleSwitch(night);
      return;
    }
    anchor = null;
    if (id === 'stop') {
      if (!docks) return;
      save();
      docks = undefined;
      rebuild();
      audio?.ruleSwitch(false);
      return;
    }
    if (['slice', 'up', 'down'].includes(id)) {
      if (id === 'slice') slice = slice ? 0 : 2;
      else slice = Math.min(MAX_HEIGHT, Math.max(2, slice + (id === 'up' ? 1 : -1)));
      overview = false;
      if (tool === 'erase') tool = 'cut';
      if (tool === 'garden' || tool === 'ferry') tool = 'build';
      rebuild();
      audio?.ruleSwitch(!!slice);
      return;
    }
    if (['build', 'cut', 'erase', 'link', 'garden', 'ferry'].includes(id)) {
      tool = tool === id ? 'build' : id;
      if ((tool === 'garden' || tool === 'ferry') && (mode === 'blocks' || slice)) {
        mode = 'wfc';
        slice = 0;
        rebuild();
      }
      overview = false;
      manual = null;
      waveTime = Infinity;
      audio?.ruleSwitch(tool !== 'build');
      return;
    }
    if (id === 'map') {
      if (slice) {
        slice = 0;
        rebuild();
      }
      manual = null;
      waveTime = Infinity;
      overview = !overview;
      hover = -1;
      audio?.ruleSwitch(overview);
      return;
    }
    if (id === 'undo') return restore(history, future);
    if (id === 'redo') return restore(future, history);
    if (id === 'step') {
      if (!model.tiles.length) return;
      if (mode !== 'wfc' || slice) {
        mode = 'wfc';
        slice = 0;
        rebuild();
      }
      manual = manual === null ? 0 : (manual + 1) % model.trace.length;
      audio?.stepTone(model.trace[manual].options);
      return;
    }
    if (id === 'empty' || id === 'scene') {
      if (id === 'empty' && !world.some(Boolean) && !docks) return;
      save();
      scenario = id === 'empty' ? 'empty' : nextScene();
      ({ world, gardens, docks } = scene(scenario));
      if (id === 'scene') {
        seed = 690;
        mode = 'wfc';
      }
      home();
      tool = 'build';
    } else if (id === 'seed') {
      save();
      seed = (seed + 1) >>> 0;
      if (mode === 'blocks') mode = 'wfc';
    } else if (['blocks', 'local', 'wfc'].includes(id)) {
      slice = 0;
      if (id === 'blocks' && (tool === 'garden' || tool === 'ferry')) tool = 'build';
      if (id !== 'blocks' && mode !== id) comparison++;
      mode = id;
    } else return;
    rebuild();
    if (mode === 'wfc' && (id === 'wfc' || id === 'seed')) waveTime = 0;
    audio?.ruleSwitch(mode === 'wfc');
  }
  function getActions(lang) {
    const pl = lang === 'pl';
    const names = {
      port: pl ? 'Port' : 'Harbour',
      arcades: pl ? 'Arkady' : 'Arcades',
      lagoon: pl ? 'Laguna' : 'Lagoon',
    };
    return [
      { id: 'build', label: pl ? 'Buduj' : 'Build', pressed: tool === 'build' },
      { id: 'cut', label: pl ? 'Wytnij' : 'Cut', pressed: tool === 'cut' },
      { id: 'link', label: pl ? 'Łącznik' : 'Link', pressed: tool === 'link' },
      ...(slice
        ? []
        : [
            { id: 'garden', label: pl ? 'Ogród' : 'Garden', pressed: tool === 'garden' },
            { id: 'ferry', label: pl ? 'Rejs' : 'Ferry', pressed: tool === 'ferry' },
            ...(tool === 'ferry' && docks ? [{ id: 'stop', label: pl ? 'Usuń trasę' : 'Clear route' }] : []),
          ]),
      ...(slice
        ? [
            { id: 'down', label: pl ? '↓ Niżej' : '↓ Down' },
            { id: 'slice', label: pl ? 'Całe miasto' : 'Full town', pressed: true },
            { id: 'up', label: pl ? '↑ Wyżej' : '↑ Up' },
          ]
        : [{ id: 'erase', label: pl ? 'Zdejmij −1' : 'Lower −1', pressed: tool === 'erase' }]),
      { id: 'undo', label: pl ? 'Cofnij' : 'Undo' },
      { id: 'redo', label: pl ? 'Ponów' : 'Redo' },
      ...(slice
        ? []
        : [
            { id: 'slice', label: pl ? 'Przekrój' : 'Slice' },
            { id: 'blocks', label: pl ? 'Bryły' : 'Blocks', pressed: mode === 'blocks' },
          ]),
      { id: 'local', label: pl ? 'Bez WFC' : 'No WFC', pressed: mode === 'local' },
      { id: 'wfc', label: 'WFC + 3D', pressed: mode === 'wfc' },
      ...(slice
        ? []
        : [
            { id: 'step', label: pl ? 'Krok' : 'Step', pressed: manual !== null },
            { id: 'seed', label: pl ? 'Losuj' : 'Reroll' },
          ]),
      { id: 'map', label: pl ? 'Mapa' : 'Map', pressed: overview },
      ...(!slice && mode !== 'blocks'
        ? [{ id: 'night', label: night ? (pl ? 'Dzień' : 'Day') : pl ? 'Noc' : 'Night' }]
        : []),
      { id: 'scene', label: '› ' + names[nextScene()] },
      { id: 'empty', label: pl ? 'Wyczyść' : 'Clear' },
    ];
  }
  function explain(lang) {
    const pl = lang === 'pl';
    if (tool === 'garden')
      return pl
        ? 'Połącz dachy na tej samej wysokości, by powstała ścieżka.'
        : 'Join gardens at the same height to make a path.';
    if (tool === 'ferry') {
      if (docks && !passage.length)
        return pl
          ? 'Trasa zamknięta. Zostaw wodę i dwie wolne kondygnacje.'
          : 'Route closed. Leave water and two clear storeys.';
      return pl
        ? 'Wskaż dwa miejsca na wodzie. Prom szuka najkrótszej drogi po każdej edycji.'
        : 'Pick two points on water. The ferry finds a shortest route after each edit.';
    }
    if (slice)
      return pl
        ? 'Kolor pokazuje wybraną warstwę. Białe narożniki oznaczają piętro nad nią.'
        : 'Colour marks the current layer. White corners indicate a floor above.';
    if (!model.tiles.length)
      return pl
        ? 'Dotknij wody, potem nabrzeża, aby postawić dom.'
        : 'Tap water and then the quay to build a house.';
    if (mode === 'blocks' && window.matchMedia('(pointer:coarse)').matches)
      return pl ? 'Dotknij bryły lub wody, by dodać poziom.' : 'Tap a block or water to add a level.';
    if (mode === 'blocks')
      return pl ? 'Wskaż bryłę, by sprawdzić maskę sąsiadów.' : 'Point at a block to read its neighbour mask.';
    if (manual !== null)
      return pl
        ? 'Szare piętra czekają na wybór. WFC + 3D powtarza pokaz.'
        : 'Grey floors await a choice. WFC + 3D replays the solve.';
    const breaks = model.seams.length;
    return pl
      ? `Uskoki ${breaks} · Łuki ${model.bridges.length + model.arches.length} · Odrzucone ${model.pruned}`
      : `Breaks ${breaks} · Arches ${model.bridges.length + model.arches.length} · Pruned ${model.pruned}`;
  }
  function getCameraOverride(cam) {
    // Match the visible part of the stage even when rotating or resizing.
    const w = innerWidth,
      h = innerHeight,
      side = w > 780 && w / h > 1.16;
    const inset = clean ? 0 : side ? card.offsetWidth + 26 : Math.min(card.offsetHeight + 12, h * 0.47);
    const top = clean ? 0 : 60;
    yaw = cam.yaw;
    renderedX = panX;
    renderedZ = panZ;
    const rise = Math.max(0, Math.max(...heights) - 6);
    const routing = tool === 'ferry';
    const pitch = overview ? 1.27 : slice ? 1.37 : routing ? 1.43 : cam.pitch;
    const scale = overview
      ? 4.1
      : slice
        ? 1.15
        : Math.max(scenario === 'lagoon' ? 1.69 : scenario === 'arcades' ? 1.47 : 1, 1 + rise * 0.108);
    const span =
      scale * Math.max((9.45 * h) / (h - top - (side ? 0 : inset)), (11.25 * h) / (w - (side ? inset : 0)));
    const dist =
      (span / (2 * Math.tan((cam.fovDeg * Math.PI) / 360))) * (overview ? 1 : cam.dist / defaultCam.dist);
    const dx = side ? (-span * inset) / (2 * h) : 0;
    const dy = (span * ((side ? 0 : inset) - top)) / (2 * h);
    const s = Math.sin(cam.yaw),
      c = Math.cos(cam.yaw);
    return {
      dist,
      pitch,
      targetX: (overview ? 0 : panX) + c * dx + s * Math.sin(pitch) * dy,
      targetZ: (overview ? 0 : panZ + cam.targetZ) - s * dx + c * Math.sin(pitch) * dy,
      targetY:
        (overview || routing ? 0 : slice ? elevation(slice) : cam.targetY + 0.38 * rise) - Math.cos(pitch) * dy,
    };
  }

  function overlay(ctx, w, h, lang, vp, step) {
    ctx.clearRect(0, 0, w, h);
    if (clean) return;
    const pl = lang === 'pl';
    const project = (p) => projectToScreen(vp, ...p, w, h);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const erase = tool === 'cut' || tool === 'erase';
    if (overview) {
      // Show the actual warped build boundary all the way out to the corners.
      ctx.strokeStyle = '#e2fffabf';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k < SIZE; k++) {
        const end = SIZE * SIZE - 1;
        for (const [i, d] of [
          [k, 2],
          [k * SIZE, 3],
          [end - k, 0],
          [end - k * SIZE, 1],
        ]) {
          const a = project(point(i, -0.5, 0, 0.5, d)),
            b = project(point(i, 0.5, 0, 0.5, d));
          if (!a || !b) continue;
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
    }
    if (overview || slice || !heights.some(Boolean)) {
      // Keep the buildable area visible when the harbour is empty.
      ctx.fillStyle = '#edffffaf';
      for (let i = 0; i < heights.length; i++) {
        if (slice ? world[i] & bit(slice) : heights[i]) continue;
        const a = project(point(i, 0, elevation(slice), 0));
        if (!a) continue;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 1.8, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    if (hover >= 0 && (!heights[hover] || mode === 'blocks' || overview || slice)) {
      ctx.beginPath();
      for (let d = 0; d < 4; d++) {
        const a = project(point(hover, -0.49, elevation(hoverLevel), 0.49, d));
        if (a) ctx.lineTo(a.x, a.y);
      }
      ctx.closePath();
      ctx.fillStyle = erase ? '#ff634666' : '#fff7b744';
      ctx.fill();
      ctx.strokeStyle = erase ? '#ff9376' : '#fffad7';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    function outline(i, level, color, fill = false) {
      if (level < 1) return;
      const corners = [];
      for (let d = 0; d < 4; d++) {
        const lower = project(point(i, -0.49, elevation(level - 1), 0.49, d));
        const upper = project(point(i, -0.49, elevation(level), 0.49, d));
        if (!lower || !upper) return;
        corners.push([lower, upper]);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = w < 780 ? 1.4 : 2;
      for (let d = 0; d < 4; d++) {
        const [a, b] = corners[d],
          [c, e] = corners[(d + 1) % 4];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(e.x, e.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        if (fill) {
          ctx.fillStyle = color + '22';
          ctx.fill();
        }
        ctx.stroke();
      }
    }
    if (tool === 'garden' && !overview && hover >= 0 && heights[hover] > 1)
      outline(hover, heights[hover], gardens[hover] ? '#ffb980' : '#97ff87', true);
    if (tool === 'ferry' && !overview) {
      const preview = anchor && hover >= 0 && anchor.i !== hover;
      const ends = preview ? [anchor.i, hover] : docks;
      const line = preview ? route(world, ends) : passage;
      const location = (i) => project(point(i, 0, 0.1, 0));
      ctx.strokeStyle = '#fff7b4';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const i of line) {
        const a = location(i);
        if (a) ctx.lineTo(a.x, a.y);
      }
      ctx.setLineDash([5, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const i of new Set([...(ends || []), anchor?.i, hover])) {
        if (!(i >= 0)) continue;
        const a = location(i);
        if (!a) continue;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = !openChannel(world, i) || (!line.length && ends?.includes(i)) ? '#ff6633' : '#ffe36e';
        ctx.strokeStyle = '#152c52';
        ctx.fill();
        ctx.stroke();
      }
    }
    const selecting = tool === 'cut' || tool === 'link';
    if (selecting && !overview && hover >= 0 && hoverLevel) {
      const level = anchor?.level ?? hoverLevel;
      const valid = tool === 'link' && level > 1 && world[hover] & bit(level);
      outline(hover, level, valid ? '#67ffdc' : '#ff533d', true);
      if (valid && anchor) for (const i of linkPath(world, anchor, hover)) outline(i, level, '#fff5b4', true);
    }
    if (anchor && tool === 'link') outline(anchor.i, anchor.level, '#80ffe1', true);
    let label = '';
    if (step) {
      // A decision may happen on the far side of the block. Locate the
      // exact storey even when it is hidden behind another façade.
      if (manual !== null) {
        const a = project(point(step.i, 0, elevation(step.level) - 0.35, 0));
        if (a) {
          ctx.beginPath();
          ctx.arc(a.x, a.y, 9, 0, Math.PI * 2);
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#20253c';
          ctx.stroke();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#95ffde';
          ctx.stroke();
        }
      }
      const prefix = `WFC  ${decision() + 1}/${model.trace.length}    ·    ${step.options} → 1`;
      label = prefix + (pl ? `    ·    Odrzucone  ${step.pruned}` : `    ·    Pruned  ${step.pruned}`);
    } else if (overview) {
      label = pl ? 'Mapa 25 × 25 · Wskaż miejsce, by zbliżyć' : 'Map 25 × 25 · Tap to focus';
    } else if (tool === 'ferry') {
      label = anchor
        ? pl
          ? 'Rejs · Wskaż cel na wodzie'
          : 'Ferry · Pick a destination'
        : pl
          ? 'Rejs · Wskaż start na wodzie'
          : 'Ferry · Pick a departure point';
      if (passage.length && !anchor) label += (pl ? ' · Długość ' : ' · Length ') + (passage.length - 1);
    } else if (tool === 'garden') {
      label = pl ? 'Ogród · Kliknij dach, by dodać lub zdjąć' : 'Garden · Tap a roof to plant or remove';
    } else if (tool === 'link') {
      label = anchor
        ? pl
          ? 'Poziom ' + (anchor.level - 1) + ' · Wskaż drugi dom'
          : 'Floor ' + (anchor.level - 1) + ' · Pick another house'
        : pl
          ? 'Łącznik · Wskaż piętro, potem drugi dom'
          : 'Link · Pick a floor, then another house';
    } else if (tool === 'cut') {
      label = pl ? 'Wytnij · Wskaż fragment ściany' : 'Cut · Pick part of a wall';
      if (hoverLevel > 1 && hover >= 0) label += ' · ' + (hoverLevel - 1);
    } else if (mode === 'blocks' && hover >= 0 && hoverLevel) {
      const mask = maskAt(world, hover, hoverLevel);
      label =
        (pl ? 'Góra · Dół · −X −Z +X +Z    ' : 'Up · Down · −X −Z +X +Z    ') + mask.toString(2).padStart(6, '0');
    } else if (erase)
      label = pl ? 'Usuwanie   ·   Dotknij budynku, by zdjąć poziom' : 'Remove   ·   Tap a building to lower it';
    else if (hover >= 0 && heights[hover] === MAX_HEIGHT) label = pl ? 'Maksymalna wysokość' : 'Height limit';
    if (slice && tool === 'link')
      label =
        (pl ? 'Kondygnacja ' : 'Floor ') +
        (slice - 1) +
        (anchor
          ? pl
            ? ' · Wskaż drugi dom'
            : ' · Pick the other house'
          : pl
            ? ' · Wskaż początek'
            : ' · Pick the start');
    if (slice && tool !== 'link')
      label = pl
        ? 'Kondygnacja ' + (slice - 1) + ' / 16 · ' + (erase ? 'Wytnij' : 'Buduj')
        : 'Floor ' + (slice - 1) + ' / 16 · ' + (erase ? 'Cut' : 'Build');
    if (notice && time < notice.until) label = notice.text[lang];
    if (label) {
      ctx.font = 'bold 12px system-ui';
      const width = ctx.measureText(label).width + 28;
      const x = w < 780 ? (w - width) / 2 : w - width - 18,
        y = w < 780 ? 56 : 76;
      ctx.fillStyle = '#18192ee8';
      ctx.beginPath();
      ctx.roundRect(x, y, width, 34, 10);
      ctx.fill();
      ctx.fillStyle = erase ? '#ffae84' : '#beffee';
      ctx.fillText(label, x + 14, y + 21);
    }
    ctx.restore();
  }

  function target(ground) {
    return slice || overview || tool === 'ferry' ? pickPlane(ground, eye, slice) : pickFloor(ground, eye, mesh);
  }
  function move(x, z) {
    const limit = SIZE >> 1;
    panX = Math.max(-limit, Math.min(limit, x));
    panZ = Math.max(-limit, Math.min(limit, z));
  }
  function decision() {
    // Replay the recorded decisions over at most four seconds.
    const rate = Math.min(0.14, 4 / Math.max(1, model.trace.length));
    return manual ?? Math.floor(waveTime / rate);
  }
  return {
    defaultCam,
    reset,
    writeShareLink(link) {
      link.searchParams.set('scene', scenario);
      if (night) link.searchParams.set('night', '1');
      else link.searchParams.delete('night');
      link.hash = townHash({ world, gardens, docks, seed });
    },
    getCameraOverride,
    getActions,
    explain,
    onAction: action,
    onKeyDown(code, repeat) {
      if (repeat) return;
      const keys = {
        KeyT: mode === 'local' ? 'wfc' : 'local',
        KeyX: mode === 'blocks' ? 'wfc' : 'blocks',
        KeyQ: 'slice',
        KeyK: 'up',
        KeyH: slice ? 'down' : 'scene',
        KeyE: slice ? 'cut' : 'erase',
        KeyF: 'cut',
        KeyL: 'link',
        KeyG: 'map',
        KeyJ: 'redo',
        KeyV: 'undo',
        KeyC: 'step',
        Space: 'seed',
      };
      if (keys[code]) action(keys[code]);
    },
    onPointerDown({ world: ground, button }) {
      if (button !== 1 || !ground || overview) return false;
      drag = ground;
      return true;
    },
    onPointerUp() {
      drag = null;
    },
    onPointerMove({ world: ground, down, claimed }) {
      if (drag && ground && down && claimed) {
        move(renderedX + drag[0] - ground[0], renderedZ + drag[2] - ground[2]);
      }
      if (down || clean) {
        hover = -1;
        return;
      }
      const hit = target(ground);
      hover = hit.i;
      hoverLevel = hit.level;
    },
    onClickWorld(ground, { button, shiftKey, altKey }) {
      if (button === 1) return;
      const erase = button === 2 || shiftKey;
      const hit =
        tool === 'ferry' && !overview && (erase || altKey) ? pickFloor(ground, eye, mesh) : target(ground);
      change(hit, erase, altKey);
    },
    onDeactivate() {
      hover = -1;
      drag = null;
    },
    update(dt, keys) {
      time += dt;
      if (passage.length) sailing += dt;
      editTime += dt;
      waveTime += dt;
      if (overview) return;
      const right =
        Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
      const back =
        Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
      if (right || back) {
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        move(panX + (right * c + back * s) * dt * 6, panZ + (back * c - right * s) * dt * 6);
        hover = -1;
      }
    },
    render(width, height, cam, ctx, w, h, lang) {
      const step = model.trace[decision()];
      const displacement = editTime < 0.35 ? -0.26 * Math.cos(editTime * 24) * Math.exp(-editTime * 13) : 0;
      const [x, , z] = point(Math.max(0, edit), 0, 0, 0);
      if (hover >= 0 && !gl.canvas.matches(':hover')) hover = -1;
      const { vp, pos } = renderer.draw(width, height, cam, {
        time,
        night: !slice && mode !== 'blocks' && night ? 1 : 0,
        ferry: !slice && mode !== 'blocks' ? ferryPose(passage, sailing) : null,
        decision: step ? decision() : model.trace.length,
        edit: [edit, base, displacement],
        focus: [hover < 0 ? -999 : hover, step?.i ?? -999],
        ripple: [x, z, editTime],
      });
      eye = pos;
      overlay(ctx, w, h, lang, vp, step);
    },
    getDebugState() {
      return {
        mode,
        seed,
        night,
        gardens: [...gardens],
        docks,
        passage,
        ferry: ferryPose(passage, sailing),
        tool,
        scenario,
        anchor,
        slice,
        overview,
        panX,
        panZ,
        hoverLevel,
        erase: tool === 'erase',
        world: [...world],
        redo: future.length,
        arches: model.arches.length,
        comparison,
        manual,
        blocked: !!notice && time < notice.until,
        heights: [...heights],
        hover,
        edit,
        undo: history.length,
        floors: model.tiles.length,
        bridges: model.bridges.length,
        breaks: model.seams.length,
        pruned: model.pruned,
        decisions: model.trace.length,
      };
    },
  };
}

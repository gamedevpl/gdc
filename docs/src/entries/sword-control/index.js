import { arenaMenu } from './menu.js';
import { clamp, lerp, smoothstep } from '../../gl-utils.js';
import { createGame, mix, setMode, STEP } from './model.js';
import { settings, defaults } from './equipment.js';
import { Replay, roundReplay, simulate, example, comparesBalance, isFlipDemo } from './replay.js';
import { createRenderer } from './renderer.js';
import { drawHud, movementPad } from './hud.js';
import {
  readPad,
  armTarget,
  armTrack,
  keypad,
  JumpInput,
  layouts,
  keyboardLayout,
  laptopHeld,
} from './input.js';
import { panels } from './panels.js';

export function createEntry(gl, { audio, requestHudRefresh }) {
  const draw = createRenderer(gl);
  const hidden = document.body.classList.contains('no-hud');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const card = document.querySelector('.card');
  const menu = arenaMenu(card, release);
  const pad = movementPad(audio);
  const params = new URLSearchParams(location.search);
  const rematchDelay = 1.25;
  const standardKeys = ['CapsLock', 'KeyR', 'KeyZ', 'BracketLeft', 'BracketRight'];
  const mac = !touch.matches && navigator.platform.startsWith('Mac');
  const storageKey = 'gdc-53-controls';
  let preference = params.get('keys');
  if (!preference && params.get('laptop') === '0') preference = 'pad';
  if (!preference && params.get('laptop') === '1') preference = 'digits';
  if (!preference) {
    try {
      preference = localStorage.getItem(storageKey);
    } catch {}
  }
  if (!Object.hasOwn(layouts, preference)) preference = 'auto';
  let detected = false;
  let layoutKey = keyboardLayout(preference, mac, detected);
  let extraKeys = standardKeys.concat(Object.keys(layouts[layoutKey]));
  function chooseLayout(choice) {
    preference = choice;
    layoutKey = keyboardLayout(choice, mac, detected);
    extraKeys = standardKeys.concat(Object.keys(layouts[layoutKey]));
  }
  let gear = settings(params);
  let game = createGame(
    params.get('duel') !== '0',
    params.get('arcade') === '1',
    params.has('free') ? params.get('free') === '0' : touch.matches,
    gear,
  );
  let inspect = params.get('trace') === '1',
    frame = {},
    ready = game.duel;
  let tape = [],
    finished = null,
    exporting = null,
    review = null,
    draft = null,
    preview = null,
    attack = null;
  let accumulator = 0,
    blocking = false,
    keyboard = false,
    quick = 0,
    quickKey = null,
    clock = 0;
  let jump = new JumpInput();
  let taps = {},
    high = false,
    viewBehind = false,
    replayButton,
    ambience = 0;
  let wrist = [0, 0],
    secondary = false,
    stowed = false,
    rightClick = null,
    lastPad = {},
    saved = [],
    gesture = -1;
  let owner = null,
    captureOnRelease = false;
  review = example(params.get('demo'));
  if (review) {
    review.playing = false;
    if (comparesBalance(review.example) && params.get('moment') === 'balance') review.catchFrame();
    if (review.example === 'counter' && params.get('moment') === 'ko') review.seek(review.finishAt);
    if (isFlipDemo(review.example) && params.get('moment') === 'flip') review.invertedFrame();
    if (params.get('moment') === 'peak') review.peakFrame();
    if (isFlipDemo(review.example) && params.get('moment') === 'trail') review.seek(review.tape.length);
  }
  const displayed = () => preview ?? review?.game ?? game;
  const ui = panels(
    (id) => {
      audio.unlock();
      action(id);
      requestHudRefresh();
    },
    (field, v) => {
      const selection = draft ?? gear;
      selection[field] =
        v === 'toggle'
          ? !selection[field]
          : field === 'opponents'
            ? Number(v)
            : field === 'active'
              ? v === '1'
              : v;
      if (!draft) {
        // Only the opening screen previews the next lineup. Keep the final scene intact.
        if (ready) game = createGame(game.duel, game.arcade, game.locked, gear);
        audio.ruleSwitch(true);
        return;
      }
      preview = createGame(review?.duel ?? game.duel, review?.game.arcade ?? game.arcade, game.locked, draft);
      audio.ruleSwitch(true);
    },
    (frame) => {
      review.playing = false;
      review.seek(frame);
    },
    (held) => {
      blocking = held;
    },
    (down, cancelled) => jumpButton('touch', down, cancelled),
  );
  const canStart = () => ready || (game.result && game.after >= rematchDelay);
  function jumpButton(source, down, cancelled = false) {
    if (!down) jump.release(source, cancelled);
    else if (!ready && !draft && !review && !game.result) {
      jump.press(source, game.player.lift > 0 || game.player.flip > 0 || game.pendingJump);
    }
  }
  const captured = () => document.pointerLockElement === gl.canvas;
  function freeMouse() {
    if (captured()) document.exitPointerLock();
  }
  function relativeMove(e) {
    if (captured() && !(e.buttons & 2)) aim({ type: 'mouse', dx: e.movementX, dy: e.movementY });
  }
  function release() {
    freeMouse();
    jump = new JumpInput();
    blocking = false;
    owner = null;
    captureOnRelease = false;
    secondary = false;
    wrist = [0, 0];
    rightClick = null;
    if (keyboard) game.aim = [0.13, 0.74];
    keyboard = false;
    pad.reset();
    ui.highlight(null);
    taps = {};
    quick = 0;
  }
  function renew(duel = game.duel) {
    release();
    attack = null;
    accumulator = 0;
    stowed = false;
    gesture = -1;
    draft = preview = review = null;
    game = createGame(duel, game.arcade, game.locked, gear);
    ready = duel;
    tape = [];
    finished = null;
    exporting?.abort();
  }

  function layout() {
    const w = innerWidth,
      h = innerHeight;
    const bounds = hidden ? null : card.getBoundingClientRect();
    const beside = w > 780 || (h <= 520 && w >= 640);
    const left = bounds && beside ? Math.ceil(bounds.right) + 13 : 0;
    const bottom = bounds && !beside ? Math.round(bounds.top) - 5 : h;
    const roundMenu = !draft && !review && (ready || !!game.result);
    const header = w <= 780 ? 48 : 64;
    const status = roundMenu || draft ? 0 : w <= 780 ? 57 : 60;
    const top = hidden ? 0 : header + status;
    const height = Math.max(100, bottom - top);
    // Keep at least one row of controls clear of the lesson card. In short
    // landscape views the armoury docks under the card instead.
    const menuWidth = Math.min(w - left, Math.max(560, w - 2 * left));
    const width = roundMenu || (draft && h > 520) ? menuWidth : w - left;
    const cx = (left + width / 2) / w;
    // Ease only the projection. Pointer input and HUD use their final positions.
    let cameraX = cx;
    if (!hidden && !review && !draft && !ready && game.duel && !reducedMotion.matches) {
      const from = game.result ? (w + left) / 2 : left + menuWidth / 2;
      cameraX = lerp(from / w, cx, smoothstep(0, 0.32, game.result ? game.after : game.time));
    }
    return {
      dockTop: bounds && beside && h <= 520 ? bounds.bottom + 12 : 0,
      cx,
      cameraX,
      cy: (top + height * 0.48) / h,
      span: Math.min(height, (w - left) * 0.95),
      menuLift: roundMenu ? clamp((height - 420) * 0.21, 0, 124) : 0,
      left,
      bottom,
      top,
      width,
      height,
    };
  }

  function aim(e) {
    if (game.arcade || game.result || review || draft || ready) return;
    const relative = gear.relative && e.type === 'mouse';
    if (secondary) wrist = armTarget(wrist, e, frame, innerWidth, innerHeight, relative);
    else if (!keyboard) {
      game.aim = armTarget(game.aim, e, frame, innerWidth, innerHeight, relative);
    }
  }
  function recording() {
    return {
      tape,
      duel: game.duel,
      gear: { ...gear },
      reference: game.first,
      finishAt: game.result ? tape.length : 0,
    };
  }
  function action(id) {
    if (exporting) return;
    const source = review ?? finished;
    if (id === 'mp4' && !draft && source?.finishAt) {
      release();
      if (review) review.playing = false;
      exporting = new AbortController();
      const { signal } = exporting;
      ui.exportClip(signal, (progress, job) =>
        import('./export.js').then(({ exportClip }) => exportClip(source, progress, job)),
      ).finally(() => {
        exporting = null;
      });
      return;
    }
    if (id === 'demo' && !review && !draft) {
      release();
      review = example();
    } else if (id.startsWith('demo-') && review?.example && !draft) {
      const compareStep =
        comparesBalance(review.example) && review.stepFrame === review.frame && !review.playing;
      review = example(id.slice(5)) ?? review;
      if (compareStep && comparesBalance(review.example)) review.catchFrame();
    } else if (id === 'gear' || id === 'cancel') {
      if (!draft && id === 'gear') {
        release();
        draft = { ...(review?.gear ?? gear) };
        preview = createGame(
          review?.duel ?? game.duel,
          review?.game.arcade ?? game.arcade,
          game.locked,
          draft,
        );
      } else draft = preview = null;
    } else if (draft) {
      if (id === 'apply') {
        gear = draft;
        if (game.result && !review && game.duel) draft = preview = null;
        else renew();
      }
      if (id === 'compare' && review) {
        if (review.reference === undefined && !review.game.first) review.firstContact();
        const scenario = review.example;
        review = new Replay(
          review.tape,
          review.duel,
          draft,
          review.reference === undefined ? review.game.first : review.reference,
        );
        review.example = scenario;
        draft = preview = null;
      }
    } else if (id === 'replay' || id === 'exit') {
      release();
      if (review || id === 'exit') review = null;
      else if (tape.length) {
        const round = finished ?? recording();
        review = roundReplay(round.tape, round.duel, round.gear, round.reference, round.finishAt);
        if (round.finishAt) review.playFinish();
      }
    } else if (review) {
      if (id === 'save' && review.frame && !review.game.arcade) {
        saved = armTrack(review);
        review = null;
        release();
      }
      if (id === 'play') {
        if (review.frame === review.tape.length) review.seek(0);
        review.playing = !review.playing;
      }
      if (id === 'finish' && review.finishAt) review.playFinish();
      if (id === 'peak') review.peakFrame();
      if (id === 'inverted') review.invertedFrame();
      if (id === 'balance') review.catchFrame();
      if (id === 'first' || id === 'later') {
        if (isFlipDemo(review.example)) {
          review.playing = false;
          review.seek(1 + review.tape.findIndex((c) => (id === 'first' ? c.jump : c.flip)));
        } else review.firstContact(id === 'later' ? 1 : 0);
      }
      if (id === 'inspect') inspect = !inspect;
    } else {
      if (id === 'gesture' && saved.length && !ready && !game.result) {
        stowed = false;
        setMode(game, false);
        gesture = 0;
      }
      if (id === 'duel') renew(!game.duel);
      if (id === 'manual' || id === 'arcade') {
        gesture = -1;
        stowed = false;
        setMode(game, id === 'arcade');
        attack = null;
        release();
      }
      if (id === 'inspect') inspect = !inspect;
      if (id === 'lock') game.locked = !game.locked;
      if (id === 'start' || id === 'again') {
        if (game.result || id === 'again') renew();
        ready = false;
      }
    }
    audio.ruleSwitch(true);
  }
  // A mouse click can leave the mode button focused. The next key then
  // makes it :focus-visible and Space activates that button again.
  // Keep native activation for Tab and keyboard users.
  function releaseButtonFocus(e) {
    if (e.detail) e.target.closest('.card button, .arena-tools button, .arena-options')?.blur();
  }
  function escape(e) {
    if (!menu.visible && !exporting && e.code === 'Escape' && (draft || review)) {
      action(draft ? 'cancel' : 'exit');
      requestHudRefresh();
    }
  }
  return {
    get extraKeys() {
      return extraKeys;
    },
    defaultCam: {
      yaw: 0.775,
      pitch: 0.245,
      dist: 16,
      portraitScale: 1.32,
      portraitMaxBoost: 1.32,
      targetX: 0,
      targetY: 1,
      targetZ: 0,
      fovDeg: 44,
    },

    writeShareLink(link) {
      const params = link.searchParams;
      params.delete('laptop');
      if (review?.stepFrame && review.stepFrame === review.frame && comparesBalance(review.example))
        params.set('moment', 'balance');
      else if (review?.example === 'counter' && review.frame === review.finishAt) params.set('moment', 'ko');
      else if (isFlipDemo(review?.example) && review.invertedAt === review.frame)
        params.set('moment', 'flip');
      else if (review?.example && review.scanned && review.strongest?.frame === review.frame)
        params.set('moment', 'peak');
      else if (isFlipDemo(review?.example) && review.frame === review.tape.length)
        params.set('moment', 'trail');
      else params.delete('moment');
      if (preference === 'auto') params.delete('keys');
      else params.set('keys', preference);
      if (review?.example) params.set('demo', review.example);
      else params.delete('demo');
      for (const [k, v] of Object.entries({
        duel: game.duel,
        arcade: game.arcade,
        free: !game.locked,
        trace: inspect,
        ...gear,
      })) {
        params.delete(k);
        if (k !== 'free' && v === (defaults[k] ?? k === 'duel')) continue;
        params.set(k, typeof v === 'boolean' ? Number(v) : v);
      }
    },
    onActivate() {
      gl.canvas.style.cursor = 'crosshair';
      if (!hidden) {
        ui.mount();
        menu.mount();
        if (touch.matches) pad.mount();
      }
      window.addEventListener('click', releaseButtonFocus, true);
      window.addEventListener('keydown', escape);
      window.addEventListener('blur', release);
      gl.canvas.addEventListener('pointercancel', release);
      gl.canvas.addEventListener('mousemove', relativeMove);
    },
    onDeactivate() {
      exporting?.abort();
      gl.canvas.style.cursor = '';
      release();
      pad.remove();
      menu.remove();
      ui.remove();
      window.removeEventListener('click', releaseButtonFocus, true);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', release);
      gl.canvas.removeEventListener('pointercancel', release);
      gl.canvas.removeEventListener('mousemove', relativeMove);
    },
    reset() {
      high = viewBehind = false;
      renew();
    },
    layoutActions(wrap, lang, paused) {
      if (!touch.matches) {
        ui.keyboard(wrap, card, lang, displayed().arcade, preference, layoutKey, (choice) => {
          release();
          chooseLayout(choice);
          try {
            localStorage.setItem(storageKey, preference);
          } catch {}
          const url = new URL(location.href);
          if (url.searchParams.has('keys') || url.searchParams.has('laptop')) {
            url.searchParams.delete('laptop');
            url.searchParams.set('keys', preference);
            history.replaceState(history.state, '', url);
          }
          requestHudRefresh();
        });
      }
      replayButton = wrap.querySelector('[data-action="replay"]');
      if (!tape.length && !review)
        replayButton.title =
          lang === 'pl' ? 'Zacznij rundę, aby nagrać powtórkę' : 'Start a round to record a replay';
      replayButton.disabled = !tape.length && !review;
      for (const b of wrap.querySelectorAll('button')) {
        if (draft && b.dataset.action !== 'gear') b.disabled = true;
        if (review && !['gear', 'replay', 'inspect'].includes(b.dataset.action)) b.disabled = true;
      }
      menu.update(lang, !!review, !!draft, paused, this.explain(lang), displayed().arcade);
    },
    getActions(lang) {
      const pl = lang === 'pl';
      return [
        {
          id: 'manual',
          label: (review?.gear ?? gear).active ? 'VSIM + IK' : pl ? 'Ręcznie' : 'Freehand',
          pressed: !displayed().arcade,
        },
        { id: 'arcade', label: 'Arcade', pressed: displayed().arcade },
        { id: 'gear', label: pl ? 'Zbrojownia' : 'Armoury', pressed: !!draft },
        ...(saved.length && !ready && !game.result
          ? [{ id: 'gesture', label: (pl ? 'Gest · ' : 'Move · ') + (layoutKey !== 'pad' ? 'Y' : 'L') }]
          : []),
        { id: 'duel', label: game.duel ? (pl ? 'Trening' : 'Practice') : pl ? 'Pojedynek' : 'Duel' },
        { id: 'inspect', label: pl ? 'Podgląd' : 'Inspect', pressed: inspect },
        { id: 'replay', label: pl ? 'Powtórka' : 'Replay', pressed: !!review },
        ...(!touch.matches || !game.locked
          ? [{ id: 'lock', label: pl ? 'Autoobrót' : 'Auto-face', pressed: game.locked }]
          : []),
      ];
    },
    explain(lang) {
      const pl = lang === 'pl';
      if (draft)
        return pl
          ? 'Aktywna fizyka dodaje bezwładność, utratę siły i odzyskiwanie równowagi.'
          : 'Active physics adds inertia, local weakness and balance recovery.';
      if (review?.finishAt)
        return pl
          ? 'Zatrzymaj powtórkę, żeby zobaczyć ślad. MP4 zapisuje finał z dźwiękiem, bez paneli.'
          : 'Pause to inspect the trail. MP4 saves the finish with sound and no panels.';
      if (comparesBalance(review?.example))
        return pl
          ? 'Porównaj dwie strony tego samego modelu. Równowaga zatrzyma pokaz podczas reakcji.'
          : 'Compare both sides of the same model. Balance pauses during recovery.';
      if (review?.example === 'press')
        return pl
          ? 'Obserwuj styk i kropkę na wykresie. Mysz idzie dalej, ostrze się zatrzymuje.'
          : 'Watch the contact point. The target moves on while the blade stops.';
      if (review?.example === 'spin')
        return pl
          ? 'Ręka ma stałe ustawienie. Im grubszy ślad, tym mocniejszy zamach. Czas przy MAX liczy się od początku zamachu.'
          : 'Arm input stays fixed. A thicker trail means more power. MAX shows the time since the swing began.';
      if (review?.example === 'jump')
        return pl
          ? 'Spacja w locie uruchamia salto. Kierunek ręki zmieniasz względem tułowia, także głową w dół.'
          : 'Press Space in the air to flip. Arm input stays relative to the body, even upside down.';
      if (review?.example === 'hop')
        return pl
          ? 'Po utracie nogi człeko-dzik podskakuje nawet w miejscu.'
          : 'The boar warrior keeps hopping on one hoof even when stationary.';
      if (review?.example && review.example !== '1')
        return pl
          ? 'Dotknięcie wywołuje opór. Wyraźne zderzenie słychać tylko raz.'
          : 'Contact resists motion. A hard collision sounds once.';
      if (review?.strongest && review.strongest.frame === review.frame)
        return pl
          ? 'Złoty romb pokazuje największą moc zamachu w powtórce.'
          : 'The gold diamond shows the strongest swing in the replay.';
      if (review && !review.gear.active)
        return pl
          ? 'Klasyczny model pomija osłabienie i utratę kontroli.'
          : 'Classic mode omits motor weakness and signal loss.';
      if (review)
        return pl
          ? 'Fiolet oznacza utratę kontroli. Sygnał wraca, osłabienie zostaje.'
          : 'Purple shows lost control. The signal recovers, weakness persists.';
      if (touch.matches)
        return pl
          ? 'Przytrzymaj Skok, żeby kucnąć. Puść i stuknij w locie, żeby zrobić salto.'
          : 'Hold Jump to crouch. Release to jump, then tap in mid-air to flip.';
      if (saved.length)
        return (
          (layoutKey !== 'pad' ? 'Y' : 'L') +
          (pl ? ' powtarza zapisaną sekundę ruchu rąk.' : ' repeats the saved second of arm motion.')
        );
      if (layoutKey !== 'pad' && !game.arcade && gear.dual)
        return pl
          ? 'Zacznij w lewej kolumnie, by prowadzić lewą rękę.'
          : 'Start in the left column to control the left arm.';
      if (inspect)
        return pl
          ? 'Grubość śladu pokazuje moc zamachu. Złoty romb oznacza maksimum, turkusowy okrąg wskazuje kontakt.'
          : 'Trail width shows swing power. The gold diamond marks the peak and the cyan circle marks contact.';
      if (!game.duel && gear.guard)
        return pl
          ? 'Rywal trzyma tarczę. Możesz ją zdjąć w zbrojowni.'
          : 'The rival is blocking. Remove the shield in the armoury.';
      if (game.arcade)
        return pl
          ? 'Kliknij wysoko, pośrodku lub nisko. Shift włącza blok.'
          : 'Click high, middle or low. Hold Shift to block.';
      if (gear.dual)
        return pl
          ? 'Num 1/4/7 zaczyna ruch lewej ręki, reszta prawej.'
          : 'Start with Num 1/4/7 for the left arm, other directions for the right.';
      if (gear.relative)
        return pl
          ? 'Kliknij arenę, by przejąć mysz. Esc ją zwalnia.'
          : 'Click the arena to capture the mouse. Esc releases it.';
      if (layoutKey === 'left')
        return pl ? 'Dwa razy ↑, ↓, J lub L · szybki krok' : 'Double-tap ↑, ↓, J or L to dash';
      if (game.locked)
        return pl ? 'Autoobrót · A/D i Q/E prowadzą w bok.' : 'Auto-face · A/D and Q/E sidestep.';
      return pl ? 'Dwa razy W, S, Q lub E · szybki krok' : 'Double-tap W, S, Q or E for a quick step';
    },
    touchHint(lang) {
      return lang === 'pl'
        ? 'Lewy drążek steruje krokami. Przeciągaj palcem po arenie lub dotykaj jej w Arcade.'
        : 'Move with the left pad. Drag to guide your arm or tap for Arcade.';
    },
    onAction: action,
    onKeyDown(code, repeat) {
      if (repeat || exporting) return;
      if (code.startsWith('Numpad') && !detected) {
        detected = true;
        if (preference === 'auto' && layoutKey !== 'pad') chooseLayout('auto');
      }
      code = layouts[layoutKey][code] ?? code;
      if (code === 'KeyG') return action('gear');
      if (draft) return;
      if (code === 'KeyK') return action('replay');
      if (code === 'KeyV' || code === 'NumpadAdd') return action('inspect');
      if (code === 'KeyR') {
        high = !high;
        return;
      }
      if (code === 'KeyF') {
        viewBehind = !viewBehind;
        return;
      }
      if (review) {
        if (code === 'Space') action('play');
        return;
      }
      if (code === 'KeyT') return action(game.arcade ? 'manual' : 'arcade');
      if (code === 'KeyX') return action('duel');
      if (ready || game.result) {
        if (code === 'Enter' && canStart()) action('start');
        return;
      }
      if (code === 'KeyH') {
        secondary = true;
        return;
      }
      if (code === 'KeyL') return action('gesture');
      if (code === 'NumpadDivide') {
        stowed = !stowed;
        return;
      }
      if (code === 'Space' || code === 'KeyJ') return jumpButton(code, true);
      if (code === 'CapsLock' || code === 'KeyC') {
        jump.crouched = code === 'CapsLock' && !jump.crouched;
        return;
      }
      if (/^Key[WSQE]$/.test(code)) {
        quick = clock - taps[code] < 0.29 ? 0.17 : 0;
        quickKey = code;
        taps[code] = clock;
      }
      if (game.arcade && code === 'Enter') attack = 0;
      if (game.arcade && /^Numpad[4-9]$/.test(code)) {
        const n = Number(code.slice(-1));
        attack = n >= 6 ? 0.23 : n === 4 ? -0.34 : 0;
      }
    },
    onKeyUp(code) {
      code = layouts[layoutKey][code] ?? code;
      if (code === 'Space' || code === 'KeyJ') jumpButton(code, false);
      if (code === 'KeyH') {
        secondary = false;
        wrist = [0, 0];
      }
    },
    onPointerDown(e) {
      if (exporting) return true;
      if (ready || game.result || draft || review) return e.button === 0;
      if (e.button === 2) rightClick = [e.x, e.y];
      if (e.button !== 0) return false;
      captureOnRelease = !game.arcade && gear.relative && e.type === 'mouse' && !captured();
      if (game.arcade) {
        const y = (frame.cy * innerHeight - e.y) / frame.span;
        attack = y > 0.12 ? 0.23 : y < -0.12 ? -0.34 : 0;
      } else {
        aim(e);
        if (e.type !== 'touch') blocking = true;
      }
      return true;
    },
    onPointerUp(e) {
      if (e.button === 2 && rightClick) {
        stowed = !stowed;
        rightClick = null;
      }
      if (e.button === 0) {
        blocking = false;
        if (captureOnRelease && !game.result) {
          // Wait until the drag ends. Pointer capture and pointer lock
          // exclude each other. In an iframe relative deltas also work
          // inside the visible area when capture is denied.
          try {
            gl.canvas.requestPointerLock?.()?.catch(() => {});
          } catch {}
        }
        captureOnRelease = false;
      }
    },
    onPointerMove(e) {
      if (rightClick && Math.hypot(e.x - rightClick[0], e.y - rightClick[1]) > 7) rightClick = null;
      if (!captured() && (!e.down || e.claimed)) aim(e);
    },
    update(dt, keys) {
      if (exporting || menu.visible) return;
      let controller;
      try {
        controller = navigator.getGamepads?.().find(Boolean);
      } catch {
        /* Gamepads may be disabled in an iframe. */
      }
      const padInput = readPad(controller);
      const startPressed = padInput.start && !lastPad.start;
      const pressed = (padInput.attack && !lastPad.attack) || startPressed;
      if (padInput.stow && !lastPad.stow && !ready && !review && !draft && !game.result) stowed = !stowed;
      if (!!lastPad.jump !== !!padInput.jump) jumpButton('pad', !!padInput.jump, !controller);
      lastPad = padInput;
      if (pressed && !draft && !review) {
        if (ready || game.result) {
          if (startPressed && canStart()) action('start');
        } else if (game.arcade) attack = 0;
      }
      if (draft || (ready && !review)) {
        ambience += dt;
        return;
      }
      if (review) {
        review.update(dt);
        if (audio.isUnlocked()) for (const sound of review.sounds) audio[sound]();
        return;
      }
      if (layoutKey !== 'pad') {
        if (keys.size) keys = laptopHeld(keys, layoutKey);
        ui.highlight(keys);
      }
      const held = (code) => Number(keys.has(code));
      const nx = held('ArrowRight') - held('ArrowLeft'),
        ny = held('ArrowUp') - held('ArrowDown');
      if (!game.arcade) {
        const num = keypad(keys, gear.dual, owner);
        owner = num.owner;
        const dir = nx || ny ? [nx, ny] : padInput.dir;
        const numLeft = owner === 'left';
        const auxiliary = secondary || padInput.off;
        const left = numLeft ? num.dir : auxiliary ? num.dir || dir : null;
        const right = auxiliary ? null : numLeft ? dir : num.dir || dir;
        if (left) wrist = left;
        else if (!secondary) wrist = [0, 0];
        if (right) {
          game.aim = right;
          keyboard = true;
        } else if (keyboard) {
          game.aim = [0.13, 0.74];
          keyboard = false;
        }
      } else wrist = [0, 0];
      const level = game.arcade ? held('Numpad3') - held('Numpad1') : 0;
      const block =
        !!padInput.block ||
        blocking ||
        keys.has('ShiftLeft') ||
        keys.has('ShiftRight') ||
        keys.has('NumpadEnter') ||
        (game.arcade && (level !== 0 || keys.has('Numpad2')));
      const input = {
        off: wrist,
        roll: held('BracketRight') ? Math.PI : held('BracketLeft') ? Math.PI / 2 : 0,
        stowed,
        x:
          (padInput.x || 0) +
          (game.locked ? held('KeyD') - held('KeyA') : 0) +
          held('KeyE') -
          held('KeyQ') +
          pad.x,
        z: (padInput.z || 0) + held('KeyW') - held('KeyS') + pad.z,
        turn: (padInput.turn || 0) + held('KeyD') - held('KeyA'),
        extend: !!padInput.extend || keys.has('Numpad0') || keys.has('KeyZ'),
        crouch: jump.primed || jump.crouched || keys.has('KeyC'),
        level,
        block,
        aim: game.aim,
        locked: game.locked,
        arcade: game.arcade,
      };
      accumulator += dt;
      while (accumulator >= STEP - 1e-10) {
        const command = { ...input, ...jump.consume(), quick: quick > 0, attack };
        if (quick > 0 && !input.x && !input.z) {
          command.x = Number(quickKey === 'KeyE') - Number(quickKey === 'KeyQ');
          command.z = Number(quickKey === 'KeyW') - Number(quickKey === 'KeyS');
        }
        if (gesture >= 0) {
          Object.assign(command, saved[gesture++]);
          if (gesture >= saved.length) gesture = -1;
        }
        attack = null;
        if (!game.result) tape.push(command);
        simulate(game, command);
        if (game.result && !finished) {
          // Replays and exports keep this lineup even after editing the rematch.
          finished = recording();
          freeMouse();
        }
        accumulator -= STEP;
        quick = Math.max(0, quick - STEP);
        clock += STEP;
        if (game.sounds.length && audio.isUnlocked()) for (const sound of game.sounds) audio[sound]();
      }
    },
    getCameraOverride(cam) {
      const g = displayed();
      frame = layout();
      const p = g.player,
        b = g.rival;
      const gap = Math.hypot(p.pos[0] - b.pos[0], p.pos[2] - b.pos[2]);
      // In the floating view, bias the camera towards the duel and lift
      // it when one fighter would hide the other. Steering stays local.
      const floating = g.locked ? g.bearing : p.yaw - 0.56 * Math.sin(p.yaw - g.bearing);
      // View the flip side-on so the near plinth stays clear of the hand and tip.
      const jumpDemo = isFlipDemo(review?.example);
      // Leave space for the full loop between the status bar and the replay controls.
      const showLoop = review?.example === 'spin' && !hidden;
      const sideView = review?.example === 'combo' ? g.bearing - 0.88 : -0.88;
      // Keep the counter and fall clear of the near plinth.
      const orbit = review?.example === 'counter' ? g.bearing - 0.78 : jumpDemo ? sideView : floating;
      const yaw = cam.yaw - (viewBehind ? 0.775 + p.yaw : orbit);
      const overlap = Math.cos(yaw + g.bearing) ** 8;
      const target = mix(p.pos, g.focus ?? b.pos, showLoop ? 0.1 : 0.45);
      const zoom = clamp(cam.dist / (innerHeight > innerWidth ? 1.32 : 1) / 16, 0.78, 1.55);
      const dist =
        (4.77 + p.lift * 0.38 + Math.max(0, gap - 2) * 0.94 + Math.max(0, b.size - 1) * 1.5) *
        zoom *
        (showLoop ? 1.3 : jumpDemo ? 1.12 : g.pairs ? (frame.width < 560 ? 1.52 : 1.28) : 1);
      if (!hidden) {
        const reserved = ui.render(frame, document.documentElement.lang, {
          gear: draft ?? review?.gear ?? gear,
          setup: !!draft,
          review,
          arcade: g.arcade,
          layoutKey,
          inspect,
          reference: review?.reference,
          ready,
          touch: touch.matches,
          duel: review?.duel ?? game.duel,
          result: game.result,
          reason: game.reason,
        });
        if ((draft || review || ready || game.result) && reserved) {
          const intro = ready && !draft && !review;
          const inset = intro && frame.height > 530 ? reserved * 0.62 : reserved;
          const visible = Math.max(115, frame.height - inset - frame.menuLift - 16);
          frame.cy = (frame.top + visible * 0.51) / innerHeight;
          const minSpan = frame.height < 320 && !draft && !review ? frame.height * 0.68 : 0;
          frame.span = Math.min(frame.span, Math.max(minSpan, visible * (draft ? 0.98 : 1.04)));
        }
      }
      return {
        yaw,
        pitch: high ? 1.18 : Math.min(1.38, cam.pitch + 0.38 * overlap),
        dist,
        fovDeg: (Math.atan((0.405 * innerHeight) / frame.span) * 360) / Math.PI,
        targetX: target[0],
        targetY: (showLoop ? 1.46 : 1.13 + 0.38 * p.lift) + g.shake * Math.sin(160 * g.time),
        targetZ: target[2],
      };
    },
    render(w, h, cam, ctx, cssW, cssH, lang) {
      if (replayButton && !draft && !review && replayButton.disabled === !!tape.length) {
        replayButton.disabled = !tape.length;
        if (tape.length) replayButton.title = '';
      }
      const g = displayed();
      const vp = draw(w, h, cam, g, { cx: frame.cameraX, cy: frame.cy }, g.time + ambience);
      ctx.clearRect(0, 0, cssW, cssH);
      if (hidden) return;
      pad.place(frame, ready || draft || review || game.result);
      // Let the action fill the frame. Pause or scrub to see the traces,
      // or keep them visible throughout with Inspect.
      if (review?.finishAt && !draft && !inspect && (review.playing || review.frame === review.tape.length))
        return;
      drawHud(ctx, g, frame, cssW, cssH, vp, lang, {
        inspect,
        ready: ready && !review,
        setup: !!draft,
        review: !!review,
        actor: review?.actor ?? g.player,
        cleanReplay: isFlipDemo(review?.example) || review?.example === 'counter',
        balanceDemo: comparesBalance(review?.example),
        touch: touch.matches,
      });
    },
    getDebugState() {
      const g = displayed();
      const { arcade, duel, hits, clashes, last, result, time, player: a, rival: b, aim } = g;
      return {
        ready: ready && !review,
        layoutKey,
        preference,
        detected,
        laptop: layoutKey !== 'pad',
        motors: a.motor,
        enemyMotors: b.motor,
        balance: a.rig?.balance,
        enemyBalance: b.rig?.balance,
        recovery: a.rig?.reaction ?? null,
        enemyRecovery: b.rig?.reaction ?? null,
        recoveryCount: a.rig?.count,
        enemyRecoveryCount: b.rig?.count,
        roll: a.roll,
        enemyLegs: b.pose.legs,
        off: a.off,
        stowed: a.stowed,
        saved: saved.length,
        gesture,
        active: g.active,
        example: review?.example,
        contact: a.contact?.point ?? null,
        peak: (review?.actor ?? a).latest?.peak ?? null,
        impact: (review?.actor ?? a).latest?.impact ?? null,
        intent: b.intent,
        combo: (g.pairs?.find((p) => p.rival === b)?.combo?.index ?? g.combo?.index ?? -1) + 1,
        floor: a.floor,
        enemyFoot: (b.pose.legs.leftLeg ?? b.pose.legs.rightLeg)?.foot,
        enemyHand: b.pose.hand,
        enemyChest: b.pose.chest,
        gear: draft ?? review?.gear ?? gear,
        setup: !!draft,
        review: !!review,
        frame: review?.frame,
        finishAt: review ? review.finishAt : (finished?.finishAt ?? 0),
        frames: review?.tape.length ?? tape.length,
        reason: g.reason,
        first: g.first,
        block: a.guard,
        parts: { ...a.parts },
        enemyParts: { ...b.parts },
        debris: g.pieces.map((p) => p.part),
        shield: !!a.pose.shield,
        enemyShield: !!b.pose.shield,
        camera: viewBehind ? 'behind' : 'arena',
        high,
        crouch: a.crouch,
        lift: a.lift,
        flip: a.flip,
        head: a.pose.head,
        hip: a.pose.hip,
        shoulder: a.pose.shoulder,
        elbow: a.pose.elbow,
        bodyUp: a.pose.bodyUp,
        bodyForward: a.pose.bodyForward,
        direction: a.pose.dir,
        foot: (a.pose.legs.leftLeg ?? a.pose.legs.rightLeg)?.foot,
        arcade,
        duel,
        locked: g.locked,
        inspect,
        hits,
        clashes,
        last,
        result,
        time,
        aim,
        player: a.pos,
        rival: b.pos,
        rivals: g.rivals.map((r) => ({ pos: r.pos, health: r.health, intent: r.intent, down: r.down })),
        targetIndex: g.rivals.indexOf(b),
        heading: a.yaw,
        hand: a.pose.hand,
        tip: a.pose.tip,
        control: [a.x, a.y],
        speed: a.speed,
        health: a.health,
        rivalHealth: b.health,
        reach: a.reach,

        clip: g.clip,
      };
    },
  };
}

import { icon } from './icons.js';
import { MAX_HEIGHT } from './model.js';

const photos = {
  port: new URL('../../../thumbs/wfc-autotiling.jpg', import.meta.url),
  arcades: new URL('./arcades.jpg', import.meta.url),
  lagoon: new URL('./lagoon.jpg', import.meta.url),
};

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./controls.css?v=2', import.meta.url);
document.head.append(css);

function decorate(btn, name, label = btn.textContent) {
  btn.innerHTML = icon(name);
  if (label) btn.append(document.createTextNode(label));
  return btn;
}
function hint(btn, text) {
  btn.setAttribute('aria-label', text);
  btn.dataset.tip = text;
}

// The shell owns actions, lesson progress and keyboard bindings. Reuse its
// buttons so a tool has the same behaviour in the dock and in the lesson.
export function createControls() {
  const stage = document.querySelector('.stage');
  const card = stage.querySelector('.card');
  const root = document.createElement('div');
  root.className = 'town-controls';
  root.innerHTML = `
    <div class="town-city town-surface">
      <button type="button" class="town-picker" aria-controls="town-scenes" aria-expanded="false"></button>
    </div>
    <div id="town-scenes" class="town-surface" hidden>
      <div class="town-presets"></div>
      <div class="town-file"></div>
    </div>
    <div class="town-views town-surface" role="group"></div>
    <div class="town-bottom">
      <div class="town-options town-surface"><span class="town-caption"></span><div class="town-context"></div></div>
      <div class="town-dock town-surface">
        <div class="town-tools" role="group"></div>
        <div class="town-history" role="group"></div>
      </div>
    </div>`;
  const part = (name) => root.querySelector('.town-' + name);
  const picker = part('picker');
  const scenes = root.querySelector('#town-scenes');
  const options = part('context');
  const caption = part('caption');
  const dock = part('dock');
  const pause = document.getElementById('pauseBtn');
  const reset = document.getElementById('resetBtn');
  const share = document.getElementById('copyLinkBtn');
  let restore = [];

  function showScenes(visible) {
    scenes.hidden = !visible;
    picker.setAttribute('aria-expanded', String(visible));
  }
  function close() {
    if (scenes.hidden) return false;
    showScenes(false);
    return true;
  }
  function escape(event) {
    if (event.key === 'Escape' && close()) picker.focus({ preventScroll: true });
  }
  picker.onclick = () => showScenes(scenes.hidden);
  function closeOnAction(event) {
    const button = event.target.closest('button, a');
    if (button && button !== picker) close();
  }

  function mount() {
    stage.classList.add('town-active');
    stage.prepend(root);
    // Restore the shell controls at their exact positions when switching labs.
    restore = [pause, reset, share].map((btn) => {
      const place = document.createComment(btn.id);
      btn.before(place);
      return () => {
        place.replaceWith(btn);
        btn.removeAttribute('aria-label');
        delete btn.dataset.tip;
      };
    });
    part('city').append(share);
    document.addEventListener('keydown', escape);
    document.addEventListener('click', closeOnAction, true);
  }
  function unmount() {
    if (!root.isConnected) return;
    close();
    document.removeEventListener('keydown', escape);
    document.removeEventListener('click', closeOnAction, true);
    for (const moveBack of restore) moveBack();
    stage.classList.remove('town-active');
    root.remove();
  }
  function layout(wrap, lang, state) {
    if (!root.isConnected) mount();
    const pl = lang === 'pl';
    const { tool, scenario, slice, night, paused, canUndo, canRedo } = state;
    const buttons = Object.fromEntries([...wrap.children].map((btn) => [btn.dataset.action, btn]));
    const move = (group, names) =>
      part(group).replaceChildren(...names.map((name) => buttons[name]).filter(Boolean));
    const label = (name, value) => part(name).setAttribute('aria-label', value);
    label('tools', pl ? 'Budowanie' : 'Build tools');
    label('history', pl ? 'Historia' : 'History');
    label('views', pl ? 'Widok i czas' : 'View and time');

    // Scene picker with direct navigation, including the empty board.
    move('presets', ['port', 'arcades', 'lagoon']);
    const current = buttons[scenario].textContent;
    picker.textContent = current;
    picker.insertAdjacentHTML('beforeend', icon('chevron'));
    picker.setAttribute('aria-label', (pl ? 'Zmień miasto · ' : 'Change town · ') + current);
    hint(share, pl ? 'Kopiuj link do miasta' : 'Copy town link');
    for (const [id, url] of Object.entries(photos)) {
      const img = new Image();
      img.src = url;
      img.alt = '';
      buttons[id].prepend(img);
      if (id === scenario) picker.prepend(img.cloneNode());
    }
    part('file').replaceChildren(
      decorate(buttons.empty, 'empty'),
      decorate(reset, 'reset', pl ? 'Przywróć start' : 'Reset town'),
    );

    const tools = slice ? ['build', 'cut', 'link'] : ['build', 'cut', 'link', 'garden', 'ferry'];
    move('tools', tools);
    for (const name of tools) decorate(buttons[name], name);
    move('history', ['undo', 'redo']);
    for (const id of ['undo', 'redo']) {
      const btn = buttons[id];
      hint(btn, btn.textContent + (id === 'undo' ? ' · V' : ' · J'));
      btn.disabled = !(id === 'undo' ? canUndo : canRedo);
      decorate(btn, id, '');
    }

    options.replaceChildren();
    if (slice) {
      buttons.down.disabled = slice === 2;
      buttons.up.disabled = slice === MAX_HEIGHT;
      const floor = document.createElement('strong');
      floor.textContent = (pl ? 'Poziom ' : 'Floor ') + (slice - 1) + ' / ' + (MAX_HEIGHT - 1);
      options.append(buttons.down, floor, buttons.up);
    } else if (tool === 'cut' || tool === 'erase') {
      options.append(decorate(buttons.erase, 'erase'));
    } else if (buttons.stop) options.append(decorate(buttons.stop, 'stop'));

    move('views', ['night', 'map', 'slice']);
    for (const btn of part('views').children) {
      const id = btn.dataset.action;
      const key = { map: ' · G', slice: ' · Q' }[id] || '';
      hint(btn, btn.textContent + key);
      decorate(btn, id === 'night' ? (night ? 'sun' : 'moon') : id, '');
    }
    hint(pause, pause.textContent);
    part('views').append(decorate(pause, paused ? 'play' : 'pause', ''));
    // Keep only the comparison and solver controls inside the lesson.
    if (buttons.erase?.parentNode === wrap) buttons.erase.remove();
    if (buttons.step) decorate(buttons.step, 'step');
    if (buttons.seed) decorate(buttons.seed, 'seed');
  }
  return {
    layout,
    unmount,
    close,
    insets() {
      const narrow = innerWidth <= 780;
      const panel = card.getBoundingClientRect();
      const toolbar = dock.getBoundingClientRect();
      // On portrait screens the harbour fits better above the card than beside it.
      const phone = innerWidth <= 545;
      const fullWidth = phone || (narrow && innerHeight > 540);
      const stacked = fullWidth || innerHeight >= innerWidth || card.classList.contains('is-collapsed');
      const dockTop = toolbar.height ? toolbar.top - (phone ? 64 : 14) : innerHeight;
      const sideRail = !phone && toolbar.height && (narrow || !stacked);
      return {
        top: innerHeight - stage.offsetHeight + (fullWidth ? 46 : 10),
        bottom: innerHeight - (stacked ? Math.min(panel.top - 12, dockTop) : dockTop),
        left: stacked ? 0 : panel.right,
        right: sideRail ? (narrow ? 48 : 80) : 0,
      };
    },
    describe(text, erase) {
      if (caption.textContent !== text) caption.textContent = text;
      caption.classList.toggle('town-danger', erase);
    },
  };
}

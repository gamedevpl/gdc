import { faces } from './faces.js';
import { examples, comparesBalance, isFlipDemo } from './replay.js';
import { layouts } from './input.js';
import { parts } from './equipment.js';

import { roundMenu, emblem } from './lobby.js';
import { armoury, choices, refreshChoice } from './armoury.js';

// Direct links load the sheet in the page head. On catalogue navigation,
// keep the scene loader visible until the HUD and its CSS imports are ready.
if (typeof document !== 'undefined' && !document.getElementById('arenaStyle')) {
  const style = document.createElement('link');
  style.id = 'arenaStyle';
  style.rel = 'stylesheet';
  style.href = new URL('./arena.css?v=2', import.meta.url).href;
  await new Promise((resolve) => {
    style.onload = style.onerror = resolve;
    document.head.append(style);
  });
}

export function panels(onAction, onSelect, onSeek, onHold, onJump) {
  const box = document.createElement('div');
  box.className = 'arena-tools';
  let previous = '';
  const button = (id, label, primary = false) =>
    '<button type="button" data-do="' +
    id +
    '" class="' +
    (primary ? 'primary' : '') +
    '">' +
    label +
    '</button>';
  const option = (key, value, label) =>
    '<button type="button" data-field="' + key + '" data-value="' + value + '">' + label + '</button>';
  const disclose = (id, label) =>
    '<button type="button" aria-expanded="false" aria-controls="arena-' +
    id +
    '" data-do="' +
    id +
    '">' +
    label +
    ' <i aria-hidden="true">⌄</i></button>';
  let selection, language;
  function changeChoice(picker, step) {
    const field = picker.dataset.pick;
    const values = choices[field];
    const index = values.indexOf(selection[field]);
    onSelect(field, values[(index + step + values.length) % values.length]);
    refreshChoice(box, field, selection, language);
  }
  box.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.step) return changeChoice(b.closest('.picker'), Number(b.dataset.step));
    const { do: id, field, value } = b.dataset;
    if (id === 'advanced' || id === 'analysis') {
      const extra = box.querySelector('.' + id);
      extra.hidden = !extra.hidden;
      b.setAttribute('aria-expanded', String(!extra.hidden));
      return;
    }
    if (field) onSelect(field, value);
    if (id) onAction(id);
  };
  box.oninput = (e) => {
    if (e.target.matches('.tape')) onSeek(+e.target.value);
  };
  box.onchange = (e) => {
    if (e.target.matches('select')) {
      e.target.blur();
      onAction('demo-' + e.target.value);
    }
  };
  box.onkeydown = (e) => {
    const picker = e.target.closest('.picker');
    if (picker && (e.key === 'Enter' || e.code === 'Space')) e.stopPropagation();
    if (picker && e.key.startsWith('Arrow')) {
      e.preventDefault();
      e.stopPropagation();
      changeChoice(picker, e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 1);
    }
    if (e.target.matches('select,input') && e.key !== 'Escape') e.stopPropagation();
  };
  const map = document.createElement('span');
  map.className = 'arena-keymap';
  const grid = map.appendChild(document.createElement('span'));
  grid.className = 'keys';
  const legend = map.appendChild(document.createElement('span'));
  const caps = Array.from('789456123', (n) => ({
    key: grid.appendChild(document.createElement('kbd')),
    code: 'Numpad' + n,
  }));
  const sound = document.querySelector('#sfxBtn');
  const soundTitle = sound?.title;
  const presses = new Map();
  box.onpointerdown = (e) => {
    if (!e.target.matches('.held,.jump')) return;
    const input = e.target.matches('.jump') ? onJump : onHold;
    if ([...presses.values()].includes(input)) return;
    e.target.setPointerCapture(e.pointerId);
    presses.set(e.pointerId, input);
    input(true);
  };
  box.onpointerup =
    box.onpointercancel =
    box.onlostpointercapture =
      (e) => {
        presses.get(e.pointerId)?.(false, e.type !== 'pointerup');
        presses.delete(e.pointerId);
      };
  return {
    async exportClip(signal, render) {
      const t = (pl, en) => (document.documentElement.lang === 'pl' ? pl : en);
      const dialog = document.createElement('dialog');
      dialog.className = 'arena-export';
      dialog.setAttribute('aria-labelledby', 'arena-clip-title');
      dialog.innerHTML =
        '<h3 id="arena-clip-title">' +
        t('Finał pojedynku', 'Duel finish') +
        '</h3>' +
        '<p role="status"></p><progress max="100" value="0" aria-labelledby="arena-clip-title"></progress>' +
        '<video controls playsinline hidden></video><a hidden download="GDC-53-Arena.mp4">' +
        t('Pobierz MP4', 'Download MP4') +
        '</a><button type="button">' +
        t('Anuluj', 'Cancel') +
        '</button>';
      const status = dialog.querySelector('p');
      const progress = dialog.querySelector('progress');
      const video = dialog.querySelector('video');
      const link = dialog.querySelector('a');
      const close = dialog.querySelector('button');
      const job = new AbortController();
      const dismiss = () => dialog.close();
      close.onclick = dismiss;
      dialog.onkeydown = (e) => e.stopPropagation();
      signal.addEventListener('abort', dismiss);
      status.textContent = t('Przygotowuję film na tym urządzeniu…', 'Rendering on this device…');
      document.body.append(dialog);
      dialog.showModal();
      const closed = new Promise((resolve) => {
        dialog.onclose = () => {
          job.abort();
          video.pause();
          if (link.href) URL.revokeObjectURL(link.href);
          signal.removeEventListener('abort', dismiss);
          dialog.remove();
          resolve();
        };
      });
      try {
        // Closing the window immediately releases playback even while
        // the browser is still loading the encoder or flushing old frames.
        const blob = await Promise.race([render((n) => (progress.value = n), job.signal), closed]);
        if (!job.signal.aborted) {
          video.src = link.href = URL.createObjectURL(blob);
          link.hidden = video.hidden = false;
          status.textContent = 'MP4 · 720p · ½× · ' + (blob.size / 1e6).toFixed(1) + ' MB';
          link.focus();
        }
      } catch (error) {
        if (!job.signal.aborted) {
          status.textContent =
            error.name === 'NotSupportedError'
              ? t(
                  'Ta przeglądarka nie obsługuje zapisu H.264 i AAC. Spróbuj w Chrome lub Safari. Powtórkę możesz nadal obejrzeć tutaj.',
                  'This browser cannot encode H.264 and AAC. Try Chrome or Safari. You can still watch the replay here.',
                )
              : t(
                  'Nie udało się przygotować MP4. Zamknij okno i spróbuj ponownie. Powtórka jest nadal dostępna.',
                  'Could not render the MP4. Close this window and try again. Your replay is still available.',
                );
          console.warn('Arena MP4', error);
        }
      }
      progress.hidden = true;
      close.textContent = t('Zamknij', 'Close');
      await closed;
    },
    keyboard(wrap, card, lang, arcade, preference, layout, change) {
      const pl = lang === 'pl';
      const selector = document.createElement('select');
      selector.className = 'arena-layout';
      selector.setAttribute('aria-label', pl ? 'Układ klawiatury' : 'Keyboard layout');
      const labels = { right: 'UIO · 3×3', left: 'QWE · 3×3', pad: 'Numpad', digits: '789 · 3×3' };
      for (const [value, name] of Object.entries({
        auto: preference === 'auto' ? 'Auto · ' + labels[layout].split(' ')[0] : 'Auto',
        ...labels,
      }))
        selector.add(new Option(name, value, false, value === preference));
      selector.onkeydown = (e) => e.stopPropagation();
      selector.onchange = () => {
        selector.blur();
        change(selector.value);
      };
      wrap.querySelector('[data-action="gear"]').after(selector);
      if (sound) sound.title = layout === 'right' ? 'SFX' : soundTitle;
      if (layout === 'pad') {
        card
          .querySelector('#hintLine')
          .append(pl ? '  /  [  ] · obrót o 90° lub 180°' : '  /  [  ] · rotate by 90° or 180°');
        return;
      }
      const left = layout === 'left';
      const names = Object.keys(layouts[layout])
        .slice(0, 9)
        .map((code) => ({ Comma: ',', Period: '.' })[code] ?? code.slice(-1));
      const arrows = arcade ? '↑↑↑↓→↑↓→↑' : '↖↑↗←↓→↙↓↘';
      caps.forEach(({ key }, i) => {
        key.textContent = names[i] + ' ' + arrows[i];
      });
      if (left)
        card.querySelector('#entryNote').textContent = pl
          ? '↑ ↓ poruszają rycerzem, ← → obracają. J i L to kroki w bok. Spacja · przytrzymaj, żeby kucnąć, puść, żeby skoczyć. W locie naciśnij ponownie, żeby zrobić salto.'
          : '↑ ↓ move, ← → turn, J and L sidestep. Hold Space to crouch, release to jump and press again in the air to flip.';
      const mid = names.slice(3, 6).join(' '),
        low = names.slice(6).join(' ');
      const heading = arcade
        ? mid + (pl ? ' · atak     /     ' : ' · attack     /     ') + low + (pl ? ' · blok' : ' · block')
        : pl
          ? 'Trzymaj kierunek, by prowadzić rękę.'
          : 'Hold a direction to guide your arm.';
      const shortcuts = arcade
        ? pl
          ? 'Enter · atak   /   Shift · blok'
          : 'Enter · attack   /   Shift · block'
        : pl
          ? (left ? 'K' : 'N') + ' · zasięg   /   Shift · blok   /   H · druga ręka'
          : (left ? 'K' : 'N') + ' · reach   /   Shift · block   /   H · other arm';
      legend.innerHTML =
        '<strong>' +
        heading +
        '</strong><br>' +
        shortcuts +
        '<br>' +
        (pl ? 'V · stan   /   średnik · powtórka' : 'V · condition   /   semicolon · replay') +
        '<br>' +
        (pl ? '[  ] · obrót nadgarstka o 90° lub 180°' : '[  ] · rotate by 90° or 180°');
      card.querySelector('#hintLine').replaceChildren(map);
    },
    highlight(keys) {
      for (const { key, code } of caps) key.classList.toggle('down', !!keys?.has(code));
    },
    mount() {
      document.querySelector('.stage').append(box);
    },
    remove() {
      if (sound) sound.title = soundTitle;
      box.remove();
    },
    render(
      f,
      lang,
      { gear, setup, review, reference, ready, touch, duel, result, reason, arcade, layoutKey, inspect },
    ) {
      const t = (pl, en) => (lang === 'pl' ? pl : en);
      selection = gear;
      language = lang;
      const mode = setup
        ? 'setup'
        : review
          ? 'review'
          : ready
            ? 'start'
            : result
              ? 'finish'
              : touch
                ? 'play'
                : '';
      const flipDemo = isFlipDemo(review?.example);
      const key = [
        mode,
        lang,
        duel,
        !!review?.finishAt,
        review?.example,
        arcade,
        layoutKey,
        touch,
        result,
        reason,
      ].join('/');
      if (previous !== key) {
        previous = key;
        let html = '';
        if (setup) {
          html =
            '<div class="frame forge">' +
            armoury(gear, lang, duel, review) +
            '<div class="options-line">' +
            disclose('advanced', t('Fizyka i sterowanie', 'Physics and controls')) +
            (duel ? '' : option('moving', 'toggle', t('Ruch rywala', 'Moving rival'))) +
            '</div>' +
            '<div class="advanced" id="arena-advanced" hidden><div class="modes">' +
            option('active', '0', t('Klasyczny', 'Classic')) +
            option('active', '1', t('Aktywna fizyka', 'Active physics')) +
            '</div>' +
            (touch || review
              ? ''
              : '<div class="modes">' +
                option('relative', 'toggle', t('Mysz względna', 'Relative mouse')) +
                option('dual', 'toggle', t('Obie ręce', 'Both arms')) +
                '</div>') +
            '</div><div class="line">' +
            (review ? button('compare', t('Porównaj', 'Compare'), true) : '') +
            button(
              'apply',
              (ready || (duel && result)) && !review
                ? t('Zatwierdź', 'Confirm')
                : t('Nowa runda', 'New round'),
              !review,
            ) +
            '</div></div>';
        } else if (review) {
          html =
            '<div class="frame screening"><div class="line">' +
            (review.example
              ? '<select aria-label="' +
                t('Pokaz', 'Demo') +
                '">' +
                Object.entries(examples)
                  .map(
                    ([id, title]) =>
                      '<option value="' +
                      id +
                      '"' +
                      (id === review.example ? ' selected' : '') +
                      '>' +
                      title[lang] +
                      '</option>',
                  )
                  .join('') +
                '</select>'
              : '<b>' + emblem('replay') + t('Powtórka ½×', 'Replay ½×') + '</b>') +
            '<span></span>' +
            button('exit', t('Wróć do gry', 'Back to game')) +
            '</div><output></output><input class="tape" aria-label="' +
            t('Klatka', 'Frame') +
            '" type="range" min="0"><div class="playback">' +
            button('play', '', true) +
            button('peak', 'MAX') +
            disclose('analysis', t('Analiza', 'Analysis')) +
            (review.finishAt ? button('mp4', t('Zapisz MP4', 'Save MP4')) : '') +
            '</div><div class="analysis" id="arena-analysis" hidden>' +
            button('first', flipDemo ? t('Wybicie', 'Takeoff') : t('Kontakt', 'Contact')) +
            (comparesBalance(review.example)
              ? button('balance', t('Równowaga', 'Balance'))
              : button('later', flipDemo ? t('Salto', 'Flip') : '+1 s')) +
            (flipDemo ? button('inverted', t('Głową w dół', 'Upside down')) : '') +
            (review.finishAt ? button('finish', t('Finał', 'Finish')) : '') +
            button('inspect', t('Podgląd', 'Inspect')) +
            button('save', t('Zapisz gest', 'Save move')) +
            button(
              'gear',
              flipDemo || review.finishAt ? t('Zestaw', 'Gear') : t('Zmień zestaw', 'Change gear'),
            ) +
            '</div></div>';
        } else if (ready || result) {
          html = roundMenu(gear, lang, result, reason, duel);
        } else if (touch)
          html =
            '<button class="jump">' +
            t('Skok', 'Jump') +
            '</button><button class="held">' +
            t('Blok', 'Block') +
            '</button>';
        box.innerHTML = html;
        box.hidden = !html;
        box.dataset.view = mode;
      }
      if (box.hidden) return 0;
      if (setup) {
        for (const b of box.querySelectorAll('button[data-field]')) {
          const { field, value } = b.dataset;
          const active =
            value === 'toggle'
              ? gear[field]
              : field === 'active'
                ? gear.active === (value === '1')
                : gear[field] === value;
          if (b.getAttribute('aria-pressed') !== String(active)) {
            b.setAttribute('aria-pressed', active);
            if (value === 'toggle' && !b.classList.contains('buckler'))
              b.textContent =
                (active ? '✓ ' : '+ ') +
                (field === 'dual'
                  ? t('Obie ręce', 'Both arms')
                  : field === 'relative'
                    ? t('Mysz względna', 'Relative mouse')
                    : field === 'moving'
                      ? t('Ruch rywala', 'Moving rival')
                      : t('Tarcza', 'Shield'));
          }
        }
      } else if (review) {
        const range = box.querySelector('input');
        const inspectBtn = box.querySelector('[data-do=inspect]');
        if (inspectBtn.getAttribute('aria-pressed') !== String(inspect))
          inspectBtn.setAttribute('aria-pressed', String(inspect));
        const peak = box.querySelector('[data-do=peak]');
        if (peak) {
          peak.title = t('Pokaż najmocniejszy zamach w powtórce', 'Show the strongest swing in the replay');
          peak.disabled = !!review.scanned && !review.strongest;
        }
        const balance = box.querySelector('[data-do=balance]');
        if (balance) {
          balance.title = t('Pokaż reakcję po kontakcie', 'Show the recovery after contact');
          balance.disabled = !review.gear.active;
        }
        const save = box.querySelector('[data-do=save]');
        save.disabled = !review.frame || review.game.arcade;
        save.title = t(
          'Zapamiętaj ostatnią sekundę sterowania rękami',
          'Remember the last second of hand controls',
        );
        const describe = (hit) => {
          if (!hit) return t('brak kontaktu', 'no contact');
          const target =
            hit.defender === 'player' || hit.kind === 'hurt' ? t('Ty', 'You') : t('Rywal', 'Rival');
          if (hit.material) return examples[hit.material][lang];
          if (hit.kind === 'slow') return t('Dotknięcie', 'Touch') + ' · ' + parts[lang][hit.zone];
          const what = hit.shield
            ? t('Tarcza', 'Shield')
            : hit.kind === 'clash'
              ? t('Parada', 'Parry')
              : parts[lang][hit.zone];
          const effect = hit.lost
            ? t('utrata', 'lost')
            : hit.effect === 'offline'
              ? t('brak kontroli', 'no control')
              : hit.effect === 'weak'
                ? t('osłabienie', 'weak')
                : '';
          return (
            target +
            ' · ' +
            what +
            (hit.face ? ' · ' + faces[hit.face][lang] : '') +
            (effect ? ' · ' + effect : '')
          );
        };
        const before = describe(reference);
        const after =
          review.game.first || review.frame === review.tape.length ? describe(review.game.first) : '…';
        const out = box.querySelector('output');
        const current = review.tape[review.frame - 1];
        const player = review.game.player;
        const counter = review.example === 'counter' && reference === undefined;
        const comparison = counter
          ? (review.game.last?.critical
              ? t('Cios krytyczny · KO', 'Critical hit · KO')
              : review.game.last?.kind === 'clash'
                ? t('Siekiera o miecz', 'Hatchet on sword')
                : t('Kontra człeko-dzika', 'Boar counter')) +
            (review.game.last?.might != null ? ' · ' + review.game.last.might + '/100' : '')
          : review.example === 'combo' && reference === undefined
            ? t('Trafienia ', 'Hits ') +
              review.game.hits +
              (review.game.last?.might != null
                ? t(' · Siła ', ' · Power ') + review.game.last.might + '/100'
                : '')
            : review.example === 'spin'
              ? t('Stałe ustawienie ręki · ', 'Fixed arm input · ') +
                'MAX ' +
                (player.latest?.peak.power ?? 0) +
                '%'
              : flipDemo && review.example !== 'combo'
                ? player.flip
                  ? player.flip < 0.5
                    ? t('Ręka w prawo w trakcie salta', 'Steer right during the flip')
                    : t('Powrót ręki do środka', 'Bring the arm back to centre')
                  : player.lift
                    ? t('Puść spację · skok', 'Release Space · jump')
                    : current?.crouch
                      ? t('Trzymaj spację · przysiad', 'Hold Space · crouch')
                      : t(
                          'Przytrzymaj spację, puść i naciśnij ponownie w locie.',
                          'Hold Space, release and tap again in the air.',
                        )
                : reference === undefined || before === after
                  ? t('Pierwszy kontakt · ', 'First contact · ') + after
                  : before + '  →  ' + after;
        out.hidden = counter && !review.game.last;
        if (out.textContent !== comparison) out.textContent = comparison;
        range.max = review.tape.length;
        range.value = review.frame;
        range.style.setProperty('--played', (100 * review.frame) / Math.max(1, review.tape.length) + '%');
        box.querySelector('span').textContent =
          (review.example ? '½×  ' : '') +
          (review.frame / 120).toFixed(2) +
          ' / ' +
          (review.tape.length / 120).toFixed(2) +
          ' s';
        const play = box.querySelector('[data-do=play]');
        const state = review.playing ? 'pause' : 'play';
        if (play.dataset.icon !== state) {
          play.dataset.icon = state;
          play.textContent = review.playing ? t('Pauza', 'Pause') : t('Odtwórz', 'Play');
        }
      }
      const block = mode === 'play';
      const side = f.left > 0 && innerHeight <= 520 && (setup || review);
      const width = side ? f.left : f.width;
      box.classList.toggle('compact', width < 555);
      box.classList.toggle('narrow', width < 710);
      box.style.width = block ? '68px' : Math.max(230, width - 28) + 'px';
      box.style.left = (block ? innerWidth - 58 : side ? width / 2 : f.cx * innerWidth) + 'px';
      box.style.bottom = innerHeight - f.bottom + f.menuLift + (f.height < 300 ? 5 : 21) + 'px';
      box.style.setProperty('--room', Math.max(110, f.bottom - (side ? f.dockTop + 18 : 60)) + 'px');
      return side ? 0 : box.offsetHeight;
    },
  };
}

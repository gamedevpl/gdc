import { weapons, builds } from './equipment.js';

// Opening the armoury or replay leaves the last round available.
const marks = {
  gear: '<path fill="#35283a" d="M5 8 20 3l15 5-2 17-13 12L7 25Z"/><path fill="#9a543b" stroke="none" d="M20 6 8 10l2 14 10 10Z"/><path d="m20 7 11 4-2 12-9 10-9-10-2-12Z"/><path fill="currentColor" d="m20 11 2.4 6 5.6 2-5.6 2-2.4 6-2.4-6-5.6-2 5.6-2Z"/>',
  group:
    '<path fill="#372230" d="M12 10 4 5l1 10 5 3 2 9 8 8 8-8 2-9 5-3 1-10-8 5-4-4-4-3-4 3Z"/><path d="m10 13 6 3-1 2-3-1m18-4-6 3 1 2 3-1M15 22l2-3m8 3-2-3"/><path fill="#eac388" d="M13 29Q3 30 3 20q4 6 10 5zm14 0q10 1 10-9-4 6-10 5z"/><path d="m14 23 6-1 6 1-1 6H15zM18 25v1.7m4-1.7v1.7"/>',
  replay: '<path d="M5 17a15 15 0 1 1 3 13M4 8l1 10 10-1"/><path fill="currentColor" d="M17 14v13l10-6.5Z"/>',
  start:
    '<path fill="#ffe1a3" d="m4 3 6 2 19 21-3 3L5 10Zm32 0-6 2-19 21 3 3 21-19Z"/><path stroke-width="3" d="m22 31 9-9m-4 5 8 8M9 22l9 9m-5-4-8 8"/><circle cx="35" cy="35" r="2"/><circle cx="5" cy="35" r="2"/>',
  demo: '<path fill="currentColor" d="M11 5v30l23-15Z"/>',
  mp4: '<path stroke-width="3" d="M20 3v23M10 16l10 10 10-10M5 26v9h30v-9"/>',
};
export const emblem = (id) =>
  '<svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  marks[id] +
  '</svg>';

// All cyclic choices share the same focusable arrows. Only their contents
// change, so keyboard focus survives a change of equipment.
export function picker(field, title, caption, lang, classes = '') {
  const arrow = (n, label) =>
    `<button type="button" data-step="${n}" aria-label="${title} · ${label}"></button>`;
  return `<div class="picker ${classes}" data-pick="${field}" role="group" aria-label="${title}">
    ${arrow(-1, lang === 'pl' ? 'Wstecz' : 'Previous')}
    ${caption}
    ${arrow(1, lang === 'pl' ? 'Dalej' : 'Next')}
  </div>`;
}

export function opponentPicker(gear, lang, compact = false) {
  const title = lang === 'pl' ? 'Przeciwnicy' : 'Opponents';
  const count = `<strong data-field="opponents">${gear.opponents}</strong>`;
  const caption = compact
    ? `<span aria-live="polite">${count}</span>`
    : `<div class="roster">${emblem('group')}<span><b>${title}</b>
         <small aria-live="polite" aria-atomic="true">${count} × ${builds[gear.build][lang]}</small>
       </span></div>`;
  const control = picker('opponents', title, caption, lang, compact ? 'foes' : 'wing foes');
  return compact ? `<div class="count-choice">${title}${control}</div>` : control;
}

export function roundMenu(gear, lang, result, reason, duel) {
  const t = (pl, en) => (lang === 'pl' ? pl : en);
  const weapon = weapons[gear.weapon][lang] + (gear.shield ? t(' + tarcza', ' + shield') : '');
  const armoury =
    '<button type="button" class="wing kit" data-do="gear">' +
    emblem('gear') +
    '<span><b>' +
    t('Zbrojownia', 'Armoury') +
    '</b><small>' +
    weapon +
    '</small></span></button>';
  const opponents = duel
    ? opponentPicker(gear, lang)
    : `<div class="wing practice">${emblem('group')}<span><b>${t('Trening', 'Practice')}</b><small>${builds[gear.build][lang]}</small></span></div>`;
  const title = result === 'win' ? t('Wygrana', 'Victory') : t('Przegrana', 'Defeat');
  const note =
    reason === 'head'
      ? t('Dekapitacja', 'Decapitation')
      : reason === 'arms'
        ? t('Rozbrojenie', 'Disarmed')
        : t('Nokaut', 'Knockout');
  const outcome = result
    ? '<div role="status" class="outcome ' +
      result +
      '"><strong>' +
      title +
      '</strong><span>' +
      note +
      '</span></div>'
    : '';
  const fight =
    '<button type="button" class="seal" data-do="start"><span>' +
    emblem('start') +
    (result ? t('Rewanż', 'Rematch') : t('Walcz', 'Fight')) +
    '</span></button>';
  const link = (id, label) =>
    `<button class="aside" type="button" data-do="${id}">${emblem(id)}${label}</button>`;
  const links = result
    ? link('replay', t('Powtórka', 'Replay')) + link('mp4', t('Zapisz MP4', 'Save MP4'))
    : link('demo', t('Zobacz pokaz', 'Watch demo'));
  return (
    outcome +
    '<div class="crest">' +
    armoury +
    fight +
    opponents +
    '</div><div class="round-links">' +
    links +
    '</div>'
  );
}

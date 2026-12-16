import { weapons, builds } from './equipment.js';
import { emblem, picker, opponentPicker } from './lobby.js';

export const choices = {
  weapon: Object.keys(weapons),
  enemy: Object.keys(weapons),
  build: Object.keys(builds),
  opponents: [1, 2, 3],
};

const edge =
  '<path fill="#f3f5ff" d="M7 -29 25 -40 35 -42 32 -18 37 -9 10 -16Z"/><path fill="#91abcf" d="m6 -28 19 -10 3 19 5 6-26 -5Z"/><path fill="#465788" d="m6 -27 13 -4 5 12-18 -1Z"/>';
const axe = (double) => `<path fill="#683d32" stroke="#dc985a" stroke-width="2" d="M-3 -38H3V46H-3Z"/>
  <path fill="#ffdb84" d="M-5 41H5V48H-5ZM-4 19H4V23H-4ZM-4 -11H4V-6H-4Z"/>
  ${edge}${double ? '<g transform="scale(-1 1)">' + edge + '</g>' : '<path fill="#8397b8" d="M-6 -30h-11v11H-6Z"/>'}
  <path d="M-7 -33H7V-15H-7Z" fill="#624666" stroke="#e9aa4a" stroke-width="2"/>
  <path fill="currentColor" d="M0 -31 5 -24 0 -17 -5 -24Z"/>`;
const blade = (short) => `<g transform="translate(0 ${short ? -9 : 0})">
  <path fill="#f2ffff" d="M-7 19V${short ? -12 : -31}L0 ${short ? -25 : -53}L7 ${short ? -12 : -31}V19Z"/>
  <path fill="#7586b8" d="M0 19V${short ? -23 : -51}L6 ${short ? -12 : -31}V19Z"/>
  <path fill="currentColor" d="M-2 17 0 ${short ? -14 : -37} 2 17Z"/>
  <path stroke="#bc7550" stroke-width="7" d="M0 17V43"/>
  <path stroke="#f8c46b" stroke-width="2" d="M-4 31 4 28M-4 36 4 33"/>
  <path fill="#ffda87" d="M-23 13 -6 16 0 11 6 16 23 13 19 21 5 22 0 28 -5 22 -19 21Z M-6 44 0 39 6 44 0 51Z"/>
  <path fill="currentColor" d="M-5 19 0 14 5 19 0 24Z"/>
</g>`;
const icons = { long: blade(false), short: blade(true), axe: axe(true), hatchet: axe(false) };
const buckler =
  '<svg aria-hidden="true" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#35314e" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="16" r="10" fill="#536389"/><path fill="currentColor" d="m16 4 3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/></svg>';

function weaponArt(id) {
  return `<svg viewBox="-58 -58 116 116" aria-hidden="true"><g transform="rotate(42)">${icons[id]}</g></svg>`;
}

export function refreshChoice(box, field, gear, lang) {
  if (field === 'opponents') {
    box.querySelector('[data-field=opponents]').textContent = gear.opponents;
    return;
  }
  if (field === 'build') {
    box.querySelector('[data-field=build]').textContent = builds[gear.build][lang];
    return;
  }
  const slot = box.querySelector('[data-field="' + field + '"]');
  const id = gear[field];
  slot.innerHTML = weaponArt(id) + '<strong>' + weapons[id][lang] + '</strong>';
}

export function armoury(gear, lang, duel, review) {
  const t = (pl, en) => (lang === 'pl' ? pl : en);
  const kit = (item, shield, label) => {
    const control = picker(
      item,
      label + ' · ' + t('Broń', 'Weapon'),
      `<div data-field="${item}" aria-live="polite">${weaponArt(gear[item])}<strong>${weapons[gear[item]][lang]}</strong></div>`,
      lang,
      'weapon-wheel',
    );
    return `<section class="${item}" aria-label="${label}">
      <h4>${label}</h4>${control}
      <button class="buckler" type="button" data-field="${shield}" data-value="toggle" aria-pressed="${gear[shield]}" aria-label="${label} · ${t('Tarcza', 'Shield')}">${buckler}${t('Tarcza', 'Shield')}<i aria-hidden="true"></i></button>
    </section>`;
  };
  const rival = t('Typ rywala', 'Rival type');
  const build = picker(
    'build',
    rival,
    `<span>${emblem('group')}<strong data-field="build" aria-live="polite">${builds[gear.build][lang]}</strong></span>`,
    lang,
    'build-wheel',
  );
  const group = duel && !review ? opponentPicker(gear, lang, true) : '';
  return `<div class="armoury-title"><h3>${t('Zbrojownia', 'Armoury')}</h3>
    <button type="button" data-do="cancel" aria-label="${t('Anuluj', 'Cancel')}"><svg viewBox="0 0 20 20" aria-hidden="true"><path stroke="currentColor" stroke-width="2" d="M3 3l14 14m0-14L3 17"/></svg></button></div>
    <div class="loadout">${kit('weapon', 'shield', t('Ty', 'You'))}${kit('enemy', 'guard', t('Rywal', 'Rival'))}</div>
    <div class="builds"><div>${rival}${build}</div>${group}</div>`;
}

// The five tools use the harbour's plaster, tile, foliage and water colours.
const drawings = {
  build: `<path fill="#ffeed2" d="M7 17 18 7l10 10v17H7z"/><path fill="#e69f56" d="m28 17 7-2v16l-7 3z"/>
    <path fill="#ffe2bb" d="M27 12V5h5v9"/><path fill="#fe6840" d="M3 19 17 5l10 2 11 10-10 2L17 9 7 19z"/>
    <path fill="#276e84" d="M12 34V23h6v11m3-12h4v5h-4z"/><path stroke="#fff9dc" d="M17 7 6 18"/>
    <circle cx="31" cy="30" r="8" fill="#6fe0b0"/><path d="M27 30h8m-4-4v8" stroke-width="2.5"/>`,
  cut: `<path fill="#b67256" d="m4 10 7-4h25v23l-6 5H4z"/><path fill="#ffbd89" d="M4 10h26v24H4z"/>
    <path fill="none" stroke="#ae6147" d="M5 16h24M5 22h24M5 28h24M13 11v5m8 0v6M9 22v6m14 0v5"/>
    <path fill="#ecf1f0" d="M10 34V23a8 8 0 0 1 16 0v11"/><path fill="#18475e" d="M13 34V23a5 5 0 0 1 10 0v11"/>
    <path stroke="#72e0e4" d="M14 30h8m-8 3h7"/><circle cx="31" cy="11" r="8" fill="#ff755f"/><path stroke="#fff" stroke-width="2.5" d="M27 11h8"/>`,
  link: `<path stroke="#59d3ef" stroke-width="2.4" d="m5 32 5-1 5 1 6-1 6 1 6-1m-21 5 6-1 6 1"/>
    <path fill="#ffdea1" d="M3 15h34v15h-6a11 10 0 0 0-22 0H3z"/>
    <path fill="#ff9168" d="M2 14h36v4H2zm1-7h4v7H3zm30 0h4v7h-4z"/>
    <path fill="none" stroke="#ffe2a6" d="M9 10h22m-19 0v3m5-3v3m6-3v3m5-3v3"/>
    <path fill="none" d="M6 28a14 11 0 0 1 28 0"/>`,
  garden: `<path fill="#7bad65" d="m3 26 18-7 16 6v6l-16 6-18-5z"/><path fill="#bce67c" d="m3 26 18-7 16 6-16 6z"/>
    <path stroke="#743e25" stroke-width="3" d="M14 27V16m13 10V15"/>
    <path fill="#5dd3a1" d="M14 24C3 23 10 6 14 2c5 4 11 20 0 22z"/>
    <path fill="#a5da4d" d="M27 23c-12 0-3-15 0-16 3 2 12 16 0 16z"/><path stroke="#247574" d="M14 24V11m13 12v-7"/>
    <path stroke="#ff7855" stroke-width="3" d="M18 28h1m4-2h1m-3 3h1"/>`,
  ferry: `<path fill="#ffcc5e" d="M12 16V6h5v10"/><path fill="#ffeacc" d="M8 13h21l4 10H8z"/>
    <path stroke="#255674" stroke-width="3.5" d="M13 18h1m5 0h1m5 0h1"/><path stroke="#ffbe58" stroke-width="3" d="M7 12h23"/>
    <path fill="#fc7455" d="m3 22 35-2-7 10H9z"/><path stroke="#fff2ce" d="m7 24 27-1"/>
    <path stroke="#6bd8fa" fill="none" stroke-width="2.5" d="m3 34 5-2 6 2 6-2 6 2 6-2 5 1"/>`,
};
const paths = {
  undo: 'M9 5 3 11l6 6M4 11h10a6 6 0 0 1 6 6v2',
  redo: 'm15 5 6 6-6 6m5-6H10a6 6 0 0 0-6 6v2',
  map: 'm2.5 5 6-2.5 7 3 6-2.5v16l-6 2.5-7-3-6 2.5zM8.5 3v15m7-12v15',
  slice: 'm2 7 10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  moon: 'M20.9 14.2A9.3 9.3 0 0 1 9.8 3.1a9.3 9.3 0 1 0 11.1 11.1Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4.2 4.2 6 6m12 12 1.8 1.8M4.2 19.8 6 18M18 6l1.8-1.8',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  chevron: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M6 18 18 6',
  play: 'M6 3.5v17L20 12z',
  pause: 'M8 5v14m8-14v14',
  empty: 'M3 12h18M12 3v18',
  step: 'm5 5 11 7-11 7ZM19 5v14',
  seed: 'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
  erase: 'M4 5h16M8 11l4 4 4-4M12 7v8M4 20h16',
  reset: 'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  stop: 'M6 6l12 12M6 18 18 6',
};

export function icon(name) {
  const drawing = drawings[name];
  const size = drawing ? 40 : 24;
  return `<svg aria-hidden="true" viewBox="0 0 ${size} ${size}" fill="none"
    stroke="${drawing ? '#202239' : 'currentColor'}" stroke-linecap="round" stroke-linejoin="round"
    stroke-width="${drawing ? 1.55 : name === 'pause' ? 3.5 : 2}">${drawing || `<path d="${paths[name]}"/>`}</svg>`;
}

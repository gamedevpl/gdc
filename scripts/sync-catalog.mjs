// Refresh checked-in HTML for GitHub Pages and the counts in links to the catalogue.
// Run with node scripts/sync-catalog.mjs [--check]. Serving docs/ needs no build.
import { readFileSync, writeFileSync } from 'node:fs';
import { CODEX_ENTRIES as entries, CODEX_CATEGORIES as categories } from '../docs/src/catalog.js';
import { lessons } from '../docs/src/lessons.js';

const count = entries.length;
const start = entries.find(e => e.id === 'viscous-mud-island');
const escapeHtml = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function refresh(path, transform) {
  const file = new URL('../' + path, import.meta.url);
  const old = readFileSync(file, 'utf8');
  const next = transform(old);
  if (old === next) return;
  if (process.argv.includes('--check')) {
    console.error('Outdated', path);
    process.exitCode = 1;
  } else writeFileSync(file, next);
}
if (!start || new Set(entries.map(e=>e.id)).size !== count) throw Error('Missing start or duplicate id');
const summary = count + ' playable 3D experiments across ' + (categories.length - 1) + ' categories. Try a mechanic, compare its rules and explore the code.';
for (const [i,entry] of entries.entries()) {
  if (entry.number !== count-i || !lessons[entry.id] || !categories.some(c=>c.id === entry.category)) throw Error(entry.id);
  if (!entry.kicker.en.endsWith('#'+String(entry.number).padStart(2,'0'))) throw Error('Check number of '+entry.id);
  refresh('docs/src/entries/'+entry.id+'/README.md', text=>text.replace(/All \d+ GDC mini-games/g,'All '+count+' GDC mini-games'));
}
for (const route of [null, ...entries]) {
  const entry = route || start;
  const title = route ? entry.title.en+' — Game Design Codex' : 'Game Design Codex (GDC) — '+count+' Interactive 3D Game Mechanics';
  const desc = route ? lessons[entry.id].task.en+' '+lessons[entry.id].result.en : summary;
  refresh('docs/'+(route ? entry.id+'/' : '')+'index.html', text=>text
    .replace(/data-entry="[^"]+"/, 'data-entry="'+entry.id+'"')
    .replace(/<title>.*?<\/title>/, '<title>'+escapeHtml(title)+' | gamedev.pl</title>')
    .replace(/(<meta (?:name|property)="(?:og:|twitter:)?(title|description)" content=")[^"]*/g,
      (_,prefix,type)=>prefix+escapeHtml(type==='title'?title:desc))
    .replace(/(<canvas id="c" aria-label=")[^"]*/, (_,prefix)=>prefix+escapeHtml(entry.title.en))
    .replace(/(id="pickerName">)[^<]*/, (_,prefix)=>prefix+escapeHtml(entry.title.en))
    .replace(/(id="pickerCount">)[^<]*/, (_,prefix)=>prefix+'#'+entry.number)
    .replace(/(style\.css)\?v=\d+/g, '$1?v=32')
    .replace(/(src\/app\.js)\?v=\d+/g, '$1?v=33'));
}
function card(entry) {
  const title = escapeHtml(entry.title.en);
  const number = String(entry.number).padStart(2,'0');
  const url = 'https://gamedevpl.github.io/gdc/' + entry.id + '/';
  const clips = [[entry.youtubeUrl, 'Short'], [entry.tiktokUrl, 'TikTok']]
    .filter(([link])=>link)
    .map(([link, name])=>` · <a href="${escapeHtml(link)}">${name} ↗</a>`).join('');
  return `    <td align="center" width="33%" valign="top">
      <a href="${url}"><img src="./docs/${entry.thumb}" width="260" alt="${title}"></a><br>
      <b><a href="${url}">#${number} · ${title}</a></b><br>
      <sub>${escapeHtml(lessons[entry.id].task.en)}</sub><br>
      <sub><a href="./docs/src/entries/${entry.id}/">Code &amp; notes</a>${clips}</sub>
    </td>`;
}
const sections = categories.filter(c=>c.id !== 'all').map(category=>{
  const group = entries.filter(e=>e.category === category.id);
  const rows = [];
  for (let i=0; i<group.length; i+=3) {
    rows.push('  <tr>\n'+group.slice(i,i+3).map(card).join('\n')+'\n  </tr>');
  }
  return `### ${category.en} (${group.length})\n\n<table>\n${rows.join('\n')}\n</table>`;
});
const cards = /<!-- catalog:start -->[\s\S]*?<!-- catalog:end -->/;
refresh('README.md', text=>{
  if (!cards.test(text)) throw Error('Missing README catalog markers');
  return text.replace(cards, ()=>'<!-- catalog:start -->\n\n'+sections.join('\n\n')+'\n\n<!-- catalog:end -->')
  .replace(/\d+ playable 3D/g, count+' playable 3D')
  .replace(/All \d+ playable entries/,'All '+count+' playable entries')
  .replace(/mini--games-\d+-/,'mini--games-'+count+'-')
  .replace(/across all \d+ /,'across all '+count+' ');
});

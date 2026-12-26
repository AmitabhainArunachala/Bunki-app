// Turns a card folder into one page you can open: type set, units worked out, credits written from the library.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { whenMade } from './dates.mjs';
import { HOME } from './store.mjs';
import { setType } from './type.mjs';
import { pageVoice, recordings } from './voice.mjs';

const units = (s) => s.replace(/(-?\d*\.?\d+)u\b/gu, 'calc($1*var(--u))');
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');

/** The credit list, made from the records so it can't drift from what was used. */
export function credits(card, lib) {
  const rows = (card.works ?? []).map((id) => {
    const w = lib.by.works.get(id);
    if (!w) throw new Error(`${card.id}: work "${id}" is in no works list. Add it to library/works.jsonl or card.json adds.works.`);
    const known = w.maker !== 'unknown' && lib.by.people.get(w.maker)?.name;
    const maker = known || w.maker_as_given || lib.by.people.get('unknown')?.name || 'Maker unknown';
    return `<li><b>${maker}</b>, <cite>${w.title}</cite>, ${whenMade(w.date, w.maker !== 'unknown' && lib.by.people.get(w.maker)?.lived)}. ${w.holder}, ${w.number}. ${w.credit}.</li>`;
  });
  const texts = (card.texts ?? []).map((id) => {
    const t = lib.by.texts.get(id);
    if (!t) throw new Error(`${card.id}: text "${id}" is in no texts list.`);
    return `<li><b>${lib.by.people.get(t.author)?.name ?? t.author}</b>, ${t.where}.</li>`;
  });
  const written = lib.hands.filter((h) => (card.hands ?? []).includes(h.id));
  for (const h of written) rows.push(`<li><b>${h.name}</b>, the brushed characters, from <cite>${h.work}</cite>, ${h.date}. ${h.holder}${h.number ? `, ${h.number}` : ''}. ${h.credit}.</li>`);
  if (!rows.length && !texts.length) return '';
  const { voice, lines } = recordings(card.word);
  const heard = Object.keys(lines).length ? `<p>Read aloud by ${voice}, an AI voice by ElevenLabs.</p>` : '';
  const changed = card.changed ? `<p>What was changed: ${card.changed}</p>` : '';
  return `<footer id="credits"><h2>${rows.length ? 'The hands in this page' : 'Whose words these are'}</h2><ul>${rows.join('')}${texts.join('')}</ul>${changed}${heard}</footer>`;
}

export function pageHtml(card, lib, { fonts, still = false } = {}) {
  const dir = card.dir;
  const body = setType(read(join(dir, 'card.html')), card.spacing).replace('<credits></credits>', credits(card, lib));
  const css = units(read(join(HOME, 'lib/base.css')).replaceAll('FONTS', fonts)) + units(read(join(dir, 'card.css')));
  const js = still ? '' : `<script>window.VOICE=${JSON.stringify(pageVoice(card.word, body))};${read(join(HOME, 'lib/say.js'))}</script><script type="module">${read(join(dir, 'card.js'))}</script>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${card.word}</title><style>${css}</style></head><body>${units(body)}${js}</body></html>`;
}

/** Writes build/index.html next to the card's art. The build folder is never committed. */
export function build(card, lib) {
  const out = join(card.dir, 'build');
  mkdirSync(out, { recursive: true });
  const fonts = relative(card.dir, join(HOME, 'fonts')).replaceAll('\\', '/');
  const path = join(out, 'index.html');
  writeFileSync(path, pageHtml(card, lib, { fonts }).replace('<head>', '<head><base href="../">'));
  return path;
}

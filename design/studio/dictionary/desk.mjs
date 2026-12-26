/* global process, console */
/** node desk.mjs [slug …] : the review desk, one page for every entry -> <data>/dictionary/site/review/index.html */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as bundle } from 'esbuild';
import { HERE, OUT, entryFor, reviewsOf, slugs } from './build.mjs';

const PARTS = [
  ['Meanings', /^(sense|core|define|lead|pair|pic)/u],
  ['How it is used', /^(frame|use|matrix|phrase|ask|check)/u],
  ['Forms and pitch', /^(forms|pitch)/u],
  ['Kanji', /^(kanji|spell|also)/u],
  ['Words close to it', /^(near|built)/u],
  ['Sentences', /^ex\./u],
  ['History', /^(history|poem)/u],
  ['Pictures', /^picture/u],
  ['Counts and levels', /./u],
];
/** One entry's texts in the order a teacher reads them. A line and its English stand together, so one decision settles both. */
export function itemsOf(entry) {
  const c = entry.claims;
  const items = [];
  for (const id of Object.keys(c)) {
    if (/\.en(\.source)?$/u.test(id) && c[id.replace(/\.en(\.source)?$/u, '')]) continue;
    const ids = [id, `${id}.en`].filter((k) => c[k]);
    const n = id.match(/^sense\.(\d+)/u)?.[1];
    const title = n ? `Meaning ${n}: ${c[id].field}` : id.startsWith('near.') || id.startsWith('kanji.') || id.startsWith('built.') ? `${id.split('.')[1]}: ${c[id].field}` : `${c[id].field[0].toUpperCase()}${c[id].field.slice(1)}`;
    const beside = n && !/^sense\.\d+$/u.test(id) ? `The dictionary’s own text: ${c[`sense.${n}`].text}` : c[`${id}.en.source`] ? `The English in the corpus: ${c[`${id}.en.source`].text}` : id.startsWith('picture.') ? `The picture: ${entry.pictures[id.slice(8)]?.alt ?? id.slice(8)}` : id.startsWith('check.') ? questionOf(entry, id) : null;
    items.push({ ids, title, beside, part: PARTS.find(([, re]) => re.test(id))[0] });
  }
  const at = (p) => PARTS.findIndex(([q]) => q === p);
  return items.sort((a, b) => at(a.part) - at(b.part));
}
const questionOf = (entry, id) => {
  const q = entry.check.find((k) => k.why?.$ === id);
  return q ? `The question: ${q.t[0]}（${q.o.join(' / ')}）${q.t[1] ?? ''} Right: ${q.o[q.ok]}` : null;
};

export async function desk(which = slugs()) {
  const DESK = { sources: {} };
  for (const slug of which) {
    const entry = entryFor(slug, []);
    DESK[slug] = { word: entry.word, claims: entry.claims, items: itemsOf(entry), reviews: reviewsOf(slug) };
    for (const [k, s] of Object.entries(entry.sources)) DESK.sources[k] = s.name;
  }
  const js = (await bundle({ entryPoints: [join(HERE, 'desk-page.js')], bundle: true, minify: true, format: 'iife', write: false })).outputFiles[0].text;
  const faces = readFileSync(join(HERE, '../lib/base.css'), 'utf8').replaceAll('FONTS', '../fonts').match(/@font-face\s*\{[^}]+\}/gu).join('\n');
  const dir = join(OUT, 'site/review');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Review desk</title><style>${faces}${readFileSync(join(HERE, 'desk.css'), 'utf8')}</style></head><body><header><h1>Review desk</h1><p>Every text an AI wrote for these entries waits here until a person has read it. What you approve or rewrite is what readers see from then on. A rebuild never writes over it. If a draft changes later, it comes back here with the difference marked.</p><div class="name"><label for="by">Your name</label><input id="by" maxlength="60" autocomplete="name"><span id="said" role="status"></span></div><p class="src">Your name is saved with each decision and can be read by anyone who can read the entry.</p></header><div id="words"></div><div id="bar"><i></i></div><p id="far"></p><div id="filters"></div><ul id="list"></ul><footer><span id="mine"></span><button type="button" id="download">Download my decisions</button></footer><script>const DESK=${JSON.stringify(DESK).replace(/</gu, '\\u003c')};${js}</script></body></html>`);
  return which.map((k) => `${DESK[k].word}: ${DESK[k].items.length} rows`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) for (const l of await desk(process.argv.length > 2 ? process.argv.slice(2) : undefined)) console.log(l);

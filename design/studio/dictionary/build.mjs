/* global process, console, URL */
/**
 * node build.mjs [slug …]    BUNKI_DATA=<folder with facts, scans and recordings>  BUNKI_APP_FILES=<a full copy of the app>
 * notes + facts + sentences + reviews -> <data>/dictionary/site/<slug>/index.html. Stops at the first fault in an entry.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as bundle } from 'esbuild';
import { setType } from '../lib/type.mjs';
import { compile, latest } from './compile.mjs';
import { render } from './render.mjs';
import { faults } from './schema.mjs';
import { fontsOf, toShadow } from './shadow.mjs';

export const HERE = fileURLToPath(new URL('.', import.meta.url));
export const DATA = process.env.BUNKI_DATA ?? join(homedir(), '.dharma/bunki/word-pages');
export const OUT = join(DATA, 'dictionary');
const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const APP = process.env.BUNKI_APP_FILES ? join(process.env.BUNKI_APP_FILES, 'prototypes/corridor') : join(REPO, 'prototypes/corridor');
const read = (p) => readFileSync(p, 'utf8');
const json = (p, none) => (existsSync(p) ? JSON.parse(read(p)) : none);
const units = (s) => s.replace(/(-?\d*\.?\d+)u\b/gu, 'calc($1*var(--u))');
const inline = (v) => JSON.stringify(v).replace(/</gu, '\\u003c');
const orderOf = (k) => json(join(HERE, 'words', k, 'word.json')).order ?? 1e9;
/** What made the recordings, as the app's voice lock names it. */
const RECORDED = 'fal elevenlabs/tts/eleven-v4';
export const slugs = () => (existsSync(join(HERE, 'words')) ? readdirSync(join(HERE, 'words')) : []).filter((k) => existsSync(join(HERE, 'words', k, 'notes.json'))).sort((a, b) => orderOf(a) - orderOf(b) || (a < b ? -1 : 1));

/** The museums' own records: who made a work, when, where it is and what may be done with it. */
const HOLD = {
  met: { museum: 'The Metropolitan Museum of Art', url: (n) => `https://www.metmuseum.org/art/collection/search/${n}` },
  cma: { museum: 'The Cleveland Museum of Art', url: (n) => `https://www.clevelandart.org/art/${n}` },
  nmaa: { museum: 'National Museum of Asian Art, Smithsonian', url: (n) => `https://asia.si.edu/object/${n}/` },
  chsdm: { museum: 'Cooper Hewitt, Smithsonian Design Museum', url: (n, key) => `https://collection.cooperhewitt.org/view/objects/asitem/id/${key.split(' ')[1]}` },
};
const plain = (t) => t.split('|').pop().replace(/,? from the series.*$/iu, '').replace(/[“”]/gu, '').replace(/\s*[\u3000-鿿].*$/u, '').replace(/[.,]$/u, '');
export function worksOf(ids) {
  const shelf = new Map(read(join(HERE, '../shelf/works.tsv')).split('\n').map((l) => [l.split('\t')[0], l.split('\t')]));
  const mine = json(join(HERE, 'titles.json'), {});
  const sizes = json(join(OUT, 'works.json'), {});
  return Object.fromEntries(ids.map((id) => {
    const row = shelf.get(id);
    if (!row) throw new Error(`${id} is not on the shelf`);
    const [, title, maker, date, , , , key] = row;
    const [house, ...rest] = id.split('-');
    const n = rest.join('-');
    const h = HOLD[house];
    const who = maker.split(';')[0].replace(/\s*\((?:c\.|ca\.|\d|active|late|d\.|Japanese).*$/u, '').replace(/[()]/gu, '').replace(/\s*[\u3000-鿿].*$/u, '').trim() || 'Maker not recorded';
    if (!sizes[id]) throw new Error(`${id}: no full picture yet. Run art.py`);
    return [id, { title: plain(title), maker: who, date: date.trim(), museum: h.museum, number: house === 'met' && key ? key : n, license: 'CC0, public domain', url: h.url(n, key ?? ''), ...sizes[id], ...mine[id] }];
  }));
}

const flow = (html) =>
  html.replace(/<flow\s([^>]*)>([\s\S]*?)<\/flow>/gu, (_, a, t) => {
    const o = Object.fromEntries([...a.matchAll(/([a-z][a-z-]*)="([^"]*)"/gu)].map(([, k, v]) => [k, v]));
    const inner = t.replace(/\[([^|\]]+)\|([^\]]+)\]/gu, '<ruby>$1<rt>$2</rt></ruby>');
    const kana = t.replace(/\[([^|\]]+)\|([^\]]+)\]/gu, '$2').replace(/<[^>]+>/gu, '');
    return `<div class="flow ${o.cls ?? ''}" role="button" tabindex="0" lang="ja" data-say="${o.say ?? kana}"${o['data-s'] ? ` data-s="${o['data-s']}"` : ''} style="left:${o.x}u;top:${o.y}u;font-size:${o.size}u;--rs:${o.rs ?? 0}u">${inner}</div>`;
  });
/** A word's wide layout belongs to two prints side by side. With one at a time it keeps the phone's own crops. */
const wideOnly = (css) =>
  css.replace(/@media \(min-width: 760px\) \{([\s\S]*?\})\s*\}/gu, (_, inner) => `@media (min-width: 760px) {${inner.replace(/([^{}]+)\{/gu, (m, sel) => `${sel.split(',').map((s) => ` html:not(.one) ${s.trim()}`).join(',')} {`)}}`);

/** The decisions people made about an entry's texts, oldest first. */
export const reviewsOf = (slug) => {
  const p = join(HERE, 'words', slug, 'reviews.jsonl');
  return existsSync(p) ? read(p).split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};
export function entryFor(slug, reviews = reviewsOf(slug)) {
  const at = join(HERE, 'words', slug);
  const notes = json(join(at, 'notes.json'));
  const word = json(join(at, 'word.json')).word;
  const entry = compile({ facts: json(join(DATA, 'facts', `${word}.json`)), notes, steps: json(join(at, 'steps.json')), found: json(join(OUT, 'found', `${slug}.json`)), reviews, sources: json(join(HERE, 'sources.json')) });
  const bad = faults(entry);
  if (bad.length) throw new Error(`${word}:\n  ${bad.join('\n  ')}`);
  const lost = Object.keys(latest(reviews)).filter((id) => !entry.claims[id]);
  if (lost.length) console.warn(`${word}: people decided on texts that are gone: ${lost.join(', ')}`);
  return entry;
}

const engine = async (entry, more) => {
  const r = await bundle({ entryPoints: [join(HERE, entry)], bundle: true, minify: true, write: false, ...more, plugins: [{ name: 'app', setup: (b) => b.onResolve({ filter: /^@app\// }, (a) => ({ path: join(APP, a.path.slice(5)) })) }] });
  return r.outputFiles[0].text;
};

/** Every dictionary entry with this spelling and this reading. One means the two name the entry without its number. */
let rows = null;
const alone = (w, reading) => {
  const at = join(APP, 'data/share_alike/dict-v2');
  rows ??= readdirSync(at).filter((f) => /^[0-9a-f]{2}\.json$/u.test(f)).map((f) => read(join(at, f)));
  const seen = new Set();
  const walk = (o) => {
    if (Array.isArray(o) && /^\d{7}$/u.test(String(o[0])) && Array.isArray(o[1]) && Array.isArray(o[2])) {
      const has = (list, t) => list.some((x) => (Array.isArray(x) ? x[0] : x) === t);
      if (has(o[1], w.word) && has(o[2], reading)) seen.add(String(o[0]));
    } else if (o && typeof o === 'object') Object.values(o).forEach(walk);
  };
  rows.filter((t) => t.includes(`"${w.word}"`)).forEach((t) => walk(JSON.parse(t)));
  if (!seen.has(w.seq)) throw new Error(`${w.word} ${reading}: the app's dictionary has no entry ${w.seq}`);
  return seen.size === 1;
};

/** What every entry shares: the style for a shadow root, the fonts the document declares, and the two scripts. */
export async function parts() {
  const tokens = json(join(HERE, 'tokens.json'));
  const root = `:root { --ink: ${tokens.ink}; --mark: ${tokens.mark}; ${Object.entries(tokens.bands).map(([k, v]) => `--band-${k}: ${v};`).join(' ')} }`;
  const base = units(read(join(HERE, '../lib/base.css')).replaceAll('FONTS', 'fonts'));
  const own = units(read(join(HERE, 'page.css')).replaceAll('../fonts', 'fonts'));
  const [mount, alone] = await Promise.all([engine('mount.mjs', { format: 'esm' }), engine('alone.mjs', { format: 'iife', globalName: 'BunkiEntry' })]);
  return { css: toShadow(base + root + own), fonts: fontsOf(base + own), mount, alone };
}

/**
 * One word, ready to send: what entry.json holds, and the lines somebody has to say.
 *   page, style, steps   the word's own page.html, page.css and word-by-word notes
 *   works                the pictures' records;  sizes  the width and height of each cut picture;  extra  more credits
 */
export function pack(entry, { slug, page, style = '', steps = {}, works = {}, sizes = {}, extra = '', pages = {}, levels = {}, voice = {} }) {
  const { html, data, says, written } = render(entry);
  let body = setType(flow(page));
  body = body.replace(/<img ([^>]*)src="art\/([\w-]+)\.webp"/gu, (m, a, n) => (sizes[n] ? `<img ${a}src="art/${n}.webp" width="${sizes[n][0]}" height="${sizes[n][1]}"` : m));
  for (const m of body.matchAll(/data-say="([^"]+)"(?: data-s="([^"]+)")?/gu)) {
    if (!(m[1] in says)) says[m[1]] = m[2] ?? null;
    if (m[2] && !data.steps[m[2]] && steps[m[2]]) data.steps[m[2]] = steps[m[2]];
  }
  const credits = `<footer id="credits"><h2>Pictures</h2><ul>${Object.values(works).map((w) => `<li><b>${w.maker}</b>, <cite>${w.title}</cite>${w.date ? `, ${w.date}` : ''}. <a href="${w.url}" target="_blank" rel="noopener">${w.museum}</a>, ${w.number}. ${w.license}.</li>`).join('')}${extra}</ul></footer>`;
  const near = new Set(Object.values(data.steps).flat().map((w) => (w.of || '').split('|')[0] || w.w));
  Object.assign(data, { slug, schema: entry.schema, voice: entry.voiceBy });
  const whole = `<div class="wall">${units(body).replace('<credits></credits>', units(credits)).replace('<entry></entry>', `</div>${units(html)}`)}`;
  return {
    word: { html: whole, css: toShadow(units(wideOnly(style))), data, works, pages, levels: Object.fromEntries([...near].filter((w) => levels[w]?.jlpt).map((w) => [w, levels[w].jlpt])), voice },
    says,
    written,
  };
}
/** The page that shows one entry by itself. `shared` is where the shared files lie. */
export const standAlone = (word, css, shared = '../shared/') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${word.data.word}</title><link rel="stylesheet" href="${shared}fonts.css"><style>html,body{margin:0;height:100%;background:#14161b}#here{position:fixed;inset:0;--safe-area-inset-top:env(safe-area-inset-top);--safe-area-inset-bottom:env(safe-area-inset-bottom)}</style></head><body><div id="here"></div><script src="${shared}alone.js"></script><script>const WORD=${inline(word)};window.ENTRY_VIEW=BunkiEntry.start(document.getElementById('here'),WORD,${inline(css)});</script></body></html>`;

export async function build(which = slugs()) {
  const { css, fonts, mount, alone: single } = await parts();
  const shared = join(OUT, 'site', 'shared');
  mkdirSync(shared, { recursive: true });
  cpSync(join(OUT, 'site', 'fonts'), join(shared, 'fonts'), { recursive: true });
  for (const [name, body] of [['entry.css', css], ['fonts.css', fonts], ['mount.mjs', mount], ['alone.js', single]]) writeFileSync(join(shared, name), body);
  const levels = json(join(REPO, 'prototypes/corridor/data/share_alike/dict.json')).words;
  const all = slugs().map((k) => [json(join(HERE, 'words', k, 'word.json')).word, k]);
  mkdirSync(join(OUT, 'entries'), { recursive: true });
  mkdirSync(join(OUT, 'lines'), { recursive: true });
  const done = [];
  for (const slug of which) {
    const at = join(HERE, 'words', slug);
    const entry = entryFor(slug);
    const works = worksOf([...new Set(Object.values(entry.pictures).map((p) => p.work))]);
    const more = join(at, 'credits.html');
    const { word, says, written } = pack(entry, {
      slug,
      page: read(join(at, 'page.html')),
      style: read(join(at, 'page.css')),
      steps: json(join(at, 'steps.json')),
      works,
      sizes: json(join(OUT, 'art', slug, 'sizes.json'), {}),
      extra: existsSync(more) ? read(more) : '',
      pages: Object.fromEntries(all),
      levels,
      voice: json(join(OUT, 'voice', slug, 'map.json'), {}),
    });
    const dir = join(OUT, 'site', slug);
    mkdirSync(join(dir, 'art'), { recursive: true });
    writeFileSync(join(dir, 'entry.json'), JSON.stringify(word));
    if (existsSync(join(OUT, 'voice', slug))) cpSync(join(OUT, 'voice', slug), join(dir, 'voice'), { recursive: true, filter: (f) => !f.endsWith('.json') });
    writeFileSync(join(dir, 'index.html'), standAlone(word, css));
    for (const n of new Set([...word.html.matchAll(/art\/([\w-]+)\.webp/gu)].map((m) => m[1]))) cpSync(join(OUT, 'art', slug, `${n}.webp`), join(dir, 'art', `${n}.webp`));
    writeFileSync(join(OUT, 'entries', `${slug}.json`), `${JSON.stringify(entry, null, 1)}\n`);
    writeFileSync(join(OUT, 'lines', `${slug}.lines.json`), JSON.stringify({ word: entry.word, lines: says, written }, null, 1));
    const claims = Object.values(entry.claims);
    done.push(`${entry.word}: ${claims.length} texts, ${claims.filter((c) => c.source_type === 'ai_draft').length} AI drafts, ${Object.keys(says).length} lines to say, ${Math.round(JSON.stringify(word).length / 1024)} KB`);
  }
  // what the app reads to know which words have an entry; a word without a dictionary number stays out of it
  const listed = slugs().map((slug) => [slug, json(join(HERE, 'words', slug, 'word.json')), json(join(OUT, 'entries', `${slug}.json`))]).filter(([, w, e]) => w.seq && e);
  const entries = listed.map(([slug, w, e]) => ({ seq: w.seq, word: w.word, reading: e.reading, sole: alone(w, e.reading), slug, sound: { model: RECORDED, voice: e.voiceBy.toLowerCase() } }));
  writeFileSync(join(OUT, 'site', 'index.json'), `${JSON.stringify({ v: 1, entries }, null, 1)}\n`);
  return done;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const which = process.argv.slice(2);
  for (const l of await build(which.length ? which : undefined)) console.log(l);
}

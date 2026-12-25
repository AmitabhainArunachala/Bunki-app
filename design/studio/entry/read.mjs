/* global process, console, document, getComputedStyle */
// Reads one word's whole dictionary entry out of the running app, so a new page can't quietly hold less than the old one.
//   node design/studio/entry/read.mjs --app http://127.0.0.1:8741 --out <folder> 上がる 値上げ
// Writes <word>.json (the facts, in the app's order) and <word>.txt (every line the old entry shows, for check.mjs).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { REPO } from '../lib/store.mjs';

/** Runs inside the app, on an open entry with every fold opened. */
function facts(word) {
  const sheet = document.querySelector('h2.headword').parentElement;
  const clean = (node) => {
    if (!node) return '';
    const copy = node.cloneNode(true);
    copy.querySelectorAll('svg, rt, wbr, .row-go').forEach((x) => x.remove());
    return copy.textContent.replace(/\s+/gu, ' ').trim();
  };
  const all = (from, css) => [...from.querySelectorAll(css)];
  const pick = (from, css) => clean(from.querySelector(css));
  // a sentence as [text, reading, isTheWord] in order, with the reading over the kanji only
  const line = (p) => {
    const out = [];
    const walk = (node, hit) => {
      for (const child of node.childNodes) {
        if (child.nodeType === 3) {
          if (child.data.trim()) out.push([child.data.trim(), '', hit]);
        } else if (child.tagName === 'RUBY') {
          const rt = child.querySelector('rt')?.textContent ?? '';
          out.push([[...child.childNodes].filter((n) => n.tagName !== 'RT').map((n) => n.textContent).join(''), rt, hit]);
        } else if (child.tagName !== 'BUTTON' && child.tagName !== 'svg') walk(child, hit || child.classList.contains('example-hit'));
      }
    };
    walk(p, false);
    return out;
  };
  const example = (box) => ({
    line: line(box.querySelector('.example-ja')),
    en: pick(box, '.example-en'),
    from: box.dataset.exampleSource ?? '',
    passage: box.dataset.passage ?? '',
    reading: pick(box, '.example-reading'),
  });
  const D = globalThis.__entry.D;
  const lead = all(sheet, ':scope > .example').map(example);
  const folds = all(sheet, ':scope > details.more-examples').map((fold) => ({
    title: pick(fold, 'summary').replace(/\s*\(\d+\)$/u, ''),
    sensitive: 'sensitiveExamples' in fold.dataset,
    rows: all(fold, '.example').map(example),
  }));
  const kin = (row) => {
    const next = row.nextElementSibling;
    return next?.classList.contains('kanji-kin')
      ? all(next, '.kin-door').map((d) => ({ w: pick(d, '.kin-word'), g: pick(d, '.kin-gloss') }))
      : [];
  };
  const homographs = all(sheet, '.dictionary-homograph:not(.dictionary-full-door)').map((b) => {
    const w = b.querySelector('.row-word')?.cloneNode(true);
    w?.querySelectorAll('.row-reading, .row-also').forEach((x) => x.remove());
    return { w: clean(w), r: pick(b, '.row-reading'), also: pick(b, '.row-also').replace(/^also\s*/u, ''), g: pick(b, '.row-gloss') };
  });
  const guide = sheet.querySelector('.official-iji-dokun-fold');
  const use = sheet.querySelector('.word-use');
  const doors = new Set(all(sheet, '[data-guide-word]').map((x) => x.dataset.guideWord));
  all(sheet, '.dictionary-rel-word').forEach((x) => doors.add(clean(x)));
  const peek = {};
  for (const w of doors) if (D.dict[w]) peek[w] = { r: D.dict[w].r, m: D.dict[w].m.slice(0, 3) };
  return {
    word,
    also: pick(sheet, '.headword-alt').replace(/^／/u, ''),
    reading: pick(sheet, ':scope > .reading'),
    lead: pick(sheet, '.word-lead'),
    facts: all(sheet, '.entry-facts > *:not(.lens-door)').map(clean),
    status: pick(sheet, '.depth-basis'),
    kanji: all(sheet, '[data-kanjirow]').map((row) => {
      const c = row.dataset.kanjirow;
      const k = D.kanji[c] ?? {};
      return {
        c, sound: pick(row, '.row-sound'), sense: pick(row, '.row-sense'), kin: kin(row),
        on: k.on ?? [], kun: k.kun ?? [], m: k.m ?? '', st: k.st ?? null, parts: k.parts ?? [],
      };
    }),
    shares: pick(sheet, '.dictionary-homographs > .dictionary-rel-title'),
    homographs,
    entries: all(sheet, '.dictionary-entry').map((entry) => ({
      spellings: pick(entry, '.dictionary-spellings'),
      readings: pick(entry, '.dictionary-readings'),
      // what is said once for the whole entry, before its first meaning
      about: all(entry, ':scope > .sense-usage, :scope > .sense-pos, :scope > .dictionary-info').map(clean),
      senses: all(entry, '.dictionary-sense').map((s) => ({
        n: pick(s, '.dictionary-sense-number'),
        pos: pick(s, '.sense-pos'),
        usage: pick(s, '.sense-usage'),
        m: all(s, '.dictionary-glosses > li, p.gloss').map(clean),
        notes: all(s, '.dictionary-info').map(clean),
        rel: all(s, '.dictionary-relations').map((r) => ({ title: pick(r, '.dictionary-rel-title'), words: all(r, '.dictionary-rel-word').map(clean) })),
      })),
    })),
    forms: all(sheet, '.conj-row').map((row) => {
      const en = pick(row, '.conj-en');
      return { ja: pick(row, '.conj-label').replace(en, '').trim(), en, form: pick(row, '.conj-form') };
    }),
    use: use && {
      note: pick(use, '.word-use-note'),
      phrases: all(use, '.use-phrase').map((p) => ({ ja: pick(p, '.use-ja'), r: pick(p, '.use-kana'), en: pick(p, '.use-en') })),
    },
    examples: { lead, folds },
    mixups: all(sheet, '.mix-row').map((r) => ({ w: pick(r, '.mix-form'), r: pick(r, '.mix-read'), how: pick(r, '.mix-how') })),
    built: all(sheet, '.built-row').map((r) => ({ w: pick(r, '.built-word'), r: pick(r, '.built-read'), g: pick(r, '.built-gloss') })),
    spelling: guide && {
      title: pick(guide, '.official-iji-title'), sub: pick(guide, '.official-iji-sub'), meta: pick(guide, '.official-iji-meta'),
      cards: all(guide, '.official-iji-card').map((c) => ({
        now: c.classList.contains('official-iji-card-current'),
        w: all(c, '.official-iji-surface').map(clean).join('・'), okurigana: pick(c, '.official-iji-okurigana'),
        ex: pick(c, '.official-iji-examples'), note: all(c, '.official-iji-note').map(clean).join(' '),
      })),
      foot: all(guide, '.official-iji-body > *').filter((x) => !x.matches('.official-iji-card, .official-iji-meta') && !x.querySelector('.official-iji-card')).map(clean).filter(Boolean),
      others: all(guide, '.official-iji-body *').filter((x) => !x.children.length && /^Other ways/u.test(clean(x))).map(clean)[0] ?? '',
    },
    sources: all(sheet, '#entry-sources > *:not(summary)').map((p) => {
      const links = all(p, 'a').map((a) => [clean(a), a.href]);
      return { text: clean(p), links };
    }),
    peek,
  };
}

/** The app's own word-by-word view of each sentence: every word with its reading and meaning. */
function steps() {
  const clean = (n) => n?.textContent.replace(/\s+/gu, ' ').trim() ?? '';
  return [...document.querySelectorAll('.sent-words .sent-word')].map((row) => {
    const en = row.querySelector('.sent-word-en')?.cloneNode(true);
    const lemma = clean(en?.querySelector('.sent-word-lemma'));
    en?.querySelector('.sent-word-lemma')?.remove();
    return { w: clean(row.querySelector('.sent-word-ja')), r: clean(row.querySelector('.sent-word-read')), m: clean(en), of: lemma };
  });
}

/** The Japanese definition the study decks hold for this word read this way, or nothing. */
function definition(word, reading) {
  for (const deck of ['n2', 'n1', 'senmon']) {
    for (const base of [REPO, process.env.BUNKI_APP_FILES].filter(Boolean)) {
      const file = join(base, 'decks', deck, 'deck.json');
      const other = join(base, 'prototypes/corridor/decks', deck, 'deck.json');
      const path = [file, other].find((p) => existsSync(p));
      if (!path) continue;
      const hit = JSON.parse(readFileSync(path, 'utf8')).words.find((w) => w.term === word && w.reading === reading && w.defJa);
      if (hit) return { ja: hit.defJa, deck };
    }
  }
  return null;
}

const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : null);
const app = flag('--app') ?? 'http://127.0.0.1:8741';
const out = flag('--out');
if (!out || !args.length) throw new Error('Say where to write: --out <folder>, then the words.');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
/** The app with its own way of opening an entry handed out. The files on disk are not touched. */
async function openApp() {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  // only the words are wanted here, so no pictures and no sound
  await page.route(/\.(webp|png|jpe?g|avif|mp3|m4a|opus|glb|ktx2)(\?|$)/u, (route) => route.abort());
  await page.route('**/corridor.js*', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${await response.text()}\nglobalThis.__entry = { go, D };` });
  });
  await page.goto(`${app}/?entry=shelf&ui=bi`, { waitUntil: 'load' });
  await page.waitForFunction(() => globalThis.__entry?.D?.dict, null, { timeout: 40000 });
  await page.waitForTimeout(900);
  return page;
}
/** Opens the entry and waits until it has stopped growing: sentences and notes arrive late. */
async function openEntry(page, word) {
  await page.evaluate((id) => globalThis.__entry.go({ t: 'word', id }), word);
  await page.waitForFunction((w) => document.querySelector('h2.headword')?.textContent.startsWith(w) && !document.querySelector('.dictionary-opening'), word, { timeout: 30000 });
  for (let last = -1, same = 0, i = 0; i < 40 && same < 5; i += 1) {
    const size = await page.evaluate(() => {
      const sheet = document.querySelector('h2.headword').parentElement;
      sheet.querySelectorAll('details').forEach((d) => { d.open = true; });
      return sheet.innerHTML.length;
    });
    same = size === last ? same + 1 : 0;
    last = size;
    await page.waitForTimeout(300);
  }
}

// four tabs, kept open for every word: opening the app is the slow part
const tabs = await Promise.all(Array.from({ length: 4 }, openApp));
for (const word of args) {
  const [page] = tabs;
  await openEntry(page, word);
  const data = await page.evaluate(facts, word);
  const text = await page.evaluate(() => {
    const sheet = document.querySelector('h2.headword').parentElement.cloneNode(true);
    sheet.querySelectorAll('svg, rt, .sheet-bar, nav, style').forEach((x) => x.remove());
    document.body.append(sheet);
    // one line for each thing the entry says; a sentence cut into words is still one line
    const whole = 'p, li, .conj-label, .conj-form, .dictionary-rel-word, .row-reading, .row-also, .row-gloss, .kin-word, .kin-gloss, .row-glyph, .row-sound, .row-sense, .built-word, .built-read, .built-gloss, .mix-form, .mix-read, .mix-how, .use-kana, .dictionary-spellings, .dictionary-readings, .official-iji-surface, .official-iji-okurigana, .official-iji-title, .official-iji-sub, .dictionary-sense-number, summary, button, h2';
    const rows = [];
    const visit = (node) => {
      if (node.nodeType === 3) { if (node.data.trim()) rows.push(node.data.trim()); return; }
      if (node.nodeType !== 1 || getComputedStyle(node).display === 'none') return;
      if (node.matches(whole) && !node.querySelector(whole)) { const t = node.textContent.replace(/\s+/gu, ' ').trim(); if (t) rows.push(t); return; }
      node.childNodes.forEach(visit);
    };
    visit(sheet);
    sheet.remove();
    return rows.join('\n');
  });
  // word by word, a few sentences at a time so the whole read stays short
  const list = [...data.examples.lead, ...data.examples.folds.flatMap((f) => f.rows)];
  const doors = [
    ...list.map((ex, i) => [ex, '.example .example-open', i]),
    ...(data.use?.phrases ?? []).map((phrase, i) => [phrase, '.word-use .guide-phrase-open', i]),
  ];
  const queue = [...doors];
  await Promise.all(tabs.map(async (tab) => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [row, css, at] = job;
      for (let tries = 0; !row.steps?.length && tries < 2; tries += 1) {
        await openEntry(tab, word);
        await tab.evaluate(([door, i]) => document.querySelectorAll(door)[i].click(), [css, at]);
        await tab.waitForSelector('.sent-words .sent-word', { timeout: 9000 }).catch(() => {});
        await tab.waitForTimeout(350);
        row.steps = await tab.evaluate(steps);
      }
      if (!row.steps.length) console.log(`${word}: nothing word by word for ${row.ja ?? row.en}`);
    }
  }));
  data.define = definition(word, data.reading);
  writeFileSync(join(out, `${word}.json`), `${JSON.stringify(data, null, 1)}\n`);
  writeFileSync(join(out, `${word}.txt`), `${text}\n`);
  console.log(`${word}: ${data.entries.flatMap((e) => e.senses).length} meanings, ${data.forms.length} forms, ${list.length} sentences, ${text.split('\n').length} lines`);
}
await browser.close();

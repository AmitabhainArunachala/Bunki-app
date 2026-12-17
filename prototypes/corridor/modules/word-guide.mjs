/* The part of a word's page that says how the word is used: a short note, the phrases it is usually met in, the words it
 * is confused with and how they differ, and the longer words built on it. The notes, phrases and differences were written
 * for Bunki by a language model and say so in the page's Sources; each belongs to one spelling AND one reading, so
 * 市場 いちば never shows 市場 しじょう's.
 *
 * Strict zero-import leaf: receives corridor helpers and dictionary.mjs's exampleFnv through configureWordGuideHost()
 * so word-guide.mjs introduces zero module-graph cycles. */

const GUIDE_DIR = 'data/proprietary_safe/word-guide';
const hira = (text) => String(text || '').replace(/[ァ-ヶ]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60)).replace(/[～〜\s]/gu, '');
const shards = new Map();
let wordGuideHost = null;

/** Only name a register when every sense shares it. 御 can elevate or humble. */
export function sharedWordRegister(usages) {
  if (!usages?.length) return null;
  const shared = (tag) => usages.every((tags) => Array.isArray(tags) && tags.includes(tag));
  const any = (tag) => usages.some((tags) => Array.isArray(tags) && tags.includes(tag));
  if (shared('hum') && !any('hon')) return ['謙譲語', 'humble'];
  if (shared('hon') && !any('hum')) return ['尊敬語', 'honorific'];
  return shared('pol') ? ['丁寧語', 'polite'] : null;
}

/** Bind corridor's runtime helpers and existing exampleFnv hash before rendering word-guide sections. */
export function configureWordGuideHost(host) {
  if (!host || typeof host !== 'object') {
    throw new TypeError('configureWordGuideHost requires a host object');
  }
  for (const name of ['el', 'fetchData', 'go', 'tx', 'withEn', 'exampleFnv']) {
    if (typeof host[name] !== 'function') {
      throw new TypeError(`word-guide host missing function ${name}`);
    }
  }
  if (typeof host.getD !== 'function' && (!host.D || typeof host.D !== 'object')) {
    throw new TypeError('word-guide host requires D or getD');
  }
  wordGuideHost = host;
  shards.clear();
}

function requireWordGuideHost() {
  if (!wordGuideHost) {
    throw new Error('word-guide host not configured');
  }
  return wordGuideHost;
}

function wordGuideData() {
  const host = requireWordGuideHost();
  return typeof host.getD === 'function' ? host.getD() : host.D;
}

/** The guide's rows for a spelling, or undefined while its file is still on the way (it is asked for once). */
export function wordGuideRows(word) {
  const { exampleFnv } = requireWordGuideHost();
  const held = shards.get(exampleFnv(word));
  if (!held?.rows) return undefined;
  return Object.hasOwn(held.rows, word) && Array.isArray(held.rows[word]) ? held.rows[word] : [];
}

export function loadWordGuide(word) {
  const { exampleFnv, fetchData } = requireWordGuideHost();
  const key = exampleFnv(word);
  const held = shards.get(key);
  if (held) return held.task;
  const entry = { rows: null, task: null };
  entry.task = fetchData(`${GUIDE_DIR}/w-${String(key).padStart(2, '0')}.json`)
    .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
    .then((json) => { entry.rows = json.words || {}; }, () => { if (shards.get(key) === entry) shards.delete(key); throw new Error('word guide'); });
  shards.set(key, entry);
  return entry.task;
}

/** The one row that belongs to the reading this page shows; with no reading on the page, nothing is guessed. */
export function wordGuide(word, reading) {
  const asked = hira(reading);
  return asked ? (wordGuideRows(word) || []).find((row) => hira(row[0]) === asked) || null : null;
}

/** The longer dictionary words written with this one, the everyday ones first: 電話 → 電話番号, 電話帳. */
export function wordsBuiltOn(word, reading, limit = 8) {
  const data = wordGuideData();
  if (!data?.dict || String(word).length < 2) return [];
  const sound = hira(reading);
  const rank = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
  const rows = [];
  for (const [form, rec] of Object.entries(data.dict)) {
    if (form === word || !form.includes(word) || /[;；、()（）～〜\s]/u.test(form) || (sound && !hira(rec?.r).includes(sound))) continue;
    const gloss = String(rec?.m?.[0] || '');
    if (gloss) rows.push({ word: form, reading: rec.r, gloss, score: (rank[rec.jlpt] ?? 5) * 10 + form.length });
  }
  return rows.sort((a, b) => a.score - b.score || (a.word < b.word ? -1 : 1)).slice(0, limit);
}

/** Everyday words that use a kanji with the sound it has here: 会 as カイ → 会社, 会議. */
export function wordsWithKanjiAs(char, sound, word, limit = 3) {
  const data = wordGuideData();
  const want = hira(String(sound || '').replace(/（.*$/u, ''));
  if (!want) return [];
  const rank = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
  const rows = [];
  for (const form of data?.kanjiWords?.[char] || []) {
    const rec = data?.dict?.[form];
    if (form === word || !(rec?.jlpt in rank) || Array.from(form).length > 4) continue;
    const at = Array.from(form).indexOf(char);
    const read = hira(rec.r);
    // at the word's edge the sound must stand at that edge; inside, anywhere past the first kana
    const fits = at === 0 ? read.startsWith(want) : at === Array.from(form).length - 1 ? read.endsWith(want) : read.indexOf(want) > 0;
    if (fits) rows.push({ word: form, reading: rec.r, gloss: String(rec.m?.[0] || ''), score: rank[rec.jlpt] * 10 + form.length });
  }
  return rows.sort((a, b) => a.score - b.score).slice(0, limit);
}

const label = (ja, en, sec) => {
  const { el, withEn } = requireWordGuideHost();
  const line = withEn(el('p', 'eyebrow', ja), en, 'en-inline');
  line.dataset.sec = sec;
  return line;
};

export function wordDoor(cls, item, node, ...parts) {
  const { el, go } = requireWordGuideHost();
  const door = el('button', cls);
  door.type = 'button';
  door.dataset.guideWord = item.word;
  door.dataset.japaneseLookup = 'off';
  door.append(...parts);
  door.addEventListener('click', () => go({ t: 'word', id: item.word, ...(item.reading ? { reading: item.reading } : {}), from: node?.from || null }, { invoker: door }));
  return door;
}

/** How it is used: the note, then the phrases with their English. */
export function renderWordUse(sheet, guide) {
  const { el } = requireWordGuideHost();
  const [, use, phrases] = guide;
  const box = el('section', 'word-use');
  if (use) {
    const note = el('p', 'word-use-note', use);
    note.lang = 'en';
    box.append(note);
  }
  for (const [ja, kana, en] of phrases || []) {
    const row = el('div', 'use-phrase');
    const line = el('p', 'use-ja', ja);
    line.lang = 'ja';
    line.dataset.kana = kana;
    row.append(line);
    // the reading is visible under the phrase when it says something the written
    // form does not; the line keeps data-kana so its sound still opens from the same place
    const spoken = String(kana || '').trim();
    if (spoken && hira(spoken) !== hira(String(ja || '').trim())) {
      const reading = el('span', 'use-kana', spoken);
      reading.lang = 'ja';
      row.append(reading);
    }
    row.append(el('p', 'use-en', en));
    box.append(row);
  }
  if (!box.childElementCount) return false;
  sheet.append(label('使い方', 'how it is used', 'use'), box);
  return true;
}

/** Words a learner takes for this one, each with what sets it apart; a tap opens the word. */
export function renderWordMixups(sheet, guide, node) {
  const { el } = requireWordGuideHost();
  const rows = (guide[3] || []).map(([word, reading, how]) => wordDoor('mix-row', { word, reading }, node,
    (() => { const side = el('span', 'mix-word'); side.append(el('span', 'mix-form', word), el('span', 'mix-read', reading)); side.lang = 'ja'; return side; })(),
    (() => { const text = el('span', 'mix-how', how); text.lang = 'en'; return text; })(),
    el('span', 'row-go', '›')));
  if (!rows.length) return false;
  const box = el('section', 'word-mixups');
  box.append(...rows);
  sheet.append(label('まちがえやすい言葉', 'easily confused with', 'mixups'), box);
  return true;
}

export function renderWordsBuiltOn(sheet, word, reading, node) {
  const { el } = requireWordGuideHost();
  const rows = wordsBuiltOn(word, reading);
  if (!rows.length) return false;
  const box = el('section', 'word-built');
  for (const row of rows) {
    const form = el('span', 'built-word', row.word);
    form.lang = 'ja';
    const read = el('span', 'built-read', row.reading);
    read.lang = 'ja';
    box.append(wordDoor('built-row', row, node, form, read, el('span', 'built-gloss', row.gloss)));
  }
  sheet.append(label(`「${word}」を使う言葉`, `longer words with ${word}`, 'built'), box);
  return true;
}

export function wordGuideCredit() {
  const { el, tx } = requireWordGuideHost();
  const line = el('p', 'dictionary-credit', tx('使い方・言いまわし・言葉のちがいの説明は、AIがBunkiのために書いたものです。専門家の確認は受けていません。',
    'How it is used, the phrases and the notes on similar words were written for Bunki by AI. No teacher has checked them.'));
  line.dataset.guideCredit = '';
  return line;
}

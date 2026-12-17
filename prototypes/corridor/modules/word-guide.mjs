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

// A particular sense of the same verb, supported by its argument and particle.
// Rows name the existing JMdict sense, never a new card or a different reading.
// The data test verifies each sense, written form and gloss against the shipped shards.
const VERB_USES = new Map([
  ['押す', [
    ['を', '印鑑 判 はんこ', '1180470', 2, "to stamp (e.g. one's name)"],
    ['を', 'ボタン キー シャッター スイッチ ブザー ペダル', '1180470', 1, 'to press (down)'],
  ]],
  ['渡す', [
    ['を', '金 お金 全額 円 財布 写真 本 時給 手紙 書類 バトン 祝儀 切符 鍵 名刺 プレゼント 封筒', '1444610', 2, 'to hand over'],
  ]],
  ['起きる', [
    ['が', '事件 事故 地震 爆発 火災 停電 混乱 内戦 変化 問題 異変 氾濫 現象 発作 崩落', '1223640', 2, 'to occur (usu. of unfavourable incidents)'],
  ]],
  ['できる', [
    ['で', 'アルミニウム ガラス 丸太 毛糸 ウール 板 泥 石 純金 紙 絹 綿 針金 銅 黄金 木 繊維 細胞', '1340450', 3, 'to be made'],
  ]],
  ['まく', [
    ['を', '追っ手', '1303400', 2, 'to shake off (a pursuer, companion, etc.)'],
  ]],
  ['下げる', [
    ['を', '頭 値段 価格 音量 ボリューム 温度 関税', '1184170', 1, 'to lower'],
  ]],
  ['つける', [
    ['を', '日記', '1495770', 3, 'to keep a diary'],
    ['を', 'カチューシャ ネクタイ イヤリング 指輪 口紅 マスク', '1495770', 2, 'to wear'],
    ['を', '電気 明かり ライト 照明 電灯', '1495770', 12, 'to turn on (a light)'],
  ]],
  ['引く', [
    ['を', '風邪', '1169250', 5, 'to catch (a cold)'],
    ['を', '線 直線', '1169250', 4, 'to draw (a line, plan, etc.)'],
  ]],
  ['出る', [
    ['に', '大会 試合', '1338240', 6, 'to participate', 1],
    ['に', '会議 授業 パーティー 式典', '1338240', 6, 'to attend'],
    ['が', '症状 エラー 効果 結果 反応', '1338240', 4, 'to appear'],
  ]],
  ['合わせる', [
    ['を', '力', '1284480', 1, 'to join together'],
  ]],
  ['聞く', [
    ['を', '音楽 ラジオ 校歌', '1591110', 1, 'to listen (e.g. to music)'],
  ]],
]);

export function sentenceWordSense(tokens, at, door, dict) {
  const verb = tokens?.[at];
  const uses = verb && VERB_USES.get(verb.b);
  if (!uses || !verb.c || verb.p !== '動詞' || verb.seq || verb.sense || verb.senseName ||
      !verb.r || door?.b !== verb.b || door?.r !== dict?.[verb.b]?.r || !door.r || door.unfit || door.te || door.several) return null;
  const stem = hira(door.r).slice(0, -1);
  if (!verb.s || !stem || !(verb.s === verb.b ? hira(verb.r) === hira(door.r) : hira(verb.r).startsWith(stem))) return null;
  const arg = tokens[at - 2], particle = tokens[at - 1];
  // 頭を下げる uses あたま. The quick entry とう counts animals.
  const nounReading = arg?.b === '頭' ? 'あたま' : dict[arg?.b]?.r;
  if (particle?.p !== '助詞' || particle.c || particle.s !== particle.b ||
      arg?.p !== '名詞' || !arg.c || arg.b !== arg.s || arg.seq || arg.sense || arg.senseName ||
      !arg.r || hira(nounReading) !== hira(arg.r)) return null;
  // A bare 判 is not the 判 inside 太鼓判. Leave nested nouns to their own compound.
  const prior = tokens[at - 3];
  if (['名詞', '代名詞', '接尾辞'].includes(prior?.p) && !['毎日', '昨日', '今日', '明日'].includes(prior.s)) return null;
  if (verb.b === 'できる' && (verb.s !== 'でき' || tokens[at + 1]?.s !== 'て')) return null;
  for (const [marker, nouns, seq, k, gloss, lead = 0] of uses) {
    if (marker === particle.s && nouns.split(' ').includes(arg.b) && (!door.seq || String(door.seq) === seq)) {
      return { seq, k, lead, glosses: [gloss], why: ['phrase'], entry: false, left: 1, entries: 1, candidates: [[seq, k]] };
    }
  }
  return null;
}

// The same small reference travels from a tapped word or a sentence row through
// its slip to the word page. Never copy sentence text or glosses into the node.
export function wordSenseRef(sense) {
  const ref = { seq: String(sense.seq), k: Number(sense.k) };
  if (Number.isSafeInteger(sense.lead) && sense.lead > 0) ref.lead = sense.lead;
  return ref;
}

// Only an attested sense of the very spelling and reading the learner opened can
// lead the word page. A plain lookup, a cold detail or a stale hint changes nothing.
export function wordSenseLead(node, label, reading, details) {
  const pick = node?.sense;
  if (!pick?.seq || !Number.isSafeInteger(pick.k) || pick.k < 0 || label !== node.id || !reading ||
      (node.seq && String(node.seq) !== String(pick.seq))) return '';
  const detail = details?.find((row) => String(row[0]) === String(pick.seq));
  if (!detail) return '';
  const [, spellings, readings, senses] = detail;
  const use = senses?.[pick.k];
  const permits = (scope, item) => Array.isArray(scope) && (scope[0] === '*' || scope.includes(item));
  if (!use || !readings?.some(([r, , , forms]) => r === reading &&
      (label === r || (spellings?.some(([w]) => w === label) && permits(forms, label)))) ||
      !permits(use[1], label) || !permits(use[2], reading)) return '';
  const values = use[10]?.map((gloss) => gloss?.[0]).filter((gloss) => typeof gloss === 'string' && gloss.trim()) || [];
  return (Number.isSafeInteger(pick.lead) && values[pick.lead]) || values[0] || '';
}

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

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import * as quick from '../prototypes/corridor/modules/word-guide.mjs';
import { sharedWordRegister, wordSenseLead } from '../prototypes/corridor/modules/word-guide.mjs';
import { kanjiSensesInWord } from '../prototypes/corridor/modules/kanji-in-word.mjs';
import { resolveKanjiContext } from '../prototypes/corridor/modules/kanji-context.mjs';

const base = new URL('../prototypes/corridor/data/share_alike/', import.meta.url);
const load = (name) => JSON.parse(readFileSync(new URL(name + '.json', base), 'utf8'));
const { kanji } = load('kanji');
const { words: dict } = load('dict');
const meanings = new Map(load('reference-extra').kanjiFacts);
// The joined page draws its kanji rows from the second encounter's verified context (wordKanjiContext,
// appendWordKanjiRows); the room's sound and sense in this word ride on those rows.
const render = corridorDeclarations('corridor.js', [
  'wordKanjiContext',
  'appendWordKanjiRows',
  'wordPracticeDoors',
  'renderWordNode',
]);
const read = corridorDeclarations('modules/dictionary.mjs', ['kanjiReadingsInWord']);
const stop = new Error('stop after word header and kanji');
function el(tag, className, value) {
  return {
    tag,
    className,
    dataset: {},
    textContent: value || '',
    children: [],
    get childElementCount() {
      return this.children.length;
    },
    append(...items) {
      this.children.push(...items.filter(Boolean));
    },
  };
}
function show(
  word,
  {
    lang = 'en',
    unresolved = false,
    rec = dict[word],
    seq,
    sense,
    details = [],
    index = details,
    legacy,
    wordsWithKanjiAs = () => [],
  } = {},
) {
  const node = { id: word, t: 'word', seq, sense, reading: unresolved ? 'くう' : rec.r };
  const sheet = el('article');
  const fn = vm.runInNewContext(read + '\n' + render + ';renderWordNode', {
    D: { dict, kanji, words: legacy ? { [word]: legacy } : {}, kanjiWords: {} },
    S: { lang },
    el,
    document: { createTextNode: (textContent) => ({ textContent }) },
    window: {},
    lookup: () => rec,
    readingAsksIndex: () => unresolved,
    dictionaryDetailsFor: () => details,
    dictionaryRowsForForm: () => index,
    dictionaryReadingSupportsForm: () => true,
    WORD_FACT_POS: {},
    sharedWordRegister,
    wordSenseLead,
    learnerGlosses: quick.learnerGlosses,
    wordCaption: quick.wordCaption,
    captionKanji: quick.captionKanji,
    tx: (ja, en) => (lang === 'ja' ? ja : en),
    withEn: (x) => x,
    renderDepthBasis: () => {},
    renderKanjiCourseDoor: () => {},
    referenceCollectionChip: () => el('button'),
    lensDoor: () => null,
    wordsWithKanjiAs,
    dictionaryLoneDoor: () => {
      throw stop;
    },
    renderDictionaryHomographs: () => {
      throw stop;
    },
    kanjiSensesInWord,
    resolveKanjiContext,
    kataToHira: (r) => r,
    bi: () => lang !== 'ja',
    SENSE_BY_ANCHOR: new WeakMap(),
    heroSource: new WeakMap(),
    go: () => {},
    kanjiReferenceView: (c) => ({ meanings: meanings.get(c) }),
    kanjiDisplayRecord: (c) => kanji[c],
    entryRow: (cls, handler, ...kids) => {
      const item = el('button', cls);
      item.append(...kids);
      return item;
    },
  });
  try {
    fn(sheet, node);
  } catch (e) {
    if (e !== stop) throw e;
  }
  const all = (n) => [n, ...(n.children ?? []).flatMap(all)];
  return {
    top: sheet.children,
    find: (cls) =>
      all(sheet)
        .filter((x) => x.className === cls)
        .map((x) => x.textContent),
  };
}

test('word pages, results and navigation show actual spellings while exact keys remain available', () => {
  const title = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['nodeTitle']) + ';nodeTitle',
    { D: { dict }, wordCaption: quick.wordCaption },
  );
  const voice = vm.runInNewContext(
    corridorDeclarations('modules/voice-layer.mjs', ['entryVoiceText']) + ';entryVoiceText',
    { shownText: (x) => x?.text || '' },
  );
  const examples = [
    ['はい (かん)', 'はい', 'はい', 'はい'],
    ['(かさを～) さす', '傘をさす', 'かさをさす', 'かさをさす'],
    ['～(に) ついて', '～について', '～について', ''],
    ['～沿い', '～沿い', '～ぞい', ''],
    ['～ぽい', '～っぽい', '～っぽい', ''],
    ['～口', '～口', '～くち・～ぐち', ''],
    ['～切れ', '～切れ', '～きれ・～ぎれ', ''],
    ['伯父; 叔父さん', '伯父さん・叔父さん', 'おじさん', 'おじさん'],
    ['堅; 硬; 固い', '堅い・硬い・固い', 'かたい', 'かたい'],
    ['回る、回す', '回る・回す', 'まわる・まわす', ''],
    ['高校; 高等学校', '高校・高等学校', 'こうこう・こうとうがっこう', ''],
    ['スーパー (マーケット)', 'スーパー・スーパーマーケット', 'スーパー・スーパーマーケット', ''],
    ['キロ; キロメートル', 'キロメートル・キロ', 'キロメートル・キロ', ''],
    ['キロ; キログラム', 'キログラム・キロ', 'キログラム・キロ', ''],
  ];
  const before = JSON.stringify(dict);
  for (const [id, head, r, speech] of examples) {
    const word = dict[id];
    const node = Object.freeze({ t: 'word', id, reading: word.r });
    const hit = Object.freeze({ t: 'word', core: true, w: id, id, r: word.r, g: word.m[0] });
    assert.deepEqual(quick.resultCaption(hit, dict), { word: head, reading: r, speech }, id);
    assert.equal(title(node), id);
    assert.equal(title(node, 'caption'), head);
    assert.equal(title(node, 'reading'), r);
    for (const lang of ['ja', 'en']) {
      const { top, find } = show(id, { lang, rec: { head: id, ...word } });
      const heading = top[0];
      assert.equal(
        heading.children
          .map((x) => x.textContent)
          .join('')
          .replaceAll('／', '・'),
        head,
      );
      assert.deepEqual(find('reading'), [r]);
      assert.equal(voice(heading, 'word'), speech, id);
    }
    for (const source of [
      { seq: '123' },
      { readerChoice: true },
      { keptAnswer: true },
      { sense: {} },
      { id: 'other' },
      { matchedGloss: 'a match' },
      { reading: 'べつ' },
    ]) {
      assert.equal(quick.wordCaption(id, word, dict, source), null);
    }
    for (const variant of [
      { seq: '99' },
      { core: false },
      { w: 'other' },
      { g: 'changed' },
      { r: 'べつ' },
      { t: 'particle' },
    ])
      assert.equal(quick.resultCaption({ ...hit, ...variant }, dict), null);
    assert.equal(quick.wordCaption(id, { head: id, ...word, m: [...word.m] }, dict), null);
    const other = { ...word, r: 'ちがう' };
    assert.equal(quick.wordCaption(id, other, { [id]: other }), null);
  }
  const plain = {
    text: '拝見',
    dataset: {},
    parentElement: { querySelector: () => ({ text: 'はいけん' }) },
  };
  assert.equal(voice(plain, 'word'), 'はいけん');
  assert.equal(voice({ ...plain, text: '～てください' }, 'grammar'), 'てください');
  assert.equal(JSON.stringify(dict), before);
});
test('only the reviewed keys change. Alternative spellings are never read as one compound', () => {
  const all = Object.entries(dict).filter(([id, word]) => quick.wordCaption(id, word, dict));
  assert.equal(all.length, 54);
  for (const [id, word] of all) {
    const caption = quick.wordCaption(id, word, dict);
    assert.doesNotMatch(caption.word + caption.reading, /[;；()（） 、]/u);
    assert.match(caption.speech, /^[ぁ-ゖァ-ヶー]*$/u);
    if (/[・～]/u.test(caption.reading)) assert.equal(caption.speech, '');
  }
  for (const id of ['～観', '～毎', '川', '代', 'もち', 'おじさん', '市場', '拝見', '試合'])
    assert.equal(quick.wordCaption(id, dict[id], dict), null);
  const calls = [];
  const readParts = (id) =>
    quick.captionKanji(
      quick.wordCaption(id, dict[id], dict),
      (c) => kanji[c],
      (chars, r, w) => {
        calls.push([w, r]);
        return chars.map((c) => (c === '回' ? r : 'こ'));
      },
    );
  assert.deepEqual(readParts('高校; 高等学校').chars, ['高', '校', '等', '学']);
  assert.deepEqual(readParts('回る、回す'), { chars: ['回'], sounds: [''] });
  assert.deepEqual(calls, [
    ['高校', 'こうこう'],
    ['高等学校', 'こうとうがっこう'],
    ['回る', 'まわる'],
    ['回す', 'まわす'],
  ]);
  assert.deepEqual(readParts('〜(日本) 式').chars, ['式']);
  assert.deepEqual(readParts('～口'), { chars: ['口'], sounds: [''] });
});

test('a learner can type any full printed label or a single spelling without changing the graded key', () => {
  const D = { dict, words: {}, kanji: {}, dictionarySearchCache: new Map() };
  const functions = corridorDeclarations('corridor.js', [
    'searchIndex',
    'JLPT_RANK',
    'jlptRank',
    'GLOSS_MESSY',
    'GLOSS_LEAD',
    'KATA_TO_HIRA_OFFSET',
    'kataToHira',
    'buildSearchIndex',
    'searchResults',
  ]);
  const search = vm.runInNewContext(functions + ';searchResults', {
    D,
    PARTICLES: [],
    GRAMMARS: () => [],
    wordCaption: quick.wordCaption,
    normalizeGloss: (text) => text,
    dictionarySearchContext: (q) => ({
      q,
      hasKana: /[ぁ-ゖァ-ヶ]/u.test(q),
      hasKanji: /[一-鿌]/u.test(q),
      qh: q.replace(/[ァ-ヶ]/gu, (c) => String.fromCharCode(c.charCodeAt(0) - 96)),
    }),
    requestDictionarySearch() {},
    searchRowShownByCore: () => false,
  });
  let count = 0;
  for (const [id, word] of Object.entries(dict)) {
    const caption = quick.wordCaption(id, word, dict);
    if (!caption) continue;
    count++;
    for (const query of new Set([
      caption.word,
      caption.reading,
      ...caption.word.split('・'),
      ...caption.reading.split('・'),
    ])) {
      const matching = search(query).filter((e) => e.id === id);
      assert.equal(matching.length, 1, query + ' → ' + id);
      const hit = matching[0];
      assert.equal(hit.w, id);
      assert.equal(hit.r, word.r);
      assert.equal(hit.g, word.m[0]);
      assert.equal(hit.core, true);
      assert.equal(hit.seq, undefined);
      assert.deepEqual(quick.resultCaption(hit, dict), caption);
    }
  }
  assert.equal(count, 54);
  const numbered = { id: '回す', w: '回す', r: 'まわす', seq: '1199350' };
  D.dictionarySearchCache.set('回す', { scored: [{ e: numbered, score: 100, tie: 0 }] });
  const hits = search('回す');
  const other = hits.findIndex((e) => e.id === '回る、回す');
  assert.ok(other >= 2);
  assert.ok(hits.indexOf(numbered) >= 0 && hits.indexOf(numbered) < other);
  assert.ok(hits.slice(0, other).some((e) => e.core && e.id === '回す'));
  assert.ok(!search('キログラム').some((e) => e.id === 'キロ; キロメートル'));
  const umbrella = search('傘をさす').find((e) => e.id === '(かさを～) さす');
  assert.equal(umbrella.w, '(かさを～) さす');
  assert.equal(umbrella.r, dict[umbrella.id].r);
  assert.ok(!search('傘を開く').some((e) => e.id === umbrella.id));
  assert.equal(
    search('かさをさす').find((e) => e.id === umbrella.id),
    umbrella,
  );
  assert.ok(search('ぞい').some((e) => e.id === '～沿い'));
});

test('English has its own line immediately under the word reading and above every secondary action', () => {
  for (const w of ['拝見', '参拝', '会場', '参加', '大人', '運営', '地図', '音楽', '辛い', '米']) {
    const { top, find } = show(w);
    assert.deepEqual(
      top.slice(0, 3).map((x) => x.className),
      ['headword', 'reading', 'word-lead'],
      w,
    );
    assert.equal(top[2].lang, 'en');
    assert.deepEqual(find('word-lead'), [dict[w].m[0]]);
  }
});
test('no translation borrowed from the other reading or unsolved match', () => {
  const rec = { head: '辛い', r: 'つらい', m: ['painful', 'hard'], k: ['辛'], seq: 'demo' };
  assert.deepEqual(show('辛い', { seq: rec.seq, rec }).find('word-lead'), ['painful']);
  assert.deepEqual(show('辛い', { unresolved: true }).find('word-lead'), []);
  assert.deepEqual(show('辛い', { unresolved: true }).find('row-sense'), []);
  assert.deepEqual(show('参拝', { lang: 'ja' }).find('word-lead'), []);
  assert.deepEqual(show('参拝', { lang: 'ja' }).find('row-sense'), []);
});
test('the bundled 職業 entry matches readings and related words in printed order', () => {
  const { k, r, g } = load('words').words.職業;
  assert.deepEqual(k, ['業', '職']);
  const kin = [];
  const page = show('職業', {
    rec: { head: '職業', k, r, m: [g] },
    wordsWithKanjiAs: (char, reading) => {
      kin.push([char, reading]);
      return [];
    },
  });
  assert.deepEqual(page.find('row-glyph'), ['職', '業']);
  assert.deepEqual(page.find('row-sound'), ['ショク', 'ギョウ']);
  assert.deepEqual(kin, [
    ['職', 'ショク'],
    ['業', 'ギョウ'],
  ]);
});

test('the bundled 足 and 脚 spellings each start at the beginning of あし', () => {
  const word = '足; 脚';
  const legacy = load('words').words[word];
  const rec = { head: word, r: legacy.r, k: legacy.k, m: [legacy.g] };
  const page = show(word, { legacy, rec });
  assert.deepEqual(page.find('row-glyph'), ['足', '脚']);
  assert.deepEqual(page.find('row-sound'), ['あし', 'あし']);
});

test('an isolated kanji keeps each reading and meaning once in the word list', () => {
  const japanese = show('本', { lang: 'ja' });
  assert.deepEqual(japanese.find('row-main word-kanji-detail'), ['ホン']);
  assert.deepEqual(japanese.find('row-sound'), []);
  const bilingual = show('本');
  assert.deepEqual(bilingual.find('row-main word-kanji-detail'), ['Book']);
  assert.deepEqual(bilingual.find('row-sound'), ['ホン']);
  assert.deepEqual(bilingual.find('row-sense'), []);
  assert.deepEqual(show('悪').find('row-sense'), ['evil']);
  const stale = show('本', { rec: { ...dict.本, k: ['山', '本'] } });
  assert.deepEqual(stale.find('row-sound'), []);
});

test('the user sees the senses for the selected word, never unrelated isolated labels', () => {
  for (const [w, expect] of [
    ['参拝', ['visit', 'worship']],
    ['参加', ['participate', 'join']],
    ['会場', ['meeting', 'place']],
    ['大人', []],
    ['一日', ['one', 'day']],
    ['地図', ['map']],
  ]) {
    assert.deepEqual(
      show(w)
        .find('row-sense')
        .map((x) => x.toLowerCase()),
      expect,
      w,
    );
  }
});
test('a later figurative or colloquial gloss or a stripped qualifier cannot manufacture a label', () => {
  for (const [w, no] of [
    ['低気圧', 'mood'],
    ['下等', 'class (first)'],
    ['寒冷', 'cold (beer, person)'],
    ['丸', 'full (month)'],
  ]) {
    assert(
      !show(w)
        .find('row-sense')
        .map((x) => x.toLowerCase())
        .includes(no),
      w,
    );
  }
  const data = { meanings: () => ['class (first)', 'cold (beer, person)'] };
  for (const glosses of [['lower class'], ['cold'], [{ text: 'cold' }]]) {
    assert.equal(
      kanjiSensesInWord({ chars: ['甲'], glosses, readings: ['コウ'] }, data)[0].meaning,
      '',
    );
  }
});

test('the lead names register only when the exact entry and all its senses agree', () => {
  const row = (tag, seq = '123', spelling = '拝見', reading = 'はいけん', allowed = ['*']) => [
    seq,
    [[spelling, 1, []]],
    [[reading, 1, [], allowed]],
    tag.map((misc) => [[], [], [], [], [], [], [], misc]),
  ];
  const registers = (details, options = {}) =>
    show('拝見', { details, ...options }).find('word-register');
  for (const [tag, label] of [
    ['hum', 'humble'],
    ['pol', 'polite'],
    ['hon', 'honorific'],
  ]) {
    assert.deepEqual(registers([row([[tag], ['uk', tag]])]), [label]);
  }
  assert.deepEqual(registers([row([['hum', 'pol']])]), ['humble']);
  assert.deepEqual(registers([row([['hum', 'hon', 'pol']])]), ['polite']);
  assert.deepEqual(registers([row([['hum', 'hon']])]), []);
  const humble = row([['hum']]);
  // 御 (ご) and a mirrored case. One mixed sense rules out a one-sided label.
  assert.deepEqual(registers([row([['hon', 'pol', 'hum', 'uk'], ['hon']])]), []);
  assert.deepEqual(registers([row([['hum'], ['hon', 'hum']])]), []);
  assert.deepEqual(registers([row([['hum']], '123', '拝見', 'はいけん', [])]), []);
  assert.deepEqual(registers([row([['hum']], '123', '拝見', 'はいけん', ['拝見'])]), ['humble']);
  const index = [humble, row([['hon']], '456')];
  assert.deepEqual(registers([humble], { index }), []);
  assert.deepEqual(registers([humble], { index: [] }), []);
  assert.deepEqual(registers([humble], { index, seq: '123' }), ['humble']);
  for (const gloss of [
    'honorific/polite/humble prefix',
    '(hon.) to be',
    '(polite)',
    '-- honorific expression for みる --',
  ]) {
    assert.deepEqual(registers([humble], { rec: { ...dict['拝見'], m: [gloss] } }), []);
  }
  for (const details of [
    [],
    [row([])],
    [humble, row([['hum']], '124')],
    [row([['hum'], []])],
    [row([['hum'], ['pol']])],
    [row([['hum']], '123', '別')],
    [row([['hum']], '123', '拝見', 'べつ')],
    [row([['hum']], '123', '拝見', 'はいけん', ['別'])],
  ])
    assert.deepEqual(registers(details), []);
  assert.deepEqual(registers([humble], { seq: '456' }), []);
  assert.deepEqual(registers([humble], { unresolved: true }), []);
  assert.deepEqual(registers([humble], { lang: 'ja' }), []);
  assert.deepEqual(registers([humble], { seq: '123' }), ['humble']);
});

test('a word opened with a verified sense leads on that very meaning, a new visit starts at the usual meaning', () => {
  const seq = '1180470',
    sense = { seq, k: 2 };
  const entry = load('dict-v2/0e').entries.find((row) => String(row[0]) === seq);
  const trusted = ({ details = [entry], ...opts } = {}) =>
    show('押す', { details, seq, sense, ...opts }).find('word-lead');
  assert.deepEqual(trusted(), ["to stamp (e.g. one's name)"]);
  for (const bad of [
    { sense: null },
    { sense: { seq, k: 99 } },
    { sense: { seq: '123', k: 2 } },
    { seq: '123' },
    { details: [] },
  ]) {
    assert.deepEqual(trusted(bad), ['to push']);
  }
  const wrong = JSON.parse(JSON.stringify(entry));
  wrong[2][0][3] = [];
  assert.deepEqual(trusted({ details: [wrong] }), ['to push']);
  assert.equal(wordSenseLead({ id: '押す', sense }, '押す', 'おせ', [entry]), '');
  assert.deepEqual(show('押す').find('word-lead'), ['to push']);
});

test('the short English heading, quick look and search agree without changing a stored answer', () => {
  const { learnerGlosses, resultGloss } = quick;
  const { boxLeadGloss, slipWordDisplay, inlineGloss } = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['boxLeadGloss', 'slipWordDisplay']) +
      corridorDeclarations('modules/dictionary.mjs', ['inlineGloss']) +
      ';({boxLeadGloss, slipWordDisplay, inlineGloss})',
    { D: { dict }, learnerGlosses },
  );
  const before = JSON.stringify(dict);
  const cases = [
    ['叔父さん', /younger brother/],
    ['伯父さん', /older brother/],
    ['小父さん', /outside the family/],
    ['小母さん', /outside the family/],
    ['～人', /nationality/],
    ['～中', /throughout/],
    ['～泊', /nights/],
    ['～丁目', /neighborhood/],
    ['清む', /clear/],
    ['掛ける', /hang/],
    ['殿', /formal/],
    ['ごらんになる', /watch/],
    ['もうすぐ', /soon/],
  ];
  for (const [id, expected] of cases) {
    const word = dict[id];
    const raw = Object.freeze({ head: id, ...word });
    const shown = learnerGlosses(id, raw, dict);
    assert.match(shown[0], expected, id);
    assert.deepEqual(show(id, { rec: raw }).find('word-lead'), [shown[0]], id);
    assert.deepEqual(show(id, { rec: raw, lang: 'ja' }).find('word-lead'), []);
    assert.match(boxLeadGloss(raw), expected, id);
    assert.match(inlineGloss(raw), expected, id);
    assert.equal(slipWordDisplay(raw, { b: id }).m[0], shown[0]);
    assert.equal(slipWordDisplay(raw, { b: id, te: [['one']] }), raw);
    const hit = { t: 'word', core: true, w: id, id, r: word.r, g: word.m[0] };
    assert.equal(resultGloss(Object.freeze(hit), dict), shown[0]);
    for (const changed of [
      { core: false },
      { w: '別' },
      { id: '別' },
      { r: 'べつ' },
      { seq: '100' },
      { t: 'particle' },
      { g: 'a different meaning' },
      { matchedGloss: 'different' },
    ]) {
      const alt = { ...hit, ...changed };
      assert.equal(resultGloss(alt, dict), alt.g);
    }
    for (const extra of [
      { sense: { seq: '100', k: 0 } },
      { seq: '100' },
      { te: [['a']] },
      { reading: 'べつ' },
      { keptAnswer: true },
      { readerChoice: true },
    ])
      assert.equal(learnerGlosses(id, raw, dict, extra), raw.m);
    const saved = { ...raw, m: [...raw.m] };
    assert.equal(learnerGlosses(id, saved, dict), saved.m);
    assert.equal(slipWordDisplay(saved, { b: id }), saved);
    assert.equal(learnerGlosses(id, { ...raw, seq: '100' }, dict), raw.m);
    assert.equal(learnerGlosses(id, { ...raw, r: 'べつ' }, dict), raw.m);
    const replaced = { ...raw, m: ['new dictionary text'] };
    assert.equal(learnerGlosses(id, replaced, { [id]: replaced }), replaced.m);
  }
  assert.equal(learnerGlosses('人', dict.人, dict), dict.人.m);
  assert.equal(learnerGlosses('中', dict.中, dict), dict.中.m);
  assert.equal(JSON.stringify(dict), before);
});

test('related words on the wall, kanji page and web use the same meanings without changing their records', () => {
  const D = { dict, words: {}, kanjiWords: { 伯: ['伯父さん'], 叔: ['叔父さん'] } };
  const lookup = (id) => ({ head: id, ...dict[id] });
  // the joined wall host also hands the wall the radical room's doors; this case reads only its word lines
  const ctx = {
    ...quick,
    D,
    lookup,
    livingWorldHost: () => ({}),
    loadRadicalIndex: () => null,
    radicalVisits: { openRadical: () => {} },
    loadKanjiStructure: () => null,
    learnerLevel: () => null,
  };
  const wall = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['posterHost']) + ';posterHost()',
    ctx,
  );
  const { wwWord, kanjiWordLabel } = vm.runInNewContext(
    corridorDeclarations('modules/worlds.mjs', ['wwWord', 'kanjiWordLabel']) +
      ';({wwWord,kanjiWordLabel})',
    ctx,
  );
  const before = JSON.stringify(dict);
  for (const [id, correct] of [
    ['伯父さん', 'older'],
    ['叔父さん', 'younger'],
  ]) {
    const [hit] = wall.getWordsForKanji(id[0]);
    assert.equal(hit.word, id);
    const expected = quick.learnerGlosses(id, dict[id], dict)[0];
    assert.ok(expected.includes(correct));
    assert.equal(hit.meaning, expected);
    assert.equal(wwWord(id).senses[0], expected);
    assert.equal(kanjiWordLabel({ id }, lookup(id)).meaning, expected);
    assert.equal(kanjiWordLabel({ id, form: '別' }, lookup(id)).word, '別');
    assert.equal(kanjiWordLabel({ id, seq: '1', form: '別' }, lookup(id)).meaning, dict[id].m[0]);
    assert.equal(kanjiWordLabel({ id }, { ...lookup(id), m: ['as saved'] }).meaning, 'as saved');
  }
  const id = '伯父; 叔父さん';
  assert.equal(kanjiWordLabel({ id }, lookup(id)).word, '伯父さん・叔父さん');
  assert.equal(kanjiWordLabel({ id: '外' }, null).word, '外');
  assert.equal(JSON.stringify(dict), before);
});

test('the whole core has intact short English, including marked endings and split glosses', () => {
  const changed = [];
  for (const [id, word] of Object.entries(dict)) {
    const shown = quick.learnerGlosses(id, word, dict);
    if (shown === word.m) continue;
    changed.push(id);
    for (const text of shown) {
      assert.equal(text.trim(), text);
      assert.equal(text.split('(').length, text.split(')').length, id);
      assert.match(text, /[a-z]/iu);
      assert.doesNotMatch(text, /[~<>]|--/u);
    }
    assert.equal(new Set(shown).size, shown.length);
  }
  assert(changed.length >= 250);
  for (const [id, word] of Object.entries(dict)) {
    if (!word.m?.length) continue;
    const [first] = quick.learnerGlosses(id, word, dict);
    assert.equal(first.split('(').length, first.split(')').length, id);
    assert.doesNotMatch(first, /~|^--/u, id);
  }
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';

const data = (file) =>
  JSON.parse(readFileSync(new URL('data/' + file + '.json', CORRIDOR), 'utf8'));
const index = data('share_alike/dict-v2/index');
const dict = data('share_alike/dict').words;
const terms = new Set([
  '履く',
  '開く',
  '市場',
  '辛い',
  '来る',
  'えっと',
  '歩く',
  '押える',
  '代る',
  '或',
  '引きかえす',
  'こと',
  'あい',
  '首',
  '比',
  '才',
  '器械',
  '現す',
  '問',
  '因る',
  '貼る',
  'ＢＧＭ',
  'ＣＭ',
  '自動車',
]);
const byForm = new Map([...terms].map((k) => [k, []]));
const bySeq = new Map();
for (const row of index.entries) {
  for (const form of new Set([row[1], ...row[4], ...row[5]])) {
    if (byForm.has(form)) {
      byForm.get(form).push(row);
      bySeq.set(String(row[0]), row);
    }
  }
}
const D = {
  dict,
  dictionaryIndex: index,
  dictionaryMode: 'main',
  dictionaryByForm: byForm,
  dictionaryCompleteForms: terms,
  dictionaryBySeq: bySeq,
  dictionaryDetails: new Map(),
  exampleBank: new Map(),
  passages: [],
};
const S = {};
const env = { D, S, learnerSourceLabel: (p) => p.id, isBareReading: () => false };
const api = runInNewContext(
  [
    corridorDeclarations('corridor.js', [
      'KATA_TO_HIRA_OFFSET',
      'GLOSS_MESSY',
      'GLOSS_LEAD',
      'READER_KANA',
      'LEMMA_ONBIN',
      'LEMMA_NIDAN',
      'GODAN_ROW',
      'kataToHira',
      'inflateExampleToken',
      'ownSentenceExample',
      'dictionaryReadingSummaries',
      'dictionaryRowBySeq',
      'readerReadingFits',
      'articleEnglish',
    ]),
    corridorDeclarations('modules/dictionary.mjs', [
      'normalizeGloss',
      'dictionaryReadingSupportsForm',
      'dictionaryCoreMatch',
      'dictionaryRowsForForm',
      'dictionaryRowsFor',
      'dictionaryDetailRowsFor',
      'exampleKanji',
      'exampleReadingStem',
      'exampleSenseKey',
      'exampleOwnRows',
      'exampleIdentity',
      'exampleTokenIsWord',
      'exampleHoldsWord',
      'bankExamplesFor',
      'findExamples',
      'wordExamples',
      'lemmaTakesForm',
      'lemmaReading',
      'tokenReading',
      'readerTokenAt',
      'readerJoinedToken',
      'exampleOrder',
    ]),
    '({inflateExampleToken,exampleIdentity,exampleTokenIsWord,bankExamplesFor,wordExamples,exampleOrder,ownSentenceExample})',
  ].join('\n'),
  env,
);
const bank = (file) => data('proprietary_safe/examples/' + file);
const manifest = bank('manifest');
const ids = {};
const sentences = [];
for (let i = 0; i < manifest.sharding.indexShards; i++)
  Object.assign(ids, bank('ex-' + String(i).padStart(2, '0')));
for (let i = 0; i < manifest.sharding.sentenceShards; i++)
  sentences.push(...bank('s-' + String(i).padStart(2, '0')));
for (const term of terms) {
  const examples = (ids[term] || []).flatMap((sid) => {
    const [ts, en, src, flag] = sentences[sid];
    if (!en || flag === 'x') return [];
    const late =
      Number(manifest.sources[src].name.startsWith('ja.wikinews')) +
      (flag === 'g' ? 4 : flag === 'w' ? 2 : 0);
    return [Object.freeze({ sid, en, tokens: ts.map(api.inflateExampleToken), late, bank: true })];
  });
  D.exampleBank.set(term, Object.freeze(examples));
}
const entry = (id, reading, seq) => ({ t: 'word', id, reading, seq });
const token = (s, r, b = s, p = '名詞') => ({ s, r, b, p, c: true });
const matches = (node, tok) => api.exampleTokenIsWord(tok, api.exampleIdentity(node.id, node));
const market = entry('市場', 'しじょう', '1308305');
const town = entry('市場', 'いちば', '1308300');

test('the actual visible bank keeps the chosen spelling and reading and supplies the exact focus token', () => {
  for (const [id, r, seq, wrong] of [
    ['履く', 'はく', '1607260', /着|到着/u],
    ['開く', 'あく', '1586270', /おなか|お腹|空腹/u],
    ['市場', 'しじょう', '1308305', /朝市/u],
  ]) {
    const node = entry(id, r, seq);
    const examples = api.wordExamples(node);
    assert(examples.length, id);
    for (const ex of examples) {
      const t = ex.tokens[ex.targetOffset];
      assert.ok(t, id + ' requires a focus');
      assert.equal(t.b, id);
      assert(matches(node, t), id + t.s);
      assert.doesNotMatch(ex.tokens.map((x) => x.s).join(''), wrong);
    }
  }
});

test('typed readings and tagged senses decide inflected and kana examples without a cross-entry fallback', () => {
  const open = entry('開く', 'あく', '1586270');
  const hold = entry('開く', 'ひらく', '1202440');
  for (const [word, reading, expected] of [
    ['開い', 'あい', true],
    ['開い', 'ひらい', false],
  ]) {
    const t = token(word, reading, '開く', '動詞');
    assert.equal(matches(open, t), expected);
    assert.equal(matches(hold, t), !expected);
  }
  assert(!matches(open, token('空い', 'あい', '空く', '動詞')));
  assert(!matches(open, token('開い', '', '開く', '動詞')));
  assert(!matches(market, { ...token('市場', 'しじょう'), sense: { seq: '1308300' } }));
  assert(!matches(market, { ...token('市場', 'しじょう'), seq: '99999999' }));
  for (const [id, reading, seq, other] of [
    ['あい', 'あい', '1150410', '藍'],
    ['こと', 'こと', '1241450', '事'],
  ]) {
    assert(!matches(entry(id, reading, seq), token(other, reading)), other);
  }
  for (const [id, b] of [
    ['首', '頭'],
    ['比', '頃'],
    ['才', '歳'],
    ['器械', '機械'],
    ['現す', '表す'],
    ['問', '問い'],
    ['因る', '依る'],
    ['貼る', '張る'],
  ]) {
    assert(!api.exampleIdentity(id).forms.has(b), id + '→' + b);
  }
  for (const r of ['こ', 'き'])
    assert(matches(entry('来る', 'くる'), token('来', r, '来る', '動詞')));
  for (const [key, alt] of [
    ['押える', '押さえる'],
    ['代る', '代わる'],
    ['或', '或る'],
    ['引きかえす', '引き返す'],
    ['こと', '事'],
  ]) {
    assert(api.exampleIdentity(key).forms.has(alt), key);
  }
  for (const key of ['来る', 'えっと', '歩く', '押える', '代る', '或', '引きかえす', 'こと'])
    assert(api.bankExamplesFor(key).length, key);
  for (const [id, r] of [
    ['ＢＧＭ', 'びーじーえむ'],
    ['ＣＭ', 'しーえむ'],
  ])
    assert(matches(entry(id), token(id, r)), id);
});

test('a detour keeps the exact source location for Back without borrowing an example from another reading', () => {
  const from = Object.freeze({ passage: 'same', index: 1 });
  const p = {
    id: 'same',
    tokens: [token('市場', 'しじょう'), token('市場', 'いちば'), token('。', '')],
    english: [[0, 3, 'Both markets.']],
  };
  D.passages = [p];
  try {
    const selected = { ...market, from };
    const local = { ...town, from };
    assert.equal(api.ownSentenceExample(selected), null);
    const own = api.ownSentenceExample(local);
    assert.equal(own.targetOffset, 1);
    assert.equal(own.en, 'Both markets.');
    const first = api.exampleOrder(local, api.wordExamples(local)).first;
    assert.equal(first[0].own, true);
    assert.equal(first[0].targetOffset, 1);
    const other = api.wordExamples(selected).find((x) => x.passage === 'same');
    assert.equal(other.targetOffset, 0);
    assert.equal(
      api.ownSentenceExample({ ...selected, from: { passage: 'same', index: 0 } }).targetOffset,
      0,
    );
    assert.equal(selected.from, from);
    assert.equal(
      api.ownSentenceExample({ ...selected, from: { passage: 'same', index: 4 } }),
      null,
    );
    const prior = D.dictionaryIndex;
    try {
      D.dictionaryIndex = null;
      assert.equal(api.ownSentenceExample(selected), null);
      assert.equal(api.ownSentenceExample(local).targetOffset, 1);
      assert(!matches(entry('履く', 'はく'), token('着い', 'つい', '着く', '動詞')));
    } finally {
      D.dictionaryIndex = prior;
    }
  } finally {
    D.passages = [];
  }
});

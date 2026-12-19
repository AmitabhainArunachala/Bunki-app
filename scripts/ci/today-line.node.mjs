// Standalone coordinator check for today-line.diff on top of automatic-examples.diff.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const site = resolve(process.env.KAIRO_SITE_DIR || 'prototypes/corridor');
assert(site);
const { automaticExample, discoveryArticle } = await import(
  pathToFileURL(resolve(site, 'modules/word-examples.mjs'))
);
const read = (path) => readFileSync(resolve(site, path), 'utf8');
const get = (name, file = 'modules/drift.mjs') => {
  const text = read(file),
    start = text.indexOf('function ' + name + '('),
    end = text.indexOf('\n}', start);
  assert(start >= 0 && end > start);
  return text.slice(start, end + 2);
};
const item = (s, r = s) => ({ s, b: s, c: true, r, p: '名詞' });
const word = item('窓', 'まど'),
  period = item('。');
const morning = item('朝日', 'あさひ');
function fixture(words, pick, blocked = []) {
  const p = { id: 'synthetic', tokens: words };
  const out = {};
  const elem = () => ({
    append() {},
    replaceChildren(...kids) {
      this.kids = kids;
    },
    addEventListener(_name, fn) {
      this.activate = fn;
    },
    remove() {
      this.removed = true;
    },
  });
  const env = vm.createContext({
    D: { automaticExample, discoveryArticle, libraryDiscoverable: () => true },
    articleVocabulary: () => ({ forms: [pick.word], allows: (i) => !blocked.includes(i) }),
    el: elem,
    todayReadPick: () => ({ passage: p }),
    todayLearning: elem,
    todayPhrases: (_node, line) => (out.line = line),
    todayMark: (_node, x, n) => (out.mark = [x, n]),
    tx: (ja) => ja,
    openPassage: (id, position) => (out.opened = [id, position.index, position.returnView]),
    kataToHira: (s) => s,
    lemmaReading: () => '',
    KANA_VOWEL_ROWS: [],
    pick,
  });
  const slot = vm.runInContext(
    [
      get('tokenReading', 'modules/dictionary.mjs'),
      get('kanaReadingKey', 'corridor.js'),
      get('todaySentenceAt'),
      get('todayWordInPlace'),
      'todayWordInPlace(pick)',
    ].join('\n'),
    env,
  );
  if (slot?.kids) slot.kids[1].activate();
  return out;
}
test('Today only shows the eligible occurrence of the right reading and navigates to its exact index', () => {
  const one = item('年', 'ねん'),
    other = item('年', 'とし');
  const line = [
    one,
    period,
    { ...other, seq: '8' },
    period,
    other,
    period,
    { ...other, seq: '7' },
    item('が明けた'),
    period,
  ];
  const pick = { word: '年', reading: 'とし', item: { seq: '7' } };
  const out = fixture(line, pick, [4]);
  assert.equal(out.line, '年が明けた。');
  assert.deepEqual(out.mark, [0, 1]);
  assert.deepEqual(out.opened, ['synthetic', 6, 'tray']);
  assert.deepEqual(fixture(line.slice(0, 2), pick), {});
  assert.deepEqual(fixture(line, { ...pick, reading: '' }), {});
});
test('clipping cannot make a sensitive full sentence suitable and a later real occurrence can still win', () => {
  const long = [item('死亡者の数が増えた'.repeat(16)), item('、'), word, item('を見る'), period];
  const pick = { word: '窓', reading: 'まど' };
  assert.deepEqual(fixture(long, pick), {});
  const out = fixture([...long, word, item('を閉めた'), period], pick);
  assert.equal(out.line, '窓を閉めた。');
  assert.deepEqual(out.opened, ['synthetic', long.length, 'tray']);
  const page = {
    tokens: [
      ...Array.from({ length: 26 }, () => item('駅前で')),
      item('列車', 'れっしゃ'),
      ...Array.from({ length: 25 }, () => item('、')),
      item('死亡'),
      ...Array.from({ length: 75 }, () => item('との発表')),
      period,
    ],
  };
  assert.equal(page.tokens.length, 129);
  assert.deepEqual(fixture(page.tokens.slice(0, 129), { word: '列車', reading: 'れっしゃ' }), {});
});
test('the same reading can still be the wrong example when used as a publisher name', () => {
  const pick = { word: '朝日', reading: 'あさひ' };
  const out = fixture(
    [
      morning,
      item('新聞'),
      item('によれば'),
      period,
      word,
      item('から'),
      morning,
      item('がさしこんだ'),
      period,
    ],
    pick,
  );
  assert.equal(out.line, '窓から朝日がさしこんだ。');
  assert.deepEqual(out.opened, ['synthetic', 6, 'tray']);
  assert.deepEqual(out.mark, [3, 2]);
});

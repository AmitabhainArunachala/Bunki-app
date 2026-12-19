import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { execPath } from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { test } from 'vitest';
import {
  compoundExampleIds,
  compoundExampleTokens,
} from '../prototypes/corridor/modules/example-compounds.mjs';
import { buildCompoundIndex } from './build-example-compounds.mjs';

const base = new URL('../prototypes/corridor/data/', import.meta.url);
const load = (file) => JSON.parse(readFileSync(new URL(file + '.json', base), 'utf8'));
const { words: dict } = load('share_alike/dict');
const { sharding, sources } = load('proprietary_safe/examples/manifest');
const shards = (key, n) =>
  Array.from({ length: n }, (_, i) =>
    load('proprietary_safe/examples/' + key + '-' + String(i).padStart(2, '0')),
  );
const index = Object.assign({}, ...shards('ex', sharding.indexShards));
const sentences = shards('s', sharding.sentenceShards).flat();
const page = '免許証';
const read = (word, row, rec = dict[word], name = sources[row?.[2]]?.name) =>
  compoundExampleTokens(word, rec, row, name);
const texts = (tokens) => tokens.map(([s]) => s).join('');

test('the original exact bilingual example opens the compound with its attributed readings and all source punctuation', () => {
  const ids = compoundExampleIds(page);
  assert(ids.slice(0, 3).includes(12093));
  assert(!ids.includes(34151), 'a longer compound does not teach a suffix');
  const row = sentences[12093];
  assert.equal(row[1], 'May I see your license?');
  const old = JSON.stringify(row);
  const joined = read(page, row);
  assert.equal(texts(joined), '免許証を拝見できますか。');
  assert.deepEqual(joined[0], [
    '免許証',
    '免許証',
    'めんきょしょう',
    1,
    '名詞',
    [
      ['免許', 'めんきょ'],
      ['証', 'しょう'],
    ],
  ]);
  assert.deepEqual(joined.slice(1), row[0].slice(2));
  assert.equal(JSON.stringify(row), old);
  for (const word of [
    '大学生',
    '地下鉄',
    '誕生日',
    '図書館',
    '留学生',
    'お手洗い',
    '自転車',
    '喫茶店',
    '小学校',
    '大使館',
  ]) {
    assert(compoundExampleIds(word).length, word);
  }
  for (const word of [
    '拝見',
    '米',
    '辛い',
    '日本人',
    'toString',
    '__proto__',
    '',
    null,
    undefined,
    [page],
  ]) {
    assert.deepEqual(compoundExampleIds(word), [], String(word));
  }
});

test('a missing or suspect translation, changed source, other reading, inconsistent ruby, or uncertain boundary stays absent', () => {
  const row = sentences[12093];
  const [ts, en, source] = row;
  const before = ['運転', '運転', 'うんてん', 1, '名詞', [['運転', 'うんてん']]];
  const after = ['料', '料', 'りょう', 0, '接尾辞', [['料', 'りょう']]];
  for (const bad of [
    null,
    [],
    ['oops', en, source],
    [ts, '', source],
    [ts, '免許証', source],
    [ts, ' ', source],
    [ts, en, 99],
    ...['x', 'w', 'g', 'future'].map((flag) => [ts, en, source, flag]),
    [[before, ...ts], en, source],
    [[...ts.slice(0, 2), after, ...ts.slice(2)], en, source],
    [[...ts, ...ts], en, source],
    [[...ts, null], en, source],
    [[ts[0], ...ts.slice(2)], en, source],
    [[ts[0], ['証', '証', 'あかし', 1, '名詞', [['証', 'あかし']]], ...ts.slice(2)], en, source],
    [[ts[0], ['証', '証', 'しょう', 0, '接尾辞', [['証', 'あかし']]], ...ts.slice(2)], en, source],
    [[ts[0], ['証', '証', 'しょう', 0, '接尾辞', [['誤', 'しょう']]], ...ts.slice(2)], en, source],
    [[ts[0], ['証', '証', 'しょう', 0, '接尾辞', []], ...ts.slice(2)], en, source],
    [[ts[0], ['証', '別', 'しょう', 0, '接尾辞', [['証', 'しょう']]], ...ts.slice(2)], en, source],
    [[ts[0], ['証', '証', 'しょう', 0, '助詞', [['証', 'しょう']]], ...ts.slice(2)], en, source],
    [
      [
        ts[0],
        ts[1],
        ['で', 'で', 'で', 0, '助詞', [['で']]],
        ['災害', '災害', 'さいがい', 1, '名詞', [['災害', 'さいがい']]],
        ts.at(-1),
      ],
      'A disaster.',
      source,
    ],
    [ts.slice(0, -1), en, source],
  ])
    assert.equal(read(page, bad), null, JSON.stringify(bad));
  for (const src of ['ja.wikinews', 'ja.wikinews+bunki-en', 'unknown', ''])
    assert.equal(read(page, row, dict[page], src), null);
  for (const record of [
    null,
    {},
    { ...dict[page], r: 'めんきょあかし' },
    { ...dict[page], p: 'verb' },
  ])
    assert.equal(read(page, row, record), null);
  assert.equal(read(page, sentences[34151]), null);
});

test('regeneration is exact, additive and caps every verified word at six examples', () => {
  execFileSync(
    execPath,
    [fileURLToPath(new URL('./build-example-compounds.mjs', import.meta.url)), '--check'],
    { timeout: 30000 },
  );
  const generated = buildCompoundIndex({ dict, index, sentences, sources });
  const entries = Object.entries(dict)
    .map(([word]) => [word, compoundExampleIds(word)])
    .filter(([, a]) => a.length);
  assert.deepEqual(Object.fromEntries(entries), generated);
  assert(entries.length >= 550);
  for (const [word, ids] of entries) {
    assert(!index[word]?.length && ids.length <= 6 && new Set(ids).size === ids.length, word);
    for (const id of ids) {
      assert(Number.isSafeInteger(id) && id >= 0 && id < sentences.length);
      const row = sentences[id];
      const [ts, en, source, flag] = row;
      assert(
        ['/snow-t15-t23', '/tanaka-corpus'].includes('/' + sources[source]?.name) &&
          !flag &&
          /[a-z]{2}/iu.test(en),
        word,
      );
      const native = texts(ts);
      assert(
        native.length <= 46 && native.split(word).length === 2 && /[。！？]$/u.test(native),
        word,
      );
      const tokens = read(word, row);
      assert(tokens && tokens.length < ts.length && texts(tokens) === native, word);
      const target = tokens.filter(
        (t) => t[0] === word && t[1] === word && t[2] === dict[word].r && t[3],
      );
      assert.equal(target.length, 1, word);
      assert.equal(texts(target[0][5]), word);
      assert.equal(target[0][5].map((p) => p[1] || p[0]).join(''), dict[word].r);
    }
  }
  const small = { dict: { [page]: dict[page] }, index: {}, sentences: [sentences[12093]], sources };
  assert.deepEqual(buildCompoundIndex(small), { [page]: [0] });
  assert.deepEqual(buildCompoundIndex({ ...small, index: { [page]: [99] } }), {});
}, 35000);

test('unflagged disasters and violent material stay out even if the English looks harmless', () => {
  const [ts, en, source] = sentences[12093];
  for (const detail of [
    '山火事',
    '火災',
    '事故',
    '暴力',
    '津波',
    '洪水',
    '襲撃',
    '銃撃',
    '麻薬',
    'ピストル',
    '監禁',
    '行方不明',
    '噴火',
    '強盗',
    '誘拐',
    'テロリスト',
    '土石流',
    '被災者',
    '世界大戦',
    '核兵器',
    '遭難',
    '沈没',
    '台風',
    '放射能',
    '伝染病',
    '核実験',
    '戦闘機',
    '戦場',
    '海戦',
    '脱線',
    '墜落',
    '崩壊',
    '大雨特別警報',
    '隷属',
    '脅迫',
    '詐欺',
    '犯人',
    '食中毒',
    'コールガール',
  ]) {
    const detailToken = [detail, detail, '', 1, '名詞', [[detail]]];
    assert.equal(
      read(page, [[...ts.slice(0, -1), detailToken, ts.at(-1)], en, source]),
      null,
      detail,
    );
  }
  const bad = [ts[0], ['証', '証', 'X', 0, '接尾辞', [['証', 'X']]], ...ts.slice(2)];
  assert.equal(read(page, [bad, en, source], { ...dict[page], r: 'めんきょX' }), null);
});

test('duplicated Japanese sentences are offered once and a missing index cannot establish a gap', () => {
  const row = sentences[12093];
  const two = {
    dict: { [page]: dict[page] },
    index: {},
    sentences: [row, [row[0], 'May I see your licence?', row[2]]],
    sources,
  };
  assert.deepEqual(buildCompoundIndex(two), { [page]: [0] });
  for (const index of [null, undefined, '', []]) {
    assert.deepEqual(buildCompoundIndex({ ...two, index }), {});
  }
});

import console from 'node:console';
import process from 'node:process';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { test } from 'vitest';
import { chooseExampleWords } from './build-kanji-example-words.mjs';
import { kanjiExampleWord } from '../prototypes/corridor/modules/kanji-example-words.mjs';

const app = new URL('../prototypes/corridor/', import.meta.url);
const generator = fileURLToPath(new URL('./build-kanji-example-words.mjs', import.meta.url));
const read = (file) => JSON.parse(readFileSync(new URL('data/' + file + '.json', app), 'utf8'));
const { words: dict } = read('share_alike/dict');
const { kanji } = read('share_alike/kanji');
const folder = 'proprietary_safe/examples/';
const { sharding, sources } = read(folder + 'manifest');
const shard = (prefix, i) => read(folder + prefix + '-' + String(i).padStart(2, '0'));
const index = Object.assign(
  {},
  ...Array.from({ length: sharding.indexShards }, (_, i) => shard('ex', i)),
);
const sentences = Array.from({ length: sharding.sentenceShards }, (_, i) => shard('s', i)).flat();

test('the checked-in practice index can be rebuilt from this bank without changing any bytes', () => {
  execFileSync(process.execPath, [generator, '--check'], { encoding: 'utf8', timeout: 15000 });
  const generated = chooseExampleWords({ dict, kanji, index, sentences, sources });
  assert.deepEqual(
    Object.fromEntries(
      Object.keys(kanji).flatMap((c) => {
        const w = kanjiExampleWord(c);
        return w ? [[c, w]] : [];
      }),
    ),
    generated,
  );
}, 22000);

test('each practice key leads to an actual bilingual sentence for the exact token and reading', () => {
  let found = 0;
  for (const c of Object.keys(kanji)) {
    const w = kanjiExampleWord(c);
    if (!w) {
      assert.equal(w, '');
      continue;
    }
    found++;
    const row = dict[w];
    assert(row?.k?.includes(c) && w.includes(c) && /^[ぁ-ゖ一-鿿々ー]{2,4}$/u.test(w), c + ' ' + w);
    assert(/^[ぁ-ゖー]+$/u.test(row.r) && (Array.isArray(row.m) ? row.m[0] : row.m)?.trim(), w);
    assert(
      index[w].some((id) => {
        const [tokens, en, source, flag] = sentences[id];
        if (flag || !sources[source]?.name || sources[source].name.startsWith('ja.wikinews'))
          return false;
        const ja = tokens.map(([s]) => s).join('');
        return (
          /[a-z]{2}/iu.test(en || '') &&
          !/[ぁ-ゖ一-鿿<>]/u.test(en) &&
          /[。！？]$/u.test(ja) &&
          ja.length >= 5 &&
          ja.length <= 46 &&
          ja.split(w).length === 2 &&
          tokens.some(([s, b, r, content]) => content && s === w && b === w && r === row.r)
        );
      }),
      c + ' ' + w,
    );
  }
  console.log(
    JSON.stringify({
      characters: Object.keys(kanji).length,
      withExamples: found,
      without: Object.keys(kanji).length - found,
    }),
  );
  // All characters with a suitable witness must be covered. News articles and
  // flagged sentences are excluded even where that leaves no practice example.
  const eligible = new Set();
  const unfiltered = new Set();
  for (const [key, rec] of Object.entries(dict)) {
    if (
      !/^[ぁ-ゖ一-鿿々ー]{2,4}$/u.test(key) ||
      !/^[ぁ-ゖー]+$/u.test(rec.r || '') ||
      !(Array.isArray(rec.m) ? rec.m[0] : rec.m)?.trim()
    )
      continue;
    for (const id of index[key] || []) {
      const [tokens, en, source, flag] = sentences[id];
      if (!/[a-z]{2}/iu.test(en || '') || /[ぁ-ゖ一-鿿<>]/u.test(en)) continue;
      const ja = tokens.map(([s]) => s).join('');
      if (ja.length < 5 || ja.length > 46 || !/[。！？]$/u.test(ja) || ja.split(key).length !== 2)
        continue;
      if (!tokens.some(([s, b, r, content]) => content && s === key && b === key && r === rec.r))
        continue;
      for (const c of rec.k || [])
        if (kanji[c] && key.includes(c)) {
          unfiltered.add(c);
          if (!flag && sources[source]?.name && !sources[source].name.startsWith('ja.wikinews'))
            eligible.add(c);
        }
    }
  }
  console.log(JSON.stringify({ unfiltered: unfiltered.size, eligible: eligible.size }));
  assert(unfiltered.size >= 1900);
  assert(eligible.size > 0);
  assert.equal(found, eligible.size);
  for (const c of eligible) assert(kanjiExampleWord(c), c);
  for (const c of '地林河堂休記持海時基院都社猫参拝場') assert(kanjiExampleWord(c), c);
  for (const c of ['', '地図', 'toString', '__proto__', '🦊', null])
    assert.equal(kanjiExampleWord(c), '');
});

test('a near match, stale pointer or unrelated translation cannot displace a real example', () => {
  const sample = (w, r, en = 'The woods are quiet.') => [[[w, w, r, 1], ['は静かです。']], en, 1];
  const good = sample('森林', 'しんりん');
  const base = {
    kanji: { 林: kanji.林 },
    sources: [{ name: 'ja.wikinews' }, { name: 'tanaka-corpus' }, { name: 'ja.wikinews.2020' }],
    dict: { 山林: { ...dict.山林, jlpt: 'N5' }, 森林: { ...dict.森林, jlpt: 'N3' } },
    index: { 山林: [99, 0], 森林: [1] },
  };
  for (const other of [
    ...['x', 'g', 'w', 'future'].map((flag) => [...sample('山林', 'さんりん'), flag]),
    ...[0, 2, 9].map((index) => [...sample('山林', 'さんりん').slice(0, 2), index]),
    sample('山林', 'さんりん', ''),
    sample('山林', 'さんりん', '山林です。'),
    sample('山林', 'やまはやし'),
    sample('密林', 'みつりん'),
    [[['山林', '山林', 'さんりん', 0], ['は静かです。']], 'All quiet.'],
    [[['山林', '山林', 'さんりん', 1], ['山林です。']], 'Repeated.'],
    [[['山林', '山林', 'さんりん', 1], ['だけ']], 'A fragment.'],
  ]) {
    assert.deepEqual(chooseExampleWords({ ...base, sentences: [other, good] }), { 林: '森林' });
  }
  assert.deepEqual(chooseExampleWords({ ...base, sentences: [sample('山林', 'さんりん'), good] }), {
    林: '山林',
  });
  assert.deepEqual(chooseExampleWords({ ...base, sentences: [] }), {});
});

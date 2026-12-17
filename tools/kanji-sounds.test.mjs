import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';

const base = new URL('../prototypes/corridor/data/share_alike/', import.meta.url);
const { kanji } = JSON.parse(readFileSync(new URL('kanji.json', base), 'utf8'));
const { words } = JSON.parse(readFileSync(new URL('dict.json', base), 'utf8'));
const fn = vm.runInNewContext(
  corridorDeclarations('modules/dictionary.mjs', ['kanjiReadingsInWord']) + '; kanjiReadingsInWord',
  { D: { kanji } },
);
function parts(word, reading = words[word]?.r) {
  return Array.from(
    fn(
      Array.from(word).filter((c) => kanji[c]),
      reading,
      word,
    ),
  );
}

test('the syllables printed for the two kanji are the sounds heard in this word', () => {
  for (const [word, reading, result] of [
    ['運河', 'うんが', ['ウン', 'ガ']],
    ['参拝', 'さんぱい', ['サン', 'パイ']],
    ['日記', 'にっき', ['ニッ', 'キ']],
    ['学校', 'がっこう', ['ガッ', 'コウ']],
    ['手紙', 'てがみ', ['て', 'がみ']],
    ['一杯', 'いっぱい', ['イッ', 'パイ']],
    ['一分', 'いっぷん', ['イッ', 'プン']],
    ['本棚', 'ほんだな', ['ホン', 'だな']],
    ['発表', 'はっぴょう', ['ハッ', 'ピョウ']],
    ['切手', 'きって', ['きっ', 'て']],
  ])
    assert.deepEqual(parts(word, reading), result, word);
});

test('preserve ordinary matches and opaque whole readings, with no fallback to a mismatched tail', () => {
  assert.deepEqual(parts('会場', 'かいじょう'), ['カイ', 'ジョウ']);
  assert.deepEqual(parts('参加', 'さんか'), ['サン', 'カ']);
  assert.deepEqual(parts('一日', 'いちにち'), ['イチ', 'ニチ']);
  for (const [word, reading] of [
    ['大人', 'おとな'],
    ['今日', 'きょう'],
    ['一日', 'ついたち'],
    ['明日', 'あした'],
  ]) {
    assert.deepEqual(parts(word, reading), ['', ''], word);
  }
  assert.equal(parts('運河', 'うんがい')[1], '');
  assert(!parts('一生', 'いっさく').includes('イッ'));
  assert.deepEqual(parts('会場', ''), ['', '']);
});

import console from 'node:console';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { test } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { kanjiSensesInWord } from '../prototypes/corridor/modules/kanji-in-word.mjs';

function corpus(name) {
  const base = new URL('../prototypes/corridor/data/share_alike/', import.meta.url);
  return JSON.parse(readFileSync(new URL(name + '.json', base), 'utf8'));
}

const { kanji } = corpus('kanji');
const { words: dict } = corpus('dict');
const facts = new Map(corpus('reference-extra').kanjiFacts.map(([c, senses]) => [c, senses]));
const kanjiWords = Object.create(null);
for (const [word, rec] of Object.entries(dict)) {
  for (const c of rec.k ?? []) (kanjiWords[c] ??= []).push(word);
}
const source = corridorDeclarations('modules/dictionary.mjs', ['kanjiReadingsInWord']);
const inWord = vm.runInNewContext(source + '; kanjiReadingsInWord', { D: { kanji } });
const data = { kanji, dict, kanjiWords, meanings: (c) => facts.get(c) };
function entry(word, reading = dict[word].r, glosses = dict[word].m) {
  const chars = dict[word].k;
  return { word, chars, reading, readings: Array.from(inWord(chars, reading, word)), glosses };
}
function senses(...args) {
  return kanjiSensesInWord(entry(...args), data).map((r) => r.meaning.toLowerCase());
}

test('the same 参 leads to visiting a shrine and taking part in an activity', () => {
  assert.deepEqual(senses('参拝'), ['visit', 'worship']);
  assert.deepEqual(senses('参加'), ['participate', 'join']);
  assert.deepEqual(senses('会場'), ['meeting', 'place']);
  assert.deepEqual(senses('一日'), ['one', 'day']);
  assert.deepEqual(senses('地図'), ['', 'map']);
  assert.deepEqual(senses('赤い'), ['red']);
});

test('whole-word readings and idioms cannot be glossed by an arbitrary literal split', () => {
  assert.deepEqual(senses('大人'), ['', '']);
  assert.deepEqual(senses('今日'), ['', '']);
  assert.deepEqual(senses('明日'), ['', '']);
  assert.deepEqual(senses('手紙'), ['', '']);
  assert.deepEqual(senses('一日', 'ついたち', ['first day of the month']), ['', '']);
});

test('evidence comes from this selection, never an unrelated dictionary hit or substring', () => {
  assert.deepEqual(senses('参拝', 'さんぱい', []), ['', '']);
  assert.deepEqual(senses('参拝', 'さんぱい', ['membership']), ['', '']);
  assert.deepEqual(senses('参加', 'さんか', ['contest (people who participate)']), ['', '']);
  assert.deepEqual(senses('会場', 'かいじょう', ['replacement']), ['', '']);
  const mix = {
    word: '甲乙',
    chars: ['甲', '乙'],
    reading: 'こうおつ',
    readings: ['コウ', 'オツ'],
    glosses: ['noise pollution'],
  };
  const input = { meanings: (c) => (c === '甲' ? ['no', 'noise'] : ['pollution']) };
  assert.deepEqual(kanjiSensesInWord(mix, input), [
    { char: '甲', meaning: 'noise' },
    { char: '乙', meaning: 'pollution' },
  ]);
  assert.deepEqual(kanjiSensesInWord({ ...mix, glosses: ['noisy solution'] }, input), [
    { char: '甲', meaning: '' },
    { char: '乙', meaning: '' },
  ]);
});

test('missing reference data does not revive an unrelated first keyword', () => {
  const request = entry('参拝');
  assert.equal(kanjiSensesInWord(request, { kanji, dict, kanjiWords })[0].meaning, '');
  assert.deepEqual(kanjiSensesInWord(request, {}), [
    { char: '参', meaning: '' },
    { char: '拝', meaning: '' },
  ]);
  assert.deepEqual(kanjiSensesInWord({ ...request, chars: [] }, data), []);
});

test('library-wide audit preserves order and reports changed and withheld senses', () => {
  const stats = { words: 0, rows: 0, same: 0, changed: 0, emptied: 0, previouslyBlank: 0 };
  for (const [word, item] of Object.entries(dict)) {
    if (!item.k?.length) continue;
    const request = entry(word);
    const rows = kanjiSensesInWord(request, data);
    assert.deepEqual(
      rows.map((row) => row.char),
      item.k,
      word,
    );
    stats.words++;
    for (const { char, meaning } of rows) {
      const old = kanji[char]?.m || '';
      stats.rows++;
      if (!old) stats.previouslyBlank++;
      if (meaning && old.toLowerCase() === meaning.toLowerCase()) stats.same++;
      if (!meaning && old) stats.emptied++;
      if (meaning && old.toLowerCase() !== meaning.toLowerCase()) stats.changed++;
      if (meaning)
        assert(
          [old, ...(facts.get(char) || [])].some((s) => s.toLowerCase() === meaning.toLowerCase()),
          word + ' ' + char + ' ' + meaning,
        );
    }
  }
  console.log('Kanji in words', JSON.stringify(stats));
  assert(stats.words > 15000 && stats.same > 1000 && stats.changed > 300 && stats.emptied > 300);
}, 20000);

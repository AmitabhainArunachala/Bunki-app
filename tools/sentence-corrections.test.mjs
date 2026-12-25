/* global URL */
/** The sentences beside the sky's words, after the readers' corrections of 24 December 2026: four coarse ones are off,
 * twelve no longer hang on a word that is only written alike, wrong English lines are put right, and a word that only
 * stands inside a longer word written with more kanji is not an example of it. */
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { CORRIDOR } from './corridor-declarations.mjs';
import {
  CORRECTIONS,
  knownWords,
  longerWord,
  onlyInside,
  sha256,
} from './sky-context-corrections.mjs';

const json = (path) => JSON.parse(readFileSync(new URL(path, CORRIDOR), 'utf8'));
const FILES = ['share_alike', 'proprietary_safe', 'original'].map((pool) =>
  json(`data/${pool}/sky-context.json`),
);
const WORDS = knownWords();
const sentences = new Map(FILES.flatMap((f) => f.sentences).map((row) => [row[0], row]));
const links = FILES.flatMap((f) => f.links);
const wordsOn = (n) => links.filter((link) => link[1] === n).map((link) => link[0]);

test('the four coarse sentences are gone: no text, no English, no word leads to them, no copy under another number', () => {
  expect(CORRECTIONS.off.map((item) => item.sentence)).toEqual([2674, 5187, 11267, 12125]);
  const texts = new Set([...sentences.values()].map((row) => sha256(row[2])));
  for (const { sentence, textSha256 } of CORRECTIONS.off) {
    expect(sentences.get(sentence).slice(2)).toEqual(['', '']);
    expect(wordsOn(sentence)).toEqual([]);
    expect(texts.has(textSha256)).toBe(false);
  }
  // nothing else is empty, and no other row moved
  const empty = [...sentences.values()].filter((row) => !row[2]).map((row) => row[0]);
  expect(empty.sort((a, b) => a - b)).toEqual([2674, 5187, 11267, 12125]);
  expect(sentences.size).toBe(12713);
  expect(sentences.get(12126)[2]).toContain('痕跡');
});

test('a sentence stands under the word it uses, not under one that is written alike', () => {
  expect(CORRECTIONS.links).toHaveLength(12);
  for (const { word, sentence } of CORRECTIONS.links) expect(wordsOn(sentence)).not.toContain(word);
  for (const n of [425, 426, 354]) expect(wordsOn(n)).toContain('自転車');
  expect(wordsOn(1481)).toContain('努める');
  expect(wordsOn(1255)).toContain('進む');
  expect(wordsOn(9998)).toContain('先だって');
  expect(wordsOn(11487)).toContain('来場');
});

test('the collection of examples has the same corrected English under the same sentence', () => {
  const now = new Map(CORRECTIONS.english.map((item) => [item.textSha256, item.now]));
  const { sharding } = json('data/proprietary_safe/examples/manifest.json');
  const wrong = [];
  let found = 0;
  for (let i = 0; i < sharding.sentenceShards; i += 1)
    for (const [tokens, english] of json(
      `data/proprietary_safe/examples/s-${String(i).padStart(2, '0')}.json`,
    )) {
      const line = now.get(sha256(tokens.map((t) => t[0]).join('')));
      if (!line) continue;
      found += 1;
      if (english !== line) wrong.push([english, line]);
    }
  expect(wrong).toEqual([]);
  expect(found).toBe(CORRECTIONS.english.length);
});

test('every corrected English line is the new one, and no old line is left', () => {
  expect(CORRECTIONS.english).toHaveLength(140);
  for (const { sentence, was, now } of CORRECTIONS.english) {
    expect(now).not.toBe(was);
    expect(sentences.get(sentence)[3]).toBe(now);
  }
  expect(sentences.get(1641)[3]).toBe('We lost by a score of three to one.');
});

test('the rule: 国語 is not in 中国語, and is where it stands alone', () => {
  expect(longerWord('中国語を話す。', 1, 2, WORDS)).toBe('中国語');
  expect(longerWord('彼は国語が好きだ。', 2, 2, WORDS)).toBe(null);
  expect(onlyInside('国語', ['中国語を話す。'], WORDS)).toBe(true);
  expect(onlyInside('国語', ['中国語も国語も好きだ。'], WORDS)).toBe(false);
  expect(onlyInside('国語', ['数学が好きだ。'], WORDS)).toBe(false);
  // the same number of kanji is the same word with an ending, not a longer one
  expect(longerWord('本を読みます。', 2, 2, WORDS)).toBe(null);
});

test('no sentence and no grammar example breaks the rule', () => {
  const broken = links.filter(([, n, start, length]) =>
    longerWord(sentences.get(n)[2], start, length, WORDS),
  );
  expect(broken).toEqual([]);
  const grammar = FILES[2].grammar;
  for (const row of grammar)
    for (const word of row[8])
      expect(
        onlyInside(
          word,
          row[7].map(([ja]) => ja),
          WORDS,
        ),
        `${row[1]} ${word}`,
      ).toBe(false);
  for (const id of ['bakaridenaku', 'nikuwaete'])
    expect(grammar.find((row) => row[1] === id)[8]).not.toContain('国語');
});

test("a word's sentences are numbered without a gap after the ones that went", () => {
  const ranks = new Map();
  for (const [word, , , , rank] of links) ranks.set(word, [...(ranks.get(word) || []), rank]);
  for (const [word, list] of ranks)
    expect(
      list.sort((a, b) => a - b),
      word,
    ).toEqual(list.map((_, i) => i));
});

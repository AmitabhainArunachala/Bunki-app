/* global URL */
/** The checked meanings and readings stand in the app's own lists.
 *
 * prototypes/corridor/tools/word-corrections.json holds every line that was read against the pinned JMdict edition in
 * December 2026. The builders read it; this test reads what they wrote: the word list, the additional words, the sky
 * and the old lists beside them. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { kanjiLabels, lessonKanji } from '../prototypes/corridor/data/share_alike/kanji-labels.mjs';
import { correctExtraWords } from './build-reference-data.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path));
const corridor = 'prototypes/corridor/';
const CORRECTIONS = json(`${corridor}tools/word-corrections.json`);
const WORDS = json(`${corridor}data/share_alike/words.json`).words;
const EXTRA = json(`${corridor}data/share_alike/reference-extra.json`).extraWords;
const SKY = json(`${corridor}data/share_alike/sky.json`).words;
const DRIFT = {
  'wbig.json': json('prototypes/drift/data/wbig.json'),
  'drift-words.json': json('apps/app/src/data/generated/drift-words.json'),
  'drift-layer.js': JSON.parse(/const WBIG=(\[.*\]);/u.exec(read(`${corridor}drift-layer.js`))[1]),
};

// What a learner now reads. Before: 口 "job opening", 約束 "arrangement", 渡す "to ferry across", 口吟む "to humble",
// 塩辛 "salty", 副 read とりわけ, 聞える read きこえ and without a meaning.
const PINNED = [
  ['口', 'くち', 'mouth; opening'],
  ['約束', 'やくそく', 'promise; appointment'],
  ['渡す', 'わたす', 'to hand over, to pass'],
  ['弾く', 'ひく', 'to play (piano, guitar)'],
  ['口吟む', 'くちずさむ', 'to hum (a tune), to sing to oneself'],
  ['塩辛', 'しおから', 'salted fermented seafood'],
  ['中学校', 'ちゅうがっこう', 'junior high school'],
  ['秋', 'あき', 'autumn, fall'],
  ['共に', 'ともに', 'together; both'],
  ['伝来', 'でんらい', 'introduction (from abroad); handing down'],
  ['気立て', 'きだて', 'disposition, nature'],
  ['突っ突く', 'つっつく', 'to poke, to nudge'],
  ['空く', 'あく', 'to become vacant, to be free, to be empty'],
  ['金', 'かね', 'money'],
  ['聞える', 'きこえる', 'to be heard, to be audible'],
  ['副', 'ふく', 'vice-, deputy, assistant'],
  ['摩する', 'まする', 'to rub; to graze (the sky)'],
  ['毎月', 'まいつき', 'every month, monthly'],
  ['日本', 'にほん', 'Japan'],
  ['世論', 'よろん', 'public opinion'],
];

const RAW_CODE = /&(?:#x?[0-9a-f]+|nbsp?|amp|quot|apos|lt|gt)\b;?/iu;
const SCRAP = /--|^\s*[-–]\s|\b(?:honorific|humble|colloquial) (?:form|expression) (?:of|for)\b/u;

describe('the checked word lines', () => {
  test.each(PINNED)('%s is read %s and says "%s"', (word, reading, gloss) => {
    expect([WORDS[word].r, WORDS[word].g]).toEqual([reading, gloss]);
    expect(SKY.find((row) => row[0] === word).slice(1, 3)).toEqual([reading, gloss]);
  });

  test('every line of the table stands in the word list, word for word', () => {
    expect(CORRECTIONS.words.length).toBeGreaterThan(4700);
    expect(new Set(CORRECTIONS.words.map(([word]) => word)).size).toBe(CORRECTIONS.words.length);
    const wrong = CORRECTIONS.words.filter(
      ([word, reading, gloss]) => WORDS[word]?.r !== reading || WORDS[word]?.g !== gloss,
    );
    expect(wrong).toEqual([]);
  });

  test('every named additional word stands corrected under its own id', () => {
    const rows = new Map(EXTRA.map((row) => [JSON.stringify([row[0], row[5], row[4]]), row]));
    expect(CORRECTIONS.additional).toHaveLength(38);
    for (const [word, list, id, reading, gloss] of CORRECTIONS.additional)
      expect(rows.get(JSON.stringify([word, list, id])).slice(1, 3), id).toEqual([
        reading,
        [gloss],
      ]);
  });

  test('no copy of a corrected word keeps the old line or the old reading', () => {
    const named = new Set(
      CORRECTIONS.additional.map(([word, list, id]) => JSON.stringify([word, list, id])),
    );
    const table = new Map(CORRECTIONS.words.map((row) => [row[0], row]));
    const stale = (word, reading, meaning) => {
      const line = table.get(word);
      if (!line) return false;
      return reading === line[3] || (reading === line[1] && meaning !== line[2]);
    };
    const extra = EXTRA.filter(
      (row) =>
        !named.has(JSON.stringify([row[0], row[5], row[4]])) &&
        stale(row[0], row[1], row[2].join('; ')),
    );
    expect(extra).toEqual([]);
    for (const [name, rows] of Object.entries(DRIFT))
      expect(
        rows.filter(([word, reading, meaning]) => stale(word, reading, meaning)),
        name,
      ).toEqual([]);
  });

  test('no list shows raw code or a scrap of another dictionary line', () => {
    const lines = [
      ...Object.entries(WORDS).map(([word, row]) => ['words.json', word, row.g || '']),
      ...EXTRA.flatMap((row) => row[2].map((text) => ['reference-extra.json', row[0], text])),
      ...SKY.map((row) => ['sky.json', row[0], row[2]]),
      ...Object.entries(DRIFT).flatMap(([name, rows]) => rows.map((r) => [name, r[0], r[2]])),
    ];
    expect(lines.length).toBeGreaterThan(50000);
    expect(lines.filter(([, , text]) => RAW_CODE.test(text) || SCRAP.test(text))).toEqual([]);
    for (const bad of ['it&#x27;ll all work out', '&nbsp;&nbsp;#1', 'to&nbsp;&nbs'])
      expect(bad).toMatch(RAW_CODE);
    for (const bad of [
      '-- honorific form of 食べる (たべる) a',
      '-- humble expression for あげる --',
    ])
      expect(bad).toMatch(SCRAP);
  });

  test('a row read another way, or of another word, stays as it is', () => {
    const rows = [
      ['金', 'きん', ['gold'], 'n3', 'row:1', 'wbig'],
      ['金', 'かね', ['gold, metal; money'], 'n4', 'row:2', 'wbig'],
      ['知らない', 'しらない', ['&nbsp;unknown'], 'n4', 'row:3', 'wbig', ['知']],
    ];
    expect(correctExtraWords(rows, CORRECTIONS)).toEqual([
      rows[0],
      ['金', 'かね', ['money'], 'n4', 'row:2', 'wbig'],
      ['知らない', 'しらない', ['unknown'], 'n4', 'row:3', 'wbig', ['知']],
    ]);
  });

  test('the lessons name a kanji by what it means in everyday words, and the kanji list itself stays as it is', () => {
    const { kanji } = json(`${corridor}data/share_alike/kanji.json`);
    const labels = Object.entries(kanjiLabels);
    expect(labels.length).toBeGreaterThan(1000);
    expect(labels.filter(([c, m]) => !kanji[c] || kanji[c].m === m || m.length > 32)).toEqual([]);
    const taught = lessonKanji(kanji);
    expect([...'氷奥競校'].map((c) => taught[c].m)).toEqual([
      'Ice',
      'Inner Part',
      'Compete',
      'School',
    ]);
    expect([taught.氷.on, kanji.氷.m]).toEqual([kanji.氷.on, 'Icicle']);
    expect(lessonKanji(kanji)).toBe(taught);
  });
});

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

/** A node that only keeps what is put into it: enough to read what a card would print. */
const node = (name, cls = '', text = '') => ({
  cls,
  dataset: {},
  inside: text ? [text] : [],
  append(...more) {
    this.inside.push(...more);
  },
  querySelector: () => null,
});
let record; // the kanji whose card is turned
const linesOfCard = vm.runInNewContext(
  corridorDeclarations(
    'modules/study-host.mjs',
    ['readingsOnce', 'kanjiReadingLines'],
    ['readingsOnce'],
  ) + '; kanjiReadingLines',
  {
    D: { kanji },
    document: { createTextNode: (text) => text },
    el: node,
    joyoOnNote: () => null,
    kanjiDisplayRecord: () => record,
    retainedKanjiRecord: () => null,
    tx: (ja, en) => en,
  },
);
/** The lines of readings on the back of a kanji's card: what each says, and its readings with their marks. */
function readingLines(id, display) {
  record = { readingsState: 'complete', ...display };
  return Array.from(linesOfCard({ id }).inside)
    .filter(({ cls }) => cls === 'review-kanji-readings')
    .map(({ inside: [label, ...rest] }) => ({
      says: label.inside[0],
      readings: rest.filter(({ cls }) => cls === 'review-kanji-reading'),
    }));
}
const plain = (reading) => reading.replace(/-/gu, '');

test('the back of every kanji card names each reading once, loses none, and has no line without a reading', () => {
  // the whole list of readings, which the card prints; kanji.json above holds only what a lesson chose from it
  const extra = JSON.parse(readFileSync(new URL('reference-extra.json', base), 'utf8'));
  let doubled = 0;
  let oneKind = 0;
  for (const [id, on, kun] of extra.kanjiReadings) {
    const kinds = [
      ['On readings · ', on],
      ['Kun readings · ', kun],
    ].filter(([, known]) => known.length);
    const lines = readingLines(id, { on, kun });
    assert.deepEqual(
      lines.map(({ says }) => says),
      kinds.map(([says]) => says),
      `${id}: a line for each kind it has, and for no other`,
    );
    for (const [i, [, known]] of kinds.entries()) {
      const shown = lines[i].readings.map(({ dataset }) => dataset.reading);
      const wanted = [...new Set(known.map(plain))];
      assert.deepEqual(
        shown.map(plain),
        wanted,
        `${id}: each reading once, in the order of the list`,
      );
      // where the list has the reading without a hyphen too, that is the one to read
      for (const one of shown)
        if (one !== plain(one)) assert(!known.includes(plain(one)), `${id}: ${one}`);
      if (wanted.length < known.length) doubled += 1;
    }
    if (kinds.length === 1) oneKind += 1;
  }
  // the data holds what is asked here (85 such lists and 429 such kanji on the day this was written); without it the walk
  // above would prove nothing
  assert(doubled > 50, `${doubled} lists have a reading in two ways of writing`);
  assert(oneKind > 400, `${oneKind} kanji have readings of one kind only`);
});

test('a reading keeps its marks when a list writes it with a hyphen', () => {
  const [{ readings }] = readingLines('日', {
    on: [],
    kun: ['な', 'な-', '-び'],
    lessonKun: ['な-'],
    officialReadings: ['な-'],
  });
  assert.deepEqual(
    readings.map(({ dataset }) => [dataset.reading, dataset.lessonSelection ?? '']),
    [
      ['な', 'true'],
      ['-び', ''],
    ],
  );
  assert(readings[0].inside.includes('*'), 'the mark of the Jōyō table');
  assert(!readings[1].inside.includes('*'));
});

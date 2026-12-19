import assert from 'node:assert/strict';
import process from 'node:process';
import vm from 'node:vm';

import { learnerGlosses } from '../prototypes/corridor/modules/word-guide.mjs';
import { resolveLivingEntry } from '../prototypes/corridor/living-world/lw-data.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

test(
  'a Living World word shows its own meaning: 朝御飯 means breakfast, not Morning',
  { timeout: 60_000 },
  () => {
    const D = {
      dict: {},
      words: { 朝御飯: { r: 'あさごはん', g: 'breakfast' } },
      kanji: { 朝: { m: 'Morning', on: ['チョウ'], kun: ['あさ'], rad: '月' } },
      radInfo: {},
      strokes: {},
    };
    const source = corridorDeclarations('corridor.js', [
      'kanjiReferenceIndexFor',
      'kanjiReferenceIndex',
      'kanjiReferenceRows',
      'livingWorldHost',
    ]);
    const host = vm.runInNewContext(`${source}\nlivingWorldHost();`, {
      D,
      learnerGlosses,
      findExamples: () => [],
      S: { srs: {}, stack: [] },
      tx: (ja, en) => en,
    });
    const word = host.getWord('朝御飯');
    const entry = resolveLivingEntry('朝御飯', host);

    assert.equal(word.reading, 'あさごはん');
    assert.deepEqual(
      { dictionaryMeaning: word.meaning, roomMeaning: entry.meaning },
      { dictionaryMeaning: 'breakfast', roomMeaning: 'breakfast' },
      'The word meaning must not fall back to the first kanji’s meaning',
    );
  },
);

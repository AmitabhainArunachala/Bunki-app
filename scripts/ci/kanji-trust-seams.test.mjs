import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
test('K04, K05 and K08 read their current modules and keep every negative control', () => {
  const source = readFileSync('prototypes/corridor/tools/test-kanji-trust.mjs', 'utf8');
  for (const n of [
    'modules/worlds.mjs',
    'modules/study-host.mjs',
    'BunkiReferenceCore: core',
    'picked.length, names.size',
    'if (!failures.length) failed += 1',
    'if (words.length < 4) break;',
    'kdxFrequencyHits',
    'kanjiFinderUniverse',
    'lessonLaneIds',
  ])
    assert.ok(source.includes(n), n);
});

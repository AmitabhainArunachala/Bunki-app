import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { readAuthoredCorridor } from '../../prototypes/corridor/tools/authored-corridor-source.mjs';

test('K04, K05 and K08 read their current modules and keep every negative control', () => {
  const source = readFileSync('prototypes/corridor/tools/test-kanji-trust.mjs', 'utf8');
  // The checker now follows imports. Require the live graph to reach both modules
  // and to supply the declarations that the finder and planner controls mutate.
  const authored = readAuthoredCorridor('prototypes/corridor');
  for (const path of ['modules/worlds.mjs', 'modules/study-host.mjs'])
    assert.ok(
      authored.files.some((file) => file.path === path),
      path,
    );
  for (const name of [
    'kkldNumberGlyphs',
    'kdxFrequencyHits',
    'kdxGridShown',
    'lessonLaneIds',
    'lessonPlan',
  ])
    assert.ok(authored.source.includes(`function ${name}(`), name);
  for (const n of [
    'readAuthoredCorridor(CORRIDOR).source',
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

import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
test('adapter tests load split production modules and check full-sized groups', () => {
  const text = readFileSync('prototypes/corridor/tools/test-kanji-next-reference-ui.mjs', 'utf8');
  for (const part of [
    'worlds',
    'dictionary',
    'kanji-indexes',
    'radicalIndexFor',
    'radicalDestination',
    'kanken',
    '220',
    '531',
    '㙊',
    'assertRetained',
    'assertClassical',
    'assertMeaningSearch',
  ])
    assert.ok(text.includes(part), part);
  const other = readFileSync('prototypes/corridor/tools/test-visual-handover-fixes.mjs', 'utf8');
  for (const part of [
    'modules/worlds.mjs',
    'radicalIndexFor',
    'radicalDestination',
    'sharedStudyActive',
    'assert.throws',
    'truthfulFamily',
  ])
    assert.ok(other.includes(part), part);
});

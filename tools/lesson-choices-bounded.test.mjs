/* global URL, process */
// Exercise the actual lesson functions with synthetic catalogues and a bounded RNG.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const src = readFileSync(
  new URL('../prototypes/corridor/modules/study-host.mjs', import.meta.url),
  'utf8',
);
const functions = ['lessonLaneIds', 'lessonGloss', 'lessonChoices'].map((name) => {
  const start = src.indexOf('function ' + name + '(');
  const end = src.indexOf('\n}', start);
  assert.ok(start >= 0 && end > start, 'missing ' + name);
  return src.slice(start, end + 2);
});
const script = new vm.Script(['"use strict";', ...functions, 'lessonChoices(run)'].join('\n'));
function exercise(kind, values, roll, alreadySeenIds = false) {
  const correct = 'sea';
  const entries = [['海', correct], ...values.map((meaning, i) => ['id-' + i, meaning])];
  const ids = Object.freeze([
    ...entries.map((row) => row[0]),
    ...(alreadySeenIds ? ['海', 'id-0', 'id-0'] : []),
  ]);
  const level = kind === 'word' ? 'N3' : '8級';
  const wordLane = kind === 'word';
  const laneMembers = () => ({ [wordLane ? 'jlpt' : 'kanken']: { [level]: ids } });
  const lookupTable = Object.freeze(
    Object.fromEntries(
      entries.map(([id, m]) => [
        id,
        Object.freeze({ m: wordLane ? Object.freeze([m, 'second sense']) : m }),
      ]),
    ),
  );
  const lookup = (id) => {
    assert.ok(wordLane);
    return lookupTable[id];
  };
  const D = Object.freeze({ kanji: wordLane ? Object.freeze({}) : lookupTable });
  const run = Object.freeze({
    kind,
    lvl: level,
    words: Object.freeze(['id-0', '海']),
    ix: 1,
    picked: null,
    correct: 7,
    results: Object.freeze([1]),
  });
  const allowed = new Set(values.filter((v) => typeof v === 'string' && v.trim() && v !== correct));
  const choices = Math.min(allowed.size, 3);
  const cap = ids.filter((id) => id !== '海').length + choices;
  let calls = 0;
  const math = Object.create(Math);
  math.random = () => {
    if (++calls > cap) throw new Error('lesson exceeded bounded draw count ' + cap);
    return roll;
  };
  const { right, opts } = script.runInNewContext(
    { run, laneMembers, lookup, D, Math: math },
    { timeout: 500 },
  );
  assert.ok(Array.isArray(opts));
  assert.equal(right, correct);
  assert.equal(opts.length, choices + 1);
  assert.equal(opts.filter((value) => value === right).length, 1);
  assert.equal(new Set(opts).size, opts.length);
  for (const other of opts)
    assert.ok(other === right || allowed.has(other), 'no blank, invented or foreign answers');
  assert.equal(run.correct, 7);
  assert.equal(run.picked, null);
  assert.deepEqual(run.results, [1]);
  return [...opts];
}
for (const kind of ['word', 'kanji']) {
  for (const [name, values] of [
    ['singleton', []],
    ['zero usable alternatives', ['sea', 'sea', '', null, '   ']],
    ['one usable alternative', ['sea', 'sky', 'sky', null]],
    ['two usable alternatives', ['sky', 'moon', 'sky', 'sea', '']],
    ['many genuine answers', ['sky', 'moon', 'sun', 'cloud', 'rain', 'snow']],
    [
      'duplicates and blanks before the last usable entry',
      [...Array(32).fill('sea'), '', null, 'sky', 'sky', 'moon', 'sun'],
    ],
  ]) {
    test(kind + ' · ' + name + ' with constant randomness terminates and grades nothing', () => {
      for (const n of [0, 0.5, 0.9999999]) exercise(kind, values, n);
    });
  }
  test(kind + ' · repeated IDs and a repeated question are not extra choices', () => {
    exercise(kind, ['water', 'moon'], 0, true);
  });
  test(kind + ' · distractor sampling and correct position vary across the full pool', () => {
    const values = ['sky', 'moon', 'sun', 'water', 'river', 'rain', 'star'];
    const batches = [0, 0.2, 0.4, 0.55, 0.7, 0.8, 0.999999].map((n) => exercise(kind, values, n));
    assert.ok(new Set(batches.map((a) => a.indexOf('sea'))).size > 1);
    const sampled = batches.map((a) =>
      a
        .filter((x) => x !== 'sea')
        .sort()
        .join(','),
    );
    assert.ok(new Set(sampled).size > 1);
    assert.ok(batches.some((a) => a.includes('star')));
  });
}

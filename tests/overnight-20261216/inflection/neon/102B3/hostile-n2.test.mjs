import test from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const mod = await import(pathToFileURL(resolve(process.cwd(), 'prototypes/corridor/contracts/learner-projection/projection.mjs')).href);
const { project } = mod;

test('NIGHT-102B3 hostile: exact 7 exports preserved and omitted revlog unchanged', () => {
  assert.deepEqual(Object.keys(mod).sort(), [
    'CONCERNS',
    'FEEDBACK_CHANNELS',
    'OBSERVATION_KINDS',
    'ProjectionError',
    'RETRIEVAL_KINDS',
    'parseObservation',
    'project',
  ]);
  const noRev = project({ events: [], sources: [] });
  assert.equal('revlog' in noRev.evidence, false);
});

test('NIGHT-102B3 hostile: descriptor, empty case, Object.keys, and JSON exact parity', () => {
  const cleanLog = [
    [1000, '市場|しじょう', 1, 0, 0, 0, 0, 0, 0, 0],
    [1000, '市場|しじょう', 3, 1, 2, 3, 4, 5, 6, 7, 'extra11', { nested: { flag: true } }],
    [2000, '市場|しじょう', 0, 0], // valid Undo of index 0
  ];
  const out = project({ revlog: cleanLog });
  const rev = out.evidence.revlog;
  assert.deepEqual(Object.keys(rev), ['rows', 'misses', 'revokedIndices']);
  const desc = Object.getOwnPropertyDescriptor(rev, 'skippedIndices');
  assert.ok(desc);
  assert.equal(desc.enumerable, false);
  assert.equal(desc.writable, false);
  assert.equal(desc.configurable, false);
  assert.equal(typeof desc.get, 'undefined');
  assert.equal(Object.isFrozen(rev.skippedIndices), true);
  assert.deepEqual(rev.skippedIndices, []);
  assert.deepEqual(rev.revokedIndices, [0]);
  assert.equal(rev.rows.length, 1);
  assert.equal(rev.rows[0].index, 1);
  assert.equal(rev.misses.length, 0);
  // JSON output must not contain skippedIndices
  assert.equal(JSON.stringify(rev).includes('skippedIndices'), false);
});

test('NIGHT-102B3 hostile: exhaustive malformed/duplicate/wrong-key/future/self Undo indices recorded once in order', () => {
  const nestedMeta = { tag: 'original' };
  const revlog = [
    [100, 'k1', 1, 0, 0, 0, 0, 0, 0, 0, 'x', nestedMeta], // 0: valid grade (will be revoked by 12)
    null,                                 // 1: non-row
    undefined,                            // 2: non-row
    {},                                   // 3: non-array
    [],                                   // 4: short
    [100, 'k1'],                          // 5: len < 3
    [Number.NaN, 'k1', 3],                // 6: NaN ts
    [Infinity, 'k1', 3],                  // 7: Infinity ts
    [100, '', 3],                         // 8: blank key
    [100, '   ', 3],                      // 9: whitespace key
    [100, 'k1', -1],                      // 10: rating < 0
    [100, 'k1', 5],                       // 11: rating > 4
    [101, 'k1', 0, 0],                    // 12: VALID Undo of 0 (NOT skipped!)
    [102, 'k1', 0, 0],                    // 13: duplicate Undo of already-revoked 0
    [103, 'k1', 0],                       // 14: short Undo
    [104, 'k1', 0, 0, 'extra'],           // 15: long Undo
    [105, 'k1', 0, 0.5],                  // 16: non-integer target
    [106, 'k1', 0, -1],                   // 17: negative target
    [107, 'k1', 0, 18],                   // 18: self target
    [108, 'k1', 0, 22],                   // 19: future target
    [109, 'k1', 0, 1],                    // 20: target points to invalid row
    [110, 'k1', 0, 12],                   // 21: target points to Undo row
    [111, 'k2', 1, 0, 0, 0, 0, 0, 0, 0],  // 22: valid surviving miss (NOT skipped!)
    [112, 'k1', 0, 22],                   // 23: wrong-key Undo of 22
    [113, 'k1', 2.5],                     // 24: non-integer rating
  ];
  const out = project({ revlog });
  // Mutate caller input & verify caller input was NOT frozen and projected copy is isolated!
  assert.equal(Object.isFrozen(revlog), false);
  assert.equal(Object.isFrozen(nestedMeta), false);
  nestedMeta.tag = 'mutated';
  revlog.push([999, 'k3', 1]);

  assert.deepEqual(out.evidence.revlog.skippedIndices, [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 23, 24,
  ]);
  assert.deepEqual(out.evidence.revlog.revokedIndices, [0]);
  assert.equal(out.evidence.revlog.rows.length, 1);
  assert.equal(out.evidence.revlog.rows[0].index, 22);
  assert.equal(out.evidence.revlog.misses.length, 1);
});

test('NIGHT-102B3 hostile: linear-time scale check on 20,000 mixed rows', () => {
  const big = [];
  for (let i = 0; i < 10000; i += 1) {
    big.push([1000 + i, `k${i % 50}`, (i % 4) + 1]);
    if (i % 5 === 0) big.push([1000 + i, `k${i % 50}`, 0, big.length - 1]); // valid undo
    else if (i % 5 === 1) big.push([1000 + i, `k${i % 50}`, 0, big.length + 5]); // bad future undo
  }
  const t0 = performance.now();
  const out = project({ revlog: big });
  const elapsedMs = performance.now() - t0;
  assert.equal(out.evidence.revlog.revokedIndices.length, 2000);
  assert.equal(out.evidence.revlog.skippedIndices.length, 2000);
  assert.equal(out.evidence.revlog.rows.length, 8000);
  assert.ok(elapsedMs < 2000, `expected fast linear pass, took ${elapsedMs.toFixed(1)}ms`);
});

/**
 * NIGHT-102R2 Suite 2 (for NIGHT-102B3): Projection `evidence.revlog.skippedIndices` Diagnostic Control.
 *
 * Uses only the existing four-file learner-projection graph (resolves from process.cwd() on full
 * tree and minimal sandbox).
 *   - Preserves exact 7 G12 exports and full original no-revlog `project({ events, sources })` shape.
 *   - Preserves all 102B2 behavior (`rows`, `misses`, `revokedIndices`, valid 10/12-field grades,
 *     valid 4-field Undo, mutable caller isolation).
 *   - Requires a frozen `evidence.revlog.skippedIndices` array in ascending original order listing
 *     every invalid or duplicate input row ignored by the projection: wrong-key Undo, out-of-range
 *     Undo, forward Undo, non-grade-target Undo, duplicate Undo, short/malformed Undo, malformed
 *     grade prefix, and non-row entries — while leaving valid misses unaffected.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const proj = await import(pathToFileURL(resolve(ROOT, 'prototypes/corridor/contracts/learner-projection/projection.mjs')).href);

const EXPECTED_EXPORTS = [
  'CONCERNS',
  'FEEDBACK_CHANNELS',
  'OBSERVATION_KINDS',
  'ProjectionError',
  'RETRIEVAL_KINDS',
  'parseObservation',
  'project',
];

test('GREEN CONTROL: exact 7 G12 exports and omitted-revlog parity remain untouched', () => {
  assert.deepEqual(Object.keys(proj).sort(), EXPECTED_EXPORTS);
  const out = proj.project({ events: [], sources: [] });
  assert.deepEqual(Object.keys(out).sort(), ['estimates', 'evidence', 'knowledge', 'live']);
  assert.equal('revlog' in out.evidence, false, 'omitted revlog must not add evidence.revlog');
});

test('NIGHT-102B3 RED ON 21d6901e: valid 10/12-field grades and 4-field Undo report empty frozen skippedIndices', () => {
  const t = 1765843200000;
  const revlog = [
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],                           // 0: valid 10-field miss
    [t + 1000, 'word:意識', 1, 0, 0, 5, 0, 1, 0.5, 1, 1, 1200],             // 1: valid 12-field HOST miss
    [t + 2000, 'word:着実', 0, 0],                                          // 2: valid 4-field Undo of index 0
  ];
  const before = JSON.stringify(revlog);
  const out = proj.project({ revlog });
  assert.equal(JSON.stringify(revlog), before, 'caller input must remain unmutated');
  assert.equal(Object.isFrozen(revlog), false, 'caller input must not be frozen');
  assert.deepEqual(out.evidence.revlog.revokedIndices, [0]);
  assert.deepEqual(out.evidence.revlog.misses.map((m) => m.key), ['word:意識']);
  assert.ok(Array.isArray(out.evidence.revlog.skippedIndices), 'evidence.revlog.skippedIndices must be an array');
  assert.ok(Object.isFrozen(out.evidence.revlog.skippedIndices), 'skippedIndices must be frozen');
  assert.deepEqual(out.evidence.revlog.skippedIndices, []);
});

test('NIGHT-102B3 RED ON 21d6901e: every ignored invalid/duplicate Undo, malformed grade, and non-row is recorded in frozen skippedIndices in original order', () => {
  const t = 1765843200000;
  const revlog = [
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],      // 0: valid miss (will be revoked by 1)
    [t + 1000, 'word:着実', 0, 0],                     // 1: valid Undo of 0
    [t + 2000, 'word:着実', 0, 0],                     // 2: SKIP duplicate Undo of 0
    [t + 3000, 'word:別語', 0, 0],                     // 3: SKIP wrong-key Undo
    [t + 4000, 'word:着実', 0, 99],                    // 4: SKIP out-of-range Undo
    [t + 5000, 'word:着実', 0, 11],                    // 5: SKIP forward Undo (targets future index 11)
    [t + 6000, 'word:着実', 0, 1],                     // 6: SKIP Undo targeting non-grade Undo row 1
    [t + 7000, 'word:着実', 0],                        // 7: SKIP short 3-field Undo
    [t + 8000, 'word:着実', 0, 0, 'extra'],            // 8: SKIP 5-field Undo
    [Number.NaN, 'word:悪', 1, 0, 0, 5, 0, 1, 0, 1, 1, 1], // 9: SKIP non-finite timestamp
    'not-a-row',                                       // 10: SKIP non-row entry
    [t + 11000, 'word:意識', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // 11: valid unrelated miss (must survive!)
    [t + 12000, '', 1, 2, 1, 0.8, 1, 2, 0.2, 3],       // 12: SKIP empty key
    [t + 13000, 'word:壊', 99, 2, 1, 0.8, 1, 2, 0.2, 3], // 13: SKIP invalid rating 99
  ];
  const out = proj.project({ revlog });
  assert.deepEqual(out.evidence.revlog.revokedIndices, [0]);
  assert.deepEqual(out.evidence.revlog.misses.map((m) => m.key), ['word:意識'], 'valid unrelated miss must survive');
  assert.ok(Array.isArray(out.evidence.revlog.skippedIndices) && Object.isFrozen(out.evidence.revlog.skippedIndices));
  assert.deepEqual(
    out.evidence.revlog.skippedIndices,
    [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13],
    'skippedIndices must list every ignored invalid/duplicate row in ascending original order',
  );
});

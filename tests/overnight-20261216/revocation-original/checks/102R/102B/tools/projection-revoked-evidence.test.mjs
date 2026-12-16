/**
 * NIGHT-102B Module-Level Judge (authored under NIGHT-102R, zero HOST scope required).
 *
 * Tests read-only revocation-aware evidence projection directly on
 * `prototypes/corridor/contracts/learner-projection/projection.mjs`.
 *
 * Contract required from `projection.mjs`:
 *   export function projectSurvivingRevlog(revlog = [])
 *   Input: append-only corridor `revlog` array where:
 *     - Grade row at index `i`: [ts, key, rating, ...] with rating >= 1 (1 = Again/miss)
 *     - Revocation (Undo) row:  [ts, key, 0, targetIndex] revoking the earlier grade row at targetIndex
 *   Returns frozen:
 *     {
 *       rows: ReadonlyArray<{ index: number, at: number, key: string, rating: number, row: ReadonlyArray }>,
 *       misses: ReadonlyArray<{ index: number, at: number, key: string, row: ReadonlyArray }>,
 *       revokedIndices: ReadonlyArray<number>,
 *     }
 *   Invariants:
 *     - Pure & read-only: never mutates input `revlog` or rows.
 *     - Revoking sole 着実 miss removes it from `rows` and `misses`.
 *     - Unrevoked miss survives.
 *     - Revoking 2nd of 2 misses preserves the 1st earlier valid miss.
 *     - Out-of-bounds, negative, mismatched-key, future-index, or non-grade revocation targets
 *       are ignored safely without dropping valid rows.
 *     - Existing `project({ events, sources })` contract remains intact.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const projection = await import(
  pathToFileURL(resolve(ROOT, 'prototypes/corridor/contracts/learner-projection/projection.mjs')).href
);

test('GREEN CONTROL: existing G12 project({events, sources}) read model stays intact', () => {
  const res = projection.project({
    events: [
      {
        id: 'obs-1',
        kind: 'lookup',
        entry: 'entry:1307550:市場|しじょう',
        modality: 'reading-recognition',
        assistance: 'none',
        source: { surface: 'reader', at: 1000, sourceId: 'global-voices-2026-07-28-65374' },
      },
    ],
    sources: [{ sourceId: 'global-voices-2026-07-28-65374', coverage: { covered: 1, of: 10 } }],
  });
  assert.deepEqual(res.knowledge.entries, ['entry:1307550:市場|しじょう']);
  assert.equal(res.knowledge.friction['entry:1307550:市場|しじょう'], 1);
  assert.equal(res.evidence.rows.length, 0, 'lookup alone must never create a retrieval evidence row');
});

test('NIGHT-102B RED ON BASE: revoking sole 着実 miss removes it from surviving rows and misses', () => {
  assert.equal(
    typeof projection.projectSurvivingRevlog,
    'function',
    'projection.mjs must export projectSurvivingRevlog',
  );

  const t = 1765843200000;
  const revlog = Object.freeze([
    Object.freeze([t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3]),
    Object.freeze([t + 1000, 'word:着実', 0, 0]),
  ]);

  const out = projection.projectSurvivingRevlog(revlog);
  assert.equal(out.rows.length, 0, 'revoked sole review must leave zero surviving rows');
  assert.equal(out.misses.length, 0, 'revoked sole miss must leave zero surviving misses');
  assert.deepEqual([...out.revokedIndices], [0]);
  assert.equal(revlog.length, 2, 'input revlog must never be mutated');
});

test('NIGHT-102B: unrevoked miss survives; undoing 2nd of 2 misses preserves 1st valid miss', () => {
  assert.equal(typeof projection.projectSurvivingRevlog, 'function');

  const t = 1765843200000;
  const revlog = [
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
    [t + 60_000, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
    [t + 61_000, 'word:着実', 0, 1], // undo ONLY the 2nd miss
    [t + 120_000, 'word:意識', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // unrevoked control
    [t + 180_000, 'word:組織', 3, 2, 1, 0.8, 1, 2, 0.2, 3], // rating 3 = Good, not a miss
  ];

  const out = projection.projectSurvivingRevlog(revlog);
  assert.deepEqual(
    out.misses.map((m) => [m.index, m.key]),
    [
      [0, 'word:着実'],
      [3, 'word:意識'],
    ],
    '1st 着実 miss and unrevoked 意識 miss must both survive; 2nd 着実 miss revoked; Good grade not a miss',
  );
  assert.deepEqual(
    out.rows.map((r) => [r.index, r.key, r.rating]),
    [
      [0, 'word:着実', 1],
      [3, 'word:意識', 1],
      [4, 'word:組織', 3],
    ],
  );
  assert.deepEqual([...out.revokedIndices], [1]);
});

test('NIGHT-102B: malformed, out-of-bounds, mismatched-key, future-target, and duplicate revocations fail safe', () => {
  assert.equal(typeof projection.projectSurvivingRevlog, 'function');

  const t = 1765843200000;
  const revlog = [
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
    [t + 1000, 'word:別語', 0, 0], // mismatched key -> must NOT revoke word:着実
    [t + 2000, 'word:着実', 0, 99], // out-of-bounds -> ignore
    [t + 3000, 'word:着実', 0, -1], // negative -> ignore
    [t + 4000, 'word:着実', 0, 5], // future target -> ignore
    [t + 5000, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // index 5
    [t + 6000, 'word:着実', 0, 5], // valid undo of index 5
    [t + 7000, 'word:着実', 0, 5], // duplicate undo of index 5 -> idempotent
    null,
    [],
  ];

  const out = projection.projectSurvivingRevlog(revlog);
  assert.deepEqual(
    out.misses.map((m) => [m.index, m.key]),
    [[0, 'word:着実']],
    'only valid matching-key prior-index revocation removes index 5; index 0 stays intact',
  );

  // red-kimi + glm-5.4 edge case: re-miss AFTER earlier revocation stays active, and multi-undo uses original indices
  const multi = Object.freeze([
    Object.freeze([t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3]), // 0: revoked by 1
    Object.freeze([t + 1, 'word:着実', 0, 0]),                    // 1: undo 0
    Object.freeze([t + 2, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3]), // 2: re-miss AFTER revocation -> survives!
    Object.freeze([t + 2, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3]), // 3: same ts, revoked by 4
    Object.freeze([t + 3, 'word:着実', 0, 3]),                    // 4: undo original index 3
  ]);
  const outMulti = projection.projectSurvivingRevlog(multi);
  assert.deepEqual(
    outMulti.misses.map((m) => [m.index, m.key]),
    [[2, 'word:着実']],
    're-miss at original index 2 survives while original indices 0 and 3 are revoked',
  );
  assert.deepEqual([...outMulti.revokedIndices].sort((a, b) => a - b), [0, 3]);
});

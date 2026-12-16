/**
 * NIGHT-102B Companion Module-Level Judge v2 (authored under NIGHT-102R/102B-v2; zero HOST scope).
 *
 * Preserves the unmodified G12 exact 7-export contract on
 * `prototypes/corridor/contracts/learner-projection/projection.mjs` by projecting revocation-aware
 * revlog evidence through the existing `project({ events, sources, revlog })` entry point:
 *
 *   - When `revlog` is omitted (`undefined`), `project({ events, sources })` and `project()` return
 *     the EXACT legacy 4-concern shape (`evidence: { rows, coverage }` with NO `evidence.revlog` key).
 *   - When `revlog` is supplied (an array), `project({ events, sources, revlog })` / `project({ revlog })`
 *     keeps the exact 4 top-level concerns (`knowledge`, `live`, `evidence`, `estimates`) and attaches a
 *     deeply frozen `evidence.revlog`:
 *       {
 *         rows: ReadonlyArray<{ index: number, at: number, key: string, rating: number, row: ReadonlyArray }>,
 *         misses: ReadonlyArray<{ index: number, at: number, key: string, row: ReadonlyArray }>,
 *         revokedIndices: ReadonlyArray<number>,
 *       }
 *   - Revlog row semantics:
 *     - Grade row at original index `i`: `[ts, key, rating, ...]` with finite number `ts`, non-empty
 *       string `key`, integer `rating` in 1..4 (`rating === 1` is Again / miss).
 *     - Undo / revocation row at index `i`: `[ts, key, 0, targetIndex]` with finite number `ts`,
 *       non-empty string `key`, integer `targetIndex` with `0 <= targetIndex < i` referencing an
 *       earlier non-revoked grade row with the SAME `key`.
 *     - Malformed, short, non-array, non-finite, empty-key, negative, out-of-bounds, self-targeted,
 *       future-targeted, non-grade-targeted, wrong-key, or duplicate Undo rows are ignored safely.
 *     - Pure & read-only: input `revlog` and nested rows are never mutated; surviving rows preserve
 *       original indices and order (including shared timestamps and target index 0).
 *     - Export surface remains EXACTLY the 7 G12 exports (no extra export, no side channel).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const projection = await import(
  pathToFileURL(resolve(ROOT, 'prototypes/corridor/contracts/learner-projection/projection.mjs')).href
);

const EXPECTED_G12_EXPORTS = [
  'CONCERNS',
  'FEEDBACK_CHANNELS',
  'OBSERVATION_KINDS',
  'ProjectionError',
  'RETRIEVAL_KINDS',
  'parseObservation',
  'project',
];

function deepFreeze(v) {
  if (v && typeof v === 'object') {
    Object.values(v).forEach(deepFreeze);
    Object.freeze(v);
  }
  return v;
}

test('GREEN CONTROL: exact G12 export surface and legacy project({events, sources}) output remain unchanged when revlog is omitted', () => {
  assert.deepEqual(
    Object.keys(projection).sort(),
    EXPECTED_G12_EXPORTS,
    'projection.mjs must preserve the exact 7-symbol G12 export surface (no extra exports)',
  );

  const empty = projection.project();
  assert.deepEqual(Object.keys(empty).sort(), ['estimates', 'evidence', 'knowledge', 'live']);
  assert.deepEqual(Object.keys(empty.evidence).sort(), ['coverage', 'rows']);
  assert.equal('revlog' in empty.evidence, false, 'evidence.revlog must NOT appear when revlog is omitted');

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
  assert.deepEqual(Object.keys(res).sort(), ['estimates', 'evidence', 'knowledge', 'live']);
  assert.deepEqual(Object.keys(res.evidence).sort(), ['coverage', 'rows']);
  assert.equal('revlog' in res.evidence, false, 'legacy call without revlog must stay byte-identical');
  assert.deepEqual(res.knowledge.entries, ['entry:1307550:市場|しじょう']);
  assert.equal(res.knowledge.friction['entry:1307550:市場|しじょう'], 1);
  assert.equal(res.evidence.rows.length, 0);
});

test('NIGHT-102B-v2 RED ON BASE: revoking sole 着実 miss at index 0 clears rows and misses without mutating input', () => {
  const t = 1765843200000;
  const revlog = deepFreeze([
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
    [t + 1000, 'word:着実', 0, 0],
  ]);
  const snapshotBefore = JSON.stringify(revlog);

  const projected = projection.project({ revlog });
  assert.deepEqual(Object.keys(projected).sort(), ['estimates', 'evidence', 'knowledge', 'live']);
  assert.ok(
    projected.evidence && projected.evidence.revlog && typeof projected.evidence.revlog === 'object',
    'project({ revlog }) must expose evidence.revlog when revlog is supplied',
  );
  const out = projected.evidence.revlog;
  assert.deepEqual(Object.keys(out).sort(), ['misses', 'revokedIndices', 'rows']);
  assert.equal(out.rows.length, 0, 'revoking sole review at index 0 leaves zero surviving rows');
  assert.equal(out.misses.length, 0, 'revoking sole miss at index 0 leaves zero surviving misses');
  assert.deepEqual([...out.revokedIndices], [0], 'matching index 0 must be recorded in revokedIndices');
  assert.ok(Object.isFrozen(out) && Object.isFrozen(out.rows) && Object.isFrozen(out.misses) && Object.isFrozen(out.revokedIndices));
  assert.equal(JSON.stringify(revlog), snapshotBefore, 'input revlog must never be mutated');
  assert.ok(
    !JSON.stringify(projected.evidence).includes('"value"') && !/estimate/iu.test(JSON.stringify(projected.evidence)),
    'G12 invariant: evidence concern carries no estimate or "value" key',
  );

  // Explicit empty revlog array returns empty frozen structure
  const emptyProjected = projection.project({ revlog: [] });
  assert.deepEqual(emptyProjected.evidence.revlog, { rows: [], misses: [], revokedIndices: [] });
});

test('NIGHT-102B-v2: unrevoked miss survives, undoing 2nd of 2 preserves 1st, and coexists with G12 events/sources', () => {
  const t = 1765843200000;
  const revlog = deepFreeze([
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
    [t + 60_000, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3],
    [t + 61_000, 'word:着実', 0, 1], // undo ONLY index 1
    [t + 120_000, 'word:意識', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // unrevoked control
    [t + 180_000, 'word:組織', 3, 2, 1, 0.8, 1, 2, 0.2, 3], // rating 3 = Good, not a miss
  ]);

  const projected = projection.project({
    events: [
      {
        id: 'obs-coexist-1',
        kind: 'exposure',
        entry: 'entry:1307550:市場|しじょう',
        modality: 'reading-recognition',
        assistance: 'none',
        source: { surface: 'reader', at: t, sourceId: 'src-1' },
      },
    ],
    sources: [{ sourceId: 'src-1', coverage: { covered: 2, of: 5 } }],
    revlog,
  });

  // Legacy concerns remain exact
  assert.deepEqual(projected.knowledge.entries, ['entry:1307550:市場|しじょう']);
  assert.deepEqual(projected.evidence.rows, []);
  assert.deepEqual(projected.evidence.coverage, { 'src-1': { covered: 2, of: 5, declared: '2/5' } });

  const out = projected.evidence.revlog;
  assert.ok(out, 'evidence.revlog must be present when revlog is supplied');
  assert.deepEqual(
    out.misses.map((m) => [m.index, m.at, m.key]),
    [
      [0, t, 'word:着実'],
      [3, t + 120_000, 'word:意識'],
    ],
  );
  assert.deepEqual(
    out.rows.map((r) => [r.index, r.at, r.key, r.rating]),
    [
      [0, t, 'word:着実', 1],
      [3, t + 120_000, 'word:意識', 1],
      [4, t + 180_000, 'word:組織', 3],
    ],
  );
  assert.deepEqual(out.rows[0].row, revlog[0]);
  assert.notEqual(out.rows[0].row, revlog[0], 'returned row copies must be isolated from caller references');
  assert.ok(Object.isFrozen(out.rows[0]) && Object.isFrozen(out.rows[0].row));
  assert.deepEqual([...out.revokedIndices], [1]);
});

test('NIGHT-102B-v2: malformed, future, self, non-grade, duplicate, wrong-key, and shared-timestamp controls', () => {
  const t = 1765843200000;
  const revlog = deepFreeze([
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // 0: valid miss
    [t + 1000, 'word:別語', 0, 0],                // 1: wrong key -> must NOT revoke index 0
    [t + 2000, 'word:着実', 0, 99],               // 2: out-of-bounds -> ignore
    [t + 3000, 'word:着実', 0, -1],               // 3: negative -> ignore
    [t + 3500, 'word:着実', 0, 4],                // 4: self-target -> ignore
    [t + 4000, 'word:着実', 0, 7],                // 5: future target -> ignore
    [t + 4500, 'word:着実', 0, 1],                // 6: non-grade target (targets Undo row 1) -> ignore
    [t + 5000, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // 7: valid miss
    [t + 6000, 'word:着実', 0, 7],                // 8: valid undo of index 7
    [t + 7000, 'word:着実', 0, 7],                // 9: duplicate undo of index 7 -> idempotent
    [t + 7500, 'word:着実', 0, 0.5],              // 10: non-integer target -> ignore
    [t + 7600, 'word:着実', 0],                   // 11: short undo missing target -> ignore
    [Number.NaN, 'word:着実', 0, 0],              // 12: non-finite ts -> ignore
    [t + 7700, '', 0, 0],                         // 13: empty key -> ignore
    [t + 7800, 'word:着実', 5, 2],                // 14: out-of-range rating -> ignore
    null,                                         // 15: null row -> ignore
    [],                                           // 16: empty row -> ignore
    'bad-row',                                    // 17: primitive row -> ignore
  ]);

  const out = projection.project({ revlog }).evidence.revlog;
  assert.ok(out, 'evidence.revlog must be present');
  assert.deepEqual(
    out.misses.map((m) => [m.index, m.key]),
    [[0, 'word:着実']],
    'only valid matching-key prior-index revocation removes index 7; index 0 stays intact',
  );
  assert.deepEqual([...out.revokedIndices], [7], 'duplicate and invalid undos must not duplicate or corrupt revokedIndices');

  // Shared timestamp + index 0 + re-miss after revocation
  const shared = deepFreeze([
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // 0: shared ts t -> revoked by index 2
    [t, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // 1: shared ts t -> MUST survive!
    [t, 'word:着実', 0, 0],                       // 2: shared ts t undo of index 0
    [t + 2, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // 3: shared ts t+2 -> survives!
    [t + 2, 'word:着実', 1, 2, 1, 0.8, 1, 2, 0.2, 3], // 4: shared ts t+2 -> revoked by index 5
    [t + 3, 'word:着実', 0, 4],                   // 5: undo original index 4
  ]);
  const outShared = projection.project({ revlog: shared }).evidence.revlog;
  assert.deepEqual(
    outShared.misses.map((m) => [m.index, m.at, m.key]),
    [
      [1, t, 'word:着実'],
      [3, t + 2, 'word:着実'],
    ],
    'shared timestamps must disambiguate strictly by original index (index 0 revoked -> index 1 survives; index 4 revoked -> index 3 survives)',
  );
  assert.deepEqual([...outShared.revokedIndices].sort((a, b) => a - b), [0, 4]);
});

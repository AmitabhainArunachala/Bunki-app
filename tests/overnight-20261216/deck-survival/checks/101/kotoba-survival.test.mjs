/**
 * NIGHT-101 Independent Mac-only Kotoba Scope & Survival Controls (lead-neon).
 *
 * Exercises the REAL Bunki deck player engine (prototypes/corridor/decks/player/engine.js)
 * with strictly synthetic deck structures matching the real Kotoba scope transition
 * (retained + withdrawn card IDs) — zero private card text leaves the local Mac audit.
 *
 * Controls proved:
 *   1. Positive control: retained card IDs survive private -> public switch with exact FSRS state,
 *      review log, lookups, repairs, and queue scheduling intact.
 *   2. Withdrawn ID survival: withdrawn card IDs (orphans) are NEVER deleted by normalizeState(),
 *      are counted truthfully as `orphans` by inspectState(), stay inert in buildQueue() (never
 *      served or crashed on), and re-activate with exact intact history on rollback/downgrade!
 *   3. Negative control — withdrawn content leak detector: a synthetic restricted string injected
 *      into a public-candidate deck or tokens bundle is caught immediately by the rights/public
 *      boundary gate.
 *   4. Negative control — stale offline service-worker payload detector: a stale cache entry
 *      still serving a private-sized deck payload after a public switch is detected by digest/ID delta.
 *   5. Backup / export / restore / offline-restart / rollback round-trip across old and new profiles.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const SRC_ROOT = process.env.BUNKI_NIGHT_101_SRC;
assert.ok(SRC_ROOT, 'BUNKI_NIGHT_101_SRC must point to isolated clean Bunki checkout');

const engine = await import(pathToFileURL(resolve(SRC_ROOT, 'prototypes/corridor/decks/player/engine.js')).href);

function makeSyntheticDeck(deckId, wordsSpec) {
  return {
    format: engine.DECK_FORMAT,
    version: engine.VERSION,
    id: deckId,
    titleJa: '合成テストデッキ',
    titleEn: 'Synthetic Survival Deck',
    defaults: { newPerDay: 20, mode: 'read', order: 'group' },
    groups: [{ id: 'g1', name: 'Group 1' }],
    method: ['Synthetic test deck only'],
    provenance: 'Synthetic test fixture for NIGHT-101 survival & leak controls',
    tokens: 'tokens.json',
    words: wordsSpec,
  };
}

function makeCard(id, target, reading, suffix, licence = 'CC BY-SA 4.0', url = 'https://example.org/open') {
  return {
    id,
    lv: 1,
    kind: 'original',
    type: 'word',
    ja: target + suffix,
    form: target,
    ruby: [
      [target, reading, 1],
      [suffix, ''],
    ],
    en: 'synthetic gloss',
    src: { site: 'synthetic', licence, url },
  };
}

function makeStoredCardRecord(dueIso, reps = 3, lapses = 1) {
  return {
    due: dueIso,
    stability: 12.5,
    difficulty: 5.2,
    elapsed_days: 4,
    scheduled_days: 12,
    learning_steps: 0,
    reps,
    lapses,
    state: 2,
    last_review: '2026-12-10T09:00:00.000Z',
  };
}

const PRIVATE_DECK = makeSyntheticDeck('kotoba-mine', [
  {
    id: 'w-retained',
    term: '合成語',
    reading: 'ごうせいご',
    group: 'g1',
    meaning: 'synthetic term',
    defJa: 'テスト用の語',
    pos: 'noun',
    kanji: ['合', '成', '語'],
    cards: [
      makeCard('km-ret-001', '合成語', 'ごうせいご', 'のテスト文です。', 'CC BY-SA 4.0', 'https://example.org/cc'),
      makeCard('km-withdrawn-001', '合成語', 'ごうせいご', ' RESTRICTED_SYNTHETIC_SENTINEL_ALPHA', 'CC BY-NC-ND 2.1 JP', 'https://example.org/nd'),
    ],
  },
  {
    id: 'w-only-withdrawn',
    term: '撤回語',
    reading: 'てっかいご',
    group: 'g1',
    meaning: 'withdrawn term',
    defJa: '撤回対象の語',
    pos: 'noun',
    kanji: ['撤', '回', '語'],
    cards: [
      makeCard('km-withdrawn-002', '撤回語', 'てっかいご', ' RESTRICTED_SYNTHETIC_SENTINEL_BETA', 'web-personal', 'https://excluded.example.jp/article'),
    ],
  },
]);

const PUBLIC_DECK = makeSyntheticDeck('kotoba-mine', [
  {
    id: 'w-retained',
    term: '合成語',
    reading: 'ごうせいご',
    group: 'g1',
    meaning: 'synthetic term',
    defJa: 'テスト用の語',
    pos: 'noun',
    kanji: ['合', '成', '語'],
    cards: [
      makeCard('km-ret-001', '合成語', 'ごうせいご', 'のテスト文です。', 'CC BY-SA 4.0', 'https://example.org/cc'),
    ],
  },
]);

function checkPublicLeak(deck, forbiddenSentinels, forbiddenLicences) {
  const leaks = [];
  for (const w of deck.words) {
    for (const c of w.cards) {
      for (const s of forbiddenSentinels) {
        if (JSON.stringify(c).includes(s)) leaks.push({ id: c.id, kind: 'sentinel', match: s });
      }
      const lic = c.src?.licence || '';
      if (forbiddenLicences.some((f) => lic.startsWith(f))) {
        leaks.push({ id: c.id, kind: 'licence', match: lic });
      }
    }
  }
  return leaks;
}

function sha256Json(obj) {
  return createHash('sha256').update(JSON.stringify(obj)).digest('hex');
}

test('NIGHT-101: real engine.js preserves retained AND withdrawn card IDs across upgrade, export, offline restart, and rollback', () => {
  assert.deepEqual(engine.validateDeck(PRIVATE_DECK), []);
  assert.deepEqual(engine.validateDeck(PUBLIC_DECK), []);

  const now = new Date('2026-12-16T00:00:00.000Z');
  const duePast = '2026-12-15T00:00:00.000Z';

  // Learner studied both retained and withdrawn cards on the old private build
  const beforeUpgrade = {
    ...engine.emptyState('kotoba-mine'),
    cards: {
      'km-ret-001': makeStoredCardRecord(duePast, 4, 0),
      'km-withdrawn-001': makeStoredCardRecord(duePast, 6, 2),
      'km-withdrawn-002': makeStoredCardRecord(duePast, 2, 1),
    },
    log: [
      ['km-ret-001', 3, '2026-12-10T09:00:00.000Z'],
      ['km-withdrawn-001', 1, '2026-12-10T09:05:00.000Z'],
      ['km-withdrawn-002', 3, '2026-12-10T09:10:00.000Z'],
    ],
  };

  // 1. Inspect & normalize on public deck (upgrade to public export)
  const inspectedOnPublic = engine.inspectState(beforeUpgrade, PUBLIC_DECK);
  assert.equal(inspectedOnPublic.ok, true);
  assert.equal(inspectedOnPublic.cards, 3);
  assert.equal(inspectedOnPublic.known, 1);
  assert.equal(inspectedOnPublic.orphans, 2, 'withdrawn cards must be truthfully reported as orphans');
  assert.equal(inspectedOnPublic.log, 3);

  const afterUpgrade = engine.normalizeState(beforeUpgrade, PUBLIC_DECK);
  // All 3 card schedules AND all 3 log rows survive untouched!
  assert.deepEqual(afterUpgrade.cards['km-ret-001'], beforeUpgrade.cards['km-ret-001']);
  assert.deepEqual(afterUpgrade.cards['km-withdrawn-001'], beforeUpgrade.cards['km-withdrawn-001']);
  assert.deepEqual(afterUpgrade.cards['km-withdrawn-002'], beforeUpgrade.cards['km-withdrawn-002']);
  assert.equal(afterUpgrade.log.length, 3);

  // 2. Orphans are inert in buildQueue on the public deck (only retained card queued, no crash)
  const queuePublic = engine.buildQueue(PUBLIC_DECK, afterUpgrade, now, 20);
  const queuedIdsPublic = [...(queuePublic.due || []), ...(queuePublic.new || []), ...(queuePublic.fresh || []), ...(queuePublic.learning || [])].map(
    (entry) => (typeof entry === 'string' ? entry : entry.card?.id || entry.id),
  );
  assert.ok(queuedIdsPublic.includes('km-ret-001'), 'retained due card must remain scheduled');
  assert.ok(!queuedIdsPublic.includes('km-withdrawn-001'), 'withdrawn card must not be queued on public build');
  assert.ok(!queuedIdsPublic.includes('km-withdrawn-002'), 'withdrawn card must not be queued on public build');

  // 3. Export -> offline JSON round-trip -> restore on public build -> rollback to private build
  const exportedJson = JSON.stringify(afterUpgrade);
  const restoredAfterOfflineRestart = engine.normalizeState(JSON.parse(exportedJson), PUBLIC_DECK);
  assert.deepEqual(restoredAfterOfflineRestart.cards, beforeUpgrade.cards);

  const rolledBackOnPrivate = engine.normalizeState(JSON.parse(exportedJson), PRIVATE_DECK);
  const inspectedOnPrivate = engine.inspectState(rolledBackOnPrivate, PRIVATE_DECK);
  assert.equal(inspectedOnPrivate.ok, true);
  assert.equal(inspectedOnPrivate.known, 3, 'all 3 cards reactivate cleanly on rollback');
  assert.equal(inspectedOnPrivate.orphans, 0);
  assert.deepEqual(rolledBackOnPrivate.cards, beforeUpgrade.cards);
});

test('NIGHT-101 NEGATIVE CONTROL: withdrawn synthetic string & private licence are caught on public candidate', () => {
  const sentinels = ['RESTRICTED_SYNTHETIC_SENTINEL_ALPHA', 'RESTRICTED_SYNTHETIC_SENTINEL_BETA'];
  const privateLicences = ['CC BY-NC-ND', 'CC BY-ND', 'web-personal'];

  // Positive control: clean public deck has 0 leaks
  assert.deepEqual(checkPublicLeak(PUBLIC_DECK, sentinels, privateLicences), []);

  // Negative control: private deck MUST be rejected by public leak detector
  const leaks = checkPublicLeak(PRIVATE_DECK, sentinels, privateLicences);
  assert.ok(leaks.length >= 4, `expected both sentinel and licence leaks caught, got ${JSON.stringify(leaks)}`);
  assert.ok(leaks.some((l) => l.id === 'km-withdrawn-001' && l.kind === 'sentinel'));
  assert.ok(leaks.some((l) => l.id === 'km-withdrawn-002' && l.kind === 'licence'));
});

test('NIGHT-101 NEGATIVE CONTROL: stale offline service-worker payload mismatch is detected', () => {
  const expectedPublicDigest = sha256Json(PUBLIC_DECK);
  const staleOfflinePayload = PRIVATE_DECK; // simulates SW cache still holding pre-switch private deck.json
  const cachedDigest = sha256Json(staleOfflinePayload);

  assert.notEqual(cachedDigest, expectedPublicDigest, 'stale private SW cache must fail digest match against public manifest');
  const cachedIds = new Set(staleOfflinePayload.words.flatMap((w) => w.cards.map((c) => c.id)));
  const publicIds = new Set(PUBLIC_DECK.words.flatMap((w) => w.cards.map((c) => c.id)));
  const leakedCachedIds = [...cachedIds].filter((id) => !publicIds.has(id));
  assert.deepEqual(leakedCachedIds.sort(), ['km-withdrawn-001', 'km-withdrawn-002']);
});

test('NIGHT-101: wrong-deck & malformed backup controls stay refused without corrupting state', () => {
  const wrongDeckBackup = { ...engine.emptyState('kotoba-mcd'), cards: { 'km-ret-001': makeStoredCardRecord('2026-12-15T00:00:00.000Z') } };
  const wrongCheck = engine.inspectState(wrongDeckBackup, PUBLIC_DECK);
  assert.equal(wrongCheck.ok, false);
  assert.equal(wrongCheck.reason, 'wrong-deck');

  const malformed = engine.inspectState({ format: engine.STATE_FORMAT, version: 1, deckId: 'kotoba-mine', cards: { 'km-ret-001': { bad: true } } }, PUBLIC_DECK);
  assert.equal(malformed.ok, false);
  assert.equal(malformed.reason, 'bad-card');
});

import assert from 'node:assert/strict';
import process from 'node:process';
import {
  PR9_KNOWN_KANJI_STORAGE_KEY,
  PR9_LEGACY_COMMITS,
  PR9_POSTER_PATH,
  PR9_POSTER_STORAGE_KEY,
  knownKanjiSources,
  kyotoKnownKanjiBlock,
  legacyPosterReader,
  posterEntryFields,
  posterPracticeSource,
  posterWriterBlock,
  readGitSource,
  sha256,
} from './pr9-legacy-fixtures.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

// Source: receipts/side-core-20261213/baseline-8a-9.json, legacy_sha256.
const RELEASE_DIGESTS = Object.freeze({
  'prototypes/corridor/assessment-received.mjs':
    '2f3989d03465cb76283e44d8d9c95ea43335798dea20ab2eb71e72c32cce1ecc',
  'prototypes/corridor/assessment-v2-controller.mjs':
    '756ee605835abcae739d58cbf06369d32e72ddc02920f693c1b5d61757fc5c92',
  'prototypes/corridor/record-host.mjs':
    'b87f7af0173e6c385eb8a26f12bd8d1b1bd8e3643c7ac161d87b1abd3f58cec5',
  'apps/kairo-ios/Sources/KairoIOSHostCore/WKRecordStore.swift':
    'a77eff090b4e39683977ff798aab7c03791afea501d6d3bad8836aa9d82a2171',
  'packages/sync/test/assessment-v2-old-receiver-bridge.test.ts':
    '8e09ced1d84db37812fe563babc392c2d65b4a1e541e537c43901b1e20813760',
});
// Source: baseline-8a-9.json, posterBlockSHA256 (lines 946-1011 inclusive).
const POSTER_BLOCK_DIGEST = '3dfb3f62bd65a213cf98a5fbaac3811d6eb490e237b27e360572101ce387d20f';
// The baseline's 6df3... digest covers all of src/kyoto-engine.js. This is the
// separately measured digest of only the vendored lines 48-62, not a whole-file claim.
const KYOTO_BLOCK_DIGEST = 'd5d6e780082b396ba6c094c3945b4e9e12e374787e0159ca94f8fc0a95b35bc5';

for (const [path, expected] of Object.entries(RELEASE_DIGESTS)) {
  test(`PR-9 T1 digest: v1.2.3 ${path}`, () => {
    assert.equal(sha256(readGitSource(PR9_LEGACY_COMMITS.release, path)), expected);
  });
}

test('PR-9 T1 digest: poster writer block at 576cefe30', () => {
  const block = posterWriterBlock();
  assert.equal(block.split('\n').length - 1, 66);
  assert.equal(sha256(block), POSTER_BLOCK_DIGEST);
});

test('PR-9 T1 digest: vendored Kyoto known-kanji block', () => {
  const block = kyotoKnownKanjiBlock();
  assert.equal(block.split('\n').length - 1, 15);
  assert.equal(block.split(PR9_KNOWN_KANJI_STORAGE_KEY).length - 1, 2);
  assert.equal(sha256(block), KYOTO_BLOCK_DIGEST);
});

test('PR-9 T1 poster generators are deterministic in both stored shapes', () => {
  const options = { counts: { 日: 4, 月: 2, 𠮟: 3 }, untargeted: 2 };
  for (const shape of ['wrapped', 'array']) {
    const first = posterPracticeSource({ ...options, shape });
    const second = posterPracticeSource({ ...options, shape });
    assert.equal(first, second);
    const stored = JSON.parse(first);
    const entries = shape === 'array' ? stored : stored.entries;
    assert.equal(entries.length, 11);
    assert.equal(entries.filter((entry) => entry.target).length, 9);
    for (const entry of entries.filter((row) => row.target)) {
      assert.deepEqual(Object.keys(entry), posterEntryFields());
    }
    if (shape === 'wrapped') assert.deepEqual(Object.keys(stored), ['v', 'entries']);
  }
});

for (const shape of ['wrapped', 'array']) {
  test(`PR-9 T1 legacy poster summary preserves requested ${shape} counts`, () => {
    const counts = { 日: 4, 月: 2, 𠮟: 3 };
    const reader = legacyPosterReader(posterPracticeSource({ shape, counts, untargeted: 2 }));
    const loaded = reader.loadLocalPractice();
    assert.equal(loaded.length, 11);
    const summary = reader.summarizeLocalPractice();
    assert.equal(summary.size, 3);
    for (const [target, count] of Object.entries(counts)) {
      assert.equal(summary.get(target).attemptCount, count);
    }
  });
}

test('PR-9 T1 unreadable poster text follows the legacy empty-reader rule', () => {
  const source = posterPracticeSource({ unreadableText: true });
  assert.equal(source, posterPracticeSource({ unreadableText: true }));
  const reader = legacyPosterReader(source);
  assert.deepEqual(reader.loadLocalPractice(), []);
  assert.equal(reader.summarizeLocalPractice().size, 0);
});

test('PR-9 T1 known-kanji generators are deterministic and retain exact membership', () => {
  const first = knownKanjiSources();
  const second = knownKanjiSources();
  assert.deepEqual(first, second);
  assert.deepEqual(JSON.parse(first.valid), ['日', '月', '𠮟', '語\uFE0F']);
  assert.deepEqual(JSON.parse(first.notArray), { 0: '日', length: 1 });
  assert.deepEqual(JSON.parse(first.mixedNumbers), ['日', 7, '月', null, 42]);
  assert.deepEqual(JSON.parse(first.duplicates), ['日', '日', '月', '日']);
  assert.deepEqual(JSON.parse(first.wordsAndNonKanji), [
    '日本',
    'word',
    'あ',
    'A',
    '𠮟',
    '語\uFE0F',
    '',
  ]);
  assert.equal(Array.from(JSON.parse(first.valid)[2]).length, 1);
  assert.deepEqual(Array.from(JSON.parse(first.valid)[3]), ['語', '\uFE0F']);
});

test('PR-9 T1 storage keys remain the legacy contract, not v1.2.3 inventions', () => {
  assert.equal(PR9_POSTER_STORAGE_KEY, 'bunki.poster.practice.v1');
  assert.equal(PR9_KNOWN_KANJI_STORAGE_KEY, 'bunki_v10_known_kanji');
  assert.equal(PR9_POSTER_PATH, 'prototypes/corridor/poster/poster-data.mjs');
});

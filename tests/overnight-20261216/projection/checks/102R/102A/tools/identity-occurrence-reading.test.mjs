/**
 * NIGHT-102A Module-Level Judge (authored under NIGHT-102R, zero HOST scope required).
 *
 * Tests occurrence-specific reading resolution directly on
 * `prototypes/corridor/contracts/identity/identity.mjs` using real repository article JSONs
 * (`global-voices-2026-07-28-65374.json` where 市場 = しじょう, and
 * `bunki-graded-n4-market.json` where 市場 = いちば) with ZERO reviews.
 *
 * Contract required from `identity.mjs`:
 *   export function resolveOccurrenceReading({ word, occurrence, tokens, fallbackReadings } = {})
 *   Returns frozen { reading: string | null, status: 'exact' | 'unique' | 'ambiguous' | 'unresolved', readings: string[] }
 *   Priority:
 *     1. Specific token occurrence (`occurrence.reading` or `tokens[occurrence.tokenIndex]` matching `word`) -> status 'exact'
 *     2. Single unique attested reading for `word` across `tokens` (katakana normalized to hiragana) -> status 'unique'
 *     3. Conflicting readings attested in `tokens` without specific token -> abstain: reading=null, status='ambiguous'
 *     4. Unattested in `tokens`: if `fallbackReadings` has 1 unique non-empty reading -> 'unique'; >1 -> 'ambiguous'; 0 -> 'unresolved'
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const identity = await import(
  pathToFileURL(resolve(ROOT, 'prototypes/corridor/contracts/identity/identity.mjs')).href
);

function loadArticleTokens(filename) {
  const raw = JSON.parse(
    readFileSync(resolve(ROOT, 'prototypes/corridor/data/articles', filename), 'utf8'),
  );
  if (Array.isArray(raw.tokens)) return raw.tokens;
  if (Array.isArray(raw.paragraphs)) {
    return raw.paragraphs.flatMap((p) => (Array.isArray(p.tokens) ? p.tokens : []));
  }
  return [];
}

const TECH_TOKENS = loadArticleTokens('global-voices-2026-07-28-65374.json');
const MARKET_TOKENS = loadArticleTokens('bunki-graded-n4-market.json');

test('GREEN CONTROL: existing G9 identity exports stay intact and preserve stable IDs', () => {
  assert.equal(identity.IDENTITY_VERSION, 2);
  assert.equal(identity.kanjiId('識'), 'kanji:識');
  assert.equal(identity.readingId({ kanji: '生', reading: 'セイ' }), 'reading:生|せい');
  assert.equal(
    identity.entryId({ seq: 1307550, spelling: '市場', reading: 'シジョウ' }),
    'entry:1307550:市場|しじょう',
  );
  const migrated = identity.migrateIdentity(
    { version: 1, key: '市場|しじょう' },
    { candidates: [{ seq: 1307550, spelling: '市場', reading: 'しじょう' }] },
  );
  assert.equal(migrated.id, 'entry:1307550:市場|しじょう');
});

test('NIGHT-102A RED ON BASE: resolves 市場 as しじょう in tech article and いちば in physical-market article', () => {
  assert.equal(
    typeof identity.resolveOccurrenceReading,
    'function',
    'identity.mjs must export resolveOccurrenceReading',
  );

  // Verify fixtures genuinely contain the distinct readings before testing
  assert.ok(TECH_TOKENS.some((t) => (t.b === '市場' || t.s === '市場') && t.r === 'しじょう'));
  assert.ok(MARKET_TOKENS.some((t) => (t.b === '市場' || t.s === '市場') && t.r === 'いちば'));

  const techRes = identity.resolveOccurrenceReading({
    word: '市場',
    tokens: TECH_TOKENS,
    fallbackReadings: ['いちば', 'しじょう'],
  });
  assert.equal(techRes.reading, 'しじょう', 'technology article must preserve しじょう, not dictionary-first いちば');
  assert.equal(techRes.status, 'unique');

  const marketRes = identity.resolveOccurrenceReading({
    word: '市場',
    tokens: MARKET_TOKENS,
    fallbackReadings: ['しじょう', 'いちば'],
  });
  assert.equal(marketRes.reading, 'いちば', 'physical-market article must preserve いちば');
  assert.equal(marketRes.status, 'unique');
});

test('NIGHT-102A: specific token occurrence disambiguates mixed-reading source; absent specific token abstains', () => {
  assert.equal(typeof identity.resolveOccurrenceReading, 'function');

  const mixedTokens = [
    { s: '市場', b: '市場', r: 'いちば' },
    { s: 'で', b: 'で', r: 'で' },
    { s: '市場', b: '市場', r: 'しじょう' },
  ];

  // Specific token index resolves exactly even in mixed source
  const exactSecond = identity.resolveOccurrenceReading({
    word: '市場',
    occurrence: { tokenIndex: 2 },
    tokens: mixedTokens,
  });
  assert.equal(exactSecond.reading, 'しじょう');
  assert.equal(exactSecond.status, 'exact');

  // Explicit occurrence reading (normalized from katakana) resolves exactly
  const exactExplicit = identity.resolveOccurrenceReading({
    word: '市場',
    occurrence: { reading: 'イチバ' },
    tokens: mixedTokens,
  });
  assert.equal(exactExplicit.reading, 'いちば');
  assert.equal(exactExplicit.status, 'exact');

  // Mixed source with NO specific occurrence MUST abstain — never force first spelling!
  const ambiguous = identity.resolveOccurrenceReading({
    word: '市場',
    tokens: mixedTokens,
  });
  assert.equal(ambiguous.reading, null);
  assert.equal(ambiguous.status, 'ambiguous');
  assert.deepEqual([...ambiguous.readings].sort(), ['いちば', 'しじょう']);
});

test('NIGHT-102A: unresolved source abstains on multiple fallbacks and never mutates input arrays', () => {
  assert.equal(typeof identity.resolveOccurrenceReading, 'function');

  const tokens = Object.freeze([{ s: '猫', b: '猫', r: 'ねこ' }]);
  const fallbacks = Object.freeze(['いちば', 'しじょう']);

  const ambigFallback = identity.resolveOccurrenceReading({
    word: '市場',
    tokens,
    fallbackReadings: fallbacks,
  });
  assert.equal(ambigFallback.reading, null);
  assert.equal(ambigFallback.status, 'ambiguous');

  const singleFallback = identity.resolveOccurrenceReading({
    word: '着実',
    tokens,
    fallbackReadings: ['ちゃくじつ'],
  });
  assert.equal(singleFallback.reading, 'ちゃくじつ');
  assert.equal(singleFallback.status, 'unique');

  const emptyRes = identity.resolveOccurrenceReading({
    word: '市場',
    tokens,
    fallbackReadings: [],
  });
  assert.equal(emptyRes.reading, null);
  assert.equal(emptyRes.status, 'unresolved');

  // red-kimi edge case: substring inside longer compound must NOT match exact word; missing readings must not shift tokenIndex
  const compoundAndGap = [
    { s: '株式市場', b: '株式市場', r: 'かぶしきしじょう' },
    { s: '。', b: '。', r: '' },
    { s: '市場', b: '市場', r: 'いちば' },
  ];
  const exactIdx = identity.resolveOccurrenceReading({
    word: '市場',
    occurrence: { tokenIndex: 2 },
    tokens: compoundAndGap,
  });
  assert.equal(exactIdx.reading, 'いちば', 'tokenIndex must stay aligned across empty-reading tokens');
  assert.equal(exactIdx.status, 'exact');

  const onlyCompound = [{ s: '株式市場', b: '株式市場', r: 'かぶしきしじょう' }];
  const noMatch = identity.resolveOccurrenceReading({ word: '市場', tokens: onlyCompound, fallbackReadings: [] });
  assert.equal(noMatch.reading, null, 'compound token 株式市場 must not match bare word 市場');
  assert.equal(noMatch.status, 'unresolved');
});

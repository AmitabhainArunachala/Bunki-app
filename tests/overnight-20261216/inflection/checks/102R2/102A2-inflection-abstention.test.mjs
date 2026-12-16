/**
 * NIGHT-102R2 Suite 1 (for NIGHT-102A2): Identity Inflection Abstention Control.
 *
 * Pure identity.mjs only (resolves from process.cwd() on full tree and minimal sandbox).
 * Uses the two pinned public articles (`bunki-graded-n4-market.json`,
 * `global-voices-2026-07-28-65374.json`) plus synthetic controls:
 *   - Public inflected tokens (`token.b !== token.s`, e.g., `s: '行き', b: '行く', r: 'いき'`,
 *     `s: '終え', b: '終える', r: 'おえ'`, `s: '撮っ', b: '撮る', r: 'とっ'`,
 *     `s: '取り残さ', b: '取り残す', r: 'とりのこさ'`) MUST NEVER supply surface readings as
 *     lemma readings via either specific `tokenIndex` or passage-unique resolution (abstain!).
 *   - Requesting the surface form itself (`word: '行き'` on `{ s: '行き', b: '行く', r: 'いき' }`)
 *     MAY still resolve its own attested surface reading `'いき'`.
 *   - Same-form tokens (`b === s`, e.g., `市場 -> しじょう` vs `市場 -> いちば`), explicit matching
 *     occurrence, ambiguous passages, no-index abstention, and G9 `entryId` controls remain green.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const id = await import(pathToFileURL(resolve(ROOT, 'prototypes/corridor/contracts/identity/identity.mjs')).href);

function collectTokens(articlePath) {
  const art = JSON.parse(readFileSync(resolve(ROOT, articlePath), 'utf8'));
  const out = [];
  const walk = (node) => {
    if (Array.isArray(node)) { for (const x of node) walk(x); }
    else if (node && typeof node === 'object') {
      if (typeof node.s === 'string' && typeof node.b === 'string') out.push(node);
      else for (const v of Object.values(node)) walk(v);
    }
  };
  walk(art);
  return out;
}

const MARKET_TOKENS = collectTokens('prototypes/corridor/data/articles/bunki-graded-n4-market.json');
const GV_TOKENS = collectTokens('prototypes/corridor/data/articles/global-voices-2026-07-28-65374.json');

test('GREEN CONTROL: same-form public articles, ambiguous abstention, explicit occurrence, and G9 entryId stay intact', () => {
  assert.equal(id.entryId({ seq: '1307550', spelling: '市場', reading: 'シジョウ' }), 'entry:1307550:市場|しじょう');

  const gvShijo = id.resolveOccurrenceReading({ word: '市場', tokens: GV_TOKENS });
  assert.equal(gvShijo.reading, 'しじょう');
  assert.equal(gvShijo.status, 'unique');

  const marketIchiba = id.resolveOccurrenceReading({ word: '市場', tokens: MARKET_TOKENS });
  assert.equal(marketIchiba.reading, 'いちば');
  assert.equal(marketIchiba.status, 'unique');

  const mixed = id.resolveOccurrenceReading({
    word: '市場',
    tokens: [
      { s: '市場', b: '市場', r: 'しじょう' },
      { s: '市場', b: '市場', r: 'いちば' },
    ],
  });
  assert.equal(mixed.reading, null);
  assert.equal(mixed.status, 'ambiguous');

  const exactAtIndex = id.resolveOccurrenceReading({
    word: '市場',
    tokens: [
      { s: '市場', b: '市場', r: 'しじょう' },
      { s: '市場', b: '市場', r: 'いちば' },
    ],
    occurrence: { tokenIndex: 1 },
  });
  assert.equal(exactAtIndex.reading, 'いちば');
  assert.equal(exactAtIndex.status, 'exact');

  // Surface form requested directly can still resolve its own attested surface reading
  const surfaceSelf = id.resolveOccurrenceReading({
    word: '行き',
    tokens: [{ s: '行き', b: '行く', r: 'いき' }],
  });
  assert.equal(surfaceSelf.reading, 'いき');
});

test('NIGHT-102A2 RED ON 21d6901e: public market inflections (行き/行く, 終え/終える, 書い/書く, 撮っ/撮る) must abstain on lemma query', () => {
  const cases = [
    ['行く', '行き', 'いき'],
    ['終える', '終え', 'おえ'],
    ['書く', '書い', 'かい'],
    ['撮る', '撮っ', 'とっ'],
  ];
  for (const [lemma, surface, surfaceReading] of cases) {
    const idx = MARKET_TOKENS.findIndex((t) => t.b === lemma && t.s === surface && t.r === surfaceReading);
    assert.ok(idx >= 0, `fixture must contain ${surface}/${lemma}/${surfaceReading}`);

    // Unique passage path MUST NOT return inflected surface reading for the lemma
    const uniqueRes = id.resolveOccurrenceReading({ word: lemma, tokens: MARKET_TOKENS });
    assert.notEqual(uniqueRes.reading, surfaceReading, `unique path must not return inflected surface ${surfaceReading} for lemma ${lemma}`);
    assert.equal(uniqueRes.reading, null, `lemma ${lemma} with only inflected surface tokens must abstain`);

    // Specific tokenIndex path MUST ALSO NOT return inflected surface reading for the lemma
    const idxRes = id.resolveOccurrenceReading({ word: lemma, tokens: MARKET_TOKENS, occurrence: { tokenIndex: idx } });
    assert.notEqual(idxRes.reading, surfaceReading, `indexed path must not return inflected surface ${surfaceReading} for lemma ${lemma}`);
    assert.equal(idxRes.reading, null, `indexed lemma ${lemma} on inflected token ${surface} must abstain`);
  }
});

test('NIGHT-102A2 RED ON 21d6901e: public Global Voices inflections (取り残さ/取り残す, 含め/含める, 対し/対する) must abstain on lemma query', () => {
  const cases = [
    ['取り残す', '取り残さ', 'とりのこさ'],
    ['含める', '含め', 'ふくめ'],
    ['対する', '対し', 'たいし'],
  ];
  for (const [lemma, surface, surfaceReading] of cases) {
    const idx = GV_TOKENS.findIndex((t) => t.b === lemma && t.s === surface && t.r === surfaceReading);
    assert.ok(idx >= 0, `fixture must contain ${surface}/${lemma}/${surfaceReading}`);

    const uniqueRes = id.resolveOccurrenceReading({ word: lemma, tokens: GV_TOKENS });
    assert.notEqual(uniqueRes.reading, surfaceReading);
    assert.equal(uniqueRes.reading, null, `GV lemma ${lemma} must abstain when only inflected tokens appear`);

    const idxRes = id.resolveOccurrenceReading({ word: lemma, tokens: GV_TOKENS, occurrence: { tokenIndex: idx } });
    assert.notEqual(idxRes.reading, surfaceReading);
    assert.equal(idxRes.reading, null, `GV indexed lemma ${lemma} must abstain on inflected token ${surface}`);
  }
});

test('NIGHT-102A2 RED ON 21d6901e: mixed same-form + inflected token uses only uninflected attestation, never pollutes with surface inflection', () => {
  const tokens = [
    { s: '行き', b: '行く', r: 'いき' },
    { s: '行く', b: '行く', r: 'いく' },
  ];
  const res = id.resolveOccurrenceReading({ word: '行く', tokens });
  assert.equal(res.reading, 'いく', 'only uninflected b===s token should attest lemma reading いく');
  assert.equal(res.status, 'unique');
});

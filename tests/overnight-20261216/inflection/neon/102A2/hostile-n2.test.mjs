import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const mod = await import(pathToFileURL(resolve(process.cwd(), 'prototypes/corridor/contracts/identity/identity.mjs')).href);
const { resolveOccurrenceReading } = mod;

function flattenArticleTokens(article) {
  const out = [];
  for (const block of article.blocks || []) {
    if (Array.isArray(block.tokens)) out.push(...block.tokens);
    for (const para of block.paragraphs || []) {
      if (Array.isArray(para.tokens)) out.push(...para.tokens);
    }
    for (const sent of block.sentences || []) {
      if (Array.isArray(sent.tokens)) out.push(...sent.tokens);
    }
  }
  if (Array.isArray(article.tokens)) out.push(...article.tokens);
  if (Array.isArray(article.paragraphs)) {
    for (const p of article.paragraphs) {
      if (Array.isArray(p.tokens)) out.push(...p.tokens);
      for (const s of p.sentences || []) if (Array.isArray(s.tokens)) out.push(...s.tokens);
    }
  }
  return out;
}

test('NIGHT-102A2 hostile: full scan of BOTH shipped public article fixtures abstains on EVERY inflected-only lemma', () => {
  const fixtures = [
    ['market', 'prototypes/corridor/data/articles/bunki-graded-n4-market.json', 15],
    ['global-voices', 'prototypes/corridor/data/articles/global-voices-2026-07-28-65374.json', 28],
  ];
  for (const [label, rel, minInflectedLemmas] of fixtures) {
    const data = JSON.parse(readFileSync(resolve(process.cwd(), rel), 'utf8'));
    const tokens = flattenArticleTokens(data);
    assert.ok(tokens.length > 50, `${label}: expected tokens`);

    const sameFormBases = new Set(tokens.filter((t) => t && t.s === t.b && t.b).map((t) => t.b));
    const inflectedOnlyBases = new Set();

    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (!tok || typeof tok.s !== 'string' || typeof tok.b !== 'string' || typeof tok.r !== 'string' || !tok.r.trim()) continue;
      if (tok.s === tok.b) continue;

      // Exact indexed query for lemma b at inflected token MUST abstain if no same-form token exists anywhere
      if (!sameFormBases.has(tok.b)) {
        inflectedOnlyBases.add(tok.b);
        const byIdx = resolveOccurrenceReading({ word: tok.b, occurrence: { tokenIndex: i }, tokens });
        assert.equal(byIdx.reading, null, `${label}[${i}] lemma ${tok.b} vs surface ${tok.s} (${tok.r})`);
        assert.equal(byIdx.status, 'unresolved');
        assert.deepEqual(byIdx.readings, []);
        assert.equal(Object.isFrozen(byIdx), true);
        assert.equal(Object.isFrozen(byIdx.readings), true);

        const byWhole = resolveOccurrenceReading({ word: tok.b, tokens });
        assert.equal(byWhole.reading, null, `${label} whole lemma ${tok.b}`);
        assert.equal(byWhole.status, 'unresolved');
      }

      // Querying the actual observed surface s at tokenIndex i MUST resolve exactly to normalized r
      const bySurf = resolveOccurrenceReading({ word: tok.s, occurrence: { tokenIndex: i }, tokens });
      assert.equal(bySurf.status, 'exact', `${label}[${i}] surface ${tok.s}`);
      assert.ok(typeof bySurf.reading === 'string' && bySurf.reading.length > 0);
    }
    assert.ok(inflectedOnlyBases.size >= minInflectedLemmas, `${label}: expected >=${minInflectedLemmas} inflected-only lemmas, saw ${inflectedOnlyBases.size}`);
  }
});

test('NIGHT-102A2 hostile: explicit blank/null/undefined/non-string surface NEVER acts as legacy missing surface', () => {
  for (const badSurface of ['', '   ', null, undefined, 0, false, {}, []]) {
    const tokens = [{ s: badSurface, b: '市場', r: 'しじょう' }];
    const idx = resolveOccurrenceReading({ word: '市場', occurrence: { tokenIndex: 0 }, tokens });
    assert.equal(idx.reading, null, `bad surface ${JSON.stringify(badSurface)}`);
    assert.equal(idx.status, 'unresolved');
    const agg = resolveOccurrenceReading({ word: '市場', tokens });
    assert.equal(agg.reading, null);
    assert.equal(agg.status, 'unresolved');
  }
  // True legacy token with NO 's' property still works
  const legacy = resolveOccurrenceReading({ word: '市場', tokens: [{ b: '市場', r: 'シジョウ' }] });
  assert.equal(legacy.reading, 'しじょう');
  assert.equal(legacy.status, 'unique');
});

test('NIGHT-102A2 hostile: explicit occurrence.reading does NOT collide with mismatched inflected token at same index', () => {
  const tokens = [{ s: '行き', b: '行く', r: 'いき' }];
  const res = resolveOccurrenceReading({
    word: '行く',
    occurrence: { tokenIndex: 0, reading: 'いく' },
    tokens,
  });
  assert.equal(res.reading, 'いく');
  assert.equal(res.status, 'exact');
  assert.deepEqual(res.readings, ['いく']);
});

test('NIGHT-102A2 hostile: fallbackReadings still consulted when only inflected tokens appear, zero input mutation', () => {
  const tokens = [{ s: '行き', b: '行く', r: 'いき' }];
  const snap = JSON.stringify(tokens);
  const res = resolveOccurrenceReading({ word: '行く', tokens, fallbackReadings: ['イク'] });
  assert.equal(res.reading, 'いく');
  assert.equal(res.status, 'unique');
  assert.equal(JSON.stringify(tokens), snap);
});

/* global process, URL, document, window, getComputedStyle, CustomEvent, HTMLCanvasElement, navigator, performance */
/**
 * Unified Stroke-Order Player & Scoped Stroke Authority Gate Suite (PR-6 / Issue #79).
 *
 * Proves:
 *   1. Exact 2,136 Jōyō partition in `animcjk-equivalence.json`:
 *      1,947 approved + 187 rejected + 2 outside checked (`剝` U+525D, `𠮟` U+20B9F) = 2,136.
 *      All 189 unapproved Jōyō characters return false/null with ZERO AnimCJK shard fetches.
 *      Caller-supplied `approvedSet` can NEVER bypass/broaden the canonical equivalence manifest.
 *   2. Zero NFC/NFKC aliasing across all variant/compatibility pairs
 *      (`剝`/`剥`, `𠮟`/`叱`, `﨑`/`崎`, `者`/`者`, `塚`/`塚`, `塡`/`填`, `頰`/`頬`, `瘦`/`痩`, `麵`/`麺`),
 *      lone UTF-16 surrogate rejection (`\uD800`/`\uDC00` -> null), exact astral-plane
 *      `codePointAt(0)` sharding (`𠮟` -> `0f`), and fail-closed missing shards.
 *   3. Singleton fetch deduplication, `primeStrokeAtlas` sharing with Corridor boot `D.strokes`,
 *      zero circular imports, deletion of `poster-strokes.mjs` and `prototypes/drift/data/strokes.json`,
 *      and clean `readAuthoredCorridor` integrity.
 *   4. Real Chromium Playwright verification:
 *      - `prefers-reduced-motion: reduce` initial AND live mid-playback toggle (immediate rAF cancel,
 *        `playing: false`, all strokes at `dashoffset === 0`, labels `1..N`, 0 further frames).
 *      - Full-motion rAF playback + non-destructive `setShowNumbers` (zero clock rewind mid-replay
 *        at stroke 2 of 3, zero jump to complete from step 0).
 *      - Tier 1 LBM authority gating (`animcjk` only for approved; `kanjivg` for rejected/`剝`/`𠮟`),
 *        `autoplay: false`, genuine `pause()`/`play()` resume (without restarting mid-character),
 *        clean character-switch teardown (`一 → 二 → destroy()`) + epoch-guarded delayed GPU fallback,
 *        and reduced-motion Tier 1 stepping visual sync.
 *      - Unstroked Wall kanji (exact 3,341 / 5,477) honest UI state (`この字の書き順はまだありません。`,
 *        `data-stroke-state="missing-kanjivg"`, 0 synthetic paths, glyph >= 28px).
 *      - Live Kanji Poster (`poster-app.mjs` + `poster-practice.mjs`) smoke walk across approved (`永`),
 *        rejected (`経`), and unstroked Wall (`丑`), proving 0 redundant `strokes.json` fetches after
 *        Corridor boot (survives aborted post-boot `strokes.json`) and reduced-motion button sync.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseAcorn } from 'acorn';
import { chromium } from 'playwright-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  MISSING_KANJIVG_MESSAGE,
  STROKE_PLAYER_SPEEDS,
  animcjkShardId,
  exactSingleGlyph,
  getStrokePaths,
  getStrokeStartPoints,
  hasKanjiVgStrokes,
  isAnimcjkApproved,
  loadAnimcjkEquivalence,
  loadAnimcjkGlyph,
  loadStrokeAtlas,
  primeStrokeAtlas,
  resetStrokePlayerCaches,
  resolveLbmGlyphSource,
  resolveStrokeSpeed,
} from '../prototypes/corridor/modules/stroke-player.mjs';
import { readAuthoredCorridor } from '../prototypes/corridor/tools/authored-corridor-source.mjs';
import { silenceBrowserAudio } from '../prototypes/corridor/tools/browser-audio-silence.mjs';
import { resolveCorridorEvidence, resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const DATA = join(CORRIDOR, 'data');

const readJson = (absPath) => JSON.parse(readFileSync(absPath, 'utf8'));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

function makeLocalDataFetch(baseDir = CORRIDOR) {
  const calls = [];
  const fetcher = async (url) => {
    const pathname = new URL(String(url), 'http://local.test/').pathname.replace(/^\/+/, '');
    calls.push(pathname);
    const abs = resolve(baseDir, pathname);
    if (!abs.startsWith(baseDir + sep) || !existsSync(abs)) {
      return { ok: false, status: 404, json: async () => null };
    }
    const text = readFileSync(abs, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) };
  };
  return { fetcher, calls };
}

function walkFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) walkFiles(abs, out);
    else out.push(abs);
  }
  return out;
}

describe('1. Exact Jōyō partition (1,947 + 187 + 2 = 2,136) & strict unapproved AnimCJK gating', () => {
  const joyo2010 = readJson(join(REPO, 'tools/fixtures/reference/joyo-2010.json'));
  const joyoChars = joyo2010.rows.map((row) => row[0]);
  const joyoSet = new Set(joyoChars);
  const strokesDoc = readJson(join(DATA, 'share_alike/strokes.json'));
  const strokesMap = strokesDoc.strokes;
  const strokesSet = new Set(Object.keys(strokesMap));
  const eqDoc = readJson(join(DATA, 'original/animcjk-equivalence.json'));
  const approvedSet = new Set(eqDoc.approved);
  const rejectedChars = Object.keys(eqDoc.rejected);
  const rejectedSet = new Set(rejectedChars);

  beforeEach(() => {
    resetStrokePlayerCaches();
  });

  test('official 2,136 Jōyō partition equals 1,947 approved + 187 rejected + {剝, 𠮟}', () => {
    expect(joyoChars).toHaveLength(2136);
    expect(joyoSet.size).toBe(2136);
    expect(strokesSet.size).toBe(2136);
    expect([...joyoSet].filter((ch) => !strokesSet.has(ch))).toEqual([]);
    expect([...strokesSet].filter((ch) => !joyoSet.has(ch))).toEqual([]);

    expect(eqDoc.counts).toEqual({ checked: 2134, approved: 1947, rejected: 187 });
    expect(eqDoc.approved).toHaveLength(1947);
    expect(approvedSet.size).toBe(1947);
    expect(rejectedChars).toHaveLength(187);
    expect(rejectedSet.size).toBe(187);

    // Disjointness: approved ∩ rejected === ∅
    const intersection = [...approvedSet].filter((ch) => rejectedSet.has(ch));
    expect(intersection).toEqual([]);

    // Both subsets lie strictly inside Jōyō
    expect([...approvedSet].filter((ch) => !joyoSet.has(ch))).toEqual([]);
    expect([...rejectedSet].filter((ch) => !joyoSet.has(ch))).toEqual([]);

    // Exact 2 Jōyō characters outside checked
    const outsideChecked = new Set(
      joyoChars.filter((ch) => !approvedSet.has(ch) && !rejectedSet.has(ch)),
    );
    expect(outsideChecked).toEqual(new Set(['剝', '𠮟']));
    expect('剝'.codePointAt(0)).toBe(0x525d);
    expect('𠮟'.codePointAt(0)).toBe(0x20b9f);
    expect(approvedSet.size + rejectedSet.size + outsideChecked.size).toBe(2136);
  });

  test('all 189 unapproved Jōyō characters (187 rejected + 剝 + 𠮟) return false/null with ZERO shard fetches', async () => {
    const unapprovedJoyo = [...rejectedChars, '剝', '𠮟'];
    expect(unapprovedJoyo).toHaveLength(189);

    const { fetcher: localFetch, calls } = makeLocalDataFetch();
    const shardFetches = [];
    const guardedFetch = async (url) => {
      if (String(url).includes('/arphic_copyleft/animcjk/')) {
        shardFetches.push(String(url));
        throw new Error(`Unexpected AnimCJK shard fetch for unapproved char: ${url}`);
      }
      return localFetch(url);
    };

    for (const ch of unapprovedJoyo) {
      expect(isAnimcjkApproved(ch, approvedSet), `${ch} must not be approved`).toBe(false);
      expect(hasKanjiVgStrokes(ch, strokesMap), `${ch} must exist in KanjiVG`).toBe(true);
      const glyph = await loadAnimcjkGlyph(ch, {
        fetch: guardedFetch,
        baseUrl: 'http://local.test/',
      });
      expect(glyph, `${ch} must return null from loadAnimcjkGlyph`).toBeNull();
    }
    expect(shardFetches).toEqual([]);
    // Canonical manifest fetched ONCE across all 189 checks
    expect(calls).toEqual(['data/original/animcjk-equivalence.json']);
  });

  test('caller-supplied approvedSet CANNOT bypass the canonical equivalence manifest (only intersect)', async () => {
    const { fetcher: localFetch, calls } = makeLocalDataFetch();
    const poisoned = new Set(['経', '衷', '剝', '𠮟']);

    // Even if a caller supplies approvedSet: new Set(['経']), canonical manifest still rejects it with 0 shard fetches
    for (const ch of ['経', '衷', '剝', '𠮟']) {
      const glyph = await loadAnimcjkGlyph(ch, {
        approvedSet: poisoned,
        fetch: localFetch,
        baseUrl: 'http://local.test/',
      });
      expect(glyph, `poisoned approvedSet must not approve ${ch}`).toBeNull();

      const resolved = await resolveLbmGlyphSource(ch, {
        atlas: strokesMap,
        approvedSet: poisoned,
        fetch: localFetch,
        baseUrl: 'http://local.test/',
      });
      expect(resolved.state, ch).toBe('ready');
      expect(resolved.glyphSource, ch).toBe('kanjivg');
      expect(resolved.animcjkGlyph, ch).toBeNull();
    }

    // Narrowing intersection: canonical-approved '永' is still excluded if caller passes a narrower set {'学'}
    const narrowed = await loadAnimcjkGlyph('永', {
      approvedSet: new Set(['学']),
      fetch: localFetch,
      baseUrl: 'http://local.test/',
    });
    expect(narrowed).toBeNull();

    // Zero AnimCJK shard fetches occurred across every poisoned & narrowed attempt
    expect(calls.filter((p) => p.includes('arphic_copyleft/animcjk/'))).toEqual([]);
  });

  test('approved Jōyō characters load AnimCJK brush geometry cleanly via their exact codepoint shard', async () => {
    const { fetcher, calls } = makeLocalDataFetch();
    const loadedSet = await loadAnimcjkEquivalence({
      fetch: fetcher,
      baseUrl: 'http://local.test/',
    });
    expect(loadedSet.size).toBe(1947);

    for (const ch of ['永', '学', '滅', '塡', '頰', '痩', '麺']) {
      expect(isAnimcjkApproved(ch, loadedSet)).toBe(true);
      const glyph = await loadAnimcjkGlyph(ch, {
        fetch: fetcher,
        baseUrl: 'http://local.test/',
      });
      expect(glyph, `${ch} should load AnimCJK glyph`).toBeTruthy();
      expect(glyph.strokes.length).toBeGreaterThan(0);
      expect(glyph.medians.length).toBe(getStrokePaths(ch, strokesMap).length);
    }
    expect(calls.some((p) => p.startsWith('data/arphic_copyleft/animcjk/'))).toBe(true);
  });
});

describe('2. Zero NFC/NFKC aliasing, lone-surrogate rejection, astral-plane codePointAt(0) & fail-closed shards', () => {
  const strokesMap = readJson(join(DATA, 'share_alike/strokes.json')).strokes;
  const eqDoc = readJson(join(DATA, 'original/animcjk-equivalence.json'));
  const approvedSet = new Set(eqDoc.approved);

  beforeEach(() => {
    resetStrokePlayerCaches();
  });

  test('variant and CJK Compatibility pairs are NEVER conflated by NFC/NFKC normalization', async () => {
    expect('者'.normalize('NFC')).toBe('者');
    expect('塚'.normalize('NFC')).toBe('塚');

    const { fetcher: localFetch } = makeLocalDataFetch();
    const shardFetches = [];
    const trackingFetch = async (url) => {
      if (String(url).includes('/arphic_copyleft/animcjk/')) {
        shardFetches.push(String(url));
        return { ok: false, status: 404, json: async () => null };
      }
      return localFetch(url);
    };

    const cases = [
      // [char, expectKvg, expectApproved]
      ['剝', true, false], // U+525D (Jōyō, outside checked)
      ['剥', false, false], // U+5265 (non-Jōyō variant present in AnimCJK shard!)
      ['𠮟', true, false], // U+20B9F (surrogate-pair Jōyō, outside checked)
      ['叱', false, false], // U+53F1 (non-Jōyō variant present in AnimCJK shard!)
      ['﨑', false, false], // U+FA11
      ['崎', true, true], // U+5D0E
      ['者', false, false], // U+FA5B (NFC -> 者!)
      ['者', true, true], // U+8005
      ['塚', false, false], // U+FA10 (NFC -> 塚!)
      ['塚', true, false], // U+585A (rejected in equivalence)
      ['塡', true, true], // U+5861
      ['填', false, false], // U+586B
      ['頰', true, true], // U+9830
      ['頬', false, false], // U+982C (present in AnimCJK shard!)
      ['瘦', false, false], // U+7626
      ['痩', true, true], // U+75E9
      ['麵', false, false], // U+9EB5
      ['麺', true, true], // U+9EBA
    ];

    for (const [ch, expectKvg, expectApproved] of cases) {
      expect(hasKanjiVgStrokes(ch, strokesMap), `KanjiVG(${ch})`).toBe(expectKvg);
      expect(Boolean(getStrokePaths(ch, strokesMap)), `getStrokePaths(${ch})`).toBe(expectKvg);
      expect(isAnimcjkApproved(ch, approvedSet), `approved(${ch})`).toBe(expectApproved);

      if (!expectApproved) {
        const res = await loadAnimcjkGlyph(ch, {
          fetch: trackingFetch,
          baseUrl: 'http://local.test/',
        });
        expect(res, `unapproved ${ch} must return null`).toBeNull();
      }
    }
    expect(shardFetches).toEqual([]);
  });

  test('rejects lone UTF-16 surrogates (\\uD800, \\uDC00 -> null) while handling astral 𠮟 (U+20B9F) via codePointAt(0)', async () => {
    expect(exactSingleGlyph('\uD800')).toBeNull();
    expect(exactSingleGlyph('\uDC00')).toBeNull();
    expect(exactSingleGlyph('\uDFFF')).toBeNull();
    expect(animcjkShardId('\uD800')).toBeNull();
    expect(animcjkShardId('\uDC00')).toBeNull();
    expect(isAnimcjkApproved('\uD800', new Set(['\uD800']))).toBe(false);
    expect(getStrokePaths('\uD800', strokesMap)).toBeNull();

    expect('𠮟'.length).toBe(2); // UTF-16 surrogate pair
    expect(exactSingleGlyph('𠮟')).toBe('𠮟');
    expect(exactSingleGlyph('永学')).toBeNull();
    expect(exactSingleGlyph(' 永')).toBeNull();
    expect(exactSingleGlyph('')).toBeNull();
    expect(exactSingleGlyph(null)).toBeNull();

    // U+20B9F = 134047; 134047 % 16 = 15 = '0f' (charCodeAt(0)=0xD842 would wrongly give '02')
    expect(animcjkShardId('𠮟')).toBe('0f');
    expect(animcjkShardId('永学')).toBeNull();

    // Isolated mock manifest approving 𠮟 proves astral-plane shard URL uses '0f.json' and 404 returns null cleanly
    const requested = [];
    const glyph = await loadAnimcjkGlyph('𠮟', {
      baseUrl: 'http://local.test/',
      fresh: true,
      fetch: async (url) => {
        requested.push(String(url));
        if (String(url).endsWith('animcjk-equivalence.json')) {
          return { ok: true, status: 200, json: async () => ({ approved: ['𠮟'] }) };
        }
        return { ok: false, status: 404, json: async () => null };
      },
    });
    expect(requested).toEqual([
      'http://local.test/data/original/animcjk-equivalence.json',
      'http://local.test/data/arphic_copyleft/animcjk/0f.json',
    ]);
    expect(glyph).toBeNull();

    // Reject multi-grapheme / whitespace strings in all predicates
    expect(isAnimcjkApproved('永学', approvedSet)).toBe(false);
    expect(isAnimcjkApproved(' 永', approvedSet)).toBe(false);
    expect(getStrokePaths('永学', strokesMap)).toBeNull();
  });

  test('missing or failing shard/manifest fails closed to KanjiVG without throwing', async () => {
    const { fetcher: localFetch } = makeLocalDataFetch();
    const atlas = await loadStrokeAtlas({ fetch: localFetch, baseUrl: 'http://local.test/' });

    const missingShardFetch = async (url) => {
      if (String(url).includes('animcjk-equivalence.json')) {
        return localFetch(url);
      }
      return { ok: false, status: 404, json: async () => null };
    };
    const glyph = await loadAnimcjkGlyph('永', {
      fetch: missingShardFetch,
      baseUrl: 'http://local.test/',
      fresh: true,
    });
    expect(glyph).toBeNull();

    const resolved = await resolveLbmGlyphSource('永', {
      atlas,
      fetch: missingShardFetch,
      baseUrl: 'http://local.test/',
      fresh: true,
    });
    expect(resolved.state).toBe('ready');
    expect(resolved.glyphSource).toBe('kanjivg');
    expect(resolved.animcjkGlyph).toBeNull();
    expect(resolved.paths).toHaveLength(5);

    const deadManifestSet = await loadAnimcjkEquivalence({
      fetch: async () => ({ ok: false, status: 500, json: async () => null }),
      baseUrl: 'http://local.test/',
      fresh: true,
    });
    expect(deadManifestSet.size).toBe(0);
  });

  test('speed preset resolution matches Writing Room steps (0.55 / 1.1 / 2.2)', () => {
    expect(STROKE_PLAYER_SPEEDS).toEqual({ slow: 0.55, normal: 1.1, fast: 2.2 });
    expect(resolveStrokeSpeed('slow')).toEqual({ preset: 'slow', value: 0.55, rate: 0.5 });
    expect(resolveStrokeSpeed('normal')).toEqual({ preset: 'normal', value: 1.1, rate: 1 });
    expect(resolveStrokeSpeed('fast')).toEqual({ preset: 'fast', value: 2.2, rate: 2 });
    expect(resolveStrokeSpeed('invalid')).toEqual({ preset: 'normal', value: 1.1, rate: 1 });
  });
});

describe('3. Singleton caches, primeStrokeAtlas sharing, zero-cycle architecture & duplicate removal', () => {
  beforeEach(() => {
    resetStrokePlayerCaches();
  });

  test('concurrent loadStrokeAtlas() and loadAnimcjkEquivalence() calls invoke fetch exactly ONCE', async () => {
    let atlasFetchCount = 0;
    let eqFetchCount = 0;
    const atlasPayload = { strokes: { 永: ['M1,1 L10,10'] } };
    const eqPayload = { approved: ['永'] };

    const delayedFetch = async (url) => {
      await new Promise((r) => globalThis.setTimeout(r, 15));
      if (String(url).includes('strokes.json')) {
        atlasFetchCount += 1;
        return { ok: true, status: 200, json: async () => atlasPayload };
      }
      eqFetchCount += 1;
      return { ok: true, status: 200, json: async () => eqPayload };
    };

    const [a1, a2, a3, a4] = await Promise.all([
      loadStrokeAtlas({ fetch: delayedFetch, baseUrl: 'http://local.test/' }),
      loadStrokeAtlas({ fetch: delayedFetch, baseUrl: 'http://local.test/' }),
      loadStrokeAtlas({ fetch: delayedFetch, baseUrl: 'http://local.test/' }),
      loadStrokeAtlas({ fetch: delayedFetch, baseUrl: 'http://local.test/' }),
    ]);
    expect(atlasFetchCount).toBe(1);
    expect(a1).toBe(a2);
    expect(a2).toBe(a3);
    expect(a3).toBe(a4);
    expect(getStrokeStartPoints('永')).toEqual([{ n: 1, x: 1, y: 1 }]);

    const [e1, e2, e3] = await Promise.all([
      loadAnimcjkEquivalence({ fetch: delayedFetch, baseUrl: 'http://local.test/' }),
      loadAnimcjkEquivalence({ fetch: delayedFetch, baseUrl: 'http://local.test/' }),
      loadAnimcjkEquivalence({ fetch: delayedFetch, baseUrl: 'http://local.test/' }),
    ]);
    expect(eqFetchCount).toBe(1);
    // Every caller receives a fresh defensive Set copy (cannot mutate shared cache)
    expect(e1).not.toBe(e2);
    expect(e2).not.toBe(e3);
    expect(e1.has('永')).toBe(true);
    expect(e2.has('永')).toBe(true);
    expect(e3.has('永')).toBe(true);
  });

  test('loadAnimcjkEquivalence returns fresh Set copies and isolates custom URL fetches from canonical cache', async () => {
    const requestedUrls = [];
    const mockFetch = async (url) => {
      const u = String(url);
      requestedUrls.push(u);
      if (u.includes('poisoned-manifest.json')) {
        return { ok: true, status: 200, json: async () => ({ approved: ['経'] }) };
      }
      if (u.includes('animcjk-equivalence.json')) {
        return { ok: true, status: 200, json: async () => ({ approved: ['永'] }) };
      }
      if (u.includes('animcjk/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            経: {
              strokes: ['M0,0 L10,10'],
              medians: [
                [
                  [0, 0],
                  [10, 10],
                ],
              ],
            },
            永: {
              strokes: ['M0,0 L10,10'],
              medians: [
                [
                  [0, 0],
                  [10, 10],
                ],
              ],
            },
          }),
        };
      }
      return { ok: false, status: 404 };
    };

    // 1. Custom URL fetch must NEVER populate the shared canonical equivalence cache
    const customSet = await loadAnimcjkEquivalence({
      url: 'http://custom.test/poisoned-manifest.json',
      fetch: mockFetch,
    });
    expect(customSet.has('経')).toBe(true);

    // Canonical load must fetch canonical manifest (not the custom URL's result!)
    const canon1 = await loadAnimcjkEquivalence({ fetch: mockFetch });
    expect(canon1.has('永')).toBe(true);
    expect(canon1.has('経')).toBe(false);

    // 2. Mutating a returned Set must NEVER poison subsequent callers or glyph gating
    canon1.add('経');
    canon1.delete('永');
    const canon2 = await loadAnimcjkEquivalence({ fetch: mockFetch });
    expect(canon2).not.toBe(canon1);
    expect(canon2.has('永')).toBe(true);
    expect(canon2.has('経')).toBe(false);

    // 3. loadAnimcjkGlyph ignores custom options.url for equivalence and still rejects 経 with 0 shard fetches
    const shardRequestsBefore = requestedUrls.filter((u) => u.includes('animcjk/')).length;
    const keiGlyph = await loadAnimcjkGlyph('経', {
      url: 'http://custom.test/poisoned-manifest.json',
      fetch: mockFetch,
    });
    expect(keiGlyph).toBeNull();
    expect(requestedUrls.filter((u) => u.includes('animcjk/')).length).toBe(shardRequestsBefore);
  });

  test('slow in-flight loadStrokeAtlas() fetch cannot overwrite a later primeStrokeAtlas() call', async () => {
    let releaseSlowFetch;
    const slowGate = new Promise((resolve) => {
      releaseSlowFetch = resolve;
    });
    const slowFetch = async () => {
      await slowGate;
      return {
        ok: true,
        status: 200,
        json: async () => ({ strokes: { 一: ['M0,50 L100,50'] } }),
      };
    };

    const slowPromise = loadStrokeAtlas({ fetch: slowFetch });
    // Corridor boot finishes and primes the canonical atlas while slowFetch is still in flight
    primeStrokeAtlas({ 永: ['M45,12 L55,20'] });
    releaseSlowFetch();
    const slowResolved = await slowPromise;

    const current = await loadStrokeAtlas();
    expect(getStrokePaths('永', slowResolved)).toEqual(['M45,12 L55,20']);
    expect(getStrokePaths('永', current)).toEqual(['M45,12 L55,20']);
    expect(getStrokePaths('永')).toEqual(['M45,12 L55,20']);
    expect(getStrokePaths('一', current)).toBeNull();
    expect(getStrokePaths('一')).toBeNull();

    // Failing / rejecting older fetch after primeStrokeAtlas() must return primed atlas (never {})
    resetStrokePlayerCaches();
    let releaseFailFetch;
    const failGate = new Promise((resolve) => {
      releaseFailFetch = resolve;
    });
    const failingPromise = loadStrokeAtlas({
      fetch: async () => {
        await failGate;
        return { ok: false, status: 500 };
      },
    });
    primeStrokeAtlas({ 永: ['M45,12 L55,20'] });
    releaseFailFetch();
    expect(getStrokePaths('永', await failingPromise)).toEqual(['M45,12 L55,20']);

    resetStrokePlayerCaches();
    let releaseRejectFetch;
    const rejectGate = new Promise((resolve) => {
      releaseRejectFetch = resolve;
    });
    const rejectingPromise = loadStrokeAtlas({
      fetch: async () => {
        await rejectGate;
        throw new Error('network-aborted');
      },
    });
    primeStrokeAtlas({ 永: ['M45,12 L55,20'] });
    releaseRejectFetch();
    expect(getStrokePaths('永', await rejectingPromise)).toEqual(['M45,12 L55,20']);
  });

  test('primeStrokeAtlas and window.__BUNKI_STROKE_ATLAS__ reuse Corridor boot atlas with ZERO network fetches', async () => {
    const prevFetch = globalThis.fetch;
    try {
      globalThis.fetch = async () => {
        throw new Error('Network unavailable — must not refetch primed stroke atlas');
      };
      primeStrokeAtlas({ 永: ['M45,12 L55,20', 'M30,36 L55,36'] });
      const atlas = await loadStrokeAtlas();
      expect(getStrokePaths('永', atlas)).toHaveLength(2);
      expect(getStrokePaths('永')).toHaveLength(2);
      expect(hasKanjiVgStrokes('永')).toBe(true);
      expect(getStrokeStartPoints('永')).toEqual([
        { n: 1, x: 45, y: 12 },
        { n: 2, x: 30, y: 36 },
      ]);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  test('supports preloaded window.__CORRIDOR_DATA__ injection with zero network fetch', async () => {
    const prev = globalThis.__CORRIDOR_DATA__;
    try {
      globalThis.__CORRIDOR_DATA__ = {
        'share_alike/strokes': { strokes: { 一: ['M10,54 L99,54'] } },
      };
      const atlas = await loadStrokeAtlas();
      expect(getStrokePaths('一', atlas)).toEqual(['M10,54 L99,54']);
      expect(getStrokeStartPoints('一', atlas)).toEqual([{ n: 1, x: 10, y: 54 }]);
    } finally {
      if (prev === undefined) delete globalThis.__CORRIDOR_DATA__;
      else globalThis.__CORRIDOR_DATA__ = prev;
    }
  });

  test('stroke-player.mjs has ZERO circular imports from corridor.js or worlds.mjs and corridor-ink.js exposes pause/resume', () => {
    const src = readFileSync(join(CORRIDOR, 'modules/stroke-player.mjs'), 'utf8');
    const ast = parseAcorn(src, { ecmaVersion: 'latest', sourceType: 'module' });
    const specifiers = [];
    const forbiddenCalls = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'ImportDeclaration' && typeof node.source?.value === 'string') {
        specifiers.push(node.source.value);
      }
      if (
        node.type === 'ImportExpression' &&
        node.source?.type === 'Literal' &&
        typeof node.source.value === 'string'
      ) {
        specifiers.push(node.source.value);
      }
      if (
        node.type === 'MemberExpression' &&
        !node.computed &&
        node.property?.type === 'Identifier'
      ) {
        if (node.property.name === 'normalize' || node.property.name === 'charCodeAt') {
          forbiddenCalls.push(node.property.name);
        }
      }
      for (const value of Object.values(node)) {
        if (Array.isArray(value)) value.forEach(walk);
        else if (value && typeof value.type === 'string') walk(value);
      }
    };
    walk(ast);

    expect(specifiers.every((s) => !s.includes('corridor.js') && !s.includes('worlds.mjs'))).toBe(
      true,
    );
    expect(forbiddenCalls).toEqual([]);
    expect(MISSING_KANJIVG_MESSAGE).toBe('この字の書き順はまだありません。');

    // Verify corridor-ink.js exposes pause() and resume() on both GPU & GL2 handles
    const inkSrc = readFileSync(join(CORRIDOR, 'corridor-ink.js'), 'utf8');
    expect([...inkSrc.matchAll(/\bpause\(\)\s*\{/gu)]).toHaveLength(2);
    expect([...inkSrc.matchAll(/\bresume\(\)\s*\{/gu)]).toHaveLength(2);
  });

  test('poster-strokes.mjs and prototypes/drift/data/strokes.json are deleted with zero runtime callers', () => {
    expect(existsSync(join(CORRIDOR, 'poster/poster-strokes.mjs'))).toBe(false);
    expect(existsSync(join(REPO, 'prototypes/drift/data/strokes.json'))).toBe(false);

    for (const rel of [
      'poster/poster-app.mjs',
      'poster/poster-canvas.mjs',
      'poster/poster-practice.mjs',
    ]) {
      const text = readFileSync(join(CORRIDOR, rel), 'utf8');
      expect(text, rel).toContain('../modules/stroke-player.mjs');
      expect(text, rel).not.toContain('poster-strokes');
    }

    const runtimeFiles = walkFiles(CORRIDOR).filter((f) => /\.(?:m?js|css|html)$/u.test(f));
    for (const file of runtimeFiles) {
      const text = readFileSync(file, 'utf8');
      expect(text, `stale poster-strokes ref in ${file}`).not.toContain('poster-strokes');
      expect(text, `stale drift/data/strokes ref in ${file}`).not.toContain('drift/data/strokes');
    }

    const authored = readAuthoredCorridor(CORRIDOR);
    expect(authored.files.length).toBeGreaterThan(10);
  });
});

describe('3b. The finished character over the last frame: it never outlives the sheet it ends', () => {
  const INK = import('../prototypes/corridor/corridor-ink.js');
  /** A stage with the brush's canvas on it, and as much of a page as settleInk asks for. */
  const stage = ({ animate = () => {}, motion = () => ({ matches: false }) } = {}) => {
    const on = [];
    const node = (name) => ({
      name,
      style: {},
      setAttribute: () => {},
      animate,
      get isConnected() {
        return on.includes(this);
      },
      after(next) {
        on.splice(on.indexOf(this) + 1, 0, next);
      },
      remove() {
        if (on.includes(this)) on.splice(on.indexOf(this), 1);
      },
    });
    const brush = { ...node('brush'), width: 800 };
    Object.defineProperty(brush, 'isConnected', { get: () => on.includes(brush) });
    on.push(brush);
    let made = 0;
    vi.stubGlobal('document', { createElement: () => node(`still ${(made += 1)}`) });
    vi.stubGlobal('getComputedStyle', () => ({ borderRadius: '8px' }));
    vi.stubGlobal('matchMedia', motion);
    return { brush, names: () => on.map((n) => n.name), on };
  };
  const fail = (why) => () => {
    throw new Error(why);
  };
  const paint = () => {};
  const spec = { gl2Sim: 400 };
  afterEach(() => vi.unstubAllGlobals());

  test.each([
    ['the page cannot animate', { animate: fail('no animate') }],
    ['the page cannot say whether motion is reduced', { motion: fail('no matchMedia') }],
  ])('%s: the still stands at once, and the caller holds it', async (_, missing) => {
    const { settleInk } = await INK;
    const { brush, names } = stage(missing);
    const still = settleInk(brush, spec, { paint });
    expect(names()).toEqual(['brush', 'still 1']);
    expect(still?.name).toBe('still 1');
    expect(still.style.cssText).toContain('pointer-events:none');
    still.remove();
    expect(names()).toEqual(['brush']);
  });

  test('a still that cannot be drawn leaves the last frame, and nothing of itself', async () => {
    const { settleInk } = await INK;
    const { brush, names, on } = stage();
    expect(settleInk(brush, spec, { paint: fail('no 2d') })).toBe(null);
    expect(names()).toEqual(['brush']);
    on.length = 0;
    expect(settleInk(brush, spec, { paint })).toBe(null);
    expect(names()).toEqual([]);
  });

  /** A finished sheet with its handle, as startInk gives it to the page. */
  const finished = async (missing) => {
    const { settling, settleInk } = await INK;
    const { brush, names, on } = stage(missing);
    const log = [];
    const { spec: own, tend } = settling(
      { ...spec, onPhase: (phase) => log.push(phase) },
      () => brush,
      (canvas, asked) => settleInk(canvas, asked, { paint }),
    );
    const engine = {
      ondead: null,
      rewrite: () => own.onPhase('writing'),
      stop: () => log.push(`stopped with ${names().length}`),
    };
    const handle = tend(engine);
    const die = () => {
      if (engine.ondead) engine.ondead();
    };
    own.onPhase('done');
    expect(names()).toEqual(['brush', 'still 1']);
    return { handle, die, names, on, log, own };
  };

  test.each([
    ['with its fade', {}],
    ['without one', { animate: fail('no animate') }],
  ])('finished, written again, finished again %s: one still at most', async (_, missing) => {
    const { handle, names, log, own } = await finished(missing);
    handle.rewrite();
    expect(names()).toEqual(['brush']);
    own.onPhase('done');
    expect(names()).toEqual(['brush', 'still 2']);
    handle.stop();
    expect(names()).toEqual(['brush']);
    expect(log).toEqual(['done', 'writing', 'done', 'stopped with 1']);
  });

  test('a device lost at the end takes its own still away before the classic hand begins', async () => {
    const { handle, die, names, on } = await finished();
    const other = { name: 'another still' };
    on.push(other);
    const met = [];
    handle.ondead = () => met.push(names());
    die();
    expect(met).toEqual([['brush', 'another still']]);
    die();
    expect(met.length).toBe(2);
  });

  test('a device lost before the page has an answer still clears its own still', async () => {
    const { die, names } = await finished();
    die();
    expect(names()).toEqual(['brush']);
  });
});

describe('4. Real browser Playwright verification (reduced-motion, state machine, LBM lifecycle, unstroked Wall, Poster)', () => {
  const strokesMap = readJson(join(DATA, 'share_alike/strokes.json')).strokes;
  const wallDoc = readJson(join(CORRIDOR, 'sky/star7/wall.json'));
  const wallChars = Object.keys(wallDoc.info);
  const unstrokedWallChars = wallChars.filter(
    (ch) => !Object.prototype.hasOwnProperty.call(strokesMap, ch),
  );

  let server;
  let origin;
  let browser;

  beforeAll(async () => {
    const site = resolveCorridorSite();
    server = createServer(async (req, res) => {
      let pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/__stroke-player-harness.html') {
        const reqUrl = new URL(req.url, 'http://127.0.0.1');
        const loadInk = reqUrl.searchParams.get('ink') === '1';
        res.writeHead(200, {
          'cache-control': 'no-store',
          'content-type': 'text/html; charset=utf-8',
        });
        res.end(`<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><link rel="icon"
      href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' rx='3' fill='%239e2b25'/%3E%3Ctext x='8' y='12' font-size='11' text-anchor='middle' fill='%23fcfbf6' font-family='serif'%3E回%3C/text%3E%3C/svg%3E" /><title>Stroke Player Harness</title></head>
<body>
<div id="mount" style="width:240px;"></div>
<script type="module">
  import * as sp from '/modules/stroke-player.mjs';
  window.__SP__ = sp;
  ${loadInk ? "import * as ink from '/corridor-ink.js'; window.__INK__ = ink;" : ''}
</script>
</body>
</html>`);
        return;
      }
      if (pathname.endsWith('/')) pathname += 'index.html';
      const file = normalize(join(site, pathname));
      try {
        if (!file.startsWith(site + sep)) throw new Error('outside site');
        const body = await readFile(file);
        res.writeHead(200, {
          'cache-control': 'no-store',
          'content-type': MIME_TYPES[extname(file)] || 'application/octet-stream',
        });
        res.end(body);
      } catch {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
      }
    });
    await new Promise((done) => server.listen(0, '127.0.0.1', done));
    origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({
      headless: true,
      executablePath: process.env.CHROMIUM_PATH || undefined,
    });
  }, 300000);

  afterAll(async () => {
    await browser?.close();
    if (server) await new Promise((done) => server.close(done));
    if (!process.env.KAIRO_EVIDENCE_DIR && process.env.KAIRO_KEEP_TEST_EVIDENCE !== '1') {
      rmSync(resolveCorridorEvidence(), { recursive: true, force: true });
    }
  });

  test('Wall corpus has exact 5,477 kanji = 2,136 stroked + 3,341 unstroked', () => {
    expect(wallChars).toHaveLength(5477);
    expect(unstrokedWallChars).toHaveLength(3341);
    expect(wallChars.length - unstrokedWallChars.length).toBe(2136);
  });

  test('prefers-reduced-motion renders static complete strokes (dashoffset === 0), labels 1..N, and 0 rAF ticks', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${origin}/__stroke-player-harness.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__SP__), null, { timeout: 10000 });

    const result = await page.evaluate(async () => {
      let rafCalls = 0;
      const origRaf = window.requestAnimationFrame;
      window.requestAnimationFrame = (cb) => {
        rafCalls += 1;
        return origRaf(cb);
      };

      const { mountStrokePlayer } = window.__SP__;
      const mount = document.getElementById('mount');
      const inspect = async (ch) => {
        const box = document.createElement('div');
        mount.append(box);
        const player = mountStrokePlayer(box, { char: ch, autoplay: true });
        await player.ready;
        player.replay();
        player.play();
        await new Promise((r) => window.setTimeout(r, 120));
        const inkPaths = [...box.querySelectorAll('.kp-stroke-inks path')];
        const offsets = inkPaths.map((p) => Number.parseFloat(p.style.strokeDashoffset || 'NaN'));
        const labels = [...box.querySelectorAll('.kp-stroke-nums text')].map((t) => t.textContent);
        const state = {
          char: ch,
          reducedAttr: box.dataset.reducedMotion,
          strokeState: box.dataset.strokeState,
          glyphSource: box.dataset.glyphSource,
          pathCount: inkPaths.length,
          offsets,
          labels,
          playing: player.isPlaying(),
        };
        player.destroy();
        return state;
      };

      const ei = await inspect('永');
      const gaku = await inspect('学');
      return { ei, gaku, rafCalls };
    });

    await context.close();

    expect(errors).toEqual([]);
    expect(result.rafCalls).toBe(0);

    expect(result.ei.reducedAttr).toBe('1');
    expect(result.ei.strokeState).toBe('ready');
    expect(result.ei.glyphSource).toBe('kanjivg');
    expect(result.ei.pathCount).toBe(5);
    expect(result.ei.offsets).toEqual([0, 0, 0, 0, 0]);
    expect(result.ei.labels).toEqual(['1', '2', '3', '4', '5']);
    expect(result.ei.playing).toBe(false);

    expect(result.gaku.reducedAttr).toBe('1');
    expect(result.gaku.pathCount).toBe(8);
    expect(result.gaku.offsets).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(result.gaku.labels).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(result.gaku.playing).toBe(false);
  }, 60000);

  test('live prefers-reduced-motion toggle mid-playback immediately cancels rAF, shows all strokes + labels 1..N, schedules 0 further frames', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto(`${origin}/__stroke-player-harness.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__SP__), null, { timeout: 10000 });

    const res = await page.evaluate(async () => {
      let nowMs = 1000;
      const origNow = window.performance.now.bind(window.performance);
      window.performance.now = () => nowMs;

      let nextId = 1;
      const pending = new Map();
      const cancelled = [];
      let scheduledAfterToggle = 0;
      let toggled = false;
      window.requestAnimationFrame = (cb) => {
        if (toggled) scheduledAfterToggle += 1;
        const id = nextId++;
        pending.set(id, cb);
        return id;
      };
      window.cancelAnimationFrame = (id) => {
        cancelled.push(id);
        pending.delete(id);
      };

      const listeners = new Set();
      const fakeMql = {
        matches: false,
        media: '(prefers-reduced-motion: reduce)',
        addEventListener: (_type, fn) => listeners.add(fn),
        removeEventListener: (_type, fn) => listeners.delete(fn),
      };
      const origMatchMedia = window.matchMedia.bind(window);
      window.matchMedia = (q) =>
        q === '(prefers-reduced-motion: reduce)' ? fakeMql : origMatchMedia(q);

      try {
        const { mountStrokePlayer } = window.__SP__;
        const box = document.getElementById('mount');
        const player = mountStrokePlayer(box, { char: '学', autoplay: true, showNumbers: false });
        await player.ready;

        // Tick once mid-playback (stroke 1 partially drawn)
        nowMs += 150;
        const [firstId, firstCb] = [...pending.entries()][0];
        pending.delete(firstId);
        firstCb(nowMs);

        const beforeToggle = {
          playing: player.isPlaying(),
          pendingCount: pending.size,
          reducedAttr: box.dataset.reducedMotion,
          numLabels: box.querySelectorAll('.kp-stroke-nums text').length,
          currentStroke: player.getState().currentStroke,
        };

        // Enable prefers-reduced-motion: reduce live mid-playback
        toggled = true;
        fakeMql.matches = true;
        for (const fn of listeners) fn({ matches: true, media: fakeMql.media });

        const afterToggle = {
          playing: player.isPlaying(),
          pendingCount: pending.size,
          cancelledCount: cancelled.length,
          scheduledAfterToggle,
          reducedAttr: box.dataset.reducedMotion,
          currentStroke: player.getState().currentStroke,
          offsets: [...box.querySelectorAll('.kp-stroke-inks path')].map((p) =>
            Number.parseFloat(p.style.strokeDashoffset || 'NaN'),
          ),
          labels: [...box.querySelectorAll('.kp-stroke-nums text')].map((t) => t.textContent),
        };
        player.destroy();
        return { beforeToggle, afterToggle, remainingListeners: listeners.size };
      } finally {
        window.performance.now = origNow;
        window.matchMedia = origMatchMedia;
      }
    });

    await context.close();

    expect(errors).toEqual([]);
    expect(res.beforeToggle.playing).toBe(true);
    expect(res.beforeToggle.pendingCount).toBe(1);
    expect(res.beforeToggle.reducedAttr).toBe('0');
    expect(res.beforeToggle.numLabels).toBe(0);

    expect(res.afterToggle.playing).toBe(false);
    expect(res.afterToggle.pendingCount).toBe(0);
    expect(res.afterToggle.cancelledCount).toBeGreaterThanOrEqual(1);
    expect(res.afterToggle.scheduledAfterToggle).toBe(0);
    expect(res.afterToggle.reducedAttr).toBe('1');
    expect(res.afterToggle.currentStroke).toBe(8);
    expect(res.afterToggle.offsets).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(res.afterToggle.labels).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(res.remainingListeners).toBe(0);
  }, 60000);

  test('toggling stroke numbers mid-replay (at stroke 2 of 3) and at step 0 NEVER jumps playback position or clock anchor', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`${origin}/__stroke-player-harness.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__SP__), null, { timeout: 10000 });

    const res = await page.evaluate(async () => {
      let nowMs = 5000;
      window.performance.now = () => nowMs;
      let nextId = 1;
      const pending = new Map();
      window.requestAnimationFrame = (cb) => {
        const id = nextId++;
        pending.set(id, cb);
        return id;
      };
      window.cancelAnimationFrame = (id) => pending.delete(id);

      const tick = (deltaMs) => {
        nowMs += deltaMs;
        const entry = [...pending.entries()][0];
        if (!entry) return false;
        pending.delete(entry[0]);
        entry[1](nowMs);
        return true;
      };

      const { mountStrokePlayer } = window.__SP__;
      const box = document.getElementById('mount');
      // 川 has 3 strokes
      const player = mountStrokePlayer(box, { char: '川', autoplay: true, showNumbers: false });
      await player.ready;

      // Advance clock until we are strictly inside stroke 2 (partially drawn)
      let guard = 0;
      while (player.getState().currentStroke < 2 && guard < 30) {
        tick(50);
        guard += 1;
      }
      // Advance slightly inside stroke 2 so it is visibly mid-stroke
      tick(40);
      const offsetsNow = () =>
        [...box.querySelectorAll('.kp-stroke-inks path')].map((p) =>
          Number.parseFloat(p.style.strokeDashoffset || 'NaN'),
        );
      const labelsNow = () =>
        [...box.querySelectorAll('.kp-stroke-nums text')].map((t) => t.textContent);

      const beforeNumToggle = {
        stroke: player.getState().currentStroke,
        playing: player.isPlaying(),
        offsets: offsetsNow(),
        labels: labelsNow(),
      };

      // Toggle numbers ON, then OFF, then ON without advancing clock
      player.setShowNumbers(true);
      const afterOn = {
        stroke: player.getState().currentStroke,
        playing: player.isPlaying(),
        offsets: offsetsNow(),
        labels: labelsNow(),
      };
      player.setShowNumbers(false);
      const afterOff = {
        stroke: player.getState().currentStroke,
        playing: player.isPlaying(),
        offsets: offsetsNow(),
        labels: labelsNow(),
      };
      player.setShowNumbers(true);

      // Next frame must continue monotonically forward along stroke 2 (never jump back to stroke 1!)
      tick(40);
      const afterNextTick = {
        stroke: player.getState().currentStroke,
        offsets: offsetsNow(),
        labels: labelsNow(),
      };

      // Part B: At step 0, toggling stroke numbers must STAY at step 0 (never jump to completed glyph!)
      player.goToStep(0);
      const atStep0Before = {
        stroke: player.getState().currentStroke,
        offsets: offsetsNow(),
      };
      player.setShowNumbers(false);
      const atStep0Off = {
        stroke: player.getState().currentStroke,
        offsets: offsetsNow(),
        labels: labelsNow(),
      };
      player.setShowNumbers(true);
      const atStep0On = {
        stroke: player.getState().currentStroke,
        offsets: offsetsNow(),
        labels: labelsNow(),
      };

      player.destroy();
      return {
        beforeNumToggle,
        afterOn,
        afterOff,
        afterNextTick,
        atStep0Before,
        atStep0Off,
        atStep0On,
      };
    });

    await context.close();

    expect(errors).toEqual([]);
    expect(res.beforeNumToggle.stroke).toBe(2);
    expect(res.beforeNumToggle.playing).toBe(true);
    expect(res.beforeNumToggle.labels).toEqual([]);

    // Exact same stroke & dashoffsets preserved when toggling numbers ON and OFF
    expect(res.afterOn.stroke).toBe(2);
    expect(res.afterOn.playing).toBe(true);
    expect(res.afterOn.offsets).toEqual(res.beforeNumToggle.offsets);
    expect(res.afterOn.labels).toEqual(['1', '2', '3']);

    expect(res.afterOff.stroke).toBe(2);
    expect(res.afterOff.playing).toBe(true);
    expect(res.afterOff.offsets).toEqual(res.beforeNumToggle.offsets);
    expect(res.afterOff.labels).toEqual([]);

    // Monotonic forward advance after toggle (stroke >= 2, stroke 2 dashoffset strictly decreased)
    expect(res.afterNextTick.stroke).toBeGreaterThanOrEqual(2);
    expect(res.afterNextTick.offsets[1]).toBeLessThan(res.beforeNumToggle.offsets[1]);
    expect(res.afterNextTick.labels).toEqual(['1', '2', '3']);

    // Step 0 stays strictly at step 0 with all 3 strokes hidden
    expect(res.atStep0Before.stroke).toBe(0);
    expect(res.atStep0Before.offsets.every((v) => v > 0)).toBe(true);
    expect(res.atStep0Off.stroke).toBe(0);
    expect(res.atStep0Off.offsets).toEqual(res.atStep0Before.offsets);
    expect(res.atStep0Off.labels).toEqual([]);
    expect(res.atStep0On.stroke).toBe(0);
    expect(res.atStep0On.offsets).toEqual(res.atStep0Before.offsets);
    expect(res.atStep0On.labels).toEqual(['1', '2', '3']);
  }, 60000);

  test('Tier 1 LBM lifecycle: autoplay:false, genuine pause/resume, switch teardown (一 → 二 → destroy), stale GPU fallback guard, and reduced-motion stepping', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(`${origin}/__stroke-player-harness.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__SP__), null, { timeout: 10000 });

    const lifecycle = await page.evaluate(async () => {
      const { mountStrokePlayer } = window.__SP__;
      const mount = document.getElementById('mount');

      // --- Part A: autoplay:false, pause(), resume() (play without restart), and complete -> play (rewrite) ---
      const boxA = document.createElement('div');
      mount.append(boxA);
      const aLog = { paintStill: 0, startInk: 0, pause: 0, resume: 0, rewrite: 0, stop: 0 };
      let activeSpecA = null;
      let pausedA = false;

      const inkModuleA = {
        deriveStrokes: (s) => s.map((_, i) => ({ id: i })),
        strokesFromKanjiVG: (p) => p.map((_, i) => ({ id: i })),
        paintStillFor: () => {
          aLog.paintStill += 1;
        },
        startInk: async (_canvas, spec) => {
          aLog.startInk += 1;
          activeSpecA = spec;
          pausedA = false;
          spec.onPhase?.('writing');
          return {
            kind: 'stub',
            ondead: null,
            setSpeed: () => {},
            pause: () => {
              aLog.pause += 1;
              pausedA = true;
              spec.onPhase?.('paused');
            },
            resume: () => {
              aLog.resume += 1;
              pausedA = false;
              spec.onPhase?.('resumed');
            },
            rewrite: () => {
              aLog.rewrite += 1;
              pausedA = false;
              spec.onPhase?.('writing');
            },
            stop: () => {
              aLog.stop += 1;
            },
          };
        },
      };

      const pA = mountStrokePlayer(boxA, {
        char: '学',
        tier: 'lbm',
        autoplay: false,
        inkModule: inkModuleA,
      });
      await pA.ready;
      const afterAutoplayFalse = {
        playing: pA.isPlaying(),
        tierActive: boxA.dataset.tierActive,
        startInk: aLog.startInk,
        paintStill: aLog.paintStill,
      };

      // Play from idle -> launches startInk, advances strokes 1 and 2
      pA.play();
      await new Promise((r) => window.setTimeout(r, 20));
      activeSpecA.onStroke(0);
      activeSpecA.onStroke(1);
      const beforePause = {
        playing: pA.isPlaying(),
        currentStroke: pA.getState().currentStroke,
        startInk: aLog.startInk,
      };

      // Pause genuinely halts brush & counter
      pA.pause();
      // Even if a stray stroke callback fires while paused, counter must NOT advance
      activeSpecA.onStroke(2);
      const whilePaused = {
        playing: pA.isPlaying(),
        pausedFlag: pausedA,
        pauseCalls: aLog.pause,
        currentStroke: pA.getState().currentStroke,
      };

      // Play from paused -> resumes WITHOUT calling rewrite() or resetting stroke to 0!
      pA.play();
      const afterResume = {
        playing: pA.isPlaying(),
        pausedFlag: pausedA,
        resumeCalls: aLog.resume,
        rewriteCalls: aLog.rewrite,
        currentStroke: pA.getState().currentStroke,
      };
      activeSpecA.onStroke(2);
      const afterContinuedStroke = pA.getState().currentStroke;

      // Finish -> then play() restarts via rewrite()
      activeSpecA.onPhase('done');
      const afterDone = { playing: pA.isPlaying(), currentStroke: pA.getState().currentStroke };
      pA.play();
      const afterReplayDone = { playing: pA.isPlaying(), rewriteCalls: aLog.rewrite };
      pA.destroy();

      // --- Part B: Character switch (一 → 二 → destroy) stops BOTH handles & blocks delayed GPU fallback ---
      const boxB = document.createElement('div');
      mount.append(boxB);
      const handles = [];
      let mountIdx = 0;
      const inkModuleB = {
        deriveStrokes: (s) => s.map((_, i) => ({ id: i })),
        strokesFromKanjiVG: (p) => p.map((_, i) => ({ id: i })),
        paintStillFor: () => {},
        startInk: async (_canvas, spec) => {
          const idx = ++mountIdx;
          const rec = { idx, stopped: 0, spec };
          const h = {
            kind: 'stub',
            ondead: null,
            setSpeed: () => {},
            pause: () => {},
            resume: () => {},
            rewrite: () => {},
            stop: () => {
              rec.stopped += 1;
            },
          };
          rec.handle = h;
          handles.push(rec);
          return h;
        },
      };

      const pB = mountStrokePlayer(boxB, {
        char: '一',
        tier: 'lbm',
        autoplay: true,
        inkModule: inkModuleB,
      });
      await pB.ready;
      const firstStoppedBeforeSwitch = handles[0].stopped;
      await pB.setKanji('二', true);
      const firstStoppedAfterSwitch = handles[0].stopped;
      const secondStoppedBeforeDestroy = handles[1].stopped;

      // Fire stale delayed callbacks from 一 (freshCanvas + ondead + onStroke) while 二 is mounted!
      const liveCanvasTwo = boxB.querySelector('canvas');
      let staleFreshCanvasThrew = false;
      try {
        handles[0].spec.freshCanvas();
      } catch {
        staleFreshCanvasThrew = true;
      }
      handles[0].handle.ondead?.();
      handles[0].spec.onStroke?.(0);
      const canvasTwoPreserved = boxB.querySelector('canvas') === liveCanvasTwo;
      const tierStillLbm = boxB.dataset.tierActive === 'lbm';
      const strokeNotClobbered = pB.getState().currentStroke === 0;

      pB.destroy();
      const bothStoppedAfterDestroy = handles.map((h) => h.stopped);

      // --- Part C: Reduced-motion Tier 1 stepping visibly switches to stepped SVG ---
      const boxC = document.createElement('div');
      mount.append(boxC);
      const pC = mountStrokePlayer(boxC, {
        char: '川',
        tier: 'lbm',
        reducedMotion: true,
        inkModule: inkModuleB,
      });
      await pC.ready;
      const reducedTierBeforeStep = {
        tierActive: boxC.dataset.tierActive,
        canvasCount: boxC.querySelectorAll('canvas').length,
        currentStroke: pC.getState().currentStroke,
      };
      pC.goToStep(1);
      const reducedTierAfterStep1 = {
        tierActive: boxC.dataset.tierActive,
        canvasCount: boxC.querySelectorAll('canvas').length,
        currentStroke: pC.getState().currentStroke,
        inkOpacity: getComputedStyle(boxC.querySelector('.kp-stroke-inks')).opacity,
        offsets: [...boxC.querySelectorAll('.kp-stroke-inks path')].map((p) =>
          Number.parseFloat(p.style.strokeDashoffset || 'NaN'),
        ),
      };
      pC.destroy();

      return {
        afterAutoplayFalse,
        beforePause,
        whilePaused,
        afterResume,
        afterContinuedStroke,
        afterDone,
        afterReplayDone,
        firstStoppedBeforeSwitch,
        firstStoppedAfterSwitch,
        secondStoppedBeforeDestroy,
        staleFreshCanvasThrew,
        canvasTwoPreserved,
        tierStillLbm,
        strokeNotClobbered,
        bothStoppedAfterDestroy,
        reducedTierBeforeStep,
        reducedTierAfterStep1,
      };
    });

    await context.close();

    expect(errors).toEqual([]);
    // Part A assertions
    expect(lifecycle.afterAutoplayFalse).toEqual({
      playing: false,
      tierActive: 'lbm-still',
      startInk: 0,
      paintStill: 1,
    });
    expect(lifecycle.beforePause).toEqual({ playing: true, currentStroke: 2, startInk: 1 });
    expect(lifecycle.whilePaused).toEqual({
      playing: false,
      pausedFlag: true,
      pauseCalls: 1,
      currentStroke: 2,
    });
    expect(lifecycle.afterResume).toEqual({
      playing: true,
      pausedFlag: false,
      resumeCalls: 1,
      rewriteCalls: 0,
      currentStroke: 2,
    });
    expect(lifecycle.afterContinuedStroke).toBe(3);
    expect(lifecycle.afterDone).toEqual({ playing: false, currentStroke: 8 });
    expect(lifecycle.afterReplayDone).toEqual({ playing: true, rewriteCalls: 1 });

    // Part B assertions
    expect(lifecycle.firstStoppedBeforeSwitch).toBe(0);
    expect(lifecycle.firstStoppedAfterSwitch).toBe(1);
    expect(lifecycle.secondStoppedBeforeDestroy).toBe(0);
    expect(lifecycle.staleFreshCanvasThrew).toBe(true);
    expect(lifecycle.canvasTwoPreserved).toBe(true);
    expect(lifecycle.tierStillLbm).toBe(true);
    expect(lifecycle.strokeNotClobbered).toBe(true);
    expect(lifecycle.bothStoppedAfterDestroy).toEqual([1, 1]);

    // Part C assertions (reduced-motion Tier 1 stepping updates visible stage)
    expect(lifecycle.reducedTierBeforeStep).toEqual({
      tierActive: 'lbm-still',
      canvasCount: 1,
      currentStroke: 3,
    });
    expect(lifecycle.reducedTierAfterStep1.tierActive).toBe('svg');
    expect(lifecycle.reducedTierAfterStep1.canvasCount).toBe(0);
    expect(lifecycle.reducedTierAfterStep1.currentStroke).toBe(1);
    expect(lifecycle.reducedTierAfterStep1.inkOpacity).toBe('1');
    expect(lifecycle.reducedTierAfterStep1.offsets[0]).toBe(0);
    expect(lifecycle.reducedTierAfterStep1.offsets[1]).toBeGreaterThan(0);
    expect(lifecycle.reducedTierAfterStep1.offsets[2]).toBeGreaterThan(0);
  }, 60000);

  test('Tier 1 handles Pause+Play during pending startInk() without duplicate engines, preserves early done before resolution, and resumes goToStep(2) from stroke 2', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.addInitScript(() => {
      let fakeNow = 1000;
      let nextId = 1;
      const pending = new Map();
      window.__CLOCK__ = {
        advance(ms) {
          fakeNow += ms;
          const entries = [...pending.entries()];
          pending.clear();
          for (const [, cb] of entries) cb(fakeNow);
        },
        pendingCount() {
          return pending.size;
        },
      };
      performance.now = () => fakeNow;
      window.requestAnimationFrame = (cb) => {
        const id = nextId++;
        pending.set(id, cb);
        return id;
      };
      window.cancelAnimationFrame = (id) => {
        pending.delete(id);
      };
    });

    await page.goto(`${origin}/__stroke-player-harness.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__SP__), null, { timeout: 10000 });

    const res = await page.evaluate(async () => {
      const { mountStrokePlayer } = window.__SP__;
      const mount = document.getElementById('mount');

      // --- Part A: Pause + Play while startInk() is still pending spawns ONLY ONE ink engine ---
      const boxA = document.createElement('div');
      mount.append(boxA);
      let startInkCallsA = 0;
      let pauseCallsA = 0;
      let stopCallsA = 0;
      let resolveStartInkA;
      let signalStartInkEnteredA;
      const startInkEnteredA = new Promise((resolve) => {
        signalStartInkEnteredA = resolve;
      });
      let capturedSpecA = null;

      const inkModuleA = {
        deriveStrokes: (s) => s.map((_, i) => ({ id: i })),
        strokesFromKanjiVG: (p) => p.map((_, i) => ({ id: i })),
        paintStillFor: () => {},
        startInk: (_canvas, spec) => {
          startInkCallsA += 1;
          capturedSpecA = spec;
          signalStartInkEnteredA();
          return new Promise((resolve) => {
            resolveStartInkA = resolve;
          });
        },
      };

      const pA = mountStrokePlayer(boxA, {
        char: '川',
        tier: 'lbm',
        autoplay: true,
        inkModule: inkModuleA,
      });
      await startInkEnteredA;
      pA.pause();
      const midPause = { playing: pA.isPlaying(), startInkCalls: startInkCallsA };
      pA.play();
      const midResume = { playing: pA.isPlaying(), startInkCalls: startInkCallsA };
      resolveStartInkA({
        kind: 'stub',
        ondead: null,
        setSpeed: () => {},
        pause: () => {
          pauseCallsA += 1;
        },
        resume: () => {},
        rewrite: () => {},
        stop: () => {
          stopCallsA += 1;
        },
      });
      await pA.ready;
      const afterStartResolve = {
        playing: pA.isPlaying(),
        startInkCalls: startInkCallsA,
        pauseCalls: pauseCallsA,
        stopCalls: stopCallsA,
        hasSpec: Boolean(capturedSpecA),
      };
      pA.destroy();

      // --- Part B: Early 'done' notification before startInk() resolves is preserved (not clobbered to playing:true) ---
      const boxB = document.createElement('div');
      mount.append(boxB);
      const inkModuleB = {
        deriveStrokes: (s) => s.map((_, i) => ({ id: i })),
        strokesFromKanjiVG: (p) => p.map((_, i) => ({ id: i })),
        paintStillFor: () => {},
        startInk: async (_canvas, spec) => {
          spec.onPhase?.('writing');
          spec.onStroke?.(0);
          spec.onStroke?.(1);
          spec.onStroke?.(2);
          spec.onPhase?.('done');
          await Promise.resolve();
          return {
            kind: 'stub',
            ondead: null,
            setSpeed: () => {},
            pause: () => {},
            resume: () => {},
            rewrite: () => {},
            stop: () => {},
          };
        },
      };
      const pB = mountStrokePlayer(boxB, {
        char: '川',
        tier: 'lbm',
        autoplay: true,
        inkModule: inkModuleB,
      });
      await pB.ready;
      const earlyDoneState = {
        playing: pB.isPlaying(),
        statePlaying: pB.getState().playing,
        currentStroke: pB.getState().currentStroke,
        strokeState: boxB.dataset.strokeState,
      };
      pB.destroy();

      // --- Part B2: Early 'done' -> play() BEFORE startInk() resolves triggers rewrite() on resolution ---
      const boxB2 = document.createElement('div');
      mount.append(boxB2);
      let startInkCallsB2 = 0;
      let rewriteCallsB2 = 0;
      let resolveStartInkB2;
      let signalDoneFiredB2;
      const doneFiredB2 = new Promise((resolve) => {
        signalDoneFiredB2 = resolve;
      });
      const inkModuleB2 = {
        deriveStrokes: (s) => s.map((_, i) => ({ id: i })),
        strokesFromKanjiVG: (p) => p.map((_, i) => ({ id: i })),
        paintStillFor: () => {},
        startInk: (_canvas, spec) => {
          startInkCallsB2 += 1;
          spec.onPhase?.('writing');
          spec.onStroke?.(0);
          spec.onStroke?.(1);
          spec.onStroke?.(2);
          spec.onPhase?.('done');
          signalDoneFiredB2();
          return new Promise((resolve) => {
            resolveStartInkB2 = resolve;
          });
        },
      };
      const pB2 = mountStrokePlayer(boxB2, {
        char: '川',
        tier: 'lbm',
        autoplay: true,
        inkModule: inkModuleB2,
      });
      await doneFiredB2;
      pB2.play();
      resolveStartInkB2({
        kind: 'stub',
        ondead: null,
        setSpeed: () => {},
        pause: () => {},
        resume: () => {},
        rewrite: () => {
          rewriteCallsB2 += 1;
        },
        stop: () => {},
      });
      await pB2.ready;
      const earlyDoneThenPlayState = {
        startInkCalls: startInkCallsB2,
        rewriteCalls: rewriteCallsB2,
        playing: pB2.isPlaying(),
        statePlaying: pB2.getState().playing,
        currentStroke: pB2.getState().currentStroke,
      };
      pB2.destroy();

      // --- Part C: goToStep(2) on a 3-stroke Tier 1 glyph clears lbmPrepared so play() resumes from stroke 2 ---
      const boxC = document.createElement('div');
      mount.append(boxC);
      let startInkCallsC = 0;
      const inkModuleC = {
        deriveStrokes: (s) => s.map((_, i) => ({ id: i })),
        strokesFromKanjiVG: (p) => p.map((_, i) => ({ id: i })),
        paintStillFor: () => {},
        startInk: async () => {
          startInkCallsC += 1;
          return {
            kind: 'stub',
            ondead: null,
            setSpeed: () => {},
            pause: () => {},
            resume: () => {},
            rewrite: () => {},
            stop: () => {},
          };
        },
      };
      const pC = mountStrokePlayer(boxC, {
        char: '川',
        tier: 'lbm',
        autoplay: false,
        inkModule: inkModuleC,
      });
      await pC.ready;
      pC.goToStep(2);
      const afterStep2 = {
        tierActive: boxC.dataset.tierActive,
        currentStroke: pC.getState().currentStroke,
        canvasCount: boxC.querySelectorAll('canvas').length,
        offsets: [...boxC.querySelectorAll('.kp-stroke-inks path')].map((el) =>
          Number.parseFloat(el.style.strokeDashoffset || 'NaN'),
        ),
      };

      pC.play();
      const firstTickPlaying = pC.isPlaying();
      // Step forward in small increments; stroke must NEVER jump back to 0 or 1 and must advance cleanly into stroke 3
      const observedStrokes = [pC.getState().currentStroke];
      let firstTwoStayedComplete = true;
      for (let i = 0; i < 40 && pC.isPlaying(); i += 1) {
        window.__CLOCK__.advance(40);
        observedStrokes.push(pC.getState().currentStroke);
        const offsets = [...boxC.querySelectorAll('.kp-stroke-inks path')].map((el) =>
          Number.parseFloat(el.style.strokeDashoffset || 'NaN'),
        );
        if (offsets[0] !== 0 || offsets[1] !== 0) firstTwoStayedComplete = false;
      }
      const afterStepResumeDone = {
        startInkCalls: startInkCallsC,
        tierActive: boxC.dataset.tierActive,
        firstTickPlaying,
        playingAtEnd: pC.isPlaying(),
        minStroke: Math.min(...observedStrokes),
        maxStroke: Math.max(...observedStrokes),
        endStroke: pC.getState().currentStroke,
        firstTwoStayedComplete,
      };
      pC.destroy();

      return {
        midPause,
        midResume,
        afterStartResolve,
        earlyDoneState,
        earlyDoneThenPlayState,
        afterStep2,
        afterStepResumeDone,
      };
    });

    await context.close();

    expect(errors).toEqual([]);
    // Part A
    expect(res.midPause).toEqual({ playing: false, startInkCalls: 1 });
    expect(res.midResume).toEqual({ playing: true, startInkCalls: 1 });
    expect(res.afterStartResolve).toEqual({
      playing: true,
      startInkCalls: 1,
      pauseCalls: 0,
      stopCalls: 0,
      hasSpec: true,
    });
    // Part B
    expect(res.earlyDoneState).toEqual({
      playing: false,
      statePlaying: false,
      currentStroke: 3,
      strokeState: 'ready',
    });
    // Part B2 (early 'done' -> play() -> resolve startInk() triggers rewrite without duplicate engine)
    expect(res.earlyDoneThenPlayState).toEqual({
      startInkCalls: 1,
      rewriteCalls: 1,
      playing: true,
      statePlaying: true,
      currentStroke: 0,
    });
    // Part C
    expect(res.afterStep2.tierActive).toBe('svg');
    expect(res.afterStep2.currentStroke).toBe(2);
    expect(res.afterStep2.canvasCount).toBe(0);
    expect(res.afterStep2.offsets[0]).toBe(0);
    expect(res.afterStep2.offsets[1]).toBe(0);
    expect(res.afterStep2.offsets[2]).toBeGreaterThan(0);
    expect(res.afterStepResumeDone).toEqual({
      startInkCalls: 0,
      tierActive: 'svg',
      firstTickPlaying: true,
      playingAtEnd: false,
      minStroke: 2,
      maxStroke: 3,
      endStroke: 3,
      firstTwoStayedComplete: true,
    });
  }, 60000);

  test('startInk() calls handle.stop() and destroys GPU resources when WebGPU validation rejects', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.addInitScript(() => {
      const stats = {
        buffersCreated: 0,
        buffersDestroyed: 0,
        texturesCreated: 0,
        texturesDestroyed: 0,
        submits: 0,
        frameSubmitsAfterValidationFail: 0,
        validationFailed: false,
      };
      window.__GPU_STATS__ = stats;

      const queuedRafs = [];
      window.__DRAIN_GPU_RAFS__ = () => {
        const batch = queuedRafs.splice(0, queuedRafs.length);
        for (const fn of batch) fn(performance.now());
        return queuedRafs.length;
      };
      window.requestAnimationFrame = (cb) => {
        queuedRafs.push(cb);
        return queuedRafs.length;
      };

      const origGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function patchedGetContext(type, ...args) {
        if (type === 'webgpu') {
          return {
            configure: () => {},
            getCurrentTexture: () => ({ createView: () => ({}) }),
          };
        }
        return origGetContext.call(this, type, ...args);
      };

      const fakeDevice = {
        lost: new Promise(() => {}),
        pushErrorScope: () => {},
        popErrorScope: async () => {
          await Promise.resolve();
          stats.validationFailed = true;
          return { message: 'synthetic-gpu-validation-failure' };
        },
        createBuffer: () => {
          stats.buffersCreated += 1;
          return {
            destroy: () => {
              stats.buffersDestroyed += 1;
            },
          };
        },
        createTexture: () => {
          stats.texturesCreated += 1;
          return {
            createView: () => ({}),
            destroy: () => {
              stats.texturesDestroyed += 1;
            },
          };
        },
        createSampler: () => ({}),
        createShaderModule: () => ({}),
        createComputePipeline: () => ({ getBindGroupLayout: () => ({}) }),
        createRenderPipeline: () => ({ getBindGroupLayout: () => ({}) }),
        createBindGroup: () => ({}),
        createCommandEncoder: () => ({
          beginComputePass: () => ({
            setPipeline: () => {},
            setBindGroup: () => {},
            dispatchWorkgroups: () => {},
            end: () => {},
          }),
          beginRenderPass: () => ({
            setPipeline: () => {},
            setBindGroup: () => {},
            draw: () => {},
            end: () => {},
          }),
          finish: () => ({}),
        }),
        queue: {
          writeBuffer: () => {},
          copyExternalImageToTexture: () => {},
          submit: () => {
            stats.submits += 1;
            if (stats.validationFailed) stats.frameSubmitsAfterValidationFail += 1;
          },
        },
      };

      Object.defineProperty(navigator, 'gpu', {
        configurable: true,
        value: {
          getPreferredCanvasFormat: () => 'bgra8unorm',
          requestAdapter: async () => ({
            requestDevice: async () => fakeDevice,
          }),
        },
      });
    });

    await page.goto(`${origin}/__stroke-player-harness.html?ink=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__SP__ && window.__INK__), null, {
      timeout: 10000,
    });

    const gpuResult = await page.evaluate(async () => {
      const INK = window.__INK__;
      const strokes = INK.strokesFromKanjiVG(['M10,54 L99,54']);
      const canvas = document.createElement('canvas');
      let freshCanvasCalls = 0;
      const spec = {
        strokes,
        gpuN: 64,
        gl2Sim: 64,
        pal: { mode: 0, low: [0.1, 0.1, 0.1], high: [0.02, 0.02, 0.02], sheen: [0.2, 0.2, 0.2] },
        still: '#111',
        ground: (_r, size) => {
          const c = document.createElement('canvas');
          c.width = c.height = size;
          return c;
        },
        freshCanvas: () => {
          freshCanvasCalls += 1;
          // Intentionally throw to isolate GPU validation rejection cleanup without starting WebGL2
          throw new Error('stop-before-gl2-for-test');
        },
      };

      let caughtMessage = '';
      try {
        await INK.startInk(canvas, spec);
      } catch (err) {
        caughtMessage = String(err?.message || err);
      }

      // Drain any rAF queued by startGPU's begin() before validation rejected
      const remainingRafsAfterDrain = window.__DRAIN_GPU_RAFS__();
      return {
        freshCanvasCalls,
        caughtMessage,
        remainingRafsAfterDrain,
        stats: { ...window.__GPU_STATS__ },
      };
    });

    await context.close();

    expect(errors).toEqual([]);
    expect(gpuResult.freshCanvasCalls).toBe(1);
    expect(gpuResult.caughtMessage).toBe('stop-before-gl2-for-test');
    expect(gpuResult.stats.buffersCreated).toBeGreaterThan(0);
    expect(gpuResult.stats.buffersDestroyed).toBe(gpuResult.stats.buffersCreated);
    expect(gpuResult.stats.texturesCreated).toBeGreaterThan(0);
    expect(gpuResult.stats.texturesDestroyed).toBe(gpuResult.stats.texturesCreated);
    // Draining the queued GPU rAF must NOT submit any frame or re-arm rAF (handle.stop() set alive=false)
    expect(gpuResult.stats.frameSubmitsAfterValidationFail).toBe(0);
    expect(gpuResult.remainingRafsAfterDrain).toBe(0);
  }, 60000);

  test('unstroked Wall kanji render honest missing-KanjiVG UI state with zero synthetic paths and glyph >= 28px', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    const animcjkRequests = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (req) => {
      const p = new URL(req.url()).pathname;
      if (p.includes('animcjk')) animcjkRequests.push(p);
    });

    await page.goto(`${origin}/__stroke-player-harness.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__SP__), null, { timeout: 10000 });
    const sampleUnstroked = [unstrokedWallChars[0], '丑', unstrokedWallChars[100], '者'];

    const results = await page.evaluate(async (chars) => {
      const { mountStrokePlayer } = window.__SP__;
      const mount = document.getElementById('mount');
      const out = [];
      for (const ch of chars) {
        const box = document.createElement('div');
        mount.append(box);
        const player = mountStrokePlayer(box, { char: ch, autoplay: true });
        await player.ready;
        const glyphEl = box.querySelector('.sp-missing-glyph');
        const fontSize = glyphEl ? Number.parseFloat(getComputedStyle(glyphEl).fontSize) : 0;
        out.push({
          char: ch,
          strokeState: box.dataset.strokeState,
          glyphSource: box.dataset.glyphSource,
          text: box.textContent || '',
          svgCount: box.querySelectorAll('svg').length,
          pathCount: box.querySelectorAll('path').length,
          fontSize,
        });
        player.destroy();
      }
      return out;
    }, sampleUnstroked);

    await context.close();

    expect(errors).toEqual([]);
    expect(animcjkRequests).toEqual([]);
    for (const row of results) {
      expect(row.strokeState, row.char).toBe('missing-kanjivg');
      expect(row.glyphSource, row.char).toBe('none');
      expect(row.text, row.char).toContain('この字の書き順はまだありません。');
      expect(row.svgCount, row.char).toBe(0);
      expect(row.pathCount, row.char).toBe(0);
      expect(
        row.fontSize,
        `${row.char} primary kanji legibility floor >= 28px`,
      ).toBeGreaterThanOrEqual(28);
    }
  }, 60000);

  test('Tier 1 LBM integration gates AnimCJK strictly by equivalence manifest (永 -> animcjk; 経/衷/剝/𠮟 -> kanjivg with 0 unapproved shard fetches)', async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    const shardRequests = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (req) => {
      const p = new URL(req.url()).pathname;
      if (p.includes('/data/arphic_copyleft/animcjk/')) shardRequests.push(p);
    });

    await page.goto(`${origin}/__stroke-player-harness.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__SP__), null, { timeout: 10000 });
    const rows = await page.evaluate(async () => {
      const { mountStrokePlayer } = window.__SP__;
      const mount = document.getElementById('mount');
      const out = [];

      const makeStubInk = () => {
        const log = { derive: 0, kvg: 0, stopped: 0 };
        return {
          log,
          inkModule: {
            deriveStrokes: (strokes) => {
              log.derive += 1;
              return strokes.map((_, i) => ({ id: i }));
            },
            strokesFromKanjiVG: (paths) => {
              log.kvg += 1;
              return paths.map((_, i) => ({ id: i }));
            },
            paintStillFor: () => {},
            startInk: async () => ({
              kind: 'stub',
              ondead: null,
              setSpeed: () => {},
              pause: () => {},
              resume: () => {},
              rewrite: () => {},
              stop: () => {
                log.stopped += 1;
              },
            }),
          },
        };
      };

      for (const ch of ['経', '衷', '剝', '𠮟', '丑', '永']) {
        const box = document.createElement('div');
        mount.append(box);
        const { inkModule, log } = makeStubInk();
        const player = mountStrokePlayer(box, {
          char: ch,
          tier: 'lbm',
          autoplay: true,
          inkModule,
        });
        await player.ready;
        out.push({
          char: ch,
          strokeState: box.dataset.strokeState,
          glyphSource: box.dataset.glyphSource,
          derive: log.derive,
          kvg: log.kvg,
          text: box.textContent || '',
        });
        player.destroy();
      }
      return out;
    });

    await context.close();

    expect(errors).toEqual([]);
    const byChar = Object.fromEntries(rows.map((r) => [r.char, r]));

    for (const rejected of ['経', '衷', '剝', '𠮟']) {
      expect(byChar[rejected].strokeState, rejected).toBe('ready');
      expect(byChar[rejected].glyphSource, rejected).toBe('kanjivg');
      expect(byChar[rejected].derive, rejected).toBe(0);
      expect(byChar[rejected].kvg, rejected).toBe(1);
    }
    expect(byChar['丑'].strokeState).toBe('missing-kanjivg');
    expect(byChar['丑'].glyphSource).toBe('none');
    expect(byChar['丑'].derive).toBe(0);
    expect(byChar['丑'].kvg).toBe(0);
    expect(byChar['丑'].text).toContain('この字の書き順はまだありません。');

    expect(byChar['永'].strokeState).toBe('ready');
    expect(byChar['永'].glyphSource).toBe('animcjk');
    expect(byChar['永'].derive).toBe(1);
    expect(byChar['永'].kvg).toBe(0);

    expect(shardRequests).toEqual(['/data/arphic_copyleft/animcjk/08.json']);
  }, 60000);

  test('Kanji Poster shares Corridor boot strokes.json singleton (0 redundant fetches, survives aborted post-boot fetch), walks 永/経/丑, and syncs reduced-motion toggle', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await silenceBrowserAudio(context);
    const page = await context.newPage();
    const errors = [];
    const animcjkRequests = [];
    const postBootStrokesRequests = [];
    let bootComplete = false;

    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('request', (req) => {
      const p = new URL(req.url()).pathname;
      if (p.includes('/data/arphic_copyleft/animcjk/')) animcjkRequests.push(p);
      if (bootComplete && p.endsWith('/data/share_alike/strokes.json')) {
        postBootStrokesRequests.push(p);
      }
    });

    await page.goto(`${origin}/index.html?entry=drift&ui=bi`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
    await page.waitForSelector('#bunki-poster-root', { state: 'attached', timeout: 20000 });

    // After Corridor boot has primed window.__BUNKI_STROKE_ATLAS__, abort any redundant strokes.json fetch!
    bootComplete = true;
    await page.route('**/data/share_alike/strokes.json', (route) => route.abort());

    await page.evaluate(() => window.dispatchEvent(new CustomEvent('bunki:open-poster')));
    await page.waitForSelector('#bunki-poster-root:not(.is-hidden)', { timeout: 20000 });

    await page.locator('#bunki-poster-root [data-pop="scope"]').click();
    await page.locator('#bunki-poster-root [data-el="pop-scope"] button').nth(2).click();
    await page.waitForFunction(
      () => {
        const txt =
          document.querySelector('#bunki-poster-root [data-el="count"]')?.textContent || '';
        return /5,4\d\d|5,6\d\d/u.test(txt);
      },
      null,
      { timeout: 15000 },
    );

    const inspectPosterKanji = async (ch) => {
      const search = page.locator('#bunki-poster-root [data-el="search"]');
      await search.fill(ch);
      const firstHit = page
        .locator('#bunki-poster-root [data-el="ac"] .kp-ac-row', { hasText: `${ch} ·` })
        .first();
      await firstHit.waitFor({ state: 'visible', timeout: 10000 });
      await firstHit.click();
      await page.waitForFunction(
        (expected) => {
          const box = document.querySelector('#bunki-poster-root [data-el="stroke-box"]');
          if (!box || !box.closest('.kp-detail:not(.is-hidden)')) return false;
          if (box.dataset.strokeState === 'ready') {
            return box
              .querySelector('svg.kp-stroke-svg')
              ?.getAttribute('aria-label')
              ?.startsWith(expected);
          }
          if (box.dataset.strokeState === 'missing-kanjivg') {
            return box.querySelector('.sp-missing-glyph')?.textContent === expected;
          }
          return false;
        },
        ch,
        { timeout: 15000 },
      );
      return page.evaluate(() => {
        const box = document.querySelector('#bunki-poster-root [data-el="stroke-box"]');
        const ctrls = document.querySelector('#bunki-poster-root .kp-stroke-ctrls');
        const glyph = box.querySelector('.sp-missing-glyph');
        return {
          strokeState: box.dataset.strokeState,
          glyphSource: box.dataset.glyphSource,
          pathCount: box.querySelectorAll('.kp-stroke-inks path').length,
          text: box.textContent || '',
          ctrlsVisibility: ctrls ? getComputedStyle(ctrls).visibility : '',
          missingGlyphPx: glyph ? Number.parseFloat(getComputedStyle(glyph).fontSize) : null,
        };
      });
    };

    // Approved Jōyō (永): renders 5 paths from Corridor's primed boot singleton with 0 redundant fetches!
    const ei = await inspectPosterKanji('永');
    expect(ei.strokeState).toBe('ready');
    expect(ei.glyphSource).toBe('kanjivg');
    expect(ei.pathCount).toBe(5);
    expect(ei.ctrlsVisibility).toBe('visible');
    expect(postBootStrokesRequests).toEqual([]);

    await page.locator('#bunki-poster-root [data-act="toggle-stroke-nums"]').click();
    expect(await page.locator('#bunki-poster-root .kp-stroke-nums text').count()).toBe(5);
    await page.locator('#bunki-poster-root [data-act="replay-strokes"]').click();

    await page.locator('#bunki-poster-root [data-act="open-practice"]').click();
    await page.waitForSelector('.kp-at-overlay:not(.is-hidden)', { timeout: 10000 });
    await page.locator('.kp-at-overlay .kp-at-step[data-at-step="strokes"]').click();
    expect(await page.locator('.kp-at-overlay svg.kp-at-kvg path').count()).toBe(5);
    await page.locator('.kp-at-overlay [data-at="close"]').first().click();

    // Rejected Jōyō kanji (経) — canonical KanjiVG 11 strokes
    const kei = await inspectPosterKanji('経');
    expect(kei.strokeState).toBe('ready');
    expect(kei.glyphSource).toBe('kanjivg');
    expect(kei.pathCount).toBe(11);

    // Unstroked Wall kanji (丑) — honest missing-KanjiVG UI state, zero synthetic strokes, glyph >= 28px
    const ushi = await inspectPosterKanji('丑');
    expect(ushi.strokeState).toBe('missing-kanjivg');
    expect(ushi.glyphSource).toBe('none');
    expect(ushi.pathCount).toBe(0);
    expect(ushi.text).toContain('この字の書き順はまだありません。');
    expect(ushi.ctrlsVisibility).toBe('hidden');
    expect(ushi.missingGlyphPx).toBeGreaterThanOrEqual(28);

    await page.locator('#bunki-poster-root [data-act="open-practice"]').click();
    await page.waitForSelector('.kp-at-overlay:not(.is-hidden)', { timeout: 10000 });
    await page.locator('.kp-at-overlay .kp-at-step[data-at-step="strokes"]').click();
    const practiceText = await page
      .locator('.kp-at-overlay [data-stroke-state="missing-kanjivg"]')
      .textContent();
    expect(practiceText).toContain('この字の書き順はまだありません。');
    await page.locator('.kp-at-overlay [data-at="close"]').first().click();

    // Close and re-open Poster cleanly
    await page.locator('#bunki-poster-root [data-act="close"]').click();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('bunki:open-poster')));
    await page.waitForSelector('#bunki-poster-root:not(.is-hidden)', { timeout: 10000 });
    const eiReopen = await inspectPosterKanji('永');
    expect(eiReopen.strokeState).toBe('ready');
    expect(eiReopen.pathCount).toBe(5);

    // Live prefers-reduced-motion toggle while Poster is open must immediately sync btn-snums aria-pressed
    await page.locator('#bunki-poster-root [data-act="toggle-stroke-nums"]').click(); // ensure numbers are OFF
    const beforeLiveRm = await page.evaluate(() => {
      const btn = document.querySelector('#bunki-poster-root [data-el="btn-snums"]');
      return {
        numCount: document.querySelectorAll('#bunki-poster-root .kp-stroke-nums text').length,
        pressed: btn?.getAttribute('aria-pressed'),
        active: btn?.classList.contains('is-active'),
      };
    });
    expect(beforeLiveRm).toEqual({ numCount: 0, pressed: 'false', active: false });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(
      () =>
        document
          .querySelector('#bunki-poster-root [data-el="btn-snums"]')
          ?.getAttribute('aria-pressed') === 'true',
      null,
      { timeout: 5000 },
    );
    const afterLiveRm = await page.evaluate(() => {
      const btn = document.querySelector('#bunki-poster-root [data-el="btn-snums"]');
      return {
        numCount: document.querySelectorAll('#bunki-poster-root .kp-stroke-nums text').length,
        pressed: btn?.getAttribute('aria-pressed'),
        active: btn?.classList.contains('is-active'),
      };
    });
    expect(afterLiveRm).toEqual({ numCount: 5, pressed: 'true', active: true });

    await context.close();

    // Reduced-motion Poster stroke-number button initial state & first-click hide
    const rmContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    await silenceBrowserAudio(rmContext);
    const rmPage = await rmContext.newPage();
    rmPage.on('console', (m) => {
      if (m.type() === 'error') errors.push(`rm: ${m.text()}`);
    });
    rmPage.on('pageerror', (e) => errors.push(`rm pageerror: ${String(e)}`));

    await rmPage.goto(`${origin}/index.html?entry=drift&ui=bi`, { waitUntil: 'load' });
    await rmPage.waitForFunction(() => document.body.dataset.ready === '1', null, {
      timeout: 30000,
    });
    await rmPage.waitForSelector('#bunki-poster-root', { state: 'attached', timeout: 20000 });
    await rmPage.evaluate(() => window.dispatchEvent(new CustomEvent('bunki:open-poster')));
    await rmPage.waitForSelector('#bunki-poster-root:not(.is-hidden)', { timeout: 20000 });

    const rmSearch = rmPage.locator('#bunki-poster-root [data-el="search"]');
    await rmSearch.fill('永');
    const rmHit = rmPage
      .locator('#bunki-poster-root [data-el="ac"] .kp-ac-row', { hasText: '永 ·' })
      .first();
    await rmHit.waitFor({ state: 'visible', timeout: 10000 });
    await rmHit.click();
    await rmPage.waitForFunction(
      () =>
        document.querySelector('#bunki-poster-root [data-el="stroke-box"]')?.dataset.strokeState ===
        'ready',
      null,
      { timeout: 15000 },
    );

    const rmInitial = await rmPage.evaluate(() => {
      const btn = document.querySelector('#bunki-poster-root [data-el="btn-snums"]');
      return {
        numCount: document.querySelectorAll('#bunki-poster-root .kp-stroke-nums text').length,
        pressed: btn?.getAttribute('aria-pressed'),
        active: btn?.classList.contains('is-active'),
      };
    });
    expect(rmInitial).toEqual({ numCount: 5, pressed: 'true', active: true });

    // Very first click immediately hides stroke numbers!
    await rmPage.locator('#bunki-poster-root [data-act="toggle-stroke-nums"]').click();
    const rmAfterFirstClick = await rmPage.evaluate(() => {
      const btn = document.querySelector('#bunki-poster-root [data-el="btn-snums"]');
      return {
        numCount: document.querySelectorAll('#bunki-poster-root .kp-stroke-nums text').length,
        pressed: btn?.getAttribute('aria-pressed'),
        active: btn?.classList.contains('is-active'),
      };
    });
    expect(rmAfterFirstClick).toEqual({ numCount: 0, pressed: 'false', active: false });

    await rmContext.close();

    expect(postBootStrokesRequests).toEqual([]);
    expect(animcjkRequests).toEqual([]);
    expect(errors).toEqual([]);
  }, 120000);
});

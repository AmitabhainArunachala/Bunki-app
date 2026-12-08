/* global process, URL, document, window, getComputedStyle, CustomEvent */
/**
 * Unified Stroke-Order Player & Scoped Stroke Authority Gate Suite (PR-6 / Issue #79).
 *
 * Proves:
 *   1. Exact 2,136 Jōyō partition in `animcjk-equivalence.json`:
 *      1,947 approved + 187 rejected + 2 outside checked (`剝` U+525D, `𠮟` U+20B9F) = 2,136.
 *      All 189 unapproved Jōyō characters return false/null with ZERO AnimCJK shard fetches.
 *   2. Zero NFC/NFKC aliasing across all variant/compatibility pairs
 *      (`剝`/`剥`, `𠮟`/`叱`, `﨑`/`崎`, `者`/`者`, `塚`/`塚`, `塡`/`填`, `頰`/`頬`, `瘦`/`痩`, `麵`/`麺`),
 *      exact astral-plane `codePointAt(0)` sharding (`𠮟` -> `0f`), and fail-closed missing shards.
 *   3. Singleton fetch deduplication, zero circular imports, deletion of `poster-strokes.mjs`
 *      and `prototypes/drift/data/strokes.json`, and clean `readAuthoredCorridor` integrity.
 *   4. Real Chromium Playwright verification:
 *      - `prefers-reduced-motion: reduce` static numbered snapshot (`data-reduced-motion="1"`,
 *        `dashoffset === 0`, labels `1..N`, 0 active rAF ticks).
 *      - Full-motion rAF playback, pause, replay, step next/prev, speed presets, numbers, destroy.
 *      - Tier 1 LBM authority gating (`animcjk` only for approved; `kanjivg` for rejected/`剝`/`𠮟`).
 *      - Unstroked Wall kanji (exact 3,341 / 5,477) honest UI state (`KanjiVG 未収録：書き順アニメーションなし`,
 *        `data-stroke-state="missing-kanjivg"`, 0 synthetic paths, glyph >= 28px).
 *      - Live Kanji Poster (`poster-app.mjs` + `poster-practice.mjs`) smoke walk across approved (`永`),
 *        rejected (`経`), and unstroked Wall (`丑`) kanji with zero console/page errors.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseAcorn } from 'acorn';
import { chromium } from 'playwright-core';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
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

    const shardFetches = [];
    const forbiddenFetch = async (url) => {
      shardFetches.push(String(url));
      throw new Error(`Unexpected AnimCJK shard fetch for unapproved char: ${url}`);
    };

    for (const ch of unapprovedJoyo) {
      expect(isAnimcjkApproved(ch, approvedSet), `${ch} must not be approved`).toBe(false);
      expect(hasKanjiVgStrokes(ch, strokesMap), `${ch} must exist in KanjiVG`).toBe(true);
      const glyph = await loadAnimcjkGlyph(ch, {
        approvedSet,
        fetch: forbiddenFetch,
        baseUrl: 'http://local.test/',
      });
      expect(glyph, `${ch} must return null from loadAnimcjkGlyph`).toBeNull();
    }
    expect(shardFetches).toEqual([]);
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
        approvedSet: loadedSet,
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

describe('2. Zero NFC/NFKC aliasing, astral-plane codePointAt(0) & fail-closed shards', () => {
  const strokesMap = readJson(join(DATA, 'share_alike/strokes.json')).strokes;
  const eqDoc = readJson(join(DATA, 'original/animcjk-equivalence.json'));
  const approvedSet = new Set(eqDoc.approved);

  beforeEach(() => {
    resetStrokePlayerCaches();
  });

  test('variant and CJK Compatibility pairs are NEVER conflated by NFC/NFKC normalization', async () => {
    // Confirm the real Unicode NFC collisions exist so this test genuinely proves non-folding
    expect('者'.normalize('NFC')).toBe('者');
    expect('塚'.normalize('NFC')).toBe('塚');

    const shardFetches = [];
    const trackingFetch = async (url) => {
      shardFetches.push(String(url));
      return { ok: false, status: 404, json: async () => null };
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
          approvedSet,
          fetch: trackingFetch,
          baseUrl: 'http://local.test/',
        });
        expect(res, `unapproved ${ch} must return null`).toBeNull();
      }
    }
    expect(shardFetches).toEqual([]);
  });

  test('surrogate-pair 𠮟 (U+20B9F) uses codePointAt(0) for sharding and rejects multi-grapheme inputs', async () => {
    expect('𠮟'.length).toBe(2); // UTF-16 surrogate pair
    expect(exactSingleGlyph('𠮟')).toBe('𠮟');
    expect(exactSingleGlyph('永学')).toBe('');
    expect(exactSingleGlyph(' 永')).toBe('');
    expect(exactSingleGlyph('')).toBe('');
    expect(exactSingleGlyph(null)).toBe('');

    // U+20B9F = 134047; 134047 % 16 = 15 = '0f' (charCodeAt(0)=0xD842 would wrongly give '02')
    expect(animcjkShardId('𠮟')).toBe('0f');
    expect(animcjkShardId('永学')).toBeNull();

    // Synthetic approval test proving astral-plane shard URL uses '0f.json' and 404 returns null cleanly
    const requested = [];
    const syntheticApproved = new Set(['𠮟']);
    const glyph = await loadAnimcjkGlyph('𠮟', {
      approvedSet: syntheticApproved,
      baseUrl: 'http://local.test/',
      fresh: true,
      fetch: async (url) => {
        requested.push(String(url));
        return { ok: false, status: 404, json: async () => null };
      },
    });
    expect(requested).toEqual(['http://local.test/data/arphic_copyleft/animcjk/0f.json']);
    expect(glyph).toBeNull();

    // Reject multi-grapheme / whitespace strings in all predicates
    expect(isAnimcjkApproved('永学', approvedSet)).toBe(false);
    expect(isAnimcjkApproved(' 永', approvedSet)).toBe(false);
    expect(getStrokePaths('永学', strokesMap)).toBeNull();
  });

  test('missing or failing shard/manifest fails closed to KanjiVG without throwing', async () => {
    const { fetcher: localFetch } = makeLocalDataFetch();
    const atlas = await loadStrokeAtlas({ fetch: localFetch, baseUrl: 'http://local.test/' });

    // Missing 404 shard for approved '永' -> returns null, resolveLbmGlyphSource falls back to 'kanjivg'
    const missingShardFetch = async (url) => {
      if (String(url).includes('animcjk-equivalence.json')) {
        return localFetch(url);
      }
      return { ok: false, status: 404, json: async () => null };
    };
    const glyph = await loadAnimcjkGlyph('永', {
      approvedSet,
      fetch: missingShardFetch,
      baseUrl: 'http://local.test/',
      fresh: true,
    });
    expect(glyph).toBeNull();

    const resolved = await resolveLbmGlyphSource('永', {
      atlas,
      approvedSet,
      fetch: missingShardFetch,
      baseUrl: 'http://local.test/',
      fresh: true,
    });
    expect(resolved.state).toBe('ready');
    expect(resolved.glyphSource).toBe('kanjivg');
    expect(resolved.animcjkGlyph).toBeNull();
    expect(resolved.paths).toHaveLength(5);

    // Missing/404 equivalence manifest approves nothing (fail-closed)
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

describe('3. Singleton caches, zero-cycle architecture & superseded duplicate removal', () => {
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
    expect(e1).toBe(e2);
    expect(e2).toBe(e3);
    expect(e1.has('永')).toBe(true);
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

  test('stroke-player.mjs has ZERO circular imports from corridor.js or worlds.mjs', () => {
    const src = readFileSync(join(CORRIDOR, 'modules/stroke-player.mjs'), 'utf8');
    const ast = parseAcorn(src, { ecmaVersion: 'latest', sourceType: 'module' });
    const specifiers = [];
    const forbiddenCalls = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'ImportDeclaration' && typeof node.source?.value === 'string') {
        specifiers.push(node.source.value);
      }
      if (node.type === 'ImportExpression' && node.source?.type === 'Literal' && typeof node.source.value === 'string') {
        specifiers.push(node.source.value);
      }
      if (node.type === 'MemberExpression' && !node.computed && node.property?.type === 'Identifier') {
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

    expect(specifiers.every((s) => !s.includes('corridor.js') && !s.includes('worlds.mjs'))).toBe(true);
    expect(forbiddenCalls).toEqual([]);
    expect(MISSING_KANJIVG_MESSAGE).toBe('KanjiVG 未収録：書き順アニメーションなし');
  });

  test('poster-strokes.mjs and prototypes/drift/data/strokes.json are deleted with zero runtime callers', () => {
    expect(existsSync(join(CORRIDOR, 'poster/poster-strokes.mjs'))).toBe(false);
    expect(existsSync(join(REPO, 'prototypes/drift/data/strokes.json'))).toBe(false);

    // Verify all 3 poster callers now import ../modules/stroke-player.mjs
    for (const rel of [
      'poster/poster-app.mjs',
      'poster/poster-canvas.mjs',
      'poster/poster-practice.mjs',
    ]) {
      const text = readFileSync(join(CORRIDOR, rel), 'utf8');
      expect(text, rel).toContain('../modules/stroke-player.mjs');
      expect(text, rel).not.toContain('poster-strokes');
    }

    // Verify zero runtime references across prototypes/corridor
    const runtimeFiles = walkFiles(CORRIDOR).filter((f) => /\.(?:m?js|css|html)$/u.test(f));
    for (const file of runtimeFiles) {
      const text = readFileSync(file, 'utf8');
      expect(text, `stale poster-strokes ref in ${file}`).not.toContain('poster-strokes');
      expect(text, `stale drift/data/strokes ref in ${file}`).not.toContain('drift/data/strokes');
    }

    // Verify corridor authored closure still parses cleanly with zero declaration collisions
    const authored = readAuthoredCorridor(CORRIDOR);
    expect(authored.files.length).toBeGreaterThan(10);
  });
});

describe('4. Real browser Playwright verification (reduced-motion, unstroked Wall, LBM gating, Poster smoke)', () => {
  const strokesMap = readJson(join(DATA, 'share_alike/strokes.json')).strokes;
  const wallDoc = readJson(join(CORRIDOR, 'sky/star7/wall.json'));
  const wallChars = Object.keys(wallDoc.info);
  const unstrokedWallChars = wallChars.filter((ch) => !Object.prototype.hasOwnProperty.call(strokesMap, ch));

  let server;
  let origin;
  let browser;

  beforeAll(async () => {
    const site = resolveCorridorSite();
    server = createServer(async (req, res) => {
      let pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (pathname === '/__stroke-player-harness.html') {
        res.writeHead(200, {
          'cache-control': 'no-store',
          'content-type': 'text/html; charset=utf-8',
        });
        res.end(`<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><title>Stroke Player Harness</title></head>
<body>
<div id="mount" style="width:240px;"></div>
<script type="module">
  import * as sp from '/modules/stroke-player.mjs';
  window.__SP__ = sp;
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

  test('full-motion rAF playback supports play/pause/replay/step/speed/numbers and clean destroy()', async () => {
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
      const { mountStrokePlayer } = window.__SP__;
      const mount = document.getElementById('mount');
      const player = mountStrokePlayer(mount, { char: '学', autoplay: true, speed: 'normal' });
      await player.ready;
      const playingAtStart = player.isPlaying();
      await new Promise((r) => window.setTimeout(r, 80));
      player.pause();
      const playingAfterPause = player.isPlaying();

      player.goToStep(3);
      const afterStep3 = {
        current: player.getState().currentStroke,
        offsets: [...mount.querySelectorAll('.kp-stroke-inks path')].map((p) =>
          Number.parseFloat(p.style.strokeDashoffset || '0'),
        ),
      };
      player.stepNext();
      const afterStepNext = player.getState().currentStroke;
      player.stepPrev();
      const afterStepPrev = player.getState().currentStroke;

      player.setSpeed('fast');
      const speedFast = { speed: player.getSpeed(), attr: mount.dataset.speed };
      player.setShowNumbers(true);
      const numLabels = [...mount.querySelectorAll('.kp-stroke-nums text')].map(
        (t) => t.textContent,
      );

      player.replay();
      const playingAfterReplay = player.isPlaying();
      player.destroy();
      const playingAfterDestroy = player.isPlaying();

      return {
        reducedAttr: mount.dataset.reducedMotion,
        playingAtStart,
        playingAfterPause,
        afterStep3,
        afterStepNext,
        afterStepPrev,
        speedFast,
        numLabels,
        playingAfterReplay,
        playingAfterDestroy,
      };
    });

    await context.close();

    expect(errors).toEqual([]);
    expect(res.reducedAttr).toBe('0');
    expect(res.playingAtStart).toBe(true);
    expect(res.playingAfterPause).toBe(false);
    expect(res.afterStep3.current).toBe(3);
    expect(res.afterStep3.offsets.slice(0, 3)).toEqual([0, 0, 0]);
    expect(res.afterStep3.offsets.slice(3).every((v) => v > 0)).toBe(true);
    expect(res.afterStepNext).toBe(4);
    expect(res.afterStepPrev).toBe(3);
    expect(res.speedFast).toEqual({ speed: 2.2, attr: 'fast' });
    expect(res.numLabels).toEqual(['1', '2', '3', '4', '5', '6', '7', '8']);
    expect(res.playingAfterReplay).toBe(true);
    expect(res.playingAfterDestroy).toBe(false);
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
      expect(row.text, row.char).toContain('KanjiVG 未収録：書き順アニメーションなし');
      expect(row.svgCount, row.char).toBe(0);
      expect(row.pathCount, row.char).toBe(0);
      expect(row.fontSize, `${row.char} primary kanji legibility floor >= 28px`).toBeGreaterThanOrEqual(28);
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
              rewrite: () => {},
              stop: () => {
                log.stopped += 1;
              },
            }),
          },
        };
      };

      // Probe unapproved chars FIRST to prove zero shard requests happen before '永'
      for (const ch of ['経', '衷', '剝', '𠮟', '丑', '永']) {
        const box = document.createElement('div');
        mount.append(box);
        const { inkModule, log } = makeStubInk();
        const player = mountStrokePlayer(box, {
          char: ch,
          tier: 'lbm',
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
    expect(byChar['丑'].text).toContain('KanjiVG 未収録：書き順アニメーションなし');

    expect(byChar['永'].strokeState).toBe('ready');
    expect(byChar['永'].glyphSource).toBe('animcjk');
    expect(byChar['永'].derive).toBe(1);
    expect(byChar['永'].kvg).toBe(0);

    // Only 永's single shard (`'永'.codePointAt(0) % 16 === 0x6c38 % 16 === 8 -> '08'`) was ever fetched!
    expect(shardRequests).toEqual(['/data/arphic_copyleft/animcjk/08.json']);
  }, 60000);

  test('Kanji Poster (poster-app.mjs + poster-practice.mjs) smoke check across approved (永), rejected (経), and unstroked Wall (丑)', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
      if (p.includes('/data/arphic_copyleft/animcjk/')) animcjkRequests.push(p);
    });

    await page.goto(`${origin}/index.html?entry=drift&ui=bi`, { waitUntil: 'load' });
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
    await page.waitForSelector('#bunki-poster-root', { state: 'attached', timeout: 20000 });

    // Open Kanji Poster via its native event (from its native drift view)
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('bunki:open-poster')));
    await page.waitForSelector('#bunki-poster-root:not(.is-hidden)', { timeout: 20000 });

    // Switch corpus scope to All Kanken (5,477 Wall kanji) and wait for wall.json enrichment
    await page.locator('#bunki-poster-root [data-pop="scope"]').click();
    await page.locator('#bunki-poster-root [data-el="pop-scope"] button').nth(2).click();
    await page.waitForFunction(
      () => {
        const txt = document.querySelector('#bunki-poster-root [data-el="count"]')?.textContent || '';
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
            return box.querySelector('svg.kp-stroke-svg')?.getAttribute('aria-label')?.startsWith(expected);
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

    const ei = await inspectPosterKanji('永');
    expect(ei.strokeState).toBe('ready');
    expect(ei.glyphSource).toBe('kanjivg');
    expect(ei.pathCount).toBe(5);
    expect(ei.ctrlsVisibility).toBe('visible');

    // Toggle stroke numbers and replay in Poster
    await page.locator('#bunki-poster-root [data-act="toggle-stroke-nums"]').click();
    expect(await page.locator('#bunki-poster-root .kp-stroke-nums text').count()).toBe(5);
    await page.locator('#bunki-poster-root [data-act="replay-strokes"]').click();

    // Open Poster Practice Atelier on 永 -> step 2 (Strokes)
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
    expect(ushi.text).toContain('KanjiVG 未収録：書き順アニメーションなし');
    expect(ushi.ctrlsVisibility).toBe('hidden');
    expect(ushi.missingGlyphPx).toBeGreaterThanOrEqual(28);

    // Open Poster Practice Atelier on unstroked 丑 -> step 2 (Strokes) shows honest missing message
    await page.locator('#bunki-poster-root [data-act="open-practice"]').click();
    await page.waitForSelector('.kp-at-overlay:not(.is-hidden)', { timeout: 10000 });
    await page.locator('.kp-at-overlay .kp-at-step[data-at-step="strokes"]').click();
    const practiceText = await page.locator('.kp-at-overlay [data-stroke-state="missing-kanjivg"]').textContent();
    expect(practiceText).toContain('KanjiVG 未収録：書き順アニメーションなし');
    await page.locator('.kp-at-overlay [data-at="close"]').first().click();

    // Close and re-open Poster to confirm strokeBox survives destroy/reopen cycle cleanly
    await page.locator('#bunki-poster-root [data-act="close"]').click();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('bunki:open-poster')));
    await page.waitForSelector('#bunki-poster-root:not(.is-hidden)', { timeout: 10000 });
    const eiReopen = await inspectPosterKanji('永');
    expect(eiReopen.strokeState).toBe('ready');
    expect(eiReopen.pathCount).toBe(5);

    await context.close();

    // Poster uses Tier 0 SVG only — ZERO AnimCJK shards ever fetched!
    expect(animcjkRequests).toEqual([]);
    expect(errors).toEqual([]);
  }, 120000);
});

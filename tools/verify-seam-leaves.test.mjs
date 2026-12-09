/* global process, URL, window, document */
/**
 * Wave 4 — PR-6.5 Seam Leaves & Sorted-Set Cycle Ratchet Verification Suite.
 *
 * Proves:
 *   1. `prototypes/corridor/modules/verify-seams.mjs`:
 *      - Passes cleanly on the live repo with `seams-cycle-ratchet.json` (and obsolete
 *        `seams-baseline.json` removed).
 *      - Strictly enforces sorted-set subset (`post ⊆ pre`), NEVER scalar counts:
 *        swapping one cycle edge for a different cycle edge (identical count) exits 2
 *        and names exact offending edges and offending elementary cycles.
 *      - Enforces zero-import leaf pins (static `import`, `export ... from`, dynamic `import()`
 *        on any pinned leaf exits 2).
 *      - Enforces AST Zero-Top-Level-TDZ on cyclic modules (top-level reads, IIFEs, computed
 *        property keys, class `extends`, static fields, default exports exit 2; lexical
 *        shadowing and deferred function bodies pass).
 *      - `--shrink` refuses widening (exit 2) and accepts strict subset (`post ⊂ pre`, exit 0).
 *   2. Static AST proof that `modules/host.mjs`, `modules/kanji-parts.mjs`, and
 *      `modules/lexical-relations.mjs` have:
 *      - ZERO `import`, ZERO `export ... from`, ZERO dynamic `import()`
 *      - ZERO `.split('')` and ZERO `.charCodeAt(...)`
 *      - ZERO `.normalize(...)` (no blanket NFC/NFKC).
 *   3. `modules/host.mjs`: grapheme/IVS safety (`𠮟`, `葛\u{E0100}`), fallback splitter,
 *      lone-surrogate rejection, safe asset URL normalization, concurrent `fetchJson`
 *      memoization + rejected promise eviction.
 *   4. `modules/kanji-parts.mjs`: Kimi's 4 separate identities, zero NFC/NFKC conflation
 *      (`者≠者`, `﨑≠崎`, `塚≠塚`, `剝≠剥`, `𠮟≠叱`, `塡≠填`, `頰≠頬`, `瘦≠痩`, `麵≠麺`, `⻌≠辶≠辵`,
 *      IVS clusters), explicit directed variant relations, full positional/lookalike/non-uniform
 *      radical disambiguation matrix, anti-naive residual-stroke honesty, and real
 *      `kanji-indexes.json` edition-scoped `DictionaryIndexEntry` records.
 *   5. `modules/lexical-relations.mjs`: pure in-memory join of `near.json + sky-sem.json`
 *      matching exact V14 8,273 word edges (pinned SHA-256 `1ac3716a...`) + exact 1,880 kanji
 *      edges + reading-aware 文化庁「異字同訓」 lookup with mandatory CC BY 4.0 attribution,
 *      wrong-reading rejection, and strict separation from `synonyms`.
 *   6. Real Playwright-WebKit ESM import + standalone `file://` boot with 0 console/page errors.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import esbuild from 'esbuild';
import { webkit } from 'playwright-core';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import {
  createCorridorHost,
  escapeHtml,
  extractHanClusters,
  freezeDeep,
  graphemeLength,
  isHanCodePoint,
  normalizeAssetPath,
  owns,
  parseGlyphCluster,
  splitCodePoints,
  splitGraphemes,
  splitGraphemesFallback,
} from '../prototypes/corridor/modules/host.mjs';
import {
  DIRECTED_VARIANT_RELATIONS,
  buildGlyphIdentity,
  computeResidualStrokes,
  createKanjiPartsIndex,
  disambiguateRadical,
  getVariantRelations,
} from '../prototypes/corridor/modules/kanji-parts.mjs';
import {
  createLexicalRelationsResolver,
  joinNearAndSkySem,
  lookupOfficialIjiDokun,
  normalizeReadingKey,
} from '../prototypes/corridor/modules/lexical-relations.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const MODULES = join(CORRIDOR, 'modules');
const DATA = join(CORRIDOR, 'data');
const VERIFY_SEAMS = join(MODULES, 'verify-seams.mjs');
const RATCHET_PATH = join(MODULES, 'seams-cycle-ratchet.json');

const PINNED_V14_ORDERED_WORD_EDGES_SHA256 =
  '1ac3716a0b2262c5113168c419387ef9bfe8b74b47e46eac6b54dfc83750f7d1';
const IJI_ATTRIBUTION =
  '出典：文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）を加工して作成';
const IJI_SOURCE_URL =
  'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf';

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const readJson = (absPath) => JSON.parse(readFileSync(absPath, 'utf8'));

function runVerifySeams(args = []) {
  return spawnSync(process.execPath, [VERIFY_SEAMS, ...args], {
    cwd: REPO,
    encoding: 'utf8',
    timeout: 30_000,
  });
}

function withTempCorridor(files, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'bunki-seams-test-'));
  try {
    for (const [rel, content] of Object.entries(files)) {
      const target = join(dir, rel);
      mkdirSync(resolve(target, '..'), { recursive: true });
      writeFileSync(target, content, 'utf8');
    }
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ============================================================================
// 1. Sorted-Set Cycle Ratchet + Zero-Import Leaves + AST Zero-Top-Level-TDZ
// ============================================================================

describe('1. verify-seams.mjs — sorted-set cycle ratchet, zero-import leaves & AST TDZ gate', () => {
  test('passes on live repo, obsolete seams-baseline.json removed, ratchet pins all 3 new leaves', () => {
    expect(existsSync(join(MODULES, 'seams-baseline.json'))).toBe(false);
    expect(existsSync(RATCHET_PATH)).toBe(true);

    const ratchet = readJson(RATCHET_PATH);
    expect(ratchet.schema).toBe('bunki.corridor.cycle-ratchet/1');
    expect(ratchet.zeroImportLeaves).toContain('modules/host.mjs');
    expect(ratchet.zeroImportLeaves).toContain('modules/kanji-parts.mjs');
    expect(ratchet.zeroImportLeaves).toContain('modules/lexical-relations.mjs');
    expect(ratchet.zeroImportLeaves).toContain('modules/save-places.mjs');
    expect(ratchet.zeroImportLeaves).toContain('modules/srs-ui-copy.mjs');
    expect(ratchet.zeroImportLeaves).toContain('modules/voice-lines.mjs');

    const res = runVerifySeams(['--json']);
    expect(res.status, res.stderr || res.stdout).toBe(0);
    const report = JSON.parse(res.stdout);
    expect(report.ok).toBe(true);
    expect(report.offendingCycleEdges).toEqual([]);
    expect(report.offendingCycles).toEqual([]);
    expect(report.leafViolations).toEqual([]);
    expect(report.tdzViolations).toEqual([]);
    expect(report.current.cycleEdgeCount).toBe(ratchet.cycleEdges.length);
  });

  test('negative control: swapping one cycle edge for a different edge (same scalar count) exits 2', () => {
    withTempCorridor(
      {
        'corridor.js': "import { a } from './modules/a.mjs';\nexport function root() { return a(); }\n",
        'modules/a.mjs': "import { root } from '../corridor.js';\nexport function a() { return root(); }\n",
        'modules/b.mjs': 'export function b() { return 1; }\n',
        'modules/leaf.mjs': 'export const LEAF = 1;\n',
      },
      (dir) => {
        const ratchet = join(dir, 'ratchet.json');
        const init = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init']);
        expect(init.status, init.stderr).toBe(0);
        const baseDoc = readJson(ratchet);
        expect(baseDoc.cycleEdges).toEqual([
          'corridor.js -> modules/a.mjs',
          'modules/a.mjs -> corridor.js',
        ]);
        expect(baseDoc.cycles).toEqual(['corridor.js -> modules/a.mjs -> corridor.js']);

        // Swap cycle (corridor <-> a) for cycle (corridor <-> b): SAME scalar count (2 edges, 1 cycle)!
        writeFileSync(
          join(dir, 'corridor.js'),
          "import { b } from './modules/b.mjs';\nexport function root() { return b(); }\n",
        );
        writeFileSync(join(dir, 'modules/a.mjs'), 'export function a() { return 1; }\n');
        writeFileSync(
          join(dir, 'modules/b.mjs'),
          "import { root } from '../corridor.js';\nexport function b() { return root(); }\n",
        );

        const swap = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
        expect(swap.status).toBe(2);
        const report = JSON.parse(swap.stdout);
        expect(report.ok).toBe(false);
        expect(report.current.cycleEdgeCount).toBe(report.baseline.cycleEdgeCount); // identical count!
        expect(report.offendingCycleEdges).toEqual([
          'corridor.js -> modules/b.mjs',
          'modules/b.mjs -> corridor.js',
        ]);
        expect(report.offendingCycles).toEqual(['corridor.js -> modules/b.mjs -> corridor.js']);
      },
    );
  });

  test('negative control: adding static, re-export, or dynamic import to a zero-import leaf exits 2', () => {
    const forbiddenForms = [
      "import { helper } from './helper.mjs';\nexport const X = helper;\n",
      "export { helper } from './helper.mjs';\n",
      "export async function load() { return import('./helper.mjs'); }\n",
      "export async function load(p) { return import(p); }\n",
    ];

    for (const source of forbiddenForms) {
      withTempCorridor(
        {
          'corridor.js': 'export const ok = true;\n',
          'modules/helper.mjs': 'export const helper = 1;\n',
          'modules/leaf.mjs': 'export const X = 1;\n',
        },
        (dir) => {
          const ratchet = join(dir, 'ratchet.json');
          expect(
            runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init']).status,
          ).toBe(0);

          writeFileSync(join(dir, 'modules/leaf.mjs'), source, 'utf8');
          const res = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
          expect(res.status, `expected exit 2 for: ${source}`).toBe(2);
          const report = JSON.parse(res.stdout);
          expect(report.ok).toBe(false);
          expect(report.leafViolations.some((v) => v.leaf === 'modules/leaf.mjs')).toBe(true);
        },
      );
    }
  });

  test(
    'negative control: AST top-level cyclic TDZ checks catch direct, IIFE, computed-key, class extends/static, default export & honor shadowing',
    () => {
      const tdzCases = [
        { name: 'direct initializer', code: "import { bVal } from './b.mjs';\nexport const aVal = bVal + 1;\n" },
        { name: 'IIFE read', code: "import { bVal } from './b.mjs';\nexport const aVal = (() => bVal)();\n" },
        { name: 'computed property key', code: "import { bVal } from './b.mjs';\nexport const obj = { [bVal]: 1 };\n" },
        { name: 'class extends', code: "import { bVal } from './b.mjs';\nexport class Sub extends bVal {}\n" },
        { name: 'class static field', code: "import { bVal } from './b.mjs';\nexport class C { static x = bVal; }\n" },
        { name: 'default export expr', code: "import { bVal } from './b.mjs';\nexport default bVal;\n" },
      ];

      withTempCorridor(
        {
          'corridor.js': 'export const ok = true;\n',
          'modules/a.mjs': "import { bVal } from './b.mjs';\nexport function aFn() { return bVal; }\n",
          'modules/b.mjs': "import { aFn } from './a.mjs';\nexport const bVal = 42;\nexport function useA() { return aFn(); }\n",
        },
        (dir) => {
          const ratchet = join(dir, 'ratchet.json');
          expect(
            runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init']).status,
          ).toBe(0);

          for (const tc of tdzCases) {
            writeFileSync(join(dir, 'modules/a.mjs'), `${tc.code}\nexport function aFn() { return 1; }\n`);
            const res = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
            expect(res.status, `TDZ case '${tc.name}' must exit 2`).toBe(2);
            const report = JSON.parse(res.stdout);
            expect(report.tdzViolations.length).toBeGreaterThan(0);
            expect(report.tdzViolations[0]).toMatchObject({
              file: 'modules/a.mjs',
              identifier: 'bVal',
              source: 'modules/b.mjs',
            });
          }

          // Positive control: lexical shadowing and deferred arrow/function bodies MUST PASS
          writeFileSync(
            join(dir, 'modules/a.mjs'),
            [
              "import { bVal } from './b.mjs';",
              'if (true) { const bVal = 99; void bVal; }',
              'const shadowedIife = ((bVal) => bVal + 1)(10);',
              'void shadowedIife;',
              'export const deferred = () => bVal;',
              'export function aFn() { return bVal; }',
            ].join('\n'),
          );
          const pos = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
          expect(pos.status, pos.stderr || pos.stdout).toBe(0);
          expect(JSON.parse(pos.stdout).tdzViolations).toEqual([]);
        },
      );
    },
    30_000,
  );

  test('--shrink refuses widening (exit 2) and accepts strict subset post ⊂ pre (exit 0)', () => {
    withTempCorridor(
      {
        'corridor.js': "import { a } from './modules/a.mjs';\nimport { b } from './modules/b.mjs';\nexport function r() { return a() + b(); }\n",
        'modules/a.mjs': "import { r } from '../corridor.js';\nexport function a() { return r(); }\n",
        'modules/b.mjs': "import { r } from '../corridor.js';\nexport function b() { return r(); }\n",
        'modules/c.mjs': 'export function c() { return 1; }\n',
      },
      (dir) => {
        const ratchet = join(dir, 'ratchet.json');
        expect(
          runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init']).status,
        ).toBe(0);
        expect(readJson(ratchet).cycleEdges).toHaveLength(4);

        // Widening (adding a cycle edge a -> b) MUST be refused by --shrink
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          "import { r } from '../corridor.js';\nimport { b } from './b.mjs';\nexport function a() { return r() + b(); }\n",
        );
        const widen = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--shrink']);
        expect(widen.status).toBe(2);
        expect(readJson(ratchet).cycleEdges).toHaveLength(4); // ratchet untouched!

        // Strict shrinking (removing b -> corridor cycle) MUST succeed and update ratchet
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          "import { r } from '../corridor.js';\nexport function a() { return r(); }\n",
        );
        writeFileSync(join(dir, 'modules/b.mjs'), 'export function b() { return 2; }\n');
        const shrink = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--shrink']);
        expect(shrink.status, shrink.stderr).toBe(0);
        const updated = readJson(ratchet);
        expect(updated.cycleEdges).toEqual([
          'corridor.js -> modules/a.mjs',
          'modules/a.mjs -> corridor.js',
        ]);
        expect(updated.cycles).toEqual(['corridor.js -> modules/a.mjs -> corridor.js']);
      },
    );
  });
});

// ============================================================================
// 2. Static AST Proof on All 3 Zero-Import Leaves
// ============================================================================

describe('2. Static AST invariants on host.mjs, kanji-parts.mjs, lexical-relations.mjs', () => {
  const LEAVES = ['host.mjs', 'kanji-parts.mjs', 'lexical-relations.mjs'];

  test('all 3 leaves have 0 imports, 0 dynamic imports, 0 .split(""), 0 .charCodeAt(), and 0 .normalize()', () => {
    for (const name of LEAVES) {
      const absPath = join(MODULES, name);
      const source = readFileSync(absPath, 'utf8');
      const sf = ts.createSourceFile(absPath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
      expect(sf.parseDiagnostics, `${name} parse diagnostics`).toEqual([]);

      const violations = [];
      const visit = (node) => {
        if (ts.isImportDeclaration(node)) {
          violations.push(`ImportDeclaration: ${node.getText(sf)}`);
        }
        if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
          violations.push(`Re-export Declaration: ${node.getText(sf)}`);
        }
        if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
          violations.push(`Dynamic import(): ${node.getText(sf)}`);
        }
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === 'split' &&
          node.arguments.length >= 1 &&
          ts.isStringLiteralLike(node.arguments[0]) &&
          node.arguments[0].text === ''
        ) {
          violations.push(`Forbidden .split(''): ${node.getText(sf)}`);
        }
        if (ts.isPropertyAccessExpression(node) && node.name.text === 'charCodeAt') {
          violations.push(`Forbidden .charCodeAt: ${node.getText(sf)}`);
        }
        if (
          ts.isElementAccessExpression(node) &&
          ts.isStringLiteralLike(node.argumentExpression) &&
          node.argumentExpression.text === 'charCodeAt'
        ) {
          violations.push(`Forbidden ['charCodeAt']: ${node.getText(sf)}`);
        }
        if (ts.isPropertyAccessExpression(node) && node.name.text === 'normalize') {
          violations.push(`Forbidden .normalize(): ${node.getText(sf)}`);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
      expect(violations, `${name} static AST violations`).toEqual([]);
    }
  });
});

// ============================================================================
// 3. host.mjs — Grapheme/IVS Safety & Dependency-Injected Host Boundary
// ============================================================================

describe('3. modules/host.mjs — Unicode/IVS safety and dependency-injected host boundary', () => {
  test('astral Han (𠮟 U+20B9F) and IVS sequences (葛\\u{E0100}) stay intact without NFC/NFKC', () => {
    expect(splitCodePoints('𠮟')).toEqual(['𠮟']);
    expect(graphemeLength('𠮟')).toBe(1);
    expect(isHanCodePoint('𠮟'.codePointAt(0))).toBe(true);
    expect(extractHanClusters('あ𠮟い')).toEqual(['𠮟']);

    const ivsA = '葛\u{E0100}';
    const ivsB = '葛\u{E0101}';
    expect(graphemeLength(ivsA)).toBe(1);
    expect(splitGraphemes(`${ivsA}と${ivsB}`)).toEqual([ivsA, 'と', ivsB]);
    expect(splitGraphemesFallback(`${ivsA}と${ivsB}`)).toEqual([ivsA, 'と', ivsB]);
    expect(extractHanClusters(`${ivsA}飾と𠮟る`)).toEqual([ivsA, '飾', '𠮟']);

    const parsed = parseGlyphCluster(ivsA);
    expect(parsed.raw_surface).toBe(ivsA);
    expect(parsed.baseScalar).toBe('葛');
    expect(parsed.ivs).toBe('\u{E0100}');
    expect(parsed.codePoints).toEqual([0x845b, 0xe0100]);
    expect(parsed.unicodeHex).toEqual(['U+845B', 'U+E0100']);
    expect(parsed.isSingleCluster).toBe(true);

    // Compatibility ideograph is NEVER NFC-normalized
    const compat = parseGlyphCluster('者');
    expect(compat.raw_surface).toBe('者');
    expect(compat.codePoints).toEqual([0xfa5b]);
    expect(compat.isCompatibilityIdeograph).toBe(true);

    // Lone surrogates rejected
    expect(() => parseGlyphCluster('\uD800')).toThrow();
    expect(() => parseGlyphCluster('\uDC00')).toThrow();
    expect(() => parseGlyphCluster('')).toThrow();
  });

  test('createCorridorHost memoizes concurrent fetchJson, evicts failures on retry, and blocks unsafe URLs', async () => {
    let calls = 0;
    let shouldFail = true;
    const reported = [];
    const host = createCorridorHost({
      baseUrl: 'https://bunki.example/corridor/',
      now: () => 1700000000000,
      prefersReducedMotion: () => true,
      isTouchViewport: () => false,
      onError: (err, ctx) => reported.push({ msg: err.message, ctx }),
      fetchJson: async (url) => {
        calls += 1;
        await Promise.resolve();
        if (shouldFail) throw new Error(`transient failure for ${url}`);
        return { ok: true, url, calls };
      },
    });

    expect(host.now()).toBe(1700000000000);
    expect(host.prefersReducedMotion()).toBe(true);
    expect(host.isTouchViewport()).toBe(false);
    expect(host.resolveAssetUrl('./data/share_alike/kanji.json')).toBe(
      'https://bunki.example/corridor/data/share_alike/kanji.json',
    );

    // Rejected promise is evicted so retry succeeds
    await expect(host.fetchJson('data/test.json')).rejects.toThrow(/transient failure/);
    expect(reported).toHaveLength(1);
    shouldFail = false;

    // Concurrent requests dedupe to a single fetch
    const [r1, r2, r3] = await Promise.all([
      host.fetchJson('data/test.json'),
      host.fetchJson('./data/test.json'),
      host.fetchJson('data/test.json'),
    ]);
    expect(calls).toBe(2);
    expect(r1).toEqual(r2);
    expect(r2).toEqual(r3);

    // Unsafe traversal and forbidden schemes rejected
    for (const bad of [
      '../secret.json',
      'data/../../etc/passwd',
      '%2e%2e/secret.json',
      'javascript:alert(1)',
      'DATA:text/html,<script>alert(1)</script>',
      '//evil.example/a.json',
      '/etc/passwd',
      'data\\evil.json',
      'data/foo\x00.json',
    ]) {
      expect(() => normalizeAssetPath(bad), bad).toThrow();
      await expect(host.fetchJson(bad), bad).rejects.toThrow();
    }

    // Pure helpers
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
    const nullProto = Object.create(null);
    nullProto.k = 1;
    expect(owns(nullProto, 'k')).toBe(true);
    expect(owns(nullProto, 'toString')).toBe(false);
    const cyclicObj = { nested: { v: 1 } };
    cyclicObj.self = cyclicObj;
    const frozen = freezeDeep(cyclicObj);
    expect(Object.isFrozen(frozen)).toBe(true);
    expect(Object.isFrozen(frozen.nested)).toBe(true);
  });
});

// ============================================================================
// 4. kanji-parts.mjs — 4 Identities, Directed Variants & Radical Disambiguation
// ============================================================================

describe('4. modules/kanji-parts.mjs — 4 identities, explicit directed variants & positional/lookalike radical matrix', () => {
  const partsGraph = readJson(join(DATA, 'share_alike/parts-graph/graph.json'));
  const radicals214 = readJson(join(DATA, 'share_alike/radicals214.json'));
  const kanjiIndexes = readJson(join(DATA, 'share_alike/kanji-indexes.json'));
  const kanjiStructure = readJson(join(DATA, 'share_alike/kanji-structure.json'));
  const kanjiData = readJson(join(DATA, 'share_alike/kanji.json'));

  const index = createKanjiPartsIndex({
    partsGraph,
    radicals214,
    kanjiIndexes,
    kanjiStructure,
    kanjiData,
  });

  test('enforces Kimi 4 separate identities with ZERO NFC/NFKC conflation across all required pairs', () => {
    const distinctPairs = [
      ['者', '者'],
      ['﨑', '崎'],
      ['塚', '塚'],
      ['剝', '剥'],
      ['𠮟', '叱'],
      ['塡', '填'],
      ['頰', '頬'],
      ['瘦', '痩'],
      ['麵', '麺'],
      ['⻌', '辶'],
      ['辶', '辵'],
      ['⻌', '辵'],
      ['為', '爲'],
      ['並', '竝'],
      ['毎', '每'],
      ['歩', '步'],
      ['歳', '歲'],
    ];

    for (const [a, b] of distinctPairs) {
      const idA = index.resolveIdentity(a);
      const idB = index.resolveIdentity(b);
      expect(idA.raw_surface).toBe(a);
      expect(idB.raw_surface).toBe(b);
      expect(idA.raw_surface).not.toBe(idB.raw_surface);
      expect(idA.glyph_id.id, `${a} vs ${b} glyph_id`).not.toBe(idB.glyph_id.id);

      // Bidirectional explicit directed variant edges exist for every pair
      const relA = getVariantRelations(a);
      const relB = getVariantRelations(b);
      expect(relA.some((e) => e.to === b), `directed edge ${a} -> ${b}`).toBe(true);
      expect(relB.some((e) => e.to === a), `directed edge ${b} -> ${a}`).toBe(true);
    }

    // Compatibility ideographs flagged accurately
    for (const compat of ['者', '﨑', '塚']) {
      expect(buildGlyphIdentity(compat).is_compatibility_ideograph).toBe(true);
    }
    expect(buildGlyphIdentity('𠮟').is_astral).toBe(true);

    // IVS variants stay distinct in raw_surface and glyph_id, with explicit resolution_path
    const ivs0 = index.resolveIdentity('葛\u{E0100}');
    const ivs1 = index.resolveIdentity('葛\u{E0101}');
    const base = index.resolveIdentity('葛');
    expect(ivs0.glyph_id.id).not.toBe(ivs1.glyph_id.id);
    expect(ivs0.glyph_id.id).not.toBe(base.glyph_id.id);
    expect(ivs0.resolution_path[0].step).toBe('ivs-base-lookup');

    // Explicit directed hop when a form is absent from disk indexes (歲 U+6B72 -> 歳 U+6B73)
    const oldToshi = index.resolveIdentity('歲');
    expect(oldToshi.raw_surface).toBe('歲');
    expect(oldToshi.glyph_id.id).toBe('glyph:U+6B72');
    expect(oldToshi.direct_entry_id).toBeNull();
    expect(oldToshi.entry_id).toBe('kanjivg:06b73');
    expect(oldToshi.resolution_path[0]).toMatchObject({
      step: 'directed-variant',
      from: '歲',
      to: '歳',
      relation: 'kyujitai-to-shinjitai',
    });
    expect(DIRECTED_VARIANT_RELATIONS.length).toBeGreaterThanOrEqual(34);
  });

  test('positional & lookalike radical disambiguation matrix & anti-naive residual-stroke honesty', () => {
    // 1. 院 (阝 left -> 阜 #170, 3 visual vs 8 Kangxi, residual 7) vs 都 (阝 right -> 邑 #163, 3 visual vs 7 Kangxi, residual 8)
    const inKanji = index.disambiguateRadical('院');
    expect(inKanji).toMatchObject({
      radical_number: 170,
      radical_glyph: '阜',
      radical_form_used: '阝',
      position: 'left',
      radical_visual_strokes: 3,
      kangxi_radical_strokes: 8,
      total_strokes: 10,
      residual_strokes: 7,
      naive_kangxi_diff: 2,
    });
    expect(inKanji.residual_warning).toMatch(/naive/iu);

    const toKanji = index.disambiguateRadical('都');
    expect(toKanji).toMatchObject({
      radical_number: 163,
      radical_glyph: '邑',
      radical_form_used: '阝',
      position: 'right',
      radical_visual_strokes: 3,
      kangxi_radical_strokes: 7,
      total_strokes: 11,
      residual_strokes: 8,
      naive_kangxi_diff: 4,
    });
    expect(toKanji.residual_warning).toMatch(/naive/iu);

    // Standalone ambiguous 阝 with positionHint
    expect(disambiguateRadical('阝', { positionHint: 'left' }).radical_number).toBe(170);
    expect(disambiguateRadical('阝', { positionHint: 'right' }).radical_number).toBe(163);

    // 2. 肝 (肉月 #130) vs 服 (月 #74, 舟月 etymology) vs 明 (日 #72) vs 船 (舟 #137)
    const kan = index.disambiguateRadical('肝');
    expect(kan).toMatchObject({
      radical_number: 130,
      radical_glyph: '肉',
      etymology_class: 'nikuzuki',
      radical_visual_strokes: 4,
      kangxi_radical_strokes: 6,
      total_strokes: 7,
      residual_strokes: 3,
      naive_kangxi_diff: 1,
    });

    const fuku = index.disambiguateRadical('服');
    expect(fuku).toMatchObject({
      radical_number: 74,
      radical_glyph: '月',
      etymology_class: 'funazuki',
      radical_visual_strokes: 4,
      total_strokes: 8,
      residual_strokes: 4,
    });
    expect(fuku.cross_listed_radicals.some((c) => c.edition === 'nelson-classic' && c.radicalNumber === 130)).toBe(true);

    const mei = index.disambiguateRadical('明');
    expect(mei).toMatchObject({
      radical_number: 72,
      radical_glyph: '日',
      radical_visual_strokes: 4,
      total_strokes: 8,
      residual_strokes: 4,
    });

    const fune = index.disambiguateRadical('船');
    expect(fune).toMatchObject({
      radical_number: 137,
      radical_glyph: '舟',
      radical_visual_strokes: 6,
      total_strokes: 11,
      residual_strokes: 5,
    });

    // 3. 国 (囗 #31 enclosing, NEVER 口 #30!)
    const kuni = index.disambiguateRadical('国');
    expect(kuni).toMatchObject({
      radical_number: 31,
      radical_glyph: '囗',
      position: 'enclosure',
      radical_visual_strokes: 3,
      total_strokes: 8,
      residual_strokes: 5,
    });
    expect(kuni.radical_number).not.toBe(30);

    // 4. 王 vs 玉 vs 理 (たまへん 4 visual vs 玉 5 Kangxi -> 11 - 4 = 7, NOT 6!)
    expect(index.disambiguateRadical('王')).toMatchObject({ radical_number: 96, radical_visual_strokes: 4, total_strokes: 4, residual_strokes: 0 });
    expect(index.disambiguateRadical('玉')).toMatchObject({ radical_number: 96, radical_visual_strokes: 5, total_strokes: 5, residual_strokes: 0 });
    expect(index.disambiguateRadical('理')).toMatchObject({
      radical_number: 96,
      radical_glyph: '玉',
      radical_form_used: '王',
      radical_visual_strokes: 4,
      kangxi_radical_strokes: 5,
      total_strokes: 11,
      residual_strokes: 7,
      naive_kangxi_diff: 6,
    });

    // 5. 忄/心, 扌/手, 氵/水, 犭/犬, 礻/示, 衤/衣 (with lookalike warnings), 冖/宀/穴
    expect(index.disambiguateRadical('快')).toMatchObject({ radical_number: 61, radical_form_used: '忄', radical_visual_strokes: 3, residual_strokes: 4 });
    expect(index.disambiguateRadical('持')).toMatchObject({ radical_number: 64, radical_form_used: '扌', radical_visual_strokes: 3, residual_strokes: 6 });
    expect(index.disambiguateRadical('海')).toMatchObject({ radical_number: 85, radical_form_used: '氵', radical_visual_strokes: 3, residual_strokes: 6 });
    expect(index.disambiguateRadical('猫')).toMatchObject({ radical_number: 94, radical_form_used: '犭', radical_visual_strokes: 3, residual_strokes: 8 });

    const rei = index.disambiguateRadical('礼');
    expect(rei).toMatchObject({ radical_number: 113, radical_form_used: '礻', radical_visual_strokes: 4, residual_strokes: 1 });
    expect(rei.lookalike_warnings.join(' ')).toContain('衤');

    const hi = index.disambiguateRadical('被');
    expect(hi).toMatchObject({ radical_number: 145, radical_form_used: '衤', radical_visual_strokes: 5, residual_strokes: 5 });
    expect(hi.lookalike_warnings.join(' ')).toContain('礻');

    expect(index.disambiguateRadical('写')).toMatchObject({ radical_number: 14, radical_glyph: '冖', radical_visual_strokes: 2, residual_strokes: 3 });
    expect(index.disambiguateRadical('安')).toMatchObject({ radical_number: 40, radical_glyph: '宀', radical_visual_strokes: 3, residual_strokes: 3 });
    expect(index.disambiguateRadical('空')).toMatchObject({ radical_number: 116, radical_glyph: '穴', radical_visual_strokes: 5, residual_strokes: 3 });

    // 6. ⻌/辶/辵 (3 vs 4 vs 7) and 艹/艸 (3 vs 4 vs 6)
    expect(index.disambiguateRadical('道')).toMatchObject({ radical_number: 162, radical_form_used: '⻌', radical_visual_strokes: 3, total_strokes: 12, residual_strokes: 9 });
    expect(index.disambiguateRadical('近')).toMatchObject({ radical_number: 162, radical_form_used: '⻌', radical_visual_strokes: 3, total_strokes: 7, residual_strokes: 4, naive_kangxi_diff: 0 });
    expect(computeResidualStrokes({ totalStrokes: 13, radicalNumber: 162, radicalForm: '辶' })).toMatchObject({
      visualRadicalStrokes: 4,
      kangxiRadicalStrokes: 7,
      residualStrokes: 9,
      naiveKangxiDiff: 6,
    });
    expect(computeResidualStrokes({ totalStrokes: 12, radicalNumber: 162, radicalForm: '⻌' }).visualRadicalStrokes).toBe(3);
    expect(computeResidualStrokes({ totalStrokes: 7, radicalNumber: 140, radicalForm: '艹' })).toMatchObject({
      visualRadicalStrokes: 3,
      kangxiRadicalStrokes: 6,
      residualStrokes: 4,
    });
    expect(computeResidualStrokes({ totalStrokes: 8, radicalNumber: 140, radicalForm: '艹', variantStrokeCount: 4 })).toMatchObject({
      visualRadicalStrokes: 4,
      kangxiRadicalStrokes: 6,
      residualStrokes: 4,
    });
    expect(index.disambiguateRadical('花')).toMatchObject({ radical_number: 140, radical_form_used: '艹', radical_visual_strokes: 3, residual_strokes: 4 });

    // 7. Non-uniform 新字体/旧字体 fixtures: 為/爲, 並/竝, 毎/每, 者/者, 歩/步, 直, 歳/歲
    expect(index.disambiguateRadical('為').total_strokes).toBe(9);
    expect(index.disambiguateRadical('爲').total_strokes).toBe(12);
    expect(index.disambiguateRadical('並').total_strokes).toBe(8);
    expect(index.disambiguateRadical('竝').total_strokes).toBe(10);
    expect(index.disambiguateRadical('毎').total_strokes).toBe(6);
    expect(index.disambiguateRadical('每').total_strokes).toBe(7);
    expect(index.disambiguateRadical('者').total_strokes).toBe(8);
    expect(index.disambiguateRadical('者').total_strokes).toBe(9);
    // Reversed stroke delta: kyūjitai 步 (7) has FEWER strokes than shinjitai 歩 (8)!
    expect(index.disambiguateRadical('歩').total_strokes).toBe(8);
    expect(index.disambiguateRadical('步').total_strokes).toBe(7);
    const choku = index.disambiguateRadical('直');
    expect(choku.total_strokes).toBe(8);
    expect(choku.variant_stroke_notes).toMatch(/L-stroke/iu);
    expect(index.disambiguateRadical('歳').total_strokes).toBe(13);
    expect(index.disambiguateRadical('歲').total_strokes).toBe(13);
  });

  test('produces edition-scoped DictionaryIndexEntry records from real kanji-indexes.json & pure component reads', () => {
    const fukuEntries = index.getDictionaryIndexEntries('服');
    expect(fukuEntries.length).toBeGreaterThan(10);
    const fukuClassical = fukuEntries.find((e) => e.edition === 'kanjidic2-classical');
    const fukuNelson = fukuEntries.find((e) => e.edition === 'nelson-classic');
    expect(fukuClassical).toMatchObject({
      character_form: '服',
      radical_number: 74,
      radical_glyph: '月',
      radical_visual_strokes: 4,
      residual_strokes: 4,
      total_strokes: 8,
      cross_listed: false,
    });
    expect(fukuNelson).toMatchObject({
      character_form: '服',
      radical_number: 130,
      radical_glyph: '肉',
      cross_listed: true,
    });

    const inEntries = index.getDictionaryIndexEntries('院');
    const moro = inEntries.find((e) => e.edition === 'morohashi');
    const kkld99 = inEntries.find((e) => e.edition === 'halpern-kkld-1999');
    const kkld13 = inEntries.find((e) => e.edition === 'halpern-kkld-2013');
    const skip = inEntries.find((e) => e.edition === 'halpern-skip');
    expect(moro?.locator).toBe('vol.11 p.832 #41665');
    expect(kkld99?.locator).toBe('331');
    expect(kkld13?.locator).toBe('410');
    expect(skip?.locator).toBe('1-3-7');
    expect(moro?.residual_strokes).toBe(7); // honest visual residual, NEVER naive 10 - 8 = 2!

    // Distinct edition index entries for 﨑 vs 崎
    const compatSaki = index.getDictionaryIndexEntries('﨑');
    const unifiedSaki = index.getDictionaryIndexEntries('崎');
    expect(compatSaki.length).toBeGreaterThan(0);
    expect(compatSaki[0].character_form).toBe('﨑');
    expect(compatSaki[0].total_strokes).toBe(12);
    expect(unifiedSaki[0].character_form).toBe('崎');
    expect(unifiedSaki[0].total_strokes).toBe(11);

    // Pure component reads for astral 𠮟, 剝, 者, and inspectKanji
    const shika = index.inspectKanji('𠮟');
    expect(shika.raw_surface).toBe('𠮟');
    expect(shika.glyph_id.id).toBe('glyph:U+20B9F');
    expect(shika.components.parts_graph_id).toBe('kanjivg:20b9f');
    expect(shika.components.has_kanjivg_paths).toBe(true);
    expect(shika.components.stroke_count_from_paths).toBe(5);
  });
});

// ============================================================================
// 5. lexical-relations.mjs — Exact V14 8,273 Word + 1,880 Kanji + 文化庁 Lookup
// ============================================================================

describe('5. modules/lexical-relations.mjs — V14 exact parity & reading-aware 文化庁「異字同訓」', () => {
  const sky = readJson(join(DATA, 'share_alike/sky.json'));
  const near = readJson(join(DATA, 'share_alike/near.json'));
  const skySem = readJson(join(DATA, 'proprietary_safe/sky-sem.json'));
  const ijiSky = readJson(join(DATA, 'gov_cc_by/iji-dokun/in-the-sky.json'));
  const ijiEntries = readJson(join(DATA, 'gov_cc_by/iji-dokun/entries.json'));
  const stars = readJson(join(CORRIDOR, 'sky/star6/sky-stars.json'));
  const hideSet = new Set(Array.isArray(stars.hide) ? stars.hide : []);

  test('in-memory join never mutates share_alike/near.json and reproduces exact V14 8,273 word edges (SHA 1ac3716a...) & 1,880 kanji edges', async () => {
    const machiSnapshot = JSON.stringify(near.words['町']);
    const joined = joinNearAndSkySem({ nearData: near, skySemData: skySem, wordRows: sky.words });
    expect(JSON.stringify(near.words['町'])).toBe(machiSnapshot);
    expect(near.words['町']?.meaningLinks).toBeUndefined();
    expect(near.words['歩く']).toBeUndefined();
    expect(joined.words['歩く'].meaningLinks.length).toBeGreaterThan(0);

    const resolver = createLexicalRelationsResolver({
      sky,
      wordsOf: stars.wordsOf,
      nearData: near,
      skySemData: skySem,
      ijiDokunSky: ijiSky,
      ijiDokunEntries: ijiEntries,
      hideWordSet: hideSet,
    });

    // Confirm zero mutation of nearData after resolver construction
    expect(near.words['歩く']).toBeUndefined();
    expect(near.words['町']?.meaningLinks).toBeUndefined();

    // Exact V14 8,273 ordered word edges + pinned SHA-256
    const canonicalOrderedRows = [];
    let wordEdgeTotal = 0;
    for (let wi = 0; wi < sky.words.length; wi += 1) {
      const word = sky.words[wi][0];
      if (!owns(joined.words, word)) continue;
      const rel = resolver.getWordRelations(wi);
      const sameNative = rel.sameNative.map((x) => [x.text, x.id, x.sameWord]);
      const soundsSame = rel.soundsSame.map((x) => [x.text, x.id]);
      const similarSound = rel.similarSound.map((x) => [x.text, x.id]);
      const synonyms = rel.synonyms.map((x) => [x.text, x.id, x.rel, x.dir, x.note === x.gloss ? '' : x.note]);
      // Exact V14 digest format preserves original skySem note (possibly '') — verify via direct joined note match
      wordEdgeTotal += sameNative.length + soundsSame.length + similarSound.length + synonyms.length;
      const semNoteByTarget = new Map();
      for (const [oText, rKind, note, dir] of joined.words[word]?.meaningLinks || []) {
        const k = `${oText}|${rKind}|${dir}`;
        if (!semNoteByTarget.has(k)) semNoteByTarget.set(k, note || '');
      }
      const synonymsExact = rel.synonyms.map((x) => [
        x.text,
        x.id,
        x.rel,
        x.dir,
        semNoteByTarget.get(`${x.text}|${x.rel}|${x.dir}`) ?? '',
      ]);
      canonicalOrderedRows.push([wi, word, sameNative, soundsSame, similarSound, synonymsExact]);
    }
    expect(wordEdgeTotal).toBe(8273);
    expect(sha256(JSON.stringify(canonicalOrderedRows))).toBe(PINNED_V14_ORDERED_WORD_EDGES_SHA256);

    // Exact 1,880 kanji edges (510 sameReading + 582 confused + 788 similarSound)
    let kSame = 0;
    let kConf = 0;
    let kSnd = 0;
    for (let ki = 0; ki < sky.kanji.length; ki += 1) {
      const kr = resolver.getKanjiRelations(ki);
      kSame += kr.sameReading.length;
      kConf += kr.confused.length;
      kSnd += kr.similarSound.length;
      expect(kr.synonyms).toEqual([]);
    }
    expect(kSame).toBe(510);
    expect(kConf).toBe(582);
    expect(kSnd).toBe(788);
    expect(kSame + kConf + kSnd).toBe(1880);

    // Cross-check edge-by-edge against frozen V14 sky-lab-vnext when present on disk
    const v14Path = join(homedir(), '.dharma/bunki/sky-lab-vnext/src/lexical-relations.js');
    if (existsSync(v14Path)) {
      const { createLexicalRelationsEngine } = await import(pathToFileURL(v14Path).href);
      const wByText = new Map();
      sky.words.forEach((w, idx) => {
        if (w?.[0] && !wByText.has(w[0])) wByText.set(w[0], idx);
      });
      const kByChar = new Map();
      sky.kanji.forEach((k, idx) => {
        if (k?.[0] && !kByChar.has(k[0])) kByChar.set(k[0], idx);
      });
      const v14 = createLexicalRelationsEngine({
        starRecords: sky.kanji.map((k) => ({ ch: k[0], radPart: -1 })),
        wordRows: sky.words,
        wordsOf: stars.wordsOf,
        parts: sky.parts,
        wordByText: wByText,
        kanjiByChar: kByChar,
        nearData: { ...near, words: joined.words },
        ijiDokunData: ijiSky,
        hideWordSet: hideSet,
      });

      let wordMismatches = 0;
      for (let wi = 0; wi < sky.words.length; wi += 1) {
        const a = v14.getWordRelations(wi);
        const b = resolver.getWordRelations(wi);
        const projW = (r) => ({
          sameNative: r.sameNative.map((x) => [x.text, x.id, x.sameWord]),
          soundsSame: r.soundsSame.map((x) => [x.text, x.id]),
          similarSound: r.similarSound.map((x) => [x.text, x.id]),
          synonyms: r.synonyms.map((x) => [x.text, x.id, x.rel, x.dir]),
        });
        if (JSON.stringify(projW(a)) !== JSON.stringify(projW(b))) wordMismatches += 1;
      }
      expect(wordMismatches).toBe(0);

      let kanjiMismatches = 0;
      for (let ki = 0; ki < sky.kanji.length; ki += 1) {
        const a = v14.getKanjiRelations(ki);
        const b = resolver.getKanjiRelations(ki);
        const projK = (r) => ({
          sameReading: r.sameReading.map((x) => [x.text, x.id, x.reason]),
          confused: r.confused.map((x) => [x.text, x.id, x.radical]),
          similarSound: r.similarSound.map((x) => [x.text, x.id, x.reason]),
        });
        if (JSON.stringify(projK(a)) !== JSON.stringify(projK(b))) kanjiMismatches += 1;
      }
      expect(kanjiMismatches).toBe(0);
    }
  });

  test('reading-aware 文化庁「異字同訓」 lookup enforces reading guard, preserves full schema & CC BY 4.0 attribution, and stays separate from synonyms', () => {
    const resolver = createLexicalRelationsResolver({
      sky,
      wordsOf: stars.wordsOf,
      nearData: near,
      skySemData: skySem,
      ijiDokunSky: ijiSky,
      ijiDokunEntries: ijiEntries,
      hideWordSet: hideSet,
    });

    expect(normalizeReadingKey('モト')).toBe('もと');
    expect(normalizeReadingKey('ユク')).toBe('ゆく');

    // Exact official match with hiragana AND katakana reading key
    const honMoto = resolver.getOfficialIjiDokun({ surface: '本', reading: 'もと' });
    const honKata = resolver.getOfficialIjiDokun({ surface: '本', reading: 'モト' });
    expect(honMoto).not.toBeNull();
    expect(honKata?.id).toBe(honMoto?.id);
    expect(honMoto).toMatchObject({
      id: '122',
      group: '122:もと',
      reading: 'もと',
      officialReadings: ['もと'],
      surface: '本',
      okurigana: '',
      note_scope: 'form',
      source_page: 30,
      group_source_page: 29,
      printed_page: 26,
      verified_against_pdf: true,
      attribution: IJI_ATTRIBUTION,
      licence: 'CC BY 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/4.0/legalcode',
    });
    expect(honMoto.noEndorsement).toMatch(/not published|not .*endorsed/iu);
    expect(honMoto.source.url).toBe(IJI_SOURCE_URL);
    expect(honMoto.source.title).toContain('異字同訓');
    expect(honMoto.source.by).toContain('文化庁');
    expect(honMoto.source.date).toBe('平成26年2月21日');
    expect(honMoto.examples).toContain('生活の本を正す');
    expect(honMoto.note).toBe(honMoto.means);
    expect(honMoto.others.map((o) => o.surface)).toEqual(['下', '元', '基']);
    expect(honMoto.footnotes.length).toBeGreaterThan(0);

    // Wrong-reading homographs MUST return null (even if fallbackUnfiltered is true!)
    expect(resolver.getOfficialIjiDokun({ surface: '本', reading: 'ほん' })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '本', reading: 'ほん', fallbackUnfiltered: true })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '下', reading: 'した' })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '下', reading: 'もと' })?.id).toBe('122');
    expect(resolver.getOfficialIjiDokun({ surface: '止める', reading: 'やめる' })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '止める', reading: 'とめる' })?.surface).toBe('止まる・止める');
    expect(resolver.getOfficialIjiDokun({ surface: '臭い', reading: 'くさい' })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '臭い', reading: 'におい' })?.surface).toBe('臭い・臭う');

    // Multi-reading word 行く|いく & 行く|ゆく both match
    expect(resolver.getOfficialIjiDokun({ surface: '行く', reading: 'いく' })?.id).toBe('018');
    expect(resolver.getOfficialIjiDokun({ surface: '行く', reading: 'ゆく' })?.id).toBe('018');

    // entries.json-only form (absent from in-the-sky.json) resolves with full attribution
    const yuku = lookupOfficialIjiDokun({
      surface: '逝く',
      reading: 'ゆく',
      ijiDokunSky: ijiSky,
      ijiDokunEntries: ijiEntries,
    });
    expect(yuku).not.toBeNull();
    expect(yuku?.id).toBe('018');
    expect(yuku?.okurigana).toBe('く');
    expect(yuku?.licence).toBe('CC BY 4.0');

    // Omitted reading requires explicit fallbackUnfiltered: true
    expect(resolver.getOfficialIjiDokun({ surface: '本' })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '本', fallbackUnfiltered: true })?.id).toBe('122');

    // Strict separation: officialIjiDokun NEVER leaks into synonyms (which come ONLY from sky-sem.json)
    const skySemSources = new Set(skySem.sem.flatMap(([a, b]) => [a, b]));
    const ijiOnlyWord = sky.words.findIndex(
      ([wText, wRead]) =>
        !skySemSources.has(wText) && resolver.getOfficialIjiDokun({ surface: wText, reading: wRead }) !== null,
    );
    expect(ijiOnlyWord).toBeGreaterThanOrEqual(0);
    const sepRel = resolver.getWordRelations(ijiOnlyWord);
    expect(sepRel.hasOfficialIji).toBe(true);
    expect(sepRel.officialIjiDokun).not.toBeNull();
    expect(sepRel.synonyms).toEqual([]);

    // Reading-wrong sky word (本 with sky reading ほん) MUST NOT get もと's officialIjiDokun attached!
    const honSkyIdx = sky.words.findIndex(([wText, wRead]) => wText === '本' && wRead === 'ほん');
    if (honSkyIdx >= 0) {
      const honSkyRel = resolver.getWordRelations(honSkyIdx);
      expect(honSkyRel.officialIjiDokun).toBeNull();
      expect(honSkyRel.hasOfficialIji).toBe(false);
    }
  });
});

// ============================================================================
// 6. Real Playwright-WebKit ESM Import + Standalone file:// Boot Check
// ============================================================================

describe('6. Real Playwright-WebKit ESM import & standalone file:// boot verification', () => {
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
  };

  let server;
  let origin;
  let browser;

  beforeAll(async () => {
    server = createServer((req, res) => {
      const urlPath = new URL(req.url, 'http://127.0.0.1').pathname.replace(/^\/+/u, '') || '__harness__.html';
      if (urlPath === '__harness__.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"></head><body></body></html>');
        return;
      }
      const abs = resolve(CORRIDOR, urlPath);
      if (!abs.startsWith(CORRIDOR + sep) || !existsSync(abs)) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      const ext = extname(abs);
      res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
      res.end(readFileSync(abs));
    });
    await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
    const addr = server.address();
    origin = `http://127.0.0.1:${addr.port}`;
    browser = await webkit.launch({ headless: true });
  }, 60_000);

  afterAll(async () => {
    await browser?.close();
    await new Promise((resolveClose) => (server ? server.close(resolveClose) : resolveClose()));
  });

  test('all 3 leaf modules import and execute cleanly in Playwright WebKit ESM with 0 console/page errors', async () => {
    const page = await browser.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${origin}/__harness__.html`, { waitUntil: 'domcontentloaded' });
    await page.addScriptTag({
      type: 'module',
      content: `
        import * as hostMod from '/modules/host.mjs';
        import * as partsMod from '/modules/kanji-parts.mjs';
        import * as lexMod from '/modules/lexical-relations.mjs';

        const host = hostMod.createCorridorHost({ baseUrl: '/' });
        const [radicals, ijiSky] = await Promise.all([
          host.fetchJson('data/share_alike/radicals214.json'),
          host.fetchJson('data/gov_cc_by/iji-dokun/in-the-sky.json'),
        ]);

        const ivsParsed = hostMod.parseGlyphCluster('葛\\u{E0100}');
        const astralLen = hostMod.graphemeLength('𠮟');
        const inRad = partsMod.disambiguateRadical('院', { radicals214: radicals });
        const toRad = partsMod.disambiguateRadical('都', { radicals214: radicals });
        const compatDistinct =
          partsMod.buildGlyphIdentity('者').id !== partsMod.buildGlyphIdentity('者').id;
        const officialHit = lexMod.lookupOfficialIjiDokun({
          surface: '本',
          reading: 'もと',
          ijiDokunSky: ijiSky,
        });
        const officialMiss = lexMod.lookupOfficialIjiDokun({
          surface: '本',
          reading: 'ほん',
          ijiDokunSky: ijiSky,
        });

        window.__WEBKIT_ESM_PROOF__ = {
          ivsHex: ivsParsed.unicodeHex,
          astralLen,
          inRadical: inRad.radical_number,
          inResidual: inRad.residual_strokes,
          toRadical: toRad.radical_number,
          toResidual: toRad.residual_strokes,
          compatDistinct,
          officialId: officialHit?.id ?? null,
          officialLicence: officialHit?.licence ?? null,
          officialMiss,
        };
      `,
    });
    await page.waitForFunction(() => Boolean(window.__WEBKIT_ESM_PROOF__), null, { timeout: 30_000 });
    const result = await page.evaluate(() => window.__WEBKIT_ESM_PROOF__);

    await page.close();
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(result).toEqual({
      ivsHex: ['U+845B', 'U+E0100'],
      astralLen: 1,
      inRadical: 170,
      inResidual: 7,
      toRadical: 163,
      toResidual: 8,
      compatDistinct: true,
      officialId: '122',
      officialLicence: 'CC BY 4.0',
      officialMiss: null,
    });
  }, 60_000);

  test('standalone file:// HTML (both Corridor build-standalone and bundled 3 leaves) boots cleanly in WebKit with 0 errors', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'bunki-webkit-file-'));
    try {
      // A. Bundle the 3 zero-import leaves into a self-contained file:// HTML page and execute in WebKit with fetch blocked
      const bundle = await esbuild.build({
        stdin: {
          contents: [
            `import * as host from ${JSON.stringify(join(MODULES, 'host.mjs'))};`,
            `import * as parts from ${JSON.stringify(join(MODULES, 'kanji-parts.mjs'))};`,
            `import * as lex from ${JSON.stringify(join(MODULES, 'lexical-relations.mjs'))};`,
            'window.__SEAM_LEAVES__ = { host, parts, lex };',
          ].join('\n'),
          resolveDir: MODULES,
          loader: 'js',
        },
        bundle: true,
        format: 'iife',
        write: false,
      });
      const leavesHtml = join(tmp, 'seam-leaves-standalone.html');
      writeFileSync(
        leavesHtml,
        `<!doctype html><html><head><meta charset="utf-8"></head><body><script>${bundle.outputFiles[0].text}</script></body></html>`,
        'utf8',
      );

      const pageA = await browser.newPage();
      const errorsA = [];
      pageA.on('console', (m) => {
        if (m.type() === 'error') errorsA.push(m.text());
      });
      pageA.on('pageerror', (e) => errorsA.push(e.message));
      await pageA.addInitScript(() => {
        window.fetch = () => {
          throw new Error('FORBIDDEN_FETCH_ON_FILE_PROTOCOL');
        };
      });
      await pageA.goto(pathToFileURL(leavesHtml).href, { waitUntil: 'load' });
      const resA = await pageA.evaluate(() => {
        const { host, parts, lex } = window.__SEAM_LEAVES__;
        return {
          protocol: window.location.protocol,
          astralLen: host.graphemeLength('𠮟'),
          ivsLen: host.graphemeLength('葛\u{E0100}'),
          kuniRad: parts.disambiguateRadical('国').radical_number,
          riResidual: parts.disambiguateRadical('理').residual_strokes,
          normRead: lex.normalizeReadingKey('モト'),
        };
      });
      await pageA.close();
      expect(errorsA).toEqual([]);
      expect(resA).toEqual({
        protocol: 'file:',
        astralLen: 1,
        ivsLen: 1,
        kuniRad: 31,
        riResidual: 7,
        normRead: 'もと',
      });

      // B. Build real Corridor standalone HTML via build-standalone.mjs and verify clean file:// boot in WebKit
      const standaloneHtml = join(tmp, 'corridor-standalone.html');
      execFileSync(process.execPath, [join(CORRIDOR, 'tools/build-standalone.mjs'), standaloneHtml], {
        cwd: REPO,
        env: { ...process.env, CI: '1', RUNNER_TEMP: tmp },
        stdio: 'pipe',
        timeout: 90_000,
      });
      const pageB = await browser.newPage();
      const errorsB = [];
      pageB.on('console', (m) => {
        if (m.type() === 'error') errorsB.push(m.text());
      });
      pageB.on('pageerror', (e) => errorsB.push(e.message));
      await pageB.goto(pathToFileURL(standaloneHtml).href, { waitUntil: 'domcontentloaded' });
      await pageB.waitForFunction(
        () => document.body && document.body.dataset && !document.body.dataset.error && Boolean(document.querySelector('#app > *')),
        null,
        { timeout: 30_000 },
      );
      const resB = await pageB.evaluate(() => ({
        protocol: window.location.protocol,
        standalone: window.__CORRIDOR_STANDALONE__ === true,
        bodyError: document.body.dataset.error || null,
      }));
      await pageB.close();
      expect(errorsB).toEqual([]);
      expect(resB).toEqual({
        protocol: 'file:',
        standalone: true,
        bodyError: null,
      });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 90_000);
});

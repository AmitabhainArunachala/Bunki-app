/* global process, URL, Request, window, document */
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
 *      - Enforces AST Zero-Top-Level-TDZ on cyclic modules (direct reads, IIFEs, comma IIFEs,
 *        named local sync calls, `new C()` / `new class {}()` instance fields, computed keys,
 *        class `extends`, static fields, default exports exit 2; lexical shadowing, deferred
 *        function bodies, and uninvoked generators pass).
 *      - Uses real ESM URL resolution (query/hash stripping + fail-closed unresolved relative
 *        imports) and bounded polynomial failure on dense SCC regressions.
 *      - Fails closed on `--init` overwrite (`EEXIST`), malformed ratchets, and `--base-ratchet`
 *        widening; accepts strict subset (`post ⊂ pre`).
 *   2. Static AST proof that `modules/host.mjs`, `modules/kanji-parts.mjs`, and
 *      `modules/lexical-relations.mjs` have:
 *      - ZERO `import`, ZERO `export ... from`, ZERO dynamic `import()`
 *      - ZERO `.split('')` and ZERO `.charCodeAt(...)`
 *      - ZERO `.normalize(...)` (no blanket NFC/NFKC).
 *   3. `modules/host.mjs`: grapheme/IVS safety (`𠮟`, `葛\u{E0100}`, `ｶﾞ`, newline VS fence),
 *      pre-canonicalization + post-resolution asset URL validation preserving `?query#hash`,
 *      `fetchJson` `{ cache: false }` `Request` compatibility + memoization + rejection eviction,
 *      and `createSafeStorage` quota-exceeded overlay readback.
 *   4. `modules/kanji-parts.mjs`: Kimi's 4 separate identities, strict single-glyph validation,
 *      zero NFC/NFKC conflation, explicit directed variant relations, full positional/lookalike/
 *      non-uniform radical disambiguation matrix (including `思`/`掌`/`氷`/`祭`/`袋`/`表`/`心`/`毎`/`每`),
 *      anti-naive residual-stroke honesty, and exhaustive 10,384-entry `kanji-indexes.json` sweep
 *      proving 0 negative residuals, 0 empty locators, array-valued references (`眞`), and 100%
 *      `nelson-classic` cross-listings.
 *   5. `modules/lexical-relations.mjs`: pure in-memory join of `near.json + sky-sem.json`
 *      (deep-copy isolation + unconditional `nearData.meaningLinks` firewall), exact V14 8,276
 *      word edges (pinned SHA-256 `ce0262e1...`) + exact 1,896 kanji edges (including `開→形`
 *      `部 彡 vs 門` and `厚い` neighbor `hasOfficialIji`), reading-aware 文化庁「異字同訓」
 *      lookup (`乗る|のせる` / `載る|のせる` rejected), mandatory CC BY 4.0 attribution, and
 *      strict separation from `synonyms`.
 *   6. Real Playwright-WebKit ESM import, pre-boot `DOJO_DECKS` parity under `?sharedStudy=preview`,
 *      and real production `build-standalone.mjs` `file://` boot with all 3 leaves bundled and
 *      exercised with 0 console/page errors.
 */
import { Buffer } from 'node:buffer';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { webkit } from 'playwright-core';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';

import {
  createCorridorHost,
  createSafeStorage,
  escapeHtml,
  extractHanClusters,
  freezeDeep,
  graphemeLength,
  isHanCodePoint,
  isSharedStudyUrlActive,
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
import {
  analyzeCorridorGraph,
  verifyAgainstRatchet,
} from '../prototypes/corridor/modules/verify-seams.mjs';

const REPO = resolve(fileURLToPath(new URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const MODULES = join(CORRIDOR, 'modules');
const DATA = join(CORRIDOR, 'data');
const VERIFY_SEAMS = join(MODULES, 'verify-seams.mjs');
const RATCHET_PATH = join(MODULES, 'seams-cycle-ratchet.json');

const PINNED_V14_ORDERED_WORD_EDGES_SHA256 =
  'ce0262e1ce8a37458f41b1ad638133fe94ea6f6f02901a404690970a7b88ad7c';
const IJI_ATTRIBUTION =
  '出典：文化審議会国語分科会「異字同訓」の漢字の使い分け例（報告）（文化庁，平成26年2月21日）を加工して作成';
const IJI_SOURCE_URL =
  'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/ijidokun_140221.pdf';

const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const readJson = (absPath) => JSON.parse(readFileSync(absPath, 'utf8'));

function resolveTrustedBaseGitRef(repoDir = REPO, env = process.env) {
  // 1. Explicit CI PR base ref: MUST resolve cleanly via merge-base (never fall back to HEAD~1!).
  if (env.GITHUB_BASE_REF) {
    const base = env.GITHUB_BASE_REF;
    for (const ref of [`origin/${base}`, base]) {
      const res = spawnSync('git', ['merge-base', 'HEAD', ref], {
        cwd: repoDir,
        encoding: 'utf8',
      });
      if (res.status === 0 && res.stdout.trim()) return res.stdout.trim();
    }
    throw new Error(`Failed to resolve merge-base for GITHUB_BASE_REF=${base}`);
  }

  // 2. Local execution: identify trunk checkout ONLY by symbolic branch name (NEVER commit equality!).
  const branchRes = spawnSync('git', ['symbolic-ref', '--quiet', '--short', 'HEAD'], {
    cwd: repoDir,
    encoding: 'utf8',
  });
  const currentBranch = branchRes.status === 0 ? branchRes.stdout.trim() : '';
  const isTrunkBranch =
    currentBranch === 'integrate/bunki-v2-consolidation' || currentBranch === 'main';

  if (isTrunkBranch) {
    const headSha = spawnSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}'], {
      cwd: repoDir,
      encoding: 'utf8',
    }).stdout.trim();
    const isMerge =
      spawnSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD^2^{commit}'], {
        cwd: repoDir,
        encoding: 'utf8',
      }).status === 0;
    if (isMerge) {
      return spawnSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD^1^{commit}'], {
        cwd: repoDir,
        encoding: 'utf8',
      }).stdout.trim();
    }
    return headSha;
  }

  // 3. On any non-trunk branch (or detached PR checkout): REQUIRE merge-base against a real trunk ref.
  const trunkRefs = [
    'integrate/bunki-v2-consolidation',
    'origin/integrate/bunki-v2-consolidation',
    'main',
    'origin/main',
  ];
  for (const ref of trunkRefs) {
    const res = spawnSync('git', ['merge-base', 'HEAD', ref], {
      cwd: repoDir,
      encoding: 'utf8',
    });
    if (res.status === 0 && res.stdout.trim()) return res.stdout.trim();
  }
  throw new Error('Failed to resolve merge-base against integrate/bunki-v2-consolidation or main');
}

function runVerifySeams(args = [], extraEnv = null) {
  return spawnSync(process.execPath, [VERIFY_SEAMS, ...args], {
    cwd: REPO,
    encoding: 'utf8',
    timeout: 30_000,
    ...(extraEnv ? { env: { ...process.env, ...extraEnv } } : {}),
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

    const baseRef = resolveTrustedBaseGitRef();
    expect(baseRef).toBeTruthy();
    const res = runVerifySeams(['--json', '--base-git-ref', baseRef]);
    expect(res.status, res.stderr || res.stdout).toBe(0);
    const report = JSON.parse(res.stdout);
    expect(report.ok).toBe(true);
    expect(report.baseRatchetViolations).toEqual([]);
    expect(report.offendingCycleEdges).toEqual([]);
    expect(report.offendingCycles).toEqual([]);
    expect(report.leafViolations).toEqual([]);
    expect(report.tdzViolations).toEqual([]);
    expect(report.unresolvedImports).toEqual([]);
    expect(report.current.cycleEdgeCount).toBeLessThanOrEqual(ratchet.cycleEdges.length);

    // Negative controls (#5 & R5 #2): mutating uncapped elementaryCycleCount (199674 -> 49 OR null/null) on live ratchet MUST FAIL exit 2!
    const tmp = mkdtempSync(join(tmpdir(), 'bunki-live-ratchet-tamper-'));
    try {
      const tamperedCount = { ...ratchet, elementaryCycleCount: ratchet.cycles.length };
      const tamperedCountPath = join(tmp, 'tampered-count-ratchet.json');
      writeFileSync(tamperedCountPath, JSON.stringify(tamperedCount, null, 2), 'utf8');
      const tamperCountRes = runVerifySeams(['--ratchet', tamperedCountPath, '--json']);
      expect(tamperCountRes.status).toBe(2);
      expect(JSON.parse(tamperCountRes.stdout).schemaErrors.length).toBeGreaterThan(0);

      const tamperedNull = {
        ...ratchet,
        elementaryCycleCount: null,
        elementaryCyclesSha256: null,
      };
      const tamperedNullPath = join(tmp, 'tampered-null-ratchet.json');
      writeFileSync(tamperedNullPath, JSON.stringify(tamperedNull, null, 2), 'utf8');
      const tamperNullRes = runVerifySeams(['--ratchet', tamperedNullPath, '--json']);
      expect(tamperNullRes.status).toBe(2);
      expect(JSON.parse(tamperNullRes.stdout).schemaErrors.length).toBeGreaterThan(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 30_000);

  test('negative control: swapping one cycle edge for a different edge (same scalar count) exits 2', () => {
    withTempCorridor(
      {
        'corridor.js':
          "import { a } from './modules/a.mjs';\nexport function root() { return a(); }\n",
        'modules/a.mjs':
          "import { root } from '../corridor.js';\nexport function a() { return root(); }\n",
        'modules/b.mjs': 'export function b() { return 1; }\n',
        'modules/leaf.mjs': 'export const LEAF = 1;\n',
      },
      (dir) => {
        const ratchet = join(dir, 'ratchet.json');
        const init = runVerifySeams([
          '--corridor',
          dir,
          '--ratchet',
          ratchet,
          '--write-ratchet',
          '--init',
        ]);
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
      'export async function load(p) { return import(p); }\n',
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
            runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init'])
              .status,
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
  }, 30_000);

  test('negative & positive controls: AST TDZ catches direct, IIFE, comma-IIFE, local call, invoked generator, class instantiation, computed keys, extends, static, default & allows shadowing/uninvoked defs', () => {
    const tdzCases = [
      {
        name: 'direct initializer',
        code: "import { bVal } from './b.mjs';\nexport const aVal = bVal + 1;\n",
      },
      {
        name: 'IIFE read',
        code: "import { bVal } from './b.mjs';\nexport const aVal = (() => bVal)();\n",
      },
      {
        name: 'comma-expression IIFE',
        code: "import { bVal } from './b.mjs';\nexport const aVal = (0, () => bVal)();\n",
      },
      {
        name: 'named local arrow called at top level',
        code: "import { bVal } from './b.mjs';\nconst f = () => bVal;\nexport const aVal = f();\n",
      },
      {
        name: 'named local function called at top level',
        code: "import { bVal } from './b.mjs';\nfunction f() { return bVal; }\nexport const aVal = f();\n",
      },
      {
        name: 'anonymous new class instance field',
        code: "import { bVal } from './b.mjs';\nexport const inst = new class { x = bVal; }();\n",
      },
      {
        name: 'named class new C() instance field',
        code: "import { bVal } from './b.mjs';\nclass C { x = bVal; }\nexport const inst = new C();\n",
      },
      {
        name: 'computed property key',
        code: "import { bVal } from './b.mjs';\nexport const obj = { [bVal]: 1 };\n",
      },
      {
        name: 'class extends',
        code: "import { bVal } from './b.mjs';\nexport class Sub extends bVal {}\n",
      },
      {
        name: 'class static field',
        code: "import { bVal } from './b.mjs';\nexport class C { static x = bVal; }\n",
      },
      {
        name: 'class static block',
        code: "import { bVal } from './b.mjs';\nexport class C { static { void bVal; } }\n",
      },
      {
        name: 'top-level await reading cyclic binding',
        code: "import { bVal } from './b.mjs';\nexport const awaited = await bVal;\n",
      },
      {
        name: 'function.call() invoking local arrow',
        code: "import { bVal } from './b.mjs';\nconst f = () => bVal;\nexport const aVal = f.call(null);\n",
      },
      {
        name: 'function.apply() invoking local function',
        code: "import { bVal } from './b.mjs';\nfunction f() { return bVal; }\nexport const aVal = f.apply(null, []);\n",
      },
      {
        name: 'caller shadow cannot mask declaration-scope closure',
        code: "import { bVal } from './b.mjs';\nconst f = () => bVal;\n{ const bVal = 1; void bVal; f(); }\n",
      },
      {
        name: 'block-local arrow called inside block',
        code: "import { bVal } from './b.mjs';\n{ const f = () => bVal; f(); }\n",
      },
      {
        name: 'inherited superclass instance field on new Sub()',
        code: "import { bVal } from './b.mjs';\nclass Base { x = bVal; }\nclass Sub extends Base {}\nexport const inst = new Sub();\n",
      },
      {
        name: 'inherited superclass constructor on new Sub()',
        code: "import { bVal } from './b.mjs';\nclass Base { constructor() { void bVal; } }\nclass Sub extends Base {}\nexport const inst = new Sub();\n",
      },
      {
        name: 'super() inside constructor parameter default runs superclass fields & ctor',
        code: "import { bVal } from './b.mjs';\nclass Base { x = bVal; }\nclass Sub extends Base { constructor(a = super()) { void a; } }\nexport const inst = new Sub();\n",
      },
      {
        name: 'super() inside constructor IIFE arrow runs superclass fields & ctor',
        code: "import { bVal } from './b.mjs';\nclass Base { x = bVal; }\nclass Sub extends Base { constructor() { (() => super())(); } }\nexport const inst = new Sub();\n",
      },
      {
        name: 'super() inside constructor parameter binding pattern runs superclass fields & ctor',
        code: "import { bVal } from './b.mjs';\nclass Base { x = bVal; }\nclass Sub extends Base { constructor({ x = super() } = {}) { void x; } }\nexport const inst = new Sub();\n",
      },
      {
        name: 'super() inside constructor IIFE parameter default runs superclass fields & ctor',
        code: "import { bVal } from './b.mjs';\nclass Base { x = bVal; }\nclass Sub extends Base { constructor() { ((x = super()) => x)(); } }\nexport const inst = new Sub();\n",
      },
      {
        name: 'super() inside constructor local arrow helper runs superclass fields & ctor',
        code: "import { bVal } from './b.mjs';\nclass Base { x = bVal; }\nclass Sub extends Base { constructor() { const init = () => super(); init(); } }\nexport const inst = new Sub();\n",
      },
      {
        name: 'cyclic imported Set callee in new Set([]) triggers TDZ naturally',
        code: "import { Set } from './b.mjs';\nexport const s = new Set([]);\n",
        expectedIdentifier: 'Set',
      },
      {
        name: 'generator default parameter evaluated at call time',
        code: "import { bVal } from './b.mjs';\nfunction* g(x = bVal) { yield x; }\nexport const it = g();\n",
      },
      {
        name: 'generator default parameter with explicit undefined argument',
        code: "import { bVal } from './b.mjs';\nfunction* g(x = bVal) { yield x; }\nexport const it = g(undefined);\n",
      },
      {
        name: 'non-provably-defined identifier argument still walks default parameter',
        code: "import { bVal } from './b.mjs';\nfunction f(x = bVal) { return x; }\nlet maybeUndef;\nexport const out = f(maybeUndef);\n",
      },
      {
        name: 'invoked generator at module top level (const it = g()) walks body conservatively',
        code: "import { bVal } from './b.mjs';\nfunction* g() { yield bVal; }\nexport const it = g();\n",
      },
      {
        name: 'invoked generator via g().next()',
        code: "import { bVal } from './b.mjs';\nfunction* g() { yield bVal; }\nexport const first = g().next();\n",
      },
      {
        name: 'invoked generator passed into outer(g())',
        code: "import { bVal } from './b.mjs';\nfunction* g() { yield bVal; }\nfunction* outer(it) { yield* it; }\nexport const out = outer(g());\n",
      },
      {
        name: 'invoked generator in array destructuring [x] = g()',
        code: "import { bVal } from './b.mjs';\nfunction* g() { yield bVal; }\nlet x;\n[x] = g();\nvoid x;\n",
      },
      {
        name: 'invoked generator in spread argument outer(...[g()])',
        code: "import { bVal } from './b.mjs';\nfunction* g() { yield bVal; }\nfunction outer(...args) { return args; }\nexport const out = outer(...[g()]);\n",
      },
      {
        name: 'invoked generator in run.apply(null, [g()])',
        code: "import { bVal } from './b.mjs';\nfunction* g() { yield bVal; }\nfunction run(it) { return it; }\nexport const out = run.apply(null, [g()]);\n",
      },
      {
        name: 'invoked generator in new Sub(g())',
        code: "import { bVal } from './b.mjs';\nfunction* g() { yield bVal; }\nclass Sub { constructor(it) { void it; } }\nexport const inst = new Sub(g());\n",
      },
      {
        name: 'invoked generator in 9-hop copy loop',
        code: "import { bVal } from './b.mjs';\nfunction* g() { yield bVal; }\nlet a0 = g(), a1, a2, a3, a4, a5, a6, a7, a8, a9;\nfor (let i = 0; i < 10; i++) {\n  if (a9) a9.next();\n  a9 = a8; a8 = a7; a7 = a6; a6 = a5; a5 = a4; a4 = a3; a3 = a2; a2 = a1; a1 = a0;\n}\n",
      },
      {
        name: 'var function redeclaration in untaken branch unions targets (keeps cyclic arrow)',
        code: "import { bVal } from './b.mjs';\nvar fn = () => bVal;\nif (false) var fn = () => 1;\nfn();\n",
      },
      {
        name: 'var function redeclaration inside block in untaken branch unions targets',
        code: "import { bVal } from './b.mjs';\nvar fn = () => bVal;\nif (false) { var fn = () => 1; }\nfn();\n",
      },
      {
        name: 'logical assignment ??= tracks function target',
        code: "import { bVal } from './b.mjs';\nlet fn;\nfn ??= () => bVal;\nfn();\n",
      },
      {
        name: 'logical assignment ||= tracks function target',
        code: "import { bVal } from './b.mjs';\nlet fn;\nfn ||= () => bVal;\nfn();\n",
      },
      {
        name: 'for loop evaluates statement before incrementor',
        code: "import { bVal } from './b.mjs';\nlet fn;\nfor (let i = 0; i < 1; fn()) {\n  fn = () => bVal;\n}\n",
      },
      {
        name: 'callee snapshot before argument mutation catches pre-argument cyclic function',
        code: "import { bVal } from './b.mjs';\nlet fn = () => bVal;\nfn(fn = () => 1);\n",
      },
      {
        name: 'true finite-lattice fixpoint catches 9-hop function copy chain in loop',
        code: "import { bVal } from './b.mjs';\nconst safe = () => 1;\nlet f0 = () => bVal;\nlet f1 = safe, f2 = safe, f3 = safe, f4 = safe, f5 = safe, f6 = safe, f7 = safe, f8 = safe, f9 = safe;\nfor (let i = 0; i < 10; i++) {\n  f9();\n  f9 = f8; f8 = f7; f7 = f6; f6 = f5; f5 = f4; f4 = f3; f3 = f2; f2 = f1; f1 = f0;\n}\n",
      },
      {
        name: 'callee expression side effect runs before callee snapshot ((f = () => bVal, f)())',
        code: "import { bVal } from './b.mjs';\nlet f = () => 1;\n(f = () => bVal, f)();\n",
      },
      {
        name: 'persistent 0-CFA param bucket preserves closure union across repeated calls',
        code: "import { bVal } from './b.mjs';\nlet saved;\nfunction store(f) { saved = () => f(); }\nstore(() => 0);\nstore(() => bVal);\nsaved();\n",
      },
      {
        name: 'literal spread unwrapping propagates callback (run(...[() => bVal]))',
        code: "import { bVal } from './b.mjs';\nfunction run(f) { f(); }\nrun(...[() => bVal]);\n",
      },
      {
        name: 'apply static array literal propagates callback (run.apply(null, [() => bVal]))',
        code: "import { bVal } from './b.mjs';\nfunction run(f) { f(); }\nrun.apply(null, [() => bVal]);\n",
      },
      {
        name: 'implicit super(...args) forwards arguments into Base constructor',
        code: "import { bVal } from './b.mjs';\nclass Base { constructor(f) { f(); } }\nclass Sub extends Base {}\nexport const inst = new Sub(() => bVal);\n",
      },
      {
        name: 'explicit super() executes after prior constructor statements (f = () => bVal; super())',
        code: "import { bVal } from './b.mjs';\nlet f = () => 1;\nclass Base { x = f(); }\nclass Sub extends Base { constructor() { f = () => bVal; super(); } }\nexport const inst = new Sub();\n",
      },
      {
        name: 'explicit super(() => bVal) forwards arguments into Base constructor',
        code: "import { bVal } from './b.mjs';\nclass Base { constructor(f) { f(); } }\nclass Sub extends Base { constructor() { super(() => bVal); } }\nexport const inst = new Sub();\n",
      },
      {
        name: 'recursive call evaluates default parameter BEFORE body recursion guard',
        code: "import { bVal } from './b.mjs';\nfunction f(x = bVal) { if (x === 1) f(); }\nf(1);\n",
      },
      {
        name: 'array destructuring assignment evaluates RHS before LHS default ([x = f()] = (f = () => bVal, [undefined]))',
        code: "import { bVal } from './b.mjs';\nlet f = () => 1;\nlet x;\n[x = f()] = (f = () => bVal, [undefined]);\nvoid x;\n",
      },
      {
        name: 'array destructuring binding evaluates RHS before LHS default (const [x = f()] = (f = () => bVal, [undefined]))',
        code: "import { bVal } from './b.mjs';\nlet f = () => 1;\nconst [x = f()] = (f = () => bVal, [undefined]);\nvoid x;\n",
      },
      {
        name: 'inline object-literal method invocation (({ run() { return bVal; } }).run())',
        code: "import { bVal } from './b.mjs';\n({ run() { return bVal; } }).run();\n",
      },
      {
        name: 'named object-literal method invocation (o.run())',
        code: "import { bVal } from './b.mjs';\nconst o = { run() { return bVal; } };\no.run();\n",
      },
      {
        name: 'bracket object-literal property callable invocation (o["run"]())',
        code: "import { bVal } from './b.mjs';\nconst o = { run: () => bVal };\no['run']();\n",
      },
      {
        name: 'returned callable invoked immediately (make()())',
        code: "import { bVal } from './b.mjs';\nfunction make() { return () => bVal; }\nmake()();\n",
      },
      {
        name: 'concise arrow returning callable invoked immediately',
        code: "import { bVal } from './b.mjs';\nconst make = () => () => bVal;\nmake()();\n",
      },
      {
        name: 'passthrough wrapper returning parameter callable (wrap(() => bVal)())',
        code: "import { bVal } from './b.mjs';\nfunction wrap(f) { return f; }\nwrap(() => bVal)();\n",
      },
      {
        name: 'returned object literal method invoked immediately (makeObj().run())',
        code: "import { bVal } from './b.mjs';\nfunction makeObj() { return { run() { return bVal; } }; }\nmakeObj().run();\n",
      },
      {
        name: 'ECMA-262 base class initializes instance fields BEFORE constructor parameters',
        code: "import { bVal } from './b.mjs';\nlet f = () => 1;\nclass Base { x = (f = () => bVal); constructor(y = f()) { void y; } }\nclass Sub extends Base { constructor() { super(); } }\nexport const inst = new Sub();\n",
      },
      {
        name: 'object property visited key distinguishes different properties on same object (o.safe vs o.run)',
        code: "import { bVal } from './b.mjs';\nconst o = { safe() {}, run() { return bVal; } };\nfunction pick(x) { return x ? o.safe : o.run; }\npick(false)();\n",
      },
      {
        name: 'nested var inside block hoists across enclosing function scope before assignment',
        code: "import { bVal } from './b.mjs';\nlet f = () => 1;\nfunction run() { f = () => bVal; { var f; } f(); }\nrun();\n",
      },
      {
        name: 'nested binding pattern evaluates outer default initializer before inner pattern default',
        code: "import { bVal } from './b.mjs';\nlet f = () => 1;\nconst [[x = f()] = (f = () => bVal, [])] = [];\nvoid x;\n",
      },
      {
        name: 'separate init/pat parameter guards catch param.initializer during destructured default recursion',
        code: "import { bVal } from './b.mjs';\nfunction run([x = run()] = (bVal, [1])) { return x; }\nrun([]);\n",
      },
      {
        name: 'ECMA-262 non-simple parameter default closure sees outer binding instead of body hoisted var',
        code: "import { bVal } from './b.mjs';\nconst f = () => bVal;\nfunction run(cb = () => f()) { cb(); { var f; } }\nrun();\n",
      },
      {
        name: 'ECMA-262 §10.2.11 step 28: body var redeclaring parameter inherits param default value',
        code: "import { bVal } from './b.mjs';\nfunction run(f = () => bVal) { var f; f(); }\nrun();\n",
      },
      {
        name: 'default export expr',
        code: "import { bVal } from './b.mjs';\nexport default bVal;\n",
      },
    ];

    withTempCorridor(
      {
        'corridor.js': 'export const ok = true;\n',
        'modules/a.mjs':
          "import { bVal } from './b.mjs';\nexport function aFn() { return bVal; }\n",
        'modules/b.mjs':
          "import { aFn } from './a.mjs';\nexport const bVal = 42;\nexport class Set {}\nexport function useA() { return aFn(); }\n",
      },
      (dir) => {
        const ratchet = join(dir, 'ratchet.json');
        expect(
          runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init'])
            .status,
        ).toBe(0);
        const ratchetDoc = readJson(ratchet);

        // Exercise real CLI subprocess exit code + JSON output on representative failing case
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          `${tdzCases[0].code}\nexport function aFn() { return 1; }\n`,
        );
        const cliFail = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
        expect(cliFail.status, `CLI TDZ case '${tdzCases[0].name}' must exit 2`).toBe(2);
        expect(JSON.parse(cliFail.stdout).tdzViolations[0]).toMatchObject({
          file: 'modules/a.mjs',
          identifier: tdzCases[0].expectedIdentifier || 'bVal',
          source: 'modules/b.mjs',
        });

        // Run the full 67+ fixture matrix in-process via the exact same analyzer/verifier pipeline
        // to eliminate sequential child-process spawn flake under CI CPU load.
        for (const tc of tdzCases) {
          writeFileSync(
            join(dir, 'modules/a.mjs'),
            `${tc.code}\nexport function aFn() { return 1; }\n`,
          );
          const analysis = analyzeCorridorGraph(dir, {
            pinnedLeaves: ratchetDoc.zeroImportLeaves,
          });
          const report = verifyAgainstRatchet(analysis, ratchetDoc);
          expect(report.ok, `TDZ case '${tc.name}' must fail`).toBe(false);
          expect(report.tdzViolations.length, tc.name).toBeGreaterThan(0);
          expect(report.tdzViolations[0]).toMatchObject({
            file: 'modules/a.mjs',
            identifier: tc.expectedIdentifier || 'bVal',
            source: 'modules/b.mjs',
          });
        }

        // Positive controls under the sound conservative top-level call-graph contract:
        // uninvoked functions / async functions / generators / classes, provably-non-undefined
        // explicit literal arg skipping unused default, derived class explicit constructors
        // with ZERO super(...) call (including `super.prop` reads), lexical shadowing,
        // ECMA-262 §10.2.11 step 28 param-vs-body `var` isolation, and callee-before-args
        // snapshot (`safeFirst(safeFirst = () => bVal)`) MUST ALL PASS!
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          [
            "import { bVal } from './b.mjs';",
            'if (true) { const bVal = 99; void bVal; }',
            '{ const bVal = 99; const f = () => bVal; f(); }',
            'const shadowedIife = ((bVal) => bVal + 1)(10);',
            'void shadowedIife;',
            'function deferredFn() { return bVal; }',
            'async function deferredAsyncFn() { return bVal; }',
            'function* deferredGen() { yield bVal; }',
            'void deferredFn; void deferredAsyncFn; void deferredGen;',
            'function withDefault(x = bVal) { return x; }',
            'const explicitArg = withDefault(1);',
            'void explicitArg;',
            'function* genWithDefault(x = bVal) { yield x; }',
            'const genExplicitArg = genWithDefault(1);',
            'void genExplicitArg;',
            'let safeFirst = () => 1;',
            'safeFirst(safeFirst = () => bVal);',
            'const safeLoopFn = () => 1;',
            'for (let i = 0; i < 3; i++) { const copy = safeLoopFn; copy(); }',
            'var hoistedLater = () => 1;',
            'hoistedLater();',
            'var hoistedLater = () => bVal;',
            'function selfRecDestruct([x = selfRecDestruct([1])]) { return x; }',
            'selfRecDestruct([]);',
            'function makeWithUnusedMethod() { const o = { unused() { return () => bVal; } }; void o; return () => 0; }',
            'makeWithUnusedMethod()();',
            'function paramBodyVarIsolated(f = () => 1, cb = () => f()) { var f = () => bVal; void f; cb(); }',
            'paramBodyVarIsolated();',
            'let preFieldCb = () => 1;',
            'class BasePreCapturedArg { x = (preFieldCb = () => bVal); constructor(cb) { cb(); } }',
            'const preCapInst = new BasePreCapturedArg(preFieldCb);',
            'void preCapInst;',
            'class BaseWithField { x = bVal; constructor() { void bVal; } }',
            'class SubNoSuper extends BaseWithField { y = bVal; constructor() { return {}; } }',
            'class SubSuperPropOnly extends BaseWithField { y = bVal; constructor() { void super.prop; return {}; } }',
            'const noSuperInst = new SubNoSuper();',
            'const superPropInst = new SubSuperPropOnly();',
            'void noSuperInst; void superPropInst;',
            'class DeferredClass { x = bVal; }',
            'void DeferredClass;',
            'export const deferred = () => bVal;',
            'export function aFn() { return bVal; }',
          ].join('\n'),
        );
        const pos = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
        expect(pos.status, pos.stderr || pos.stdout).toBe(0);
        expect(JSON.parse(pos.stdout).tdzViolations).toEqual([]);
      },
    );
  }, 30_000);

  test('ESM URL resolution catches query-string cycles (?v=1) and fails closed on unresolved relative imports', () => {
    withTempCorridor(
      {
        'corridor.js':
          "import { a } from './modules/a.mjs';\nexport function root() { return a(); }\n",
        'modules/a.mjs': 'export function a() { return 1; }\n',
        'modules/b.mjs': 'export function b() { return 2; }\n',
      },
      (dir) => {
        const ratchet = join(dir, 'ratchet.json');
        expect(
          runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init'])
            .status,
        ).toBe(0);

        // Introduce a 2-module cycle via ESM query string & fragment
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          "import { b } from './b.mjs?v=1#frag';\nexport function a() { return b(); }\n",
        );
        writeFileSync(
          join(dir, 'modules/b.mjs'),
          "import { a } from './a.mjs?v=2';\nexport function b() { return a(); }\n",
        );
        const qCycle = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
        expect(qCycle.status).toBe(2);
        const qReport = JSON.parse(qCycle.stdout);
        expect(qReport.offendingCycleEdges).toEqual([
          'modules/a.mjs -> modules/b.mjs',
          'modules/b.mjs -> modules/a.mjs',
        ]);

        // Extensionless relative import MUST fail closed (real browser/Node ESM rejects `./b` when only `b.mjs` exists!)
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          "import { b } from './b';\nexport function a() { return b(); }\n",
        );
        writeFileSync(join(dir, 'modules/b.mjs'), 'export function b() { return 2; }\n');
        const extless = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
        expect(extless.status).toBe(2);
        expect(
          JSON.parse(extless.stdout).unresolvedImports.some((u) => u.specifier === './b'),
        ).toBe(true);

        // Unresolved internal relative import MUST fail closed (exit 2)
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          "import { ghost } from './does-not-exist.mjs';\nexport function a() { return ghost; }\n",
        );
        writeFileSync(join(dir, 'modules/b.mjs'), 'export function b() { return 2; }\n');
        const missing = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
        expect(missing.status).toBe(2);
        const mReport = JSON.parse(missing.stdout);
        expect(mReport.unresolvedImports.some((u) => u.specifier === './does-not-exist.mjs')).toBe(
          true,
        );
      },
    );
  }, 30_000);

  test('ratchet hardening: --init refuses overwrite (EEXIST), malformed ratchets fail closed, --base-ratchet guards monotonicity, strict subset passes', () => {
    withTempCorridor(
      {
        'corridor.js':
          "import { a } from './modules/a.mjs';\nimport { b } from './modules/b.mjs';\nexport function r() { return a() + b(); }\n",
        'modules/a.mjs':
          "import { r } from '../corridor.js';\nexport function a() { return r(); }\n",
        'modules/b.mjs':
          "import { r } from '../corridor.js';\nexport function b() { return r(); }\n",
        'modules/c.mjs': 'export function c() { return 1; }\n',
      },
      (dir) => {
        const ratchet = join(dir, 'ratchet.json');
        expect(
          runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init'])
            .status,
        ).toBe(0);
        const baseDoc = readJson(ratchet);
        expect(baseDoc.cycleEdges).toHaveLength(4);

        // --init MUST fail closed (EEXIST) when ratchet already exists
        const reinit = runVerifySeams([
          '--corridor',
          dir,
          '--ratchet',
          ratchet,
          '--write-ratchet',
          '--init',
        ]);
        expect(reinit.status).toBe(2);
        expect(reinit.stderr).toMatch(/EEXIST|already exists/iu);

        // Malformed ratchets MUST fail closed (including null/mismatched cycleNodes & witness-count lies!)
        const malformedVariants = [
          { ...baseDoc, cycleNodes: null },
          { ...baseDoc, cycleNodes: ['corridor.js'] },
          { ...baseDoc, elementaryCyclesMode: 'bogus-mode' },
          { ...baseDoc, elementaryCycleCount: 0 },
          {
            ...baseDoc,
            elementaryCyclesMode: 'edge-closure-with-witnesses',
            elementaryCycleCount: 1,
          },
          { ...baseDoc, elementaryCyclesSha256: 'not-a-sha' },
          { ...baseDoc, cycleEdges: [...baseDoc.cycleEdges].reverse() }, // unsorted
          { ...baseDoc, cycles: [baseDoc.cycles[0]] }, // leaves cycleEdges uncovered
          // Non-elementary double walk visiting vertices twice MUST be rejected!
          (() => {
            const badWalk =
              'corridor.js -> modules/a.mjs -> corridor.js -> modules/a.mjs -> corridor.js';
            const badCycles = [...baseDoc.cycles, badWalk].sort();
            return {
              ...baseDoc,
              elementaryCycleCount: badCycles.length,
              elementaryCyclesSha256: sha256(badCycles.map((c) => `${c}\n`).join('')),
              cycles: badCycles,
            };
          })(),
        ];
        for (const badDoc of malformedVariants) {
          const badPath = join(dir, 'bad-ratchet.json');
          writeFileSync(badPath, JSON.stringify(badDoc), 'utf8');
          const badRes = runVerifySeams(['--corridor', dir, '--ratchet', badPath, '--json']);
          expect(badRes.status).toBe(2);
        }

        // Strict --base-ratchet validation in BOTH verify AND --shrink modes (missing file & non-object JSON `false`)
        const missingBase = join(dir, 'no-such-base.json');
        expect(
          runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--base-ratchet', missingBase])
            .status,
        ).toBe(2);
        expect(
          runVerifySeams([
            '--corridor',
            dir,
            '--ratchet',
            ratchet,
            '--write-ratchet',
            '--shrink',
            '--base-ratchet',
            missingBase,
          ]).status,
        ).toBe(2);
        const falseBase = join(dir, 'false-base.json');
        writeFileSync(falseBase, 'false\n', 'utf8');
        expect(
          runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--base-ratchet', falseBase])
            .status,
        ).toBe(2);

        // Widening (adding a -> b) MUST be refused by --shrink
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          "import { r } from '../corridor.js';\nimport { b } from './b.mjs';\nexport function a() { return r() + b(); }\n",
        );
        const widen = runVerifySeams([
          '--corridor',
          dir,
          '--ratchet',
          ratchet,
          '--write-ratchet',
          '--shrink',
        ]);
        expect(widen.status).toBe(2);
        expect(readJson(ratchet).cycleEdges).toHaveLength(4);

        // Strict shrinking (removing b -> corridor cycle): verify pass BEFORE shrinking (post ⊂ pre)
        writeFileSync(
          join(dir, 'modules/a.mjs'),
          "import { r } from '../corridor.js';\nexport function a() { return r(); }\n",
        );
        writeFileSync(join(dir, 'modules/b.mjs'), 'export function b() { return 2; }\n');
        const subsetPass = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
        expect(subsetPass.status, subsetPass.stderr).toBe(0);
        const subsetReport = JSON.parse(subsetPass.stdout);
        expect(subsetReport.retiredCycleEdges).toEqual([
          'corridor.js -> modules/b.mjs',
          'modules/b.mjs -> corridor.js',
        ]);

        // --shrink updates ratchet cleanly and --base-ratchet verifies monotonic shrinkage
        const baseCopy = join(dir, 'base-ratchet.json');
        writeFileSync(baseCopy, readFileSync(ratchet));
        const shrink = runVerifySeams([
          '--corridor',
          dir,
          '--ratchet',
          ratchet,
          '--write-ratchet',
          '--shrink',
        ]);
        expect(shrink.status, shrink.stderr).toBe(0);
        const updated = readJson(ratchet);
        expect(updated.cycleEdges).toEqual([
          'corridor.js -> modules/a.mjs',
          'modules/a.mjs -> corridor.js',
        ]);

        // Shrunk ratchet passes against baseCopy; widened ratchet fails against updated
        expect(
          runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--base-ratchet', baseCopy])
            .status,
        ).toBe(0);
        const reverseBase = runVerifySeams([
          '--corridor',
          dir,
          '--ratchet',
          baseCopy,
          '--base-ratchet',
          ratchet,
          '--json',
        ]);
        expect(reverseBase.status).toBe(2);
        expect(JSON.parse(reverseBase.stdout).baseRatchetViolations.length).toBeGreaterThan(0);

        // --base-git-ref monotonic PR guard (handles initial migration absent ref AND rejects simultaneous graph+ratchet widening!)
        execFileSync('git', ['init', '-q'], { cwd: dir });
        execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: dir });
        execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir });
        execFileSync('git', ['add', 'corridor.js', 'modules'], { cwd: dir });
        execFileSync('git', ['commit', '-q', '-m', 'before ratchet'], { cwd: dir });
        const beforeRatchetRef = execFileSync('git', ['rev-parse', 'HEAD'], {
          cwd: dir,
          encoding: 'utf8',
        }).trim();
        // Initial migration case: ratchet did not yet exist at beforeRatchetRef → PASS!
        expect(
          runVerifySeams([
            '--corridor',
            dir,
            '--ratchet',
            ratchet,
            '--base-git-ref',
            beforeRatchetRef,
          ]).status,
        ).toBe(0);
        // Commit shrunk ratchet, then widen BOTH graph and ratchet vs HEAD → FAIL exit 2!
        execFileSync('git', ['add', 'ratchet.json'], { cwd: dir });
        execFileSync('git', ['commit', '-q', '-m', 'add shrunk ratchet'], { cwd: dir });
        writeFileSync(
          join(dir, 'modules/b.mjs'),
          "import { r } from '../corridor.js';\nexport function b() { return r(); }\n",
        );
        writeFileSync(ratchet, readFileSync(baseCopy));
        const widenedPr = runVerifySeams([
          '--corridor',
          dir,
          '--ratchet',
          ratchet,
          '--base-git-ref',
          'HEAD',
          '--json',
        ]);
        expect(widenedPr.status).toBe(2);
        expect(JSON.parse(widenedPr.stdout).baseRatchetViolations.length).toBeGreaterThan(0);

        // Git I/O failure on `git ls-tree` MUST fail closed (exit 2), NEVER masquerade as initial-migration absent!
        const fakeBin = join(dir, 'fake-bin');
        mkdirSync(fakeBin, { recursive: true });
        const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
        writeFileSync(
          join(fakeBin, 'git'),
          `#!/bin/sh\nif [ "$1" = "ls-tree" ]; then echo "fatal: simulated git I/O error" >&2; exit 128; fi\nexec "${realGit}" "$@"\n`,
          { mode: 0o755 },
        );
        const ioErrRes = runVerifySeams(
          ['--corridor', dir, '--ratchet', ratchet, '--base-git-ref', 'HEAD', '--json'],
          { PATH: `${fakeBin}:${process.env.PATH}` },
        );
        expect(ioErrRes.status).toBe(2);
        expect(JSON.parse(ioErrRes.stdout).baseRatchetViolations[0]).toMatch(/ls-tree failed/iu);
      },
    );
  }, 30_000);

  test('resolveTrustedBaseGitRef identifies trunk ONLY by symbolic branch name (never commit equality)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bunki-base-ref-test-'));
    try {
      const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
      git('init', '-q');
      git('config', 'user.email', 'test@example.com');
      git('config', 'user.name', 'Test');
      git('checkout', '-q', '-B', 'main');
      writeFileSync(join(dir, 'a.txt'), 'base\n', 'utf8');
      git('add', 'a.txt');
      git('commit', '-q', '-m', 'base');

      // Create side branch + merge commit M on main (parents P1, P2)
      git('checkout', '-q', '-b', 'side');
      writeFileSync(join(dir, 'side.txt'), 'side\n', 'utf8');
      git('add', 'side.txt');
      git('commit', '-q', '-m', 'side');

      git('checkout', '-q', 'main');
      writeFileSync(join(dir, 'p1.txt'), 'p1\n', 'utf8');
      git('add', 'p1.txt');
      git('commit', '-q', '-m', 'p1');
      const p1Sha = git('rev-parse', 'HEAD');

      git('merge', '-q', '--no-ff', 'side', '-m', 'merge side into main');
      const mergeSha = git('rev-parse', 'HEAD');

      // On symbolic branch `main` at a merge commit -> returns HEAD^1 (p1Sha)
      expect(resolveTrustedBaseGitRef(dir, {})).toBe(p1Sha);

      // New PR branch sitting at the EXACT same commit SHA as `main` MUST NOT be misclassified as trunk!
      git('checkout', '-q', '-b', 'pr/at-main-tip');
      expect(git('rev-parse', 'HEAD')).toBe(mergeSha);
      expect(resolveTrustedBaseGitRef(dir, {})).toBe(mergeSha);

      // Detached HEAD at the exact same commit SHA as `main` MUST also resolve via merge-base (mergeSha)
      git('checkout', '-q', '--detach', mergeSha);
      expect(resolveTrustedBaseGitRef(dir, {})).toBe(mergeSha);

      // Detached HEAD with NO trunk ref MUST throw (never silently fall back to HEAD~1!)
      git('branch', '-D', 'main');
      expect(() => resolveTrustedBaseGitRef(dir, {})).toThrow(/Failed to resolve merge-base/u);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('bounded polynomial failure on dense 15-node clique SCC regression (no exponential hang)', () => {
    const files = {
      'corridor.js': "import { n0 } from './modules/n0.mjs';\nexport const root = () => n0();\n",
    };
    for (let i = 0; i < 15; i += 1) {
      files[`modules/n${i}.mjs`] = `export function n${i}() { return ${i}; }\n`;
    }
    withTempCorridor(files, (dir) => {
      const ratchet = join(dir, 'ratchet.json');
      expect(
        runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init'])
          .status,
      ).toBe(0);

      // Turn all 15 modules into a complete directed clique K_15 (210 edges, >255 billion cycles!)
      for (let i = 0; i < 15; i += 1) {
        const imports = [];
        const calls = [];
        for (let j = 0; j < 15; j += 1) {
          if (i === j) continue;
          imports.push(`import { n${j} } from './n${j}.mjs';`);
          calls.push(`n${j}()`);
        }
        writeFileSync(
          join(dir, `modules/n${i}.mjs`),
          `${imports.join('\n')}\nexport function n${i}() { return ${calls.join(' + ')}; }\n`,
        );
      }

      const start = Date.now();
      const res = runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--json']);
      const elapsedMs = Date.now() - start;
      expect(res.status).toBe(2);
      expect(elapsedMs).toBeLessThan(10_000);
      const report = JSON.parse(res.stdout);
      expect(report.offendingCycleEdges).toHaveLength(210);
      expect(report.offendingCycles.length).toBeGreaterThan(0);

      // --shrink on K_15 widening ALSO fails fast in polynomial time without hanging!
      const shrinkStart = Date.now();
      const shrinkFail = runVerifySeams([
        '--corridor',
        dir,
        '--ratchet',
        ratchet,
        '--write-ratchet',
        '--shrink',
      ]);
      expect(shrinkFail.status).toBe(2);
      expect(Date.now() - shrinkStart).toBeLessThan(10_000);

      // --init on K_15 records honest capped metadata (null count & null sha256, NEVER witness count!) and verifies cleanly
      const k15Ratchet = join(dir, 'k15-ratchet.json');
      const k15Init = runVerifySeams([
        '--corridor',
        dir,
        '--ratchet',
        k15Ratchet,
        '--write-ratchet',
        '--init',
      ]);
      expect(k15Init.status, k15Init.stderr).toBe(0);
      const k15Doc = readJson(k15Ratchet);
      expect(k15Doc.elementaryCyclesMode).toBe('edge-closure-with-witnesses');
      expect(k15Doc.elementaryCycleCount).toBeNull();
      expect(k15Doc.elementaryCyclesSha256).toBeNull();
      expect(k15Doc.cycles.length).toBeGreaterThan(0);
      expect(runVerifySeams(['--corridor', dir, '--ratchet', k15Ratchet]).status).toBe(0);
    });
  }, 30_000);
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
      const sf = ts.createSourceFile(
        absPath,
        source,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.JS,
      );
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
  test('astral Han (𠮟 U+20B9F), IVS (葛\\u{E0100}), half-width voiced kana (ｶﾞ), and newline VS fence stay intact without NFC/NFKC', () => {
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

    // Half-width voiced kana (ｶ + ﾞ) stays together in fallback splitter
    expect(splitGraphemesFallback('ｶﾞｷﾞﾊﾟ')).toEqual(['ｶﾞ', 'ｷﾞ', 'ﾊﾟ']);

    // Variation selector NEVER attaches across a newline boundary
    expect(splitGraphemes('葛\n\u{E0100}')).toEqual(['葛', '\n', '\u{E0100}']);
    expect(splitGraphemesFallback('葛\n\u{E0100}')).toEqual(['葛', '\n', '\u{E0100}']);
    expect(splitGraphemesFallback('a\r\n\uFE0F')).toEqual(['a', '\r\n', '\uFE0F']);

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

    // Lone surrogates and empty strings rejected
    expect(() => parseGlyphCluster('\uD800')).toThrow();
    expect(() => parseGlyphCluster('\uDC00')).toThrow();
    expect(() => parseGlyphCluster('')).toThrow();

    // Pure shared-study URL predicate
    expect(isSharedStudyUrlActive('?sharedStudy=preview', false)).toBe(true);
    expect(isSharedStudyUrlActive('?deck=n2', false)).toBe(false);
    expect(isSharedStudyUrlActive('', true)).toBe(true);
  });

  test('createCorridorHost enforces pre/post URL validation, preserves ?query#hash, decouples {cache:false} from RequestInit, and falls back cleanly on storage quota errors', async () => {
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
    // Preserves BOTH ?query and #fragment!
    expect(normalizeAssetPath('dict.json?page=1#section')).toBe('dict.json?page=1#section');
    expect(host.resolveAssetUrl('dict.json?page=1#section')).toBe(
      'https://bunki.example/corridor/dict.json?page=1#section',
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

    // Unsafe traversal (including pre-canonicalization `a/../b.json` & `./javascript:alert(1)`) rejected
    for (const bad of [
      '../secret.json',
      'a/../b.json',
      'data/../../etc/passwd',
      '%2e%2e/secret.json',
      'data/%2e%2e/secret.json',
      'javascript:alert(1)',
      './javascript:alert(1)',
      'DATA:text/html,<script>alert(1)</script>',
      '//evil.example/a.json',
      '/etc/passwd',
      'data\\evil.json',
      'data/foo\x00.json',
    ]) {
      expect(() => normalizeAssetPath(bad), bad).toThrow();
      await expect(host.fetchJson(bad), bad).rejects.toThrow();
    }

    // Post-resolution validation rejects dangerous or cross-origin custom resolver outputs
    const evilSchemeHost = createCorridorHost({
      baseUrl: 'https://bunki.example/corridor/',
      resolveAssetUrl: () => 'javascript:alert(1)',
    });
    expect(() => evilSchemeHost.resolveAssetUrl('data/ok.json')).toThrow();
    const evilOriginHost = createCorridorHost({
      baseUrl: 'https://bunki.example/corridor/',
      resolveAssetUrl: () => 'https://evil.example/x.json',
    });
    expect(() => evilOriginHost.resolveAssetUrl('data/ok.json')).toThrow();

    // Relative custom-resolver output resolves cleanly against configured absolute baseUrl
    const customRelHost = createCorridorHost({
      baseUrl: 'https://bunki.example/app/',
      resolveAssetUrl: (p) => `data/${p}`,
    });
    expect(customRelHost.resolveAssetUrl('ok.json')).toBe('https://bunki.example/app/data/ok.json');

    // Real Request(url, init) validation with { cache: false } and { cache: 'no-store' }
    const observedRequests = [];
    const fetchHost = createCorridorHost({
      baseUrl: 'https://bunki.example/corridor/',
      fetch: async (url, init) => {
        const req = new Request(url, init);
        observedRequests.push({ url: req.url, cache: req.cache, init });
        return { ok: true, status: 200, json: async () => ({ count: observedRequests.length }) };
      },
    });
    const uncached1 = await fetchHost.fetchJson('data/x.json', { cache: false });
    const uncached2 = await fetchHost.fetchJson('data/x.json', { cache: false });
    expect(uncached1.count).toBe(1);
    expect(uncached2.count).toBe(2);
    expect(observedRequests[0].init).toBeUndefined();

    await fetchHost.fetchJson('data/y.json', { cache: 'no-store', memoize: false });
    expect(observedRequests[2].init).toEqual({ cache: 'no-store' });

    // Storage QuotaExceededError overlay readback + deletion tombstone when removeItem also throws
    const backingMap = new Map([['k', 'stale-disk-value']]);
    let throwQuota = true;
    let throwRemove = true;
    const quotaStorage = createSafeStorage({
      getItem: (k) => (backingMap.has(k) ? backingMap.get(k) : null),
      setItem: (k, v) => {
        if (throwQuota) throw new Error('QuotaExceededError');
        backingMap.set(k, v);
      },
      removeItem: (k) => {
        if (throwRemove) throw new Error('SecurityError');
        backingMap.delete(k);
      },
    });
    expect(quotaStorage.getItem('k')).toBe('stale-disk-value');
    quotaStorage.setItem('k', 'fresh-overlay-value');
    expect(quotaStorage.getItem('k')).toBe('fresh-overlay-value'); // NOT stale-disk-value!
    // Backing removeItem throws → tombstone MUST suppress stale disk value!
    quotaStorage.removeItem('k');
    expect(quotaStorage.getItem('k')).toBeNull();
    expect(backingMap.get('k')).toBe('stale-disk-value');
    // Subsequent setItem supersedes tombstone even when backing still rejects!
    quotaStorage.setItem('k', 'reborn-overlay');
    expect(quotaStorage.getItem('k')).toBe('reborn-overlay');
    // Normal remove + persist once backing recovers
    throwRemove = false;
    quotaStorage.removeItem('k');
    expect(quotaStorage.getItem('k')).toBeNull();
    expect(backingMap.has('k')).toBe(false);
    throwQuota = false;
    quotaStorage.setItem('k', 'persisted-value');
    expect(quotaStorage.getItem('k')).toBe('persisted-value');
    expect(backingMap.get('k')).toBe('persisted-value');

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

  test('strict single-glyph validation rejects empty, lone surrogate, lone VS, repeated VS, and multi-character strings', () => {
    const invalidInputs = [
      '',
      '\uD800',
      '\uDC00',
      '\u180B',
      '\u180D',
      '\u180F',
      '\u{E0100}',
      '\uFE00',
      '葛\u{E0100}\u{E0101}',
      '東亰\u{E0100}',
      '者後',
    ];
    for (const bad of invalidInputs) {
      expect(() => buildGlyphIdentity(bad), JSON.stringify(bad)).toThrow(TypeError);
      expect(() => index.resolveIdentity(bad), JSON.stringify(bad)).toThrow(TypeError);
    }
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
      expect(
        relA.some((e) => e.to === b),
        `directed edge ${a} -> ${b}`,
      ).toBe(true);
      expect(
        relB.some((e) => e.to === a),
        `directed edge ${b} -> ${a}`,
      ).toBe(true);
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

  test('positional & lookalike radical disambiguation matrix, bottom/standalone radicals & anti-naive residual-stroke honesty', () => {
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
    expect(index.disambiguateRadical('肝')).toMatchObject({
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
    expect(
      fuku.cross_listed_radicals.some(
        (c) => c.edition === 'nelson-classic' && c.radicalNumber === 130,
      ),
    ).toBe(true);

    expect(index.disambiguateRadical('明')).toMatchObject({
      radical_number: 72,
      radical_glyph: '日',
      radical_visual_strokes: 4,
      total_strokes: 8,
      residual_strokes: 4,
    });
    expect(index.disambiguateRadical('船')).toMatchObject({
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
    expect(index.disambiguateRadical('王')).toMatchObject({
      radical_number: 96,
      radical_visual_strokes: 4,
      total_strokes: 4,
      residual_strokes: 0,
    });
    expect(index.disambiguateRadical('玉')).toMatchObject({
      radical_number: 96,
      radical_visual_strokes: 5,
      total_strokes: 5,
      residual_strokes: 0,
    });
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

    // 5. Shortened left radicals vs FULL bottom/integrated/standalone radicals (NEVER guess varForm!)
    expect(index.disambiguateRadical('快')).toMatchObject({
      radical_number: 61,
      radical_form_used: '忄',
      radical_visual_strokes: 3,
      residual_strokes: 4,
    });
    expect(index.disambiguateRadical('思')).toMatchObject({
      radical_number: 61,
      radical_form_used: '心',
      position: 'bottom',
      radical_visual_strokes: 4,
      total_strokes: 9,
      residual_strokes: 5,
    });
    expect(index.disambiguateRadical('心')).toMatchObject({
      radical_number: 61,
      radical_form_used: '心',
      position: 'standalone',
      radical_visual_strokes: 4,
      total_strokes: 4,
      residual_strokes: 0,
    });

    expect(index.disambiguateRadical('持')).toMatchObject({
      radical_number: 64,
      radical_form_used: '扌',
      radical_visual_strokes: 3,
      residual_strokes: 6,
    });
    expect(index.disambiguateRadical('掌')).toMatchObject({
      radical_number: 64,
      radical_form_used: '手',
      position: 'bottom',
      radical_visual_strokes: 4,
      total_strokes: 12,
      residual_strokes: 8,
    });

    expect(index.disambiguateRadical('海')).toMatchObject({
      radical_number: 85,
      radical_form_used: '氵',
      radical_visual_strokes: 3,
      residual_strokes: 6,
    });
    expect(index.disambiguateRadical('氷')).toMatchObject({
      radical_number: 85,
      radical_form_used: '水',
      radical_visual_strokes: 4,
      total_strokes: 5,
      residual_strokes: 1,
    });

    expect(index.disambiguateRadical('猫')).toMatchObject({
      radical_number: 94,
      radical_form_used: '犭',
      radical_visual_strokes: 3,
      residual_strokes: 8,
    });

    const rei = index.disambiguateRadical('礼');
    expect(rei).toMatchObject({
      radical_number: 113,
      radical_form_used: '礻',
      radical_visual_strokes: 4,
      residual_strokes: 1,
    });
    expect(rei.lookalike_warnings.join(' ')).toContain('衤');
    expect(index.disambiguateRadical('祭')).toMatchObject({
      radical_number: 113,
      radical_form_used: '示',
      position: 'bottom',
      radical_visual_strokes: 5,
      total_strokes: 11,
      residual_strokes: 6,
    });

    const hi = index.disambiguateRadical('被');
    expect(hi).toMatchObject({
      radical_number: 145,
      radical_form_used: '衤',
      radical_visual_strokes: 5,
      residual_strokes: 5,
    });
    expect(hi.lookalike_warnings.join(' ')).toContain('礻');
    expect(index.disambiguateRadical('袋')).toMatchObject({
      radical_number: 145,
      radical_form_used: '衣',
      position: 'bottom',
      radical_visual_strokes: 6,
      total_strokes: 11,
      residual_strokes: 5,
    });
    const hyo = index.disambiguateRadical('表');
    expect(hyo).toMatchObject({
      radical_number: 145,
      radical_form_used: '衣',
      radical_visual_strokes: 6,
      total_strokes: 8,
      residual_strokes: 2,
    });
    expect(hyo.position).not.toBe('left');
    expect(hyo.radical_form_used).not.toBe('衤');

    // 5b. Equal-stroke positional forms & accurate placement (NEVER blindly stamp 'left' on bottom 月!)
    expect(index.disambiguateRadical('休')).toMatchObject({
      radical_number: 9,
      radical_form_used: '亻',
      position: 'left',
      radical_visual_strokes: 2,
      total_strokes: 6,
      residual_strokes: 4,
    });
    expect(index.disambiguateRadical('制')).toMatchObject({
      radical_number: 18,
      radical_form_used: '刂',
      position: 'right',
      radical_visual_strokes: 2,
      total_strokes: 8,
      residual_strokes: 6,
    });
    expect(index.disambiguateRadical('然')).toMatchObject({
      radical_number: 86,
      radical_form_used: '灬',
      position: 'bottom',
      radical_visual_strokes: 4,
      total_strokes: 12,
      residual_strokes: 8,
    });
    expect(index.disambiguateRadical('胃')).toMatchObject({
      radical_number: 130,
      radical_form_used: '月',
      position: 'bottom',
      radical_visual_strokes: 4,
      total_strokes: 9,
      residual_strokes: 5,
    });
    expect(index.disambiguateRadical('背')).toMatchObject({
      radical_number: 130,
      radical_form_used: '月',
      position: 'bottom',
      radical_visual_strokes: 4,
      total_strokes: 9,
      residual_strokes: 5,
    });
    // 5c. Attested positional forms preserved even when whole-character SKIP doesn't isolate them!
    expect(index.disambiguateRadical('点')).toMatchObject({
      radical_number: 86,
      radical_form_used: '灬',
      position: 'bottom',
      radical_visual_strokes: 4,
      total_strokes: 9,
      residual_strokes: 5,
    });
    expect(index.disambiguateRadical('無')).toMatchObject({
      radical_number: 86,
      radical_form_used: '灬',
      position: 'bottom',
      radical_visual_strokes: 4,
      total_strokes: 12,
      residual_strokes: 8,
    });
    expect(index.disambiguateRadical('煎')).toMatchObject({
      radical_number: 86,
      radical_form_used: '灬',
      position: 'bottom',
      radical_visual_strokes: 4,
      total_strokes: 13,
      residual_strokes: 9,
    });
    expect(index.disambiguateRadical('前')).toMatchObject({
      radical_number: 18,
      radical_form_used: '刂',
      radical_visual_strokes: 2,
      total_strokes: 9,
      residual_strokes: 7,
    });
    // Control: 燃 = 火 + 然 keeps left 火 (NOT nested 灬 inside phonetic 然!)
    expect(index.disambiguateRadical('燃')).toMatchObject({
      radical_number: 86,
      radical_form_used: '火',
      position: 'left',
      radical_visual_strokes: 4,
      total_strokes: 16,
      residual_strokes: 12,
    });

    expect(index.disambiguateRadical('写')).toMatchObject({
      radical_number: 14,
      radical_glyph: '冖',
      radical_visual_strokes: 2,
      residual_strokes: 3,
    });
    expect(index.disambiguateRadical('安')).toMatchObject({
      radical_number: 40,
      radical_glyph: '宀',
      radical_visual_strokes: 3,
      residual_strokes: 3,
    });
    expect(index.disambiguateRadical('空')).toMatchObject({
      radical_number: 116,
      radical_glyph: '穴',
      radical_visual_strokes: 5,
      residual_strokes: 3,
    });

    // 6. ⻌/辶/辵 (3 vs 4 vs 7) and 艹/艸 (3 vs 4 vs 6)
    expect(index.disambiguateRadical('道')).toMatchObject({
      radical_number: 162,
      radical_form_used: '⻌',
      radical_visual_strokes: 3,
      total_strokes: 12,
      residual_strokes: 9,
    });
    expect(index.disambiguateRadical('近')).toMatchObject({
      radical_number: 162,
      radical_form_used: '⻌',
      radical_visual_strokes: 3,
      total_strokes: 7,
      residual_strokes: 4,
      naive_kangxi_diff: 0,
    });
    expect(
      computeResidualStrokes({ totalStrokes: 13, radicalNumber: 162, radicalForm: '辶' }),
    ).toMatchObject({
      visualRadicalStrokes: 4,
      kangxiRadicalStrokes: 7,
      residualStrokes: 9,
      naiveKangxiDiff: 6,
    });
    expect(
      computeResidualStrokes({ totalStrokes: 12, radicalNumber: 162, radicalForm: '⻌' })
        .visualRadicalStrokes,
    ).toBe(3);
    expect(
      computeResidualStrokes({ totalStrokes: 7, radicalNumber: 140, radicalForm: '艹' }),
    ).toMatchObject({
      visualRadicalStrokes: 3,
      kangxiRadicalStrokes: 6,
      residualStrokes: 4,
    });
    expect(
      computeResidualStrokes({
        totalStrokes: 8,
        radicalNumber: 140,
        radicalForm: '艹',
        variantStrokeCount: 4,
      }),
    ).toMatchObject({
      visualRadicalStrokes: 4,
      kangxiRadicalStrokes: 6,
      residualStrokes: 4,
    });
    expect(index.disambiguateRadical('花')).toMatchObject({
      radical_number: 140,
      radical_form_used: '艹',
      radical_visual_strokes: 3,
      residual_strokes: 4,
    });

    // 7. Non-uniform 新字体/旧字体 fixtures: 為/爲, 並/竝, 毎/每, 者/者, 歩/步, 直, 歳/歲
    expect(index.disambiguateRadical('為').total_strokes).toBe(9);
    expect(index.disambiguateRadical('爲').total_strokes).toBe(12);
    expect(index.disambiguateRadical('並').total_strokes).toBe(8);
    expect(index.disambiguateRadical('竝').total_strokes).toBe(10);
    // Exact 毎 (毋 4 visual, total 6, residual 2) vs 每 (母 5 visual, total 7, residual 2)
    expect(index.disambiguateRadical('毎')).toMatchObject({
      radical_number: 80,
      radical_form_used: '毋',
      radical_visual_strokes: 4,
      total_strokes: 6,
      residual_strokes: 2,
    });
    expect(index.disambiguateRadical('每')).toMatchObject({
      radical_number: 80,
      radical_form_used: '母',
      radical_visual_strokes: 5,
      total_strokes: 7,
      residual_strokes: 2,
    });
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

    // 8. Negative residual refusal: visualRadicalStrokes > totalStrokes MUST yield null, never negative
    const impossible = computeResidualStrokes({
      totalStrokes: 4,
      radicalNumber: 122,
      radicalForm: '网',
    });
    expect(impossible.residualStrokes).toBeNull();
    expect(impossible.warning).toMatch(/exceeds total/iu);

    // 9. Ambiguous shortened-radical kanji without character-specific evidence returns null residual (never guesses!)
    const synthIndex = createKanjiPartsIndex({
      radicals214,
      kanjiIndexes: {
        entries: {
          㤀: {
            strokes: 7,
            radicals: { classical: 61 },
            queryCodes: {},
            dictionaryReferences: {},
          },
        },
      },
    });
    const ambig = synthIndex.disambiguateRadical('㤀');
    expect(ambig.radical_form_used).toBeNull();
    expect(ambig.residual_strokes).toBeNull();
    expect(ambig.residual_warning).toMatch(/rather than guessing|positional evidence/iu);
  });

  test('exhaustive 10,384-entry kanji-indexes.json sweep: 0 negative residuals, 0 empty locators, array refs (眞), and 100% Nelson cross-listings', () => {
    const allEntries = Object.entries(kanjiIndexes.entries);
    expect(allEntries.length).toBe(10384);

    let totalEmittedRecords = 0;
    let negativeResiduals = 0;
    let strokeEquationMismatches = 0;
    let emptyLocators = 0;
    let expectedNelsonCross = 0;
    let emittedNelsonCross = 0;

    for (const [ch, rawIdx] of allEntries) {
      const records = index.getDictionaryIndexEntries(ch);
      totalEmittedRecords += records.length;
      for (const rec of records) {
        if (rec.residual_strokes !== null && rec.residual_strokes < 0) negativeResiduals += 1;
        if (
          rec.total_strokes !== null &&
          rec.radical_visual_strokes !== null &&
          rec.residual_strokes !== null &&
          rec.total_strokes !== rec.radical_visual_strokes + rec.residual_strokes
        ) {
          strokeEquationMismatches += 1;
        }
        if (rec.locator === '') emptyLocators += 1;
      }
      if (
        rawIdx.radicals?.nelson_c != null &&
        rawIdx.radicals.nelson_c !== rawIdx.radicals.classical
      ) {
        expectedNelsonCross += 1;
        if (records.some((r) => r.edition === 'nelson-classic' && r.cross_listed === true)) {
          emittedNelsonCross += 1;
        }
      }
    }

    expect(totalEmittedRecords).toBe(101416);
    expect(negativeResiduals).toBe(0);
    expect(strokeEquationMismatches).toBe(0);
    expect(emptyLocators).toBe(0);
    expect(expectedNelsonCross).toBe(721);
    expect(emittedNelsonCross).toBe(expectedNelsonCross);

    // ALL FIVE 艹 edition records leave visual/residual null rather than contradicting 6 === 3 + 0!
    const kusaAll = index.getDictionaryIndexEntries('艹');
    expect(kusaAll).toHaveLength(5);
    for (const rec of kusaAll) {
      expect(rec.total_strokes).toBe(6);
      expect(rec.radical_visual_strokes).toBeNull();
      expect(rec.residual_strokes).toBeNull();
    }

    // Specific regression checks: 罓 classical & 亀 Nelson never emit negative residuals
    const amikashira = index
      .getDictionaryIndexEntries('罓')
      .find((r) => r.edition === 'kanjidic2-classical');
    expect(amikashira?.residual_strokes).toBeNull();
    expect(amikashira?.locator).not.toMatch(/-\d/u);

    const kameNelson = index
      .getDictionaryIndexEntries('亀')
      .find((r) => r.edition === 'nelson-classic');
    expect(kameNelson?.residual_strokes).toBeNull();
    expect(kameNelson?.cross_listed).toBe(true);

    // Array-valued dictionary references preserved as distinct records (眞 O'Neill ['1429A', '1496'])
    const shinOneill = index
      .getDictionaryIndexEntries('眞')
      .filter((r) => r.edition === 'oneill-japanese-names' && r.locator_system === 'oneill_names')
      .map((r) => r.locator);
    expect(shinOneill).toEqual(['1429A', '1496']);

    // Real edition-scoped records for 服, 院, 﨑 vs 崎, and astral 𠮟
    const fukuEntries = index.getDictionaryIndexEntries('服');
    expect(fukuEntries.find((e) => e.edition === 'kanjidic2-classical')).toMatchObject({
      character_form: '服',
      radical_number: 74,
      radical_glyph: '月',
      radical_visual_strokes: 4,
      residual_strokes: 4,
      total_strokes: 8,
      cross_listed: false,
    });
    expect(fukuEntries.find((e) => e.edition === 'nelson-classic')).toMatchObject({
      character_form: '服',
      radical_number: 130,
      radical_glyph: '肉',
      cross_listed: true,
    });

    const inEntries = index.getDictionaryIndexEntries('院');
    expect(inEntries.find((e) => e.edition === 'morohashi')?.locator).toBe('vol.11 p.832 #41665');
    expect(inEntries.find((e) => e.edition === 'morohashi')?.residual_strokes).toBe(7);
    expect(inEntries.find((e) => e.edition === 'halpern-kkld-1999')?.locator).toBe('331');
    expect(inEntries.find((e) => e.edition === 'halpern-kkld-2013')?.locator).toBe('410');
    expect(inEntries.find((e) => e.edition === 'halpern-skip')?.locator).toBe('1-3-7');

    const compatSaki = index.getDictionaryIndexEntries('﨑');
    const unifiedSaki = index.getDictionaryIndexEntries('崎');
    expect(compatSaki[0].character_form).toBe('﨑');
    expect(compatSaki[0].total_strokes).toBe(12);
    expect(unifiedSaki[0].character_form).toBe('崎');
    expect(unifiedSaki[0].total_strokes).toBe(11);

    const shika = index.inspectKanji('𠮟');
    expect(shika.raw_surface).toBe('𠮟');
    expect(shika.glyph_id.id).toBe('glyph:U+20B9F');
    expect(shika.components.parts_graph_id).toBe('kanjivg:20b9f');
    expect(shika.components.has_kanjivg_paths).toBe(true);
    expect(shika.components.stroke_count_from_paths).toBe(5);
  });
});

// ============================================================================
// 5. lexical-relations.mjs — Exact V14 8,276 Word + 1,896 Kanji + 文化庁 Lookup
// ============================================================================

describe('5. modules/lexical-relations.mjs — V14 exact parity & reading-aware 文化庁「異字同訓」', () => {
  const sky = readJson(join(DATA, 'share_alike/sky.json'));
  const near = readJson(join(DATA, 'share_alike/near.json'));
  const skySem = readJson(join(DATA, 'proprietary_safe/sky-sem.json'));
  const ijiSky = readJson(join(DATA, 'gov_cc_by/iji-dokun/in-the-sky.json'));
  const ijiEntries = readJson(join(DATA, 'gov_cc_by/iji-dokun/entries.json'));
  const stars = readJson(join(CORRIDOR, 'sky/star6/sky-stars.json'));
  const hideSet = new Set(Array.isArray(stars.hide) ? stars.hide : []);

  test('in-memory join deep-copies inputs, strips nearData.meaningLinks unconditionally, and reproduces exact V14 8,276 word edges (SHA ce0262e1...) & 1,896 kanji edges', async () => {
    const machiSnapshot = JSON.stringify(near.words['町']);
    const joined = joinNearAndSkySem({ nearData: near, skySemData: skySem, wordRows: sky.words });
    expect(JSON.stringify(near.words['町'])).toBe(machiSnapshot);
    expect(near.words['町']?.meaningLinks).toBeUndefined();
    expect(near.words['歩く']).toBeUndefined();
    expect(joined.words['歩く'].meaningLinks.length).toBeGreaterThan(0);

    // Deep-copy isolation: mutating returned nested arrays NEVER mutates nearData
    const cloneTarget = joinNearAndSkySem({
      nearData: near,
      skySemData: null,
      wordRows: sky.words,
    });
    cloneTarget.words['町'].sameNativeReadingOtherKanji[0][0] = 'MUTATED_GUARD';
    expect(JSON.stringify(near.words['町'])).toBe(machiSnapshot);

    // Unconditional pool firewall: synthetic nearData.meaningLinks MUST be stripped even when skySemData is null!
    const poisonedNear = {
      words: {
        町: {
          sameNativeReadingOtherKanji: [['街', 'まち', 'street', 5, true]],
          meaningLinks: [['街', 'syn', 'poisoned-from-share-alike', 'from here']],
        },
      },
      kanji: {},
    };
    const strippedJoin = joinNearAndSkySem({
      nearData: poisonedNear,
      skySemData: null,
      wordRows: [
        ['町', 'まち', 'town'],
        ['街', 'まち', 'street'],
      ],
    });
    expect(strippedJoin.words['町'].meaningLinks).toBeUndefined();
    const strippedResolver = createLexicalRelationsResolver({
      wordRows: [
        ['町', 'まち', 'town'],
        ['街', 'まち', 'street'],
      ],
      nearData: poisonedNear,
      skySemData: null,
    });
    expect(strippedResolver.getWordRelations(0).synonyms).toEqual([]);

    // Prototype-inherited meaningLinks NEVER leak into joined records or synonyms, and structured skySem notes are deep-cloned
    const protoInheritedEntry = Object.create({
      meaningLinks: [['街', 'syn', 'proto-leak', 'from here']],
    });
    protoInheritedEntry.sameNativeReadingOtherKanji = [['街', 'まち', 'street', 5, true]];
    const protoNear = { words: { 町: protoInheritedEntry }, kanji: {} };
    const protoJoined = joinNearAndSkySem({
      nearData: protoNear,
      skySemData: null,
      wordRows: [
        ['町', 'まち', 'town'],
        ['街', 'まち', 'street'],
      ],
    });
    expect(Object.getPrototypeOf(protoJoined.words['町'])).toBeNull();
    expect(protoJoined.words['町'].meaningLinks).toBeUndefined();
    const protoResolver = createLexicalRelationsResolver({
      wordRows: [
        ['町', 'まち', 'town'],
        ['街', 'まち', 'street'],
      ],
      nearData: protoNear,
      skySemData: null,
    });
    expect(protoResolver.getWordRelations(0).synonyms).toEqual([]);

    const structuredSem = { sem: [['町', '街', 'syn', { tag: 'orig' }]] };
    const semJoined = joinNearAndSkySem({
      nearData: { words: {}, kanji: {} },
      skySemData: structuredSem,
      wordRows: [
        ['町', 'まち', 'town'],
        ['街', 'まち', 'street'],
      ],
    });
    semJoined.words['町'].meaningLinks[0][2].tag = 'MUTATED';
    expect(structuredSem.sem[0][3].tag).toBe('orig');

    // Own-index-only array cloning: sparse array with prototype-defined index 0 NEVER acquires own index 0!
    const sparseWordArr = new Array(2);
    sparseWordArr[1] = ['街', 'まち', 'street', 5, true];
    const sparseNoteArr = new Array(2);
    sparseNoteArr[1] = 'own-note-item';
    Object.defineProperty(Array.prototype, 0, {
      value: ['PROTO_INJECTED', 'まち', 'injected', 9, true],
      configurable: true,
      writable: true,
    });
    try {
      const sparseJoined = joinNearAndSkySem({
        nearData: { words: { 町: { sameNativeReadingOtherKanji: sparseWordArr } }, kanji: {} },
        skySemData: { sem: [['町', '街', 'syn', sparseNoteArr]] },
        wordRows: [
          ['町', 'まち', 'town'],
          ['街', 'まち', 'street'],
        ],
      });
      expect(
        Object.prototype.hasOwnProperty.call(
          sparseJoined.words['町'].sameNativeReadingOtherKanji,
          0,
        ),
      ).toBe(false);
      expect(
        Object.prototype.hasOwnProperty.call(
          sparseJoined.words['町'].sameNativeReadingOtherKanji,
          1,
        ),
      ).toBe(true);
      expect(
        Object.prototype.hasOwnProperty.call(sparseJoined.words['町'].meaningLinks[0][2], 0),
      ).toBe(false);
      expect(
        Object.prototype.hasOwnProperty.call(sparseJoined.words['町'].meaningLinks[0][2], 1),
      ).toBe(true);
    } finally {
      delete Array.prototype[0];
    }

    // Own-property array assignment under READ-ONLY Array.prototype[0] MUST NOT throw!
    Object.defineProperty(Array.prototype, 0, {
      value: 'read-only-proto-slot-0',
      writable: false,
      configurable: true,
    });
    try {
      const roJoined = joinNearAndSkySem({
        nearData: {
          words: { 町: { sameNativeReadingOtherKanji: [['街', 'まち', 'street', 5, true]] } },
          kanji: {},
        },
        skySemData: { sem: [['町', '街', 'syn', ['note-slot-0']]] },
        wordRows: [
          ['町', 'まち', 'town'],
          ['街', 'まち', 'street'],
        ],
      });
      expect(roJoined.words['町'].sameNativeReadingOtherKanji[0][0]).toBe('街');
      expect(roJoined.words['町'].meaningLinks[0][2][0]).toBe('note-slot-0');
    } finally {
      delete Array.prototype[0];
    }

    const resolver = createLexicalRelationsResolver({
      sky,
      wordsOf: stars.wordsOf,
      nearData: near,
      skySemData: skySem,
      ijiDokunSky: ijiSky,
      ijiDokunEntries: ijiEntries,
      hideWordSet: hideSet,
    });

    // Exact V14 8,276 ordered word edges + pinned SHA-256
    const canonicalOrderedRows = [];
    let wordEdgeTotal = 0;
    for (let wi = 0; wi < sky.words.length; wi += 1) {
      const word = sky.words[wi][0];
      if (!owns(joined.words, word)) continue;
      const rel = resolver.getWordRelations(wi);
      const sameNative = rel.sameNative.map((x) => [x.text, x.id, x.sameWord]);
      const soundsSame = rel.soundsSame.map((x) => [x.text, x.id]);
      const similarSound = rel.similarSound.map((x) => [x.text, x.id]);
      wordEdgeTotal +=
        sameNative.length + soundsSame.length + similarSound.length + rel.synonyms.length;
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
    expect(wordEdgeTotal).toBe(8276);
    expect(sha256(JSON.stringify(canonicalOrderedRows))).toBe(PINNED_V14_ORDERED_WORD_EDGES_SHA256);

    // Exact 1,896 kanji edges + portable column-decoding parity (開→形 carries `vs 門`)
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
    expect(kSame).toBe(526);
    expect(kConf).toBe(582);
    expect(kSnd).toBe(788);
    expect(kSame + kConf + kSnd).toBe(1896);

    const kaiToKei = resolver.getKanjiRelationsByChar('開')?.confused.find((c) => c.text === '形');
    expect(kaiToKei).toMatchObject({
      text: '形',
      radical: '彡',
      gloss: 'shape',
    });
    expect(kaiToKei.reason).toContain('部 彡 vs 門');
    expect(kaiToKei.note).toContain('部 彡 vs 門');

    // Neighbor official-iji propagation: 厚い has no selfOfficial, but neighbor 暑い IS official 文化庁!
    const atsui = resolver.getWordRelationsBySurface('厚い');
    expect(atsui?.selfOfficial).toBeNull();
    expect(atsui?.officialIjiDokun).toBeNull();
    expect(atsui?.hasOfficialIji).toBe(true);
    expect(atsui?.sameNative.find((n) => n.text === '暑い')?.officialMeans).toBeTruthy();

    // The offline index knows 年 as とし. Never give a saved ねん card those sound matches.
    const year = resolver.getWordRelationsBySurface('年', 'とし');
    expect(year?.soundsSame.some((row) => row.text === '都市')).toBe(true);
    expect(resolver.getWordRelationsBySurface('年', 'トシ')).toBe(year);
    expect(resolver.getWordRelationsBySurface('年', 'ねん')).toBeNull();
    expect(resolver.getWordRelationsBySurface('年')).toBe(year);

    // Cross-check edge-by-edge (including kanji `reason`/`note` with `radPart`) against frozen V14 when present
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
        starRecords: sky.kanji.map((k) => ({
          ch: k[0],
          meaning: k[1] || '',
          on: Array.isArray(k[2]) ? k[2] : [],
          radPart: Number.isInteger(k[8]) ? k[8] : -1,
        })),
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
          confused: r.confused.map((x) => [x.text, x.id, x.radical, x.reason, x.note]),
          similarSound: r.similarSound.map((x) => [x.text, x.id, x.reason]),
        });
        if (JSON.stringify(projK(a)) !== JSON.stringify(projK(b))) kanjiMismatches += 1;
      }
      expect(kanjiMismatches).toBe(0);
    }
  });

  test('reading-aware 文化庁「異字同訓」 lookup enforces exact reading pairing (乗る|のせる rejected), sibling reading guard, CC BY 4.0 attribution & separation from synonyms', () => {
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

    // Exact positional reading pairing on multi-reading forms (entry 099 のせる・のる):
    // 乗る|のせる and 載る|のせる MUST return null (both combined AND entries-only)!
    for (const [surface, reading] of [
      ['乗る', 'のせる'],
      ['載る', 'のせる'],
    ]) {
      expect(
        resolver.getOfficialIjiDokun({ surface, reading }),
        `${surface}|${reading}`,
      ).toBeNull();
      expect(
        lookupOfficialIjiDokun({ surface, reading, ijiDokunEntries: ijiEntries }),
        `entries-only ${surface}|${reading}`,
      ).toBeNull();
    }
    for (const [surface, reading] of [
      ['乗る', 'のる'],
      ['乗せる', 'のせる'],
      ['載る', 'のる'],
      ['載せる', 'のせる'],
    ]) {
      expect(resolver.getOfficialIjiDokun({ surface, reading })?.id, `${surface}|${reading}`).toBe(
        '099',
      );
      expect(
        lookupOfficialIjiDokun({ surface, reading, ijiDokunEntries: ijiEntries })?.id,
        `entries-only ${surface}|${reading}`,
      ).toBe('099');
    }

    // Wrong-reading sibling guard: a neighbor with wrong reading MUST NOT inherit sibling official note!
    const siblingGuardResolver = createLexicalRelationsResolver({
      wordRows: [
        ['乗せる', 'のせる', 'to load'],
        ['載る', 'のせる', 'wrong-reading-homograph'],
      ],
      nearData: {
        words: {
          乗せる: {
            sameNativeReadingOtherKanji: [['載る', 'のせる', 'wrong-reading-homograph', 5, false]],
          },
        },
        kanji: {},
      },
      ijiDokunSky: ijiSky,
      ijiDokunEntries: ijiEntries,
    });
    const guarded = siblingGuardResolver.getWordRelations(0);
    expect(guarded.sameNative[0].text).toBe('載る');
    expect(guarded.sameNative[0].officialMeans).toBe('');

    // Wrong-reading homographs MUST return null (even if fallbackUnfiltered is true!)
    expect(resolver.getOfficialIjiDokun({ surface: '本', reading: 'ほん' })).toBeNull();
    expect(
      resolver.getOfficialIjiDokun({ surface: '本', reading: 'ほん', fallbackUnfiltered: true }),
    ).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '下', reading: 'した' })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '下', reading: 'もと' })?.id).toBe('122');
    expect(resolver.getOfficialIjiDokun({ surface: '止める', reading: 'やめる' })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '止める', reading: 'とめる' })?.surface).toBe(
      '止まる・止める',
    );
    expect(resolver.getOfficialIjiDokun({ surface: '臭い', reading: 'くさい' })).toBeNull();
    expect(resolver.getOfficialIjiDokun({ surface: '臭い', reading: 'におい' })?.surface).toBe(
      '臭い・臭う',
    );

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
    expect(resolver.getOfficialIjiDokun({ surface: '本', fallbackUnfiltered: true })?.id).toBe(
      '122',
    );

    // Strict separation: officialIjiDokun NEVER leaks into synonyms (which come ONLY from sky-sem.json)
    const skySemSources = new Set(skySem.sem.flatMap(([a, b]) => [a, b]));
    const ijiOnlyWord = sky.words.findIndex(
      ([wText, wRead]) =>
        !skySemSources.has(wText) &&
        resolver.getOfficialIjiDokun({ surface: wText, reading: wRead }) !== null,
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
// 6. Real Playwright-WebKit ESM, Pre-Boot DOJO_DECKS & Production Standalone
// ============================================================================

describe('6. Real Playwright-WebKit ESM, pre-boot DOJO_DECKS & production standalone file:// verification', () => {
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
      const urlPath =
        new URL(req.url, 'http://127.0.0.1').pathname.replace(/^\/+/u, '') || '__harness__.html';
      if (urlPath === '__harness__.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(
          '<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,"></head><body><div id="app"></div></body></html>',
        );
        return;
      }
      if (urlPath === '__preboot_dojo__.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(
          '<!doctype html><html><head><meta charset="utf-8"><link rel="icon" href="data:,">' +
            '<script>window.__DCL_FIRED__ = false; window.addEventListener("DOMContentLoaded", () => { window.__DCL_FIRED__ = true; }, { once: true });</script>' +
            '<script type="module">import { DOJO_DECKS } from "/corridor.js"; window.__PREBOOT_DOJO__ = { ids: DOJO_DECKS.map((d) => d.id), dclFiredAtEval: window.__DCL_FIRED__, hasLeavesGlobal: Boolean(window.__KAIRO_SEAM_LEAVES__) };</script>' +
            '</head><body><div id="app"></div></body></html>',
        );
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
    await page.waitForFunction(() => Boolean(window.__WEBKIT_ESM_PROOF__), null, {
      timeout: 30_000,
    });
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

  test('pre-boot DOJO_DECKS synchronously includes shared-grammar under ?sharedStudy=preview BEFORE DOMContentLoaded in initial document module load', async () => {
    const inspectPreBootDecks = async (urlSuffix, setHostFlag = false) => {
      const page = await browser.newPage();
      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      if (setHostFlag) {
        await page.addInitScript(() => {
          window.bunkiSharedStudyHost = { active: true };
        });
      }

      // Real initial-document <script type="module"> importing /corridor.js BEFORE DOMContentLoaded fires!
      await page.goto(`${origin}/__preboot_dojo__.html${urlSuffix}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForFunction(() => Boolean(window.__PREBOOT_DOJO__), null, { timeout: 30_000 });
      const res = await page.evaluate(() => window.__PREBOOT_DOJO__);
      await page.close();
      expect(pageErrors).toEqual([]);
      expect(res.dclFiredAtEval).toBe(false);
      return res;
    };

    const previewRes = await inspectPreBootDecks('?sharedStudy=preview', false);
    expect(previewRes.ids).toEqual([
      'n2',
      'n1',
      'senmon',
      'kotoba-master',
      'shared-grammar',
      'kotoba-mcd',
      'kotoba-mine',
    ]);
    expect(previewRes.hasLeavesGlobal).toBe(true);

    const hostFlagRes = await inspectPreBootDecks('', true);
    expect(hostFlagRes.ids).toContain('shared-grammar');
    expect(hostFlagRes.ids).toHaveLength(7);

    const plainRes = await inspectPreBootDecks('', false);
    expect(plainRes.ids).toEqual([
      'n2',
      'n1',
      'senmon',
      'kotoba-master',
      'kotoba-mcd',
      'kotoba-mine',
    ]);
  }, 60_000);

  test('production Corridor build-standalone bundles all 3 leaves (graph + file:// WebKit boot with 0 errors)', async () => {
    // CI-safe RUNNER_TEMP / KAIRO_EVIDENCE_DIR handling:
    // If RUNNER_TEMP is already set, allocate temp subdir inside it and preserve matching KAIRO_EVIDENCE_DIR.
    const tempParent = process.env.RUNNER_TEMP ? resolve(process.env.RUNNER_TEMP) : tmpdir();
    mkdirSync(tempParent, { recursive: true });
    const tmp = mkdtempSync(join(tempParent, 'bunki-webkit-file-'));
    try {
      const standaloneHtml = join(tmp, 'corridor-standalone.html');
      const graphJson = join(tmp, 'corridor-standalone-graph.json');
      const runnerTemp = process.env.RUNNER_TEMP ? resolve(process.env.RUNNER_TEMP) : tmp;
      const evidenceDir = process.env.KAIRO_EVIDENCE_DIR || join(tmp, 'ev');

      execFileSync(
        process.execPath,
        [join(CORRIDOR, 'tools/build-standalone.mjs'), standaloneHtml, '--graph', graphJson],
        {
          cwd: REPO,
          env: {
            ...process.env,
            CI: '1',
            RUNNER_TEMP: runnerTemp,
            KAIRO_EVIDENCE_DIR: evidenceDir,
          },
          stdio: 'pipe',
          timeout: 90_000,
        },
      );

      // Assert all 3 zero-import seam leaves appear in BOTH the production build receipt (`inlinedAppModules`) AND dependency graph!
      const receipt = readJson(`${standaloneHtml}.build.json`);
      expect(receipt.inlinedAppModules).toContain('modules/host.mjs');
      expect(receipt.inlinedAppModules).toContain('modules/kanji-parts.mjs');
      expect(receipt.inlinedAppModules).toContain('modules/lexical-relations.mjs');
      const graphText = readFileSync(graphJson, 'utf8');
      expect(graphText).toContain('modules/host.mjs');
      expect(graphText).toContain('modules/kanji-parts.mjs');
      expect(graphText).toContain('modules/lexical-relations.mjs');

      // Boot the REAL production standalone HTML on file:// in WebKit and exercise all 3 leaves!
      const page = await browser.newPage();
      const errors = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(pathToFileURL(standaloneHtml).href, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(
        () =>
          document.body &&
          document.body.dataset &&
          !document.body.dataset.error &&
          Boolean(document.querySelector('#app > *')) &&
          Boolean(window.__KAIRO_SEAM_LEAVES__),
        null,
        { timeout: 30_000 },
      );
      const res = await page.evaluate(() => {
        const leaves = window.__KAIRO_SEAM_LEAVES__;
        return {
          protocol: window.location.protocol,
          standalone: window.__CORRIDOR_STANDALONE__ === true,
          bodyError: document.body.dataset.error || null,
          astralLen: leaves.host.graphemeLength('𠮟'),
          ivsHex: leaves.host.parseGlyphCluster('葛\u{E0100}').unicodeHex,
          inRadical: leaves.kanjiParts.disambiguateRadical('院').radical_number,
          inResidual: leaves.kanjiParts.disambiguateRadical('院').residual_strokes,
          compatDistinct:
            leaves.kanjiParts.buildGlyphIdentity('者').id !==
            leaves.kanjiParts.buildGlyphIdentity('者').id,
          normRead: leaves.lexicalRelations.normalizeReadingKey('モト'),
        };
      });
      await page.close();
      expect(errors).toEqual([]);
      expect(res).toEqual({
        protocol: 'file:',
        standalone: true,
        bodyError: null,
        astralLen: 1,
        ivsHex: ['U+845B', 'U+E0100'],
        inRadical: 170,
        inResidual: 7,
        compatDistinct: true,
        normRead: 'もと',
      });
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }, 120_000);
});

test('complete piped seam report matches the file on a dense failing graph', async () => {
  const { openSync, closeSync } = await import('node:fs');
  const fileName = (i) => `synthetic-report-module-${i}.mjs`;
  const files = { 'corridor.js': `import './modules/${fileName(0)}';\n` };
  for (let i = 0; i < 25; i += 1) {
    files[`modules/${fileName(i)}`] = `export const edge_${i} = ${i};\n`;
  }
  withTempCorridor(files, (dir) => {
    const ratchet = join(dir, 'ratchet.json');
    expect(
      runVerifySeams(['--corridor', dir, '--ratchet', ratchet, '--write-ratchet', '--init']).status,
    ).toBe(0);
    for (let i = 0; i < 25; i += 1) {
      const imports = [];
      const refs = [];
      for (let j = 0; j < 25; j += 1) {
        if (i === j) continue;
        imports.push(`import { edge_${j} } from './${fileName(j)}';`);
        refs.push(`edge_${j}`);
      }
      writeFileSync(
        join(dir, `modules/${fileName(i)}`),
        `${imports.join('\n')}\nexport const edge_${i} = [${refs.join(', ')}];\n`,
      );
    }
    const args = ['--corridor', dir, '--ratchet', ratchet, '--json'];
    const reportPath = join(dir, 'report.json');
    const fd = openSync(reportPath, 'wx');
    let fileStatus;
    try {
      const fileRun = spawnSync(process.execPath, [VERIFY_SEAMS, ...args], {
        cwd: REPO,
        stdio: ['ignore', fd, 'pipe'],
        timeout: 30_000,
      });
      fileStatus = fileRun.status;
      expect(fileRun.error).toBeUndefined();
    } finally {
      closeSync(fd);
    }
    const fileStdout = readFileSync(reportPath, 'utf8');
    expect(Buffer.byteLength(fileStdout, 'utf8')).toBeGreaterThan(65_536);
    expect(Buffer.byteLength(fileStdout, 'utf8')).toBeLessThan(900_000);
    const piped = runVerifySeams(args);
    expect(fileStatus).toBe(2);
    expect(piped.status).toBe(2);
    expect(piped.stdout.length).toBe(fileStdout.length);
    expect(piped.stdout).toBe(fileStdout);
    const parsed = JSON.parse(piped.stdout);
    expect(parsed.offendingCycleEdges).toHaveLength(600);
  });
}, 30_000);

/* global process */
/**
 * SRS Provenance & Single-Source-of-Truth Verification Suite (PR-5a).
 *
 * Enforces:
 * 1. Zero duplicate `prototypes/corridor/srs-core.mjs` or `prototypes/corridor/vendor/ts-fsrs.mjs`
 *    in source, `corridorAssetFiles()`, or a real packaged site (`build-corridor-site.mjs`).
 * 2. Exact agreement across `scripts/shared-study-pin.json`, `scripts/shared-study-release.json`,
 *    and `prototypes/corridor/vendor/shared-study-engine/engine-manifest.json` on `sourceCommit`,
 *    `closureSha256`, `contentBindingSha256`, `verifierSha256`, and frozen `reducerSha256`.
 * 3. Independent disk-byte recomputation of `closureSha256` for every file under
 *    `prototypes/corridor/vendor/shared-study-engine/`, plus verification that the folded
 *    voice-preloader 429 rate-limit hotfix and 65c1339 CSP hardening are present in the
 *    vendored shared-study engine.
 * 4. Frozen FSRS-6 parameter pin (`bunki-fsrs6-r090-defaults-v1`) integrity and exact byte
 *    parity between `prototypes/corridor/data/fsrs-pin.json` and vendored `fsrs-pin.json`.
 * 5. Static AST caller audit across `prototypes/corridor/`, `scripts/`, `decks/`, and `tools/`
 *    confirming zero imports of deleted `srs-core.mjs` or `vendor/ts-fsrs.mjs` paths, and
 *    confirming `modules/srs-ui-copy.mjs` contains zero scheduling/state logic.
 * 6. Reciprocal `bunki-decks-pin.json` cross-repo verification (`tools/verify_bunki_decks_pin.mjs
 *    --check --bunki-root <repo>`) whenever a sibling `nihongo-srs` checkout with the pin exists
 *    (or unconditionally when `BUNKI_NIHONGO_SRS_ROOT` is set).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, test } from 'vitest';
import { corridorAssetFiles } from '../scripts/corridor-assets.mjs';
import {
  PIN_FORMAT,
  RELEASE_FORMAT,
  closureOf,
  inventory,
  verifySharedStudyRelease,
} from '../scripts/verify-shared-study-release.mjs';

const REPO = resolve(fileURLToPath(new globalThis.URL('..', import.meta.url)));
const CORRIDOR = join(REPO, 'prototypes/corridor');
const VENDOR = join(CORRIDOR, 'vendor/shared-study-engine');
const CANONICAL_SRS_REL = 'vendor/shared-study-engine/client/vendor/srs-core.mjs';
const CANONICAL_FSRS_REL = 'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
const FROZEN_REDUCER_SHA256 = '642ca6b6759de4cb137b3041670dab5457ad7d600603c58136bd923d14008686';
const FROZEN_FSRS_WEIGHTS = Object.freeze([
  0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835,
  0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
]);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

function walkFiles(dir, { skipDirs = new Set(['node_modules', '.git']) } = {}) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name),
  )) {
    if (skipDirs.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, { skipDirs }));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

const DELETED_TARGETS = new Set([
  resolve(CORRIDOR, 'srs-core.mjs'),
  resolve(CORRIDOR, 'vendor/ts-fsrs.mjs'),
]);

function isCalleeNamed(expr, names) {
  if (ts.isIdentifier(expr)) return names.includes(expr.text);
  if (ts.isPropertyAccessExpression(expr)) return names.includes(expr.name.text);
  return false;
}

function isInsideAbsenceCheck(node) {
  let cur = node.parent;
  while (cur) {
    if (ts.isCallExpression(cur) && isCalleeNamed(cur.expression, ['existsSync'])) return true;
    if (ts.isBlock(cur) || ts.isSourceFile(cur)) break;
    cur = cur.parent;
  }
  return false;
}

function isDeletedSrsPathCandidate(raw, filePath) {
  if (typeof raw !== 'string' || !raw || /\s/u.test(raw)) return false;
  const candidate = raw.replace(/^file:\/\//u, '').replace(/\\/gu, '/');
  if (/shared-study-engine\/client\/vendor\/(?:srs-core|ts-fsrs)\.mjs$/u.test(candidate)) {
    return false;
  }
  if (candidate.startsWith('.')) {
    if (DELETED_TARGETS.has(resolve(filePath, '..', candidate))) return true;
  }
  if (/(?:^|\/)prototypes\/corridor\/(?:srs-core\.mjs|vendor\/ts-fsrs\.mjs)$/u.test(candidate)) {
    return true;
  }
  if (/^(?:\/)?(?:srs-core\.mjs|vendor\/ts-fsrs\.mjs)$/u.test(candidate)) {
    return true;
  }
  return false;
}

function collectExprPathCandidates(node, out) {
  if (ts.isStringLiteralLike(node)) {
    out.push(node.text);
    return;
  }
  if (ts.isTemplateExpression(node)) {
    const parts = [node.head.text];
    if (node.head.text) out.push(node.head.text);
    for (const span of node.templateSpans) {
      parts.push('/');
      parts.push(span.literal.text);
      if (span.literal.text) out.push(span.literal.text);
    }
    out.push(parts.join(''));
    return;
  }
  if (ts.isCallExpression(node) && isCalleeNamed(node.expression, ['resolve', 'join'])) {
    const literalSegs = [];
    for (const arg of node.arguments) {
      if (ts.isStringLiteralLike(arg)) {
        literalSegs.push(arg.text);
      } else {
        if (literalSegs.length > 0) {
          out.push(literalSegs.join('/'));
          literalSegs.length = 0;
        }
        collectExprPathCandidates(arg, out);
      }
    }
    if (literalSegs.length > 0) out.push(literalSegs.join('/'));
    return;
  }
  ts.forEachChild(node, (child) => collectExprPathCandidates(child, out));
}

function findDeletedSrsReferences(filePath, source) {
  const ast = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS,
  );
  const hits = new Set();
  const checkCandidates = (candidates, kind) => {
    for (const candidate of candidates) {
      if (isDeletedSrsPathCandidate(candidate, filePath)) {
        hits.add(`${relative(REPO, filePath)} -> ${kind}: ${candidate}`);
      }
    }
  };
  const visit = (node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      checkCandidates([node.moduleSpecifier.text], 'static');
    } else if (
      ts.isNewExpression(node) &&
      node.expression.getText(ast) === 'URL' &&
      node.arguments?.length === 2 &&
      node.arguments[1].getText(ast) === 'import.meta.url'
    ) {
      const cands = [];
      collectExprPathCandidates(node.arguments[0], cands);
      checkCandidates(cands, 'url');
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        isCalleeNamed(node.expression, ['require']))
    ) {
      const cands = [];
      for (const arg of node.arguments) collectExprPathCandidates(arg, cands);
      checkCandidates(cands, 'dynamic-import');
    } else if (
      ts.isCallExpression(node) &&
      isCalleeNamed(node.expression, ['resolve', 'join']) &&
      !isInsideAbsenceCheck(node)
    ) {
      const cands = [];
      collectExprPathCandidates(node, cands);
      checkCandidates(cands, 'path-call');
    } else if (
      (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) &&
      !isInsideAbsenceCheck(node)
    ) {
      const cands = [];
      collectExprPathCandidates(node, cands);
      for (const candidate of cands) {
        if (
          !/\s/u.test(candidate) &&
          /(?:^|\/)prototypes\/corridor\/(?:srs-core\.mjs|vendor\/ts-fsrs\.mjs)$/u.test(
            candidate.replace(/^file:\/\//u, '').replace(/\\/gu, '/'),
          )
        ) {
          hits.add(`${relative(REPO, filePath)} -> path-literal: ${candidate}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return [...hits];
}

function collectModuleSpecifiers(filePath) {
  const source = readFileSync(filePath, 'utf8');
  const ast = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.Latest,
    true,
    filePath.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS,
  );
  const specs = [];
  const visit = (node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteralLike(node.moduleSpecifier)
    ) {
      specs.push(node.moduleSpecifier.text);
    }
    if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        node.expression.getText(ast) === 'require') &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      specs.push(node.arguments[0].text);
    }
    if (
      ts.isNewExpression(node) &&
      node.expression.getText(ast) === 'URL' &&
      node.arguments?.length === 2 &&
      ts.isStringLiteralLike(node.arguments[0]) &&
      node.arguments[1].getText(ast) === 'import.meta.url'
    ) {
      specs.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return specs;
}

describe('1. Zero duplicate SRS engine / FSRS scheduler copies in source and built site', () => {
  test('prototypes/corridor has exactly one srs-core.mjs and one ts-fsrs.mjs, strictly under vendor/shared-study-engine', () => {
    expect(existsSync(join(CORRIDOR, 'srs-core.mjs'))).toBe(false);
    expect(existsSync(join(CORRIDOR, 'vendor/ts-fsrs.mjs'))).toBe(false);
    expect(existsSync(join(CORRIDOR, CANONICAL_SRS_REL))).toBe(true);
    expect(existsSync(join(CORRIDOR, CANONICAL_FSRS_REL))).toBe(true);

    const corridorFiles = walkFiles(CORRIDOR).map((p) =>
      relative(CORRIDOR, p).split(sep).join('/'),
    );
    const srsCopies = corridorFiles.filter((p) => /(?:^|\/)srs-core\.mjs$/u.test(p));
    const fsrsCopies = corridorFiles.filter((p) => /(?:^|\/)ts-fsrs\.mjs$/u.test(p));
    expect(srsCopies).toEqual([CANONICAL_SRS_REL]);
    expect(fsrsCopies).toEqual([CANONICAL_FSRS_REL]);

    const assetRels = corridorAssetFiles(CORRIDOR).map((p) =>
      relative(CORRIDOR, p).split(sep).join('/'),
    );
    expect(assetRels.filter((p) => /(?:^|\/)srs-core\.mjs$/u.test(p))).toEqual([CANONICAL_SRS_REL]);
    expect(assetRels.filter((p) => /(?:^|\/)ts-fsrs\.mjs$/u.test(p))).toEqual([CANONICAL_FSRS_REL]);
    expect(assetRels).toContain('modules/srs-ui-copy.mjs');
  });

  test('real packaged PWA site (build-corridor-site.mjs) ships zero duplicate srs-core.mjs or ts-fsrs.mjs', () => {
    const scratchParent =
      process.env.CI && process.env.RUNNER_TEMP
        ? join(process.env.RUNNER_TEMP, 'bunki-srs-provenance')
        : join(homedir(), '.dharma/bunki/verifier-receipts/srs-provenance');
    mkdirSync(scratchParent, { recursive: true });
    const tmpBase = mkdtempSync(join(scratchParent, 'site-'));
    const siteDir = join(tmpBase, 'site');
    try {
      execFileSync(
        process.execPath,
        [join(REPO, 'scripts/build-corridor-site.mjs'), '--out', siteDir],
        {
          cwd: REPO,
          encoding: 'utf8',
          maxBuffer: 32 * 1024 * 1024,
        },
      );
      expect(existsSync(join(siteDir, 'srs-core.mjs'))).toBe(false);
      expect(existsSync(join(siteDir, 'vendor/ts-fsrs.mjs'))).toBe(false);
      expect(existsSync(join(siteDir, CANONICAL_SRS_REL))).toBe(true);
      expect(existsSync(join(siteDir, CANONICAL_FSRS_REL))).toBe(true);

      const identity = readJson(join(siteDir, 'build-identity.json'));
      const shippedPaths = identity.files.map((row) => row.path);
      expect(shippedPaths.filter((p) => /(?:^|\/)srs-core\.mjs$/u.test(p))).toEqual([
        CANONICAL_SRS_REL,
      ]);
      expect(shippedPaths.filter((p) => /(?:^|\/)ts-fsrs\.mjs$/u.test(p))).toEqual([
        CANONICAL_FSRS_REL,
      ]);
      expect(shippedPaths).toContain('modules/srs-ui-copy.mjs');

      const builtFiles = walkFiles(siteDir).map((p) => relative(siteDir, p).split(sep).join('/'));
      expect(builtFiles.filter((p) => /(?:^|\/)srs-core\.mjs$/u.test(p))).toEqual([
        CANONICAL_SRS_REL,
      ]);
      expect(builtFiles.filter((p) => /(?:^|\/)ts-fsrs\.mjs$/u.test(p))).toEqual([
        CANONICAL_FSRS_REL,
      ]);
    } finally {
      rmSync(tmpBase, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('2. Pin / release / manifest provenance agreement & independent closure recomputation', () => {
  test('shared-study-pin.json, shared-study-release.json, and engine-manifest.json agree exactly', () => {
    const pin = readJson(join(REPO, 'scripts/shared-study-pin.json'));
    const release = readJson(join(REPO, 'scripts/shared-study-release.json'));
    const manifest = readJson(join(VENDOR, 'engine-manifest.json'));

    expect(pin.format).toBe(PIN_FORMAT);
    expect(release.format).toBe(RELEASE_FORMAT);
    expect(manifest.format).toBe('nihongo-study-engine-distribution/v1');

    // Exact sourceCommit, closureSha256, contentBindingSha256, verifierSha256, frozen reducerSha256
    expect(pin.sourceCommit).toMatch(/^[a-f0-9]{40}$/u);
    expect(release.commit).toBe(pin.sourceCommit);
    expect(manifest.source.commit).toBe(pin.sourceCommit);
    expect(manifest.source.mode).toBe('committed');
    expect(manifest.source.changedFiles).toEqual([]);

    expect(pin.closureSha256).toMatch(/^[a-f0-9]{64}$/u);
    expect(release.closureSha256).toBe(pin.closureSha256);
    expect(manifest.closureSha256).toBe(pin.closureSha256);

    const actualContentBindingSha = sha256(
      readFileSync(join(CORRIDOR, 'data/shared-study-content.json')),
    );
    expect(pin.contentBindingSha256).toBe(actualContentBindingSha);

    const actualVerifierSha = sha256(readFileSync(join(VENDOR, 'tools/verify_engine.mjs')));
    expect(pin.verifierSha256).toBe(actualVerifierSha);

    const actualReducerSha = sha256(readFileSync(join(VENDOR, 'client/replay.mjs')));
    expect(actualReducerSha).toBe(FROZEN_REDUCER_SHA256);
    expect(release.reducerSha256).toBe(FROZEN_REDUCER_SHA256);
    expect(manifest.reducerSha256).toBe(FROZEN_REDUCER_SHA256);
  });

  test('recomputes exact closureSha256 from bytes on disk and verifies voice-preloader 429 hotfix + CSP hardening', () => {
    const pin = readJson(join(REPO, 'scripts/shared-study-pin.json'));
    const release = readJson(join(REPO, 'scripts/shared-study-release.json'));
    const manifest = readJson(join(VENDOR, 'engine-manifest.json'));

    // Full independent disk-byte verification of every file under vendor/shared-study-engine
    const diskFiles = inventory(VENDOR);
    const manifestPaths = manifest.files.map((row) => row.path);
    expect(diskFiles).toEqual([...manifestPaths, 'engine-manifest.json'].sort());
    for (const record of manifest.files) {
      const full = join(VENDOR, record.path);
      const stat = lstatSync(full);
      expect(stat.isSymbolicLink()).toBe(false);
      expect(stat.isFile()).toBe(true);
      const bytes = readFileSync(full);
      expect(bytes.length, record.path).toBe(record.bytes);
      expect(sha256(bytes), record.path).toBe(record.sha256);
    }
    const recomputedClosure = closureOf(manifest);
    expect(recomputedClosure).toBe(pin.closureSha256);
    expect(recomputedClosure).toBe(manifest.closureSha256);

    // Cross-check via verifySharedStudyRelease
    const verified = verifySharedStudyRelease({ vendor: VENDOR, release, pin });
    expect(verified.closureSha256).toBe(pin.closureSha256);
    expect(verified.reducerSha256).toBe(FROZEN_REDUCER_SHA256);

    // Verify 24d9db28 voice-preloader 429 rate-limit hotfix invariants in vendored files
    const appSrc = readFileSync(join(VENDOR, 'client/app/app.mjs'), 'utf8');
    const preloaderSrc = readFileSync(join(VENDOR, 'client/audio/session-preloader.mjs'), 'utf8');
    const preloadDayCalls = appSrc.match(/audioPreloader\.preloadDay\(/gu) || [];
    expect(preloadDayCalls.length).toBe(1);
    expect(appSrc).toMatch(
      /function dayPreloadItems\(entries=null\)\{[\s\S]*?backend\.queue\(\{module\}\)/u,
    );
    expect(appSrc).toContain('maxItems:60');
    expect(appSrc).toContain('maxMissesPerMin:6');
    expect(appSrc).toContain('maxRequestsPerMin:30');
    expect(appSrc).toContain('foregroundCooldownMs:3000');
    expect(preloaderSrc).toContain('foregroundCooldownMs');
    expect(preloaderSrc).toContain('maxMissesPerMin = 6');
    expect(preloaderSrc).toContain('maxRequestsPerMin = 30');
    expect(preloaderSrc).toContain('abortedLocally');
    expect(preloaderSrc).toContain('SERVER_REFUSAL_CODES');
    expect(preloaderSrc).toContain('refusalCodeOf');
    const abortAllBody = preloaderSrc.match(/function abortAll\(\)\s*\{[\s\S]*?\n {2}\}/u)?.[0];
    const abortDayBody = preloaderSrc.match(
      /function abortDayInFlight\(foregroundKey\)\s*\{[\s\S]*?\n {2}\}/u,
    )?.[0];
    expect(abortAllBody).toBeTruthy();
    expect(abortDayBody).toBeTruthy();
    expect(abortDayBody).toContain("active.tier !== 'day' || key === foregroundKey");
    expect(abortDayBody).toContain('active.abortedLocally = true');
    expect(abortDayBody).toContain('active.controller.abort()');
    expect(preloaderSrc).toContain('abortDayInFlight(key)');
    expect(abortAllBody).not.toContain('inFlight.clear(');
    expect(abortAllBody).not.toContain('inFlight.delete(');
    expect(abortDayBody).not.toContain('inFlight.delete(');
    expect(abortDayBody).not.toContain('inFlight.clear(');

    // Verify 65c1339 CSP inline-style hardening is also preserved in vendored app.mjs
    expect(appSrc).toContain("bar.style.setProperty('--forecast-height'");
    expect(appSrc).toContain("swatch.style.setProperty('background'");
  });
});

describe('3. Frozen FSRS-6 parameter pin and pure Corridor UI copy helper', () => {
  test('prototypes/corridor/data/fsrs-pin.json preserves pinned FSRS-6 defaults and matches vendored fsrs-pin.json byte-for-byte', () => {
    const corridorPinBytes = readFileSync(join(CORRIDOR, 'data/fsrs-pin.json'));
    const vendoredPinBytes = readFileSync(join(VENDOR, 'client/vendor/fsrs-pin.json'));
    expect(corridorPinBytes.equals(vendoredPinBytes)).toBe(true);

    const pin = JSON.parse(corridorPinBytes.toString('utf8'));
    expect(pin.algorithm).toBe('FSRS-6');
    expect(pin.package).toBe('ts-fsrs');
    expect(pin.pinnedVersion).toBe('5.4.1');
    expect(pin.parameterSetId).toBe('bunki-fsrs6-r090-defaults-v1');
    expect(pin.requestRetention).toBe(0.9);
    expect(pin.w).toEqual([...FROZEN_FSRS_WEIGHTS]);
    expect(pin.enableFuzz).toBe(false);
    expect(pin.enableShortTerm).toBe(true);
    expect(pin.learningSteps).toEqual(['1m', '10m']);
    expect(pin.relearningSteps).toEqual(['10m']);
    expect(pin.statePrecision).toBe(8);
    expect(pin.reviewTimePolicyId).toBe('append-order-monotonic-clamp-v1');
  });

  test('prototypes/corridor/modules/srs-ui-copy.mjs holds zero scheduling logic and zero imports', () => {
    const uiCopyPath = join(CORRIDOR, 'modules/srs-ui-copy.mjs');
    const src = readFileSync(uiCopyPath, 'utf8');
    expect(collectModuleSpecifiers(uiCopyPath)).toEqual([]);
    for (const forbidden of [
      'createScheduler',
      'generatorParameters',
      'createEmptyCard',
      'decideReview',
    ]) {
      expect(src).not.toContain(forbidden);
    }
    expect(src).toContain('次の学習ステップを少し早めに始める');
    expect(src).toContain('Start the next learning step early');
  });
});

describe('4. Static caller audit across prototypes/corridor/, scripts/, decks/, tools/, and docs/', () => {
  test('zero runtime/tool/script/docs imports reference deleted srs-core.mjs or vendor/ts-fsrs.mjs', () => {
    const staleImports = [];
    const scanRoots = ['prototypes/corridor', 'scripts', 'decks', 'tools', 'docs'].map((dir) =>
      join(REPO, dir),
    );
    for (const scanRoot of scanRoots) {
      for (const filePath of walkFiles(scanRoot)) {
        if (filePath.startsWith(VENDOR + sep)) continue;
        if (filePath === resolve(REPO, 'tools/verify-srs-provenance.test.mjs')) continue;
        if (/\.(?:mjs|js|cjs|ts)$/u.test(filePath)) {
          const source = readFileSync(filePath, 'utf8');
          if (!source.includes('srs-core') && !source.includes('ts-fsrs')) continue;
          staleImports.push(...findDeletedSrsReferences(filePath, source));
        } else if (filePath.endsWith('.py') || filePath.endsWith('.sh')) {
          const source = readFileSync(filePath, 'utf8');
          if (
            /(?:\(CORRIDOR\s*\/\s*["']srs-core\.mjs["']\)|\(CORRIDOR\s*\/\s*["']vendor["']\s*\/\s*["']ts-fsrs\.mjs["']\)|['"]vendor\/ts-fsrs\.mjs['"])/u.test(
              source,
            )
          ) {
            staleImports.push(`${relative(REPO, filePath)} -> deleted SRS asset reference`);
          }
        }
      }
    }
    expect(staleImports).toEqual([]);
  }, 30_000);

  test('AST scanner catches restored deleted SRS paths in multiline dynamic imports, pathToFileURL(path.resolve(...)), and template literals', () => {
    const reproPath = join(
      REPO,
      'docs/srs/review-2026-10-04/evidence/scripts/scheduler-repros.mjs',
    );
    const realReproSource = readFileSync(reproPath, 'utf8');
    expect(findDeletedSrsReferences(reproPath, realReproSource)).toEqual([]);

    // 1. Mutate real scheduler-repros.mjs multiline template import back to deleted vendor/ts-fsrs.mjs
    const revertedFsrs = realReproSource.replace(
      'prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
      'prototypes/corridor/vendor/ts-fsrs.mjs',
    );
    expect(revertedFsrs).not.toBe(realReproSource);
    expect(findDeletedSrsReferences(reproPath, revertedFsrs).length).toBeGreaterThan(0);

    // 2. Mutate real scheduler-repros.mjs to deleted prototypes/corridor/srs-core.mjs
    const revertedSrs = realReproSource.replace(
      'prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
      'prototypes/corridor/srs-core.mjs',
    );
    expect(findDeletedSrsReferences(reproPath, revertedSrs).length).toBeGreaterThan(0);

    // 3. Multiline import(pathToFileURL(path.resolve(ROOT, 'prototypes/corridor/vendor/ts-fsrs.mjs')).href)
    const multilineResolveFsrs = `
      import path from 'node:path';
      import { pathToFileURL } from 'node:url';
      const api = await import(
        pathToFileURL(
          path.resolve(
            ROOT,
            'prototypes/corridor/vendor/ts-fsrs.mjs',
          ),
        ).href,
      );
    `;
    expect(findDeletedSrsReferences(reproPath, multilineResolveFsrs).length).toBeGreaterThan(0);

    // 4. Multi-segment path.resolve(ROOT, 'prototypes', 'corridor', 'srs-core.mjs')
    const multiSegmentSrs = `
      const srs = await import(
        pathToFileURL(
          path.resolve(ROOT, 'prototypes', 'corridor', 'srs-core.mjs'),
        ).href,
      );
    `;
    expect(findDeletedSrsReferences(reproPath, multiSegmentSrs).length).toBeGreaterThan(0);
  });
});

describe('5. Reciprocal bunki-decks-pin.json cross-repo check when nihongo-srs checkout is present', () => {
  function findNihongoSrsRoot() {
    if (process.env.BUNKI_NIHONGO_SRS_ROOT) {
      return resolve(process.env.BUNKI_NIHONGO_SRS_ROOT);
    }
    const candidates = [
      resolve(REPO, '..', '..', 'nihongo-srs', basename(REPO)),
      resolve(REPO, '..', 'nihongo-srs'),
      resolve(REPO, '..', '..', 'nihongo-srs', 'wt-pr-5a'),
      resolve(REPO, '..', '..', 'nihongo-srs', 'v2-sharded-next'),
      resolve(REPO, '..', '..', '..', 'nihongo-srs'),
    ];
    for (const candidate of candidates) {
      if (
        existsSync(join(candidate, 'bunki-decks-pin.json')) &&
        existsSync(join(candidate, 'tools/verify_bunki_decks_pin.mjs'))
      ) {
        return candidate;
      }
    }
    return null;
  }

  test('verifies reciprocal bunki-decks-pin.json against this Bunki checkout when sibling nihongo-srs is available', () => {
    const nsrsRoot = findNihongoSrsRoot();
    if (!nsrsRoot) {
      // Offline single-repo CI without sibling nihongo-srs checkout: explicitly assert env was not requested
      expect(process.env.BUNKI_NIHONGO_SRS_ROOT).toBeUndefined();
      return;
    }
    const validator = join(nsrsRoot, 'tools/verify_bunki_decks_pin.mjs');
    expect(existsSync(join(nsrsRoot, 'bunki-decks-pin.json'))).toBe(true);
    expect(existsSync(validator)).toBe(true);
    const out = execFileSync(
      process.execPath,
      [validator, '--check', '--root', nsrsRoot, '--bunki-root', REPO],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    );
    const parsed = JSON.parse(out.trim());
    expect(parsed.verified).toBe(true);
    expect(parsed.crossRepoVerified).toBe(true);
    expect(parsed.reducerSha256).toBe(FROZEN_REDUCER_SHA256);
    expect(parsed.parameterSetId).toBe('bunki-fsrs6-r090-defaults-v1');
  });
});

/**
 * NIGHT-102PR Supplement External Minimal-Tree Judge — Exact Learning-Core Input Manifest (for NIGHT-102P).
 *
 * LABEL: STATIC MANIFEST & SYNTAX JUDGE (for 3-file minimal runner sandbox; NOT a substitute for
 *   full-tree `scripts/ci/vh-assessment-report-contracts.test.mjs` and esbuild metafile N2 proof).
 *
 * Companion to `judges/NIGHT-102PR/learning-packaging-bridge.test.mjs` (which stays untouched).
 * Runs from `process.cwd()` using ONLY Node 22 and `scripts/ci/vh-assessment-report-contracts.mjs`
 * (zero repo tree or `node_modules` required).
 *
 * Enforces `coordination/parent-102p-manifest.md` and `tickets/NIGHT-102PR-inputs.md`:
 *   1. Preserves `ASSESSMENT_CORE_MODULE_INPUTS['modules/learning-core.mjs']`, all existing entries,
 *      strict `inputsBound` / `exact(...)` / `sourceBound(...)` provenance checks, and valid Node syntax.
 *   2. Requires the exact 4 newly-transitive contract paths in `'modules/learning-core.mjs'` only:
 *        - prototypes/corridor/contracts/identity/identity.mjs
 *        - prototypes/corridor/contracts/learner-projection/projection.mjs
 *        - prototypes/corridor/contracts/learner-state/task-contract.mjs
 *        - prototypes/corridor/contracts/learner-state/w4-engine-shape.json
 *   3. Rejects globs (`*`), duplicate paths, relaxed matching, or unapproved additions outside those 4.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const CONTRACTS_PATH = resolve(ROOT, 'scripts/ci/vh-assessment-report-contracts.mjs');

const REQUIRED_NEW_FOUR = [
  'prototypes/corridor/contracts/identity/identity.mjs',
  'prototypes/corridor/contracts/learner-projection/projection.mjs',
  'prototypes/corridor/contracts/learner-state/task-contract.mjs',
  'prototypes/corridor/contracts/learner-state/w4-engine-shape.json',
];

const EXISTING_ANCHORS = [
  'packages/domain/src/contracts/source-practice.ts',
  'packages/domain/src/projections/mastery-view.ts',
  'packages/domain/src/events/parse.ts',
  'packages/persistence/src/hash.ts',
  'scripts/corridor-learning-entry.ts',
];

function extractLearningCoreBlock(src) {
  const m = src.match(
    /'modules\/learning-core\.mjs'\s*:\s*Object\.freeze\(\[([\s\S]*?)\]\)/u,
  );
  assert.ok(m, "ASSESSMENT_CORE_MODULE_INPUTS['modules/learning-core.mjs'] Object.freeze([...]) block must exist");
  return m[1];
}

function literalPathsIn(block) {
  return [...block.matchAll(/['"]([^'"]+)['"]/gu)].map((m) => m[1]);
}

test('GREEN CONTROL: vh-assessment-report-contracts.mjs syntax, existing learning-core anchors, and strict exact-inputsBound provenance stay intact', () => {
  execFileSync(process.execPath, ['--check', CONTRACTS_PATH], { stdio: 'pipe' });
  const src = readFileSync(CONTRACTS_PATH, 'utf8');
  const block = extractLearningCoreBlock(src);
  const paths = literalPathsIn(block);

  for (const anchor of EXISTING_ANCHORS) {
    assert.ok(paths.includes(anchor), `existing learning-core input anchor must remain: ${anchor}`);
  }
  for (const spread of ['...CORE_BUILD', '...DOMAIN_SHARED', '...ZOD_INPUTS']) {
    assert.ok(block.includes(spread), `existing learning-core spread must remain: ${spread}`);
  }
  // Exact provenance matching cannot be relaxed or removed
  assert.match(src, /const\s+inputsBound\s*=\s*\(context,\s*module,\s*inputs\)\s*=>/u);
  assert.match(src, /exact\(\s*coreInputs\(module\),\s*inputs\.map\(\(row\)\s*=>\s*row\.path\),?\s*\)/u);
  assert.match(src, /inputs\.every\(\(row\)\s*=>\s*sourceBound\(context,\s*row\.path,\s*row\.sha256\)\)/u);
});

test('NIGHT-102PR-INPUTS RED ON BASE: learning-core.mjs input manifest lists the exact 4 newly-transitive contract files with zero globs or duplicates', () => {
  execFileSync(process.execPath, ['--check', CONTRACTS_PATH], { stdio: 'pipe' });
  const src = readFileSync(CONTRACTS_PATH, 'utf8');
  const block = extractLearningCoreBlock(src);
  const paths = literalPathsIn(block);

  // Zero duplicates and zero globs
  assert.equal(new Set(paths).size, paths.length, 'learning-core.mjs input manifest must contain no duplicate literal paths');
  for (const p of paths) {
    assert.ok(!/[*?[\]{}]/u.test(p), `globs or wildcards are forbidden in input manifest: ${p}`);
  }

  // Exact 4 required contract paths present
  const contractPaths = paths.filter((p) => p.startsWith('prototypes/corridor/contracts/')).sort();
  assert.deepEqual(
    contractPaths,
    [...REQUIRED_NEW_FOUR].sort(),
    `learning-core.mjs contract inputs must be exactly the 4 transitive files, got ${JSON.stringify(contractPaths)}`,
  );
});

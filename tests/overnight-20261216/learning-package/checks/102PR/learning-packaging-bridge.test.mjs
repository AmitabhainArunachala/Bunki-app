/**
 * NIGHT-102PR External Minimal-Tree Static Re-Export Judge (for NIGHT-102P packaging child).
 *
 * LABEL: STATIC IMPORT-SHAPE & SYNTAX JUDGE (NOT FULL RUNTIME PROOF).
 *   This judge runs from `process.cwd()` using ONLY Node 22 and the two product source files:
 *     - `scripts/corridor-learning-entry.ts`
 *     - `prototypes/corridor/sentence-practice.mjs`
 *   so it operates cleanly inside a minimal 2-file runner sandbox without requiring a full repo
 *   tree or esbuild. Full esbuild metafile/digest parity, cold/warm Chromium+WebKit runtime proof,
 *   intentional unavailable-dependency checks, and standalone checks are verified separately in N2
 *   and NIGHT-102 against the built artifact.
 *
 * Required wiring (zero second implementation, zero dynamic bypass, zero altered old exports):
 *   1. `scripts/corridor-learning-entry.ts` statically re-exports:
 *        export * as identityContract from '../prototypes/corridor/contracts/identity/identity.mjs';
 *        export * as learnerProjectionContract from '../prototypes/corridor/contracts/learner-projection/projection.mjs';
 *      while keeping all four existing kernel re-exports intact and remaining purely declarative.
 *   2. `prototypes/corridor/sentence-practice.mjs` statically re-exports `identityContract` and
 *      `learnerProjectionContract` from `'./modules/learning-core.mjs'` (via `export { ... } from`
 *      or `import { ... } from './modules/learning-core.mjs'` + `export { ... }`), keeps all
 *      existing mastery/practice exports intact, never imports `contracts/` directly, and defines
 *      no duplicate helper implementation.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = process.cwd();
const ENTRY_PATH = resolve(ROOT, 'scripts/corridor-learning-entry.ts');
const PRACTICE_PATH = resolve(ROOT, 'prototypes/corridor/sentence-practice.mjs');

function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//gu, '')
    .replace(/(^|[^:\\])\/\/[^\n]*/gu, '$1');
}

function readSource(path) {
  return readFileSync(path, 'utf8');
}

test('GREEN CONTROL: existing learning-core entry and sentence-practice mastery/practice exports stay intact', () => {
  const entryRaw = readSource(ENTRY_PATH);
  const entry = stripComments(entryRaw);

  assert.match(entry, /export\s+\*\s+from\s+['"]\.\.\/packages\/domain\/src\/contracts\/source-practice\.ts['"]\s*;?/u);
  assert.match(entry, /export\s+\*\s+from\s+['"]\.\.\/packages\/domain\/src\/projections\/mastery-view\.ts['"]\s*;?/u);
  assert.match(entry, /export\s*\{[^}]*\bparseEvent\b[^}]*\}\s*from\s+['"]\.\.\/packages\/domain\/src\/events\/parse\.ts['"]\s*;?/u);
  assert.match(entry, /export\s*\{[^}]*\bsha256Hex\b[^}]*\}\s*from\s+['"]\.\.\/packages\/persistence\/src\/hash\.ts['"]\s*;?/u);

  // sentence-practice.mjs parses cleanly with Node and preserves existing mastery & practice exports
  execFileSync(process.execPath, ['--check', PRACTICE_PATH], { stdio: 'pipe' });
  const practice = stripComments(readSource(PRACTICE_PATH));

  for (const sym of [
    'checkSourceCloze',
    'checkSourceKanjiReading',
    'SOURCE_PRODUCTION_RUBRIC',
    'SOURCE_LISTENING_RUBRIC',
    'masteryView',
    'DEPTH_ORDER',
    'DEPTH_RECALL_R',
    'DEPTH_RECALLED_S',
    'DEPTH_OWNED_S',
    'DEPTH_NAMES',
  ]) {
    assert.match(
      practice,
      new RegExp(`export\\s*\\{[^}]*\\b${sym}\\b[^}]*\\}`, 'u'),
      `sentence-practice.mjs must preserve existing export ${sym}`,
    );
  }
  for (const fn of [
    'sentenceRecallMode',
    'checkSentenceRecall',
    'parseSentencePractice',
    'validateSentencePracticeRecord',
    'recommendSentenceReadings',
  ]) {
    assert.match(
      practice,
      new RegExp(`export\\s+function\\s+${fn}\\b`, 'u'),
      `sentence-practice.mjs must preserve existing function export ${fn}`,
    );
  }
});

test('NIGHT-102PR RED ON BASE: corridor-learning-entry.ts statically re-exports identityContract and learnerProjectionContract with zero code or dynamic bypass', () => {
  const entry = stripComments(readSource(ENTRY_PATH));

  assert.match(
    entry,
    /export\s+\*\s+as\s+identityContract\s+from\s+['"]\.\.\/prototypes\/corridor\/contracts\/identity\/identity\.mjs['"]\s*;?/u,
    'scripts/corridor-learning-entry.ts must statically re-export `* as identityContract` from ../prototypes/corridor/contracts/identity/identity.mjs',
  );
  assert.match(
    entry,
    /export\s+\*\s+as\s+learnerProjectionContract\s+from\s+['"]\.\.\/prototypes\/corridor\/contracts\/learner-projection\/projection\.mjs['"]\s*;?/u,
    'scripts/corridor-learning-entry.ts must statically re-export `* as learnerProjectionContract` from ../prototypes/corridor/contracts/learner-projection/projection.mjs',
  );

  // Pure static re-export surface only: no side-effectful imports, dynamic import(), functions, or copies
  const statements = entry
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  assert.ok(statements.length >= 6, 'entry must include all 4 original exports plus both contract namespace re-exports');
  for (const stmt of statements) {
    assert.match(
      stmt,
      /^export\s+(\*(\s+as\s+[A-Za-z_$][\w$]*)?|\{[^}]+\})\s+from\s+['"][^'"]+['"]\s*;?$/u,
      `entry statement must be a pure static re-export only, got: ${stmt}`,
    );
  }
  assert.doesNotMatch(entry, /\bimport\s*\(|\beval\s*\(|\bnew\s+Function\b|\bresolveOccurrenceReading\b|\bprojectSurvivingRevlog\b/u);
});

test('NIGHT-102PR RED ON BASE: sentence-practice.mjs statically forwards identityContract and learnerProjectionContract from ./modules/learning-core.mjs with zero duplicate logic', () => {
  execFileSync(process.execPath, ['--check', PRACTICE_PATH], { stdio: 'pipe' });
  const practice = stripComments(readSource(PRACTICE_PATH));

  for (const name of ['identityContract', 'learnerProjectionContract']) {
    const directReExport = new RegExp(
      `export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*['"]\\.\\/modules\\/learning-core\\.mjs['"]`,
      'u',
    );
    const importedFromCore = new RegExp(
      `import\\s*\\{[^}]*\\b${name}\\b[^}]*\\}\\s*from\\s*['"]\\.\\/modules\\/learning-core\\.mjs['"]`,
      'u',
    );
    const reExportedLocally = new RegExp(
      `export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`,
      'u',
    );
    assert.ok(
      directReExport.test(practice) || (importedFromCore.test(practice) && reExportedLocally.test(practice)),
      `sentence-practice.mjs must statically forward ${name} from ./modules/learning-core.mjs`,
    );
  }

  // Must NOT import loose contracts directly, must NOT define duplicate implementations, must NOT dynamically import
  assert.doesNotMatch(
    practice,
    /from\s+['"][^'"]*contracts\//u,
    'sentence-practice.mjs must load contracts only through bundled ./modules/learning-core.mjs, never loose contracts/ paths',
  );
  assert.doesNotMatch(
    practice,
    /\bfunction\s+(resolveOccurrenceReading|projectSurvivingRevlog)\b|\bconst\s+(identityContract|learnerProjectionContract)\s*=/u,
    'sentence-practice.mjs must not define duplicate local contract implementations or wrappers',
  );
  assert.doesNotMatch(
    practice,
    /\bimport\s*\(|\beval\s*\(|\bnew\s+Function\b/u,
    'sentence-practice.mjs must not use dynamic import or eval',
  );
});

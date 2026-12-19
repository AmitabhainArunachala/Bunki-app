#!/usr/bin/env node
/**
 * Exact-set CI runner for quarantined parity specs (`test/quarantine.json`).
 *
 * Guarantees:
 *   1. `verifierSha256` in `test/quarantine.json` matches the live verifier file.
 *   2. `Object.keys(entries)` matches `expectedFailingIds` 1:1 (no extra/stale
 *      or missing entry metadata).
 *   3. `honestlyPassingOnBase` is strictly sorted, deduplicated, and disjoint
 *      from `expectedFailingIds`.
 *   4. Zero tests were skipped (`skipped === 0`) and zero tests threw non-assertion
 *      harness/runtime errors (`errored === 0`, zero `status === 'error'` rows).
 *   5. Executed IDs equal the exact disjoint union of `expectedFailingIds` and
 *      `honestlyPassingOnBase`, every baseline-passing ID passed, and
 *      `sorted(actualFailingIds)` === `sorted(expectedFailingIds)`.
 *
 * Usage:
 *   node scripts/ci/verify-quarantine.mjs [--quarantine <path>] [--json]
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');

export const RETIRED_VERIFIER_SHA256 =
  '964123e08d6e13b861aac5e78b1ece549491f114ff35f24618e73643f6c809ee';

export const RETIRED_EXPECTED_PARITY_IDS = Object.freeze([
  'lj-01-unstarted-capture-rests-retained-schedule',
  'lj-02-tray-start-promotes-unstarted-row',
  'lj-03-reader-save-defaults-unstarted',
  'lj-04-reader-separate-save-and-start',
  'lj-05-tutor-cards-require-confirmation',
  'lj-06-tutor-proposal-clears-on-leave-and-recovers',
  'lj-07-guided-followups-save-without-starting',
  'lj-08-guided-explicit-start-announces-review-started',
  'lj-09-assessment-followups-saved-unstarted',
  'lj-10-undo-restores-removed-card-identity-and-state',
  'lj-11-private-host-undo-unstarted-save-zero-debt',
  'lj-12-lesson-end-starts-previously-saved-word',
  'lj-13-tutor-reading-starts-previously-saved-word',
  'lj-14-reading-check-miss-saves-without-starting',
]);

/** Pure validator for the retired-quarantine parity report (exported for synthetic negative-control unit tests). */
export function validateRetiredParityReport(report, exitStatus = 0) {
  const results = Array.isArray(report?.results) ? report.results : null;
  const expectedIds = sortedUnique(RETIRED_EXPECTED_PARITY_IDS);
  const observedIds = results ? results.map((r) => r?.id) : [];
  const uniqueObservedIds = results
    ? sortedUnique(observedIds.filter((v) => typeof v === 'string'))
    : [];
  const duplicateIds = results ? observedIds.length !== uniqueObservedIds.length : true;
  const missingIds = expectedIds.filter((id) => !uniqueObservedIds.includes(id));
  const unexpectedIds = uniqueObservedIds.filter((id) => !expectedIds.includes(id));
  const nonPassing = results
    ? results
        .filter((r) => r?.status !== 'pass')
        .map((r) => ({ id: r?.id, status: r?.status, detail: r?.detail }))
    : [];
  const ok =
    exitStatus === 0 &&
    Boolean(results) &&
    report.total === expectedIds.length &&
    report.passed === expectedIds.length &&
    report.failed === 0 &&
    report.errored === 0 &&
    report.skipped === 0 &&
    !duplicateIds &&
    missingIds.length === 0 &&
    unexpectedIds.length === 0 &&
    nonPassing.length === 0;
  return {
    ok,
    expectedIds,
    details: {
      expectedCount: expectedIds.length,
      observedTotal: report?.total,
      observedPassed: report?.passed,
      observedFailed: report?.failed,
      observedErrored: report?.errored,
      observedSkipped: report?.skipped,
      duplicateIds,
      missingIds,
      unexpectedIds,
      nonPassing,
    },
  };
}

function parseArgs(argv) {
  let quarantinePath = resolve(REPO_ROOT, 'test/quarantine.json');
  let explicitPath = false;
  let verifierOverride = null;
  let jsonMode = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      jsonMode = true;
    } else if (arg === '--quarantine') {
      const next = argv[i + 1];
      if (!next) throw new Error('--quarantine requires a file path');
      quarantinePath = isAbsolute(next) ? next : resolve(process.cwd(), next);
      explicitPath = true;
      i += 1;
    } else if (arg === '--verifier') {
      const next = argv[i + 1];
      if (!next) throw new Error('--verifier requires a file path');
      verifierOverride = isAbsolute(next) ? next : resolve(process.cwd(), next);
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { quarantinePath, explicitPath, verifierOverride, jsonMode };
}

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function sortedUnique(list) {
  return [...new Set(list)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function isStrictlySortedUniqueStrings(arr) {
  if (!Array.isArray(arr)) return false;
  if (arr.some((v) => typeof v !== 'string' || v.trim().length === 0)) return false;
  const sorted = sortedUnique(arr);
  return sorted.length === arr.length && sorted.every((v, idx) => v === arr[idx]);
}

function fail(message, details = null, jsonMode = false) {
  if (jsonMode) {
    process.stdout.write(
      `${JSON.stringify({ status: 'FAIL', error: message, details }, null, 2)}\n`,
    );
  } else {
    console.error(`[quarantine:FAIL] ${message}`);
    if (details) console.error(JSON.stringify(details, null, 2));
  }
  process.exit(1);
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    fail(error.message);
  }

  if (!opts.explicitPath && !existsSync(opts.quarantinePath)) {
    const verifierRel = 'prototypes/corridor/tools/verify-learner-journey-parity.mjs';
    const canonicalVerifierPath = resolve(REPO_ROOT, verifierRel);
    const verifierPath = opts.verifierOverride || canonicalVerifierPath;
    if (!existsSync(verifierPath)) {
      fail(`Retired quarantine verifier missing at ${verifierPath}`, null, opts.jsonMode);
    }
    // Canonical CLI path ALWAYS pins the fixed RETIRED_VERIFIER_SHA256 with ZERO override!
    const actualVerifierSha = sha256File(verifierPath);
    if (actualVerifierSha !== RETIRED_VERIFIER_SHA256) {
      fail(
        `verifierSha256 mismatch on retired quarantine path: expected ${RETIRED_VERIFIER_SHA256}, got ${actualVerifierSha}.`,
        { verifierPath, expected: RETIRED_VERIFIER_SHA256, actual: actualVerifierSha },
        opts.jsonMode,
      );
    }
    const run = spawnSync(process.execPath, [verifierPath, '--json'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    });
    if (run.error) fail(`Failed to execute verifier: ${run.error.message}`, null, opts.jsonMode);
    let report;
    try {
      report = JSON.parse(run.stdout);
    } catch (error) {
      fail(
        `Verifier did not emit valid JSON: ${error.message}`,
        { stdout: run.stdout, stderr: run.stderr },
        opts.jsonMode,
      );
    }
    const check = validateRetiredParityReport(report, run.status);
    if (!check.ok) {
      fail(
        `test/quarantine.json is retired, so all ${check.expectedIds.length}/${check.expectedIds.length} exact learner-journey parity IDs must pass (zero vacuous/missing/failed cases)`,
        check.details,
        opts.jsonMode,
      );
    }
    const out = {
      status: 'PASS',
      quarantineRetired: true,
      verifier: verifierRel,
      verifierSha256: actualVerifierSha,
      total: report.total,
      passed: report.passed,
      expectedIds: check.expectedIds,
      quarantinedExpectedFailures: 0,
      errored: 0,
      skipped: 0,
    };
    if (opts.jsonMode) process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
    else
      console.log(
        `[quarantine:PASS] Quarantine retired (${out.passed}/${out.total} parity checks passing, 0 quarantined)`,
      );
    return;
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(opts.quarantinePath, 'utf8'));
  } catch (error) {
    fail(
      `Failed to read quarantine manifest at ${opts.quarantinePath}: ${error.message}`,
      null,
      opts.jsonMode,
    );
  }

  if (manifest?.schemaVersion !== 1) {
    fail(`Unsupported quarantine schemaVersion: ${manifest?.schemaVersion}`, null, opts.jsonMode);
  }
  for (const field of [
    'ownerPr',
    'deleteInPr',
    'sourceBranch',
    'sourceHeadSha',
    'verifier',
    'verifierSha256',
  ]) {
    if (typeof manifest[field] !== 'string' || manifest[field].trim().length === 0) {
      fail(`Missing or invalid required manifest field: ${field}`, null, opts.jsonMode);
    }
  }

  if (!Array.isArray(manifest.expectedFailingIds) || manifest.expectedFailingIds.length === 0) {
    fail(
      'expectedFailingIds must be a non-empty sorted array (delete test/quarantine.json once all cases pass)',
      null,
      opts.jsonMode,
    );
  }
  if (!isStrictlySortedUniqueStrings(manifest.expectedFailingIds)) {
    fail(
      'expectedFailingIds must be strictly sorted non-empty unique strings',
      {
        provided: manifest.expectedFailingIds,
        expectedSorted: sortedUnique(manifest.expectedFailingIds),
      },
      opts.jsonMode,
    );
  }
  const expectedSorted = manifest.expectedFailingIds;

  if (!isStrictlySortedUniqueStrings(manifest.honestlyPassingOnBase)) {
    fail(
      'honestlyPassingOnBase must be a strictly sorted array of unique non-empty strings',
      { provided: manifest.honestlyPassingOnBase },
      opts.jsonMode,
    );
  }
  const expectedPassingSorted = manifest.honestlyPassingOnBase;

  const expectedFailSet = new Set(expectedSorted);
  const overlap = expectedPassingSorted.filter((id) => expectedFailSet.has(id));
  if (overlap.length > 0) {
    fail(
      'expectedFailingIds and honestlyPassingOnBase must be disjoint',
      { overlap },
      opts.jsonMode,
    );
  }

  if (
    !manifest.entries ||
    typeof manifest.entries !== 'object' ||
    Array.isArray(manifest.entries)
  ) {
    fail(
      'entries object with per-ID rationale and source commit SHA is required',
      null,
      opts.jsonMode,
    );
  }
  const entryKeysSorted = sortedUnique(Object.keys(manifest.entries));
  const extraEntryKeys = entryKeysSorted.filter((id) => !expectedFailSet.has(id));
  const missingEntryKeys = expectedSorted.filter((id) => !Object.hasOwn(manifest.entries, id));
  if (extraEntryKeys.length > 0 || missingEntryKeys.length > 0) {
    fail(
      'Object.keys(manifest.entries) must match manifest.expectedFailingIds 1:1',
      { extraEntryKeys, missingEntryKeys },
      opts.jsonMode,
    );
  }
  for (const id of expectedSorted) {
    const entry = manifest.entries[id];
    if (
      !entry ||
      typeof entry.rationale !== 'string' ||
      entry.rationale.trim().length === 0 ||
      typeof entry.commit !== 'string' ||
      !/^[a-f0-9]{40}$/u.test(entry.commit)
    ) {
      fail(`Invalid or missing quarantine entry metadata for ${id}`, { entry }, opts.jsonMode);
    }
  }

  const verifierPath = resolve(REPO_ROOT, manifest.verifier);
  let actualVerifierSha256;
  try {
    actualVerifierSha256 = sha256File(verifierPath);
  } catch (error) {
    fail(`Verifier file unreadable at ${verifierPath}: ${error.message}`, null, opts.jsonMode);
  }
  if (actualVerifierSha256 !== manifest.verifierSha256) {
    fail(
      'verifierSha256 mismatch — verifier changed without updating test/quarantine.json',
      {
        expected: manifest.verifierSha256,
        actual: actualVerifierSha256,
        verifier: manifest.verifier,
      },
      opts.jsonMode,
    );
  }

  const run = spawnSync(process.execPath, [verifierPath, '--json'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (run.error) {
    fail(`Failed to execute verifier: ${run.error.message}`, null, opts.jsonMode);
  }
  if (run.status !== 0 && run.status !== 1) {
    fail(
      `Verifier exited with unexpected status ${run.status}`,
      { stderr: run.stderr },
      opts.jsonMode,
    );
  }

  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch (error) {
    fail(
      `Verifier did not emit valid JSON: ${error.message}`,
      { stdout: run.stdout, stderr: run.stderr },
      opts.jsonMode,
    );
  }

  if (!Array.isArray(report?.results) || report.total !== report.results.length) {
    fail('Malformed verifier JSON report (results/total mismatch)', { report }, opts.jsonMode);
  }
  if (report.skipped !== 0) {
    fail(
      `Quarantine runner forbids skipped tests (skipped=${report.skipped})`,
      { report },
      opts.jsonMode,
    );
  }

  const erroredRows = report.results.filter((r) => r.status === 'error');
  const unknownStatusRows = report.results.filter(
    (r) => r.status !== 'pass' && r.status !== 'fail' && r.status !== 'error',
  );
  if (report.errored !== 0 || erroredRows.length > 0 || unknownStatusRows.length > 0) {
    fail(
      'Verifier reported harness/runtime errors (only genuine AssertionError failures may be quarantined)',
      {
        erroredCount: report.errored,
        erroredRows,
        unknownStatusRows,
      },
      opts.jsonMode,
    );
  }

  const executedIds = report.results.map((r) => r.id);
  const executedSet = new Set(executedIds);
  if (executedSet.size !== executedIds.length) {
    fail('Duplicate test case IDs reported by verifier', { executedIds }, opts.jsonMode);
  }

  const manifestUnion = sortedUnique([...expectedSorted, ...expectedPassingSorted]);
  const executedSorted = sortedUnique(executedIds);
  const missingFromExecution = manifestUnion.filter((id) => !executedSet.has(id));
  const manifestUnionSet = new Set(manifestUnion);
  const uncatalogedExecutedIds = executedSorted.filter((id) => !manifestUnionSet.has(id));
  if (missingFromExecution.length > 0 || uncatalogedExecutedIds.length > 0) {
    fail(
      'Executed test IDs must equal exact disjoint union of expectedFailingIds and honestlyPassingOnBase',
      {
        missingFromExecution,
        uncatalogedExecutedIds,
        manifestUnion,
        executedSorted,
      },
      opts.jsonMode,
    );
  }

  const actualPassingIds = sortedUnique(
    report.results.filter((r) => r.status === 'pass').map((r) => r.id),
  );
  const actualFailingIds = sortedUnique(
    report.results.filter((r) => r.status === 'fail').map((r) => r.id),
  );
  const actualFailSet = new Set(actualFailingIds);
  const actualPassSet = new Set(actualPassingIds);

  const unexpectedFailures = actualFailingIds.filter((id) => !expectedFailSet.has(id));
  const unexpectedPasses = expectedSorted.filter((id) => !actualFailSet.has(id));
  const regressedBaselinePasses = expectedPassingSorted.filter((id) => !actualPassSet.has(id));

  if (
    unexpectedFailures.length > 0 ||
    unexpectedPasses.length > 0 ||
    regressedBaselinePasses.length > 0
  ) {
    fail(
      'Exact-set quarantine mismatch',
      {
        unexpectedFailures,
        unexpectedPasses,
        regressedBaselinePasses,
        expectedFailingIds: expectedSorted,
        actualFailingIds,
        expectedPassingIds: expectedPassingSorted,
        actualPassingIds,
      },
      opts.jsonMode,
    );
  }

  const out = {
    status: 'PASS',
    exactSetMatch: true,
    ownerPr: manifest.ownerPr,
    deleteInPr: manifest.deleteInPr,
    verifier: manifest.verifier,
    verifierSha256: actualVerifierSha256,
    total: report.total,
    passed: actualPassingIds.length,
    quarantinedExpectedFailures: actualFailingIds.length,
    errored: 0,
    skipped: 0,
    passingIds: actualPassingIds,
    expectedFailingIds: expectedSorted,
  };

  if (opts.jsonMode) {
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  } else {
    console.log(
      `[quarantine:PASS] Exact-set match (${out.passed} passing, ${out.quarantinedExpectedFailures} expected quarantined failures, 0 errored, 0 skipped, 0 dead IDs; owner=${out.ownerPr})`,
    );
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();

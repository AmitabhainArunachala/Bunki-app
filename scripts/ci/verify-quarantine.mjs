#!/usr/bin/env node
/**
 * Exact-set CI runner for quarantined parity specs (`test/quarantine.json`).
 *
 * Guarantees:
 *   1. `verifierSha256` in `test/quarantine.json` matches the live verifier file.
 *   2. Every ID listed in `expectedFailingIds` actually ran (zero dead entries)
 *      and zero tests were skipped.
 *   3. `sorted(actualFailingIds)` === `sorted(expectedFailingIds)` (exact set
 *      equality): exits 1 loudly if ANY new failure appears OR if a quarantined
 *      case starts passing before `deleteInPr` removes `test/quarantine.json`.
 *
 * Usage:
 *   node scripts/ci/verify-quarantine.mjs [--quarantine <path>] [--json]
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '../..');

function parseArgs(argv) {
  let quarantinePath = resolve(REPO_ROOT, 'test/quarantine.json');
  let jsonMode = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      jsonMode = true;
    } else if (arg === '--quarantine') {
      const next = argv[i + 1];
      if (!next) throw new Error('--quarantine requires a file path');
      quarantinePath = isAbsolute(next) ? next : resolve(process.cwd(), next);
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return { quarantinePath, jsonMode };
}

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function sortedUnique(list) {
  return [...new Set(list)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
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

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(opts.quarantinePath, 'utf8'));
  } catch (error) {
    fail(`Failed to read quarantine manifest at ${opts.quarantinePath}: ${error.message}`, null, opts.jsonMode);
  }

  if (manifest?.schemaVersion !== 1) {
    fail(`Unsupported quarantine schemaVersion: ${manifest?.schemaVersion}`, null, opts.jsonMode);
  }
  for (const field of ['ownerPr', 'deleteInPr', 'sourceBranch', 'sourceHeadSha', 'verifier', 'verifierSha256']) {
    if (typeof manifest[field] !== 'string' || manifest[field].trim().length === 0) {
      fail(`Missing or invalid required manifest field: ${field}`, null, opts.jsonMode);
    }
  }
  if (!Array.isArray(manifest.expectedFailingIds) || manifest.expectedFailingIds.length === 0) {
    fail('expectedFailingIds must be a non-empty sorted array (delete test/quarantine.json once all cases pass)', null, opts.jsonMode);
  }
  const expectedSorted = sortedUnique(manifest.expectedFailingIds);
  if (
    expectedSorted.length !== manifest.expectedFailingIds.length ||
    expectedSorted.some((id, idx) => id !== manifest.expectedFailingIds[idx])
  ) {
    fail('expectedFailingIds must be strictly sorted with no duplicates', {
      provided: manifest.expectedFailingIds,
      expectedSorted,
    }, opts.jsonMode);
  }
  if (!manifest.entries || typeof manifest.entries !== 'object') {
    fail('entries object with per-ID rationale and source commit SHA is required', null, opts.jsonMode);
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
    fail('verifierSha256 mismatch — verifier changed without updating test/quarantine.json', {
      expected: manifest.verifierSha256,
      actual: actualVerifierSha256,
      verifier: manifest.verifier,
    }, opts.jsonMode);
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
    fail(`Verifier exited with unexpected status ${run.status}`, { stderr: run.stderr }, opts.jsonMode);
  }

  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch (error) {
    fail(`Verifier did not emit valid JSON: ${error.message}`, { stdout: run.stdout, stderr: run.stderr }, opts.jsonMode);
  }

  if (!Array.isArray(report?.results) || report.total !== report.results.length) {
    fail('Malformed verifier JSON report (results/total mismatch)', { report }, opts.jsonMode);
  }
  if (report.skipped !== 0) {
    fail(`Quarantine runner forbids skipped tests (skipped=${report.skipped})`, { report }, opts.jsonMode);
  }

  const executedIds = report.results.map((r) => r.id);
  const executedSet = new Set(executedIds);
  if (executedSet.size !== executedIds.length) {
    fail('Duplicate test case IDs reported by verifier', { executedIds }, opts.jsonMode);
  }

  const deadQuarantineIds = expectedSorted.filter((id) => !executedSet.has(id));
  if (deadQuarantineIds.length > 0) {
    fail('Dead/stale quarantine IDs that were never executed by verifier', { deadQuarantineIds }, opts.jsonMode);
  }

  const actualPassingIds = sortedUnique(report.results.filter((r) => r.status === 'pass').map((r) => r.id));
  const actualFailingIds = sortedUnique(report.results.filter((r) => r.status === 'fail').map((r) => r.id));
  const expectedSet = new Set(expectedSorted);
  const actualFailSet = new Set(actualFailingIds);

  const unexpectedFailures = actualFailingIds.filter((id) => !expectedSet.has(id));
  const unexpectedPasses = expectedSorted.filter((id) => !actualFailSet.has(id));

  if (unexpectedFailures.length > 0 || unexpectedPasses.length > 0) {
    fail('Exact-set quarantine mismatch', {
      unexpectedFailures,
      unexpectedPasses,
      expectedFailingIds: expectedSorted,
      actualFailingIds,
      actualPassingIds,
    }, opts.jsonMode);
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
    skipped: 0,
    passingIds: actualPassingIds,
    expectedFailingIds: expectedSorted,
  };

  if (opts.jsonMode) {
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  } else {
    console.log(
      `[quarantine:PASS] Exact-set match (${out.passed} passing, ${out.quarantinedExpectedFailures} expected quarantined failures, 0 skipped, 0 dead IDs; owner=${out.ownerPr})`,
    );
  }
}

main();

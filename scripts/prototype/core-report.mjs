// Each part of next / core must account for its own share of the reviewed Vitest files.
// These exceptions are specific to the hosted runners. Full release receipts still require zero skips.
import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import {
  frameworkGateRoster,
  requireFrameworkFiles,
  rootRelativePath,
} from '../ci/framework-rosters.mjs';
import { digest, exactIds } from '../ci/verification-admission.mjs';
import { VitestResults } from '../ci/vitest-receipt-reporter.mjs';
import { PARTS, parts } from './core-sequencer.mjs';

const exceptions = JSON.parse(
  readFileSync(new URL('./core-exceptions.json', import.meta.url), 'utf8'),
);

export default class CoreReporter extends VitestResults {
  onInit({ version, config }) {
    // Sharding is the only permitted filter. The verifier checks both the selected
    // part and its exact files independently of Vitest.
    const { shard, ...filters } = config;
    super.onInit({ version, config: filters });
    // A planted fault runs only the walks that catch it, so such a run stands for nothing here.
    if (process.env.SKY_PLANT) this.receipt.filtered = true;
    this.receipt.kind = 'bunki-core-shard';
    this.receipt.shard = shard;
  }

  onTestRunEnd(...args) {
    super.onTestRunEnd(...args);
    this.receipt.completedAt = new Date().toISOString();
    writeFileSync(join(process.env.CORE_OUT, 'unit.json'), JSON.stringify(this.receipt, null, 2));
  }
}

export function verifyCoreReport(report, expected, root = process.cwd()) {
  assert.equal(report.kind, 'bunki-core-shard');
  assert.equal(report.filtered, false, 'Filtered Vitest run');
  assert.deepEqual(report.errors, [], 'Vitest did not finish successfully');
  // Vitest 4 calls onTestRunStart before the sequencer selects this shard. Verify
  // the full schedule there and the shard alone for file, collection and result events.
  const roster = frameworkGateRoster('vitest');
  requireFrameworkFiles(report, {
    root,
    universe: roster.universe,
    scheduledFiles: roster.files,
    files: expected,
  });
  const tests = new Map(report.collected.map((t) => [t.id, t]));
  exactIds(
    [...tests.keys()],
    report.completed.map((t) => t.id),
    'Vitest tests in this part',
  );
  // A passing test cannot free up its exception for another test in the same file.
  const allowed = new Map();
  for (const { path, sha256 } of report.files) {
    assert.equal(sha256, digest(readFileSync(path)), `Test file changed during run: ${path}`);
    const cases = exceptions[rootRelativePath(root, path)];
    allowed.set(path, { skipped: new Set(cases?.skipped), todo: new Set(cases?.todo) });
  }
  const totals = { passed: 0, skipped: 0, todo: 0 };
  for (const { id, status, retry, expectedFailure } of report.completed) {
    const { file, name } = tests.get(id);
    const label = `${file} — ${name}`;
    assert.equal(retry, 0, `Retried test: ${label}`);
    assert.equal(expectedFailure, false, `Expected failure: ${label}`);
    assert(Object.hasOwn(totals, status), `${label} is ${status}`);
    totals[status]++;
    if (status === 'passed') continue;
    assert(
      allowed.get(file)[status].delete(name),
      `${label} is ${status} without a unique exception`,
    );
  }
  return totals;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [part, path] = process.argv.slice(2);
  assert.match(part, /^[1-9]\d*$/u);
  assert(Number(part) <= PARTS, `There is no part ${part} of ${PARTS}`);
  const expected = parts(frameworkGateRoster('vitest').files, PARTS)[Number(part) - 1];
  const report = JSON.parse(readFileSync(path, 'utf8'));
  assert.deepEqual(report.shard, { index: Number(part), count: PARTS }, 'Wrong Vitest shard');
  const { passed, skipped, todo } = verifyCoreReport(report, expected);
  const line = `Unit tests ${part}/${PARTS} — ${expected.length} files, ${passed} passed, ${skipped} skipped, ${todo} todo`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n');
}

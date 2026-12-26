// The split of the unit tests over the parts of `next / core`: whatever the times say, every file
// runs in exactly one part, and the workflow asks for every part there is.
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { fileEvidence } from '../scripts/ci/framework-receipt.mjs';
import { frameworkGateRoster } from '../scripts/ci/framework-rosters.mjs';
import { verifyCoreReport } from '../scripts/prototype/core-report.mjs';
import { parts, ranked } from '../scripts/prototype/core-sequencer.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const TIMES = JSON.parse(read('scripts/prototype/core-test-times.json'));
const NAMES = [...Object.keys(TIMES.seconds), 'tools/new-one.test.mjs', 'tools/new-two.test.mjs'];

describe('the parts of next / core', () => {
  it.each([1, 2, 3, 4, 5])('split into %i, every file runs once', (count) => {
    const split = parts(NAMES, count);
    expect(split).toHaveLength(count);
    expect(split.flat().sort()).toEqual([...NAMES].sort());
  });

  it('keeps the files that measure real seconds together on the last part, and nothing else', () => {
    expect(TIMES.quiet.length).toBeGreaterThan(0);
    expect(parts(NAMES, 4)[3].sort()).toEqual([...TIMES.quiet].sort());
  });

  it('names only quiet files that exist', () => {
    for (const name of TIMES.quiet) expect(() => read(name), name).not.toThrow();
  });

  it('gives a file it has no time for a place', () => {
    const order = ranked(['tools/new-one.test.mjs', TIMES.quiet[0]]);
    expect(order.find((f) => f.name === 'tools/new-one.test.mjs')).toMatchObject({ known: false });
  });

  it('is asked for in full by the workflow', () => {
    const workflow = read('.github/workflows/next-core.yml');
    const listed = [...workflow.matchAll(/^ +- part: (\d+)$/gmu)].map((m) => Number(m[1]));
    expect(listed).toEqual([1, 2, 3, 4]);
    expect(workflow).toContain('--shard="$PART/4"');
    expect(workflow).toContain('name: next / core\n');
    const { jobs } = parse(workflow);
    const unit = jobs.part.steps.find((step) => step.run?.includes('--shard='));
    expect(unit.run).toContain('--reporter=./scripts/prototype/core-report.mjs');
    expect(unit.run).toContain(
      'node scripts/prototype/core-report.mjs "$PART" "$CORE_OUT/unit.json"',
    );
    expect(jobs.core.needs).toEqual(['part', 'walls']);
    expect(jobs.core.if).toBe('${{ always() }}');
  });

  it('checks the same clean build before and after every unit part and both learner walks', () => {
    const { jobs } = parse(read('.github/workflows/next-core.yml'));
    const steps = jobs.part.steps;
    const verify =
      'scripts/verify-release-gates.mjs --verify-artifact "$KAIRO_SITE_DIR" --require-clean';
    const checks = steps.filter((step) => step.run?.includes(verify));
    expect(checks).toHaveLength(2);
    const [build, after] = checks;
    expect(build.id).toBe('build');
    expect(build.run).toContain('KAIRO_VERIFIED_ARTIFACT_SHA256=$digest');
    expect(after.if).toBe("${{ !cancelled() && steps.build.outcome == 'success' }}");
    expect(after['continue-on-error']).toBeUndefined();
    expect(after.run).toContain(
      'test "$(jq -er .artifactSha256 "$CORE_OUT/artifact-after.json")" = "$KAIRO_VERIFIED_ARTIFACT_SHA256"',
    );
    const runs = steps
      .slice(steps.indexOf(build) + 1, steps.indexOf(after))
      .map((step) => step.run)
      .join('\n');
    for (const command of [
      '--shard=',
      'learner-walk.mjs --engine chromium',
      'learner-walk.mjs --engine webkit',
      'scripts/ci/smoke.sh',
    ])
      expect(runs).toContain(command);
  });

  it('checks the release plan and runs the proof contracts on next without allowing skipped tests', () => {
    const { jobs } = parse(read('.github/workflows/next-core.yml'));
    const required = jobs.walls.steps.filter((step) => !step['continue-on-error']);
    expect(required.some((step) => step.run?.includes('battery.mjs plan --scope full'))).toBe(true);
    const suite = required.find((step) => step.run?.includes('run-node-suite.mjs'));
    const setup = required.slice(0, required.indexOf(suite));
    expect(setup.some((step) => step.run?.includes('python3 -m pip install pytest=='))).toBe(true);
    expect(suite.run.split(' -- ')[1].trim().split(/\s+/u)).toEqual(
      expect.arrayContaining([
        'scripts/release/release.test.mjs',
        'scripts/ci/receipts.test.mjs',
        'scripts/ci/ledger.test.mjs',
        'scripts/ci/verification-admission.test.mjs',
        'scripts/ci/gate-evidence.test.mjs',
      ]),
    );
  });
});

describe('the results of each part', () => {
  const name = 'tools/core-sequencer.test.mjs';
  const sky = 'tools/sky-search-enter.test.mjs';
  function report(path, ...statuses) {
    const file = fileURLToPath(new URL(`../${path}`, import.meta.url));
    return {
      kind: 'bunki-core-shard',
      filtered: false,
      errors: [],
      scheduledFiles: frameworkGateRoster('vitest').files.map((path) =>
        fileURLToPath(new URL(`../${path}`, import.meta.url)),
      ),
      files: [fileEvidence(file)],
      collected: statuses.map((_, id) => ({ file, id, name: `case ${id}` })),
      completed: statuses.map((status, id) => ({ id, status, retry: 0, expectedFailure: false })),
    };
  }

  it('checks actual files against the expected part, including repeats and omissions', () => {
    const result = report(name, 'passed');
    expect(verifyCoreReport(result, [name])).toEqual({ passed: 1, skipped: 0, todo: 0 });
    expect(() => verifyCoreReport(result, [sky])).toThrow(/missing or extra/u);
    expect(() => verifyCoreReport(result, [name, sky])).toThrow(/missing or extra/u);
    result.files.push(result.files[0]);
    expect(() => verifyCoreReport(result, [name])).toThrow(/duplicate/u);
  });

  it.each(['failed', 'pending', 'skipped', 'todo'])('refuses a new %s result', (status) => {
    expect(() => verifyCoreReport(report(name, 'passed', status), [name])).toThrow(status);
  });

  it('allows fewer hardware skips but never a whole skipped file or a larger count', () => {
    const { skipped } = JSON.parse(read('scripts/prototype/core-exceptions.json'))[sky];
    expect(skipped).toHaveLength(5);
    const one = report(sky, 'passed', 'skipped');
    one.collected[1].name = skipped[0];
    expect(verifyCoreReport(one, [sky]).skipped).toBe(1);
    expect(() => verifyCoreReport(report(sky, 'skipped'), [sky])).toThrow(/No completed passing/u);
    const extra = report(sky, 'passed', ...Array(6).fill('skipped'));
    extra.collected.slice(1).forEach((row, i) => (row.name = skipped[i % skipped.length]));
    expect(() => verifyCoreReport(extra, [sky])).toThrow(/unique exception/u);
    one.collected[1].name = 'unreviewed replacement';
    expect(() => verifyCoreReport(one, [sky])).toThrow(/unreviewed replacement/u);
  });

  it('refuses filters, missing or repeated tests, changed files and runner errors', () => {
    const result = report(name, 'passed', 'passed');
    const check = (fields) => () => verifyCoreReport({ ...result, ...fields }, [name]);
    expect(check({ scheduledFiles: [result.files[0].path] })).toThrow(/scheduled files/u);
    expect(check({ filtered: true })).toThrow(/Filtered/u);
    expect(check({ errors: ['interrupted'] })).toThrow(/finish/u);
    expect(check({ completed: result.completed.slice(1) })).toThrow(/missing or extra/u);
    expect(check({ completed: [result.completed[0], result.completed[0]] })).toThrow(/duplicate/u);
    result.files[0].sha256 = 'changed';
    expect(check({})).toThrow(/file changed/u);
  });

  it('refuses passes that required a retry or expected a failure', () => {
    const result = report(name, 'passed');
    result.completed[0].expectedFailure = true;
    expect(() => verifyCoreReport(result, [name])).toThrow(/Expected failure/u);
    result.completed[0].expectedFailure = false;
    result.completed[0].retry = 1;
    expect(() => verifyCoreReport(result, [name])).toThrow(/Retried/u);
  });
});

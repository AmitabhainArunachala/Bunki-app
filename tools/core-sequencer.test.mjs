// The split of the unit tests over the parts of `next / core`: whatever the times say, every file
// runs in exactly one part, and the workflow asks for every part there is.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { fileEvidence } from '../scripts/ci/framework-receipt.mjs';
import { frameworkGateRoster } from '../scripts/ci/framework-rosters.mjs';
import CoreReporter, { verifyCoreReport } from '../scripts/prototype/core-report.mjs';
import { PARTS, parts, quietParts, ranked } from '../scripts/prototype/core-sequencer.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const TIMES = JSON.parse(read('scripts/prototype/core-test-times.json'));
const NAMES = [...Object.keys(TIMES.seconds), 'tools/new-one.test.mjs', 'tools/new-two.test.mjs'];

describe('the parts of next / core', () => {
  it.each([1, 2, 3, 4, 5, 12, PARTS, 20])('split into %i, every file runs once', (count) => {
    const split = parts(NAMES, count);
    expect(split).toHaveLength(count);
    expect(split.flat().sort()).toEqual([...NAMES].sort());
  });

  it('keeps the files that measure real seconds on the last parts, and nothing else', () => {
    expect(TIMES.quiet.length).toBeGreaterThan(0);
    for (const count of [4, PARTS]) {
      const quiet = parts(NAMES, count).slice(count - quietParts(count));
      expect(quiet.flat().sort()).toEqual([...TIMES.quiet].sort());
    }
  });

  it('runs the reviewed files of the release on sixteen parts, each once and no part empty', () => {
    const { files } = frameworkGateRoster('vitest');
    const split = parts(files, PARTS);
    expect(split.flat().sort()).toEqual([...files].sort());
    for (const part of split) expect(part.length).toBeGreaterThan(0);
  });

  it('names only quiet files that exist', () => {
    for (const name of TIMES.quiet) expect(() => read(name), name).not.toThrow();
  });

  it('gives a file it has no time for a place', () => {
    const order = ranked(['tools/new-one.test.mjs', TIMES.quiet[0]]);
    expect(order.find((f) => f.name === 'tools/new-one.test.mjs')).toMatchObject({ known: false });
  });

  it('runs all Node contracts in a separate job against the same verified site', async () => {
    const { jobs } = parse(read('.github/workflows/next-core.yml'));
    const contracts = jobs.contracts;
    expect(contracts?.name).toBe('next / core · Node contracts');
    expect(contracts.needs).toBeUndefined();
    expect(contracts.if).toBeUndefined();
    expect(contracts['continue-on-error']).toBeUndefined();
    const [folders, checkout, setup, build, run, upload] = contracts.steps;
    expect(folders).toEqual(jobs.part.steps[0]);
    expect(checkout).toEqual(jobs.part.steps[1]);
    expect(setup).toEqual({
      uses: './.github/actions/ci-setup',
      with: { browsers: 'chromium webkit', python: 'true', corpus: 'true' },
    });
    expect(build).toEqual(jobs.part.steps[3]);
    expect(build.run).toContain('--verify-artifact "$KAIRO_SITE_DIR" --require-clean');
    expect(run).toEqual({
      name: 'Run every Node contract',
      run: 'node scripts/prototype/node-contracts.mjs',
    });
    expect(upload.with.path).toContain('/ci-contracts/node-suite.json');
    const { supplementalGates } = await import('../scripts/ci/supplemental.mjs');
    const { nodeContractInvocation } = await import('../scripts/prototype/node-contracts.mjs');
    const gate = supplementalGates('out').find(({ name }) => name === 'ci-contracts');
    const { command, args } = nodeContractInvocation('out');
    expect(command).toEqual(gate.command);
    expect(gate.args[0]).toBe('--test');
    expect(gate.args.length).toBeGreaterThan(1);
    expect(args).toEqual([
      'scripts/ci/run-node-suite.mjs',
      '--out',
      'out/ci-contracts/node-suite.json',
      '--',
      ...gate.args.slice(1),
    ]);
  });

  it('runs every verifier `npm test` starts with, each whether or not another one broke', () => {
    const { jobs } = parse(read('.github/workflows/next-core.yml'));
    const commands = JSON.parse(read('package.json')).scripts.test.split(' && ');
    expect(commands.pop()).toBe('vitest run');
    const own = jobs.part.steps.filter((step) => step.if?.includes("matrix.part == 'verifiers'"));
    expect(own.map((step) => step.run.slice(step.run.indexOf('node ')).trimEnd())).toEqual(
      commands,
    );
    for (const step of own) {
      expect(step.if).toBe("${{ !cancelled() && matrix.part == 'verifiers' }}");
      expect(step['continue-on-error']).toBeUndefined();
      expect(step.env).toEqual(own[0].env);
      expect(step.run).toMatch(
        /^bash scripts\/prototype\/core-step\.sh run [\w-]+ '[^']+' '[^']+' node /u,
      );
    }
  });

  it('gives the two answers that take seconds first, then holds this list of parts', () => {
    const { walls } = parse(read('.github/workflows/next-core.yml')).jobs;
    const setUp = walls.steps.findIndex((step) => step.uses === './.github/actions/ci-setup');
    const [source, format, every] = walls.steps.slice(setUp + 1);
    expect(source.run.trimEnd()).toBe(
      `node -e "import('./prototypes/corridor/tools/authored-corridor-source.mjs').then((m) => m.readAuthoredCorridor('prototypes/corridor'))"`,
    );
    expect(format.run).toBe('npm run format:check');
    // in the walls, not only in a part: a part missing from the list takes its own files with it
    expect(every.run).toBe('npx vitest run tools/core-sequencer.test.mjs');
    for (const step of [source, format, every]) {
      expect(step.if).toBe('${{ !cancelled() }}');
      expect(step['continue-on-error']).toBeUndefined();
    }
    expect(walls.if).toBeUndefined();
    expect(walls['continue-on-error']).toBeUndefined();
  });

  it('is asked for in full by the workflow', () => {
    const { jobs } = parse(read('.github/workflows/next-core.yml'));
    const { matrix, 'fail-fast': stops } = jobs.part.strategy;
    const quiet = PARTS - quietParts(PARTS);
    expect(Object.keys(matrix)).toEqual(['include']);
    expect(stops).toBe(false);
    expect(matrix.include).toEqual([
      ...Array.from({ length: PARTS }, (_, i) => ({
        part: i + 1,
        label: `unit tests ${i + 1} of ${PARTS}${i < quiet ? '' : ', the timed ones'}`,
      })),
      { part: 'verifiers', label: 'shared-study verifiers' },
      { part: 'walk', label: 'learner walk and lint' },
    ]);
    expect(jobs.part.if).toBeUndefined();
    expect(jobs.part['continue-on-error']).toBeUndefined();
    expect(jobs.core.name).toBe('next / core');
    const unit = jobs.part.steps.find((step) => step.run?.includes('--shard='));
    expect(unit.if).toBe("${{ matrix.part != 'walk' && matrix.part != 'verifiers' }}");
    expect(unit['continue-on-error']).toBeUndefined();
    expect(unit.run).toContain(`--shard="$PART/${PARTS}"`);
    expect(unit.run).toContain(
      `if [ "$PART" -gt ${quiet} ]; then workers=--no-file-parallelism; fi`,
    );
    expect(unit.run).toContain('--reporter=./scripts/prototype/core-report.mjs');
    expect(unit.run).toContain(
      'node scripts/prototype/core-report.mjs "$PART" "$CORE_OUT/unit.json"',
    );
    expect(jobs.core.needs).toEqual(['part', 'walls']);
    expect(jobs.core.if).toBe('${{ always() }}');
  });
});

describe('the one required answer', () => {
  const ends = ['success', 'failure', 'cancelled', 'skipped', ''];
  it.each(ends.flatMap((part) => ends.map((walls) => [part, walls])))(
    'parts "%s", walls "%s": green only when both are a success',
    (PARTS, WALLS) => {
      const { core } = parse(read('.github/workflows/next-core.yml')).jobs;
      expect(core.steps).toHaveLength(1);
      const [{ env, run }] = core.steps;
      expect(env).toEqual({
        PARTS: '${{ needs.part.result }}',
        WALLS: '${{ needs.walls.result }}',
      });
      const { status } = spawnSync('bash', ['-e', '-c', run], { env: { PARTS, WALLS } });
      expect(status).toBe(PARTS === 'success' && WALLS === 'success' ? 0 : 1);
    },
  );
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

  it('refuses a run with a planted fault, which skips the walks of the other faults', () => {
    const filtered = (plant) => {
      vi.stubEnv('SKY_PLANT', plant);
      const reporter = new CoreReporter();
      reporter.onInit({ version: '4', config: { shard: { index: 1, count: PARTS } } });
      return reporter.receipt.filtered;
    };
    try {
      expect(filtered('')).toBe(false);
      expect(filtered('split')).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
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

/** Source and receipt checks. Synthetic fixtures are never runtime acceptance evidence. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { contrastExpectedCases } from './vh-existing-report-contracts.mjs';
import { hfix2e2Tally, runHfix2eSweep } from '../../prototypes/corridor/tools/hfix2e-sweep.mjs';
import {
  registerKt3ProofTests,
  kt3LabelContract,
  KT3_CONTROL_MUTATIONS,
} from '../../prototypes/corridor/tools/hfix2e-kt3-proof.test.mjs';
import {
  BATCH3_SUITES,
  BATCH3_DYNAMIC_SOURCES,
  batch3CanonicalEnvironment,
  validateBatch3Native,
  makeBatch3Admission,
  batch3NativeFile,
  batch3Digest,
  readBatch3Evidence,
  validateBatch3Admission,
  E2_BASE_TOOL,
  E2_BASE_COMMITS,
  E2_BASE_FILES,
  readBatch3Base,
} from './vh-batch3-report-contracts.mjs';
const sha = 'a'.repeat(64),
  sha2 = 'b'.repeat(64);
import { unitFixture } from './fixtures/vh-batch3/fixture.mjs';
registerKt3ProofTests();
const kt3 = kt3LabelContract(
  JSON.parse(
    readFileSync(
      new URL('../../prototypes/corridor/data/share_alike/reference-extra.json', import.meta.url),
      'utf8',
    ),
  ),
);
// Frozen fixture adapter: missing helper preserves the original synthetic failbase.
let historicalFixtureModule = null;
try {
  historicalFixtureModule = await import('./fixtures/vh-batch3/historical-fixture.mjs');
} catch (error) {
  if (
    error.code !== 'ERR_MODULE_NOT_FOUND' ||
    error.url !== new URL('./fixtures/vh-batch3/historical-fixture.mjs', import.meta.url).href
  )
    throw error;
}
const sweepSource = readFileSync(
  new URL('../../prototypes/corridor/tools/verify-contrast-sweep.mjs', import.meta.url),
  'utf8',
);

test('C1 sees low-contrast stripes between samples and refuses missing pixels', () => {
  // Exercise the real text calculation without starting a browser. A DPR 2 screenshot has
  // two rows per CSS pixel. One of those rows used to be skipped across the entire label.
  const part = (start, end) => {
    const from = sweepSource.indexOf(start);
    const to = sweepSource.indexOf(end, from);
    assert(from >= 0 && to > from);
    return sweepSource.slice(from, to);
  };
  const read = runInNewContext(
    [
      part('const DPR =', 'const JND ='),
      part('function parseColour(', 'function lab('),
      part('const pixel = (img', 'const median ='),
      part('function readRun(', 'const atLabel ='),
      'readRun',
    ].join('\n'),
  );
  const label = { text: 'Menu', colour: '#11273b', opacity: 1, fontPx: 9, weight: 600 };
  const line = { line: 0, rect: { left: 5, right: 23, top: 34.5, bottom: 46.5 } };
  const capture = (stripe, { height = 96, column = false, fontPx = 9 } = {}) => {
    const width = 56;
    const px = Uint8Array.from({ length: width * height * 3 }, (_, i) => {
      const at = column ? Math.floor(i / 3) % width : Math.floor(i / (width * 3));
      return (at === stripe ? [114, 124, 130] : [232, 229, 218])[i % 3];
    });
    return read({ ...label, fontPx }, [line], { width, height, px }, 'stood');
  };
  assert.equal(capture(-1).pair.lines[0].ok, true);
  for (const stripe of [74, 75, 86, 87]) {
    const measured = capture(stripe).pair.lines[0];
    assert.equal(measured.ok, false, `missed device row ${stripe}`);
    assert.equal(measured.ratio, 3.57);
  }
  assert.equal(capture(11, { column: true }).pair.lines[0].ok, false);
  assert.equal(capture(74, { fontPx: 24 }).pair.lines[0].ok, true);
  assert.match(capture(-1, { height: 80 }).unresolved.why, /pixels/u);
});

test('C7 checks the loaded stylesheets even when every target label passes', () => {
  // Run the sweep's own source check without starting its browser or allowing a second parser to drift.
  const site = fileURLToPath(new URL('../../prototypes/corridor/', import.meta.url));
  const audits = sweepSource.match(/^function sourceAudit\(\) \{[\s\S]*?^\}/gmu);
  assert.equal(audits?.length, 1);
  const rows = runInNewContext(`${audits[0]}\nsourceAudit()`, {
    site,
    existsSync,
    readFileSync,
    resolve,
  });
  assert(rows.length > 0);
  assert.deepEqual(
    Array.from(
      rows.filter((r) => r.ok !== true),
      (r) => `${r.file}:${r.line} ${r.why}`,
    ),
    [],
  );
  const { value, pins, extras } = syntheticSample('hfix2e-contrast', 'chromium');
  extras.sweep.source = rows;
  assert.equal(validateBatch3Native(value, pins, extras), true);
});

// Build a healthy synthetic successor. The frozen X19 sample intentionally contains an unrelated red.
function syntheticSweep(raw, engine) {
  const observedCases = ['source/C7'];
  const observations = {};
  const table = raw.worlds.map((world) => ({ engine, world, runs: 0, unresolved: 0 }));
  for (const world of raw.worlds) {
    for (const state of raw.states) {
      const checks = ['world', 'C8', 'C1', 'C3', 'C4', 'C5'];
      if (!['rokusho', 'yoru', 'nami', 'hakuu', 'kaku'].includes(world)) checks.push('C6');
      const prefix = `${engine}/${world}/${state}.`;
      for (const check of checks) observedCases.push(prefix + check);
      observations[prefix + 'world'] = world;
      observations[prefix + 'C1'] = { fails: [], unresolved: [], barred: [] };
      observations[prefix + 'C3'] = { pigments: 24, off: [] };
      observations[prefix + 'C5'] = {
        applicability: 'vacuous-no-key-kanji-sheet',
        measured: 0,
        sheets: [],
      };
      observations[prefix + 'C8'] = { applicability: 'vacuous-no-fixed-chrome' };
    }
    observedCases.push(`${engine}/${world}.page-errors`);
  }
  return {
    ...raw,
    selectedPassed: true,
    rows: observedCases.map((id) => ({ id, ok: true, observed: observations[id] ?? [] })),
    observedCases,
    expectedCases: contrastExpectedCases(engine),
    source: [{ file: 'editorial.css', start: 0, kind: 'drawn', ok: true, why: '' }],
    table,
    controls: [],
    results: raw.results.map((scene) => {
      const labels = scene.pairs.filter((p) => p.sel !== 'unrelated-unit-control');
      table.find((row) => row.world === scene.world).runs += labels.length + 1;
      return {
        ...scene,
        pairs: [...labels, { ...labels[0], sel: 'unrelated-unit-control' }].map((pair, i) => ({
          ...pair,
          occurrence: i,
          fontPx: 14,
          weight: 400,
          lines: [{ line: 0, ratio: pair.ratio, ok: true, at: 'stood' }],
        })),
        census: { lines: { wait: 0 }, waiting: [] },
        reread: { waiting: 0, passes: 0, read: 0, barred: [], positions: [] },
        unresolved: [],
        figures: [],
        kanji: [],
        banding: [],
        roots: [],
        muddy: [],
        pigmentCount: 24,
      };
    }),
  };
}
function syntheticSample(suite, engine) {
  const native = unitFixture(suite, engine),
    value = native.value,
    sweep = native.extras.sweep && syntheticSweep(native.extras.sweep, engine);
  if (suite === 'hfix2e-contrast') value.sweepExit = 3;
  if (suite === 'hfix2e2') value.pass = true;
  if (suite === 'hfix2e-x10-kt3') {
    // Explicit synthetic successor fixture; retained historical native receipts are never changed.
    value.kt3Source = { ...kt3.source };
    value.kt3Control = null;
    for (const row of value.rows.filter((r) => r.item === 'KT3')) {
      for (const [glyph, expected] of Object.entries(kt3.cases))
        row.detail[glyph].label = expected.expected;
    }
  }
  const identity = {
    schemaVersion: 1,
    product: 'KAIRO',
    sourceDirty: false,
    gitSha: value.gitSha || value.build || value.identity?.gitSha || '1'.repeat(40),
    artifactSha256: value.artifactSha256 || value.artifact || value.identity?.artifactSha256 || sha,
  };
  const sources = Object.fromEntries(
    [
      `prototypes/corridor/tools/verify-${suite}.mjs`,
      `scripts/ci/run-${suite}-gate.mjs`,
      'scripts/ci/run-batch3-gate.mjs',
      'scripts/ci/vh-batch3-report-contracts.mjs',
      'scripts/ci/vh-batch3-rosters.json',
    ].map((path) => [path, sha]),
  );
  for (const path of BATCH3_DYNAMIC_SOURCES[suite] || []) sources[path] = sha;
  if (value.verifierSha256)
    sources[`prototypes/corridor/tools/verify-${suite}.mjs`] = value.verifierSha256;
  if (value.adapter)
    sources[`prototypes/corridor/tools/verify-${suite}.mjs`] = value.adapter.adapterSha256;
  if (sweep) {
    sources['prototypes/corridor/tools/verify-contrast-sweep.mjs'] = sweep.verifierSha256;
    sources['prototypes/corridor/tools/vh-contrast-arrival.mjs'] = sweep.arrivalPredicateSha256;
  }
  const pins = {
    suite,
    engine,
    runId: sweep?.runId || 'explicit-unit-fixture',
    siteDir: value.site || '/unit-fixture/site',
    identity,
    sources,
    baseline:
      suite === 'hfix2e2'
        ? {
            head: identity.gitSha,
            reverted: E2_BASE_COMMITS.map((commit) => commit.slice(0, 8)),
            files: [...E2_BASE_FILES],
            sha256: {
              'corridor.js': batch3Digest('synthetic corridor'),
              'editorial.css': batch3Digest('synthetic editorial'),
            },
          }
        : null,
  };
  const extras = sweep ? { sweep, runnerSha256: value.adapter?.runnerSha256 || sha } : {};
  if (suite === 'hfix2e2') {
    sources[E2_BASE_TOOL] = sha;
    extras.baseline = {
      dir: '/unit-fixture/e2-base',
      metadata: structuredClone(pins.baseline),
      files: {},
    };
    value.base = {
      dir: extras.baseline.dir,
      sha256: Object.values(pins.baseline.sha256),
      head: identity.gitSha,
    };
  }
  return {
    value,
    pins,
    extras,
    files: { 'unit-fixture.json': sha },
    historicalBaselineFiles: {
      'corridor.js': 'synthetic corridor',
      'editorial.css': 'synthetic editorial',
    },
  };
}
function sample(suite, engine) {
  const fixture = syntheticSample(suite, engine);
  if (suite === 'hfix2e2' && historicalFixtureModule) {
    return historicalFixtureModule.createHistoricalFixture({ ...fixture, engine });
  }
  return fixture;
}
for (const suite of BATCH3_SUITES)
  for (const engine of ['chromium', 'webkit']) {
    test(`${suite}/${engine}: synthetic complete receipt is internally consistent`, () => {
      const f = sample(suite, engine);
      assert.equal(validateBatch3Native(f.value, f.pins, f.extras), true);
    });
    test(`${suite}/${engine}: a summary cannot hide missing, duplicate, reordered or red occurrences`, () => {
      for (const mutate of [
        (rows) => rows.pop(),
        (rows) => rows.push(structuredClone(rows[0])),
        (rows) => rows.reverse(),
        (rows) => {
          rows[0].pass = false;
        },
      ]) {
        const f = sample(suite, engine);
        if (suite === 'hfix2e-contrast') {
          const rs = f.extras.sweep.results;
          if (mutate.toString().includes('.pass'))
            rs[0].pairs.filter((p) => /thes-(?:gloss|rel)/u.test(p.sel))[0].ok = false;
          else mutate(rs);
        } else mutate(f.value.checks || f.value.rows || f.value.results);
        assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras));
      }
    });
    test(`${suite}/${engine}: foreign engine, artifact and native failure never become acceptance`, () => {
      const f = sample(suite, engine);
      const evidence = { value: f.value, extras: f.extras, files: f.files };
      const child = {
        status: 0,
        signal: null,
        error: null,
        argv: [`prototypes/corridor/tools/verify-${suite}.mjs`],
      };
      evidence.child = child;
      makeBatch3Admission(evidence, f.pins, child);
      for (const change of [
        { status: 1 },
        { status: null, signal: 'SIGTERM' },
        { error: 'spawn failed' },
        { argv: [...child.argv, '--only'] },
      ])
        assert.throws(() => makeBatch3Admission(evidence, f.pins, { ...child, ...change }));
      const foreign = { ...f.pins, engine: engine === 'webkit' ? 'chromium' : 'webkit' };
      assert.throws(() => validateBatch3Native(f.value, foreign, f.extras));
      if (suite !== 'hfix2b')
        assert.throws(() =>
          validateBatch3Native(
            f.value,
            { ...f.pins, identity: { ...f.pins.identity, artifactSha256: sha2 } },
            f.extras,
          ),
        );
    });
    test(`${suite}/${engine}: canonical environment removes controls and selectors`, () => {
      const env = batch3CanonicalEnvironment(
        {
          HFIX2E_CASE: 'KT6-F',
          HFIX2E_MODE: 'base',
          HFIX2E2_MODE: 'control',
          HFIX2E2_SERVE_DIR: '/foreign',
          HFIX2E2_BASE_SHA: 'foreign',
          HFIX2E2_BASE_DIR: '/foreign-base',
          HFIX2E2_BASE_SHA256: `${sha},${sha2}`,
          KAIRO_HFIX2B_BASE: '1',
          KAIRO_HFIX2B_CONTROL: 'why',
          SWEEP_WORLDS: 'nami',
          SWEEP_STATES: 'learn',
          GIT_DIR: '/foreign-repository',
          GIT_WORK_TREE: '/foreign-source',
          GIT_CONFIG_COUNT: '1',
          GIT_CONFIG_KEY_0: 'core.worktree',
          GIT_CONFIG_VALUE_0: '/foreign-source',
        },
        suite,
        engine,
      );
      assert.equal(env.KAIRO_BROWSER, engine);
      assert.equal(env.HFIX2E_MODE, 'branch');
      assert.equal(env.HFIX2E2_MODE, 'branch');
      for (const key of [
        'HFIX2E_CASE',
        'HFIX2E2_SERVE_DIR',
        'HFIX2E2_BASE_SHA',
        'HFIX2E2_BASE_DIR',
        'HFIX2E2_BASE_SHA256',
        'KAIRO_HFIX2B_BASE',
        'KAIRO_HFIX2B_CONTROL',
        'SWEEP_WORLDS',
        'SWEEP_STATES',
      ])
        assert(!Object.hasOwn(env, key));
      assert.equal(env.HFIX2E_CENTRE, '元気');
      assert(!Object.hasOwn(env, 'HFIX2E2_BASE_SHA'));
      if (suite === 'hfix2e2') assert(!Object.keys(env).some((key) => key.startsWith('GIT_')));
    });
  }
test('X19 rejects the frozen failing fixture and foreign adapter or runner bytes', () => {
  const f = sample('hfix2e-contrast', 'chromium');
  validateBatch3Native(f.value, f.pins, f.extras);
  const red = unitFixture('hfix2e-contrast', 'chromium');
  assert.throws(() => validateBatch3Native(red.value, f.pins, red.extras));
  f.value.adapter.originalSha256 = sha2;
  assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras));
  f.value.adapter.originalSha256 = sha;
  f.extras.runnerSha256 = sha2;
  assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras));
});
test('Measured sheets and fixed bars agree with their check rows', () => {
  const f = syntheticSample('hfix2e2', 'chromium');
  const { results, rows } = f.extras.sweep;
  const sheet = { ok: true, radial: true, rootsOk: true, wash: 3, glyphRatio: 6 };
  results[0].kanji.push(sheet);
  results[0].chrome = { bars: 1, fades: [], invalid: [], through: [], translucent: [] };
  const sheets = rows.find((r) => r.id.endsWith('.C5'));
  const chrome = rows.find((r) => r.id.endsWith('.C8'));
  sheets.observed = { applicability: 'measured', measured: 1, sheets: [sheet] };
  chrome.observed = { applicability: 'measured', ...results[0].chrome };
  assert.equal(validateBatch3Native(f.value, f.pins, f.extras), true);
  chrome.observed.through = ['visible behind the bar'];
  assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras), /\.C8/u);
});
for (const suite of ['hfix2e-contrast', 'hfix2e2'])
  test(`${suite}: selected labels cannot hide a failed, truncated, doubled or foreign sweep`, () => {
    const f = syntheticSample(suite, 'webkit');
    const validate = (x) => validateBatch3Native(x.value, x.pins, x.extras);
    assert.equal(validate(f), true);
    for (const exit of [0, 1, 7, 124, null]) {
      const x = structuredClone(f);
      if (suite === 'hfix2e2')
        x.value.rows.find((r) => r.name.startsWith('NAMI.sweep ')).detail.exit = exit;
      else x.value.sweepExit = exit;
      assert.throws(() => validate(x), /exit 3/u);
    }
    for (const mutate of [
      (s) => (s.selectedPassed = false),
      (s) => (s.fullAcceptance = true),
      (s) => (s.runId = 'stale'),
      (s) => (s.artifactSha256 = sha2),
      (s) => (s.identity.gitSha = '2'.repeat(40)),
      (s) => (s.sourceDirty = true),
      (s) => (s.source[0].ok = false),
      (s) => (s.source[0].why = 'literal white'),
      (s) => (s.source[0].kind = 'unclassified'),
      (s) => s.source.push({ ...s.source[0] }),
      (s) => s.results[0].pairs.pop(),
      (s) => s.table.pop(),
      (s) => s.table.push(s.table[0]),
      (s) => (s.table[0].engine = 'chromium'),
      (s) => (s.table[0].unresolved = 1),
      (s) => (s.rows.at(-1).ok = false),
      (s) => s.rows.at(-1).observed.push('page error behind a green summary'),
      (s) => (s.rows.find((r) => r.id.endsWith('.world')).observed = 'another world'),
      (s) => s.rows.find((r) => r.id.endsWith('.C1')).observed.fails.push('2.1<4.5'),
      (s) => s.rows.find((r) => r.id.endsWith('.C1')).observed.unresolved.push('covered'),
      (s) => s.rows.find((r) => r.id.endsWith('.C3')).observed.off.push('unrooted'),
      (s) => s.rows.find((r) => r.id.endsWith('.C4')).observed.push({ ok: false }),
      (s) => (s.rows.find((r) => r.id.endsWith('.C5')).observed.measured = 1),
      (s) => delete s.rows.find((r) => r.id.endsWith('.C8')).observed,
      (s) => s.expectedCases.pop(),
      (s) => s.observedCases.pop(),
      (s) => {
        s.rows.pop();
        s.observedCases.pop();
      },
      (s) => {
        s.rows[1] = s.rows[0];
        s.observedCases[1] = s.observedCases[0];
      },
      (s) => s.results.pop(),
      (s) => (s.results[1] = s.results[0]),
      (s) => s.results[0].unresolved.push({ why: 'unexposed' }),
      (s) => (s.results[0].pairs.at(-1).ok = false),
      (s) => (s.results[0].pairs.at(-1).lines[0].ok = false),
      (s) => {
        const target = s.results[0].pairs[0];
        target.ratio = target.lines[0].ratio = suite === 'hfix2e2' ? 4.59 : 4.49;
      },
    ]) {
      const x = structuredClone(f);
      mutate(x.extras.sweep);
      assert.throws(() => validate(x), String(mutate));
    }
  });
test('E2 requires every selected row exactly once, including the two uncounted diagnostics', () => {
  for (const engine of ['chromium', 'webkit']) {
    const { value, pins, extras } = syntheticSample('hfix2e2', engine);
    const { rows, total } = value;
    assert.deepEqual(hfix2e2Tally(rows, engine), { pass: true, green: total, total });
    for (const item of ['X13', 'G61', 'NAMI']) {
      const selected = rows.filter((row) => row.item === item);
      assert.equal(hfix2e2Tally(selected, engine, [item]).pass, true);
      if (item === 'NAMI' && engine === 'chromium') {
        const desktop = selected.map((row) => ({
          ...row,
          name: row.name.replace('390×844', '1440×900'),
        }));
        assert.equal(hfix2e2Tally(desktop, engine, [item], 'desktop').pass, true);
      }
    }
    for (const broken of [
      [],
      rows.slice(0, -1),
      [...rows.slice(0, -1), rows[0]],
      rows.filter((row) => !row.name.startsWith('NAMI.sweep ')),
      rows.map((row) => (row.name.startsWith('NAMI.sweep ') ? { ...row, detail: null } : row)),
      rows.map((row) => (row.name.startsWith('G61.trace ') ? { ...row, pass: false } : row)),
    ])
      assert.equal(hfix2e2Tally(broken, engine).pass, false);
    for (const change of [{ pass: false }, { total: undefined }, { green: undefined }])
      assert.throws(() => validateBatch3Native({ ...value, ...change }, pins, extras));
  }
});
test('Both adapters require a fresh diagnostic child even when its report looks healthy', () => {
  const parent = join(homedir(), '.dharma', 'bunki', 'vh-batch3-consumer-tests');
  mkdirSync(parent, { recursive: true });
  const original = 'synthetic sweep';
  const arrival = readFileSync(
    new URL('../../prototypes/corridor/tools/vh-contrast-arrival.mjs', import.meta.url),
  );
  for (const suite of ['hfix2e-contrast', 'hfix2e2']) {
    const {
      extras: { sweep },
      pins: { identity, engine },
    } = syntheticSample(suite, 'chromium');
    sweep.sourceDirty = identity.sourceDirty = true; // A standalone pinned local diagnostic.
    sweep.verifierSha256 = batch3Digest(original);
    sweep.arrivalPredicateSha256 = batch3Digest(arrival);
    const env = { KAIRO_BROWSER: engine, KAIRO_ARTIFACT_SHA256: identity.artifactSha256 };
    function run(end) {
      const out = mkdtempSync(join(parent, 'sweep-'));
      const runner = join(out, 'synthetic.mjs');
      try {
        writeFileSync(
          runner,
          `
          import { writeFileSync } from 'node:fs';
          import { join } from 'node:path';
          const report = ${JSON.stringify(sweep)};
          report.runId = process.env.KAIRO_GATE_RUN_ID;
          const put = (name) => writeFileSync(join(process.env.KAIRO_EVIDENCE_DIR, name), JSON.stringify(report));
          put('sweep-chromium.json');
          ${end}
        `,
        );
        return runHfix2eSweep({ suite, runner, original, identity, env });
      } finally {
        rmSync(out, { recursive: true, force: true });
      }
    }
    const complete = "put('contrast-sweep.json');";
    assert.equal(run(`${complete} process.exitCode = 3`).problem, null);
    assert.match(run(`${complete} process.exitCode = 7`).problem, /exit 3/u);
    assert.throws(() => run(`${complete} process.kill(process.pid, 'SIGTERM')`), /interrupted/u);
    assert.throws(() => run('process.exitCode = 3'), /Missing contrast evidence/u);
    assert.throws(
      () => run(`report.runId = 'old'; ${complete} process.exitCode = 3`),
      /copies disagree/u,
    );
  }
});
test('KT6 cannot become vacuous or omit the same-kanji rows', () => {
  for (const mutate of [
    (x) => {
      x.value.results.find((r) => r.name === 'KT6-B').detail.examples = [];
    },
    (x) => {
      x.value.results.find((r) => r.name === 'KT6-D').detail['押える'].own = 0;
    },
    (x) => {
      x.value.results.find((r) => r.name === 'KT6-G').detail['首'].lent = ['頭'];
    },
    (x) => {
      x.value.results.find((r) => r.name === 'KT6-F').detail.examples = ['愛'];
    },
    (x) => {
      x.value.mode = 'control';
    },
  ]) {
    const x = sample('hfix2e-examples', 'webkit');
    mutate(x);
    assert.throws(() => validateBatch3Native(x.value, x.pins));
  }
});
test('Hold must seal once, keep the later strip and route right-click/keyboard to the strip', () => {
  for (const mutate of [
    (x) => {
      x.value.results[0].detail.second.after.count++;
    },
    (x) => {
      x.value.results[0].detail.later.covered.push({ id: 'other-control' });
    },
    (x) => {
      x.value.results.find((r) => r.name === 'W7-right').detail.after.mini = true;
    },
    (x) => {
      x.value.results.find((r) => r.name === 'W7-key').detail.focusInStrip = false;
    },
  ]) {
    const x = sample('hfix2e-hold', 'chromium');
    mutate(x);
    assert.throws(() => validateBatch3Native(x.value, x.pins));
  }
});
test('X10 must actually save once and KT3 must have one real accessible glyph', () => {
  for (const mutate of [
    (x) => {
      x.value.rows[1].detail.barPressFolded.after = 0;
    },
    (x) => {
      x.value.rows[3].detail['食'].byRole = 0;
    },
    (x) => {
      x.value.only = 'KT3';
    },
  ]) {
    const x = sample('hfix2e-x10-kt3', 'webkit');
    mutate(x);
    assert.throws(() => validateBatch3Native(x.value, x.pins));
  }
});
test('KT3 consumer rejects old, incomplete, appended, glyph-less and primary-less labels', () => {
  for (const label of [
    '稿 — draft',
    kt3.cases['稿'].expected + '; unrelated text',
    kt3.cases['稿'].expected.slice(1).trimStart(),
    kt3.cases['稿'].expected.replace(`${kt3.cases['稿'].primary}; `, ''),
    kt3.cases['稿'].primary,
  ]) {
    const x = sample('hfix2e-x10-kt3', 'chromium');
    x.value.rows[3].detail['稿'].label = label;
    assert.throws(() => validateBatch3Native(x.value, x.pins));
  }
});
test('KT3 consumer rejects absent/foreign provenance and a control-labelled native receipt', () => {
  for (const mutate of [
    (x) => {
      delete x.value.kt3Source;
    },
    (x) => {
      x.value.kt3Source.projectedSha256 = sha;
    },
    (x) => {
      delete x.pins.sources['prototypes/corridor/data/share_alike/reference-extra.json'];
    },
    (x) => {
      x.value.kt3Control = 'missing-glyph';
    },
  ]) {
    const x = sample('hfix2e-x10-kt3', 'webkit');
    mutate(x);
    assert.throws(() => validateBatch3Native(x.value, x.pins));
  }
});
test('KT3 three native control selectors are stripped from the full gate environment', () => {
  for (const engine of ['chromium', 'webkit'])
    for (const control of Object.keys(KT3_CONTROL_MUTATIONS)) {
      const env = batch3CanonicalEnvironment(
        { HFIX2E_MODE: 'control', HFIX2E_KT3_CONTROL: control },
        'hfix2e-x10-kt3',
        engine,
      );
      assert.equal(env.HFIX2E_MODE, 'branch');
      assert(!Object.hasOwn(env, 'HFIX2E_KT3_CONTROL'));
    }
});
test('Hfix2b rejects zero sampled nodes, no held crossing and changed recorded reason', () => {
  for (const mutate of [
    (x) => {
      x.value.checks[0].detail = '0 rows, 0 still cut';
    },
    (x) => {
      x.value.checks[18].detail = x.value.checks[18].detail.replace(
        /carried [\d.]+px/u,
        'carried 0px',
      );
    },
    (x) => {
      x.value.checks[14].detail = x.value.checks[14].detail.replace(
        'you marked it not yet',
        'made up',
      );
    },
    (x) => {
      x.value.control = 'edge';
    },
  ]) {
    const x = sample('hfix2b', 'webkit');
    mutate(x);
    assert.throws(() => validateBatch3Native(x.value, x.pins));
  }
});
test('E2 requires the trace, motion under load ceiling, full unchanged record, all 588 regions and all four Nami targets', () => {
  for (const [prefix, mutate] of [
    [
      'G61.fade ',
      (d) => {
        d.fading = 2;
      },
    ],
    [
      'G61 · ',
      (d) => {
        d.load = 21;
      },
    ],
    [
      'G61.record ',
      (d) => {
        d.record.after = sha2;
      },
    ],
    [
      'G61.press ',
      (d) => {
        d.count = 587;
      },
    ],
    [
      'NAMI.tools.pointer ',
      (d) => {
        d.ratio = 4.59;
      },
    ],
    [
      'NAMI.sweep ',
      (d) => {
        d.exit = null;
      },
    ],
  ]) {
    const x = sample('hfix2e2', 'webkit');
    mutate(x.value.rows.find((r) => r.name.startsWith(prefix)).detail);
    assert.throws(() => validateBatch3Native(x.value, x.pins, x.extras));
  }
  const x = sample('hfix2e2', 'webkit');
  x.value.only = ['G61'];
  assert.throws(() => validateBatch3Native(x.value, x.pins, x.extras));
});

for (const suite of BATCH3_SUITES)
  test(`${suite}: immutable envelope rejects replay, altered files and symlinks`, () => {
    const f = sample(suite, 'webkit');
    const parent = join(homedir(), '.dharma', 'bunki', 'vh-batch3-consumer-tests');
    mkdirSync(parent, { recursive: true });
    const out = mkdtempSync(join(parent, 'unit-'));
    const put = (name, value) => writeFileSync(join(out, name), JSON.stringify(value));
    try {
      if (f.extras.sweep) {
        const runner =
          suite === 'hfix2e-contrast' ? 'hfix2e-contrast-runner.mjs' : 'hfix2e2-nami-runner.mjs';
        const bytes = '// Explicit nonexecuted unit-test runner bytes.\n';
        writeFileSync(join(out, runner), bytes);
        f.extras.runnerSha256 = batch3Digest(bytes);
        if (f.value.adapter) f.value.adapter.runnerSha256 = f.extras.runnerSha256;
        put('sweep-webkit.json', f.extras.sweep);
        put('contrast-sweep.json', f.extras.sweep);
      }
      if (suite === 'hfix2e2') {
        const dir = join(out, 'e2-base');
        mkdirSync(dir);
        writeFileSync(join(dir, 'corridor.js'), f.historicalBaselineFiles['corridor.js']);
        writeFileSync(join(dir, 'editorial.css'), f.historicalBaselineFiles['editorial.css']);
        writeFileSync(join(dir, 'base.json'), JSON.stringify(f.pins.baseline));
        f.value.base.dir = dir;
        put('base-process.json', {
          argv: [E2_BASE_TOOL, '--head', f.pins.identity.gitSha, '--out', dir],
          status: 0,
          signal: null,
          error: null,
        });
      }
      const name = batch3NativeFile(suite, 'webkit');
      put(name, f.value);
      const child = {
        argv: [`prototypes/corridor/tools/verify-${suite}.mjs`],
        status: 0,
        signal: null,
        error: null,
      };
      put('native-process.json', child);
      const evidence = readBatch3Evidence(out, f.pins);
      if (f.extras.sweep) {
        writeFileSync(join(out, 'contrast-sweep.json'), JSON.stringify(f.extras.sweep) + '\n');
        assert.throws(() => readBatch3Evidence(out, f.pins), /copies disagree/u);
        put('contrast-sweep.json', f.extras.sweep);
      }
      const receipt = makeBatch3Admission(evidence, f.pins, child);
      assert.equal(validateBatch3Admission(receipt, out, f.pins), true);
      for (const change of [
        { runId: 'another-attempt' },
        { siteDir: '/foreign/site' },
        { engine: 'chromium' },
        { sources: { ...f.pins.sources, [`prototypes/corridor/tools/verify-${suite}.mjs`]: sha2 } },
        { identity: { ...f.pins.identity, artifactSha256: sha2 } },
      ])
        assert.throws(() => validateBatch3Admission(receipt, out, { ...f.pins, ...change }));
      put('native-process.json', { ...child, status: 1 });
      assert.throws(() => validateBatch3Admission(receipt, out, f.pins));
      put('native-process.json', child);
      writeFileSync(join(out, name), JSON.stringify(f.value) + '\n');
      assert.throws(() => validateBatch3Admission(receipt, out, f.pins));
      put(name, f.value);
      const saved = join(out, 'saved-native.json');
      put('saved-native.json', f.value);
      rmSync(join(out, name));
      symlinkSync(saved, join(out, name));
      assert.throws(() => validateBatch3Admission(receipt, out, f.pins));
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

test('Hfix2b oracle JSON inputs are mandatory source pins, not only static imports', () => {
  assert.deepEqual(BATCH3_DYNAMIC_SOURCES.hfix2b, [
    'prototypes/drift/data/wbig.json',
    'prototypes/corridor/data/share_alike/words.json',
    'prototypes/corridor/tools/word-corrections.json',
  ]);
  for (const path of BATCH3_DYNAMIC_SOURCES.hfix2b) {
    const f = sample('hfix2b', 'webkit');
    delete f.pins.sources[path];
    assert.throws(() => validateBatch3Native(f.value, f.pins));
  }
});
test('G61 rest320 exactly follows native width bounds, scale and required observations', () => {
  const f = sample('hfix2e2', 'webkit'),
    d = f.value.rows.find((r) => r.name.startsWith('G61.rest320 ')).detail;
  d['at-320'].fresh.body = 318;
  d['at-320'].fresh.reader = 300;
  assert.equal(validateBatch3Native(f.value, f.pins, f.extras), true);
  for (const mutate of [
    (x) => {
      x['at-320'].folded.scale = 0.9;
    },
    (x) => {
      x['at-320'].fresh = null;
    },
    (x) => {
      x['at-320'].revealed = null;
    },
    (x) => {
      x['fold-390-then-320'].folded = null;
    },
    (x) => {
      x['at-320'].folded.reader = null;
    },
    (x) => {
      x['at-320'].folded.body = 321;
    },
  ]) {
    const x = structuredClone(f);
    mutate(x.value.rows.find((r) => r.name.startsWith('G61.rest320 ')).detail);
    assert.throws(() => validateBatch3Native(x.value, x.pins, x.extras));
  }
});
test('Held drag requires the native greater-than5px reach', () => {
  const f = sample('hfix2b', 'webkit');
  f.value.checks[18].detail = f.value.checks[18].detail.replace('carried 6px', 'carried 5px');
  assert.throws(() => validateBatch3Native(f.value, f.pins));
});
test('X13 cover requires the native long article, exact44px control and all covered counts zero', () => {
  for (const mutate of [
    (d) => {
      d.stops = 7;
    },
    (d) => {
      d.scrollMax = 844 * 3;
    },
    (d) => {
      d.sample.size = [45, 44];
    },
    (d) => {
      d.stopsWithPress = 1;
    },
  ]) {
    const f = sample('hfix2e2', 'webkit');
    mutate(f.value.rows.find((r) => r.name.startsWith('X13.cover ')).detail);
    assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras));
  }
});

test('E2 r2 exact rows preserve physical versus counted totals', () => {
  for (const [engine, physical] of [
    ['chromium', 27],
    ['webkit', 26],
  ]) {
    const f = sample('hfix2e2', engine);
    assert.equal(f.value.rows.length, physical);
    assert.equal(f.value.total, physical - 2);
    assert.equal(f.value.rows.filter((r) => /^X13\.(look|fade) /u.test(r.name)).length, 8);
  }
});
test('E2 r2 look rejects foreign world, seam, contrast and seating', () => {
  for (const edit of [
    (d) => {
      d.world = 'nami';
    },
    (d) => {
      d.evenAcross = 0.89;
    },
    (d) => {
      d.discContrast = 2.99;
    },
    (d) => {
      d.lines = [{}];
    },
    (d) => {
      d.mark[2]--;
    },
  ]) {
    const f = sample('hfix2e2', 'webkit');
    edit(f.value.rows.find((r) => r.name.startsWith('X13.look ')).detail);
    assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras));
  }
});
test('E2 r2 normal fade rejects snap, reversal and late completion', () => {
  for (const edit of [
    (d) => {
      d.opened.between = 1;
    },
    (d) => {
      d.folded.turned = 1;
    },
    (d) => {
      d.opened.doneAt = 451;
    },
    (d) => {
      d.folded.change = null;
    },
  ]) {
    const f = sample('hfix2e2', 'webkit');
    edit(f.value.rows.find((r) => r.name.startsWith('X13.fade ')).detail);
    assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras));
  }
});
test('E2 r2 reduced motion rejects an intermediate first frame', () => {
  const f = sample('hfix2e2', 'webkit');
  f.value.rows.find(
    (r) => r.name.includes('X13.fade') && r.name.includes('(reduced motion)'),
  ).detail.opened.first[1] = 0.5;
  assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras));
});

test('E2 baseline admission rejects caller pins, old heads, reversed hash order and missing derivation witness', () => {
  for (const engine of ['chromium', 'webkit'])
    for (const mutate of [
      (f) => {
        f.value.base = '1f790977';
      },
      (f) => {
        f.value.base.dir = '/caller-chosen-base';
      },
      (f) => {
        f.value.base.head = '2'.repeat(40);
      },
      (f) => {
        f.value.base.sha256.reverse();
      },
      (f) => {
        f.value.base.sha256[0] = sha2;
      },
      (f) => {
        delete f.extras.baseline;
      },
      (f) => {
        f.extras.baseline.metadata.reverted.pop();
      },
      (f) => {
        f.extras.baseline.metadata.sha256['corridor.js'] = sha2;
      },
      (f) => {
        delete f.pins.sources[E2_BASE_TOOL];
      },
    ]) {
      const f = sample('hfix2e2', engine);
      assert.equal(validateBatch3Native(f.value, f.pins, f.extras), true);
      mutate(f);
      assert.throws(() => validateBatch3Native(f.value, f.pins, f.extras));
    }
});
test('X13 reverses the dock while preserving the covered-reader guard in the baseline', () => {
  const head = '9fab67468d595dd365488db3936739f9f68179f0';
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const parent = join(homedir(), '.dharma', 'bunki', 'vh-batch3-consumer-tests');
  mkdirSync(parent, { recursive: true });
  const out = mkdtempSync(join(parent, 'base-reader-'));
  const dir = join(out, 'e2-base');
  try {
    execFileSync(process.execPath, [E2_BASE_TOOL, '--head', head, '--out', dir], { cwd: root });
    const css = readFileSync(join(dir, 'editorial.css'), 'utf8');
    const guard = '#app > main[inert]:has(~ #sheet) > #layers-mark { display: none; }';
    assert.equal(css.split(guard).length, 2);
    assert(
      css.includes(
        "body.has-primary-tabs[data-view='reader'] .layers-mark { bottom: calc(var(--nav-clearance) + 8px); }",
      ),
    );
    assert(!css.includes('/* Hfix-2e2 · X-13'));
    const baseline = JSON.parse(readFileSync(join(dir, 'base.json'), 'utf8'));
    for (const file of E2_BASE_FILES)
      writeFileSync(
        join(out, file.split('/').at(-1)),
        execFileSync('git', ['show', `${head}:${file}`], { cwd: root, maxBuffer: 1 << 25 }),
      );
    const pins = {
      suite: 'hfix2e2',
      identity: { gitSha: head },
      rootDir: root,
      siteDir: out,
      sources: { [E2_BASE_TOOL]: sha },
      baseline,
    };
    readBatch3Base(out, pins);
    writeFileSync(join(dir, 'editorial.css'), css.replace(guard, ''));
    assert.throws(() => readBatch3Base(out, pins), /Foreign E2 baseline editorial.css/u);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
test('E2 base files are checked against independent expected bytes, not a self-consistent caller manifest', () => {
  const parent = join(homedir(), '.dharma', 'bunki', 'vh-batch3-consumer-tests');
  mkdirSync(parent, { recursive: true });
  const out = mkdtempSync(join(parent, 'base-unit-')),
    dir = join(out, 'e2-base');
  const f = sample('hfix2e2', 'chromium');
  mkdirSync(dir);
  const restore = () => {
    for (const name of ['base.json', 'corridor.js', 'editorial.css'])
      rmSync(join(dir, name), { force: true });
    writeFileSync(join(dir, 'base.json'), JSON.stringify(f.pins.baseline));
    writeFileSync(join(dir, 'corridor.js'), f.historicalBaselineFiles['corridor.js']);
    writeFileSync(join(dir, 'editorial.css'), f.historicalBaselineFiles['editorial.css']);
  };
  try {
    restore();
    assert.equal(readBatch3Base(out, f.pins).dir, dir);
    writeFileSync(join(dir, 'corridor.js'), 'forged');
    const forged = structuredClone(f.pins.baseline);
    forged.sha256['corridor.js'] = batch3Digest('forged');
    writeFileSync(join(dir, 'base.json'), JSON.stringify(forged));
    assert.throws(() => readBatch3Base(out, f.pins));
    restore();
    writeFileSync(join(dir, 'editorial.css'), 'changed after the native child');
    assert.throws(() => readBatch3Base(out, f.pins));
    restore();
    rmSync(join(dir, 'corridor.js'));
    writeFileSync(join(out, 'foreign.js'), f.historicalBaselineFiles['corridor.js']);
    symlinkSync(join(out, 'foreign.js'), join(dir, 'corridor.js'));
    assert.throws(() => readBatch3Base(out, f.pins));
    restore();
    writeFileSync(join(dir, 'unowned.json'), '{}');
    assert.throws(() => readBatch3Base(out, f.pins));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { batteryGates, runGates } from '../verify-release-gates.mjs';
import { gateEvidenceDeclaration, validateGateEvidence } from './gate-evidence.mjs';
import { retainedReportContracts, driftFastSchedule } from './vh-retained-report-contracts.mjs';
import { accessibilitySourceInventory, compareInventory } from './vh-inventory-source-parity.mjs';
import { readAuthoredCorridor } from '../../prototypes/corridor/tools/authored-corridor-source.mjs';
import {
  INVENTORY as PRODUCER_WORD_INVENTORY,
  LEARNING_RECORD_CONTROLS,
  WORD_CONTROLS,
} from '../../prototypes/corridor/tools/word-saved-answer-controls.mjs';
const SITE = mkdtempSync(join(tmpdir(), 'vh-retained-site-')),
  OTHER_SITE = mkdtempSync(join(tmpdir(), 'vh-retained-other-')),
  LINKS = mkdtempSync(join(tmpdir(), 'vh-retained-link-')),
  SITE_LINK = join(LINKS, 'site');
symlinkSync(SITE, SITE_LINK);
const A = 'a'.repeat(64),
  B = 'b'.repeat(64),
  C = 'c'.repeat(64),
  H = 'd'.repeat(40);
function fixture(name) {
  const contract = retainedReportContracts[name],
    expected = contract.expectedCases();
  const context = {
    runId: 'current-attempt',
    verifierSha256: B,
    sourceSha256: C,
    sourceVerifiedBeforeAndAfter: true,
    engine: 'chromium',
    gitSha: H,
    site: SITE,
    artifactSha256: A,
    artifactVerifiedBeforeAndAfter: true,
    runtimeFiles: { 'corridor.js': C },
    args: [contract.producer],
  };
  const report = {
    schemaVersion: 1,
    runId: context.runId,
    verifierSha256: B,
    sourceSha256: C,
    sourceOnly: contract.sourceOnly || false,
    runtime: { engine: 'chromium', version: '145.0.1' },
    artifact: { path: context.site, sha256: A },
    viewport: { width: 390, height: 844 },
    fullAcceptance: true,
    head: H,
    summary: { total: expected.length, failed: 0 },
    results: expected.map((name) =>
      name === 'C1/sentence-home'
        ? {
            name: 'C1 · the sentence page walks on to the whole article it came from',
            pass: true,
            detail: JSON.stringify({
              present: true,
              label: 'この記事を読むread the source article',
              view: 'reader',
              reader: true,
              sheet: false,
              from: '年',
            }),
          }
        : { name, pass: true },
    ),
    sources: { verifier: B },
  };
  if (name.startsWith('word-'))
    Object.assign(report, {
      suite: name,
      inventory: expected.filter((id) => id !== 'inventory-exact'),
    });
  if (name === 'corridor-build') {
    report.site = '/actual-built/site';
    report.results[0].detail = {
      site: report.site,
      receipt: {
        mode: 'assembled',
        status: 'passed',
        gitSha: H,
        artifactSha256: C,
        modules: [{ inputs: [{ path: 'packages/domain/src/reading.ts', sha256: A }] }],
      },
    };
    report.results[1].detail = {
      mode: 'supplied',
      status: 'passed',
      artifactSha256: C,
    };
  }
  if (name === 'drift-fast') {
    context.args = [
      'run',
      'verify:drift:fast',
      '--',
      '--out',
      '/evidence/report.json',
      '--shots',
      '/evidence/shots',
    ];
    report.schemaVersion = 2;
    report.sourceSha256 = B;
    report.mode = 'fast';
    report.gate = {
      scope: 'bounded PR regression slice',
      status: 'pass',
      exitCode: 0,
    };
    report.configuration = {
      words: 3,
      scaleNavigation: 'hosted',
      chainHops: 3,
      fuzzSeeds: [1729],
      fuzzGesturesPerSeed: 12,
      soakMs: 0,
      viewport: { width: 390, height: 844, deviceScaleFactor: 2 },
    };
    report.cases = driftFastSchedule().map((row) => ({
      ...row,
      word:
        row.word ||
        (row.round
          ? `${row.gesture.startsWith('sat-') ? 'satellite' : 'root'}-${row.round}`
          : 'observed word'),
      expected: 'named predicate completed',
      outcome: 'ok',
    }));
    report.fatalError = null;
    report.pageErrors = [];
    report.totals = {
      total: expected.length,
      ok: expected.length,
      violations: 0,
      pageErrors: 0,
    };
    report.coverage = {
      matrix: {
        requestedWords: 3,
        completedWords: 3,
        themes: ['北斎', '夜'],
        encodedStates: ['surface', 'bloom', 'lock', 'front-door'],
        encodedGestures: [...new Set(report.cases.map((row) => row.gesture))],
      },
      chain: { requestedHops: 3, completedHops: 3, violations: 0 },
      fuzz: {
        status: 'sampled',
        seedsRequested: [1729],
        gesturesPerSeed: 12,
        completedBySeed: { 1729: 12 },
        violations: 0,
      },
      soak: { status: 'not-run', durationMs: 0 },
      deterministicKanaAndEquivalenceStratum: {
        status: 'verified',
        seed: '静か',
        expected: ['穏やか', 'うるさい'].map((label) => ({ label })),
        observed: Object.fromEntries(
          ['穏やか', 'うるさい'].map((word) => [
            word,
            {
              exists: true,
              interactive: true,
              satellite: true,
              onScreen: true,
            },
          ]),
        ),
      },
    };
  }
  // Reviewed fixture-only source authority: literal authored bytes and literal declaration order.
  // Never call the candidate consumer/identity derivation to manufacture its expected identity.
  if (name === 'word-saved-answer') {
    // SITE was exclusively created by this suite's own mkdtemp above.
    // Canonicalize the OS temp parent (macOS may spell it through /var), but
    // never accept a substituted symlink for the newly owned SITE itself.
    assert(lstatSync(SITE).isDirectory() && !lstatSync(SITE).isSymbolicLink());
    const ownedSite = realpathSync(SITE);
    const canonicalTemp = realpathSync(tmpdir());
    assert(ownedSite.startsWith(canonicalTemp + '/'), 'Fixture SITE escaped its temp parent');
    const root = mkdtempSync(join(ownedSite, 'retained-identity-'));
    assert.equal(realpathSync(root), root, 'Synthetic fixture root must be canonical');
    assert(lstatSync(root).isDirectory() && !lstatSync(root).isSymbolicLink());
    const app = join(root, 'prototypes/corridor');
    mkdirSync(join(app, 'modules'), { recursive: true });
    mkdirSync(join(app, 'tools'), { recursive: true });
    const entry = "import { leaf } from './modules/leaf.mjs';\nconst entry = leaf;\n";
    const leaf = 'export const leaf = 7;\n';
    const helper = '// retained fixture extraction helper byte identity\n';
    writeFileSync(join(app, 'corridor.js'), entry);
    writeFileSync(join(app, 'modules/leaf.mjs'), leaf);
    writeFileSync(join(app, 'tools/authored-corridor-source.mjs'), helper);
    const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
    const source = 'const entry = leaf;\n\nconst leaf = 7;';
    const identity = {
      schemaVersion: 1,
      sourceSha256: hash(source),
      moduleHashes: {
        'prototypes/corridor/corridor.js': hash(entry),
        'prototypes/corridor/modules/leaf.mjs': hash(leaf),
      },
      extractionHelperSha256: hash(helper),
    };
    context.root = root;
    context.sourceSha256 = identity.sourceSha256;
    report.sourceSha256 = identity.sourceSha256;
    report.applicationIdentity = identity;
  }
  return { report, context, contract };
}
test('reviewed inventories are independently fixed, including full fast schedule', () => {
  assert.deepEqual(
    Object.fromEntries(
      Object.entries(retainedReportContracts).map(([name, c]) => [name, c.expectedCases().length]),
    ),
    {
      'corridor-build': 9,
      'word-saved-answer': 88,
      'word-saved-answer-controls': 19,
      // INT-VH (2026-10-19): e9b020ee's reader-navigation rows (the 390 px Learn door added): 282 → 283;
      // merge 2: Hfix-1A item 18's three pending-save rows: 283 → 286
      // Ladder 82997bcb, accepted9a26f84d: two authored English-rung assertions,286 →288.
      // PR-7 (learner_journey_20261121 + R4-B unsaved enroll + saved promote): 288 → 290.
      // Learn and Today in the tab bar (6652592e9): the listen mark's row became two, with and without the voice: 290 → 291.
      corridor: 291,
      'corridor-a11y': 66,
      'drift-fast': 66,
      'word-saved-answer-mutation-controls': 38,
    },
  );
  assert.deepEqual(
    driftFastSchedule()
      .filter((row) => row.seed)
      .map((row) => row.gesture),
    [
      'fuzz-pinch-out',
      'fuzz-pinch-in',
      'fuzz-pinch-out',
      'fuzz-pinch-out',
      'fuzz-sat-reveal',
      'fuzz-pan',
      'fuzz-pinch-out',
      'fuzz-sat-reveal',
      'fuzz-pinch-in',
      'fuzz-sat-reveal',
      'fuzz-sat-reveal',
      'fuzz-slow-drag',
    ],
  );
});
const MUTATION = 'word-saved-answer-mutation-controls';
for (const name of Object.keys(retainedReportContracts).filter((name) => name !== MUTATION))
  test(`${name}: exact full receipt passes; one-row, omission, duplicate and wrong identity do not`, () => {
    const { report, context, contract } = fixture(name);
    const judged = contract.validate(report, context);
    assert(judged.passed, judged.errors.join(';'));
    const key = name === 'drift-fast' ? 'cases' : 'results';
    for (const mode of ['one', 'missing', 'duplicate', 'renamed', 'red']) {
      const bad = structuredClone(report);
      if (mode === 'one') bad[key] = bad[key].slice(0, 1);
      if (mode === 'missing') bad[key].pop();
      if (mode === 'duplicate') bad[key][1] = structuredClone(bad[key][0]);
      if (mode === 'renamed')
        bad[key][0][name === 'drift-fast' ? 'gesture' : 'name'] = 'undeclared';
      if (mode === 'red')
        bad[key][0][name === 'drift-fast' ? 'outcome' : 'pass'] =
          name === 'drift-fast' ? 'error' : false;
      if (name === 'drift-fast') {
        bad.totals.total = bad[key].length;
        bad.totals.ok = bad[key].length;
      } else bad.summary.total = bad[key].length;
      assert.equal(contract.validate(bad, context).passed, false, mode);
    }
    for (const patch of [{ runId: 'stale' }, { verifierSha256: C }])
      assert.equal(contract.validate(report, { ...context, ...patch }).passed, false);
    if (contract.sourceOnly)
      assert.equal(
        contract.validate(report, {
          ...context,
          sourceVerifiedBeforeAndAfter: false,
        }).passed,
        false,
      );
    else
      for (const patch of [
        { artifactSha256: C },
        { artifactVerifiedBeforeAndAfter: false },
        { site: OTHER_SITE },
        { site: join(SITE, 'missing') },
        { engine: 'webkit' },
      ])
        assert.equal(contract.validate(report, { ...context, ...patch }).passed, false);
    assert.equal(
      contract.validate(report, {
        ...context,
        args: [...context.args, '--case', 'one'],
      }).passed,
      false,
      'filtered invocation',
    );
    for (const malformed of [null, {}, [], { results: [null] }])
      assert.equal(contract.validate(malformed, context).passed, false);
  });
test('served-site identity compares real paths on both sides', () => {
  for (const name of Object.keys(retainedReportContracts)) {
    const { report, context, contract } = fixture(name);
    if (contract.sourceOnly) continue;
    for (const site of [SITE_LINK, `${SITE}/`, `${SITE_LINK}/`]) {
      const judged = contract.validate(report, { ...context, site });
      assert(judged.passed, `${name} ${site}: ${judged.errors.join(';')}`);
      const linked = structuredClone(report);
      linked.artifact.path = site;
      assert(contract.validate(linked, context).passed, `${name} report ${site}`);
    }
    const foreign = structuredClone(report);
    foreign.artifact.path = OTHER_SITE;
    assert.equal(contract.validate(foreign, context).passed, false, name);
    assert.equal(contract.validate(report, { ...context, site: '' }).passed, false, name);
  }
});
test('Drift self-declared small counts cannot replace three words, three hops or twelve exact seeded actions', () => {
  const { report, context, contract } = fixture('drift-fast');
  for (const mutate of [
    (r) => {
      r.configuration.words = 1;
      r.coverage.matrix.requestedWords = 1;
      r.coverage.matrix.completedWords = 1;
    },
    (r) => {
      r.configuration.fuzzSeeds = [];
      r.coverage.fuzz.seedsRequested = [];
    },
    (r) => {
      r.configuration.scaleNavigation = 'legacy';
    },
    (r) => {
      r.cases.find((row) => row.hop === 2).hop = 1;
    },
    (r) => {
      r.cases.find((row) => row.step === 12).step = 11;
    },
    (r) => {
      r.cases.find((row) => row.zone === 'left-edge').zone = 'right-edge';
    },
    (r) => {
      r.cases.find((row) => row.id === 'theme-camera/夜').theme = '北斎';
    },
    (r) => {
      r.fatalError = 'timeout';
    },
    (r) => {
      r.pageErrors = ['setup failed'];
    },
    (r) => {
      r.runtime.version = null;
    },
    (r) => {
      r.coverage.deterministicKanaAndEquivalenceStratum.observed['うるさい'].interactive = false;
    },
  ]) {
    const bad = structuredClone(report);
    mutate(bad);
    assert.equal(contract.validate(bad, context).passed, false);
  }
});
test('Release runner binds publisher and quiz cases to this attempt and rejects the loose Drift route', async () => {
  const out = mkdtempSync(join(tmpdir(), 'release-evidence-'));
  const schedule = batteryGates(out, { KAIRO_VERIFIED_ARTIFACT_SHA256: A });
  const gates = [],
    expected = [];
  // Even a child that wrote a plausible success receipt can fail or hang before exiting.
  const child = `
    const [path, payload, fault] = process.argv.slice(1);
    const value = { runId: process.env.KAIRO_GATE_RUN_ID, ...JSON.parse(payload) };
    if (fault === 'missing-run') delete value.runId;
    if (fault !== 'missing') require('node:fs').writeFileSync(path, JSON.stringify(value));
    if (fault === 'failed') process.exit(7);
    if (fault === 'timed-out') setInterval(() => {}, 1000);
  `;
  function attempt(name, report, value, outcome = 0, fault = '') {
    const path = join(out, name + '.json');
    gates.push({
      name,
      command: process.execPath,
      args: ['-e', child, path, JSON.stringify(value), fault],
      timeoutMs: fault === 'timed-out' ? 700 : 10000,
      report: { ...report, path },
    });
    expected.push(outcome);
  }
  for (const { name, requiredPath, report } of schedule) {
    if (!['publisher', 'tutor-quiz'].includes(report?.type)) continue;
    const { mode, engine, offlineFault } = report;
    const source = readFileSync(join(ROOT, requiredPath), 'utf8');
    const verifierSha256 = digestOf(source);
    // Read the producer's literal calls without running a browser. The gate owns its own list.
    const names = [...source.matchAll(/await (checkUi|check)\(\s*'([^']+)'/gu)]
      .filter(([, method]) => method === (mode === 'ui' ? 'checkUi' : 'check'))
      .map(([, , id]) => id);
    if (mode === 'ui') {
      assert.match(source, /for \(const action of \['save', 'open'\]\)/u);
      for (const action of ['save', 'open'])
        names.push(action + '-pressed-before-the-reading-lands-is-still-done');
    }
    const results = names.map((name) => {
      const action = /^(save|open)-pressed-/u.exec(name)?.[1];
      const detail = action ? { action, text: '見出し' } : { completed: true };
      return { name, pass: true, ...(mode === 'ui' ? { detail } : {}) };
    });
    const value = mode
      ? {
          format: 'kairo-publisher-reading-verification',
          v: 1,
          mode,
          results,
          artifact: { sha256: A },
          sources: [{ path: join(ROOT, requiredPath), sha256: verifierSha256 }],
          observations:
            mode === 'ui'
              ? { runtime: { engine, version: '145.1', protocol: 'https', offlineFault } }
              : { synthetic: { exactTextSha256: B } },
          passed: names.length,
          failed: 0,
        }
      : {
          format: 'kairo-tutor-quiz-storage-verification',
          v: 1,
          engine,
          version: '145.1',
          verifierSha256,
          artifactSha256: A,
          errors: [],
          external: [],
          results: results.map((row) => ({ ...row, storedBeforeSha256: B })),
        };
    attempt(name, report, value);
    if (engine === 'webkit') continue;
    const bad = (label, patch, reason) =>
      attempt(name + '-' + label, report, { ...value, ...patch }, reason);
    bad(
      'duplicate',
      { results: value.results.map(() => value.results[0]) },
      /incomplete or duplicated/u,
    );
    bad('cut', { results: value.results.slice(0, -1) }, /incomplete or duplicated/u);
    bad(
      'red',
      { results: [{ ...value.results[0], pass: false }, ...value.results.slice(1)] },
      /failed or unfinished/u,
    );
    bad(
      'hidden-red',
      {
        results: [
          { ...value.results[0], [mode ? 'error' : 'reason']: 'failed' },
          ...value.results.slice(1),
        ],
      },
      /reported a row error/u,
    );
    bad('foreign', mode ? { artifact: { sha256: C } } : { artifactSha256: C }, /another artifact/u);
    bad(
      'old-source',
      mode ? { sources: [{ sha256: C }] } : { verifierSha256: C },
      /another verifier/u,
    );
    bad('old-run', { runId: 'stale' }, /run nonce differs/u);
    if (mode === 'contracts') {
      bad('no-text', { observations: {} }, /Missing publisher text/u);
    } else {
      const empty = { name: results[0].name, pass: true };
      bad(
        'no-observation',
        { results: [empty, ...value.results.slice(1)] },
        /Missing observation/u,
      );
      bad(
        'no-version',
        mode
          ? { observations: { runtime: { engine, protocol: 'https', offlineFault } } }
          : { version: '' },
        /browser version/u,
      );
      if (mode) {
        const swapped = structuredClone(results);
        swapped.find((row) => row.detail.action === 'open').detail.action = 'save';
        bad('same-action', { results: swapped }, /press result/u);
      }
    }
    if (mode === 'ui')
      bad(
        'eight',
        { results: Array(8).fill(value.results[0]), passed: 8 },
        /incomplete or duplicated/u,
      );
    if (!mode) {
      attempt('after-write-failed', report, value, 7, 'failed');
      attempt('after-write-timeout', report, value, 124, 'timed-out');
      attempt('no-receipt', report, value, /ENOENT|Required receipt missing/u, 'missing');
      attempt('no-attempt', report, value, /another attempt/u, 'missing-run');
    }
  }
  const { report } = fixture('drift-fast');
  delete report.runId;
  report.artifact.sha256 = C;
  attempt(
    'loose-drift',
    { type: 'drift', artifactSha256: A },
    report,
    /Unknown receipt contract: drift/u,
  );
  const result = await runGates({ gates, root: SITE, out });
  assert.equal(result.status, 'failed');
  assert.equal(expected.filter((code) => code === 0).length, 5, 'All five release gate variants');
  assert.equal(result.gates.length, expected.length);
  for (const [index, reason] of expected.entries()) {
    const { name, exitCode, detail } = result.gates[index];
    assert.equal(exitCode, reason instanceof RegExp ? 78 : reason, name + ' ' + detail);
    if (reason instanceof RegExp) assert.match(detail, reason, name);
  }
});
test('Drift release adapter requires its full matrix, chain, seed and build', () => {
  const { report, context, contract } = fixture('drift-fast');
  const out = mkdtempSync(join(tmpdir(), 'release-drift-'));
  const drift = batteryGates(out, {}).find((gate) => gate.name === 'drift-fast');
  assert.equal(drift.report, undefined, 'Drift must have no second, weaker receipt route');
  const declaration = gateEvidenceDeclaration(drift, ROOT, out);
  assert.deepEqual(declaration, { kind: 'adapter', name: 'drift-fast' });
  report.sourceSha256 = digestOf(readFileSync(join(ROOT, contract.producer)));
  // A file's time comes from the kernel's coarser clock and can stand some milliseconds before Date's: the gate starts
  // a second before its receipt is written, as every real one does.
  const startedAt = new Date(Date.now() - 1000).toISOString();
  mkdirSync(join(out, drift.name));
  const admit = (value) => {
    writeFileSync(join(out, drift.name, 'report.json'), JSON.stringify(value));
    return validateGateEvidence(drift, declaration, { ...context, out, root: ROOT, startedAt });
  };
  assert.deepEqual(admit(report).obligation.observedCases, contract.expectedCases());
  const changed = (coverage) => admit({ ...report, coverage: { ...report.coverage, ...coverage } });
  const { matrix, chain, fuzz } = report.coverage;
  assert.throws(
    () => changed({ matrix: { ...matrix, requestedWords: undefined, completedWords: undefined } }),
    /Incomplete matrix coverage/u,
  );
  assert.throws(
    () => changed({ chain: { ...chain, requestedHops: undefined, completedHops: undefined } }),
    /Incomplete chain/u,
  );
  assert.throws(
    () => changed({ fuzz: { ...fuzz, seedsRequested: [] } }),
    /Incomplete seeded fuzz/u,
  );
  assert.throws(
    () => admit({ ...report, artifact: { ...report.artifact, sha256: C } }),
    /Wrong\/unverified served artifact/u,
  );
});
test('Corridor C1 admits only the article-backed sentence-home walk, never the always-true fallback', () => {
  const { report, context, contract } = fixture('corridor');
  assert.deepEqual(contract.validate(report, context).errors, []);
  const fallback = structuredClone(report);
  Object.assign(
    fallback.results.find((row) => row.name.startsWith('C1 ·')),
    {
      name: 'C1 · a sentence with no shelf article shows no door onto nothing',
      detail: 'no article-backed sentence page reached in this walk — honest absence path',
    },
  );
  assert.equal(contract.validate(fallback, context).passed, false, 'fallback branch');
  const both = structuredClone(report);
  both.results.push({
    name: 'C1 · a sentence with no shelf article shows no door onto nothing',
    pass: true,
  });
  both.summary.total++;
  assert.equal(contract.validate(both, context).passed, false, 'fallback beside article row');
  for (const detail of [
    undefined,
    'not json',
    JSON.stringify({ present: false, reader: true, sheet: false }),
    JSON.stringify({ present: true, reader: false, sheet: false }),
    JSON.stringify({ present: true, reader: true, sheet: true }),
    JSON.stringify({ present: true, reader: true }),
  ]) {
    const bad = structuredClone(report);
    bad.results.find((row) => row.name.startsWith('C1 ·')).detail = detail;
    assert.equal(contract.validate(bad, context).passed, false, String(detail));
  }
});
test('build proof binds assembled Git source and reused artifact separately from the served candidate', () => {
  const { report, context, contract } = fixture('corridor-build');
  for (const mutate of [
    (r) => {
      r.results[0].detail.receipt.gitSha = 'other';
    },
    (r) => {
      r.results[1].detail.artifactSha256 = A;
    },
    (r) => {
      r.results[0].detail.receipt.modules = [];
    },
    (r) => {
      r.runtime.engine = 'webkit';
    },
  ]) {
    const bad = structuredClone(report);
    mutate(bad);
    assert.equal(contract.validate(bad, context).passed, false);
  }
});
const ROOT = fileURLToPath(new globalThis.URL('../..', import.meta.url));
const MUTATION_PRODUCER = 'prototypes/corridor/tools/test-word-saved-answer.mjs';
const digestOf = (bytes) => createHash('sha256').update(bytes).digest('hex');
const pinnedPaths = {
  'corridor.js': 'prototypes/corridor/corridor.js',
  'test-word-saved-answer.mjs': MUTATION_PRODUCER,
  'word-saved-answer-controls.mjs': 'prototypes/corridor/tools/word-saved-answer-controls.mjs',
  'authored-corridor-source.mjs': 'prototypes/corridor/tools/authored-corridor-source.mjs',
  'verify-learning-record.mjs': 'prototypes/corridor/tools/verify-learning-record.mjs',
  'dict-v2/index.json': 'prototypes/corridor/data/share_alike/dict-v2/index.json',
  'dict.json': 'prototypes/corridor/data/share_alike/dict.json',
  'words.json': 'prototypes/corridor/data/share_alike/words.json',
};
const learningInventory = [
  'saved-reading-selects-the-same-target-for-context-and-recall',
  'grade-rejection-keeps-schedule-log-stats-and-session-with-double-tap-guard',
  'queued-grade-recomputes-latest-card-and-preserves-concurrent-log-and-stats',
  'not-recalled-forces-again-even-if-another-grade-is-requested',
  'review-does-not-advance-a-replacement-session-after-ack',
  'stale-grade-refuses-removed-or-suspended-card-without-lost-latest-data',
  'undo-is-atomic-append-only-and-rejection-keeps-the-grade',
  'undo-does-not-overwrite-a-later-card-change',
  'acknowledged-grade-disposes-question-view-and-clears-transient-response-state',
  'undo-after-ungraded-skip-restores-the-actual-graded-item-and-removes-only-its-reinsertion',
  'timed-practice-short-step-records-only-the-first-scheduled-grade',
  'dojo-evidence-waits-for-ack-and-never-creates-schedule-state',
  'show-answer-turns-the-card-without-a-write-and-ignores-a-second-press',
  'word-review-render-fixture-starts-unbound',
  'word-review-shows-and-binds-its-saved-answer',
  'word-review-unavailable-face-refuses-grades-and-writes-nothing',
  'word-review-changed-answer-refuses-both-producers-and-asks-for-a-fresh-look',
  'quiz-answer-next-and-close-use-only-acknowledged-run-and-ignore-stale-buttons',
  'lesson-completion-atomically-files-score-and-evidence-after-ack',
  'explicit-enrollment-batch-is-one-save-deduplicated-and-keeps-deep-word-provenance',
  'probe-mint-and-evidence-wait-together-and-double-input-cannot-mint-twice',
  'preference-step-merges-latest-pacing-without-publishing-unacknowledged-value',
  'pace-panel-offers-three-presets-and-names-a-hand-set-schedule-custom',
  'g2-definitions-lifted-from-the-authored-source',
  'g2-identity-is-the-word-as-it-reads-never-the-spelling-alone',
  'g2-depth-boundaries-need-stability-and-present-recall',
  'g2-a-different-reading-or-entry-is-at-most-met-and-never-rings',
  'g2-golden-訳-read-やく-never-inherits-わけ',
  'g2-not-yet-outranks-until-an-unrevoked-good-review-after-it',
  'g2-kept-is-review-or-a-list-for-the-same-word-only',
  'g2-a-look-up-writes-the-encounter-ledger-only-once-a-day',
  'g2-his-correction-writes-met-only-and-toggles',
  'g2-the-roots-validate-strictly-and-keep-later-versions',
  'g2-help-per-1000-characters-counts-first-readings-once',
  'g2-a-kept-word-answers-cold-from-its-own-card',
  'hfix1b-me-reads-one-count-so-unaided-never-exceeds-read',
  'ticket-return-retains-published-grade-acknowledged-without-an-extra-write',
  'ticket-return-retains-published-grade-unacknowledged-without-an-extra-write',
  'ticket-continuation-and-independent-reader-position-write-do-not-replay-grades',
];
const tapOutput = (marker, rows) => {
  const ids = Object.keys(rows),
    failed = ids.filter((id) => !rows[id]).length;
  return [
    marker,
    'TAP version 13',
    ...ids.map((id, i) => `${rows[id] ? 'ok' : 'not ok'} ${i + 1} - ${id} synthetic row`),
    `1..${ids.length}`,
    `# tests ${ids.length}`,
    '# suites 0',
    `# pass ${ids.length - failed}`,
    `# fail ${failed}`,
    '# cancelled 0',
    '# skipped 0',
    '# todo 0',
    '',
  ].join('\n');
};
// Synthetic, labelled: no child here ran. It is shaped like runControls' output from the current
// control tables and pinned files, so the consumer's positive path and each negative can execute.
function syntheticMutationControls({
  word = WORD_CONTROLS,
  learning = LEARNING_RECORD_CONTROLS,
  learningCases = learningInventory,
} = {}) {
  const authored = readAuthoredCorridor(join(ROOT, 'prototypes/corridor'));
  const pins = Object.fromEntries(
    Object.entries({
      ...pinnedPaths,
      ...Object.fromEntries(
        authored.files.map((file) => [file.path, `prototypes/corridor/${file.path}`]),
      ),
    }).map(([key, path]) => [key, { path, sha256: digestOf(readFileSync(join(ROOT, path))) }]),
  );
  const authoredSha256 = digestOf(authored.source),
    model = { records: {}, stdout: {}, stderr: {}, receipts: {} };
  const verdicts = [],
    childIds = [];
  const add = (id, kind, name, table, rows) => {
    const control = name ? table[name] : null,
      source = name ? digestOf(`synthetic ${id} ${authoredSha256}`) : authoredSha256;
    const failed = Object.keys(rows).filter((key) => !rows[key]);
    const verdict = name
      ? {
          suite: kind === 'tap' ? 'test-word-saved-answer' : 'verify-learning-record',
          control: name,
          note: control.note,
          verdict: 'killed',
          failed,
        }
      : null;
    if (verdict) verdicts.push({ ...verdict, child: id });
    childIds.push(id);
    model.records[id] = {
      format: 'd23-child-evidence',
      version: 1,
      child: id,
      kind,
      role: name ? 'control' : 'baseline',
      control: name,
      mutation: {
        table: name ? (kind === 'tap' ? 'WORD_CONTROLS' : 'LEARNING_RECORD_CONTROLS') : null,
        edits: name ? control.edits : null,
        authoredSha256,
        sourceSha256: source,
      },
      marker:
        kind === 'tap'
          ? `# d23-source ${name || 'baseline'} ${name ? control.edits.length : 0} ${source}`
          : name
            ? `CONTROL-APPLIED ${name} ${source}`
            : null,
      status: name ? 1 : 0,
      signal: null,
      error: null,
      receipt: null,
      observation: { complete: true, problems: [], rows },
      verdict,
    };
    if (kind === 'tap') {
      model.stdout[id] = tapOutput(model.records[id].marker, rows);
      model.stderr[id] = '';
    } else {
      const results = Object.entries(rows).map(([result, ok]) =>
        ok
          ? { name: result, pass: true }
          : { name: result, pass: false, diagnostic: `FAIL ${result}: bit` },
      );
      model.receipts[id] = {
        format: 'kairo-learning-acknowledgment-tests',
        version: 1,
        ...(name ? { control: name } : {}),
        sourceSha256: source,
        results,
        pass: results.every((result) => result.pass),
      };
      model.stdout[id] =
        (name ? `CONTROL-APPLIED ${name} ${source}\n` : '') +
        results.map((result) => `${result.pass ? 'PASS' : 'FAIL'} ${result.name}\n`).join('');
      model.stderr[id] = results
        .filter((result) => !result.pass)
        .map((result) => `${result.diagnostic}\n`)
        .join('');
    }
  };
  const tapRows = (witnesses = []) =>
    Object.fromEntries(PRODUCER_WORD_INVENTORY.map((id) => [id, !witnesses.includes(id)]));
  add('tap-baseline', 'tap', null, word, tapRows());
  for (const [name, control] of Object.entries(word))
    add(`tap-${name}`, 'tap', name, word, tapRows(control.witnesses));
  const learningRows = (witnesses = []) =>
    Object.fromEntries(learningCases.map((id) => [id, !witnesses.includes(id)]));
  add('learning-baseline', 'receipt', null, learning, learningRows());
  for (const [name, control] of Object.entries(learning))
    add(`learning-${name}`, 'receipt', name, learning, learningRows(control.witnesses));
  model.report = {
    synthetic: 'lane-D unit fixture; no child process ran',
    format: 'd23-control-admission',
    version: 2,
    root: ROOT,
    execPath: process.execPath,
    nodeVersion: process.version,
    phase: {
      children: childIds.length,
      expectedChildren: childIds.length,
      controls: verdicts.length,
      bounds: {
        timeoutMs: 300000,
        killSignal: 'SIGKILL',
        maxBufferBytesPerStream: 16777216,
      },
      totalBound: null,
    },
    pins: { before: pins, after: structuredClone(pins), stable: true },
    stage: { dir: 'assessment-stage', files: {} },
    inventory: [...PRODUCER_WORD_INVENTORY],
    learningInventory: [...learningCases],
    childIds,
    verdicts,
    pass: true,
  };
  return model;
}
function materialize(model) {
  const out = mkdtempSync(join(tmpdir(), 'vh-mutation-controls-')),
    gate = join(out, MUTATION),
    startedAt = new Date(Date.now() - 60_000).toISOString();
  mkdirSync(join(gate, 'children'), { recursive: true });
  const children = [];
  for (const id of model.report.childIds) {
    const record = structuredClone(model.records[id]);
    for (const stream of ['stdout', 'stderr']) {
      const bytes = Buffer.from(model[stream][id], 'utf8');
      writeFileSync(join(gate, 'children', `${id}.${stream}`), bytes);
      record[stream] = {
        path: `${id}.${stream}`,
        bytes: bytes.length,
        sha256: digestOf(bytes),
      };
    }
    if (model.receipts[id]) {
      const bytes = Buffer.from(JSON.stringify(model.receipts[id], null, 2) + '\n', 'utf8');
      mkdirSync(join(gate, `${id}-fixture`));
      writeFileSync(join(gate, `${id}-fixture`, 'learning-record.json'), bytes);
      record.receipt = {
        path: `${id}-fixture/learning-record.json`,
        bytes: bytes.length,
        sha256: digestOf(bytes),
      };
    }
    const bytes = Buffer.from(JSON.stringify(record, null, 2) + '\n', 'utf8');
    writeFileSync(join(gate, 'children', `${id}.json`), bytes);
    children.push({
      child: id,
      role: record.role,
      control: record.control,
      evidence: `children/${id}.json`,
      evidenceSha256: digestOf(bytes),
      complete: record.observation.complete,
      problems: record.observation.problems,
      verdict: record.verdict?.verdict ?? null,
    });
  }
  const report = { ...model.report, children };
  delete report.childIds;
  writeFileSync(join(gate, 'controls-report.json'), JSON.stringify(report, null, 2) + '\n');
  const context = {
    root: ROOT,
    out,
    gateId: MUTATION,
    startedAt,
    args: [MUTATION_PRODUCER, '--controls'],
    verifierSha256: digestOf(readFileSync(join(ROOT, MUTATION_PRODUCER))),
    sourceVerifiedBeforeAndAfter: true,
    readReport: (path) => JSON.parse(readFileSync(join(gate, path), 'utf8')),
  };
  return { report, context, gate };
}
const judgeMutation = (model, patch = (fx) => fx) => {
  const fx = patch(materialize(model));
  return retainedReportContracts[MUTATION].validate(fx.report, fx.context);
};
test('word-saved-answer mutation controls: a complete synthetic schedule of 38 children is admitted', () => {
  const judged = judgeMutation(syntheticMutationControls());
  assert.deepEqual(judged.errors, []);
  assert.equal(judged.passed, true);
  assert.deepEqual(
    [...judged.observedCases].sort(),
    [...retainedReportContracts[MUTATION].expectedCases()].sort(),
  );
  assert.equal(judged.observedCases.length, 38);
});
test('word-saved-answer mutation controls: survived, missing, tampered, unstable and reduced schedules reject', () => {
  const fail = (label, model, patch) =>
    assert.equal(judgeMutation(model, patch).passed, false, label);
  const fresh = () => syntheticMutationControls();
  const retap = (m, id) => {
    m.stdout[id] = tapOutput(m.records[id].marker, m.records[id].observation.rows);
  };
  let m = fresh();
  m.records['tap-C1'].observation.rows.T1 = true;
  m.records['tap-C1'].verdict = {
    ...m.records['tap-C1'].verdict,
    verdict: 'survived',
    failed: [],
  };
  m.report.verdicts.find((row) => row.control === 'C1').verdict = 'survived';
  m.report.pass = false;
  retap(m, 'tap-C1');
  fail('survived control', m);
  m = fresh();
  m.records['tap-C1'].observation.rows.T1 = true;
  m.records['tap-C1'].verdict.failed = [];
  retap(m, 'tap-C1');
  fail('survivor relabelled killed', m);
  m = fresh();
  m.report.childIds = m.report.childIds.filter((id) => id !== 'tap-KX5');
  fail('missing child', m);
  fail('tampered child record', fresh(), (fx) => {
    const file = join(fx.gate, 'children', 'tap-C2.json');
    writeFileSync(file, readFileSync(file, 'utf8').replace('"status": 1', '"status":  1'));
    return fx;
  });
  fail('tampered child sha', fresh(), (fx) => {
    fx.report.children[3].evidenceSha256 = 'f'.repeat(64);
    return fx;
  });
  fail('tampered raw stdout', fresh(), (fx) => {
    writeFileSync(join(fx.gate, 'children', 'tap-C3.stdout'), 'ok 1 - F0\n');
    return fx;
  });
  m = fresh();
  m.report.pins.after['corridor.js'] = {
    ...m.report.pins.after['corridor.js'],
    sha256: A,
  };
  m.report.pins.stable = false;
  fail('unstable pins', m);
  m = fresh();
  m.report.pins.after['dict.json'] = {
    ...m.report.pins.after['dict.json'],
    sha256: A,
  };
  fail('pins before/after differ though marked stable', m);
  m = fresh();
  for (const side of ['before', 'after']) m.report.pins[side]['corridor.js'].sha256 = A;
  fail('stable pins of another corridor.js', m);
  for (const key of Object.keys(fresh().report.pins.before)) {
    m = fresh();
    for (const side of ['before', 'after']) delete m.report.pins[side][key];
    fail(`missing source pin ${key}`, m);
    m = fresh();
    for (const side of ['before', 'after']) m.report.pins[side][key].sha256 = A;
    fail(`wrong source hash ${key}`, m);
    m = fresh();
    for (const side of ['before', 'after']) m.report.pins[side][key].path = 'another-source.mjs';
    fail(`wrong source path ${key}`, m);
  }
  m = fresh();
  for (const side of ['before', 'after'])
    m.report.pins[side]['extra.mjs'] = { path: 'extra.mjs', sha256: A };
  fail('extra source pin', m);
  m = fresh();
  for (const record of Object.values(m.records))
    record.mutation.authoredSha256 = m.report.pins.before['corridor.js'].sha256;
  fail('raw corridor hash substituted for aggregate declaration identity', m);
  const reduced = { ...WORD_CONTROLS };
  delete reduced.KX5;
  fail('reduced self-consistent roster', syntheticMutationControls({ word: reduced }));
  fail(
    'reduced learning roster',
    syntheticMutationControls({
      learning: { RB: LEARNING_RECORD_CONTROLS.RB },
    }),
  );
  fail(
    'producer witnesses narrowed',
    syntheticMutationControls({
      word: {
        ...WORD_CONTROLS,
        C5: { ...WORD_CONTROLS.C5, witnesses: ['T12'] },
      },
    }),
  );
  m = fresh();
  Object.assign(m.records['tap-C4'], { status: null, signal: 'SIGKILL' });
  fail('timeout counted as kill', m);
  m = fresh();
  m.records['tap-C4'].error = {
    class: 'timeout',
    code: 'ETIMEDOUT',
    message: 'ETIMEDOUT',
  };
  fail('spawn error counted as kill', m);
  m = fresh();
  m.stdout['tap-C6a'] = m.stdout['tap-C6a'].replace(
    /^not ok (\d+) - T8 synthetic row$/mu,
    'ok $1 - T8 synthetic row # SKIP',
  );
  fail('skipped witness counted as kill', m);
  m = fresh();
  m.stdout['tap-C7'] = m.stdout['tap-C7'].replace('# cancelled 0', '# cancelled 1');
  fail('cancelled row', m);
  m = fresh();
  m.records['tap-C8'].observation.rows['T2.setup'] = false;
  m.records['tap-C8'].verdict.failed.push('T2.setup');
  retap(m, 'tap-C8');
  fail('witness setup red', m);
  m = fresh();
  m.records['tap-C1'].observation.rows.T4 = false;
  m.records['tap-C1'].verdict.failed.push('T4');
  retap(m, 'tap-C1');
  fail('an unrelated red row is not a clean kill even when producer labels it killed', m);
  m = fresh();
  m.records['tap-baseline'].observation.rows.T1 = false;
  retap(m, 'tap-baseline');
  fail('baseline red', m);
  m = fresh();
  m.records['tap-C10'].mutation.sourceSha256 = m.records['tap-C10'].mutation.authoredSha256;
  fail('control lifted the authored source', m);
  m = fresh();
  m.report.learningInventory.pop();
  fail('learning inventory reduced', m);
  fail(
    'a complete-looking schedule that omitted the saved-reading check everywhere',
    syntheticMutationControls({
      learningCases: learningInventory.filter(
        (id) => id !== 'saved-reading-selects-the-same-target-for-context-and-recall',
      ),
    }),
  );
  m = fresh();
  m.report.inventory.pop();
  fail('word inventory reduced', m);
  m = fresh();
  m.receipts['learning-RB'].results.find((row) => !row.pass).pass = true;
  fail('learning receipt disagrees with rows', m);
  m = fresh();
  const absent = m.receipts['learning-RB'].results.find((row) => !row.pass);
  delete absent.pass;
  fail('missing learning witness pass flag is not a measured false', m);
  m = fresh();
  const results = m.receipts['learning-baseline'].results;
  results[0] = { ...results[1] };
  fail('duplicate learning result cannot hide an omitted result', m);
  m = fresh();
  m.stderr['learning-C6b'] = '';
  fail('learning stderr differs from diagnostics', m);
  for (const args of [
    [MUTATION_PRODUCER],
    [MUTATION_PRODUCER, '--controls', '--control', 'C1'],
    ['prototypes/corridor/tools/test-word-saved-answer-controls.mjs', '--controls'],
  ])
    fail(`args ${args.join(' ')}`, fresh(), (fx) => {
      fx.context.args = args;
      return fx;
    });
  fail('source boundary unverified', fresh(), (fx) => {
    fx.context.sourceVerifiedBeforeAndAfter = false;
    return fx;
  });
  fail('another checkout', fresh(), (fx) => {
    fx.report.root = SITE;
    return fx;
  });
  fail('wrong producer identity', fresh(), (fx) => {
    fx.context.verifierSha256 = B;
    return fx;
  });
  fail('stale raw output', fresh(), (fx) => {
    fx.context.startedAt = new Date(Date.now() + 60_000).toISOString();
    return fx;
  });
  const fx = materialize(fresh());
  for (const malformed of [null, {}, [], { children: [null] }])
    assert.equal(
      retainedReportContracts[MUTATION].validate(malformed, fx.context).passed,
      false,
      JSON.stringify(malformed),
    );
});

// Exact independent schedule update for accepted Ladder82997bcb/9a26f84d.
const LADDER_CORRIDOR_RENAMES = [
  [
    'grammar · second activation opens the stage — exact word, reading, meaning and Save, the band its door, no separate Full entry button',
    'grammar · third activation opens the stage — exact word, reading, meaning and Save, the band its door, no separate Full entry button',
  ],
  [
    'grammar · the tapped word does not move, nothing is written under it, and its popup leaves it uncovered',
    'grammar · the tapped word does not move, only its own English is written under it, and its popup leaves it uncovered',
  ],
  [
    'grammar · activation from the stage opens its full entry — the popup gone, nothing under the word, the word still the chosen one',
    "grammar · activation from the stage opens its full entry — the popup gone, the word's own English held under it, the word still the chosen one",
  ],
  [
    'grammar · closing the page restores its stage and summoned reading on the chosen word',
    'grammar · closing the page restores its stage, summoned reading and English on the chosen word',
  ],
  [
    'grammar · with always-on readings, stage then page takes two activations',
    'grammar · with always-on readings, the English, the stage, then the page take three activations',
  ],
  [
    'reading, stage and page each log their depth; Back and fold log nothing; the next visit repeats the same exact word/source',
    "reading, English and page each log their depth (the meaning's 2 at the English, before any stage); the stage, Back and fold log nothing; the next visit repeats the same exact word/source",
  ],
  [
    'example tokens reach their stage through the observed reading rung, with nothing under the word',
    'example tokens reach their stage through the observed reading and English rungs, their own English kept under the word',
  ],
  [
    'bare cycle · second activation is the meaning stage',
    'bare cycle · third activation is the meaning stage, the English kept under the word',
  ],
  [
    'bare cycle · third activation opens the full entry',
    'bare cycle · fourth activation opens the full entry, the English held under the word for the way back',
  ],
  [
    'bare cycle · Back restores the same meaning stage',
    'bare cycle · Back restores the same meaning stage, its English under the word',
  ],
];
const LADDER_CORRIDOR_ADDITIONS = [
  "grammar · second activation writes the word's English under it, keeps its reading, and opens nothing",
  'bare cycle · second activation writes the English under the word, its reading kept, and opens no stage',
];
test('Corridor accepts the full authored Ladder schedule and rejects old names, omitted English rows and hidden reds', () => {
  const { report, context, contract } = fixture('corridor');
  assert.equal(contract.expectedCases().length, 291);
  assert.deepEqual(contract.validate(report, context).errors, []);
  for (const name of [
    ...LADDER_CORRIDOR_ADDITIONS,
    ...LADDER_CORRIDOR_RENAMES.map(([, current]) => current),
  ])
    assert.equal(report.results.filter((row) => row.name === name).length, 1);
  for (const [old, current] of LADDER_CORRIDOR_RENAMES) {
    assert(!contract.expectedCases().includes(old));
    const legacy = structuredClone(report);
    legacy.results.find((row) => row.name === current).name = old;
    assert.equal(contract.validate(legacy, context).passed, false, `Old Ladder name: ${old}`);
  }
  for (const name of LADDER_CORRIDOR_ADDITIONS) {
    const absent = structuredClone(report);
    absent.results = absent.results.filter((row) => row.name !== name);
    absent.summary.total--;
    assert.equal(
      contract.validate(absent, context).passed,
      false,
      `Omitted authored English row: ${name}`,
    );
    const red = structuredClone(report);
    red.results.find((row) => row.name === name).pass = false;
    assert.equal(
      contract.validate(red, context).passed,
      false,
      `Green summary cannot hide: ${name}`,
    );
    const duplicate = structuredClone(report);
    duplicate.results.push(structuredClone(duplicate.results.find((row) => row.name === name)));
    duplicate.summary.total++;
    assert.equal(
      contract.validate(duplicate, context).passed,
      false,
      `Duplicated English row: ${name}`,
    );
  }
});

const A11Y_REPLACEMENTS = [
  [
    'pointer action two opens the stage with the reading and meaning, and writes nothing under the word',
    'pointer action three opens the stage with the reading and meaning, and writes nothing under the word but its own English',
  ],
  [
    'a third action on the same word opens its full entry — the popup gone, no English under the word, the word still the chosen one',
    "a fourth action on the same word opens its full entry — the popup gone, the word's own English held under it, the word still the chosen one",
  ],
  [
    'particle pointer tap opens its quick look, never the sheet or a reveal',
    'particle pointer tap (its second, Ladder) opens its quick look, never the sheet or a reveal',
  ],
];
const A11Y_ADDITIONS = [
  'Shift+Enter next sets the English under the word, its reading kept, no stage yet',
  'pointer action two sets the English under the word, its reading kept, no stage yet',
  'keyboard Enter next sets the English under the word and keeps the selected occurrence',
  'particle pointer tap first sets its role in English under it, never the sheet, a reveal or a stage',
];
test('a11y independent 66-name roster equals parsed producer expansion', () => {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const actual = accessibilitySourceInventory(root);
  assert.equal(actual.rows.length, 66);
  assert.deepEqual(actual.diagnostics, ['a pointer touch reaches its intended control']);
  compareInventory(retainedReportContracts['corridor-a11y'].expectedCases(), actual.rows);
});
test('a11y shuffled complete receipt is accepted without weakening exact membership', () => {
  const { report, context, contract } = fixture('corridor-a11y');
  report.results.reverse();
  const result = contract.validate(report, context);
  assert.equal(result.passed, true, result.errors.join('; '));
});
for (const mutation of ['old62', 'missing', 'duplicate', 'extra', 'renamed', 'red'])
  test(`a11y rejects ${mutation} through the actual consumer`, () => {
    const { report, context, contract } = fixture('corridor-a11y');
    if (mutation === 'old62') {
      report.results = report.results.filter((row) => !A11Y_ADDITIONS.includes(row.name));
      for (const row of report.results)
        row.name = A11Y_REPLACEMENTS.find(([, current]) => current === row.name)?.[0] || row.name;
      assert.equal(report.results.length, 62);
    }
    if (mutation === 'missing') report.results.pop();
    if (mutation === 'duplicate') report.results[1] = structuredClone(report.results[0]);
    if (mutation === 'extra') report.results.push({ name: 'unreviewed extra check', pass: true });
    if (mutation === 'renamed') report.results[0].name = 'unreviewed renamed check';
    if (mutation === 'red') report.results[0].pass = false;
    report.summary = {
      total: report.results.length,
      failed: mutation === 'red' ? 1 : 0,
    };
    const result = contract.validate(report, context);
    assert.equal(result.passed, false);
    if (mutation !== 'red')
      assert(
        result.errors.includes('Missing, duplicate, extra or renamed case'),
        result.errors.join('; '),
      );
  });

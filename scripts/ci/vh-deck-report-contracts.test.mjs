import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  rmSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { receiptPaths } from './gate-evidence.mjs';
import {
  DECK_CASES,
  deckReportContracts,
  validateDeckReport,
  PERSONAL_SOURCES,
  PLACES_CASES,
  LANGUAGE_ROOMS,
  LANGUAGE_ROOM_VIEWS,
  LANGUAGE_STAMPS,
  EXPERIENCE_CASES,
  EXPERIENCE_ASSETS,
  HOST_CASES,
  KOTOBA_PILOTS,
  KOTOBA_SITES,
  PAIRED_ENGINES,
} from './vh-deck-report-contracts.mjs';
const SITE = mkdtempSync(join(tmpdir(), 'vh-deck-site-')),
  OTHER_SITE = mkdtempSync(join(tmpdir(), 'vh-deck-other-')),
  SITE_LINK = join(mkdtempSync(join(tmpdir(), 'vh-deck-link-')), 'site');
symlinkSync(SITE, SITE_LINK);
const observedReceipts = JSON.parse(
  readFileSync(new globalThis.URL('./vh-deck-observed-receipts.json', import.meta.url), 'utf8'),
);
const hash = 'a'.repeat(64),
  input = {
    id: 'kotoba-mcd',
    words: KOTOBA_PILOTS.map((id, i) => ({
      id: `word-${i}`,
      cards: [{ id, ja: '独立した固定データ。', form: '固定' }],
    })),
  };
const base = {
  engine: 'chromium',
  site: SITE,
  runId: 'current-attempt',
  artifactSha256: hash,
  verifierSha256: hash,
  artifactVerifiedBeforeAndAfter: true,
  sourceVerifiedBeforeAndAfter: true,
  sourceFiles: Object.fromEntries(PERSONAL_SOURCES.map((p) => [p, hash])),
  runtimeFiles: Object.fromEntries(EXPERIENCE_ASSETS.map((p) => [p, hash])),
  readArtifactJson: (p) =>
    p === 'decks/kotoba-mcd/deck.json'
      ? input
      : { id: p.split('/')[1], words: [{ cards: [{ id: 'card1' }] }] },
};
function context(name) {
  return {
    ...base,
    engine: [
      'redesign-docks',
      'redesign-foundation',
      'personal-collections-browser',
      'deck-player-browser',
    ].includes(name)
      ? 'all'
      : 'chromium',
    env:
      name === 'personal-host-webkit'
        ? { PERSONAL_HOST_BROWSER: 'webkit' }
        : name === 'redesign-foundation'
          ? { KAIRO_BROWSER: 'all' }
          : name === 'personal-collections-browser'
            ? { PERSONAL_BROWSERS: 'chromium,webkit' }
            : {},
  };
}
function fixture(name, c = context(name)) {
  const ids = deckReportContracts[name].expectedCases(c.engine, c),
    rows = ids.map((name) => ({ name, pass: true }));
  const r = {
    results: rows,
    artifactSha256: hash,
    verifierSha256: hash,
    site: c.site,
    runId: c.runId,
  };
  if (name === 'personal-collections-contract')
    Object.assign(r, {
      schemaVersion: 2,
      runId: c.runId,
      suite: 'personal-collections',
      passed: 15,
      checks: DECK_CASES.personal,
      completed: true,
      sources: PERSONAL_SOURCES.map((path) => ({ path, sha256: hash })),
    });
  if (name === 'legacy-drift-storage')
    Object.assign(r, {
      passed: 9,
      total: 9,
      browserErrors: [],
      evidence: Object.fromEntries(
        ['valid', 'malformed', 'quota'].map((k) => [k, { value: 'observed' }]),
      ),
    });
  if (name === 'personal-collections-browser')
    Object.assign(r, {
      status: 'passed',
      checks: ids,
      browsers: ['chromium', 'webkit'],
      browserVersions: { chromium: '153.0.7258.5', webkit: '26.0' },
      executableOverride: false,
    });
  if (name === 'redesign-foundation') {
    r.checks = ids.map((id) => {
      const [engine, width, lang] = id.split('/');
      return { engine, width: Number(width), lang, passed: true };
    });
    Object.assign(r, {
      diagnostics: [],
      browserVersions: { chromium: '153.0.7258.5', webkit: '26.0' },
      horizontalSamples: r.checks.map((row) => ({
        ...row,
        noHorizontalScroll: true,
        stage: 'return-to-read-after-dictionary',
      })),
    });
  }
  if (name === 'redesign-docks')
    Object.assign(r, {
      suite: 'redesign-docks',
      pass: true,
      passed: 24,
      expectedCases: 24,
      results: ids.map((id) => {
        const [engine, lang, width, kind] = id.split('/');
        return { engine, lang, width: Number(width), kind, passed: true, browserVersion: '153' };
      }),
    });
  if (name === 'n2n1-decks-browser')
    Object.assign(r, {
      status: 'passed',
      viewport: { width: 390, height: 844 },
      decks: ['n2', 'n1', 'senmon', 'kotoba-master'].map((id) => ({ id, words: 1, cards: 1 })),
      tours: ['n2', 'n1', 'senmon', 'kotoba-master'].flatMap((id) =>
        ['hokusai', 'yoru'].map((world) => ({
          id,
          world,
          furigana: true,
          defJa: true,
          englishFolds: true,
          tapToDefine: true,
          offline: true,
        })),
      ),
    });
  if (name.startsWith('personal-host-'))
    Object.assign(r, {
      schemaVersion: 2,
      runId: c.runId,
      status: 'PASS',
      completed: true,
      engine: name.slice('personal-host-'.length),
      browserVersion: '153',
      errors: [],
      ...Object.fromEntries(HOST_CASES.map((id) => [id, true])),
    });
  if (name === 'redesign-language')
    Object.assign(r, {
      artifact: c.site,
      results: ids.map((id) => {
        const [language, room] = id.split('/');
        const view = LANGUAGE_ROOM_VIEWS[room];
        return {
          room,
          language,
          view,
          shell: { view, stamp: LANGUAGE_STAMPS[view], quiet: false, activeTabs: 1, tabs: 1 },
          issues: [],
          contractIssues: [],
          inspected: language === 'EN' ? 12 : 0,
        };
      }),
      errors: [],
      issues: [],
    });
  if (name === 'places-layout')
    Object.assign(r, {
      suite: 'places-layout',
      pass: true,
      passed: PLACES_CASES.length,
      failed: 0,
      completedAt: '2026-10-19T00:00:00Z',
    });
  if (name === 'experience-require-skip')
    Object.assign(r, {
      checks: ids.map((id) => ({
        id,
        status: 'pass',
        expected: 'contract',
        observed: 'actual observation',
      })),
      requiredSkip: true,
      root: c.site,
      summary: { passed: EXPERIENCE_CASES.length, failed: 0, skipped: 0 },
      finished: '2026-10-19T00:00:00Z',
      finalState: { taken: [{}] },
      pageErrors: [],
      providerRequests: [],
      assetsChangedDuringRun: false,
      assetHashes: c.runtimeFiles,
      assetHashesAtEnd: c.runtimeFiles,
    });
  if (name === 'deck-player-browser')
    Object.assign(r, {
      schemaVersion: 2,
      runId: c.runId,
      scope: 'full',
      failures: 0,
      engines: ['chromium', 'webkit'],
      browserVersions: { chromium: '153', webkit: '26' },
      results: ids.map((id) => {
        const [engine, key, ...suffix] = id.split('/');
        const site = KOTOBA_SITES.find((s) => s.id === key),
          pilot = Number(key.slice(1)) >= 47 && Number(key.slice(1)) <= 54;
        return {
          engine: engine === 'data' ? null : engine,
          caseId: key + (!pilot && suffix.length ? '/' + suffix.join('/') : ''),
          fixture: pilot
            ? { deckId: suffix[0], wordId: suffix[1], cardId: suffix[2], cardSha256: suffix[3] }
            : null,
          name: site.name,
          pass: true,
        };
      }),
    });
  return r;
}
function damage(r, name, mode) {
  let rows = r.results;
  if (
    [
      'personal-collections-contract',
      'personal-collections-browser',
      'redesign-foundation',
      'experience-require-skip',
    ].includes(name)
  )
    rows = r.checks;
  if (name === 'n2n1-decks-browser') rows = r.tours;
  if (name.startsWith('personal-host-')) {
    r[HOST_CASES[0]] = false;
    return;
  }
  if (mode === 'drop') rows.pop();
  if (mode === 'dup') rows[1] = structuredClone(rows[0]);
  if (mode === 'empty') rows.length = 0;
}
for (const name of Object.keys(deckReportContracts))
  test(`${name}: complete exact receipt and negative rosters`, () => {
    const c = context(name),
      good = fixture(name, c);
    assert.deepEqual(validateDeckReport(name, good, c).errors, [], name);
    for (const mode of ['drop', 'dup', 'empty']) {
      const r = structuredClone(good);
      damage(r, name, mode);
      assert.equal(validateDeckReport(name, r, c).passed, false, `${name}/${mode}`);
    }
    for (const args of [['--case='], ['--case=tap'], ['--core-only']])
      assert.equal(validateDeckReport(name, good, { ...c, args }).passed, false);
    assert.equal(
      validateDeckReport(name, good, { ...c, env: { ...c.env, KOTOBA_ONLY: '' } }).passed,
      false,
    );
  });
test('all malformed reports, empty rosters and unknown producers reject', () => {
  for (const name of Object.keys(deckReportContracts))
    for (const r of [null, {}, { results: [null], checks: [null], passed: 999, failed: 0 }])
      assert.equal(validateDeckReport(name, r, context(name)).passed, false, name);
  assert.equal(validateDeckReport('unidentified', {}).passed, false);
});
test('rich evidence, identity, SKIP and fixture identities cannot be self-certified', () => {
  for (const [name, mutate] of [
    [
      'personal-collections-contract',
      (r) => {
        r.sources[0].sha256 = 'b'.repeat(64);
      },
    ],
    [
      'personal-collections-contract',
      (r) => {
        r.runId = 'stale';
      },
    ],
    [
      'personal-host-chromium',
      (r) => {
        r.errors.push('page error');
      },
    ],
    [
      'personal-host-webkit',
      (r) => {
        r.engine = 'chromium';
      },
    ],
    [
      'redesign-foundation',
      (r) => {
        r.horizontalSamples[0].noHorizontalScroll = false;
      },
    ],
    [
      'redesign-docks',
      (r) => {
        r.results[0].browserVersion = '';
      },
    ],
    [
      'redesign-language',
      (r) => {
        r.results[0].shell.stamp = 'wrong';
      },
    ],
    [
      'redesign-language',
      (r) => {
        r.results[0].contractIssues.push('wrong chrome');
      },
    ],
    [
      'n2n1-decks-browser',
      (r) => {
        r.decks[0].cards = 999;
      },
    ],
    [
      'n2n1-decks-browser',
      (r) => {
        r.tours[0].offline = false;
      },
    ],
    [
      'experience-require-skip',
      (r) => {
        r.requiredSkip = false;
      },
    ],
    [
      'experience-require-skip',
      (r) => {
        r.assetHashesAtEnd = { ...r.assetHashesAtEnd, 'corridor.js': 'b'.repeat(64) };
      },
    ],
    [
      'deck-player-browser',
      (r) => {
        r.results.find((row) => row.fixture).fixture.cardSha256 = 'b'.repeat(64);
      },
    ],
    [
      'deck-player-browser',
      (r) => {
        const a = r.results.filter((row) => row.fixture && row.caseId === 'K047');
        a[1].fixture = structuredClone(a[0].fixture);
      },
    ],
    [
      'deck-player-browser',
      (r) => {
        r.results.find(
          (row) =>
            !row.fixture && !KOTOBA_SITES.find((s) => s.id === row.caseId?.split('/')[0])?.dynamic,
        ).name = 'weaker substitute';
      },
    ],
    [
      'deck-player-browser',
      (r) => {
        r.scope = 'partial:tap';
      },
    ],
    [
      'deck-player-browser',
      (r) => {
        r.results[0].pass = false;
      },
    ],
  ]) {
    const r = fixture(name);
    mutate(r);
    assert.equal(validateDeckReport(name, r, context(name)).passed, false, name);
  }
});
test('producer-specific engine scopes are enforced', () => {
  assert.equal(
    validateDeckReport('personal-host-webkit', fixture('personal-host-webkit'), {
      ...context('personal-host-webkit'),
      env: {},
    }).passed,
    false,
  );
  assert.equal(
    validateDeckReport('personal-collections-browser', fixture('personal-collections-browser'), {
      ...context('personal-collections-browser'),
      env: { PERSONAL_BROWSERS: 'chromium' },
    }).passed,
    false,
  );
  assert.equal(
    validateDeckReport('redesign-foundation', fixture('redesign-foundation'), {
      ...context('redesign-foundation'),
      engine: 'webkit',
      env: { KAIRO_BROWSER: 'webkit' },
    }).passed,
    false,
  );
  for (const [name, narrowed] of [
    ['personal-collections-browser', { PERSONAL_BROWSERS: 'chromium' }],
    ['redesign-foundation', { KAIRO_BROWSER: 'chromium' }],
  ]) {
    const single = fixture(name);
    single.checks = single.checks.filter((row) =>
      typeof row === 'string' ? row.startsWith('chromium: ') : row.engine === 'chromium',
    );
    if (single.horizontalSamples)
      single.horizontalSamples = single.horizontalSamples.filter((x) => x.engine === 'chromium');
    single.browsers &&= ['chromium'];
    single.browserVersions = { chromium: single.browserVersions.chromium };
    for (const c of [
      context(name),
      { ...context(name), engine: 'chromium', env: { ...context(name).env, ...narrowed } },
    ])
      assert.equal(validateDeckReport(name, single, c).passed, false, `${name} single engine`);
    assert.deepEqual(
      deckReportContracts[name].expectedCases('chromium', {
        ...context(name),
        env: narrowed,
      }),
      deckReportContracts[name].expectedCases('all', context(name)),
      `${name} roster is independent of the declaration`,
    );
  }
  for (const [name, mutate] of [
    ['personal-collections-browser', (r) => delete r.browserVersions.webkit],
    ['personal-collections-browser', (r) => (r.browserVersions.chromium = '')],
    ['personal-collections-browser', (r) => delete r.browserVersions],
    ['personal-collections-browser', (r) => (r.executableOverride = true)],
    ['personal-collections-browser', (r) => delete r.executableOverride],
    ['redesign-foundation', (r) => delete r.browserVersions.chromium],
    ['redesign-foundation', (r) => (r.browserVersions.webkit = '')],
    ['redesign-foundation', (r) => delete r.browserVersions],
    ['redesign-docks', (r) => delete r.results.at(-1).browserVersion],
    ['personal-host-webkit', (r) => delete r.browserVersion],
  ]) {
    const r = fixture(name);
    mutate(r);
    assert.equal(validateDeckReport(name, r, context(name)).passed, false, `${name} version`);
  }
  assert.deepEqual(PAIRED_ENGINES, ['chromium', 'webkit']);
  for (const name of [
    'places-layout',
    'experience-require-skip',
    'redesign-language',
    'n2n1-decks-browser',
    'legacy-drift-storage',
  ])
    assert.equal(
      validateDeckReport(name, fixture(name), { ...context(name), engine: 'webkit' }).passed,
      false,
      name,
    );
});
test('independent published obligation counts cover all variants', () => {
  assert.equal(LANGUAGE_ROOMS.length, 115);
  assert.equal(PLACES_CASES.length, 101);
  // PR-7 (learner_journey_20261121): +1 explicit Save/Start separation case (42 → 43)
  assert.equal(EXPERIENCE_CASES.length, 43);
  // INT-VH (2026-10-19): +2 Hfix-1B deck rows (K161, K162)
  assert.equal(KOTOBA_SITES.length, 154);
});
test('served-site identity compares real paths on both sides', () => {
  const field = {
    'n2n1-decks-browser': 'site',
    'redesign-language': 'artifact',
    'experience-require-skip': 'root',
  };
  for (const [name, key] of Object.entries(field)) {
    const good = fixture(name);
    for (const site of [SITE_LINK, `${SITE}/`, `${SITE_LINK}/`]) {
      assert.deepEqual(
        validateDeckReport(name, good, { ...context(name), site }).errors,
        [],
        `${name} context ${site}`,
      );
      assert.deepEqual(
        validateDeckReport(name, { ...good, [key]: site }, context(name)).errors,
        [],
        `${name} receipt ${site}`,
      );
    }
    for (const site of [OTHER_SITE, join(SITE, 'missing'), ''])
      assert.equal(
        validateDeckReport(name, { ...good, [key]: site }, context(name)).passed,
        false,
        `${name} foreign ${site}`,
      );
  }
});
test('redesign-language admits the receipt where the producer path resolution writes it', () => {
  const runnerTemp = mkdtempSync(join(tmpdir(), 'vh-language-')),
    gate = join(runnerTemp, 'redesign-language');
  const child = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      [
        `import { resolveCorridorEvidence } from ${JSON.stringify(new globalThis.URL('../resolve-corridor-site.mjs', import.meta.url).href)};`,
        `import { uiLanguageReportPath } from ${JSON.stringify(new globalThis.URL('../../tools/ui-language-report.mjs', import.meta.url).href)};`,
        'process.stdout.write(uiLanguageReportPath(resolveCorridorEvidence()));',
      ].join('\n'),
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, KAIRO_EVIDENCE_DIR: gate, CI: '1', RUNNER_TEMP: runnerTemp },
    },
  );
  assert.equal(child.status, 0, child.stderr);
  const written = child.stdout;
  mkdirSync(dirname(written), { recursive: true });
  writeFileSync(written, JSON.stringify(fixture('redesign-language')));
  const [declared] = deckReportContracts['redesign-language'].paths;
  const found = receiptPaths(gate, declared);
  assert.equal(realpathSync(found), realpathSync(written));
  assert.throws(() => receiptPaths(gate, 'report.json'), /got 0/u);
  assert.deepEqual(
    validateDeckReport(
      'redesign-language',
      JSON.parse(readFileSync(found, 'utf8')),
      context('redesign-language'),
    ).errors,
    [],
  );
});
test('independent observed producer receipts meet the pinned rosters', () => {
  const language = structuredClone(observedReceipts['redesign-language'].report);
  language.artifact = SITE;
  const c = context('redesign-language');
  assert.deepEqual(validateDeckReport('redesign-language', language, c).errors, []);
  const japanese = language.results.findLastIndex((row) => row.language === '日本語');
  for (const mutate of [
    (r) => r.results.splice(japanese, 1),
    (r) => r.results.push({ ...r.results[0], room: 'undeclared-room' }),
    (r) => (r.results[1] = structuredClone(r.results[0])),
    (r) => (r.results = r.results.filter((row) => row.language === 'EN')),
  ]) {
    const bad = structuredClone(language);
    mutate(bad);
    assert.equal(validateDeckReport('redesign-language', bad, c).passed, false);
  }

  const foundation = context('redesign-foundation');
  assert.deepEqual(
    validateDeckReport(
      'redesign-foundation',
      observedReceipts['redesign-foundation'].report,
      foundation,
    ).errors,
    [
      'Served report needs its own site, artifact and attempt identity',
      'Foundation always runs both engines; engine/version evidence missing',
    ],
  );
  const syntheticIdentity = {
    site: foundation.site,
    runId: foundation.runId,
    artifactSha256: foundation.artifactSha256,
    browserVersions: { chromium: '153.0.7258.5', webkit: '26.0' },
  };
  const versioned = {
    ...structuredClone(observedReceipts['redesign-foundation'].report),
    ...syntheticIdentity,
  };
  assert.deepEqual(validateDeckReport('redesign-foundation', versioned, foundation).errors, []);
  const partial = {
    ...structuredClone(observedReceipts['redesign-foundation-partial'].report),
    ...syntheticIdentity,
  };
  assert(
    validateDeckReport('redesign-foundation', partial, foundation).errors.includes(
      'Missing/duplicate/extra/wrong-engine case',
    ),
  );
  const extra = structuredClone(versioned);
  extra.checks.push({ ...extra.checks[0], width: 1440 });
  extra.horizontalSamples.push({ ...extra.horizontalSamples[0], width: 1440 });
  assert.equal(validateDeckReport('redesign-foundation', extra, foundation).passed, false);

  const personal = observedReceipts['personal-collections-contract-canonical-srs'].report,
    pc = {
      ...context('personal-collections-contract'),
      runId: personal.runId,
      verifierSha256: personal.verifierSha256,
      sourceFiles: Object.fromEntries(personal.sources.map((x) => [x.path, x.sha256])),
    };
  assert.deepEqual(validateDeckReport('personal-collections-contract', personal, pc).errors, []);
  const historicalPersonal = observedReceipts['personal-collections-contract'].report;
  assert.equal(
    validateDeckReport('personal-collections-contract', historicalPersonal, {
      ...context('personal-collections-contract'),
      runId: historicalPersonal.runId,
      verifierSha256: historicalPersonal.verifierSha256,
      sourceFiles: Object.fromEntries(historicalPersonal.sources.map((x) => [x.path, x.sha256])),
    }).passed,
    false,
    'untouched historical October receipt using legacy ../vendor/ts-fsrs.mjs must not satisfy current canonical PERSONAL_SOURCES',
  );
  for (const mutate of [
    (r) => r.checks.pop(),
    (r) => r.checks.push('an undeclared extra completion'),
    (r) => (r.checks[1] = r.checks[0]),
  ]) {
    const bad = structuredClone(personal);
    mutate(bad);
    assert.equal(validateDeckReport('personal-collections-contract', bad, pc).passed, false);
  }
});
test('redesign-language rows need a known pinned view, its stamp and actual English inspections', () => {
  const c = context('redesign-language'),
    good = fixture('redesign-language');
  assert.deepEqual(validateDeckReport('redesign-language', good, c).errors, []);
  const en = good.results.findIndex((row) => row.language === 'EN' && row.room === 'reader'),
    ja = good.results.findIndex((row) => row.language === '日本語');
  for (const mutate of [
    (r) => {
      r.results[en] = {
        room: 'reader',
        language: 'EN',
        issues: [],
        contractIssues: [],
        inspected: 0,
        shell: { quiet: true, activeTabs: 0 },
      };
    },
    (r) => {
      delete r.results[en].view;
      delete r.results[en].shell.view;
      delete r.results[en].shell.stamp;
    },
    (r) => (r.results[en].inspected = 0),
    (r) => delete r.results[en].inspected,
    (r) => (r.results[en].inspected = 1.5),
    (r) => (r.results[ja].inspected = -1),
    (r) => {
      r.results[en].view = 'shelf';
      r.results[en].shell.view = 'shelf';
      r.results[en].shell.stamp = 'shelf';
    },
    (r) => {
      r.results[en].view = 'constructor';
      r.results[en].shell.view = 'constructor';
      r.results[en].shell.stamp = undefined;
    },
    (r) => (r.results[en].shell.view = 'shelf'),
    (r) => delete r.results[en].shell.quiet,
  ]) {
    const bad = structuredClone(good);
    mutate(bad);
    assert.equal(validateDeckReport('redesign-language', bad, c).passed, false, String(mutate));
  }
  assert.equal(Object.keys(LANGUAGE_ROOM_VIEWS).length, LANGUAGE_ROOMS.length);
  assert(Object.values(LANGUAGE_ROOM_VIEWS).every((view) => Object.hasOwn(LANGUAGE_STAMPS, view)));
  const observed = observedReceipts['redesign-language'].report;
  assert.deepEqual(
    Object.fromEntries(observed.results.map((row) => [row.room, row.view])),
    LANGUAGE_ROOM_VIEWS,
  );
});
test('served personal-collections and foundation reports bind their own site, attempt and artifact', () => {
  for (const name of ['personal-collections-browser', 'redesign-foundation']) {
    const c = context(name),
      good = fixture(name, c);
    assert.deepEqual(validateDeckReport(name, good, c).errors, [], name);
    for (const mutate of [
      (r) => delete r.site,
      (r) => (r.site = OTHER_SITE),
      (r) => (r.site = join(SITE, 'missing')),
      (r) => delete r.runId,
      (r) => (r.runId = 'stale-attempt'),
      (r) => delete r.artifactSha256,
      (r) => (r.artifactSha256 = 'b'.repeat(64)),
    ]) {
      const bad = structuredClone(good);
      mutate(bad);
      assert.equal(validateDeckReport(name, bad, c).passed, false, `${name} ${mutate}`);
    }
    for (const patch of [{ runId: '' }, { site: '' }, { artifactVerifiedBeforeAndAfter: false }])
      assert.equal(validateDeckReport(name, good, { ...c, ...patch }).passed, false, name);
    for (const site of [SITE_LINK, `${SITE}/`])
      assert.deepEqual(
        validateDeckReport(name, { ...good, site }, c).errors,
        [],
        `${name} ${site}`,
      );
  }
});

// Hfix-2c adds one completion without renumbering the existing VH check sites.
test('Kotoba requires the early-choice K163 and the exact K092 name', () => {
  const c = { ...context('deck-player-browser'), engine: 'chromium' };
  const good = fixture('deck-player-browser', c);
  good.engines = ['chromium'];
  good.browserVersions = { chromium: '153' };
  assert.equal(good.results.length, 179);
  assert.deepEqual(validateDeckReport('deck-player-browser', good, c).errors, []);
  const early = good.results.findIndex((row) => row.caseId === 'K163');
  const next = good.results.findIndex((row) => row.caseId === 'K092');
  assert(early >= 0 && next >= 0);
  assert(good.results[next].name.endsWith('nothing else as well (A119)'));
  for (const mutate of [
    (r) => r.results.splice(early, 1),
    (r) => r.results.push(structuredClone(r.results[early])),
    (r) => {
      r.results[next].name = r.results[next].name.replace('nothing else', 'its rule');
    },
  ]) {
    const bad = structuredClone(good);
    mutate(bad);
    assert.equal(validateDeckReport('deck-player-browser', bad, c).passed, false);
  }
});

// A generated site is two small files. Never invoke the product builder or use a real home.
function corridorFixture(t) {
  const box = realpathSync(mkdtempSync(join(tmpdir(), 'corridor-lifetime-')));
  t.after(() => rmSync(box, { recursive: true, force: true }));
  const root = fileURLToPath(new globalThis.URL('../../', import.meta.url));
  const project = join(box, 'project');
  const home = join(box, 'home');
  const base = join(home, '.dharma', 'bunki', 'corridor');
  for (const name of ['scripts', 'prototypes/bunki-desktop/lib', 'test'])
    mkdirSync(join(project, name), { recursive: true });
  mkdirSync(home);
  const put = (file, content) => writeFileSync(join(project, file), content);
  put(
    'scripts/resolve-corridor-site.mjs',
    readFileSync(join(root, 'scripts/resolve-corridor-site.mjs')),
  );
  put(
    'scripts/build-corridor-site.mjs',
    `
    import { mkdirSync, writeFileSync } from 'node:fs';
    import { join } from 'node:path';
    const site = process.argv.at(-1);
    mkdirSync(site);
    writeFileSync(join(site,'index.html'),'tiny-site');
    writeFileSync(join(site,'build-identity.json'),'{"modules":[]}');
  `,
  );
  put('scripts/verify-release-gates.mjs', 'export function verifyArtifact(){return {}}');
  put(
    'prototypes/bunki-desktop/lib/artifact.cjs',
    'exports.verifyBundledArtifact = () => {throw Error("unexpected bundle")}',
  );
  const run = (args, extra = {}) =>
    spawnSync(process.execPath, args, {
      cwd: project,
      encoding: 'utf8',
      timeout: 45000,
      env: {
        PATH: process.env.PATH,
        HOME: home,
        TMPDIR: box,
        TEMP: box,
        TMP: box,
        ...extra,
      },
    });
  return { box, project, root, base, put, run };
}

for (const result of ['pass', 'fail', 'keep', 'supplied']) {
  test('Corridor run folders under Vitest · ' + result, (t) => {
    const { box, root, base, put, run } = corridorFixture(t);
    const seen = join(box, 'observed');
    const supplied = join(base, 'supplied');
    // Resolve this checkout's real setup files, with only the tiny test under discovery.
    put(
      'vitest.config.mts',
      `
      import config from ${JSON.stringify(join(root, 'vitest.config.ts'))};
      import { resolve } from 'node:path';
      export default { ...config, test: { ...config.test, globals: true,
        setupFiles: config.test.setupFiles.map(file => resolve(${JSON.stringify(root)},file)) } };
    `,
    );
    put(
      'test/folders.test.ts',
      `
      import { existsSync, readFileSync, writeFileSync } from 'node:fs';
      import { join } from 'node:path';
      import { resolveCorridorEvidence, resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';
      const seen=${JSON.stringify(seen)};
      const out=resolveCorridorEvidence();
      test('real site selection',()=>{
        const site=resolveCorridorSite();
        expect(readFileSync(join(site,'index.html'),'utf8')).toBe('tiny-site');
        writeFileSync(seen,out);
        if (${result === 'fail'}) throw Error('deliberate-test-failure');
      });
      afterAll(()=>{ expect(existsSync(out)).toBe(true); writeFileSync(seen+'.after','ok') });
      process.once('exit',()=>writeFileSync(seen+'.exit',String(existsSync(out))));
    `,
    );
    const env =
      result === 'keep'
        ? { KAIRO_KEEP_TEST_EVIDENCE: '1' }
        : result === 'supplied'
          ? { KAIRO_EVIDENCE_DIR: supplied }
          : {};
    const child = run(
      [
        join(root, 'node_modules/vitest/vitest.mjs'),
        'run',
        '--pool=forks',
        '--maxWorkers=1',
        '--no-file-parallelism',
        '--no-cache',
        'test/folders.test.ts',
      ],
      env,
    );
    const log = child.stdout + '\n' + child.stderr;
    assert.equal(child.status, result === 'fail' ? 1 : 0, log);
    if (result === 'fail') assert.match(log, /deliberate-test-failure/u);
    assert.equal(readFileSync(seen + '.after', 'utf8'), 'ok');
    const out = readFileSync(seen, 'utf8');
    if (result === 'supplied') assert.equal(out, supplied);
    const keep = result === 'keep' || result === 'supplied';
    t.diagnostic(
      result +
        ' · exit saw folder = ' +
        (existsSync(seen + '.exit') ? readFileSync(seen + '.exit', 'utf8') : 'no exit callback'),
    );
    assert.equal(existsSync(out), keep, 'unexpected Vitest evidence retention: ' + result);
  });
}

test('Corridor run folders keep only the last three completed manual runs of the same script', (t) => {
  const { project, base, put, run } = corridorFixture(t);
  const script = `import {resolveCorridorEvidence} from './scripts/resolve-corridor-site.mjs';
    console.log(resolveCorridorEvidence());`;
  put('check.mjs', script);
  put('check.test.mjs', script);
  put('other.mjs', script);
  mkdirSync(join(project, 'other'));
  put('other/check.mjs', script.replace("'./scripts", "'../scripts"));
  const invoke = (file, env = {}) => {
    const child = run([file], env);
    assert.equal(child.status, 0, child.stderr);
    return child.stdout.trim();
  };
  const other = invoke('other.mjs');
  const sameName = invoke('other/check.mjs');
  const adopted = invoke('check.mjs');
  assert.equal(invoke('check.mjs', { KAIRO_EVIDENCE_DIR: adopted }), adopted);
  const replaced = invoke('check.mjs');
  renameSync(replaced, replaced + '-saved');
  mkdirSync(replaced);
  writeFileSync(join(replaced, 'mine'), 'untouched');
  const saved = invoke('check.mjs', { KAIRO_KEEP_TEST_EVIDENCE: '1' });
  const supplied = join(base, 'check', 'run-ABC123');
  assert.equal(invoke('check.mjs', { KAIRO_EVIDENCE_DIR: supplied }), supplied);
  const unmarked = join(base, 'check', 'run-OLD123');
  mkdirSync(unmarked);
  const alias = join(base, 'check', 'run-LINK00');
  symlinkSync(other, alias, 'dir');
  const runs = Array.from({ length: 5 }, () => invoke('check.mjs'));
  assert.deepEqual(runs.map(existsSync), [false, false, true, true, true]);
  for (const dir of [
    other,
    sameName,
    saved,
    supplied,
    adopted,
    unmarked,
    alias,
    replaced,
    replaced + '-saved',
  ])
    assert.ok(existsSync(dir), dir);
  assert.equal(readFileSync(join(replaced, 'mine'), 'utf8'), 'untouched');
  assert.equal(existsSync(invoke('check.test.mjs')), false);
  assert.equal(existsSync(invoke('check.test.mjs', { KAIRO_KEEP_TEST_EVIDENCE: '1' })), true);
});

for (const loan of ['running evidence', 'completed site']) {
  test('Corridor run folders protect ' + loan + ' once supplied to another check', (t) => {
    const { put, run } = corridorFixture(t);
    put(
      'borrow.mjs',
      `
    import {resolveCorridorEvidence,resolveCorridorSite} from './scripts/resolve-corridor-site.mjs';
    if(process.env.KAIRO_SITE_DIR) console.log(resolveCorridorSite());
    else console.log(resolveCorridorEvidence());
   `,
    );
    put(
      'make.mjs',
      `
    import {execFileSync} from 'node:child_process';
    import {resolveCorridorEvidence,resolveCorridorSite} from './scripts/resolve-corridor-site.mjs';
    const out=resolveCorridorEvidence();
    if(process.env.LEND==='running evidence'){
      execFileSync(process.execPath,['borrow.mjs'],{env:{...process.env,KAIRO_EVIDENCE_DIR:out}});
    }
    console.log(process.env.LEND==='completed site'?resolveCorridorSite():out);
   `,
    );
    const invoke = (file, env = {}) => {
      const child = run([file], env);
      assert.equal(child.status, 0, child.stderr);
      return child.stdout.trim();
    };
    const supplied = invoke('make.mjs', { LEND: loan });
    if (loan === 'completed site')
      assert.equal(invoke('borrow.mjs', { KAIRO_SITE_DIR: supplied }), supplied);
    const newer = Array.from({ length: 4 }, () => invoke('make.mjs'));
    assert.deepEqual(newer.map(existsSync), [false, true, true, true]);
    assert.ok(existsSync(supplied), 'lost ' + loan);
    if (loan === 'completed site')
      assert.equal(readFileSync(join(supplied, 'index.html'), 'utf8'), 'tiny-site');
  });
}

test('Corridor run folders keep the last three successes and last three failures separately', (t) => {
  const { put, run } = corridorFixture(t);
  put(
    'verify.mjs',
    `
   import {resolveCorridorEvidence} from './scripts/resolve-corridor-site.mjs';
   console.log(resolveCorridorEvidence());
   process.exitCode=Number(process.argv[2]);
 `,
  );
  const codes = [0, 1, 0, 2, 0, 1, 0, 3];
  const runs = codes.map((code) => {
    const child = run(['verify.mjs', String(code)]);
    assert.equal(child.status, code, child.stderr);
    return child.stdout.trim();
  });
  assert.deepEqual(runs.map(existsSync), [false, false, true, true, true, true, true, true]);
  for (const [i, dir] of runs.entries()) {
    if (!existsSync(dir)) continue;
    const name = basename(dir);
    const stamp = join(dirname(dir), '.' + name + '.bunki-completed');
    assert.equal(JSON.parse(readFileSync(stamp, 'utf8')).exitCode, codes[i]);
  }
});

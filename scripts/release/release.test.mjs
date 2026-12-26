import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { URL } from 'node:url';
import { parse } from 'yaml';
import {
  assertTransition,
  compareVersions,
  parseVersion,
  prepare,
  releaseBlock,
  runtimeRelease,
  syncRelease,
  validateRelease,
  verifyCandidate,
  verifyRelease,
  verifyBase,
} from './version.mjs';
import {
  assertAssetMatch,
  assertEvidence,
  assertExistingRecord,
  awaitRead,
  REPOSITORY,
} from './publish.mjs';

const baseline = () => ({
  schemaVersion: 1,
  product: 'KAIRO',
  version: '1.0.0',
  channel: 'stable',
  releasedOn: '2026-10-12',
  learnerDataEpoch: 1,
  migration: 'none',
  rollbackCompatible: true,
  notes: 'releases/1.0.0.md',
});
const next = (version = '1.0.1') => ({
  ...baseline(),
  version,
  channel: parseVersion(version).channel,
  notes: `releases/${version}.md`,
});

test('orders numbered prereleases, promotions and numeric version components', () => {
  const versions = [
    '1.0.0-alpha.1',
    '1.0.0-beta.1',
    '1.0.0-rc.1',
    '1.0.0-rc.2',
    '1.0.0',
    '1.0.1',
    '1.9.0',
    '1.10.0',
    '2.0.0',
  ];
  for (let i = 1; i < versions.length; i++)
    assert(compareVersions(versions[i], versions[i - 1]) > 0);
  assert.equal(compareVersions('1.0.0', '1.0.0'), 0);
});
for (const version of [
  'v1.0.0',
  '01.0.0',
  '1.0',
  '1.0.0-rc.0',
  '1.0.0-rc.01',
  '1.0.0+latest',
  '1.0.0\n',
  '99999999999999999.0.0',
]) {
  test(`rejects ambiguous or unsupported version ${JSON.stringify(version)}`, () =>
    assert.throws(() => parseVersion(version)));
}
test('admits the documented bootstrap and normal patch/minor/major releases', () => {
  assertTransition(null, baseline());
  for (const version of ['1.0.1', '1.1.0', '2.0.0']) assertTransition(baseline(), next(version));
  assertTransition(next('1.1.0-rc.1'), next('1.1.0'));
});
test('refuses duplicate and backwards version numbers', () => {
  for (const version of ['1.0.0', '0.9.0', '1.0.0-rc.1'])
    assert.throws(() => assertTransition(baseline(), next(version)));
});
test('requires migration evidence and a major number for incompatible data changes', () => {
  assert.throws(() => assertTransition(baseline(), { ...next(), learnerDataEpoch: 2 }));
  assert.throws(() =>
    assertTransition(baseline(), {
      ...next(),
      migration: 'docs/migrations/new-record.md',
      rollbackCompatible: false,
    }),
  );
  assertTransition(baseline(), {
    ...next('2.0.0'),
    learnerDataEpoch: 2,
    migration: 'docs/migrations/new-record.md',
    rollbackCompatible: false,
  });
  assert.throws(() => assertTransition({ ...baseline(), learnerDataEpoch: 2 }, next('2.0.0')));
});
for (const patch of [
  { channel: 'rc' },
  { releasedOn: '2026-02-30' },
  { learnerDataEpoch: 0 },
  { notes: '../../secrets' },
  { migration: 'docs/migrations/../escape.md' },
  { unexpected: true },
])
  test(`rejects invalid release metadata ${JSON.stringify(patch)}`, () =>
    assert.throws(() => validateRelease({ ...baseline(), ...patch })));

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'bunki-release-test-'));
  for (const path of ['releases', 'prototypes/corridor/data'])
    mkdirSync(join(root, path), { recursive: true });
  const save = (path, value) => writeFileSync(join(root, path), JSON.stringify(value));
  save('release.json', baseline());
  save('package.json', { version: '1.0.0' });
  save('package-lock.json', { version: '1.0.0', packages: { '': { version: '1.0.0' } } });
  save('prototypes/corridor/data/fsrs-pin.json', {
    algorithm: 'FSRS-6',
    package: 'ts-fsrs',
    pinnedVersion: '5.4.1',
    parameterSetId: 'pinned',
  });
  writeFileSync(join(root, 'prototypes/corridor/corridor.js'), `${releaseBlock(baseline())}\n`);
  writeFileSync(
    join(root, 'releases/1.0.0.md'),
    '# Bunki / KAIRO 1.0.0\n\n## Changes\n\nIdentity.\n\n## Data and compatibility\n\nNo migration.\n\n## Verification\n\nFull battery.\n',
  );
  return { root, save, close: () => rmSync(root, { recursive: true, force: true }) };
}
test('detects installed-version drift and synchronizes every owned copy', () => {
  const f = fixture();
  try {
    verifyRelease(f.root);
    f.save('package.json', { version: '0.0.0' });
    assert.throws(() => verifyRelease(f.root));
    syncRelease(f.root);
    verifyRelease(f.root);
    writeFileSync(join(f.root, 'prototypes/corridor/corridor.js'), releaseBlock(next()));
    assert.throws(() => verifyRelease(f.root));
    syncRelease(f.root);
    verifyRelease(f.root);
    assert.deepEqual(runtimeRelease(baseline()), {
      version: '1.0.0',
      channel: 'stable',
      releasedOn: '2026-10-12',
      learnerDataEpoch: 1,
    });
  } finally {
    f.close();
  }
});
test('rejects unfinished notes and duplicate generated identities', () => {
  const f = fixture();
  try {
    writeFileSync(
      join(f.root, 'releases/1.0.0.md'),
      '# Bunki / KAIRO 1.0.0\n\n## Changes\n\nTODO\n\n## Data and compatibility\n\n## Verification\n',
    );
    assert.throws(() => verifyRelease(f.root));
    writeFileSync(
      join(f.root, 'prototypes/corridor/corridor.js'),
      `${releaseBlock(baseline())}\n${releaseBlock(baseline())}`,
    );
    assert.throws(() => syncRelease(f.root));
  } finally {
    f.close();
  }
});

test('real Git comparison admits a new release and refuses rewritten release history', () => {
  const f = fixture();
  const git = (...args) => execFileSync('git', args, { cwd: f.root, encoding: 'utf8' }).trim();
  try {
    git('init', '-q');
    git('add', '.');
    const commit = (message) =>
      git(
        '-c',
        'user.name=Release test',
        '-c',
        'user.email=release-test@example.invalid',
        'commit',
        '-qm',
        message,
      );
    commit('First release');
    const base = git('rev-parse', 'HEAD');
    git('tag', 'v1.0.0');
    assert.throws(() => verifyBase(base, f.root));
    const pr = {
      GITHUB_EVENT_NAME: 'pull_request',
      GITHUB_BASE_REF: 'next',
      BUNKI_RELEASE_BASE: base,
    };
    writeFileSync(
      join(f.root, 'prototypes/corridor/corridor.js'),
      `${releaseBlock(baseline())}\nconst JOURNEY_WRITES = false;\n`,
    );
    verifyCandidate(f.root, pr);
    const push = { GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main' };
    assert.throws(() => verifyCandidate(f.root, push), /base SHA/u);
    assert.throws(
      () => verifyCandidate(f.root, { ...push, BUNKI_RELEASE_BASE: base }),
      /increasing/u,
    );
    git('add', '.');
    commit('Change the app without advancing its version');
    assert.throws(
      () => verifyCandidate(f.root, { ...push, GITHUB_EVENT_NAME: 'workflow_dispatch' }),
      /increasing/u,
    );
    assert.throws(() => verifyCandidate(f.root, { ...pr, BUNKI_RELEASE_BASE: '' }), /base SHA/u);
    assert.throws(() => verifyCandidate(f.root, { ...pr, GITHUB_BASE_REF: 'main' }), /increasing/u);
    assert.throws(
      () => verifyCandidate(f.root, { ...pr, GITHUB_REF: 'refs/heads/main' }),
      /increasing/u,
    );
    f.save('release.json', { ...baseline(), releasedOn: '2026-10-13' });
    assert.throws(() => verifyBase(base, f.root, { allowUnchanged: true }), /metadata/u);
    f.save('release.json', next('0.9.0'));
    assert.throws(() => verifyBase(base, f.root, { allowUnchanged: true }), /increasing/u);
    const migration = {
      ...next('2.0.0'),
      learnerDataEpoch: 2,
      migration: 'docs/migrations/new-record.md',
    };
    f.save('release.json', migration);
    writeFileSync(join(f.root, 'prototypes/corridor/corridor.js'), 'const JOURNEY_WRITES=true;\n');
    assert.throws(() => verifyBase(base, f.root), /roll back/u);
    f.save('release.json', { ...migration, rollbackCompatible: false });
    verifyBase(base, f.root);
    f.save('release.json', next());
    verifyBase(base, f.root);
    writeFileSync(join(f.root, 'releases/1.0.0.md'), 'Changed historical notes');
    assert.throws(() => verifyBase(base, f.root));
    f.save('release.json', baseline());
    assert.throws(() => verifyBase(base, f.root, { allowUnchanged: true }), /history changed/u);

    // A rebase merge can put a commit after the version bump on main.
    writeFileSync(join(f.root, 'releases/1.0.0.md'), git('show', 'HEAD:releases/1.0.0.md') + '\n');
    f.save('release.json', next());
    writeFileSync(
      join(f.root, 'prototypes/corridor/corridor.js'),
      `${releaseBlock(next())}\nconst JOURNEY_WRITES = false;\n`,
    );
    syncRelease(f.root);
    const notes = join(f.root, next().notes);
    writeFileSync(
      notes,
      '# Bunki / KAIRO 1.0.1\n\n## Changes\nPatch.\n## Data and compatibility\nSame.\n## Verification\nFull battery.\n',
    );
    git('add', '.');
    commit('Bump to 1.0.1');
    const manual = { ...push, GITHUB_EVENT_NAME: 'workflow_dispatch' };
    verifyCandidate(f.root, manual);
    writeFileSync(notes, readFileSync(notes, 'utf8') + 'Verified on phone.\n');
    git('add', '.');
    commit('Complete release notes');
    verifyCandidate(f.root, manual);
    git('tag', 'v1.0.1');
    verifyCandidate(f.root, manual);
    writeFileSync(join(f.root, 'new.txt'), 'Another change');
    git('add', '.');
    commit('Reusing a published version must fail');
    assert.throws(() => verifyCandidate(f.root, manual), /increasing/u);
  } finally {
    f.close();
  }
});

test('the preparation command advances synchronized identities and requires completed notes', () => {
  const f = fixture();
  try {
    prepare('1.1.0-rc.1', f.root);
    assert.throws(() => verifyRelease(f.root));
    writeFileSync(
      join(f.root, 'releases/1.1.0-rc.1.md'),
      '# Bunki / KAIRO 1.1.0-rc.1\n\n## Changes\n\nCandidate.\n\n## Data and compatibility\n\nNo migration.\n\n## Verification\n\nFull battery.\n',
    );
    assert.equal(verifyRelease(f.root).channel, 'rc');
    assert.throws(() => verifyRelease(f.root, { stable: true }));
  } finally {
    f.close();
  }
});

test('a stable release with the journey on says that its records are of a new kind', () => {
  const app = readFileSync(
    new URL('../../prototypes/corridor/corridor.js', import.meta.url),
    'utf8',
  );
  assert.equal([...app.matchAll(/^const JOURNEY_WRITES = (?:true|false);$/gmu)].length, 1);
  const f = fixture();
  const file = join(f.root, 'prototypes/corridor/corridor.js');
  const journey = (on, release = baseline()) =>
    writeFileSync(file, `${releaseBlock(release)}\nconst JOURNEY_WRITES = ${on};\n`);
  try {
    journey(false);
    verifyRelease(f.root, { stable: true });
    journey('getFlag()');
    assert.throws(() => verifyRelease(f.root, { stable: true }), /JOURNEY_WRITES/u);
    journey(true);
    verifyRelease(f.root); // a candidate on its way may carry it
    assert.throws(() => verifyRelease(f.root, { stable: true }), /journey/u);
    const major = {
      ...next('2.0.0'),
      learnerDataEpoch: 2,
      migration: 'docs/migrations/new-record.md',
      rollbackCompatible: false,
    };
    f.save('release.json', major);
    f.save('package.json', { version: '2.0.0' });
    f.save('package-lock.json', { version: '2.0.0', packages: { '': { version: '2.0.0' } } });
    mkdirSync(join(f.root, 'docs/migrations'), { recursive: true });
    writeFileSync(
      join(f.root, major.migration),
      '# Plan\n\n## Upgrade\n\nA.\n\n## Recovery\n\nB.\n\n## Verification\n\nC.\n',
    );
    writeFileSync(
      join(f.root, major.notes),
      '# Bunki / KAIRO 2.0.0\n\n## Changes\n\nA.\n\n## Data and compatibility\n\nB.\n\n## Verification\n\nC.\n',
    );
    journey(true, major);
    assert.equal(verifyRelease(f.root, { stable: true }).learnerDataEpoch, 2);
  } finally {
    f.close();
  }
});

const proof = () => {
  const release = { ...baseline(), scheduler: { version: '5.4.1' } };
  const producer = 'a'.repeat(40),
    tree = 'b'.repeat(40),
    digest = 'c'.repeat(64);
  const manifest = {
    release,
    sourceDirty: false,
    buildId: '1.0.0+git.aaaaaaaaaaaa',
    gitSha: producer,
    artifactSha256: digest,
  };
  const receipt = {
    kind: 'bunki-full-battery',
    scope: 'full',
    status: 'passed',
    identity: { repository: REPOSITORY, tree, sha: producer, policyDigest: digest },
    artifact: { producerSha: producer, artifactSha256: digest, manifestSha256: digest },
    requiredNames: ['storage', 'offline'],
    gates: [
      { name: 'storage', status: 'passed' },
      { name: 'offline', status: 'flaky' },
    ],
  };
  return {
    release,
    manifest,
    manifestSha256: digest,
    receipt,
    tree,
    producerTree: tree,
    policyDigest: digest,
    requiredNames: ['storage', 'offline'],
  };
};
test('accepts exact full evidence, including an explicitly recorded permitted retry', () =>
  assertEvidence(proof()));
for (const [name, change] of Object.entries({
  'docs-only proof': (f) => {
    f.receipt.scope = 'docs';
  },
  'another source tree': (f) => {
    f.producerTree = 'd'.repeat(40);
  },
  'another artifact': (f) => {
    f.manifest.artifactSha256 = 'd'.repeat(64);
  },
  'changed policy': (f) => {
    f.policyDigest = 'd'.repeat(64);
  },
  'missing gate': (f) => {
    f.receipt.gates.pop();
  },
  'failed gate': (f) => {
    f.receipt.gates[0].status = 'failed';
  },
  'dirty package': (f) => {
    f.manifest.sourceDirty = true;
  },
  'wrong producer': (f) => {
    f.receipt.artifact.producerSha = 'd'.repeat(40);
  },
}))
  test(`publication rejects ${name}`, () => {
    const f = proof();
    change(f);
    assert.throws(() => assertEvidence(f));
  });
test('a released version cannot be moved or silently rebuilt', () => {
  const identity = {
    version: '1.0.0',
    releaseCommit: 'a'.repeat(40),
    manifestSha256: 'b'.repeat(64),
    artifactSha256: 'c'.repeat(64),
  };
  const record = { schemaVersion: 1, tag: 'v1.0.0', ...identity };
  assertExistingRecord(record, identity);
  for (const key of ['releaseCommit', 'manifestSha256', 'artifactSha256'])
    assert.throws(() =>
      assertExistingRecord(record, { ...identity, [key]: 'd'.repeat(identity[key].length) }),
    );
});
test('interrupted uploads resume only when retained assets match byte for byte', () => {
  const bytes = Buffer.from('retained package');
  const remote = {
    state: 'uploaded',
    size: bytes.length,
    digest: `sha256:${createHash('sha256').update(bytes).digest('hex')}`,
  };
  assertAssetMatch(remote, bytes);
  assert.throws(() => assertAssetMatch(remote, Buffer.from('modified package')));
  assert.throws(() => assertAssetMatch({ ...remote, state: 'starter' }, bytes));
});
test('only PRs into next skip full CI and treat audit failures as warnings', () => {
  const workflow = (name) =>
    parse(readFileSync(new URL(`../../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));
  const ci = workflow('ci');
  const core = workflow('next-core');
  assert.deepEqual(ci.on.pull_request, { 'branches-ignore': ['next'] });
  assert('workflow_dispatch' in ci.on && 'workflow_call' in ci.on);
  assert.deepEqual(core.on.pull_request, { branches: ['next'] });
  const steps = core.jobs.walls.steps;
  const audit = steps.find((step) => step.id === 'audit');
  assert.equal(audit.run, 'npm audit --audit-level=high');
  assert.equal(
    audit['continue-on-error'],
    "${{ github.event_name == 'pull_request' && github.base_ref == 'next' }}",
  );
  assert(
    steps.some(
      (step) => step.if?.includes('steps.audit.outcome') && step.run?.includes('::warning'),
    ),
  );
});

test('Pages reuse and fresh CI both check advisories and compare the release to the push base', () => {
  const workflows = new URL('../../.github/workflows/', import.meta.url);
  const pages = parse(readFileSync(new URL('pages-app.yml', workflows), 'utf8'));
  const ci = parse(readFileSync(new URL('ci.yml', workflows), 'utf8'));
  assert.equal(pages.jobs.verify.uses, './.github/workflows/ci.yml');
  for (const [job, base] of [
    [pages.jobs.lookup, '${{ github.event.before }}'],
    [ci.jobs.plan, '${{ github.event.pull_request.base.sha || github.event.before }}'],
  ]) {
    const verification = job.steps.find(
      (step) => step.run === 'node scripts/release/version.mjs verify',
    );
    assert.equal(verification.env.BUNKI_RELEASE_BASE, base);
    const audit = job.steps.find((step) => step.run === 'npm audit --audit-level=high');
    assert(audit);
    assert(!audit.if && !audit['continue-on-error'] && !job['continue-on-error']);
  }
});

test('release publishing has write authority only after successful main deployment, with guards on both artifact routes', () => {
  const workflow = parse(
    readFileSync(new URL('../../.github/workflows/pages-app.yml', import.meta.url), 'utf8'),
  );
  const job = workflow.jobs.release;
  assert.deepEqual(job.needs, ['lookup', 'deploy']);
  assert.equal(
    job.if,
    "always() && github.ref == 'refs/heads/main' && needs.deploy.result == 'success'",
  );
  assert.deepEqual(job.permissions, { contents: 'write', actions: 'read' });
  assert.equal(workflow.permissions.contents, 'read');
  for (const name of ['lookup', 'package'])
    assert(
      workflow.jobs[name].steps.some((step) =>
        /scripts\/release\/publish.mjs guard/u.test(step.run || ''),
      ),
    );
  assert(job.steps.some((step) => /scripts\/release\/publish.mjs publish/u.test(step.run || '')));
});

test('the numbered release reads the proof of the bytes that were deployed, also when a matched lookup fails later', () => {
  const { jobs } = parse(
    readFileSync(new URL('../../.github/workflows/pages-app.yml', import.meta.url), 'utf8'),
  );
  const proof = jobs.release.steps.find((step) => step.id === 'producer');
  const inner = proof.env.REUSED.match(/^\$\{\{ (.+) \}\}$/u)[1];
  // the expressions use only ==, !=, &&, ||, always() and these names, which JavaScript reads the same way
  const read = (expression, lookup, verified) =>
    new Function('needs', 'github', 'always', `return (${expression})`)(
      {
        lookup,
        verify: { result: verified },
        package: { result: verified },
      },
      { ref: 'refs/heads/main' },
      () => true,
    );
  for (const result of ['success', 'failure', 'cancelled'])
    for (const matched of ['true', 'false', '']) {
      const lookup = { result, outputs: { matched } };
      const fresh = read(jobs.verify.if, lookup);
      const label = `lookup ${result}, matched ${matched || 'never said'}`;
      assert.equal(String(read(inner, lookup)), String(!fresh), label);
      assert.equal(read(jobs.deploy.if, lookup, fresh ? 'success' : 'skipped'), true, label);
      assert.equal(read(jobs.deploy.if, lookup, 'failure'), !fresh, label);
    }
  assert.match(proof.run, /if \[ "\$REUSED" = true \]/u);
  assert.match(proof.run, /release_proof_name="bunki-proof-\$\(git rev-parse 'HEAD\^\{tree\}'\)"/u);
});

test('a read is awaited until it shows the write, never repeating the write', async () => {
  const pauses = [];
  const sleep = async (ms) => pauses.push(ms);
  let reads = 0;
  const draft = { draft: true, tag_name: 'v1.1.0', assets: [] };
  assert.equal(await awaitRead(() => (++reads >= 3 ? draft : null), Boolean, { sleep }), draft);
  assert.equal(reads, 3);
  assert.deepEqual(pauses, [5000, 5000]);
  pauses.length = 0;
  assert.equal(await awaitRead(() => draft, Boolean, { sleep }), draft);
  assert.deepEqual(pauses, [], 'an existing draft returns at once');
  let published = 0;
  const read = () => ({ ...draft, draft: ++published < 2 });
  assert.equal((await awaitRead(read, (value) => !value.draft, { sleep })).draft, false);
  let misses = 0;
  assert.equal(await awaitRead(() => (misses++, null), Boolean, { attempts: 4, sleep }), null);
  assert.equal(misses, 4, 'it gives up after its attempts and leaves the refusal to the caller');
});

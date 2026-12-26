import { syntheticEvidence, syntheticProof, syntheticExecution } from './test-evidence-fixture.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { admitProof, extractSiteArchive, REPOSITORY } from './receipts.mjs';

const commit = 'a'.repeat(40);
const tree = 'b'.repeat(40);
const digest = `sha256:${'c'.repeat(64)}`;
function fixture() {
  const identity = {
    repository: REPOSITORY,
    sha: commit,
    tree,
    runId: '12',
    runAttempt: 1,
    policyDigest: 'd'.repeat(64),
  };
  const artifact = {
    id: 42,
    name: 'bunki-site-12-1',
    digest,
    producerSha: commit,
    artifactSha256: 'e'.repeat(64),
    manifestSha256: 'f'.repeat(64),
  };
  const shards = [
    { id: 'fast-1', gates: ['lint'] },
    { id: 'browser-1', gates: ['corridor'] },
  ];
  const boundary = {
    gitSha: commit,
    sourceDirty: false,
    manifestSha256: artifact.manifestSha256,
    artifactSha256: artifact.artifactSha256,
  };
  const verification = (jobId) => ({
    jobId: String(jobId),
    before: { ...boundary, verifiedAt: '2026-10-05T00:00:00Z' },
    after: { ...boundary, verifiedAt: '2026-10-05T00:00:03Z' },
  });
  const attempt = (name, jobId, status) => ({
    name,
    status,
    jobId: String(jobId),
    runner: `runner-${jobId}`,
    exitCode: status === 'passed' ? 0 : 1,
    startedAt: '2026-10-05T00:00:00Z',
    completedAt: '2026-10-05T00:00:02Z',
    ...(status === 'passed'
      ? syntheticEvidence(name, commit, artifact.artifactSha256)
      : { runId: `failed-${name}` }),
  });
  return {
    receipt: {
      schemaVersion: 1,
      kind: 'bunki-full-battery',
      status: 'passed',
      scope: 'full',
      identity,
      artifact,
      requiredNames: ['lint', 'corridor'],
      shards: [
        { ...shards[0], verifications: [verification(4)] },
        { ...shards[1], verifications: [verification(5), verification(7)] },
      ],
      gates: [
        {
          name: 'lint',
          shard: 'fast-1',
          status: 'passed',
          seconds: 2,
          retrySeconds: null,
          attempts: [attempt('lint', 4, 'passed')],
        },
        {
          name: 'corridor',
          shard: 'browser-1',
          status: 'flaky',
          seconds: 2,
          retrySeconds: 2,
          attempts: [attempt('corridor', 5, 'failed'), attempt('corridor', 7, 'passed')],
        },
      ],
    },
    plan: { scope: 'full', identity, requiredNames: ['corridor', 'lint'], shards },
    run: {
      id: 12,
      run_attempt: 1,
      repository: { full_name: REPOSITORY },
      head_repository: { full_name: REPOSITORY },
      path: '.github/workflows/ci.yml',
      event: 'pull_request',
      status: 'completed',
      conclusion: 'success',
      head_sha: commit,
    },
    jobs: [
      'bunki / required',
      'build',
      'native',
      'battery / fast-1',
      'battery / browser-1',
      'bunki / fast',
      'retry / browser-1',
    ].map((name, index) => ({
      id: index + 1,
      name,
      status: 'completed',
      conclusion: 'success',
      run_id: 12,
      run_attempt: 1,
      ...syntheticExecution(name, index + 1),
    })),
    proofArtifact: {
      id: 43,
      name: `bunki-proof-${tree}`,
      digest,
      expired: false,
      workflow_run: { id: 12 },
    },
    siteArtifact: { ...artifact, expired: false, workflow_run: { id: 12 } },
    producerTree: tree,
    runHeadTree: tree,
    producerParents: [],
  };
}

test('admits same-tree full successful proof, preserving original producer', () => {
  const value = fixture();
  value.plan.identity = { ...value.plan.identity, sha: '1'.repeat(40) };
  assert.equal(admitProof(value).producerSha, commit);
});

test('admits synthetic PR merge only when its parent is the API head and trees match', () => {
  const value = fixture();
  value.run.head_sha = '2'.repeat(40);
  value.producerParents = [value.run.head_sha];
  assert.equal(admitProof(value).tree, tree);
  value.producerParents = [];
  assert.throws(() => admitProof(value), /unrelated/);
});

const rejections = {
  'early fast signal': (v) => {
    v.receipt.kind = 'bunki-fast-signal';
  },
  'docs-only proof': (v) => {
    v.receipt.scope = 'docs';
  },
  'failed gate': (v) => {
    v.receipt.gates[0].status = 'failed';
  },
  'missing gate': (v) => {
    v.receipt.gates.pop();
  },
  'duplicate gate': (v) => {
    v.receipt.gates.push(v.receipt.gates[0]);
  },
  'missing native job': (v) => {
    v.jobs = v.jobs.filter((j) => j.name !== 'native');
  },
  'flaky result missing its failure': (v) => v.receipt.gates[1].attempts.shift(),
  'extra attempt after success': (v) =>
    v.receipt.gates[0].attempts.push(v.receipt.gates[0].attempts[0]),
  'wrong retry duration': (v) => (v.receipt.gates[1].retrySeconds = 1),
  'failed retry producer': (v) => (v.receipt.gates[1].attempts[1].producerStatus = 'failed'),
  'incomplete retry admission': (v) =>
    (v.receipt.gates[1].attempts[1].admissionStatus = 'incomplete'),
  'cleanup failed after producer success': (v) =>
    (v.receipt.gates[0].attempts[0].cleanupError = 'close failed'),
  'boundary failure on retry': (v) =>
    (v.receipt.gates[1].attempts[1].boundaryError = 'source changed'),
  'missing final gate status': (v) => delete v.receipt.gates[0].attempts[0].admissionStatus,
  'substituted gate proof': (v) => (v.receipt.gates[0].attempts[0].proof = {}),
  'foreign first attempt': (v) => (v.receipt.gates[1].attempts[0].name = 'lint'),
  'missing retry job': (v) => v.jobs.pop(),
  'missing hosted retry step': (v) => (v.jobs.at(-1).steps = []),
  'unbound artifact id': (v) => delete v.receipt.artifact.id,
  'unbound artifact digest': (v) => delete v.receipt.artifact.digest,
  'unbound artifact name': (v) => delete v.receipt.artifact.name,
  'missing first verification': (v) => v.receipt.shards[1].verifications.shift(),
  'swapped retry verifications': (v) => v.receipt.shards[1].verifications.reverse(),
  'failed attempt on another artifact': (v) =>
    (v.receipt.shards[1].verifications[0].before.artifactSha256 = '0'.repeat(64)),
  'dirty source on retry': (v) => (v.receipt.shards[1].verifications[1].after.sourceDirty = true),
  'different manifest after retry': (v) =>
    (v.receipt.shards[1].verifications[1].after.manifestSha256 = '0'.repeat(64)),
  'gate started before artifact verification': (v) =>
    (v.receipt.shards[0].verifications[0].before.verifiedAt = '2026-10-05T00:00:01Z'),
  'retry ended after final artifact check': (v) =>
    (v.receipt.shards[1].verifications[1].after.verifiedAt = '2026-10-05T00:00:01Z'),
  'verification after the hosted step': (v) =>
    (v.receipt.shards[1].verifications[1].after.verifiedAt = '2026-10-05T00:02:00Z'),
  'incorrect reported runner': (v) => (v.jobs.at(-1).runner_name = 'another runner'),
  'out of window hosted attempt': (v) =>
    (v.jobs.at(-1).steps[0].started_at = '2026-10-05T00:00:10Z'),
  'skipped hosted retry step': (v) => (v.jobs.at(-1).steps[0].conclusion = 'skipped'),
  'skipped retry job': (v) => (v.jobs.at(-1).conclusion = 'skipped'),
  'wrong retry job': (v) => (v.receipt.gates[1].attempts[1].jobId = '4'),
  'retry from another run': (v) => (v.jobs.at(-1).run_id = 13),
  'retry on the first runner': (v) => (v.receipt.gates[1].attempts[1].runner = 'runner-5'),
  'retry of passing gate': (v) =>
    Object.assign(v.receipt.gates[1].attempts[0], { status: 'passed', exitCode: 0 }),
  'retry reusing the same nonce': (v) =>
    (v.receipt.gates[1].attempts[0].runId = v.receipt.gates[1].attempts[1].runId),
  'attempt on another shard': (v) => (v.receipt.gates[1].shard = 'fast-1'),
  'aggregate from another attempt': (v) => (v.jobs[0].run_attempt = 2),
  'cancelled shard': (v) => {
    v.jobs[4].conclusion = 'cancelled';
  },
  'never-run shard': (v) => {
    v.jobs[4].conclusion = 'skipped';
  },
  'stale jobs': (v) => {
    v.jobs[4].run_attempt = 2;
  },
  'stale receipt': (v) => {
    v.run.run_attempt = 2;
  },
  'wrong source tree': (v) => {
    v.producerTree = '3'.repeat(40);
  },
  'API head differs': (v) => {
    v.runHeadTree = '3'.repeat(40);
  },
  'other workflow': (v) => {
    v.run.path = '.github/workflows/untrusted.yml';
  },
  'fork workflow': (v) => {
    v.run.head_repository.full_name = 'fork/Bunki-app';
  },
  'running producer': (v) => {
    v.run.status = 'in_progress';
  },
  'red producer': (v) => {
    v.run.conclusion = 'failure';
  },
  'no aggregate': (v) => {
    v.jobs.shift();
  },
  'expired site': (v) => {
    v.siteArtifact.expired = true;
  },
  'wrong archive digest': (v) => {
    v.siteArtifact.digest = `sha256:${'0'.repeat(64)}`;
  },
  'wrong artifact run': (v) => {
    v.siteArtifact.workflow_run.id = 13;
  },
  'missing identity digest': (v) => {
    delete v.receipt.artifact.manifestSha256;
  },
  'changed policy': (v) => {
    v.plan.identity = { ...v.plan.identity, policyDigest: '0'.repeat(64) };
  },
  'changed shard topology': (v) => {
    v.receipt.shards = [{ id: 'other', gates: ['corridor', 'lint'] }];
  },
  'undefined transported proof kind': (v) => {
    const proof = syntheticProof('lint');
    delete proof.kind;
    Object.assign(
      v.receipt.gates[0].attempts[0],
      syntheticEvidence('lint', commit, v.receipt.artifact.artifactSha256, proof),
    );
  },
  'generic retained-report proof for a lint check': (v) => {
    Object.assign(
      v.receipt.gates[0].attempts[0],
      syntheticEvidence('lint', commit, v.receipt.artifact.artifactSha256, {
        kind: 'retained-report',
        obligation: { synthetic: true },
      }),
    );
  },
  'foreign adapter obligation shape': (v) => {
    const proof = syntheticProof('corridor');
    proof.obligation = { type: 'checks' };
    Object.assign(
      v.receipt.gates[1].attempts[1],
      syntheticEvidence('corridor', commit, v.receipt.artifact.artifactSha256, proof),
    );
  },
  'attempt of another gate': (v) => {
    v.receipt.gates[1].attempts[1] = globalThis.structuredClone(v.receipt.gates[0].attempts[0]);
  },
};
for (const [name, mutate] of Object.entries(rejections))
  test(`rejects ${name}`, () => {
    const value = fixture();
    mutate(value);
    assert.throws(() => admitProof(value));
  });

test('site archive extracts bytes and refuses traversal, links, duplicate paths and unexpected files', () => {
  const base =
    process.env.CI && process.env.RUNNER_TEMP
      ? join(process.env.RUNNER_TEMP, 'ci-receipt-tests')
      : join(homedir(), '.dharma/bunki_review/2026-10-06/ci/receipt-tests');
  mkdirSync(base, { recursive: true });
  const out = mkdtempSync(join(base, 'archive-'));
  for (const kind of ['safe', 'traversal', 'symlink', 'duplicate', 'extra']) {
    const archive = join(out, `${kind}.zip`);
    execFileSync('python3', [
      '-c',
      `import io,sys,tarfile,zipfile
kind,path=sys.argv[1:]
buf=io.BytesIO()
with tarfile.open(fileobj=buf,mode='w') as t:
 m=tarfile.TarInfo('../escape' if kind=='traversal' else 'index.html'); data=b'verified bytes'; m.size=len(data)
 if kind=='symlink': m.type=tarfile.SYMTYPE; m.linkname='../escape'; m.size=0
 t.addfile(m,io.BytesIO(data))
 if kind=='duplicate': t.addfile(m,io.BytesIO(data))
with zipfile.ZipFile(path,'w') as z:
 z.writestr('site.tar',buf.getvalue())
 if kind=='extra': z.writestr('program.py','untrusted')
`,
      kind,
      archive,
    ]);
    const destination = join(out, kind);
    if (kind === 'safe') {
      extractSiteArchive(archive, destination);
      assert.equal(readFileSync(join(destination, 'index.html'), 'utf8'), 'verified bytes');
    } else assert.throws(() => extractSiteArchive(archive, destination));
  }
});

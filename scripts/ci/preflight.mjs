/** Attempt-local CI transport. Runs from the checkout before npm, Python or browser setup. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertArtifactMetadata, downloadArchive, readArtifact, REPOSITORY } from './artifacts.mjs';
import { candidateIdentity, digest } from './identity.mjs';

const kinds = {
  plan: 'plan',
  build: 'build-metadata',
  'fast-retry-plan': 'fast-retry-plan',
  'retry-plan': 'retry-plan',
};
const stamp = ({ runId, runAttempt }) => ({ 'run-id': runId, 'run-attempt': String(runAttempt) });
const suffix = ({ runId, runAttempt }) => `${runId}-${runAttempt}`;
const sha256 = (value) => {
  assert.match(value, /^(sha256:)?[a-f0-9]{64}$/);
  return 'sha256:' + value.replace(/^sha256:/, '');
};
function fail(code, message) {
  throw Object.assign(new Error(message), { code });
}

// Only producer steps name their uploads. A retained step output cannot be refreshed
// by GitHub relabeling its job or reevaluating a consumer's github.run_attempt.
export function producerOutputs(id, identity) {
  assert(Object.hasOwn(kinds, id));
  const name = (kind) => `bunki-${kind}-${suffix(identity)}`;
  return {
    ...stamp(identity),
    sha: identity.sha,
    tree: identity.tree,
    'policy-digest': identity.policyDigest,
    'artifact-name': name(kinds[id]),
    ...(id === 'build' && { 'site-name': name('site') }),
    ...(id === 'plan' && { 'e2e-name': name('e2e') }),
  };
}

function bindSite(identity, env) {
  const manifest = readFileSync(join(env.KAIRO_SITE_DIR, 'build-identity.json'));
  const { gitSha, artifactSha256 } = JSON.parse(manifest);
  assert.equal(gitSha, identity.sha);
  assert.equal(env.SITE_NAME, producerOutputs('build', identity)['site-name']);
  const artifact = {
    id: env.SITE_ID,
    name: env.SITE_NAME,
    digest: sha256(env.SITE_DIGEST),
    artifactSha256,
    manifestSha256: digest(manifest),
    producerSha: identity.sha,
  };
  writeFileSync(join(env.RUNNER_TEMP, 'artifact.json'), JSON.stringify(artifact));
  return { 'artifact-sha256': artifactSha256, 'manifest-sha256': artifact.manifestSha256 };
}

function checkProducer(needs, id, identity) {
  const { result, outputs } = needs[id] || {};
  if (result && result !== 'success')
    fail('CI_PRODUCER_FAILED', `${id} ended with ${result}. Inspect that job first.`);
  if (
    outputs?.['run-id'] !== identity.runId ||
    outputs['run-attempt'] !== String(identity.runAttempt)
  )
    fail(
      'CI_PARTIAL_RERUN_UNSUPPORTED',
      `${id} produced ${outputs?.['run-id'] || '?'}/${outputs?.['run-attempt'] || '?'}, expected ${identity.runId}/${identity.runAttempt}. Start a complete CI run. Never re-run failed jobs only.`,
    );
  assert.equal(result, 'success');
  if (Object.hasOwn(kinds, id)) {
    for (const [key, value] of Object.entries(producerOutputs(id, identity)))
      assert.equal(outputs[key], value, `${id} output differs: ${key}`);
  }
  return outputs;
}

const api = (path, flags = []) =>
  JSON.parse(
    execFileSync('gh', ['api', ...flags, `repos/${REPOSITORY}/actions/${path}`], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    }),
  );
const transport = {
  get: (id) => api(`artifacts/${id}`),
  list: (runId) =>
    api(`runs/${runId}/artifacts?per_page=100`, ['--paginate', '--slurp']).flatMap(
      (page) => page.artifacts,
    ),
  read: readArtifact,
  restore: restoreE2e,
};

function checkMetadata(row, expected) {
  if (!row) fail('CI_ARTIFACT_MISSING', `Missing or deleted artifact: ${expected.name}`);
  if (row.expired || Date.parse(row.expires_at) <= Date.now())
    fail('CI_ARTIFACT_EXPIRED', `Expired artifact: ${expected.name}`);
  assert(Number.isFinite(Date.parse(row.expires_at)), 'Missing artifact expiry');
  assert(Number.isSafeInteger(row.id) && row.id > 0);
  assertArtifactMetadata(row, expected);
  return row;
}

// Matrix outputs cannot encode an arbitrary set of shard IDs. Select exactly the
// planned names from this run's metadata, then fetch each immutable ID and verify its ZIP.
function exact(rows, runId, name) {
  const matches = rows.filter((row) => row.name === name);
  assert(matches.length <= 1, `Ambiguous artifact: ${name}`);
  return checkMetadata(matches[0], { runId, name });
}

function restoreE2e(row, temp) {
  const archive = downloadArchive(row, temp);
  // Only regular files in a fresh directory. executeShard rehashes every file
  // against the first receipt before and after the retry.
  execFileSync('python3', [
    '-I',
    '-c',
    `import pathlib, shutil, stat, sys, zipfile
dest = pathlib.Path('apps/app/dist')
dest.mkdir(parents=True)
with zipfile.ZipFile(sys.argv[1]) as z:
 assert z.infolist() and sum(i.file_size for i in z.infolist()) < 2_000_000_000
 for i in z.infolist():
  path = pathlib.PurePosixPath(i.filename)
  assert not path.is_absolute() and '..' not in path.parts and not stat.S_ISLNK(i.external_attr >> 16)
  if i.is_dir(): continue
  target = dest / path
  target.parent.mkdir(parents=True, exist_ok=True)
  with z.open(i) as src, target.open('xb') as dst: shutil.copyfileobj(src, dst)
`,
    archive,
  ]);
}

function checkDocument(doc, identity, kind, key, expected) {
  assert.equal(doc.schemaVersion, 1);
  assert.equal(doc.kind, kind);
  assert.deepEqual(doc.identity, identity, 'Candidate provenance mismatch');
  const { [key]: value, ...body } = doc;
  assert.equal(value, digest(body), `Invalid ${key}`);
  assert.equal(value, expected, `Wrong producer ${key}`);
}

export function preflight({ job, needs, identity, shard, temp }, io = transport) {
  const { runId } = identity;
  const planOut = checkProducer(needs, 'plan', identity);
  const full = planOut.scope === 'full';
  assert(full || planOut.scope === 'docs');
  if (job === 'native') {
    assert(full);
    return stamp(identity);
  }
  const build = checkProducer(needs, 'build', identity);
  const retryIds = {
    fast: [],
    battery: [],
    'fast-retry-plan': [],
    'retry-plan': [],
    'fast-retry': ['fast-retry-plan'],
    retry: ['retry-plan'],
    'fast-signal': ['fast-retry-plan'],
    required: full ? ['fast-retry-plan', 'retry-plan'] : ['fast-retry-plan'],
  }[job];
  assert(Array.isArray(retryIds), 'Unknown consumer');
  for (const id of retryIds) {
    const retry = checkProducer(needs, id, identity);
    assert.equal(retry['plan-digest'], planOut['plan-digest']);
  }
  if (job === 'required') {
    // Independent jobs without a shard receipt also carry a stamp.
    for (const id of full ? ['native', 'fast-signal'] : ['fast-signal']) {
      checkProducer(needs, id, identity);
    }
    if (!full) assert.equal(needs['retry-plan'].result, 'skipped');
  }

  // All applicable stamps are checked before the first network operation.
  const resolveUpload = (outputs, key = 'artifact') => {
    const id = outputs[key + '-id'],
      name = outputs[key + '-name'];
    assert.match(id, /^[1-9]\d*$/);
    assert(Number.isSafeInteger(Number(id)));
    const expected = { runId, id, name, digest: sha256(outputs[key + '-digest']) };
    return checkMetadata(io.get(id), expected);
  };
  const site = resolveUpload(build, 'site');
  const inputs = join(temp, 'inputs');
  mkdirSync(inputs);
  const read = (outputs, member) => {
    const value = io.read(resolveUpload(outputs), runId, member, temp);
    writeFileSync(join(inputs, member), JSON.stringify(value), { flag: 'wx' });
    return value;
  };
  const plan = read(planOut, 'plan.json');
  checkDocument(plan, identity, 'bunki-ci-plan', 'planDigest', planOut['plan-digest']);
  assert.equal(plan.scope, planOut.scope);
  const artifact = read(build, 'artifact.json');
  for (const key of ['artifact-sha256', 'manifest-sha256'])
    assert.match(build[key], /^[a-f0-9]{64}$/);
  assert.deepEqual(
    artifact,
    {
      id: String(site.id),
      name: site.name,
      digest: site.digest,
      producerSha: identity.sha,
      artifactSha256: build['artifact-sha256'],
      manifestSha256: build['manifest-sha256'],
    },
    'Build metadata differs from the producer and hosted site',
  );
  const retries = retryIds.map((id) => {
    const outputs = needs[id].outputs;
    const retry = read(outputs, id + '.json');
    checkDocument(retry, identity, 'bunki-ci-retry-plan', 'retryDigest', outputs['retry-digest']);
    assert.equal(retry.phase, id === 'retry-plan' ? 'battery' : 'fast');
    assert.equal(retry.planDigest, plan.planDigest);
    assert.deepEqual(retry.artifact, artifact);
    return retry;
  });
  const phase = job.startsWith('fast') ? 'fast' : 'battery';
  if (['fast', 'battery', 'fast-retry', 'retry'].includes(job)) {
    const selected = (retries[0] || plan).shards.find((s) => s.id === shard && s.kind === phase);
    assert(selected, 'Unplanned shard');
    if (selected.dependencies?.e2eBuild) {
      assert(job === 'retry' && selected.gates.includes('e2e'));
      io.restore(exact(io.list(runId), runId, planOut['e2e-name']), temp);
    }
  } else {
    const rows = io.list(runId);
    const expected = new Map();
    const expect = (s, attempt) => {
      assert.match(s.id, /^[a-z][a-z0-9-]*$/);
      const name = `bunki-shard-${s.id}-${attempt}-${suffix(plan.identity)}`;
      assert(!expected.has(name), 'Duplicate planned receipt');
      expected.set(name, { s, attempt });
    };
    for (const s of plan.shards) if (job === 'required' || s.kind === phase) expect(s, 1);
    for (const retry of retries) for (const s of retry.shards) expect(s, 2);
    // Keep aggregate rejection of unplanned extra receipts. Early admission must
    // neither wait for nor consume the other phase's receipts.
    for (const { name } of rows) {
      if (!name.startsWith('bunki-shard-') || !name.endsWith('-' + suffix(plan.identity))) continue;
      const fast = name.startsWith('bunki-shard-fast-');
      if (job !== 'required' && fast !== (phase === 'fast')) continue;
      assert(expected.has(name), 'Unexpected shard receipt: ' + name);
    }
    for (const [name, { s, attempt }] of expected) {
      const row = exact(rows, runId, name);
      const receipt = io.read(row, runId, 'shard.json', temp);
      assert.equal(receipt.shardId, s.id);
      assert.equal(receipt.attempt, attempt);
      assert.deepEqual(receipt.identity, identity);
      assert.equal(receipt.planDigest, plan.planDigest);
      assert.deepEqual(receipt.artifact, artifact);
      const dir = join(temp, 'receipts', name);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'shard.json'), JSON.stringify(receipt), { flag: 'wx' });
    }
  }
  return { ...stamp(identity), 'plan-digest': plan.planDigest };
}

export function failureCode(error) {
  if (error.code?.startsWith('CI_')) return error.code;
  if (error.cmd?.startsWith('gh api ')) {
    const message = String(error.stderr);
    if (/HTTP 404\b/.test(message)) return 'CI_ARTIFACT_MISSING';
    if (/HTTP 410\b/.test(message)) return 'CI_ARTIFACT_EXPIRED';
    return 'CI_ARTIFACT_UNAVAILABLE';
  }
  return 'CI_ARTIFACT_INVALID';
}

function main([job, producer], env) {
  const identity = candidateIdentity(env);
  assert.equal(identity.repository, REPOSITORY);
  assert.equal(identity.sha, env.GITHUB_SHA, 'Checkout differs from the workflow candidate');
  assert.match(identity.runId, /^[1-9]\d*$/);
  assert(Number.isSafeInteger(identity.runAttempt) && identity.runAttempt > 0);
  const outputs =
    job === 'produce'
      ? producerOutputs(producer, identity)
      : job === 'bind'
        ? bindSite(identity, env)
        : preflight({
            job,
            identity,
            needs: JSON.parse(env.CI_NEEDS),
            shard: env.SHARD,
            temp: env.RUNNER_TEMP,
          });
  for (const [key, value] of Object.entries(outputs)) {
    assert(!/[\r\n]/.test(value));
    appendFileSync(env.GITHUB_OUTPUT, `${key}=${value}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2), process.env);
  } catch (error) {
    const code = failureCode(error);
    const {
      GITHUB_RUN_ID: runId,
      GITHUB_RUN_ATTEMPT: runAttempt,
      RUNNER_TEMP: temp,
      GITHUB_STEP_SUMMARY: summary,
    } = process.env;
    const detail = String(error.message).split('\n')[0].slice(0, 300).replace(/[\r%]/g, ' ');
    const incident = {
      schemaVersion: 1,
      kind: 'ci-infrastructure',
      code,
      runId,
      runAttempt,
      job: process.argv[2],
      detail,
    };
    console.error(`::error title=${code}::${detail}`);
    process.exitCode = 1;
    if (summary) appendFileSync(summary, `### ${code}\n\n${detail}\n\n`);
    if (temp) {
      mkdirSync(join(temp, 'proof'), { recursive: true });
      writeFileSync(join(temp, 'proof', 'infrastructure.json'), JSON.stringify(incident) + '\n');
    }
  }
}

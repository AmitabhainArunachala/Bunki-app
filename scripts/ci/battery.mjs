/** Deterministic scheduling and fail-closed admission around the canonical runner. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  lstatSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { batteryGates, gateTimeoutMs, runGates, verifyArtifact } from '../verify-release-gates.mjs';
import { supplementalGates } from './supplemental.mjs';
import { requireGateAttemptEvidence, requirePassedGate } from './verification-admission.mjs';
import { plannedProofContract } from './gate-evidence.mjs';
import { timingIssues } from './gate-timings.mjs';
import { parse as parseYaml } from 'yaml';
import {
  budgetFits,
  minimumShardCount,
  scheduledBudget,
  requireScheduledBudget,
  shardMatrix,
  validateWorkflowSchedule,
} from './scheduling-budgets.mjs';
export { shardMatrix, validateWorkflowSchedule } from './scheduling-budgets.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const NOW = () => new Date().toISOString();
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
};
export const digest = (value) =>
  createHash('sha256')
    .update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value))
    .digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const equal = (a, b, message) => assert.deepEqual(a, b, message);
const names = (rows) => rows.map((row) => (typeof row === 'string' ? row : row.name));
const unique = (rows, message) => assert.equal(new Set(names(rows)).size, rows.length, message);
const exact = (a, b, message) => {
  unique(a, message);
  unique(b, message);
  equal([...names(a)].sort(), [...names(b)].sort(), message);
};
const FAST = new Set([
  'format-check',
  'official-content-guard',
  'lint',
  'corridor-lint',
  'typecheck',
  'vitest',
  'reference-core',
  'reference-data',
  'reference-ui-contracts',
  'skip-core',
  'skip-ui-contracts',
  'kanji-capture',
  'navigation-returns',
  'teacher-context-contract',
  'teacher-drafts-contract',
  'sentence-drafts-contract',
  'source-inbox-contract',
  'source-processing-contract',
  'reading-position-contract',
  'browser-audio-silence-contract',
  // V (2026-10-17): node-only, no browser, well under a second each
  'voice-lock',
  'approved-voice-contract',
  'excerpt-narration-contract',
  'source-kanji-practice-contract',
  'later-encounters-contracts',
  'bundled-listening-catalog',
  'guided-session-contract',
  'replay',
  'export',
  'runtime-syntax',
  'ci-contracts',
  'deck-frozen-build',
  'deck-gloss-ja',
  'deck-export-mcd',
  'deck-segment-overrides',
]);
const DECKS = new Set([
  'deck-frozen-build',
  'deck-gloss-ja',
  'deck-export-mcd',
  'deck-segment-overrides',
]);
export function policyDigest() {
  const files = git(
    'ls-files',
    '--',
    '.github/workflows',
    'scripts/ci',
    'scripts/release',
    'scripts/verify-release-gates.mjs',
    'docs/ci/gate-timings.json',
    '.github/actions',
  )
    .split('\n')
    .filter(Boolean);
  // Include new implementation files before their first commit as well.
  const walk = (dir) => {
    if (!existsSync(join(ROOT, dir))) return;
    for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (/\.(mjs|json|ya?ml|sh|py|txt)$/.test(file)) files.push(file);
    }
  };
  for (const dir of ['scripts/ci', 'scripts/release', '.github/workflows', '.github/actions'])
    walk(dir);
  return digest(
    [...new Set(files)]
      .sort()
      .filter((file) => existsSync(join(ROOT, file)))
      .map((file) => [file, digest(readFileSync(join(ROOT, file)))]),
  );
}
export function classifyPaths(paths) {
  if (!Array.isArray(paths) || paths.length === 0) return 'full';
  return paths.every(
    (file) =>
      typeof file === 'string' &&
      /^(?:README(?:\.[^/]+)?\.md|(?:docs\/(?:operator|vision|research|design)|notes)\/[^\n]*\.(?:md|txt))$/.test(
        file,
      ) &&
      !/(?:build-evidence|fixtures|ci\/|srs\/)/.test(file),
  )
    ? 'docs'
    : 'full';
}
export function candidateIdentity(env = process.env) {
  return {
    repository: env.GITHUB_REPOSITORY || 'AmitabhainArunachala/Bunki-app',
    sha: git('rev-parse', 'HEAD'),
    tree: git('rev-parse', 'HEAD^{tree}'),
    runId: String(env.GITHUB_RUN_ID || 'local'),
    runAttempt: Number(env.GITHUB_RUN_ATTEMPT || 1),
    policyDigest: policyDigest(),
  };
}
export function createPlan({
  scope = 'full',
  identity = candidateIdentity(),
  gates = batteryGates('/unused', {}),
  supplemental = supplementalGates('/unused'),
  timings = read(join(ROOT, 'docs/ci/gate-timings.json')),
} = {}) {
  assert(['full', 'docs'].includes(scope));
  unique(gates, 'Duplicate canonical gate');
  unique([...gates, ...supplemental], 'Supplemental gate collision');
  const weights = new Map(timings.gates.map((g) => [g.name, g.maxSeconds]));
  const weight = (name) => {
    const value = weights.get(name);
    return Number.isFinite(value) && value > 0 ? value : DECKS.has(name) ? 120 : 180;
  };
  const all = [...gates, ...supplemental];
  const shards = [];
  const budgetsFor = (items, id = 'balanced-pending') => {
    const shard = { id, gates: items.map((g) => g.name) };
    return items.map((g) => ({
      name: g.name,
      timeoutMs: gateTimeoutMs(gateForShard(g, shard, {}).timeoutMs),
    }));
  };
  const fits = (items) => budgetFits(budgetsFor(items));
  const add = (id, kind, items) =>
    shards.push({
      id,
      kind,
      gates: items.map((g) => g.name),
      predictedSeconds: items.reduce((sum, g) => sum + weight(g.name), 0),
      predictionKind: 'scheduling-estimate-not-validation',
      estimatedWeightNames: items
        .filter((g) => !Number.isFinite(weights.get(g.name)) || weights.get(g.name) <= 0)
        .map((g) => g.name),
      budget: scheduledBudget(budgetsFor(items, id)),
      browsers:
        kind === 'fast' && !items.some((g) => ['vitest', 'ci-contracts'].includes(g.name))
          ? []
          : id === 'practice-history'
            ? ['chromium']
            : id === 'practice-history-webkit'
              ? ['webkit']
              : ['chromium', 'webkit'],
      e2e: items.some((g) => g.name === 'e2e'),
      corpus: items.some((g) =>
        ['corpus-pytest', 'reading-facets', 'ci-contracts'].includes(g.name),
      ),
      python: items.some(
        (g) =>
          DECKS.has(g.name) ||
          ['corpus-pytest', 'reading-facets', 'vitest', 'ci-contracts'].includes(g.name),
      ),
    });
  const fast = all.filter((g) => FAST.has(g.name) && !DECKS.has(g.name));
  // Early lanes: frozen deck checks retain their order, while lightweight
  // contracts are balanced into <=4 minute predicted execution bins.
  let bins = [[]],
    loads = [0];
  for (const g of fast.sort(
    (a, b) => weight(b.name) - weight(a.name) || a.name.localeCompare(b.name),
  )) {
    assert(fits([g]), `Gate ${g.name} cannot fit the hosted execution limit`);
    const eligible = bins
      .map((bin, i) => i)
      .filter(
        (i) => fits([...bins[i], g]) && (!bins[i].length || loads[i] + weight(g.name) <= 240),
      );
    let i = eligible.sort((a, b) => loads[a] - loads[b] || a - b)[0];
    if (i === undefined) {
      i = bins.length;
      bins.push([]);
      loads.push(0);
    }
    bins[i].push(g);
    loads[i] += weight(g.name);
  }
  bins.forEach((bin, i) => add(`fast-${i + 1}`, 'fast', bin));
  add(
    'fast-decks',
    'fast',
    all.filter((g) => DECKS.has(g.name)),
  );
  if (scope === 'full') {
    for (const name of ['practice-history', 'practice-history-webkit'])
      add(
        name,
        'battery',
        all.filter((g) => g.name === name),
      );
    const rest = all.filter(
      (g) => !FAST.has(g.name) && !['practice-history', 'practice-history-webkit'].includes(g.name),
    );
    const group = rest.filter((g) => ['e2e-build', 'e2e'].includes(g.name));
    const units = rest.filter((g) => !['e2e-build', 'e2e'].includes(g.name)).map((g) => [g]);
    if (group.length)
      units.push(
        group.sort((a, b) => (a.name === 'e2e-build' ? -1 : b.name === 'e2e-build' ? 1 : 0)),
      );
    const count = Math.max(10, minimumShardCount(budgetsFor(rest)));
    const balanced = Array.from({ length: count }, () => []),
      seconds = Array(count).fill(0);
    for (const unit of units.sort(
      (a, b) =>
        b.reduce((s, g) => s + weight(g.name), 0) - a.reduce((s, g) => s + weight(g.name), 0) ||
        a[0].name.localeCompare(b[0].name),
    )) {
      assert(
        fits(unit),
        `Gate group ${unit.map((g) => g.name).join(',')} cannot fit the hosted execution limit`,
      );
      const eligible = balanced.map((bin, i) => i).filter((i) => fits([...balanced[i], ...unit]));
      let i = eligible.sort((a, b) => seconds[a] - seconds[b] || a - b)[0];
      if (i === undefined) {
        i = balanced.length;
        balanced.push([]);
        seconds.push(0);
      }
      balanced[i].push(...unit);
      seconds[i] += unit.reduce((s, g) => s + weight(g.name), 0);
    }
    balanced.forEach((bin, i) => add(`balanced-${String(i + 1).padStart(2, '0')}`, 'battery', bin));
  }
  const plan = {
    schemaVersion: 1,
    kind: 'bunki-ci-plan',
    scope,
    identity,
    batteryNames: gates.map((g) => g.name).sort(),
    requiredNames: (scope === 'full' ? all : all.filter((g) => FAST.has(g.name)))
      .map((g) => g.name)
      .sort(),
    shards,
    requiredJobs: scope === 'full' ? ['build', 'native'] : ['build'],
  };
  plan.planDigest = digest(plan);
  validatePlan(plan, {
    canonical: gates.map((g) => g.name),
    supplemental: supplemental.map((g) => g.name),
    descriptors: all,
  });
  return plan;
}
export function validatePlan(
  plan,
  {
    canonical = batteryGates('/unused', {}).map((g) => g.name),
    supplemental = supplementalGates('/unused').map((g) => g.name),
    descriptors = [...batteryGates('/unused', {}), ...supplementalGates('/unused')],
  } = {},
) {
  assert.equal(plan.schemaVersion, 1);
  assert.equal(plan.kind, 'bunki-ci-plan');
  assert(['full', 'docs'].includes(plan.scope));
  const { planDigest, ...body } = plan;
  assert.equal(planDigest, digest(body), 'Plan digest mismatch');
  assert(plan.shards.length > 0);
  unique(
    plan.shards.map((s) => s.id),
    'Duplicate shard',
  );
  exact(plan.batteryNames, canonical, 'Canonical membership changed');
  const expected =
    plan.scope === 'full'
      ? [...canonical, ...supplemental]
      : [...canonical, ...supplemental].filter((n) => FAST.has(n));
  exact(plan.requiredNames, expected, 'Required membership changed');
  exact(
    plan.shards.flatMap((s) => s.gates),
    plan.requiredNames,
    'Partition must cover every required gate exactly once',
  );
  for (const s of plan.shards) {
    assert(/^[a-z][a-z0-9-]*$/.test(s.id));
    assert(s.gates.length > 0);
    assert(['fast', 'battery'].includes(s.kind));
    requireScheduledBudget(
      s,
      s.gates.map((name) => {
        const gate = descriptors.find((g) => g.name === name);
        assert(gate, `Unknown gate budget: ${name}`);
        return { name, timeoutMs: gateTimeoutMs(gateForShard(gate, s, {}).timeoutMs) };
      }),
    );
  }
  for (const shard of plan.shards) {
    assert.equal(
      shard.kind === 'fast',
      shard.gates.every((name) => FAST.has(name)),
      'Fast gate home changed',
    );
    assert(
      shard.kind !== 'fast' || /^fast-(?:[1-9][0-9]*|decks)$/.test(shard.id),
      'Unknown fast lane',
    );
  }
  if (plan.scope === 'full') {
    for (const name of ['practice-history', 'practice-history-webkit'])
      exact(
        plan.shards.find((s) => s.id === name)?.gates || [],
        [name],
        'Dedicated history shard changed',
      );
    const balanced = plan.shards.filter((s) => s.id.startsWith('balanced-'));
    assert(balanced.length >= 10, 'Balanced lanes omitted');
    exact(
      balanced.map((s) => s.id),
      Array.from(
        { length: balanced.length },
        (_, i) => `balanced-${String(i + 1).padStart(2, '0')}`,
      ),
      'Balanced shard sequence changed',
    );
    const e2e = plan.shards.find((s) => s.gates.includes('e2e'));
    assert(
      e2e?.gates.includes('e2e-build') && e2e.gates.indexOf('e2e-build') < e2e.gates.indexOf('e2e'),
      'E2E requires its colocated earlier build',
    );
  }
  equal(
    plan.shards.find((s) => s.id === 'fast-decks')?.gates,
    [...DECKS],
    'Frozen deck order changed',
  );
  exact(
    plan.requiredJobs,
    plan.scope === 'full' ? ['build', 'native'] : ['build'],
    'Required job omitted',
  );
  return plan;
}
function fresh(out) {
  out = resolve(out);
  let ancestor = out;
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  out = resolve(realpathSync(ancestor), relative(ancestor, out));
  const allowed = [
    join(homedir(), '.dharma'),
    ...(process.env.CI && process.env.RUNNER_TEMP ? [resolve(process.env.RUNNER_TEMP)] : []),
  ];
  const inside = (a, b) => {
    const r = relative(a, b);
    return !r.startsWith('..') && !isAbsolute(r);
  };
  assert(
    allowed.some((a) => inside(a, out)),
    'Runtime evidence belongs under ~/.dharma or RUNNER_TEMP',
  );
  assert(!inside(ROOT, out), 'Runtime evidence cannot be in checkout');
  mkdirSync(out, { recursive: true });
  assert.equal(readdirSync(out).length, 0, 'Use fresh evidence directory');
  return out;
}
export function cleanSource(allowDeckApkg = false) {
  const changes = execFileSync('git', ['status', '--porcelain', '-z'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  if (!changes) return;
  const rows = changes.split('\0').filter(Boolean);
  assert(
    allowDeckApkg &&
      rows.every((row) =>
        /^ M (?:prototypes\/corridor\/decks\/|decks\/kotoba-mine\/).*\.apkg$/.test(row),
      ),
    'Checkout changed outside timestamped tracked deck APKG exception',
  );
}
export function validateArtifact(artifact, identity) {
  for (const key of ['id', 'name', 'digest', 'artifactSha256', 'manifestSha256', 'producerSha'])
    assert(artifact[key], `Missing artifact ${key}`);
  assert.match(String(artifact.id), /^\d+$/);
  assert.match(artifact.digest, /^sha256:[a-f0-9]{64}$/);
  for (const key of ['artifactSha256', 'manifestSha256'])
    assert.match(artifact[key], /^[a-f0-9]{64}$/);
  assert.equal(artifact.producerSha, identity.sha, 'Artifact belongs to another candidate');
  return artifact;
}
function artifactIdentity(site, artifact) {
  for (const key of ['id', 'digest', 'artifactSha256', 'manifestSha256'])
    assert(artifact[key], `Missing artifact ${key}`);
  assert.match(artifact.digest, /^sha256:[a-f0-9]{64}$/);
  assert.match(String(artifact.id), /^\d+$/);
  const checked = verifyArtifact(site, false);
  assert.equal(checked.sourceDirty, false, 'Artifact source must be clean');
  assert.equal(checked.artifactSha256, artifact.artifactSha256);
  assert.equal(digest(readFileSync(join(site, 'build-identity.json'))), artifact.manifestSha256);
  assert.equal(checked.gitSha, artifact.producerSha);
  return {
    artifactSha256: checked.artifactSha256,
    manifestSha256: artifact.manifestSha256,
    gitSha: checked.gitSha,
    sourceDirty: false,
    verifiedAt: checked.verifiedAt,
  };
}
export function e2eBuildIdentity() {
  const directory = join(ROOT, 'apps/app/dist');
  assert(existsSync(directory), 'Passed e2e-build artifact is missing');
  const files = [];
  const walk = (path) => {
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const file = join(path, entry.name);
      assert(!lstatSync(file).isSymbolicLink(), 'E2E build cannot contain symlinks');
      if (entry.isDirectory()) walk(file);
      else {
        assert(entry.isFile());
        files.push([relative(directory, file), digest(readFileSync(file))]);
      }
    }
  };
  walk(directory);
  assert(files.length > 0);
  return { sha256: digest(files), files: files.length };
}
export function gateForShard(gate, shard, artifactEnv) {
  const dedicatedHistory =
    ['practice-history', 'practice-history-webkit'].includes(gate.name) &&
    shard.id === gate.name &&
    shard.gates.length === 1 &&
    shard.gates[0] === gate.name;
  return {
    ...gate,
    ...(dedicatedHistory
      ? { timeoutMs: Math.max(gate.timeoutMs || 20 * 60 * 1000, 40 * 60 * 1000) }
      : {}),
    env: { ...gate.env, ...artifactEnv },
  };
}
export async function withRunnerSignals(run, emitter = process) {
  const controller = new globalThis.AbortController();
  const terminate = () => controller.abort(new Error('Runner received SIGTERM'));
  const interrupt = () => controller.abort(new Error('Runner received SIGINT'));
  emitter.on('SIGTERM', terminate);
  emitter.on('SIGINT', interrupt);
  try {
    return await run(controller.signal);
  } finally {
    emitter.removeListener('SIGTERM', terminate);
    emitter.removeListener('SIGINT', interrupt);
  }
}
// Node often ends an assertion log with the operator and Node version. Find the
// failing case or exception even when the diff pushes it outside the log tail.
export function failureLines(log) {
  const lines = stripVTControlCharacters(log)
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);
  const failures = lines.filter((line) =>
    /^(?:FAIL\b|not ok\b|[✗✖]|\w*Error(?: \[[^\]]+\])?:)|:\s*FAIL\b|"failure":\s*"/u.test(line),
  );
  return failures.length ? failures.slice(0, 6) : lines.slice(-4);
}

export async function executeShard({
  plan,
  shardId,
  site,
  artifact,
  out,
  retryPlan,
  signal,
  env = process.env,
}) {
  validatePlan(plan);
  equal(plan.identity, candidateIdentity(env), 'Candidate identity changed');
  out = fresh(out);
  const shard = plan.shards.find((s) => s.id === shardId);
  assert(shard, 'Unknown shard');
  const attempt = retryPlan ? 2 : 1;
  if (retryPlan) {
    validateRetryPlan(plan, retryPlan);
    assert(
      retryPlan.shards.some((s) => s.id === shardId),
      'Unplanned retry shard',
    );
  }
  const retryShard = retryPlan?.shards.find((s) => s.id === shardId);
  const requested = retryShard ? retryShard.gates : shard.gates;
  const record = {
    schemaVersion: 1,
    kind: 'bunki-ci-shard',
    status: 'running',
    identity: plan.identity,
    planDigest: plan.planDigest,
    shardId,
    attempt,
    artifact,
    jobId: String(env.CI_JOB_ID || ''),
    runner: env.RUNNER_NAME || 'local',
    startedAt: NOW(),
    completedAt: null,
    before: null,
    after: null,
    gates: [],
    dependencies: {},
    exitCode: null,
  };
  const persist = () => write(join(out, 'shard.json'), record);
  persist();
  try {
    if (signal?.aborted) throw signal.reason || new Error('Runner interrupted');
    cleanSource(false);
    if (retryShard?.dependencies?.e2eBuild) {
      equal(
        e2eBuildIdentity(),
        retryShard.dependencies.e2eBuild,
        'Restored E2E build digest differs',
      );
      record.dependencies = retryShard.dependencies;
    }
    record.before = artifactIdentity(site, artifact);
    persist();
    const artifactEnv = {
      KAIRO_SITE_DIR: resolve(site),
      KAIRO_VERIFIED_ARTIFACT_SHA256: artifact.artifactSha256,
      KAIRO_ARTIFACT_SHA256: artifact.artifactSha256,
    };
    const descriptors = [
      ...batteryGates(out, { ...env, ...artifactEnv }),
      ...supplementalGates(out),
    ];
    const selected = requested.map((name) => {
      const gate = descriptors.find((g) => g.name === name);
      assert(gate, 'Unknown gate');
      return gateForShard(gate, shard, artifactEnv);
    });
    requireScheduledBudget(
      retryShard || shard,
      selected.map((g) => ({ name: g.name, timeoutMs: gateTimeoutMs(g.timeoutMs) })),
    );
    // Each verifier owns its evidence directory. Several require it to be absent
    // at entry to prevent stale evidence from being admitted as a fresh run.
    const battery = await runGates({
      gates: selected,
      signal,
      root: ROOT,
      out,
      source: {
        sha: plan.identity.sha,
        dirty: false,
        site: resolve(site),
        artifactSha256: artifact.artifactSha256,
      },
    });
    record.gates = battery.gates;
    record.exitCode = battery.exitCode;
    const shardSummary = [
      `## Shard ${shard.id} — ${battery.status} (attempt ${attempt})`,
      '',
      '| gate | seconds | result |',
      '| --- | ---: | --- |',
      ...battery.gates.map(
        (g) =>
          `| ${g.name} | ${((Date.parse(g.completedAt) - Date.parse(g.startedAt)) / 1000).toFixed(2)} | ${g.status.toUpperCase()} |`,
      ),
      '',
    ].join('\n');
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, shardSummary);
    for (const gate of battery.gates.filter((g) => g.status !== 'passed')) {
      console.log(
        `::error title=Gate ${gate.name} failed::${gate.name} -> ${gate.status}; attempt ${attempt}${battery.status !== 'interrupted' && attempt === 1 ? '; one fresh-job retry pending' : ''}`,
      );
      // Keep the actionable failure available even when the complete video and
      // profile evidence archive exceeds a client's artifact download limit.
      if (gate.log && existsSync(gate.log)) {
        const log = readFileSync(gate.log, 'utf8');
        const tail = log.slice(-16384);
        console.log(`::group::${gate.name} failure log (last 16 KiB)`);
        // A failing verifier can print literal workflow commands in its diff.
        const delimiter = randomUUID();
        console.log(`::stop-commands::${delimiter}`);
        console.log(tail);
        console.log(`::${delimiter}::`);
        console.log('::endgroup::');
        // The failing checks' own lines (from the whole log: a verifier prints them as it goes), or
        // else the log's last lines, as annotations: they reach a reader who can see the check run but
        // not the job log or its artifacts.
        for (const line of failureLines(log))
          console.log(
            `::error title=Gate ${gate.name}::${line.slice(0, 400).replaceAll('%', '%25').replaceAll('\r', '%0D')}`,
          );
      }
    }
    if (battery.gates.some((g) => g.name === 'e2e-build' && g.status === 'passed'))
      record.dependencies.e2eBuild = e2eBuildIdentity();
    if (retryShard?.dependencies?.e2eBuild)
      equal(e2eBuildIdentity(), retryShard.dependencies.e2eBuild, 'E2E build changed during retry');
    cleanSource(shard.gates.includes('deck-frozen-build'));
    record.after = artifactIdentity(site, artifact);
    record.status = signal?.aborted ? 'interrupted' : battery.status;
    if (signal?.aborted) record.exitCode = 130;
    record.completedAt = NOW();
    persist();
    return record;
  } catch (error) {
    record.status = signal?.aborted ? 'interrupted' : 'infrastructure-failed';
    record.exitCode = signal?.aborted ? 130 : 1;
    record.error = error.message;
    console.log(
      `::error title=Shard ${shard.id} infrastructure failed::${String(error.message).replaceAll('\n', ' ')}`,
    );
    if (env.GITHUB_STEP_SUMMARY)
      appendFileSync(
        env.GITHUB_STEP_SUMMARY,
        `\n## Shard ${shard.id} — infrastructure failed\n\n${String(error.message).replaceAll('\n', ' ')}\n`,
      );
    record.completedAt = NOW();
    persist();
    throw error;
  }
}
let plannedDescriptors;
const plannedContracts = new Map();
export function requirePlannedGateProof(name, proof) {
  if (!plannedContracts.has(name)) {
    plannedDescriptors ??= new Map(
      [...batteryGates('/planned-proof', {}), ...supplementalGates('/planned-proof')].map((g) => [
        g.name,
        g,
      ]),
    );
    const gate = plannedDescriptors.get(name);
    assert(gate, `Unplanned gate cannot carry admitted proof: ${name}`);
    plannedContracts.set(name, plannedProofContract(gate, ROOT));
  }
  return plannedContracts.get(name).require(proof);
}
const terminal = new Set(['passed', 'failed', 'missing', 'timed-out', 'incomplete']);
export function requireCompletedAttempt(gate) {
  assert(terminal.has(gate.status), 'Gate incomplete or interrupted');
  if (gate.status === 'passed') requirePassedGate(gate);
  assert(Number.isInteger(gate.exitCode));
  assert.equal(gate.status === 'passed', gate.exitCode === 0);
  assert(typeof gate.runId === 'string' && gate.runId.length > 0, 'Gate nonce missing');
  const elapsed = Date.parse(gate.completedAt) - Date.parse(gate.startedAt);
  assert(elapsed >= 0, 'Invalid gate interval');
  return elapsed / 1000;
}

export function requireDistinctAttempts(receipts) {
  unique(
    receipts.flatMap((r) => r.gates.map((g) => g.runId)),
    'Gate attempt nonce reused',
  );
}

export function requireArtifactWindow({ before, after }, gate, artifact) {
  for (const proof of [before, after]) {
    assert(proof, 'Artifact boundary verification missing');
    assert.equal(proof.artifactSha256, artifact.artifactSha256);
    assert.equal(proof.manifestSha256, artifact.manifestSha256);
    assert.equal(proof.gitSha, artifact.producerSha);
    assert.equal(proof.sourceDirty, false);
  }
  assert(
    Date.parse(before.verifiedAt) <= Date.parse(gate.startedAt) &&
      Date.parse(gate.completedAt) <= Date.parse(after.verifiedAt),
    'Gate ran outside artifact verification boundaries',
  );
}

export function admitReceipt(plan, receipt, shard, attempt, artifact, expected = shard.gates) {
  assert.equal(receipt.schemaVersion, 1);
  assert.equal(receipt.kind, 'bunki-ci-shard');
  equal(receipt.identity, plan.identity, 'Receipt provenance mismatch');
  assert.equal(receipt.planDigest, plan.planDigest);
  assert.equal(receipt.shardId, shard.id);
  assert.equal(receipt.attempt, attempt);
  equal(receipt.artifact, artifact, 'Artifact provenance mismatch');
  assert(['passed', 'failed'].includes(receipt.status), 'Shard did not complete');
  assert(Number.isInteger(receipt.exitCode));
  assert.equal(receipt.exitCode, receipt.status === 'passed' ? 0 : 1);
  assert(receipt.completedAt && Date.parse(receipt.completedAt) >= Date.parse(receipt.startedAt));
  assert(receipt.jobId && receipt.runner, 'Runner/job identity missing');
  assert.equal(artifact.producerSha, plan.identity.sha, 'Artifact belongs to another candidate');
  assert(
    Date.parse(receipt.startedAt) <= Date.parse(receipt.before?.verifiedAt) &&
      Date.parse(receipt.after?.verifiedAt) <= Date.parse(receipt.completedAt),
    'Artifact verification outside shard interval',
  );
  exact(receipt.gates, expected, 'Shard gate membership mismatch');
  for (const gate of receipt.gates) {
    requireCompletedAttempt(gate);
    requireArtifactWindow(receipt, gate, artifact);
    assert(gate.log, 'Gate log missing');
    if (gate.status === 'passed') {
      requireGateAttemptEvidence(gate, {
        gitSha: plan.identity.sha,
        artifactSha256: artifact.artifactSha256,
      });
      requirePlannedGateProof(gate.name, gate.evidenceReceipt.proof);
    }
  }
  assert.equal(
    receipt.status === 'passed',
    receipt.gates.every((g) => g.status === 'passed'),
    'Shard result contradicts gates',
  );
  return receipt;
}
export function phaseShards(plan, phase = 'all') {
  assert(['fast', 'battery', 'all'].includes(phase), 'Unknown execution phase');
  return phase === 'all' ? plan.shards : plan.shards.filter((s) => s.kind === phase);
}
export function createRetryPlan(plan, receipts, artifact, jobs, phase = 'all') {
  if (jobs) jobs = normalizeJobs(jobs);
  validatePlan(plan);
  validateArtifact(artifact, plan.identity);
  const selected = phaseShards(plan, phase);
  assert(selected.length > 0, 'Empty execution phase');
  assert.equal(receipts.length, selected.length, 'Missing or extra first-attempt shard');
  unique(
    receipts.map((r) => r.shardId),
    'Duplicate first-attempt shard',
  );
  requireDistinctAttempts(receipts);
  const shards = [];
  for (const shard of selected) {
    const row = receipts.find((r) => r.shardId === shard.id);
    assert(row, 'Missing first-attempt shard');
    admitReceipt(plan, row, shard, 1, artifact);
    if (jobs) requireJob(jobs, `battery / ${shard.id}`, plan.identity, row);
    const failed = shard.gates.filter(
      (name) => row.gates.find((g) => g.name === name).status !== 'passed',
    );
    if (failed.length) {
      const retryShard = {
        ...shard,
        gates: failed,
        budget: scheduledBudget(
          failed.map((name) => shard.budget.gateTimeouts.find((g) => g.name === name)),
        ),
      };
      // Prediction weights belong to the original scheduling run; retry admission uses only failed gate ceilings.
      delete retryShard.predictedSeconds;
      delete retryShard.estimatedWeightNames;
      delete retryShard.predictionKind;
      if (failed.includes('e2e') && !failed.includes('e2e-build')) {
        assert.match(
          row.dependencies?.e2eBuild?.sha256 || '',
          /^[a-f0-9]{64}$/,
          'E2E retry requires the passed build digest',
        );
        retryShard.dependencies = { e2eBuild: row.dependencies.e2eBuild };
      }
      shards.push(retryShard);
    }
  }
  const retry = {
    schemaVersion: 1,
    kind: 'bunki-ci-retry-plan',
    phase,
    shardIds: selected.map((s) => s.id),
    identity: plan.identity,
    planDigest: plan.planDigest,
    artifact,
    shards,
  };
  retry.retryDigest = digest(retry);
  return retry;
}
export function validateRetryPlan(plan, retry) {
  validatePlan(plan);
  assert.equal(retry.schemaVersion, 1);
  assert.equal(retry.kind, 'bunki-ci-retry-plan');
  const selected = phaseShards(plan, retry.phase);
  exact(
    retry.shardIds,
    selected.map((s) => s.id),
    'Retry phase membership changed',
  );
  equal(retry.identity, plan.identity);
  assert.equal(retry.planDigest, plan.planDigest);
  const { retryDigest, ...body } = retry;
  assert.equal(retryDigest, digest(body));
  unique(
    retry.shards.map((s) => s.id),
    'Duplicate retry shard',
  );
  for (const s of retry.shards) {
    const original = selected.find((row) => row.id === s.id);
    assert(original);
    assert(s.gates.length > 0);
    unique(s.gates);
    assert(s.gates.every((g) => original.gates.includes(g)));
    equal(
      s.gates,
      original.gates.filter((g) => s.gates.includes(g)),
      'Retry gate dependency order changed',
    );
    requireScheduledBudget(
      s,
      s.gates.map((name) => original.budget.gateTimeouts.find((g) => g.name === name)),
    );
  }
  return retry;
}
export const gateStepName = (attempt) =>
  attempt === 1
    ? 'Run the exact planned gates and retain first failures'
    : 'Run the exact planned gates and record the second and final attempt';

export function requireHostedExecution(job, record) {
  assert.equal(job.runner_name, record.runner);
  const steps = job.steps.filter((s) => s.name === gateStepName(record.attempt));
  assert.equal(steps.length, 1, 'Missing gate execution step');
  const step = steps[0];
  assert.equal(step.status, 'completed');
  if (record.attempt === 1 && record.status === 'failed')
    assert(
      ['success', 'failure'].includes(step.conclusion),
      'First step did not complete (continue-on-error)',
    );
  else assert.equal(step.conclusion, record.status === 'passed' ? 'success' : 'failure');
  assert(
    job.steps
      .filter((s) => s.number < step.number)
      .every((s) => ['success', 'skipped'].includes(s.conclusion)),
    'Setup failed before gate execution',
  );
  // Both artifact checks enclose every gate. Server timestamps have second
  // precision, while the verifier retains milliseconds.
  const start = Date.parse(record.before.verifiedAt);
  const end = Date.parse(record.after.verifiedAt);
  assert(
    start >= Date.parse(step.started_at) - 1000 && end <= Date.parse(step.completed_at) + 1000,
    'Gate outside hosted execution interval',
  );
  assert(
    start >= Date.parse(job.started_at) - 1000 && end <= Date.parse(job.completed_at) + 1000,
    'Gate outside hosted job',
  );
}

export function requireJob(jobs, name, identity, receipt) {
  const matches = jobs.filter((job) => job.name === name);
  assert.equal(matches.length, 1, `Missing/duplicate job: ${name}`);
  const job = matches[0];
  assert.equal(job.status, 'completed', `Job unfinished: ${name}`);
  assert.equal(job.conclusion, 'success', `Job failed/cancelled/skipped: ${name}`);
  assert(Date.parse(job.started_at) <= Date.parse(job.completed_at), 'Invalid hosted job interval');
  assert.equal(String(job.run_id), identity.runId, 'Wrong job run');
  assert.equal(Number(job.run_attempt), identity.runAttempt, 'Wrong job attempt');
  if (receipt) {
    assert.equal(String(job.id), receipt.jobId, `Wrong job identity: ${name}`);
    requireHostedExecution(job, receipt);
  }
  return job;
}
export function normalizeJobs(jobs) {
  return jobs.map((job) => ({
    ...job,
    name: job.name.replace(/^(?:verify|full-battery) \/ /, ''),
  }));
}
export function aggregate({
  plan,
  receipts,
  retryPlan,
  retryPlans,
  jobs,
  artifact,
  phase = 'all',
}) {
  validatePlan(plan);
  assert(Array.isArray(jobs), 'Independent GitHub jobs metadata required');
  assert(Array.isArray(receipts) && receipts.length > 0, 'Shard receipts missing');
  jobs = normalizeJobs(jobs);
  const first = receipts.filter((r) => r.attempt === 1),
    second = receipts.filter((r) => r.attempt === 2);
  assert.equal(first.length + second.length, receipts.length, 'Unknown attempt');
  requireDistinctAttempts(receipts);
  const selected = phaseShards(plan, phase);
  assert(selected.length > 0, 'Empty aggregate phase');
  const selectedIds = selected.map((s) => s.id);
  assert(
    receipts.every((r) => selectedIds.includes(r.shardId)),
    'Receipt outside aggregate phase',
  );
  const phases =
    phase === 'all' ? (plan.scope === 'full' ? ['fast', 'battery'] : ['fast']) : [phase];
  const admittedPlans = phase === 'all' ? retryPlans : [retryPlan];
  assert(Array.isArray(admittedPlans), 'All execution phases require explicit retry plans');
  exact(
    admittedPlans.map((r) => r.phase),
    phases,
    'Missing/duplicate/unknown execution phase',
  );
  const retryShards = [];
  for (const item of admittedPlans) {
    validateRetryPlan(plan, item);
    const expected = createRetryPlan(
      plan,
      first.filter((r) => item.shardIds.includes(r.shardId)),
      artifact,
      jobs,
      item.phase,
    );
    equal(item, expected, 'Retry membership is not exactly first-attempt failures');
    retryShards.push(...item.shards);
  }
  exact(
    admittedPlans.flatMap((r) => r.shardIds),
    selectedIds,
    'Execution phase union is incomplete or overlapping',
  );
  assert.equal(second.length, retryShards.length, 'Missing/extra retries');
  unique(
    second.map((r) => r.shardId),
    'Duplicate retry shard',
  );
  const obligations = phase === 'all' ? [...plan.requiredJobs, 'bunki / fast'] : ['build'];
  for (const name of obligations) requireJob(jobs, name, plan.identity);
  const rows = [],
    flakes = [],
    expectedJobs = [...obligations];
  for (const shard of selected) {
    const one = first.find((r) => r.shardId === shard.id);
    const jobName = `battery / ${shard.id}`;
    requireJob(jobs, jobName, plan.identity, one);
    expectedJobs.push(jobName);
    const retryShard = retryShards.find((s) => s.id === shard.id);
    let two;
    if (retryShard) {
      two = second.find((r) => r.shardId === shard.id);
      assert(two);
      admitReceipt(plan, two, shard, 2, artifact, retryShard.gates);
      if (retryShard.dependencies)
        equal(two.dependencies, retryShard.dependencies, 'Retry dependency identity changed');
      assert.notEqual(one.jobId, two.jobId, 'Retry requires a new job');
      assert.notEqual(one.runner, two.runner, 'Retry requires a fresh runner');
      requireJob(jobs, `retry / ${shard.id}`, plan.identity, two);
      expectedJobs.push(`retry / ${shard.id}`);
    }
    for (const original of one.gates) {
      const retry = two?.gates.find((g) => g.name === original.name);
      const status =
        original.status === 'passed' ? 'passed' : retry?.status === 'passed' ? 'flaky' : 'failed';
      const row = {
        name: original.name,
        shard: shard.id,
        status,
        seconds: (Date.parse(original.completedAt) - Date.parse(original.startedAt)) / 1000,
        retrySeconds: retry
          ? (Date.parse(retry.completedAt) - Date.parse(retry.startedAt)) / 1000
          : null,
        attempts: [
          { ...original, jobId: one.jobId, runner: one.runner },
          ...(retry ? [{ ...retry, jobId: two.jobId, runner: two.runner }] : []),
        ],
      };
      rows.push(row);
      if (status === 'flaky')
        flakes.push({
          schemaVersion: 1,
          source: 'observed-ci',
          gate: row.name,
          sha: plan.identity.sha,
          runId: plan.identity.runId,
          runAttempt: plan.identity.runAttempt,
          runner: two.runner,
          firstRunner: one.runner,
          durations: [row.seconds, row.retrySeconds],
          jobIds: [one.jobId, two.jobId],
          attempts: [1, 2],
          statuses: [original.status, retry.status],
          evidence: [one.jobId, two.jobId].map(
            (id) =>
              `https://github.com/${plan.identity.repository}/actions/runs/${plan.identity.runId}/job/${id}`,
          ),
        });
    }
  }
  const requiredNames = selected.flatMap((s) => s.gates).sort();
  exact(rows, requiredNames, 'Aggregate membership mismatch');
  const failed = rows.filter((row) => row.status === 'failed');
  assert.equal(failed.length, 0, `Failed twice: ${failed.map((r) => r.name).join(', ')}`);
  const completedAt = NOW();
  const startedMs = Math.min(
    ...jobs.filter((j) => expectedJobs.includes(j.name)).map((j) => Date.parse(j.started_at)),
  );
  return {
    schemaVersion: 1,
    kind:
      phase === 'fast'
        ? 'bunki-fast-signal'
        : phase === 'battery'
          ? 'bunki-battery-signal'
          : plan.scope === 'full'
            ? 'bunki-full-battery'
            : 'bunki-docs-check',
    phase,
    scope: plan.scope,
    status: 'passed',
    identity: plan.identity,
    planDigest: plan.planDigest,
    artifact,
    requiredNames,
    expectedJobs,
    shards: selected.map((s) => ({
      id: s.id,
      gates: s.gates,
      verifications: receipts
        .filter((r) => r.shardId === s.id)
        .sort((a, b) => a.attempt - b.attempt)
        .map(({ jobId, before, after }) => ({ jobId, before, after })),
    })),
    gates: rows,
    flakes,
    startedAt: new Date(startedMs).toISOString(),
    wallSeconds: (Date.parse(completedAt) - startedMs) / 1000,
    completedAt,
  };
}
export function summary(receipt) {
  const safe = (x) =>
    String(x ?? '')
      .replaceAll('|', '/')
      .replaceAll('\n', ' ');
  const lines = [
    `# Bunki CI — ${receipt.status} (${receipt.scope})`,
    '',
    `Candidate: ${receipt.identity.sha}; run ${receipt.identity.runId}, attempt ${receipt.identity.runAttempt}`,
    '',
    '| gate | shard | seconds | result | retry seconds | evidence |',
    '| --- | --- | ---: | --- | ---: | --- |',
  ];
  for (const row of receipt.gates)
    lines.push(
      `| ${safe(row.name)} | ${safe(row.shard)} | ${row.seconds.toFixed(2)} | ${row.status.toUpperCase()} | ${row.retrySeconds?.toFixed(2) || '—'} | [job](https://github.com/${receipt.identity.repository}/actions/runs/${receipt.identity.runId}/job/${row.attempts.at(-1).jobId}) |`,
    );
  lines.push(
    '',
    `Wall time through aggregate admission (setup and transfers included): ${receipt.wallSeconds?.toFixed(2) || 'unavailable'} seconds. Total gate execution: ${receipt.gates.reduce((s, g) => s + g.seconds + (g.retrySeconds || 0), 0).toFixed(2)} seconds. Flaky gates: ${receipt.flakes.length}.`,
    '',
    'Slowest ten:',
  );
  for (const row of [...receipt.gates].sort((a, b) => b.seconds - a.seconds).slice(0, 10))
    lines.push(`- ${row.name}: ${row.seconds.toFixed(2)}s (${row.shard})`);
  return lines.join('\n') + '\n';
}
export function failureSummary({ plan, receipts = [], jobs = [], error, phase = 'all' }) {
  const safe = (value) =>
    String(value ?? '')
      .replaceAll('|', '/')
      .replaceAll('\n', ' ');
  const rows = [];
  jobs = normalizeJobs(
    Array.isArray(jobs) ? jobs.filter((j) => j && typeof j.name === 'string') : [],
  );
  receipts = Array.isArray(receipts) ? receipts.filter((r) => r && Array.isArray(r.gates)) : [];
  for (const shard of phaseShards(plan, phase)) {
    const one = receipts.find((r) => r.shardId === shard.id && r.attempt === 1),
      two = receipts.find((r) => r.shardId === shard.id && r.attempt === 2);
    const job = jobs.find((j) => j.name === `battery / ${shard.id}`);
    for (const name of shard.gates) {
      const initial = one?.gates?.find((g) => g.name === name),
        retry = two?.gates?.find((g) => g.name === name);
      const seconds = (g) =>
        g && Number.isFinite(Date.parse(g.completedAt) - Date.parse(g.startedAt))
          ? Math.max(0, (Date.parse(g.completedAt) - Date.parse(g.startedAt)) / 1000)
          : null;
      rows.push({
        name,
        shard: shard.id,
        seconds: seconds(initial),
        retrySeconds: seconds(retry),
        status: initial
          ? `reported ${initial.status}`
          : job?.conclusion === 'cancelled'
            ? 'cancelled'
            : job?.conclusion === 'skipped'
              ? 'skipped'
              : 'missing',
        jobId: one?.jobId,
        retryStatus: retry?.status,
        retryJobId: retry && two.jobId,
      });
    }
  }
  const lines = [
    '# Bunki CI — failed',
    '',
    `Admission rejected: ${safe(error.message)}`,
    '',
    'Rows below are diagnostic observations; admission failed.',
    '',
    '| gate | shard | seconds | first result | retry seconds | retry result |',
    '| --- | --- | ---: | --- | ---: | --- |',
  ];
  const resultLink = (status, jobId) => {
    const label = safe(status).toUpperCase();
    return jobId && /^\d+$/u.test(jobId)
      ? `[${label}](https://github.com/${plan.identity.repository}/actions/runs/${plan.identity.runId}/job/${jobId})`
      : label;
  };
  for (const row of rows)
    lines.push(
      `| ${safe(row.name)} | ${safe(row.shard)} | ${row.seconds?.toFixed(2) || '—'} | ${resultLink(row.status, row.jobId)} | ${row.retrySeconds?.toFixed(2) || '—'} | ${resultLink(row.retryStatus || '—', row.retryJobId)} |`,
    );
  lines.push(
    '',
    `Observed total gate execution: ${rows.reduce((s, g) => s + (g.seconds || 0) + (g.retrySeconds || 0), 0).toFixed(2)} seconds.`,
    '',
    'Slowest ten observed gates:',
  );
  for (const row of rows
    .filter((r) => r.seconds !== null)
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 10))
    lines.push(`- ${row.name}: ${row.seconds.toFixed(2)}s (${row.shard})`);
  return lines.join('\n') + '\n';
}
export function loadReceipts(dir) {
  assert(existsSync(dir), 'Receipt directory missing');
  const rows = [];
  const walk = (path) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      const file = join(path, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name === 'shard.json') rows.push(read(file));
    }
  };
  walk(dir);
  assert(rows.length, 'No shard receipts');
  return rows;
}
function options(args) {
  const result = {};
  for (let i = 0; i < args.length; i += 2) {
    assert(args[i].startsWith('--'));
    assert(args[i + 1] && !args[i + 1].startsWith('--'));
    result[args[i].slice(2)] = args[i + 1];
  }
  return result;
}
export async function main(args = process.argv.slice(2)) {
  const command = args.shift(),
    o = options(args);
  if (command === 'plan') {
    const scope = o.paths ? classifyPaths(read(o.paths)) : o.scope || 'full';
    const timings = read(join(ROOT, 'docs/ci/gate-timings.json'));
    const plan = createPlan({ scope, timings });
    write(o.out, plan);
    // Keep the battery runnable so it can supply missing measurements.
    // The ci-contracts test enforces every issue at full admission.
    if (scope === 'full' && process.env.GITHUB_STEP_SUMMARY) {
      const issues = timingIssues(plan, timings);
      if (issues.length)
        appendFileSync(
          process.env.GITHUB_STEP_SUMMARY,
          [
            `## ${issues.length} scheduling measurements block full admission`,
            '',
            ...issues.map((issue) => `- ${issue}`),
            '',
          ].join('\n'),
        );
    }
    const matrix = shardMatrix(phaseShards(plan, 'battery'));
    const fastMatrix = shardMatrix(phaseShards(plan, 'fast'));
    validateWorkflowSchedule(
      parseYaml(readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')),
      {
        fast: phaseShards(plan, 'fast'),
        battery: phaseShards(plan, 'battery'),
        'fast-retry': phaseShards(plan, 'fast'),
        retry: phaseShards(plan, 'battery'),
      },
    );
    const hasBattery = phaseShards(plan, 'battery').length > 0;
    console.log(
      JSON.stringify({ scope, planDigest: plan.planDigest, matrix, fastMatrix, hasBattery }),
    );
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(
        process.env.GITHUB_OUTPUT,
        `scope=${scope}\nmatrix=${JSON.stringify(matrix)}\nfast-matrix=${JSON.stringify(fastMatrix)}\nhas-battery=${hasBattery}\nplan-digest=${plan.planDigest}\ntree=${plan.identity.tree}\nsha=${plan.identity.sha}\n`,
      );
    return;
  }
  if (command === 'run') {
    const receipt = await withRunnerSignals((signal) =>
      executeShard({
        signal,
        plan: read(o.plan),
        shardId: o.shard,
        site: o.site,
        artifact: read(o.artifact),
        out: o.out,
        retryPlan: o['retry-plan'] ? read(o['retry-plan']) : undefined,
      }),
    );
    process.exitCode = receipt.exitCode;
    return;
  }
  if (command === 'retry-plan') {
    const plan = read(o.plan),
      phase = o.phase || 'all';
    const allReceipts = loadReceipts(o.receipts).filter((r) => r.attempt === 1);
    assert(
      allReceipts.every((r) => plan.shards.some((s) => s.id === r.shardId)),
      'Unknown shard receipt',
    );
    const selectedIds = phaseShards(plan, phase).map((s) => s.id);
    const retry = createRetryPlan(
      plan,
      allReceipts.filter((r) => selectedIds.includes(r.shardId)),
      read(o.artifact),
      read(o.jobs).jobs || read(o.jobs),
      phase,
    );
    write(o.out, retry);
    const matrix = shardMatrix(retry.shards);
    validateWorkflowSchedule(
      parseYaml(readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8')),
      {
        ...(phase === 'all' || phase === 'fast'
          ? { 'fast-retry': retry.shards.filter((s) => s.kind === 'fast') }
          : {}),
        ...(phase === 'all' || phase === 'battery'
          ? { retry: retry.shards.filter((s) => s.kind === 'battery') }
          : {}),
      },
    );
    console.log(JSON.stringify(matrix));
    if (process.env.GITHUB_OUTPUT)
      appendFileSync(
        process.env.GITHUB_OUTPUT,
        `matrix=${JSON.stringify(matrix)}\nhas-retries=${retry.shards.length > 0}\n`,
      );
    return;
  }
  if (command === 'aggregate') {
    const out = fresh(o.out);
    try {
      const receipt = aggregate({
        plan: read(o.plan),
        receipts: loadReceipts(o.receipts),
        phase: o.phase || 'all',
        retryPlan: o.phase && o.phase !== 'all' ? read(o['retry-plan']) : undefined,
        retryPlans:
          !o.phase || o.phase === 'all'
            ? [read(o['fast-retry-plan']), ...(o['retry-plan'] ? [read(o['retry-plan'])] : [])]
            : undefined,
        jobs: read(o.jobs).jobs || read(o.jobs),
        artifact: read(o.artifact),
      });
      write(join(out, 'receipt.json'), receipt);
      writeFileSync(join(out, 'SUMMARY.md'), summary(receipt));
      writeFileSync(
        join(out, 'flakes.jsonl'),
        receipt.flakes.map((row) => JSON.stringify(row) + '\n').join(''),
      );
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary(receipt));
    } catch (error) {
      let receipts = [];
      let jobs = [];
      try {
        receipts = loadReceipts(o.receipts);
      } catch {
        /* Missing or invalid evidence remains a diagnostic absence. */
      }
      try {
        jobs = read(o.jobs).jobs || read(o.jobs);
      } catch {
        /* Missing or invalid evidence remains a diagnostic absence. */
      }
      let diagnosticPlan;
      try {
        diagnosticPlan = read(o.plan);
        validatePlan(diagnosticPlan);
      } catch {
        diagnosticPlan = createPlan();
      }
      const diagnostic = failureSummary({
        plan: diagnosticPlan,
        receipts,
        jobs,
        error,
        phase: o.phase || 'all',
      });
      writeFileSync(join(out, 'SUMMARY.md'), diagnostic);
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, diagnostic);
      throw error;
    }
    return;
  }
  throw Error(`Unknown command: ${command}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((error) => {
    console.error(error.stack);
    process.exitCode = 1;
  });

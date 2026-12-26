/** Scheduling weights can outlive a producer. Only matching observations certify its current contract. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { batteryGates, batteryInvocations } from '../verify-release-gates.mjs';
import { gateEvidenceDeclaration, requireApprovedInvocation } from './gate-evidence.mjs';
import { digest } from './verification-admission.mjs';

const root = fileURLToPath(new globalThis.URL('../../', import.meta.url));
const sha256 = /^[a-f0-9]{64}$/u;

function requireCurrentSample(gate, contract, sample) {
  assert.equal(sample.status, 'passed', 'incomplete sample');
  assert.equal(sample.sourceDirty, false, 'clean source unverified');
  assert.match(sample.head, /^[a-f0-9]{40}$/u, 'missing source revision');
  assert.equal(sample.head, contract.sourceHeadAtAudit, 'sample source differs');
  assert.match(sample.artifactSha256, sha256, 'missing artifact digest');
  assert.deepEqual(
    sample.producer,
    { path: contract.producer, sha256: contract.producerSha256 },
    'sample producer differs',
  );
  assert.deepEqual(sample.commandInputs, contract.declaredFileInputs, 'sample inputs differ');
  assert.equal(
    (Date.parse(sample.completedAt) - Date.parse(sample.startedAt)) / 1000,
    sample.seconds,
    'sample interval differs',
  );
  assert(
    typeof sample.runId === 'string' && sample.runId && sample.seconds > 0,
    'invalid run or duration',
  );
  assert.match(sample.evidenceReceiptSha256, sha256, 'missing evidence digest');
  for (const receipt of [sample.attemptReceipt, sample.batteryReceipt]) {
    assert(receipt?.path, 'missing receipt path');
    assert.match(receipt.sha256, sha256, 'missing receipt digest');
  }
  assert(
    sample.proofReceipts?.length &&
      sample.proofReceipts.every((r) => r.path && r.bytes > 0 && sha256.test(r.sha256)),
    'missing proof receipts',
  );

  const declared = sample.declaredInvocation;
  const env = declared.env;
  assert(
    env.KAIRO_SITE_DIR && basename(env.KAIRO_EVIDENCE_DIR) === gate.name,
    'wrong evidence location',
  );
  const out = dirname(env.KAIRO_EVIDENCE_DIR);
  assert.equal(sample.batteryReceipt.path, join(out, 'battery.json'), 'wrong battery receipt');
  assert.equal(
    sample.attemptReceipt.path,
    join(out, `${gate.name}.attempt.json`),
    'wrong attempt receipt',
  );
  const actual = batteryInvocations(
    out,
    {
      KAIRO_SITE_DIR: env.KAIRO_SITE_DIR,
      KAIRO_VERIFIED_ARTIFACT_SHA256: sample.artifactSha256,
    },
    sample.head,
  ).find((g) => g.name === gate.name);
  assert.equal(basename(declared.command), basename(actual.command), 'wrong runtime');
  assert.deepEqual(declared.args, actual.args, 'sample arguments differ');
  assert.deepEqual(env, actual.env, 'sample environment differs');
  assert.equal(declared.cwd, actual.cwd || '.', 'sample working directory differs');
  assert(sample.invocation.cwd?.startsWith('/'), 'missing execution directory');
  const { KAIRO_GATE_RUN_ID, ...injected } = sample.invocation.env;
  assert.equal(KAIRO_GATE_RUN_ID, sample.runId, 'executed run ID differs');
  const declaration = gateEvidenceDeclaration(actual, root, out);
  const paths = new Set(sample.proofReceipts.map((receipt) => receipt.path));
  assert.equal(paths.size, sample.proofReceipts.length, 'duplicate proof receipt');
  if (declaration.path) assert(paths.has(declaration.path), 'missing declared proof receipt');
  for (const path of paths) {
    assert(
      path === declaration.path ||
        path === join(out, `${gate.name}.stdout.json`) ||
        (path === resolve(path) && path.startsWith(`${env.KAIRO_EVIDENCE_DIR}/`)),
      'proof receipt outside gate',
    );
  }
  const instrumentation = requireApprovedInvocation(
    { ...actual, command: declared.command },
    declaration,
    { ...sample.invocation, env: injected },
    sample.invocation.cwd,
  );
  assert.equal(sample.invocation.instrumentation, instrumentation, 'instrumentation differs');
}

export function requireTiming(gate, row, timeoutMs) {
  assert(row, 'missing timing row');
  assert.notEqual(row.measurementStatus, 'unmeasured', 'unmeasured current contract');
  assert(Number.isFinite(row.maxSeconds) && row.maxSeconds > 0, 'missing observed duration');
  assert(row.maxSeconds * 1000 < timeoutMs / 2, 'healthy duration approaches timeout');
  assert(row.samples?.length && row.samples.length === row.sampleCount, 'sample count differs');
  assert.equal(
    row.maxSeconds,
    Math.max(...row.samples.map((s) => s.seconds)),
    'maximum differs from samples',
  );
  // Both record-depth producers tap a word to reveal its reading. The reader
  // lifecycle lives outside corridor.js, so an entry-point pin alone is stale.
  if (gate.name === 'record-depth' || gate.name === 'record-depth-webkit') {
    assert(
      row.currentContract?.declaredFileInputs?.some(
        (input) => input.path === 'prototypes/corridor/modules/capture.mjs',
      ),
      'missing reader lifecycle pin',
    );
  }
  // The legacy Vitest runs omitted both opt-in workloads. Their durations
  // cannot establish headroom for the full browser and year-history suite.
  if (gate.name === 'vitest') {
    for (const path of [
      'tools/shared-study-paired-host-controls.test.mjs',
      'tools/aged-grade.test.mjs',
    ]) {
      assert(
        row.currentContract?.declaredFileInputs?.some((input) => input.path === path),
        `missing Vitest workload pin for ${path}`,
      );
    }
  }
  // The original CI observations predate source pins and serve only as scheduling weights.
  if (!row.currentContract && !row.measurementStatus) {
    assert(
      row.samples.every(
        (s) =>
          !s.producer && (Number.isInteger(s.runId) || (s.source === 'local' && row.provenance)),
      ),
      'missing contract for pinned measurement',
    );
    return;
  }
  const contract = row.currentContract;
  assert(
    contract &&
      row.measurementStatus === 'measured' &&
      row.currentContractMeasured === true &&
      row.wrapperWallTimeMeasured === true,
    'missing canonical measurement',
  );
  assert.equal(contract.producer, gate.requiredPath, 'producer changed');
  assert.equal(
    new Set(row.samples.map((s) => s.runId)).size,
    row.samples.length,
    'duplicate sample',
  );
  assert.deepEqual(contract.command, [basename(gate.command), ...gate.args], 'command changed');
  assert.deepEqual(contract.environment, gate.env, 'environment changed');
  assert(
    contract.declaredFileInputs?.some(
      (f) => f.path === gate.requiredPath && f.sha256 === contract.producerSha256,
    ),
    'producer pin missing',
  );
  for (const input of contract.declaredFileInputs) {
    const path = resolve(root, input.path);
    assert(path.startsWith(root), 'input outside repository');
    assert.equal(digest(readFileSync(path)), input.sha256, `changed input ${input.path}`);
  }
  for (const sample of row.samples) requireCurrentSample(gate, contract, sample);
}

export function timingIssues(plan, timings) {
  const issues = [];
  const budgets = new Map(
    plan.shards.flatMap((s) => s.budget.gateTimeouts).map((g) => [g.name, g.timeoutMs]),
  );
  for (const gate of batteryGates('/unused', {})) {
    const rows = timings.gates.filter((row) => row.name === gate.name);
    try {
      assert(rows.length <= 1, 'duplicate timing row');
      assert(budgets.has(gate.name), 'missing timeout');
      requireTiming(gate, rows[0], budgets.get(gate.name));
    } catch (error) {
      issues.push(`${gate.name} — ${error.message.split('\n')[0]}`);
    }
  }
  return issues;
}

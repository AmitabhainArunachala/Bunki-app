// Run the same reviewed Node files, in order, with the battery's receipt and exit status.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  evidenceInvocation,
  gateEvidenceDeclaration,
  requireApprovedInvocation,
} from '../ci/gate-evidence.mjs';
import { supplementalGates } from '../ci/supplemental.mjs';

export function nodeContractInvocation(out) {
  const root = process.cwd();
  const gate = supplementalGates(out).find(({ name }) => name === 'ci-contracts');
  const declaration = gateEvidenceDeclaration(gate, root, out);
  assert.equal(declaration.kind, 'node-test');
  const invocation = evidenceInvocation(gate, declaration, root);
  requireApprovedInvocation(gate, declaration, invocation, root);
  return invocation;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { CORE_OUT, KAIRO_SITE_DIR, KAIRO_ARTIFACT_SHA256, KAIRO_VERIFIED_ARTIFACT_SHA256 } =
    process.env;
  assert(CORE_OUT && KAIRO_SITE_DIR, 'Node contracts require the built site and report directory');
  assert.match(KAIRO_ARTIFACT_SHA256, /^[a-f0-9]{64}$/u);
  assert.equal(KAIRO_ARTIFACT_SHA256, KAIRO_VERIFIED_ARTIFACT_SHA256);
  const { command, args, env } = nodeContractInvocation(CORE_OUT);
  console.log(`ci-contracts starts ${args.length - 4} files`);
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env, KAIRO_EVIDENCE_DIR: join(CORE_OUT, 'ci-contracts') },
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

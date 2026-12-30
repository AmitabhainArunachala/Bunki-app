// Discovery is a check on the explicit list. New files must be reviewed before CI runs them.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { gateEvidenceDeclaration, evidenceInvocation } from './gate-evidence.mjs';
import { supplementalGates } from './supplemental.mjs';

const root = 'scripts/ci/';
const testName = /\.(?:node|test)\.mjs$/u;
const inventory = readdirSync(root, { recursive: true })
  .filter((name) => testName.test(name))
  .map((name) => root + name.replaceAll('\\', '/'));
// Outside ci-contracts until these inputs are available. A reason never counts as a pass.
const separate = {
  'canonical-decks.test.mjs': 'Needs the verified four-file producer from BUNKI_CANONICAL_SOURCE.',
  'canonical-output-redaction.test.mjs':
    'Producer-output redaction first validates the external canonical source.',
  'canonical-parity-redaction.test.mjs':
    'Parity diagnostics first validate the external canonical source.',
  'kotoba-standalone.test.mjs':
    'Requires a separate offline Chromium run over four freshly exported pages.',
};
const deferred = Object.keys(separate).map((name) => root + name);
const gate = supplementalGates('out').find((entry) => entry.name === 'ci-contracts');
const declared = gate.args.filter((file) => file.startsWith(root));

function check(files, admitted) {
  assert.ok(admitted.length > 0, 'Empty CI test invocation');
  const classified = [...admitted, ...deferred];
  assert.equal(new Set(classified).size, classified.length, 'A CI test has two assignments');
  const missing = files.filter((f) => !classified.includes(f));
  assert.deepEqual(missing, [], 'No runner or named reason for ' + missing.join(', '));
  assert.deepEqual(classified.sort(), [...files].sort(), 'Retired or renamed CI test');
}

test('every CI test belongs to the real Node invocation or has an explicit reason', () => {
  check(inventory, declared);
  const evidence = gateEvidenceDeclaration(gate, process.cwd(), 'out');
  assert.equal(evidence.kind, 'node-test');
  const { command, args } = evidenceInvocation(gate, evidence, process.cwd());
  assert.equal(command, process.execPath);
  assert.deepEqual(args.slice(0, 4), [
    'scripts/ci/run-node-suite.mjs',
    '--out',
    evidence.path,
    '--',
  ]);
  const started = args.slice(4).filter((file) => file.startsWith(root));
  assert.deepEqual(started, declared);
  process.stdout.write(
    `ci-contracts starts ${started.length} of ${inventory.length} test files under ${root}\n`,
  );
  for (const [name, reason] of Object.entries(separate)) {
    assert.ok(reason.trim(), name);
    process.stdout.write(`${name} — ${reason}\n`);
  }
});

test('an empty invocation, a missing nested test, a duplicate and a stale entry turn the check red', () => {
  const roster = [root + 'example.node.mjs'];
  const files = [...roster, ...deferred];
  assert.throws(() => check([], []), /Empty CI test invocation/u);
  for (const suffix of ['node', 'test']) {
    const extra = root + 'nested/unassigned.' + suffix + '.mjs';
    assert.throws(() => check([...files, extra], roster), /No runner or named reason/u);
  }
  assert.throws(() => check(files, [...roster, roster[0]]), /two assignments/u);
  assert.throws(() => check(files, [...roster, root + 'gone.node.mjs']), /Retired or renamed/u);
});

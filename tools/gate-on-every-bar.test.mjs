import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

// The longest case of corridor-verifier-contracts.test.mjs, in a file of its own since 2027-01-01 so that the two can run
// side by side. The function is that file's own, word for word: the kanji checks read that file with a stand-in for the
// start of a script (scripts/prototype/kanji-checks/contracts.mjs), which a shared module would hide from them.
function requireContracts(file, cases, timeout = 90000) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], {
    cwd: root,
    encoding: 'utf8',
    timeout,
    maxBuffer: 4 * 1024 * 1024,
  });
  expect(result.error).toBeUndefined();
  expect(result.status, result.stdout + result.stderr).toBe(0);
  const counts = Object.fromEntries(
    [...result.stdout.matchAll(/^# (tests|pass|fail|cancelled|skipped|todo) (\d+)$/gm)].map(
      (row) => [row[1], Number(row[2])],
    ),
  );
  expect(counts).toEqual({ tests: cases, pass: cases, fail: 0, cancelled: 0, skipped: 0, todo: 0 });
}
test('gate on every bar contracts execute every case without skips', () => {
  requireContracts('prototypes/corridor/tools/gate-everywhere.test.mjs', 12, 420000);
}, 450000);

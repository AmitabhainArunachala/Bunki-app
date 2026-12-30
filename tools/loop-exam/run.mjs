import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const { testList } = JSON.parse(readFileSync(new URL('plan.json', import.meta.url)));
assert.deepEqual(testList, ['reviews.mjs', 'transfer.mjs']);
for (const name of testList) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(name, import.meta.url))], {
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = 1;
}

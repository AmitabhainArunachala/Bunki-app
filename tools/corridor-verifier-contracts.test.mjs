import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

// Execute the actual Node contract suites through npm test's existing browser-capable
// Vitest shard. TAP is the child test runner's explicit result protocol.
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
test('offline boot dependency contracts execute every case without skips', () => {
  requireContracts('prototypes/corridor/tools/offline-boot-closure.test.mjs', 8);
}, 120000);
test('source kanji transition contracts execute every case without skips', () => {
  requireContracts('prototypes/corridor/tools/source-kanji-baseline.test.mjs', 4);
}, 120000);
test('pending save held-request contract executes without skips', () => {
  // 189 to 223 s on GitHub's machines when it passes, and over 240 s on a slow one (2026-12-26): the limit only stops a hang
  requireContracts('prototypes/corridor/tools/pending-save-held-request.test.mjs', 1, 480000);
}, 510000);
test('gate on every bar contracts execute every case without skips', () => {
  requireContracts('prototypes/corridor/tools/gate-everywhere.test.mjs', 12, 420000);
}, 450000);
test('the voice says the true cause in the ruled words contracts execute every case without skips', () => {
  requireContracts('prototypes/corridor/tools/voice-lines-page.test.mjs', 3, 240000);
}, 270000);
// The kanji module's own scripts. Until 30 December 2026 no machine ran them. Each keeps every one of its cases; the
// limits only stop a hang (the longest, on the family screen, needs 45 s on four cores).
test.each([
  ['test-kanji-course.mjs', 33],
  ['test-kanji-structure.mjs', 14],
  ['test-kanji-structure-ui.mjs', 13],
  ['test-kanji-context.mjs', 12],
  ['test-kanji-rare-readings.mjs', 5],
  ['test-kanji-reference-facts.mjs', 6],
  ['kanji-context-host.test.mjs', 14],
  ['test-radical-visits.mjs', 5],
  ['test-shape-families.mjs', 11],
  ['test-shape-labels.mjs', 7],
  ['test-stroke-speed-control.mjs', 9],
  ['test-wall-locator.mjs', 6],
])(
  'the kanji contracts in %s execute every case without skips',
  (file, cases) => {
    requireContracts(`prototypes/corridor/tools/${file}`, cases, 240000);
  },
  270000,
);
// Two plain programs without cases of their own: each prints what it found and ends with an exit other than 0 on a fault.
test.each(['verify-skip-left-parts.mjs', 'test-kanji-trust.mjs'])(
  'the kanji program %s finds no fault',
  (file) => {
    const result = spawnSync(process.execPath, [`prototypes/corridor/tools/${file}`], {
      cwd: resolve(dirname(fileURLToPath(import.meta.url)), '..'),
      encoding: 'utf8',
      timeout: 240000,
      maxBuffer: 4 * 1024 * 1024,
    });
    expect(result.error).toBeUndefined();
    expect(result.status, result.stdout + result.stderr).toBe(0);
  },
  270000,
);

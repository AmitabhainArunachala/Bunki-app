import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { resolveCorridorSite } from '../scripts/resolve-corridor-site.mjs';

// The programs started here are no workers of Vitest. With the worker's number in hand each would leave its run folder
// behind (scripts/resolve-corridor-site.mjs), with a whole build in it when no site is named. Without the number a run on a
// developer's machine keeps the last three, as when the program is started by hand.
const env = { ...process.env, VITEST_WORKER_ID: undefined };

// Execute the actual Node contract suites through npm test's existing browser-capable
// Vitest shard. TAP is the child test runner's explicit result protocol.
function requireContracts(file, cases, timeout = 90000) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], {
    cwd: root,
    env,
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
  // These five, the hooks below and the marks of the shape finder failed when they were first run; what each failure was is
  // written in docs/KANJI_STUDY_SUBSYSTEM/year-end-build/judged-scripts.json.
  ['test-kanji-course-ui.mjs', 35],
  ['test-kanji-family.mjs', 8],
  ['test-kanji-family-navigation.mjs', 20],
  ['test-kanji-library-inventory.mjs', 9],
  ['test-kanji-next-reference-ui.mjs', 33],
])(
  'the kanji contracts in %s execute every case without skips',
  (file, cases) => {
    requireContracts(`prototypes/corridor/tools/${file}`, cases, 240000);
  },
  270000,
);
test('the kanji course hook contracts execute every case without skips', () => {
  requireContracts('tools/test-kanji-course-hooks.mjs', 12, 240000);
}, 270000);
// Plain programs without cases of their own: each prints what it found and ends with an exit other than 0 on a fault.
function requireProgram(file, args = []) {
  const result = spawnSync(process.execPath, [file, ...args], {
    cwd: resolve(dirname(fileURLToPath(import.meta.url)), '..'),
    env,
    encoding: 'utf8',
    timeout: 240000,
    maxBuffer: 4 * 1024 * 1024,
  });
  expect(result.error).toBeUndefined();
  expect(result.status, result.stdout + result.stderr).toBe(0);
}
test.each(['verify-skip-left-parts.mjs', 'test-kanji-trust.mjs', 'verify-skip-symbols.mjs'])(
  'the kanji program %s finds no fault',
  (file) => {
    requireProgram(`prototypes/corridor/tools/${file}`);
  },
  270000,
);
// The two programs that guard a learner's quests run on the built modules: those of the site under test, or, when no
// site is named, of one built here for them. Without modules they fail; they are never passed over. Both failed when they
// were first run; what each failure was is written in docs/KANJI_STUDY_SUBSYSTEM/year-end-build/judged-scripts.json.
const builtModules = () => join(process.env.KAIRO_SITE_DIR || resolveCorridorSite(), 'modules');
test.each(['verify-m4-quests.mjs', 'verify-m4-quest-adapter.mjs'])(
  'the quest program %s passes every case on the built modules',
  (file) => {
    requireProgram(`prototypes/corridor/tools/${file}`, [`--modules=${builtModules()}`]);
  },
  540000,
);

/* global Buffer, URL, process, setTimeout */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'vitest';
import { resolveCorridorEvidence } from '../scripts/resolve-corridor-site.mjs';
import { retainedReportContracts } from '../scripts/ci/vh-retained-report-contracts.mjs';
import { readAuthoredCorridor } from '../prototypes/corridor/tools/authored-corridor-source.mjs';
import {
  INVENTORY,
  WORD_CONTROLS,
  LEARNING_RECORD_CONTROLS,
  admitControl,
  applyControl,
  runControls,
  sha256,
  sideBySide,
  spawnBeside,
} from '../prototypes/corridor/tools/word-saved-answer-controls.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const HERE = new URL('../prototypes/corridor/tools/', import.meta.url);
const TEST_FILE = fileURLToPath(new URL('test-word-saved-answer.mjs', HERE));
const LEARNING_RECORD_FILE = fileURLToPath(new URL('verify-learning-record.mjs', HERE));

// The controls run 38 children. One after another they took 186 s on an M5, and on a hosted runner 368 s
// (next / core run 42767964278), then 586, 593 and 601 s (runs 42770473278, 42773527715 and
// 42776971188). The last of those crossed the 600 s this test had and failed a run in which every
// other test was green, so the budget went to 900 s. On 2026-12-21 a loaded test machine took 903 s with every other
// test about 1.5 times slower than usual. The work is unchanged; the budget is now 1,500 s.
// Since 2027-01-01 four of them run side by side: each writes into a folder of its own and reads nothing
// another one writes. The children, their own limits, their verdicts and this budget are as they were.
test('the actual saved-answer controls run and every declared child is killed', async () => {
  const authored = readAuthoredCorridor(
    fileURLToPath(new URL('../prototypes/corridor/', import.meta.url)),
  );
  assert(authored.files.some((file) => file.path.startsWith('modules/')));
  assert.equal(Object.keys(WORD_CONTROLS).length, 34);
  assert.equal(Object.keys(LEARNING_RECORD_CONTROLS).length, 2);
  for (const table of [WORD_CONTROLS, LEARNING_RECORD_CONTROLS])
    for (const name of Object.keys(table)) {
      const mutant = applyControl(authored.source, table, name);
      assert.notEqual(sha256(mutant), sha256(authored.source), name);
    }

  const owner = process.env.KAIRO_EVIDENCE_DIR;
  const evidence = mkdtempSync(join(resolveCorridorEvidence(), 'saved-answer-source'));
  try {
    const report = await runControls({
      root: ROOT,
      testFile: TEST_FILE,
      learningRecordFile: LEARNING_RECORD_FILE,
      evidence,
      atOnce: 4,
    });
    const wordNames = Object.keys(WORD_CONTROLS);
    const learningNames = Object.keys(LEARNING_RECORD_CONTROLS);
    const expectedChildren = [
      'tap-baseline',
      ...wordNames.map((name) => `tap-${name}`),
      'learning-baseline',
      ...learningNames.map((name) => `learning-${name}`),
    ];
    assert.deepEqual(report.inventory, INVENTORY);
    assert.equal(report.children.length, 38);
    assert.equal(report.verdicts.length, 36);
    assert.deepEqual(
      report.children.map((child) => child.child),
      expectedChildren,
    );
    assert.equal(report.children.filter((child) => child.role === 'baseline').length, 2);
    assert.equal(report.children.filter((child) => child.role === 'control').length, 36);
    assert(
      report.children.every((child) => child.complete),
      JSON.stringify(report.children.filter((child) => !child.complete)),
    );
    assert.deepEqual(
      report.verdicts.map((verdict) => verdict.control),
      [...wordNames, ...learningNames],
    );
    assert.deepEqual(
      report.verdicts.map((verdict) => verdict.suite),
      [
        ...wordNames.map(() => 'test-word-saved-answer'),
        ...learningNames.map(() => 'verify-learning-record'),
      ],
    );
    assert(
      report.verdicts.every((verdict) => verdict.verdict === 'killed'),
      JSON.stringify(report.verdicts.filter((verdict) => verdict.verdict !== 'killed')),
    );
    assert.deepEqual(report.pins.after, report.pins.before);
    // 20 since SAVE (2026-11-11): corridor.js reads modules/save-places.mjs, one more authored source in the closure;
    // 21 since the voice's one vocabulary (2026-11-13): corridor.js reads modules/voice-lines.mjs;
    // 22 since PR-5a (2026-12-08): corridor.js reads modules/srs-ui-copy.mjs (extracted UI copy helper);
    // 25 since PR-6.5 (2026-12-09): corridor.js reads zero-import leaves modules/{host,kanji-parts,lexical-relations}.mjs;
    // 28 since PR-7 (2026-12-09): corridor.js reads canonical modules/{kanji-sheet,word-sheet,stroke-player}.mjs
    // Dictionary now imports the generated sense offsets. Retain each prior path, not only the count.
    // 30 since 2026-12-17: corridor.js reads modules/pinned-word-study.mjs (a pinned word's Study action)
    // 31 since 2026-12-17: corridor.js reads modules/cloze-annotation-guard.mjs (Q10 cloze annotation guard)
    // 34 since 2026-12-17: corridor.js reads modules/{kanji-example-words,kanji-in-word,word-guide}.mjs
    // 52 since the join with the second encounter (2026-12-19): corridor.js reads its reading modules
    // (a4b8e64b6 article-source, further-english; fdbd6a050, 1ffe42374 article-vocabulary*; 8dfa1940b, a77870038
    // calendar-*; 596c3c918 kanji-context; 0f4b95491 lookup-rows; c0fedb83c public-examples; c52b04dc8 word-examples;
    // af97ce8ea reader-english; 656ac7520 radical-room with radical-index; 70fec0c3a, fe02a2f9d shape-labels,
    // shape-families and the generated data/share_alike/shape-tails.mjs)
    // 53 since the study day (2026-12-23): corridor.js reads modules/study-day.mjs (Anki's 04:00 to 04:00)
    // 54 since the change to a new version (2026-12-25): corridor.js reads modules/app-update.mjs
    // 55 since word art (2026-12-26): corridor.js reads modules/word-art.mjs
    // 56 since the short entries (2026-12-26): corridor.js reads modules/article-words.mjs
    // 57 since the row of rooms became a module (2026-12-26): corridor.js reads modules/study-doors.mjs
    // 58 since a day's articles (2026-12-26): corridor.js reads modules/day-articles.mjs
    // 59 since the words of an entry's sentences (2026-12-27): corridor.js reads modules/entry-words.mjs
    // 62 since the learning loop (2026-12-29): modules/study-host.mjs reads modules/learning-{loop,map,room}.mjs
    // 63 since the kanji labels of the lessons (2026-12-30): modules/study-host.mjs reads data/share_alike/kanji-labels.mjs
    // 64 since a backup holds what stands beside the record (2026-12-30): corridor.js reads modules/device-copy.mjs
    // 65 since the words for the harvested grammar points (2027-01-01): modules/learner.mjs reads modules/grammar-notes.mjs
    // 66 since a saved sentence is found by its checksum (2027-01-01): corridor.js reads the voice's event.mjs
    assert.equal(Object.keys(report.pins.before).length, 66);
    assert.deepEqual(Object.keys(report.pins.before).sort(), [
      'authored-corridor-source.mjs',
      'corridor.js',
      'data/share_alike/kanji-labels.mjs',
      'data/share_alike/shape-tails.mjs',
      'dict-v2/index.json',
      'dict.json',
      'modules/app-update.mjs',
      'modules/article-source.mjs',
      'modules/article-vocabulary-host.mjs',
      'modules/article-vocabulary-index.mjs',
      'modules/article-vocabulary.mjs',
      'modules/article-words.mjs',
      'modules/calendar-context.mjs',
      'modules/calendar-display.mjs',
      'modules/calendar-readings.mjs',
      'modules/capture.mjs',
      'modules/cloze-annotation-guard.mjs',
      'modules/day-articles.mjs',
      'modules/device-copy.mjs',
      'modules/dictionary.mjs',
      'modules/drift.mjs',
      'modules/entry-words.mjs',
      'modules/further-english.mjs',
      'modules/grammar-notes.mjs',
      'modules/host.mjs',
      'modules/kanji-context.mjs',
      'modules/kanji-example-words.mjs',
      'modules/kanji-in-word.mjs',
      'modules/kanji-parts.mjs',
      'modules/kanji-sheet.mjs',
      'modules/learner.mjs',
      'modules/learning-loop.mjs',
      'modules/learning-map.mjs',
      'modules/learning-room.mjs',
      'modules/lexical-relations.mjs',
      'modules/library.mjs',
      'modules/lookup-rows.mjs',
      'modules/nihongo-speech/schema/event.mjs',
      'modules/pinned-word-study.mjs',
      'modules/public-examples.mjs',
      'modules/radical-index.mjs',
      'modules/radical-room.mjs',
      'modules/reader-english.mjs',
      'modules/reader-sense-boundaries.mjs',
      'modules/return.mjs',
      'modules/save-places.mjs',
      'modules/shape-families.mjs',
      'modules/shape-labels.mjs',
      'modules/srs-ui-copy.mjs',
      'modules/stroke-player.mjs',
      'modules/study-day.mjs',
      'modules/study-doors.mjs',
      'modules/study-host.mjs',
      'modules/teacher.mjs',
      'modules/voice-lines.mjs',
      'modules/voice.mjs',
      'modules/word-art.mjs',
      'modules/word-entry.mjs',
      'modules/word-examples.mjs',
      'modules/word-guide.mjs',
      'modules/word-sheet.mjs',
      'modules/worlds.mjs',
      'test-word-saved-answer.mjs',
      'verify-learning-record.mjs',
      'word-saved-answer-controls.mjs',
      'words.json',
    ]);
    assert.equal(report.pins.stable, true);
    assert.equal(report.pass, true);
    const admission = retainedReportContracts['word-saved-answer-mutation-controls'].validate(
      report,
      {
        root: ROOT,
        out: dirname(evidence),
        gateId: basename(evidence),
        startedAt: report.phase.startedAt,
        args: ['prototypes/corridor/tools/test-word-saved-answer.mjs', '--controls'],
        verifierSha256: sha256(readFileSync(TEST_FILE)),
        sourceVerifiedBeforeAndAfter: report.pins.stable,
        readReport: (path) => JSON.parse(readFileSync(join(evidence, path), 'utf8')),
      },
    );
    assert.deepEqual(admission.errors, []);
    assert.equal(admission.passed, true);
    assert.deepEqual(admission.observedCases, expectedChildren);

    const baseline = {
      complete: true,
      problems: [],
      results: new Map(INVENTORY.map((id) => [id, true])),
    };
    const control = WORD_CONTROLS.C10;
    const run = (failed = [], overrides = {}) => ({
      complete: true,
      problems: [],
      results: new Map(INVENTORY.map((id) => [id, !failed.includes(id)])),
      ...overrides,
    });
    const verdict = (candidate) =>
      admitControl({ baseline, run: candidate, control, inventory: INVENTORY }).verdict;
    assert.equal(verdict(run(['T8'])), 'killed');
    assert.equal(
      verdict(run(['T8'], { complete: false, problems: ['spawn-error:timeout:ETIMEDOUT'] })),
      'incomplete',
    );
    assert.equal(
      verdict(run(['T8'], { complete: false, problems: ['exit-1-without-failures'] })),
      'incomplete',
    );
    assert.equal(
      verdict(run(['T8'], { complete: false, problems: ['exit-0-with-failures'] })),
      'incomplete',
    );
    assert.equal(verdict(run()), 'survived');
  } finally {
    // the whole run folder resolveCorridorEvidence() made for this process goes, not only this test's subfolder (it
    // was left behind empty, one per run); KAIRO_KEEP_TEST_EVIDENCE=1 keeps it, a supplied KAIRO_EVIDENCE_DIR is never removed
    if (!owner && process.env.KAIRO_KEEP_TEST_EVIDENCE !== '1')
      rmSync(resolveCorridorEvidence(), { recursive: true, force: true });
  }
}, 1_500_000);

test.each([
  ['a good end', process.execPath, 'process.stdout.write("日本"); process.stderr.write("e")'],
  ['a bad end', process.execPath, 'process.exitCode = 1'],
  ['a child that hangs', process.execPath, 'setTimeout(() => {}, 60000)'],
  ['a child that says too much', process.execPath, 'process.stdout.write("x".repeat(5000))'],
  ['a program that is not there', '/no/such/program', ''],
])(
  'a child beside others answers as spawnSync does: %s',
  async (_, program, code) => {
    const call = [program, ['-e', code], { timeout: 3000, killSignal: 'SIGKILL', maxBuffer: 1000 }];
    const said = ({ status, signal, error, stdout, stderr }) => ({
      status,
      signal,
      error: error && [error.code, error.message],
      stdout: stdout && [Buffer.isBuffer(stdout), stdout.toString('hex')],
      stderr: stderr && [Buffer.isBuffer(stderr), stderr.toString('hex')],
    });
    assert.deepEqual(said(await spawnBeside(...call)), said(spawnSync(...call)));
  },
  30_000,
);

test('children side by side: never more than asked for, and their answers in order', async () => {
  let now = 0;
  let most = 0;
  const jobs = Array.from({ length: 9 }, (_, place) => async () => {
    most = Math.max(most, (now += 1));
    await new Promise((done) => setTimeout(done, 5 * (9 - place)));
    now -= 1;
    return place;
  });
  assert.deepEqual(await sideBySide(jobs, 4), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(most, 4);
  await assert.rejects(sideBySide([async () => assert.fail('broken')], 4), /broken/u);
});

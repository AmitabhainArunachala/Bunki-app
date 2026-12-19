/**
 * Part A, second reader: behaviours the builder's own probe held but no committed
 * test pins, plus the lead's ruling on the title. Three exports, pure and
 * synchronous; this file changes no product code.
 *
 * M1 title          olderSetPracticeForm(set).title === set.title.en, for all 25 sets (lead
 *                   decision 1; expected RED today — the adapter's "… short practice ·
 *                   unreviewed" still flows through).
 * M2 start          mode/editorialAtStart refused 'invalid-options'; priorExposure reaches the
 *                   attempt.
 * M3 codes          invalid-link / link-mismatch / link-target-missing / unsupported-source-fact;
 *                   a scope-differing link is the engine's 'scope-mismatch'. Nothing returned, the
 *                   v2 library passed in is unchanged.
 * M4 link path      a valid link returns the same library and link even after the set changes;
 *                   without the link the changed set is 'form-mismatch'; the target is returned
 *                   in progress and ended.
 * M5 source named   exactly one interruption, detail `carried-from-v1:<v1 attempt sha256>`; the
 *                   version-2 parser accepts the library.
 * M6 first question a v1 attempt that moved to question 4 without answering question 1 carries
 *                   questions 1 and 4 shown, no answer on either, cursor on question 4.
 * M7 purity         inputs are not changed by any export; the same inputs give byte-identical
 *                   library JSON.
 */
import assert from 'node:assert/strict';
import process from 'node:process';
import {
  command,
  empty,
  legacyCommand,
  older,
  options,
  scope,
  sets,
  sourceFor,
  v1,
  v2,
} from './pr9-older-sets-fixtures.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const clone = (value) => JSON.parse(JSON.stringify(value));
const editorialAtStart = { status: 'unreviewed', policyVersion: null, decisionRevisionIds: [] };

// Share the expensive per-set form build across the cases that need it.
const n5 = sets[0];
const sharedOptions = options('shared');

// A carry replays every v1 command through the v2 engine, which re-hashes the form each time
// (about 1 s of CPU per carry here). M3 also builds the shared v1 source; M7 carries twice.
// Allow 8x slower CI, as pr9-older-sets.test.mjs does.
const carries = { timeout: 30_000 };

let reference;
function referenceCarry() {
  return (reference ??= older.carryOlderSetPractice(empty(), n5, sourceFor(n5), sharedOptions));
}

test('M1 every practice form is titled by the set, accepted, with a distinct revision', () => {
  const revisions = new Set();
  for (const set of sets) {
    const practice = older.olderSetPracticeForm(set);
    assert.equal(practice.title, set.title.en, `title of ${set.setId}`);
    assert.ok(!practice.title.includes('unreviewed'), `${set.setId} still says "unreviewed"`);
    assert.ok(
      !practice.title.includes('short practice'),
      `${set.setId} still says "short practice"`,
    );
    assert.deepEqual(v2.parseFormVersion(clone(practice)), practice, `${set.setId} parser refuses`);
    revisions.add(practice.revisionId);
  }
  assert.equal(revisions.size, 25, 'two sets share a form revision');
});

test('M2 start: mode and editorialAtStart are refused; priorExposure reaches the attempt', () => {
  const start = options('m2');
  assert.throws(() => older.startOlderSetPractice(empty(), n5, { ...start, mode: 'timed' }), {
    code: 'invalid-options',
  });
  assert.throws(() => older.startOlderSetPractice(empty(), n5, { ...start, editorialAtStart }), {
    code: 'invalid-options',
  });
  const library = older.startOlderSetPractice(empty(), n5, { ...start, priorExposure: 'reported' });
  const { attempt } = v2.selectAssessmentV2(library);
  assert.equal(attempt.mode, 'practice');
  assert.equal(attempt.priorExposure, 'reported');
  assert.deepEqual(attempt.editorialAtStart, editorialAtStart);
});

test('M3 the codes: nothing returned, the library passed in is unchanged', carries, () => {
  const { library, link } = referenceCarry();
  const source = sourceFor(n5);
  const m3 = options('m3');
  // A library that already holds a different attempt, so "unchanged" carries meaning.
  const held = older.startOlderSetPractice(empty(), n5, options('m3-held'));

  const refuse = (name, code, lib, call) => {
    const before = JSON.stringify(lib);
    assert.throws(call, (error) => {
      assert.equal(error.code, code, `${name} raised ${error.code}, not ${code}`);
      assert.equal(JSON.stringify(lib), before, `${name} changed the library`);
      return true;
    });
  };

  const emptyLib = empty();
  refuse('invalid-link', 'invalid-link', emptyLib, () =>
    older.carryOlderSetPractice(emptyLib, n5, source, m3, { scope }),
  );
  for (const [key, value] of [
    ['sourceAttemptId', 'v1:other'],
    ['sourceRevisionId', 'rev:other'],
    ['sourceSha256', '0'.repeat(64)],
  ]) {
    const lib = key === 'sourceAttemptId' ? held : empty();
    refuse(`link-mismatch:${key}`, 'link-mismatch', lib, () =>
      older.carryOlderSetPractice(lib, n5, source, m3, { ...link, [key]: value }),
    );
  }
  const scopeLib = empty();
  refuse('scope-mismatch', 'scope-mismatch', scopeLib, () =>
    older.carryOlderSetPractice(scopeLib, n5, source, m3, {
      ...link,
      scope: { ...link.scope, learnerId: 'learner:other' },
    }),
  );
  refuse('link-target-missing', 'link-target-missing', held, () =>
    older.carryOlderSetPractice(held, n5, source, m3, link),
  );

  const hinted = legacyCommand(source, v1.recordPracticeAssistance, { assistance: 'hint' });
  const unsupportedLib = empty();
  const unsupportedBefore = JSON.stringify(unsupportedLib);
  assert.throws(
    () => older.carryOlderSetPractice(unsupportedLib, n5, hinted, m3),
    (error) => {
      assert.equal(error.code, 'unsupported-source-fact');
      assert.equal(
        JSON.stringify(unsupportedLib),
        unsupportedBefore,
        'unsupported-source-fact changed the library',
      );
      return true;
    },
  );
  // The original source and the reference library were not touched either.
  assert.equal(JSON.stringify(referenceCarry().library), JSON.stringify(library));
});

test('M4 the link path ignores the set and returns the target in progress and ended', () => {
  const source = sourceFor(n5);
  const { library, link } = referenceCarry();
  const changed = clone(n5);
  changed.sections[0].items[0].q += '？';

  const libraryBefore = JSON.stringify(library);
  const reuse = older.carryOlderSetPractice(library, changed, source, sharedOptions, link);
  assert.deepEqual(reuse.library, library);
  assert.deepEqual(reuse.link, link);
  assert.equal(JSON.stringify(library), libraryBefore, 'link path changed the library');
  assert.throws(() => older.carryOlderSetPractice(empty(), changed, source, sharedOptions), {
    code: 'form-mismatch',
  });

  const terminal = command(library, { kind: 'submit' });
  const retry = older.carryOlderSetPractice(terminal, n5, source, options('m4'), link);
  assert.deepEqual(retry.library, terminal);
  assert.deepEqual(retry.link, link);
});

test('M5 the carried attempt names its source and still parses', () => {
  const [from] = sourceFor(n5).attempts;
  const { library } = referenceCarry();
  const { attempt } = v2.selectAssessmentV2(library);
  const interruptions = attempt.events.filter((event) => event.kind === 'interruption');
  assert.equal(interruptions.length, 1);
  assert.equal(interruptions[0].detail, `carried-from-v1:${from.sha256}`);
  assert.deepEqual(v2.parseAssessmentLibraryV2(clone(library), { scope }), library);
});

let movedSource;
function fourthQuestionSource() {
  if (!movedSource) {
    let library = v1.startLegacyPractice(v1.createLibrary({ scope }), n5, {
      scope,
      attemptId: 'v1:m6',
      now: sharedOptions.now,
    });
    movedSource = legacyCommand(library, v1.movePractice, { index: 3 });
  }
  return movedSource;
}

test('M6 the first question counts as shown where v1 recorded no visit', () => {
  const source = fourthQuestionSource();
  const [from] = source.attempts;
  assert.ok(from.answers.every((row) => row.response.kind === 'unanswered'));
  assert.equal(from.facts.length, 1);
  assert.equal(from.facts[0].kind, 'exposure');

  const { library } = older.carryOlderSetPractice(empty(), n5, source, options('m6'));
  const selected = v2.selectAssessmentV2(library);
  const itemIds = selected.form.sections.flatMap((section) => section.itemIds);
  assert.equal(from.cursor.itemId, itemIds[3]);
  const answer = (id) => selected.attempt.answers.find((row) => row.item.id === id);
  assert.equal(answer(itemIds[0]).reached, true, 'question 1 not shown');
  assert.equal(answer(itemIds[3]).reached, true, 'question 4 not shown');
  assert.equal(answer(itemIds[1]).reached, false);
  assert.equal(answer(itemIds[2]).reached, false);
  for (const id of [itemIds[0], itemIds[3]]) {
    assert.equal(answer(id).response.kind, 'unanswered', `${id} has an answer`);
  }
  assert.equal(selected.question.id, itemIds[3]);
});

test('M7 inputs are never changed and the same inputs give identical library JSON', carries, () => {
  const source = sourceFor(n5);
  const setText = JSON.stringify(n5);
  const sourceText = JSON.stringify(source);
  const opts = options('m7');
  const optsText = JSON.stringify(opts);
  const lib = empty();
  const libText = JSON.stringify(lib);

  const { library: a, link } = older.carryOlderSetPractice(lib, n5, source, opts);
  assert.equal(JSON.stringify(n5), setText, 'set changed');
  assert.equal(JSON.stringify(source), sourceText, 'v1 library changed');
  assert.equal(JSON.stringify(opts), optsText, 'options changed');
  assert.equal(JSON.stringify(lib), libText, 'v2 library changed');

  const { library: b } = older.carryOlderSetPractice(
    empty(),
    JSON.parse(setText),
    JSON.parse(sourceText),
    options('m7'),
  );
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'same inputs, different library');

  const linkText = JSON.stringify(link);
  older.carryOlderSetPractice(a, n5, source, options('m7-reuse'), link);
  assert.equal(JSON.stringify(link), linkText, 'link changed by reuse');

  const s1 = older.startOlderSetPractice(empty(), n5, opts);
  const s2 = older.startOlderSetPractice(empty(), JSON.parse(setText), options('m7'));
  assert.equal(JSON.stringify(s1), JSON.stringify(s2));
  assert.equal(JSON.stringify(opts), optsText);
});

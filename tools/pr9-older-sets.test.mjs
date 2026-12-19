/**
 * Part A contract for prototypes/corridor/assessment-older-sets.mjs.
 * Three synchronous, pure exports. The caller supplies all identities and times.
 *
 * olderSetPracticeForm(set) -> FormVersion
 *   Both id and authoring.policyVersion name set.setId. The engine assigns the
 *   new content revision. provenance.processRef is the adapter form's
 *   `<revisionId>@<sha256>`, retained even after a library round trip.
 *
 * startOlderSetPractice(library, set, options) -> v2 library
 *   options = { scope, attemptId, now, clockSessionId, monotonicMs } as in
 *   startAssessmentV2. This entry always starts unreviewed, untimed practice.
 *
 * carryOlderSetPractice(library, set, v1Library, options, link = null)
 *   -> { library, link }. Resume the active unfinished v1 attempt as interrupted
 *   practice. Preserve the latest answers, visits and dictionary help. Return
 *   link = { scope, sourceAttemptId, sourceRevisionId, sourceSha256, targetAttemptId }
 *   separately for the caller to save atomically with the returned v2 library.
 *   Passing that link again reuses its target, even after it has finished.
 *   Refuse with error.code 'missing-cursor' if there is no exact item to resume,
 *   'no-unfinished-attempt' for mockRun alone or an ended attempt, and
 *   'form-mismatch' for a different revision of the set. Propagate scope,
 *   capacity and active-attempt refusals.
 */
import assert from 'node:assert/strict';
import process from 'node:process';
import { sha256 } from './pr9-legacy-fixtures.mjs';
import {
  adaptLegacySet,
  artifactReference,
  badPin,
  command,
  currentPins,
  empty,
  encodeLocalJson,
  form,
  item,
  legacyCommand,
  older,
  olderPath,
  options,
  originalPins,
  parseAnySyncOperation,
  parseAssessmentOperationV2,
  putRecord,
  readLocalJson,
  receiveAtRelease,
  recordOf,
  scope,
  sets,
  sourceFor,
  sparseSource,
  submission,
  submit,
  v1,
  v2,
  withoutCursor,
} from './pr9-older-sets-fixtures.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
// Allow 8x slower CI, including cold v1 fixture creation when run in isolation.
const allSets = { timeout: 480_000 };
function partA(name, limit, check) {
  test(`PR-9 ${name}`, limit, () => {
    if (!older) {
      // Only this shared prerequisite has no useful stack. Leave all build
      // failures and assertion diagnostics intact once the module exists.
      const error = new Error(`Missing Part A module: ${olderPath}`);
      delete error.stack;
      throw error;
    }
    return check();
  });
}

const clone = (value) => JSON.parse(JSON.stringify(value));
const decode = ({ text, sha256 }) =>
  v2.parseAssessmentLibraryV2(readLocalJson(text, sha256), { scope });
const editorialAtStart = { status: 'unreviewed', policyVersion: null, decisionRevisionIds: [] };
const responseRows = (rows) => rows.map(({ item, response }) => ({ item, response }));
const practiceOptions = (set) => ({ ...options(set.setId), mode: 'practice', editorialAtStart });

test(
  'PR-9 control: all 25 adapter pins and 423 items match the frozen v1 writer',
  { timeout: 180_000 },
  () => {
    assert.equal(sets.length, 25);
    assert.equal(new Set(sets.map((set) => set.setId)).size, 25);
    assert.deepEqual(currentPins, originalPins);
    let count = 0;
    const hashes = sets.map((set) => {
      const adapted = adaptLegacySet(set);
      const source = sourceFor(set);
      assert.deepEqual(source.forms[0].form, adapted.form, set.setId);
      assert.equal(source.attempts[0].status, 'in-progress');
      assert.equal(source.attempts[0].cursor.itemId, adapted.form.sections[0].itemIds.at(-1));
      count += adapted.form.items.length;
      return {
        name: `legacy-${set.setId}.json`,
        serializedSha256: sha256(JSON.stringify(adapted)),
      };
    });
    assert.equal(count, 423);
    assert.deepEqual(
      hashes.sort((a, b) => a.name.localeCompare(b.name)),
      originalPins,
    );
  },
);

// Exercise the existing engine on both the multi-block control and the new
// single-block form. Feed it the exact selected option IDs saved by v1.
async function sittings(start) {
  const results = [];
  for (const set of sets) {
    const source = sourceFor(set);
    const [attempt] = source.attempts;
    let library = start(set);
    const { form } = v2.selectAssessmentV2(library);
    for (const [index, block] of form.timingBlocks.entries()) {
      if (index) library = command(library, { kind: 'start-next-block' });
      for (const sectionId of block.sectionIds) {
        const section = form.sections.find((row) => row.id === sectionId);
        for (const itemId of section.itemIds) {
          const { response } = attempt.answers.find((row) => row.item.id === itemId);
          library = command(library, { kind: 'visit', itemId });
          library = command(library, { kind: 'answer', itemId, response });
        }
      }
      if (index < form.timingBlocks.length - 1)
        library = command(library, { kind: 'close-block', blockId: block.id });
    }
    results.push({ set, source, snapshot: await submit(library, source) });
  }
  return results;
}

function checkResults(results) {
  let total = 0;
  for (const { set, source, snapshot } of results) {
    const before = v1.selectPractice(legacyCommand(source, v1.submitPractice));
    const record = recordOf(snapshot);
    const { score, attempt } = v2.selectAssessmentV2(record.assessmentLibraryV2);
    assert.equal(attempt.status, 'submitted', set.setId);
    const answers = responseRows(before.attempt.answers);
    assert.deepEqual(responseRows(attempt.answers), answers, set.setId);
    assert.deepEqual(
      score.items.map(({ itemId, result }) => ({ itemId, result })),
      before.score.items,
      set.setId,
    );
    assert.equal(score.correct, before.score.correct, set.setId);
    assert.equal(score.incorrect, before.score.scorableItems - before.score.correct, set.setId);
    assert.equal(score.totalItems, before.score.totalItems, set.setId);
    assert.ok(score.correct > 0 && score.incorrect > 0, set.setId);
    total += score.items.length;

    assert.equal(encodeLocalJson(record.assessmentLibrary).sha256, encodeLocalJson(source).sha256);
    assert.equal(record.assessmentLearning.followups.length, 1);
    const [followup] = record.assessmentLearning.followups;
    assert.equal(followup.attemptRevisionId, attempt.revisionId);
    assert.equal(followup.status, 'pending-review');
    assert.deepEqual(followup.actions, []);
    assert.deepEqual(record.taken, []);
    assert.deepEqual(Object.keys(record.srs), []);
    assert.deepEqual(record.revlog, []);
    const { operations } = snapshot.replica;
    assert.deepEqual(
      operations.map((op) => op.payload.kind),
      ['assessment.result/2', 'learning.followup/2'],
    );
    for (const operation of operations) {
      const parsed = parseAnySyncOperation(clone(operation));
      const payload = parseAssessmentOperationV2(parsed.payload);
      assert.equal(payload.attemptId, attempt.attemptId);
      assert.equal(payload.attemptRevisionId, attempt.revisionId);
      assert.deepEqual(payload.form, attempt.form);
    }
    const [result, learning] = operations.map((op) => op.payload);
    assert.deepEqual(responseRows(result.items), answers, set.setId);
    assert.deepEqual(
      result.items.map(({ item, result }) => ({ itemId: item.id, result })),
      before.score.items,
      set.setId,
    );
    assert.equal(learning.followupId, followup.id);
    assert.equal(learning.status, 'pending-review');
    assert.deepEqual(learning.actions, []);
    assert.deepEqual(
      learning.evidence.map((row) => row.item),
      answers.map((row) => row.item),
    );
  }
  assert.equal(total, 423);
}

function checkRelease(results, label) {
  const observations = new Map();
  for (const { set, snapshot } of results) {
    const operations = snapshot.replica.operations;
    const pair = receiveAtRelease(operations);
    const alone = receiveAtRelease(operations.slice(0, 1));
    const key = JSON.stringify({ pair, alone });
    if (!observations.has(key)) observations.set(key, []);
    observations.get(key).push(set.setId);
  }
  for (const [json, ids] of observations) {
    process.stdout.write(`T21 ${label} -> v1.2.3 (${ids.length} sets) ${json}\n`);
    const { pair, alone } = JSON.parse(json);
    assert.equal(pair.accepted, 2, ids.join(', '));
    assert.equal(pair.followup, 'ineligible', ids.join(', '));
    assert.notEqual(pair.state, 'pending', ids.join(', '));
    assert.equal(alone.state, 'pending', ids.join(', '));
  }
}

// Keep a runnable measurement on this commit. The distinct T15 and T21 cases
// below always require Part A and never substitute the adapter for its form.
test(
  'PR-9 control: unmodified adapter sittings, scores and v1.2.3 delivery (ci-substitute)',
  allSets,
  async () => {
    const results = await sittings((set) =>
      v2.startAssessmentV2(empty(), adaptLegacySet(set).form, practiceOptions(set)),
    );
    checkResults(results);
    checkRelease(results, 'unchanged adapter');
  },
);

// Either test can run first or alone. T21 receives the actual T15 journal.
let finished;
function olderSittings() {
  return (finished ??= sittings((set) =>
    older.startOlderSetPractice(empty(), set, options(set.setId)),
  ));
}

partA(
  'T15 single-block practice, 423 verdicts, totals and both operations (ci-substitute)',
  allSets,
  async () => {
    for (const set of sets) {
      const adapter = adaptLegacySet(set).form;
      const original = JSON.stringify(set);
      const practice = older.olderSetPracticeForm(set);
      assert.deepEqual(older.olderSetPracticeForm(JSON.parse(original)), practice, set.setId);
      assert.deepEqual(v2.parseFormVersion(clone(practice)), practice);
      assert.notEqual(practice.id, adapter.id);
      assert.notEqual(practice.revisionId, adapter.revisionId);
      assert.notEqual(practice.sha256, adapter.sha256);
      assert.notEqual(practice.authoring.policyVersion, adapter.authoring.policyVersion);
      assert.ok(practice.id.includes(set.setId));
      assert.ok(practice.authoring.policyVersion.includes(set.setId));
      assert.equal(practice.provenance.processRef, `${adapter.revisionId}@${adapter.sha256}`);
      assert.equal(practice.provenance.kind, 'legacy-unverified');
      assert.deepEqual(practice.rights, adapter.rights);
      assert.deepEqual(practice.exam, adapter.exam);
      assert.equal(practice.scope, adapter.scope);
      assert.deepEqual(practice.items, adapter.items);
      assert.deepEqual(practice.sections, adapter.sections);
      assert.deepEqual(practice.passages, adapter.passages);
      assert.deepEqual(practice.media, adapter.media);
      assert.equal(practice.timingBlocks.length, 1);
      assert.deepEqual(
        practice.timingBlocks[0].sectionIds,
        adapter.sections.map((row) => row.id),
      );

      const library = older.startOlderSetPractice(empty(), set, options(set.setId));
      assert.equal(JSON.stringify(set), original);
      assert.deepEqual(library, v2.startAssessmentV2(empty(), practice, practiceOptions(set)));
      const selected = v2.selectAssessmentV2(decode(encodeLocalJson(library)));
      assert.equal(selected.attempt.mode, 'practice');
      assert.deepEqual(selected.attempt.editorialAtStart, editorialAtStart);
      assert.equal(selected.remainingMs, null);
      assert.equal(selected.block.deadlineAt, null);
      assert.deepEqual(selected.attempt.form, artifactReference(practice));
    }
    checkResults(await olderSittings());
  },
);

partA(
  'T21 v1.2.3 receives the complete pair and the result alone (ci-substitute)',
  allSets,
  async () => {
    checkRelease(await olderSittings(), 'Part A');
  },
);

function checkCarry(set, source) {
  const [from] = source.attempts;
  const before = encodeLocalJson(source).sha256;
  const start = options(`carry:${set.setId}`);
  const { library, link } = older.carryOlderSetPractice(empty(), set, source, start);
  assert.deepEqual(link, {
    scope,
    sourceAttemptId: from.attemptId,
    sourceRevisionId: from.revisionId,
    sourceSha256: from.sha256,
    targetAttemptId: start.attemptId,
  });
  const visited = new Set(
    from.facts
      .filter((fact) => fact.kind === 'exposure' && fact.content === 'prompt')
      .map((fact) => fact.item.id),
  );
  const reloaded = decode(encodeLocalJson(library));
  for (const saved of [library, reloaded]) {
    assert.equal(saved.attempts.length, 1);
    assert.equal(saved.activeAttemptId, link.targetAttemptId);
    const { attempt, question, form } = v2.selectAssessmentV2(saved);
    assert.deepEqual(form, older.olderSetPracticeForm(set));
    assert.equal(attempt.status, 'in-progress');
    assert.equal(attempt.mode, 'practice');
    assert.deepEqual(attempt.editorialAtStart, editorialAtStart);
    assert.ok(attempt.conditions.includes('interrupted'));
    assert.deepEqual(responseRows(attempt.answers), responseRows(from.answers), set.setId);
    assert.deepEqual(
      attempt.answers.map((row) => row.reached),
      from.answers.map((row) => visited.has(row.item.id)),
    );
    assert.equal(question.id, from.cursor.itemId);
    assert.deepEqual(attempt.cursor, {
      blockId: form.timingBlocks[0].id,
      itemId: from.cursor.itemId,
    });
  }

  // Simulate a lost acknowledgement. Both inputs have crossed a JSON boundary
  // and the proposed new identity and time differ from the successful call.
  const retry = older.carryOlderSetPractice(
    reloaded,
    clone(set),
    clone(source),
    { ...options('retry'), now: start.now + 500 },
    clone(link),
  );
  assert.deepEqual(retry.link, link);
  assert.deepEqual(retry.library, reloaded);
  assert.equal(encodeLocalJson(source).sha256, before);
  return { library: reloaded, link };
}

partA('T18 exact backtracked carry, reload, retry and refusals across 25 sets', allSets, () => {
  let count = 0;
  for (const set of sets) {
    const source = sourceFor(set);
    const [attempt] = source.attempts;
    assert.equal(attempt.cursor.itemId, source.forms[0].form.sections[0].itemIds.at(-1));
    assert.ok(attempt.answers.every((row) => row.response.kind === 'selected'));
    count += attempt.answers.length;
    checkCarry(set, source);
  }
  assert.equal(count, 423);

  const set = sets.find((row) => row.setId === 'n5-01');
  const { source, evidence } = sparseSource(set);
  const { library, link } = checkCarry(set, source);
  const [carried] = library.attempts;
  assert.equal(
    v2.assessmentItemAssistanceV2(carried, carried.answers[0].item.id)?.kind,
    'dictionary',
  );
  assert.deepEqual(
    older.carryOlderSetPractice(empty(), clone(set), clone(source), options(`carry:${set.setId}`)),
    { library, link },
  );
  const terminal = command(library, { kind: 'submit' });
  const proposed = options('second');
  const retry = older.carryOlderSetPractice(terminal, set, source, proposed, link);
  assert.deepEqual(retry.library, terminal);
  assert.deepEqual(retry.link, link);

  const carry = (from, rawSet = set, target = empty()) =>
    older.carryOlderSetPractice(target, rawSet, from, proposed);
  const noCursor = withoutCursor(source);
  assert.throws(() => carry(noCursor), { code: 'missing-cursor' });
  assert.throws(() => carry(evidence), { code: 'no-unfinished-attempt' });
  const stopped = legacyCommand(source, v1.abandonPractice);
  assert.throws(() => carry(stopped), { code: 'no-unfinished-attempt' });
  const busy = older.startOlderSetPractice(empty(), set, options('other'));
  assert.throws(() => carry(source, set, busy), { code: 'attempt-in-progress' });
  const otherScope = { ...scope, learnerId: 'learner:other' };
  const foreign = v2.createAssessmentLibraryV2({ scope: otherScope });
  assert.throws(
    () => older.carryOlderSetPractice(foreign, set, source, { ...proposed, scope: otherScope }),
    { code: 'scope-mismatch' },
  );

  // Same set ID, item IDs and option indices; a different valid source digest.
  const changed = clone(set);
  changed.sections[0].items[0].q += '？';
  assert.notEqual(adaptLegacySet(changed).form.sha256, source.attempts[0].form.sha256);
  assert.throws(() => carry(source, changed), { code: 'form-mismatch' });
  for (const [field, key, value] of [
    ['form', 'sha256', '0'.repeat(64)],
    ['item', 'id', 'item:missing'],
    ['item', 'revisionId', 'item:stale'],
    ['item', 'sha256', '0'.repeat(64)],
    ['response', 'optionId', 'option:missing'],
  ]) {
    const bad = badPin(source, field, key, value);
    assert.throws(() => carry(bad), { code: /\S+/u }, `${field}.${key}`);
  }
});

partA(
  'Capacity admits 487 + 25, refuses the last at 488 + 25 and reopens at 513',
  { timeout: 90_000 },
  () => {
    const existing = Array.from({ length: 488 }, (_, i) =>
      form([item(`item:older-${i}`)], { id: `form:older-${i}` }),
    );
    const revisions = (forms) => forms.map((row) => row.revisionId);
    for (const count of [487, 488]) {
      const forms = existing.slice(0, count);
      let library = v2.parseAssessmentLibraryV2({ ...empty(), forms }, { scope });
      const expected = revisions(forms);
      for (const set of sets.slice(0, 512 - count)) {
        const start = options(set.setId);
        library = older.startOlderSetPractice(library, set, start);
        const { attempt } = v2.selectAssessmentV2(library);
        assert.equal(attempt.attemptId, start.attemptId);
        const practice = older.olderSetPracticeForm(set);
        assert.deepEqual(attempt.form, artifactReference(practice));
        expected.push(practice.revisionId);
        library = command(library, { kind: 'abandon' });
      }
      assert.equal(library.forms.length, 512);
      assert.deepEqual(revisions(library.forms), expected);
      if (count === 487) continue;

      const last = sets.at(-1);
      const startLast = (current) =>
        older.startOlderSetPractice(current, last, options(last.setId));
      const before = encodeLocalJson(library).sha256;
      assert.throws(() => startLast(library), { code: 'library-capacity' });
      assert.equal(encodeLocalJson(library).sha256, before);

      const present = older.olderSetPracticeForm(last);
      const restored = decode(encodeLocalJson({ ...library, forms: [...library.forms, present] }));
      assert.equal(restored.forms.length, 513);
      const reopened = startLast(restored);
      assert.deepEqual(revisions(reopened.forms), revisions(restored.forms));
      assert.equal(reopened.attempts.length, restored.attempts.length + 1);
      const { attempt } = v2.selectAssessmentV2(reopened);
      assert.equal(attempt.status, 'in-progress');
      assert.deepEqual(attempt.form, artifactReference(present));
    }
  },
);

partA(
  'Restore reopens the pre-submit bytes but refuses a second emission (ci-substitute)',
  { timeout: 30_000 },
  async () => {
    const set = sets[0];
    const source = sourceFor(set);
    const { library, link } = older.carryOlderSetPractice(empty(), set, source, options('restore'));
    const backup = encodeLocalJson(library);
    const savedLink = clone(link);
    await submit(library, source, async (finished, store) => {
      const operations = finished.replica.operations;
      assert.deepEqual(
        operations.map((op) => op.payload.kind),
        ['assessment.result/2', 'learning.followup/2'],
      );
      assert.ok(operations.every((op) => op.payload.attemptId === link.targetAttemptId));
      const saved = decode(backup);
      const retry = older.carryOlderSetPractice(saved, set, source, options('retry'), savedLink);
      assert.deepEqual(retry.link, link);
      assert.deepEqual(retry.library, saved);
      const { attempt } = v2.selectAssessmentV2(retry.library);
      assert.equal(attempt.attemptId, link.targetAttemptId);
      assert.equal(attempt.status, 'in-progress');

      // Restoring the record leaves the operation journal in place. This pure
      // module cannot see it. The caller must reconcile links against terminal
      // heads and tombstones before offering Continue, even for an active backup.
      await putRecord(
        store,
        {
          v: 2,
          taken: [],
          assessmentLibrary: source,
          assessmentLibraryV2: retry.library,
        },
        finished.revision,
      );
      const restored = await store.snapshot();
      assert.deepEqual(restored.replica.operations, operations);
      assert.throws(() => submission(restored), { code: 'assessment-already-emitted' });
      assert.deepEqual((await store.snapshot()).replica.operations, operations);
    });
  },
);

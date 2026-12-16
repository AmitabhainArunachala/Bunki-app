/**
 * NIGHT-103A2R Independent Red-First Contradiction Controls (Node 22, return module only).
 *
 * Preserves `judges/NIGHT-103AR/attempt-return-preservation.test.mjs` (b51cacdb...) unmodified.
 * Exercises pinned quarantine `84ae731b` (`078bb780` / `return.mjs` 7245ffea...) to prove all
 * contradictions before repair under a future numbered corrective child (`NIGHT-103A2`):
 *   1. Positive controls (green): ordinary non-exposing hint, explicit answer-reveal with
 *      exposedAnswer: true, legitimate duplicate failed-load round-trip, explicit spontaneous vs
 *      prompted vs unmeasured attempt-response controls.
 *   2. Answer-reveal exposure integrity (red on 84ae731b): omitted or false `exposedAnswer` on
 *      `kind: 'answer-reveal'` across recordAttemptHelp, createAttemptReturn, and
 *      restoreAttemptReturn must never silently record an unexposed answer.
 *   3. Exact ordered multi-field correspondence between `failures` and explicit failure-kind
 *      entries in `interruptions` (red on 84ae731b):
 *      - Explicit event roles only (never `miss` substring guessing: `dismiss` and
 *        `permission-granted` must remain non-failure interruptions while genuine duplicate
 *        `failed-load` entries stay exact in order and multiplicity).
 *      - Both `createAttemptReturn` and `restoreAttemptReturn` refuse deleted failure, altered
 *        reason/target/timestamp, swapped order, unmatched duplicate failure, or non-failure
 *        injected into `failures`.
 *   4. `classifyAttemptResponse` explicit trusted caller evidence (red on 84ae731b):
 *      - No independent credit for unsuccessful quoted help question (`conversationalSuccess: false`),
 *        unknown success (`undefined`), missing/malformed `tutorSuppliedTarget`, missing/malformed
 *        `promptText`, or explicit non-target mention role — with zero grade, zero automatic
 *        failure, and zero language-substring heuristics.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RETURN_MOD = resolve(process.cwd(), 'prototypes/corridor/contracts/return/return.mjs');
const r = await import(pathToFileURL(RETURN_MOD).href);

function makeDue(overrides = {}) {
  return {
    attemptId: 'due-103a2r-1',
    cardKey: 'word:意識',
    object: 'entry:1158360:意識|いしき',
    origin: { surface: 'review', paragraph: 0 },
    task: { taskId: 'reading-1', prompt: '意識', modality: 'reading-recognition', revealed: false },
    focus: { target: 'entry' },
    scroll: { x: 0, y: 74 },
    queue: { ids: ['word:意識', 'word:組織'], index: 0 },
    drafts: [{ id: 'd1', text: 'いしき' }],
    runs: [{ id: 'r1', state: 'paused' }],
    ...overrides,
  };
}

function assertRefusedOrExposed(fn, label) {
  let out;
  try {
    out = fn();
  } catch {
    return;
  }
  assert.equal(out.answerExposed, true, `${label}: answerExposed must stay true if accepted`);
  const lastReveal = out.help.findLast((h) => h.kind === 'answer-reveal');
  assert.ok(lastReveal && lastReveal.exposedAnswer === true, `${label}: answer-reveal entry must never carry exposedAnswer: false`);
}

function assertNoIndependentCredit(fn, label) {
  let out;
  try {
    out = fn();
  } catch {
    return;
  }
  assert.equal(out.createsGrade, false, `${label}: must never create a grade`);
  assert.equal(out.countsAsFailure, false, `${label}: must never count as a failure`);
  assert.equal(out.independentEvidence, false, `${label}: must not grant independentEvidence`);
}

test('GREEN CONTROL: ordinary non-exposing hint, explicit answer-reveal true, and clean failure round-trip', () => {
  const direct = r.createAttemptReturn(makeDue());
  assert.equal(direct.answerExposed, false);
  assert.equal(direct.graded, false);

  const hinted = r.recordAttemptHelp(direct, {
    kind: 'hint',
    target: 'word:意識',
    source: 'radical-hint',
    exposedAnswer: false,
  });
  assert.equal(hinted.answerExposed, false);
  assert.equal(hinted.directReview, false);
  assert.equal(hinted.graded, false);

  const revealed = r.recordAttemptHelp(direct, {
    kind: 'answer-reveal',
    target: 'word:意識',
    source: 'gloss-help',
    exposedAnswer: true,
  });
  assert.equal(revealed.answerExposed, true);
  assert.deepEqual(r.restoreAttemptReturn(r.serializeAttemptReturn(revealed)), revealed);

  const fail = { kind: 'failed-load', reason: 'offline-asset-miss', target: 'word:組織', at: 1100 };
  const withFail = r.recordAttemptInterruption(direct, fail);
  assert.deepEqual(r.restoreAttemptReturn(r.serializeAttemptReturn(withFail)), withFail);
  assert.equal(withFail.graded, false);
});

test('GREEN CONTROL: explicit spontaneous, tutor-supplied prompted, and unmeasured response classification', () => {
  const spontaneous = r.classifyAttemptResponse({
    targetWord: '組織',
    promptText: 'ボランティア活動は、誰がまとめているんですか。',
    replyText: '地域の組織がまとめています。',
    tutorSuppliedTarget: false,
    conversationalSuccess: true,
  });
  assert.equal(spontaneous.independentEvidence, true);
  assert.equal(spontaneous.createsGrade, false);
  assert.equal(spontaneous.countsAsFailure, false);

  const prompted = r.classifyAttemptResponse({
    targetWord: '組織',
    promptText: '組織を使って答えてください。',
    replyText: '地域の組織がまとめています。',
    tutorSuppliedTarget: true,
    conversationalSuccess: true,
  });
  assert.equal(prompted.independentEvidence, false);
  assert.equal(prompted.prompted, true);

  const unmeasured = r.classifyAttemptResponse({
    targetWord: '組織',
    promptText: 'ボランティア活動は、誰がまとめているんですか。',
    replyText: '地域のグループがまとめています。',
    tutorSuppliedTarget: false,
    conversationalSuccess: true,
  });
  assert.equal(unmeasured.evidenceKind, 'unmeasured');
  assert.equal(unmeasured.independentEvidence, false);
  assert.equal(unmeasured.countsAsFailure, false);
  assert.equal(unmeasured.createsGrade, false);
});

test('RED ON 84ae731b: omitted or explicit-false answer-reveal must never silently record unexposed across help, create, and restore', () => {
  const direct = r.createAttemptReturn(makeDue());

  assertRefusedOrExposed(
    () => r.recordAttemptHelp(direct, { kind: 'answer-reveal', target: 'word:意識', source: 'gloss-help' }),
    'recordAttemptHelp omitted exposedAnswer',
  );
  assertRefusedOrExposed(
    () => r.recordAttemptHelp(direct, { kind: 'answer-reveal', target: 'word:意識', source: 'gloss-help', exposedAnswer: false }),
    'recordAttemptHelp explicit false exposedAnswer',
  );
  assertRefusedOrExposed(
    () => r.createAttemptReturn(makeDue({
      help: [{ kind: 'answer-reveal', target: 'word:意識', source: 'gloss-help', exposedAnswer: false }],
      directReview: false,
      answerExposed: false,
    })),
    'createAttemptReturn explicit false answer-reveal',
  );
  assertRefusedOrExposed(() => {
    const valid = r.recordAttemptHelp(direct, { kind: 'answer-reveal', target: 'word:意識', source: 'gloss-help', exposedAnswer: true });
    const wire = JSON.parse(r.serializeAttemptReturn(valid));
    wire.help[0].exposedAnswer = false;
    wire.answerExposed = false;
    return r.restoreAttemptReturn(JSON.stringify(wire));
  }, 'restoreAttemptReturn tampered false answer-reveal');
});

test('RED ON 84ae731b: explicit failure roles only — dismiss and permission-granted are not failures while genuine duplicate failed-loads stay exact', () => {
  const direct = r.createAttemptReturn(makeDue());
  const failA = { kind: 'failed-load', reason: 'offline-asset-miss', target: 'word:組織', at: 1100 };
  const failB = { kind: 'failed-load', reason: 'offline-asset-miss', target: 'word:組織', at: 1100 };

  for (const benignKind of ['dismiss', 'permission-granted', 'interrupted']) {
    const seq = [failA, { kind: benignKind, reason: 'user-action', at: 1150 }, failB]
      .reduce((acc, ev) => r.recordAttemptInterruption(acc, ev), direct);
    const restored = r.restoreAttemptReturn(r.serializeAttemptReturn(seq));
    assert.equal(restored.interruptions.length, 3, `${benignKind}: all 3 interruptions preserved`);
    assert.deepEqual(restored.failures, [failA, failB], `${benignKind}: must NOT be misclassified as failure via substring match`);
    assert.equal(restored.graded, false);
  }
});

test('RED ON 84ae731b: createAttemptReturn and restoreAttemptReturn enforce exact ordered multi-field correspondence between failures and failed-load interruptions', () => {
  const direct = r.createAttemptReturn(makeDue());
  const fail1 = { kind: 'failed-load', reason: 'offline-asset-miss', target: 'word:組織', at: 1100 };
  const fail2 = { kind: 'failed-load', reason: 'audio-timeout', target: 'word:意識', at: 1200 };
  const withTwo = r.recordAttemptInterruption(
    r.recordAttemptInterruption(direct, fail1),
    fail2,
  );
  const wire = r.serializeAttemptReturn(withTwo);

  const restoreTamperCases = [
    ['deleted explicit failure', (d) => { d.failures = []; }],
    ['different reason', (d) => { d.failures[0].reason = 'unrelated'; }],
    ['different target', (d) => { d.failures[0].target = 'word:別'; }],
    ['different timestamp', (d) => { d.failures[0].at = 9999; }],
    ['reordered failures', (d) => { d.failures = [d.failures[1], d.failures[0]]; }],
    ['unmatched duplicate failure', (d) => { d.failures.push({ ...d.failures[0] }); }],
    ['non-failure injected into failures', (d) => { d.failures.push({ kind: 'dismiss', reason: 'benign', at: 1300 }); }],
  ];

  for (const [label, mutate] of restoreTamperCases) {
    const copy = JSON.parse(wire);
    mutate(copy);
    assert.throws(
      () => r.restoreAttemptReturn(JSON.stringify(copy)),
      `restoreAttemptReturn must refuse ${label}`,
    );
  }

  // Same strictness on createAttemptReturn when both arrays are supplied explicitly
  assert.throws(
    () => r.createAttemptReturn(makeDue({
      interruptions: [fail1],
      failures: [{ ...fail1, reason: 'mismatch' }],
      interrupted: true,
    })),
    'createAttemptReturn must refuse mismatched explicit failures vs interruptions',
  );
  assert.throws(
    () => r.createAttemptReturn(makeDue({
      interruptions: [{ kind: 'dismiss', reason: 'closed', at: 100 }],
      failures: [{ kind: 'dismiss', reason: 'closed', at: 100 }],
      interrupted: true,
    })),
    'createAttemptReturn must refuse non-failure event placed in failures',
  );
});

test('RED ON 84ae731b: classifyAttemptResponse requires explicit trusted caller evidence — zero independent credit on unsuccessful/missing/malformed cues', () => {
  const base = {
    targetWord: '組織',
    promptText: 'ボランティア活動は、誰がまとめているんですか。',
    replyText: '地域の組織がまとめています。',
    tutorSuppliedTarget: false,
    conversationalSuccess: true,
  };

  const negativeCases = [
    ['unsuccessful quoted help question', { replyText: '「組織」ってどういう意味ですか。', conversationalSuccess: false }],
    ['unknown conversationalSuccess (undefined)', { conversationalSuccess: undefined }],
    ['missing tutorSuppliedTarget (undefined)', { tutorSuppliedTarget: undefined }],
    ['malformed tutorSuppliedTarget (string)', { tutorSuppliedTarget: 'false' }],
    ['absent promptText (undefined)', { promptText: undefined }],
    ['malformed promptText (number)', { promptText: 42 }],
  ];

  for (const [label, patch] of negativeCases) {
    assertNoIndependentCredit(
      () => r.classifyAttemptResponse({ ...base, ...patch }),
      label,
    );
  }
});

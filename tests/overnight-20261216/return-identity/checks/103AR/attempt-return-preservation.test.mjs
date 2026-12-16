/**
 * NIGHT-103AR Standalone Module-Level Red Judge (for NIGHT-103A, zero browser, zero HOST writes).
 *
 * Scoped strictly to `prototypes/corridor/contracts/return/return.mjs` (pure module: zero DOM,
 * zero clock, zero I/O, zero imports from `corridor.js` or `modules/`).
 *
 * Separates:
 *   1. GREEN CONTROLS (already supported on 3b6e68014fbe, proved with positive & destructive mutations):
 *      - Existing G4 exports (`createReturnRecord`, `validateReturnRecord`, `restorePlan`,
 *        `PURPOSES`, `ANCHOR_KINDS`, `REQUIRED_FIELDS`, `MEDIA_RETURN_TOLERANCE_MS`)
 *      - Rejection of missing required fields, non-G9 object keys, unknown purpose/anchor
 *      - Zero private imports from `corridor.js` or `/modules/`
 *   2. TRUE MISSING MODULE BEHAVIORS (RED on 3b6e68014fbe — cannot be satisfied by G4's static
 *      return record alone without violating G4 stub consumers):
 *      - Due `意識` open-attempt capture & preservation (`attemptId`, `cardKey`, `object`, `task`,
 *        `revealed`, monotonic `answerExposed`, `queue`, `focus`, `scroll`, `drafts`, `runs`,
 *        `graded: false`, zero extra due card / enrollment / fabricated evidence)
 *      - Nested study detours (`識` -> `知識` -> `職`/`職業` -> `織`/`組織` -> Living World
 *        thread/loom scene -> immediate `scene-exit` -> fresh plain-print line `新しい組織を作った。`
 *        -> nested `device-back` & root no-op Back)
 *      - Help recorded independently of grades, with monotonic `answerExposed` and deep immutability
 *      - Failed loads, interruption, and reload JSON round-trip (`serializeAttemptReturn` /
 *        `restoreAttemptReturn`) with fail-closed validation against corrupted/graded/tampered payloads
 *      - Comparison of uninterrupted direct review vs detour-assisted return (`compareDirectReview`)
 *      - PLAN Step 3 evidence classification (`classifyAttemptResponse`): distinguishes
 *        `independent` (spontaneous unprompted use of target), `prompted` (tutor supplied target),
 *        and `unmeasured` (conversational success such as ボランティア活動は、誰がまとめているんですか ->
 *        近所の人たちです that succeeds conversationally while leaving target 組織 unmeasured,
 *        neither a failure nor mastery credit).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const RETURN_PATH = resolve(ROOT, 'prototypes/corridor/contracts/return/return.mjs');
const ret = await import(pathToFileURL(RETURN_PATH).href);

const ISHIKI_OBJ = 'entry:1158360:意識|いしき';

function makeDueIshikiInput(overrides = {}) {
  return {
    attemptId: 'att-ishiki-001',
    cardKey: 'word:意識',
    object: ISHIKI_OBJ,
    origin: { surface: 'review', paragraph: 0 },
    task: {
      taskId: 'task:entry:1158360:意識|いしき:reading-recognition',
      prompt: '意識',
      modality: 'reading-recognition',
      revealed: false,
    },
    queue: {
      index: 1,
      ids: ['word:組織', 'word:意識', 'word:着実'],
    },
    focus: { target: 'review-card:word:意識' },
    scroll: { x: 0, y: 148 },
    drafts: [{ id: 'draft-ishiki-1', text: '意識と知識の違いを確認したい' }],
    runs: [{ id: 'run-speak-1', kind: 'voice', state: 'paused' }],
    directReview: true,
    ...overrides,
  };
}

test('GREEN CONTROL: existing G4 return record, validators, destructive controls, and purity stay intact', () => {
  for (const name of ['createReturnRecord', 'validateReturnRecord', 'restorePlan', 'PURPOSES', 'ANCHOR_KINDS']) {
    assert.ok(name in ret, `existing G4 export ${name} must stay intact`);
  }
  const rec = ret.createReturnRecord({
    origin: { surface: 'reader', passageId: 'p-1', paragraph: 2 },
    object: ISHIKI_OBJ,
    anchor: { kind: 'token', index: 4 },
    scroll: { x: 0, y: 320 },
    focus: { target: 'word:意識:4' },
    drafts: [{ id: 'd-1', text: 'note' }],
    runs: [{ id: 'r-1', kind: 'teacher', state: 'open' }],
    purpose: { kind: 'word-entry' },
  });
  assert.equal(ret.validateReturnRecord(rec), true);
  assert.ok(Object.isFrozen(rec));
  assert.deepEqual(ret.restorePlan(rec), {
    paragraph: 2,
    focus: 'word:意識:4',
    scroll: { x: 0, y: 320 },
    selection: null,
    mediaMs: null,
  });

  // Destructive controls already enforced on base
  assert.throws(() => ret.createReturnRecord({ ...rec, object: '意識|いしき' }), /object|identity/iu);
  assert.throws(() => ret.createReturnRecord({ ...rec, purpose: { kind: 'invalid-purpose' } }), /purpose/iu);
  assert.throws(() => ret.createReturnRecord({ ...rec, anchor: { kind: 'media', ms: -1 } }), /media|ms/iu);

  // Purity guard (G4 [2]): zero imports from corridor.js or /modules/
  const src = readFileSync(RETURN_PATH, 'utf8');
  const imports = [...src.matchAll(/^\s*import\b[^'"]*['"]([^'"]+)['"]/gmu)].map((m) => m[1]);
  for (const spec of imports) {
    assert.ok(!/corridor\.js|\/modules\//u.test(spec), `contracts/return/return.mjs must not import ${spec}`);
  }
});

test('NIGHT-103AR RED ON BASE: due 意識 preserves task, answer exposure, queue, drafts, runs, focus, and scroll through nested study, scene exit, and nested Back', () => {
  for (const fn of ['createAttemptReturn', 'recordAttemptHelp', 'enterAttemptDetour', 'exitAttemptDetour']) {
    assert.equal(typeof ret[fn], 'function', `return.mjs must export ${fn}`);
  }

  // Mutable caller inputs to prove zero accidental mutation or freezing of caller objects
  const callerInput = makeDueIshikiInput();
  const initial = ret.createAttemptReturn(callerInput);

  assert.equal(Object.isFrozen(callerInput), false, 'must NOT freeze caller input object');
  assert.equal(Object.isFrozen(callerInput.queue), false, 'must NOT freeze caller queue');
  assert.equal(Object.isFrozen(callerInput.drafts), false, 'must NOT freeze caller drafts');

  assert.equal(initial.attemptId, 'att-ishiki-001');
  assert.equal(initial.cardKey, 'word:意識');
  assert.equal(initial.object, ISHIKI_OBJ);
  assert.deepEqual(initial.task, {
    taskId: 'task:entry:1158360:意識|いしき:reading-recognition',
    prompt: '意識',
    modality: 'reading-recognition',
    revealed: false,
  });
  assert.equal(initial.answerExposed, false);
  assert.deepEqual(initial.queue, { index: 1, ids: ['word:組織', 'word:意識', 'word:着実'] });
  assert.deepEqual(initial.focus, { target: 'review-card:word:意識' });
  assert.deepEqual(initial.scroll, { x: 0, y: 148 });
  assert.deepEqual(initial.drafts, [{ id: 'draft-ishiki-1', text: '意識と知識の違いを確認したい' }]);
  assert.deepEqual(initial.runs, [{ id: 'run-speak-1', kind: 'voice', state: 'paused' }]);
  assert.equal(initial.directReview, true);
  assert.equal(initial.graded, false);
  assert.deepEqual(initial.help, []);
  assert.deepEqual(initial.detours, []);
  assert.ok(
    Object.isFrozen(initial) &&
      Object.isFrozen(initial.task) &&
      Object.isFrozen(initial.queue) &&
      Object.isFrozen(initial.queue.ids) &&
      Object.isFrozen(initial.drafts) &&
      Object.isFrozen(initial.drafts[0]) &&
      Object.isFrozen(initial.runs) &&
      Object.isFrozen(initial.runs[0]),
  );

  // Mutating caller input afterwards must not affect snapshot
  callerInput.queue.ids.push('word:破壊');
  callerInput.drafts[0].text = 'mutated';
  assert.deepEqual(initial.queue.ids, ['word:組織', 'word:意識', 'word:着実']);
  assert.equal(initial.drafts[0].text, '意識と知識の違いを確認したい');

  // PLAN Steps 1–2 nested walk: 識 -> 知識 -> 職 in 職業 -> 織 in 組織 -> thread/loom scene -> immediate scene exit -> 新しい組織を作った。
  let s = ret.enterAttemptDetour(initial, { surface: 'kanji', target: 'kanji:識', kind: 'component' });
  s = ret.recordAttemptHelp(s, { kind: 'kanji-view', target: 'kanji:識', exposedAnswer: false, source: 'corridor', at: 1000 });
  s = ret.enterAttemptDetour(s, { surface: 'word', target: 'word:知識', kind: 'compound' });
  s = ret.enterAttemptDetour(s, { surface: 'word', target: 'word:職業', kind: 'compound', focusPart: '職' });
  s = ret.enterAttemptDetour(s, { surface: 'word', target: 'word:組織', kind: 'compound', focusPart: '織' });
  s = ret.enterAttemptDetour(s, { surface: 'world', target: 'world:組織:thread-loom', kind: 'scene' });
  s = ret.recordAttemptHelp(s, { kind: 'scene-compare', target: 'world:組織:thread-loom', exposedAnswer: false, source: 'living-world', at: 2000 });

  // Immediate scene exit leaves scene cleanly while preserving nested detour stack and parked attempt
  s = ret.exitAttemptDetour(s, { reason: 'scene-exit' });
  assert.equal(s.detours.length, 4);
  assert.equal(s.detours.at(-1).target, 'word:組織');

  // Fresh line in ordinary print + answer-exposing help + subsequent non-exposing help
  s = ret.enterAttemptDetour(s, { surface: 'sentence', target: '新しい組織を作った。', kind: 'fresh-line' });
  s = ret.recordAttemptHelp(s, { kind: 'answer-reveal', target: 'word:意識', exposedAnswer: true, source: 'gloss-help', at: 3000 });
  s = ret.recordAttemptHelp(s, { kind: 'plain-print-read', target: '新しい組織を作った。', exposedAnswer: false, source: 'plain-print', at: 3500 });
  assert.equal(s.answerExposed, true, 'answerExposed must remain monotonically true once any help exposes the answer');

  // Unwind via nested device Back all the way to parked 意識 attempt (+ safe no-op Back at root)
  while (s.detours.length > 0) {
    s = ret.exitAttemptDetour(s, { reason: 'device-back' });
  }
  s = ret.exitAttemptDetour(s, { reason: 'device-back' });

  assert.equal(s.detours.length, 0);
  assert.equal(s.attemptId, 'att-ishiki-001');
  assert.equal(s.cardKey, 'word:意識');
  assert.deepEqual(s.task, initial.task);
  assert.equal(s.answerExposed, true);
  assert.deepEqual(s.queue, { index: 1, ids: ['word:組織', 'word:意識', 'word:着実'] }, 'zero extra due card or enrollment');
  assert.deepEqual(s.focus, { target: 'review-card:word:意識' });
  assert.deepEqual(s.scroll, { x: 0, y: 148 });
  assert.deepEqual(s.drafts, initial.drafts, 'open drafts must survive nested return');
  assert.deepEqual(s.runs, initial.runs, 'active runs must survive nested return');
  assert.equal(s.graded, false, 'exploration and help must never grade the attempt');
  assert.equal(s.help.length, 4);
  assert.equal(initial.help.length, 0, 'prior snapshots stay immutable');
});

test('NIGHT-103AR RED ON BASE: survives failed loads, interruption, and reload JSON round-trip while refusing corrupted, graded, or tampered payloads', () => {
  for (const fn of ['createAttemptReturn', 'recordAttemptHelp', 'enterAttemptDetour', 'recordAttemptInterruption', 'serializeAttemptReturn', 'restoreAttemptReturn']) {
    assert.equal(typeof ret[fn], 'function', `return.mjs must export ${fn}`);
  }

  let s = ret.createAttemptReturn(makeDueIshikiInput());
  s = ret.enterAttemptDetour(s, { surface: 'world', target: 'world:組織:thread-loom', kind: 'scene' });
  s = ret.recordAttemptHelp(s, { kind: 'hint', target: 'word:意識', exposedAnswer: true, source: 'reader-help', at: 4000 });
  s = ret.recordAttemptInterruption(s, { kind: 'failed-load', target: 'world:組織:thread-loom', reason: 'offline-asset-miss', at: 4100 });
  s = ret.recordAttemptInterruption(s, { kind: 'interrupted', reason: 'tab-backgrounded', at: 4200 });

  const wire = ret.serializeAttemptReturn(s);
  assert.equal(typeof wire, 'string');
  const restored = ret.restoreAttemptReturn(wire);

  assert.deepEqual(restored, s, 'reload round-trip must preserve every field identically');
  assert.equal(restored.graded, false);
  assert.equal(restored.interrupted, true);
  assert.equal(restored.failures.length, 1);
  assert.equal(restored.failures[0].reason, 'offline-asset-miss');
  assert.ok(Object.isFrozen(restored) && Object.isFrozen(restored.help) && Object.isFrozen(restored.failures) && Object.isFrozen(restored.drafts) && Object.isFrozen(restored.runs));

  // Destructive / tamper controls
  assert.throws(() => ret.restoreAttemptReturn('{corrupted'), /json|return|attempt/iu);
  assert.throws(() => ret.createAttemptReturn(makeDueIshikiInput({ graded: true })), /graded/iu);
  assert.throws(() => ret.createAttemptReturn(makeDueIshikiInput({ queue: { index: 0, ids: ['word:組織', 'word:意識'] } })), /queue|cardKey/iu);

  const tamperedExposed = JSON.parse(wire);
  tamperedExposed.answerExposed = false;
  assert.throws(() => ret.restoreAttemptReturn(JSON.stringify(tamperedExposed)), /answerExposed|exposed/iu);

  const tamperedGraded = JSON.parse(wire);
  tamperedGraded.graded = true;
  assert.throws(() => ret.restoreAttemptReturn(JSON.stringify(tamperedGraded)), /graded/iu);

  const tamperedSchema = JSON.parse(wire);
  tamperedSchema.schemaVersion = 999;
  assert.throws(() => ret.restoreAttemptReturn(JSON.stringify(tamperedSchema)), /schema|version/iu);
});

test('NIGHT-103AR RED ON BASE: compares direct vs assisted return and distinguishes prompted, later independent, and conversational-unmeasured responses (PLAN Step 3)', () => {
  for (const fn of ['createAttemptReturn', 'recordAttemptHelp', 'enterAttemptDetour', 'exitAttemptDetour', 'compareDirectReview', 'classifyAttemptResponse']) {
    assert.equal(typeof ret[fn], 'function', `return.mjs must export ${fn}`);
  }

  const direct = ret.createAttemptReturn(makeDueIshikiInput());
  let assisted = ret.enterAttemptDetour(direct, { surface: 'kanji', target: 'kanji:識', kind: 'component' });
  assisted = ret.recordAttemptHelp(assisted, { kind: 'answer-reveal', target: 'word:意識', exposedAnswer: true, source: 'kanji-page', at: 5000 });
  assisted = ret.exitAttemptDetour(assisted, { reason: 'device-back' });

  const cmp = ret.compareDirectReview(direct, assisted);
  assert.ok(Object.isFrozen(cmp));
  assert.equal(cmp.sameAttempt, true);
  assert.equal(cmp.sameTask, true);
  assert.equal(cmp.sameQueue, true);
  assert.equal(cmp.sameFocus, true);
  assert.equal(cmp.sameScroll, true);
  assert.equal(cmp.ungradedBoth, true);
  assert.equal(cmp.directAssisted, false);
  assert.equal(cmp.returnedAssisted, true);
  assert.equal(cmp.helpCountDelta, 1);
  assert.equal(cmp.answerExposureChanged, true);

  // Already-revealed direct review control
  const revealedDirect = ret.createAttemptReturn(makeDueIshikiInput({
    task: { taskId: 'task:entry:1158360:意識|いしき:reading-recognition', prompt: '意識', modality: 'reading-recognition', revealed: true },
  }));
  assert.equal(revealedDirect.answerExposed, true);
  assert.equal(ret.compareDirectReview(revealedDirect, revealedDirect).answerExposureChanged, false);

  // PLAN Step 3 response classification for target word 組織:
  // (a) Tutor supplied 組織 in the prompt -> prompted (NOT independent!)
  const prompted = ret.classifyAttemptResponse({
    targetWord: '組織',
    promptText: '「組織」を使って答えてください。',
    replyText: '地域の組織がまとめています。',
    tutorSuppliedTarget: true,
    conversationalSuccess: true,
  });
  assert.ok(Object.isFrozen(prompted));
  assert.equal(prompted.evidenceKind, 'prompted');
  assert.equal(prompted.targetMeasured, true);
  assert.equal(prompted.independentEvidence, false);
  assert.equal(prompted.createsGrade, false);

  // (b) Later open question without tutor supplying 組織, learner uses 組織 spontaneously -> independent!
  const spontaneous = ret.classifyAttemptResponse({
    targetWord: '組織',
    promptText: 'ボランティア活動は、誰がまとめているんですか。',
    replyText: '地域の組織がまとめています。',
    tutorSuppliedTarget: false,
    conversationalSuccess: true,
  });
  assert.equal(spontaneous.evidenceKind, 'independent');
  assert.equal(spontaneous.targetMeasured, true);
  assert.equal(spontaneous.independentEvidence, true);
  assert.equal(spontaneous.createsGrade, false, 'classification never fabricates a schedule grade');

  // (c) Natural reply 近所の人たちです succeeds conversationally while leaving 組織 UNMEASURED (not a failure, not mastery)
  const unmeasured = ret.classifyAttemptResponse({
    targetWord: '組織',
    promptText: 'ボランティア活動は、誰がまとめているんですか。',
    replyText: '近所の人たちです。',
    tutorSuppliedTarget: false,
    conversationalSuccess: true,
  });
  assert.equal(unmeasured.evidenceKind, 'unmeasured');
  assert.equal(unmeasured.targetMeasured, false);
  assert.equal(unmeasured.independentEvidence, false);
  assert.equal(unmeasured.conversationalSuccess, true);
  assert.equal(unmeasured.countsAsFailure, false, 'valid natural avoidance must NEVER count as failure');
  assert.equal(unmeasured.createsGrade, false);
});

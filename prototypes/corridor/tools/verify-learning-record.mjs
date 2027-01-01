import { REVIEW_EXIT_NAMES, readerTicketFixture, liftCorridor } from './srs-hooks-corridor-layer.mjs';
import { readAuthoredCorridor } from './authored-corridor-source.mjs';
/** Controlled acknowledgment tests of the actual authored learning handlers.
 * Frozen synthetic roots detect premature mutation. This verifies the UI save
 * contract; RecordApp/Host suites separately exercise real browser storage. */
import { openShelfDoor } from './shelf-tools-support.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, isAbsolute, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import { chromium, webkit } from 'playwright-core';
import { verifyBundledArtifact } from '../../bunki-desktop/lib/artifact.cjs';
import { resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import * as fsrsApi from '../vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
import * as srsCore from '../modules/srs-days.mjs';
// the review face's audio row says its words in the voice's one vocabulary (corridor.js imports it)
import { VOICE_WORDS, voiceLineOf } from '../modules/voice-lines.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const browserMode = process.argv.includes('--browser');
const propertyMode = process.argv.includes('--property');
// --reference (G4): the app's own grade handler, on the app's own pinned scheduler construction,
// against an independent ts-fsrs computation from the pin's declared values. Its definition is
// extracted only in this mode, so default and --property runs keep their exact bytes.
const referenceMode = process.argv.includes('--reference');
let site;
let artifact;
if (browserMode) {
  assert(isAbsolute(process.env.KAIRO_SITE_DIR || ''), 'Browser verification needs the absolute staged site');
  site = resolve(process.env.KAIRO_SITE_DIR);
  artifact = verifyBundledArtifact(site);
  assert.equal(artifact.artifactSha256, process.env.KAIRO_ARTIFACT_SHA256, 'Supply the exact staged artifact digest');
}
// D23 controls (word-saved-answer-controls.mjs): `--control <name>` applies one control's literal
// edits, each matching exactly once, to the authored source before anything is lifted from it
const controlAt = process.argv.indexOf('--control');
const controlName = controlAt >= 0 ? process.argv[controlAt + 1] : null;
assert(!controlName || !browserMode, 'A control edits the authored source, never a staged artifact');
let source = readAuthoredCorridor(site || root).source;
if (controlName) {
  const controls = await import('./word-saved-answer-controls.mjs');
  source = controls.applyControl(source, controls.LEARNING_RECORD_CONTROLS, controlName);
  console.log(`CONTROL-APPLIED ${controlName} ${createHash('sha256').update(source).digest('hex')}`);
}
// G2 controls: `--g2-control <name>` applies one literal edit (it must match exactly once) to the authored depth code; the
// named rows must then fail on their behaviour, never on a harness error
const G2_CONTROLS = {
  // the shown reading ignored: 年 read ねん becomes the core とし and borrows its card's depth
  'reading-check-dropped': { from: '  const reading = shown ? kanaReadingKey(shown) || null : null;\n  const make =', to: '  const reading = null;\n  const make =',
    kills: ['g2-a-different-reading-or-entry-is-at-most-met-and-never-rings'] },
  // a look-up that writes review scheduling (the card's due moved to the look-up)
  'tap-schedules': { from: '  const help = article ? readHelpPatch(latest, article, key, now) : null;',
    to: "  const help = article ? readHelpPatch(latest, article, key, now) : null;\n  if (plainRecord(latest.srs) && owns(latest.srs, srsKey('word', identity.id))) patch.srs = { ...latest.srs, [srsKey('word', identity.id)]: { ...latest.srs[srsKey('word', identity.id)], due: new Date(now).toISOString() } };",
    kills: ['g2-a-look-up-writes-the-encounter-ledger-only-once-a-day'] },
  // "Not yet" ignored once any card stands
  'not-yet-ignored': { from: "  if (said?.value === 'not-yet' && !(match === 'same' && notYetReleased(record, skey, said.cursor))) {",
    to: "  if (said?.value === 'not-yet' && !stored && !(match === 'same' && notYetReleased(record, skey, said.cursor))) {",
    kills: ['g2-not-yet-outranks-until-an-unrevoked-good-review-after-it'] },
  // Hfix-1B · L-1 back: Me's lead figure counts the index's figure again while the help line counts the sealed reading
  'two-counts': { from: '    const chars = articleReadChars(p.id, S, p);', to: '    const chars = finiteNumber(p.chars) ? p.chars : null;',
    kills: ['hfix1b-me-reads-one-count-so-unaided-never-exceeds-read'] },
};
const g2ControlAt = process.argv.indexOf('--g2-control');
const g2Control = g2ControlAt >= 0 ? G2_CONTROLS[process.argv[g2ControlAt + 1]] : null;
assert(g2ControlAt < 0 || (g2Control && !browserMode), 'A G2 control is one of G2_CONTROLS, on the authored source');
if (g2Control) {
  assert.equal(source.split(g2Control.from).length, 2, 'the control\'s edit matches exactly once');
  source = source.replace(g2Control.from, g2Control.to);
  console.log(`G2-CONTROL-APPLIED ${process.argv[g2ControlAt + 1]} ${createHash('sha256').update(source).digest('hex')} kills ${g2Control.kills.join(', ')}`);
}
const ast = ts.createSourceFile('corridor.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = new Set([
  ...REVIEW_EXIT_NAMES,
  'srsKey', 'srsCardOf', 'srsStoredRecord', 'srsSchedulerInstant', 'srsReviewLogRow',
  'focusKanjiReadingReview', 'kanjiAnswerAvailable', 'retainedKanjiRecord', 'validKanjiRecord', 'nonEmptyString', 'safeJsonValue',
  'advanceReviewSession', 'resetAssessmentQuestionReview', 'commitReviewAction', 'commitDrillGrade', 'commitStandardGrade',
  'renderReview', 'renderReviewUndo', 'renderProbe', 'renderLessons', 'renderSrsPrefs',
  // the review face's audio row: appended by the actual renderReview, a no-op audio boundary here
  'appendReviewVoice', 'reviewKanjiReadings', 'reviewVoiceTarget', 'appendReviewFrontVoice', 'reviewVoiceMark',
  // the review's next card by the app's one schedule owner (srs-core.mjs, given to the sandbox below)
  'reviewNextStep', 'reviewPauseTimer', 'srsWordAnswerIdentity',
  'reviewCounts', 'srsCardKind', 'SRS_KINDS',
  'aiQuizPending', 'aiQuizStarting', 'aiQuizParse', 'aiQuizAsk', 'chosenLevelLine', 'aiQuizCommit', 'aiQuizStart', 'renderAiQuiz',
  'learningEnrollmentPending', 'commitLearningEnrollment', 'captureStorePatch', 'commitCapture',
  'savedItemNeedsStart', 'promoteSavedItem',
  'srsPrefsPending', 'NODE_KIND', 'YOMI_RT_LABEL', 'dayKey', 'renderMockItem', 'kankenGradeLabel',
  'NEW_PER_DAY_MAX', 'REVIEW_LIMIT_MIN', 'REVIEW_LIMIT_MAX',
  // card-system slice 1: the preset buttons, the pacing steppers and the optional break
  'NEW_PER_DAY_DEFAULT', 'REVIEWS_PER_DAY_DEFAULT', 'REVIEWS_PER_DAY_MIN', 'REVIEWS_PER_DAY_MAX', 'RETENTION_MIN', 'RETENTION_MAX',
  'PAUSE_EVERY_MIN', 'PAUSE_EVERY_MAX', 'SRS_PRESETS', 'SRS_PRESET_IDS', 'SRS_PRESET_LINES', 'SRS_PRESET_DETAIL', 'SRS_PREF_LADDERS',
  'validNewPerDay', 'validReviewsPerDay', 'validRetention', 'validPreset', 'validPauseEvery',
  'srsPresetState', 'srsPrefValue', 'srsPrefStep', 'chooseSrsPreset', 'srsSchedulePolicy', 'srsPauseEvery', 'renderReviewBreak',
  'canonicalRecordJson', 'PRODUCER_DECLINED', 'declineWrite',
  // D23: the saved word answer, the shown-answer binding both grade producers check, and the capture plan
  'reviewAnswerAvailable', 'reviewCardBack', 'savedAnswerFor', 'wordSelection', 'nonBlankMeanings', 'owns',
  'lessonFront', 'wordPresentationKey', 'presentReviewAnswer', 'assertWordAnswerPresented',
  'wordCapturePlan', 'wordCardIdentity', 'sameWordIdentity', 'wordAnswerIdentity', 'wordStudied',
  'roomTransition', 'withoutRoomTransition', 'roomTransitionUpdating', 'activeRoomTransition',
]);
if (referenceMode) names.add('buildSrsScheduler').add('srsParamsProblem').add('FSRS_WEIGHT_BOUNDS');
const selected = ast.statements.filter((statement) => {
  const declared = ts.isFunctionDeclaration(statement) ? [statement.name?.text] :
    ts.isVariableStatement(statement) ? statement.declarationList.declarations.map((node) => node.name.getText(ast)) : [];
  return declared.some((name) => names.has(name));
});
const program = selected.map((statement) => statement.getText(ast)).join('\n');
assert.equal(selected.length, names.size, 'Every tested definition comes from the current authored source');
const out = resolveCorridorEvidence();
mkdirSync(out, { recursive: true });
const clone = (value) => JSON.parse(JSON.stringify(value));
const ordered = (value) => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, ordered(value[key])])) : value;
const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
};
class Element {
  constructor(tag = 'div', className = '', text = '') {
    Object.assign(this, { tag, className, textContent: text, children: [], style: {}, dataset: {}, events: {}, disabled: false });
    this.classList = { add: (name) => { this.className += ' ' + name; }, remove: (name) => {
      this.className = this.className.split(' ').filter((value) => value !== name).join(' ');
    } };
  }
  append(...children) { this.children.push(...children); }
  setAttribute() {}
  getAttribute() { return null; }
  removeAttribute() {}
  addEventListener(kind, run) { this.events[kind] = run; }
  remove() { this.removed = true; }
  fire() { return this.events.click?.(); }
  get childNodes() { return this.children; }
}
const find = (node, predicate) => predicate(node) ? node : node.children?.map((child) => find(child, predicate)).find(Boolean);
const byId = (node, id) => { const found = find(node, (child) => child.id === id); assert(found, id); return found; };
const byClass = (node, name) => { const found = find(node, (child) => child.className?.split(' ').includes(name)); assert(found, name); return found; };
const item = { t: 'word', id: '学校', label: '学校', ts: 100, started: 100 };
const run = () => ({ queue: [item], ix: 0, revealed: true, declared: 1, done: { again: 0, hard: 0, good: 0, easy: 0 }, history: [] });
const questions = Array.from({ length: 3 }, (_, i) => ({ q: 'Synthetic question ' + i, opts: ['a', 'b', 'c', 'd'], right: 0, why: 'Synthetic explanation' }));
const quiz = () => ({ qs: questions, ix: 0, picked: null, correct: 0, ts: 100 });
function fixture(overrides = {}, options = {}) {
  const durableNames = ['taken', 'srs', 'revlog', 'obslog', 'stats', 'suspended', 'lessonsDone', 'deepWords', 'srsPrefs', 'aiQuiz'];
  const S = { stack: [], view: 'review', focus: null, review: run(), reviewMore: false, probe: null,
    taken: [clone(item)], srs: {}, revlog: [], obslog: [], stats: {}, suspended: {}, lessonsDone: {}, deepWords: {},
    srsPrefs: { newPerDay: 20, reviewLimit: 20 }, aiQuiz: null, ...overrides };
  let durable = Object.fromEntries(durableNames.map((key) => [key, freeze(clone(S[key]))]));
  Object.assign(S, durable);
  const queue = [];
  let paints = 0;
  let scrolls = 0;
  const sandbox = {
    S, Date: options.Date || Date, Math, JSON, Set, Map, console, fsrsApi, srsCore, scheduler: fsrsApi.fsrs({ enable_fuzz: false }), recordEpoch: 1,
    assessmentQuestionReviewOwner: null, queueMicrotask, recordApp: null, recordInstallation: null,
    recordDeparted: false, staleTab: false, storeSealed: false,
    recordReady: (epoch = 1) => epoch === sandbox.recordEpoch,
    recordWritable: (epoch = 1) => epoch === sandbox.recordEpoch,
    // the learning loop's room (modules/learning-room.mjs) is a guest of the lessons page: here it has nothing to ask,
    // and its own walk is tools/learning-room.test.mjs
    learningRoom: () => ({ active: () => false, door: () => null }), renderCauseDoor: () => {},
    sharedStudyActive: () => false,
    render: () => { paints += 1; },
    window: { scrollY: 0, scrollTo: () => { scrolls += 1; }, __CORRIDOR_STANDALONE__: true },
    // the review face's audio marks are drawn by the actual renderReview: a plain element for the glyph, and no voice layer (no control)
    uiIcon: () => new Element('svg'), voiceLayer: null, VOICE_WORDS, voiceLineOf,
    document: { createTextNode: (text) => new Element('text', '', text) },
    el: (tag, cls, text) => new Element(tag, cls, text),
    biLabel: (tag, cls, ja, en) => new Element(tag, cls, en),
    tx: (ja, en) => en, withEn: (node) => node, bi: () => true,
    finiteNumber: (value) => Number.isFinite(value),
    plainRecord: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),
    // D23: 学校, the reviewed word, is a core entry so its card has an answer to show and grade
    D: { exampleBank: new Map(), dict: { 学校: { r: 'がっこう', m: ['school'] } }, kanji: options.kanji || {} },
    lookup: (id) => ({ r: 'がっこう', m: [id], seq: 'synthetic-' + id }),
    reviewTokenMatcher: () => () => false, findExamples: () => [], takenContext: () => null, ensureBankExamples: async () => [],
    takenContextPending: () => false, exampleSearchSettled: () => true, mountSettledFrontVoice: () => {},
    reviewBack: () => ({ reading: '', senses: ['synthetic meaning'] }),
    isLeech: () => false, renderAiCoach: () => {},
    // D23: the revealed answer face is now rendered here; it reads no assessment context or source note
    assessmentReviewContext: () => null, renderLearningSource: () => {},
    // the back's note line (M11) reads a file this suite does not carry, and grades nothing
    appendReviewNotes: () => {}, appendSavedNotes: () => {},
    sentencePracticeModule: null, // as the app declares it, until a saved sentence asks for the module
    recManifest: null, // Explicit audio-unavailable fixture; this suite does not exercise audio.
    retireCardSpeech: () => {}, showReaderToast: () => {},
    // a DOM focus helper startReview calls after rendering; no scheduling effect
    focusKanjiReadingReview: () => {},
    endLessonRun: () => {}, srsCustom: null, srsNewPerDay: () => S.srsPrefs.newPerDay, srsReviewLimit: () => S.srsPrefs.reviewLimit,
    mockPending: null, leaveMockRun: () => {}, dropMockRun: () => {},
    aiLevelGuess: () => 'N5', learnerLevel: () => null, aiAsk: async () => JSON.stringify(questions),
    commitStorePatch: (producer) => new Promise((settle) => queue.push({ producer, settle, epoch: sandbox.recordEpoch })),
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(program, context, { filename: 'authored-learning-handlers.js' });
  // D23: a grade-seam fixture's revealed card has presented its answer, as rendering it would
  // (grades are bound to it). A rendered-face test passes bind: false and starts unbound, so the
  // actual renderReview must bind the real session itself.
  if (S.review?.revealed && options.bind !== false) context.presentReviewAnswer(S.review);
  const stage = () => {
    const pending = queue[0]; assert(pending, 'An actual handler queued a save');
    if (!pending.staged) {
      pending.staged = true;
      try { pending.patch = typeof pending.producer === 'function' ? pending.producer(durable) : pending.producer; }
      catch (error) { pending.error = error; }
    }
    return pending;
  };
  const ack = (save = true, { acknowledge = true, afterPublish } = {}) => {
    const pending = stage(); queue.shift();
    const ok = save && !pending.error && pending.epoch === sandbox.recordEpoch;
    if (ok) { durable = freeze(ordered(clone({ ...durable, ...pending.patch }))); Object.assign(S, durable); }
    // Test-only boundary: durable publication may precede loss of ownership.
    // The callback runs before resolving the awaited save, not after its handler.
    if (ok) afterPublish?.();
    pending.settle(ok && acknowledge);
    return pending;
  };
  return { S, c: context, queue, stage, ack, paints: () => paints, scrolls: () => scrolls,
    durable: () => clone(durable), external: (patch) => { durable = freeze(clone({ ...durable, ...patch })); Object.assign(S, durable); },
    render: (name, ...args) => { const main = new Element(); context[name](main, ...args); return main; } };
}
const results = [];
async function check(name, action) {
  try { await action(); results.push({ name, pass: true }); console.log('PASS ' + name); }
  catch (error) {
    // D23: the row keeps the exact text this failure writes to stderr, in the same step, so a reader of
    // the receipt can require stderr to be exactly the failing rows' diagnostics, in order, and nothing else
    const diagnostic = 'FAIL ' + name + ': ' + error?.message;
    results.push({ name, pass: false, reason: error?.stack, diagnostic });
    process.stderr.write(diagnostic + '\n');
  }
}
const grade = (f, overrides = {}) => f.c.commitStandardGrade({ rv: f.S.review, item, key: 'good', skey: 'word:学校',
  rating: fsrsApi.Rating.Good, now: new Date('2026-09-10T10:00:00Z'), day: '2026-09-10', ...overrides });

await check('saved-reading-selects-the-same-target-for-context-and-recall', async () => {
  const f = fixture();
  vm.runInContext(liftCorridor(source, [
    'reviewTokenMatcher', 'takenContext', 'findExamples', 'articleEnglish', 'exampleIdentity', 'exampleOwnRows', 'exampleKanji', 'exampleReadingStem',
    'kataToHira', 'KATA_TO_HIRA_OFFSET', 'READER_KANA', 'tokenReading', 'lemmaReading', 'lemmaTakesForm',
    'GODAN_ROW', 'LEMMA_ONBIN', 'LEMMA_NIDAN', 'dictionaryReadingSupportsForm',
  ]), f.c);
  const token = (s, r, b = s) => ({ s, r, b, c: true });
  const wrong = token('一日', 'ついたち'), right = token('一日', 'いちにち');
  const stop = { s: '。', b: '。', c: false };
  const p = { id: 'reading', tokens: [wrong, stop, right, right, stop] };
  f.c.D.passages = [p];
  f.c.D.dict['一日'] = { r: 'いちにち', m: ['one day'] };
  f.c.learnerSourceLabel = article => article.id;
  f.c.dictionaryRowBySeq = () => null;
  f.c.dictionaryRowsForForm = () => [];
  const daily = { t: 'word', id: '一日' };
  const target = f.c.reviewTokenMatcher(daily.id, f.c.savedAnswerFor(daily));
  assert.equal(target(wrong), false);
  assert.equal(target(right), true);
  for (const index of [0, 1, -1, 10_000]) {
    assert.equal(f.c.takenContext({ ...daily, ctx: { p: p.id, i: index, scope: 'sent' } }, target), null);
  }
  // The tutor can quote a selected passage without any review card.
  assert.equal(f.c.takenContext({ ctx: { p: p.id, i: 0, scope: 'sent' } }).tokens[0], wrong);
  const saved = f.c.takenContext({ ...daily, ctx: { p: p.id, i: 3, scope: 'sent' } }, target);
  assert.equal(saved.start + saved.targetOffset, 3);
  assert.deepEqual(clone(f.c.findExamples(daily.id, 1, null, target)[0].tokens), [right, right, stop]);

  const write = f.c.reviewTokenMatcher('書く', { status: 'available', reading: 'かく', head: '書く', seq: '7' });
  assert.equal(write({ ...token('書い', 'かい', '書く'), p: '動詞' }), true);
  assert.equal(write({ ...token('書く', 'かく'), seq: '99' }), false);

  f.c.D.dict['どきどき'] = { r: 'どきどき', alt: 'ドキドキ', m: ['thumping'] };
  const katakana = token('ドキドキ', 'ドキドキ');
  f.c.D.exampleBank.set('どきどき', [{ tokens: [katakana, stop] }, { tokens: [wrong, stop] }]);
  const beat = f.c.reviewTokenMatcher('どきどき', f.c.savedAnswerFor({ t: 'word', id: 'どきどき' }));
  const bank = f.c.findExamples('どきどき', 2, null, beat);
  assert.equal(bank.length, 1);
  assert.equal(bank[0].tokens.findIndex(beat), 0, 'the variant that admitted this example is the word blanked');
  assert.equal(f.queue.length, 0, 'resolving review material never requests a record write');
  assert.deepEqual(f.durable().srs, {});
  assert.deepEqual(f.durable().revlog, []);
});

await check('grade-rejection-keeps-schedule-log-stats-and-session-with-double-tap-guard', async () => {
  const f = fixture(); const before = f.durable(); const history = clone(f.S.review.history);
  const first = grade(f); assert.equal(await grade(f), false); assert.equal(f.queue.length, 1);
  assert.equal(f.S.review.ix, 0); assert.deepEqual(f.durable(), before);
  f.ack(false); assert.equal(await first, false);
  assert.deepEqual(f.durable(), before); assert.deepEqual(f.S.review.history, history); assert.equal(f.S.review.ix, 0);
});
await check('queued-grade-recomputes-latest-card-and-preserves-concurrent-log-and-stats', async () => {
  const f = fixture(); const promise = grade(f);
  const before = fsrsApi.createEmptyCard(new Date('2026-09-01T00:00:00Z'));
  const prior = f.c.srsStoredRecord(f.c.scheduler.repeat(before, new Date('2026-09-01T00:00:00Z'))[fsrsApi.Rating.Easy].card);
  f.external({ srs: { 'word:学校': prior }, revlog: [[1, 'other', 1]], stats: { '2026-09-10': { n: 2, again: 1, nnew: 2 } } });
  const staged = f.stage(); assert.deepEqual(Object.keys(staged.patch).sort(), ['revlog', 'srs', 'stats']);
  assert.equal(f.S.review.ix, 0); assert.equal(f.S.revlog.length, 1);
  f.ack(); assert.equal(await promise, true);
  assert.equal(f.S.revlog.length, 2); assert.equal(f.S.revlog[1][3], prior.state);
  assert.equal(f.S.stats['2026-09-10'].n, 3); assert.equal(f.S.stats['2026-09-10'].nnew, 2);
  assert.deepEqual(clone(f.S.review.history[0].prev), clone(prior)); assert.equal(f.S.review.history[0].logIx, 1);
  assert.equal(f.S.review.history[0].item, item); assert.equal(f.S.review.history[0].queueIndex, 0);
  assert.equal(f.S.review.ix, 1);
});
await check('not-recalled-forces-again-even-if-another-grade-is-requested', async () => {
  const f = fixture(); f.S.review.declared = 0;
  const promise = grade(f, { key: 'easy', rating: fsrsApi.Rating.Easy }); f.ack(); assert.equal(await promise, true);
  assert.equal(f.S.revlog[0][2], fsrsApi.Rating.Again); assert.equal(f.S.review.done.again, 1); assert.equal(f.S.review.done.easy, 0);
});
await check('review-does-not-advance-a-replacement-session-after-ack', async () => {
  const f = fixture(); const original = f.S.review; const promise = grade(f); f.stage(); f.S.review = run();
  f.ack(); assert.equal(await promise, false); assert.equal(f.S.review.ix, 0); assert.equal(original.ix, 0);
});
await check('stale-grade-refuses-removed-or-suspended-card-without-lost-latest-data', async () => {
  for (const patch of [{ taken: [] }, { suspended: { 'word:学校': 123 } }]) {
    const f = fixture(); const promise = grade(f); f.external(patch); const before = f.durable();
    f.ack(); assert.equal(await promise, false); assert.deepEqual(f.durable(), before); assert.equal(f.S.review.ix, 0);
  }
});
await check('undo-is-atomic-append-only-and-rejection-keeps-the-grade', async () => {
  const f = fixture(); let promise = grade(f); f.ack(); await promise;
  const after = f.durable(); const rv = f.S.review;
  let undo = byClass(f.render('renderReviewUndo', rv), 'review-undo'); promise = undo.fire();
  assert.equal(rv.ix, 1); f.ack(false); await promise; assert.deepEqual(f.durable(), after); assert.equal(rv.ix, 1);
  undo = byClass(f.render('renderReviewUndo', rv), 'review-undo'); promise = undo.fire(); f.ack(); await promise;
  assert.equal(rv.ix, 0); assert.equal(f.S.srs['word:学校'], undefined); assert.equal(f.S.revlog.length, 2);
  assert.deepEqual(f.S.revlog[1].slice(1), ['word:学校', 0, 0]); assert.equal(f.S.stats['2026-09-10'].n, 0);
});
await check('undo-does-not-overwrite-a-later-card-change', async () => {
  const f = fixture(); let promise = grade(f); f.ack(); await promise;
  promise = byClass(f.render('renderReviewUndo', f.S.review), 'review-undo').fire();
  f.external({ srs: { 'word:学校': { ...f.S.srs['word:学校'], reps: 90 } } }); const before = f.durable();
  f.ack(); await promise; assert.deepEqual(f.durable(), before); assert.equal(f.S.review.ix, 1);

  // Exercise the store's decline path as well as the delayed acknowledgement above.
  for (const rest of [false, true]) for (const english of [false, true]) {
    const f = fixture(), rv = f.S.review, key = 'word:学校';
    const pending = grade(f); f.ack(); assert.equal(await pending, true);
    if (rest) rv.history.push({ key: 'suspend', item, queueIndex: rv.ix, afterSuspended: 100 });
    const history = clone(rv.history), notices = [], errors = [];
    const latest = f.durable();
    if (rest) latest.suspended[key] = 200;
    else latest.srs[key].reps += 1;
    const before = clone(latest);
    let writes = 0;
    Object.assign(f.c, {
      tx: (ja, en) => english ? en : ja,
      showReaderToast: message => notices.push(message),
      recordFailure: reason => errors.push(reason), safelySyncStoreAlert() {},
      DEFAULT_LEARNER_RECORD: {}, publishedRecord: f.durable(),
      recordApp: { async write(produce) {
        const { patch } = produce(latest);
        writes += 1; Object.assign(latest, patch);
        return { status: 'active', replayUiEffects: true };
      } },
    });
    vm.runInContext(liftCorridor(source, ['commitStorePatch', 'commitStorePatchOutcome']), f.c);
    const undo = byClass(f.render('renderReviewUndo', rv), 'review-undo');
    assert.equal(await undo.fire(), false);
    assert.equal(writes, 0);
    assert.deepEqual(latest, before);
    assert.deepEqual(clone(rv.history), history);
    assert.equal(rv.ix, 1);
    assert.deepEqual(errors, []);
    assert.equal(notices.length, 1);
    assert.match(notices[0], english ? (rest ? /changed/ : /newer answer/) : (rest ? /変わ/ : /新しい答え/));
    assert.match(notices[0], /^[^。.!?]+[。.]$/u);
  }
});
await check('acknowledged-grade-disposes-question-view-and-clears-transient-response-state', async () => {
  const f = fixture(); const rv = f.S.review;
  Object.assign(rv, { questionAttemptId: 'previous-question-response', questionError: 'previous error',
    questionSourceAttempted: true, questionSourceChecking: true, questionSourceAvailable: true });
  let disposed = 0;
  const owner = { rv, view: { dispose: () => { disposed += 1; } } };
  f.c.assessmentQuestionReviewOwner = owner;
  let promise = grade(f);
  assert.equal(disposed, 0); assert.equal(rv.questionAttemptId, 'previous-question-response');
  f.ack(false); assert.equal(await promise, false);
  assert.equal(disposed, 0); assert.equal(f.c.assessmentQuestionReviewOwner, owner);
  assert.equal(rv.questionSourceAvailable, true);
  promise = grade(f); f.ack(); assert.equal(await promise, true);
  assert.equal(disposed, 1); assert.equal(f.c.assessmentQuestionReviewOwner, null);
  assert.equal(rv.questionAttemptId, null); assert.equal(rv.questionError, '');
  assert.equal(rv.questionSourceAttempted, false); assert.equal(rv.questionSourceChecking, false);
  assert.equal(rv.questionSourceAvailable, false);
});
await check('undo-after-ungraded-skip-restores-the-actual-graded-item-and-removes-only-its-reinsertion', async () => {
  const f = fixture(); const rv = f.S.review;
  const skipped = { t: 'word', id: '電話', label: '電話', ts: 100, started: 100 };
  const current = { t: 'word', id: '先生', label: '先生', ts: 100, started: 100 };
  rv.queue = [item, skipped, current]; rv.declared = 0;
  let promise = grade(f); f.ack(); assert.equal(await promise, true);
  assert.equal(rv.history[0].item, item); assert.equal(rv.history[0].queueIndex, 0);
  assert.equal(rv.history[0].reinserted, item); assert.deepEqual(rv.queue, [item, skipped, current, item]);
  // Skip advances the cursor without minting a grade or a history entry.
  rv.ix = 2;
  promise = byClass(f.render('renderReviewUndo', rv), 'review-undo').fire();
  f.ack(); assert.equal(await promise, true);
  assert.equal(rv.ix, 0); assert.equal(rv.history.length, 0); assert.equal(rv.done.again, 0);
  assert.deepEqual(rv.queue, [item, skipped, current]);
  assert.equal(f.S.srs['word:学校'], undefined); assert.equal(f.S.revlog.length, 2);
  assert.deepEqual(f.S.revlog[1].slice(1), ['word:学校', 0, 0]);
  assert.equal(f.S.stats['2026-09-10'].n, 0); assert.equal(f.S.stats['2026-09-10'].nnew, 0);
});
await check('timed-practice-short-step-records-only-the-first-scheduled-grade', async () => {
  const f = fixture({ focus: { mode: 'due' } });
  const rv = f.S.review;
  const undo = () => byClass(f.render('renderReviewUndo', rv), 'review-undo').fire();
  let pending = grade(f, { key: 'again', rating: fsrsApi.Rating.Again });
  f.ack(); assert.equal(await pending, true);
  assert.equal(rv.queue.length, 2);
  const scheduled = f.durable();
  rv.revealed = true;
  pending = byClass(f.render('renderReview'), 'g-easy').fire();
  f.ack(); await pending;
  assert.deepEqual(f.S.revlog, scheduled.revlog);
  assert.deepEqual(f.S.srs, scheduled.srs);
  assert.deepEqual(f.S.stats, scheduled.stats);
  assert.equal(f.S.obslog.length, 1, 'the bound practice answer commits one observation');
  assert.deepEqual(f.S.obslog[0].slice(1), ['dojo', 'word:学校', 4, 'due']);
  pending = undo(); f.ack(); assert.equal(await pending, true);
  assert.deepEqual(f.S.revlog, scheduled.revlog);
  assert.deepEqual(f.S.obslog[1].slice(1), ['dojo', 'word:学校', 0]);
  pending = undo(); f.ack(); assert.equal(await pending, true);
  assert.deepEqual(rv.queue, [item]);
  assert.equal(rv.ix, 0);
  assert.deepEqual(f.S.srs, {});
  assert.deepEqual(f.S.revlog[1].slice(1), ['word:学校', 0, 0]);
});
await check('dojo-evidence-waits-for-ack-and-never-creates-schedule-state', async () => {
  const f = fixture(); const before = f.durable();
  const promise = f.c.commitDrillGrade({ rv: f.S.review, item, next: { state: 2, scheduled_days: 1 }, key: 'good', skey: 'word:学校', rating: 3, mode: 'kanji', now: new Date() });
  assert.equal(f.S.review.ix, 0); f.ack(); assert.equal(await promise, true);
  assert.equal(f.S.obslog.length, 1); assert.deepEqual(f.S.srs, before.srs); assert.deepEqual(f.S.revlog, before.revlog); assert.deepEqual(f.S.stats, before.stats);
});
await check('show-answer-turns-the-card-without-a-write-and-ignores-a-second-press', async () => {
  const f = fixture(); f.S.review.revealed = false; f.S.review.declared = null; const before = f.durable();
  const main = f.render('renderReview'); const reveal = byId(main, 'reveal');
  await reveal.fire(); await reveal.fire();
  assert.equal(f.queue.length, 0); assert.equal(f.S.review.revealed, true); assert.equal(f.S.review.declared, null);
  assert.deepEqual(f.S.obslog, before.obslog);
});
/* D23 · the saved word answer at the rendered review face. The answer shown is the card's
 * saved answer; an unavailable one shows the honest face and grades nothing. An answer that
 * changed after it was shown refuses both grade producers and asks for a fresh look.
 * These rendered-face tests start unbound (fixture bind: false), so the binding they inspect is
 * the one the actual renderReview made on the real session. Controls RB (the renderer binds a
 * copy of the session) and C6b (the UI answer check removed) run through `--control <name>`;
 * test-word-saved-answer.mjs --controls adjudicates them against this receipt. */
const wordSession = (row) => ({ queue: [row], ix: 0, revealed: true, declared: 1, done: { again: 0, hard: 0, good: 0, easy: 0 }, history: [] });
const MEKURU_SOURCE = { release: '3.6.2+20260803141815', archiveSha256: '1806d2817215ebe7ded997c8dac4831a3335d83ed12f321ac869a97e745d3a5c' };
const MEKURU = { r: 'めくる', m: ['to turn over', 'to turn (pages)', 'to leaf through (a book, etc.)', 'to tear off'], seq: '1257810', k: ['捲'],
  selection: { v: 1, seq: '1257810', r: 'めくる', head: '捲る', src: MEKURU_SOURCE } };
const mekuruRow = () => ({ t: 'word', id: '捲る', label: '捲る', ts: 100, started: 100, entrySeq: '1257810', cueReading: 'めくる' });
const wordGrade = (f, rv, drill) => drill
  ? f.c.commitDrillGrade({ rv, item: rv.queue[0], next: { state: 2, scheduled_days: 1 }, key: 'good', skey: 'word:' + rv.queue[0].id, rating: 3, mode: 'due', now: new Date('2026-09-10T10:00:00Z') })
  : f.c.commitStandardGrade({ rv, item: rv.queue[0], key: 'good', skey: 'word:' + rv.queue[0].id, rating: fsrsApi.Rating.Good, now: new Date('2026-09-10T10:00:00Z'), day: '2026-09-10' });
await check('word-review-render-fixture-starts-unbound', async () => {
  const row = mekuruRow();
  const unbound = fixture({ taken: [row], deepWords: { 捲る: MEKURU }, review: wordSession(row) }, { bind: false });
  assert.equal(unbound.S.review.presented, undefined, 'a rendered-face test starts with no presentation binding');
  const prebound = fixture({ taken: [row], deepWords: { 捲る: MEKURU }, review: wordSession(row) });
  assert.equal(prebound.S.review.presented?.item, row, 'a grade-seam fixture binds its revealed card');
});
await check('word-review-shows-and-binds-its-saved-answer', async () => {
  const row = mekuruRow();
  const f = fixture({ taken: [row], deepWords: { 捲る: MEKURU }, review: wordSession(row) }, { bind: false });
  assert.equal(f.S.review.presented, undefined);
  const main = f.render('renderReview');
  assert.equal(byClass(main, 'review-reading').textContent, 'めくる');
  assert.equal(byClass(main, 'review-sense-primary').textContent, 'to turn over');
  assert(find(main, (node) => node.className === 'grade-row'), 'an available answer can be graded');
  assert.equal(f.S.review.presented?.item, row, 'the actual renderer bound the real session');
  assert.equal(f.S.review.presented.ix, 0);
  const promise = wordGrade(f, f.S.review, false); f.ack(); assert.equal(await promise, true);
  assert.equal(f.S.revlog.length, 1); assert.equal(f.S.revlog[0][1], 'word:捲る');
});
await check('word-review-unavailable-face-refuses-grades-and-writes-nothing', async () => {
  const row = mekuruRow();   // H04: an explicit row whose snapshot is missing
  const f = fixture({ taken: [row], deepWords: {}, review: wordSession(row) }, { bind: false });
  assert.equal(f.S.review.presented, undefined);
  const before = f.durable();
  const main = f.render('renderReview');
  assert.equal(byId(main, 'review-answer-unavailable').dataset.reason, 'snapshot-missing');
  assert.equal(find(main, (node) => node.className === 'grade-row'), undefined, 'no grade seals for an unavailable answer');
  byId(main, 'review-unavailable-next').fire();
  assert.equal(f.queue.length, 0); assert.deepEqual(f.durable(), before); assert.equal(f.S.review.ix, 1);
  for (const drill of [false, true]) {
    const rv = wordSession(row); rv.presented = { item: row, ix: 0, key: 'forged' };
    f.S.review = rv;
    const promise = wordGrade(f, rv, drill);
    assert.equal(f.stage().error?.code, 'word-answer-unavailable', drill ? 'drill producer' : 'standard producer');
    f.ack(); assert.equal(await promise, false); assert.deepEqual(f.durable(), before);
  }
});
await check('word-review-changed-answer-refuses-both-producers-and-asks-for-a-fresh-look', async () => {
  for (const drill of [false, true]) {
    const pound = { t: 'word', id: 'ポンド', label: 'ポンド', ts: 100, started: 100, entrySeq: '1126030', cueReading: 'ポンド' };
    const f = fixture({ taken: [pound], deepWords: { ポンド: { seq: '1126030', r: 'ポンド', m: ['pound (unit of weight)', 'pound (currency)'] } },
      review: wordSession(pound), focus: drill ? { mode: 'due' } : null }, { bind: false });
    assert.equal(f.S.review.presented, undefined);
    f.render('renderReview');   // shows A and binds it
    assert.equal(f.S.review.presented?.item, pound, 'the actual renderer bound the real session');
    f.external({ taken: [{ ...pound, entrySeq: '2855351' }], deepWords: { ポンド: { seq: '2855351', r: 'ポンド', m: ['pond'] } } });
    const before = f.durable(); const rv = f.S.review;
    const promise = wordGrade(f, rv, drill);
    assert.equal(f.stage().error?.code, 'word-answer-changed', drill ? 'drill producer' : 'standard producer');
    f.ack(); assert.equal(await promise, false);
    assert.deepEqual(f.durable(), before, 'refused against latest B: nothing written, B kept');
    assert.equal(rv.ix, 0); assert.equal(rv.declared, 1);
    const again = byId(f.render('renderReview'), 'review-answer-again');
    again.fire();
    assert.equal(rv.revealed, false); assert.equal(rv.declared, null); assert.equal(rv.presented, null);
  }
});
await check('quiz-answer-next-and-close-use-only-acknowledged-run-and-ignore-stale-buttons', async () => {
  const f = fixture({ view: 'aiquiz', aiQuiz: quiz() }); const before = f.durable();
  let option = byClass(f.render('renderAiQuiz'), 'lesson-option'); let promise = option.fire();
  await option.fire(); assert.equal(f.queue.length, 1); assert.equal(f.S.aiQuiz.picked, null);
  f.ack(false); await promise; assert.deepEqual(f.durable(), before);
  option = byClass(f.render('renderAiQuiz'), 'lesson-option'); promise = option.fire(); f.ack(); await promise;
  assert.equal(f.S.aiQuiz.correct, 1); assert.equal(f.S.aiQuiz.picked, 0);
  promise = option.fire(); f.ack(); await promise; assert.equal(f.S.aiQuiz.correct, 1);
  promise = byId(f.render('renderAiQuiz'), 'aiq-next').fire(); f.ack(false); await promise; assert.equal(f.S.aiQuiz.ix, 0);
  f.external({ aiQuiz: { ...f.S.aiQuiz, ix: 3 } }); promise = byId(f.render('renderAiQuiz'), 'aiq-close').fire();
  f.ack(false); await promise; assert.equal(f.S.view, 'aiquiz'); assert(f.S.aiQuiz);
});
await check('lesson-completion-atomically-files-score-and-evidence-after-ack', async () => {
  const lesson = { id: 'N5-1', kind: 'word', words: ['学校'], ix: 0, phase: 'quiz', picked: 'school', choices: { right: 'school', opts: ['school', 'other'] }, correct: 1 };
  const f = fixture({ view: 'lessons', lessonRun: lesson }); const before = f.durable();
  let promise = byId(f.render('renderLessons'), 'lesson-next').fire();
  assert.equal(lesson.phase, 'quiz'); f.ack(false); await promise; assert.deepEqual(f.durable(), before); assert.equal(lesson.phase, 'quiz');
  promise = byId(f.render('renderLessons'), 'lesson-next').fire(); f.external({ obslog: [[100, 'other', 'word:other', 1]] });
  f.ack(); await promise; assert.equal(lesson.phase, 'end'); assert.equal(f.S.lessonsDone['N5-1'].score, 1);
  assert.equal(f.S.obslog.length, 2); assert.deepEqual(f.S.taken, before.taken); assert.deepEqual(f.S.srs, before.srs);
});
await check('explicit-enrollment-batch-is-one-save-deduplicated-and-keeps-deep-word-provenance', async () => {
  const f = fixture(); const nodes = [{ t: 'word', id: '学校' }, { t: 'word', id: '電話' }, { t: 'word', id: '電話' }];
  let promise = f.c.commitLearningEnrollment('synthetic-batch', nodes, () => true);
  assert.equal(await f.c.commitLearningEnrollment('synthetic-batch', nodes, () => true), false);
  assert.equal(f.queue.length, 1); assert.equal(f.S.taken.length, 1); f.ack(false); await promise; assert.equal(f.S.taken.length, 1);
  promise = f.c.commitLearningEnrollment('synthetic-batch', nodes, () => true); f.ack(); await promise;
  assert.equal(f.S.taken.length, 2); assert.equal(f.S.deepWords['電話'].seq, 'synthetic-電話'); assert.equal(f.S.taken[1].entrySeq, 'synthetic-電話');
});
await check('probe-mint-and-evidence-wait-together-and-double-input-cannot-mint-twice', async () => {
  const word = { w: '電話', r: 'でんわ', m: ['telephone'], rt: '音', band: '10' };
  const probe = { queue: [word], ix: 0, revealed: true, right: 0, missed: [], minted: 0 };
  const f = fixture({ view: 'probe', probe }); const before = f.durable();
  const wrong = byClass(f.render('renderProbe'), 'g-again'); let promise = wrong.fire(); await wrong.fire();
  assert.equal(f.queue.length, 1); assert.equal(probe.ix, 0); f.ack(false); await promise; assert.deepEqual(f.durable(), before);
  promise = byClass(f.render('renderProbe'), 'g-again').fire(); f.ack(); await promise;
  assert.equal(probe.ix, 1); assert.equal(probe.minted, 1); assert.equal(f.S.taken.length, 2); assert.equal(f.S.obslog[0][4], 1);
  assert(Number.isFinite(f.S.taken.find((row) => row.id === word.w)?.started), 'The missed word is a card at once');
  assert.deepEqual(f.S.srs, before.srs); assert.deepEqual(f.S.revlog, before.revlog);
});
await check('preference-step-merges-latest-pacing-without-publishing-unacknowledged-value', async () => {
  const f = fixture({ view: 'tray', srsPrefsOpen: true });
  const plus = find(f.render('renderSrsPrefs'), (node) => node.dataset?.prefUp === 'newPerDay'); assert(plus);
  const promise = plus.fire(); await plus.fire(); assert.equal(f.queue.length, 1); assert.equal(f.S.srsPrefs.newPerDay, 20);
  f.external({ srsPrefs: { newPerDay: 25, reviewLimit: 50 } }); f.ack(); await promise;
  assert.equal(f.S.srsPrefs.newPerDay, 30); assert.equal(f.S.srsPrefs.reviewLimit, 50);
});

await check('pace-panel-offers-three-presets-and-names-a-hand-set-schedule-custom', async () => {
  const find_all = (node, predicate, out = []) => { if (predicate(node)) out.push(node); node.children?.forEach((child) => find_all(child, predicate, out)); return out; };
  let f = fixture({ view: 'tray', srsPrefsOpen: true, srsPrefs: { newPerDay: 20 } });
  let root = f.render('renderSrsPrefs');
  const presets = find_all(root, (node) => node.dataset?.preset);
  assert.deepEqual(presets.map((node) => node.dataset.preset), ['gentle', 'standard', 'hardcore']);
  assert.equal(byId(root, 'srs-preset-now').textContent, 'now — Standard');
  assert.equal(find(root, (node) => node.dataset?.prefVal === 'reviewsPerDay').textContent, '200');
  assert.equal(find(root, (node) => node.dataset?.prefVal === 'pauseEvery').textContent, 'off');
  f = fixture({ view: 'tray', srsPrefsOpen: true, srsPrefs: { newPerDay: 35, preset: 'custom:hardcore', reviewsPerDay: 9999 } });
  root = f.render('renderSrsPrefs');
  assert.equal(byId(root, 'srs-preset-now').textContent, 'now — Custom (from Hardcore)');
  assert.equal(find(root, (node) => node.dataset?.prefVal === 'reviewsPerDay').textContent, 'no cap');
  assert(find(root, (node) => node.dataset?.prefUp === 'reviewsPerDay').disabled, 'no cap is the top of the ladder');
  const plus = find(root, (node) => node.dataset?.prefUp === 'newPerDay');
  const promise = plus.fire(); f.ack(); await promise;
  assert.deepEqual({ ...f.S.srsPrefs }, { newPerDay: 40, preset: 'custom:hardcore', reviewsPerDay: 9999 });
});

/* Opt-in generated handler histories. Storage is deliberately a small controlled
 * acknowledgment model: a saved root is not a native IndexedDB durability proof.
 * Start/disclosure/clock/external changes are fixture commands; grade, drill and
 * undo invoke the actual AST-selected handlers above. The oracle does not invoke
 * a scheduler or production handler to calculate its expectations. */
async function propertyChecks() {
  const integerOption = (flag, fallback, min, max) => {
    const positions = process.argv.flatMap((value, i) => value === flag ? [i] : []);
    assert(positions.length <= 1, 'Supply ' + flag + ' at most once');
    const text = positions.length ? process.argv[positions[0] + 1] : String(fallback);
    assert(/^(?:0x[0-9a-f]+|\d+)$/iu.test(text || ''), flag + ' needs an unsigned integer');
    const value = Number(text);
    assert(Number.isSafeInteger(value) && value >= min && value <= max, flag + ' out of bounds');
    return value;
  };
  const seed = integerOption('--seed', 0x51ee7, 0, 0xffffffff);
  const runs = integerOption('--runs', 1000, 1, 100000);
  const onlyHistory = process.argv.includes('--history') ? integerOption('--history', 0, 0, 1000000) : null;
  assert(onlyHistory === null || runs === 1, 'Replay one history with --runs 1 --history N');
  const hash = (text) => createHash('sha256').update(text).digest('hex');
  const same = (actual, expected, label) => assert.deepEqual(ordered(clone(actual)), ordered(clone(expected)), label);
  const items = [clone(item), { t: 'kanji', id: '学', label: '学', ts: 100, started: 100 }];
  const keyOf = (value) => value.t + ':' + value.id;
  const fixedStart = Date.parse('2026-09-10T10:00:00Z');
  // a mature review card that is DUE at the fixed start (due the day before, after a 12-day interval): since 10-19 the
  // producer refuses an early review (srs-core's gate), and the model below says so independently
  const mature = () => ({ due: '2026-09-09T10:00:00.000Z', last_review: '2026-08-28T10:00:00.000Z',
    state: 2, stability: 12, difficulty: 5, elapsed_days: 2, scheduled_days: 12, learning_steps: 0, reps: 4, lapses: 1 });
  const scope = 'Generated word and dictionary-backed kanji grade/dojo/undo handler contracts with frozen synthetic roots, default unfitted FSRS weights, fixed clock and controlled save acknowledgments. Resume serializes these modeled roots into a fresh fixture. No browser/native durability, native lost-ack recovery, fitted-weight initialization, retained dictionary provenance, sentence/question source contract, or undo initiated after reload claim.';
  const counters = {};
  let countEnabled = true;
  const count = (name) => { if (countEnabled) counters[name] = (counters[name] || 0) + 1; };
  const report = { format: 'kairo-learning-handler-properties', version: 1, scope, seed, requestedHistories: runs,
    replayHistory: onlyHistory, minimumCommands: 12, maximumCommands: 64, completedHistories: 0, totalCommands: 0,
    historyLengths: {}, deterministicReplays: 0, sourceSha256: hash(source), selectedProgramSha256: hash(program), testedDefinitions: [...names],
    verifierSha256: hash(readFileSync(fileURLToPath(import.meta.url))),
    schedulerSha256: hash(readFileSync(resolve(root, 'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs'))),
    counters, negativeControls: [], failures: [], pass: false };
  const receiptFile = resolve(out, 'learning-properties.json');
  const saveReport = () => writeFileSync(receiptFile, JSON.stringify(report, null, 2) + '\n');
  const sessionValue = (rv) => clone({ ...rv, pending: undefined });
  const unchanged = (f, before, rv, session, label) => {
    same(f.durable(), before, label + ': saved roots');
    same(sessionValue(rv), session, label + ': session');
  };
  const pendingCount = (f) => assert.equal(f.queue.length, 1, 'One pending intention must queue exactly one save');
  const advancedOnce = (rv, previousIx) => assert.equal(rv.ix, previousIx + 1, 'One acknowledged grade advances the cursor exactly once');
  // An actual handler settles at once when it refuses and on its acknowledgment when it saves. One still open after that
  // is a contract failure, named with its command (the history's trace), never a run left waiting on it: before this
  // bound, a save the model wrongly refused was awaited unacknowledged and node exited on the unsettled await (13)
  // without a receipt.
  const HANDLER_SETTLE_MS = 10000;
  const settled = async (promise, label) => {
    let timer;
    const bound = new Promise((_, fail) => {
      timer = setTimeout(() => fail(new assert.AssertionError({ message: label + ': the actual handler did not settle within ' + HANDLER_SETTLE_MS + ' ms' })), HANDLER_SETTLE_MS);
    });
    try { return await Promise.race([promise, bound]); } finally { clearTimeout(timer); }
  };
  const revokeTarget = (row, key, index) => same(row.slice(1), [key, 0, index], 'Undo targets its original grade row');
  // Deliberately corrupt only oracle inputs, never authored code or live data.
  // Each control must fail at the same assertion used by generated histories.
  const runNegativeControls = () => {
    for (const [name, action, expectedMessage] of [
      ['premature-root-publication', () => unchanged({ durable: () => ({ srs: { unexpected: true } }) }, { srs: {} }, { ix: 0 }, { ix: 0 }, 'before acknowledgment'), /before acknowledgment: saved roots/],
      ['duplicate-pending-write', () => pendingCount({ queue: [{}, {}] }), /One pending intention/],
      ['duplicate-session-advance', () => advancedOnce({ ix: 2 }, 0), /advances the cursor exactly once/],
      ['wrong-revocation-target', () => revokeTarget([fixedStart, 'word:学校', 0, 8], 'word:学校', 7), /original grade row/],
    ]) {
      let caught;
      try { action(); } catch (error) { caught = error; }
      const rejected = caught instanceof assert.AssertionError && expectedMessage.test(caught.message);
      report.negativeControls.push({ name, rejected, assertion: caught?.message?.split('\n')[0] || null });
      if (!rejected) {
        const error = new Error(name + ' must trip its intended assertion');
        error.propertyFailure = { negativeControl: name, reason: error.stack, observedError: caught?.stack || null };
        throw error;
      }
    }
  };
  const rngFor = (value) => {
    let state = value >>> 0;
    return (limit) => {
      state = (state + 0x6d2b79f5) >>> 0;
      let mixed = Math.imul(state ^ (state >>> 15), state | 1);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
      return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
    };
  };
  const scenarioNames = ['grade', 'reject-retry', 'undo-reject-retry', 'undo-conflict', 'replace-before-stage',
    'replace-after-stage', 'epoch-loss', 'stale-enrollment', 'disclosure-guard', 'concurrent-merge',
    'dojo-existing', 'kanji-unavailable', 'committed-lost-ack', 'ownership-after-publication', 'two-grade-two-undo', 'backward-step'];
  const commandsFor = (historyIndex, historySeed) => {
    const random = rngFor(historySeed);
    const commands = [];
    const episodes = 2 + random(4);
    for (let episode = 0; episode < episodes; episode += 1) {
      const kind = episode === 0 ? historyIndex % scenarioNames.length : episode === 1 ? 0 : random(scenarioNames.length);
      const rating = 1 + random(4);
      // srs-core refuses a grade before its due: the episode every history grades in (the second) and the cases built on a
      // saved grade (an undo, a lost acknowledgment, ownership after publication, two grades, the backward step) walk the
      // clock on, forward only, to their card's due; the others keep the refusals earlier backward moves bring
      const toDue = episode === 1 || ['undo-reject-retry', 'undo-conflict', 'committed-lost-ack', 'ownership-after-publication',
        'two-grade-two-undo', 'backward-step'].includes(scenarioNames[kind]);
      const start = { op: 'start', type: kind === 11 ? 1 : random(2), dojo: kind === 10,
        declared: random(4) === 0 ? 0 : 1, shift: [-172800000, 0, 60000, 86400000][random(4)], toDue };
      const gradeCommand = { op: 'grade', rating };
      const ok = { op: 'ack', save: true };
      const stage = { op: 'stage' };
      let part;
      switch (scenarioNames[kind]) {
        case 'reject-retry': part = [start, gradeCommand, { op: 'duplicate' }, stage, { op: 'ack', save: false }, gradeCommand, stage, ok]; break;
        case 'undo-reject-retry': part = [start, gradeCommand, { op: 'duplicate' }, stage, ok, { op: 'undo' }, { op: 'duplicate' }, stage,
          { op: 'ack', save: false }, { op: 'undo' }, stage, ok]; break;
        case 'undo-conflict': part = [start, gradeCommand, stage, ok, { op: 'undo' }, { op: 'external', kind: 'target' }, stage, ok]; break;
        case 'replace-before-stage': part = [start, gradeCommand, { op: 'replace' }, stage, ok]; break;
        case 'replace-after-stage': part = [start, gradeCommand, stage, { op: 'replace' }, ok]; break;
        case 'epoch-loss': part = [start, gradeCommand, stage, { op: 'epoch' }, ok]; break;
        case 'stale-enrollment': {
          const enrollment = random(2) ? 'suspend' : 'remove';
          part = [start, gradeCommand, { op: 'external', kind: enrollment }, stage, ok, { op: 'external', kind: 'enroll' }]; break;
        }
        // the answer's face is the guard (35f8b940, 2026-09-28: Show answer replaced the 思い出した/まだ declaration): a
        // face-down card refuses a grade whether a declaration stands or not, and a shown card is graded with none
        case 'disclosure-guard': part = [start, { op: 'disclosure', revealed: false, declared: 1 }, gradeCommand,
          { op: 'disclosure', revealed: false, declared: null }, gradeCommand, { op: 'disclosure', revealed: true, declared: null }, gradeCommand, stage, ok]; break;
        case 'concurrent-merge': part = [start, gradeCommand, { op: 'external', kind: 'unrelated' }, { op: 'external', kind: 'target' }, stage, ok]; break;
        case 'dojo-existing': part = [start, { op: 'external', kind: 'mature' }, gradeCommand, { op: 'duplicate' }, stage, ok, { op: 'undo' }, stage, ok]; break;
        case 'kanji-unavailable': part = [start, { op: 'dictionary', available: false }, gradeCommand, stage, ok,
          { op: 'dictionary', available: true }, gradeCommand, stage, ok]; break;
        case 'committed-lost-ack': part = [start, gradeCommand, { op: 'duplicate' }, stage, { op: 'ack', save: true, lostAck: true }]; break;
        case 'ownership-after-publication': part = [start, gradeCommand, { op: 'duplicate' }, stage, { op: 'ack', save: true, loseOwnershipAfterPublish: true }]; break;
        case 'two-grade-two-undo': part = [start, { op: 'grade', rating: 1 }, stage, ok,
          { op: 'clock', shift: 86400000, toDue: true }, { op: 'disclosure', revealed: true, declared: 1 }, gradeCommand, stage, ok,
          { op: 'undo' }, stage, ok, { op: 'undo' }, stage, ok]; break;
        // the device clock set back a few minutes: Again puts the card in a short step, which the due gate serves within the
        // 20-minute learn-ahead limit, and the grade is anchored at the last review (the clamp), never before it
        case 'backward-step': part = [start, { op: 'grade', rating: 1 }, stage, ok, { ...start, shift: -300000, toDue: false }, gradeCommand, stage, ok]; break;
        default: part = [start, gradeCommand, { op: 'duplicate' }, stage, ok];
      }
      part.push({ op: 'resume' });
      // Two complete episodes always fit and always contain at least 12 commands.
      // Longer histories stop at a completed episode, never discard an in-flight save.
      if (commands.length + part.length > 64) break;
      commands.push(...part.map((command) => ({ ...command, scenario: scenarioNames[kind] })));
    }
    assert(commands.length >= 12 && commands.length <= 64);
    return commands;
  };
  // the due rule, modeled on its own (not by calling srs-core): a card never answered may be graded; a learning or
  // relearning step when due within the 20-minute learn-ahead limit; a review card when it falls due by the end of today
  const gradeableNow = (rec, nowMs) => {
    if (!rec || rec.state === 0) return true;
    const due = Date.parse(rec.due);
    if (rec.state === 1 || rec.state === 3) return due <= nowMs + 20 * 60000;
    const end = new Date(nowMs); end.setHours(23, 59, 59, 999);
    return due <= end.getTime();
  };
  const runHistory = async (historyIndex, historySeed, commands) => {
    let now = fixedStart;
    class FixedDate extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
    const initial = { taken: clone(items), srs: historySeed & 1 ? { [keyOf(items[0])]: mature(), [keyOf(items[1])]: mature() } : {},
      deepWords: { unrelated: { keep: historySeed } }, obslog: [], revlog: [], stats: {} };
    let f = fixture(initial, { Date: FixedDate, kanji: { 学: { m: 'synthetic learning' } } });
    let target = items[0], pending = null, lastSaved = null, lastPostCommitOwnershipLoss = false, rejectedGrade = false, acceptedGrades = 0;
    let sessionEntries = new WeakMap([[f.S.review, []]]);
    let sessionUndos = new WeakMap();
    const trace = [];
    const newSession = (dojo = false) => {
      const other = items.find((value) => keyOf(value) !== keyOf(target));
      const rv = { queue: [clone(target), clone(other)],
        ix: 0, revealed: true, declared: 1, done: { again: 0, hard: 0, good: 0, easy: 0 }, history: [] };
      f.S.review = rv; f.S.focus = dojo ? { mode: 'kanji' } : null; sessionEntries.set(rv, []);
      sessionUndos.set(rv, { count: 0, reinserted: false, days: new Set() });
      f.c.presentReviewAnswer(rv);
      return rv;
    };
    // srs-core refuses a grade before its due (the model says so at stage): a case that needs its grade saved walks the clock
    // on, forward only, to its card's due
    const walkToDue = (item) => {
      const rec = f.durable().srs[keyOf(item)];
      if (!gradeableNow(rec, now)) { now = Date.parse(rec.due); count('clockMovesToDue'); }
    };
    const attemptGrade = (rating) => {
      const rv = f.S.review, current = rv.queue[rv.ix];
      const key = ['again', 'hard', 'good', 'easy'][rating - 1];
      const args = { rv, item: current, key, skey: keyOf(current), rating, now: new FixedDate(now), day: new FixedDate(now).toISOString().slice(0, 10) };
      return f.S.focus ? f.c.commitDrillGrade({ ...args, next: { state: 2, scheduled_days: 1 }, mode: 'kanji' }) : f.c.commitStandardGrade(args);
    };
    const stagePending = () => {
      assert(pending, 'Stage requires a generated pending intention');
      if (!pending.staged) {
        const before = f.durable();
        pending.before = before;
        const ownsSession = f.S.review === pending.rv && pending.rv.ix === pending.ix && pending.rv.queue[pending.ix] === pending.item;
        const entry = before.taken.find((value) => keyOf(value) === pending.key);
        let valid = ownsSession;
        if (pending.kind === 'grade') valid = valid && (pending.item.t !== 'kanji' || !!f.c.D.kanji[pending.item.id]?.m?.trim()) &&
          (pending.item.t !== 'word' || !!f.c.D.dict[pending.item.id]?.m?.length) &&
          (pending.dojo || (!!entry && (before.srs[pending.key] !== undefined || Number.isFinite(entry.started)) && !before.suspended[pending.key] &&
            gradeableNow(before.srs[pending.key], now)));
        if (pending.kind === 'undo' && !pending.entry.dojo) valid = valid &&
          JSON.stringify(ordered(before.srs[pending.entry.key] ?? null)) === JSON.stringify(ordered(pending.entry.after ?? null));
        pending.valid = !!valid; pending.staged = true;
        const staged = f.stage();
        assert.equal(!!staged.error, !pending.valid, 'Producer accepts exactly the independently modeled preconditions');
        unchanged(f, before, pending.rv, pending.session, 'dequeue before acknowledgment');
      }
    };
    const checkSaved = (p, before, after) => {
      const expected = clone(before);
      if (p.kind === 'grade' && p.dojo) {
        expected.obslog.push([p.at, 'dojo', p.key, p.rating, 'kanji']);
        count('dojoGrades'); if (before.srs[p.key]) count('dojoOnExistingSchedule');
      } else if (p.kind === 'grade') {
        const previous = before.srs[p.key], card = after.srs[p.key];
        assert(card, 'An accepted standard grade creates exactly its schedule');
        for (const field of ['stability', 'difficulty', 'elapsed_days', 'scheduled_days', 'reps', 'lapses'])
          assert(Number.isFinite(card[field]), 'Finite scheduled ' + field);
        assert(card.stability > 0 && card.difficulty >= 1 && card.difficulty <= 10);
        assert([1, 2, 3].includes(card.state));
        assert(card.elapsed_days >= 0 && card.scheduled_days >= 0 && card.lapses >= 0);
        assert.equal(card.reps, (previous?.reps || 0) + 1, 'One intention increments repetitions exactly once');
        const anchor = Math.max(p.at, previous?.last_review ? Date.parse(previous.last_review) : p.at);
        assert.equal(Date.parse(card.last_review), anchor, 'New grade uses the effective monotonic scheduling anchor');
        assert(Number.isFinite(Date.parse(card.due)) && Date.parse(card.due) >= anchor, 'Newly scheduled due never precedes its effective anchor');
        const row = after.revlog[before.revlog.length]; assert(row && row.length === 12, 'One complete grade row');
        same(row.slice(0, 4), [p.at, p.key, p.effectiveRating, previous?.state || 0], 'Raw time, identity, effective grade and prior state');
        assert.equal(row[11], Date.parse(card.due)); assert.equal(row[10], card.scheduled_days);
        assert.equal(row[8], Number(card.stability.toFixed(4))); assert.equal(row[9], Number(card.difficulty.toFixed(4)));
        if (!previous?.last_review) same(row.slice(4, 8), [null, null, null, null], 'First grade has no invented prior memory');
        else {
          assert.equal(row[4], Number(((anchor - Date.parse(previous.last_review)) / 86400000).toFixed(3)));
          assert(row[5] === null || (Number.isFinite(row[5]) && row[5] >= 0 && row[5] <= 1));
          assert.equal(row[6], Number(previous.stability.toFixed(4))); assert.equal(row[7], Number(previous.difficulty.toFixed(4)));
          if (p.at < Date.parse(previous.last_review)) count('backwardAnchoredGrades');
        }
        expected.srs[p.key] = clone(card); // Numeric schedule is validated above, not recomputed with FSRS.
        expected.revlog.push(clone(row)); // Prefix/count and every row field are checked independently.
        const day = expected.stats[p.day] || { n: 0, again: 0 };
        day.n = (day.n || 0) + 1;
        if (p.effectiveRating === 1) day.again = (day.again || 0) + 1;
        if (previous === undefined) day.nnew = (day.nnew || 0) + 1;
        expected.stats[p.day] = day;
        count('standardGrades'); count(p.item.t + 'Grades'); count('rating' + p.effectiveRating);
        if (p.declared === 0) count('notRecalledForcedAgain');
        if (rejectedGrade) { count('explicitGradeRetry'); rejectedGrade = false; }
      } else if (p.entry.dojo) {
        expected.obslog.push([p.at, 'dojo', p.entry.key, 0]); count('dojoUndos');
      } else {
        const entry = p.entry;
        if (entry.previous === undefined) delete expected.srs[entry.key]; else expected.srs[entry.key] = clone(entry.previous);
        expected.revlog.push([p.at, entry.key, 0, entry.logIndex]);
        revokeTarget(after.revlog[before.revlog.length], entry.key, entry.logIndex);
        const day = expected.stats[entry.day]; assert(day, 'A generated undo has its accepted grade counters');
        day.n = Math.max(0, (day.n || 0) - 1);
        if (entry.rating === 1) day.again = Math.max(0, (day.again || 0) - 1);
        if (entry.previous === undefined && day.nnew) day.nnew -= 1;
        count('standardUndos');
      }
      same(after, expected, 'Accepted operation changes only its independently modeled roots and counters');
    };
    try {
      for (let index = 0; index < commands.length; index += 1) {
        const command = commands[index]; trace.push({ index, ...command, beforeTime: now }); count('command:' + command.op);
        switch (command.op) {
          case 'start': {
            assert.equal(pending, null); rejectedGrade = false; target = items[command.type]; now += command.shift;
            if (command.shift < 0) count('backwardClockMoves'); else if (command.shift === 0) count('equalClockMoves');
            if (command.toDue) walkToDue(target);
            const rv = newSession(command.dojo); rv.declared = command.declared; break;
          }
          case 'clock': assert.equal(pending, null); now += command.shift; count('explicitClockMoves');
            if (command.toDue) walkToDue(f.S.review.queue[f.S.review.ix]);
            break;
          case 'disclosure': assert.equal(pending, null); Object.assign(f.S.review, { revealed: command.revealed, declared: command.declared });
            // the rendered face: a revealed card presents (binds) its answer, a face-down one has none
            if (command.revealed) f.c.presentReviewAnswer(f.S.review); else f.S.review.presented = null;
            break;
          case 'dictionary': if (command.available) f.c.D.kanji.学 = { m: 'synthetic learning' }; else delete f.c.D.kanji.学; break;
          case 'grade': {
            assert.equal(pending, null); const rv = f.S.review, before = f.durable(), session = sessionValue(rv);
            // a drill grades as it is asked; a review card once its answer is shown (35f8b940: no declaration is needed;
            // a declared まだ, declared 0, still makes the grade Again)
            const allowed = !!f.S.focus || rv.revealed;
            const promise = attemptGrade(command.rating);
            unchanged(f, before, rv, session, 'grade activation before acknowledgment');
            if (!allowed) {
              assert.equal(f.queue.length, 0, 'A refused grade queues no save');
              assert.equal(await settled(promise, 'refused grade'), false); count('disclosureRejections'); break;
            }
            pendingCount(f);
            const current = rv.queue[rv.ix], dojo = !!f.S.focus;
            const effectiveRating = !dojo && rv.declared === 0 ? 1 : command.rating;
            pending = { kind: 'grade', rv, item: current, ix: rv.ix, key: keyOf(current), dojo, rating: command.rating, effectiveRating,
              gradeKey: ['again', 'hard', 'good', 'easy'][effectiveRating - 1], declared: rv.declared, day: new FixedDate(now).toISOString().slice(0, 10),
              at: now, epoch: f.c.recordEpoch, session, promise };
            break;
          }
          case 'undo': {
            assert.equal(pending, null); const rv = f.S.review, before = f.durable(), session = sessionValue(rv);
            const entry = sessionEntries.get(rv).at(-1); assert(entry, 'Undo requires independently tracked accepted history');
            const promise = byClass(f.render('renderReviewUndo', rv), 'review-undo').fire();
            unchanged(f, before, rv, session, 'undo activation before acknowledgment'); pendingCount(f);
            pending = { kind: 'undo', rv, item: rv.queue[rv.ix], ix: rv.ix, entry, key: entry.key, at: now, epoch: f.c.recordEpoch, session, promise };
            break;
          }
          case 'duplicate': {
            assert(pending); const before = f.durable(), session = sessionValue(pending.rv);
            const value = await settled(pending.kind === 'grade' ? attemptGrade(pending.rating) : byClass(f.render('renderReviewUndo', pending.rv), 'review-undo').fire(),
              'duplicate ' + pending.kind);
            assert.equal(value, false); pendingCount(f); unchanged(f, before, pending.rv, session, 'duplicate pending activation'); count('pendingDuplicates'); break;
          }
          case 'stage': stagePending(); break;
          case 'external': {
            const before = f.durable(), key = keyOf(target); let patch;
            if (command.kind === 'unrelated') {
              patch = { srs: { ...before.srs, 'word:unrelated': mature() }, revlog: [...before.revlog, [now, 'word:unrelated', 3, 2]],
                obslog: [...before.obslog, [now, 'synthetic-external', 'word:unrelated', 1]],
                stats: { ...before.stats, '1999-01-01': { n: historyIndex + 2, again: 1, nnew: 1 } },
                deepWords: { ...before.deepWords, preserved: { historyIndex, index } } }; count('concurrentUnrelatedChanges');
            } else if (command.kind === 'target' || command.kind === 'mature') {
              patch = { srs: { ...before.srs, [key]: command.kind === 'mature' ? mature() : { ...(before.srs[key] || mature()), reps: 90 + index } } };
              if (pending?.kind === 'undo') count('undoConflictsInjected'); else count('concurrentTargetChanges');
            } else if (command.kind === 'remove') patch = { taken: before.taken.filter((value) => keyOf(value) !== key) };
            else if (command.kind === 'suspend') patch = { suspended: { ...before.suspended, [key]: now } };
            else if (command.kind === 'enroll') {
              const suspended = { ...before.suspended }; delete suspended[key];
              patch = { taken: [...before.taken.filter((value) => keyOf(value) !== key), clone(target)], suspended };
            } else assert.fail('Unknown generated external change');
            f.external(patch); same(f.durable(), { ...before, ...patch }, 'Only explicit fixture external changes publish'); break;
          }
          case 'replace': assert(pending); newSession(false); count('sessionReplacements'); break;
          case 'epoch': assert(pending); f.c.recordEpoch += 1; count('ownershipChanges'); break;
          case 'ack': {
            stagePending(); const p = pending, before = f.durable(), replacement = f.S.review !== p.rv ? sessionValue(f.S.review) : null;
            const saved = command.save && p.valid && p.epoch === f.c.recordEpoch;
            const advance = saved && !command.lostAck && !command.loseOwnershipAfterPublish && f.S.review === p.rv;
            let publishedBeforeOwnershipLoss = null;
            if (command.loseOwnershipAfterPublish) assert(saved, 'The postcommit ownership case must first save under its original owner');
            f.ack(command.save, { acknowledge: !command.lostAck, afterPublish: command.loseOwnershipAfterPublish ? () => {
              publishedBeforeOwnershipLoss = f.durable();
              assert.notDeepEqual(publishedBeforeOwnershipLoss, before, 'Complete saved grade roots exist before ownership changes');
              same(sessionValue(p.rv), p.session, 'Publication alone does not resume or advance the awaiting handler');
              assert.equal(f.c.recordEpoch, p.epoch, 'Original owner still holds the publication boundary');
              f.c.recordEpoch += 1;
              trace.at(-1).publicationBoundary = { savedBeforeOwnershipLoss: true, oldEpoch: p.epoch, newEpoch: f.c.recordEpoch };
            } : undefined });
            const returned = await settled(p.promise, 'acknowledged ' + p.kind);
            if (command.loseOwnershipAfterPublish) {
              assert(publishedBeforeOwnershipLoss, 'Ownership-loss callback ran only after saved publication');
              same(f.durable(), publishedBeforeOwnershipLoss, 'Ownership loss retains the complete published roots');
              count('postCommitOwnershipLoss');
            }
            assert.equal(returned, !!advance, 'Return value reports acknowledged current-session success, not inferred durability');
            assert.equal(f.queue.length, 0); assert.equal(p.rv.pending, null);
            if (saved) {
              checkSaved(p, before, f.durable()); count('savedOperations');
              if (p.kind === 'grade') acceptedGrades += 1;
            }
            else { same(f.durable(), before, 'Rejected or old-owner save preserves every saved root'); count('rejectedOperations'); }
            if (advance && p.kind === 'grade') {
              advancedOnce(p.rv, p.ix);
              assert.equal(p.rv.history.length, p.session.history.length + 1);
              const done = { ...p.session.done, [p.gradeKey]: p.session.done[p.gradeKey] + 1 }; same(p.rv.done, done, 'One grade increments exactly its sitting counter');
              const card = p.dojo ? { state: 2, scheduled_days: 1 } : f.durable().srs[p.key];
              const reinserted = [1, 3].includes(card.state) && card.scheduled_days < 1;
              same(p.rv.queue, reinserted ? [...p.session.queue, p.item] : p.session.queue, 'Only a short learning step is reinserted once');
              const entry = { key: p.key, previous: before.srs[p.key], after: f.durable().srs[p.key], day: p.day, rating: p.effectiveRating,
                logIndex: before.revlog.length, dojo: p.dojo, ix: p.ix, session: p.session, reinserted };
              sessionEntries.get(p.rv).push(entry);
              if (sessionEntries.get(p.rv).length === 2) count('sameSittingTwoGrades');
              if (!p.dojo) {
                const actualEntry = p.rv.history.at(-1);
                same(actualEntry.prev ?? null, entry.previous ?? null, 'Undo snapshot is the dequeue-time schedule');
                assert.equal(actualEntry.logIx, entry.logIndex);
              }
            } else if (advance) {
              const entry = sessionEntries.get(p.rv).pop(); assert.equal(entry, p.entry);
              assert.equal(p.rv.ix, entry.ix); assert.equal(p.rv.history.length, p.session.history.length - 1);
              same(p.rv.done, entry.session.done, 'Undo restores the independent sitting counter snapshot');
              same(p.rv.queue, entry.session.queue, 'Undo removes only its own short-step reinsertion');
              const undone = sessionUndos.get(p.rv); undone.count += 1;
              undone.reinserted ||= entry.reinserted; undone.days.add(entry.day);
              if (undone.count === 2) {
                count('sameSittingTwoUndos');
                if (undone.reinserted) count('twoUndosWithReinsertion');
                if (undone.days.size === 2) count('twoUndosAcrossDays');
              }
            } else {
              same(sessionValue(p.rv), p.session, 'A failed or superseded acknowledgment never advances the old sitting');
              if (p.kind === 'grade') {
                count('unadvancedGrades');
                if (!saved) { rejectedGrade = true; count('preCommitGradeRejections'); }
              }
              else { count('undoRejections'); if (!p.valid) count('undoConflictRejections'); }
            }
            if (replacement) same(sessionValue(f.S.review), replacement, 'Late save cannot advance replacement sitting');
            if (advance) { assert.equal(p.rv.revealed, false); assert.equal(p.rv.declared, null); }
            if (command.lostAck && saved) count('simulatedCommittedLostAcks');
            lastSaved = saved; lastPostCommitOwnershipLoss = !!command.loseOwnershipAfterPublish; pending = null; break;
          }
          case 'resume': {
            assert.equal(pending, null); assert.equal(f.queue.length, 0); const before = f.durable();
            f = fixture(clone(before), { Date: FixedDate, kanji: { 学: { m: 'synthetic learning' } } });
            sessionEntries = new WeakMap([[f.S.review, []]]); sessionUndos = new WeakMap(); rejectedGrade = false;
            same(f.durable(), before, 'Serialize and resume preserves all modeled saved roots');
            assert.equal(f.S.review.history.length, 0); assert.equal(f.S.review.ix, 0); assert.equal(f.queue.length, 0);
            if (lastSaved === true) count('resumesAfterSave'); else if (lastSaved === false) count('resumesAfterRejection');
            if (lastPostCommitOwnershipLoss) count('resumesAfterPostCommitOwnershipLoss');
            count('resumes'); break;
          }
          default: assert.fail('Unknown generated command: ' + command.op);
        }
      }
      assert.equal(pending, null); assert.equal(f.queue.length, 0);
      assert(acceptedGrades > 0, 'A completed history must exercise an accepted grade, not only no-ops or rejected preconditions');
      return { semanticSha256: hash(JSON.stringify(ordered(f.durable()))), trace };
    } catch (error) {
      error.propertyFailure = { historyIndex, historySeed, failedCommandIndex: trace.length - 1, trace,
        fullCommands: commands, savedRoots: f.durable(), session: sessionValue(f.S.review), reason: error.stack };
      throw error;
    }
  };
  const semanticDigests = [];
  try {
    runNegativeControls();
    for (let offset = 0; offset < runs; offset += 1) {
      const historyIndex = onlyHistory ?? offset;
      const historySeed = (seed ^ Math.imul(historyIndex + 1, 0x9e3779b1)) >>> 0;
      const commands = commandsFor(historyIndex, historySeed);
      const result = await runHistory(historyIndex, historySeed, commands);
      // Replay every scenario twice through the first 30 histories, plus a
      // deterministic sparse sample. This is a separate repeatability check;
      // it is not the reference model and does not inflate coverage counts.
      if (historyIndex < 30 || historyIndex % 97 === 0) {
        countEnabled = false;
        try {
          const replayed = await runHistory(historyIndex, historySeed, commandsFor(historyIndex, historySeed));
          assert.equal(replayed.semanticSha256, result.semanticSha256, 'Identical commands, seed and clock replay to identical modeled roots');
          report.deterministicReplays += 1;
        } finally { countEnabled = true; }
      }
      semanticDigests.push(result.semanticSha256);
      report.completedHistories += 1; report.totalCommands += commands.length;
      report.historyLengths[commands.length] = (report.historyLengths[commands.length] || 0) + 1;
    }
    // The main gate always requests >=1,000 histories. Short runs are explicit
    // diagnostic replays and may not claim the campaign's coverage floor.
    report.coverageFloorApplicable = runs >= 1000 && onlyHistory === null;
    if (report.coverageFloorApplicable) {
      const required = ['standardGrades', 'wordGrades', 'kanjiGrades', 'rating1', 'rating2', 'rating3', 'rating4', 'pendingDuplicates',
        'preCommitGradeRejections', 'explicitGradeRetry', 'standardUndos', 'undoRejections', 'undoConflictRejections', 'resumesAfterSave',
        'resumesAfterRejection', 'backwardClockMoves', 'equalClockMoves', 'backwardAnchoredGrades', 'dojoOnExistingSchedule', 'dojoUndos',
        'disclosureRejections', 'notRecalledForcedAgain', 'concurrentUnrelatedChanges', 'concurrentTargetChanges', 'sessionReplacements',
        'ownershipChanges', 'simulatedCommittedLostAcks', 'postCommitOwnershipLoss', 'resumesAfterPostCommitOwnershipLoss',
        'sameSittingTwoGrades', 'sameSittingTwoUndos', 'twoUndosWithReinsertion', 'twoUndosAcrossDays'];
      report.coverageFloors = Object.fromEntries(required.map((name) => [name, 10]));
      for (const name of required) assert((counters[name] || 0) >= 10, 'Non-vacuity coverage floor: ' + name);
    }
    report.semanticDigest = hash(semanticDigests.join('\n'));
    report.pass = true;
  } catch (error) {
    const failure = error.propertyFailure || { reason: error.stack };
    if (failure.historyIndex !== undefined) failure.replay = 'node prototypes/corridor/tools/verify-learning-record.mjs --property --seed ' + seed + ' --runs 1 --history ' + failure.historyIndex;
    report.failures.push(failure);
    throw error;
  } finally { saveReport(); }
  return report;
}
let properties;
if (propertyMode) await check('generated-learning-handler-histories', async () => { properties = await propertyChecks(); });

/* G4 reference vectors (design/G4-FSRS-REFERENCE.md). Each vector declares a card by the history
 * that produced it and a grade to apply; the expected card comes from an independent reference
 * scheduler built here from the pin file's declared values; the actual card is what the app's own
 * commitStandardGrade stored, running on the scheduler the app's own buildSrsScheduler makes. The
 * reference is the library as published; where Anki's rule differs from it (Hard waits 5½ minutes on the first of
 * 1m 10m and repeats a later step) the vector says so, and tools/srs-anki-parity.test.mjs holds every rule to Anki's own engine.
 * Control: in commitStandardGrade, `[rating]` → `[rating === fsrsApi.Rating.Good ? fsrsApi.Rating.Easy : rating]`
 * (the log still says Good) must fail every Good vector. The local-midnight vector (V6) needs a
 * browser time zone and stays with the browser checks; it is listed as pending, not passed. */
let reference;
async function referenceChecks() {
  const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const pinPath = resolve(site || root, 'data/fsrs-pin.json');
  const pinBytes = readFileSync(pinPath);
  const pin = JSON.parse(pinBytes.toString('utf8'));
  // the receipt is written from finally: an early failure keeps the vectors that ran and the one that failed
  reference = { format: 'kairo-fsrs-reference-vectors', v: 2, pass: false, rows: [],
    identity: { pinSha256: sha(pinBytes), vendorSha256: sha(readFileSync(resolve(root, 'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs'))),
      verifierSha256: sha(readFileSync(fileURLToPath(import.meta.url))), sourceSha256: sha(source), programSha256: sha(program),
      parameterSetId: pin.parameterSetId, pinnedVersion: pin.pinnedVersion },
    pending: ['V6-local-midnight (browser time zone)', 'native boot selection of fitted vs default weights (srsParamsProblem/srsCustom), restart, export/restore — browser witness'],
    controls: ['Good→Easy: in commitStandardGrade, `[rating]` → `[rating === fsrsApi.Rating.Good ? fsrsApi.Rating.Easy : rating]` must fail every Good vector',
      'ignored fitted weights: in buildSrsScheduler, `srsCustom ? fitted.w.slice() : null` → `null` must fail V7a and V7b'] };
  try {
    assert.equal(pin.algorithm, 'FSRS-6'); assert.equal(pin.enableFuzz, false);
    const declared = (w) => fsrsApi.generatorParameters({ w, request_retention: pin.requestRetention,
      maximum_interval: pin.maximumInterval, enable_fuzz: pin.enableFuzz, enable_short_term: pin.enableShortTerm,
      learning_steps: pin.learningSteps, relearning_steps: pin.relearningSteps });
    const R = fsrsApi.Rating, S = fsrsApi.State;
    const at = (iso) => new Date(iso);
    // fitted weights differ in the initial-stability weights (w0–3, used by a new card) AND in a
    // mature-transition weight (w8, recall-stability growth), so both V7 vectors can tell them apart
    const fittedW = pin.w.map((value, i) => (i < 4 ? Number((value * 1.5).toFixed(4)) : i === 8 ? Number((value + 0.3).toFixed(4)) : value));
    const V3 = [[R.Good, '2026-09-01T00:00:00Z'], [R.Good, '2026-09-02T00:00:00Z'], [R.Good, '2026-09-06T00:00:00Z'], [R.Good, '2026-09-13T00:00:00Z']];
    const vectors = [
      ...[R.Again, R.Hard, R.Good, R.Easy].map((rating) => ({ id: `V1-new-${rating}`, history: [], now: '2026-09-25T00:00:00Z', rating, state: S.New,
        ...(rating === R.Hard ? { waitMinutes: 5.5 } : {}) })),
      ...[R.Again, R.Hard, R.Good, R.Easy].map((rating) => ({ id: `V2-learning-${rating}`, history: [[R.Good, '2026-09-25T00:00:00Z']], now: '2026-09-25T00:10:00Z', rating, state: S.Learning,
        ...(rating === R.Hard ? { waitMinutes: 10 } : {}) })),
      // V3/V7b grade the review card on its due date (2026-10-31 on the pin, V5 pins it). Before 10-19 they graded
      // it on 09-25, 36 days early; the app now refuses that (srs-core's gate), and V3-early below proves the refusal.
      ...[R.Again, R.Hard, R.Good, R.Easy].map((rating) => ({ id: `V3-review-${rating}`, history: V3, now: '2026-10-31T00:00:00Z', rating, state: S.Review })),
      ...[R.Again, R.Good].map((rating) => ({ id: `V4-relearning-${rating}`, history: [...V3, [R.Again, '2026-09-25T00:00:00Z']], now: '2026-09-25T00:10:00Z', rating, state: S.Relearning })),
      { id: 'V5-overdue-good', history: V3, now: '2026-11-30T00:00:00Z', rating: R.Good, state: S.Review },
      { id: 'V7a-fitted-new-good', history: [], now: '2026-09-25T00:00:00Z', rating: R.Good, state: S.New, fitted: true },
      // the fitted weights date V3's card 2026-11-17 (the history replayed on them), so V7b grades it then
      { id: 'V7b-fitted-mature-good', history: V3, now: '2026-11-17T00:00:00Z', rating: R.Good, state: S.Review, fitted: true },
      { id: 'V3-early-good', history: V3, now: '2026-09-25T00:00:00Z', rating: R.Good, state: S.Review, refused: true },
    ];
    const stored = (card) => ({ ...card, due: card.due.toISOString(), ...(card.last_review ? { last_review: card.last_review.toISOString() } : {}) });
    for (const vector of vectors) {
      const weights = vector.fitted ? fittedW : pin.w;
      const expectedScheduler = fsrsApi.fsrs(declared(weights));
      let card = fsrsApi.createEmptyCard(at(vector.history[0]?.[1] || vector.now));
      for (const [rating, when] of vector.history) card = expectedScheduler.next(card, at(when), rating).card;
      const row = { id: vector.id, variant: vector.fitted ? 'fitted' : 'default', history: vector.history, now: vector.now, rating: vector.rating,
        before: stored(card), pass: false, mismatch: [] };
      reference.rows.push(row);
      assert.equal(card.state, vector.state, `${vector.id}: the declared card is in the labelled state`);
      if (vector.id === 'V5-overdue-good') {
        // The history, not the vector label, must establish the promised overdue input.
        const overdueDays = (at(vector.now).getTime() - card.due.getTime()) / 86_400_000;
        row.overdue = { due: card.due.toISOString(), gradingTime: at(vector.now).toISOString(),
          expectedDue: '2026-10-31T00:00:00.000Z', expectedDays: 30, actualDays: overdueDays, pass: false };
        assert.equal(row.overdue.due, row.overdue.expectedDue, `${vector.id}: history must produce the pinned due date`);
        assert(overdueDays > 0, `${vector.id}: grading clock must be after the actual due date`);
        assert.equal(overdueDays, row.overdue.expectedDays, `${vector.id}: grading clock must be exactly 30 days overdue`);
        row.overdue.pass = true;
      }
      const expected = expectedScheduler.next(card, at(vector.now), vector.rating).card;
      if (vector.waitMinutes) expected.due = new Date(at(vector.now).getTime() + vector.waitMinutes * 60_000);
      if (vector.fitted) {
        // the fitted vector must be able to fail: default and fitted weights disagree on this exact input
        const otherwise = fsrsApi.fsrs(declared(pin.w)).next(card, at(vector.now), vector.rating).card;
        assert.notEqual(otherwise.stability, expected.stability, `${vector.id}: default and fitted weights must differ here`);
      }
      const f = fixture(vector.history.length ? { srs: { 'word:学校': stored(card) } } : {});
      // the app's own construction of its scheduler from the same pin (and the fitted weights for V7)
      f.c.S.srsPrefs = vector.fitted ? { fsrs: { w: fittedW } } : {};
      f.c.buildSrsScheduler(pin);
      const key = { [R.Again]: 'again', [R.Hard]: 'hard', [R.Good]: 'good', [R.Easy]: 'easy' }[vector.rating];
      const pending = grade(f, { rating: vector.rating, key, now: at(vector.now), day: vector.now.slice(0, 10) });
      f.ack(true);
      if (vector.refused) {
        // a review card 36 days before its due: the app writes no grade and the card keeps its schedule
        assert.equal(await pending, false, `${vector.id}: the app refused an early review`);
        assert.deepEqual(f.durable().srs['word:学校'], row.before, `${vector.id}: the card keeps its schedule`);
        row.refused = true; row.pass = true;
        continue;
      }
      assert.equal(await pending, true, `${vector.id}: the app committed its grade`);
      const actual = f.durable().srs['word:学校'];
      row.expected = stored(expected); row.actual = actual;
      for (const field of ['state', 'reps', 'lapses', 'scheduled_days', 'elapsed_days', 'learning_steps']) {
        if (actual[field] !== expected[field]) row.mismatch.push(`${field} ${actual[field]} ≠ ${expected[field]}`);
      }
      if (actual.due !== expected.due.toISOString()) row.mismatch.push(`due ${actual.due} ≠ ${expected.due.toISOString()}`);
      const expectedLast = expected.last_review ? expected.last_review.toISOString() : undefined;
      if (actual.last_review !== expectedLast) row.mismatch.push(`last_review ${actual.last_review} ≠ ${expectedLast}`);
      for (const field of ['stability', 'difficulty']) {
        if (!(Math.abs(actual[field] - expected[field]) <= 1e-9)) row.mismatch.push(`${field} ${actual[field]} ≠ ${expected[field]}`);
      }
      row.pass = row.mismatch.length === 0;
    }
    reference.pass = reference.rows.length === vectors.length && reference.rows.every((row) => row.pass);
    const failed = reference.rows.filter((row) => !row.pass);
    assert.equal(failed.length, 0, JSON.stringify(failed.map(({ id, mismatch }) => ({ id, mismatch }))));
  } finally {
    writeFileSync(resolve(out, 'learning-reference.json'), JSON.stringify(reference, null, 2) + '\n');
  }
}
if (referenceMode) await check('pinned-fsrs-reference-vectors', referenceChecks);

async function browserChecks() {
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2' };
  const server = createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    response.setHeader('cache-control', 'no-store');
    if (pathname === '/learning-setup') { response.setHeader('content-type', 'text/html'); response.end('<!doctype html><title>Synthetic learning setup</title>'); return; }
    const file = resolve(site, pathname === '/' ? 'index.html' : pathname.slice(1));
    if (!file.startsWith(site + sep) || !existsSync(file) || !statSync(file).isFile()) { response.writeHead(404).end(); return; }
    response.setHeader('content-type', mime[extname(file)] || 'application/octet-stream'); response.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const engines = process.env.KAIRO_BROWSER && process.env.KAIRO_BROWSER !== 'all' ? [process.env.KAIRO_BROWSER] : ['chromium', 'webkit'];
  assert(engines.every((engine) => ['chromium', 'webkit'].includes(engine)));
  const disk = async (page) => JSON.parse(await page.evaluate(async () => {
    const installation = JSON.parse(localStorage.getItem('kairo-local-record-binding-v1'));
    const db = await new Promise((done, fail) => {
      const request = indexedDB.open(installation.databaseName);
      request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error);
    });
    try {
      return await new Promise((done, fail) => {
        const tx = db.transaction('kairo_replication_rows', 'readonly');
        const request = tx.objectStore('kairo_replication_rows').getAll();
        tx.oncomplete = () => {
          const row = request.result.filter((value) => value.kind === 'document').map((value) => JSON.parse(value.text))
            .find((value) => value.collection === 'learner-record' && value.id === 'current');
          done(JSON.stringify(row.value));
        };
        tx.onabort = () => fail(tx.error);
      });
    } finally { db.close(); }
  }));
  const openToday = (page) => page.locator('#tray, #tab-today').click();
  const boot = async (page, aiQuiz = null, entry = 'shelf', taken = null) => {
    await page.goto(origin + '/learning-setup');
    await page.evaluate(async ({ initialQuiz, cards }) => {
      localStorage.setItem('kairo-corridor-v1', JSON.stringify({ v: 1,
        taken: cards || ['学校', '電話', '先生', '時間', '天気'].map((id) => ({ t: 'word', id, label: id, ts: 1700000000000, started: 1700000000000 })),
        aiQuiz: initialQuiz, srs: {}, revlog: [], obslog: [], stats: {}, suspended: {},
        srsPrefs: { newPerDay: 20, reviewLimit: 20 }, futureRoot: { keep: 'synthetic-learning-future' },
      }));
      const db = await new Promise((done, fail) => {
        const request = indexedDB.open('kairo-ai-log', 3);
        request.onupgradeneeded = () => {
          const rows = request.result.createObjectStore('turns', { keyPath: 'id', autoIncrement: true });
          rows.createIndex('logical-id', 'turn.id'); request.result.createObjectStore('imports', { keyPath: 'id' });
        };
        request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error);
      }); db.close();
    }, { initialQuiz: aiQuiz, cards: taken });
    await page.goto(origin + '/index.html?entry=' + entry + '&ui=bi');
    await page.waitForFunction(() => document.body.dataset.ready === '1');
    assert.equal(await page.locator('#store-alert').isVisible(), false, 'Synthetic legacy record migrated without warning');
  };
  const fault = async (page, target) => {
    const before = await disk(page);
    await page.evaluate(({ target, beforeText }) => {
      const installation = JSON.parse(localStorage.getItem('kairo-local-record-binding-v1'));
      const nativePut = globalThis.IDBObjectStore.prototype.put;
      const matched = new WeakSet();
      const state = window.__learningFault = { fired: false, target, nativePut };
      globalThis.IDBObjectStore.prototype.put = function (...args) {
        const request = nativePut.apply(this, args);
        if (state.fired || this.transaction.db.name !== installation.databaseName || this.name !== 'kairo_replication_rows' || args[0]?.kind !== 'document') return request;
        const row = JSON.parse(args[0].text);
        if (row.collection === 'learner-record' && JSON.stringify(row.value[target]) !== beforeText) matched.add(this.transaction);
        if (row.collection === 'kairo:record-host-commands' && matched.has(this.transaction)) {
          state.fired = true;
          throw new DOMException('Synthetic learning quota fault after learner-record put', 'QuotaExceededError');
        }
        return request;
      };
    }, { target, beforeText: JSON.stringify(before[target]) });
    return before;
  };
  const failed = async (page, before, { review = false } = {}) => {
    await page.waitForFunction(() => window.__learningFault?.fired === true);
    if (review) {
      // Review owns the visible reason and reload; its duplicate fixed banner
      // is deliberately hidden by the accepted one-carrier room contract.
      const room = page.locator('.review-unwritable[data-room-state="blocked"]');
      await room.waitFor({ state: 'visible' });
      const why = room.locator('.room-state-why');
      await why.waitFor({ state: 'visible' });
      const reason = await why.textContent();
      assert(reason?.trim(), 'the blocked review states a saving-failure reason');
      assert.equal(reason, await page.locator('#store-alert').getAttribute('data-message'), 'review shows the stored reason');
      const reload = room.getByRole('button', { name: /再読み込み|Reload/ });
      assert.equal(await reload.isVisible(), true, 'the inline reload is visible');
      assert.equal(await reload.isEnabled(), true, 'the inline reload is available');
      const grades = page.locator('.grade-row .grade');
      assert(await grades.count() > 0, 'the current card keeps its grades');
      assert.equal(await grades.evaluateAll(nodes => nodes.every(node => node.disabled)), true, 'saving failure disables every grade');
      assert.equal(await page.locator('#store-alert').isVisible(), false, 'the duplicate fixed banner stays hidden');
      assert.equal(await page.locator('#app main .room-state-why:visible, #store-alert:visible').count(), 1, 'exactly one reason carrier is visible');
    } else await page.locator('#store-alert').waitFor({ state: 'visible' });
    assert.deepEqual(await disk(page), before, 'Native transaction rejection preserved the entire acknowledged learner record');
  };
  const pollDisk = async (page, predicate) => {
    for (let i = 0; i < 100; i += 1) {
      const state = await disk(page); if (predicate(state)) return state;
      await new Promise((done) => setTimeout(done, 25));
    }
    assert.fail('Expected native persisted learner state did not arrive');
  };
  const finishLesson = async (page, reject = false) => {
    await openShelfDoor(page, '#lessons-link'); await page.locator('.lesson-row').first().click();
    let learned = 0;
    while (await page.locator('.lesson-option').count() === 0) {
      assert(learned++ < 12); await page.locator('#lesson-next').click();
    }
    let before;
    for (let index = 0; index < learned; index += 1) {
      await page.locator('.lesson-option').first().click();
      if (reject && index + 1 === learned) before = await fault(page, 'lessonsDone');
      await page.locator('#lesson-next').click();
    }
    return { learned, before };
  };
  try {
    for (const engine of engines) {
      const browser = await ({ chromium, webkit }[engine]).launch(engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH || undefined } : {});
      try {
        const journey = async (name, action) => {
          await check(engine + ': ' + name, async () => {
            const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
            const errors = [];
            await context.route('**/*', (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
            context.setDefaultTimeout(15000);
            const page = await context.newPage(); page.on('pageerror', (error) => errors.push(error.message));
            try { await action(page); assert.deepEqual(errors, [], 'No unhandled browser errors'); }
            finally { await context.close(); }
          });
        };
        await journey('stale-saved-context-preserves-the-card-and-only-an-explicit-grade-advances-it', async (page) => {
          const saved = { t: 'word', id: '学校', label: '学校', ts: 1, started: 1,
            ctx: { p: 'bunki-essay-n2-handwriting', i: 10_000, scope: 'sent' } };
          await boot(page, null, 'shelf', [saved]);
          await openToday(page);
          await page.locator('#review-start').click();
          await page.waitForFunction(async id => {
            const { D } = await import('/corridor.js');
            return D.passages.find(p => p.id === id)?.tokens?.length > 0;
          }, saved.ctx.p);
          await page.locator('#reveal').click();
          assert.equal(await page.locator('.review-front').innerText(), '学校');
          assert.equal(await page.locator('.review-cloze').count(), 0);
          const revealed = await disk(page);
          assert.deepEqual(revealed.srs, {});
          assert.deepEqual(revealed.revlog, []);
          await page.locator('.grade.g-good').click();
          await pollDisk(page, state => state.revlog.length === 1);
          await page.reload();
          await page.waitForFunction(() => document.body.dataset.ready === '1');
          const after = await disk(page);
          assert.deepEqual(after.taken, [saved]);
          assert.equal(after.srs['word:学校'].reps, 1);
          assert.equal(after.revlog.length, 1);
        });
        await journey('return-to-the-saved-inflection-without-writing-a-review', async (page) => {
          // 手で書くということ uses 書く three times in this paragraph. The
          // learner kept the final 書き, not its earlier 書い or 書く.
          const passage = 'bunki-essay-n2-handwriting', index = 119;
          await boot(page, null, 'shelf', [{ t: 'word', id: '書く', label: '書く', ts: 1, started: 1,
            from: { passage, index }, ctx: { p: passage, i: index, scope: 'para' } }]);
          await openToday(page);
          await page.locator('#review-start').click();
          await page.locator('.review-cloze').waitFor();
          const before = await disk(page);
          assert.equal((await page.locator('.review-cloze').innerText()).split('＿＿＿').length - 1, 3);
          await page.locator('#reveal').click();
          await page.locator('.review-cloze .sent-door').click();
          await page.locator('#sent-home').click();
          await page.waitForFunction(index => document.activeElement?.dataset.index === String(index), index);
          const after = await disk(page);
          for (const root of ['taken', 'srs', 'revlog', 'stats']) assert.deepEqual(after[root], before[root]);
        });
        await journey('quiz-answer-rejection-and-reload-preserve-the-unanswered-question', async (page) => {
          await boot(page, quiz()); await openToday(page); await page.locator('#aiq-resume').click();
          const before = await fault(page, 'aiQuiz');
          await page.locator('.lesson-option').first().evaluate((node) => { node.click(); node.click(); });
          await failed(page, before); assert.equal(await page.locator('.aiq-why').count(), 0); assert.equal(await page.locator('#aiq-next').count(), 0);
          await page.reload(); await page.waitForFunction(() => document.body.dataset.ready === '1');
          await openToday(page); await page.locator('#aiq-resume').click(); assert.equal(await page.locator('.aiq-q').textContent(), questions[0].q);
          await page.locator('.lesson-option').first().click(); await page.locator('.aiq-why').waitFor();
          const after = await disk(page); assert.equal(after.aiQuiz.correct, 1); assert.equal(after.aiQuiz.picked, 0); assert.deepEqual(after.srs, before.srs);
        });
        await journey('quiz-next-and-close-reject-without-advancing-or-leaving', async (page) => {
          await boot(page, { ...quiz(), picked: 0, correct: 1 }); await openToday(page); await page.locator('#aiq-resume').click();
          const before = await fault(page, 'aiQuiz'); await page.locator('#aiq-next').click(); await failed(page, before);
          assert.equal(await page.locator('.aiq-q').textContent(), questions[0].q); assert.equal(await page.locator('.aiq-why').count(), 1);
        });
        await journey('quiz-close-rejection-keeps-the-completed-run', async (page) => {
          await boot(page, { ...quiz(), ix: 3, correct: 1 }); await openToday(page); await page.locator('#aiq-resume').click();
          const before = await fault(page, 'aiQuiz'); await page.locator('#aiq-close').click(); await failed(page, before);
          assert.equal(await page.locator('#aiq-close').count(), 1);
        });
        await journey('show-answer-opens-four-grades-without-a-write', async (page) => {
          await boot(page); await openToday(page); await page.locator('#review-start').click();
          const before = await pollDisk(page, () => true); await page.locator('#reveal').click(); await page.locator('.g-good').waitFor();
          assert.equal(await page.locator('.grade').count(), 4); const after = await pollDisk(page, () => true);
          assert.deepEqual(after.obslog, before.obslog);
        });
        await journey('review-grade-rejection-keeps-card-schedule-log-and-stats', async (page) => {
          await boot(page); await openToday(page); await page.locator('#review-start').click(); await page.locator('#reveal').click();
          await page.locator('.g-good').waitFor(); const label = await page.locator('.review-front').textContent(); const before = await fault(page, 'srs');
          await page.locator('.g-good').evaluate((node) => { node.click(); node.click(); }); await failed(page, before, { review: true });
          assert.equal(await page.locator('.review-front').textContent(), label); assert.equal(await page.locator('.g-good').count(), 1);
        });
        await journey('review-grade-and-undo-persist-one-schedule-with-an-append-only-revocation', async (page) => {
          await boot(page); await openToday(page); await page.locator('#review-start').click(); await page.locator('#reveal').click();
          await page.locator('.g-again').waitFor(); assert.equal(await page.locator('.g-good').count(), 1);
          await page.locator('.g-again').click(); const graded = await pollDisk(page, (state) => state.revlog.length === 1);
          assert.equal(graded.revlog[0][2], 1); const key = graded.revlog[0][1]; assert(graded.srs[key]);
          await page.locator('#zen-more').click(); await page.locator('.review-undo').click();
          const undone = await pollDisk(page, (state) => state.revlog.length === 2);
          assert.deepEqual(undone.revlog[1].slice(1), [key, 0, 0]); assert.equal(undone.srs[key], undefined);
          assert.equal(Object.values(undone.stats).reduce((n, value) => n + (value.n || 0), 0), 0);
        });
        await journey('lesson-completion-rejection-keeps-the-last-answer', async (page) => {
          await boot(page); const { before } = await finishLesson(page, true); await failed(page, before);
          assert.equal(await page.locator('#lesson-next').count(), 1); assert.equal(await page.locator('#lesson-enroll-all').count(), 0);
        });
        await journey('lesson-completion-and-explicit-batch-enrollment-are-separate-durable-actions', async (page) => {
          await boot(page); const before = await disk(page); const { learned } = await finishLesson(page);
          await page.locator('#lesson-enroll-all').waitFor(); const completed = await disk(page);
          assert.deepEqual(completed.taken, before.taken); assert.equal(completed.obslog.filter((row) => row[1] === 'lesson').length, learned);
          // SAVE (2026-11-11): Save all asks for its one place (Review) and keeps on that pick; both presses are doubled
          await page.locator('#lesson-enroll-all').evaluate((node) => { node.click(); node.click(); });
          await page.locator('#save-chooser-home').evaluate((node) => { node.click(); node.click(); });
          await page.locator('#lesson-enroll-all').waitFor({ state: 'detached' }); const enrolled = await disk(page);
          assert(enrolled.taken.length > before.taken.length); assert.equal(new Set(enrolled.taken.map((row) => row.t + ':' + row.id)).size, enrolled.taken.length);
          assert.deepEqual(enrolled.srs, before.srs); assert.deepEqual(enrolled.revlog, before.revlog); assert.deepEqual(enrolled.futureRoot, before.futureRoot);
        });
        await journey('practice-answer-rejection-keeps-the-question-unanswered', async (page) => {
          await boot(page); await openShelfDoor(page, '#mock-link'); await page.locator('#exam-legacy').click(); await page.locator('[data-mock-set="n5-01"]').click();
          await page.locator('[data-mock-opt="0"]').waitFor(); const before = await fault(page, 'assessmentLibrary');
          await page.locator('[data-mock-opt="0"]').evaluate((node) => { node.click(); node.click(); }); await failed(page, before);
          assert.equal(await page.locator('#mock-next').isDisabled(), true);
          assert.equal(await page.locator('[data-mock-opt][aria-pressed="true"]').count(), 0);
        });
        await journey('practice-navigation-rejection-keeps-the-acknowledged-answer-and-question', async (page) => {
          await boot(page); await openShelfDoor(page, '#mock-link'); await page.locator('#exam-legacy').click(); await page.locator('[data-mock-set="n5-01"]').click();
          await page.locator('[data-mock-opt="0"]').click(); await page.locator('[data-mock-opt="0"][aria-pressed="true"]').waitFor();
          const question = await page.locator('.mock-q').textContent(); const before = await fault(page, 'assessmentLibrary');
          await page.locator('#mock-next').click(); await failed(page, before);
          assert.equal(await page.locator('.mock-q').textContent(), question);
          assert.equal(await page.locator('[data-mock-opt="0"]').getAttribute('aria-pressed'), 'true');
        });
        await journey('probe-rejection-keeps-card-and-evidence-unminted', async (page) => {
          await boot(page, null, 'drift'); await page.locator('#ginga-symbol').click(); await page.locator('.nav-dojo').click();
          await page.locator('.focus-mode').filter({ hasText: 'Reading check' }).click(); await page.locator('.focus-start').click();
          await page.locator('#probe-reveal').click(); const word = await page.locator('.review-front').textContent(); const before = await fault(page, 'obslog');
          await page.locator('[data-probe="wrong"]').evaluate((node) => { node.click(); node.click(); }); await failed(page, before);
          assert.equal(await page.locator('.review-front').textContent(), word); assert.equal(await page.locator('[data-probe="wrong"]').count(), 1);
        });
        await journey('probe-miss-atomically-mints-one-card-and-one-observation', async (page) => {
          await boot(page, null, 'drift'); await page.locator('#ginga-symbol').click(); await page.locator('.nav-dojo').click();
          await page.locator('.focus-mode').filter({ hasText: 'Reading check' }).click(); await page.locator('.focus-start').click();
          await page.locator('#probe-reveal').click(); const word = await page.locator('.review-front').textContent(); const before = await disk(page);
          await page.locator('[data-probe="wrong"]').evaluate((node) => { node.click(); node.click(); });
          const after = await pollDisk(page, (state) => state.obslog.some((row) => row[1] === 'probe'));
          const captures = after.taken.filter((row) => row.t === 'word' && row.id === word);
          assert.equal(captures.length, 1);
          assert(Number.isFinite(captures[0].started), 'The missed word is a card at once');
          // the app takes the card into today's list once its save is confirmed, a moment after it stands on disk
          await page.waitForFunction((key) => window.__KAIRO_SRS__.today().keys.includes(key), 'word:' + word, { timeout: 5000 });
          assert.equal(after.obslog.filter((row) => row[1] === 'probe' && row[2] === 'word:' + word).length, 1);
          assert.equal(after.taken.length, before.taken.length + 1); assert.deepEqual(after.srs, before.srs); assert.deepEqual(after.revlog, before.revlog);
        });
      } finally { await browser.close(); }
    }
  } finally { await new Promise((done) => server.close(done)); }
}

/* G2 · depth (slice G2, 2026-10-17): the encounter ledger, the dot's depth and the help signal, as the ACTUAL authored
 * definitions lifted by name and run over synthetic records (no browser). What these rows hold, each one a named claim:
 *   identity   a word met as it reads where it was met — never its spelling alone (年 read ねん is not the core とし; 訳 read
 *              やく beside わけ's #1538330 is unresolved and carries no foreign entry)
 *   depth      every boundary: stability 6.99 / 7 / 29.99 / 30 against present recall .8999 / .9; New, Learning,
 *              Relearning; no scheduler; a future last review (clamped, srsSchedulerInstant)
 *   capping    a different reading or entry is at most "met" and never rings; "Not yet" outranks any card state until an
 *              unrevoked Good or Easy review after it; "I know this" is at most "again"
 *   writes     a look-up or a correction writes met (and the help signal) only — taken, lists, srs, revlog, stats and
 *              suspended are never in its patch; a day already counted writes nothing; a clock moved back counts nothing
 *   schema     the validators refuse malformed roots, keep a later version as it is, and refuse a "Not yet" cursor past the log
 *   metric     help per 1,000 characters of first readings by sealed month; repeats and rereads add nothing */
const G2_NAMES = new Set([
  'DEPTH_ORDER', 'DEPTH_RECALL_R', 'DEPTH_RECALLED_S', 'DEPTH_OWNED_S', 'depthRank', 'deeperDepth', 'shallowerDepth',
  'localDayOrdinal', 'localMonthKey', 'encounterIdentity', 'encounterKey', 'depthIdentityMatch', 'depthIndexMemo', 'depthIndex',
  'depthRetrievability', 'notYetReleased', 'wordDepth', 'copyRecordWith', 'articleFingerprint', 'readHelpPatch', 'readHelpFinishPatch',
  'encounterPatch', 'correctionPatch', 'helpByMonth', 'articleReadChars', 'meReadUnaided', 'savedNodeRecord', 'wordArchiveRef',
  'MET_KEY_MAX', 'MET_KINDS', 'validMetKey', 'validMetEntry', 'validMetRoot', 'validReadHelpArticle', 'validReadHelp', 'metReadable',
  'readHelpReadable', 'metCursorsFit', 'KANA_VOWEL_ROWS', 'kanaReadingKey', 'KATA_TO_HIRA_OFFSET', 'kataToHira', 'entryKanaIndex',
  'wordCardIdentity', 'wordAnswerIdentity', 'savedAnswerFor', 'wordSelection', 'nonBlankMeanings', 'srsKey', 'srsSchedulerInstant',
  'owns', 'plainRecord', 'nonEmptyString', 'finiteNumber', 'setOwnRecordValue', 'safeJsonValue', 'storyLevel',
]);
const g2Selected = ast.statements.filter((statement) => {
  const declared = ts.isFunctionDeclaration(statement) ? [statement.name?.text] :
    ts.isVariableStatement(statement) ? statement.declarationList.declarations.map((node) => node.name.getText(ast)) : [];
  return declared.some((name) => G2_NAMES.has(name));
});
const g2Program = g2Selected.map((statement) => statement.getText(ast)).join('\n');
// the index rows the fixtures name: [seq, head, reading, gloss, written, kana, glosses]
const G2_ROWS = new Map([
  ['2084840', [2084840, '年', 'ねん', 'year', ['年'], ['ねん'], ['year', 'counter for years']]],
  ['1468060', [1468060, '年', 'とし', 'year', ['年'], ['とし'], ['year', 'age']]],
  ['1538330', [1538330, '訳', 'わけ', 'reason', ['訳'], ['わけ'], ['reason', 'meaning']]],
  ['1126030', [1126030, 'ポンド', 'ポンド', 'pound (weight)', [], ['ポンド'], ['pound (weight)']]],
  ['2855351', [2855351, 'ポンド', 'ポンド', 'pound (currency)', [], ['ポンド'], ['pound (currency)']]],
]);
function g2Context({ retrievability = 0.95, scheduler = true, answered = [], passages = [] } = {}) {
  const calls = [];
  const sandbox = {
    S: null, Date, Math, JSON, Set, Map, console,
    D: { dict: { 年: { r: 'とし', m: ['year'] }, 訳: { r: 'わけ', m: ['reason'] }, 総理: { r: 'そうり', m: ['prime minister'] } },
      words: {}, kanji: {}, passages },
    scheduler: scheduler ? { get_retrievability: (card, at) => { calls.push({ card, at }); return typeof retrievability === 'function' ? retrievability(card, at) : retrievability; } } : null,
    dictionaryRowBySeq: (seq) => G2_ROWS.get(String(seq)) || null,
    dictionaryAnsweredForm: (form) => answered.includes(form),
    dictionaryRowsReadAs: (form, reading) => [...G2_ROWS.values()].filter((row) => (row[1] === form || row[4].includes(form)) && row[5].includes(reading)),
  };
  const context = vm.createContext(sandbox);
  // a const is a binding of the script, not a property of its global: the one the rows call is handed out by name
  vm.runInContext(g2Program + '\n;globalThis.encounterKey = encounterKey;', context, { filename: 'authored-depth.js' });
  context.calls = calls;
  return context;
}
const DAY = 86400000;
const T0 = new Date(2026, 9, 17, 9, 0, 0).getTime();
const card = (overrides = {}) => ({ due: new Date(T0 + 20 * DAY).toISOString(), last_review: new Date(T0 - 5 * DAY).toISOString(),
  stability: 40, difficulty: 5, elapsed_days: 5, scheduled_days: 25, reps: 6, lapses: 0, learning_steps: 0, state: 2, ...overrides });
const g2Record = (overrides = {}) => freeze(clone({ taken: [], lists: {}, srs: {}, revlog: [], obslog: [], stats: {}, suspended: {}, deepWords: {},
  readDone: {}, met: null, readHelp: null, ...overrides }));
const keyOf = (c, node) => c.encounterKey(c.encounterIdentity(node));
const SCHEDULING = ['taken', 'lists', 'srs', 'revlog', 'stats', 'suspended', 'deepWords', 'obslog', 'readDone'];

await check('g2-definitions-lifted-from-the-authored-source', async () => {
  assert.equal(g2Selected.length, G2_NAMES.size, 'every G2 definition comes from the current authored source');
});
await check('g2-identity-is-the-word-as-it-reads-never-the-spelling-alone', async () => {
  const c = g2Context();
  assert.deepEqual(clone(c.encounterIdentity({ id: '年', reading: 'とし' })), { t: 'word', id: '年', kind: 'core', seq: null, reading: 'とし' });
  assert.deepEqual(clone(c.encounterIdentity({ id: '年' })), { t: 'word', id: '年', kind: 'core', seq: null, reading: 'とし' });
  // the text reads ねん: before the full dictionary names its entry it is unresolved, never the core's とし
  assert.deepEqual(clone(c.encounterIdentity({ id: '年', reading: 'ねん' })), { t: 'word', id: '年', kind: 'unresolved', seq: null, reading: 'ねん' });
  assert.deepEqual(clone(c.encounterIdentity({ id: '年', seq: '2084840', reading: 'ねん' })), { t: 'word', id: '年', kind: 'seq', seq: '2084840', reading: 'ねん' });
  // a fallback entry read otherwise lends nothing: 訳 read やく beside わけ's #1538330 is unresolved, with no entry number
  assert.deepEqual(clone(c.encounterIdentity({ id: '訳', seq: '1538330', reading: 'やく' })), { t: 'word', id: '訳', kind: 'unresolved', seq: null, reading: 'やく' });
  // katakana and hiragana read alike are one reading; no reading at all is unresolved, never a guess
  assert.equal(c.encounterIdentity({ id: 'ポンド', seq: '1126030', reading: 'ぽんど' }).kind, 'seq');
  assert.equal(c.encounterIdentity({ id: '未知語', reading: '' }).kind, 'unresolved');
  assert.equal(c.encounterIdentity({ id: '未知語', reading: 'みちご' }).kind, 'text');
  assert.equal(c.encounterIdentity({ t: 'kanji', id: '年' }), null);
  const key = keyOf(c, { id: '年', seq: '2084840', reading: 'ねん' });
  assert.equal(key, JSON.stringify([1, 'word', '年', 'seq', '2084840', 'ねん']));
  assert.notEqual(key, keyOf(c, { id: '年', reading: 'とし' }));
  assert.equal(c.validMetKey(key), true);
  for (const bad of ['word:年:ねん', JSON.stringify([1, 'word', '年', 'seq', null, 'ねん']), JSON.stringify([1, 'word', '年', 'core', '2084840', 'ねん']),
    JSON.stringify([2, 'word', '年', 'core', null, 'とし']), JSON.stringify([1, 'word', '年', 'core', null]), '[1, "word", "年", "core", null, "とし"]'])
    assert.equal(c.validMetKey(bad), false, bad);
});
await check('g2-depth-boundaries-need-stability-and-present-recall', async () => {
  const node = { id: '年', reading: 'とし' };
  const cases = [[6.99, 0.95, 'again'], [7, 0.9, 'recalled'], [7, 0.8999, 'again'], [29.99, 0.95, 'recalled'], [30, 0.9, 'owned'], [30, 0.8999, 'again']];
  for (const [stability, r, want] of cases) {
    const c = g2Context({ retrievability: r });
    const record = g2Record({ taken: [{ t: 'word', id: '年', label: '年', ts: 1 }], srs: { 'word:年': card({ stability }) } });
    assert.equal(c.wordDepth(node, record, T0).depth, want, `S ${stability}, R ${r}`);
  }
  const states = [[0, 'met'], [1, 'again'], [3, 'again']];
  for (const [state, want] of states) {
    const c = g2Context({ retrievability: 0.99 });
    const record = g2Record({ taken: [{ t: 'word', id: '年', label: '年', ts: 1 }], srs: { 'word:年': card({ state }) } });
    assert.equal(c.wordDepth(node, record, T0).depth, want, `state ${state}`);
  }
  // no scheduler, no last review: the card lends no recall rank
  const none = g2Context({ scheduler: false });
  const reviewed = g2Record({ taken: [{ t: 'word', id: '年', label: '年', ts: 1 }], srs: { 'word:年': card() } });
  assert.equal(none.wordDepth(node, reviewed, T0).depth, 'again');
  const fresh = g2Context({ retrievability: 0.99 });
  const unreviewed = g2Record({ taken: [{ t: 'word', id: '年', label: '年', ts: 1 }], srs: { 'word:年': (({ last_review, ...rest }) => rest)(card()) } });
  assert.equal(fresh.wordDepth(node, unreviewed, T0).depth, 'again');
  // a clock behind the card's last review reads at the review itself (srsSchedulerInstant), never a negative interval
  const future = g2Context({ retrievability: 0.97 });
  const ahead = g2Record({ taken: [{ t: 'word', id: '年', label: '年', ts: 1 }], srs: { 'word:年': card({ last_review: new Date(T0 + 3 * DAY).toISOString() }) } });
  assert.equal(future.wordDepth(node, ahead, T0).depth, 'owned');
  assert.equal(future.calls.at(-1).at.getTime(), T0 + 3 * DAY);
  // encounters alone: one day met, two days again, nothing unmet
  const c = g2Context();
  const key = keyOf(c, node);
  assert.equal(c.wordDepth(node, g2Record(), T0).depth, 'unmet');
  assert.equal(c.wordDepth(node, g2Record({ met: { version: 1, entries: { [key]: { first: 1, last: 1, days: 1 } } } }), T0).depth, 'met');
  assert.equal(c.wordDepth(node, g2Record({ met: { version: 1, entries: { [key]: { first: 1, last: 4, days: 2 } } } }), T0).depth, 'again');
});
await check('g2-a-different-reading-or-entry-is-at-most-met-and-never-rings', async () => {
  const c = g2Context({ retrievability: 0.97, answered: ['年'] });
  // his card is the core 年 read とし, owned; the text's 年 read ねん borrows none of it
  const owned = g2Record({ taken: [{ t: 'word', id: '年', label: '年', ts: 1 }], srs: { 'word:年': card() } });
  assert.equal(c.wordDepth({ id: '年', reading: 'とし' }, owned, T0).depth, 'owned');
  assert.equal(c.wordDepth({ id: '年', reading: 'とし' }, owned, T0).kept, true);
  for (const node of [{ id: '年', reading: 'ねん' }, { id: '年', seq: '2084840', reading: 'ねん' }]) {
    const key = keyOf(c, node);
    const seen = g2Record({ ...owned, met: { version: 1, entries: { [key]: { first: 1, last: 9, days: 5 } } } });
    const result = c.wordDepth(node, seen, T0);
    assert.equal(result.depth, 'met', JSON.stringify(node));
    assert.equal(result.kept, false);
    assert.equal(result.otherKept, true);
    assert.equal(result.cap, 'identity');
  }
  // ポンド #1126030 is not #2855351, though both read ポンド
  const pound = g2Record({ taken: [{ t: 'word', id: 'ポンド', label: 'ポンド', ts: 1, entrySeq: '1126030', cueReading: 'ポンド' }],
    deepWords: { ポンド: { r: 'ポンド', m: ['pound (weight)'], seq: '1126030' } }, srs: { 'word:ポンド': card() } });
  assert.equal(c.wordDepth({ id: 'ポンド', seq: '1126030', reading: 'ポンド' }, pound, T0).depth, 'owned');
  assert.equal(c.wordDepth({ id: 'ポンド', seq: '2855351', reading: 'ポンド' }, pound, T0).depth, 'unmet');
  assert.equal(c.wordDepth({ id: 'ポンド', seq: '2855351', reading: 'ポンド' }, pound, T0).kept, false);
  // the core record beside its entry read alike: one word only where the dictionary, asked, has exactly that one entry
  const nen = g2Record({ taken: [{ t: 'word', id: '年', label: '年', ts: 1, entrySeq: '1468060', cueReading: 'とし' }],
    deepWords: { 年: { r: 'とし', m: ['year'], seq: '1468060' } }, srs: { 'word:年': card() } });
  assert.equal(c.wordDepth({ id: '年', reading: 'とし' }, nen, T0).match, 'same');
  const unasked = g2Context({ retrievability: 0.97 });
  assert.equal(unasked.wordDepth({ id: '年', reading: 'とし' }, nen, T0).match, 'compatible');
  assert.equal(unasked.wordDepth({ id: '年', reading: 'とし' }, nen, T0).depth, 'unmet');
  assert.equal(unasked.wordDepth({ id: '年', reading: 'とし' }, nen, T0).kept, true);
});
await check('g2-golden-訳-read-やく-never-inherits-わけ', async () => {
  const c = g2Context({ retrievability: 0.98, answered: ['訳'] });
  const owned = g2Record({ taken: [{ t: 'word', id: '訳', label: '訳', ts: 1 }], srs: { 'word:訳': card({ stability: 60 }) } });
  assert.equal(c.wordDepth({ id: '訳', reading: 'わけ' }, owned, T0).depth, 'owned');
  const kawaguchi = { id: '訳', seq: '1538330', reading: 'やく' };
  const result = c.wordDepth(kawaguchi, owned, T0);
  assert.equal(result.identity.kind, 'unresolved');
  assert.equal(result.identity.seq, null, 'no foreign entry in the identity');
  assert(['unmet', 'met'].includes(result.depth));
  assert.equal(result.kept, false);
  const patch = c.encounterPatch(owned, kawaguchi, T0);
  assert.deepEqual(Object.keys(patch), ['met']);
  const [key] = Object.keys(patch.met.entries);
  assert.deepEqual(JSON.parse(key), [1, 'word', '訳', 'unresolved', null, 'やく']);
  const after = g2Record({ ...owned, ...clone(patch) });
  assert.equal(c.wordDepth(kawaguchi, after, T0).depth, 'met');
  assert.equal(c.wordDepth({ id: '訳', reading: 'わけ' }, after, T0).depth, 'owned', 'わけ is untouched');
  // the tutor's and the examples' archive: やく never reads わけ's spelling-keyed rows
  assert.equal(c.wordArchiveRef({ id: '訳' }, { r: 'わけ', m: ['reason'] }), 'word:訳');
  assert.notEqual(c.wordArchiveRef({ id: '訳', reading: 'やく' }, { r: 'やく', m: [] }), 'word:訳');
  assert.notEqual(c.wordArchiveRef({ id: '年', seq: '2084840' }, { seq: 2084840, r: 'ねん', m: ['year'] }), 'word:年');
});
await check('g2-not-yet-outranks-until-an-unrevoked-good-review-after-it', async () => {
  const c = g2Context({ retrievability: 0.97 });
  const node = { id: '年', reading: 'とし' };
  const key = keyOf(c, node);
  const said = (cursor) => ({ version: 1, entries: { [key]: { first: 1, last: 1, days: 1, said: { value: 'not-yet', at: T0, cursor } } } });
  const base = { taken: [{ t: 'word', id: '年', label: '年', ts: 1 }], srs: { 'word:年': card() } };
  const row = (g) => [T0 + 1000, 'word:年', g, 2, 1, 0.9, 40, 5, 41, 5, 30, T0 + 30 * DAY];
  const before = [row(3)];
  assert.equal(c.wordDepth(node, g2Record({ ...base, revlog: before, met: said(1) }), T0).depth, 'again');
  assert.equal(c.wordDepth(node, g2Record({ ...base, revlog: before, met: said(1) }), T0).cap, 'not-yet');
  assert.equal(c.wordDepth(node, g2Record({ ...base, revlog: [...before, row(2), row(1)], met: said(1) }), T0).depth, 'again', 'Hard and Again release nothing');
  assert.equal(c.wordDepth(node, g2Record({ ...base, revlog: [...before, row(3)], met: said(1) }), T0).depth, 'owned', 'a Good review after it releases');
  assert.equal(c.wordDepth(node, g2Record({ ...base, revlog: [...before, row(4)], met: said(1) }), T0).depth, 'owned', 'so does Easy');
  assert.equal(c.wordDepth(node, g2Record({ ...base, revlog: [...before, row(3), [T0 + 2000, 'word:年', 0, 1]], met: said(1) }), T0).depth, 'again',
    'an undone Good restores the cap');
  assert.equal(c.wordDepth(node, g2Record({ ...base, revlog: [...before, [T0, 'word:学校', 3, 2, 1, 0.9, 1, 5, 2, 5, 3, T0]], met: said(1) }), T0).depth, 'again',
    'another word\'s review releases nothing');
  // "I know this" is his statement: at most "again", never a review's rank; and capped by identity
  const known = { version: 1, entries: { [key]: { first: 1, last: 1, days: 1, said: { value: 'known', at: T0, cursor: 0 } } } };
  assert.equal(c.wordDepth(node, g2Record({ met: known }), T0).depth, 'again');
  assert.equal(c.wordDepth(node, g2Record({ met: known }), T0).kept, false);
});
await check('g2-kept-is-review-or-a-list-for-the-same-word-only', async () => {
  const c = g2Context({ retrievability: 0.97 });
  const node = { id: '総理', reading: 'そうり' };
  assert.equal(c.wordDepth(node, g2Record({ taken: [{ t: 'word', id: '総理', label: '総理', ts: 1 }] }), T0).kept, true);
  assert.equal(c.wordDepth(node, g2Record({ taken: [{ t: 'word', id: '総理', label: '総理', ts: 1 }] }), T0).depth, 'met');
  assert.equal(c.wordDepth(node, g2Record({ lists: { 政治: [{ t: 'word', id: '総理', label: '総理', ts: 1 }] } }), T0).kept, true);
  // a card's history outlives its removal, but history alone is not kept
  const removed = c.wordDepth(node, g2Record({ srs: { 'word:総理': card() } }), T0);
  assert.equal(removed.kept, false);
  assert.equal(removed.depth, 'owned');
  assert.equal(c.wordDepth(node, g2Record(), T0).kept, false);
});
await check('g2-a-look-up-writes-the-encounter-ledger-only-once-a-day', async () => {
  const c = g2Context();
  const node = { id: '総理', reading: 'そうり' };
  const record = g2Record({ taken: [{ t: 'word', id: '総理', label: '総理', ts: 1 }], srs: { 'word:総理': card() }, revlog: [[1, 'word:総理', 3]],
    met: { version: 1, entries: {}, future: { kept: 'as is' } } });
  const first = c.encounterPatch(record, node, T0);
  assert.deepEqual(Object.keys(first), ['met'], 'no scheduling root in a look-up');
  for (const root of SCHEDULING) assert.equal(Object.hasOwn(first, root), false, root);
  assert.equal(first.met.future.kept, 'as is', 'an unknown field of the root is kept');
  const day = c.localDayOrdinal(T0);
  assert.deepEqual(clone(first.met.entries[keyOf(c, node)]), { first: day, last: day, days: 1 });
  const once = g2Record({ ...record, met: clone(first.met) });
  assert.deepEqual(clone(c.encounterPatch(once, node, T0 + 3600000)), {}, 'the same day writes nothing');
  assert.deepEqual(clone(c.encounterPatch(once, node, T0 - 2 * DAY)), {}, 'a clock moved back counts nothing');
  const next = c.encounterPatch(once, node, T0 + DAY);
  assert.deepEqual(clone(next.met.entries[keyOf(c, node)]), { first: day, last: day + 1, days: 2 });
  // a later version of the root is someone else's: read-only here, never written, never reset
  const later = g2Record({ met: { version: 2, opaque: ['kept'] } });
  assert.deepEqual(clone(c.encounterPatch(later, node, T0)), {});
  assert.equal(c.wordDepth(node, later, T0).depth, 'unmet');
  // an extension field on an entry survives the next day's count
  const extended = g2Record({ met: { version: 1, entries: { [keyOf(c, node)]: { first: day, last: day, days: 1, note: 'kept' } } } });
  assert.equal(c.encounterPatch(extended, node, T0 + DAY).met.entries[keyOf(c, node)].note, 'kept');
});
await check('g2-his-correction-writes-met-only-and-toggles', async () => {
  const c = g2Context();
  const node = { id: '総理', reading: 'そうり' };
  const record = g2Record({ taken: [{ t: 'word', id: '総理', label: '総理', ts: 1 }], srs: { 'word:総理': card() }, revlog: [[1, 'word:総理', 3], [2, 'word:総理', 4]] });
  const notYet = c.correctionPatch(record, node, 'not-yet', T0);
  assert.deepEqual(Object.keys(notYet), ['met']);
  const entry = notYet.met.entries[keyOf(c, node)];
  assert.deepEqual(clone(entry.said), { value: 'not-yet', at: T0, cursor: 2 });
  const withSaid = g2Record({ ...record, met: clone(notYet.met) });
  const undone = c.correctionPatch(withSaid, node, 'not-yet', T0 + 1);
  assert.equal(Object.hasOwn(undone.met.entries[keyOf(c, node)], 'said'), false, 'pressing it again takes it back');
  const known = c.correctionPatch(withSaid, node, 'known', T0 + 2);
  assert.equal(known.met.entries[keyOf(c, node)].said.value, 'known');
  assert.deepEqual(clone(c.correctionPatch(record, node, 'mastered', T0)), {});
});
await check('g2-the-roots-validate-strictly-and-keep-later-versions', async () => {
  const c = g2Context();
  const key = JSON.stringify([1, 'word', '年', 'core', null, 'とし']);
  assert.equal(c.validMetRoot(null), true);
  assert.equal(c.validMetRoot({ version: 1, entries: { [key]: { first: 3, last: 9, days: 4 } } }), true);
  assert.equal(c.validMetRoot({ version: 3, anything: { at: 'all' } }), true, 'a later version is kept as it is');
  for (const bad of [{ version: 1 }, { version: 1, entries: { [key]: { first: 9, last: 3, days: 1 } } }, { version: 1, entries: { [key]: { first: 3, last: 4, days: 3 } } },
    { version: 1, entries: { [key]: { first: 3, last: 3, days: 0 } } }, { version: 1, entries: { 'word:年': { first: 3, last: 3, days: 1 } } },
    { version: 1, entries: { [key]: { first: 3, last: 3, days: 1, said: { value: 'mastered', at: 1, cursor: 0 } } } }, [], 'met', { version: 0, entries: {} }])
    assert.equal(c.validMetRoot(bad), false, JSON.stringify(bad));
  const said = { version: 1, entries: { [key]: { first: 3, last: 3, days: 1, said: { value: 'not-yet', at: 1, cursor: 2 } } } };
  assert.equal(c.metCursorsFit({ met: said, revlog: [[1], [2]] }), true);
  assert.equal(c.metCursorsFit({ met: said, revlog: [[1]] }), false, 'a cursor past the log it travels with is refused');
  const article = { src: '0000abcd', chars: 10, level: 'N3', helped: [key], done: 5, month: '2026-10' };
  assert.equal(c.validReadHelp({ version: 1, since: 1, articles: { a: article } }), true);
  assert.equal(c.validReadHelp({ version: 1, since: 1, articles: { a: { ...article, helped: [key, key] } } }), false, 'a word asked twice is one row');
  assert.equal(c.validReadHelp({ version: 1, since: 1, articles: { a: { ...article, month: undefined } } }), false);
  assert.equal(c.validReadHelp({ version: 1, since: 1, articles: { a: { ...article, src: 'nope' } } }), false);
});
await check('g2-help-per-1000-characters-counts-first-readings-once', async () => {
  const tokens = (text) => [...text].map((s) => ({ s, b: s, r: '', c: true }));
  const A = { id: 'a', tokens: tokens('あ'.repeat(1000)), authorLevel: 'N3' };
  const B = { id: 'b', tokens: tokens('い'.repeat(500)), readingFacets: { jlpt: 'N5' } };
  const C = { id: 'c', tokens: tokens('う'.repeat(300)) };
  const c = g2Context({ passages: [A, B, C] });
  const k1 = keyOf(c, { id: '総理', reading: 'そうり' });
  const k2 = keyOf(c, { id: '年', reading: 'とし' });
  let record = g2Record();
  const apply = (patch) => { record = g2Record({ ...record, ...clone(patch) }); };
  apply({ readHelp: c.readHelpPatch(record, 'a', k1, T0) });
  assert.equal(c.readHelpPatch(record, 'a', k1, T0 + 1), null, 'the same word asked again in the same reading counts once');
  apply({ readHelp: c.readHelpPatch(record, 'a', k2, T0 + 2) });
  apply(c.readHelpFinishPatch(record, 'a', new Date(2026, 9, 31, 23, 59).getTime()));
  apply(c.readHelpFinishPatch(record, 'b', T0 + 5));
  assert.equal(c.readHelpPatch(record, 'a', keyOf(c, { id: '訳', reading: 'わけ' }), T0 + 6), null, 'nothing counts after the first finish');
  assert.deepEqual(clone(c.readHelpFinishPatch(record, 'a', T0 + 7)), {}, 'finishing again never moves the first reading');
  const signal = c.helpByMonth(record);
  assert.equal(signal.months.length, 1);
  const [october] = signal.months;
  assert.equal(october.month, '2026-10');
  assert.equal(october.chars, 1500);
  assert.equal(october.help, 2);
  assert.equal(Math.round(october.per1000 * 1000) / 1000, 1.333);
  assert.equal(october.level, 'N4', 'the month\'s average level (N3 and N5)');
  // a reading finished before counting began is not a first reading; a text changed under its id is not sealed
  const before = g2Record({ readDone: { c: 1 } });
  assert.equal(c.readHelpPatch(before, 'c', k1, T0), null);
  const changed = g2Context({ passages: [A, B, { ...C, tokens: tokens('え'.repeat(300)) }] });
  const begun = g2Record({ readHelp: c.readHelpPatch(g2Record(), 'c', k1, T0) });
  assert.deepEqual(clone(changed.readHelpFinishPatch(begun, 'c', T0 + 1)), {});
  assert.equal(changed.readHelpPatch(begun, 'c', k2, T0 + 1), null);
  // no level, no help, no exposure: said as such, never estimated
  const quiet = g2Record({ readHelp: c.readHelpFinishPatch(g2Record(), 'c', T0).readHelp });
  assert.equal(c.helpByMonth(quiet).months[0].level, null);
  assert.equal(c.helpByMonth(quiet).months[0].unlevelled, 1);
  assert.equal(c.helpByMonth(quiet).months[0].per1000, 0);
  assert.equal(c.helpByMonth(g2Record()), null);
  assert.deepEqual(clone(c.helpByMonth(g2Record({ readHelp: { version: 1, since: T0, articles: {} } })).months), []);
});
/* Hfix-1B (L-1, the lead's Dogen look at G2): Me said "730 characters read unaided … less the 3 words you looked up" above
 * "725 characters, 3 words asked" — unaided over read on one card. The lead figure counted the index's figure (whitespace
 * in) and the help line the sealed first reading (whitespace aside): two rules. Both now read ONE count (articleReadChars). */
await check('hfix1b-me-reads-one-count-so-unaided-never-exceeds-read', async () => {
  const tokens = (text) => [...text].map((s) => ({ s, b: s, r: '', c: true }));
  // 725 characters of text, two paragraph breaks besides; the index says 735 (its figure counts more than the text's own)
  const A = { id: 'a', chars: 735, tokens: tokens(`${'あ'.repeat(700)}\n\n${'い'.repeat(25)}`) };
  const c = g2Context({ passages: [A] });
  let record = g2Record();
  const apply = (patch) => { record = g2Record({ ...record, ...clone(patch) }); };
  for (const [i, node] of [{ id: '総理', reading: 'そうり' }, { id: '日本', reading: 'にほん' }, { id: '年', reading: 'とし' }].entries())
    apply({ readHelp: c.readHelpPatch(record, 'a', keyOf(c, node), T0 + i) });
  apply(c.readHelpFinishPatch(record, 'a', T0 + 9));
  apply({ readDone: { a: T0 + 9 }, obslog: [[T0, 'tap', 'word:総理', 1, 'a'], [T0 + 1, 'tap', 'word:日本', 2, 'a'], [T0 + 2, 'tap', 'word:年', 1, 'a']] });
  c.S = record;
  const help = c.helpByMonth(record).months[0];
  const lead = clone(c.meReadUnaided());
  assert.equal(help.chars, 725, 'the help line counts the sealed first reading');
  assert.equal(help.help, 3);
  assert.deepEqual(lead, { n: 720, read: 725, articles: 1, looked: 3 }, 'the lead counts the same 725, less the 5 characters of the 3 words');
  assert(lead.n <= help.chars, 'unaided never exceeds what was read');
  // Me opened cold (the article's text not loaded): the sealed first reading still counts it, never the index's figure
  const cold = g2Context({ passages: [{ id: 'a', chars: 735 }] });
  cold.S = record;
  assert.equal(cold.meReadUnaided().read, 725);
  assert.equal(cold.helpByMonth(record).months[0].chars, 725);
  // an article finished before the help signal began and not loaded: its index figure, and still unaided ≤ read
  const old = g2Context({ passages: [{ id: 'b', chars: 300 }] });
  old.S = g2Record({ readDone: { b: 1 }, obslog: [[1, 'tap', 'word:総理', 1, 'b']] });
  assert.deepEqual(clone(old.meReadUnaided()), { n: 298, read: 300, articles: 1, looked: 1 });
});
await check('g2-a-kept-word-answers-cold-from-its-own-card', async () => {
  const c = g2Context();
  const saved = g2Record({ taken: [{ t: 'word', id: '年', label: '年', ts: 1, entrySeq: '2084840', cueReading: 'ねん' }],
    deepWords: { 年: { r: 'ねん', m: ['year', 'counter for years'], seq: '2084840' } } });
  const rec = c.savedNodeRecord({ t: 'word', id: '年', seq: '2084840', reading: 'ねん' }, saved);
  assert.equal(rec.r, 'ねん');
  assert.equal(rec.seq, '2084840');
  assert.deepEqual(clone(rec.m), ['year', 'counter for years']);
  assert.equal(c.savedNodeRecord({ t: 'word', id: '年', seq: '1468060', reading: 'とし' }, saved), null, 'another entry is not this card');
  assert.equal(c.savedNodeRecord({ t: 'word', id: '年', seq: '2084840', reading: 'とし' }, saved), null);
  assert.equal(c.savedNodeRecord({ t: 'word', id: '年' }, saved), null, 'a door that names no entry is the dictionary\'s');
});


// The ticket writes no learner evidence. The accepted grade/undo and the separate
// reader-position preference writer retain their own publication boundaries.
if (!browserMode) {
  const ticketPin = JSON.parse(readFileSync(resolve(root, 'data/fsrs-pin.json'), 'utf8'));
  for (const acknowledged of [true, false]) await check(`ticket-return-retains-published-grade-${acknowledged ? 'acknowledged' : 'unacknowledged'}-without-an-extra-write`, async () => {
    const f = readerTicketFixture(source, { core: srsCore, fsrsApi, pin: ticketPin });
    const rv = f.start(); rv.revealed = true; rv.declared = 1;
    const grade = f.grade(rv);
    for (let i = 0; i < 12 && !f.queued.length; i++) await Promise.resolve();
    assert(f.queued.length, 'actual shared grade reached its save');
    f.ack({ acknowledged }); await grade; f.flushMicrotasks();
    const roots = f.roots(), count = f.box.writes;
    const reservation = f.storage.getItem('bunki-srs:answered-today');
    f.door().fire(); f.flushTransition(); f.flushFrames();
    assert.deepEqual(f.roots(), roots); assert.equal(f.box.writes, count);
    assert.equal(f.storage.getItem('bunki-srs:answered-today'), reservation);
    assert.equal(f.S.review, null); assert.equal(f.S.view, 'reader');
    assert.equal(f.queued.length, 0);
  });
  await check('ticket-continuation-and-independent-reader-position-write-do-not-replay-grades', async () => {
    const f = readerTicketFixture(source, { core: srsCore, fsrsApi, pin: ticketPin });
    const old = f.start(); const ticket = f.ticket(); const roots = f.roots();
    f.c.startReview(old.scope, { continueFrom: old });
    assert.equal(f.ticket(), ticket); assert.notEqual(f.S.review, old); assert.equal(f.box.writes, 0);
    f.door().fire(); f.flushTransition(); f.flushFrames();
    vm.runInContext(liftCorridor(source, ['saveReaderPosition']), f.c);
    const saved = f.c.saveReaderPosition(f.p.id, 321);
    assert.equal(f.queued.length, 1); f.ack(); assert.equal(await saved, true);
    const next = f.roots(); assert.equal(next.readerPos[f.p.id], 321); delete next.readerPos;
    assert.deepEqual(next, roots); assert.equal(f.box.writes, 1, 'only independently invoked UI preference publication');
  });
}

if (browserMode) await browserChecks();

const receipt = { format: 'kairo-learning-acknowledgment-tests', version: 1,
  ...(controlName ? { control: controlName } : {}),
  sourceSha256: createHash('sha256').update(source).digest('hex'),
  artifactSha256: artifact?.artifactSha256,
  ...(propertyMode ? { properties: properties || { pass: false, receipt: 'learning-properties.json' } } : {}),
  ...(referenceMode ? { reference: reference ? { pass: reference.pass, receipt: 'learning-reference.json' } : { pass: false, receipt: 'learning-reference.json' } } : {}),
  testedDefinitions: [...names, ...G2_NAMES], scope: browserMode ? 'Actual immutable staged browser UI and independently read native IndexedDB, plus controlled frozen-root acknowledgment tests' : 'Actual authored handlers with frozen synthetic roots and controlled save acknowledgments; no browser-storage claim',
  results, pass: results.every((result) => result.pass) };
writeFileSync(resolve(out, 'learning-record.json'), JSON.stringify(receipt, null, 2) + '\n');
if (!receipt.pass) process.exitCode = 1;

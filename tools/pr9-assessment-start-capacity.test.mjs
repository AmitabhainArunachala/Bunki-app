/** PR-9: exercise the actual Start producer, publication boundary and room callbacks without a browser. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';
import { fixtureDefinitions } from '../prototypes/corridor/tools/corridor-fixture-source.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const check = (name, body) => test(name, { timeout: 120_000 }, body);
const root = fileURLToPath(new URL('../', import.meta.url));
const source = (name) => readFileSync(resolve(root, 'prototypes/corridor', name), 'utf8');

// Resolve the generated modules to this checkout, as in the T2c/T2d tests.
const cores = {
  assessment: 'packages/assessment/src/index.ts',
  learning: 'scripts/corridor-learning-entry.ts',
  record: 'scripts/corridor-record-entry.ts',
  reading: 'packages/reading/src/index.ts',
  feed: 'packages/feed/src/index.ts',
};
const bundle = await build({
  stdin: {
    contents: `
      export { form, item } from './packages/assessment/test/fixtures.ts';
      export { scoreAttemptV2 } from './packages/assessment/src/index.ts';
      export { encodeLocalJson } from './packages/persistence/src/replication/json.ts';
      export * as assessmentV2Module from './prototypes/corridor/assessment-v2-controller.mjs';
      export * as assessmentLearningModule from './prototypes/corridor/assessment-learning.mjs';
      export * as assessmentDeliveryModule from './prototypes/corridor/assessment-delivery.mjs';
      export * as assessmentViewModule from './prototypes/corridor/assessment-view.mjs';
    `,
    resolveDir: root,
  },
  plugins: [
    {
      name: 'pr9-generated-cores',
      setup(builder) {
        const filter = /modules\/([a-z]+)-core\.mjs$/;
        builder.onResolve({ filter }, ({ path }) => ({
          path: resolve(root, cores[path.match(filter)[1]]),
        }));
      },
    },
  ],
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'runtime',
  target: 'node22',
});

// Only the catalog, result and confirmation need drawing. Each render gets a fresh
// main just as corridor.render does, so two live-region insertions cannot look like one.
function element(tag) {
  return {
    tag,
    children: [],
    dataset: {},
    classList: { add() {} },
    style: { setProperty() {} },
    setAttribute(key, value) {
      this[key] = value;
    },
    addEventListener(event, listener) {
      this[event] = listener;
    },
    append(...children) {
      this.children.push(...children);
    },
    get firstChild() {
      return this.children[0];
    },
    querySelector(selector) {
      return this.children.find((child) => '.' + child.className === selector);
    },
    querySelectorAll(selector) {
      return this.children.filter((child) => child.tag === selector);
    },
  };
}
const modules = new Function('document', bundle.outputFiles[0].text + '\nreturn runtime;')({
  createElement: element,
  createTextNode: (textContent) => ({ textContent }),
});
const { assessmentV2Module: controller, assessmentLearningModule: learning, form, item } = modules;
const scope = { accountId: 'account:pr9-start', learnerId: 'learner:pr9-start' };
const exam = form([item('start-item', { subjects: ['word:train'] })], {
  id: 'start-form',
  exam: { family: 'jlpt', track: 'N2' },
});
const entry = {
  id: exam.id,
  level: 'N2',
  mode: 'short',
  availability: { ready: true },
  titleEn: 'Fixture',
  titleJa: '合成問題',
  questionCount: 1,
  durationMinutes: 1,
  review: { status: 'ai-reviewed' },
  editorialAtStart: {
    status: 'ai-reviewed-practice',
    policyVersion: 'test-only',
    decisionRevisionIds: ['fixture'],
  },
};
const fullMessage = {
  bi: 'This record already holds the results of 1,000 tests, the most it can keep. A new test can’t be started.',
  ja: 'この記録には、保存できる上限の1,000回分の模試の結果が入っています。新しい模試は始められません。',
};
const libraryMessage = {
  bi: 'This record already holds as many tests as it can keep, so this one can’t be added.',
  ja: 'この記録には、保存できる上限まで模試が入っています。この模試は追加できません。',
};

// Exercise the browser seed too. Only read its declaration, never import the browser verifier.
const seed = new Function(
  'recordApp',
  'assessmentV2Module',
  'assessmentLearningModule',
  'commitStorePatch',
  fixtureDefinitions(source('tools/verify-assessment-app.mjs'), ['seedStartHistory']) +
    '\nreturn seedStartHistory;',
)({ current: () => ({ snapshot: { identity: scope } }) }, controller, learning, (produce) =>
  produce(),
);
let history, forms;
function past(count) {
  history ??= seed({ count: 1001, form: exam, editorialAtStart: entry.editorialAtStart });
  const { assessmentLibraryV2, assessmentLearning } = history;
  return {
    v: 2,
    taken: [],
    assessmentLibraryV2: {
      ...assessmentLibraryV2,
      attempts: assessmentLibraryV2.attempts.slice(0, count),
    },
    assessmentLearning: {
      ...assessmentLearning,
      followups: assessmentLearning.followups.slice(0, count),
    },
  };
}
function fullForms() {
  forms ??= Array.from({ length: 512 }, (_, i) =>
    form(exam.items, { id: 'other-' + i, exam: exam.exam }),
  );
  return {
    v: 2,
    assessmentLibraryV2: { ...controller.createAssessmentLibraryV2({ scope }), forms },
  };
}

check('Checking linked follow-ups does not walk the attempt history again for every result', () => {
  // Observe only lookup in the already parsed library. The real selector still scores
  // each sitting and the real validator still checks its terminal revision and evidence.
  const declarations = (file, names) =>
    fixtureDefinitions(source(file).replace(/^export function /gmu, 'function '), names);
  const validate = new Function(
    'modules',
    `const { scoreAttemptV2, encodeLocalJson, assessmentLearningModule: { parseAssessmentLearning } } = modules;
     const parseAssessmentLibraryV2 = library => library;
     ${declarations('assessment-v2-controller.mjs', ['sameRef', 'selectAssessmentV2'])}
     ${declarations('assessment-learning.mjs', ['hash', 'same', 'fail', 'validateAssessmentLearningRecord'])}
     return validateAssessmentLearningRecord;`,
  )(modules);
  function reads(count) {
    const record = past(count);
    const library = controller.parseAssessmentLibraryV2(record.assessmentLibraryV2);
    let visits = 0;
    const attempts = new Proxy(library.attempts, {
      get(rows, key, receiver) {
        if (typeof key === 'string' && /^\d+$/u.test(key)) visits++;
        return Reflect.get(rows, key, receiver);
      },
    });
    assert(validate({ ...record, assessmentLibraryV2: { ...library, attempts } }));
    return visits;
  }
  const small = reads(64),
    large = reads(256);
  assert(large <= 8 * small, `attempts read for 64 and 256 follow-ups: ${small} and ${large}`);
});

const definitions = fixtureDefinitions(source('corridor.js'), [
  'bi',
  'tx',
  'assessmentV2Pending',
  'assessmentV2Notice',
  'assessmentActionTail',
  'queueAssessmentWork',
  'startAssessmentRoom',
  'performAssessmentStart',
  'assessmentAdmitted',
  'PRODUCER_DECLINED',
  'declineWrite',
  'commitStorePatchOutcome',
  'commitStorePatch',
  'recordFailure',
  'recordReady',
  'recordWritable',
  'recordRoomState',
  'createAssessmentRoom',
  'currentAssessmentV2',
  'assessmentAttemptVisible',
]);

// current() supplies ownership. Only the queued producer sees the authoritative roots.
function app(latest = {}, lang = 'bi') {
  const S = {
    view: 'mock',
    lang,
    storeError: null,
    storeReadOnly: false,
    taken: [],
    srs: {},
    revlog: [],
  };
  const state = {
    S,
    latest,
    writes: [],
    failures: [],
    alerts: [],
    renders: [],
    scrolls: [],
    reply: { status: 'active', replayUiEffects: true },
    catalog: { entries: [entry] },
    recordApp: {
      current: () => ({ status: 'active', snapshot: { identity: scope, record: S } }),
      async write(produce) {
        state.requests++;
        if (state.beforeProducer) return state.beforeProducer;
        const { patch } = produce(state.latest);
        if (state.writeError) throw state.writeError;
        state.writes.push(patch);
        if (state.reply.status === 'active' && state.reply.replayUiEffects) {
          state.latest = { ...state.latest, ...patch };
          Object.assign(S, patch);
        }
        return state.reply;
      },
    },
    requests: 0,
  };
  const bind = new Function(
    'state',
    'modules',
    `
    const { S, recordApp } = state;
    const { assessmentV2Module, assessmentLearningModule, assessmentDeliveryModule, assessmentViewModule } = modules;
    const recordEpoch = 1, recordOwner = true, recordRecovered = true, recordDeparted = false,
      storeSealed = false, staleTab = false, publishedRecord = S, DEFAULT_LEARNER_RECORD = {};
    const publishedNoteSnapshot = {}, assessmentClockSession = 'clock:start', assessmentDeliveries = new Map();
    const localStorage = { getItem: () => null };
    const practiceIdentity = () => 'new-attempt';
    const window = { scrollTo: (...args) => state.scrolls.push(args) };
    // The room's readingRelease (c4563a188) checks the reading edition against the loaded catalogue's revision and the
    // installed dictionary's digests. This fixture catalogue has no revision and no dictionary is installed: no release.
    let assessmentCatalog = null;
    const D = {};
    const loadAssessmentCatalog = async () => (assessmentCatalog = state.catalog);
    const loadAssessmentForm = async () => {
      if (state.loadError) throw state.loadError;
      state.onLoad?.();
      return state.form || modules.exam;
    };
    const render = () => {
      state.renders.push({ pending: assessmentV2Pending, notice: assessmentV2Notice });
      state.draw?.();
    };
    const safelySyncStoreAlert = () => state.alerts.push(S.storeError);
    const noop = () => {}, revalidateTutorRequests = noop, invalidateRecordNoteViews = noop, closeRecordSync = noop;
    const note = noop, learnerLevel = noop, setLearnerLevel = noop, applyAssessmentV2 = noop, assessmentMediaBlob = noop, assessmentMediaBytes = noop,
      officialAssessmentEntry = noop, officialAssessmentPages = noop, importPrivateAssessmentPack = noop,
      removePrivateAssessmentPack = noop, openAssessmentSensei = noop, appendJapaneseLookup = noop,
      assessmentLeaveVisit = noop, leaveAssessmentDoor = noop;
    const srsKey = (t, id) => t + ':' + id;
    const suppressAssessmentCards = ({ followupId }) => commitStorePatch(latest =>
      assessmentLearningModule.undoAssessmentLearning(latest, followupId, Date.now()));
    let assessmentRoom = null;
    ${definitions}
    const fail = recordFailure;
    recordFailure = (...args) => { state.failures.push(args); return fail(...args); };
    return { start: startAssessmentRoom, notice: () => assessmentV2Notice, pending: () => assessmentV2Pending,
      room: () => assessmentRoom = createAssessmentRoom(), publishedNoteSnapshot };
  `,
  );
  return Object.assign(state, bind(state, { ...modules, exam }));
}

function refused(state, message) {
  assert.equal(state.requests, 1);
  assert.equal(state.notice(), message);
  assert.equal(state.pending(), false);
  assert.deepEqual(state.writes, []);
  assert.deepEqual(state.failures, []);
  assert.deepEqual(state.alerts.filter(Boolean), []);
  assert.equal(state.S.storeError, null);
  assert.equal(state.S.storeReadOnly, false);
  assert.deepEqual(state.scrolls, []);
  assert.deepEqual(state.renders.at(-1), { pending: false, notice: message });
}
for (const lang of ['bi', 'ja']) {
  check(`Start declines at 1,000 queued follow-ups without a save error (${lang})`, async () => {
    const state = app(past(1000), lang);
    assert.equal(await state.start(entry, 'timed'), false);
    refused(state, fullMessage[lang]);
  });
  check(
    `Start declines a new form at 512, then clears the notice for a stored form (${lang})`,
    async () => {
      const state = app(fullForms(), lang);
      assert.equal(await state.start(entry, 'practice'), false);
      refused(state, libraryMessage[lang]);
      state.form = forms[0];
      const stored = { ...entry, id: state.form.id };
      state.catalog.entries.push(stored);
      assert.equal(await state.start(stored, 'practice'), true);
      assert.deepEqual(state.renders.at(-2), { pending: true, notice: null });
      assert.equal(state.notice(), null);
      assert.equal(state.writes[0].assessmentLibraryV2.attempts[0].mode, 'practice');
    },
  );
}
check(
  '999 linked follow-ups start once from the latest library even if the displayed one is full',
  async () => {
    const state = app(past(999));
    Object.assign(state.S, past(1000));
    assert(learning.validateAssessmentLearningRecord(state.latest));
    assert.equal(await state.start(entry, 'timed'), true);
    assert.equal(state.writes.length, 1);
    const [{ v, assessmentLibraryV2: library }] = state.writes;
    assert.equal(v, 2);
    assert.equal(library.attempts.length, 1000);
    assert.equal(library.activeAttemptId, 'new-attempt');
    const attempt = library.attempts.at(-1);
    assert.equal(attempt.status, 'in-progress');
    assert.equal(attempt.priorExposure, 'reported');
    assert.deepEqual(attempt.editorialAtStart, entry.editorialAtStart);
    assert.deepEqual(state.scrolls, [[0, 0]]);
    assert.equal(state.notice(), null);
    assert.equal(state.S.storeError, null);
  },
);

check(
  'First start keeps exposure from a received paper, but ignores a deleted result',
  async () => {
    for (const tombstones of [[], [{}]]) {
      const state = app();
      state.publishedNoteSnapshot.assessmentResultViewsV2 = [
        { projection: { tombstones }, headResults: [{ payload: { form: { id: exam.id } } }] },
      ];
      assert.equal(await state.start(entry, 'practice'), true);
      const [attempt] = state.writes[0].assessmentLibraryV2.attempts;
      assert.equal(attempt.priorExposure, tombstones.length ? 'none-reported' : 'reported');
    }
  },
);
check(
  'Loss of write access before or during preparation cannot report a capacity refusal',
  async () => {
    for (const stage of ['before', 'loading', 'inactive']) {
      const state = app(past(1000));
      if (stage === 'before') state.S.storeReadOnly = true;
      if (stage === 'loading')
        state.onLoad = () => {
          state.S.storeReadOnly = true;
        };
      if (stage === 'inactive') state.recordApp.current = () => ({ status: 'recovery-required' });
      assert.equal(await state.start(entry, 'timed'), false);
      assert.equal(state.requests, 0);
      assert.equal(state.pending(), false);
      assert.equal(state.notice(), null);
      assert.deepEqual(state.failures, []);
      assert.deepEqual(state.scrolls, []);
    }
  },
);
check('A stale catalog entry fails preparation before checking capacity', async () => {
  const state = app(past(1000));
  state.catalog.entries = [{ ...entry }];
  assert.equal(await state.start(entry, 'timed'), false);
  assert.equal(state.requests, 0);
  assert.match(state.notice(), /Check your connection/);
  assert.deepEqual(state.failures, []);
});
check('Published without UI acknowledgement does not claim success or scroll', async () => {
  const state = app();
  state.reply.replayUiEffects = false;
  assert.equal(await state.start(entry, 'timed'), false);
  assert.equal(state.writes.length, 1);
  assert.equal(state.notice(), null);
  assert.deepEqual(state.scrolls, []);
  assert.deepEqual(state.failures, []);
});
for (const [kind, ran, durable] of [
  ['inactive before the producer', false, false],
  ['uncertain commit', true, false],
  ['durable commit with lost acknowledgement', true, true],
]) {
  check(
    `Start protects the record on ${kind}, without a capacity or connection notice`,
    async () => {
      const state = app();
      const failure = {
        status: 'recovery-required',
        reason: 'owner-lost',
        targetCommitDurable: durable,
      };
      if (ran) state.reply = failure;
      else state.beforeProducer = failure;
      assert.equal(await state.start(entry, 'timed'), false);
      assert.equal(state.writes.length, Number(ran));
      assert.deepEqual(state.failures, [['owner-lost', true]]);
      assert.equal(state.S.storeReadOnly, true);
      assert.match(state.S.storeError, /record is protected/);
      assert.deepEqual(state.alerts, [state.S.storeError]);
      assert.equal(state.notice(), null);
      assert.deepEqual(state.scrolls, []);
    },
  );
}
check(
  'A real producer error still reaches the store alert, without a connection notice',
  async () => {
    const state = app();
    assert.equal(await state.start(entry, 'timed'), true);
    assert.equal(await state.start(entry, 'timed'), false);
    assert.equal(state.writes.length, 1);
    assert.deepEqual(state.failures, [['attempt-in-progress']]);
    assert.match(state.S.storeError, /change could not be saved/);
    assert.equal(state.alerts.at(-1), state.S.storeError);
    assert.equal(state.notice(), null);
  },
);
check(
  'A genuine record-size error raises a store alert and a later refusal leaves it intact',
  async () => {
    const state = app();
    state.writeError = Object.assign(new Error('record too large'), { code: 'invalid-request' });
    assert.equal(await state.start(entry, 'practice'), false);
    const message = state.S.storeError;
    assert.match(message, /reached the size this version can save/);
    assert.equal(state.S.storeFull, true);
    assert.equal(state.notice(), null);
    state.writeError = null;
    state.latest = past(1000);
    assert.equal(await state.start(entry, 'practice'), false);
    assert.equal(state.notice(), fullMessage.bi);
    assert.equal(state.S.storeError, message);
    assert.deepEqual(state.failures, [['invalid-request']]);
    assert.deepEqual(state.alerts, [message]);
    assert.deepEqual(state.writes, []);
  },
);
for (const [reason, expected] of [
  ['QuotaExceededError', /available space and browser storage settings/],
  ['assessment-offline-storage-unavailable', /available space and browser storage settings/],
  ['assessment-form-changed', /downloaded test could not be verified/],
  ['fetch failed', /Check your connection/],
]) {
  check(`Pre-write failure (${reason}) uses only the preparation notice`, async () => {
    const state = app();
    state.loadError = new Error(reason);
    if (reason === 'QuotaExceededError') state.loadError.name = reason;
    assert.equal(await state.start(entry, 'timed'), false);
    assert.equal(state.requests, 0);
    assert.match(state.notice(), expected);
    assert.equal(state.pending(), false);
    assert.deepEqual(state.failures, []);
    assert.equal(state.S.storeError, null);
  });
}

async function roomWith(record, other = []) {
  const state = app(record);
  Object.assign(state.S, record);
  state.catalog.entries.push(...other);
  const room = state.room(),
    inserted = [];
  let nodes;
  function flatten(node) {
    return [node, ...(node.children || []).flatMap(flatten)];
  }
  const alerts = () =>
    nodes.filter((node) => node.role === 'alert').map((node) => node.textContent);
  state.draw = () => {
    const main = element('main');
    room.render(main);
    nodes = flatten(main);
    inserted.push(...alerts());
  };
  state.draw();
  await Promise.resolve(); // loadCatalog's continuation draws the entries
  async function click(id) {
    const button = nodes.find((node) => node.id === id || node.dataset?.examStart === id);
    assert(button?.click && !button.disabled, 'Expected a usable ' + id);
    await button.click();
  }
  return { state, inserted, alerts, click, has: (id) => nodes.some((node) => node.id === id) };
}

check('Timed Start at 999 replaces the confirmation with the question and no alert', async () => {
  const { state, inserted, click, has } = await roomWith(past(999));
  await click(entry.id);
  await click('exam-confirm-start');
  assert.equal(state.writes.length, 1);
  assert.equal(state.latest.assessmentLibraryV2.activeAttemptId, 'new-attempt');
  assert(has('exam-flag'));
  assert(!has('exam-confirm-start'));
  assert.deepEqual(inserted, []);
  assert.equal(state.S.storeError, null);
});

check('One Start press inserts just one capacity alert into the room', async () => {
  const { click, inserted, alerts } = await roomWith(past(1000));
  await click(entry.id);
  await click('exam-confirm-start');
  assert.deepEqual(alerts(), [fullMessage.bi], 'one visible notice after the press');
  assert.deepEqual(
    inserted,
    [fullMessage.bi],
    'do not replace a new role=alert with a second copy',
  );
});

function lastResultWithUndo() {
  const prior = past(999);
  const options = {
    scope,
    attemptId: 'last',
    clockSessionId: 'clock',
    now: 1_700_100_000_000,
    monotonicMs: 0,
  };
  let library = controller.startAssessmentV2(prior.assessmentLibraryV2, exam, {
    ...options,
    mode: 'practice',
    editorialAtStart: entry.editorialAtStart,
  });
  for (const action of [
    { kind: 'answer', itemId: exam.items[0].id, response: { kind: 'selected', optionId: 'b' } },
    { kind: 'submit' },
  ]) {
    library = controller.commandAssessmentV2(library, {
      ...options,
      expectedRevisionId: library.attempts.at(-1).revisionId,
      action,
    });
  }
  const selected = controller.selectAssessmentV2(library);
  const plan = learning.planAssessmentLearning({
    scope,
    form: exam,
    attempt: selected.attempt,
    outcomes: controller.assessmentOutcomesV2(selected),
    resolveSubject: () => ({ t: 'word', id: 'train' }),
  });
  return {
    ...prior,
    assessmentLibraryV2: library,
    ...learning.applyAssessmentLearning(prior, plan),
  };
}
check(
  'Undo additions → Back to tests → Start shows the refusal instead of the old undo message',
  async () => {
    const { state, click, alerts } = await roomWith(lastResultWithUndo());
    await click('exam-undo-additions');
    assert.match(alerts()[0], /Automatic additions removed/);
    await click('exam-done');
    await click(entry.id);
    await click('exam-practice-start');
    assert.equal(state.notice(), fullMessage.bi);
    assert.deepEqual(alerts(), [fullMessage.bi]);
  },
);

check('Back from a refused new form does not label a startable stored form as full', async () => {
  const record = fullForms();
  const stored = { ...entry, id: forms[0].id };
  const { click, alerts } = await roomWith(record, [stored]);
  await click(entry.id);
  await click('exam-confirm-start');
  assert.deepEqual(alerts(), [libraryMessage.bi]);
  await click('exam-confirm-back');
  await click(stored.id);
  assert.deepEqual(alerts(), [], 'the refusal belonged to another form');
});

async function refusalNotices(record, mode) {
  const notices = [];
  for (const lang of ['bi', 'ja']) {
    const state = app(record, lang);
    assert.equal(await state.start(entry, mode), false);
    const message = state.notice();
    assert.match(
      message,
      lang === 'ja' ? /上限|保存|記録|回分/u : /record|limit|results?|attempts?/iu,
    );
    assert.doesNotMatch(message, /接続|connection|reconnect/iu);
    refused(state, message);
    notices.push(message);
  }
  return notices.join('\n');
}

check(
  'A record with 1,001 linked results must not be described as holding exactly 1,000',
  async () => {
    const record = past(1001);
    assert(learning.validateAssessmentLearningRecord(record));
    assert.doesNotMatch(
      await refusalNotices(record, 'practice'),
      /holds the results of 1,000 tests,|上限の1,000回分の模試の結果が入っています/u,
    );
  },
);

check('5,000 attempts on one retained form: a retake requires no new form', async () => {
  // A pre-learning library need not have one local follow-up for every attempt.
  const history = seed({
    count: 5000,
    form: exam,
    editorialAtStart: entry.editorialAtStart,
  });
  const assessmentLibraryV2 = controller.parseAssessmentLibraryV2(history.assessmentLibraryV2);
  assert.equal(assessmentLibraryV2.forms.length, 1);
  assert.equal(assessmentLibraryV2.attempts.length, 5000);
  assert.doesNotMatch(
    await refusalNotices({ v: 2, assessmentLibraryV2 }, 'timed'),
    /this one can’t be added|この模試は追加できません/u,
  );
});

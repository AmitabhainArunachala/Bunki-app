import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';
import { createAppBackupFixture } from '../prototypes/corridor/tools/record-fixture-support.mjs';
import {
  fixtureSource,
  fixtureDefinitions,
} from '../prototypes/corridor/tools/corridor-fixture-source.mjs';
import { PR9_LEGACY_COMMITS, readGitSource } from './pr9-legacy-fixtures.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
// Large replicated views and cold in-memory bundles can occur in any test selected alone.
// The allowance is for a CI machine eight times slower than this one; no assertion uses time.
const capacityTest = (name, body) =>
  test(name, { timeout: 240_000 }, async () => {
    try {
      await body();
    } catch (error) {
      if (typeof error?.stack === 'string') {
        error.stack = error.stack.replace(
          /data:text\/javascript;base64,[A-Za-z0-9+/=]+/gu,
          '<in-memory-esbuild>',
        );
      }
      throw error;
    }
  });
const nativeImport = (specifier) => import(/* @vite-ignore */ specifier);

const root = fileURLToPath(new URL('../', import.meta.url));
const corePath = /modules\/([a-z]+)-core\.mjs$/;
const cores = {
  reading: 'packages/reading/src/index.ts',
  feed: 'packages/feed/src/index.ts',
  assessment: 'packages/assessment/src/index.ts',
  record: 'scripts/corridor-record-entry.ts',
  learning: 'scripts/corridor-learning-entry.ts',
};
const generatedCorePlugin = {
  name: 'pr9-generated-cores',
  setup(builder) {
    builder.onResolve({ filter: corePath }, ({ path }) => {
      const entry = cores[path.match(corePath)[1]];
      return entry ? { path: resolve(root, entry) } : null;
    });
  },
};
const buildOptions = {
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node22',
  plugins: [generatedCorePlugin],
};
const previewSource = fixtureDefinitions(
  fixtureSource(resolve(root, 'prototypes/corridor')),
  `
  owns plainRecord finiteNumber nonEmptyString validInstant safeJsonValue optional STORE_ITEM_TYPES
  validTakenItem validTakenSource validTakenContext validKanjiRecord validSourceContextRef validListItem validStoredCard
  validObservationRow validReviewRow validDeepWord validLessonResult validMockRun validAssessmentLibrary
  validatedAssessmentLibraries validReadingSettings validFeedLibrary validPublisherLibrary validSourceInbox validSentencePractice
  validSentenceDrafts validChatTurn validTeacherContexts validTeacherDrafts validAiConfig validStats validSrsPrefs
  validMetRoot validReadHelp validSaveMemory metReadable STORE_ROOT_VALIDATORS validStoreEnvelope metCursorsFit
  IMPORT_MAX_NODES AI_EVIDENCE_ROLES validArchiveTurn validArchiveRows validAiEvidenceTurn
  canonicalRecordJson portableRecord backupCounts boundedImportValue recordSha256 legacyEvidenceRows buildImportPlan emptyRecordForAdoption
`
    .trim()
    .split(/\s+/u),
);
const runtime = await build({
  ...buildOptions,
  stdin: {
    contents: `
      import * as assessmentReceivedModule from './prototypes/corridor/assessment-received.mjs';
      import * as assessmentV2Module from './prototypes/corridor/assessment-v2-controller.mjs';
      import * as assessmentLearningModule from './prototypes/corridor/assessment-learning.mjs';
      import * as assessmentModule from './prototypes/corridor/assessment-controller.mjs';
      export { createRecordApp } from './prototypes/corridor/record-app.mjs';
      export { exportOperationJournal } from './packages/persistence/src/replication/backup.ts';
      ${previewSource}
      import * as recordControllerModule from './prototypes/corridor/record-controller.mjs';
      import { endOfStudyDay } from './prototypes/corridor/modules/study-day.mjs';
      const DRAFT_KEY = 'fixture-drafts', DEFAULT_LEARNER_RECORD = { v: 1, taken: [] };
      const sessionStorage = { getItem: () => null }, localStorage = { length: 0 };
      const document = { querySelectorAll: () => [] };
      let recordInstallation, personalCollectionsEmptyForAdoption;
      export function canAdopt(snapshot, migration, binding, collectionsEmpty) {
        recordInstallation = { policy: { binding } };
        personalCollectionsEmptyForAdoption = async () => collectionsEmpty;
        return emptyRecordForAdoption(snapshot, migration);
      }
      export {buildImportPlan, validStoreEnvelope, validArchiveRows};
      export { form, item } from './packages/assessment/test/fixtures.ts';
      export { assertItemResponse, unknownAssessmentRights } from './packages/assessment/src/index.ts';
      export {
        SYNC_MERGE_POLICY,
        SYNC_SCHEMA_EPOCH,
        createSyncOperationV2,
        operationReference
      } from './packages/sync/src/operations.ts';
      export { SqliteReplicationStore } from './packages/persistence/src/replication/sqlite.ts';
      export { openNodeSqliteDriver } from './packages/persistence/src/sqlite/node-driver.ts';
      export { encodeLocalJson } from './packages/persistence/src/replication/json.ts';
      export * as assessment from './prototypes/corridor/assessment-v2-controller.mjs';
      export * as learning from './prototypes/corridor/assessment-learning.mjs';
      export * as received from './prototypes/corridor/assessment-received.mjs';
      export { prepareAssessmentFinalization } from './prototypes/corridor/assessment-finalization.mjs';
      export { createLifecycle } from './prototypes/corridor/journey-lifecycle.mjs';
      export * as studyDays from './prototypes/corridor/modules/srs-days.mjs';
    `,
    resolveDir: root,
    sourcefile: 'pr9-t2d-runtime.mjs',
  },
});
const {
  createLifecycle,
  studyDays,
  canAdopt,
  buildImportPlan,
  validStoreEnvelope,
  validArchiveRows,
  createRecordApp,
  exportOperationJournal,
  form,
  item,
  assertItemResponse,
  unknownAssessmentRights,
  SYNC_MERGE_POLICY,
  SYNC_SCHEMA_EPOCH,
  createSyncOperationV2,
  operationReference,
  SqliteReplicationStore,
  openNodeSqliteDriver,
  encodeLocalJson,
  assessment,
  learning,
  received,
  prepareAssessmentFinalization,
} = await nativeImport(
  `data:text/javascript;base64,${Buffer.from(runtime.outputFiles[0].text).toString('base64')}`,
);

const oldSource = readGitSource(
  PR9_LEGACY_COMMITS.release,
  'prototypes/corridor/assessment-received.mjs',
);
const oldBuild = await build({
  ...buildOptions,
  stdin: {
    contents: oldSource,
    resolveDir: resolve(root, 'prototypes/corridor'),
    sourcefile: 'assessment-received.mjs',
    loader: 'js',
  },
});
const oldReceived = await nativeImport(
  `data:text/javascript;base64,${Buffer.from(oldBuild.outputFiles[0].text).toString('base64')}`,
);

const scope = { accountId: 'account:pr9-t2d', learnerId: 'learner:pr9-t2d' };
const binding = { ...scope, sessionId: 'session:pr9-t2d' };
const policy = {
  binding,
  schemaEpoch: SYNC_SCHEMA_EPOCH,
  deletionEpoch: 0,
  mergePolicy: SYNC_MERGE_POLICY,
};
const localActor = { deviceId: 'device:pr9-t2d-local', incarnationId: 'install:pr9-t2d-local' };
const remoteActor = {
  deviceId: 'device:pr9-t2d-remote',
  incarnationId: 'install:pr9-t2d-remote',
};
const now = Date.parse('2026-12-13T00:00:00.000Z');
const occurredAt = new Date(now).toISOString();
const rights = unknownAssessmentRights();
const examForm = form([item('item:pr9-t2d', { rights })], {
  id: 'form:pr9-t2d',
  rights,
});
const formRef = {
  kind: 'form',
  id: examForm.id,
  revisionId: examForm.revisionId,
  sha256: examForm.sha256,
};
const editorialAtStart = {
  status: 'unreviewed',
  policyVersion: null,
  decisionRevisionIds: [],
};
const reviewedAtStart = {
  status: 'ai-reviewed-practice',
  policyVersion: 'synthetic:pr9-t2d-review',
  decisionRevisionIds: ['synthetic:pr9-t2d-decision'],
};
const suffix = (index) => String(index).padStart(5, '0');

function syntheticFollowup(index) {
  return {
    id: `followup:pr9-t2d-${suffix(index)}`,
    attemptId: `attempt:pr9-t2d-${suffix(index)}`,
    attemptRevisionId: `revision:pr9-t2d-${suffix(index)}`,
    status: 'applied',
    form: formRef,
    operationRefs: [],
  };
}
function syntheticAction(index, followupId) {
  const actionId = `action:pr9-t2d-${suffix(index)}`;
  return {
    id: `assessment-received-action:${encodeLocalJson([scope, followupId, actionId]).sha256}`,
    followupId,
    actionId,
    key: `word:synthetic-${suffix(index)}`,
    status: 'added',
    at: now + index,
  };
}
function receivedRoot(followupCount, actionCount = 0) {
  const followups = Array.from({ length: followupCount }, (_, index) => syntheticFollowup(index));
  return {
    format: 'kairo-assessment-received',
    v: 2,
    policy: 'assessment-received-projection/2',
    scope,
    sourceDigest: 'a'.repeat(64),
    projectedAt: now,
    followups,
    actions: Array.from({ length: actionCount }, (_, index) =>
      syntheticAction(index, followups[0].id),
    ),
  };
}
function assertWholeDecode(raw) {
  const decoded = received.parseAssessmentReceived(raw, scope);
  assert.equal(decoded.followups.length, raw.followups.length);
  assert.equal(decoded.actions.length, raw.actions.length);
  assert.deepEqual(
    decoded.followups.map((entry) => entry.id),
    raw.followups.map((entry) => entry.id),
  );
  assert.deepEqual(
    decoded.actions.map((entry) => entry.id),
    raw.actions.map((entry) => entry.id),
  );
  assert.deepEqual(decoded, raw);
}
function assertInvalidReceived(run) {
  assert.throws(run, (error) => {
    assert.equal(error.code, 'invalid-received-assessment');
    assert.equal(error.message, 'Received assessment invalid-received-assessment');
    return true;
  });
}

for (const count of [1001, 1500]) {
  capacityTest(`PR-9 T2d decoding retains all ${count} follow-ups in order`, () => {
    assertWholeDecode(receivedRoot(count));
  });
}
capacityTest('PR-9 T2d decoding retains all 10,001 actions in order', () => {
  assertWholeDecode(receivedRoot(1, 10_001));
});
capacityTest('PR-9 T2d control: current decoding accepts 1,000 follow-ups', () => {
  assertWholeDecode(receivedRoot(1000));
});
capacityTest('PR-9 T2d control: current decoding accepts 10,000 actions', () => {
  assertWholeDecode(receivedRoot(1, 10_000));
});
capacityTest('PR-9 T2d control: duplicate follow-up ids remain invalid', () => {
  const raw = receivedRoot(2);
  raw.followups[1] = { ...raw.followups[0] };
  assertInvalidReceived(() => received.parseAssessmentReceived(raw, scope));
});
capacityTest('PR-9 T2d control: an unknown follow-up status remains invalid', () => {
  const raw = receivedRoot(1);
  raw.followups[0].status = 'synthetic-unknown';
  assertInvalidReceived(() => received.parseAssessmentReceived(raw, scope));
});
capacityTest('PR-9 T2d control: a wrong scope remains invalid', () => {
  assertInvalidReceived(() =>
    received.parseAssessmentReceived(receivedRoot(1), { ...scope, learnerId: 'learner:other' }),
  );
});
capacityTest('PR-9 T2d control: a wrong format remains invalid', () => {
  assertInvalidReceived(() =>
    received.parseAssessmentReceived({ ...receivedRoot(1), format: 'synthetic-wrong' }, scope),
  );
});
capacityTest('PR-9 T2d control: the parser from 62abd3542 refuses 1,001 follow-ups', () => {
  assert.equal(
    oldReceived.parseAssessmentReceived(receivedRoot(1000), scope).followups.length,
    1000,
  );
  assertInvalidReceived(() => oldReceived.parseAssessmentReceived(receivedRoot(1001), scope));
});

function openStore() {
  return SqliteReplicationStore.open(openNodeSqliteDriver({ location: ':memory:' }), {
    policy,
    actor: localActor,
  });
}
function recordWith(library) {
  return {
    v: 2,
    taken: [],
    assessmentLibraryV2: library,
    assessmentLearning: learning.createAssessmentLearning(scope),
  };
}
async function seed(store, record) {
  await store.commitLocal({
    changeId: 'seed:pr9-t2d',
    binding,
    expectedRevision: 0,
    occurredAt,
    mutations: [
      { kind: 'put', collection: 'learner-record', id: 'current', value: record },
      {
        kind: 'put',
        collection: 'learner-archive',
        id: 'current',
        value: { version: 1, turns: [] },
      },
    ],
    operations: [],
  });
}
function startOptions(attemptId) {
  return {
    scope,
    attemptId,
    mode: 'timed',
    now,
    editorialAtStart,
    clockSessionId: 'clock:pr9-t2d',
    monotonicMs: 0,
    priorExposure: 'none-reported',
  };
}
function startedLibrary(attemptId) {
  const empty = assessment.createAssessmentLibraryV2({ scope });
  const started = assessment.startAssessmentV2(empty, examForm, startOptions(attemptId));
  return {
    ...empty,
    forms: [...started.forms],
    attempts: [...started.attempts],
    activeAttemptId: started.activeAttemptId,
  };
}
function remoteOperation(payload, sequence, predecessor) {
  return createSyncOperationV2({
    format: 'kairo-sync-operation',
    v: 2,
    scope,
    actor: { ...remoteActor, sequence },
    predecessor,
    dependencies: [],
    schemaEpoch: SYNC_SCHEMA_EPOCH,
    deletionEpoch: 0,
    mergePolicy: SYNC_MERGE_POLICY,
    occurredAt,
    payload,
  });
}
function missingResultFollowup(index) {
  return {
    kind: 'learning.followup/2',
    followupId: `followup:pr9-t2d-remote-${suffix(index)}`,
    generation: null,
    attemptId: `attempt:pr9-t2d-remote-${suffix(index)}`,
    attemptRevisionId: `revision:pr9-t2d-remote-${suffix(index)}`,
    form: formRef,
    policyVersion: learning.ASSESSMENT_LEARNING_POLICY,
    status: 'stopped',
    evidence: [],
    actions: [],
  };
}
async function receiveOperations(store, operations, label) {
  let cursor = null;
  for (let start = 0; start < operations.length; start += 1000) {
    const snapshot = await store.snapshot();
    const next = `cursor:${start + 1000}`;
    await store.commitReceive({
      deliveryId: `receive:${label}:${start}`,
      expectedRevision: snapshot.revision,
      delivery: { binding, operations: operations.slice(start, start + 1000) },
      checkpoint: { channelId: `channel:${label}`, expected: cursor, next },
    });
    cursor = next;
  }
}
async function mixedFollowupSnapshot(count) {
  const store = openStore();
  try {
    const attemptId = 'attempt:pr9-t2d-local';
    const library = startedLibrary(attemptId);
    await seed(store, recordWith(library));
    let snapshot = await store.snapshot();
    const finish = prepareAssessmentFinalization({
      binding,
      snapshot,
      meta: { changeId: 'finish:pr9-t2d-local', occurredAt: new Date(now + 1000).toISOString() },
      input: {
        expectedRevision: snapshot.revision,
        scope,
        attemptId,
        expectedRevisionId: library.attempts[0].revisionId,
        clockSessionId: 'clock:pr9-t2d',
        monotonicMs: 1000,
        action: { kind: 'abandon' },
      },
    });
    await store.commitLocal(finish);
    const operations = [];
    let predecessor = null;
    for (let index = 0; index < count - 1; index += 1) {
      const operation = remoteOperation(missingResultFollowup(index), index + 1, predecessor);
      operations.push(operation);
      predecessor = operationReference(operation);
    }
    await receiveOperations(store, operations, `followups-${count}`);
    snapshot = await store.snapshot();
    return { store, snapshot };
  } catch (error) {
    await store.close();
    throw error;
  }
}
function reconcile(snapshot, label, resolvers = {}) {
  return received.prepareAssessmentReconciliation({
    binding,
    snapshot,
    meta: { changeId: `reconcile:${label}`, occurredAt: new Date(now + 2000).toISOString() },
    ...resolvers,
  });
}
function validateReceivedRecord(record) {
  try {
    received.parseAssessmentReceived(record.assessmentReceived, scope);
    return true;
  } catch {
    return false;
  }
}
function assertCompleteRebuild(request, snapshot, count) {
  assert(request, 'The reconciliation should produce a record write');
  const record = request.mutations[0].value;
  const projected = record.assessmentReceived;
  const expectedIds = received
    .assessmentReceivedViews(snapshot)
    .learning.followups.map((view) => view.payload.followupId)
    .sort((a, b) => a.localeCompare(b));
  assert.equal(projected.followups.length, count);
  assert.deepEqual(
    projected.followups.map((entry) => entry.id),
    expectedIds,
  );
  assert.equal(validateReceivedRecord(record), true);
  assert.deepEqual(received.parseAssessmentReceived(projected, scope), projected);
  return projected;
}

capacityTest(
  'PR-9 T2d control: rebuilding 1,000 mixed follow-ups keeps the local one',
  async () => {
    const { store, snapshot } = await mixedFollowupSnapshot(1000);
    try {
      const projected = assertCompleteRebuild(reconcile(snapshot, 'control-1000'), snapshot, 1000);
      assert.equal(projected.followups.filter((entry) => entry.status === 'local').length, 1);
      assert.equal(
        projected.followups.filter((entry) => entry.status === 'pending-result').length,
        999,
      );
    } finally {
      await store.close();
    }
  },
);
for (const count of [1001, 1500]) {
  capacityTest(`PR-9 T2d rebuilding retains all ${count} mixed follow-ups`, async () => {
    const { store, snapshot } = await mixedFollowupSnapshot(count);
    try {
      const projected = assertCompleteRebuild(
        reconcile(snapshot, `followups-${count}`),
        snapshot,
        count,
      );
      assert.equal(projected.followups.filter((entry) => entry.status === 'local').length, 1);
      assert.equal(
        projected.followups.filter((entry) => entry.status === 'pending-result').length,
        count - 1,
      );
    } finally {
      await store.close();
    }
  });
}

let actionFixture;
function manyActionFixture() {
  if (actionFixture) return actionFixture;
  const subjects = Array.from({ length: 63 }, (_, itemIndex) =>
    Array.from({ length: 16 }, (_, subjectIndex) => ({
      key: `word:target-${itemIndex}-${subjectIndex}`,
      evidenceId: `evidence:${itemIndex}`,
    })),
  );
  const items = subjects.map((entries, index) =>
    item(`item:pr9-t2d-actions-${index}`, {
      rights,
      subjects: entries.map((entry) => entry.key),
    }),
  );
  const actionForm = form(items, { id: 'form:pr9-t2d-actions', rights });
  const reference = {
    kind: 'form',
    id: actionForm.id,
    revisionId: actionForm.revisionId,
    sha256: actionForm.sha256,
  };
  const suspended = Object.fromEntries(subjects.flat().map((entry) => [entry.key, now]));
  actionFixture = { subjects, items, actionForm, reference, suspended };
  return actionFixture;
}
function actionPair(attemptIndex, actionCount) {
  const fixture = manyActionFixture();
  const attemptId = `attempt:pr9-t2d-actions-${attemptIndex}`;
  const attemptRevisionId = `revision:pr9-t2d-actions-${attemptIndex}`;
  const result = {
    kind: 'assessment.result/2',
    attemptId,
    attemptRevisionId,
    generation: null,
    form: fixture.reference,
    outcome: 'submitted',
    startedAt: occurredAt,
    endedAt: occurredAt,
    elapsedMs: 1000,
    mode: 'timed',
    priorExposure: 'none-reported',
    conditions: [],
    editorialAtStart: reviewedAtStart,
    items: fixture.items.map((entry) => ({
      item: { kind: 'item', id: entry.id, revisionId: entry.revisionId, sha256: entry.sha256 },
      result: 'incorrect',
      response: { kind: 'selected', optionId: 'b' },
      skill: entry.skill,
      task: entry.task,
      subjects: entry.subjects,
      elapsedMs: 10,
      flagged: false,
    })),
    audio: [],
    officialScore: null,
    passPrediction: null,
  };
  const actions = fixture.subjects
    .flat()
    .slice(0, actionCount)
    .map((entry, index) => ({
      id: `action:${suffix(index)}`,
      evidenceId: entry.evidenceId,
      kind: 'enroll',
      target: { t: 'word', id: entry.key.slice('word:'.length) },
      status: 'added',
    }));
  const followup = {
    kind: 'learning.followup/2',
    followupId: `followup:pr9-t2d-actions-${attemptIndex}`,
    generation: null,
    attemptId,
    attemptRevisionId,
    form: fixture.reference,
    policyVersion: learning.ASSESSMENT_LEARNING_POLICY,
    status: 'complete',
    evidence: fixture.items.map((entry, index) => ({
      id: `evidence:${index}`,
      item: { kind: 'item', id: entry.id, revisionId: entry.revisionId, sha256: entry.sha256 },
    })),
    actions,
  };
  return [result, followup];
}
async function manyActionSnapshot(actionCount) {
  const fixture = manyActionFixture();
  const store = openStore();
  try {
    await seed(store, {
      ...recordWith(assessment.createAssessmentLibraryV2({ scope })),
      suspended: fixture.suspended,
    });
    const operations = [];
    let predecessor = null;
    let remaining = actionCount;
    let attemptIndex = 0;
    while (remaining > 0) {
      const count = Math.min(1000, remaining);
      for (const payload of actionPair(attemptIndex, count)) {
        const operation = remoteOperation(payload, operations.length + 1, predecessor);
        operations.push(operation);
        predecessor = operationReference(operation);
      }
      remaining -= count;
      attemptIndex += 1;
    }
    await receiveOperations(store, operations, `actions-${actionCount}`);
    return { store, snapshot: await store.snapshot() };
  } catch (error) {
    await store.close();
    throw error;
  }
}
function actionResolvers() {
  const fixture = manyActionFixture();
  return {
    resolveForm: (reference) =>
      reference.sha256 === fixture.reference.sha256
        ? { form: fixture.actionForm, editorialAtStart: reviewedAtStart, presentation: null }
        : null,
    resolveSubject: () => null,
  };
}
capacityTest('PR-9 T2d control: rebuilding retains all 10,000 actions', async () => {
  const { store, snapshot } = await manyActionSnapshot(10_000);
  try {
    const projected = assertCompleteRebuild(
      reconcile(snapshot, 'actions-10000', actionResolvers()),
      snapshot,
      10,
    );
    assert.equal(projected.actions.length, 10_000);
    assert(projected.actions.every((entry) => entry.status === 'suppressed'));
  } finally {
    await store.close();
  }
});
capacityTest('PR-9 T2d rebuilding retains all 10,001 actions', async () => {
  const { store, snapshot } = await manyActionSnapshot(10_001);
  try {
    const projected = assertCompleteRebuild(
      reconcile(snapshot, 'actions-10001', actionResolvers()),
      snapshot,
      11,
    );
    assert.equal(projected.actions.length, 10_001);
    assert.deepEqual(
      projected.actions.map((entry) => entry.id),
      [...projected.actions].sort((a, b) => a.id.localeCompare(b.id)).map((entry) => entry.id),
    );
  } finally {
    await store.close();
  }
});

// A first rebuild with every target suspended skips both old actions and saved-card lookup.
// Count traversals on a subsequent rebuild. No wall-clock or global prototype changes.
const receivedSource = readFileSync(
  resolve(root, 'prototypes/corridor/assessment-received.mjs'),
  'utf8',
);
const keyOf = new Function(fixtureDefinitions(receivedSource, ['keyOf']) + '\nreturn keyOf;')();
const projection = fixtureDefinitions(receivedSource, [
  'POLICY',
  'hash',
  'same',
  'copy',
  'scopeOf',
  'failure',
  'insist',
  'boundedId',
  'studied',
  'checkedForm',
  'scoreMatches',
  'projectReceivedAssessments',
]);
function projectionVisits(count, path) {
  const visits = { entities: 0, results: 0, actions: 0, cards: 0 };
  class ObservedMap extends Map {
    *values() {
      for (const row of super.values()) {
        if (row?.actionId) visits.actions++;
        yield row;
      }
    }
  }
  // Supply already-read journal views so this measures just the host projection.
  // Vary either the number of follow-ups or the number of saved targets on one follow-up.
  const saved = path === 'saved cards',
    followupCount = saved ? 1 : count;
  const prior = receivedRoot(0),
    taken = [],
    results = [],
    followups = [],
    entities = [];
  for (let i = 0; i < followupCount; i++) {
    const [result, payload] = actionPair(i, saved ? count : 1);
    const { followupId, attemptId, attemptRevisionId, form } = payload;
    prior.followups.push({
      id: followupId,
      attemptId,
      attemptRevisionId,
      form,
      status: 'applied',
      operationRefs: [],
    });
    for (const action of payload.actions) {
      if (i === 0) taken.push({ ...action.target, label: 'saved' });
      prior.actions.push({
        id: `assessment-received-action:${encodeLocalJson([scope, followupId, action.id]).sha256}`,
        followupId,
        actionId: action.id,
        key: keyOf(action.target),
        status: 'existing',
        at: now,
      });
    }
    if (path === 'hidden') continue;
    followups.push({ payload, operationRefs: [], resultBinding: 'matched' });
    entities.push({
      get target() {
        visits.entities++;
        return { kind: 'learning-followup', id: followupId };
      },
      identityConflicts: [],
      tombstones: [],
    });
    results.push({
      get attemptId() {
        visits.results++;
        return payload.attemptId;
      },
      headResults: [{ payload: result }],
    });
  }
  const views = {
    sourceDigest: 'b'.repeat(64),
    results,
    learning: { followups, suppressions: [] },
  };
  const record = {
    ...recordWith(assessment.createAssessmentLibraryV2({ scope })),
    taken,
    assessmentReceived: prior,
  };
  const snapshot = {
    policy,
    replica: { projection: { entities } },
    documents: [{ collection: 'learner-record', id: 'current', value: record }],
  };
  const project = new Function(
    'Map',
    'encodeLocalJson',
    'learning',
    'received',
    'assessmentReceivedViews',
    'parseFormVersion',
    'assertItemResponse',
    'keyOf',
    `
    const { parseAssessmentLearning } = learning;
    const { parseAssessmentReceived } = received;
    ${projection}
    return projectReceivedAssessments;
  `,
  )(
    ObservedMap,
    encodeLocalJson,
    learning,
    received,
    () => views,
    assessment.parseFormVersion,
    assertItemResponse,
    (target) => {
      if (target.label === 'saved') visits.cards++;
      return keyOf(target);
    },
  );
  const result = project({ snapshot, at: now + 1, ...(saved ? actionResolvers() : {}) }).record
    .assessmentReceived;
  assert.equal(result.actions.length, count);
  assert.equal(result.followups.length, followupCount);
  const expected = { hidden: 'hidden', pending: 'pending-form', 'saved cards': 'applied' }[path];
  assert(result.followups.every((row) => row.status === expected));
  assert(result.actions.every((row) => row.status === (path === 'hidden' ? 'hidden' : 'existing')));
  return visits;
}
for (const path of ['hidden', 'pending', 'saved cards']) {
  capacityTest(`PR-9 T2d rebuild (${path}) does not rescan every row per entry`, () => {
    const small = projectionVisits(64, path);
    const large = projectionVisits(256, path);
    // Quadrupling input allows eightfold work, including room for sorting, but not sixteenfold.
    assert(
      Object.keys(large).every((key) => large[key] <= 8 * small[key]),
      `64 rows: ${JSON.stringify(small)}, 256 rows: ${JSON.stringify(large)}`,
    );
  });
}

// Exercise the actual import plan and host through independent entry points.
// A caller that skips preview entirely must still be unable to replace the
// destination with a projection that the host would refuse on the next read.
const otherAccount = { ...scope, accountId: 'account:other' };
const otherLearner = { ...scope, learnerId: 'learner:other' };
const receivedRecord = (owner) => ({
  v: 2,
  taken: [],
  lists: { 10: [], 2: [] },
  assessmentReceived: { ...receivedRoot(1), scope: owner },
});
const incomingTurns = [{ surface: 'qa', role: 'user', content: 'Imported turn', ts: now }];
const backup = (owner, journal) =>
  createAppBackupFixture(receivedRecord(owner), incomingTurns, journal);
const asJson = (value) => JSON.parse(JSON.stringify(value));

async function withBackupStore(exercise, initial = { v: 2, taken: [] }) {
  const store = openStore();
  let app;
  let writes = 0;
  const commit = (method) => async (request) => {
    writes++;
    return { status: 'active', receipt: await store[method](request) };
  };
  const controller = {
    snapshot: async () => ({ status: 'active', snapshot: await store.snapshot() }),
    commitLocal: commit('commitLocal'),
    commitRestore: commit('commitRestore'),
  };
  const owner = { ownerId: 'test', epoch: 1, sessionId: binding.sessionId };
  const writer = { capture: () => owner, assert: (ticket) => ticket.ownerId === owner.ownerId };
  const reopen = async () => {
    await app?.close();
    app = await createRecordApp({
      controller,
      binding,
      writer,
      validateRecord: validStoreEnvelope,
      validateArchive: validArchiveRows,
    });
    return app;
  };
  try {
    await seed(store, initial);
    await exercise({ app: await reopen(), store, reopen, writes: () => writes });
  } finally {
    await app?.close();
    await store.close();
  }
}

for (const [label, owner] of [
  ['account', otherAccount],
  ['learner', otherLearner],
  ['account and learner', { ...otherAccount, learnerId: otherLearner.learnerId }],
]) {
  for (const version of [1, 2]) {
    capacityTest(
      `Backup v${version} preview checks the received assessment ${label} before confirmation`,
      async () => {
        await withBackupStore(async ({ store }) => {
          const before = await store.snapshot();
          const file = backup(
            owner,
            version === 2 ? exportOperationJournal(before.replica) : undefined,
          );
          assert.equal(validStoreEnvelope(file.record), true);
          await assert.rejects(buildImportPlan(file, policy), { code: 'ownership-mismatch' });
          assert.deepEqual(await store.snapshot(), before);
        });
      },
    );
    capacityTest(
      `Backup v${version} rejects a foreign ${label} at commit even without preview`,
      async () => {
        await withBackupStore(async ({ app, store, writes, reopen }) => {
          assert.equal(
            (await app.appendArchive([{ ...incomingTurns[0], content: 'My saved turn' }])).status,
            'active',
          );
          const before = await store.snapshot();
          const previous = await app.exportBackup();
          assert.equal(previous.status, 'active');
          const file = backup(
            owner,
            version === 2 ? exportOperationJournal(before.replica) : undefined,
          );
          await assert.rejects(app.restore(file, { expectedRevision: before.revision }), {
            code: 'ownership-mismatch',
          });
          assert.equal(writes(), 1, 'Only the initial archive write was submitted');
          assert.equal(app.current().status, 'active');
          assert.deepEqual(await store.snapshot(), before);
          assert.deepEqual(await (await reopen()).exportBackup(), previous);
          assert.deepEqual(await store.snapshot(), before);
        });
      },
    );
  }
}

capacityTest(
  'Backup preview rejects unbound legacy received data, including at an empty destination',
  async () => {
    await assert.rejects(buildImportPlan(receivedRecord(otherAccount), policy), {
      code: 'ownership-mismatch',
    });
    await assert.rejects(buildImportPlan(backup(scope)), { code: 'ownership-mismatch' });
    await withBackupStore(async ({ app, store, writes }) => {
      const before = await store.snapshot();
      await assert.rejects(
        app.restore(backup(otherLearner), { expectedRevision: before.revision }),
        { code: 'ownership-mismatch' },
      );
      assert.equal(writes(), 0);
      assert.deepEqual(await store.snapshot(), before);
    });
  },
);

capacityTest(
  'Compatible backup preserves numeric keys, archive and identity through exactly one restore',
  async () => {
    await withBackupStore(async ({ app, store, writes, reopen }) => {
      const file = backup(scope);
      const before = await store.snapshot();
      const damaged = asJson(file);
      damaged.record.lists = {};
      await assert.rejects(buildImportPlan(damaged, policy), /incomplete or inconsistent backup/u);
      const preview = await buildImportPlan(file, policy);
      assert.deepEqual(JSON.parse(preview.recordText), file.record);
      assert.deepEqual(preview.evidence, file.archive.turns);
      assert.deepEqual(
        await store.snapshot(),
        before,
        'Cancelling after preview must leave no writes',
      );
      const accepted = await app.restore(file, { expectedRevision: before.revision });
      assert.equal(accepted.status, 'active');
      assert.equal(accepted.receipt.type, 'host.restore/1');
      assert.equal(accepted.receipt.committedRevision, before.revision + 1);
      const after = await store.snapshot();
      assert.deepEqual(after.policy, before.policy);
      assert.deepEqual(after.actor, before.actor);
      assert.equal(
        after.documents.filter((d) => d.collection === 'kairo:record-host-commands').length,
        1,
      );
      assert.deepEqual(asJson((await (await reopen()).exportBackup()).backup), file);
      assert.equal(writes(), 1);
      assert.deepEqual(await store.snapshot(), after);
    });
  },
);

capacityTest('An intervening archive edit wins over a compatible stale preview', async () => {
  await withBackupStore(async ({ app, store, writes, reopen }) => {
    const file = backup(scope);
    const before = await store.snapshot();
    await buildImportPlan(file, policy);
    assert.equal((await app.appendArchive(incomingTurns)).status, 'active');
    const latest = await store.snapshot();
    assert.equal(
      (await app.restore(file, { expectedRevision: before.revision })).reason,
      'restore-superseded',
    );
    assert.equal(writes(), 1);
    assert.deepEqual(await store.snapshot(), latest);
    assert.equal((await (await reopen()).exportBackup()).status, 'active');
  });
});

capacityTest(
  'An already affected store stays intact and protected through reopen and attempted writes',
  async () => {
    await withBackupStore(async ({ app, store, writes, reopen }) => {
      const before = await store.snapshot();
      assert.equal((await app.snapshot()).status, 'recovery-required');
      assert.equal((await app.exportBackup()).status, 'recovery-required');
      const fresh = await reopen();
      assert.equal(
        (await fresh.restore(backup(scope), { expectedRevision: before.revision })).status,
        'recovery-required',
      );
      assert.equal((await fresh.appendArchive(incomingTurns)).status, 'recovery-required');
      assert.equal(writes(), 0);
      assert.deepEqual(await store.snapshot(), before);
    }, receivedRecord(otherLearner));
  },
);

capacityTest('A direct patch cannot commit another learner’s received assessments', async () => {
  await withBackupStore(async ({ app, store, writes }) => {
    const before = await store.snapshot();
    await assert.rejects(
      app.write(() => ({
        patch: { assessmentReceived: receivedRecord(otherLearner).assessmentReceived },
      })),
      { code: 'ownership-mismatch' },
    );
    assert.equal(writes(), 0);
    assert.deepEqual(await store.snapshot(), before);
  });
});

capacityTest(
  'An approved account change checks received data against the adopted learner, not the former one',
  async () => {
    await withBackupStore(async ({ store }) => {
      const original = await store.snapshot();
      const journal = exportOperationJournal(original.replica);
      const file = backup(scope, journal);
      const former = { ...policy, binding: { ...binding, ...otherAccount } };
      await assert.rejects(buildImportPlan(file, former), { code: 'ownership-mismatch' });
      assert.deepEqual(JSON.parse((await buildImportPlan(file, policy)).recordText), file.record);
      await assert.rejects(buildImportPlan(backup(otherAccount, journal), policy), {
        code: 'ownership-mismatch',
      });
      assert.deepEqual(await store.snapshot(), original);
    });
  },
);

// Use the real empty-device decision. Recompute even the receipt hashes for
// changed roots, so a refusal cannot rely on a conveniently stale checksum.
function adoptionFixture(change = () => {}, localStart = null) {
  const digest = (x) => encodeLocalJson(x).sha256;
  const migration = 'fixture:installation';
  const generation = digest([migration, scope, 'origin']);
  const occurredAt = localStart?.toISOString() ?? '2026-11-17T12:34:56.789Z';
  const dayEnd = localStart
    ? new Date(2026, 10, localStart.getHours() < 4 ? 17 : 18, 4).getTime() - 1
    : new Date(occurredAt).setHours(23, 59, 59, 999);
  const root = {
    version: 1,
    protocol: 'journey-r2',
    lastWriterBuild: 'a'.repeat(40) + '/' + 'b'.repeat(64),
    id: 'd5ef0030-1692-401b-9127-f2b2827621dd',
    generation,
    revision: 1,
    dayEpoch: 1,
    dayEnd,
    location: 'reading',
    focus: null,
    goals: [],
    projects: [],
    nextGoal: 0,
    nextProject: 0,
    daily: { events: [], attempts: [], visits: 0 },
    guard: { reason: 'cold-activation', until: dayEnd },
    progress: { participated: 0, retiredGoals: 0, retiredProjects: 0 },
    lastRetired: null,
    retired: null,
  };
  const record = {
    v: 1,
    taken: [],
    m4Journey: root,
    driftState: {
      format: 'kairo-drift-state',
      version: 1,
      store: { known: {}, unknown: {}, lk: 0, lu: 0 },
    },
  };
  const archive = { version: 1, turns: [] };
  change(root, record, archive);
  const changeId = '12739b32-f490-4189-9e4e-7ac2c3736933';
  const journey = { action: 'bootstrap', journeyId: root.id };
  const input = { expected: { rootSha256: digest(null), generation }, root, journey };
  const type = 'journey.lifecycle/1';
  const receipt = {
    format: 'kairo-local-command-receipt',
    version: 1,
    changeId,
    type,
    occurredAt,
    scope,
    commandSha256: digest({ scope, type, occurredAt, input }),
    beforeRevision: 3,
    committedRevision: 4,
    recordSha256: digest(record),
    archiveSha256: digest(archive),
    journey: { ...journey, generation, rootSha256: digest(root) },
  };
  return {
    migration,
    snapshot: {
      revision: 4,
      replica: { operations: [], ready: [], pending: [], quarantined: [] },
      outbox: [],
      acknowledgedOutbox: [],
      inbox: [],
      checkpoints: [],
      actor: { sequence: 0, predecessor: null },
      documents: [
        { collection: 'learner-record', id: 'current', value: record },
        { collection: 'learner-archive', id: 'current', value: archive },
        { collection: 'kairo:record-host-commands', id: changeId, value: receipt },
      ],
    },
  };
}

capacityTest(
  'An empty browser accepts its first journey either side of the 04:00 study boundary',
  async () => {
    for (const start of [new Date(2026, 10, 17, 3, 59, 59, 999), new Date(2026, 10, 17, 4)]) {
      const { migration, snapshot } = adoptionFixture(undefined, start);
      assert.equal(await canAdopt(snapshot, migration, scope, true), true);
      for (const change of [
        (root) => {
          root.dayEnd += 1;
          root.guard.until = root.dayEnd;
        },
        (root) => root.daily.visits++,
      ]) {
        const changed = adoptionFixture(change, start);
        assert.equal(await canAdopt(changed.snapshot, migration, scope, true), false);
      }
    }
  },
);

capacityTest(
  'Empty device adoption recognizes only the automatic first journey with its exact receipt',
  async () => {
    const { migration, snapshot } = adoptionFixture();
    const before = globalThis.structuredClone(snapshot);
    assert.equal(await canAdopt(snapshot, migration, scope, true), true);
    assert.deepEqual(snapshot, before);
    assert.equal(await canAdopt(snapshot, migration, scope, false), false, 'personal collections');
    assert.equal(await canAdopt(snapshot, migration, otherLearner, true), false);
    assert.equal(await canAdopt(snapshot, 'other-migration', scope, true), false);
    const bare = globalThis.structuredClone(snapshot);
    bare.documents.pop();
    assert.equal(await canAdopt(bare, migration, scope, true), false, 'unreceipted root');
    delete bare.documents[0].value.m4Journey;
    bare.revision = 3;
    assert.equal(
      await canAdopt(bare, migration, scope, true),
      true,
      'before first automatic write',
    );
  },
);

// The journey as the app itself writes it on the first launch: its own writer, with its own study day.
async function firstLaunch(start, migrationId, markers = new Map()) {
  const record = {};
  const lifecycle = createLifecycle({
    port: {
      binding: () => ({ epoch: 1 }),
      snapshot: () => ({ status: 'active', migrationId, scope, commands: [], revision: 3, record }),
      nextId: () => 'd5ef0030-1692-401b-9127-f2b2827621dd',
      commit: (_expected, root) => {
        record.m4Journey = root;
        return { outcome: 'published', acknowledged: true };
      },
    },
    device: {
      read: (key) => markers.get(key),
      write: (key, value) => {
        markers.set(key, value);
        return true;
      },
      remove: (key) => markers.delete(key),
    },
    buildId: 'a'.repeat(40) + '/' + 'b'.repeat(64),
    core: studyDays,
    clock: () => start.getTime(),
    enabled: true,
    validateCapture: (entries) => entries,
  });
  await lifecycle.ready;
  return { record, lifecycle };
}

capacityTest(
  'Journey holds and off-day markers turn over at 4 AM, including after midnight',
  async () => {
    for (const hour of [0, 3, 4, 23]) {
      const start = new Date(2026, 11, 24, hour, 30);
      const day = hour < 4 ? '2026-12-23' : '2026-12-24';
      const markers = new Map();
      const { migration } = adoptionFixture(undefined, start);
      const { lifecycle } = await firstLaunch(start, migration, markers);
      assert.equal(lifecycle.holdAtDeadline(null).held, true);
      assert.equal(markers.get('bunki-journey:hold').day, day);
      await lifecycle.setSwitch(false);
      assert.equal(markers.get('bunki-journey:off-day'), day);
    }
  },
);

capacityTest(
  'A browser that has only been opened takes a backup, at any hour it was opened',
  async () => {
    for (const hour of [0, 2, 3, 4, 10, 23]) {
      const start = new Date(2026, 11, 24, hour, 30);
      const { migration } = adoptionFixture(undefined, start);
      const { record } = await firstLaunch(start, migration);
      const written = record.m4Journey;
      assert.ok(written, `the first journey is written at ${hour}:30`);
      const { snapshot } = adoptionFixture((root) => Object.assign(root, written), start);
      assert.equal(await canAdopt(snapshot, migration, scope, true), true, `opened at ${hour}:30`);
    }
  },
);

capacityTest(
  'Empty device adoption protects work, unknown fields and ambiguous command history',
  async () => {
    for (const [label, change] of [
      ['daily visit', (r) => r.daily.visits++],
      ['event', (r) => r.daily.events.push({ kind: 'help' })],
      ['goal', (r) => r.goals.push({ id: 'goal' })],
      ['progress', (r) => r.progress.participated++],
      [
        'earlier journey',
        (r) => {
          r.retired = { id: 'old' };
        },
      ],
      ['newer journey', (r) => r.revision++],
      [
        'unknown journey data',
        (r) => {
          r.newData = true;
        },
      ],
      [
        'unknown root',
        (r, record) => {
          record.unknown = 'mine';
        },
      ],
      ['protected archive', (r, record, archive) => archive.turns.push({ content: 'mine' })],
    ]) {
      const { migration, snapshot } = adoptionFixture(change);
      assert.equal(await canAdopt(snapshot, migration, scope, true), false, label);
    }
    for (const [label, alter] of [
      [
        'receipt id',
        (s) => {
          s.documents[2].id = 'different';
        },
      ],
      [
        'receipt type',
        (s) => {
          s.documents[2].value.type = 'host.restore/2';
        },
      ],
      ['receipt history', (s) => s.documents.push(globalThis.structuredClone(s.documents[2]))],
      [
        'command hash',
        (s) => {
          s.documents[2].value.commandSha256 = '0'.repeat(64);
        },
      ],
      [
        'record hash',
        (s) => {
          s.documents[2].value.recordSha256 = '0'.repeat(64);
        },
      ],
      ['intervening revision', (s) => s.revision++],
      ['queued work', (s) => s.outbox.push({})],
      ['operation', (s) => s.replica.operations.push({})],
      ['device edits', (s) => s.actor.sequence++],
    ]) {
      const { migration, snapshot } = adoptionFixture();
      alter(snapshot);
      assert.equal(await canAdopt(snapshot, migration, scope, true), false, label);
    }
  },
);

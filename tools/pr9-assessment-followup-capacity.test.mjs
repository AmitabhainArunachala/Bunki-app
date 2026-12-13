import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';
import { PR9_LEGACY_COMMITS, readGitSource } from './pr9-legacy-fixtures.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
// Large roots and a cold in-memory bundle can occur in any test selected alone.
// The allowance is for a CI machine eight times slower than this one; no assertion uses time.
const capacityTest = (name, body) =>
  test(name, { timeout: 120_000 }, async () => {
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
const runtime = await build({
  ...buildOptions,
  stdin: {
    contents: `
      export { form, item } from './packages/assessment/test/fixtures.ts';
      export { unknownAssessmentRights } from './packages/assessment/src/index.ts';
      export { SYNC_MERGE_POLICY, SYNC_SCHEMA_EPOCH } from './packages/sync/src/operations.ts';
      export { SqliteReplicationStore } from './packages/persistence/src/replication/sqlite.ts';
      export { openNodeSqliteDriver } from './packages/persistence/src/sqlite/node-driver.ts';
      export { encodeLocalJson } from './packages/persistence/src/replication/json.ts';
      export * as assessment from './prototypes/corridor/assessment-v2-controller.mjs';
      export * as learning from './prototypes/corridor/assessment-learning.mjs';
      export { prepareAssessmentFinalization } from './prototypes/corridor/assessment-finalization.mjs';
      export { createRecordApp } from './prototypes/corridor/record-app.mjs';
    `,
    resolveDir: root,
    sourcefile: 'pr9-t2c-runtime.mjs',
  },
});
const {
  form,
  item,
  unknownAssessmentRights,
  SYNC_MERGE_POLICY,
  SYNC_SCHEMA_EPOCH,
  SqliteReplicationStore,
  openNodeSqliteDriver,
  encodeLocalJson,
  assessment,
  learning,
  prepareAssessmentFinalization,
  createRecordApp,
} = await nativeImport(
  `data:text/javascript;base64,${Buffer.from(runtime.outputFiles[0].text).toString('base64')}`,
);

const oldSource = readGitSource(
  PR9_LEGACY_COMMITS.release,
  'prototypes/corridor/assessment-learning.mjs',
);
const oldBuild = await build({
  ...buildOptions,
  stdin: {
    contents: oldSource,
    resolveDir: resolve(root, 'prototypes/corridor'),
    sourcefile: 'assessment-learning.mjs',
    loader: 'js',
  },
});
const oldLearning = await nativeImport(
  `data:text/javascript;base64,${Buffer.from(oldBuild.outputFiles[0].text).toString('base64')}`,
);

const scope = { accountId: 'account:pr9-t2c', learnerId: 'learner:pr9-t2c' };
const binding = { ...scope, sessionId: 'session:pr9-t2c' };
const now = Date.parse('2026-12-13T00:00:00.000Z');
const rights = unknownAssessmentRights();
const examForm = form([item('item:pr9-t2c', { rights })], {
  id: 'form:pr9-t2c',
  rights,
});
const editorialAtStart = {
  status: 'unreviewed',
  policyVersion: null,
  decisionRevisionIds: [],
};

function syntheticFollowup(index) {
  const attemptId = `attempt:pr9-t2c-history-${index}`;
  const attemptRevisionId = `revision:pr9-t2c-history-${index}`;
  const policy = learning.ASSESSMENT_LEARNING_POLICY;
  return {
    id: `assessment-followup:${encodeLocalJson([scope, attemptId, attemptRevisionId, policy]).sha256}`,
    policy,
    scope,
    attemptId,
    attemptRevisionId,
    status: 'stopped',
    evidence: [],
    actions: [],
  };
}

const historicalFollowups = Array.from({ length: 1500 }, (_, index) => syntheticFollowup(index));
function learningRoot(count) {
  return {
    ...learning.createAssessmentLearning(scope),
    followups: historicalFollowups.slice(0, count),
  };
}
function emptyLibrary() {
  return assessment.createAssessmentLibraryV2({ scope });
}
function startOptions(attemptId) {
  return {
    scope,
    attemptId,
    mode: 'timed',
    now,
    editorialAtStart,
    clockSessionId: 'clock:pr9-t2c',
    monotonicMs: 0,
    priorExposure: 'none-reported',
  };
}
function startedLibrary(attemptId) {
  const started = assessment.startAssessmentV2(emptyLibrary(), examForm, startOptions(attemptId));
  return {
    ...emptyLibrary(),
    forms: [...started.forms],
    attempts: [...started.attempts],
    activeAttemptId: started.activeAttemptId,
  };
}
function recordAt(count, library = emptyLibrary()) {
  return {
    v: 2,
    taken: [],
    assessmentLibraryV2: library,
    assessmentLearning: learningRoot(count),
  };
}
function selectRecord(snapshot) {
  return snapshot.documents.find(
    (row) => row.collection === 'learner-record' && row.id === 'current',
  ).value;
}
function digest(value) {
  return encodeLocalJson(value).sha256;
}

async function withStore(record, run) {
  const store = SqliteReplicationStore.open(openNodeSqliteDriver({ location: ':memory:' }), {
    policy: {
      binding,
      schemaEpoch: SYNC_SCHEMA_EPOCH,
      deletionEpoch: 0,
      mergePolicy: SYNC_MERGE_POLICY,
    },
    actor: { deviceId: 'device:pr9-t2c', incarnationId: 'install:pr9-t2c' },
  });
  try {
    await store.commitLocal({
      changeId: 'seed:pr9-t2c',
      binding,
      expectedRevision: 0,
      occurredAt: new Date(now).toISOString(),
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
    await run(store, await store.snapshot());
  } finally {
    await store.close();
  }
}

async function openRecordApp(store) {
  const token = { ownerId: 'owner:pr9-t2c', epoch: 1, sessionId: binding.sessionId };
  const app = await createRecordApp({
    binding,
    writer: {
      capture: () => ({ ...token }),
      assert: (value) => Object.keys(token).every((key) => value[key] === token[key]),
    },
    controller: {
      snapshot: async () => ({ status: 'active', snapshot: await store.snapshot() }),
      commitLocal: async (request) => ({
        status: 'active',
        receipt: await store.commitLocal(request),
      }),
    },
    validateRecord: (value) => {
      if (value.v !== 2 || !Array.isArray(value.taken)) return false;
      assessment.parseAssessmentLibraryV2(value.assessmentLibraryV2, { scope });
      if (value.assessmentLearning != null) {
        learning.parseAssessmentLearning(value.assessmentLearning, scope);
      }
      return true;
    },
    validateArchive: Array.isArray,
  });
  assert.equal(app.current().status, 'active', app.current().reason);
  return app;
}

function expectedStartWithLearning() {
  // Expected product seam: assessment-learning.mjs exports
  // startAssessmentV2WithLearning(record, form, options). It returns the started library,
  // sees both roots inside RecordApp.write's latest-record producer, and enforces admission.
  assert.equal(
    typeof learning.startAssessmentV2WithLearning,
    'function',
    'Missing expected assessment-learning.mjs export: startAssessmentV2WithLearning',
  );
}

for (const count of [1001, 1500]) {
  capacityTest(`PR-9 T2c decoding retains all ${count} follow-ups in order`, () => {
    const raw = learningRoot(count);
    const decoded = learning.parseAssessmentLearning(raw, scope);
    assert.equal(decoded.followups.length, count);
    assert.deepEqual(
      decoded.followups.map((followup) => followup.id),
      raw.followups.map((followup) => followup.id),
    );
    assert.deepEqual(decoded.followups, raw.followups);
  });
}

capacityTest('PR-9 T2c control: duplicate follow-up ids remain invalid', () => {
  const raw = learningRoot(2);
  raw.followups[1] = { ...raw.followups[0] };
  assert.throws(
    () => learning.parseAssessmentLearning(raw, scope),
    (error) => {
      assert.equal(error.message, 'Assessment learning: invalid-followup');
      return true;
    },
  );
});

capacityTest('PR-9 T2c control: format, scope, and suppression limits remain enforced', () => {
  assert.throws(() => learning.parseAssessmentLearning({ ...learningRoot(1), v: 1 }, scope), {
    message: 'Assessment learning: invalid-root',
  });
  assert.throws(
    () =>
      learning.parseAssessmentLearning(learningRoot(1), {
        ...scope,
        learnerId: 'learner:other',
      }),
    { message: 'Assessment learning: invalid-root' },
  );
  const suppressions = {
    ...learningRoot(0),
    suppressions: Array.from({ length: 10_001 }, () => ({})),
  };
  assert.throws(() => learning.parseAssessmentLearning(suppressions, scope), {
    message: 'Assessment learning: invalid-root',
  });
});

capacityTest(
  'PR-9 T2c control: the current library-only start commits with 1,000 follow-ups',
  async () => {
    await withStore(recordAt(1000), async (store) => {
      const app = await openRecordApp(store);
      try {
        const attemptId = 'attempt:pr9-t2c-current-start';
        const result = await app.write((latest) => ({
          patch: {
            v: 2,
            assessmentLibraryV2: assessment.startAssessmentV2(
              latest.assessmentLibraryV2,
              examForm,
              startOptions(attemptId),
            ),
          },
        }));
        assert.equal(result.status, 'active', result.reason);
        assert.equal(result.snapshot.record.assessmentLibraryV2.activeAttemptId, attemptId);
        assert.equal(result.snapshot.record.assessmentLibraryV2.attempts.length, 1);
        assert.equal(result.snapshot.record.assessmentLearning.followups.length, 1000);
      } finally {
        await app.close();
      }
    });
  },
);

capacityTest('PR-9 T2c admission starts an attempt with 999 follow-ups', async () => {
  expectedStartWithLearning();
  await withStore(recordAt(999), async (store, seeded) => {
    const app = await openRecordApp(store);
    try {
      const beforeLearning = digest(selectRecord(seeded).assessmentLearning);
      const attemptId = 'attempt:pr9-t2c-admit-999';
      const result = await app.write((latest) => ({
        patch: {
          v: 2,
          assessmentLibraryV2: learning.startAssessmentV2WithLearning(
            latest,
            examForm,
            startOptions(attemptId),
          ),
        },
      }));
      assert.equal(result.status, 'active', result.reason);
      assert.equal(result.receipt.outcome, 'committed');
      assert.equal(result.snapshot.record.assessmentLibraryV2.activeAttemptId, attemptId);
      assert.equal(result.snapshot.record.assessmentLibraryV2.attempts.length, 1);
      assert.equal(result.snapshot.record.assessmentLearning.followups.length, 999);
      assert.equal(digest(result.snapshot.record.assessmentLearning), beforeLearning);
    } finally {
      await app.close();
    }
  });
});

capacityTest('PR-9 T2c admission refuses starts at 1,000 and 1,001 without a write', async () => {
  expectedStartWithLearning();
  for (const count of [1000, 1001]) {
    await withStore(recordAt(count), async (store, seeded) => {
      const app = await openRecordApp(store);
      try {
        const before = selectRecord(seeded);
        const beforeLibrary = digest(before.assessmentLibraryV2);
        const beforeLearning = digest(before.assessmentLearning);
        await assert.rejects(
          app.write((latest) => ({
            patch: {
              v: 2,
              assessmentLibraryV2: learning.startAssessmentV2WithLearning(
                latest,
                examForm,
                startOptions(`attempt:pr9-t2c-refuse-${count}`),
              ),
            },
          })),
          (error) => {
            assert.equal(error.code, 'followup-capacity');
            return true;
          },
        );
        const afterState = await store.snapshot();
        const after = selectRecord(afterState);
        assert.equal(afterState.revision, seeded.revision);
        assert.equal(digest(after.assessmentLibraryV2), beforeLibrary);
        assert.equal(digest(after.assessmentLearning), beforeLearning);
        assert.equal(after.assessmentLibraryV2.attempts.length, 0);
        assert.equal(after.assessmentLibraryV2.activeAttemptId, null);
        assert.equal(after.assessmentLearning.followups.length, count);
      } finally {
        await app.close();
      }
    });
  }
});

for (const [action, terminalStatus, followupStatus] of [
  ['submit', 'submitted', 'pending-review'],
  ['abandon', 'abandoned', 'stopped'],
]) {
  capacityTest(
    `PR-9 T2c an in-progress attempt can ${action} at 1,000 and append follow-up 1,001`,
    async () => {
      const attemptId = `attempt:pr9-t2c-${action}-1000`;
      const library = startedLibrary(attemptId);
      const record = recordAt(1000, library);
      await withStore(record, async (_store, snapshot) => {
        const request = prepareAssessmentFinalization({
          binding,
          snapshot,
          meta: {
            changeId: `finalize:pr9-t2c-${action}-1000`,
            occurredAt: new Date(now + 1000).toISOString(),
          },
          input: {
            expectedRevision: snapshot.revision,
            scope,
            attemptId,
            expectedRevisionId: library.attempts[0].revisionId,
            clockSessionId: 'clock:pr9-t2c',
            monotonicMs: 1000,
            action: { kind: action },
          },
        });
        const next = request.mutations[0].value;
        const followups = next.assessmentLearning.followups;
        assert.equal(followups.length, 1001);
        assert.deepEqual(
          followups.slice(0, 1000).map((followup) => followup.id),
          historicalFollowups.slice(0, 1000).map((followup) => followup.id),
        );
        assert.equal(followups[1000].attemptId, attemptId);
        assert.equal(followups[1000].status, followupStatus);
        assert.equal(next.assessmentLibraryV2.attempts[0].status, terminalStatus);
        assert(request.operations.length > 0);
        assert.equal(
          request.mutations[2].value.assessment.operations.length,
          request.operations.length,
        );
        assert.equal(
          learning.parseAssessmentLearning(next.assessmentLearning, scope).followups.length,
          1001,
        );
      });
    },
  );
}

capacityTest('PR-9 T2c control: the parser from 62abd3542 refuses 1,001 follow-ups', () => {
  const accepted = oldLearning.parseAssessmentLearning(learningRoot(1000), scope);
  assert.equal(accepted.followups.length, 1000);
  assert.throws(
    () => oldLearning.parseAssessmentLearning(learningRoot(1001), scope),
    (error) => {
      assert.equal(error.message, 'Assessment learning: invalid-root');
      return true;
    },
  );
});

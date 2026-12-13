import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { URL, fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { PR9_LEGACY_COMMITS, readGitSource } from './pr9-legacy-fixtures.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const capacityTest = (name, body) => test(name, { timeout: 30_000 }, body);
const nativeImport = (specifier) => import(/* @vite-ignore */ specifier);

// Node's strip-only TypeScript loader cannot load the real store's parameter
// properties. Compile the unchanged checkout sources in memory. The generated
// corridor core names resolve to their normal source entries in this one bundle,
// which also preserves the replica brand shared by RecordHost and the store.
const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const coreEntries = {
  'modules/reading-core.mjs': 'packages/reading/src/index.ts',
  'modules/feed-core.mjs': 'packages/feed/src/index.ts',
  'modules/assessment-core.mjs': 'packages/assessment/src/index.ts',
  'modules/record-core.mjs': 'scripts/corridor-record-entry.ts',
  'modules/learning-core.mjs': 'scripts/corridor-learning-entry.ts',
};
const generatedCorePlugin = {
  name: 'pr9-generated-cores',
  setup(builder) {
    builder.onResolve({ filter: /modules\/[a-z]+-core\.mjs$/ }, (args) => {
      const name = Object.keys(coreEntries).find((candidate) => args.path.endsWith(candidate));
      return name ? { path: resolve(repositoryRoot, coreEntries[name]) } : null;
    });
  },
};
const runtimeBuild = await build({
  stdin: {
    contents: `
      export { SYNC_MERGE_POLICY, SYNC_SCHEMA_EPOCH } from './packages/sync/src/operations.ts';
      export { SqliteReplicationStore } from './packages/persistence/src/replication/sqlite.ts';
      export { encodeLocalJson } from './packages/persistence/src/replication/json.ts';
      export { openNodeSqliteDriver } from './packages/persistence/src/sqlite/node-driver.ts';
      export * as assessment from './prototypes/corridor/assessment-v2-controller.mjs';
      export * as content from './prototypes/corridor/modules/assessment-core.mjs';
      export { prepareAssessmentFinalization } from './prototypes/corridor/assessment-finalization.mjs';
      export { createRecordHost } from './prototypes/corridor/record-host.mjs';
    `,
    resolveDir: repositoryRoot,
    sourcefile: 'pr9-real-runtime-fixture.mjs',
    loader: 'js',
  },
  plugins: [generatedCorePlugin],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node22',
});
const {
  SYNC_MERGE_POLICY,
  SYNC_SCHEMA_EPOCH,
  SqliteReplicationStore,
  encodeLocalJson,
  openNodeSqliteDriver,
  assessment,
  content,
  prepareAssessmentFinalization,
  createRecordHost,
} = await nativeImport(
  `data:text/javascript;base64,${Buffer.from(runtimeBuild.outputFiles[0].text).toString('base64')}`,
);

const scope = { accountId: 'account:pr9-fixture', learnerId: 'learner:pr9-fixture' };
const policy = {
  binding: { ...scope, sessionId: 'session:pr9-fixture' },
  schemaEpoch: SYNC_SCHEMA_EPOCH,
  deletionEpoch: 0,
  mergePolicy: SYNC_MERGE_POLICY,
};
const actor = { deviceId: 'device:pr9-fixture', incarnationId: 'install:pr9-fixture' };
const now = Date.parse('2026-12-13T00:00:00.000Z');
const occurredAt = new Date(now).toISOString();
const rights = content.unknownAssessmentRights();
const provenance = {
  kind: 'original-human',
  authorRef: 'synthetic-pr9-author',
  processRef: null,
  sources: [],
};
const editorialAtStart = {
  status: 'unreviewed',
  policyVersion: null,
  decisionRevisionIds: [],
};

function syntheticForm(index) {
  const suffix = String(index).padStart(4, '0');
  const item = content.createItemVersion({
    format: 'kairo-assessment-item',
    v: 1,
    id: `item:pr9-${suffix}`,
    provenance,
    rights,
    skill: 'vocabulary',
    task: 'synthetic-choice',
    prompt: '合成テストの問題です。',
    translatedInstruction: 'Synthetic test fixture.',
    rationale: 'Not learner content.',
    passages: [],
    media: [],
    subjects: [],
    response: {
      kind: 'selected',
      options: [
        { id: 'a', text: '一' },
        { id: 'b', text: '二' },
      ],
      answerOptionId: 'a',
    },
  });
  const sectionId = `section:pr9-${suffix}`;
  return content.createFormVersion({
    format: 'kairo-assessment-form',
    v: 1,
    id: `form:pr9-${suffix}`,
    provenance,
    rights,
    title: `Synthetic PR-9 fixture ${suffix}`,
    exam: { family: 'jlpt', track: 'N2' },
    scope: 'short-practice',
    blueprintId: null,
    items: [item],
    passages: [],
    media: [],
    sections: [
      {
        id: sectionId,
        title: 'Synthetic',
        skill: 'vocabulary',
        itemIds: [item.id],
      },
    ],
    timingBlocks: [
      {
        id: `block:pr9-${suffix}`,
        sectionIds: [sectionId],
        durationMs: 60_000,
        clock: 'elapsed-including-interruptions',
        authority: { kind: 'authoring-rule', ruleId: 'synthetic-pr9/v1' },
      },
    ],
    authoring: {
      policyVersion: 'synthetic-pr9/v1',
      countsAre: 'authoring-rules',
      requirements: [],
    },
  });
}

let formCache;
function forms(count) {
  formCache ??= Array.from({ length: 641 }, (_, index) => syntheticForm(index));
  return formCache.slice(0, count);
}

function rawLibrary(formList, attempts = [], activeAttemptId = null) {
  return {
    format: 'kairo-assessment-library',
    v: 2,
    scope,
    forms: formList,
    attempts,
    activeAttemptId,
  };
}

function startOptions(attemptId) {
  return {
    scope,
    attemptId,
    mode: 'timed',
    now,
    editorialAtStart,
    clockSessionId: 'clock:pr9-fixture',
    monotonicMs: 0,
  };
}

function openStore() {
  return SqliteReplicationStore.open(openNodeSqliteDriver({ location: ':memory:' }), {
    policy,
    actor,
  });
}

async function seed(store, record, changeId = 'seed:pr9-fixture') {
  await store.commitLocal({
    changeId,
    binding: policy.binding,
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
  return store.snapshot();
}

function writer() {
  const token = { ownerId: 'owner:pr9-fixture', epoch: 1, sessionId: policy.binding.sessionId };
  return {
    capture: () => ({ ...token }),
    assert: (value) =>
      value.ownerId === token.ownerId &&
      value.epoch === token.epoch &&
      value.sessionId === token.sessionId,
  };
}

function controller(store) {
  return {
    snapshot: async () => ({ status: 'active', snapshot: await store.snapshot() }),
    commitLocal: async (request) => ({
      status: 'active',
      receipt: await store.commitLocal(request),
    }),
  };
}

function validateRecord(record) {
  if (![1, 2].includes(record?.v) || !Array.isArray(record.taken)) return false;
  if (record.assessmentLibraryV2 != null) {
    assessment.parseAssessmentLibraryV2(record.assessmentLibraryV2, { scope });
  }
  return true;
}

async function openHost(store) {
  const host = await createRecordHost({
    controller: controller(store),
    binding: policy.binding,
    writer: writer(),
    validateRecord,
    validateArchive: Array.isArray,
  });
  const current = host.current();
  if (current.status !== 'active') {
    const error = new Error(`Record host initialization ${current.reason}`);
    error.code = current.reason;
    throw error;
  }
  return host;
}

const oldControllerPath = 'prototypes/corridor/assessment-v2-controller.mjs';
const oldSource = readGitSource(PR9_LEGACY_COMMITS.release, oldControllerPath);
const oldBuild = await build({
  stdin: {
    contents: oldSource,
    resolveDir: resolve(repositoryRoot, 'prototypes/corridor'),
    sourcefile: 'assessment-v2-controller.mjs',
    loader: 'js',
  },
  plugins: [generatedCorePlugin],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node22',
});
const oldAssessment = await nativeImport(
  `data:text/javascript;base64,${Buffer.from(oldBuild.outputFiles[0].text).toString('base64')}`,
);

for (const count of [129, 512, 513, 640]) {
  capacityTest(`PR-9 T2 decoding retains all ${count} distinct forms`, () => {
    const raw = rawLibrary(forms(count));
    const decoded = assessment.parseAssessmentLibraryV2(raw, { scope });
    assert.deepEqual(
      decoded.forms.map((form) => form.id),
      raw.forms.map((form) => form.id),
    );
    assert.equal(new Set(decoded.forms.map((form) => form.revisionId)).size, count);
    assert.deepEqual(decoded.attempts, []);
    assert.equal(decoded.activeAttemptId, null);
  });
}

capacityTest('PR-9 T2 admission accepts a new form into a library of 511', () => {
  const decoded = assessment.parseAssessmentLibraryV2(rawLibrary(forms(511)), { scope });
  const started = assessment.startAssessmentV2(
    decoded,
    forms(512)[511],
    startOptions('attempt:admission-511'),
  );
  assert.equal(started.forms.length, 512);
  assert.equal(started.attempts.length, 1);
  assert.equal(started.activeAttemptId, 'attempt:admission-511');
});

capacityTest('PR-9 T2 admission refuses only the new form into a library of 512', () => {
  const decoded = assessment.parseAssessmentLibraryV2(rawLibrary(forms(512)), { scope });
  assert.throws(
    () =>
      assessment.startAssessmentV2(
        decoded,
        forms(513)[512],
        startOptions('attempt:admission-512-new'),
      ),
    (error) => {
      assert.equal(error.code, 'library-capacity');
      assert.equal(error.message, 'Assessment v2 controller library-capacity');
      return true;
    },
  );
  assert.equal(decoded.forms.length, 512);
  assert.equal(decoded.attempts.length, 0);
});

for (const count of [512, 640]) {
  capacityTest(`PR-9 T2 admission starts an existing-form attempt at ${count}`, () => {
    const decoded = assessment.parseAssessmentLibraryV2(rawLibrary(forms(count)), { scope });
    const started = assessment.startAssessmentV2(
      decoded,
      decoded.forms[0],
      startOptions(`attempt:admission-existing-${count}`),
    );
    assert.equal(started.forms.length, count);
    assert.equal(started.attempts.length, 1);
    assert.equal(started.activeAttemptId, `attempt:admission-existing-${count}`);
  });
}

for (const count of [512, 640]) {
  capacityTest(
    `PR-9 T2 finalization at ${count} forms yields operations and a receipt (ci-substitute)`,
    async () => {
      const store = openStore();
      try {
        const attemptId = `attempt:finalize-${count}`;
        const started = assessment.startAssessmentV2(
          assessment.createAssessmentLibraryV2({ scope }),
          forms(1)[0],
          startOptions(attemptId),
        );
        const library = rawLibrary(
          [started.forms[0], ...forms(count).slice(1)],
          started.attempts,
          attemptId,
        );
        const snapshot = await seed(store, { v: 2, taken: [], assessmentLibraryV2: library });
        const request = prepareAssessmentFinalization({
          binding: policy.binding,
          snapshot,
          meta: {
            changeId: `finalize:${count}`,
            occurredAt: new Date(now + 1000).toISOString(),
          },
          input: {
            expectedRevision: snapshot.revision,
            scope,
            attemptId,
            expectedRevisionId: started.attempts[0].revisionId,
            clockSessionId: 'clock:pr9-fixture',
            monotonicMs: 1000,
            action: { kind: 'submit' },
          },
        });
        const receipt = request.mutations[2].value;
        assert(request.operations.length > 0);
        assert.equal(receipt.type, 'host.assessment-finalize/2');
        assert.equal(receipt.assessment.operations.length, request.operations.length);
        assert.equal(receipt.assessment.attemptId, attemptId);
        assert.equal(request.mutations[0].value.assessmentLibraryV2.forms.length, count);
        assert.equal(
          request.mutations[0].value.assessmentLibraryV2.attempts[0].status,
          'submitted',
        );
      } finally {
        await store.close();
      }
    },
  );
}

for (const count of [512, 640]) {
  capacityTest(
    `PR-9 T2 reconciliation passes the proposed-record host check at ${count} (ci-substitute)`,
    async () => {
      const store = openStore();
      let host;
      try {
        await seed(store, {
          v: 2,
          taken: [],
          assessmentLibraryV2: rawLibrary(forms(count)),
          assessmentReceived: {
            format: 'kairo-assessment-received',
            v: 2,
            policy: 'assessment-received-projection/2',
            scope,
            sourceDigest: '0'.repeat(64),
            projectedAt: 0,
            followups: [],
            actions: [],
          },
        });
        host = await openHost(store);
        const result = await host.reconcileReceivedAssessments({
          changeId: `reconcile:${count}`,
          occurredAt,
        });
        assert.equal(result.status, 'active');
        assert.equal(result.receipt.outcome, 'committed');
        assert.equal(result.snapshot.record.assessmentLibraryV2.forms.length, count);
        assert.notEqual(result.snapshot.record.assessmentReceived.sourceDigest, '0'.repeat(64));
      } finally {
        if (host) await host.close();
        await store.close();
      }
    },
  );
}

capacityTest('PR-9 T2 backup export and restore retain all 640 forms (ci-substitute)', async () => {
  const store = openStore();
  let host;
  try {
    const original = { v: 2, taken: [], assessmentLibraryV2: rawLibrary(forms(640)) };
    await seed(store, original);
    host = await openHost(store);
    const exported = await host.exportBackup();
    assert.equal(exported.status, 'active');
    assert.equal(exported.backup.record.assessmentLibraryV2.forms.length, 640);
    const restored = await host.restore(
      { changeId: 'restore:640', occurredAt: new Date(now + 1000).toISOString() },
      exported.backup,
    );
    assert.equal(restored.status, 'active');
    assert.equal(restored.receipt.outcome, 'committed');
    assert.equal(restored.snapshot.record.assessmentLibraryV2.forms.length, 640);
    assert.deepEqual(
      restored.snapshot.record.assessmentLibraryV2.forms.map((form) => form.id),
      original.assessmentLibraryV2.forms.map((form) => form.id),
    );
    assert.equal(
      encodeLocalJson(restored.snapshot.record).sha256,
      encodeLocalJson(exported.backup.record).sha256,
    );
  } finally {
    if (host) await host.close();
    await store.close();
  }
});

capacityTest(
  'PR-9 T2 control: a commit over 1,000,000 values is whole-refused without cutting the record (ci-substitute)',
  async () => {
    const store = openStore();
    try {
      const snapshot = await seed(store, { v: 2, taken: [], marker: 'unchanged' });
      const select = (state) =>
        state.documents.find((row) => row.collection === 'learner-record' && row.id === 'current')
          .value;
      const before = select(snapshot);
      const beforeDigest = encodeLocalJson(before).sha256;
      const oversized = {
        ...before,
        overflow: Array.from({ length: 1_000_001 }, () => 0),
      };
      await assert.rejects(
        store.commitLocal({
          changeId: 'overflow:values',
          binding: policy.binding,
          expectedRevision: snapshot.revision,
          occurredAt: new Date(now + 1000).toISOString(),
          mutations: [
            { kind: 'put', collection: 'learner-record', id: 'current', value: oversized },
          ],
          operations: [],
        }),
        (error) => {
          assert.equal(error.code, 'invalid-request');
          return true;
        },
      );
      const afterState = await store.snapshot();
      const after = select(afterState);
      assert.equal(afterState.revision, snapshot.revision);
      assert.equal(encodeLocalJson(after).sha256, beforeDigest);
      assert.deepEqual(after, before);
      assert.equal(Object.hasOwn(after, 'overflow'), false);
    } finally {
      await store.close();
    }
  },
);

capacityTest('PR-9 T2 control: the v1.2.3 decoder accepts 128 and refuses 129 forms', () => {
  const accepted = oldAssessment.parseAssessmentLibraryV2(rawLibrary(forms(128)), { scope });
  assert.equal(accepted.forms.length, 128);
  assert.throws(
    () => oldAssessment.parseAssessmentLibraryV2(rawLibrary(forms(129)), { scope }),
    (error) => {
      assert.equal(error.code, 'library-capacity');
      assert.equal(error.message, 'Assessment v2 controller library-capacity');
      return true;
    },
  );
});

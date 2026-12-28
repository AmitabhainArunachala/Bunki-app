import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';
import { fixtureDefinitions } from '../prototypes/corridor/tools/corridor-fixture-source.mjs';

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
// Any case can be first to run both decodes when filtered. Allow for 8× slower CI.
const capacityTest = (name, body) => test(name, { timeout: 60_000 }, body);
const nativeImport = (specifier) => import(/* @vite-ignore */ specifier);

// As in T2, share one replica brand between the in-memory store and RecordHost.
// Resolve the generated cores to the checkout sources without building the site.
const root = fileURLToPath(new URL('../', import.meta.url));
const corePath = /modules\/([a-z]+)-core\.mjs$/;
const cores = {
  reading: 'packages/reading/src/index.ts',
  feed: 'packages/feed/src/index.ts',
  assessment: 'packages/assessment/src/index.ts',
  record: 'scripts/corridor-record-entry.ts',
  learning: 'scripts/corridor-learning-entry.ts',
};
const runtime = await build({
  stdin: {
    contents: `
      export { form, item } from './packages/assessment/test/fixtures.ts';
      export { unknownAssessmentRights } from './packages/assessment/src/index.ts';
      export { SYNC_MERGE_POLICY, SYNC_SCHEMA_EPOCH } from './packages/sync/src/operations.ts';
      export { SqliteReplicationStore } from './packages/persistence/src/replication/sqlite.ts';
      export { openNodeSqliteDriver } from './packages/persistence/src/sqlite/node-driver.ts';
      export * as assessment from './prototypes/corridor/assessment-v2-controller.mjs';
      export { createRecordApp } from './prototypes/corridor/record-app.mjs';
    `,
    resolveDir: root,
    sourcefile: 'pr9-t2b-runtime.mjs',
  },
  plugins: [
    {
      name: 'pr9-generated-cores',
      setup(builder) {
        builder.onResolve({ filter: corePath }, ({ path }) => {
          const entry = cores[path.match(corePath)[1]];
          return entry ? { path: resolve(root, entry) } : null;
        });
      },
    },
  ],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node22',
});
const {
  form,
  item,
  unknownAssessmentRights,
  SYNC_MERGE_POLICY,
  SYNC_SCHEMA_EPOCH,
  SqliteReplicationStore,
  openNodeSqliteDriver,
  assessment,
  createRecordApp,
} = await nativeImport(
  `data:text/javascript;base64,${Buffer.from(runtime.outputFiles[0].text).toString('base64')}`,
);

const scope = { accountId: 'account:pr9-t2b', learnerId: 'learner:pr9-t2b' };
const binding = { ...scope, sessionId: 'session:pr9-t2b' };
const now = Date.parse('2026-12-13T00:00:00.000Z');
const rights = unknownAssessmentRights();
function syntheticForm(suffix) {
  return form([item(`item:pr9-${suffix}`, { rights })], { id: `form:pr9-${suffix}`, rights });
}
function rawLibrary(forms) {
  return { ...assessment.createAssessmentLibraryV2({ scope }), forms };
}

// Use the page's export and size measurement with a writable owner and settled drafts.
function pageExportFixture(recordApp) {
  const source = readFileSync(resolve(root, 'prototypes/corridor/corridor.js'), 'utf8');
  const definitions = fixtureDefinitions(source, [
    'plainRecord',
    'finiteNumber',
    'IMPORT_MAX_BYTES',
    'IMPORT_MAX_NODES',
    'recordValueCount',
    'boundedImportValue',
    'buildExportRecord',
  ]);
  return new Function(
    'recordApp',
    `
    const recordEpoch = 1, recordExportable = () => true, recordWritable = () => true;
    const flushRecordDrafts = () => true, recordDraftsSettled = () => true;
    ${definitions}
    return { buildExportRecord, recordValueCount, IMPORT_MAX_NODES };
  `,
  )(recordApp);
}

async function withRecord(record, run, reads = null) {
  const archive = { version: 1, turns: [] };
  const store = SqliteReplicationStore.open(openNodeSqliteDriver({ location: ':memory:' }), {
    policy: {
      binding,
      schemaEpoch: SYNC_SCHEMA_EPOCH,
      deletionEpoch: 0,
      mergePolicy: SYNC_MERGE_POLICY,
    },
    actor: { deviceId: 'device:pr9-t2b', incarnationId: 'install:pr9-t2b' },
  });
  let app;
  try {
    await store.commitLocal({
      changeId: 'seed:pr9-t2b',
      binding,
      expectedRevision: 0,
      occurredAt: new Date(now).toISOString(),
      mutations: [
        { kind: 'put', collection: 'learner-record', id: 'current', value: record },
        { kind: 'put', collection: 'learner-archive', id: 'current', value: archive },
      ],
      operations: [],
    });
    const token = { ownerId: 'owner:pr9-t2b', epoch: 1, sessionId: binding.sessionId };
    app = await createRecordApp({
      binding,
      writer: {
        capture: () => ({ ...token }),
        assert: (value) => Object.keys(token).every((key) => value[key] === token[key]),
      },
      controller: {
        snapshot: async () => {
          reads?.push('full');
          return { status: 'active', migrationId: 'fixture', snapshot: await store.snapshot() };
        },
        ...(reads
          ? {
              async snapshotForPatch(selection) {
                reads.push(selection);
                const snapshot = await store.snapshotForDocuments(selection.keys);
                return { status: 'active', migrationId: 'fixture', snapshot };
              },
            }
          : {}),
        commitLocal: async (request) => ({
          status: 'active',
          receipt: await store.commitLocal(request),
        }),
      },
      validateRecord: (value) =>
        value.v === 2 &&
        Array.isArray(value.taken) &&
        !!assessment.parseAssessmentLibraryV2(value.assessmentLibraryV2, { scope }),
      validateArchive: Array.isArray,
    });
    await run(app, store);
  } finally {
    await app?.close();
    await store.close();
  }
}

capacityTest(
  'PR-9 T2b control: a start commits across the backup limit without a partial export',
  async () => {
    // Each tap adds six values. Starting the first form puts the complete backup
    // one value over the page's ceiling, while the record itself still fits.
    const taps = 83_301;
    const obslog = Array.from({ length: taps }, (_, i) => [
      now - (taps - i) * 60_000,
      'tap',
      'word:合',
      1,
      'pr9',
    ]);
    const record = { v: 2, taken: [], obslog, assessmentLibraryV2: rawLibrary([]) };
    await withRecord(record, async (app) => {
      const { buildExportRecord, recordValueCount, IMPORT_MAX_NODES } = pageExportFixture(app);
      const before = await buildExportRecord();
      assert.equal(before.warning, undefined);
      assert.equal(typeof before.text, 'string');
      const backup = JSON.parse(before.text);
      assert.equal(backup.completeness, 'complete');
      assert.equal(backup.record.obslog.length, taps);
      assert.equal(backup.record.assessmentLibraryV2.attempts.length, 0);
      assert(recordValueCount(backup) <= IMPORT_MAX_NODES);

      const incoming = syntheticForm('incoming');
      const options = {
        scope,
        attemptId: 'attempt:pr9-t2b',
        mode: 'timed',
        now,
        editorialAtStart: { status: 'unreviewed', policyVersion: null, decisionRevisionIds: [] },
        clockSessionId: 'clock:pr9-t2b',
        monotonicMs: 0,
        priorExposure: 'none-reported',
      };
      const result = await app.write((latest) => ({
        patch: {
          v: 2,
          assessmentLibraryV2: assessment.startAssessmentV2(
            latest.assessmentLibraryV2,
            incoming,
            options,
          ),
        },
      }));
      assert.equal(result.status, 'active', result.reason);
      assert.equal(result.receipt.outcome, 'committed');

      // Read the committed record back from the store, including the backup envelope.
      const saved = await app.exportBackup();
      assert.equal(saved.status, 'active', saved.reason);
      assert.equal(saved.revision, result.receipt.committedRevision);
      assert.equal(saved.backup.completeness, 'complete');
      assert.equal(saved.backup.record.obslog.length, taps);
      const library = saved.backup.record.assessmentLibraryV2;
      assert.equal(library.activeAttemptId, options.attemptId);
      assert.equal(library.attempts.length, 1);
      assert.equal(library.attempts[0].attemptId, options.attemptId);
      assert.equal(library.attempts[0].status, 'in-progress');
      assert.equal(library.attempts[0].form.revisionId, incoming.revisionId);
      assert(recordValueCount(saved.backup.record) <= IMPORT_MAX_NODES);
      assert.equal(recordValueCount(saved.backup), IMPORT_MAX_NODES + 1);

      const after = await buildExportRecord();
      assert.equal(after.warning, 'backup-limit');
      assert.equal(after.text, null);
    });
  },
);

function decodeTwice(count) {
  const forms = Array.from({ length: count }, (_, i) => syntheticForm(`${count}-${count - i}`));
  const text = JSON.stringify(rawLibrary(forms));
  // Fresh JSON trees avoid both the owned-library shortcut and reference
  // equality of inputs. Reuse must survive a real read of the same bytes.
  const first = assessment.parseAssessmentLibraryV2(JSON.parse(text), { scope });
  const second = assessment.parseAssessmentLibraryV2(JSON.parse(text), { scope });
  return {
    text,
    original: forms.map((entry) => entry.revisionId),
    first: first.forms.map((entry) => entry.revisionId),
    second: second.forms.map((entry) => entry.revisionId),
    reused: second.forms.filter((entry, i) => entry === first.forms[i]).length,
  };
}

for (const count of [1024, 1025, 4800]) {
  let readings;
  const pair = () => (readings ??= decodeTwice(count));
  capacityTest(`PR-9 T2b both decodes preserve ${count} distinct forms in input order`, () => {
    const { original, first, second } = pair();
    assert.equal(new Set(original).size, count);
    assert.deepEqual(first, original);
    assert.deepEqual(second, original);
  });
  capacityTest(`PR-9 T2b the second decode reuses all ${count} validated form objects`, () => {
    const { reused } = pair();
    assert.equal(
      reused,
      count,
      `Second decode reused ${reused} of ${count} validated form objects`,
    );
  });
  capacityTest(
    `PR-9 T2b control: a changed title under the old digest fails revision-mismatch at ${count}`,
    () => {
      const raw = JSON.parse(pair().text);
      raw.forms[0].title += ' changed';
      assert.throws(() => assessment.parseAssessmentLibraryV2(raw, { scope }), {
        code: 'revision-mismatch',
      });
    },
  );
}

capacityTest(
  'a grade reads only its own receipts, then a full snapshot remains complete',
  async () => {
    const reads = [];
    const record = { v: 2, taken: [], obslog: [], revlog: [], assessmentLibraryV2: rawLibrary([]) };
    await withRecord(
      record,
      async (app, store) => {
        assert.deepEqual(reads, ['full']);
        reads.length = 0;
        for (const grade of [3, 0]) {
          const outcome = await app.write((latest) => ({
            patch: { revlog: [...latest.revlog, [now, 'word:庭', grade]] },
          }));
          assert.equal(outcome.status, 'active', outcome.reason);
          const { changeId, committedRevision } = outcome.receipt;
          assert.deepEqual(
            reads.map((read) => read.revision),
            [committedRevision - 1, committedRevision - 1, committedRevision],
          );
          for (const read of reads) {
            assert.equal(read.migrationId, 'fixture');
            assert.deepEqual(
              read.keys.map((k) => [k.collection, k.id]),
              [
                ['learner-record', 'current'],
                ['learner-archive', 'current'],
                ['kairo:record-host-commands', changeId],
              ],
            );
          }
          reads.length = 0;
        }
        const full = await app.snapshot();
        assert.deepEqual(reads, ['full']);
        assert.deepEqual(
          full.snapshot.record.revlog.map((row) => row[2]),
          [3, 0],
        );
        assert.equal(
          (await store.snapshot()).documents.filter(
            (d) => d.collection === 'kairo:record-host-commands',
          ).length,
          2,
        );
      },
      reads,
    );
  },
);

capacityTest('a newer revision forces a full read before building a grade', async () => {
  const reads = [];
  const record = { v: 2, taken: [], obslog: [], revlog: [], assessmentLibraryV2: rawLibrary([]) };
  await withRecord(
    record,
    async (app, store) => {
      reads.length = 0;
      const other = { ...record, revlog: [[now - 1, 'word:庭', 1]] };
      await store.commitLocal({
        changeId: 'other:grade',
        binding,
        expectedRevision: 1,
        occurredAt: new Date(now).toISOString(),
        mutations: [{ kind: 'put', collection: 'learner-record', id: 'current', value: other }],
        operations: [],
      });
      const outcome = await app.write((latest) => {
        assert.deepEqual(
          reads.map((read) => read.revision ?? read),
          [1, 'full'],
        );
        assert.deepEqual(latest.revlog, other.revlog);
        return { patch: { revlog: [...latest.revlog, [now, 'word:妹', 3]] } };
      });
      assert.equal(outcome.status, 'active', outcome.reason);
      assert.deepEqual(
        reads.map((read) => read.revision ?? read),
        [1, 'full', 2, 3],
      );
      assert.deepEqual(outcome.snapshot.record.revlog, [...other.revlog, [now, 'word:妹', 3]]);
    },
    reads,
  );
});

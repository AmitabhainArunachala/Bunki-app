import { Buffer } from 'node:buffer';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';
import { PR9_LEGACY_COMMITS, readGitSource } from './pr9-legacy-fixtures.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const writerCommit = '23c52ccacc862c7e527016bb57d810c0ef4cf257';
export const olderPath = 'prototypes/corridor/assessment-older-sets.mjs';
const coreEntries = {
  assessment: 'packages/assessment/src/index.ts',
  record: 'scripts/corridor-record-entry.ts',
  learning: 'scripts/corridor-learning-entry.ts',
};

// Each historical bundle owns its entire Bunki dependency graph, including
// the replica brand, shared string validators and generated core entry points.
// Only third-party packages (e.g. Zod) come from the installed node_modules.
// Resolving before a filesystem lookup also works after a writer is deleted.
async function bundle(entry, commit) {
  const result = await build({
    stdin: { contents: entry, resolveDir: root, sourcefile: 'pr9-older-runtime.mjs' },
    plugins: [
      {
        name: 'pr9-older-sources',
        setup(builder) {
          builder.onResolve({ filter: /^(\.|@bunki\/)/ }, ({ path, resolveDir }) => {
            if (relative(root, resolveDir).startsWith('node_modules/')) return;
            const core = path.match(/modules\/([a-z]+)-core\.mjs$/u)?.[1];
            if (!commit) return core ? { path: resolve(root, coreEntries[core]) } : null;
            let file = core ? resolve(root, coreEntries[core]) : resolve(resolveDir, path);
            if (path.startsWith('@bunki/')) {
              const [, name, ...parts] = path.split('/');
              const dir = `packages/${name}`;
              const manifest = JSON.parse(readGitSource(commit, `${dir}/package.json`));
              const key = parts.length ? `./${parts.join('/')}` : '.';
              file = resolve(root, dir, manifest.exports[key]);
            }
            return { path: file, namespace: 'pinned' };
          });
          builder.onLoad({ filter: /.*/, namespace: 'pinned' }, ({ path }) => ({
            contents: readGitSource(commit, relative(root, path)),
            resolveDir: dirname(path),
            loader: path.endsWith('.ts') ? 'ts' : 'js',
          }));
        },
      },
    ],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'node22',
  });
  const code = result.outputFiles[0].text + `\n//# sourceURL=pr9-older-${commit ?? 'current'}.mjs`;
  const url = `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;
  return import(/* @vite-ignore */ url);
}

export const v1 = await bundle(
  `
  export * from './prototypes/corridor/assessment-controller.mjs';
  export { checkpointAttempt } from './packages/assessment/src/index.ts';
  export { revisionOf } from './packages/assessment/src/common.ts';
`,
  writerCommit,
);
const receiver = await bundle(
  `
  export { createReplica, planReceive, SYNC_MERGE_POLICY, SYNC_SCHEMA_EPOCH } from './packages/sync/src/index.ts';
  export { projectReceivedAssessments, assessmentReconciliationSummary } from './prototypes/corridor/assessment-received.mjs';
`,
  PR9_LEGACY_COMMITS.release,
);

export const {
  older,
  v2,
  adaptLegacySet,
  artifactReference,
  form,
  item,
  encodeLocalJson,
  readLocalJson,
  parseAnySyncOperation,
  parseAssessmentOperationV2,
  prepareAssessmentFinalization,
  SqliteReplicationStore,
  openNodeSqliteDriver,
  SYNC_MERGE_POLICY,
  SYNC_SCHEMA_EPOCH,
} = await bundle(`
  ${existsSync(resolve(root, olderPath)) ? `export * as older from './${olderPath}';` : ''}
  export * as v2 from './prototypes/corridor/assessment-v2-controller.mjs';
  export { prepareAssessmentFinalization } from './prototypes/corridor/assessment-finalization.mjs';
  export { adaptLegacySet, artifactReference } from './packages/assessment/src/index.ts';
  export { form, item } from './packages/assessment/test/fixtures.ts';
  export { parseAnySyncOperation, parseAssessmentOperationV2, SYNC_MERGE_POLICY, SYNC_SCHEMA_EPOCH } from './packages/sync/src/index.ts';
  export { encodeLocalJson, readLocalJson } from './packages/persistence/src/replication/json.ts';
  export { SqliteReplicationStore } from './packages/persistence/src/replication/sqlite.ts';
  export { openNodeSqliteDriver } from './packages/persistence/src/sqlite/node-driver.ts';
`);

const readJson = (file) => JSON.parse(readFileSync(resolve(root, file), 'utf8'));
const mock = 'prototypes/corridor/data/mock';
export const sets = readJson(`${mock}/index.json`).sets.map(({ file }) =>
  readJson(`${mock}/sets/${file}`),
);
const pinsPath = 'packages/assessment/test/media-compatibility.json';
const legacyPins = (rows) => rows.filter(({ name }) => name.startsWith('legacy-'));
export const originalPins = legacyPins(JSON.parse(readGitSource(writerCommit, pinsPath)));
export const currentPins = legacyPins(readJson(pinsPath));

export const scope = { accountId: 'account:older-a', learnerId: 'learner:older-a' };
const binding = { ...scope, sessionId: 'session:older-a' };
const now = Date.parse('2026-12-13T00:00:00.000Z');
export const options = (id) => ({
  scope,
  attemptId: `v2:${id}`,
  now,
  clockSessionId: 'clock:older-a',
  monotonicMs: 1234,
});
export const empty = () => v2.createAssessmentLibraryV2({ scope });

function legacyStart(set, library = v1.createLibrary({ scope })) {
  return v1.startLegacyPractice(library, set, {
    scope,
    attemptId: `v1:${set.setId}`,
    now: now - 60_000,
  });
}

export function legacyCommand(library, command, fields = {}) {
  const [attempt] = library.attempts;
  return command(library, {
    scope,
    attemptId: attempt.attemptId,
    expectedRevisionId: attempt.revisionId,
    commandId: `cmd:${attempt.revision}`,
    now: Date.parse(attempt.recordedAt) + 100,
    elapsedDeltaMs: 100,
    ...fields,
  });
}

// Finish answering, then go back across the first section boundary before
// grading. Both the unfinished checkpoint and the submitted oracle are real
// writer outputs. Alternate hits and misses even on sets with repeated keys.
const sources = new Map();
export function sourceFor(set) {
  if (!sources.has(set.setId)) {
    let library = legacyStart(set);
    for (const [index, question] of set.sections.flatMap((section) => section.items).entries()) {
      if (index) library = legacyCommand(library, v1.movePractice, { index });
      const choiceIndex = (question.right + (index % 2)) % question.opts.length;
      library = legacyCommand(library, v1.answerPractice, { choiceIndex });
    }
    library = legacyCommand(library, v1.movePractice, { index: set.sections[0].items.length - 1 });
    sources.set(set.setId, library);
  }
  return sources.get(set.setId);
}

export function sparseSource(set) {
  const evidence = v1.importLegacyHistory(v1.createLibrary({ scope }), {
    scope,
    mockRun: { setId: set.setId, level: set.level, ix: 3, answers: Array(18).fill(2) },
  });
  let source = legacyStart(set, evidence);
  source = legacyCommand(source, v1.answerPractice, { choiceIndex: 0 });
  source = legacyCommand(source, v1.recordPracticeAssistance, { assistance: 'dictionary' });
  source = legacyCommand(source, v1.answerPractice, { choiceIndex: 1 });
  source = legacyCommand(source, v1.movePractice, { index: 1 }); // visited, unanswered
  source = legacyCommand(source, v1.movePractice, { index: 10 }); // questions 3–10 skipped
  source = legacyCommand(source, v1.answerPractice, { choiceIndex: 3 });
  source = legacyCommand(source, v1.movePractice, { index: 9 }); // back across the section
  return { source, evidence };
}

// v1 permits cursor.itemId === null, even though the old UI never requests
// that checkpoint. Seal and parse it normally so refusal cannot be caused by
// a stale revision. An open v2 block needs a non-null item (attempt-v2.ts).
export function withoutCursor(source) {
  const [prior] = source.attempts;
  const next = v1.checkpointAttempt(source.forms[0].form, prior, {
    expectedRevisionId: prior.revisionId,
    recordedAt: prior.recordedAt,
    cursor: { ...prior.cursor, itemId: null },
    timings: prior.timings,
    clockStatus: prior.clockStatus,
    facts: [],
    status: 'in-progress',
  });
  return v1.parseLibrary({ ...source, attempts: [next] }, { scope });
}

// Keep the outer digest and the answer's matching fact consistent. A check of
// the attempt digest alone cannot establish that the form permits this answer.
export function badPin(source, field, key, value) {
  const bad = JSON.parse(JSON.stringify(source));
  const [attempt] = bad.attempts;
  if (field === 'form') attempt.form[key] = value;
  else {
    const [answer] = attempt.answers;
    const fact = attempt.facts.find((row) => row.id === answer.lastResponseFactId);
    answer[field][key] = value;
    fact[field][key] = value;
  }
  delete attempt.revisionId;
  delete attempt.sha256;
  bad.attempts[0] = v1.revisionOf('attempt', attempt);
  return bad;
}

export function command(library, action) {
  const attempt = library.attempts.find((row) => row.attemptId === library.activeAttemptId);
  return v2.commandAssessmentV2(library, {
    scope,
    attemptId: attempt.attemptId,
    expectedRevisionId: attempt.revisionId,
    clockSessionId: attempt.clock.sessionId,
    now: attempt.recordedAt + 100,
    monotonicMs: attempt.clock.lastMonotonicMs + 100,
    action,
  });
}

export const recordOf = (snapshot) =>
  snapshot.documents.find((row) => row.collection === 'learner-record' && row.id === 'current')
    .value;

export function submission(snapshot) {
  const { attempt } = v2.selectAssessmentV2(recordOf(snapshot).assessmentLibraryV2);
  return prepareAssessmentFinalization({
    binding,
    snapshot,
    meta: {
      changeId: `finish:${snapshot.revision}`,
      occurredAt: new Date(attempt.recordedAt + 100).toISOString(),
    },
    input: {
      expectedRevision: snapshot.revision,
      scope,
      attemptId: attempt.attemptId,
      expectedRevisionId: attempt.revisionId,
      clockSessionId: attempt.clock.sessionId,
      monotonicMs: attempt.clock.lastMonotonicMs + 100,
      action: { kind: 'submit' },
    },
    resolveSubject: (key) => {
      const split = key.indexOf(':');
      return { t: key.slice(0, split), id: key.slice(split + 1) };
    },
  });
}

export function putRecord(store, record, revision) {
  return store.commitLocal({
    changeId: `record:${revision}`,
    binding,
    expectedRevision: revision,
    occurredAt: new Date(now + revision * 10_000).toISOString(),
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

// One fresh in-memory sender per sitting. Its first journal entry can be
// delivered alone to a blank peer without a missing actor predecessor.
export async function submit(library, source, inspect = (snapshot) => snapshot) {
  const store = SqliteReplicationStore.open(openNodeSqliteDriver({ location: ':memory:' }), {
    policy: {
      binding,
      schemaEpoch: SYNC_SCHEMA_EPOCH,
      deletionEpoch: 0,
      mergePolicy: SYNC_MERGE_POLICY,
    },
    actor: { deviceId: 'device:older-a', incarnationId: 'install:older-a' },
  });
  try {
    await putRecord(
      store,
      {
        v: 2,
        taken: [],
        srs: {},
        revlog: [],
        assessmentLibrary: source,
        assessmentLibraryV2: library,
      },
      0,
    );
    await store.commitLocal(submission(await store.snapshot()));
    return await inspect(await store.snapshot(), store);
  } finally {
    await store.close();
  }
}

export function receiveAtRelease(operations) {
  const policy = {
    binding: { ...scope, sessionId: 'session:release' },
    schemaEpoch: receiver.SYNC_SCHEMA_EPOCH,
    deletionEpoch: 0,
    mergePolicy: receiver.SYNC_MERGE_POLICY,
  };
  const plan = receiver.planReceive(receiver.createReplica(policy), {
    binding: policy.binding,
    operations: JSON.parse(JSON.stringify(operations)),
  });
  const { record, views } = receiver.projectReceivedAssessments({
    snapshot: {
      policy,
      replica: plan.next,
      documents: [{ collection: 'learner-record', id: 'current', value: { v: 2, taken: [] } }],
    },
    at: now + 60_000,
  });
  const summary = receiver.assessmentReconciliationSummary(record, views);
  return {
    accepted: plan.insert.length,
    followup: record.assessmentReceived?.followups[0]?.status ?? null,
    state: summary.state,
    pendingFollowups: summary.pendingFollowups,
  };
}

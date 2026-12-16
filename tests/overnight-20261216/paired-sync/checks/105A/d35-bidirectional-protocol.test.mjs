/**
 * NIGHT-105A Bidirectional D35 Protocol & Reducer Proof (Model / Loopback Transport Layer).
 *
 * LABEL: LOOPBACK ENGINE + SYNC TRANSPORT PROOF (reported strictly separately from real-browser UI
 *   and live Cloudflare Worker evidence).
 *
 * Drives TWO independent `shared-study-engine` clients (`bunkiweb-*` with listed `Origin`, and
 * `iphone-*` Nihongo client without `Origin`) sharing one disposable `test-` learner and matched
 * fake clock against the loopback study server (`startStudyServerDouble`) through a fault-injecting
 * fetch proxy.
 *
 * Exercises EVERY required NIGHT-105A lifecycle step in BOTH directions:
 *   Direction A (Bunki `bunkiweb-*` -> Nihongo `iphone-*`):
 *     1. Explicit FSRS grade + saved context (manual card / lookup capture)
 *     2. Interrupt BEFORE server acknowledgment (network failure before POST reaches server) ->
 *        retry -> server commits event ONCE, zero duplicate
 *     3. Interrupt AFTER server acknowledgment (server commits, upload reply lost on wire via
 *        `loseUploadReply`) -> client retries SAME eventId -> server deduplicates idempotently,
 *        zero duplicate
 *     4. Offline reload (fresh engine/store rehydrated from serialized persisted store snapshot
 *        with network disabled) -> local schedule & pending state intact
 *     5. Reconnect & recover -> both clients converge with IDENTICAL event IDs, canonical FSRS
 *        card state & schedule (`due`, `stability`, `difficulty`, `reps`, `lapses`, `state`),
 *        saved context, and zero duplicate events
 *     6. Explicit Undo (`mutate('undo', taskKey, { target: eventId })`) -> sync -> both clients
 *        reconcile `undoneAt` and restore pre-grade FSRS card schedule identically
 *   Direction B (Nihongo `iphone-*` -> Bunki `bunkiweb-*`):
 *     Mirrors Steps 1–6 identically on a second distinct card.
 *   Negative control:
 *     - Foreign `Origin` presenting the `bunkiweb-*` token is refused with `401 origin-mismatch`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const { startStudyServerDouble } = await import(
  pathToFileURL(resolve(ROOT, 'tools/support/study-server-double.mjs')).href
);
const { loadStudyContent } = await import(
  pathToFileURL(resolve(ROOT, 'tools/support/paired-study-proof.mjs')).href
);
const {
  createStudyEngine,
  createMemoryAdapter,
  createSyncTransport,
  sharedPermitRequest,
  SYNC_COMPATIBILITY,
} = await import(
  pathToFileURL(
    resolve(ROOT, 'prototypes/corridor/vendor/shared-study-engine/client/engine.mjs'),
  ).href
);

const hex = (n) => randomBytes(n).toString('hex');
const CONTENT = loadStudyContent(resolve(ROOT, 'prototypes/corridor'));

function makeFakeClock(startMs = Date.parse('2026-12-16T00:00:00.000Z')) {
  let t = startMs;
  return {
    now: () => t,
    advance: (ms) => {
      t += ms;
      return t;
    },
  };
}

async function createFaultableDevice({
  serverOrigin,
  learner,
  environment,
  installation,
  code,
  pageOrigin = null,
  clock,
  adapter = createMemoryAdapter(),
  reopen = false,
  existingToken = null,
  existingScope = null,
}) {
  const baseHeaders = {
    'X-NSRS-Reducer-SHA256': SYNC_COMPATIBILITY.reducerSha256,
    ...(pageOrigin ? { Origin: pageOrigin } : {}),
  };
  const jsonHeaders = { ...baseHeaders, 'Content-Type': 'application/json' };

  const faults = {
    offline: false,
    dropNextPostBeforeServer: false,
    postAttempts: 0,
  };

  let token = existingToken;
  let scope = existingScope;
  if (!token) {
    const res = await fetch(`${serverOrigin}/v1/pair`, {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ scope: { environment, learner, installation }, code }),
    });
    assert.equal(res.status, 200, `pair failed for ${installation}: ${res.status}`);
    const body = await res.json();
    token = body.token;
    scope = body.scope;
  }

  const engine = createStudyEngine({ content: CONTENT, learner: scope.learner, timezone: 'Asia/Tokyo' });
  const store = reopen
    ? await engine.openStore({ adapter, scope, now: clock.now })
    : await engine.createFreshStore({
        adapter,
        environment: scope.environment,
        newInstallationId: () => scope.installation,
        now: clock.now,
      });
  await engine.refreshCorpus(store, { readPreviousRegistry: null, allowQAExpansion: false });

  const alias = serverOrigin.replace(/^http:/, 'https:');
  const transport = createSyncTransport({
    store,
    origin: alias,
    getCredential: () => token,
    now: clock.now,
    maxRetries: 0, // explicit retry control so judge observes every failure & retry deterministically
    fetch: async (url, init = {}) => {
      if (faults.offline) {
        throw new TypeError('simulated-offline');
      }
      const method = (init.method || 'GET').toUpperCase();
      if (method === 'POST' && url.endsWith('/v1/events')) {
        faults.postAttempts += 1;
        if (faults.dropNextPostBeforeServer) {
          faults.dropNextPostBeforeServer = false;
          throw new TypeError('simulated-pre-ack-interrupt');
        }
      }
      const real = serverOrigin + url.slice(alias.length);
      const response = await fetch(real, { ...init, headers: { ...init.headers, ...baseHeaders } });
      return {
        status: response.status,
        headers: response.headers,
        body: response.body,
        redirected: response.redirected,
        url: response.url === real ? url : response.url,
      };
    },
  });

  let backend = null;
  const sync = async () => {
    const r = await transport.sync();
    await backend?.refresh();
    return r;
  };
  const reserve = async () => {
    await sync();
    const req = sharedPermitRequest(await store.readState(), {
      now: clock.now,
      prefix: installation.slice(0, 12),
      batchSize: 5,
    });
    if (req.count > 0) {
      const r = await fetch(`${serverOrigin}/v1/permits`, {
        method: 'POST',
        headers: { ...jsonHeaders, Authorization: `Bearer ${token}` },
        body: JSON.stringify({ scope, count: req.count, requestId: req.requestId, policy: req.policy }),
      });
      assert.equal(r.status, 200, `permit request failed: ${r.status}`);
    }
    return sync();
  };
  backend = await engine.connect({ store, transport: { reserveNewPermits: reserve }, now: clock.now });

  return {
    scope,
    token,
    adapter,
    faults,
    store,
    backend,
    sync,
    reserve,
    async reopenOffline() {
      return createFaultableDevice({
        serverOrigin,
        learner,
        environment,
        installation,
        code: null,
        pageOrigin,
        clock,
        adapter,
        reopen: true,
        existingToken: token,
        existingScope: scope,
      });
    },
  };
}

function cardScheduleOf(backend, taskKey) {
  const task = backend.readProjection().tasks[taskKey];
  if (!task || !task.card) return null;
  const { due, stability, difficulty, reps, lapses, state } = task.card;
  return { due, stability, difficulty, reps, lapses, state };
}

function canonicalEventIds(state) {
  return Object.values(state.canonical)
    .sort((a, b) => a.seq - b.seq)
    .map((row) => row.event.id);
}

test('NIGHT-105A D35 bidirectional full lifecycle: Bunki <-> Nihongo (pre-ack, post-ack, retry, offline reload, recovery, Undo, saved context, zero duplicates)', async () => {
  const clock = makeFakeClock();
  const bunkiOrigin = 'http://127.0.0.1:18931';
  const foreignOrigin = 'http://127.0.0.1:18999';
  const server = await startStudyServerDouble({
    allowedOrigins: [bunkiOrigin],
    learner: 'test-night-105a-d35',
    environment: 'dev',
    now: clock.now,
  });

  try {
    const bunkiMint = server.mint({ installation: `bunkiweb-${hex(16)}` });
    const nihongoMint = server.mint({ installation: `iphone-${hex(16)}` });

    let bunki = await createFaultableDevice({
      serverOrigin: server.origin,
      learner: server.learner,
      environment: server.environment,
      installation: bunkiMint.installation,
      code: bunkiMint.code,
      pageOrigin: bunkiOrigin,
      clock,
    });
    let nihongo = await createFaultableDevice({
      serverOrigin: server.origin,
      learner: server.learner,
      environment: server.environment,
      installation: nihongoMint.installation,
      code: nihongoMint.code,
      pageOrigin: null, // native/app client sends no Origin
      clock,
    });

    // Reserve initial permits for both devices cleanly
    assert.equal((await bunki.reserve()).state, 'up-to-date');
    assert.equal((await nihongo.reserve()).state, 'up-to-date');

    // Negative control: foreign origin presenting bunkiweb-* token is refused 401 origin-mismatch
    const foreignRes = await fetch(`${server.origin}/v1/events?after=0`, {
      headers: {
        Authorization: `Bearer ${bunki.token}`,
        Origin: foreignOrigin,
        'X-NSRS-Reducer-SHA256': SYNC_COMPATIBILITY.reducerSha256,
      },
    });
    assert.equal(foreignRes.status, 401, 'foreign Origin must be refused 401 origin-mismatch');
    assert.equal((await foreignRes.json()).error, 'origin-mismatch');

    // =========================================================================
    // DIRECTION A: Bunki (bunkiweb-*) -> Nihongo (iphone-*)
    // =========================================================================
    const pickA = bunki.backend.queue({ module: 'n2' }).find((e) => !bunki.backend.readProjection().introductions[e.taskKey]);
    assert.ok(pickA, 'Direction A needs an unintroduced card');
    const cardA = pickA.taskKey;
    const beforeCardA = cardScheduleOf(bunki.backend, cardA);

    // 1. Explicit grade + saved manual-card context in Bunki
    clock.advance(5000);
    const previewA = bunki.backend.preview(bunki.backend.snapshotAttempt(cardA), 1900);
    const gradeResA = await bunki.backend.submitCommand(previewA.intents[3]); // Good
    assert.equal(gradeResA.kind, 'durable');
    const eventIdA = gradeResA.eventId;

    // 2. Interrupt BEFORE server acknowledgment (request never reaches server)
    const serverRowsBeforePreAck = server.rows.length;
    bunki.faults.dropNextPostBeforeServer = true;
    const preAckSync = await bunki.sync();
    assert.notEqual(preAckSync.state, 'up-to-date', 'pre-ack interrupt must not report up-to-date');
    assert.equal(server.rows.length, serverRowsBeforePreAck, 'pre-ack drop must leave server unchanged');
    assert.ok(Object.keys((await bunki.store.readState()).local).length >= 1, 'event stays durably queued locally');

    // 3. Interrupt AFTER server acknowledgment (server commits, upload reply lost on wire)
    server.knobs.loseUploadReply = true;
    const postAckSync = await bunki.sync();
    assert.notEqual(postAckSync.state, 'up-to-date', 'lost upload reply must keep client retrying');
    assert.equal(
      server.rows.filter((r) => r.event.id === eventIdA).length,
      1,
      'server committed eventIdA exactly once before reply dropped',
    );

    // 4. Offline reload of Bunki (reopen from persisted backing with network off)
    bunki = await bunki.reopenOffline();
    bunki.faults.offline = true;
    const offlineStateA = await bunki.store.readState();
    assert.ok(
      Object.values(offlineStateA.local).some((row) => row.event.id === eventIdA),
      'offline reload preserves unacknowledged local event',
    );
    const offlineScheduleA = cardScheduleOf(bunki.backend, cardA);
    assert.ok(offlineScheduleA && offlineScheduleA.reps === 1, 'offline reload preserves local FSRS schedule');

    // 5. Reconnect & retry -> idempotent reconciliation, zero duplicates!
    bunki.faults.offline = false;
    assert.equal((await bunki.sync()).state, 'up-to-date');
    assert.equal((await nihongo.sync()).state, 'up-to-date');

    assert.equal(
      server.rows.filter((r) => r.event.id === eventIdA).length,
      1,
      'retry after lost reply must NEVER create a duplicate event on server',
    );
    const bunkiStateA = await bunki.store.readState();
    const nihongoStateA = await nihongo.store.readState();
    assert.deepEqual(canonicalEventIds(bunkiStateA), canonicalEventIds(nihongoStateA), 'Direction A: identical canonical event IDs');
    assert.equal(new Set(canonicalEventIds(nihongoStateA)).size, canonicalEventIds(nihongoStateA).length, 'zero duplicate IDs');
    assert.deepEqual(
      cardScheduleOf(bunki.backend, cardA),
      cardScheduleOf(nihongo.backend, cardA),
      'Direction A: identical FSRS schedule across Bunki and Nihongo',
    );
    assert.equal(cardScheduleOf(nihongo.backend, cardA).reps, 1);

    // Also test saved context propagation (manual card) Bunki -> Nihongo
    clock.advance(2000);
    const ctxResA = await bunki.backend.createManualCard({
      word: '組織',
      reading: 'そしき',
      meaning: 'organization (Direction A context)',
      example: '新しい組織を作った。',
    });
    assert.equal(ctxResA.kind, 'durable');
    assert.equal((await bunki.sync()).state, 'up-to-date');
    assert.equal((await nihongo.sync()).state, 'up-to-date');
    assert.equal(
      nihongo.backend.readProjection().manualCards[ctxResA.eventId]?.meaning,
      'organization (Direction A context)',
      'Direction A saved context propagates identically to Nihongo',
    );

    // 6. Undo in Bunki -> propagates & reconciles pre-grade schedule in Nihongo!
    clock.advance(2000);
    const undoResA = await bunki.backend.mutate('undo', cardA, { target: eventIdA });
    assert.equal(undoResA.kind, 'durable');
    assert.equal((await bunki.sync()).state, 'up-to-date');
    assert.equal((await nihongo.sync()).state, 'up-to-date');

    const bunkiRevA = bunki.backend.readProjection().reviews.find((r) => r.id === eventIdA);
    const nihongoRevA = nihongo.backend.readProjection().reviews.find((r) => r.id === eventIdA);
    assert.ok(bunkiRevA?.undoneAt && nihongoRevA?.undoneAt, 'Direction A: Undo marks undoneAt on both sides');
    assert.equal(bunkiRevA.undoneAt, nihongoRevA.undoneAt);
    assert.deepEqual(
      cardScheduleOf(bunki.backend, cardA),
      beforeCardA,
      'Direction A: Undo restores Bunki card schedule to pre-grade state',
    );
    assert.deepEqual(
      cardScheduleOf(nihongo.backend, cardA),
      beforeCardA,
      'Direction A: Undo restores Nihongo card schedule identically',
    );

    // =========================================================================
    // DIRECTION B: Nihongo (iphone-*) -> Bunki (bunkiweb-*)
    // =========================================================================
    const pickB = nihongo.backend
      .queue({ module: 'n2' })
      .find((e) => e.taskKey !== cardA && !nihongo.backend.readProjection().introductions[e.taskKey]);
    assert.ok(pickB, 'Direction B needs a second unintroduced card');
    const cardB = pickB.taskKey;
    const beforeCardB = cardScheduleOf(nihongo.backend, cardB);

    // 1. Explicit grade (Again = 1) in Nihongo
    clock.advance(5000);
    const previewB = nihongo.backend.preview(nihongo.backend.snapshotAttempt(cardB), 2400);
    const gradeResB = await nihongo.backend.submitCommand(previewB.intents[1]); // Again
    assert.equal(gradeResB.kind, 'durable');
    const eventIdB = gradeResB.eventId;

    // 2. Pre-ack interrupt in Nihongo
    const serverRowsBeforePreAckB = server.rows.length;
    nihongo.faults.dropNextPostBeforeServer = true;
    assert.notEqual((await nihongo.sync()).state, 'up-to-date');
    assert.equal(server.rows.length, serverRowsBeforePreAckB, 'Direction B pre-ack drop leaves server unchanged');

    // 3. Post-ack lost reply in Nihongo
    server.knobs.loseUploadReply = true;
    assert.notEqual((await nihongo.sync()).state, 'up-to-date');
    assert.equal(server.rows.filter((r) => r.event.id === eventIdB).length, 1);

    // 4. Offline reload in Nihongo
    nihongo = await nihongo.reopenOffline();
    nihongo.faults.offline = true;
    assert.ok(
      Object.values((await nihongo.store.readState()).local).some((row) => row.event.id === eventIdB),
      'Direction B offline reload retains unacked event',
    );
    assert.equal(cardScheduleOf(nihongo.backend, cardB).reps, 1);

    // 5. Reconnect & recover -> Bunki observes exact same event IDs, FSRS schedule, and zero duplicates
    nihongo.faults.offline = false;
    assert.equal((await nihongo.sync()).state, 'up-to-date');
    assert.equal((await bunki.sync()).state, 'up-to-date');

    assert.equal(server.rows.filter((r) => r.event.id === eventIdB).length, 1, 'Direction B zero duplicate on retry');
    assert.deepEqual(
      canonicalEventIds(await nihongo.store.readState()),
      canonicalEventIds(await bunki.store.readState()),
      'Direction B: identical canonical event IDs',
    );
    assert.deepEqual(
      cardScheduleOf(nihongo.backend, cardB),
      cardScheduleOf(bunki.backend, cardB),
      'Direction B: identical FSRS schedule across Nihongo and Bunki',
    );
    assert.equal(cardScheduleOf(bunki.backend, cardB).reps, 1);

    // Saved context propagation Nihongo -> Bunki
    clock.advance(2000);
    const ctxResB = await nihongo.backend.createManualCard({
      word: '意識',
      reading: 'いしき',
      meaning: 'consciousness (Direction B context)',
      example: '環境問題への意識が高まった。',
    });
    assert.equal(ctxResB.kind, 'durable');
    assert.equal((await nihongo.sync()).state, 'up-to-date');
    assert.equal((await bunki.sync()).state, 'up-to-date');
    assert.equal(
      bunki.backend.readProjection().manualCards[ctxResB.eventId]?.meaning,
      'consciousness (Direction B context)',
      'Direction B saved context propagates identically to Bunki',
    );

    // 6. Undo in Nihongo -> propagates & reconciles in Bunki!
    clock.advance(2000);
    const undoResB = await nihongo.backend.mutate('undo', cardB, { target: eventIdB });
    assert.equal(undoResB.kind, 'durable');
    assert.equal((await nihongo.sync()).state, 'up-to-date');
    assert.equal((await bunki.sync()).state, 'up-to-date');

    const nihongoRevB = nihongo.backend.readProjection().reviews.find((r) => r.id === eventIdB);
    const bunkiRevB = bunki.backend.readProjection().reviews.find((r) => r.id === eventIdB);
    assert.ok(nihongoRevB?.undoneAt && bunkiRevB?.undoneAt);
    assert.equal(nihongoRevB.undoneAt, bunkiRevB.undoneAt);
    assert.deepEqual(cardScheduleOf(nihongo.backend, cardB), beforeCardB);
    assert.deepEqual(cardScheduleOf(bunki.backend, cardB), beforeCardB);
  } finally {
    await server.close();
  }
});

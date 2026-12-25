/* global process, URL, EventTarget, Response, Event */
import assert from 'node:assert/strict';
import { mock } from 'node:test';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
import { readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { createBunkiStudyAdapter } from '../prototypes/corridor/study-engine-adapter.mjs';
import { createSharedStudySync } from '../prototypes/corridor/shared-study-sync.mjs';
import {
  createMemoryAdapter,
  dayBounds,
  payloadHash,
} from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
const root = new URL('../prototypes/corridor/', import.meta.url),
  fixture = JSON.parse(readFileSync(new URL('tools/fixtures/shared-srs-contracts.json', root)));
const catalog = fixture.cards,
  pin = JSON.parse(
    readFileSync(new URL('vendor/shared-study-engine/client/vendor/fsrs-pin.json', root)),
  );
const content = {
  pin,
  catalog,
  registry: {
    tasks: catalog.map(({ taskKey, noteGuid, contractId, passageId, lexemeId }) => ({
      taskKey,
      noteGuid,
      contractId,
      passageId,
      lexemeId,
    })),
    notes: catalog.map(({ noteGuid, module }) => ({ noteGuid, module })),
    passages: [],
    examples: [],
  },
};
async function setup(config = {}) {
  let online = true,
    visible = true,
    sequence = 0,
    failBeforeAccept = 0,
    retryAfter = null,
    interruptedClose = false,
    invalidAck = false,
    auth = false;
  const scope = {
      learner: 'test-shared-audio',
      environment: 'test-shared-audio',
      installation: 'test-lifecycle-bunki',
    },
    target = new EventTarget(),
    rows = [],
    requests = [],
    bodies = [];
  const request = async (url, init) => {
    requests.push(url);
    let reply,
      status = 200;
    if (auth) {
      status = 401;
      reply = { scope };
    } else if (retryAfter !== null && init.method === 'POST') {
      status = 429;
      reply = { scope };
    } else if (init.method === 'POST') {
      bodies.push(init.body);
      if (failBeforeAccept-- > 0) throw Error('synthetic-network-error');
      const body = JSON.parse(init.body);
      for (const row of body.events)
        if (!rows.some((r) => r.event.id === row.event.id))
          rows.push({ ...row, seq: rows.length + 1, rt: Date.now(), authority: 'device' });
      if (init.keepalive && interruptedClose) throw Error('connection-lost-after-server-commit');
      reply = {
        scope,
        head: rows.length,
        acks: body.events.map(({ event, bodyHash }) => ({
          id: event.id,
          bodyHash,
          ...(!invalidAck ? { seq: rows.find((r) => r.event.id === event.id).seq } : {}),
        })),
      };
    } else
      reply = {
        scope,
        head: rows.length,
        events: rows.filter((r) => r.seq > Number(new URL(url).searchParams.get('after'))),
      };
    const response = new Response(JSON.stringify(reply), {
      status,
      headers: retryAfter ? { 'Retry-After': retryAfter } : {},
    });
    Object.defineProperty(response, 'url', { value: url });
    return response;
  };
  const sync = createSharedStudySync({
    origin: 'https://synthetic.invalid',
    getCredential: () => 'synthetic-only',
    fetch: request,
    eventTarget: target,
    online: () => online,
    visible: () => visible,
    automatic: false,
    permits: { isPaired: () => true, reserve: async () => {} },
    transportOptions: { maxRetries: 0 },
    ...config,
  });
  const adapter = await createBunkiStudyAdapter({
    content,
    storage: createMemoryAdapter(),
    identity: { ...scope, mode: 'fresh' },
    transport: sync,
    ...sync.hooks,
    uuid: () => `test-command-${++sequence}`,
  });
  await sync.attach(adapter);
  return {
    adapter,
    sync,
    target,
    requests,
    bodies,
    rows,
    setRetryAfter: (seconds) => (retryAfter = seconds),
    interruptClose: () => (interruptedClose = true),
    setOnline: (v) => (online = v),
    setVisible: (v) => (visible = v),
    failPosts: (n) => (failBeforeAccept = n),
    invalidAck: (v) => (invalidAck = v),
    auth: (v) => (auth = v),
    async local(value = 15) {
      const command = adapter.backend.command('settings', { key: 'newPerDayTotal', value });
      assert.equal((await adapter.backend.submitCommand(command)).kind, 'durable');
    },
    grantPermits(count = 5) {
      const ts = Date.now();
      const seq = rows.length + 1;
      const event = {
        v: 4,
        id: `@server:${seq}`,
        learner: scope.learner,
        install: '@server',
        dseq: seq,
        base: seq - 1,
        ts,
        epoch: 0,
        policy: 'nsrs-policy-v1',
        type: 'permit-grant',
        data: {
          install: scope.installation,
          permitIds: Array.from({ length: count }, (_, i) => `lifecycle-permit-${seq}-${i}`),
          ...dayBounds(ts, 'Asia/Tokyo'),
        },
      };
      rows.push({ seq, rt: ts, authority: 'server', event, bodyHash: payloadHash(event) });
    },
    async gradeCard(index, rating = 3) {
      const taskKey = catalog[index].taskKey;
      const attempt = adapter.backend.snapshotAttempt(taskKey);
      const preview = adapter.backend.preview(attempt, 1800);
      const result = await adapter.backend.submitCommand(preview.intents[rating]);
      assert.equal(result.kind, 'durable');
      return result;
    },
    dispose() {
      sync.dispose();
      adapter.backend.dispose();
    },
  };
}
test('exact singleflight survives reentrant observers, holds, hidden host and disposal', async () => {
  const d = await setup();
  try {
    let nested,
      notices = 0;
    const unsubscribe = d.sync.hooks.subscribeSyncState(() => {
      notices++;
      if (d.sync.hooks.getSyncState() === 'syncing') nested = d.sync.synchronize();
    });
    const first = d.sync.synchronize();
    assert.equal(first, d.sync.synchronize());
    await first;
    assert.equal(first, nested);
    assert.ok(notices > 0);
    d.sync.hold('update');
    const count = d.requests.length;
    assert.equal((await d.sync.synchronize()).state, 'paused');
    d.sync.release('wrong');
    assert.equal((await d.sync.synchronize()).state, 'paused');
    assert.equal(d.requests.length, count);
    d.sync.release('update');
    d.setVisible(false);
    await d.sync.synchronize();
    assert.equal(d.requests.length, count);
    d.setVisible(true);
    await d.sync.synchronize();
    unsubscribe();
    d.sync.dispose();
    const stopped = d.requests.length;
    await d.sync.synchronize();
    d.target.dispatchEvent(new Event('online'));
    await delay(40);
    assert.equal(d.requests.length, stopped);
  } finally {
    d.dispose();
  }
});
test('failed network retry uploads identical bytes; malformed acknowledgement never promotes confirmation', async () => {
  const d = await setup({ transportOptions: { maxRetries: 1, wait: async () => {} } });
  try {
    await d.local();
    d.failPosts(1);
    assert.equal((await d.sync.synchronize()).state, 'up-to-date');
    assert.equal(d.bodies.length, 2);
    assert.equal(d.bodies[0], d.bodies[1]);
  } finally {
    d.dispose();
  }
  const broken = await setup();
  try {
    await broken.local();
    const old = await broken.adapter.store.outbox();
    broken.invalidAck(true);
    assert.equal((await broken.sync.synchronize()).error, 'store-failed');
    assert.deepEqual(await broken.adapter.store.outbox(), old);
    assert.equal((await broken.adapter.store.status()).pending, 1);
    assert.notEqual(broken.sync.hooks.getSyncState(), 'up-to-date');
  } finally {
    broken.dispose();
  }
});
test('authentication pause requires explicit resume; reconnect drains local work without reconcile wake loops', async () => {
  const d = await setup({ automatic: true });
  try {
    d.auth(true);
    assert.equal((await d.sync.synchronize()).state, 'paused-auth');
    const count = d.requests.length;
    d.auth(false);
    await d.sync.synchronize();
    assert.equal(d.requests.length, count);
    d.sync.resumeAfterPairing();
    assert.equal((await d.sync.synchronize()).state, 'up-to-date');
    d.setOnline(false);
    await d.local();
    assert.equal((await d.sync.synchronize()).state, 'offline');
    d.setOnline(true);
    d.target.dispatchEvent(new Event('online'));
    for (let pass = 0; pass < 30 && (await d.adapter.store.status()).pending; pass++)
      await delay(10);
    assert.equal((await d.adapter.store.status()).pending, 0);
    assert.equal(d.sync.hooks.getSyncState(), 'up-to-date');
    const settled = d.requests.length;
    await delay(60);
    assert.equal(d.requests.length, settled);
  } finally {
    d.dispose();
  }
});

test('document hide and page departure share one unacknowledged upload; returning verifies a lost response', async () => {
  const doc = new EventTarget();
  const d = await setup({ automatic: true, visibilityTarget: doc });
  try {
    await d.local();
    const original = await d.adapter.store.outbox();
    assert.equal(original.length, 1);
    assert.equal(d.sync.getSyncState(), 'pending');
    d.interruptClose();
    d.setVisible(false);
    doc.dispatchEvent(new Event('visibilitychange'));
    await d.sync.flushBeforeClose();
    await d.sync.flushBeforeClose();
    assert.equal(d.bodies.length, 1);
    assert.equal(d.rows.length, 1);
    assert.deepEqual(await d.adapter.store.outbox(), original);
    assert.equal(d.sync.getSyncState(), 'pending');

    d.setVisible(true);
    doc.dispatchEvent(new Event('visibilitychange'));
    for (let pass = 0; pass < 60 && d.sync.getSyncState() !== 'up-to-date'; pass++) await delay(10);
    assert.equal(d.sync.getSyncState(), 'up-to-date');
    assert.deepEqual(await d.adapter.store.outbox(), []);
    assert.equal(d.rows.length, 1);
    assert.equal(d.rows[0].event.id, original[0].event.id);
  } finally {
    d.dispose();
  }
});

// Must M8 (the owner): sync "runs by itself only every 15 minutes, on the button, and on close".
test('a glance away that sent nothing starts no sync on the way back', async () => {
  const doc = new EventTarget();
  const d = await setup({ automatic: true, visibilityTarget: doc });
  try {
    await d.sync.synchronize();
    assert.equal(d.sync.getSyncState(), 'up-to-date');
    const settled = d.requests.length;
    for (let glance = 0; glance < 3; glance++) {
      d.setVisible(false);
      doc.dispatchEvent(new Event('visibilitychange'));
      await delay(10);
      d.setVisible(true);
      doc.dispatchEvent(new Event('visibilitychange'));
      d.target.dispatchEvent(new Event('focus'));
      await delay(30);
    }
    assert.equal(d.requests.length, settled);
    assert.equal(d.sync.getSyncState(), 'up-to-date');
  } finally {
    d.dispose();
  }
});

test('pagehide rechecks a prefix changed during the document hide credential read', async () => {
  let gate;
  let checking;
  const entering = new Promise((resolve) => {
    checking = resolve;
  });
  const d = await setup({
    automatic: true,
    getCredential: async () => {
      if (gate) {
        checking();
        await gate;
      }
      return 'synthetic-only';
    },
  });
  try {
    await d.local(15);
    let release;
    gate = new Promise((resolve) => {
      release = resolve;
    });
    d.setVisible(false);
    d.target.dispatchEvent(new Event('visibilitychange'));
    await entering;
    await d.local(12);
    const closing = d.sync.flushBeforeClose();
    assert.equal(closing, d.sync.flushBeforeClose());
    release();
    assert.equal(await closing, true);
    assert.equal(d.bodies.length, 1);
    assert.equal(d.rows.length, 2);
    assert.equal((await d.adapter.store.outbox()).length, 2);
    await d.sync.flushBeforeClose();
    assert.equal(d.bodies.length, 1);
  } finally {
    d.dispose();
  }
});

test('held, unpaired, offline and disposed hosts never send a departure request', async () => {
  let paired = true;
  const d = await setup({
    automatic: true,
    permits: { isPaired: () => paired, reserve: async () => {} },
  });
  try {
    await d.local();
    d.sync.hold('release');
    await d.sync.flushBeforeClose();
    paired = false;
    d.sync.release('release');
    await d.sync.flushBeforeClose();
    paired = true;
    d.setOnline(false);
    await d.sync.flushBeforeClose();
    d.sync.dispose();
    d.setOnline(true);
    await d.sync.flushBeforeClose();
    d.target.dispatchEvent(new Event('pageshow'));
    await delay(40);
    assert.equal(d.bodies.length, 0);
    assert.equal((await d.adapter.store.outbox()).length, 1);
  } finally {
    d.dispose();
  }
});

test('a quiet foreground page retries at the server deadline, refreshes on cadence and stops after disposal', async () => {
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  let d;
  try {
    d = await setup({ automatic: true });
    d.setRetryAfter('8');
    await d.local();
    assert.equal((await d.sync.synchronize()).state, 'backoff');
    d.setRetryAfter(null);
    const heldRequests = d.requests.length;
    mock.timers.tick(7999);
    await d.sync.drain();
    assert.equal(d.requests.length, heldRequests);
    assert.equal((await d.adapter.store.outbox()).length, 1);
    mock.timers.tick(1);
    mock.timers.tick(25);
    await d.sync.drain();
    assert.equal(d.sync.getSyncState(), 'up-to-date');
    assert.equal((await d.adapter.store.outbox()).length, 0);
    assert.equal(d.rows.length, 1);

    const count = d.requests.length;
    mock.timers.tick(15 * 60 * 1000);
    mock.timers.tick(25);
    await d.sync.drain();
    assert.equal(d.requests.length, count + 1);
    d.sync.dispose();
    mock.timers.tick(30 * 60 * 1000);
    assert.equal(d.requests.length, count + 1);
  } finally {
    d?.dispose();
    mock.timers.reset();
  }
});

test('Row 119: grading multiple cards saves locally with 0 remote requests across focus events until 15m00s, then sends 1 batched POST', async () => {
  assert.throws(
    () =>
      createSharedStudySync({
        origin: 'https://synthetic.invalid',
        getCredential: () => 'synthetic-only',
        fetch: async () => new Response('{}'),
        syncOnWrite: 'invalid',
        permits: { isPaired: () => true, reserve: async () => {} },
      }),
    /shared-sync-config/,
  );

  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  let d;
  try {
    d = await setup({ automatic: true });
    // Open (`attach`) already ran initial sync. Grant permits and pull once so 3 real cards can be graded.
    d.grantPermits(5);
    assert.equal((await d.sync.synchronize()).state, 'up-to-date');

    const requestsAfterOpen = d.requests.length;
    const bodiesAfterOpen = d.bodies.length;

    await d.gradeCard(0, 3);
    await d.gradeCard(1, 4);
    await d.gradeCard(2, 2);

    assert.equal((await d.adapter.store.status()).pending, 3);
    assert.equal(d.sync.getSyncState(), 'pending');

    // Spurious focus events and waiting 14m59.999s must produce 0 remote requests.
    d.target.dispatchEvent(new Event('focus'));
    mock.timers.tick(250);
    d.target.dispatchEvent(new Event('focus'));
    mock.timers.tick(15 * 60 * 1000 - 251);
    await d.sync.drain();

    assert.equal(d.requests.length, requestsAfterOpen);
    assert.equal(d.bodies.length, bodiesAfterOpen);
    assert.equal((await d.adapter.store.status()).pending, 3);
    assert.equal(d.sync.getSyncState(), 'pending');

    // At 15m00s (+25ms wake), exactly 1 batched POST uploads all 3 cards.
    mock.timers.tick(1);
    mock.timers.tick(25);
    await d.sync.drain();

    assert.equal(d.bodies.length, bodiesAfterOpen + 1);
    assert.equal(JSON.parse(d.bodies.at(-1)).events.length, 3);
    assert.equal((await d.adapter.store.status()).pending, 0);
    assert.equal(d.sync.getSyncState(), 'up-to-date');
  } finally {
    d?.dispose();
    mock.timers.reset();
  }
});

test('Row 119: open, manual synchronize, and close (visibilitychange/pagehide) flush cleanly while writes during sync stay pending', async () => {
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  const doc = new EventTarget();
  let d;
  try {
    d = await setup({ automatic: true, visibilityTarget: doc });
    // attach() ran open sync.
    assert.ok(d.requests.length >= 1);
    d.grantPermits(5);
    assert.equal((await d.sync.synchronize()).state, 'up-to-date');

    const beforeGrades = d.requests.length;
    const beforeBodies = d.bodies.length;

    await d.gradeCard(0, 3);
    await d.gradeCard(1, 3);
    mock.timers.tick(500);
    d.target.dispatchEvent(new Event('focus'));
    mock.timers.tick(500);
    assert.equal(d.requests.length, beforeGrades);
    assert.equal((await d.adapter.store.status()).pending, 2);

    // Manual synchronize() flushes immediately in 1 batch.
    assert.equal((await d.sync.synchronize()).state, 'up-to-date');
    assert.equal(d.bodies.length, beforeBodies + 1);
    assert.equal(JSON.parse(d.bodies.at(-1)).events.length, 2);
    assert.equal((await d.adapter.store.status()).pending, 0);

    // Grade another card; verify it stays local until hide/close.
    const beforeCloseRequests = d.requests.length;
    const beforeCloseBodies = d.bodies.length;
    await d.gradeCard(2, 4);
    mock.timers.tick(500);
    assert.equal(d.requests.length, beforeCloseRequests);
    assert.equal((await d.adapter.store.status()).pending, 1);

    // Hide + pagehide shares one bounded keepalive flush.
    d.setVisible(false);
    doc.dispatchEvent(new Event('visibilitychange'));
    await d.sync.flushBeforeClose();
    assert.equal(d.bodies.length, beforeCloseBodies + 1);
    assert.equal(JSON.parse(d.bodies.at(-1)).events.length, 1);
    assert.equal((await d.adapter.store.status()).pending, 1);

    // Returning from departure verifies and acknowledges the close upload.
    d.setVisible(true);
    doc.dispatchEvent(new Event('visibilitychange'));
    mock.timers.tick(25);
    await d.sync.drain();
    assert.equal((await d.adapter.store.status()).pending, 0);
    assert.equal(d.sync.getSyncState(), 'up-to-date');
  } finally {
    d?.dispose();
    mock.timers.reset();
  }
});

test('Row 119: local write landing during in-flight sync marks pending without scheduling a 25ms push; online drains pending intents', async () => {
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  const scope = {
    learner: 'test-shared-audio',
    environment: 'test-shared-audio',
    installation: 'test-lifecycle-intents',
  };
  const target = new EventTarget();
  const rows = [];
  const serverIntents = [];
  const requests = [];
  let workerSupportsIntents = false;
  let holdPost = null;
  let releasePost = null;
  let enteredPost = null;
  const mem = new Map();
  const intentStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const request = async (url, init = {}) => {
    const parsed = new URL(String(url));
    requests.push(`${init.method ?? 'GET'} ${parsed.pathname}`);
    const makeRes = (body, status = 200) => {
      const res = new Response(JSON.stringify(body), { status });
      Object.defineProperty(res, 'url', { value: String(url) });
      return res;
    };
    if (parsed.pathname === '/v1/events') {
      if (init.method === 'POST') {
        if (holdPost) {
          const gate = holdPost;
          holdPost = null;
          enteredPost?.();
          await gate;
        }
        const body = JSON.parse(init.body);
        for (const row of body.events) {
          if (!rows.some((r) => r.event.id === row.event.id))
            rows.push({ ...row, seq: rows.length + 1, rt: Date.now(), authority: 'device' });
        }
        return makeRes({
          scope,
          head: rows.length,
          acks: body.events.map(({ event, bodyHash }) => ({
            id: event.id,
            bodyHash,
            seq: rows.find((r) => r.event.id === event.id).seq,
          })),
        });
      }
      return makeRes({
        scope,
        head: rows.length,
        events: rows.filter((r) => r.seq > Number(parsed.searchParams.get('after'))),
      });
    }
    if (parsed.pathname === '/v1/intents') {
      if (!workerSupportsIntents) throw new TypeError('Failed to fetch');
      if (init.method === 'POST') {
        const body = JSON.parse(init.body);
        const acks = [];
        for (const entry of body.entries) {
          const seq = serverIntents.length + 1;
          serverIntents.push({ ...entry, durability: 'durable', serverSeq: seq });
          acks.push({ cmdId: entry.cmdId, serverSeq: seq, durability: 'durable' });
        }
        return makeRes({
          scope,
          capability: 'intent-journal-v1',
          acks,
          headServerSeq: serverIntents.length,
        });
      }
      return makeRes({
        scope,
        capability: 'intent-journal-v1',
        entries: serverIntents,
        headServerSeq: serverIntents.length,
        hasMore: false,
      });
    }
    return makeRes({ error: 'not-found' }, 404);
  };
  let seqId = 0;
  const sync = createSharedStudySync({
    origin: 'https://synthetic.invalid',
    getCredential: () => 'synthetic-only',
    fetch: request,
    eventTarget: target,
    online: () => true,
    visible: () => true,
    automatic: true,
    permits: { isPaired: () => true, reserve: async () => {} },
    transportOptions: { maxRetries: 0 },
  });
  const adapter = await createBunkiStudyAdapter({
    content,
    storage: createMemoryAdapter(),
    identity: { ...scope, mode: 'fresh' },
    transport: sync,
    intentStorage,
    ...sync.hooks,
    uuid: () => `test-intent-cmd-${++seqId}`,
  });
  try {
    assert.equal((await sync.attach(adapter)).state, 'up-to-date');

    // Queue cmd1, start a manual sync, and land cmd2 while cmd1's POST is in flight (`changedDuringInternal`).
    const cmd1 = adapter.backend.command('settings', { key: 'newPerDayTotal', value: 16 });
    assert.equal((await adapter.backend.submitCommand(cmd1)).kind, 'durable');
    let postEntered;
    const hitPost = new Promise((resolve) => {
      postEntered = resolve;
    });
    enteredPost = postEntered;
    holdPost = new Promise((resolve) => {
      releasePost = resolve;
    });
    const inFlight = sync.synchronize();
    await hitPost;
    const cmd2 = adapter.backend.command('settings', { key: 'newPerDayTotal', value: 18 });
    assert.equal((await adapter.backend.submitCommand(cmd2)).kind, 'durable');
    releasePost();
    await inFlight;

    assert.equal((await adapter.store.status()).pending, 1);
    assert.equal(sync.getSyncState(), 'pending');
    const countAfterFlight = requests.length;
    mock.timers.tick(1000);
    await sync.drain();
    assert.equal(
      requests.length,
      countAfterFlight,
      'no 25ms follow-up push after changedDuringInternal',
    );

    // Pin an intent locally: no 25ms push; online reconnect drains once Worker supports /v1/intents.
    adapter.intentJournal.append('queue-pin', { taskKey: catalog[0].taskKey });
    assert.equal(adapter.intentJournal.readProjection().pendingCount, 1);
    mock.timers.tick(1000);
    assert.equal(requests.length, countAfterFlight, 'intent append must not trigger 25ms push');

    workerSupportsIntents = true;
    target.dispatchEvent(new Event('online'));
    mock.timers.tick(25);
    await sync.drain();
    assert.equal(sync.getSyncState(), 'up-to-date');
    assert.equal((await adapter.store.status()).pending, 0);
    assert.equal(adapter.intentJournal.readProjection().pendingCount, 0);
    assert.equal(serverIntents.length, 1);
    assert.equal(serverIntents[0].data.taskKey, catalog[0].taskKey);
  } finally {
    sync.dispose();
    adapter.backend.dispose();
    mock.timers.reset();
  }
});

test('Row 119 (M30): focus or pageshow during an unresolved 15-minute POST fires zero extra GETs while genuine offline->online reconnect still wakes', async () => {
  const period = 15 * 60 * 1000;
  for (const eventName of ['focus', 'pageshow']) {
    mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
    let pendingPost = null;
    let d;
    try {
      const target = new EventTarget();
      const rows = [];
      const requests = [];
      let sequence = 0;
      const scope = {
        learner: 'test-row119-inflight',
        environment: 'test-row119-inflight',
        installation: `test-inflight-${eventName}`,
      };
      const request = async (url, init = {}) => {
        requests.push({ method: init.method || 'GET', path: new URL(url).pathname });
        let reply;
        if (init.method === 'POST') {
          if (pendingPost) {
            pendingPost.arrived.resolve();
            await pendingPost.resume.promise;
          }
          const body = JSON.parse(init.body);
          for (const row of body.events) {
            if (!rows.some((r) => r.event.id === row.event.id)) {
              rows.push({ ...row, seq: rows.length + 1, rt: Date.now(), authority: 'device' });
            }
          }
          reply = {
            scope,
            head: rows.length,
            acks: body.events.map(({ event, bodyHash }) => ({
              id: event.id,
              bodyHash,
              seq: rows.find((r) => r.event.id === event.id).seq,
            })),
          };
        } else {
          reply = {
            scope,
            head: rows.length,
            events: rows.filter((r) => r.seq > Number(new URL(url).searchParams.get('after'))),
          };
        }
        const res = new Response(JSON.stringify(reply), { status: 200 });
        Object.defineProperty(res, 'url', { value: url });
        return res;
      };
      const sync = createSharedStudySync({
        origin: 'https://synthetic.invalid',
        getCredential: () => 'synthetic-only',
        fetch: request,
        eventTarget: target,
        online: () => true,
        visible: () => true,
        automatic: true,
        permits: { isPaired: () => true, reserve: async () => {} },
        transportOptions: { maxRetries: 0 },
      });
      const adapter = await createBunkiStudyAdapter({
        content,
        storage: createMemoryAdapter(),
        identity: { ...scope, mode: 'fresh' },
        transport: sync,
        ...sync.hooks,
        uuid: () => `test-m30-${++sequence}`,
      });
      d = { sync, adapter };
      await sync.attach(adapter);
      const ts = Date.now();
      const permitEvent = {
        v: 4,
        id: '@server:1',
        learner: scope.learner,
        install: '@server',
        dseq: 1,
        base: 0,
        ts,
        epoch: 0,
        policy: 'nsrs-policy-v1',
        type: 'permit-grant',
        data: {
          install: scope.installation,
          permitIds: ['m30-permit-1'],
          ...dayBounds(ts, 'Asia/Tokyo'),
        },
      };
      rows.push({
        seq: 1,
        rt: ts,
        authority: 'server',
        event: permitEvent,
        bodyHash: payloadHash(permitEvent),
      });
      assert.equal((await sync.synchronize()).state, 'up-to-date');

      const attempt = adapter.backend.snapshotAttempt(catalog[0].taskKey);
      const preview = adapter.backend.preview(attempt, 1800);
      assert.equal((await adapter.backend.submitCommand(preview.intents[3])).kind, 'durable');

      pendingPost = { arrived: Promise.withResolvers(), resume: Promise.withResolvers() };
      mock.timers.tick(period);
      mock.timers.tick(25);
      await pendingPost.arrived.promise;
      assert.equal(sync.getSyncState(), 'syncing');

      target.dispatchEvent(new Event(eventName));
      pendingPost.resume.resolve();
      await sync.drain();
      pendingPost = null;

      const afterPost = requests.length;
      assert.equal((await adapter.store.status()).pending, 0);
      mock.timers.tick(25);
      await sync.drain();
      assert.equal(
        requests.length,
        afterPost,
        `${eventName} during unresolved POST must not trigger extra GETs`,
      );
    } finally {
      d?.sync.dispose();
      d?.adapter.backend.dispose();
      mock.timers.reset();
    }
  }

  // Positive control: genuine offline -> online reconnect during a failing in-flight POST still wakes and flushes.
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  let d;
  try {
    let online = true;
    let failFirstPost = true;
    let holdFailPost = null;
    let postCount = 0;
    const target = new EventTarget();
    const rows = [];
    let sequence = 0;
    const scope = {
      learner: 'test-row119-reconnect',
      environment: 'test-row119-reconnect',
      installation: 'test-reconnect-inflight',
    };
    const request = async (url, init = {}) => {
      let reply;
      if (init.method === 'POST') {
        postCount += 1;
        if (failFirstPost) {
          failFirstPost = false;
          holdFailPost.arrived.resolve();
          await holdFailPost.resume.promise;
          throw Error('synthetic-network-drop');
        }
        const body = JSON.parse(init.body);
        for (const row of body.events) {
          if (!rows.some((r) => r.event.id === row.event.id)) {
            rows.push({ ...row, seq: rows.length + 1, rt: Date.now(), authority: 'device' });
          }
        }
        reply = {
          scope,
          head: rows.length,
          acks: body.events.map(({ event, bodyHash }) => ({
            id: event.id,
            bodyHash,
            seq: rows.find((r) => r.event.id === event.id).seq,
          })),
        };
      } else {
        reply = {
          scope,
          head: rows.length,
          events: rows.filter((r) => r.seq > Number(new URL(url).searchParams.get('after'))),
        };
      }
      const res = new Response(JSON.stringify(reply), { status: 200 });
      Object.defineProperty(res, 'url', { value: url });
      return res;
    };
    const sync = createSharedStudySync({
      origin: 'https://synthetic.invalid',
      getCredential: () => 'synthetic-only',
      fetch: request,
      eventTarget: target,
      online: () => online,
      visible: () => true,
      automatic: true,
      permits: { isPaired: () => true, reserve: async () => {} },
      transportOptions: { maxRetries: 0 },
    });
    const adapter = await createBunkiStudyAdapter({
      content,
      storage: createMemoryAdapter(),
      identity: { ...scope, mode: 'fresh' },
      transport: sync,
      ...sync.hooks,
      uuid: () => `test-m30-rec-${++sequence}`,
    });
    d = { sync, adapter };
    await sync.attach(adapter);
    assert.equal((await sync.synchronize()).state, 'up-to-date');

    const cmd = adapter.backend.command('settings', { key: 'newPerDayTotal', value: 19 });
    assert.equal((await adapter.backend.submitCommand(cmd)).kind, 'durable');

    holdFailPost = { arrived: Promise.withResolvers(), resume: Promise.withResolvers() };
    mock.timers.tick(period);
    mock.timers.tick(25);
    await holdFailPost.arrived.promise;

    online = false;
    target.dispatchEvent(new Event('offline'));
    online = true;
    target.dispatchEvent(new Event('online'));
    holdFailPost.resume.resolve();
    await sync.drain();
    mock.timers.tick(25);
    await sync.drain();

    assert.equal(postCount, 2, 'reconnect during failing POST must wake after flight and retry');
    assert.equal((await adapter.store.status()).pending, 0);
    assert.equal(sync.getSyncState(), 'up-to-date');
  } finally {
    d?.sync.dispose();
    d?.adapter.backend.dispose();
    mock.timers.reset();
  }
});

test('Row 119 (M33): a second local write landing during a due 15-minute POST rolls nextMaintenanceAt forward so no burst fires at +26ms', async () => {
  const period = 15 * 60 * 1000;
  mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.now() });
  let d;
  try {
    let pendingPost = null;
    const target = new EventTarget();
    const rows = [];
    const requests = [];
    const bodies = [];
    let sequence = 0;
    const scope = {
      learner: 'test-row119-m33',
      environment: 'test-row119-m33',
      installation: 'test-m33-due-second-write',
    };
    const request = async (url, init = {}) => {
      requests.push({ method: init.method || 'GET', path: new URL(url).pathname });
      let reply;
      if (init.method === 'POST') {
        bodies.push(init.body);
        const body = JSON.parse(init.body);
        for (const row of body.events) {
          if (!rows.some((r) => r.event.id === row.event.id)) {
            rows.push({ ...row, seq: rows.length + 1, rt: Date.now(), authority: 'device' });
          }
        }
        if (pendingPost) {
          const hook = pendingPost;
          pendingPost = null;
          hook.stored.resolve();
          await hook.resume.promise;
        }
        reply = {
          scope,
          head: rows.length,
          acks: body.events.map(({ event, bodyHash }) => ({
            id: event.id,
            bodyHash,
            seq: rows.find((r) => r.event.id === event.id).seq,
          })),
        };
      } else {
        reply = {
          scope,
          head: rows.length,
          events: rows.filter((r) => r.seq > Number(new URL(url).searchParams.get('after'))),
        };
      }
      const res = new Response(JSON.stringify(reply), { status: 200 });
      Object.defineProperty(res, 'url', { value: url });
      return res;
    };
    const sync = createSharedStudySync({
      origin: 'https://synthetic.invalid',
      getCredential: () => 'synthetic-only',
      fetch: request,
      eventTarget: target,
      online: () => true,
      visible: () => true,
      automatic: true,
      permits: { isPaired: () => true, reserve: async () => {} },
      transportOptions: { maxRetries: 0 },
    });
    const adapter = await createBunkiStudyAdapter({
      content,
      storage: createMemoryAdapter(),
      identity: { ...scope, mode: 'fresh' },
      transport: sync,
      ...sync.hooks,
      uuid: () => `test-m33-${++sequence}`,
    });
    d = { sync, adapter };
    await sync.attach(adapter);
    const ts = Date.now();
    const permitEvent = {
      v: 4,
      id: '@server:1',
      learner: scope.learner,
      install: '@server',
      dseq: 1,
      base: 0,
      ts,
      epoch: 0,
      policy: 'nsrs-policy-v1',
      type: 'permit-grant',
      data: {
        install: scope.installation,
        permitIds: ['m33-p1', 'm33-p2'],
        ...dayBounds(ts, 'Asia/Tokyo'),
      },
    };
    rows.push({
      seq: 1,
      rt: ts,
      authority: 'server',
      event: permitEvent,
      bodyHash: payloadHash(permitEvent),
    });
    assert.equal((await sync.synchronize()).state, 'up-to-date');

    const grade = async (idx, rating) => {
      const attempt = adapter.backend.snapshotAttempt(catalog[idx].taskKey);
      const preview = adapter.backend.preview(attempt, 1800);
      assert.equal((await adapter.backend.submitCommand(preview.intents[rating])).kind, 'durable');
    };

    const postHook = (pendingPost = {
      stored: Promise.withResolvers(),
      resume: Promise.withResolvers(),
    });
    await grade(0, 3);
    mock.timers.tick(period);
    mock.timers.tick(25);
    await postHook.stored.promise;

    // Second local grade lands while first receipt is still unresolved.
    await grade(1, 4);
    postHook.resume.resolve();
    await sync.drain();
    assert.equal((await adapter.store.status()).pending, 1);

    const seen = requests.length;
    mock.timers.tick(1);
    mock.timers.tick(25);
    await sync.drain();
    assert.equal(
      requests.length,
      seen,
      'second grade must stay local until next 15-min cadence or explicit sync',
    );
    assert.equal(bodies.length, 1);
    assert.equal((await adapter.store.status()).pending, 1);

    // Explicit manual sync still flushes the second grade cleanly.
    assert.equal((await sync.synchronize()).state, 'up-to-date');
    assert.equal((await adapter.store.status()).pending, 0);
    assert.equal(bodies.length, 2);
  } finally {
    d?.sync.dispose();
    d?.adapter.backend.dispose();
    mock.timers.reset();
  }
});

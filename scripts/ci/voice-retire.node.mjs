/* global AbortController, Response */
// Draft for the isolated BT candidate root. All endpoints are injected functions. No service or disk-backed data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const {
  frame,
  createStudyVoiceBridge,
  createClipStore,
  createMemoryClipStorage,
  voice,
  guid,
  a,
  b,
  bytes,
  clip,
  key,
  deferred,
  tick,
} = await import(pathToFileURL(resolve('scripts/ci/preview-audio/fixture.mjs')).href);
const gone = { ok: false, error: 'aborted' };
const none = (s) => assert.equal(getEventListeners(s, 'abort').length, 0);
const ctl = () => new AbortController();
const withdrawn = async (p) => assert.deepEqual({ ...(await p) }, gone);
const audio = () =>
  new Response(bytes(1), {
    headers: { 'Content-Type': 'audio/mpeg', 'X-NSRS-Audio-Cache': 'hit' },
  });
function make(t, opts = {}) {
  const reads = [],
    posts = [],
    writes = [];
  let auth = 0,
    stops = 0,
    expired = 0,
    online = true;
  const clips = {
    isReady: () => true,
    has: () => false,
    put: (k, c) => writes.push([k, c.bytes[0]]),
    drop: () => {},
    readDurable: async () => null,
  };
  const parent = createStudyVoiceBridge({
    origin: 'http://127.0.0.1:1',
    clips,
    online: () => online,
    storeWaitMs: 200,
    onBeforeSpeak: () => stops++,
    onAuthEnded: () => expired++,
    getCredential: () => {
      auth++;
      return 'fixture';
    },
    ...opts,
    fetch: async (url, init) => {
      assert.equal(url, 'http://127.0.0.1:1/v1/audio/speak');
      const body = JSON.parse(init.body);
      assert.ok(!('signal' in body) && !('onAudio' in body) && !('queuedSpeechSignal' in body));
      const r = { signal: init.signal, inputKey: body.inputKey };
      posts.push(r);
      return opts.response ? opts.response(r) : audio();
    },
  });
  const { api, view } = frame(parent);
  assert.equal(api.queuedSpeechSignal, true);
  t.after(() => parent.abortAll());
  const check = (count, credentials = auth) =>
    assert.deepEqual([posts.length, auth], [count, credentials]);
  const speak = (owner, target = voice, input = a) =>
    api.speak(target, input, owner ? { signal: owner.signal } : undefined);
  return {
    api,
    parent,
    view,
    reads,
    posts,
    writes,
    check,
    speak,
    offline() {
      online = false;
    },
    stats: () => [auth, stops, expired],
  };
}
const control = (name, run) => test(name, { timeout: 3000 }, run);
control('pre-aborted cross-frame request never claims the parent speaker', async (t) => {
  const f = make(t),
    a = ctl();
  a.abort();
  await withdrawn(f.speak(a));
  f.check(0, 0);
  assert.deepEqual(f.stats(), [0, 0, 0]);
  none(a.signal);
});
for (const outcome of [null, clip(3)])
  control(
    'Stop after validation while the second local read waits / ' + (outcome ? 'hit' : 'miss'),
    async (t) => {
      const hold = deferred(),
        reads = [];
      const f = make(t, {
          clips: {
            readDurable: async () => {
              reads.push('verify');
              return clip(2);
            },
            get: () => {
              reads.push('get');
              return hold.promise;
            },
          },
        }),
        c = ctl();
      assert.equal(await f.api.verifyCached(voice, a), true);
      const p = f.speak(c);
      await tick();
      assert.deepEqual(reads, ['verify', 'get']);
      c.abort();
      await withdrawn(p);
      hold.resolve(outcome);
      await tick();
      assert.deepEqual(f.stats(), [0, 1, 0]);
      f.check(0);
      none(c.signal);
    },
  );
for (const phase of ['creator', 'second', 'both', 'background', 'tap-then-background']) {
  control('distinct owners over a stalled credential / ' + phase, async (t) => {
    const h = deferred(),
      x = ctl(),
      y = ctl(),
      bg = phase.includes('background');
    let reads = 0;
    const f = make(t, {
      getCredential: () => {
        reads++;
        return h.promise;
      },
    });
    const p = bg ? f.api.prefetch(guid, a, { signal: x.signal }) : f.speak(x);
    await tick();
    const q = f.speak(y, guid);
    await tick();
    if (['tap-then-background', 'both', 'second'].includes(phase)) y.abort();
    if (phase !== 'second') x.abort();
    if (x.signal.aborted)
      assert.deepEqual({ ...(await p) }, bg ? { ...gone, offlineReady: false } : gone);
    if (y.signal.aborted) await withdrawn(q);
    h.resolve('fixture');
    const results = await Promise.all([p, q]);
    await tick();
    const live = Number(!x.signal.aborted) + Number(!y.signal.aborted);
    assert.equal(reads, 1);
    assert.equal(f.posts.length, live ? 1 : 0);
    for (const r of results.filter((r) => r.ok)) {
      assert.ok(r.rawBytes instanceof f.view);
      assert.equal(r.bytes, 'AQID');
    }
    assert.equal(results.filter((r) => r.ok).length, live);
    none(x.signal);
    none(y.signal);
  });
}
control(
  'new owner does not inherit a stopped credential wait, stale settle cannot clear it',
  async (t) => {
    const old = deferred(),
      fresh = deferred();
    let reads = 0;
    const f = make(t, { getCredential: () => (++reads === 1 ? old.promise : fresh.promise) });
    const first = ctl(),
      a = f.speak(first);
    await tick();
    first.abort();
    const b = f.speak(ctl(), guid);
    await withdrawn(a);
    await tick();
    assert.equal(reads, 2);
    old.resolve('late');
    await tick();
    assert.equal(f.posts.length, 0);
    const c = f.speak(null, voice);
    fresh.resolve('fixture');
    assert.ok((await b).ok && (await c).ok);
    assert.equal(reads, 2);
    assert.equal(f.posts.length, 1);
  },
);
control('a withdrawn joiner cannot empty an unrelated input or an unscoped listener', async (t) => {
  const h = deferred(),
    f = make(t, { getCredential: () => h.promise }),
    x = ctl(),
    y = ctl();
  const first = f.speak(x),
    other = f.speak(y, voice, b),
    plain = f.speak(null, guid);
  await tick();
  x.abort();
  y.abort();
  h.resolve('fixture');
  await withdrawn(first);
  await withdrawn(other);
  assert.ok((await plain).ok);
  assert.deepEqual(
    f.posts.map((p) => p.inputKey),
    [a.inputKey],
  );
});
control(
  'a committed foreground request stays joinable while its headers are delayed',
  async (t) => {
    const h = deferred(),
      f = make(t, { response: () => h.promise }),
      x = ctl();
    const first = f.speak(x);
    await tick();
    f.check(1, 1);
    x.abort();
    await withdrawn(first);
    const second = f.speak(null, guid);
    await tick();
    assert.equal(f.posts[0].signal.aborted, false);
    h.resolve(audio());
    assert.equal((await second).bytes, 'AQID');
    f.check(1, 1);
    assert.equal(f.writes.length, 1);
  },
);
for (const mode of ['dispose', 'forget', 'late-401']) {
  control('retiring the entire flight cannot restart old waiters / ' + mode, async (t) => {
    const h = deferred(),
      f = make(t, { response: () => h.promise });
    const p = f.speak(ctl()),
      q = f.speak(ctl(), guid);
    await tick();
    f.check(1, 1);
    if (mode === 'forget') await f.api.forget(voice, a);
    else f.parent.abortAll();
    assert.equal(f.posts[0].signal.aborted, true);
    await withdrawn(p);
    await withdrawn(q);
    h.resolve(mode === 'late-401' ? new Response(null, { status: 401 }) : audio());
    await tick();
    await tick();
    f.check(1, 1);
    assert.deepEqual(f.stats(), [1, 2, 0]);
    assert.equal(f.writes.length, 0);
  });
}
control('a departed producer never detaches a surviving waiter from route shutdown', async (t) => {
  const h = deferred(),
    f = make(t, { response: () => h.promise }),
    x = ctl();
  const p = f.speak(x),
    q = f.speak(ctl(), guid);
  await tick();
  x.abort();
  await withdrawn(p);
  f.parent.abortAll();
  await withdrawn(q);
  assert.equal(f.posts[0].signal.aborted, true);
  h.resolve(audio());
  await tick();
  assert.equal(f.writes.length, 0);
});
control('going offline during the credential wait does not attempt a send', async (t) => {
  const h = deferred(),
    f = make(t, { getCredential: () => h.promise }),
    p = f.speak(ctl());
  await tick();
  f.offline();
  h.resolve('fixture');
  assert.equal((await p).error, 'offline');
  f.check(0);
});
control('a second connection verifies the exact clip while the old credential waits', async (t) => {
  const store = createMemoryClipStorage(),
    adapter = {
      ...store,
      durable: true,
      async readDurable(k) {
        const row = (await store.readIndex()).find((x) => x.key === k);
        return { row, bytes: await store.readBytes(k) };
      },
    };
  const left = createClipStore({ storage: adapter }),
    right = createClipStore({ storage: adapter });
  await left.ready();
  await right.ready();
  const h = deferred();
  let reads = 0;
  const f = make(t, {
    clips: left,
    getCredential: () => {
      reads++;
      return h.promise;
    },
  });
  const p = f.speak(ctl());
  await tick();
  assert.equal(reads, 1);
  assert.equal(await right.put(key(a), clip(7)), true);
  assert.equal(left.has(key(a)), false);
  assert.equal(await f.api.verifyCached(voice, a), true);
  h.resolve('fixture');
  const got = await p;
  assert.equal(got.ok, true);
  assert.equal(got.cache, 'local');
  assert.deepEqual([...got.rawBytes], [7, 2, 3]);
  f.check(0);
});
control('a sleeping tab cannot authorize while its old clock is expired', async (t) => {
  let now = 0;
  const h = deferred(),
    wakes = new Set();
  const f = make(t, {
    timeoutMs: 30,
    now: () => now,
    getCredential: () => h.promise,
    setTimer: () => 1,
    clearTimer: () => {},
    onWake: (fn) => {
      wakes.add(fn);
      return () => wakes.delete(fn);
    },
  });
  const p = f.speak(ctl()),
    q = f.speak(ctl(), guid);
  await tick();
  now = 50;
  for (const wake of [...wakes]) wake();
  assert.equal((await p).error, 'voice-timeout');
  assert.equal((await q).error, 'voice-timeout');
  h.resolve('fixture');
  await tick();
  f.check(0);
  assert.equal(wakes.size, 0);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  machine,
  frame,
  openBunkiStudyVoice,
  createClipStore,
  createMemoryClipStorage,
  key,
  guid,
  voice,
  a,
  b,
  c,
  clip,
  bytes,
  deferred,
  tick,
} from './fixture.mjs';

const same = (r, n = 1) => {
  assert.equal(r.ok, true);
  assert.deepEqual([...r.rawBytes], [...bytes(n)]);
};
test('B01 unpaired frame stays silent', async () => {
  let calls = 0;
  assert.equal(
    await openBunkiStudyVoice({
      env: {
        fetch: () => {
          calls++;
        },
      },
    }),
    null,
  );
  assert.equal(frame(null).api, undefined);
  assert.equal(calls, 0);
});
test('B02 paired prefetch and explicit tap share a request, then fresh offline replay and forget', async () => {
  const x = machine();
  await x.clips.ready();
  const warm = x.api.prefetch(guid, a);
  assert.equal(x.log.stops, 0);
  const tap = x.api.speak(voice, a);
  const [p, f] = await Promise.all([warm, tap]);
  await x.clips.idle();
  same(p);
  same(f);
  assert.equal(p.bytes, undefined);
  assert.equal(f.bytes, 'AQID');
  assert.ok(f.rawBytes instanceof x.view);
  assert.deepEqual(x.log, { posts: 1, auth: 1, stops: 1 });
  const y = machine({ storage: x.storage, online: false });
  await y.clips.ready();
  assert.equal(y.api.has(voice, a), true);
  const saved = await y.api.speak(guid, a);
  same(saved);
  assert.equal(saved.cache, 'local');
  await y.api.forget(voice, a);
  assert.equal(y.api.has(guid, a), false);
  assert.equal((await y.api.speak(voice, a)).ok, false);
  assert.equal(y.log.posts, 0);
});
test('B03 parent local reads only the exact saved key without acquiring voice or credentials', async () => {
  const x = machine();
  await x.clips.put(key(a), clip(5));
  assert.equal(typeof x.parent.local, 'function', 'Bunki parent lacks cache-only local()');
  const r = await x.parent.local(voice, a);
  same(r, 5);
  assert.equal(r.cache, 'local');
  for (const args of [
    [guid, b],
    ['nsrs-v-000000000002', a],
  ])
    assert.equal((await x.parent.local(...args)).ok, false);
  await x.parent.forget(guid, a);
  assert.equal((await x.parent.local(voice, a)).ok, false);
  assert.deepEqual(x.log, { posts: 0, auth: 0, stops: 0 });
});
test('B04 frame forwards local separately from speak, clones input and returns frame-local typed bytes', async () => {
  let seen,
    spoken = 0;
  const { api, view } = frame({
    speak() {
      spoken++;
    },
    async local(target, q) {
      seen = [target, q];
      return { ok: true, cache: 'local', contentType: 'audio/mpeg', rawBytes: bytes(9) };
    },
  });
  assert.equal(typeof api.local, 'function', 'embedded frame drops supplied local()');
  const saved = await api.local(voice, a);
  same(saved, 9);
  assert.ok(saved.rawBytes instanceof view);
  assert.deepEqual(seen, [voice, a]);
  assert.notEqual(seen[1], a);
  assert.equal(spoken, 0);
});
async function stall() {
  const backing = createMemoryClipStorage(),
    writer = createClipStore({ storage: backing });
  for (const [n, q] of [a, b, c].entries()) await writer.put(key(q), clip(n + 1));
  const pause = deferred(),
    reads = [];
  const storage = {
    ...backing,
    async readBytes(k) {
      reads.push(k);
      if (k === key(a)) await pause.promise;
      return backing.readBytes(k);
    },
  };
  const x = machine({ storage, online: false, storeWaitMs: 12 });
  await x.clips.ready();
  same(await x.api.speak(guid, b), 2);
  const first = await x.api.speak(guid, a);
  assert.equal(first.ok, false);
  return { ...x, reads, first, pause };
}
test('B05 one stalled read must not disable an unrelated warm replay or poll storage', async () => {
  const x = await stall();
  try {
    const hot = await x.api.speak(guid, b);
    assert.equal((await x.api.speak(guid, c)).ok, false);
    assert.equal(x.reads.length, 2);
    assert.equal(x.log.posts, 0);
    assert.deepEqual([x.api.has(guid, b), hot.ok, hot.cache], [true, true, 'local']);
    same(hot, 2);
  } finally {
    x.pause.resolve();
    await tick();
  }
});
test('B06 after a late read settles a new tap reads a different cold saved clip, no late playback', async () => {
  const x = await stall();
  x.pause.resolve();
  await tick();
  await tick();
  assert.equal(x.first.ok, false);
  assert.equal(x.log.stops, 2);
  const next = await x.api.speak(guid, c);
  assert.deepEqual([x.reads.length, next.ok, next.cache, x.log.posts], [3, true, 'local', 0]);
  same(next, 3);
});
test('B07 an already delivered clip reaches the foreground while its storage write is held', async () => {
  const backing = createMemoryClipStorage(),
    writing = deferred(),
    release = deferred();
  const x = machine({
    storage: {
      ...backing,
      durable: true,
      async write(...args) {
        writing.resolve();
        await release.promise;
        return backing.write(...args);
      },
    },
    storeWaitMs: 300,
  });
  await x.clips.ready();
  const p = x.api.prefetch(guid, a);
  await writing.promise;
  let sounded = false;
  const f = x.api.speak(voice, a).then((r) => {
    sounded = r.ok;
    return r;
  });
  await tick();
  await tick();
  const before = sounded;
  release.resolve();
  const [ready, sound] = await Promise.all([p, f]);
  same(sound);
  assert.equal(x.log.posts, 1);
  assert.equal(before, true, 'foreground waited for the device write');
  assert.equal(ready.offlineReady, true);
});
for (const mode of ['quota', 'lost', 'corrupt', 'wrong-type', 'saved']) {
  test('B08 prefetch verifies a fresh copy independent of warm memory / ' + mode, async () => {
    const disk = createMemoryClipStorage();
    const storage = {
      ...disk,
      durable: true,
      async write(row, data) {
        if (mode === 'quota')
          throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
        if (mode === 'lost') return;
        return disk.write(
          mode === 'wrong-type' ? { ...row, contentType: 'audio/wav' } : row,
          mode === 'corrupt' ? bytes(8) : data,
        );
      },
    };
    const x = machine({ storage });
    await x.clips.ready();
    const [p, f] = await Promise.all([x.api.prefetch(guid, a), x.api.speak(voice, a)]);
    same(f);
    assert.equal(p.ok, true);
    assert.equal(p.cache, 'miss');
    assert.equal(x.log.posts, 1);
    await x.clips.idle();
    const fresh = createClipStore({ storage });
    const got = await fresh.get(key(a));
    const exact =
      !!got &&
      got.contentType === 'audio/mpeg' &&
      Buffer.from(got.bytes).equals(Buffer.from(bytes(1)));
    assert.equal(exact, mode === 'saved');
    assert.equal(p.offlineReady, exact, 'readiness must agree with a fresh device read');
  });
}
test('B09 two taps for the same key after timeout must not duplicate the request', async () => {
  const pending = deferred(),
    x = machine({
      clips: { get: () => pending.promise, has: () => false, isReady: () => false },
      storeWaitMs: 10,
    });
  try {
    same(await x.api.speak(guid, a));
    const replies = await Promise.all([x.api.speak(guid, b), x.api.speak(voice, b)]);
    replies.forEach((r) => same(r));
    assert.equal(x.log.posts, 2, 'one initial POST plus one shared POST for both taps');
  } finally {
    pending.resolve(null);
  }
});
test('B10 disposal before pending read resolves cannot report late success', async () => {
  const gate = deferred();
  const x = machine({ clips: { get: () => gate.promise }, online: false });
  const p = x.api.speak(guid, a);
  await tick();
  x.parent.abortAll();
  gate.resolve(clip(5));
  const r = await p;
  assert.equal(r.ok, false);
  assert.equal(r.error, 'aborted');
  assert.equal(x.log.posts, 0);
});

test('B11 volatile fallback can play now but cannot count as a durable offline save', async () => {
  const storage = createMemoryClipStorage();
  assert.equal(storage.durable, false);
  const x = machine({ storage });
  await x.clips.ready();
  const [p, f] = await Promise.all([x.api.prefetch(guid, a), x.api.speak(voice, a)]);
  same(f);
  assert.equal(p.ok, true);
  assert.equal(p.cache, 'miss');
  assert.equal(x.log.posts, 1);
  const restarted = machine({ online: false });
  assert.equal((await restarted.api.speak(voice, a)).ok, false);
  assert.equal(p.offlineReady, false);
});

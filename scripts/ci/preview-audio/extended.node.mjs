// These controls use the same real Bunki parent, frame installer and clip-store queue as the base suite.
// A gated backing adapter makes the device commit boundary observable without privileged browser APIs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  machine,
  createMemoryClipStorage,
  createClipStore,
  frame,
  createStudyVoiceBridge,
  guid,
  voice,
  a,
  b,
  key,
  clip,
  bytes,
  deferred,
  tick,
} from './fixture.mjs';
const audio = () =>
  new globalThis.Response(bytes(1), {
    headers: { 'Content-Type': 'audio/mpeg', 'X-NSRS-Audio-Cache': 'miss' },
  });
const same = (r, n = 1) => {
  assert.equal(r.ok, true);
  assert.deepEqual([...r.rawBytes], [...bytes(n)]);
};
const raised = async () => {
  await tick();
  await tick();
};
function controlledSave(t, refuse = false) {
  const base = createMemoryClipStorage(),
    writing = deferred(),
    release = deferred();
  let attempts = 0;
  const x = machine({
    storage: {
      ...base,
      durable: true,
      async write(...args) {
        attempts++;
        writing.resolve();
        await release.promise;
        if (refuse)
          throw Object.assign(new Error('synthetic refusal'), { name: 'QuotaExceededError' });
        return base.write(...args);
      },
    },
  });
  t.after(() => {
    release.resolve();
    x.parent.abortAll();
  });
  return { ...x, writing, release, attempts: () => attempts };
}
for (const next of ['tap', 'prefetch']) {
  for (const outcome of ['written', 'refused']) {
    test(
      'E01 foreground then ' + next + ' during a ' + outcome + ' save uses one request',
      { timeout: 3000 },
      async (t) => {
        const refused = outcome === 'refused';
        const x = controlledSave(t, refused);
        await x.clips.ready();
        let firstAudible = false,
          secondDone = false;
        const first = x.api.speak(guid, a).then((r) => {
          firstAudible = r.ok;
          return r;
        });
        await x.writing.promise;
        await raised();
        const second = (next === 'tap' ? x.api.speak(voice, a) : x.api.prefetch(voice, a)).then(
          (r) => {
            secondDone = true;
            return r;
          },
        );
        await raised();
        const immediate = [firstAudible, secondDone];
        x.release.resolve();
        const [one, two] = await Promise.all([first, second]);
        await x.clips.idle();
        same(one);
        same(two);
        assert.equal(one.bytes, 'AQID');
        assert.ok(one.rawBytes instanceof x.view);
        assert.deepEqual(
          immediate,
          [true, next === 'tap'],
          'taps do not wait, download confirmation must wait',
        );
        if (next === 'tap') {
          assert.equal(two.bytes, 'AQID');
          assert.ok(two.rawBytes instanceof x.view);
        } else {
          assert.equal(two.bytes, undefined);
          assert.equal(two.offlineReady, !refused);
        }
        assert.deepEqual(x.log, { posts: 1, auth: 1, stops: next === 'tap' ? 2 : 1 });
        assert.equal(
          x.attempts(),
          refused ? 2 : 1,
          'one storage operation, including the existing local quota retry',
        );
        const cold = machine({ storage: x.storage, online: false });
        await cold.clips.ready();
        assert.equal(await cold.api.verifyCached(guid, a), !refused);
        assert.equal((await cold.api.local(voice, a)).ok, !refused);
        assert.deepEqual(cold.log, { posts: 0, auth: 0, stops: 0 });
        if (refused) {
          // The recently delivered bytes are joinable only until the failed save has settled.
          same(await x.api.speak(voice, a));
          assert.equal(x.log.posts, 2, 'a later explicit retry must not join a stale success');
        }
      },
    );
  }
}
test(
  'E02 a different text stays independent while a foreground save is pending',
  { timeout: 3000 },
  async (t) => {
    const x = controlledSave(t);
    await x.clips.ready();
    const first = x.api.speak(guid, a);
    await x.writing.promise;
    const other = x.api.speak(voice, b);
    await raised();
    const before = x.log.posts;
    x.release.resolve();
    same(await first);
    same(await other);
    await x.clips.idle();
    assert.equal(before, 2);
    assert.equal(x.attempts(), 2);
    for (const q of [a, b]) assert.equal(await x.api.verifyCached(guid, q), true);
  },
);
test(
  'E03 forget waits out a held foreground save and a later tap starts fresh',
  { timeout: 3000 },
  async (t) => {
    const x = controlledSave(t);
    await x.clips.ready();
    const first = x.api.speak(guid, a);
    await x.writing.promise;
    await raised();
    const remove = x.api.forget(voice, a);
    x.release.resolve();
    await remove;
    await x.clips.idle();
    same(await first);
    assert.equal(x.api.has(guid, a), false);
    assert.equal(await x.api.verifyCached(guid, a), false);
    same(await x.api.speak(voice, a));
    await x.clips.idle();
    assert.equal(x.log.posts, 2);
  },
);
for (const mode of ['warm', 'cold', 'volatile', 'missing', 'substituted', 'wrong-type']) {
  test('E04 local prefetch verifies the exact bytes without a request / ' + mode, async () => {
    const disk = createMemoryClipStorage();
    const storage = { ...disk, durable: mode !== 'volatile' };
    const first = machine({ storage, online: false });
    await first.clips.put(key(a), clip(5));
    const x = mode === 'cold' ? machine({ storage, online: false }) : first;
    await x.clips.ready();
    if (mode === 'missing') await disk.remove([key(a)]);
    if (mode === 'substituted' || mode === 'wrong-type') {
      const [row] = await disk.readIndex();
      await disk.write(
        { ...row, contentType: mode === 'wrong-type' ? 'audio/wav' : row.contentType },
        bytes(mode === 'substituted' ? 7 : 5),
      );
    }
    assert.equal(x.api.has(voice, a), true);
    const result = await x.api.prefetch(voice, a);
    same(result, 5);
    assert.equal(result.cache, 'local');
    assert.equal(result.bytes, undefined);
    assert.equal(result.offlineReady, mode === 'warm' || mode === 'cold');
    assert.deepEqual(x.log, { posts: 0, auth: 0, stops: 0 });
  });
}
test('E05 a cancelled background request before dispatch is silent', async () => {
  const x = machine();
  await x.clips.ready();
  const controller = new globalThis.AbortController();
  controller.abort();
  const r = await x.api.prefetch(guid, a, { signal: controller.signal });
  assert.deepEqual({ ...r }, { ok: false, error: 'aborted', offlineReady: false });
  assert.deepEqual(x.log, { posts: 0, auth: 0, stops: 0 });
});
for (const event of ['leave', 'forget', 'cancel']) {
  test(
    'E06 ' + event + ' while a response is outstanding cannot leave late bytes',
    { timeout: 3000 },
    async (t) => {
      const sent = deferred(),
        release = deferred(),
        controller = new globalThis.AbortController();
      const x = machine({
        storage: { ...createMemoryClipStorage(), durable: true },
        reply: async (opts) => {
          sent.resolve(opts.signal);
          await release.promise;
          return audio();
        },
      });
      t.after(() => {
        release.resolve();
        x.parent.abortAll();
      });
      await x.clips.ready();
      const pending = x.api.prefetch(guid, a, { signal: controller.signal });
      const signal = await sent.promise;
      let removing;
      if (event === 'leave') x.parent.abortAll();
      else if (event === 'cancel') controller.abort();
      else removing = x.api.forget(voice, a);
      const stopped = signal.aborted;
      release.resolve();
      const result = await pending;
      await removing;
      await x.clips.idle();
      const fresh = createClipStore({ storage: x.storage });
      await fresh.ready();
      assert.equal(stopped, true);
      assert.deepEqual({ ...result }, { ok: false, error: 'aborted', offlineReady: false });
      assert.equal(await fresh.get(key(a)), null);
      assert.deepEqual(x.log, { posts: 1, auth: 1, stops: 0 });
    },
  );
}

// Public speak refusal codes from the paired worker, excluding cache-only and unrelated endpoints.
// A worker detail, primitive, unknown code or rate-shaped string is never an iframe error.
const allowed = [
  [400, 'speech-input-invalid'],
  [400, 'speech-input-not-normal'],
  [400, 'japanese-only'],
  [400, 'profile-not-approved'],
  [401, 'authentication-required'],
  [402, 'budget-exhausted'],
  [404, 'not-in-release'],
  [413, 'speech-input-too-large'],
  [426, 'update-required'],
  [429, 'request-rate-limit'],
  [429, 'day-budget'],
  [500, 'server-failed'],
  [502, 'voice-unavailable'],
  [503, 'voice-unavailable'],
  [504, 'voice-timeout'],
];
const marker = 'synthetic-private-message';
const refused = (status, error) => () =>
  globalThis.Response.json({ error, detail: marker }, { status });
const malformed = (status) => () => new globalThis.Response(marker, { status });
const cases = [
  ...allowed.map(([status, code]) => [
    status + ' ' + code,
    refused(status, code),
    code,
    status === 401,
  ]),
  ['401 bad body', malformed(401), 'authentication-required', true],
  ['426 unknown', refused(426, marker), 'update-required'],
  ['429 unknown', refused(429, marker), 'request-rate-limit'],
  ['429 not JSON', malformed(429), 'request-rate-limit'],
  ['400 opaque token', refused(400, marker), 'speak-failed'],
  ['400 arbitrary suffix', refused(400, marker + '-rate-limit'), 'speak-failed'],
  ['400 non-string', refused(400, { text: marker }), 'speak-failed'],
  ['400 malformed', malformed(400), 'speak-failed'],
  ['403 unknown', refused(403, marker), 'speak-failed'],
  ['503 prose', refused(503, marker + ' synthetic voice detail'), 'server-failed'],
  ['503 not JSON', malformed(503), 'server-failed'],
  ['503 unrelated refusal', refused(503, 'not-in-release'), 'server-failed'],
  [
    'transport exception',
    () => {
      throw new Error(marker);
    },
    'network-failed',
  ],
];
for (const [name, reply, expected, unpaired = false] of cases) {
  test('E07 paired error boundary / ' + name, async () => {
    const calls = { auth: 0, posts: 0, stops: 0, unpaired: 0 };
    const clips = createClipStore({ storage: { ...createMemoryClipStorage(), durable: true } });
    await clips.ready();
    const parent = createStudyVoiceBridge({
      origin: 'http://127.0.0.1:1',
      clips,
      online: () => true,
      getCredential: async () => {
        calls.auth++;
        return 'fixture';
      },
      onBeforeSpeak: () => calls.stops++,
      onAuthEnded: () => calls.unpaired++,
      fetch: async () => {
        calls.posts++;
        return reply();
      },
    });
    const { api } = frame(parent);
    const [background, tap] = await Promise.all([api.prefetch(guid, a), api.speak(voice, a)]);
    await clips.idle();
    assert.deepEqual(calls, { auth: 1, posts: 1, stops: 1, unpaired: unpaired ? 1 : 0 });
    assert.deepEqual({ ...background }, { ok: false, error: expected, offlineReady: false });
    assert.deepEqual({ ...tap }, { ok: false, error: expected });
    for (const r of [background, tap]) {
      assert.equal(Reflect.ownKeys(r).length, Object.keys(r).length);
      assert.equal(JSON.stringify(r).includes(marker), false);
    }
    assert.equal(api.has(guid, a), false);
    assert.equal(await api.verifyCached(guid, a), false);
    parent.abortAll();
  });
}

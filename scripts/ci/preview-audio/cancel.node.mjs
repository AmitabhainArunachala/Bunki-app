// A background caller that yields must not cancel the tap already waiting on its request.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  frame,
  createStudyVoiceBridge,
  createMemoryClipStorage,
  createClipStore,
  guid,
  voice,
  a,
  bytes,
  deferred,
  tick,
} from './fixture.mjs';
for (const phase of [
  'reading credential',
  'waiting for audio',
  'no tap',
  'tap after cancellation',
]) {
  test('C01 background caller withdraws / ' + phase, { timeout: 3000 }, async (t) => {
    const entered = deferred(),
      release = deferred(),
      requester = new globalThis.AbortController();
    const calls = { auth: 0, posts: 0, stops: 0 };
    const hasTap = phase !== 'no tap';
    const clips = createClipStore({ storage: { ...createMemoryClipStorage(), durable: true } });
    await clips.ready();
    const parent = createStudyVoiceBridge({
      origin: 'http://127.0.0.1:1',
      clips,
      online: () => true,
      onBeforeSpeak: () => calls.stops++,
      getCredential: async () => {
        calls.auth++;
        if (calls.auth === 1 && phase !== 'waiting for audio') {
          entered.resolve();
          await release.promise;
        }
        return 'fixture';
      },
      fetch: async (_url, { signal }) => {
        calls.posts++;
        if (phase === 'waiting for audio') {
          entered.resolve();
          await release.promise;
        }
        if (signal.aborted) throw new Error('cancelled transport');
        return new globalThis.Response(bytes(1), { headers: { 'Content-Type': 'audio/mpeg' } });
      },
    });
    t.after(() => {
      release.resolve();
      parent.abortAll();
    });
    const { api, view } = frame(parent);
    const background = api.prefetch(guid, a, { signal: requester.signal });
    await entered.promise;
    let tap;
    if (hasTap && phase !== 'tap after cancellation') tap = api.speak(voice, a);
    await tick();
    requester.abort();
    if (phase === 'tap after cancellation') tap = api.speak(voice, a);
    release.resolve();
    const [download, played] = await Promise.all([background, tap]);
    await clips.idle();
    assert.deepEqual({ ...download }, { ok: false, error: 'aborted', offlineReady: false });
    assert.deepEqual(calls, {
      auth: phase === 'tap after cancellation' ? 2 : 1,
      posts: hasTap ? 1 : 0,
      stops: hasTap ? 1 : 0,
    });
    if (hasTap) {
      assert.equal(played.ok, true);
      assert.ok(played.rawBytes instanceof view);
      assert.equal(played.bytes, 'AQID');
      assert.deepEqual([...played.rawBytes], [...bytes(1)]);
    }
    assert.equal(await api.verifyCached(guid, a), hasTap);
  });
}

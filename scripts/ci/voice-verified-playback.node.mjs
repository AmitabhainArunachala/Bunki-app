/* global setImmediate */
// Run from a private Bunki checkout. Exercise the Bunki frame's real parent
// bridge and two distinct clip stores sharing a synthetic storage adapter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const load = (name) =>
  import(pathToFileURL(resolve('prototypes/corridor/modules', name + '.mjs')).href);
const { createClipStore, createMemoryClipStorage } = await load('voice-clip-store');
const { createStudyVoiceBridge, clipKeyForSpeak } = await load('shared-study-voice');
const { speechInputFor, SPEAK_PROFILE } = await load('nihongo-speech/audio/speak-keys');
const target = 'word:運営',
  input = speechInputFor('うんえい', SPEAK_PROFILE),
  key = clipKeyForSpeak(target, input);
const clip = (n) => ({ bytes: Uint8Array.of(n), contentType: 'audio/mpeg', voiceId: 'fixture' });
const flush = () => new Promise((r) => setImmediate(r));
async function fixture(t, { online = false, delay = null, seed = true, storeWaitMs = 250 } = {}) {
  const storage = createMemoryClipStorage();
  const reads = [],
    calls = [];
  const adapter = {
    ...storage,
    durable: true,
    async readDurable(k) {
      const row = (await storage.readIndex()).find((x) => x.key === k);
      const bytes = await storage.readBytes(k);
      reads.push(k);
      if (delay) await delay;
      return { row, bytes };
    },
  };
  const reader = createClipStore({ storage: adapter }),
    writer = createClipStore({ storage: adapter });
  assert.equal(await reader.ready(), true);
  if (seed) assert.equal(await writer.put(key, clip(29)), true);
  assert.equal(reader.has(key), false);
  const bridge = createStudyVoiceBridge({
    clips: reader,
    origin: 'http://localhost',
    online: () => online,
    storeWaitMs,
    getCredential: async () => {
      calls.push('authorization');
      return null;
    },
    fetch: async () => {
      calls.push('network');
      throw Error('no network');
    },
  });
  t.after(() => {
    bridge.abortAll();
    assert.deepEqual(calls, []);
  });
  return { bridge, reader, writer, reads, calls };
}
for (const online of [true, false])
  test(
    'verified external restore reaches both local and spoken playback, online=' + online,
    async (t) => {
      const { reader, bridge, reads } = await fixture(t, { online });
      const raw = await reader.readDurable(key);
      assert.deepEqual([...raw.bytes], [29]);
      assert.equal(reader.has(key), false, 'a plain snapshot is still a pure read');
      assert.equal(await bridge.verifyCached(target, input), true);
      for (const method of ['local', 'speak']) {
        const reply = await bridge[method](target, input);
        assert.equal(reply.ok, true);
        assert.equal(reply.cache, 'local');
        assert.deepEqual([...reply.rawBytes], [29]);
      }
      assert.deepEqual(reads, [key, key], 'do not pay for a third durable read');
      assert.equal(bridge.has('word:別', input), false);
      assert.equal(bridge.has(target, speechInputFor('うんよう', SPEAK_PROFILE)), false);
      await bridge.forget(target, input);
      assert.equal(reader.has(key), false);
      assert.equal(await bridge.verifyCached(target, input), false);
    },
  );
for (const mode of ['forget', 'replace', 'dispose', 'timeout'])
  test('an obsolete snapshot cannot restore a retired clip after ' + mode, async (t) => {
    let release;
    const delay = new Promise((r) => {
      release = r;
    });
    const f = await fixture(t, { delay, storeWaitMs: mode === 'timeout' ? 25 : 1000 });
    const pending = f.bridge.verifyCached(target, input);
    await flush();
    assert.deepEqual(f.reads, [key]);
    if (mode === 'forget') await f.bridge.forget(target, input);
    if (mode === 'replace') await f.reader.put(key, clip(42));
    if (mode === 'dispose') f.bridge.abortAll();
    if (mode === 'timeout') assert.equal(await pending, false);
    release();
    assert.equal(await pending, false);
    await flush();
    if (mode === 'replace') assert.deepEqual([...f.reader.peek(key).bytes], [42]);
    else assert.equal(f.reader.peek(key), null);
  });
test('genuine absence never pretends to be ready', async (t) => {
  const f = await fixture(t, { seed: false });
  assert.equal(await f.bridge.verifyCached(target, input), false);
  assert.equal((await f.bridge.local(target, input)).ok, false);
  assert.equal((await f.bridge.speak(target, input)).ok, false);
});

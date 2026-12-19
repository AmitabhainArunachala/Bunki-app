import { test } from 'node:test';
import assert from 'node:assert/strict';
import { machine, createClipStore, key, guid, voice, a, clip, bytes } from './fixture.mjs';
test('the frame verifies actual device bytes independently of a cached availability hint', async () => {
  const base = machine();
  const x = machine({ storage: { ...base.storage, durable: true } });
  await x.clips.put(key(a), clip(8));
  assert.equal(typeof x.api.verifyCached, 'function');
  assert.equal(await x.api.verifyCached(voice, a), true);
  assert.deepEqual([...(await x.api.local(guid, a)).rawBytes], [...bytes(8)]);
  const other = createClipStore({ storage: x.storage });
  await other.ready();
  await other.drop(key(a));
  await other.idle();
  assert.equal(await x.api.verifyCached(guid, a), false);
  assert.deepEqual(x.log, { posts: 0, auth: 0, stops: 0 });
});
test('volatile playback is never a confirmed download, even for a warm same-page hit', async () => {
  const x = machine();
  await x.clips.put(key(a), clip(8));
  assert.deepEqual([...(await x.api.local(guid, a)).rawBytes], [...bytes(8)]);
  assert.equal(await x.api.verifyCached(voice, a), false);
  assert.equal((await x.api.prefetch(voice, a)).offlineReady, false);
  assert.deepEqual(x.log, { posts: 0, auth: 0, stops: 0 });
});

// Independent of 01 and 02. Two connections sharing one synthetic memory disk, no transport.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { createClipStore, createMemoryClipStorage } = await import(
  pathToFileURL(resolve('prototypes/corridor/modules/voice-clip-store.mjs')).href
);
const k = 'word:山|やま',
  clip = (n) => ({ bytes: Uint8Array.of(n, 2, 3), contentType: 'audio/mpeg', voiceId: 'fixture' });
const yes = () => true;
async function build() {
  const disk = createMemoryClipStorage(),
    entered = Promise.withResolvers(),
    release = Promise.withResolvers();
  const writer = createClipStore({ storage: disk });
  await writer.put(k, clip(1));
  let held = false;
  const gate = async (v) => {
    if (!held) {
      held = true;
      entered.resolve();
      await release.promise;
    }
    return v;
  };
  const reader = createClipStore({
    storage: {
      ...disk,
      durable: true,
      readBytes: async (id) => gate(await disk.readBytes(id)),
      async readDurable(id) {
        const row = (await disk.readIndex()).find((r) => r.key === id);
        const bytes = await disk.readBytes(id);
        return gate({ row, bytes });
      },
    },
  });
  await reader.ready();
  return { writer, reader, waiting: entered.promise, finish: release.resolve };
}
for (const action of ['same-size', 'removed', 'newer-abandoned']) {
  test(
    'an older verified snapshot finishes after a newer check / ' + action,
    { timeout: 2500 },
    async () => {
      const { writer, reader, waiting, finish } = await build();
      const old = reader.verifyForPlayback(k, yes);
      await waiting;
      if (action === 'removed') await writer.drop(k);
      else await writer.put(k, clip(8));
      const next = await reader.verifyForPlayback(k, () => action !== 'newer-abandoned');
      assert.equal(next?.bytes[0], action === 'same-size' ? 8 : undefined);
      finish();
      const prior = await old;
      assert.equal(prior?.bytes[0], action === 'newer-abandoned' ? 1 : undefined);
      assert.equal(
        reader.peek(k)?.bytes[0],
        action === 'removed' ? undefined : action === 'same-size' ? 8 : 1,
      );
    },
  );
}
for (const producer of ['same-connection', 'verified-external']) {
  test(
    'a delayed ordinary read cannot replace equally sized newer bytes / ' + producer,
    { timeout: 2500 },
    async () => {
      const { writer, reader, waiting, finish } = await build();
      const old = reader.get(k);
      await waiting;
      if (producer === 'same-connection') await reader.put(k, clip(6));
      else {
        await writer.put(k, clip(6));
        assert.equal((await reader.verifyForPlayback(k, yes)).bytes[0], 6);
      }
      finish();
      assert.equal((await old).bytes[0], 6);
      assert.equal(reader.peek(k).bytes[0], 6);
      await reader.idle();
    },
  );
}

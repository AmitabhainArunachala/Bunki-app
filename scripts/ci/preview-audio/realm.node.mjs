// A frame changes a reply's rawBytes view to its own realm. Share the request, not that mutable descriptor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  machine,
  frame,
  createMemoryClipStorage,
  guid,
  voice,
  a,
  bytes,
  deferred,
  tick,
} from './fixture.mjs';

function descriptor(result, owner, other) {
  assert.equal(result.ok, true);
  const view = Object.getOwnPropertyDescriptor(result, 'rawBytes');
  assert.equal(view?.enumerable, false);
  assert.ok(
    view.value instanceof owner.view,
    'each speaker keeps its own frame view after every caller has settled',
  );
  assert.equal(view.value instanceof other.view, false);
  assert.deepEqual([...view.value], [...bytes(1)]);
}

for (const first of ['foreground', 'background']) {
  test(
    'R01 three taps across two frames retain independent replies / ' + first + ' first',
    async (t) => {
      const x = machine({ storage: { ...createMemoryClipStorage(), durable: true } });
      const other = frame(x.parent);
      t.after(() => x.parent.abortAll());
      await x.clips.ready();
      assert.notEqual(x.view, other.view);
      const foreground = first === 'foreground';
      const [one, two, three, four] = await Promise.all([
        foreground ? x.api.speak(guid, a) : x.api.prefetch(guid, a),
        x.api.speak(voice, a),
        other.api.speak(guid, a),
        foreground ? other.api.prefetch(voice, a) : x.api.speak(guid, a),
      ]);
      await x.clips.idle();
      assert.deepEqual(x.log, { posts: 1, auth: 1, stops: 3 });
      const preparation = foreground ? four : one;
      assert.equal(preparation.ok, true);
      assert.equal(preparation.offlineReady, true);
      assert.equal(preparation.bytes, undefined);
      assert.deepEqual([...preparation.rawBytes], [...bytes(1)]);
      assert.equal(
        new Set([one, two, three, four]).size,
        4,
        'a caller cannot inherit another caller’s mutable descriptor',
      );
      for (const r of [foreground ? one : four, two]) {
        descriptor(r, x, other);
        assert.equal(r.bytes, 'AQID');
      }
      descriptor(three, other, x);
      assert.equal(three.bytes, 'AQID');
      const [local, peer] = await Promise.all([x.api.local(guid, a), other.api.local(voice, a)]);
      assert.notEqual(local, peer);
      descriptor(local, x, other);
      descriptor(peer, other, x);
      assert.deepEqual(x.log, { posts: 1, auth: 1, stops: 3 });
    },
  );
}
test(
  'R02 another frame joins a delivered foreground clip during a pending write without changing the first view',
  { timeout: 3000 },
  async (t) => {
    const base = createMemoryClipStorage(),
      writing = deferred(),
      release = deferred();
    const x = machine({
      storage: {
        ...base,
        durable: true,
        async write(...args) {
          writing.resolve();
          await release.promise;
          return base.write(...args);
        },
      },
    });
    t.after(() => {
      release.resolve();
      x.parent.abortAll();
    });
    await x.clips.ready();
    const other = frame(x.parent);
    const first = x.api.speak(guid, a);
    await writing.promise;
    const one = await first;
    descriptor(one, x, other);
    let delivered = false;
    const second = other.api.speak(voice, a).then((r) => {
      delivered = r.ok;
      return r;
    });
    const preparation = other.api.prefetch(guid, a);
    await tick();
    await tick();
    const arrived = delivered;
    release.resolve();
    const [two, ready] = await Promise.all([second, preparation]);
    await x.clips.idle();
    assert.equal(arrived, true);
    assert.deepEqual(x.log, { posts: 1, auth: 1, stops: 2 });
    assert.equal(ready.offlineReady, true);
    assert.notEqual(one, two);
    descriptor(one, x, other);
    descriptor(two, other, x);
    assert.equal(one.bytes, 'AQID');
    assert.equal(two.bytes, 'AQID');
  },
);

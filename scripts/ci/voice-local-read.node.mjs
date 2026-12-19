/* global setImmediate */
// Run under node --test from a disposable Bunki root. Logical time, real queue and clip store.
// The byte tags identify synthetic rows only. No DOM, speakers, files, private storage or transport.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const moduleAt = (name) =>
  import(pathToFileURL(resolve('prototypes/corridor/modules', name + '.mjs')).href);
const { createVoiceSeam } = await moduleAt('voice-seam');
const { createMemoryClipStorage, createClipStore } = await moduleAt('voice-clip-store');

const article = 'article:test-continuity';
const sentence = (n) => ({ text: 'きょうは第' + n + '文を読みます。' });
const key = (n) => article + '|' + sentence(n).text;
const numbers = Array.from({ length: 26 }, (_, i) => i + 1);
const turn = () => new Promise((done) => setImmediate(done));
function gate() {
  let open;
  const until = new Promise((resolve) => {
    open = resolve;
  });
  return { until, open };
}
function clock() {
  let at = 0;
  const timers = new Set();
  const after = (ms, run) => {
    const ticket = { at: at + ms, run };
    timers.add(ticket);
    return () => timers.delete(ticket);
  };
  const wait = (ms) => new Promise((done) => after(ms, done));
  async function advance(ms) {
    const until = at + ms;
    await turn();
    for (;;) {
      const next = [...timers].sort((a, b) => a.at - b.at)[0];
      if (!next || next.at > until) break;
      timers.delete(next);
      at = next.at;
      next.run();
      await turn();
    }
    at = until;
    await turn();
  }
  return { now: () => at, after, wait, advance, pending: () => timers.size };
}

async function rig({
  hold = new Map(),
  missing = new Set(),
  indexDelay = 0,
  duration = 900,
  warm = true,
} = {}) {
  const time = clock();
  const memory = createMemoryClipStorage();
  const asked = [],
    played = [],
    reads = [],
    states = [],
    gaps = [];
  const ids = new Map(numbers.map((n) => [key(n), n]));
  for (const n of numbers) {
    await memory.write(
      {
        key: key(n),
        contentType: 'audio/mpeg',
        voice: 'fixture',
        size: 1,
        savedAt: 0,
        lastPlayedAt: 0,
      },
      Uint8Array.of(n),
    );
  }
  const storage = {
    ...memory,
    async readIndex() {
      if (indexDelay) await time.wait(indexDelay);
      return memory.readIndex();
    },
    async readBytes(k) {
      const n = ids.get(k);
      reads.push(n);
      const delay = hold.get(n);
      if (typeof delay === 'number') await time.wait(delay);
      else if (delay) await delay.until;
      if (missing.has(n)) return null;
      return memory.readBytes(k);
    },
  };
  const store = createClipStore({ storage, now: time.now });
  if (warm) assert.equal(await store.ready(), true);
  const net = { online: true };
  const seam = createVoiceSeam({
    store,
    online: () => net.online,
    now: time.now,
    after: time.after,
    gapSleep(ms) {
      gaps.push(ms);
      return time.wait(ms);
    },
    client: {
      configured: () => true,
      paired: () => true,
      scope: () => null,
      async speak({ text, cacheOnly }) {
        asked.push({ text, lookup: cacheOnly === true });
        return { bytes: Uint8Array.of(99), contentType: 'audio/mpeg', voiceId: 'fixture' };
      },
    },
    player: {
      async play(clip) {
        played.push({ id: clip.bytes[0], at: time.now() });
        await time.wait(duration);
        return 'ended';
      },
      stop() {},
      pause() {},
      resume() {},
      setRate() {},
    },
  });
  const read = (ids, options = {}) =>
    seam.read({
      sentences: ids.map(sentence),
      voiceKey: article,
      press: true,
      onState: (state, code) => states.push([state, code]),
      ...options,
    });
  return {
    time,
    store,
    seam,
    net,
    read,
    reads,
    states,
    asked,
    played,
    gaps,
    ids: () => played.map((p) => p.id),
  };
}

test('cold index and 26 late local clips survive disconnect and reconnect with zero speech calls', async () => {
  const hold = new Map(numbers.map((n) => [n, n === 1 ? 520 : 630]));
  const f = await rig({ hold, indexDelay: 360, warm: false });
  const r = f.read(numbers);
  await f.time.advance(300);
  f.net.online = false;
  await f.time.advance(579);
  assert.deepEqual(f.played, []);
  await f.time.advance(1);
  assert.deepEqual(
    f.played,
    [{ id: 1, at: 880 }],
    'first valid bytes handed to player, not an acoustic claim',
  );
  await f.time.advance(9400);
  assert.ok(f.played.length > 1 && f.played.length < 26);
  f.net.online = true;
  await f.time.advance(50000);
  assert.equal(r.state, 'done');
  assert.deepEqual(f.reads, numbers);
  assert.deepEqual(f.ids(), numbers);
  assert.equal(f.gaps.length, 25);
  assert.deepEqual(f.asked, []);
  assert.equal(f.time.pending(), 0);
});

test('a canceled read cannot trip its old deadline or start after a replacement', async () => {
  const late = gate();
  const f = await rig({ hold: new Map([[1, late]]) });
  const old = f.read([1]);
  await f.time.advance(25);
  assert.deepEqual(f.reads, [1]);
  old.stop();
  await turn();
  assert.equal(f.time.pending(), 0, 'removed the retired store deadline');
  await f.time.advance(2500);
  f.net.online = false;
  const live = f.read([2]);
  await f.time.advance(50);
  late.open();
  await f.time.advance(2000);
  assert.equal(live.state, 'done');
  assert.deepEqual(f.ids(), [2]);
  assert.deepEqual(f.asked, []);
});

test('indexed deadline stays local, completion stays silent, next deliberate attempt uses storage', async () => {
  const late = gate();
  const f = await rig({ hold: new Map([[1, late]]) });
  const old = f.read([1]);
  await f.time.advance(1499);
  assert.equal(old.state, 'loading');
  await f.time.advance(1);
  assert.deepEqual(f.states.at(-1), ['error', 'voice-timeout']);
  assert.deepEqual(f.asked, []);
  f.net.online = false;
  late.open();
  await f.time.advance(200);
  f.net.online = true;
  await f.time.advance(200);
  assert.deepEqual(f.ids(), [], 'neither a late read nor reconnection restarts the retired turn');
  f.net.online = false;
  const again = f.read([1, 2]);
  await f.time.advance(4000);
  assert.equal(again.state, 'done');
  assert.deepEqual(f.ids(), [1, 2]);
  assert.deepEqual(f.asked, []);
});

test('two overdue lookups must both finish before new storage work starts, hot clips remain usable', async () => {
  const a = gate(),
    b = gate();
  const f = await rig({
    hold: new Map([
      [2, a],
      [3, b],
    ]),
    duration: 1900,
  });
  const old = f.read([1, 2, 3]);
  await f.time.advance(1700);
  assert.deepEqual(f.reads, [1, 2, 3]);
  assert.deepEqual(f.ids(), [1]);
  old.stop();
  a.open();
  await turn();
  f.net.online = false;
  const hot = f.read([2]);
  await f.time.advance(2000);
  assert.equal(hot.state, 'done');
  const blocked = f.read([4]);
  await turn();
  assert.equal(blocked.state, 'error');
  assert.deepEqual(f.reads, [1, 2, 3]);
  b.open();
  await turn();
  const ready = f.read([4]);
  await f.time.advance(2000);
  assert.equal(ready.state, 'done');
  assert.deepEqual(f.ids(), [1, 2, 4]);
  assert.deepEqual(f.asked, []);
});

test('an indexed recording missing bytes cannot turn into synthesis', async () => {
  for (const warm of [true, false]) {
    const f = await rig({ warm, missing: new Set([1]) });
    f.read([1]);
    await turn();
    assert.deepEqual(f.states.at(-1), ['error', 'recording-missing']);
    assert.deepEqual(f.ids(), []);
    assert.deepEqual(f.asked, []);
  }
});

test('real unindexed misses preserve distinct explicit and automatic routes', async () => {
  const f = await rig();
  f.read([27]);
  await f.time.advance(1500);
  f.read([28], { press: false });
  await f.time.advance(1500);
  assert.deepEqual(f.asked, [
    { text: sentence(27).text, lookup: false },
    { text: sentence(28).text, lookup: true },
  ]);
  assert.deepEqual(f.ids(), [99, 99]);
});

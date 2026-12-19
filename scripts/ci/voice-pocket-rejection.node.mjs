/* global setImmediate */
// Synthetic interruptions of the Reader's silent hold. No audio, storage or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { createPocketPlayer } = await import(
  pathToFileURL(resolve('prototypes/corridor/modules/reader-pocket.mjs'))
);
const flushed = () => new Promise((resolve) => setImmediate(resolve));
const refusal = () => Object.assign(new Error('fixture refusal'), { name: 'NotAllowedError' });
function harness(throws = false) {
  const requests = [],
    events = [],
    listeners = new Map();
  let assigned = false,
    clips = 0;
  const audio = {
    paused: true,
    ended: false,
    src: '',
    loop: false,
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    pause() {
      audio.paused = true;
    },
    play() {
      if (throws) throw refusal();
      return new Promise((resolve, reject) => requests.push({ resolve, reject }));
    },
  };
  const player = {
    play() {
      clips++;
      audio.paused = false;
      return Promise.resolve('ended');
    },
    pause() {
      audio.pause();
    },
    stop() {
      audio.pause();
    },
  };
  const pocket = createPocketPlayer({
    player,
    audio,
    silence: () => 'fixture',
    refusalIsPause: () => assigned,
  });
  pocket.onOutsidePause(() =>
    events.push({ assigned, holding: pocket.holding(), loop: audio.loop }),
  );
  return {
    pocket,
    audio,
    requests,
    events,
    clips: () => clips,
    start() {
      pocket.hold();
      assigned = true;
    },
    outside() {
      audio.paused = true;
      listeners.get('pause')();
    },
  };
}
const one = [{ assigned: true, holding: false, loop: false }];
for (const throws of [false, true])
  test(
    throws
      ? 'a synchronous hold refusal waits for the Reader to bind its session'
      : 'a rejected hold tells the Reader only once after releasing the loop',
    async () => {
      const h = harness(throws);
      h.start();
      assert.deepEqual(h.events, [], 'do not signal before initial reader.session assignment');
      if (!throws) {
        assert(h.pocket.holding());
        assert(h.audio.loop);
        h.requests[0].reject(refusal());
      }
      await flushed();
      assert.deepEqual(h.events, one);
      assert.equal(h.pocket.holding(), false);
      assert.equal(h.audio.loop, false);
      h.outside();
      await flushed();
      assert.deepEqual(h.events, one);
      assert.equal(h.requests.length, throws ? 0 : 1);
      assert.equal(h.clips(), 0);
    },
  );
test('a refused former hold cannot disarm a new pending hold', async () => {
  const h = harness();
  h.start();
  h.pocket.letGo();
  h.pocket.hold();
  assert.equal(h.requests.length, 2);
  h.requests[0].reject(refusal());
  await flushed();
  assert.deepEqual(h.events, []);
  assert(h.pocket.holding());
  assert(h.audio.loop);
  h.requests[1].reject(refusal());
  await flushed();
  assert.deepEqual(h.events, one);
});
test('a stale refusal cannot cancel a later successful hold or silence a later outside pause', async () => {
  const h = harness();
  h.start();
  h.pocket.letGo();
  h.pocket.hold();
  h.requests[1].resolve();
  await flushed();
  h.requests[0].reject(refusal());
  await flushed();
  assert.deepEqual(h.events, []);
  assert(h.pocket.holding());
  assert(h.audio.loop);
  h.outside();
  assert.deepEqual(h.events, one);
});
test('a pause event racing a hold rejection is reported only once', async () => {
  const h = harness();
  h.start();
  h.outside();
  h.requests[0].reject(refusal());
  await flushed();
  assert.deepEqual(h.events, one);
});
for (const kind of ['stop', 'pause', 'letGo', 'clip'])
  test('a hold refusal after ' + kind + ' cannot interrupt a new owner', async () => {
    const h = harness();
    h.start();
    if (kind === 'letGo') h.pocket.letGo();
    else if (kind === 'clip') assert.equal(await h.pocket.player.play({}, 1), 'ended');
    else h.pocket.player[kind]();
    h.requests[0].reject(refusal());
    await flushed();
    assert.equal(h.pocket.holding(), false);
    assert.equal(h.audio.loop, false);
    assert.deepEqual(h.events, []);
    assert.equal(h.clips(), kind === 'clip' ? 1 : 0);
  });
test('a hold does not reissue play while pending or active and letGo stays silent', async () => {
  const h = harness();
  h.start();
  h.pocket.hold();
  h.requests[0].resolve();
  await flushed();
  h.pocket.hold();
  assert.equal(h.requests.length, 1);
  assert(h.pocket.holding());
  assert(h.audio.loop);
  h.pocket.letGo();
  h.outside();
  await flushed();
  assert.deepEqual(h.events, []);
  assert.equal(h.audio.loop, false);
  assert.equal(h.pocket.holding(), false);
});
test('cancelling during the same call stack as a thrown hold prevents a late notice', async () => {
  const h = harness(true);
  h.start();
  h.pocket.player.stop();
  await flushed();
  assert.deepEqual(h.events, []);
  assert.equal(h.audio.loop, false);
  assert.equal(h.pocket.holding(), false);
});

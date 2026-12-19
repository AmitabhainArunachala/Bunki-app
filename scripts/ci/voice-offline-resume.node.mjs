/* global setImmediate */
// Draft, from the disposable Bunki root. No browser, device, provider or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const code = resolve('prototypes/corridor/modules/voice-seam.mjs');
const { createVoiceSeam } = await import(pathToFileURL(code).href);
const flush = () => new Promise((r) => setImmediate(r));
const voice = 'article:offline-article';
const sentences = Array.from({ length: 7 }, (_, n) => ({
  text: '今日は第' + (n + 1) + '文を読みます。',
}));
async function fixture(t, { voiceKey = voice, press = true, from = 0, missing = 3 } = {}) {
  const ids = new Map(sentences.map((s, i) => [s.text, i + 1]));
  const online = { value: false },
    seen = [],
    asked = [],
    states = [],
    gaps = [];
  const bytes = (n) => ({
    bytes: Uint8Array.of(n),
    contentType: 'audio/mpeg',
    voiceId: 'synthetic',
  });
  const ordinal = (key) => ids.get(key.slice(key.indexOf('|') + 1));
  const seam = createVoiceSeam({
    online: () => online.value,
    client: {
      configured: () => true,
      paired: () => true,
      scope: () => null,
      async speak({ text, voiceKey, cacheOnly }) {
        asked.push([ids.get(text), voiceKey, cacheOnly === true]);
        return bytes(ids.get(text));
      },
    },
    store: {
      has: (k) => ordinal(k) !== missing,
      isReady: () => true,
      get: (k) => (ordinal(k) === missing ? null : bytes(ordinal(k))),
    },
    player: {
      async play(c) {
        seen.push(c.bytes[0]);
        return 'ended';
      },
      pause() {},
      resume() {},
      stop() {},
      setRate() {},
    },
    gapSleep: (ms) => new Promise((resolve) => gaps.push({ ms, resolve })),
  });
  const r = seam.read({
    sentences,
    voiceKey,
    press,
    from,
    onState: (state, code) => states.push([state, code]),
  });
  t.after(() => r.stop());
  await flush();
  const next = async () => {
    const g = gaps.at(-1);
    assert.equal(g.ms, 260);
    g.resolve();
    await flush();
  };
  return {
    r,
    seen,
    asked,
    states,
    next,
    connect: () => {
      online.value = true;
    },
  };
}
test('a deliberate Resume revisits only the missing clip within its existing article window', async (t) => {
  const f = await fixture(t);
  assert.deepEqual(f.seen, [1]);
  assert.deepEqual(f.asked, []);
  f.r.pause();
  f.connect();
  await flush();
  assert.deepEqual(f.asked, []);
  f.r.resume({ press: true });
  await flush();
  assert.deepEqual(f.asked, [[3, voice, false]]);
  for (let i = 1; i < 7; i++) await f.next();
  assert.deepEqual(f.seen, [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(f.asked, [[3, voice, false]]);
  assert.equal(f.r.state, 'done');
});
for (const mode of ['network alone', 'unpressed resume', 'automatic article', 'word', 'retired']) {
  test(mode + ' cannot authorize a renewed speech request', async (t) => {
    const f = await fixture(t, {
      press: mode !== 'automatic article',
      voiceKey: mode === 'word' ? 'word:synthetic' : voice,
    });
    if (mode !== 'network alone') f.r.pause();
    if (mode === 'retired') f.r.stop();
    f.connect();
    if (mode !== 'network alone') f.r.resume({ press: mode !== 'unpressed resume' });
    await flush();
    if (mode !== 'retired') {
      await f.next();
      await f.next();
      assert.deepEqual(f.seen, [1, 2]);
      assert.deepEqual(f.states.at(-1), ['error', 'offline']);
    } else assert.deepEqual(f.seen, [1]);
    assert.deepEqual(f.asked, []);
  });
}
test('rewinding during pause cannot send the former distant missing sentence', async (t) => {
  const f = await fixture(t, { from: 4, missing: 7 });
  assert.deepEqual(f.seen, [5]);
  f.r.pause();
  f.r.jump(0);
  f.connect();
  f.r.resume({ press: true });
  await flush();
  assert.deepEqual(f.seen, [5, 1]);
  assert.deepEqual(f.asked, []);
});
test('a current offline miss fails promptly and stays silent even after reconnection', async (t) => {
  const f = await fixture(t, { missing: 1 });
  assert.deepEqual(f.states.at(-1), ['error', 'offline']);
  f.connect();
  f.r.resume({ press: true });
  await flush();
  assert.deepEqual(f.seen, []);
  assert.deepEqual(f.asked, []);
});

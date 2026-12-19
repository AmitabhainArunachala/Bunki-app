/* global AbortController, Response */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { readFileSync } from 'node:fs';
import { createVoiceClient } from '../../prototypes/corridor/modules/voice-client.mjs';
import { createVoiceSeam } from '../../prototypes/corridor/modules/voice-seam.mjs';

const text = '木の橋を渡る。',
  voiceKey = 'word:bunki';
const req = { text, voiceKey };
const drain = async () => {
  for (let i = 0; i < 14; i++) await turn();
};
const clip = () => ({
  bytes: new Uint8Array([9, 2, 3]),
  contentType: 'audio/mpeg',
  voiceId: 'fixture',
  inputKey: null,
});
const ok = () =>
  new Response(clip().bytes, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
const miss = () =>
  new Response(JSON.stringify({ error: 'audio-cache-miss' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
function paired(fetch) {
  // In-process fake. No credential or socket.
  const store = {
    read: async () => ({
      server: 'http://127.0.0.1:13',
      scope: { installation: 'bunki-' + '0'.repeat(32) },
      token: ['nsrs', 'prod', 'unit'].join('_') + '.' + '0'.repeat(64),
    }),
  };
  return createVoiceClient({ fetch, store });
}
function rig(reply) {
  const calls = [],
    played = [],
    events = [];
  const client = {
    configured: () => true,
    paired: () => true,
    origin: () => '',
    scope: () => null,
    durable: () => false,
    ready: async () => {},
    speak: async (o) => {
      calls.push(o);
      return reply(o);
    },
  };
  const player = {
    play: async (c) => {
      played.push(c);
      return 'ended';
    },
    pause() {},
    resume() {},
    stop() {},
    setRate() {},
  };
  const seam = createVoiceSeam({ client, player });
  function run(press, t = text) {
    return seam.read({
      voiceKey,
      press,
      sentences: [{ text: t }],
      onState: (...args) => events.push(args),
    });
  }
  return { calls, played, events, seam, run };
}
test('only the server’s exact read-only mode for speculative requests; manual speech remains intact', async () => {
  let log = [];
  const c = paired(async (url, init) => {
    log.push([
      new URL(url).pathname + new URL(url).search,
      init.method,
      JSON.parse(init.body).inputKey,
    ]);
    return url.endsWith('?cache=only') ? miss() : ok();
  });
  await assert.rejects(c.speak({ ...req, cacheOnly: true }), (e) => e.code === 'audio-cache-miss');
  const r = await c.speak(req);
  assert.ok(r.bytes);
  assert.equal(log.length, 2);
  assert.deepEqual(
    log.map(([path, method]) => [path, method]),
    [
      ['/v1/audio/speak?cache=only', 'POST'],
      ['/v1/audio/speak', 'POST'],
    ],
  );
  assert.equal(log[0][2], log[1][2]);
  assert.ok(log[0][2]);
});
test('a cold automatic read cannot synthesize, retry at full price or swallow the next tap', async () => {
  const r = rig((o) => {
    if (o.cacheOnly) throw Object.assign(new Error(), { code: 'audio-cache-miss' });
    return clip();
  });
  r.run(false);
  await drain();
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].cacheOnly, true);
  assert.equal(r.played.length, 0);
  r.run(true);
  await drain();
  assert.equal(r.calls.length, 2);
  assert.ok(!r.calls[1].cacheOnly);
  assert.equal(r.played.length, 1);
  r.run(false);
  await drain();
  assert.equal(r.calls.length, 2);
  assert.equal(r.played.length, 2);
});
test('warm is always cache-only, silent and cannot compromise a simultaneous explicit request', async () => {
  let done;
  const r = rig((o) =>
    o.cacheOnly
      ? new Promise((resolve) => {
          done = resolve;
        })
      : clip(),
  );
  const warm = r.seam.warm(req);
  await drain();
  assert.equal(r.calls.length, 1);
  assert.ok(r.calls[0].cacheOnly);
  r.run(true);
  await drain();
  assert.equal(r.calls.length, 2);
  assert.ok(!r.calls[1].cacheOnly);
  assert.equal(r.played.length, 1);
  done(clip());
  await warm;
  await drain();
  assert.equal(r.played.length, 1);
  const ctrl = new AbortController();
  ctrl.abort();
  assert.equal(await r.seam.warm({ text: '次の言葉', voiceKey, signal: ctrl.signal }), false);
  await drain();
  assert.equal(r.calls.length, 2);
});
test('a refusal never downgrades read-only to paid, even on a long split', async () => {
  const r = rig(() => {
    throw Object.assign(new Error(), { code: 'speech-input-too-large' });
  });
  r.run(false, '古い橋です。水を渡る。');
  await drain();
  assert.ok(r.calls.length > 0 && r.calls.every((o) => o.cacheOnly === true));
  assert.equal(r.played.length, 0);
  const src = readFileSync(
    new URL('../../prototypes/corridor/modules/voice-layer.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(
    src,
    /\bseam\.warm\s*\(/u,
    'review fronts must not send a reading, even as a cache query',
  );
});

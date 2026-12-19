/* global Response */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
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

test('a 413 can still recover the original spelling as read-only pieces, no chargeable downgrade', async () => {
  for (const press of [true, false]) {
    const txt = '桂の木を見つけた。大きな木です。';
    const r = rig(({ text }) => {
      if (text === txt) throw Object.assign(new Error(), { code: 'speech-input-too-large' });
      return clip();
    });
    r.run(press, txt);
    await drain();
    assert.ok(r.calls.length > 2);
    assert.equal(
      r.calls
        .slice(1)
        .map((c) => c.text)
        .join(''),
      txt,
    );
    assert.ok(r.calls.every((c) => !!c.cacheOnly === !press));
    assert.equal(r.played.length, r.calls.length - 1);
  }
});
test('an approved cache hit plays the same bytes locally, never upgrading the request mode', async () => {
  const paths = [];
  const c = paired(async (url) => {
    paths.push(new URL(url).search);
    return ok();
  });
  const a = await c.speak({ ...req, cacheOnly: true });
  assert.deepEqual([...a.bytes], [9, 2, 3]);
  assert.deepEqual(paths, ['?cache=only']);
});

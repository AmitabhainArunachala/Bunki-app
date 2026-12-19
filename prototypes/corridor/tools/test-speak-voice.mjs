/** Speak against the real voice client and queue. In-memory transport and player only. */
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { createVoiceClient } from '../modules/voice-client.mjs';
import { createVoiceSeam } from '../modules/voice-seam.mjs';
import { japaneseSentences } from '../modules/voice-layer.mjs';
import { SPEAK_PROFILE } from '../modules/nihongo-speech/audio/speak-keys.mjs';
import { MOCK_LINES, speakVoiceFixture } from './speak-mock-partner.mjs';

const voiceKey = 'conv:session-1';
const bridge = japaneseSentences(MOCK_LINES.BRIDGE.text);
const reply = japaneseSentences(MOCK_LINES.TURNS['003'].reply.text);

async function fixture({ pair = true, hold = false } = {}) {
  const calls = [], plays = [];
  const first = Promise.withResolvers();
  const state = { requests: [] };
  const origin = 'http://127.0.0.1:12344';
  const partner = speakVoiceFixture(state, origin, (row) => Buffer.from([row.nth]));
  const client = createVoiceClient({ fetch: async (url, init) => {
    const path = new URL(url).pathname;
    if (path === '/v1/audio/speak') {
      assert.equal(init.credentials, 'omit');
      assert.equal(init.referrerPolicy, 'no-referrer');
      assert.ok(init.headers.Authorization.startsWith('Bearer '));
      assert.ok(!init.headers['x-goog-api-key']);
      const body = JSON.parse(init.body);
      assert.deepEqual(body.profile, SPEAK_PROFILE);
      calls.push({ text: body.segments[0].text, voiceKey: body.voiceKey, signal: init.signal });
      first.resolve();
      if (hold) await new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
    }
    // Run the very handler used in the browser walk, with no socket or listener.
    const req = Object.assign(Readable.from(init.body ? [Buffer.from(init.body)] : []), {
      method: init.method, url: path, headers: { origin, ...Object.fromEntries(new Headers(init.headers)) },
    });
    let response;
    await partner.handle(req, {
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(bytes) { response = new Response(bytes, this); },
    });
    return response;
  } });
  if (pair) {
    const learner = 'speak-fixture';
    const code = partner.issue({ learner });
    assert.equal((await client.pair({ learner, code: code + ' server: http://127.0.0.1:12345' })).ok, true);
  }
  const seam = createVoiceSeam({ client, sleep: async () => {}, player: {
    setRate() {},
    async play(clip, rate) { plays.push({ byte: clip.bytes[0], rate }); return 'ended'; },
  } });
  function read(sentences, options = {}) {
    const end = Promise.withResolvers();
    const control = seam.read({ sentences, voiceKey, room: true, ...options, onState(state, code) {
      if (['stopped', 'done', 'error'].includes(state)) end.resolve({ state, code });
    } });
    return { control, done: end.promise };
  }
  return { calls, plays, first: first.promise, read, state, client };
}

test('an unpaired conversation stays silent and sends nothing', async () => {
  const f = await fixture({ pair: false });
  assert.deepEqual(await f.read(bridge).done, { state: 'error', code: 'not-paired' });
  assert.deepEqual([f.calls, f.plays], [[], []]);
});

test('S7 Bridge repeats the same clip at 0.85× through the shared player', async () => {
  const f = await fixture();
  assert.equal((await f.read(bridge).done).state, 'done');
  assert.equal((await f.read(bridge, { rate: 0.85 }).done).state, 'done');
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].voiceKey, voiceKey);
  assert.deepEqual(f.plays, [{ byte: 1, rate: 1 }, { byte: 1, rate: 0.85 }]);
});

test('S17 ending a pending reply cancels sentence one and never requests sentence two', async () => {
  const f = await fixture({ hold: true });
  assert.equal(reply.length, 2);
  const reading = f.read(reply);
  await f.first;
  await new Promise((resolve) => setImmediate(resolve));
  reading.control.stop();
  assert.equal((await reading.done).state, 'stopped');
  assert.equal(f.calls[0].signal.aborted, true);
  assert.deepEqual(f.calls.map((r) => r.text), [reply[0].text]);
  assert.deepEqual(f.plays, []);
});

test('S12/S23 only a complete read can supply the exact line for pitch and offline replay', async () => {
  const f = await fixture();
  const reading = f.read(reply);
  assert.equal((await reading.done).state, 'done');
  const saved = structuredClone(reading.control.roomAudio);
  assert.deepEqual(saved?.clips.map((clip) => clip.bytes[0]), [1, 2]);
  const offline = await fixture({ pair: false });
  const replay = offline.read(reply, { saved });
  assert.equal((await replay.done).state, 'done');
  assert.deepEqual(offline.plays, f.plays);
  assert.deepEqual(offline.calls, []);
  assert.deepEqual(replay.control.roomAudio, saved);
});

test('a saved line never falls through to a paid request on missing or mismatched audio', async () => {
  const f = await fixture();
  const reading = f.read(reply);
  await reading.done;
  const saved = reading.control.roomAudio;
  assert.ok(saved);
  for (const options of [
    { saved: null }, { saved: { audio: [new Uint8Array(5)] } },
    { saved: { ...saved, version: -1 } }, { saved, voiceKey: 'conv:other' },
    { saved: { ...saved, clips: [...saved.clips].reverse() } },
  ]) {
    const other = await fixture();
    assert.equal((await other.read(reply, options).done).state, 'error');
    assert.deepEqual([other.calls, other.plays], [[], []]);
  }
});

test('S2/S9/S19 paired voice reports its own profile, assignment and charge, independent of the conversation key', async () => {
  const f = await fixture();
  const opening = japaneseSentences(MOCK_LINES.OPENINGS.free.text);
  assert.deepEqual(f.state.requests, []);
  assert.equal((await f.read(opening).done).state, 'done');
  const [row] = f.state.requests;
  assert.equal(row.authorized, true);
  assert.equal(row.inputKeyMatches, true);
  assert.equal(row.voiceKey, voiceKey);
  assert.equal(row.model, SPEAK_PROFILE.model);
  assert.equal(row.voiceName, row.voice);
  assert.ok(row.usage.chargedCents > 0);
  assert.equal((await f.client.budget()).spentCents, row.usage.chargedCents);
  assert.equal(JSON.stringify(row).includes('nsrs_prod_'), false);
});

test('S9 a rejected or retired voice cannot supply saved audio or trigger a fallback', async () => {
  const f = await fixture();
  f.state.fault = 'voice-fail';
  const failed = f.read(bridge);
  assert.deepEqual(await failed.done, { state: 'error', code: 'server-failed' });
  assert.equal(failed.control.roomAudio, null);
  f.state.fault = 'voice-gone';
  assert.deepEqual(await f.read(reply).done, { state: 'error', code: 'not-in-release' });
  f.state.fault = null;
  assert.deepEqual(await f.read(bridge).done, { state: 'error', code: 'not-in-release' });
  assert.deepEqual(f.state.requests.map((r) => r.status), [500, 404]);
  assert.deepEqual(f.plays, []);
});

test('S6 a competing read retires a pending line without keeping or playing it', async () => {
  const f = await fixture({ hold: true });
  const prior = f.read(reply);
  await f.first;
  const next = f.read(bridge, { saved: null });
  assert.equal((await prior.done).state, 'stopped');
  assert.equal(prior.control.roomAudio, null);
  assert.equal((await next.done).state, 'error');
  assert.equal(f.calls[0].signal.aborted, true);
  assert.deepEqual(f.plays, []);
});

test('S4/S6/S12 the mounted layer owns saved playback, releases it and honors Stop', async (t) => {
  const { installVoiceLayer } = await import('../modules/voice-layer.mjs');
  const f = await fixture();
  const read = f.read(bridge);
  await read.done;
  const saved = structuredClone(read.control.roomAudio);
  const element = () => Object.assign(new EventTarget(), {
    dataset: {}, append() {}, setAttribute() {}, getAttribute: () => null,
  });
  const plays = [];
  const audio = Object.assign(element(), {
    play() { plays.push(this.src); return Promise.resolve(); },
    pause() { this.paused = true; },
  });
  const doc = Object.assign(new EventTarget(), {
    baseURI: 'http://127.0.0.1:12344/', body: element(), head: element(), documentElement: element(),
    createElement: element, getElementById: () => null, querySelectorAll: () => [],
    querySelector: (selector) => selector === 'audio[data-speak-audio]' ? audio : null,
    defaultView: Object.assign(new EventTarget(), {
      setTimeout, clearTimeout, navigator: {}, Blob, URL: { createObjectURL: () => 'blob:prime' },
      MutationObserver: class { observe() {} },
    }),
  });
  const network = t.mock.method(globalThis, 'fetch', async () => { throw Error('offline'); });
  const layer = installVoiceLayer({ document: doc, quiet() {}, tx: (_, en) => en });
  const request = { conversation: 'session-1', sentences: bridge, saved };
  const first = layer.sayLine(request);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(layer.ownsLine(), true);
  // A WebKit offline primer must be the complete 50 ms mono PCM WAV, followed by only the saved clip.
  // The digest is of an independent 8 kHz, 16-bit, 400-sample silent WAV fixture.
  assert.equal(plays.length, 2);
  assert.match(plays[0], /^data:audio\/wav;base64,[A-Za-z0-9+/]+={0,2}$/u);
  const primer = Buffer.from(plays[0].split(',')[1], 'base64');
  assert.equal(primer.length, 844);
  assert.equal(createHash('sha256').update(primer).digest('hex'), '26131825c935435301fb05d3549d815bc93b1e717d6228d890ee9578dd00025e');
  assert.equal(plays[1], 'data:audio/wav;base64,AQ==');
  audio.dispatchEvent(new Event('ended'));
  const answer = await first;
  assert.equal(answer.state, 'done');
  assert.deepEqual(answer.roomAudio, saved);
  assert.equal(layer.ownsLine(), false);
  const second = layer.sayLine(request);
  await new Promise((resolve) => setImmediate(resolve));
  layer.stopLine();
  assert.equal((await second).state, 'stopped');
  assert.equal(audio.paused, true);
  assert.equal(layer.ownsLine(), false);
  assert.equal(network.mock.callCount(), 0);
});

// Exercise the same ring handler as the browser without adding an entry point to the app.
async function isolatedRoom() {
  const url = new URL('../speak.js', import.meta.url);
  const script = (await readFile(url, 'utf8'))
    .replace(/from '(\.\/[^']+)'/gu, (_, path) => "from '" + new URL(path, url).href + "'")
    .replace('return Object.freeze({ render, enter, back, leave, snapshot,',
      'return Object.freeze({ onRing, openLine, chooseScene, startTurn, st, render, enter, back, leave, snapshot,');
  return import('data:text/javascript;base64,' + Buffer.from(script).toString('base64'));
}
class SilentAudio extends EventTarget {
  paused = true;
  play() { return Promise.resolve(); }
  pause() { this.paused = true; }
}
const settled = () => new Promise((resolve) => setImmediate(resolve));

test('S2/S17 opening commits text only and leaving during the write cannot start speech', async (t) => {
  const { createSpeakRoom } = await isolatedRoom();
  const data = new Map();
  const origin = 'http://127.0.0.1:12345';
  data.set('kairo-speak-device-v1', JSON.stringify({ v: 1, credential: { origin, key: 'fixture' } }));
  data.set('kairo-speak-spend-v1', JSON.stringify({ cap: 1 }));
  const globals = {
    Audio: SilentAudio, navigator: { onLine: true },
    document: new EventTarget(),
    window: Object.assign(new EventTarget(), { __KAIRO_SPEAK_ENDPOINT__: origin + '/v1beta' }),
    location: new URL('http://127.0.0.1:12344/'),
    localStorage: { getItem: (key) => data.get(key), setItem: (key, value) => data.set(key, value) },
  };
  for (const [key, value] of Object.entries(globals)) {
    const was = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (was) Object.defineProperty(globalThis, key, was); else delete globalThis[key]; });
  }
  const fetch = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(new URL(url).origin, origin);
    assert.equal(init.headers['x-goog-api-key'], 'fixture');
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'no-referrer');
    const body = JSON.parse(init.body);
    assert.ok(body.contents.at(-1).parts.every((part) => !part.inlineData));
    const text = JSON.stringify({ reply: MOCK_LINES.OPENINGS.free });
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 220 } });
  });
  const written = Promise.withResolvers(), release = Promise.withResolvers();
  const sayLine = t.mock.fn();
  const room = createSpeakRoom({
    ownAudio() {}, stopLine() {}, isCurrent: () => true, recordWritable: () => true, archive: async () => [],
    learning: () => ({ picks: [{ word: '内閣', reading: 'ないかく', kind: 'missed' }] }),
    lineSentences: japaneseSentences, sayLine,
    commitTurn: async (rows) => { written.resolve(rows); return release.promise; },
  });
  room.enter();
  await settled();
  const idle = () => {
    assert.deepEqual(room.snapshot().session.lines, []);
    assert.equal(room.snapshot().gum, 0);
    assert.equal(fetch.mock.callCount(), 0);
    assert.equal(sayLine.mock.callCount(), 0);
    assert.equal(JSON.parse(data.get('kairo-speak-spend-v1')).usd, undefined);
  };
  idle();
  window.dispatchEvent(new Event('online'));
  await room.openLine();
  await settled();
  idle();
  await room.chooseScene('free');
  await settled();
  idle();
  navigator.onLine = false;
  room.enter({ kind: 'inquiry', id: 'local', draft: '書きかけ' });
  room.onRing();
  await settled();
  assert.equal(fetch.mock.callCount(), 0);
  navigator.onLine = true;
  window.dispatchEvent(new Event('online'));
  await settled();
  idle();
  room.enter();
  await settled();
  idle();
  data.delete('kairo-speak-device-v1');
  room.onRing();
  await settled();
  idle();
  assert.equal(room.st.phase, 'rest');
  assert.equal(room.st.waitingForOpening, false);
  assert.equal(room.st.session.firstTapDone, false);
  data.set('kairo-speak-device-v1', JSON.stringify({ v: 1, credential: { origin, key: 'fixture' } }));
  room.onRing();
  room.onRing();
  assert.equal(room.startTurn({ typed: '重ねない' }), false);
  await settled();
  assert.equal(room.snapshot().session.lines[0].text, MOCK_LINES.OPENINGS.free.text);
  assert.deepEqual(room.snapshot().session.plants, ['内閣']);
  assert.equal(room.snapshot().gum, 0);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(sayLine.mock.callCount(), 0);
  assert.deepEqual((await written.promise).map((r) => r.role), ['assistant', 'app']);
  assert.equal(JSON.parse(data.get('kairo-speak-spend-v1')).usd, 0.00085);
  room.leave();
  release.resolve({ ok: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(room.snapshot().session, null);
  assert.equal(sayLine.mock.callCount(), 0);
  assert.equal(fetch.mock.callCount(), 1);
});

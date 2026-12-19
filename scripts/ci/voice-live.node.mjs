// A sentence may start while its recording is still arriving. Only the whole recording is kept, and only a whole one
// leads on to the next sentence. The real seam and queue; the client, the player and all sound are stand-ins.
/* global Event, EventTarget, clearTimeout, queueMicrotask, setTimeout */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { ReadableStream } from 'node:stream/web';
import { createVoiceSeam } from '../../prototypes/corridor/modules/voice-seam.mjs';
import { openLive } from '../../prototypes/corridor/modules/reader-pocket.mjs';

const texts = ['窓から青い空が見えます。', '今日は新しい本を読みます。', '夕方は公園を歩きます。'];
const flush = async () => {
  for (let i = 0; i < 6; i++) await turn();
};

function rig({ live = true } = {}) {
  const calls = [],
    plays = [],
    stored = new Map(),
    dropped = [],
    states = [],
    lit = [],
    watchers = [];
  const client = {
    manualPassage: true,
    configured: () => true,
    paired: () => false,
    scope: () => null,
    origin: () => 'http://127.0.0.1:19999',
    durable: () => false,
    ready: async () => {},
    speak({ text, voiceKey, signal, onAudio }) {
      const call = { text, voiceKey, signal, onAudio, cancelled: 0 };
      const done = new Promise((resolve, reject) => {
        call.resolve = resolve;
        call.reject = reject;
      });
      call.start = () => {
        call.stream = new ReadableStream({
          start(c) {
            call.feed = c;
          },
          cancel() {
            call.cancelled += 1;
          },
        });
        onAudio({ stream: call.stream, contentType: 'audio/mpeg', voiceId: 'v' });
      };
      call.finish = () =>
        call.resolve({
          bytes: Uint8Array.of(1, calls.indexOf(call)),
          contentType: 'audio/mpeg',
          voiceId: 'v',
          inputKey: 'k',
        });
      call.fail = (code) => call.reject(Object.assign(new Error(code), { code }));
      calls.push(call);
      return done;
    },
  };
  const player = {
    live,
    play(clip) {
      const play = { clip, reader: clip.stream?.getReader() ?? null };
      plays.push(play);
      return new Promise((resolve, reject) => {
        play.end = () => resolve('ended');
        play.stop = () => resolve('stopped');
        play.fail = reject;
      });
    },
    pause() {},
    resume() {},
    stop() {
      plays.at(-1)?.stop();
    },
    setRate() {},
  };
  const store = {
    peek: () => null,
    get: async (key) => stored.get(key) ?? null,
    put: async (key, clip) => {
      stored.set(key, clip);
    },
    touch() {},
    drop(key) {
      dropped.push(key);
      stored.delete(key);
    },
  };
  const page = {
    location: new URL('http://127.0.0.1:19999/next/'),
    isSecureContext: true,
    __BUNKI_PASSAGE_QA__: Object.freeze({
      client: Object.freeze(client),
      study: Object.freeze({ manualPassage: true, web: true }),
    }),
  };
  page.window = page.self = page.top = page.parent = page;
  globalThis.window = page;
  const seam = createVoiceSeam({
    client,
    player,
    store,
    sleep: async () => {},
    gapSleep: async () => {},
    online: () => true,
    // a spent day waits for midnight; that must not keep this file running
    after: (ms, run) => {
      const timer = setTimeout(run, ms).unref();
      return () => clearTimeout(timer);
    },
  });
  const manualReader = {
    current: () => true,
    watch: (index, admit) => {
      const w = { index, admit };
      watchers.push(w);
      return () => {
        w.admit = () => {};
      };
    },
  };
  const read = (from = 0) =>
    seam.read({
      sentences: texts.map((text) => ({ text })),
      voiceKey: 'article:live',
      from,
      press: true,
      prefetch: 0,
      manualReader,
      onSentence: (i) => lit.push(i),
      onState: (state, code) => states.push(code ? `${state}:${code}` : state),
    });
  const sounding = () => watchers.at(-1).admit();
  return { calls, plays, stored, dropped, states, lit, read, sounding, seam };
}

test('the first sentence starts on a part, and the next is asked for only once it sounds', async () => {
  const f = rig();
  const reading = f.read();
  await flush();
  assert.equal(f.calls.length, 1);
  assert.equal(f.plays.length, 0);
  f.calls[0].start();
  await flush();
  assert.equal(f.plays.length, 1);
  assert.equal(f.plays[0].clip.stream, f.calls[0].stream);
  assert.equal(f.stored.size, 0, 'a part is never kept');
  assert.equal(f.calls.length, 1, 'nothing ahead before it sounds');
  f.sounding();
  await flush();
  assert.deepEqual(
    f.calls.map((c) => c.text),
    texts.slice(0, 2),
  );
  f.calls[0].finish();
  await flush();
  assert.equal(f.stored.size, 1);
  f.calls[1].finish();
  await flush();
  assert.equal(f.plays.length, 1, 'the next waits its turn');
  f.plays[0].end();
  await flush();
  assert.equal(f.plays.length, 2);
  assert.equal(f.plays[1].clip.stream, undefined, 'a whole recording is played whole');
  assert.equal(reading.state, 'playing');
  reading.stop();
});

test('the next sentence too may start on a part when the one before it was short', async () => {
  const f = rig();
  f.read();
  await flush();
  f.calls[0].start();
  await flush();
  f.sounding();
  await flush();
  f.calls[0].finish();
  f.calls[1].start();
  await flush();
  f.plays[0].end();
  await flush();
  assert.equal(f.plays.length, 2);
  assert.equal(f.plays[1].clip.stream, f.calls[1].stream);
});

test('a recording that breaks off ends the read with the lost connection, keeps nothing and goes no further', async () => {
  const f = rig();
  f.read();
  await flush();
  f.calls[0].start();
  await flush();
  f.calls[0].fail('network-failed');
  f.plays[0].fail(
    Object.assign(new Error('network-failed'), { code: 'network-failed', interrupted: true }),
  );
  await flush();
  assert.equal(f.states.at(-1), 'error:network-failed');
  assert.equal(
    f.seam.cannot('article:live'),
    'network-failed',
    'the bar can say why the sound stopped',
  );
  assert.equal(f.stored.size, 0);
  assert.deepEqual(f.dropped, []);
  assert.equal(f.calls.length, 1);
  assert.equal(f.plays.length, 1);
});

test('a recording the player cannot decode is forgotten, whole copy and all', async () => {
  const f = rig();
  f.read();
  await flush();
  f.calls[0].start();
  await flush();
  f.calls[0].finish();
  await flush();
  assert.equal(f.stored.size, 1);
  f.plays[0].fail(new Error('audio-error'));
  await flush();
  assert.equal(f.states.at(-1), 'error:decode');
  assert.equal(f.stored.size, 0);
  assert.equal(f.dropped.length, 1);
  f.read();
  await flush();
  assert.equal(f.calls.length, 2, 'the bad copy is not replayed from memory');
});

test('a recording that will not decode before it is whole is forgotten once the whole is there', async () => {
  const f = rig();
  f.read();
  await flush();
  f.calls[0].start();
  await flush();
  f.plays[0].fail(new Error('audio-error'));
  await flush();
  assert.equal(f.states.at(-1), 'error:decode');
  f.calls[0].finish();
  await flush();
  assert.equal(f.stored.size, 0);
  assert.equal(f.dropped.length, 1);
  f.read();
  await flush();
  assert.equal(f.calls.length, 2);
});

test('leaving after the start lets the recording finish and be kept; the next press asks for nothing', async () => {
  const f = rig();
  const reading = f.read();
  await flush();
  f.calls[0].start();
  await flush();
  reading.stop();
  await flush();
  assert.equal(f.calls[0].signal.aborted, false);
  f.calls[0].finish();
  await flush();
  assert.equal(f.stored.size, 1);
  f.read();
  await flush();
  assert.equal(f.calls.length, 1);
  assert.deepEqual([...f.plays.at(-1).clip.bytes], [1, 0]);
});

test('leaving before the start still cancels the request', async () => {
  const f = rig();
  const reading = f.read();
  await flush();
  reading.stop();
  await flush();
  assert.equal(f.calls[0].signal.aborted, true);
});

test('pressing again while the recording arrives joins it and waits for the whole', async () => {
  const f = rig();
  const reading = f.read();
  await flush();
  f.calls[0].start();
  await flush();
  reading.stop();
  await flush();
  f.read();
  await flush();
  assert.equal(f.calls.length, 1);
  assert.equal(f.plays.length, 1, 'no second player on one stream');
  f.calls[0].finish();
  await flush();
  assert.equal(f.plays.length, 2);
  assert.ok(f.plays[1].clip.bytes);
});

test('joining a started recording and leaving again does not cancel it', async () => {
  const f = rig();
  f.read();
  await flush();
  f.calls[0].start();
  await flush();
  const again = f.read();
  await flush();
  again.stop();
  await flush();
  assert.equal(f.calls[0].signal.aborted, false);
  assert.equal(f.calls.length, 1);
  f.calls[0].finish();
  await flush();
  assert.equal(f.stored.size, 1);
});

test('going back to a sentence heard live says it again from the whole recording', async () => {
  const f = rig();
  const reading = f.read();
  await flush();
  f.calls[0].start();
  await flush();
  f.calls[0].finish();
  await flush();
  reading.jump(0);
  reading.resume({ press: true });
  await flush();
  assert.equal(f.calls.length, 1);
  assert.equal(f.plays.length, 2);
  assert.ok(f.plays[1].clip.bytes instanceof Uint8Array);
});

const replay = async () => {
  const f = rig();
  const reading = f.read();
  await flush();
  f.calls[0].start();
  await flush();
  reading.jump(0);
  reading.resume({ press: true });
  await flush();
  assert.equal(f.plays.length, 1, 'it waits for the whole');
  return { ...f, reading };
};
test('a stop while a sentence waits to be said again is final', async () => {
  const f = await replay();
  f.reading.stop();
  f.calls[0].finish();
  await flush();
  assert.equal(f.plays.length, 1);
  assert.equal(f.reading.state, 'stopped');
});
test('another read while a sentence waits to be said again is the only one heard', async () => {
  const f = await replay();
  const second = f.read(1);
  await flush();
  f.calls[1].start();
  await flush();
  f.calls[0].finish();
  await flush();
  assert.deepEqual(
    f.plays.map((p) => p.clip.key.split('|')[1]),
    texts.slice(0, 2),
  );
  assert.equal(second.state, 'playing');
});
test('going to another sentence while one waits to be said again drops the one that waited', async () => {
  const f = await replay();
  f.reading.jump(1);
  f.reading.resume({ press: true });
  await flush();
  f.calls[1].start();
  await flush();
  f.calls[0].finish();
  await flush();
  assert.deepEqual(
    f.plays.map((p) => p.clip.key.split('|')[1]),
    texts.slice(0, 2),
  );
  assert.equal(f.reading.index, 1);
});
for (const late of ['voice-timeout', 'network-failed'])
  test(`a sentence left behind that fails late (${late}) never names the next one's fault`, async () => {
    const f = await replay();
    f.reading.jump(1);
    f.reading.resume({ press: true });
    await flush();
    f.calls[0].fail(late);
    await flush();
    f.calls[1].fail('day-budget');
    await flush();
    assert.equal(f.states.at(-1), 'error:day-budget');
    const g = await replay();
    g.reading.jump(1);
    g.reading.resume({ press: true });
    await flush();
    g.calls[1].start();
    await flush();
    g.calls[0].fail(late);
    await flush();
    g.plays.at(-1).fail(new Error('audio-error'));
    await flush();
    assert.equal(g.states.at(-1), 'error:decode');
  });
test('a pause while a sentence waits to be said again holds it until he plays on', async () => {
  const f = await replay();
  f.reading.pause();
  f.calls[0].finish();
  await flush();
  assert.equal(f.plays.length, 1);
  assert.equal(f.reading.state, 'paused');
  f.reading.resume({ press: true });
  await flush();
  assert.equal(f.plays.length, 2);
  assert.ok(f.plays[1].clip.bytes);
  assert.equal(f.calls.length, 1);
  const g = await replay();
  g.reading.pause();
  g.reading.resume({ press: true });
  g.calls[0].finish();
  await flush();
  assert.equal(g.plays.length, 2);
  assert.equal(g.calls.length, 1);
});
test('a clean end goes on only once the whole is here', async () => {
  const f = rig();
  const reading = f.read();
  await flush();
  f.calls[0].start();
  await flush();
  f.sounding();
  await flush();
  f.calls[1].finish();
  await flush();
  f.plays[0].end();
  await flush();
  assert.equal(f.plays.length, 1);
  assert.equal(reading.index, 0);
  f.calls[0].finish();
  await flush();
  assert.equal(f.plays.length, 2);
  assert.equal(reading.index, 1);
});
for (const code of ['voice-timeout', 'network-failed'])
  test(`a clean end whose whole is refused (${code}) goes no further`, async () => {
    const f = rig();
    const reading = f.read();
    await flush();
    f.calls[0].start();
    await flush();
    f.sounding();
    await flush();
    f.calls[1].finish();
    await flush();
    f.plays[0].end();
    await flush();
    f.calls[0].fail(code);
    await flush();
    assert.equal(f.states.at(-1), `error:${code}`);
    assert.equal(reading.index, 0);
    assert.equal(f.plays.length, 1);
    assert.equal(f.seam.cannot('article:live'), code);
  });

test('a next sentence that began to arrive for a read that stopped is let go, and its whole still kept', async () => {
  const f = rig();
  const reading = f.read();
  await flush();
  f.calls[0].start();
  await flush();
  f.sounding();
  await flush();
  f.calls[1].start();
  await flush();
  reading.stop();
  await flush();
  assert.equal(f.calls[1].cancelled, 1);
  assert.equal(f.calls[0].cancelled, 0, "the one that was playing is the player's");
  f.calls[1].finish();
  await flush();
  assert.equal(f.stored.size, 1);
});
test('a media source the browser closes by itself is a lost sound, never a silence without an end', async () => {
  const source = new EventTarget();
  let failed = null,
    cancelled = 0;
  source.readyState = 'open';
  source.addSourceBuffer = () =>
    Object.assign(new EventTarget(), {
      appendBuffer() {
        source.readyState = 'closed';
        queueMicrotask(() => this.dispatchEvent(new Event('updateend')));
      },
    });
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(Uint8Array.of(1));
    },
    pull(c) {
      c.enqueue(Uint8Array.of(2));
    },
    cancel() {
      cancelled += 1;
    },
  });
  openLive(
    { URL: { createObjectURL: () => 'blob:x' } },
    function Source() {
      return source;
    },
    stream,
    (error) => {
      failed = error;
    },
  );
  source.dispatchEvent(new Event('sourceopen'));
  await flush();
  assert.equal(failed?.interrupted, true);
  assert.equal(cancelled, 1);
});

test('an engine that cannot start on a part is never sent one', async () => {
  const f = rig({ live: false });
  f.read();
  await flush();
  assert.equal(f.calls[0].onAudio, undefined);
  f.calls[0].finish();
  await flush();
  assert.equal(f.plays.length, 1);
  assert.ok(f.plays[0].clip.bytes);
});

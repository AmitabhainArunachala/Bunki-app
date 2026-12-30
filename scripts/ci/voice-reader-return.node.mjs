/* global setImmediate */
// Draft. Run from the disposable Bunki checkout. Synthetic bytes, no browser,
// no credentials and no learner records. Exercise the actual controller text,
// speech queue, seam and clip store. The DOM and media decoder are stand-ins.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const root = resolve('prototypes/corridor/modules');
const moduleAt = (name) => import(pathToFileURL(resolve(root, name + '.mjs')).href);
const { neverHeard } = await moduleAt('day-articles');
const { createVoiceSeam, voiceKeyOf, spokenText } = await moduleAt('voice-seam');
const { createMemoryClipStorage, createClipStore } = await moduleAt('voice-clip-store');
const { normaliseSpeechText } = await moduleAt('nihongo-speech/audio/speech-text');
const source = readFileSync(resolve(root, 'voice-layer.mjs'), 'utf8');
function between(a, b) {
  const i = source.indexOf(a),
    j = source.indexOf(b, i + a.length);
  assert.ok(i >= 0 && j > i, 'controller boundary ' + a);
  return source.slice(i, j);
}
const controller =
  between('  const sentencesToRead =', '  function articleSentences(') +
  between(
    '  function yieldEnded(word) {',
    '  /* ------------------------------------------------------------------ the article reader',
  ) +
  between(
    '  function startReader(',
    '  /* ------------------------------------------------------------------ in his pocket',
  ) +
  '\n({readerApi,yieldEnded})';
const flush = () => new Promise((done) => setImmediate(done));
function gate() {
  let open;
  const promise = new Promise((r) => {
    open = r;
  });
  return { promise, open };
}
const article = (id, base, count) => ({
  id,
  sentences: Array.from({ length: count }, (_, i) => ({
    text: '今日は第' + (i + 1) + '文を読みます。',
    tag: base + i,
  })),
});
const a = article('synthetic-source-a', 41, 19),
  b = article('synthetic-source-b', 1, 26);
const key = (p, s) => voiceKeyOf('article', p.id) + '|' + normaliseSpeechText(s.text);
async function make(t, { omit = [], missing = [], makesNew = true } = {}) {
  const memory = createMemoryClipStorage(),
    ids = new Map(),
    wait = new Map();
  for (const p of [a, b])
    for (const s of p.sentences) {
      const k = key(p, s);
      ids.set(k, s.tag);
      if (!omit.includes(s.tag))
        await memory.write(
          {
            key: k,
            contentType: 'audio/mpeg',
            voice: 'fixture',
            size: 1,
            savedAt: 0,
            lastPlayedAt: 0,
          },
          Uint8Array.of(s.tag),
        );
    }
  const reads = [],
    requests = [],
    heard = [],
    rests = [],
    marks = [];
  const store = createClipStore({
    storage: {
      ...memory,
      async readBytes(k) {
        const tag = ids.get(k);
        reads.push(tag);
        if (wait.has(tag)) await wait.get(tag).promise;
        return missing.includes(tag) ? null : memory.readBytes(k);
      },
    },
  });
  assert.equal(await store.ready(), true);
  const net = { online: false };
  let current = null;
  const noop = () => {},
    reader = { pid: null, index: 0, rate: 1, lit: -1, halted: false, session: null };
  const seam = createVoiceSeam({
    store,
    online: () => net.online,
    client: {
      configured: () => true,
      paired: () => true,
      scope: () => null,
      async speak(req) {
        requests.push([req.voiceKey, req.cacheOnly]);
        throw Error('No server in this fixture');
      },
    },
    player: {
      async play(clip) {
        heard.push(clip.bytes[0]);
        return 'ended';
      },
      stop: noop,
      pause: noop,
      resume: noop,
      setRate: noop,
    },
    gapSleep(ms) {
      const g = gate();
      rests.push({ ms, ...g });
      return g.promise;
    },
  });
  const ctx = {
    reader,
    seam,
    readSessions: 0,
    manualPassage: false,
    voiceless: () => false,
    articleHeard: () => true,
    client: { makesNew: () => makesNew },
    articlePractice: null,
    clips: store,
    normaliseSpeechText,
    readingTitle: (p) => p.id,
    neverHeard,
    spokenText,
    articleSentences: (p) => p.sentences,
    voiceKeyOf,
    prime: noop,
    dropLine: noop,
    tx: (_ja, en) => en,
    reasonWords: (x) => x,
    silenceLine: (x) => x,
    clearSpeaking: () => {
      reader.lit = -1;
    },
    showSentence: (n) => {
      reader.lit = n;
      marks.push(n);
    },
    barChanged: noop,
    syncMedia: noop,
    pocket: { letGo: noop, hold: noop },
    readerActive: () => !!reader.session && !reader.session.ended,
    host: { passage: () => current, view: () => (current ? 'reader' : 'deckplay') },
    doc: { hidden: false, documentElement: { dataset: {} } },
    PASSING: new Set([
      'offline',
      'not-paired',
      'network-failed',
      'day-budget',
      'request-rate-limit',
    ]),
    stale: () => false,
  };
  const { readerApi: api, yieldEnded } = runInNewContext(controller, ctx);
  const stop = () => {
    current = null;
    api.stop();
  };
  t.after(() => {
    stop();
    for (const g of wait.values()) g.open();
    assert.deepEqual(requests, []);
  });
  return {
    api,
    reader,
    heard,
    net,
    reads,
    requests,
    rests,
    marks,
    stop,
    async start(p) {
      current = p;
      api.toggle(p);
      await flush();
    },
    async next() {
      assert.ok(rests.length);
      const g = rests.at(-1);
      assert.equal(g.ms, 260);
      g.open();
      await flush();
    },
    hold(tag) {
      const g = gate();
      wait.set(tag, g);
      return g.open;
    },
    async yieldWord() {
      api.stop();
      const y = reader.justStopped;
      assert.ok(y);
      const word = {};
      reader.justStopped = null;
      reader.yielding = { pid: y.pid, index: y.index, resume: !y.paused, word };
      await flush();
      return () => yieldEnded(word);
    },
  };
}

test('the new passage cannot inherit sentence 18 while its own first bytes are pending', async (t) => {
  const f = await make(t);
  await f.start(a);
  for (let i = 1; i < 18; i++) await f.next();
  assert.equal(f.heard.at(-1), 58);
  assert.equal(f.api.state(a).index, 17);
  f.stop();
  await flush();
  const release = f.hold(1);
  await f.start(b);
  assert.equal(f.api.state(b).loading, true);
  assert.deepEqual(f.reads.slice(-3), [1, 2, 3]);
  const whileLoading = f.api.state(b).index;
  f.stop();
  release();
  await flush();
  assert.equal(f.heard.length, 18, 'retired first clip cannot play');
  await f.start(b);
  assert.equal(f.heard.at(-1), 1, 'reopen starts at the first unplayed sentence');
  assert.equal(whileLoading, 0, 'bar cannot attribute the previous cursor to this article');
  for (let i = 1; i < 26; i++) await f.next();
  assert.deepEqual(
    f.heard.slice(18),
    Array.from({ length: 26 }, (_, i) => i + 1),
  );
  assert.equal(f.api.state(b).index, 0);
});

for (const mode of ['route', 'paused route', 'yield to a word']) {
  test('a delayed second clip owns the position only when due, ' + mode, async (t) => {
    const f = await make(t),
      release = f.hold(2);
    await f.start(b);
    assert.deepEqual(f.heard, [1]);
    assert.equal(f.api.state(b).index, 0, 'lookahead is not playback');
    await f.next();
    assert.equal(f.api.state(b).loading, true);
    const at = f.api.state(b).index;
    const light = f.reader.lit;
    let resume;
    if (mode === 'yield to a word') resume = await f.yieldWord();
    else {
      if (mode === 'paused route') {
        f.api.toggle(b);
        assert.equal(f.api.state(b).paused, true);
      }
      f.stop();
    }
    release();
    await flush();
    f.net.online = true;
    await flush();
    f.net.online = false;
    assert.deepEqual(f.heard, [1], 'late bytes or connectivity must not take over');
    if (resume) {
      resume();
      await flush();
    } else await f.start(b);
    assert.deepEqual(f.heard, [1, 2]);
    assert.equal(at, 1);
    assert.equal(light, -1);
    assert.deepEqual(f.marks, [0, 1]);
  });
}

test('an early successor does not move the bookmark before the gap closes', async (t) => {
  const f = await make(t);
  await f.start(b);
  assert.deepEqual(f.reads, [1, 2, 3]);
  assert.deepEqual(f.heard, [1]);
  f.stop();
  await flush();
  await f.start(b);
  assert.deepEqual(f.heard, [1, 1]);
});

test('idle offline status permits a complete kept suffix, with no IO or promise of verified bytes', async (t) => {
  const f = await make(t, { omit: [1] });
  assert.equal(f.api.state(b).silent, 'offline');
  f.reader.pid = b.id;
  f.reader.index = 1;
  assert.equal(f.api.state(b).silent, null);
  assert.deepEqual(f.reads, []);
  await f.start(b);
  assert.deepEqual(f.heard, [2]);
});

test('a partial suffix and an indexed row with missing bytes never trigger a remake', async (t) => {
  const f = await make(t, { omit: [26], missing: [1] });
  assert.equal(f.api.state(b).silent, 'offline');
  f.net.online = true;
  await f.start(b);
  assert.deepEqual(f.heard, []);
  assert.equal(f.api.state(b).silent, 'recording-missing');
  assert.equal(f.api.state(b).index, 0);
});

test('an actual complete offline replay reads and plays 26 local byte tags in sequence', async (t) => {
  const f = await make(t);
  assert.equal(f.api.state(b).silent, null);
  assert.deepEqual(f.reads, []);
  await f.start(b);
  for (let i = 1; i < 26; i++) await f.next();
  const expected = Array.from({ length: 26 }, (_, i) => i + 1);
  assert.deepEqual(f.reads, expected);
  assert.deepEqual(f.heard, expected);
  assert.equal(f.rests.length, 25);
  assert.equal(f.api.state(b).active, false);
  assert.equal(f.api.state(b).silent, null);
});

for (const makesNew of [false, true]) {
  test(
    'a read that ended where nothing is recorded yet ' +
      (makesNew
        ? 'is taken up there once recordings can be made'
        : 'begins again while none can be made'),
    async (t) => {
      const f = await make(t, { makesNew });
      await f.start(b);
      f.stop();
      f.reader.index = 3;
      f.reader.failed = { pid: b.id, code: 'no-recording' };
      await f.start(b);
      assert.equal(f.heard.at(-1), makesNew ? 4 : 1);
    },
  );
}

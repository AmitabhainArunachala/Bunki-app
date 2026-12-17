/* global AbortSignal, btoa */
// Offline integration. Exercise the real Reader, queue, seam, pocket and audio player.
// Browser media events, storage, network latency and the no-rebuy ledger are stand-ins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setImmediate as turn } from 'node:timers/promises';
import { installVoiceLayer } from '../../prototypes/corridor/modules/voice-layer.mjs';

const A = '窓から青い空が見えます。',
  B = '今日は新しい本を読みます。',
  C = '夕方は公園を歩きます。';
const hash = (text) => createHash('sha256').update(text).digest('hex');
const id = 'bunki-read-n2-japan-us-chip-fab';
const file = readFileSync('prototypes/corridor/data/articles/' + id + '.json', 'utf8');
assert.equal(hash(file), '5e5287f8844218fd46adc6d0b771f03d8eb05ddd4ab8417d2d336a10e24fc3f1');
const article = (rows = [A, B, C]) => ({
  id: 'bunki-original-evidence',
  title: '見出し',
  source: 'bunki-original-reading-catalog',
  licence: 'Bunki original',
  tokens: rows.map((s) => ({ s })),
  paras: rows.slice(1).map((_, i) => i + 1),
});
const noop = () => {};
function bus(target = {}) {
  const handlers = new Map();
  return Object.assign(target, {
    addEventListener(k, f, o) {
      if (!handlers.has(k)) handlers.set(k, new Map());
      handlers.get(k).set(f, o?.once);
      o?.signal?.addEventListener('abort', () => handlers.get(k).delete(f), { once: true });
    },
    removeEventListener(k, f) {
      handlers.get(k)?.delete(f);
    },
    count: (k) => handlers.get(k)?.size ?? 0,
    emit(k, extra = {}) {
      for (const [fn, once] of [...(handlers.get(k) || [])]) {
        if (once) handlers.get(k).delete(fn);
        fn.call(target, { type: k, target, currentTarget: target, isTrusted: true, ...extra });
      }
    },
  });
}
function element(tag = 'div') {
  const attrs = new Map();
  return bus({
    tagName: tag.toUpperCase(),
    isConnected: true,
    dataset: {},
    childNodes: [],
    style: { setProperty: noop, removeProperty: noop },
    classList: { contains: () => false, remove: noop, add: noop, toggle: noop },
    append: noop,
    replaceChildren: noop,
    remove: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    getClientRects: () => [],
    getBoundingClientRect: () => ({ top: 206, bottom: 238 }),
    matches: () => false,
    setAttribute: (k, v) => attrs.set(k, String(v)),
    hasAttribute: (k) => attrs.has(k),
    removeAttribute: (k) => attrs.delete(k),
    getAttribute: (k) => attrs.get(k) ?? null,
  });
}
async function rig(t, { p = article(), recorded = false, lag = null } = {}) {
  let time = 0,
    serial = 0,
    timeout = 0,
    path = 'reader',
    current = p;
  const timers = new Map(),
    objects = new Map(),
    spent = new Set(),
    handlers = new Map();
  const calls = [],
    plays = [],
    events = [],
    recordings = [],
    charges = [],
    unexpected = [],
    blocks = [],
    tokens = [];
  const delay = (fn, ms) => {
    timers.set(++timeout, { at: time + ms, fn });
    return timeout;
  };
  const flush = async () => {
    await turn();
    await turn();
  };
  async function advance(ms) {
    const limit = time + ms;
    await flush();
    for (let step = 0; step < 200; step++) {
      const next = [...timers]
        .filter(([, v]) => v.at <= limit)
        .sort((x, y) => x[1].at - y[1].at)[0];
      if (!next) {
        time = limit;
        return;
      }
      timers.delete(next[0]);
      time = next[1].at;
      next[1].fn();
      await flush();
    }
    assert.fail('unbounded queue or clock');
  }
  const audio = Object.assign(element('audio'), {
    src: '',
    currentSrc: '',
    paused: true,
    loop: false,
    ended: false,
    hidden: true,
    muted: false,
    volume: 1,
    readyState: 4,
    play() {
      this.paused = false;
      this.ended = false;
      this.currentSrc = this.src;
      if (this.src.startsWith('blob:')) {
        assert.ok(objects.has(this.src), 'played a retired source');
        plays.push({
          ordinal: objects.get(this.src),
          time,
          src: this.src,
          rate: this.playbackRate,
        });
      } else assert.ok(this.src.startsWith('data:audio/wav;'), 'only a silence prime is allowed');
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
    },
  });
  audio.setAttribute('data-speak-audio', '');
  const url = 'http://127.0.0.1:19811/next/';
  const win = bus({
    innerWidth: 390,
    innerHeight: 844,
    location: new URL(url),
    isSecureContext: true,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    setTimeout: delay,
    clearTimeout: (k) => timers.delete(k),
    btoa,
    sessionStorage: { getItem: () => null, setItem: noop },
    navigator: {
      userActivation: { hasBeenActive: true },
      mediaSession: { setActionHandler: (key, fn) => handlers.set(key, fn) },
    },
    Blob: class {
      constructor([bytes]) {
        this.ordinal = bytes.at(-1);
      }
    },
    URL: {
      createObjectURL(blob) {
        const key = 'blob:fixture-' + ++serial;
        objects.set(key, blob.ordinal);
        return key;
      },
      revokeObjectURL: (s) => objects.delete(s),
    },
  });
  win.window = win.self = win.top = win;
  const root = element();
  root.querySelectorAll = (s) => (s === '.tok[data-index]' ? tokens : []);
  const doc = bus({
    hidden: false,
    visibilityState: 'visible',
    baseURI: url,
    defaultView: win,
    location: win.location,
    body: element(),
    head: element(),
    documentElement: element('html'),
    createElement: element,
    querySelector: (s) => (s === 'audio[data-speak-audio]' ? audio : null),
    querySelectorAll: (s) =>
      s === '#reader [data-speaking]' ? tokens.filter((n) => n.hasAttribute('data-speaking')) : [],
    getElementById: (k) => (k === 'reader' ? root : null),
  });
  win.document = doc;
  for (const [i] of p.tokens.entries()) {
    if (i === 0 || p.paras.includes(i)) blocks.push(element('p'));
    const block = blocks.at(-1),
      token = element('span');
    token.dataset.index = String(i);
    token.ownerDocument = doc;
    token.closest = (s) => (s === 'p.reader-prose' || s === 'p' ? block : null);
    tokens.push(token);
  }
  // Once a key has left the device this stand-in will never charge it a second time.
  const client = Object.freeze({
    manualPassage: true,
    configured: () => true,
    paired: () => false,
    origin: () => win.location.origin,
    scope: () => null,
    ready: async () => {},
    durable: () => false,
    speak({ text, voiceKey, signal }) {
      const key = hash(voiceKey + '|' + text),
        done = Promise.withResolvers(),
        n = calls.length + 1;
      assert.ok(signal instanceof AbortSignal);
      assert.equal(signal.aborted, false);
      const request = {
        text,
        voiceKey,
        signal,
        key,
        time,
        n,
        resolve: () =>
          done.resolve({
            bytes: Uint8Array.of(65, n),
            contentType: 'audio/mpeg',
            voiceId: 'fixture-only',
            inputKey: key,
          }),
        reject: (code) =>
          done.reject(
            Object.assign(Error(code), code === 'AbortError' ? { name: code } : { code }),
          ),
      };
      calls.push(request);
      events.push(['request', n, time]);
      signal.addEventListener('abort', () => events.push(['aborted', n, time]), { once: true });
      if (spent.has(key)) request.reject('voice-unavailable');
      else {
        spent.add(key);
        charges.push(key);
        if (lag !== null) delay(request.resolve, lag);
      }
      return done.promise;
    },
  });
  win.__BUNKI_PASSAGE_QA__ = Object.freeze({
    client,
    study: Object.freeze({ manualPassage: true, web: true }),
  });
  const restored = [];
  for (const [name, value] of Object.entries({
    window: win,
    document: doc,
    indexedDB: undefined,
    fetch: () => {
      unexpected.push('network');
      throw Error('network denied');
    },
  })) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, name);
    restored.push(() =>
      prior ? Object.defineProperty(globalThis, name, prior) : delete globalThis[name],
    );
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  let api;
  t.after(() => {
    try {
      api?.reader.stop();
    } finally {
      restored.reverse().forEach((restore) => restore());
    }
    assert.deepEqual(unexpected, []);
    assert.equal(new Set(charges).size, charges.length);
  });
  const host = {
    document: doc,
    previewVoiceClient: client,
    tx: (_ja, en) => en,
    highlight: () => false,
    bySelf: () => true,
    el: element,
    uiIcon: () => element('svg'),
    view: () => path,
    passage: () => (path === 'reader' ? current : null),
    cardRevealed: () => path === 'review',
    quiet: () => api?.stop({ keepReader: true }),
    narration: () =>
      recorded ? p.tokens.map((tok, i) => ({ text: tok.s, src: 'local-' + i })) : [],
    playRecorded: async (src) => {
      recordings.push(src);
      return true;
    },
  };
  api = installVoiceLayer(host);
  const play = () => api.reader.toggle(current);
  const fire = (extra = {}) => {
    events.push(['playing', plays.length, time]);
    audio.emit('playing', extra);
  };
  const end = () => {
    audio.paused = true;
    audio.ended = true;
    events.push(['ended', plays.length, time]);
    audio.emit('ended');
  };
  const reply = async (n) => {
    calls[n - 1].resolve();
    await flush();
  };
  const advanceClip = async () => {
    end();
    await advance(260);
  };
  const state = () => api.reader.state(p);
  const hide = (value) => {
    doc.hidden = value;
    doc.visibilityState = value ? 'hidden' : 'visible';
    doc.emit('visibilitychange');
  };
  const action = (key) => {
    assert.equal(typeof handlers.get(key), 'function');
    handlers.get(key)();
  };
  await advance(17);
  return {
    doc,
    api,
    win,
    audio,
    events,
    calls,
    plays,
    recordings,
    charges,
    play,
    fire,
    end,
    advance,
    advanceClip,
    flush,
    action,
    reply,
    state,
    hide,
    now: () => time,
    texts: () => calls.map((r) => r.text),
    heard: () => plays.map((r) => r.ordinal),
    changeArticle: (other) => {
      current = other;
    },
    navigate: () => {
      current = null;
      api.reader.stop();
    },
    reveal: () => {
      path = 'review';
      api.stop({ keepReader: true });
    },
  };
}

async function started(t, opts) {
  const f = await rig(t, opts);
  assert.equal(f.calls.length, 0);
  f.play();
  await f.flush();
  assert.equal(f.calls.length, 1);
  assert.deepEqual(f.heard(), []);
  await f.reply(1);
  assert.deepEqual(f.heard(), [1]);
  assert.equal(f.calls.length, 1);
  return f;
}
test('silence prime, play request, wrong blob, paused, stale and synthetic events cannot advance', async (t) => {
  const f = await rig(t);
  await f.advance(4000);
  assert.equal(f.calls.length, 0);
  f.play();
  await f.flush();
  assert.match(f.audio.src, /^data:/);
  const prime = f.audio.src;
  f.fire();
  await f.flush();
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].text, A);
  await f.reply(1);
  const actual = f.audio.src;
  assert.match(actual, /^blob:/);
  f.fire({ isTrusted: false });
  f.fire({ target: {} });
  for (const src of [prime, 'blob:stale', '']) {
    f.audio.currentSrc = src;
    f.fire();
    await f.flush();
    assert.equal(f.calls.length, 1);
  }
  f.audio.currentSrc = actual;
  f.audio.src = 'blob:other';
  f.fire();
  await f.flush();
  f.audio.src = actual;
  for (const [property, value] of [
    ['paused', true],
    ['ended', true],
    ['muted', true],
    ['volume', 0],
    ['loop', true],
  ]) {
    const before = f.audio[property];
    f.audio[property] = value;
    f.fire();
    await f.flush();
    assert.equal(f.calls.length, 1);
    f.audio[property] = before;
  }
  assert.equal(f.calls.length, 1);
  f.fire();
  f.fire();
  await f.flush();
  assert.deepEqual(f.texts(), [A, B]);
  await f.reply(2);
  await f.advance(3000);
  assert.deepEqual(f.heard(), [1]);
  assert.deepEqual(f.texts(), [A, B]);
  await f.advanceClip();
  assert.deepEqual(f.heard(), [1, 2]);
  assert.equal(f.calls.length, 2);
  f.fire();
  await f.flush();
  assert.deepEqual(f.texts(), [A, B, C]);
  await f.reply(3);
  await f.advanceClip();
  f.fire();
  await f.advanceClip();
  assert.deepEqual(f.heard(), [1, 2, 3]);
  assert.equal(f.state().active, false);
  assert.equal(f.charges.length, 3);
});
test('without a first playing event the queue remains serial', async (t) => {
  const f = await started(t);
  await f.advance(12000);
  assert.equal(f.calls.length, 1);
  await f.advanceClip();
  assert.deepEqual(f.texts(), [A, B]);
  assert.deepEqual(f.heard(), [1]);
  await f.reply(2);
  assert.deepEqual(f.heard(), [1, 2]);
  assert.equal(f.calls.length, 2);
});
test('complete static narration never starts dynamic speech', async (t) => {
  const f = await rig(t, { recorded: true });
  f.play();
  await f.advance(1500);
  assert.deepEqual(f.recordings, ['local-0', 'local-1', 'local-2']);
  assert.equal(f.calls.length, 0);
  assert.equal(f.state().active, false);
});

test('Q07 663 visible tokens produce exactly 26 ordered requests and 26 matching clips with one admitted successor', async (t) => {
  const p = JSON.parse(file),
    f = await started(t, { p });
  assert.equal(p.tokens.length, 663);
  const expected = [];
  for (let i = 1; i <= 26; i++) {
    expected.push(i);
    assert.deepEqual(f.heard(), expected);
    assert.equal(f.calls.length, i);
    assert.equal(f.state().index, i - 1);
    assert.equal(f.calls[i - 1].voiceKey, 'article:' + id);
    f.fire();
    f.fire();
    await f.flush();
    assert.equal(f.calls.length, Math.min(i + 1, 26));
    if (i < 26) await f.reply(i + 1);
    await f.advance(4500);
    assert.deepEqual(f.heard(), expected);
    assert.equal(f.calls.length, Math.min(i + 1, 26));
    await f.advanceClip();
  }
  assert.equal(
    hash(JSON.stringify(f.texts().map(hash))),
    'a6e0909051d616a2b32c1f78e5390a423ba74c653bb4412452600b0e9215c072',
  );
  assert.equal(f.charges.length, 26);
  assert.equal(f.state().active, false);
  assert.equal(f.state().failed, false);
  f.fire();
  await f.advance(1000);
  assert.equal(f.calls.length, 26);
  assert.equal(f.plays.length, 26);
});
test('a slow second response crosses the gap and is used once, with no third request until its own playing', async (t) => {
  const f = await started(t);
  f.fire();
  await f.flush();
  assert.deepEqual(f.texts(), [A, B]);
  await f.advanceClip();
  await f.advance(4200);
  assert.ok(f.state().loading);
  assert.equal(f.calls[1].signal.aborted, false);
  assert.deepEqual(f.texts(), [A, B]);
  assert.deepEqual(f.heard(), [1]);
  await f.reply(2);
  await f.advance(900);
  assert.deepEqual(f.heard(), [1, 2]);
  assert.deepEqual(f.texts(), [A, B]);
  f.fire();
  await f.flush();
  assert.deepEqual(f.texts(), [A, B, C]);
  await f.reply(3);
  await f.advanceClip();
  f.fire();
  await f.advanceClip();
  assert.deepEqual(f.heard(), [1, 2, 3]);
});
test('adjacent and distant identical keys replay cached bytes in the printed order without a cascade or re-buy', async (t) => {
  const f = await started(t, { p: article([A, A, B, A, C]) }),
    order = [1, 1, 2, 1, 3],
    sent = [1, 2, 2, 3, 3];
  for (let i = 0; i < order.length; i++) {
    assert.deepEqual(f.heard(), order.slice(0, i + 1));
    f.fire();
    f.fire();
    await f.flush();
    assert.equal(f.calls.length, sent[i]);
    assert.equal(f.charges.length, sent[i]);
    if (i === 1 || i === 3) await f.reply(sent[i]);
    await f.advance(900);
    assert.equal(f.calls.length, sent[i]);
    assert.equal(f.plays.length, i + 1);
    await f.advanceClip();
  }
  assert.deepEqual(f.heard(), order);
  assert.deepEqual(f.texts(), [A, B, C]);
  assert.equal(f.state().failed, false);
});
test('the excerpt chip shares an article key but has no whole-article authorization', async (t) => {
  const f = await rig(t);
  f.api.sayExcerpt({
    text: A + B + C,
    sourceId: 'bunki-original-evidence',
    button: element('button'),
    onNote: noop,
  });
  await f.flush();
  assert.deepEqual(f.texts(), [A]);
  await f.reply(1);
  assert.deepEqual(f.heard(), [1]);
  f.fire();
  await f.advance(500);
  assert.deepEqual(f.texts(), [A]);
  await f.advanceClip();
  assert.deepEqual(f.texts(), [A, B]);
  await f.reply(2);
  f.fire();
  await f.advance(500);
  assert.deepEqual(f.texts(), [A, B]);
  f.api.stop();
});
for (const code of [
  'network-failed',
  'voice-timeout',
  'speech-input-too-large',
  'budget-exhausted',
  'voice-unavailable',
  'AbortError',
]) {
  test('a refused continuation never retries, splits or skips the line: ' + code, async (t) => {
    const f = await started(t);
    f.fire();
    await f.flush();
    assert.equal(f.calls.length, 2);
    f.calls[1].reject(code);
    await f.advance(750);
    assert.equal(f.state().index, 0);
    assert.equal(f.state().playing, true);
    f.fire();
    await f.advanceClip();
    await f.advance(5000);
    assert.equal(f.state().active, false);
    assert.equal(f.state().failed, true);
    assert.equal(f.state().index, 1);
    assert.deepEqual(f.texts(), [A, B]);
    assert.deepEqual(f.heard(), [1]);
  });
}
const interrupt = {
  pause: (f) => f.play(),
  earphones: (f) => f.action('pause'),
  outside: (f) => {
    f.audio.paused = true;
    f.audio.emit('pause');
  },
  Back: (f) => f.navigate(),
  stop: (f) => f.api.stop(),
  reveal: (f) => f.reveal(),
  hidden: (f) => f.hide(true),
  skip: (f) => f.action('nexttrack'),
  decode: (f) => f.audio.emit('error'),
};
for (const [why, cancel] of Object.entries(interrupt)) {
  test(
    'abort the single in-flight continuation on ' + why + ' and suppress its late response',
    async (t) => {
      const f = await started(t);
      f.fire();
      await f.flush();
      assert.equal(f.calls.length, 2);
      cancel(f);
      await f.flush();
      assert.equal(f.calls[1].signal.aborted, true);
      await f.reply(2);
      f.fire();
      await f.advance(5000);
      assert.deepEqual(f.texts(), [A, B]);
      assert.deepEqual(f.heard(), [1]);
      assert.equal(f.charges.length, 2);
    },
  );
}
for (const why of ['pause', 'Back', 'stop', 'reveal', 'hidden']) {
  test('abort an adopted but pending continuation on ' + why + ' with no late play', async (t) => {
    const f = await started(t);
    f.fire();
    await f.flush();
    assert.equal(f.calls.length, 2);
    await f.advanceClip();
    assert.equal(f.state().loading, true);
    assert.equal(f.calls[1].signal.aborted, false);
    interrupt[why](f);
    await f.flush();
    assert.equal(f.calls[1].signal.aborted, true);
    await f.reply(2);
    await f.advance(1000);
    assert.deepEqual(f.texts(), [A, B]);
    assert.deepEqual(f.heard(), [1]);
  });
}
test('a stopped, already-resolved successor stays silent even if old events arrive', async (t) => {
  const f = await started(t);
  f.fire();
  await f.flush();
  assert.deepEqual(f.texts(), [A, B]);
  await f.reply(2);
  f.navigate();
  f.fire();
  await f.advanceClip();
  await f.advance(6200);
  assert.deepEqual(f.heard(), [1]);
  assert.deepEqual(f.texts(), [A, B]);
});
test('revoking the manual bridge before playing denies later requests', async (t) => {
  const f = await started(t);
  delete f.win.__BUNKI_PASSAGE_QA__;
  f.fire();
  await f.advanceClip();
  await f.advance(900);
  assert.deepEqual(f.texts(), [A]);
  assert.deepEqual(f.heard(), [1]);
});
test('revocation after the second response prevents its use even when memory holds it', async (t) => {
  const f = await started(t);
  f.fire();
  await f.flush();
  assert.deepEqual(f.texts(), [A, B]);
  await f.reply(2);
  delete f.win.__BUNKI_PASSAGE_QA__;
  await f.advanceClip();
  assert.deepEqual(f.heard(), [1]);
  assert.deepEqual(f.texts(), [A, B]);
  assert.equal(f.state().active, false);
});

test('a different current article invalidates even a real playing event on the earlier clip', async (t) => {
  const f = await started(t);
  f.changeArticle({ ...article(), id: 'another-synthetic-page' });
  f.fire();
  await f.advance(500);
  assert.deepEqual(f.texts(), [A]);
});
test('pause in the gap after playing still aborts the only in-flight successor', async (t) => {
  const f = await started(t);
  f.fire();
  await f.flush();
  assert.equal(f.calls.length, 2);
  f.end();
  await f.advance(140);
  f.play();
  await f.flush();
  assert.equal(f.calls[1].signal.aborted, true);
  await f.reply(2);
  await f.advance(1500);
  assert.deepEqual(f.heard(), [1]);
  assert.deepEqual(f.texts(), [A, B]);
});
test('a cancelled server reservation is never a free retry or authority for the following sentence', async (t) => {
  const f = await started(t);
  f.fire();
  await f.flush();
  assert.equal(f.calls.length, 2);
  f.api.stop();
  await f.flush();
  assert.equal(f.calls[1].signal.aborted, true);
  f.calls[1].reject('AbortError');
  await f.advance(2000);
  assert.deepEqual(f.texts(), [A, B]);
  // A new deliberate press may use the protected lookup only. This ledger denies previously reserved bytes.
  f.play();
  await f.flush();
  if (f.plays.length === 2) {
    f.fire();
    await f.advanceClip();
  }
  await f.advance(8000);
  assert.deepEqual(f.heard(), [1, 1]);
  assert.ok(f.calls.length <= 3);
  assert.equal(f.charges.length, 2);
  assert.equal(f.calls.filter((r) => r.text === A).length, 1);
  assert.ok(f.calls.slice(1).every((r) => r.text === B && r.key === f.calls[1].key));
  assert.equal(f.state().active, false);
});
test('a fresh press can reuse both completed clips after an interruption without a second debit', async (t) => {
  const f = await started(t);
  f.fire();
  await f.flush();
  assert.equal(f.calls.length, 2);
  await f.reply(2);
  f.api.stop();
  await f.advance(1000);
  assert.deepEqual(f.heard(), [1]);
  f.play();
  await f.flush();
  f.fire();
  await f.advance(1000);
  assert.deepEqual(f.texts(), [A, B]);
  await f.advanceClip();
  assert.deepEqual(f.heard(), [1, 1, 2]);
  assert.deepEqual(f.texts(), [A, B]);
  assert.equal(f.charges.length, 2);
});
test('visibility restoration cannot silently resume or request after a hidden interruption', async (t) => {
  const f = await started(t);
  f.fire();
  await f.flush();
  assert.equal(f.calls.length, 2);
  f.hide(true);
  await f.flush();
  assert.equal(f.calls[1].signal.aborted, true);
  f.hide(false);
  await f.reply(2);
  await f.advanceClip();
  await f.advance(5000);
  assert.deepEqual(f.heard(), [1]);
  assert.deepEqual(f.texts(), [A, B]);
});

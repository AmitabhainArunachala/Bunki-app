/* global AbortSignal, setImmediate */
// Nonshared passage transport. Only synthetic text, inert audio markers, fake IO and controlled promises.
// Run from an exact projection. No installed apps, database, credential, speech engine or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const c = resolve('prototypes/corridor');
const load = (rel) => import(pathToFileURL(resolve(c, rel)));
const read = (rel) => readFileSync(resolve(c, rel), 'utf8');
const { createVoiceSeam } = await load('modules/voice-seam.mjs');
const { LiveVoiceBridge } = await load('modules/live-voice-bridge.mjs');
const { LwAudio } = await load('living-world/lw-foley.mjs');
const { isVoiceKey } = await load('modules/nihongo-speech/audio/speech-text.mjs');
const { CLIP_STORE_VERSION } = await load('modules/voice-clip-store.mjs');
const url = 'http://127.0.0.1:19844/next/';
const turn = () => new Promise((done) => setImmediate(done));
const noop = () => {};
const late = () => {
  let done;
  const next = new Promise((r) => (done = r));
  return { next, done };
};
const bytes = (i = 1) => new Uint8Array([5, 8, i]);
const clip = (i = 1) => ({ contentType: 'audio/wav', bytes: bytes(i), voiceId: 'approved-unit' });
const err = (code) => Object.assign(new Error(code), { code });
const k = 'word:card.001',
  a = '朝です。',
  b = '森へ行く。',
  z = '帰りました。';
const parts = (rows) => rows.map((text) => ({ text }));
const href = (win) => win.location.origin;
const press = { press: true, cardKey: 'unit-forest' };
const defaults = new Map(
  ['window', 'document', 'fetch'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]),
);
function install(t, options = {}) {
  const calls = [],
    studyCalls = [],
    starts = [],
    stops = [],
    probes = [],
    decodes = [],
    events = new Map();
  const base = new URL(options.url || url);
  const win = {
    location: base,
    document: { hidden: false },
    isSecureContext: options.secure ?? true,
    navigator: { onLine: true },
    addEventListener(name, f) {
      if (!events.has(name)) events.set(name, new Set());
      events.get(name).add(f);
    },
    removeEventListener(name, f) {
      events.get(name)?.delete(f);
    },
  };
  win.self = win;
  win.top = options.frame ? {} : win;
  win.window = win;
  const client = {
    manualPassage: true,
    configured: () => true,
    paired: () => false,
    origin: () => href(win),
    scope: () => null,
    ready: async () => {},
    budget: async () => ({ remainingCents: 12 }),
    async speak(req) {
      calls.push(req);
      return options.speak ? options.speak(req, calls.length) : clip(calls.length);
    },
    ...options.client,
  };
  const study = {
    manualPassage: true,
    web: true,
    has: () => false,
    local: async () => null,
    forget: noop,
    abortAll: noop,
    async speak(key, payload, opts) {
      studyCalls.push({ key, payload, opts });
      return options.reply
        ? options.reply(key, payload, studyCalls.length)
        : { ok: true, rawBytes: bytes(studyCalls.length) };
    },
    ...options.study,
  };
  const qa = { client, study };
  if (!options.absent) win.__BUNKI_PASSAGE_QA__ = options.mutable ? qa : Object.freeze(qa);
  class Context {
    constructor() {
      this.state = 'running';
      this.destination = {};
    }
    async resume() {
      this.state = 'running';
    }
    async close() {
      this.state = 'closed';
    }
    async decodeAudioData(data) {
      const i = new Uint8Array(data).at(-1);
      decodes.push(i);
      return options.decode ? options.decode(i) : { id: i };
    }
    createBufferSource() {
      const node = {
        buffer: null,
        connect: noop,
        disconnect: noop,
        start() {
          starts.push(node);
        },
        stop() {
          stops.push(node);
        },
      };
      return node;
    }
  }
  win.AudioContext = Context;
  const restore = new Map();
  for (const [name, value] of Object.entries({
    window: win,
    document: win.document,
    fetch: () => {
      probes.push('fetch');
      throw Error('no network');
    },
  })) {
    restore.set(name, defaults.get(name));
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  t.after(() => {
    for (const [name, descriptor] of restore)
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    assert.deepEqual(probes, []);
  });
  const fire = (name) => {
    for (const f of events.get(name) || []) f({ type: name });
  };
  return { win, client, study, calls, studyCalls, starts, stops, decodes, fire };
}
function rig(f, options = {}) {
  const heard = [],
    states = [],
    online = { value: options.online ?? true };
  const player = {
    stop: noop,
    pause: noop,
    resume: noop,
    setRate: noop,
    async play(c, rate) {
      heard.push({ key: c.key, rate, saved: !!c.saved, i: c.bytes?.at(-1) });
      return options.play ? options.play(c, heard.length) : 'ended';
    },
  };
  const seam = createVoiceSeam({
    client: options.client ?? f.client,
    player,
    store: options.store ?? null,
    online: () => online.value,
    sleep: async () => {},
    recorded: options.recorded ?? null,
    after: () => noop,
  });
  const run = (text = [a], more = {}) =>
    seam.read({
      sentences: parts(text),
      voiceKey: k,
      press: true,
      gapMs: 0,
      onState: (state, code) => states.push({ state, code }),
      ...more,
    });
  return { seam, run, heard, states, online };
}
test('deliberate manual read without pairing, ordered repeats, no speculative second fetch, warm or duplicate charge', async (t) => {
  const first = late(),
    f = install(t),
    r = rig(f, { play: (_, n) => (n === 1 ? first.next : 'ended') });
  assert.equal(r.seam.status().paired, false);
  assert.equal(r.seam.status().installation, null);
  assert.equal(await r.seam.warm({ text: a, voiceKey: k }), false);
  const auto = r.run([a], { press: false });
  await turn();
  assert.equal(f.calls.length, 0);
  assert(!r.heard.length);
  assert(auto.ended);
  assert.equal(r.seam.cannot(k), null, 'the reader must be able to present Play');
  const owner = r.run([a, b, a, z], { prefetch: 40 });
  await turn();
  assert.deepEqual(
    f.calls.map((x) => x.text),
    [a],
  );
  assert.equal(r.heard.length, 1);
  assert.equal(owner.state, 'playing');
  first.done('ended');
  await turn();
  assert.equal(owner.state, 'done');
  assert.deepEqual(
    f.calls.map((x) => x.text),
    [a, b, z],
  );
  assert.deepEqual(
    r.heard.map((h) => h.key),
    [a, b, a, z].map((x) => k + '|' + x),
  );
  assert(f.calls.every((x) => x.voiceKey === k && x.signal instanceof AbortSignal));
  assert.equal(r.seam.status().paired, false);
  r.online.value = false;
  const replay = r.run([b, a]);
  await turn();
  assert.equal(replay.state, 'done');
  assert.equal(f.calls.length, 3);
  assert.deepEqual(
    r.heard.slice(-2).map((h) => h.key),
    [b, a].map((x) => k + '|' + x),
  );
});
test('release behavior of a genuinely paired client and an ordinary unpaired device is unchanged', async (t) => {
  const f = install(t, { absent: true }),
    real = { ...f.client, paired: () => true, scope: () => ({ installation: 'unit' }) };
  delete real.manualPassage;
  const live = rig(f, { client: real });
  assert.equal(live.seam.status().paired, true);
  assert.equal(await live.seam.warm({ text: a, voiceKey: k }), true);
  assert.equal(f.calls.length, 1);
  const owner = live.run([a], { press: false });
  await turn();
  assert.equal(owner.state, 'done');
  assert.equal(f.calls.length, 1);
  const unpaired = rig(f, { client: { ...real, paired: () => false } });
  unpaired.run([b]);
  await turn();
  assert.equal(unpaired.states.at(-1).code, 'not-paired');
  assert.equal(f.calls.length, 1);
  assert.equal(unpaired.heard.length, 0);
});
test('a bound Saved room replay never asks a provider, mismatched clip identity is rejected', async (t) => {
  const f = install(t),
    r = rig(f, { online: false }),
    voiceKey = 'conv:room';
  const saved = { version: CLIP_STORE_VERSION, clips: [{ key: voiceKey + '|' + a, ...clip() }] };
  // a line kept under an older voice set is refused whole, before anything is asked or played
  r.run([a], {
    room: true,
    saved: { ...saved, version: CLIP_STORE_VERSION - 1 },
    voiceKey,
    press: false,
  });
  await turn();
  assert.equal(r.states.at(-1).code, 'current-source-required');
  assert.equal(r.heard.length, 0);
  const one = r.run([a], { room: true, saved, voiceKey, press: false });
  await turn();
  assert.equal(one.state, 'done');
  assert.equal(r.heard.length, 1);
  assert.equal(r.heard[0].saved, true);
  r.run([b], { room: true, saved, voiceKey, press: true });
  await turn();
  assert.equal(r.states.at(-1).code, 'current-source-required');
  assert.equal(r.heard.length, 1);
  assert.equal(f.calls.length, 0);
});
test('initial manual requests honor typed failures without a second, split or fallback request', async (t) => {
  for (const code of [
    'budget-exhausted',
    'day-budget',
    'voice-unavailable',
    'not-in-release',
    'authentication-required',
    'speech-input-too-large',
    'request-rate-limit',
  ]) {
    const f = install(t, {
        speak: () => {
          throw err(code);
        },
      }),
      r = rig(f);
    r.run([b, z]);
    await turn();
    assert.equal(f.calls.length, 1, code);
    assert.equal(r.heard.length, 0);
    assert.equal(r.states.at(-1).code, code);
    assert.equal(r.seam.status().paired, false);
  }
});
test('cancellation and replacement do not play a late answer or advance its queue', async (t) => {
  const wait = late(),
    f = install(t, { speak: (_, i) => (i === 1 ? wait.next : clip(2)) }),
    r = rig(f);
  const old = r.run([a, z]);
  await turn();
  assert.equal(f.calls.length, 1);
  const fresh = r.run([b]);
  await turn();
  assert.equal(old.state, 'stopped');
  assert(f.calls[0].signal.aborted);
  wait.done(clip(1));
  await turn();
  assert.equal(fresh.state, 'done');
  assert.deepEqual(
    r.heard.map((h) => h.i),
    [2],
  );
  assert.deepEqual(
    f.calls.map((v) => v.text),
    [a, b],
  );
});
test('an explicit retry that rejoins an ongoing cut Ear read does not ask twice', async (t) => {
  const wait = late(),
    f = install(t, { speak: () => wait.next }),
    r = rig(f);
  const old = r.run([a]);
  await turn();
  assert.equal(f.calls.length, 1);
  old.cut();
  const resumed = r.run([a]);
  await turn();
  assert.equal(f.calls.length, 1);
  wait.done(clip(7));
  await turn();
  assert.equal(resumed.state, 'done');
  assert.deepEqual(
    r.heard.map((h) => h.i),
    [7],
  );
});
test('unavailable fresh offline misses and invalid keys do not contact any service', async (t) => {
  const f = install(t),
    r = rig(f, { online: false });
  r.run([a]);
  await turn();
  assert.equal(r.states.at(-1).code, 'offline');
  r.online.value = true;
  r.run([a], { voiceKey: 'not valid' });
  await turn();
  assert.equal(r.states.at(-1).code, 'not-speakable');
  assert.equal(f.calls.length, 0);
  assert.equal(r.heard.length, 0);
});

test('private manual capability is origin-bound, top-level, unambiguous and opt-in on both channels', async (t) => {
  const origins = [
    'http://127.0.0.1/next/',
    'https://127.0.0.1:19844/next/',
    'http://[::1]:19844/next/',
    'http://localhost:19844/next/',
    'http://127.0.0.1.example.invalid:19844/next/',
    'http://127.0.0.1:19844/other/',
    'http://127.0.0.1:19844/next/later',
    'https://example.invalid/next/',
  ];
  for (const cfg of [
    ...origins.map((url) => ({ url })),
    { absent: true },
    { mutable: true },
    { secure: false },
    { frame: true },
    { client: { manualPassage: 'true' } },
    { client: { configured: () => false } },
    { client: { origin: () => url.slice(0, -6) + '1' } },
    { study: { manualPassage: 'true' } },
    { study: { web: false } },
  ]) {
    const f = install(t, cfg),
      s = rig(f);
    s.run();
    await turn();
    assert.equal(f.calls.length, 0, 'seam should refuse ' + JSON.stringify(cfg));
    assert.equal(s.heard.length, 0);
    const bridge = new LiveVoiceBridge();
    await bridge.init();
    await bridge.speak(a, 'sentence', press);
    assert.equal(f.studyCalls.length, 0);
    assert.equal(f.starts.length, 0);
    assert.equal(bridge.paired, false);
    bridge.dispose();
  }
});
test('manual bridge uses the full printed Japanese, one opaque per-entry voice, no warm or false pairing, both byte forms', async (t) => {
  let prefetched = 0;
  const f = install(t, {
    url: url + 'index.html?qa=1',
    study: {
      prefetch: async () => {
        prefetched++;
      },
    },
    reply: (key, input, i) =>
      i === 2
        ? { ok: true, bytes: Buffer.from(bytes(2)).toString('base64') }
        : { ok: true, rawBytes: bytes(i) },
  });
  const bridge = new LiveVoiceBridge(),
    changes = [];
  bridge.onChange((x) => changes.push(x));
  await bridge.init();
  assert.equal(bridge.paired, false);
  assert.equal(f.studyCalls.length, 0);
  assert.equal(f.calls.length, 0);
  bridge.prefetchFamily([
    { text: a, kind: 'word' },
    { text: b, kind: 'sentence' },
  ]);
  await turn();
  await bridge.speak(a);
  await bridge.speak(a, 'sentence', { ...press, press: false });
  assert.equal(
    f.studyCalls.length + f.calls.length + prefetched + f.starts.length,
    0,
    'implicit requests',
  );
  const input = a + b + z;
  assert.equal(await bridge.speak(input, 'sentence', press), true, 'manual sentence');
  assert.equal(await bridge.speak('森', 'word', press), true, 'manual word');
  assert.equal(await bridge.speak('春', 'word', { ...press, cardKey: 'unit-spring' }), true);
  const [first, second, third] = f.studyCalls;
  assert.equal(f.studyCalls.length, 3);
  assert.equal(first.payload.segments.map((s) => s.text).join(''), input);
  assert(first.payload.segments.every((s) => s.language === 'ja'));
  assert.match(first.payload.inputKey, /^[a-f0-9]{64}$/);
  assert(isVoiceKey(first.key));
  assert.match(first.key, /^word:lw\./);
  assert.doesNotMatch(first.key, /unit|forest|森|春/);
  assert.equal(first.key, second.key);
  assert.notEqual(second.key, third.key);
  assert.deepEqual(
    f.starts.map((n) => n.buffer.id),
    [1, 2, 3],
  );
  assert(changes.every((x) => !x.paired));
  assert.equal(prefetched, 0);
  bridge.dispose();
});
test('late bridge answers and decoder completions cannot outlive navigation, owner changes, or another play', async (t) => {
  for (const phase of ['lookup', 'decode', 'stop', 'pagehide', 'dispose', 'reroute']) {
    const wait = late();
    const f = install(t, {
      reply: (_, __, i) =>
        phase !== 'decode' && i === 1 ? wait.next : { ok: true, rawBytes: bytes(i) },
      decode: (i) => (phase === 'decode' && i === 1 ? wait.next : { id: i }),
    });
    const bridge = new LiveVoiceBridge();
    await bridge.init();
    const old = bridge.speak(a, 'sentence', press);
    await turn();
    assert.equal(f.studyCalls.length, 1, phase);
    const superseded = phase === 'lookup' || phase === 'decode';
    if (superseded) assert.equal(await bridge.speak(b, 'sentence', press), true);
    else if (phase === 'stop') bridge.stop();
    else if (phase === 'pagehide') f.fire('pagehide');
    else if (phase === 'reroute') f.win.location = new URL('http://127.0.0.1:19844/not-next/');
    else bridge.dispose();
    wait.done(phase === 'decode' ? { id: 1 } : { ok: true, rawBytes: bytes(1) });
    assert.equal(await old, false, phase);
    assert.deepEqual(
      f.starts.map((s) => s.buffer.id),
      superseded ? [2] : [],
      phase,
    );
    if (superseded)
      assert.equal(bridge.speaking, true, 'late old result must not clear the current owner');
    bridge.dispose();
  }
});
test('manual Study refusal and malformed audio do not start any voice or retry', async (t) => {
  for (const response of [
    { ok: false, error: 'day-budget' },
    { ok: false, error: 'not-in-release' },
    { ok: true, rawBytes: new Uint8Array() },
    { ok: true, bytes: '!!!' },
  ]) {
    const f = install(t, { reply: () => response }),
      bridge = new LiveVoiceBridge();
    await bridge.init();
    assert.equal(await bridge.speak(a, 'sentence', press), false);
    assert.equal(f.studyCalls.length, 1);
    assert.equal(f.calls.length + f.starts.length, 0);
    assert.equal(bridge.speaking, false);
    bridge.dispose();
  }
});
test('Living World explicit audio passes the same entry key without enabling background or paid Watch', async (t) => {
  const f = install(t),
    audio = new LwAudio();
  await audio.init();
  assert.equal(audio.paired, false);
  assert.equal(audio.voice.paired, false);
  await audio.speak(a, { press: false, cardKey: 'forest' });
  await audio.speak(b);
  assert.equal(f.studyCalls.length, 0);
  assert.equal(await audio.speak(a, press), true);
  assert.equal(await audio.speak(b, press), true);
  assert.equal(f.studyCalls.length, 2);
  assert.equal(f.studyCalls[0].key, f.studyCalls[1].key);
  audio.stopVoice();
  assert.equal(audio.voice.speaking, false);
  audio.destroy();
});
test('modal routes carry explicit Listen intent, automatic Watch abstains, transitions cancel ongoing speech', async () => {
  const src = read('living-world/lw-modal.mjs');
  function segment(first, last) {
    const i = src.indexOf(first),
      j = src.indexOf(last, i + first.length);
    assert(i >= 0 && j > i, first);
    return src.slice(i, j);
  }
  const clicks = segment(
    "dialog.addEventListener('click', async",
    "el('s3-input').addEventListener('input'",
  );
  const plan = segment('function clearVoiceStatus()', 'let cur = entry');
  const cur = {
    term: '森',
    beginnerWord: { word: '森林' },
    wordSpec: { warmPassage: a + b, coldPassage: z + b },
  };
  for (const [view, step, act, expected] of [
    ['scene', 1, 'voice', '森'],
    ['craft', 1, 'voice-kanji', '森林'],
    ['master', 2, 'voice', a + b],
    ['master', 2, 's2-hear', a + b],
    ['master', 3, 'voice', z + b],
    ['master', 3, 's3-ear', '森'],
  ]) {
    let handler, finishPlayback;
    const playback = new Promise((resolve) => {
      finishPlayback = resolve;
    });
    const seen = [];
    const shownCues = new Set(),
      help = [],
      heard = [];
    runInNewContext(plan + '\n' + clicks, {
      view,
      step,
      cur,
      s3Solved: false,
      shownCues,
      s3Key: () => cur.term,
      noteReadingHelp: (v) => help.push(v),
      dialog: { addEventListener: (_, f) => (handler = f) },
      s3ChoicesGiven: () => false,
      isJudged: () => true,
      voiceKey: () => cur.term,
      readingPrompt: { text: cur.wordSpec.coldPassage },
      alive: true,
      lessonVisit: 1,
      voiceStatusReq: 0,
      voiceStatusTimer: 0,
      voiceStatus: {},
      s3Help: [],
      audio: {
        paired: true,
        speak: (text, opt) => {
          seen.push({ text, press: opt?.press, key: opt?.cardKey });
          return playback.then((ok) => {
            if (ok) heard.push({ text, press: opt?.press, cardKey: opt?.cardKey });
            return ok;
          });
        },
      },
    });
    await handler({
      target: { closest: (s) => (s === '[data-act]' ? { dataset: { act } } : null) },
    });
    assert.deepEqual(seen, [{ text: expected, press: true, key: cur.term }], act);
    assert.deepEqual(heard, []);
    assert.deepEqual(help, []);
    assert.equal(shownCues.size, 0);
    finishPlayback(true);
    await turn();
    assert.deepEqual(heard, [{ text: expected, press: true, cardKey: cur.term }], act);
    assert.deepEqual(help, step === 3 ? ['audio-reading'] : []);
    assert.ok(shownCues.has(cur.term), act);
  }
  const watch = segment('function startWatchItForm(', 'function renderCraft(');
  assert.doesNotMatch(
    watch,
    /\bspeakWithNotice\s*\(|\baudio\.speak\s*\(/u,
    'Watch never initiates a voice request',
  );
  // The current Watch animation never requests narration. Even a background request is forbidden.
  assert.match(watch, /Watch|watch-ico/u);
  assert.doesNotMatch(watch, /\b(?:speakWithNotice|speak|prefetchFamily|voiceKey)\s*\(/u);
  for (const name of ['setView', 'switchEntry', 'enterStep', 'close']) {
    const body = segment('function ' + name + '(', '\n  }');
    assert.match(body, /audio\.stopVoice\(\)/, name + ' must retire playback at the transition');
  }
});

test('tapNode prose remains audible with keyboard roles, while role buttons, hints and cloze controls stay silent', async () => {
  const { passageSentences } = await load('modules/voice-layer.mjs');
  const mount = read('decks/player/mount.js');
  const from = mount.indexOf('function tapNode('),
    to = mount.indexOf('\n}', from);
  assert(from >= 0 && to > from);
  assert.equal(typeof passageSentences, 'function');
  function node(kind, classes, ...children) {
    const attrs = {},
      names = new Set(classes.split(/\s+/)),
      tagName = kind.toUpperCase(),
      childNodes = [];
    const out = {
      nodeType: 1,
      tagName,
      dataset: {},
      classList: { add: (k) => names.add(k), contains: (k) => names.has(k) },
      childNodes,
      setAttribute(k, v) {
        attrs[k] = String(v);
      },
      getAttribute: (k) => attrs[k] ?? null,
      hasAttribute: (k) => k in attrs,
      addEventListener: noop,
      matches(selector) {
        return selector.split(',').some((raw) => {
          let q = raw.trim();
          for (const m of q.matchAll(/:not\(([^)]+)\)/gu)) if (out.matches(m[1])) return false;
          q = q.replace(/:not\([^)]+\)/gu, '');
          if (q.startsWith('.'))
            return q
              .slice(1)
              .split('.')
              .every((k) => names.has(k));
          if (q.startsWith('[role=')) return attrs.role === 'button' && q.includes('button');
          if (q === '[data-prose-label]') return !!out.dataset.proseLabel;
          return q.toUpperCase() === tagName;
        });
      },
      closest(q) {
        for (let u = out; u; u = u.parentElement) if (u.matches(q)) return u;
        return null;
      },
    };
    for (let child of children) {
      if (typeof child === 'string') child = { nodeType: 3, nodeValue: child, textContent: child };
      child.parentElement = out;
      childNodes.push(child);
    }
    return out;
  }
  for (const hosted of [false, true]) {
    const tap = runInNewContext('(' + mount.slice(from, to + 2) + ')', {
      ctx: { host: hosted ? { installProseWords: noop } : null },
    });
    const word = tap(
      node('span', 'kp-target', node('ruby', '', '森', node('rt', '', 'もり'))),
      { tok: { s: '森' } },
      noop,
    );
    assert.equal(word.getAttribute('role'), hosted ? null : 'button');
    const lookup = node('span', 'tok content sentence-tok', 'へ行く');
    lookup.setAttribute('role', 'button');
    const action = node('span', 'toolbar', '戻る');
    action.setAttribute('role', 'button');
    const passage = node(
      'p',
      'kp-sentence',
      '朝です。',
      word,
      lookup,
      '。',
      action,
      node('button', '', '次へ'),
      node('span', 'kp-blank', '〔ヒント〕'),
      '帰りました。',
    );
    assert.equal(
      passageSentences(passage)
        .map((s) => s.text)
        .join(''),
      '朝です。森へ行く。帰りました。',
    );
  }
});

for (const stage of ['reply', 'resume', 'decode', 'rejected', 'dispose']) {
  test(
    'a stopped release request never starts sound or clears a later request during ' + stage,
    async (t) => {
      const wait = late(),
        first = late(),
        second = late();
      const f = install(t, {
        absent: true,
        decode: (i) => (i === 1 && stage === 'decode' ? wait.next : { id: i }),
      });
      const bridge = new LiveVoiceBridge();
      let n = 0;
      bridge.paired = true;
      bridge._buildRequest = () => ({ target: k, speechInput: {} });
      bridge.voice = { speak: () => (++n === 1 ? first.next : second.next) };
      if (stage === 'resume') {
        bridge.audioCtx = new f.win.AudioContext();
        bridge.audioCtx.state = 'suspended';
        bridge.audioCtx.resume = () => {
          bridge.audioCtx.state = 'running';
          return wait.next;
        };
      }
      const one = bridge.speak(a, 'word', press);
      if (stage === 'resume' || stage === 'decode') {
        first.done({ ok: true, rawBytes: bytes(1) });
        await turn();
      }
      if (stage === 'dispose') bridge.dispose();
      else bridge.stop();
      const two = stage === 'dispose' ? null : bridge.speak(b, 'word', press);
      if (stage === 'rejected') first.done(Promise.reject(Error('stale request')));
      else first.done({ ok: true, rawBytes: bytes(1) });
      wait.done({ id: 1 });
      assert.equal(await one, false);
      assert.equal(f.starts.length, 0);
      if (two) {
        assert.equal(bridge.speaking, true);
        second.done({ ok: true, rawBytes: bytes(2) });
        assert.equal(await two, true);
        assert.equal(f.starts.length, 1);
        assert.equal(f.starts[0].buffer.id, 2);
        bridge.dispose();
      }
    },
  );
}

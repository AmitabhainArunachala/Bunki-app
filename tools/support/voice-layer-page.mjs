/** The authored voice layer (modules/voice-layer.mjs) running in Node on the small DOM of fake-dom.mjs. Its rules, controls and
 * the order of its reads are its own; only what makes a sound or needs a browser is a double: the seam records what each
 * press asks to have read (`reads`) and keeps one read going until it is stopped or finished. */
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import vm from 'node:vm';
import { fakeDocument } from './fake-dom.mjs';

const MODULES = new URL('../../prototypes/corridor/modules/', import.meta.url);
// the app's own list: a word is said as it is written only with the reading this list gives it (voice-readings.mjs)
const { words } = JSON.parse(
  readFileSync(new URL('../data/share_alike/words.json', MODULES), 'utf8'),
);
const source = readFileSync(new URL('voice-layer.mjs', MODULES), 'utf8');
const real = {};
for (const [, names, from] of source.matchAll(/^import \{([^}]+)\} from '\.\/([^']+)';$/gmu)) {
  const lib = await import(new URL(from, MODULES));
  for (const name of names.split(',').map((one) => one.trim())) real[name] = lib[name];
}
const script = new vm.Script(
  source.replace(/^import [^\n]+$/gmu, '').replace(/^export /gmu, '') + '\ninstallVoiceLayer;',
  { filename: 'voice-layer.mjs' },
);

/** `host` adds to (or replaces) what the app hands the layer. `recordings` is a host's own list, as createRecordings reads
 * it; `makesNew: false` a host that makes no new clips. */
export async function voicePage(host = {}, { recordings = null, makesNew = true } = {}) {
  const { doc, html, el } = fakeDocument();
  const timers = [];
  const watchers = [];
  // the one audio element: what it was asked to play, and whether it is still at it
  const audio = Object.assign(html('audio', { 'data-speak-audio': '' }), {
    paused: true,
    asked: [],
    play() {
      this.paused = false;
      this.asked.push(this.src);
      return Promise.resolve();
    },
    pause() {
      this.paused = true;
    },
  });
  doc.documentElement.append(audio);
  const view = {
    navigator: { userActivation: { hasBeenActive: true } },
    location: new URL('https://bunki.test/index.html'),
    isSecureContext: true,
    MutationObserver: class {
      constructor(run) {
        this.run = run;
      }
      observe(target, options) {
        if (options.childList) watchers.push({ run: this.run, target });
      }
    },
    setTimeout: (run, ms) => timers.push({ run, ms }),
    clearTimeout() {},
    addEventListener() {},
    getComputedStyle: () => ({ color: '' }),
  };
  view.self = view.top = view.window = view;
  const told = [];
  view.Event = class {
    constructor(type) {
      this.type = type;
    }
  };
  view.dispatchEvent = (event) => told.push(event.type);
  doc.defaultView = view;
  const reads = [];
  let live = null;
  let selection = null;
  const end = (state) => {
    const was = live;
    if (!was || was.ended) return;
    was.ended = true;
    was.state = state;
    live = null;
    was.request.onState?.(state);
  };
  const seam = {
    status: () => ({ configured: true, paired: true, last: { source: 'none' } }),
    active: () => live,
    cannot: () => null,
    known: (text, voiceKey) =>
      recordings?.find({ text, voiceKey, single: true, lone: !makesNew }) ? true : null,
    stop: () => end('stopped'),
    read(request) {
      end('stopped');
      const session = { request, state: 'playing', ended: false, index: 0 };
      session.stop = () => live === session && end('stopped');
      live = session;
      reads.push({
        session,
        voiceKey: request.voiceKey,
        press: request.press,
        gapMs: request.gapMs,
        texts: Array.from(request.sentences, (one) => one.text),
      });
      request.onState?.('playing');
      return session;
    },
  };
  const install = script.runInNewContext({
    ...real,
    URL,
    document: doc,
    navigator: view.navigator,
    btoa: (text) => Buffer.from(text, 'binary').toString('base64'),
    ...(recordings && {
      appVoiceEndpoint: () => ({ recordings: { ...recordings, ready: async () => true } }),
    }),
    createAudioPlayer: () => ({}),
    createVoiceClient: () => ({
      ready: async () => true,
      configured: () => true,
      paired: () => true,
      makesNew: () => makesNew,
    }),
    createClipStore: () => ({ ready: async () => false }),
    createIndexedDbClipStorage: () => ({}),
    createPocketPlayer: () => ({ player: {}, onOutsidePause() {}, hold() {}, letGo() {} }),
    createReaderMediaSession: () => ({ show() {}, clear() {} }),
    createBands: () => ({ shown: false, hide() {}, show() {}, refresh() {} }),
    createVoiceSeam: () => seam,
    installReadSelection: (options) => {
      selection = options;
      return { stop() {} };
    },
    pageTimer: () => () => () => {},
    gapSleep: () => async () => {},
    liveSource: () => null,
  });
  const page = {
    view: 'today',
    window: view,
    /** The events the layer sent to the page. */
    told,
    doc,
    body: doc.body,
    html,
    el,
    reads,
    selection: () => selection,
    audio,
    /** What is being said now, or null. */
    now: () => (live ? reads.find((one) => one.session === live) : null),
    finish: () => end('done'),
    /** The page changed: the layer's next look at it. */
    settle() {
      for (const { run, target } of watchers) run([{ target, addedNodes: [], removedNodes: [] }]);
      for (const timer of timers.splice(0)) if (timer.ms === 16) timer.run();
    },
    /** What the page holds once `nodes` have come onto it, before it is drawn: the observers have run, no timer has. */
    put(...nodes) {
      doc.body.replaceChildren(...nodes);
      for (const { run, target } of watchers)
        run([{ target, addedNodes: nodes, removedNodes: [] }]);
    },
    mark: (rule) => doc.querySelector(`[data-voice-say="${rule}"]`),
    marks: () => doc.querySelectorAll('[data-voice-say]').map((one) => one.dataset.voiceSay),
  };
  page.api = install({
    document: doc,
    el,
    tx: (ja, en) => en,
    uiIcon: () => el('i'),
    view: () => page.view,
    passage: () => null,
    quiet() {},
    cardRevealed: () => false,
    bySelf: () => true,
    refreshListenRow() {},
    usualReading: (word) => words[word]?.r || '',
    ...host,
  });
  await Promise.resolve();
  page.show = (...nodes) => {
    doc.body.replaceChildren(...nodes);
    page.api.mount(doc);
    page.settle();
  };
  return page;
}

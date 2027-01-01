// Run from the disposable Bunki root with the repository's existing synthetic Reader fixture.
// This imports the shipped layer, queue, selection button and player. The fake service returns no real recording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setImmediate as turn } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { pageLightHost } from '../../prototypes/corridor/modules/room-host.mjs';
import { createPageLightRoom } from '../../prototypes/corridor/modules/rooms/page-light/index.mjs';
const moduleAt = (path) => import(pathToFileURL(resolve('prototypes/corridor/modules', path)));
const { installVoiceLayer } = await moduleAt('voice-layer.mjs');
const read = (path) => readFileSync(path, 'utf8');
const source = read('prototypes/corridor/corridor.js');
const ci = read('scripts/ci/voice-reader-continuation.node.mjs');
function area(s, x, y) {
  const i = s.indexOf(x),
    j = s.indexOf(y, i + x.length);
  assert.ok(i >= 0 && j > i, x);
  return s.slice(i, j);
}
// Lift the existing in-memory doubles without loading its content fixture or registering its suites.
const rigSource = area(ci, 'const article =', 'async function started(');
assert.ok(rigSource.includes('createElement: element,'));
const makeRig = new Function(
  'assert',
  'turn',
  'hash',
  'installVoiceLayer',
  'created',
  rigSource.replace(
    'createElement: element,',
    'createElement(tag) { const node = element(tag); created.push(node); return node; },',
  ) + '\nreturn {rig,element,article};',
);
const A = '窓から青い空が見えます。',
  B = '今日は新しい本を読みます。';
async function setup(t) {
  const created = [];
  const { rig, element, article } = makeRig(
    assert,
    turn,
    (x) => createHash('sha256').update(x).digest('hex'),
    installVoiceLayer,
    created,
  );
  const f = await rig(t, { p: article([A, B]) });
  const audio = f.audio;
  // A pause retains the buffered resource. Removing src followed by load releases it.
  const has = audio.hasAttribute,
    remove = audio.removeAttribute;
  audio.hasAttribute = (k) => (k === 'src' ? !!audio.src : has(k));
  audio.removeAttribute = (k) => {
    if (k === 'src') audio.src = '';
    else remove(k);
  };
  audio.load = () => {
    audio.currentSrc = audio.src;
  };
  const S = { view: 'reader', stack: [] };
  const transition = runInNewContext(
    area(source, 'function retireCardAudioOnFaceChange()', 'function cardVoiceStatus(') +
      '\nretireCardAudioOnFaceChange',
    {
      S,
      cardFaceKey: '',
      cardFaceReview: null,
      cardFaceItem: null,
      reviewVoiceFace: null,
      deviceVoice: { cancel() {} },
      readAloud: { on: false },
      stopRecAudio() {},
      voiceLayer: f.api,
    },
  );
  const enter = (view) => {
    S.view = view;
    transition();
  };
  enter('reader');
  return { ...f, element, created, enter };
}

for (const room of ['review', 'paper-quest', 'deckplay']) {
  test(
    'entering ' + room + ' retires a sounding clip, buffered source and pending continuation',
    async (t) => {
      const f = await setup(t);
      f.play();
      await f.flush();
      await f.reply(1);
      assert.deepEqual(f.heard(), [1]);
      assert.ok(f.audio.currentSrc);
      f.fire();
      await f.flush();
      assert.equal(f.calls.length, 2, 'a second clip was genuinely pending');
      f.enter(room);
      assert.equal(f.calls[1].signal.aborted, true);
      assert.equal(f.audio.paused, true);
      assert.equal(f.audio.src, '');
      assert.equal(f.audio.currentSrc, '');
      await f.reply(2);
      f.fire();
      await f.advance(1000);
      assert.deepEqual(f.heard(), [1]);
      assert.equal(f.api.speaking(), false);
    },
  );
}

test('a real excerpt control still works, a detached callback cannot request another clip', async (t) => {
  const f = await setup(t);
  const button = f.element('button');
  const ask = (text) =>
    f.api.sayExcerpt({ text, sourceId: 'bunki-original-evidence', button, onNote() {} });
  ask(A);
  await f.flush();
  await f.reply(1);
  assert.deepEqual(f.heard(), [1]);
  button.isConnected = false;
  f.enter('review');
  ask(B);
  await f.flush();
  assert.deepEqual(f.texts(), [A]);
  assert.deepEqual(f.heard(), [1]);
});

async function select(f, selector = '') {
  const host = Object.assign(f.element('p'), { nodeType: 1 });
  host.closest = (s) =>
    selector &&
    s
      .split(',')
      .map((x) => x.trim())
      .includes(selector)
      ? host
      : null;
  const text = {
    nodeType: 3,
    nodeValue: A,
    parentNode: host,
    parentElement: host,
    isConnected: true,
  };
  host.childNodes = [text];
  const range = {
    startContainer: text,
    endContainer: text,
    commonAncestorContainer: text,
    startOffset: 0,
    endOffset: A.length,
    collapsed: false,
    getClientRects: () => [{ right: 70, bottom: 60, width: 65, height: 24 }],
  };
  f.win.getSelection = () => ({
    rangeCount: 1,
    isCollapsed: false,
    getRangeAt: () => range,
    toString: () => A,
  });
  f.doc.emit('selectionchange');
  await f.advance(125);
  const chip = f.created.find((node) => node.className === 'read-selection');
  assert.ok(chip, 'the voice layer created its selection control');
  return {
    chip,
    text,
    range,
    press: () => chip.emit('click', { preventDefault() {}, stopPropagation() {} }),
  };
}

for (const surface of ['.paper-quest', '.page-light .pl-first']) {
  test(surface + ' rejects a selected prompt without disabling ordinary text', async (t) => {
    const f = await setup(t);
    const open = await select(f);
    assert.equal(open.chip.hidden, false, 'ordinary text is selectable');
    const closed = await select(f, surface);
    assert.equal(closed.chip.hidden, true);
    closed.press();
    await f.flush();
    assert.deepEqual(f.texts(), []);
  });
}

test('going to Study clears the live Read chip before the next selectionchange arrives', async (t) => {
  const f = await setup(t);
  const c = await select(f);
  assert.equal(c.chip.hidden, false);
  f.enter('deckplay');
  assert.equal(c.chip.hidden, true);
  c.press();
  await f.flush();
  assert.deepEqual(f.texts(), []);
});

test('the Read callback refuses an old anchor on a local repaint, even without navigation', async (t) => {
  const f = await setup(t);
  const c = await select(f);
  assert.equal(c.chip.hidden, false);
  c.text.isConnected = false;
  c.press();
  await f.flush();
  assert.deepEqual(f.texts(), []);
});

test('a selection says nothing until its button is pressed, and then only itself', async (t) => {
  const f = await setup(t);
  const c = await select(f);
  await f.advance(5000);
  assert.deepEqual(f.texts(), []);
  c.press();
  await f.flush();
  assert.deepEqual(f.texts(), [A]);
});

test('Page Light Next retires the voice of a selection even without an explicit Listen clip', async () => {
  let stops = 0,
    excerpts = 0,
    stop;
  const ctx = {
    S: { view: 'page-light', navigationReturns: [{ pageLight: { intent: 'compare' } }] },
    D: { passages: [] },
    recordReady: () => true,
    el: () => ({
      isConnected: true,
      dataset: {},
      addEventListener() {},
      append() {},
      replaceChildren() {},
    }),
    tx: (_, en) => en,
    bi: () => true,
    voiceLayer: {
      stop() {
        stops++;
      },
    },
    cancelExcerptPlayback() {
      excerpts++;
    },
  };
  const room = createPageLightRoom(pageLightHost(() => ctx));
  room.renderPageLight(ctx.el(), async () => ({
    prepareReadingLight: async () => [],
    mountPageLight(_host, options) {
      stop = options.stop;
    },
  }));
  await turn();
  stop();
  assert.equal(stops, 1);
  assert.equal(excerpts, 0);
});

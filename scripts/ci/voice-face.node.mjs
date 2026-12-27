// Synthetic prompt and speaker checks. No app boot or audio transport.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
const root = resolve('prototypes/corridor');
const src = readFileSync(resolve(root, 'corridor.js'), 'utf8');
const { reviewFrontVoice } = await import(pathToFileURL(resolve(root, 'modules/card-audio.mjs')));
const studyHost = readFileSync(resolve(root, 'modules/study-host.mjs'), 'utf8');
function fn(name, text = src) {
  const i = text.indexOf('function ' + name + '('),
    j = text.indexOf('\n}', i);
  assert.ok(i >= 0 && j > i, name);
  return text.slice(i, j + 2);
}
const page = fn('renderReview');
const start = page.indexOf('  let cloze = null;');
const end = page.indexOf("  if (!rv.revealed) face.dataset.cardFace = 'question';", start);
assert.ok(start > 0 && end > start, 'real front rendering branch');
const draw = page.slice(start, end) + page.slice(end, page.indexOf('\n', end));
const snippet =
  ['reviewVoiceMark', 'appendReviewFrontVoice', 'mountSettledFrontVoice', 'speakCardReading']
    .map((name) => fn(name))
    .join('\n') +
  '\n' +
  fn('reviewKanjiReadings', studyHost) +
  '\nfunction draw(rv,item,presented=null){\n' +
  draw +
  '\nreturn face;}\n({draw,mountSettledFrontVoice})';
const noop = () => {};
function element(tag, cls = '') {
  const event = {};
  return {
    tag,
    cls,
    dataset: {},
    children: [],
    isConnected: true,
    inert: false,
    closest(s) {
      return this.inert && s === '[inert]' ? this : null;
    },
    setAttribute: noop,
    append(...nodes) {
      this.children.push(...nodes);
    },
    addEventListener(k, f) {
      (event[k] ??= []).push(f);
    },
    emit(k, props = {}) {
      for (const f of event[k] || []) f({ preventDefault: noop, stopPropagation: noop, ...props });
    },
    click() {
      this.emit('click');
    },
    querySelector(s) {
      for (const n of this.children) {
        if (
          (s[0] === '#' && n.id === s.slice(1)) ||
          (s[0] === '.' && n.cls?.split(' ').includes(s.slice(1)))
        )
          return n;
        const found = n.querySelector?.(s);
        if (found) return found;
      }
      return null;
    },
  };
}
function fixture(opt = {}) {
  const item = {
    t: opt.kanji ? 'kanji' : 'word',
    id: '雨',
    label: opt.label || '雨',
    drillPass: !!opt.repeat,
  };
  const key = item.t + ':雨';
  const rv = { ix: 0, queue: [item], revealed: false };
  const entry = { reps: opt.reps || 0, due: opt.future ? Number.MAX_SAFE_INTEGER : 0 };
  const S = {
    view: 'review',
    stack: [],
    focus: opt.focus ? {} : null,
    review: rv,
    srs: opt.new ? {} : { [key]: entry },
  };
  const state = { pending: !!opt.pending, available: true };
  const asked = [],
    heard = [];
  let face = null;
  const speaker = () => face?.querySelector('#card-say-front') || null;
  const answer = () =>
    state.available ? { status: 'available', reading: opt.reading ?? 'あめ' } : null;
  const token = { tokens: [{ surface: item.label }] };
  const ctx = {
    S,
    D: { exampleDesk: { ready: () => true } },
    document: { hidden: false, querySelector: () => face, getElementById: speaker },
    srsKey: (kind, id) => kind + ':' + id,
    savedAnswerFor: answer,
    reviewAnswerAvailable: () => state.available,
    reviewTokenMatcher: () => () => true,
    takenContext: () => (opt.cloze ? token : null),
    takenContextPending: () => state.pending,
    exampleSearchSettled: () => !state.pending,
    findExamples: () => (opt.safeAlternative ? [{ tokens: [{ safe: true }] }] : []),
    planSafeClozePrompt: (tokens) => ({ withhold: !!opt.unsafe && !tokens[0].safe }),
    cloneClozeSnapshot: (t) => t,
    persistPendingReview: noop,
    renderSentenceTokens: (line) => {
      if (opt.lateUnsafe) line.dataset.clozeWithheld = '1';
    },
    reviewCardBack: answer,
    kanjiDisplayRecord: () => ({
      readingsState: opt.listed ? 'listed' : 'complete',
      on: opt.kanji,
    }),
    voiceLayer: {
      frontVoice: (args) => {
        asked.push(args);
        return reviewFrontVoice(args);
      },
      sayWord: (req) => heard.push(req.text),
    },
    el: element,
    uiIcon: () => element('svg'),
    VOICE_WORDS: { listen: ['聞く', 'Listen'] },
    tx: (_, en) => en,
    cardVoiceStatus: noop,
    retireCardSpeech: noop,
    stopReadAloud: noop,
    stopRecAudio: noop,
    stopSentenceListening: noop,
  };
  const api = runInNewContext(snippet, ctx);
  return {
    rv,
    front: () => face.querySelector('.review-front'),
    state,
    asked,
    heard,
    speaker,
    S,
    paint() {
      face = api.draw(rv, item);
      return face;
    },
    unavailable() {
      face = element('div', 'review-face');
      face.id = 'review-answer-unavailable';
      face.dataset.cardFace = 'question';
      face.append(element('div', 'review-front'));
      state.available = false;
    },
    settle() {
      state.pending = false;
      api.mountSettledFrontVoice(item);
    },
  };
}
for (const [label, opt] of Object.entries({
  today: {},
  second: { reps: 1 },
  dueDojo: { focus: true },
  futureDojo: { focus: true, future: true },
  newDojo: { focus: true, new: true },
  repeat: { focus: true, repeat: true },
  kanji: { kanji: ['あめ'] },
  kana: { label: 'あめ', reading: '' },
})) {
  test(label + ' keeps printed audio, with no implicit turn, grade or reveal', () => {
    const f = fixture(opt),
      before = JSON.stringify(f.S.srs);
    f.paint();
    const b = f.speaker();
    assert.ok(b);
    assert.equal(b.dataset.voiceText, 'あめ');
    assert.deepEqual(f.heard, []);
    b.emit('keydown', { key: ' ' });
    assert.deepEqual(f.heard, ['あめ']);
    b.inert = true;
    b.click();
    b.inert = false;
    b.isConnected = false;
    b.click();
    assert.deepEqual(f.heard, ['あめ']);
    assert.equal(f.rv.revealed, false);
    assert.equal(JSON.stringify(f.S.srs), before);
  });
}
for (const reps of [0, 1])
  test('deferred printed settlement at reps ' + reps + ' adds exactly one control', () => {
    const f = fixture({ reps, pending: true });
    f.paint();
    assert.equal(f.speaker(), null);
    assert.deepEqual(f.asked, []);
    f.settle();
    f.settle();
    assert.equal(f.asked.length, 1);
    assert.deepEqual(f.heard, []);
    const b = f.speaker();
    assert.ok(b);
    b.click();
    assert.deepEqual(f.heard, ['あめ']);
  });
for (const [label, opt] of Object.entries({
  blank: { cloze: true },
  unsafe: { cloze: true, unsafe: true },
  withheldAtRender: { cloze: true, lateUnsafe: true },
  alternate: { cloze: true, unsafe: true, reps: 1, safeAlternative: true },
})) {
  test(label + ' stays silent through late settlement and redraw', () => {
    const f = fixture(opt);
    for (let i = 0; i < 2; i++) {
      f.paint();
      f.settle();
      assert.equal(f.speaker(), null);
    }
    assert.deepEqual(f.heard, []);
  });
}
for (const [label, opt, says] of [
  ['several readings', { kanji: ['あめ', 'う'] }, 'あめ・う'],
  ['one reading of a set that is not whole', { kanji: ['あめ'], listed: true }, 'あめ'],
  ['one reading', { kanji: ['あめ'] }, undefined],
  ['no reading', { kanji: [] }, undefined],
])
  test('a kanji with ' + label + ' has exactly one way to be heard, or none', () => {
    const f = fixture(opt);
    for (let i = 0; i < 2; i++) {
      f.paint();
      f.settle();
      assert.equal(f.front().dataset.kanjiSay, says);
      assert.equal(!!f.speaker(), label === 'one reading');
    }
    assert.deepEqual(f.heard, []);
  });
test('an unrelated completion cannot revive an unavailable kana label, even if the record heals before repaint', () => {
  const f = fixture({ label: 'あめ', reading: '' });
  f.unavailable();
  f.settle();
  assert.equal(f.speaker(), null);
  f.state.available = true;
  f.settle();
  assert.equal(f.speaker(), null);
  assert.deepEqual(f.asked, []);
  f.paint();
  f.speaker().click();
  assert.deepEqual(f.heard, ['あめ']);
});

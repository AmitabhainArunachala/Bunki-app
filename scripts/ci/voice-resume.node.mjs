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
const { studyDayKey } = await import(pathToFileURL(resolve(root, 'modules/study-day.mjs')));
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
const p0 = src.indexOf('\nconst PENDING_REVIEW_KEY');
const p1 = src.indexOf("\nwindow.addEventListener('pagehide'", p0);
assert.ok(p0 >= 0 && p1 > p0 && src.slice(p0, p1).includes('function restorePendingReviewOnBoot'));
const snippet =
  src.slice(p0, p1) +
  '\n' +
  ['reviewVoiceMark', 'appendReviewFrontVoice', 'mountSettledFrontVoice', 'speakCardReading']
    .map((name) => fn(name))
    .join('\n') +
  '\n' +
  fn('reviewKanjiReadings', studyHost) +
  '\nfunction draw(rv,item,presented=null){\n' +
  draw +
  '\nreturn face;}\n({draw,mountSettledFrontVoice,restorePendingReviewOnBoot,persistPendingReview})';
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
function fixture(opt = {}, storage = new Map()) {
  const item = {
    t: opt.kanji ? 'kanji' : 'word',
    id: '雨',
    label: opt.label || '雨',
    drillPass: !!opt.repeat,
  };
  if (opt.context) item.ctx = { p: 'public-fixture', i: 0 };
  const key = item.t + ':雨';
  const rv = { ix: 0, queue: [item], revealed: false, attemptId: 'synthetic-unique', scope: null };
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
  const token = { tokens: [{ s: 'SENTINEL-CONTEXT', surface: item.label }] };
  const source = {
    id: 'public-fixture',
    tokens: opt.context && !opt.pending && !opt.failed ? token.tokens : null,
  };
  const ctx = {
    studyDayKey,
    S,
    D: { passages: [source], exampleDesk: { ready: () => true } },
    document: { hidden: false, querySelector: () => face, getElementById: speaker },
    srsKey: (kind, id) => kind + ':' + id,
    savedAnswerFor: answer,
    reviewAnswerAvailable: () => state.available,
    reviewTokenMatcher: () => () => true,
    takenContext: () => (source.tokens ? token : null),
    takenContextPending: () => state.pending,
    exampleSearchSettled: () => !state.pending,
    findExamples: () => (opt.safeAlternative ? [{ tokens: [{ safe: true }] }] : []),
    planSafeClozePrompt: (tokens) => ({ withhold: !!opt.unsafe && !tokens[0].safe }),
    srsCore: {},
    sharedStudyActive: () => !!opt.shared,
    todayQueue: () => ({ order: [item], ahead: [], held: 0 }),
    localStorage: {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
    render() {
      face = api.draw(S.review, item);
    },
    renderSentenceTokens: (line) => {
      if (opt.lateUnsafe) line.dataset.clozeWithheld = '1';
    },
    reviewCardBack: answer,
    kanjiDisplayRecord: () => ({ readingsState: 'complete', on: opt.kanji }),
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
    storage,
    rv,
    state,
    asked,
    heard,
    speaker,
    S,
    paint() {
      face = api.draw(S.review, item);
      return face;
    },
    boot() {
      S.view = 'today';
      S.review = null;
      const before = JSON.stringify(S.srs);
      const restored = api.restorePendingReviewOnBoot();
      assert.equal(JSON.stringify(S.srs), before);
      return restored;
    },
    save() {
      api.persistPendingReview(S.review);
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

const slot = 'kairo-pending-review-v1';
const saved = (s) => JSON.parse(s.get(slot));
function altered(storage, fields) {
  const m = new Map(storage);
  m.set(slot, JSON.stringify({ ...saved(m), ...fields }));
  return m;
}
test('an unsafe context stays quiet across a fresh VM even if the source disappears', () => {
  const a = fixture({ context: true, unsafe: true });
  a.paint();
  assert.equal(a.speaker(), null);
  assert.deepEqual(a.heard, []);
  const record = saved(a.storage);
  assert.equal(record.promptMode, 'word');
  assert.equal(record.clozeWithheld, true, 'first persist, before pagehide');
  assert.equal(record.attemptId, 'synthetic-unique');
  assert.doesNotMatch(a.storage.get(slot), /SENTINEL-CONTEXT|あめ|public-fixture/);
  const b = fixture({ context: true, failed: true }, a.storage);
  assert.equal(b.boot(), true);
  assert.equal(b.S.review.attemptId, record.attemptId);
  assert.equal(b.S.review.revealed, false);
  b.settle();
  b.paint();
  b.save();
  b.settle();
  assert.equal(b.speaker(), null);
  assert.deepEqual(b.heard, []);
  assert.deepEqual(b.asked, []);
  assert.equal(saved(b.storage).clozeWithheld, true);
});
test('legacy v1, a current unsafe context and a failed source with a genuine printed fallback', () => {
  const a = fixture();
  a.paint();
  const raw = altered(a.storage, { clozeWithheld: undefined });
  const hidden = fixture({ context: true, unsafe: true }, new Map(raw));
  assert.ok(hidden.boot());
  hidden.settle();
  assert.equal(hidden.speaker(), null);
  assert.deepEqual(hidden.asked, []);
  const pending = fixture({ context: true, pending: true }, new Map(raw));
  assert.ok(pending.boot());
  assert.equal(pending.speaker(), null);
  pending.settle();
  pending.settle();
  assert.equal(pending.asked.length, 1);
  assert.deepEqual(pending.heard, []);
  pending.speaker().click();
  assert.deepEqual(pending.heard, ['あめ']);
  const fresh = fixture({}, new Map(raw));
  assert.ok(fresh.boot());
  fresh.speaker().click();
  assert.deepEqual(fresh.heard, ['あめ']);
});
test('a malformed hint never authorizes speech and no hint can authorize a stale attempt', () => {
  const a = fixture();
  a.paint();
  const malformed = fixture({}, altered(a.storage, { clozeWithheld: 'invalid' }));
  assert.equal(malformed.boot(), true);
  assert.equal(malformed.speaker(), null);
  for (const fields of [
    { attemptId: '' },
    { itemKey: 'word:unrelated' },
    { savedAt: 1 },
    { srsSig: 'different' },
    { scopeKeys: ['word:unrelated'] },
  ]) {
    const b = fixture({}, altered(a.storage, { ...fields, clozeWithheld: true }));
    assert.equal(b.boot(), false);
    assert.equal(b.S.review, null);
  }
  for (const opt of [{ shared: true }, { focus: true }, { reps: 3 }]) {
    const b = fixture(opt, new Map(a.storage));
    assert.equal(b.boot(), false);
    assert.equal(b.S.review, null);
  }
});

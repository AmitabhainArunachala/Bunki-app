#!/usr/bin/env node
/** Executes legacy input validation and current pure/async application policies.
 * Native durability, ownership and browser UI acceptance live in the mandatory
 * RecordApp, record-live, learning-record and drift-record browser suites. */
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import { REVIEW_EXIT_NAMES, liftCorridor } from './srs-hooks-corridor-layer.mjs';
import * as fsrs from '../vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
import * as srsCore from '../modules/srs-days.mjs';
import { resolveCorridorEvidence } from '../../../scripts/resolve-corridor-site.mjs';
import { validSaveMemory } from '../modules/save-places.mjs';
import { bindArticleBody } from '../modules/article-source.mjs';
import { owns } from '../modules/host.mjs';
import { corridorDeclarations } from '../../../tools/corridor-declarations.mjs';

const corridorPath = fileURLToPath(new URL('../corridor.js', import.meta.url));
const source = readFileSync(corridorPath, 'utf8');
const PIN = JSON.parse(readFileSync(new URL('../data/fsrs-pin.json', import.meta.url), 'utf8'));
const css = readFileSync(new URL('../corridor.css', import.meta.url), 'utf8');
const driftCss = readFileSync(new URL('../drift-layer.css', import.meta.url), 'utf8');
const checks = [];
const failures = [];
const observations = {};
function verified(name, body) {
  try { body(); checks.push(name); }
  catch (error) { failures.push({ name, reason: error.stack }); console.error('FAIL ' + name + ': ' + error.message); }
}
async function verifiedAsync(name, body) {
  try { await body(); checks.push(name); }
  catch (error) { failures.push({ name, reason: error.stack }); console.error('FAIL ' + name + ': ' + error.message); }
}
const ast = ts.createSourceFile('corridor.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
function definitions(...names) {
  const found = ast.statements.filter((statement) => {
    const declared = ts.isFunctionDeclaration(statement) ? [statement.name?.text] :
      ts.isVariableStatement(statement) ? statement.declarationList.declarations.map((node) => node.name.getText(ast)) : [];
    return declared.some((name) => names.includes(name));
  });
  assert.equal(found.length, names.length, 'Every requested definition comes from the authored application');
  return found.map((statement) => statement.getText(ast)).join('\n');
}


function betweenIn(text, start, end) {
  const from = text.indexOf(start);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  const to = text.indexOf(end, from);
  assert.notEqual(to, -1, `missing source marker: ${end}`);
  return text.slice(from, to);
}

function between(start, end) {
  return betweenIn(source, start, end);
}

function state(overrides = {}) {
  return {
    storeReadOnly: false,
    storeError: null,
    storeExtras: { futureField: { keep: true } },
    view: 'drift', stack: [], navigationReturns: [],
    focus: null,
    taken: [{ t: 'word', id: 'old' }],
    lists: {},
    srs: {},
    revlog: [],
    obslog: [],
    deepWords: {},
    lessonsDone: {},
    aiReading: null,
    aiReadings: [],
    suspended: {},
    aiChat: [],
    ai: {},
    aiQuiz: null,
    stats: {},
    srsPrefs: { newPerDay: 20, reviewLimit: 20 },
    readDone: {},
    readerPos: {},
    dials: { kanji: 0, furigana: 1, spacing: 0 },
    dialsStored: { kanji: 0, furigana: 1, spacing: 0 },
    dialsUrlOverride: false,
    ...overrides,
  };
}

function storage(value = null) {
  return {
    value,
    getError: null,
    setError: null,
    writes: 0,
    attempts: 0,
    onSet: null,
    getItem() {
      if (this.getError) throw this.getError;
      return this.value;
    },
    setItem(_key, next) {
      this.attempts += 1;
      if (this.setError) throw this.setError;
      if (this.onSet) this.onSet(next);
      this.value = next;
      this.writes += 1;
    },
  };
}

class FakeStyle {
  values = new Map();

  setProperty(name, value) {
    this.values.set(name, value);
  }
}

class FakeElement {
  constructor(tag, owner) {
    this.tagName = tag.toUpperCase();
    this.owner = owner;
    this.attributes = new Map();
    this.dataset = {};
    this.children = [];
    this.hidden = false;
    this.isConnected = false;
    this.style = new FakeStyle();
    this.textWrites = 0;
    this._text = '';
    this.id = '';
    this.className = '';
  }

  set textContent(value) {
    if (this.throwText) throw this.throwText;
    this._text = value;
    for (const child of this.children) child.isConnected = false;
    this.children = [];
    this.textWrites += 1;
  }

  get textContent() {
    return this._text + this.children.map(child => child.textContent || '').join('');
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  get childNodes() { return this.children; }
  contains(node) { return node === this || this.children.some(child => child.contains(node)); }
  prepend(child) { this.append(child); this.children.unshift(this.children.pop()); }
  remove() {
    this.isConnected = false;
    if (this.parentNode) this.parentNode.children = this.parentNode.children.filter(child => child !== this);
    this.children.forEach(child => child.remove());
  }
  replaceChildren(...children) { this.children.slice().forEach(child => child.remove()); this._text = ''; children.forEach(child => this.append(child)); }
  addEventListener() {}

  append(child) {
    if (typeof child === 'string') return;
    child.isConnected = this.isConnected;
    child.parentNode = this;
    this.children.push(child);
    if (child.id) this.owner.byId.set(child.id, child);
  }

  getBoundingClientRect() {
    return { width: 0, height: 0, bottom: 0 };
  }
}

function fakeDocument() {
  const document = {
    byId: new Map(),
    throwOnQuery: false,
    createElement(tag) {
      return new FakeElement(tag, document);
    },
    getElementById(id) {
      const node = document.byId.get(id); return node?.isConnected ? node : null;
    },
    querySelectorAll() {
      if (document.throwOnQuery) throw new Error('layout unavailable');
      return [];
    },
  };
  document.body = new FakeElement('body', document);
  document.body.isConnected = true;
  return document;
}



// This is the real legacy decoder/hydrator, read-only migration-input work.
// It deliberately excludes removed saveStore/writeStore and all active host code.
const alertNames = [...REVIEW_EXIT_NAMES, 'protectOpenStudy'];
const legacySchemaBlock = between("const STORE_KEY = 'kairo-corridor-v1';", '// Only acknowledged changed roots') + '\n' + definitions('storeEnvelope');
const document = fakeDocument();
// SAVE · the record root saveMemory is validated by its own module (modules/save-places.mjs), imported by corridor.js
const storeContext = vm.createContext({ S: state(), document, localStorage: storage(), validSaveMemory, owns,
  tx: (_ja, en) => en, window: {}, crypto: webcrypto, recordWritable: () => false,
  recordApp: null, recordInstallation: null, recordEpoch: 1, recordDeparted: false, staleTab: false, storeSealed: false, queueMicrotask,
  el: (tag, cls, text) => { const node = document.createElement(tag); node.className = cls || ''; node.textContent = text || ''; return node; } });
vm.runInContext(liftCorridor(source, alertNames) + '\n' + legacySchemaBlock + '\n;globalThis.__storeApi = { loadStore, hydrateStore, storeEnvelope, syncStoreAlert, safelySyncStoreAlert, validStoreEnvelope, setOwnRecordValue, srsParamsProblem, FSRS_WEIGHT_BOUNDS };', storeContext);
const storeApi = storeContext.__storeApi;


verified('read-exception-quarantine-and-global-alert', () => {
  storeContext.S = state({ view: 'drift' });
  storeContext.localStorage = storage('{"v":1,"taken":[{"id":"durable"}]}');
  storeContext.localStorage.getError = new Error('blocked');
  storeApi.loadStore();
  assert.equal(storeContext.S.storeReadOnly, true);
  assert.match(storeContext.S.storeError, /could not be accessed/);
  assert.equal(storeContext.localStorage.writes, 0);
  const alert = document.getElementById('store-alert');
  assert.ok(alert);
  assert.strictEqual(alert.owner, document);
  assert.ok(document.body.children.includes(alert));
  assert.equal(alert.getAttribute('role'), 'alert');
  assert.equal(alert.getAttribute('aria-atomic'), 'true');
  assert.equal(alert.hidden, false);
  assert.equal(alert.textContent, storeContext.S.storeError);
});

verified('empty-malformed-future-bytes-quarantine', () => {
  for (const raw of ['', '{broken', '{"v":3,"taken":[]}']) {
    storeContext.S = state();
    storeContext.localStorage = storage(raw);
    storeApi.loadStore();
    assert.equal(storeContext.S.storeReadOnly, true, `expected quarantine for ${JSON.stringify(raw)}`);
    assert.equal(storeContext.localStorage.value, raw);
    assert.equal(storeContext.localStorage.writes, 0);
  }
});

verified('complete-valid-envelope-hydrates-only-after-validation', () => {
  const validEnvelope = {
    v: 1,
    taken: [
      {
        t: 'word',
        id: '海',
        label: '海',
        ts: 10,
        started: 10,
        from: { passage: 'p', index: 2 },
        ctx: { p: 'p', i: 2, scope: 'sent' },
        entrySeq: '1',
        cueReading: 'うみ',
      },
      { t: 'word', id: '波', label: '波', ts: 11 },
    ],
    lists: { 海辺: [{ t: 'word', id: '海', label: '海', ts: 10 }] },
    srs: {
      'word:海': {
        due: '2026-08-16T00:00:00.000Z',
        last_review: '2026-08-15T00:00:00.000Z',
        stability: 1,
        difficulty: 2,
        elapsed_days: 1,
        scheduled_days: 1,
        reps: 1,
        lapses: 0,
        learning_steps: 0,
        state: 2,
      },
    },
    revlog: [
      [10, 'word:海', 3, 2, 1, 0.9, 1, 2, 2, 3, 1, 20],
      [11, 'word:海', 0, 0],
    ],
    obslog: [
      [10, 'tap', 'word:海', 1, 'article'],
      [11, 'probe', 'word:海', 3, 0],
      [12, 'drift', 'word:海', 1],
      [13, 'dojo', 'word:海', 0],
      [14, 'dojo', 'kanji:海', 3, 'kanji'],
      [15, 'params', 'fsrs', 'length'],
      [15, 'params', 'schedule', 0.85, ['10m']],
      [15, 'reveal', 'word:海', 1],
      [16, 'reveal', 'word:海', 0],
      [17, 'lesson', 'word:海', 3, 'N5-1'],
      [18, 'lesson', 'word:海', 1, 'N5-1'],
      [19, 'dojo', 'word:海', 3, 'due'],
    ],
    deepWords: { 海: { r: 'うみ', m: ['sea'], jlpt: 'N5', k: ['海'], seq: '1' } },
    lessonsDone: { lesson: { score: 1, total: 1, ts: 10 } },
    aiReading: null,
    aiReadings: [{ text: '海へ行く。', lv: 'N5', ts: 10 }],
    suspended: { 'word:波': 10 },
    aiChat: [{ role: 'user', text: '海' }],
    ai: { baseUrl: 'https://example.invalid', model: 'test-model' },
    aiQuiz: {
      qs: [
        { q: '問一', opts: ['a', 'b', 'c', 'd'], right: 0, why: 'one' },
        { q: '問二', opts: ['a', 'b', 'c', 'd'], right: 1, why: 'two' },
        { q: '問三', opts: ['a', 'b', 'c', 'd'], right: 3, why: 'three' },
      ],
      ix: 3,
      picked: null,
      correct: 2,
      ts: 10,
    },
    stats: { lastExportTs: 10, fuzzOff: false, '2026-08-15': { n: 1, again: 0, nnew: 1, extra: 40 } },
    srsPrefs: {
      newPerDay: 35,
      reviewLimit: 45,
      reviewsPerDay: 300,
      retention: 0.85,
      preset: 'custom:gentle',
      pauseEvery: null,
      fsrs: { w: PIN.w, source: 'bunki-fsrs6-r090-personal-v1 @ 2026-08-16', basedOnReviews: 500 },
    },
    readDone: { article: 10 },
    readerPos: { article: 120 },
    dials: { kanji: 0, furigana: 1, spacing: 2 },
    futureField: { nested: ['preserved', 1, true] },
  };
  storeContext.S = state();
  storeContext.localStorage = storage(JSON.stringify(validEnvelope));
  storeApi.loadStore();
  assert.equal(storeContext.S.storeReadOnly, false);
  assert.equal(storeContext.S.taken[0].id, '海');
  assert.equal(storeContext.S.taken[0].started, 10);
  // a row without the promotion mark hydrates as-is — nothing fabricates one
  assert.equal(Object.hasOwn(storeContext.S.taken[1], 'started'), false);
  assert.equal(storeContext.S.srs['word:海'].state, 2);
  assert.equal(storeContext.S.ai.baseUrl, 'https://example.invalid');
  assert.equal(storeContext.S.ai.model, 'test-model');
  // POL-13 · a persisted quiz run — the score screen included — hydrates whole
  assert.equal(storeContext.S.aiQuiz.ix, 3);
  assert.equal(storeContext.S.aiQuiz.qs.length, 3);
  assert.equal(storeContext.S.aiQuiz.correct, 2);
  assert.equal(storeContext.S.srsPrefs.newPerDay, 35);
  assert.equal(storeContext.S.srsPrefs.reviewLimit, 45);
  // card-system slice 1 · reviews a day, retention, the preset and the break hydrate as stored
  assert.equal(storeContext.S.srsPrefs.reviewsPerDay, 300);
  assert.equal(storeContext.S.srsPrefs.retention, 0.85);
  assert.equal(storeContext.S.srsPrefs.preset, 'custom:gentle');
  assert.equal(storeContext.S.srsPrefs.pauseEvery, null);
  // R3-D · the learner's fitted weights hydrate VERBATIM alongside pacing
  assert.equal(storeContext.S.srsPrefs.fsrs.w.length, 21);
  assert.equal(storeContext.S.srsPrefs.fsrs.basedOnReviews, 500);
  assert.equal(storeContext.S.storeExtras.futureField.nested[0], 'preserved');
  assert.equal(storeContext.localStorage.writes, 0);
});

verified('every-known-root-and-version-shape-fails-closed', () => {
  const quizQ = () => ({ q: '問', opts: ['a', 'b', 'c', 'd'], right: 0, why: 'w' });
  const quizRun = (over = {}) => ({
    qs: [quizQ(), quizQ(), quizQ()],
    ix: 0,
    picked: null,
    correct: 0,
    ...over,
  });
  const validCard = {
    due: '2026-08-16T00:00:00.000Z',
    last_review: '2026-08-15T00:00:00.000Z',
    stability: 1,
    difficulty: 2,
    elapsed_days: 1,
    scheduled_days: 1,
    reps: 1,
    lapses: 0,
    learning_steps: 0,
    state: 2,
  };
  const invalidEnvelopes = [
    ['missing version', {}],
    ['string version', { v: '1' }],
    ['fractional version', { v: 1.5 }],
    ['null version', { v: null }],
    ['old unsupported version', { v: 0 }],
    ['taken root', { v: 1, taken: {} }],
    ['taken item', { v: 1, taken: [null] }],
    ['taken nested id', { v: 1, taken: [{ t: 'word', id: [] }] }],
    ['taken nested type', { v: 1, taken: [{ t: 'unknown', id: '海' }] }],
    [
      'taken nested source passage',
      { v: 1, taken: [{ t: 'word', id: '海', from: { passage: [], index: 2 } }] },
    ],
    [
      'taken nested source index',
      { v: 1, taken: [{ t: 'word', id: '海', from: { passage: 'p', index: '2' } }] },
    ],
    ['taken nested context', { v: 1, taken: [{ t: 'word', id: '海', ctx: [] }] }],
    [
      'taken nested context passage',
      { v: 1, taken: [{ t: 'word', id: '海', ctx: { p: [], i: 2, scope: 'sent' } }] },
    ],
    [
      'taken nested context index',
      { v: 1, taken: [{ t: 'word', id: '海', ctx: { p: 'p', i: '2', scope: 'sent' } }] },
    ],
    [
      'taken nested context scope',
      { v: 1, taken: [{ t: 'word', id: '海', ctx: { p: 'p', i: 2, scope: 7 } }] },
    ],
    ['taken nested entry sequence', { v: 1, taken: [{ t: 'word', id: '海', entrySeq: [] }] }],
    ['taken nested cue reading', { v: 1, taken: [{ t: 'word', id: '海', cueReading: {} }] }],
    ['taken started mark type', { v: 1, taken: [{ t: 'word', id: '海', started: 'now' }] }],
    ['taken started mark non-finite', { v: 1, taken: [{ t: 'word', id: '海', started: null }] }],
    ['lists root', { v: 1, lists: [] }],
    ['lists nested collection', { v: 1, lists: { x: {} } }],
    ['lists nested item', { v: 1, lists: { x: [{ t: 'word', id: null }] } }],
    ['srs root', { v: 1, srs: [] }],
    ['srs nested card', { v: 1, srs: { x: [] } }],
    ['srs nested due', { v: 1, srs: { x: { due: [] } } }],
    ['srs invalid instant', { v: 1, srs: { x: { due: 'not-a-date' } } }],
    ['srs missing required state', { v: 1, srs: { x: { ...validCard, state: undefined } } }],
    ['srs nested state range', { v: 1, srs: { x: { ...validCard, state: 999 } } }],
    ['srs nested state type', { v: 1, srs: { x: { ...validCard, state: '2' } } }],
    [
      'srs nested learning steps',
      { v: 1, srs: { x: { ...validCard, learning_steps: 'oops' } } },
    ],
    ['srs missing required counter', { v: 1, srs: { x: { ...validCard, reps: undefined } } }],
    ['revlog root', { v: 1, revlog: {} }],
    ['revlog nested row', { v: 1, revlog: [null] }],
    ['revlog nested grade', { v: 1, revlog: [[1, 'word:海', 9, 0]] }],
    ['revlog short grade row', { v: 1, revlog: [[1, 'word:海', 1, 0]] }],
    [
      'revlog arbitrary grade tail',
      { v: 1, revlog: [[1, 'word:海', 1, 0, 'arbitrary', null, null, null, 1, 2, 1, 2]] },
    ],
    ['revlog malformed undo index', { v: 1, revlog: [[1, 'word:海', 0, '0']] }],
    ['obslog root', { v: 1, obslog: {} }],
    ['obslog nested row', { v: 1, obslog: [null] }],
    ['obslog nested kind', { v: 1, obslog: [[1, [], 'word:海']] }],
    ['obslog unknown kind', { v: 1, obslog: [[1, 'unknown', 'word:海', 1]] }],
    ['obslog malformed tap', { v: 1, obslog: [[1, 'tap', 'word:海', 9, 'article']] }],
    ['obslog malformed probe', { v: 1, obslog: [[1, 'probe', 'word:海', 3, 2]] }],
    ['obslog malformed drift judgment', { v: 1, obslog: [[1, 'drift', 'word:海', 2]] }],
    ['obslog malformed drift arity', { v: 1, obslog: [[1, 'drift', 'word:海', 3, 'extra']] }],
    ['obslog malformed dojo grade', { v: 1, obslog: [[1, 'dojo', 'kanji:海', 9]] }],
    ['obslog malformed dojo mode', { v: 1, obslog: [[1, 'dojo', 'kanji:海', 3, 42]] }],
    ['obslog overlong dojo row', { v: 1, obslog: [[1, 'dojo', 'kanji:海', 3, 'kanji', 'extra']] }],
    ['obslog params off-key', { v: 1, obslog: [[1, 'params', 'other', 'length']] }],
    ['obslog params reason type', { v: 1, obslog: [[1, 'params', 'fsrs', 7]] }],
    ['obslog overlong params row', { v: 1, obslog: [[1, 'params', 'fsrs', 'length', 'extra']] }],
    ['obslog schedule retention range', { v: 1, obslog: [[1, 'params', 'schedule', 0.97, ['1m', '10m']]] }],
    ['obslog schedule retention type', { v: 1, obslog: [[1, 'params', 'schedule', '0.9', ['1m', '10m']]] }],
    ['obslog schedule steps empty', { v: 1, obslog: [[1, 'params', 'schedule', 0.9, []]] }],
    ['obslog schedule step a day long', { v: 1, obslog: [[1, 'params', 'schedule', 0.9, ['1d']]] }],
    ['obslog short schedule row', { v: 1, obslog: [[1, 'params', 'schedule', 0.9]] }],
    ['obslog malformed reveal declaration', { v: 1, obslog: [[1, 'reveal', 'word:海', 2]] }],
    ['obslog non-integer reveal declaration', { v: 1, obslog: [[1, 'reveal', 'word:海', '1']] }],
    ['obslog short reveal row', { v: 1, obslog: [[1, 'reveal', 'word:海']] }],
    ['obslog overlong reveal row', { v: 1, obslog: [[1, 'reveal', 'word:海', 1, 'extra']] }],
    ['obslog malformed lesson grade', { v: 1, obslog: [[1, 'lesson', 'word:海', 2, 'N5-1']] }],
    ['obslog short lesson row', { v: 1, obslog: [[1, 'lesson', 'word:海', 3]] }],
    ['obslog lesson id type', { v: 1, obslog: [[1, 'lesson', 'word:海', 3, 42]] }],
    ['obslog lesson id empty', { v: 1, obslog: [[1, 'lesson', 'word:海', 3, '']] }],
    ['obslog overlong lesson row', { v: 1, obslog: [[1, 'lesson', 'word:海', 3, 'N5-1', 'extra']] }],
    ['deepWords root', { v: 1, deepWords: [] }],
    ['deepWords nested record', { v: 1, deepWords: { 海: [] } }],
    ['deepWords nested meaning', { v: 1, deepWords: { 海: { m: [1] } } }],
    ['lessonsDone root', { v: 1, lessonsDone: [] }],
    ['lessonsDone nested result', { v: 1, lessonsDone: { lesson: [] } }],
    ['lessonsDone nested score', { v: 1, lessonsDone: { lesson: { score: 'one' } } }],
    ['aiReading root', { v: 1, aiReading: [] }],
    ['aiReading nested text', { v: 1, aiReading: { text: 1 } }],
    ['aiReadings root', { v: 1, aiReadings: {} }],
    ['aiReadings nested item', { v: 1, aiReadings: [null] }],
    ['suspended root', { v: 1, suspended: [] }],
    ['suspended nested timestamp', { v: 1, suspended: { x: 'now' } }],
    ['aiChat root', { v: 1, aiChat: {} }],
    ['aiChat nested turn', { v: 1, aiChat: [null] }],
    ['aiChat nested role', { v: 1, aiChat: [{ role: [], text: '' }] }],
    ['ai root', { v: 1, ai: [] }],
    ['ai nested baseUrl', { v: 1, ai: { baseUrl: 1 } }],
    ['ai nested model', { v: 1, ai: { model: '' } }],
    ['aiQuiz root', { v: 1, aiQuiz: [] }],
    ['aiQuiz missing questions', { v: 1, aiQuiz: { ix: 0, picked: null, correct: 0 } }],
    ['aiQuiz too few questions', { v: 1, aiQuiz: quizRun({ qs: [quizQ(), quizQ()] }) }],
    [
      'aiQuiz too many questions',
      { v: 1, aiQuiz: quizRun({ qs: [quizQ(), quizQ(), quizQ(), quizQ(), quizQ(), quizQ()] }) },
    ],
    ['aiQuiz question shape', { v: 1, aiQuiz: quizRun({ qs: [null, quizQ(), quizQ()] }) }],
    [
      'aiQuiz question option count',
      { v: 1, aiQuiz: quizRun({ qs: [{ ...quizQ(), opts: ['a', 'b', 'c'] }, quizQ(), quizQ()] }) },
    ],
    [
      'aiQuiz question option type',
      { v: 1, aiQuiz: quizRun({ qs: [{ ...quizQ(), opts: [1, 'b', 'c', 'd'] }, quizQ(), quizQ()] }) },
    ],
    [
      'aiQuiz question right index',
      { v: 1, aiQuiz: quizRun({ qs: [{ ...quizQ(), right: 4 }, quizQ(), quizQ()] }) },
    ],
    ['aiQuiz cursor type', { v: 1, aiQuiz: quizRun({ ix: '0' }) }],
    ['aiQuiz cursor past the end', { v: 1, aiQuiz: quizRun({ ix: 4 }) }],
    ['aiQuiz picked range', { v: 1, aiQuiz: quizRun({ picked: 4 }) }],
    ['aiQuiz picked type', { v: 1, aiQuiz: quizRun({ picked: '1' }) }],
    ['aiQuiz correct range', { v: 1, aiQuiz: quizRun({ correct: 4 }) }],
    ['aiQuiz timestamp type', { v: 1, aiQuiz: quizRun({ ts: 'now' }) }],
    ['stats root', { v: 1, stats: [] }],
    ['stats nested day', { v: 1, stats: { day: [] } }],
    ['stats nested count', { v: 1, stats: { day: { n: 'one' } } }],
    ['stats raised limit negative', { v: 1, stats: { day: { extra: -1 } } }],
    ['stats raised limit fractional', { v: 1, stats: { day: { extra: 1.5 } } }],
    ['srsPrefs root', { v: 1, srsPrefs: [] }],
    ['srsPrefs newPerDay type', { v: 1, srsPrefs: { newPerDay: '20' } }],
    ['srsPrefs newPerDay fractional', { v: 1, srsPrefs: { newPerDay: 12.5 } }],
    ['srsPrefs newPerDay below range', { v: 1, srsPrefs: { newPerDay: -1 } }],
    ['srsPrefs newPerDay above range', { v: 1, srsPrefs: { newPerDay: 501 } }],
    ['srsPrefs reviewsPerDay type', { v: 1, srsPrefs: { reviewsPerDay: '200' } }],
    ['srsPrefs reviewsPerDay below range', { v: 1, srsPrefs: { reviewsPerDay: 9 } }],
    ['srsPrefs reviewsPerDay above range', { v: 1, srsPrefs: { reviewsPerDay: 10000 } }],
    ['srsPrefs retention below range', { v: 1, srsPrefs: { retention: 0.79 } }],
    ['srsPrefs retention above range', { v: 1, srsPrefs: { retention: 0.96 } }],
    ['srsPrefs preset unknown', { v: 1, srsPrefs: { preset: 'turbo' } }],
    ['srsPrefs custom preset unknown base', { v: 1, srsPrefs: { preset: 'custom:turbo' } }],
    ['srsPrefs pauseEvery below range', { v: 1, srsPrefs: { pauseEvery: 4 } }],
    ['srsPrefs pauseEvery type', { v: 1, srsPrefs: { pauseEvery: 'off' } }],
    ['srsPrefs reviewLimit type', { v: 1, srsPrefs: { reviewLimit: null } }],
    ['srsPrefs reviewLimit below range', { v: 1, srsPrefs: { reviewLimit: 4 } }],
    ['srsPrefs reviewLimit above range', { v: 1, srsPrefs: { reviewLimit: 101 } }],
    ['readDone root', { v: 1, readDone: [] }],
    ['readDone nested timestamp', { v: 1, readDone: { article: 'now' } }],
    ['readerPos root', { v: 1, readerPos: [] }],
    ['readerPos nested offset', { v: 1, readerPos: { article: '120' } }],
    ['dials root', { v: 1, dials: [] }],
    ['dials nested range', { v: 1, dials: { kanji: 3 } }],
    ['dials nested type', { v: 1, dials: { furigana: '1' } }],
  ];
  const rawCanaries = [['non-finite nested number', '{"v":1,"futureField":{"n":1e999}}']];
  for (const [name, envelope] of invalidEnvelopes) rawCanaries.push([name, JSON.stringify(envelope)]);
  observations.malformedLegacyCanaries = rawCanaries.length;

  const learnerRoots = Object.keys(state()).filter(
    (key) => !['storeReadOnly', 'storeError', 'view', 'focus'].includes(key),
  );
  for (const [name, raw] of rawCanaries) {
    storeContext.S = state();
    const rootsBefore = Object.fromEntries(learnerRoots.map((key) => [key, storeContext.S[key]]));
    storeContext.localStorage = storage(raw);
    storeApi.loadStore();
    assert.equal(storeContext.S.storeReadOnly, true, name);
    assert.match(storeContext.S.storeError, /invalid data/, name);
    assert.equal(storeContext.localStorage.value, raw, name);
    assert.equal(storeContext.localStorage.writes, 0, name);
    for (const key of learnerRoots) assert.strictEqual(storeContext.S[key], rootsBefore[key], `${name}: ${key}`);
  }
});

verified('reserved-map-names-round-trip-without-pollution-or-data-loss', () => {
  const reservedNames = ['__proto__', 'constructor', 'prototype'];
  const pollutionBefore = Object.prototype.bunkiPolluted;
  const vmPollutionBefore = vm.runInContext('Object.prototype.bunkiPolluted', storeContext);
  for (const name of reservedNames) {
    storeContext.S = state({ lists: {}, storeExtras: {} });
    storeContext.localStorage = storage('{"durable":"before"}');
    const item = { t: 'word', id: `reserved-${name}`, label: name, ts: 10 };
    storeApi.setOwnRecordValue(storeContext.S.lists, name, [item]);
    storeContext.S.storeExtras = JSON.parse(
      `{"${name}":{"topLevel":true},"futureField":{"${name}":{"bunkiPolluted":"${name}"}}}`,
    );

    const bytes = JSON.stringify(storeApi.storeEnvelope(storeContext.S));
    const durable = JSON.parse(bytes);
    assert.equal(storeApi.validStoreEnvelope(durable), true, name);
    assert.equal(storeContext.localStorage.attempts, 0, 'Serialization never writes the legacy source');
    assert.equal(Object.hasOwn(durable.lists, name), true, name);
    assert.equal(durable.lists[name][0].id, `reserved-${name}`, name);
    assert.equal(Object.hasOwn(durable, name), true, name);
    assert.equal(Object.hasOwn(durable.futureField, name), true, name);
    assert.equal(Object.prototype.bunkiPolluted, pollutionBefore, name);
    assert.equal(
      vm.runInContext('Object.prototype.bunkiPolluted', storeContext),
      vmPollutionBefore,
      name,
    );

    const roundTripStorage = storage(bytes);
    storeContext.S = state({ lists: {}, storeExtras: {} });
    storeContext.localStorage = roundTripStorage;
    storeApi.loadStore();
    assert.equal(storeContext.S.storeReadOnly, false, name);
    assert.equal(Object.hasOwn(storeContext.S.lists, name), true, name);
    assert.equal(storeContext.S.lists[name][0].id, `reserved-${name}`, name);
    assert.equal(Object.hasOwn(storeContext.S.storeExtras, name), true, name);
    assert.equal(Object.hasOwn(storeContext.S.storeExtras.futureField, name), true, name);
    assert.equal(Object.prototype.bunkiPolluted, pollutionBefore, name);
    assert.equal(
      vm.runInContext('Object.getPrototypeOf(S.lists) === Object.prototype', storeContext),
      true,
      name,
    );
    assert.equal(
      vm.runInContext('Object.prototype.bunkiPolluted', storeContext),
      vmPollutionBefore,
      name,
    );
  }

  const alteredPrototype = vm.runInContext(
    `(() => {
      const lists = {};
      Object.setPrototypeOf(lists, { bunkiPolluted: true });
      return { v: 1, lists };
    })()`,
    storeContext,
  );
  assert.equal(storeApi.validStoreEnvelope(alteredPrototype), false);
  assert.equal(Object.prototype.bunkiPolluted, pollutionBefore);
  assert.equal(vm.runInContext('Object.prototype.bunkiPolluted', storeContext), vmPollutionBefore);

});

verified('invalid-candidate-fails-the-schema-before-hydration', () => {
  const candidate = storeApi.storeEnvelope(state({ lists: { malformed: {} } }));
  assert.equal(storeApi.validStoreEnvelope(JSON.parse(JSON.stringify(candidate))), false);
});

verified('stable-alert-node-no-repeat-announcement', () => {
  const alert = document.getElementById('store-alert');
  storeContext.S.view = 'tray';
  storeContext.S.storeError = 'Synthetic repeated warning';
  storeApi.syncStoreAlert();
  const writesBefore = alert.textWrites;
  assert.strictEqual(storeApi.syncStoreAlert(), alert);
  assert.strictEqual(storeApi.syncStoreAlert(), alert);
  assert.equal(document.body.children.filter((node) => node.id === 'store-alert').length, 1);
  assert.equal(alert.textWrites, writesBefore);
  assert.equal(storeContext.localStorage.writes, 0);
});

verified('open-sheet-description-tracks-error-without-render', () => {
  const sheet = document.createElement('div');
  sheet.id = 'sheet';
  sheet.setAttribute('aria-describedby', 'sheet-help');
  document.body.append(sheet);
  storeContext.S = state({ storeError: 'storage failed' });
  storeApi.syncStoreAlert();
  assert.equal(sheet.getAttribute('aria-describedby'), 'sheet-help store-alert');

  storeContext.S.storeError = null;
  storeApi.syncStoreAlert();
  assert.equal(sheet.getAttribute('aria-describedby'), 'sheet-help');

  sheet.setAttribute('aria-describedby', 'store-alert');
  storeApi.syncStoreAlert();
  assert.equal(sheet.getAttribute('aria-describedby'), null);
});

verified('alert-layout-failure-stays-isolated-and-retryable', () => {
  storeContext.S = state({ storeError: 'Synthetic storage failure' }); document.throwOnQuery = true;
  assert.equal(storeApi.safelySyncStoreAlert(), null);
  document.throwOnQuery = false; assert(storeApi.safelySyncStoreAlert());
  assert.equal(document.getElementById('store-alert').hidden, false);
});


function noticeAlertFixture(bytes = source, kind = 'legacy') {
  const doc = fakeDocument();
  doc.querySelector = () => null;
  const ctx = vm.createContext({ S: state(), document: doc, localStorage: storage(), tx: (_ja, en) => en, validSaveMemory, owns,
    window: { scrollY: 100 }, innerWidth: 390, innerHeight: 844, crypto: webcrypto,
    recordApp: {}, recordInstallation: { policy: { binding: { sessionId: 'fixture', accountId: 'a', learnerId: 'b' } }, assertCurrent: () => true },
    recordEpoch: 1, recordDeparted: false, staleTab: false, storeSealed: false, queueMicrotask,
    personalHost: null, learningSourceVisit: null, worldPickerEls: null, ladderVisit: null, standingSlip: () => null,
    el: (tag, cls, text) => { const n = doc.createElement(tag); n.className = cls || ''; n.textContent = text || ''; return n; },
  });
  ctx.recordWritable = epoch => (epoch === undefined || epoch === ctx.recordEpoch) && !ctx.S.storeReadOnly;
  const schema = betweenIn(bytes, "const STORE_KEY = 'kairo-corridor-v1';", '// Only acknowledged changed roots');
  vm.runInContext(liftCorridor(bytes, [...alertNames, 'scaleTokenFingerprint']) + '\n' + schema, ctx);
  const main = doc.createElement('main'), button = doc.createElement('button');
  button.textContent = 'original'; main.append(button); doc.body.append(main); button.isConnected = true;
  const rv = { pending: {}, queue: [], ix: 0 }; ctx.S = state({ view: 'review', review: rv });
  if (kind === 'legacy') {
    const control = { button, main, nodes: [], text: 'original', label: null };
    ctx.showReviewExitNotice(ctx.reviewExitOwner(rv), 'busy', control, main);
  } else {
    const anchor = doc.createElement('span'); anchor.dataset = { index: '0' }; doc.body.append(anchor);
    anchor.getBoundingClientRect = () => ({ top: 50, bottom: 70, height: 20, width: 20 });
    const p = { id: 'a', file: 'archive/a.json', tokens: [{ s: '読' }] };
    Object.assign(ctx, { D: { passages: [p] }, passage: () => p, readerTokenAtIndex: () => anchor,
      invokerKey: () => ({ sel: '#source' }), scaleReaderIndex: () => 0, scaleLineTop: () => 50,
      teacherSentence: () => ({ start: 0, end: 1 }) });
    ctx.S.view = 'reader'; ctx.S.passageId = p.id;
    ctx.readerTicketDeparture('tray'); ctx.S.view = 'tray'; ctx.readerTicketAttach(rv); ctx.S.view = 'review';
    ctx.readerTicketBusy(vm.runInContext('readerTicket', ctx), 'busy', button, main);
  }
  const node = doc.getElementById(kind === 'legacy' ? 'review-exit-status' : 'review-reader-return-status');
  assert(node?.isConnected, 'actual notifier has a connected notice before the experiment');
  return { ctx, doc, node, button };
}
function noticeRetirementOracle(bytes, kind) {
  const { ctx, doc, node, button } = noticeAlertFixture(bytes, kind);
  ctx.S.storeReadOnly = true; ctx.S.storeError = 'Protected fixture';
  const result = ctx.safelySyncStoreAlert();
  assert(result && !result.hidden && result.textContent === 'Protected fixture', 'actual protection alert stays visible');
  assert.equal(node.isConnected, false, 'actual notice DOM retires on protection');
  assert.equal(button.getAttribute('aria-busy'), null);
  assert.equal(button.getAttribute('aria-describedby'), null);
  assert.equal(ctx.localStorage.attempts, 0); assert.equal(ctx.localStorage.writes, 0);
  assert.equal(doc.getElementById(node.id), null);
}
function noticeThrowOracle(bytes, kind) {
  const { ctx, doc, node } = noticeAlertFixture(bytes, kind);
  ctx.S.storeError = 'Warning despite notifier failure'; node.throwText = new Error('notice presentation failed');
  let result;
  assert.doesNotThrow(() => { result = ctx.safelySyncStoreAlert(); }, 'UI notification cannot suppress the alert');
  assert(result && !result.hidden && result.textContent === ctx.S.storeError);
  node.throwText = null;
  doc.throwOnQuery = true; assert.equal(ctx.safelySyncStoreAlert(), null);
  doc.throwOnQuery = false; assert(ctx.safelySyncStoreAlert(), 'actual failed layout is retryable');
  assert.equal(ctx.localStorage.attempts, 0); assert.equal(ctx.localStorage.writes, 0);
}
for (const kind of ['legacy', 'ticket']) {
  verified(`ticket-storage-${kind}-actual-notice-retirement-zero-writes`, () => noticeRetirementOracle(source, kind));
  verified(`ticket-storage-${kind}-throw-isolation-layout-retry`, () => noticeThrowOracle(source, kind));
  for (const mutation of ['omitted', 'no-op', 'unisolated']) {
    verified(`ticket-storage-${kind}-${mutation}-control`, () => {
      const name = kind === 'legacy' ? 'syncReviewExitNotice' : 'readerTicketSync';
      const original = definitions('safelySyncStoreAlert');
      const line = `  reviewExitUi(${name});`;
      assert(original.includes(line));
      const changed = mutation === 'no-op' ? source.replace(`function ${name}() {`, `function ${name}() { return;`)
        : source.replace(original, original.replace(line, mutation === 'omitted' ? '  /* omitted notifier */' : `  ${name}();`));
      assert.notEqual(changed, source);
      assert.throws(() => mutation === 'unisolated' ? noticeThrowOracle(changed, kind) : noticeRetirementOracle(changed, kind),
        error => error.code === 'ERR_ASSERTION', 'control fails an observed UI assertion, not a missing-symbol/setup exception');
    });
  }
}

const articleBlock = between(
  'const bundledArticle = (p) =>',
  '/* --------------------------------------------------- 新聞アーカイブ',
);
// N2 and R3 (2026-10-18): an arriving article's tokens are marked for the te-form's auxiliaries and for their place in
// the text, and the shelf's sense sidecar is asked for once (through fetchData); the arrival runs those actual functions
const articleArrival = definitions('pageLoads', 'DATA_RETRY_MS', 'fetchData', 'TE_FORM_AUXILIARY', 'markTeFormAuxiliaries',
  'TOKEN_CONTEXT', 'markSenseContext', 'senseSidecarPromise', 'ensureSenseSidecar', 'READER_KANA', 'settleShownFrontVoice');
await verifiedAsync('article-rejection-http-failure-and-retry', async () => {
  let fetches = 0, sidecarFetches = 0;
  const passage = { id: 'retry', file: 'retry.json' };
  const words = [0, 1, 2].map(n => Object.freeze({ t: 'word', id: `synthetic-settled-word-${n}` }));
  const review = { queue: words, ix: 0 };
  const settlements = [];
  const articleContext = vm.createContext({
    bindArticleBody,
    window: {},
    D: {},
    S: { review },
    mountSettledFrontVoice: item => {
      assert.strictEqual(item, review.queue[review.ix], 'settlement targets the currently shown word');
      assert.equal(Object.hasOwn(passage, '_loading'), false, 'load cleanup precedes voice settlement');
      settlements.push({ id: item.id, fetches, sidecarFetches, failed: passage._loadFailed === true, tokens: !!passage.tokens });
    },
    AbortController,
    fetch: async (url) => {
      if (url === 'data/articles/senses.json') {
        sidecarFetches += 1;
        return { ok: false, status: 404 };
      }
      assert.equal(url, 'data/articles/retry.json', 'the article is the only other request');
      fetches += 1;
      if (fetches === 1) throw new Error('network failed');
      if (fetches === 2) return { ok: false, status: 503 };
      return { ok: true, json: async () => ({ id: 'retry', file: 'retry.json', text: '本文', tokens: [{ s: '本文' }] }) };
    },
  });
  vm.runInContext(`${articleArrival}\n${articleBlock}\n;globalThis.__articleApi = { ensureArticle, TOKEN_CONTEXT };`, articleContext, {
    filename: 'corridor-article-block.js',
  });
  await assert.rejects(articleContext.__articleApi.ensureArticle(passage), /network failed/);
  assert.equal(Object.hasOwn(passage, '_loading'), false);
  assert.deepEqual(settlements, [{ id: words[0].id, fetches: 1, sidecarFetches: 0, failed: true, tokens: false }], 'network failure settles current word exactly once after cleanup');
  review.ix = 1;
  await assert.rejects(articleContext.__articleApi.ensureArticle(passage), /503/);
  assert.equal(Object.hasOwn(passage, '_loading'), false);
  assert.equal(sidecarFetches, 0, 'a load that failed marks nothing and asks for no sidecar');
  assert.deepEqual(settlements[1], { id: words[1].id, fetches: 2, sidecarFetches: 0, failed: true, tokens: false });
  assert.equal(settlements.length, 2, 'HTTP failure settles current word exactly once after cleanup');
  review.ix = 2;
  await articleContext.__articleApi.ensureArticle(passage);
  assert.equal(fetches, 3);
  assert.equal(passage.text, '本文');
  assert.equal(Object.hasOwn(passage, '_loading'), false);
  // the arrival's marks, made by the actual functions: the token knows its place in its article, and the sidecar is
  // asked for once
  const place = articleContext.__articleApi.TOKEN_CONTEXT.get(passage.tokens[0]);
  assert.equal(place?.passage, 'retry');
  assert.equal(place.index, 0);
  assert.equal(sidecarFetches, 1);
  assert.deepEqual(settlements[2], { id: words[2].id, fetches: 3, sidecarFetches: 1, failed: false, tokens: true });
  assert.equal(settlements.length, 3, 'success settles the current word once after cleanup and article marks');
});



verified('scheduler-clock-clamp-and-raw-audit-truth', () => {
  const clampBlock = between(
    'function srsSchedulerInstant(card, now) {',
    '/* --------------------------------------------------- the review log',
  );
  const clampContext = vm.createContext({});
  vm.runInContext(`${clampBlock}\n;globalThis.__clamp = srsSchedulerInstant;`, clampContext, {
    filename: 'corridor-clamp-block.js',
  });
  const clamp = clampContext.__clamp;
  const now = new Date('2026-08-16T00:00:00.000Z');
  // the device clock moved BACKWARD past the card's anchor: clamp up, never crash
  const anchorAhead = new Date('2026-08-19T00:00:00.000Z');
  assert.equal(clamp({ last_review: anchorAhead }, now).getTime(), anchorAhead.getTime());
  // an ordinary forward clock passes through untouched
  const anchorBehind = new Date('2026-08-10T00:00:00.000Z');
  assert.strictEqual(clamp({ last_review: anchorBehind }, now), now);
  // a first grade has no anchor to clamp against
  assert.strictEqual(clamp({}, now), now);

  // the revlog row keeps the RAW press time while pricing at the clamped instant
  const logRowBlock = between('function srsReviewLogRow(', 'function advanceReviewSession(');
  const logContext = vm.createContext({ scheduler: { get_retrievability: () => 0.9 } });
  vm.runInContext(`${logRowBlock}\n;globalThis.__row = srsReviewLogRow;`, logContext, {
    filename: 'corridor-logrow-block.js',
  });
  const after = {
    stability: 6,
    difficulty: 5,
    scheduled_days: 4,
    due: new Date(anchorAhead.getTime() + 4 * 86400000),
    state: 2,
  };
  const row = logContext.__row(
    'word:海',
    { last_review: anchorAhead, state: 2, stability: 5, difficulty: 5 },
    after,
    3,
    now,
    clamp({ last_review: anchorAhead }, now),
  );
  assert.equal(row[0], now.getTime(), 'row[0] is the raw press time — audit truth');
  assert.equal(row[4], 0, 'elapsed is measured at the clamp, never negative');
  assert.equal(row[5], 0.9);
  assert.equal(row[11], after.due.getTime());
  // an ordinary forward grade prices real elapsed days
  const forwardRow = logContext.__row(
    'word:海',
    { last_review: anchorBehind, state: 2, stability: 5, difficulty: 5 },
    after,
    3,
    now,
    now,
  );
  assert.equal(forwardRow[0], now.getTime());
  assert.equal(forwardRow[4], 6);
});

verified('due-queue-overdueness-order-no-debt-daily-caps-and-today-queue', () => {
  const srsBlock = between(
    '/** Items ready to review:',
    '/** Midnight at the start of a date',
  );
  const dueContext = vm.createContext({
    S: {},
    validSaveMemory,
    owns,
    // the queue's burying across surfaces (srs-core): the real module, with nothing answered today in this storage
    srsCore,
    D: { dict: {} },
    crypto: webcrypto,
    document: fakeDocument(),
    localStorage: storage(),
    tx: (_ja, en) => en,
    srsKey: (t, id) => `${t}:${id}`,
    dayKey: () => '2026-08-16',
    studyDayKey: () => '2026-08-16',
    window: { addEventListener: () => {} },
  });
  vm.runInContext(
    `${legacySchemaBlock}\n${srsBlock}\n;globalThis.__srsApi = { srsDueItems, srsNewPerDay, srsReviewsPerDay, todayQueue };`,
    dueContext,
    { filename: 'corridor-due-block.js' },
  );
  const api = dueContext.__srsApi;
  const now = new Date('2026-08-16T12:00:00.000Z');
  const iso = (msAgo) => new Date(now.getTime() - msAgo).toISOString();
  const card = (dueAgoMs) => ({
    due: iso(dueAgoMs),
    stability: 5,
    difficulty: 5,
    elapsed_days: 1,
    scheduled_days: 3,
    reps: 2,
    lapses: 0,
    learning_steps: 0,
    state: 2,
  });
  const HOUR = 3600000;
  const DAY = 86400000;
  dueContext.S = {
    taken: [
      { t: 'word', id: 'recent', started: 1 },
      { t: 'word', id: 'oldest', started: 1 },
      { t: 'word', id: 'tieB', started: 1 },
      { t: 'word', id: 'tieA', started: 1 },
      { t: 'word', id: 'fresh1', started: 5 },
      { t: 'word', id: 'legacy' },
      { t: 'word', id: 'resting', started: 1 },
      { t: 'word', id: 'fresh2', started: 6 },
    ],
    srs: {
      'word:recent': card(2 * HOUR),
      'word:oldest': card(3 * DAY),
      'word:tieB': card(DAY),
      'word:tieA': card(DAY),
      'word:resting': card(9 * DAY),
    },
    suspended: { 'word:resting': 1 },
    stats: {},
    srsPrefs: { newPerDay: 20, reviewLimit: 20 },
  };
  // most overdue first, key breaks the tie, started fresh rows after every
  // real due, the unmarked legacy row NOWHERE — capture is not a schedule
  assert.deepEqual(
    Array.from(api.srsDueItems(now), (i) => i.id),
    ['oldest', 'tieA', 'tieB', 'recent', 'fresh1', 'fresh2'],
  );
  // the daily cap honours what today already introduced
  dueContext.S.stats = { '2026-08-16': { nnew: 19 } };
  assert.deepEqual(
    Array.from(api.srsDueItems(now), (i) => i.id),
    ['oldest', 'tieA', 'tieB', 'recent', 'fresh1'],
  );
  // the learner's own zero means no new cards at all
  dueContext.S.stats = {};
  dueContext.S.srsPrefs = { newPerDay: 0, reviewLimit: 20 };
  assert.deepEqual(
    Array.from(api.srsDueItems(now), (i) => i.id),
    ['oldest', 'tieA', 'tieB', 'recent'],
  );
  // out-of-range or mistyped prefs fall back to the defaults, never crash
  dueContext.S.srsPrefs = { newPerDay: 999, reviewsPerDay: 'ten' };
  assert.equal(api.srsNewPerDay(), 20);
  assert.equal(api.srsReviewsPerDay(), 200);
  // a clock behind every due date empties the reviews and never throws
  dueContext.S.srsPrefs = { newPerDay: 20, reviewLimit: 20 };
  assert.deepEqual(
    Array.from(api.srsDueItems(new Date('2000-01-01T00:00:00.000Z')), (i) => i.id),
    ['fresh1', 'fresh2'],
  );
  // card-system slice 1 · todayQueue, the one queue every count and every session reads
  const ids = (items) => Array.from(items, (i) => i.id);
  const graded = (key, stBefore) => [1, key, 3, stBefore, 1, 0.9, 5, 5, 6, 5, 3, 2];
  dueContext.S.srsPrefs = { newPerDay: 20, reviewsPerDay: 10 };
  dueContext.S.stats = {};
  dueContext.S.revlog = [];
  let q = api.todayQueue(now);
  // under the room: every due review, then the new cards the day and the review room allow
  assert.deepEqual(ids(q.order), ['oldest', 'tieA', 'tieB', 'recent', 'fresh1', 'fresh2']);
  assert.deepEqual([q.learn.length, q.review.length, q.new.length, q.held], [0, 4, 2, 0]);
  // eight review-state grades today leave room for two: the most overdue two, two held back,
  // and no new card (the review limit also caps new cards); learning and new grades spend nothing
  dueContext.S.revlog = [
    ...Array.from({ length: 8 }, () => graded('word:x', 2)),
    graded('word:y', 0),
    graded('word:z', 1),
  ];
  q = api.todayQueue(now);
  assert.deepEqual(ids(q.order), ['oldest', 'tieA']);
  assert.deepEqual([q.review.length, q.new.length, q.held], [2, 0, 2]);
  // an undone grade gives its room back
  dueContext.S.revlog = [...dueContext.S.revlog, [2, 'word:x', 0, 0]];
  q = api.todayQueue(now);
  assert.deepEqual(ids(q.order), ['oldest', 'tieA', 'tieB']);
  assert.equal(q.held, 1);
  // today only: a raised limit admits the held reviews, then new cards into what is left
  dueContext.S.stats = { '2026-08-16': { extra: 3 } };
  q = api.todayQueue(now);
  assert.deepEqual(ids(q.order), ['oldest', 'tieA', 'tieB', 'recent', 'fresh1', 'fresh2']);
  assert.equal(q.held, 0);
  // a scope narrows the cards, never the room (three reviews left today: one review in scope,
  // so two new places remain for the scope's new card)
  dueContext.S.stats = {};
  q = api.todayQueue(now, [{ t: 'word', id: 'recent' }, { t: 'word', id: 'fresh2' }]);
  assert.deepEqual(ids(q.order), ['recent', 'fresh2']);
  assert.equal(q.reviewRoom, 3);
  // learning cards are never capped; with nothing else, one ripening within 20 minutes stands apart: it is in no count
  // and opens no session, since a session shows it only by the learner's choice at its close
  dueContext.S = {
    taken: [
      { t: 'word', id: 'relearn', started: 1 },
      { t: 'word', id: 'review', started: 1 },
      { t: 'word', id: 'soon', started: 1 },
      { t: 'word', id: 'later', started: 1 },
    ],
    srs: {
      'word:relearn': { ...card(HOUR), state: 3 },
      'word:review': card(HOUR),
      'word:soon': { ...card(-10 * 60000), state: 1 },
      'word:later': { ...card(-30 * 60000), state: 1 },
    },
    suspended: {},
    stats: {},
    revlog: Array.from({ length: 10 }, () => graded('word:x', 2)),
    srsPrefs: { newPerDay: 0, reviewsPerDay: 10 },
  };
  q = api.todayQueue(now);
  assert.deepEqual(ids(q.order), ['relearn']);
  assert.deepEqual([q.learn.length, q.review.length, q.held], [1, 0, 1]);
  assert.deepEqual(ids(q.ahead), [], 'nothing is early while a card is due');
  dueContext.S.srs['word:relearn'] = card(-DAY);
  q = api.todayQueue(now);
  assert.deepEqual(ids(q.order), []);
  assert.deepEqual(ids(q.ahead), ['soon']);
  assert.deepEqual([q.learn.length, q.held], [0, 1]);
});

await verifiedAsync('learner-fsrs-params-fail-closed-gate', async () => {
  const gate = storeApi.srsParamsProblem;
  const w = () => PIN.w.slice();

  // the vendored scheduler's clamp ranges are the ONE bounds table: the
  // corridor's copy and the optimizer's PARAMETER_BOUNDS may never drift
  const optimizer = await import(
    new URL('../../../tools/fsrs-optimize.mjs', import.meta.url).href
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(storeApi.FSRS_WEIGHT_BOUNDS)),
    JSON.parse(JSON.stringify(optimizer.PARAMETER_BOUNDS)),
  );

  // a genuine fitted set passes, with or without its provenance fields
  assert.equal(gate({ w: w(), source: 'x @ 2026-08-16', basedOnReviews: 500 }), null);
  assert.equal(gate({ w: w() }), null);
  // every rejection names its reason — the quiet obslog note's payload
  assert.equal(gate(undefined), 'shape');
  assert.equal(gate(null), 'shape');
  assert.equal(gate([]), 'shape');
  assert.equal(gate({}), 'shape');
  assert.equal(gate({ w: 'defaults' }), 'shape');
  assert.equal(gate({ w: w().slice(0, 20) }), 'length');
  assert.equal(gate({ w: [...w(), 0.5] }), 'length');
  const withNaN = w();
  withNaN[7] = NaN;
  assert.equal(gate({ w: withNaN }), 'not-finite');
  const withInf = w();
  withInf[0] = Infinity;
  assert.equal(gate({ w: withInf }), 'not-finite');
  const withString = w();
  withString[3] = '8.3';
  assert.equal(gate({ w: withString }), 'not-finite');
  const below = w();
  below[4] = 0.5; // w[4] floor is 1
  assert.equal(gate({ w: below }), 'bounds');
  const above = w();
  above[20] = 0.9; // decay ceiling is 0.8
  assert.equal(gate({ w: above }), 'bounds');
  assert.equal(gate({ w: w(), source: '' }), 'source');
  assert.equal(gate({ w: w(), basedOnReviews: 0 }), 'basedOnReviews');
  assert.equal(gate({ w: w(), basedOnReviews: 1.5 }), 'basedOnReviews');

  // an unusable set NEVER quarantines the record: the envelope carries it
  // verbatim (load, then save) while the scheduler seam ignores it
  const shortSet = { w: PIN.w.slice(0, 20), source: 'future-build' };
  storeContext.S = state();
  storeContext.localStorage = storage(
    JSON.stringify({ v: 1, taken: [], srsPrefs: { newPerDay: 10, reviewLimit: 10, fsrs: shortSet } }),
  );
  storeApi.loadStore();
  assert.equal(storeContext.S.storeReadOnly, false);
  assert.equal(storeContext.S.srsPrefs.newPerDay, 10);
  assert.deepEqual(JSON.parse(JSON.stringify(storeContext.S.srsPrefs.fsrs)), shortSet);
  const encoded = JSON.stringify(storeApi.storeEnvelope(storeContext.S));
  assert.deepEqual(
    JSON.parse(encoded).srsPrefs.fsrs,
    shortSet,
    'not a byte dropped on the round trip',
  );

});

verified('dojo-refill-second-lap-is-practice', () => {
  const batchBlock = between(
    '/** How many pool items a dojo refill draws at once',
    'const LEECH_LAPSES',
  );
  const refillBlock = between('function refillFocusQueue(rv) {', 'function startFocus(');
  const context = vm.createContext({ S: { focus: null } });
  vm.runInContext(
    `${batchBlock}\n${refillBlock}\n;globalThis.__refill = refillFocusQueue;`,
    context,
    { filename: 'corridor-refill-block.js' },
  );
  const a = { t: 'word', id: '海' };
  const b = { t: 'word', id: '波' };
  // a fresh block: the first lap hands out the pool's own rows untouched,
  // and the wrap that follows in the same batch is already marked practice
  context.S.focus = { pool: [a, b], cursor: 0 };
  const rv = { queue: [] };
  assert.equal(context.__refill(rv), true);
  assert.equal(rv.queue.length, 20);
  assert.strictEqual(rv.queue[0], a);
  assert.strictEqual(rv.queue[1], b);
  assert.ok(rv.queue.slice(0, 2).every((row) => row.drillPass === undefined));
  assert.ok(
    rv.queue.slice(2).every((row) => row.drillPass === true && row !== a && row !== b),
    'every wrap draw is a marked copy, never the pool row itself',
  );
  assert.equal(rv.queue[2].id, '海');
  assert.equal(rv.queue[3].id, '波');
  // a later refill in the same block draws practice passes only
  const rv2 = { queue: [] };
  assert.equal(context.__refill(rv2), true);
  assert.ok(rv2.queue.every((row) => row.drillPass === true));
  // an empty pool refuses the refill
  context.S.focus = { pool: [], cursor: 0 };
  assert.equal(context.__refill({ queue: [] }), false);
});

function cssRule(text, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = text.match(new RegExp(`${escaped}\\s*\\{[^}]*\\}`));
  assert.ok(match, `missing CSS rule: ${selector}`);
  return match[0];
}

function cssProperty(rule, property) {
  const match = rule.match(new RegExp(`${property}\\s*:\\s*([^;]+)`));
  assert.ok(match, `missing ${property} in ${rule.slice(0, 60)}`);
  return match[1].trim();
}



verified('global-alert-css-is-above-every-numeric-layer', () => {
  const alertRule = cssRule(css, '.store-warning-live');
  assert.equal(cssProperty(alertRule, 'position'), 'fixed');
  assert.equal(cssProperty(alertRule, 'pointer-events'), 'none');
  assert.notEqual(cssProperty(alertRule, 'background'), 'transparent');
  const alertZ = Number(cssProperty(alertRule, 'z-index'));
  const withoutAlert = `${css.replace(alertRule, '')}\n${driftCss}`;
  const otherLayers = [...withoutAlert.matchAll(/z-index\s*:\s*(-?\d+)/g)].map((match) =>
    Number(match[1]),
  );
  assert.ok(alertZ > Math.max(...otherLayers), `${alertZ} must exceed ${Math.max(...otherLayers)}`);
  assert.match(cssRule(css, '.store-warning-live[hidden]'), /display\s*:\s*none/);
});

verified('zen-grade-controls-retain-sticky-safe-area-layout', () => {
  const live = cssRule(css, 'body.zen .grade-row');
  assert.equal(cssProperty(live, 'position'), 'sticky'); assert.equal(cssProperty(live, 'bottom'), '0');
  assert.equal(cssProperty(live, 'z-index'), '3'); assert(live.includes('env(safe-area-inset-bottom)'));
  assert(cssProperty(live, 'background').startsWith('var(--ground-0'));
});

verified('javascript-syntax', () => {
  const syntax = spawnSync(process.execPath, ['--check', corridorPath], { encoding: 'utf8' });
  assert.equal(syntax.status, 0, syntax.stderr || syntax.stdout);
});

verified('direct-store-key-callers-match-ast-ledger', () => {
  const ledgerPath = fileURLToPath(
    new URL('../../../docs/build-evidence/reading-r5-learning-loop-r5-20260815/residual-storage-callers.json', import.meta.url),
  );
  const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8'));
  assert.equal(ledger.schemaVersion, 4, 'residual-storage-callers.json must be schemaVersion 4');
  const assertNoLineAfterPatch = (value, path = '$') => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((item, index) => assertNoLineAfterPatch(item, `${path}[${index}]`));
      return;
    }
    assert.equal(Object.hasOwn(value, 'lineAfterPatch'), false, `brittle lineAfterPatch forbidden at ${path}`);
    for (const [key, child] of Object.entries(value)) assertNoLineAfterPatch(child, `${path}.${key}`);
  };
  assertNoLineAfterPatch(ledger);

  const OPS = new Set(['getItem', 'setItem', 'removeItem']);
  const isLocalStorageExpr = (expr) =>
    (ts.isIdentifier(expr) && expr.text === 'localStorage') ||
    (ts.isPropertyAccessExpression(expr) &&
      ts.isIdentifier(expr.expression) &&
      (expr.expression.text === 'window' || expr.expression.text === 'globalThis') &&
      expr.name.text === 'localStorage');
  const storageOpOf = (callee) => {
    if (ts.isPropertyAccessExpression(callee) && isLocalStorageExpr(callee.expression) && OPS.has(callee.name.text)) {
      return callee.name.text;
    }
    if (
      ts.isElementAccessExpression(callee) &&
      isLocalStorageExpr(callee.expression) &&
      callee.argumentExpression &&
      ts.isStringLiteralLike(callee.argumentExpression) &&
      OPS.has(callee.argumentExpression.text)
    ) {
      return callee.argumentExpression.text;
    }
    return null;
  };
  const isStoreKeyArg = (arg) =>
    !!arg &&
    ((ts.isIdentifier(arg) && arg.text === 'STORE_KEY') ||
      (ts.isStringLiteralLike(arg) && arg.text === 'kairo-corridor-v1'));
  const enclosingFunctionName = (node, sourceFile) => {
    let cur = node.parent;
    while (cur) {
      if (ts.isFunctionDeclaration(cur) && cur.name) return cur.name.text;
      if (ts.isMethodDeclaration(cur) && cur.name) return cur.name.getText(sourceFile);
      if (ts.isFunctionExpression(cur) || ts.isArrowFunction(cur)) {
        if (cur.name) return cur.name.text;
        const p = cur.parent;
        if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text;
        if (ts.isPropertyAssignment(p)) return p.name.getText(sourceFile);
      }
      cur = cur.parent;
    }
    return '<module>';
  };
  const enclosingStatement = (node) => {
    let cur = node.parent;
    while (cur) {
      if (ts.isStatement(cur) && !ts.isBlock(cur)) return cur;
      cur = cur.parent;
    }
    return node;
  };
  const extractDirectStoreKeyCallSites = (sourceFile) => {
    const found = [];
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const operation = storageOpOf(node.expression);
        if (operation && isStoreKeyArg(node.arguments[0])) {
          const functionName = enclosingFunctionName(node, sourceFile);
          const stmtText = enclosingStatement(node).getText(sourceFile).replace(/\s+/gu, ' ').trim();
          const callSiteHash = createHash('sha256')
            .update(`${functionName}\0${operation}\0${stmtText}`)
            .digest('hex');
          found.push({ functionName, operation, callSiteHash });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
    return found;
  };

  assert(Array.isArray(ledger.directStoreKeyCallSites) && ledger.directStoreKeyCallSites.length > 0);
  const recorded = ledger.directStoreKeyCallSites.map((entry) => {
    assert(typeof entry.functionName === 'string' && entry.functionName.length > 0);
    assert(OPS.has(entry.operation));
    assert.match(entry.callSiteHash, /^[a-f0-9]{64}$/u);
    return { functionName: entry.functionName, operation: entry.operation, callSiteHash: entry.callSiteHash };
  });
  const keyOf = (site) => `${site.functionName}:${site.operation}:${site.callSiteHash}`;
  assert.equal(new Set(recorded.map(keyOf)).size, recorded.length, 'Ledger entries must be unique');
  assert.equal(ledger.directStoreKeyCallSiteCount, recorded.length);

  const live = extractDirectStoreKeyCallSites(ast);
  observations.directStoreKeyCallSites = live.length;
  assert.deepEqual(
    live.map(keyOf).sort(),
    recorded.map(keyOf).sort(),
    'Every live localStorage.{getItem,setItem,removeItem}(STORE_KEY, ...) call site must match the AST ledger',
  );

  const shiftedAst = ts.createSourceFile('corridor-shifted.js', '\n'.repeat(250) + source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  assert.deepEqual(extractDirectStoreKeyCallSites(shiftedAst), live, 'AST call-site signatures must be invariant to line shifts');

  const injectedAst = ts.createSourceFile(
    'corridor-injected.js',
    `${source}\nfunction syntheticBypassProbe() { localStorage.setItem(STORE_KEY, '{}'); }\n`,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  const recordedKeys = new Set(recorded.map(keyOf));
  const unlisted = extractDirectStoreKeyCallSites(injectedAst).filter((site) => !recordedKeys.has(keyOf(site)));
  assert.equal(unlisted.length, 1);
  assert.equal(unlisted[0].functionName, 'syntheticBypassProbe');
  assert.equal(unlisted[0].operation, 'setItem');
});

const clone = (value) => JSON.parse(JSON.stringify(value));
function freezeJson(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeJson);
    Object.freeze(value);
  }
  return value;
}
function actionContext({ dict = {}, dictionaryIndex = null, rows = [] } = {}) {
  const queued = [];
  const context = vm.createContext({
    S: state({ taken: [], obslog: [], deepWords: {}, readDone: {} }),
    // D23: a core spelling and a cached index row are opt-in; the older captures keep their exact setup
    D: { dict, ...(dictionaryIndex ? { dictionaryIndex, dictionaryBySeq: new Map(rows.map((row) => [String(row[0]), row])) } : {}) },
    NODE_KIND: { word: ['語', 'word'] },
    lookup: () => ({ r: 'うみ', m: ['sea'], seq: 'synthetic-deep-entry' }),
    commitStorePatch: (produce) => new Promise((settle) => queued.push({ produce, settle })),
    // the record-ownership guard every capture crosses first (same model as the
    // write-boundary probe below): an owned, current epoch is writable; nothing else
    recordEpoch: 1, writable: true,
    recordWritable: (epoch) => context.writable && epoch === context.recordEpoch,
    owns,
  });
  const seal = () => {
    for (const key of ['taken', 'deepWords', 'readDone', 'obslog', 'srs', 'revlog', 'stats']) freezeJson(context.S[key]);
  };
  seal();
  vm.runInContext(definitions('readDonePending', 'commitReadDone', 'captureStorePatch', 'commitCapture', 'ownSentenceExample', 'articleEnglish',
    'setOwnRecordValue', 'obsLog', 'srsParamNotePending', 'noteIgnoredSrsParams',
    // D23: the word capture plan and what it reads (the saved answer and the explicit-cue validation)
    'plainRecord', 'nonEmptyString', 'srsKey', 'nonBlankMeanings', 'wordSelection', 'savedAnswerFor', 'wordAnswerIdentity',
    'sameWordIdentity', 'wordStudied', 'wordCardIdentity', 'explicitWordSnapshot', 'wordCapturePlan', 'dictionaryRowBySeq',
    'readerReadingFits', 'readerSummaryFor', 'WRITTEN_GLOSS_INDEX', 'writtenGlosses', 'dictionaryReadingSummaries', 'kataToHira', 'KATA_TO_HIRA_OFFSET',
    // e9bf1eba: the explicit-cue validation names the entry's kana form across scripts (entryKanaIndex)
    'entryKanaIndex', 'kanaReadingKey', 'KANA_VOWEL_ROWS',
    // PR-7 (learner_journey_20261121): explicit review start promotion helper called by captureStorePatch
    'savedItemNeedsStart', 'promoteSavedItem'), context);
  // whether a capture's sentence is the word's own is asked of the dictionary module (wordStandsAt)
  vm.runInContext(corridorDeclarations('modules/dictionary.mjs', ['wordStandsAt']), context);
  return { context, queued, acknowledge(save = true) {
    const next = queued.shift(); assert(next, 'An actual application action queued a save');
    const patch = next.produce(context.S);
    assert(storeApi.validStoreEnvelope(clone(storeApi.storeEnvelope({ ...context.S, ...patch }))), 'Every reducer result satisfies the real learner schema');
    if (save) Object.assign(context.S, clone(patch));
    seal(); next.settle(save);
    return patch;
  } };
}

await verifiedAsync('reader-completion-is-acknowledged-double-input-safe-and-merges-latest', async () => {
  const { context: c, queued, acknowledge } = actionContext();
  let pending = c.commitReadDone('article', 10);
  assert.equal(await c.commitReadDone('article', 11), false);
  assert.equal(queued.length, 1); assert.equal(c.S.readDone.article, undefined);
  acknowledge(false); assert.equal(await pending, false); assert.equal(c.S.readDone.article, undefined);
  pending = c.commitReadDone('article', 12);
  c.S.readDone = freezeJson({ other: 7 });
  acknowledge(); assert.equal(await pending, true); assert.deepEqual(clone(c.S.readDone), { article: 12, other: 7 });
  pending = c.commitReadDone('article', 13); acknowledge(); await pending;
  assert.deepEqual(clone(c.S.readDone), { other: 7 });
  pending = c.commitReadDone('__proto__', 14); acknowledge(); await pending;
  assert(Object.hasOwn(c.S.readDone, '__proto__')); assert.equal(c.S.readDone.__proto__, 14);
});

await verifiedAsync('deep-capture-context-and-promotion-cross-one-acknowledged-boundary', async () => {
  const { context: c, queued, acknowledge } = actionContext();
  c.D.passages = [{ id: 'p', tokens: Array.from('窓の外に海が見える。', (s) => ({ s, b: s, c: s === '海', r: s === '海' ? 'うみ' : '' })) }];
  c.learnerSourceLabel = p => p.id;
  const node = { t: 'word', id: '海', from: { passage: 'p', index: 4 }, ctxScope: 'sent' };
  let pending = c.commitCapture(node, '海', 111);
  assert.equal(queued.length, 1); assert.equal(c.S.taken.length, 0); assert.equal(Object.keys(c.S.deepWords).length, 0);
  acknowledge(false); assert.equal(await pending, false); assert.equal(c.S.taken.length, 0);
  pending = c.commitCapture(node, '海', 112); acknowledge(); assert.equal(await pending, true);
  const taken = c.S.taken[0];
  assert.equal(taken.started, 112); assert.equal(taken.entrySeq, 'synthetic-deep-entry'); assert.equal(taken.cueReading, 'うみ');
  assert.deepEqual(clone(taken.ctx), { p: 'p', i: 4, scope: 'sent' });
  assert.equal(c.S.deepWords['海'].m[0], 'sea'); assert.equal(c.S.deepWords['海'].seq, 'synthetic-deep-entry');
  pending = c.commitCapture(node, '海', 113); acknowledge(); await pending; assert.equal(c.S.taken.length, 1, 'Retaking an existing capture does not duplicate it');
  pending = c.commitCapture({ t: 'word', id: '波', ctxScope: 'sent' }, '波', 114); acknowledge(); await pending;
  assert.equal(Object.hasOwn(c.S.taken[1], 'ctx'), false, 'Context requires real encounter provenance');
  assert.deepEqual(clone(c.S.srs), {}); assert.deepEqual(clone(c.S.revlog), []);
  // the guard itself, exercised: an unwritable record queues nothing
  const before = queued.length;
  c.writable = false; assert.equal(await c.commitCapture(node, '海', 114), false); assert.equal(queued.length, before, 'An unwritable record queues no capture');
  c.writable = true;
});

await verifiedAsync('d23-explicit-core-capture-and-its-answer-cross-one-acknowledged-boundary', async () => {
  // the served index row of 上手 1580400, cells 0–11 (test-word-saved-answer.mjs F0 pins it against the index)
  const row = ['1580400', '上手', 'うわて', 'upper part', ['上手'], ['うわて', 'かみて'],
    ['upper part', 'upper stream', 'upper course of a river', "right side of the stage (audience's or camera's POV)", "stage left (actor's POV)",
      'skillful (in comparisons)', 'dexterity', "over-arm grip on opponent's belt"],
    ['upper part', 'upper stream', 'upper course of a river', 'right side of the stage', 'stage left', 'skillful', 'dexterity',
      "over-arm grip on opponent's belt"], 0, [[0, 0], [0, 0]], [[0, 0], [1, 0], [1, 0], [1, 0], [1, 0], [0, 0], [0, 0], [0, 0]], [0, 0]];
  const source = { pin: '3.6.2+20260803141815', jmdict: { sha256: '1806d2817215ebe7ded997c8dac4831a3335d83ed12f321ac869a97e745d3a5c' } };
  const { context: c, queued, acknowledge } = actionContext({ dict: { 上手: { r: 'じょうず', m: ['skillful'] } }, dictionaryIndex: { source }, rows: [row] });
  const node = { t: 'word', id: '上手', seq: '1580400', reading: 'うわて', matchedGloss: 'upper part' };
  let pending = c.commitCapture(node, '上手', 200);
  assert.equal(queued.length, 1); assert.equal(c.S.taken.length, 0); assert.equal(Object.keys(c.S.deepWords).length, 0);
  acknowledge(false); assert.equal(await pending, false); assert.equal(c.S.taken.length, 0);
  pending = c.commitCapture(node, '上手', 201); const patch = acknowledge(); assert.equal(await pending, true);
  assert.deepEqual(Object.keys(patch).sort(), ['deepWords', 'taken'], 'the row and its answer publish in one write');
  assert.equal(c.S.taken[0].entrySeq, '1580400'); assert.equal(c.S.taken[0].cueReading, 'うわて');
  assert.equal(c.S.deepWords['上手'].m[0], 'upper part'); assert.equal(c.S.deepWords['上手'].selection.head, '上手');
  assert.deepEqual(clone(c.S.srs), {}); assert.deepEqual(clone(c.S.revlog), []);
  // another entry of this spelling (the core record) refuses in the producer and changes no root
  const roots = clone({ taken: c.S.taken, deepWords: c.S.deepWords, srs: c.S.srs, revlog: c.S.revlog });
  assert.throws(() => c.captureStorePatch(c.S, { t: 'word', id: '上手' }, '上手', 202), (error) => error.code === 'word-identity-conflict');
  assert.deepEqual(clone({ taken: c.S.taken, deepWords: c.S.deepWords, srs: c.S.srs, revlog: c.S.revlog }), roots);
});

verified('d23-lawful-legacy-head-src-and-a-selection-snapshot-round-trip-exactly', () => {
  // F07, built from literal JSON (an own "__proto__" is data here, never a prototype setter). The old
  // lawful head:17 and src:'third-party-note' stay opaque bytes; the D23 snapshot carries its
  // validated provenance only inside its versioned selection object.
  const legacy = JSON.parse('{"futureRecord":{"retain":[true,0,null]},' +
    '"taken":[{"t":"word","id":"捲る","label":"捲る","entrySeq":"1257810","cueReading":"めくる","ts":10,"futureTaken":{"note":"keep"}},' +
    '{"t":"word","id":"上手","label":"上手","entrySeq":"1580400","cueReading":"うわて","ts":11,"started":11}],' +
    '"deepWords":{"捲る":{"seq":"1257810","r":"めくる","m":["to turn over"],"head":17,"src":"third-party-note",' +
    '"futureSnapshot":{"retain":true},"__proto__":{"retainOwnData":true}},' +
    '"上手":{"r":"うわて","m":["upper part"],"seq":"1580400","k":["上","手"],"selection":{"v":1,"seq":"1580400","r":"うわて","head":"上手",' +
    '"src":{"release":"3.6.2+20260803141815","archiveSha256":"1806d2817215ebe7ded997c8dac4831a3335d83ed12f321ac869a97e745d3a5c"}}}},' +
    '"lists":{"__proto__":[{"t":"word","id":"捲る","futureListItem":true}],"constructor":[]}}');
  const envelope = { v: 1, ...legacy };
  assert(storeApi.validStoreEnvelope(clone(envelope)), 'a lawful pre-D23 record and a D23 snapshot are accepted as they are');
  storeContext.S = state();
  storeContext.localStorage = storage(JSON.stringify(envelope));
  storeApi.loadStore();
  assert.equal(storeContext.S.storeReadOnly, false);
  const encoded = JSON.parse(JSON.stringify(storeApi.storeEnvelope(storeContext.S)));
  for (const root of ['taken', 'deepWords', 'lists', 'futureRecord']) {
    assert.equal(JSON.stringify(encoded[root]), JSON.stringify(legacy[root]), `${root}: not a byte dropped on the round trip`);
  }
  assert(Object.hasOwn(storeContext.S.deepWords['捲る'], '__proto__'), 'an own __proto__ stays data');
  assert.equal(Object.getPrototypeOf(storeContext.S.deepWords['捲る']).retainOwnData, undefined, 'no prototype was set');
  assert.equal(Object.hasOwn(storeContext.S.taken[0], 'started'), false, 'nothing fabricates a promotion mark');
  assert.equal(storeContext.localStorage.writes, 0);
});

await verifiedAsync('observation-reducers-append-latest-with-no-pre-acknowledgment-publication', async () => {
  const { context: c, queued, acknowledge } = actionContext();
  let pending = c.obsLog('tap', 'word:海', 1, 'article');
  assert.equal(c.S.obslog.length, 0); acknowledge(false); assert.equal(await pending, false); assert.equal(c.S.obslog.length, 0);
  pending = c.obsLog('tap', 'word:海', 1, 'article');
  const second = c.obsLog('reveal', 'word:海', 0); assert.equal(queued.length, 2);
  acknowledge(); await pending; acknowledge(); await second;
  assert.deepEqual(c.S.obslog.map((row) => row[1]), ['tap', 'reveal']);
  assert.deepEqual(clone(c.S.srs), {}); assert.deepEqual(clone(c.S.revlog), []); assert.equal(c.S.taken.length, 0);
});

await verifiedAsync('ignored-params-note-deduplicates-pending-acknowledged-and-rejected-reasons', async () => {
  const { context: c, queued, acknowledge } = actionContext();
  let pending = c.noteIgnoredSrsParams('length');
  assert.strictEqual(c.noteIgnoredSrsParams('length'), pending); assert.equal(queued.length, 1); assert.equal(c.S.obslog.length, 0);
  acknowledge(false); assert.equal(await pending, false); assert.equal(c.S.obslog.length, 0);
  pending = c.noteIgnoredSrsParams('length'); acknowledge(); assert.equal(await pending, true);
  assert.equal(await c.noteIgnoredSrsParams('length'), true); assert.equal(queued.length, 0); assert.equal(c.S.obslog.length, 1);
  const b = c.noteIgnoredSrsParams('bounds'); const a = c.noteIgnoredSrsParams('length');
  assert.equal(queued.length, 2); acknowledge(); await b; acknowledge(); await a;
  assert.deepEqual(c.S.obslog.map((row) => row[3]), ['length', 'bounds', 'length']);
  const rejected = c.noteIgnoredSrsParams('bounds'); const repeated = c.noteIgnoredSrsParams('length');
  acknowledge(false); assert.equal(await rejected, false); acknowledge(); await repeated;
  assert.equal(c.S.obslog.length, 3, 'A failed intervening reason does not create a duplicate of the current reason');
  assert.deepEqual(clone(c.S.srs), {}); assert.equal(c.S.taken.length, 0); assert.equal(c.S.revlog.length, 0);
});

await verifiedAsync('current-commit-wrapper-refuses-unowned-stale-and-unacknowledged-results', async () => {
  let writes = 0; let resolveWrite;
  const context = vm.createContext({ S: state(), recordEpoch: 1, publishedRecord: {}, DEFAULT_LEARNER_RECORD: {},
    recordWritable: (epoch) => context.writable && epoch === context.recordEpoch,
    writable: false, safelySyncStoreAlert: () => {},
    recordFailure: (reason) => { context.failure = reason; },
    recordApp: { write: () => { writes += 1; return new Promise((done) => { resolveWrite = done; }); } },
  });
  vm.runInContext(definitions('commitStorePatch', 'commitStorePatchOutcome', 'PRODUCER_DECLINED', 'canonicalRecordJson', 'plainRecord'), context);
  assert.equal(await context.commitStorePatch({ taken: [] }), false); assert.equal(writes, 0);
  context.writable = true;
  let pending = context.commitStorePatch({ taken: [] }); resolveWrite({ status: 'active', replayUiEffects: false });
  assert.equal(await pending, false, 'A settled document without replay permission is not a UI acknowledgment');
  pending = context.commitStorePatch({ taken: [] }); context.recordEpoch += 1; resolveWrite({ status: 'active', replayUiEffects: true });
  assert.equal(await pending, false, 'A departed record generation cannot replay old UI effects');
  pending = context.commitStorePatch({ taken: [] }); resolveWrite({ status: 'protected', reason: 'synthetic-uncertain' });
  assert.equal(await pending, false); assert.equal(context.failure, 'synthetic-uncertain');
  assert.equal(context.S.taken[0].id, 'old');
});

await verifiedAsync('actual-scheduler-initialization-preserves-pin-and-gates-personal-weights', async () => {
  assert.equal(PIN.enableFuzz, false); assert.equal(PIN.reviewTimePolicyId, 'append-order-monotonic-clamp-v1');
  const init = between('fsrsApi = window.__TSFSRS__', '  } catch (err) {');
  const tuned = { w: PIN.w.map((value, index) => index === 0 ? value + 0.01 : value), source: 'synthetic-personal', basedOnReviews: 50 };
  const schedulerDefinitions = definitions('srsSchedulePolicy', 'buildSrsScheduler',
    'syncSrsScheduler', 'SRS_PRESETS', 'SRS_PRESET_IDS', 'validPreset', 'validRetention', 'finiteNumber',
    'RETENTION_MIN', 'RETENTION_MAX', 'REVIEWS_PER_DAY_MAX');
  for (const fitted of [undefined, tuned, { w: PIN.w.slice(0, 20) }]) {
    const notes = [];
    const context = vm.createContext({ fsrsApi: null, scheduler: null, srsParams: null, srsCustom: null,
      window: { __TSFSRS__: fsrs, __SRS_CORE__: srsCore }, pin: clone(PIN), S: { srsPrefs: fitted === undefined ? {} : { fsrs: clone(fitted) } },
      srsParamsProblem: storeApi.srsParamsProblem, noteIgnoredSrsParams: (reason) => notes.push(reason),
      D: { pin: clone(PIN) },
    });
    vm.runInContext(schedulerDefinitions, context);
    await vm.runInContext('(async () => { ' + init + ' })()', context);
    assert(context.scheduler); assert.equal(context.srsParams.enable_fuzz, false);
    assert.equal(context.srsParams.request_retention, PIN.requestRetention);
    assert.equal(context.srsParams.maximum_interval, PIN.maximumInterval);
    assert.deepEqual(clone(context.srsParams.learning_steps), PIN.learningSteps);
    assert.deepEqual(clone(context.srsParams.relearning_steps), PIN.relearningSteps);
    // card-system slice 1 · a preset's retention and learning steps rebuild the one scheduler in
    // place; the weights (fitted or pinned), fuzz, maximum interval and relearning steps stay
    const weights = clone(context.srsParams.w);
    context.S.srsPrefs = { ...context.S.srsPrefs, preset: 'gentle', retention: 0.85 };
    assert.equal(context.syncSrsScheduler(), true);
    assert.equal(context.srsParams.request_retention, 0.85);
    assert.deepEqual(clone(context.srsParams.learning_steps), ['10m']);
    assert.deepEqual(clone(context.srsParams.w), weights);
    assert.equal(context.srsParams.enable_fuzz, false);
    assert.deepEqual(clone(context.srsParams.relearning_steps), PIN.relearningSteps);
    assert.equal(context.syncSrsScheduler(), false, 'An unchanged policy never rebuilds');
    context.S.srsPrefs = { ...context.S.srsPrefs, preset: 'custom:standard', retention: 0.9 };
    assert.equal(context.syncSrsScheduler(), true);
    assert.equal(context.srsParams.request_retention, 0.9);
    assert.deepEqual(clone(context.srsParams.learning_steps), ['1m', '10m']);
    assert.deepEqual(notes, fitted && fitted !== tuned ? ['length'] : [], 'A rebuild never re-notes ignored weights');
    delete context.S.srsPrefs.preset; delete context.S.srsPrefs.retention;
    context.syncSrsScheduler();
    assert.deepEqual(clone(context.srsParams.w), fitted === tuned ? tuned.w : PIN.w);
    if (fitted === tuned) assert.deepEqual(clone(context.srsCustom), { source: tuned.source, basedOnReviews: 50 });
    else assert.equal(context.srsCustom, null);
    assert.deepEqual(notes, fitted && fitted !== tuned ? ['length'] : []);
    if (fitted) assert.deepEqual(clone(context.S.srsPrefs.fsrs), fitted, 'Ignoring unusable parameters never removes them from the record');
    const now = new Date('2026-09-10T00:00:00Z'); const card = fsrs.createEmptyCard(now);
    assert.deepEqual(clone(context.scheduler.repeat(card, now)), clone(context.scheduler.repeat(card, now)), 'Pinned no-fuzz scheduling replays deterministically');
  }
});

// card-system slice 1 replaced the frozen 20-card sitting: a session serves exactly todayQueue's
// order — the number the button showed — and carries the day's held-back reviews as `deferred`.
verified('standard-review-serves-exactly-today-queue-and-names-the-held-back', () => {
  const pool = Array.from({ length: 8 }, (_, id) => ({ t: 'word', id: String(id) }));
  const calls = [];
  const context = vm.createContext({ S: { view: 'tray' },
    todayQueue: (now, scope) => {
      calls.push(scope);
      const order = scope ? pool.filter((row) => scope.some((item) => item.id === row.id)) : pool.slice(0, 5);
      return { order, held: scope ? 0 : 3 };
    },
    srsKey: (type, id) => type + ':' + id, render: () => {},
    // a DOM focus helper startReview calls after rendering; no scheduling effect
    focusKanjiReadingReview: () => {} });
  vm.runInContext(liftCorridor(source, REVIEW_EXIT_NAMES) + '\n' + definitions('startReview'), context);
  context.startReview(); assert.equal(context.S.review.queue.length, 5); assert.equal(context.S.review.deferred, 3);
  assert.equal(pool.length, 8); assert.equal(context.S.review.declared, null); assert.equal(context.S.view, 'review');
  assert.equal(context.S.review.scope, null); assert.equal(calls[0], null);
  const scope = pool.slice(4, 6);
  context.startReview(scope); assert.deepEqual(Array.from(context.S.review.queue, (row) => row.id), ['4', '5']);
  assert.equal(context.S.review.deferred, 0); assert.equal(context.S.review.scope, scope); assert.equal(calls[1], scope);
  // a click event is not a scope
  context.startReview({ type: 'click' }); assert.equal(calls[2], null);
});

const evidenceDir = resolveCorridorEvidence();
mkdirSync(evidenceDir, { recursive: true });
const report = {
  format: 'kairo-schema-policy-verification', version: 2, status: failures.length ? 'FAIL' : 'PASS', checks: checks.length, checkNames: checks, failures,
  sourceSha256: createHash('sha256').update(source).digest('hex'),
  observations,
  verifierSha256: createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  scope: 'Actual legacy input decoder, schema/hydration, alert behavior, current async action reducers and scheduler policies; controlled acknowledgments are not browser durability evidence',
  coverageMigration: [
    { before: 'Legacy read quarantine, deep known-root validation, reserved maps and future keys', now: 'Retained executed decoder and serialization/hydration round trips; legacy storage is read-only input' },
    { before: 'Synchronous reader/capture/observation writes', now: 'Actual async reducers with frozen roots, delayed acknowledgment, rejection, latest-state merge and duplicate input' },
    { before: 'Scheduler clock, due order, fitted weights and dojo refill', now: 'Retained edge cases plus executed actual scheduler initialization and bounded scoped sessions' },
    { before: 'Synchronous saveStore/writeStore, localStorage live commits, crossing beacons and Drift rollback', now: 'Superseded by mandatory real-storage record-app, record-live and drift-record browser gates' },
    { before: 'Grade/recall/lesson/probe/quiz source regex assertions and synchronous grade fixtures', now: 'Mandatory learning-record browser journeys and frozen queued FSRS/action tests; tutor-quiz-storage native failure cases' },
    { before: 'Historical residual counts and CSS byte identity against an old commit', now: 'Historical counts no longer claim current behavior; explicit alert-layer and sticky safe-area CSS contracts retained' },
  ],
  mandatoryComplementarySuites: ['verify-record-app.mjs', 'verify-record-live.mjs', 'verify-learning-record.mjs', 'verify-drift-record.mjs', 'verify-tutor-quiz-storage.mjs'],
  browserAndDevice: 'NOT_RUN_BY_THIS_SUITE',
};
writeFileSync(resolve(evidenceDir, 'storage-integrity.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (failures.length) process.exitCode = 1;

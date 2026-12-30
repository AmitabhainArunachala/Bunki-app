#!/usr/bin/env node
/**
 * Standalone behavioral parity verifier for `codex/learner-journey-20261121`
 * (12 commits `62abd3542..98e5be2cb`, pinned at
 * `refs/archive/pre-consolidation-202612/learner_journey_20261121`).
 *
 * Every check runs real live code from `prototypes/corridor/` (via the repo's
 * canonical `readAuthoredCorridor` AST/VM lift and direct ESM imports of
 * `guided-session.mjs`, `assessment-learning.mjs`, `assessment-received.mjs`,
 * and `assessment-view.mjs`) without touching any of the 17 live verifier/test
 * files on `next`.
 *
 * Usage:
 *   node prototypes/corridor/tools/verify-learner-journey-parity.mjs [--json] [--corridor <path>]
 */

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import { buildSync } from 'esbuild';
import { readAuthoredCorridor } from './authored-corridor-source.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const JSON_MODE = process.argv.includes('--json');

function resolveTargetPaths(argv) {
  let targetCorridor = resolve(HERE, '..');
  const idx = argv.indexOf('--corridor');
  if (idx >= 0) {
    const raw = argv[idx + 1];
    if (!raw) throw new Error('--corridor requires a directory path');
    const candidate = isAbsolute(raw) ? raw : resolve(process.cwd(), raw);
    targetCorridor = existsSync(resolve(candidate, 'corridor.js'))
      ? candidate
      : resolve(candidate, 'prototypes/corridor');
  }
  const targetRepo = resolve(targetCorridor, '../..');
  return { corridorDir: targetCorridor, repoRoot: targetRepo };
}

const { corridorDir: CORRIDOR_DIR, repoRoot: REPO_ROOT } = resolveTargetPaths(process.argv.slice(2));

const authored = readAuthoredCorridor(CORRIDOR_DIR);
const ast = ts.createSourceFile('corridor-authored.js', authored.source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);

const declMap = new Map();
for (const stmt of ast.statements) {
  if (ts.isFunctionDeclaration(stmt) && stmt.name?.text) {
    declMap.set(stmt.name.text, stmt.getText(ast));
  } else if (ts.isVariableStatement(stmt)) {
    for (const d of stmt.declarationList.declarations) {
      const name = d.name.getText(ast);
      declMap.set(name, stmt.getText(ast));
    }
  }
}

function liftProgram(requiredNames, optionalNames = []) {
  const seenStmts = new Set();
  const pieces = [];
  for (const name of requiredNames) {
    const src = declMap.get(name);
    if (!src) throw new Error(`Required live declaration missing from authored corridor source: ${name}`);
    if (!seenStmts.has(src)) {
      seenStmts.add(src);
      pieces.push(src);
    }
  }
  const presentOptional = [];
  for (const name of optionalNames) {
    const src = declMap.get(name);
    if (src) {
      presentOptional.push(name);
      if (!seenStmts.has(src)) {
        seenStmts.add(src);
        pieces.push(src);
      }
    }
  }
  return { code: pieces.join('\n\n'), presentOptional };
}

/** Minimal synchronous DOM tree for running real corridor render functions in VM. */
function createMiniDom() {
  class MiniElement {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase();
      this.id = '';
      this.className = '';
      this.type = '';
      this.disabled = false;
      this.hidden = false;
      this.tabIndex = -1;
      this.title = '';
      this.value = '';
      this.textContent = '';
      this.dataset = {};
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.listeners = new Map();
      this.style = { setProperty() {}, removeProperty() {} };
      this.isConnected = true;
      this.classList = {
        _set: () => new Set(this.className.split(/\s+/u).filter(Boolean)),
        add: (...cls) => {
          const s = this.classList._set();
          for (const c of cls) if (c) s.add(c);
          this.className = [...s].join(' ');
        },
        remove: (...cls) => {
          const s = this.classList._set();
          for (const c of cls) s.delete(c);
          this.className = [...s].join(' ');
        },
        toggle: (c, force) => {
          const s = this.classList._set();
          const on = force === undefined ? !s.has(c) : !!force;
          if (on) s.add(c);
          else s.delete(c);
          this.className = [...s].join(' ');
          return on;
        },
        contains: (c) => this.classList._set().has(c),
      };
    }
    append(...nodes) {
      for (const n of nodes) {
        if (n == null) continue;
        if (typeof n === 'string') {
          this.textContent += n;
        } else {
          n.parentNode = this;
          this.children.push(n);
        }
      }
    }
    replaceChildren(...nodes) {
      for (const c of this.children) c.parentNode = null;
      this.children = [];
      this.textContent = '';
      this.append(...nodes);
    }
    remove() {
      if (!this.parentNode) return;
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
      this.isConnected = false;
    }
    setAttribute(k, v) {
      this.attrs.set(k, String(v));
      if (k === 'id') this.id = String(v);
    }
    getAttribute(k) {
      if (k === 'id') return this.id || null;
      return this.attrs.has(k) ? this.attrs.get(k) : null;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, []);
      this.listeners.get(type).push(fn);
    }
    async dispatchClick(extra = {}) {
      const fns = this.listeners.get('click') || [];
      const ev = { stopPropagation() {}, preventDefault() {}, detail: 1, target: this, ...extra };
      const results = [];
      for (const fn of fns) results.push(await fn(ev));
      return results;
    }
    focus() {}
    scrollIntoView() {}
    walk(out = []) {
      for (const c of this.children) {
        out.push(c);
        c.walk(out);
      }
      return out;
    }
    matchesSelector(sel) {
      const s = sel.trim();
      if (s.startsWith('#')) return this.id === s.slice(1);
      if (s.startsWith('.')) return this.classList.contains(s.slice(1));
      const attrEq = s.match(/^\[([a-zA-Z0-9_-]+)=["']?([^"'\]]+)["']?\]$/u);
      if (attrEq) {
        const [, rawAttr, val] = attrEq;
        if (rawAttr.startsWith('data-')) {
          const camel = rawAttr.slice(5).replace(/-([a-z])/gu, (_, ch) => ch.toUpperCase());
          return this.dataset[camel] === val;
        }
        return this.getAttribute(rawAttr) === val;
      }
      const attrOnly = s.match(/^\[([a-zA-Z0-9_-]+)\]$/u);
      if (attrOnly) {
        const rawAttr = attrOnly[1];
        if (rawAttr.startsWith('data-')) {
          const camel = rawAttr.slice(5).replace(/-([a-z])/gu, (_, ch) => ch.toUpperCase());
          return Object.hasOwn(this.dataset, camel);
        }
        return this.attrs.has(rawAttr);
      }
      return this.tagName === s.toUpperCase();
    }
    querySelectorAll(selector) {
      const parts = selector.trim().split(/\s+/u);
      const findIn = (root, idx) => {
        const matches = root.walk().filter((n) => n.matchesSelector(parts[idx]));
        if (idx === parts.length - 1) return matches;
        const out = [];
        for (const m of matches) out.push(...findIn(m, idx + 1));
        return out;
      };
      return findIn(this, 0);
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    }
    get innerText() {
      const collect = (node) => [node.textContent, ...node.children.map(collect)].filter(Boolean).join(' ');
      return collect(this).trim();
    }
  }

  const body = new MiniElement('body');
  const doc = {
    body,
    documentElement: new MiniElement('html'),
    activeElement: null,
    createElement: (tag) => new MiniElement(tag),
    createTextNode: (text) => String(text ?? ''),
    getElementById: (id) => body.walk().find((n) => n.id === id) || null,
    querySelector: (sel) => body.querySelector(sel),
    querySelectorAll: (sel) => body.querySelectorAll(sel),
  };

  const el = (tag, cls, text) => {
    const node = new MiniElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = String(text);
    return node;
  };
  const biLabel = (tag, cls, ja, en) => {
    const node = el(tag, cls);
    node.textContent = en || ja;
    return node;
  };
  const withEn = (node, en) => {
    node.append(el('span', 'en-inline', en));
    return node;
  };
  return { MiniElement, doc, el, biLabel, withEn };
}

const DEFAULT_RECORD_BASE = () => ({
  v: 2,
  taken: [],
  srs: {},
  suspended: {},
  revlog: [],
  obslog: [],
  lists: {},
  deepWords: {},
  lessonsDone: {},
  saveMemory: null,
});

function createStoreHarness(seed = {}) {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const record = { ...DEFAULT_RECORD_BASE(), ...clone(seed) };
  const S = { ...clone(record), view: 'shelf', stack: [], probe: null, lessonRun: null, aiReading: null };
  let writes = 0;

  async function commitStorePatch(patch, _appendArchive = []) {
    const proposed = typeof patch === 'function' ? patch(clone(record), { record: clone(record) }) : clone(patch);
    if (!proposed || Object.keys(proposed).length === 0) return true;
    for (const [k, v] of Object.entries(proposed)) {
      record[k] = clone(v);
      S[k] = clone(v);
    }
    writes += 1;
    return true;
  }

  return {
    S,
    record,
    commitStorePatch,
    get writes() {
      return writes;
    },
  };
}

const NODE_KIND_FIXTURE = {
  word: ['語', 'word'],
  kanji: ['字', 'kanji'],
  grammar: ['文法', 'grammar'],
  particle: ['助詞', 'particle'],
  sentence: ['文', 'sentence'],
  question: ['設問', 'question'],
};

const CORE_DICT_FIXTURE = {
  学校: { r: 'がっこう', m: ['school'] },
  町: { r: 'まち', m: ['town'] },
  郊外: { r: 'こうがい', m: ['suburbs'] },
  本: { r: 'ほん', m: ['book'] },
  海: { r: 'うみ', m: ['sea'] },
  散歩: { r: 'さんぽ', m: ['walk'] },
  音楽: { r: 'おんがく', m: ['music'] },
  天気: { r: 'てんき', m: ['weather'] },
  犬: { r: 'いぬ', m: ['dog'] },
  猫: { r: 'ねこ', m: ['cat'] },
  点検: { r: 'てんけん', m: ['inspection'] },
  支障: { r: 'ししょう', m: ['hindrance'] },
  ああ: { r: 'ああ', m: ['ah'] },
  いい: { r: 'いい', m: ['good'] },
  山: { r: 'やま', m: ['mountain'] },
};

function makeCoreSandbox(extra = {}) {
  const D = { dict: CORE_DICT_FIXTURE, kanji: {}, passages: [] };
  const lookup = (w) => D.dict[w] || null;
  const owns = (obj, k) => !!obj && Object.prototype.hasOwnProperty.call(obj, k);
  const srsKey = (t, id) => `${t}:${id}`;
  const finiteNumber = (v) => typeof v === 'number' && Number.isFinite(v);
  const nonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;
  const copyRecordWith = (obj, k, v) => ({ ...(obj || {}), [k]: v });
  const setOwnRecordValue = (obj, k, v) => {
    obj[k] = v;
  };
  const canonicalRecordJson = (v) => JSON.stringify(v);
  const wordCapturePlan = (latest, node) => {
    const existing = (latest.taken || []).find((row) => row.t === 'word' && row.id === node.id);
    if (existing) return { dedupe: true, entrySeq: null, cueReading: null, replaceRow: false, deepWords: null };
    return {
      dedupe: false,
      entrySeq: node.seq || null,
      cueReading: node.reading || null,
      replaceRow: false,
      deepWords: null,
    };
  };
  const wordCaptureState = (node, record) => {
    const rec = record || extra.S;
    return (rec?.taken || []).some((r) => r.t === node.t && r.id === node.id) ? 'taken' : 'take';
  };
  const wordNodeIdentity = (node) => ({ seq: node.seq || null, reading: node.reading || null });
  const wordCardIdentity = (record, id) => {
    const row = (record.taken || []).find((r) => r.t === 'word' && r.id === id);
    return { seq: row?.entrySeq || null, reading: row?.cueReading || null };
  };
  const sameWordIdentity = (a, b) => a?.seq === b?.seq && a?.reading === b?.reading;
  const declineWrite = (reason) => Object.assign(new Error('producer-declined'), { code: 'producer-declined', reason });

  return {
    D,
    lookup,
    owns,
    srsKey,
    finiteNumber,
    nonEmptyString,
    copyRecordWith,
    setOwnRecordValue,
    canonicalRecordJson,
    wordCapturePlan,
    wordCaptureState,
    wordNodeIdentity,
    wordCardIdentity,
    sameWordIdentity,
    declineWrite,
    NODE_KIND: NODE_KIND_FIXTURE,
    DEFAULT_LEARNER_RECORD: DEFAULT_RECORD_BASE(),
    tx: (_ja, en) => en,
    bi: () => true,
    recordEpoch: 1,
    recordWritable: () => true,
    recordReady: () => true,
    recordFailure() {},
    safelySyncStoreAlert() {},
    syncTrayCount() {},
    syncReaderTakeSeal() {},
    refreshWordSaveControls() {},
    showReaderToast() {},
    saySaveNews() {},
    render() {},
    go() {},
    nodeTitle: (n) => n.id,
    sameItem: (node) => (row) => !!row && row.t === node.t && row.id === node.id,
    keptState: (node) => wordCaptureState(node, extra.S),
    wordCaptureHeldText: () => 'held',
    saveNewsQuiet: false,
    personalHost: null,
    window: { scrollTo() {} },
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    JSON,
    Promise,
    Error,
    AbortController,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    ...extra,
  };
}

// ===========================================================================
// Stage assessment ESM modules once (matches verify-assessment-learning.mjs)
// ===========================================================================
const stageDir = mkdtempSync(resolve(tmpdir(), 'bunki-lj-parity-'));
let assessmentModules = null;

async function loadAssessmentModules() {
  if (assessmentModules) return assessmentModules;
  mkdirSync(resolve(stageDir, 'modules'), { recursive: true });
  for (const [entryPoint, outfile] of [
    ['packages/reading/src/index.ts', 'modules/reading-core.mjs'],
    ['packages/feed/src/index.ts', 'modules/feed-core.mjs'],
    ['packages/assessment/src/index.ts', 'modules/assessment-core.mjs'],
    ['scripts/corridor-record-entry.ts', 'modules/record-core.mjs'],
    ['scripts/corridor-learning-entry.ts', 'modules/learning-core.mjs'],
  ]) {
    const built = buildSync({
      absWorkingDir: REPO_ROOT,
      entryPoints: [entryPoint],
      outfile,
      bundle: true,
      platform: 'browser',
      format: 'esm',
      target: ['safari17', 'chrome120'],
      charset: 'utf8',
      minify: true,
      sourcemap: false,
      write: false,
      logLevel: 'silent',
    });
    writeFileSync(resolve(stageDir, outfile), built.outputFiles[0].contents);
  }
  for (const name of [
    'assessment-learning.mjs',
    'assessment-received.mjs',
    'assessment-cloze.mjs',
    'assessment-question-practice.mjs',
    'assessment-v2-controller.mjs',
    'assessment-view.mjs',
    'teacher-context.mjs',
    'sentence-practice.mjs',
    'teacher-drafts.mjs',
    'sentence-drafts.mjs',
    'modules/article-source.mjs',
    'modules/word-examples.mjs',
  ]) {
    writeFileSync(resolve(stageDir, name), readFileSync(resolve(CORRIDOR_DIR, name)));
  }
  const core = await import(pathToFileURL(resolve(stageDir, 'modules/assessment-core.mjs')));
  const recordCore = await import(pathToFileURL(resolve(stageDir, 'modules/record-core.mjs')));
  const controller = await import(pathToFileURL(resolve(stageDir, 'assessment-v2-controller.mjs')));
  const learning = await import(pathToFileURL(resolve(stageDir, 'assessment-learning.mjs')));
  const received = await import(pathToFileURL(resolve(stageDir, 'assessment-received.mjs')));
  const viewSource = readFileSync(resolve(CORRIDOR_DIR, 'assessment-view.mjs'), 'utf8');
  assessmentModules = { core, recordCore, controller, learning, received, viewSource };
  return assessmentModules;
}

// ===========================================================================
// Parity Checks (14 checks spanning all 12 commits of 62abd3542..98e5be2cb)
// ===========================================================================

const CASES = [
  {
    id: 'lj-01-unstarted-capture-rests-retained-schedule',
    commit: '0f0e0d4ddf1ef4eb004393edfd57d9aae3dba5d2',
    title: 'captureStorePatch with explicit unstarted flag omits started and rests retained SRS schedule',
    async run() {
      // A capture with a passage coordinate asks ownSentenceExample whether that sentence is the word's own (4737953a1).
      const { code } = liftProgram(
        ['captureStorePatch'],
        ['savedItemNeedsStart', 'promoteSavedItem', 'ownSentenceExample'],
      );
      const sandbox = makeCoreSandbox();
      const captureStorePatch = vm.runInNewContext(`${code}\ncaptureStorePatch`, sandbox);

      const now = 1755000001000;
      const freshPatch = captureStorePatch(
        DEFAULT_RECORD_BASE(),
        { t: 'word', id: '郊外', from: { passage: 'wikinews:1403', index: 2 } },
        '郊外',
        now,
        null,
        { start: false, promote: false },
      );
      assert.equal(freshPatch.taken.length, 1, 'Fresh unstarted capture creates 1 taken row');
      assert.equal(freshPatch.taken[0].started, undefined, 'Fresh unstarted capture omits started');
      assert.equal(freshPatch.suspended, undefined, 'Fresh unstarted capture creates no suspension');

      const reviewedRecord = {
        ...DEFAULT_RECORD_BASE(),
        srs: { 'word:学校': { due: '2020-01-01T00:00:00.000Z', reps: 1 } },
        revlog: [[1754000000000, 'word:学校', 3]],
      };
      const resavePatch = captureStorePatch(
        reviewedRecord,
        { t: 'word', id: '学校' },
        '学校',
        now,
        null,
        { start: false, promote: false },
      );
      assert.equal(resavePatch.taken.length, 1, 'Re-save restores word into taken');
      assert.equal(resavePatch.taken[0].started, undefined, 'Re-save omits started');
      assert.equal(resavePatch.suspended?.['word:学校'], now, 'Re-save rests retained schedule in suspended');
      assert.equal(resavePatch.srs, undefined, 'Re-save never mutates srs');
      assert.equal(resavePatch.revlog, undefined, 'Re-save never writes revlog');
    },
  },
  {
    id: 'lj-02-tray-start-promotes-unstarted-row',
    commit: '29b355ca94d47e998d023f25dd25d3c657aef78a',
    title: 'Today/lists trayLine offers explicit Start button and promotes unstarted row without writing grades',
    async run() {
      const { code } = liftProgram(
        ['trayLine'],
        ['savedItemNeedsStart', 'promoteSavedItem', 'startSavedItem'],
      );
      const { doc, el } = createMiniDom();
      const item = { t: 'word', id: '町', label: '町', ts: 1755000000000 };
      const harness = createStoreHarness({ taken: [item] });
      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
        document: doc,
        el,
        depthDot: () => el('span', 'depth-dot'),
        isLeech: () => false,
        srsWhen: () => 'saved',
        trayItemPending: new Set(),
        recordViewSurface: () => () => true,
        learningItemNode: (r) => ({ t: r.t, id: r.id }),
        uiIcon: () => el('span', 'icon'),
        openAssessmentQuestionReview() {},
        openSentencePractice() {},
      });
      const trayLine = vm.runInNewContext(`${code}\ntrayLine`, sandbox);
      const line = trayLine(item, new Set(), item);
      const startBtn = line.querySelector('[data-srs-start="word:町"]');
      assert.ok(startBtn, 'Unstarted row renders [data-srs-start="word:町"] Start button');

      await startBtn.dispatchClick();
      assert.equal(harness.record.taken.length, 1, 'Start promotes in place without duplicating row');
      assert.equal(harness.record.taken[0].ts, item.ts, 'Start preserves original capture timestamp');
      assert.ok(Number.isFinite(harness.record.taken[0].started), 'Start sets finite started timestamp');
      assert.deepEqual(harness.record.srs, {}, 'Start writes zero FSRS state');
      assert.deepEqual(harness.record.revlog, [], 'Start writes zero revlog rows');
    },
  },
  {
    id: 'lj-03-reader-save-makes-the-card',
    commit: '0f0e0d4ddf1ef4eb004393edfd57d9aae3dba5d2',
    // M6 (the owner, 2026-11-10: "a tapped word becomes a card in 5 seconds or less") replaced 0f0e0d4dd's unstarted
    // default: a plain Save starts its card at once; the private collection's host still keeps its saves unstarted
    title: 'Plain reader/entry Save (toggleWordSave & keepWord) makes the card at once; a private-host Save stays unstarted',
    async run() {
      const { code, presentOptional } = liftProgram(
        ['captureStorePatch', 'commitCapture', 'toggleTaken', 'toggleWordSave', 'capturePending'],
        [
          'keepWord',
          'keepInFlight',
          'savedItemNeedsStart',
          'promoteSavedItem',
          'captureAddition',
          'undoAddedCapture',
          'restoreRemovedCapture',
          'ownSentenceExample',
        ],
      );
      const node = { t: 'word', id: '郊外', from: { passage: 'wikinews:1403', index: 2 } };
      const privateHost = { personalHost: { allowed: () => true, captureAccess: () => () => true } };

      // 1) Test toggleWordSave (reader / mini / personal save path)
      for (const host of [{}, privateHost]) {
        const h1 = createStoreHarness();
        const s1 = makeCoreSandbox({ S: h1.S, commitStorePatch: h1.commitStorePatch, ...host });
        const { toggleWordSave } = vm.runInNewContext(`${code}\n({ toggleWordSave })`, s1);
        const ok1 = await toggleWordSave(node, '郊外');
        assert.equal(ok1, true, 'toggleWordSave succeeds');
        assert.equal(h1.record.taken.length, 1, 'toggleWordSave saves 1 row');
        if (host.personalHost) {
          assert.equal(h1.record.taken[0].started, undefined,
            `A private-host toggleWordSave must leave started undefined (got ${h1.record.taken[0].started})`);
        } else {
          assert.ok(Number.isFinite(h1.record.taken[0].started),
            `Plain toggleWordSave must start the card (got ${h1.record.taken[0].started})`);
        }
        assert.deepEqual(h1.record.revlog, [], 'Saving writes zero revlog rows');
      }

      // 2) Test keepWord (the one-keep reader/sheet save path, when present on next)
      if (presentOptional.includes('keepWord')) {
        for (const host of [{}, privateHost]) {
          const h2 = createStoreHarness();
          const s2 = makeCoreSandbox({ S: h2.S, commitStorePatch: h2.commitStorePatch, ...host });
          const { keepWord } = vm.runInNewContext(`${code}\n({ keepWord })`, s2);
          const out2 = await keepWord(node, '郊外');
          assert.equal(out2.status, 'created', 'keepWord creates the row');
          if (host.personalHost) {
            assert.equal(h2.record.taken[0].started, undefined,
              `A private-host keepWord must leave started undefined (got ${h2.record.taken[0].started})`);
          } else {
            assert.ok(Number.isFinite(h2.record.taken[0].started),
              `Plain keepWord must start the card (got ${h2.record.taken[0].started})`);
          }
          assert.deepEqual(h2.record.revlog, [], 'Saving writes zero revlog rows');
        }
      }
    },
  },
  {
    id: 'lj-04-reader-separate-save-and-start',
    commit: '29b355ca94d47e998d023f25dd25d3c657aef78a',
    title: 'Explicit Start/Promote upgrades an already-saved unstarted row in place instead of deduping to no-op',
    async run() {
      const { code } = liftProgram(
        ['captureStorePatch'],
        ['savedItemNeedsStart', 'promoteSavedItem'],
      );
      const sandbox = makeCoreSandbox();
      const captureStorePatch = vm.runInNewContext(`${code}\ncaptureStorePatch`, sandbox);

      const savedRow = { t: 'word', id: '町', label: '町', ts: 1755000000100, from: { passage: 'p1', index: 0 } };
      const latest = { ...DEFAULT_RECORD_BASE(), taken: [savedRow] };
      const startNow = 1755000099000;

      const patch = captureStorePatch(
        latest,
        { t: 'word', id: '町' },
        '町',
        startNow,
        null,
        { promote: true, start: true },
      );
      assert.ok(Array.isArray(patch.taken), 'Explicit promotion of an unstarted saved word must emit a taken patch (not {})');
      assert.equal(patch.taken.length, 1, 'Promotion keeps single card identity');
      assert.equal(patch.taken[0].ts, savedRow.ts, 'Promotion preserves original ts');
      assert.equal(patch.taken[0].started, startNow, 'Promotion sets started to explicit start timestamp');
    },
  },
  {
    id: 'lj-05-tutor-cards-require-confirmation',
    commit: 'f5083e2d2d8f1abcda9b295d6a9cc2c81159e75f',
    title: 'Tutor card curation proposes dictionary-verified words and writes zero cards until explicit learner confirm',
    async run() {
      const { code } = liftProgram(
        ['renderAiSetup', 'captureStorePatch', 'commitCapture'],
        [
          'aiCreateCards',
          'tutorCardRequest',
          'dismissTutorCardRequest',
          'ownsTutorCardRequest',
          'refreshTutorCardCuration',
          'tutorCardCandidates',
          'requestTutorCards',
          'confirmTutorCard',
          'renderTutorCardCuration',
        ],
      );
      const { doc, el, biLabel, withEn } = createMiniDom();
      const harness = createStoreHarness({
        taken: [{ t: 'word', id: '天気', label: '天気', ts: 100, started: 100 }],
      });
      harness.S.view = 'ai';

      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
        document: doc,
        el,
        biLabel,
        withEn,
        ROOM_NAMES: { rooms: { ai: ['先生', 'Tutor'] } },
        renderTeacherContexts: () => null,
        renderSentenceTeacherReturn() {},
        aiKey: () => 'stub-key',
        aiTransport: () => ({
          baseUrl: 'https://api.anthropic.com',
          model: 'stub-model',
          key: 'stub-key',
          origin: 'https://api.anthropic.com',
          invalid: false,
          requiresBinding: false,
        }),
        canonicalAiBaseUrl: (u) => u,
        URL,
        aiAsk: async () => '散歩、音楽、天気、ゾロメ語',
        aiChatTurns: () => [],
        aiCurrentContext: () => null,
        renderAiChat() {},
        renderUnavailableTeacherDrafts() {},
        renderLegacyTeacherDrafts() {},
        renderAiDeviceConfig() {},
        renderAiReset() {},
        renderAiArchive() {},
        openAiKeyDialog() {},
        openReading() {},
        openQuiz() {},
        renderTeacherHome() {},
        aiPrefs: () => ({ baseUrl: '', model: '' }),
        aiBaseUrl: () => 'https://api.anthropic.com',
        aiModel: () => 'stub-model',
        AI_DEFAULT_URL: 'https://api.anthropic.com',
        AI_DEFAULT_MODEL: 'stub-model',
        aiModelLabel: () => 'stub',
        hasAiKey: () => true,
        saveAiDeviceConfig: () => true,
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      });

      const { renderAiSetup } = vm.runInNewContext(`${code}\n({ renderAiSetup })`, sandbox);
      const main = el('main');
      doc.body.append(main);
      renderAiSetup(main);

      const askBtn = main.querySelector('#ai-cards-make');
      assert.ok(askBtn, 'AI setup renders #ai-cards-make button');
      await askBtn.dispatchClick();
      await new Promise((r) => setTimeout(r, 10));

      assert.equal(
        harness.record.taken.length,
        1,
        `Asking tutor for cards must NOT auto-mint cards before confirmation (taken=${JSON.stringify(harness.record.taken.map((r) => r.id))})`,
      );
      const confirmBtns = doc.body.querySelectorAll('#ai-card-proposal [data-ai-card-confirm]');
      const proposedWords = confirmBtns.map((b) => b.dataset.aiCardConfirm);
      assert.deepEqual(
        proposedWords,
        ['散歩', '音楽'],
        `Expected dictionary-verified new proposals ['散歩', '音楽'], got ${JSON.stringify(proposedWords)}`,
      );

      const walkBtn = confirmBtns.find((b) => b.dataset.aiCardConfirm === '散歩');
      await walkBtn.dispatchClick();
      await new Promise((r) => setTimeout(r, 10));

      assert.deepEqual(
        harness.record.taken.map((r) => r.id),
        ['天気', '散歩'],
        'Confirming one suggestion adds ONLY that word',
      );
      const walkCard = harness.record.taken.find((r) => r.id === '散歩');
      assert.equal(walkCard.by, 'sensei', 'Confirmed tutor card keeps sensei provenance');
      assert.ok(Number.isFinite(walkCard.started), 'Explicitly confirmed tutor card starts review');
      assert.deepEqual(harness.record.srs, {});
      assert.deepEqual(harness.record.revlog, []);
    },
  },
  {
    id: 'lj-06-tutor-proposal-clears-on-leave-and-recovers',
    commit: 'a56e608bf6af5bdaa34ef0c3dce606a822c76cc7',
    title: 'Leaving AI room cancels/clears in-flight tutor card proposal so returning recovers cleanly with zero stale writes',
    async run() {
      const { code, presentOptional } = liftProgram(
        ['renderAiSetup', 'render'],
        [
          'aiCreateCards',
          'tutorCardRequest',
          'dismissTutorCardRequest',
          'ownsTutorCardRequest',
          'refreshTutorCardCuration',
          'tutorCardCandidates',
          'requestTutorCards',
          'confirmTutorCard',
          'renderTutorCardCuration',
        ],
      );
      assert.ok(
        presentOptional.includes('dismissTutorCardRequest'),
        'corridor.js must implement dismissTutorCardRequest and invoke it when leaving the AI view',
      );

      const renderSrc = declMap.get('render') || '';
      assert.match(
        renderSrc,
        /lastRenderedView\s*===\s*['"]ai['"]\s*&&\s*S\.view\s*!==\s*['"]ai['"][\s\S]*?dismissTutorCardRequest\(\)/u,
        'render() must call dismissTutorCardRequest() when navigating away from S.view === "ai"',
      );

      const { doc, el, biLabel, withEn } = createMiniDom();
      const harness = createStoreHarness();
      harness.S.view = 'ai';
      let capturedSignal = null;
      let resolveAsk;
      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
        document: doc,
        el,
        biLabel,
        withEn,
        ROOM_NAMES: { rooms: { ai: ['先生', 'Tutor'] } },
        renderTeacherContexts: () => null,
        renderSentenceTeacherReturn() {},
        aiKey: () => 'stub-key',
        aiTransport: () => ({
          baseUrl: 'https://api.anthropic.com',
          model: 'stub-model',
          key: 'stub-key',
          origin: 'https://api.anthropic.com',
          invalid: false,
          requiresBinding: false,
        }),
        canonicalAiBaseUrl: (u) => u,
        URL,
        aiAsk: (_sys, _msg, opts = {}) => {
          capturedSignal = opts.signal || null;
          return new Promise((r) => {
            resolveAsk = r;
          });
        },
        aiChatTurns: () => [],
        aiCurrentContext: () => null,
        renderAiChat() {},
        renderUnavailableTeacherDrafts() {},
        renderLegacyTeacherDrafts() {},
        renderAiDeviceConfig() {},
        renderAiReset() {},
        renderAiArchive() {},
        openAiKeyDialog() {},
        openReading() {},
        openQuiz() {},
        renderTeacherHome() {},
        aiPrefs: () => ({ baseUrl: '', model: '' }),
        aiBaseUrl: () => 'https://api.anthropic.com',
        aiModel: () => 'stub-model',
        AI_DEFAULT_URL: 'https://api.anthropic.com',
        AI_DEFAULT_MODEL: 'stub-model',
        aiModelLabel: () => 'stub',
        hasAiKey: () => true,
        saveAiDeviceConfig: () => true,
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      });

      const api = vm.runInNewContext(
        `${code.replace(renderSrc, '')}\n({ renderAiSetup, dismissTutorCardRequest })`,
        sandbox,
      );
      const main = el('main');
      doc.body.append(main);
      api.renderAiSetup(main);
      const askBtn = main.querySelector('#ai-cards-make');
      void askBtn.dispatchClick();
      await new Promise((r) => setTimeout(r, 5));
      assert.ok(capturedSignal, 'requestTutorCards must pass an AbortSignal to aiAsk');

      // Leave AI room
      harness.S.view = 'shelf';
      api.dismissTutorCardRequest();
      assert.equal(capturedSignal.aborted, true, 'Leaving AI room aborts in-flight tutor card request');

      // Late reply arrives after leaving
      resolveAsk('散歩、音楽');
      await new Promise((r) => setTimeout(r, 10));
      assert.equal(harness.record.taken.length, 0, 'Late reply after leaving writes zero cards');

      // Return to AI room
      harness.S.view = 'ai';
      const main2 = el('main');
      doc.body.replaceChildren(main2);
      api.renderAiSetup(main2);
      assert.equal(main2.querySelector('#ai-card-proposal'), null, 'Returning to AI room shows no stale proposal');
      assert.equal(main2.querySelector('#ai-cards-make').disabled, false, 'Retry button is enabled upon return');
    },
  },
  {
    id: 'lj-07-guided-followups-save-without-starting',
    commit: '34beadcd01dcf1bdcb66dadc4b09e66ce9e31157',
    title: 'Guided session automatic follow-ups save to taken without starting review',
    async run() {
      const { code } = liftProgram(
        ['captureStorePatch', 'commitCapture', 'toggleTaken', 'guidedTaken', 'guidedCardInfo', 'guidedHost', 'capturePending'],
        ['savedItemNeedsStart', 'promoteSavedItem', 'startSavedItem'],
      );
      const harness = createStoreHarness();
      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
        guidedCardStatus: (node) =>
          harness.S.taken.some((r) => r.t === node.t && r.id === node.id) ? { state: 'taken' } : { state: 'take' },
        scheduler: null,
        todayQueue: () => ({ order: [] }),
        srsCardKind: () => 'word',
        srsWhen: () => 'saved',
        bi: () => true,
        localStorage: {},
        maintenanceReports: null,
        openSlip() {},
        NOTE_TEXT: {},
        note: () => ({ outerHTML: '' }),
        keepNavigationReturn() {},
        aiKey: () => '',
        startReview() {},
        keepScroll() {},
        placesLayout: () => false,
      });

      const guidedHost = vm.runInNewContext(`${code}\nguidedHost`, sandbox);
      const host = guidedHost();
      const status = await host.deck.add({ t: 'word', id: '点検' }, '点検');
      assert.equal(status, 'added', 'guidedHost().deck.add saves new follow-up');
      assert.equal(harness.record.taken.length, 1);
      assert.equal(
        harness.record.taken[0].started,
        undefined,
        `Automatic guided follow-up must save without started (got started=${harness.record.taken[0].started})`,
      );
      assert.deepEqual(harness.record.srs, {});
      assert.deepEqual(harness.record.revlog, []);
    },
  },
  {
    id: 'lj-08-guided-explicit-start-announces-review-started',
    commit: '79ef0a85db53f9facfb2e397fd1855549a1bf2c3',
    title: 'Guided explicit Start promotes a previously saved unstarted word and announces review started',
    async run() {
      const { code } = liftProgram(
        ['captureStorePatch', 'commitCapture', 'toggleTaken', 'guidedTaken', 'guidedCardInfo', 'guidedHost', 'capturePending'],
        ['savedItemNeedsStart', 'promoteSavedItem', 'startSavedItem'],
      );
      const savedRow = { t: 'word', id: '支障', label: '支障', ts: 1755000000500 };
      const harness = createStoreHarness({ taken: [savedRow] });
      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
        guidedCardStatus: (node) =>
          harness.S.taken.some((r) => r.t === node.t && r.id === node.id) ? { state: 'taken' } : { state: 'take' },
        scheduler: null,
        todayQueue: () => ({ order: [] }),
        srsCardKind: () => 'word',
        srsWhen: () => 'saved',
        bi: () => true,
        localStorage: {},
        maintenanceReports: null,
        openSlip() {},
        NOTE_TEXT: {},
        note: () => ({ outerHTML: '' }),
        keepNavigationReturn() {},
        aiKey: () => '',
        startReview() {},
        keepScroll() {},
        placesLayout: () => false,
      });

      const { guidedCardInfo, guidedHost } = vm.runInNewContext(`${code}\n({ guidedCardInfo, guidedHost })`, sandbox);
      const info = guidedCardInfo([{ t: 'word', id: '支障' }])[0];
      assert.equal(info.taken, true);
      assert.equal(info.startable, true, 'guidedCardInfo must mark an unstarted saved word startable: true');

      const host = guidedHost();
      const status = await host.deck.add({ t: 'word', id: '支障' }, '支障', { promote: true, start: true });
      assert.equal(status, 'started', `Explicit guided Start must return "started" (got ${JSON.stringify(status)})`);
      assert.equal(harness.record.taken.length, 1, 'Explicit guided Start must not duplicate the row');
      assert.equal(harness.record.taken[0].ts, savedRow.ts, 'Explicit guided Start preserves original ts');
      assert.ok(Number.isFinite(harness.record.taken[0].started), 'Explicit guided Start sets finite started');

      const guidedSource = readFileSync(resolve(CORRIDOR_DIR, 'guided-session.mjs'), 'utf8');
      assert.match(
        guidedSource,
        /review started|復習を始めた/u,
        'guided-session.mjs must announce explicit review start ("review started" / "復習を始めた")',
      );
    },
  },
  {
    id: 'lj-09-assessment-followups-saved-unstarted',
    commit: '4fa634416147a09b52092e6511ebf42826ab5ee4',
    title: 'Local & received assessment follow-ups save without starting review and block unstarted question review',
    async run() {
      const { core, controller, learning, received, viewSource } = await loadAssessmentModules();
      const scope = { accountId: 'parity-acct', learnerId: 'parity-learner' };
      const now = Date.parse('2026-11-21T00:00:00Z');
      const rights = core.unknownAssessmentRights();
      const provenance = { kind: 'original-human', authorRef: 'parity-fixture', processRef: null, sources: [] };
      const items = ['word:猫', 'word:犬'].map((subject, idx) =>
        core.createItemVersion({
          format: 'kairo-assessment-item',
          v: 1,
          id: `parity-item-${idx}`,
          provenance,
          rights,
          skill: 'vocabulary',
          task: 'fixture-choice',
          prompt: `テスト ${idx}`,
          translatedInstruction: 'Parity check.',
          rationale: 'Parity fixture.',
          passages: [],
          media: [],
          subjects: [subject],
          response: { kind: 'selected', options: [{ id: 'a', text: '一' }, { id: 'b', text: '二' }], answerOptionId: 'a' },
        }),
      );
      const form = core.createFormVersion({
        format: 'kairo-assessment-form',
        v: 1,
        id: 'parity-form',
        provenance,
        rights,
        title: 'Parity form',
        exam: { family: 'jlpt', track: 'N2' },
        scope: 'short-practice',
        blueprintId: null,
        items,
        passages: [],
        media: [],
        sections: [{ id: 'vocabulary', title: 'Vocabulary', skill: 'vocabulary', itemIds: items.map((i) => i.id) }],
        timingBlocks: [
          {
            id: 'written',
            sectionIds: ['vocabulary'],
            durationMs: 60_000,
            clock: 'elapsed-including-interruptions',
            authority: { kind: 'authoring-rule', ruleId: 'parity-v1' },
          },
        ],
        authoring: { policyVersion: 'parity-v1', countsAre: 'authoring-rules', requirements: [] },
      });

      let library = controller.startAssessmentV2(controller.createAssessmentLibraryV2({ scope }), form, {
        scope,
        attemptId: 'parity-attempt',
        mode: 'timed',
        now,
        clockSessionId: 'parity-clock',
        monotonicMs: 0,
        priorExposure: 'none-reported',
        editorialAtStart: { status: 'ai-reviewed-practice', policyVersion: 'parity-policy', decisionRevisionIds: ['d1'] },
      });
      const step = (ms, action) => {
        library = controller.commandAssessmentV2(library, {
          scope,
          attemptId: library.activeAttemptId,
          expectedRevisionId: controller.selectAssessmentV2(library).attempt.revisionId,
          now: now + ms,
          clockSessionId: 'parity-clock',
          monotonicMs: ms,
          action,
        });
      };
      step(1000, { kind: 'answer', itemId: items[0].id, response: { kind: 'selected', optionId: 'b' } });
      step(2000, { kind: 'submit' });
      const selected = controller.selectAssessmentV2(library);
      const followup = learning.planAssessmentLearning({
        scope,
        form,
        attempt: selected.attempt,
        outcomes: selected.score.items.map((row) => ({
          ...row,
          outcome: row.result,
          flagged: selected.attempt.answers.find((a) => a.item.id === row.itemId).flagged,
        })),
        resolveSubject: (subject) => ({
          t: 'word',
          id: subject.slice(5),
          label: subject.slice(5),
          dictionary: { r: 'ねこ', m: ['cat'] },
        }),
      });

      const baseRecord = { ...DEFAULT_RECORD_BASE(), assessmentLibraryV2: library };
      const patch = learning.applyAssessmentLearning(baseRecord, followup);
      assert.equal(patch.taken.length, 1, 'Local assessment followup adds missed word');
      assert.equal(patch.taken[0].by, 'assessment');
      assert.equal(patch.taken[0].ts, selected.attempt.endedAt);
      assert.equal(
        patch.taken[0].started,
        undefined,
        `applyAssessmentLearning must save follow-ups with started === undefined (got ${patch.taken[0].started})`,
      );

      // Verify received assessment projection does not hardcode started
      const receivedSrc = readFileSync(resolve(CORRIDOR_DIR, 'assessment-received.mjs'), 'utf8');
      assert.equal(typeof received.prepareAssessmentReconciliation, 'function');
      assert.doesNotMatch(
        receivedSrc,
        /taken\.push\(\{[^}]*started:\s*row\.at/u,
        'assessment-received.mjs must not set started: row.at on projected follow-ups',
      );

      // Verify openAssessmentQuestionReview blocks unstarted question rows
      const { code } = liftProgram(['openAssessmentQuestionReview'], ['savedItemNeedsStart']);
      const qRow = { t: 'question', id: 'q-unstarted', label: 'Q1', ts: now };
      const harness = createStoreHarness({ taken: [qRow] });
      harness.S.view = 'tray';
      const qSandbox = makeCoreSandbox({
        S: harness.S,
        srsCore: { servable: () => true },
      });
      const openAssessmentQuestionReview = vm.runInNewContext(`${code}\nopenAssessmentQuestionReview`, qSandbox);
      openAssessmentQuestionReview(qRow);
      assert.notEqual(
        harness.S.view,
        'review',
        'openAssessmentQuestionReview must refuse to open an unstarted question card into review',
      );

      // Verify assessment-view.mjs follow-up copy reflects saved-until-started
      assert.doesNotMatch(
        viewSource,
        /They’ll enter review at your usual pace|復習はいつものペースで始まります/u,
        'assessment-view.mjs must not say assessment follow-ups auto-enter review',
      );
    },
  },
  {
    id: 'lj-10-undo-restores-removed-card-identity-and-state',
    commit: 'f02fef194e056edb788e86e56abfc056665230be',
    title: 'Undo after removing a reviewed card via toggleWordSave restores exact ts, started, entrySeq, and review state',
    async run() {
      const { code } = liftProgram(
        ['captureStorePatch', 'commitCapture', 'toggleTaken', 'toggleWordSave', 'capturePending'],
        ['savedItemNeedsStart', 'promoteSavedItem', 'captureAddition', 'undoAddedCapture', 'restoreRemovedCapture'],
      );
      const original = { t: 'word', id: '本', label: '本', ts: 4, started: 8, entrySeq: '123' };
      const srs = { 'word:本': { reps: 3 } };
      const harness = createStoreHarness({ taken: [original], srs, suspended: {} });
      let lastToastAction = null;
      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
        showReaderToast(_msg, action) {
          lastToastAction = action;
        },
      });

      const toggleWordSave = vm.runInNewContext(`${code}\ntoggleWordSave`, sandbox);
      const removed = await toggleWordSave({ t: 'word', id: '本', seq: '123' }, '本');
      assert.equal(removed, true, 'toggleWordSave removes the card');
      assert.equal(harness.record.taken.length, 0, 'Card removed from taken');
      assert.ok(Array.isArray(lastToastAction) && typeof lastToastAction[1] === 'function', 'Toast provides Undo action');

      await lastToastAction[1]();
      assert.equal(harness.record.taken.length, 1, 'Undo restores 1 card');
      assert.deepEqual(
        harness.record.taken[0],
        original,
        `Undo must restore exact original card identity & started state (got ${JSON.stringify(harness.record.taken[0])})`,
      );
      assert.deepEqual(harness.record.suspended, {}, 'Undo preserves un-paused review eligibility');
      assert.deepEqual(harness.record.srs, srs, 'Undo preserves srs');
    },
  },
  {
    id: 'lj-11-private-host-undo-unstarted-save-zero-debt',
    commit: '61d50e801c8b05ca1cef2e732a13164769f292f3',
    title: 'Private personalHost guard enforces unstarted saves, rested re-saves, exact removal Undo, and pause-free save Undo',
    async run() {
      const { code } = liftProgram(
        ['commitStorePatch', 'srsKey', 'owns'],
        ['commitStorePatchOutcome', 'personalCapturePatchAllowed'],
      );
      const makeHostFixture = (seed = {}) => {
        const clone = (v) => JSON.parse(JSON.stringify(v));
        const state = {
          ...DEFAULT_RECORD_BASE(),
          srs: { original: true },
          revlog: [['original']],
          ...clone(seed),
        };
        let record = clone(state);
        let writes = 0;
        const sandbox = makeCoreSandbox({
          S: state,
          publishedRecord: clone(state),
          personalHost: { allowed: () => true, captureAccess: () => () => true },
          recordApp: {
            async write(producer) {
              const out = producer(clone(record), { record: clone(record) });
              for (const [k, v] of Object.entries(out.patch || {})) {
                record[k] = clone(v);
                state[k] = clone(v);
              }
              writes += 1;
              return { status: 'active', replayUiEffects: true };
            },
          },
        });
        const commit = vm.runInNewContext(`${code}\ncommitStorePatch`, sandbox);
        return {
          commit,
          get record() {
            return record;
          },
          get writes() {
            return writes;
          },
        };
      };

      // (a) Private capture cannot start new or previously saved cards
      const card = { t: 'word', id: '本', ts: 20 };
      const f1 = makeHostFixture();
      assert.equal(
        await f1.commit(() => ({ taken: [{ ...card, started: 21 }] })),
        false,
        'Private capture must reject starting a new card',
      );
      assert.equal(await f1.commit(() => ({ taken: [card] })), true, 'Private capture allows unstarted save');
      assert.equal(
        await f1.commit((latest) => ({ taken: [{ ...latest.taken[0], started: 21 }] })),
        false,
        'Private capture must reject starting a previously saved card',
      );

      // (b) Private re-save of removed reviewed card must rest it while preserving unrelated pauses
      const key = 'word:本';
      const srs = { [key]: { reps: 3 } };
      const f2 = makeHostFixture({ srs, suspended: { 'word:海': 10 } });
      assert.equal(
        await f2.commit(() => ({ taken: [card] })),
        false,
        'Private re-save of reviewed card must not wake retained schedule',
      );
      assert.equal(
        await f2.commit((latest) => ({ taken: [card], suspended: { ...latest.suspended, [key]: card.ts } })),
        true,
        'Private re-save resting the reviewed card while preserving unrelated pauses must succeed',
      );
      assert.deepEqual(f2.record.suspended, { 'word:海': 10, [key]: 20 });

      // (c) Private removal Undo restores exact reviewed capture via restoringCapture
      const reviewedCard = { t: 'word', id: '本', ts: 4, started: 8, entrySeq: '123' };
      const f3 = makeHostFixture({ srs, taken: [reviewedCard] });
      assert.equal(await f3.commit(() => ({ taken: [] })), true);
      assert.equal(
        await f3.commit(() => ({ taken: [{ ...reviewedCard }] }), [], { restoringCapture: reviewedCard }),
        false,
        'restoringCapture rejects cloned/forged object',
      );
      assert.equal(
        await f3.commit(() => ({ taken: [reviewedCard] }), [], { restoringCapture: reviewedCard }),
        true,
        'restoringCapture accepts exact removed capture',
      );

      // (d) Private save Undo removes ONLY the pause added by that exact capture
      const unrelated = { 'word:海': 12 };
      const fBefore = makeHostFixture({ taken: [card], srs, suspended: { ...unrelated, [key]: 19 } });
      assert.equal(
        await fBefore.commit(() => ({ taken: [], suspended: unrelated }), [], { undoingCapture: card }),
        false,
        'Undo must preserve a pause predating the save',
      );
      const fUndo = makeHostFixture({ taken: [card], srs, suspended: { ...unrelated, [key]: 20 } });
      assert.equal(
        await fUndo.commit(() => ({ taken: [], suspended: unrelated })),
        false,
        'Only that capture Undo can lift its pause',
      );
      assert.equal(
        await fUndo.commit(() => ({ taken: [], suspended: unrelated }), [], { undoingCapture: card }),
        true,
        'Exact undoingCapture lifts its own pause leaving zero review debt',
      );
      assert.deepEqual(fUndo.record.taken, []);
      assert.deepEqual(fUndo.record.suspended, unrelated);
    },
  },
  {
    id: 'lj-12-lesson-end-starts-previously-saved-word',
    commit: '899e5d29ba0345c74044692e04ced2191c3791cd',
    title: 'Lesson end screen treats unstarted saved words as startable and promotes them in place on enrollment',
    async run() {
      const { code } = liftProgram(
        ['captureStorePatch', 'commitCapture', 'commitLearningEnrollment', 'learningEnrollmentPending'],
        ['savedItemNeedsStart', 'promoteSavedItem', 'startSavedItem'],
      );
      const savedLessonWord = { t: 'word', id: 'ああ', label: 'ああ', ts: 1755000000000 };
      const harness = createStoreHarness({ taken: [savedLessonWord] });
      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
      });

      const commitLearningEnrollment = vm.runInNewContext(`${code}\ncommitLearningEnrollment`, sandbox);
      const ok = await commitLearningEnrollment('lesson-1', [{ t: 'word', id: 'ああ', from: null }], () => true);
      assert.equal(ok, true, 'commitLearningEnrollment succeeds for saved unstarted word');
      assert.equal(harness.record.taken.length, 1, 'Starting saved word from lesson end keeps 1 row');
      assert.equal(harness.record.taken[0].ts, savedLessonWord.ts, 'Original capture timestamp preserved');
      assert.ok(
        Number.isFinite(harness.record.taken[0].started),
        `Lesson-end enrollment must start the previously saved word (got started=${harness.record.taken[0].started})`,
      );
      assert.deepEqual(harness.record.srs, {});
      assert.deepEqual(harness.record.revlog, []);

      // Also verify renderLessons inDeck excludes unstarted saved rows
      const lessonsSrc = declMap.get('renderLessons') || '';
      assert.doesNotMatch(
        lessonsSrc,
        /const inDeck = new Set\(S\.taken\.map\(/u,
        'renderLessons must not treat unstarted saved words in S.taken as already started inDeck',
      );
    },
  },
  {
    id: 'lj-13-tutor-reading-starts-previously-saved-word',
    commit: '397506371e9aebf902ed106cf3f7c0d9cea77400',
    title: 'Tutor-generated reading offers explicit review Start for previously saved unstarted words',
    async run() {
      const { code } = liftProgram(
        ['captureStorePatch', 'commitCapture', 'renderAiReading'],
        ['savedItemNeedsStart', 'promoteSavedItem', 'startSavedItem'],
      );
      const startedWord = { t: 'word', id: '天気', label: '天気', ts: 100, started: 100 };
      const savedUnstarted = { t: 'word', id: '猫', label: '猫', ts: 200 };
      const harness = createStoreHarness({ taken: [startedWord, savedUnstarted] });
      harness.S.view = 'airead';
      harness.S.aiReadings = [];
      harness.S.aiReading = {
        title: 'テスト',
        text: '犬と猫と天気',
        article: {
          title: 'テスト',
          body: { text: '犬と猫と天気' },
          lineage: { kind: 'original-fiction', references: [] },
        },
        candidates: { wordIds: ['犬', '猫', '天気'] },
        made: [],
        ts: 300,
      };

      const { doc, el, biLabel, withEn } = createMiniDom();
      const saveOneCalls = [];
      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
        document: doc,
        el,
        biLabel,
        withEn,
        ROOM_NAMES: { rooms: { airead: ['読み物', 'Reading'], ai: ['先生', 'Tutor'] } },
        aiKey: () => 'stub-key',
        aiReadingJob: null,
        aiReadingPending: false,
        aiReadingNotice: '',
        aiReadingSegments: (s) => [s],
        generatePersonalReading: async () => {},
        readingStart: () => ['指定なし', 'Not set'],
        readingModule: {
          readingSettings: (x) => x || { interests: [], startingLevel: '', genre: 'explainer', length: 'short', register: 'neutral', challenge: 'comfortable' },
          describeReadingSettings: () => '',
          readingArticleText: (a) => a?.body?.text || '',
        },
        renderAiReadingBody() {},
        enhanceJapaneseProse() {},
        toggleWordSave: async () => true,
        // Capture saveOne calls if renderAiReading uses saveOne
        saveOne(opts) {
          saveOneCalls.push(opts);
          const b = el('button', 'save-one', opts.label || '');
          Object.assign(b.dataset, opts.data || {});
          b.setAttribute('aria-pressed', String(!!opts.saved?.()));
          b.addEventListener('click', () => opts.keep?.());
          return b;
        },
      });

      const renderAiReading = vm.runInNewContext(`${code}\nrenderAiReading`, sandbox);
      const main = el('main');
      doc.body.append(main);
      renderAiReading(main);

      const catBtn = main.querySelector('[data-airead-take="猫"]');
      assert.ok(catBtn, 'Saved unstarted suggestion 猫 must render an explicit action button');

      // Verify 猫 is NOT treated as already started in review (unlike already-started 天気)
      const catOpt = saveOneCalls.find((c) => c.data?.aireadTake === '猫');
      if (catOpt) {
        assert.equal(
          catOpt.saved(),
          false,
          'Saved unstarted word 猫 must NOT be treated as already started in review by renderAiReading',
        );
      } else {
        assert.equal(
          main.querySelector('[data-airead-take="天気"]'),
          null,
          'Already-started word 天気 should not show an add-to-review button',
        );
      }

      await catBtn.dispatchClick();
      await new Promise((r) => setTimeout(r, 10));

      const catRows = harness.record.taken.filter((r) => r.t === 'word' && r.id === '猫');
      assert.equal(catRows.length, 1, 'Starting 猫 preserves single row');
      assert.equal(catRows[0].ts, savedUnstarted.ts, 'Starting 猫 preserves original ts');
      assert.ok(
        Number.isFinite(catRows[0].started),
        `Clicking 猫 in tutor-generated reading must start its saved row (got started=${catRows[0].started})`,
      );
      assert.deepEqual(harness.record.srs, {});
      assert.deepEqual(harness.record.revlog, []);
    },
  },
  {
    id: 'lj-14-reading-check-miss-starts-a-card',
    commit: '98e5be2cbf0d3cdec7b7ac6cfe4fc8ddfd3935a7',
    title: 'Reading-check (renderProbe) miss saves a started word and logs one probe observation with zero FSRS state',
    async run() {
      const { code } = liftProgram(
        ['captureStorePatch', 'renderProbe'],
        ['savedItemNeedsStart', 'promoteSavedItem'],
      );
      const { doc, el, biLabel, withEn } = createMiniDom();
      const harness = createStoreHarness();
      harness.S.view = 'probe';
      harness.S.probe = {
        queue: [{ w: '山', r: 'やま', m: ['mountain'], band: '10', rt: '熟' }],
        ix: 0,
        revealed: true,
        right: 0,
        missed: [],
        minted: 0,
        pending: false,
      };

      const sandbox = makeCoreSandbox({
        S: harness.S,
        commitStorePatch: harness.commitStorePatch,
        document: doc,
        el,
        biLabel,
        withEn,
        D: { dict: CORE_DICT_FIXTURE, kanji: {}, passages: [], exampleBank: new Map() },
        placesLayout: () => false,
        YOMI_RT_LABEL: { 熟: ['熟語', 'compound'] },
        kankenGradeLabel: (b) => String(b),
        findExamples: () => [],
        ensureBankExamples: async () => [],
        probeWordReading: (it) => it.r,
        probeWordGloss: (it) => it.m,
        // no example sentence stands on this face (findExamples above), so nothing is ever matched
        reviewTokenMatcher: () => () => false,
        kanjiProbeItems: () => [],
      });

      const renderProbe = vm.runInNewContext(`${code}\nrenderProbe`, sandbox);
      const main = el('main');
      doc.body.append(main);
      renderProbe(main);

      const missBtn = main.querySelector('[data-probe="wrong"]') || main.querySelector('.g-again');
      assert.ok(missBtn, 'renderProbe renders missed-word button');
      await missBtn.dispatchClick();
      await new Promise((r) => setTimeout(r, 10));

      const captured = harness.record.taken.find((r) => r.t === 'word' && r.id === '山');
      assert.ok(captured, 'Missed reading-check word is saved in taken');
      assert.ok(
        Number.isFinite(captured.started),
        `Reading-check miss must be a card at once (got started=${captured.started})`,
      );
      assert.equal(harness.record.obslog.length, 1, 'Reading-check miss logs one probe observation');
      assert.equal(harness.record.obslog[0][1], 'probe');
      assert.equal(harness.record.obslog[0][2], 'word:山');
      assert.equal(harness.record.obslog[0][3], 1);
      assert.equal(harness.record.obslog[0][4], 1);
      assert.deepEqual(harness.record.srs, {});
      assert.deepEqual(harness.record.revlog, []);
    },
  },
];

// ===========================================================================
// Execute all parity cases
// ===========================================================================
const results = [];
try {
  for (const c of CASES) {
    try {
      await c.run();
      results.push({ id: c.id, commit: c.commit, title: c.title, status: 'pass', detail: null });
    } catch (err) {
      const isAssertion = err instanceof assert.AssertionError;
      results.push({
        id: c.id,
        commit: c.commit,
        title: c.title,
        status: isAssertion ? 'fail' : 'error',
        errorType: isAssertion ? 'AssertionError' : (err?.name || 'Error'),
        detail: err?.message || String(err),
      });
    }
  }
} finally {
  rmSync(stageDir, { recursive: true, force: true });
}

const passed = results.filter((r) => r.status === 'pass').length;
const failed = results.filter((r) => r.status === 'fail').length;
const errored = results.filter((r) => r.status === 'error').length;
const summary = {
  schemaVersion: 1,
  verifier: 'prototypes/corridor/tools/verify-learner-journey-parity.mjs',
  targetCorridor: CORRIDOR_DIR,
  sourceBranch: 'codex/learner-journey-20261121',
  sourceHeadSha: '98e5be2cbf0d3cdec7b7ac6cfe4fc8ddfd3935a7',
  total: results.length,
  passed,
  failed,
  errored,
  skipped: 0,
  results,
};

if (JSON_MODE) {
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} else {
  for (const r of results) {
    const tag = r.status === 'pass' ? 'PASS' : r.status === 'fail' ? 'FAIL' : 'ERROR';
    process.stdout.write(`[${tag}] ${r.id} (${r.commit.slice(0, 9)}) — ${r.title}\n`);
    if (r.detail) process.stdout.write(`       ${r.detail}\n`);
  }
  process.stdout.write(`\nTotal: ${summary.total} | Passed: ${passed} | Failed: ${failed} | Errored: ${errored} | Skipped: 0\n`);
}

process.exit(failed === 0 && errored === 0 ? 0 : 1);

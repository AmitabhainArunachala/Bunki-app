/* global DOMException, process, setTimeout, structuredClone */
// Exercise the mounted child with synthetic projections and the real callbacks.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { renderWordsInboxTabs } from '../prototypes/corridor/modules/word-sheet.mjs';
import {
  createLocalIntentJournal,
  orderNewCardQueue,
  payloadHash,
} from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

class Element {
  dataset = {};
  children = [];
  attrs = new Map();
  events = new Map();
  disabled = false;
  checked = false;
  tabIndex = 0;
  className = '';
  textContent = '';
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
  }
  append(...kids) {
    for (const child of kids) {
      this.children.push(child);
      child.parentElement = this;
    }
  }
  get childElementCount() {
    return this.children.length;
  }
  setAttribute(key, value) {
    this.attrs.set(key, String(value));
  }
  getAttribute(key) {
    return this.attrs.get(key) ?? null;
  }
  focus() {
    this.ownerDocument.activeElement = this;
  }
  addEventListener(type, handler) {
    if (!this.events.has(type)) this.events.set(type, []);
    this.events.get(type).push(handler);
  }
  emit(type, extra = {}) {
    const event = {
      type,
      target: this,
      currentTarget: this,
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {},
      ...extra,
    };
    for (const fn of this.events.get(type) ?? []) fn.call(this, event);
    return event;
  }
  click() {
    if (!this.disabled) this.emit('click');
  }
}
function descend(node) {
  return [node, ...node.children.flatMap(descend)];
}
function mount(opts = {}, overrides = {}, lang = 'en') {
  const doc = { createElement: (tag) => new Element(tag, doc) };
  const container = doc.createElement('main');
  const section = renderWordsInboxTabs(container, opts, {
    tx: (ja, en) => (lang === 'en' ? en : ja),
    ...overrides,
  });
  assert.equal(container.children[0], section);
  assert.equal(section.dataset.wordsInbox, 'true');
  const nodes = descend(section);
  const byClass = (cls) => nodes.filter((n) => n.className.split(/\s+/).includes(cls));
  const byRole = (role) => nodes.filter((n) => n.getAttribute('role') === role);
  return { nodes, byClass, byRole, doc, tabs: byRole('tab'), panel: byRole('tabpanel')[0] };
}
const items = Array.from({ length: 31 }, (_, i) =>
  Object.freeze({
    surface: '語' + i,
    reading: 'ご',
    count: i + 1,
    contextTaskKey: 'test-' + i,
    contextSentence: '例文' + i + '。',
  }),
);
const historicalPreview = { items, distinctSurfaces: items.length };
const preview = { activeTab: 'drafts', historicalPreview };
const obsolete =
  /Reading Encounters|drafts?|grouped into one context|out-of-library|読書の出会い|下書き|1件に整理|未登録語/i;
for (const [lang, labels] of [
  ['ja', ['タップした語', '確認するカード']],
  ['en', ['Words you tapped', 'Cards to check']],
]) {
  test(lang + ' · both tab titles and empty states speak to the reader', () => {
    for (const activeTab of ['encounters', 'drafts']) {
      const { byRole, byClass } = mount({ activeTab }, {}, lang);
      assert.deepEqual(
        byClass('ws-tab-label').map((n) => n.textContent),
        labels,
      );
      const group = byRole('tablist')[0].getAttribute('aria-label');
      assert.ok(group?.trim());
      assert.doesNotMatch(group, obsolete);
      const empty = byClass('ws-inbox-empty')[0].textContent;
      assert.match(empty, lang === 'ja' ? /[ぁ-ん]/u : /[a-z]/i);
      assert.doesNotMatch(empty, obsolete);
    }
  });
  test(lang + ' · historical heading and failed card use plain language and keep Retry', () => {
    const retry = [];
    const { nodes, byClass } = mount(
      { ...preview, drafts: [{ draftId: 'retry1', status: 'failed', word: '山' }] },
      { onRetryDraftJob: (id) => retry.push(id) },
      lang,
    );
    assert.match(byClass('ws-near-subhead')[0].textContent, /31/);
    assert.doesNotMatch(nodes.map((n) => n.textContent).join(' '), obsolete);
    nodes.find((n) => n.dataset.draftRetry).click();
    assert.deepEqual(retry, ['retry1']);
  });
}
for (const [activeTab, index] of [
  ['encounters', 0],
  ['drafts', 1],
]) {
  test(activeTab + ' · tab IDs, roving keyboard stop, active panel relationship and count', () => {
    const { tabs, panel, byClass } = mount({
      ...preview,
      activeTab,
      encounters: [{ surface: '山', count: 3 }],
    });
    assert.deepEqual(
      tabs.map((t) => t.id),
      ['words-tab-encounters', 'words-tab-drafts'],
    );
    assert.deepEqual(
      tabs.map((t) => t.dataset.wordsInboxTab),
      ['encounters', 'drafts'],
    );
    assert.deepEqual(
      byClass('ws-tab-count').map((n) => n.textContent),
      ['1', '31'],
    );
    assert.equal(panel.dataset.wordsInboxPanel, activeTab);
    assert.ok(panel.id);
    assert.equal(panel.getAttribute('aria-labelledby'), tabs[index].id);
    for (const [i, tab] of tabs.entries()) {
      assert.equal(tab.type, 'button');
      assert.equal(tab.getAttribute('aria-controls'), panel.id);
      assert.equal(tab.getAttribute('aria-selected'), String(i === index));
      assert.equal(tab.tabIndex, i === index ? 0 : -1);
    }
  });
  test(activeTab + ' · keyboard navigation focuses the next ID before host remount', () => {
    for (const key of ['ArrowLeft', 'ArrowRight', index ? 'Home' : 'End']) {
      const picks = [];
      const { doc, tabs } = mount(
        { activeTab },
        { onSelectTab: (id) => picks.push([id, doc.activeElement?.id]) },
      );
      const to = tabs[1 - index];
      tabs[index].focus();
      const event = tabs[index].emit('keydown', { key });
      assert.ok(event.defaultPrevented);
      assert.deepEqual(picks, [[to.dataset.wordsInboxTab, to.id]]);
    }
    const picks = [];
    const { tabs } = mount({ activeTab }, { onSelectTab: (id) => picks.push(id) });
    for (const e of [
      { key: 'a' },
      { key: 'Tab' },
      { key: 'ArrowLeft', altKey: true },
      { key: 'Enter' },
      { key: ' ' },
    ]) {
      assert.equal(tabs[index].emit('keydown', e).defaultPrevented, false);
    }
    assert.deepEqual(picks, []);
    tabs[1 - index].click();
    assert.deepEqual(picks, [tabs[1 - index].dataset.wordsInboxTab]);
  });
}

function selections() {
  const requests = [],
    dismissals = [];
  const { nodes, byClass } = mount(preview, {
    onHistoricalRequest: (rows) => requests.push(rows),
    onHistoricalDismiss: (rows) => dismissals.push(rows),
  });
  const button = nodes.find((n) => n.dataset.historicalRequestSelected === 'true');
  const dismiss = nodes.find((n) => n.dataset.historicalDismiss === 'true');
  const boxes = byClass('ws-historical-check');
  const mark = (i, checked) => {
    boxes[i].checked = checked;
    boxes[i].emit('change');
  };
  return { button, dismiss, boxes, requests, dismissals, mark };
}
test('Request has native disabled state from the first empty render through last deselection', () => {
  const { button, mark, requests } = selections();
  assert.equal(button.tagName, 'BUTTON');
  assert.equal(button.type, 'button');
  assert.equal(button.disabled, true);
  mark(1, true);
  assert.equal(button.disabled, false);
  mark(0, true);
  mark(1, false);
  assert.equal(button.disabled, false);
  mark(0, false);
  assert.equal(button.disabled, true);
  assert.deepEqual(requests, []);
});
test('empty synthetic clicks never request a card, including after deselection', () => {
  const { button, mark, requests } = selections();
  button.emit('click');
  mark(0, true);
  mark(0, false);
  button.emit('click');
  assert.deepEqual(requests, []);
});
test('labelled checkboxes select only visible records and preserve their source context', () => {
  const { button, boxes, requests, mark } = selections();
  assert.equal(boxes.length, 30);
  for (const [i, box] of boxes.entries()) {
    assert.equal(box.parentElement.tagName, 'LABEL');
    assert.equal(box.type, 'checkbox');
    assert.equal(box.value, items[i].surface);
    assert.ok(box.parentElement.children.some((n) => n.textContent === items[i].surface));
  }
  mark(3, true);
  mark(29, true);
  mark(3, false);
  mark(29, true);
  mark(0, true);
  assert.deepEqual(requests, []);
  button.click();
  assert.deepEqual(requests, [[items[29], items[0]]]);
  assert.equal(requests[0][0], items[29]);
  assert.equal(requests[0][1], items[0]);
});
test('Dismiss remains independent, includes the undisplayed item, and hides a dismissed preview', () => {
  const { dismiss, requests, dismissals } = selections();
  dismiss.click();
  assert.deepEqual(dismissals, [items.map((i) => i.surface)]);
  assert.deepEqual(requests, []);
  const { byClass } = mount({
    ...preview,
    historicalPreview: { ...historicalPreview, dismissed: true },
  });
  assert.equal(byClass('ws-historical-preview').length, 0);
  assert.equal(byClass('ws-inbox-empty').length, 1);
});
test('real tapped word action keeps original context, reading and invoking button', () => {
  const calls = [];
  const row = {
    id: 'one',
    surface: '山',
    reading: 'やま',
    contextTaskKey: 'origin',
    contextSentence: '山がある。',
    count: 3,
  };
  const { byClass } = mount(
    { encounters: [row] },
    { go: (target, from) => calls.push([target, from.invoker]) },
  );
  const word = byClass('ws-inbox-word-btn')[0];
  word.click();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], word);
  assert.deepEqual(calls[0][0], {
    t: 'word',
    id: row.surface,
    reading: row.reading,
    targetTaskKey: null,
    contextTaskKey: row.contextTaskKey,
    contextSentence: row.contextSentence,
    transferSentence: null,
  });
});
test('projected cards keep ready choices separate from pending and discarded cards', () => {
  const intents = [];
  const drafts = ['ready', 'pending', 'ready'].map((status, i) => ({
    draftId: 'd' + i,
    word: '語',
    taskKey: 't' + i,
    status,
  }));
  const { nodes, byClass } = mount(
    {
      activeTab: 'drafts',
      drafts,
      intentProjection: { drafts: { d2: { disposition: 'discard' } } },
    },
    { onIntentAction: (v) => intents.push(v) },
  );
  assert.deepEqual(
    byClass('ws-tab-count').map((n) => n.textContent),
    ['2'],
  );
  assert.equal(byClass('ws-draft-card').length, 2);
  const choices = nodes.filter((n) => n.dataset.draftDisposition);
  assert.deepEqual(
    choices.map((n) => n.dataset.draftDisposition),
    ['save', 'add-to-study', 'save-and-study-next', 'discard'],
  );
  assert.deepEqual(intents, []);
  choices[0].click();
  assert.deepEqual(intents, [
    { type: 'draft-confirm', draftId: 'd0', taskKey: 't0', disposition: 'save' },
  ]);
});

// A checked card's word reaches Review. Without shared study Review serves only the saved words, so the wish of
// Save, Add to study or Save & study next must follow the reader's one keep, never replace it.
const NEW_IN_WORD_ENTRY = [
  'captureAddition',
  'keepDraftWord',
  'draftKeepToUndo',
  'undoDraftWish',
  'draftWord',
  'pressOn',
];
const LIFTED =
  corridorDeclarations('corridor.js', [
    'createBridgeForScope',
    'canonicalFallbackWordTaskKey',
    'normalizeMatchReading',
    'draftContentHash',
    'undoAddedCapture',
    'startSavedItem',
    'promoteSavedItem',
    'savedItemNeedsStart',
    // Review's own list, as Today and a sitting read it
    'srsDueItems',
    'srsNewCards',
    'srsWordRests',
    'srsDueNow',
  ]) +
  '\n' +
  // the names a build from before this repair lacks are left out, so it fails on what it does
  corridorDeclarations('modules/word-entry.mjs', NEW_IN_WORD_ENTRY, NEW_IN_WORD_ENTRY);
const COMMON = { surface: '図書館', reading: 'としょかん' };
const RARE = { surface: '博士号', reading: 'はくしごう' };
const RARE_ROW = [1474280, '博士号', 'はくしごう'];
const T = 1798300000000;

/** The record's write queue: a producer works on the record as it is when its turn comes, and one that throws writes
 * nothing. `meanwhile` is another window's write that was in the queue first. `write` is the disk under it. */
function recordQueue(S, write = () => {}) {
  const queue = {
    meanwhile: null,
    commitStorePatch: async (patch) => {
      const first = queue.meanwhile;
      queue.meanwhile = null;
      await null;
      first?.();
      try {
        const next = patch(S);
        await write();
        Object.assign(S, next);
        return true;
      } catch {
        return false;
      }
    },
  };
  return queue;
}

async function bridgeWith({
  word = COMMON,
  answer,
  taken = [],
  srs = {},
  adapter = null,
  rows = [RARE_ROW],
  personalHost = null,
  // the app opened again on what an earlier window left behind
  after = null,
} = {}) {
  const values = new Map(after?.values);
  // `full` is the journal's write that fails, counted from now, as on a full disk; `left` counts the writes, the record's and the
  // journal's, that still happen before the window is closed: the next one never lands and never answers
  const disk = { full: 0, left: Infinity };
  const closed = () => (disk.left > 0 ? void (disk.left -= 1) : new Promise(() => {}));
  const journal = createLocalIntentJournal({
    storage: {
      getItem: (k) => values.get(k) ?? null,
      setItem: (k, v) => {
        if (disk.full && --disk.full === 0) {
          throw new DOMException('full', 'QuotaExceededError');
        }
        const never = closed();
        if (!never) values.set(k, String(v));
        return never;
      },
      removeItem: (k) => values.delete(k),
    },
    locks: null,
    learner: 'words-inbox-test',
    installId: 'test-device',
    now: () => T + 1000,
  });
  const S = after ? structuredClone(after.S) : { taken: [...taken], srs, suspended: {}, stats: {} };
  const queue = recordQueue(S, closed);
  const asked = [];
  const around = {
    S,
    D: { dict: { 図書館: { r: 'としょかん', m: ['library'] } } },
    CORRIDOR_ENCOUNTERS_STORAGE_PREFIX: 'test-captures:',
    activeDraftJobs: new Map(),
    studyEngine: { payloadHash, orderNewCardQueue },
    getBridgeStorageHandle: () => null,
    assertSharedHostActive: () => {},
    refreshBridgeUiSurfaces: () => {},
    refreshWordSaveControls: () => {},
    readAdapterCatalogEntries: () => [],
    isReplicaTaskKey: () => false,
    resolveTargetTaskKeyFor: () => null,
    kanaReadingKey: (kana) => kana,
    nonEmptyString: (value) => typeof value === 'string' && value !== '',
    tx: (_ja, en) => en,
    srsKey: (type, id) => `${type}:${id}`,
    canonicalRecordJson: JSON.stringify,
    srsCore: null,
    srsNewPerDay: () => 20,
    studyDayKey: () => '2026-12-28',
    finiteNumber: Number.isFinite,
    standaloneNewCardIntents: () => journal.readProjection(),
    wordSaveFacts: ({ b, seq, r }) => ({
      node: { t: 'word', id: b, ...(seq ? { seq, reading: r } : {}) },
    }),
    wordCaptureHeldText: () => 'A card for another entry is here.',
    ensureDictionaryRowsForForm: async () => rows,
    dictionaryRowsReadAs: (_form, reading) => rows.filter((row) => row[2] === reading),
    dictionaryAnsweredForm: () => rows.length > 0,
    personalHost,
    // the reader's one keep: what it was asked for, and the row it writes
    keepWord: async (node, label) => {
      asked.push({
        node: { ...node },
        wishes: journal.readEntries().filter((e) => e.type === 'draft-confirm').length,
      });
      const key = `word:${node.id}`;
      if (answer) return { status: answer, key };
      if (S.taken.some((row) => row.id === node.id)) return { status: 'already-kept', key };
      // the private collection keeps its saves unstarted
      const item = {
        t: 'word',
        id: node.id,
        label,
        ts: T,
        ...(personalHost ? {} : { started: T }),
      };
      await closed();
      S.taken = [...S.taken, item];
      const schedule = S.srs[key] ?? null;
      return { status: 'created', key, addition: { item, paused: false, answer: null, schedule } };
    },
    commitStorePatch: queue.commitStorePatch,
    journal,
    adapter,
  };
  const { bridge, due } = vm.compileFunction(
    `${LIFTED}
    return { bridge: createBridgeForScope({ scopeKey: 'test', adapter, intentJournal: journal }), due: srsDueItems };`,
    Object.keys(around),
  )(...Object.values(around));
  const draftId = 'draft:test';
  if (!after) {
    await journal.updateDraftAsync(draftId, {
      draftId,
      word: word.surface,
      ...word,
      status: 'ready',
    });
  }
  const act = (action) => bridge.dispatchIntentAction(action);
  // the button names the card it stands on, or the word and its reading where there is none (renderStickyWordFooter)
  const taskKey = taken.length ? `word:${word.surface}` : `word:${word.surface}|${word.reading}`;
  const confirm = (disposition, id = draftId) =>
    act({ type: 'draft-confirm', draftId: id, disposition, taskKey });
  /** another card to check for the same word, from another sentence */
  const another = (id = 'draft:other') =>
    journal
      .updateDraftAsync(id, { draftId: id, word: word.surface, ...word, status: 'ready' })
      .then(() => id);
  const wishes = () =>
    journal
      .readEntries()
      .filter((entry) => entry.type === 'draft-confirm')
      .map((entry) => entry.data);
  const review = () => due(new Date(T)).map((row) => `word:${row.id}`);
  const undo = (wish) => act({ type: 'undo', targetCmdId: wish.cmdId });
  // what the card to check says of itself: the wish that holds, or nothing
  const said = () => journal.readProjection().drafts[draftId] ?? null;
  return {
    S,
    asked,
    act,
    another,
    confirm,
    undo,
    said,
    wishes,
    review,
    journal,
    queue,
    disk,
    values,
  };
}

for (const [kind, word] of [
  ['a common word', COMMON],
  ['a rare word', RARE],
]) {
  for (const disposition of ['save', 'add-to-study', 'save-and-study-next']) {
    test(`${disposition} on the checked card of ${kind} keeps the word first, and it comes up in Review`, async () => {
      const { S, asked, confirm, wishes, review } = await bridgeWith({ word });
      await confirm(disposition);
      assert.deepEqual(review(), [`word:${word.surface}`]);
      assert.deepEqual(
        S.taken.map((row) => row.id),
        [word.surface],
      );
      assert.deepEqual(asked, [
        {
          node: {
            t: 'word',
            id: word.surface,
            ...(word === RARE ? { reading: word.reading, seq: String(RARE_ROW[0]) } : {}),
          },
          wishes: 0,
        },
      ]);
      assert.deepEqual(
        wishes().map((wish) => [wish.disposition, wish.taskKey]),
        [[disposition, disposition === 'save' ? null : `word:${word.surface}`]],
      );
    });
  }
}

for (const [answer, why] of [
  ['held', 'A card for another entry is here.'],
  ['failed', ''],
]) {
  test(`a word that was not kept (${answer}) is not written as added, and the reason is told`, async () => {
    for (const disposition of ['save', 'add-to-study', 'save-and-study-next']) {
      const { S, confirm, wishes } = await bridgeWith({ word: RARE, answer });
      await assert.rejects(
        confirm(disposition),
        (error) => error.message === 'draft-word-not-kept' && error.say === why,
      );
      assert.deepEqual(wishes(), []);
      assert.deepEqual(S.taken, []);
    }
  });
}

test('a rare word is not kept without its meaning while the dictionary has not answered', async () => {
  const { asked, confirm, wishes } = await bridgeWith({ word: RARE, rows: [] });
  await assert.rejects(confirm('add-to-study'), /draft-word-not-kept/);
  assert.deepEqual([asked, wishes()], [[], []]);
});

test('a word kept before keeps its dates, its start and its schedule; its Undo leaves the card', async () => {
  const kept = { t: 'word', id: '図書館', label: '図書館', ts: 5, started: 7 };
  const srs = { 'word:図書館': { state: 2, due: '2027-01-09T00:00:00.000Z' } };
  for (const disposition of ['save', 'add-to-study', 'save-and-study-next']) {
    const { S, act, confirm, wishes } = await bridgeWith({
      taken: [kept],
      srs: { ...srs },
    });
    const wish = await confirm(disposition);
    assert.equal(wishes().length, 1);
    await act({ type: 'undo', targetCmdId: wish.cmdId });
    assert.deepEqual(S.taken, [kept]);
    assert.deepEqual(S.srs, srs);
  }
});

for (const [state, srs] of [
  ['waiting for its first answer', null],
  ['with answers and a date', { state: 2, reps: 4, due: '2026-12-26T00:00:00.000Z' }],
]) {
  test(`Save or Discard on a card to check leaves a word that was kept before (${state}) in Review, the same card with the same dates`, async () => {
    const kept = { t: 'word', id: '図書館', label: '図書館', ts: 5, started: 7 };
    const schedule = srs ? { 'word:図書館': srs } : {};
    for (const disposition of ['save', 'discard']) {
      const { S, confirm, review } = await bridgeWith({ taken: [kept], srs: { ...schedule } });
      assert.deepEqual(review(), ['word:図書館']);
      await confirm(disposition);
      assert.deepEqual(review(), ['word:図書館'], disposition);
      assert.deepEqual([S.taken, S.srs], [[kept], schedule]);
    }
  });
}

const started = (S) => S.taken.map((row) => Number.isFinite(row.started));
const ANSWERED = { state: 1, due: '2026-12-28T00:00:00.000Z' };

test('Add to study starts a word that was saved long ago and never started; Undo takes the start back', async () => {
  const saved = { t: 'word', id: '図書館', ts: 5 };
  const { S, act, confirm, review } = await bridgeWith({ taken: [saved] });
  assert.deepEqual(review(), []);
  const wish = await confirm('add-to-study');
  assert.deepEqual([review(), started(S), S.taken[0].ts], [['word:図書館'], [true], 5]);
  await act({ type: 'undo', targetCmdId: wish.cmdId });
  assert.deepEqual([S.taken, review()], [[saved], []]);

  const other = await bridgeWith({ taken: [saved] });
  const answered = await other.confirm('add-to-study');
  other.S.srs['word:図書館'] = ANSWERED;
  await other.act({ type: 'undo', targetCmdId: answered.cmdId });
  assert.deepEqual(started(other.S), [true]);
});

test('Save & study next puts such a word first by its wish alone: its row is not touched, and Undo takes it out again', async () => {
  const taken = [
    { t: 'word', id: '本', ts: 4, started: 4 },
    { t: 'word', id: '図書館', ts: 5 },
  ];
  const { S, act, confirm, review } = await bridgeWith({ taken });
  const wish = await confirm('save-and-study-next');
  assert.deepEqual([review(), S.taken], [['word:図書館', 'word:本'], taken]);
  await act({ type: 'undo', targetCmdId: wish.cmdId });
  assert.deepEqual([review(), S.taken], [['word:本'], taken]);
});

test('Add to study in a private collection keeps the word unstarted, as every save there, and writes the wish', async () => {
  const { S, confirm, wishes } = await bridgeWith({ personalHost: {} });
  await confirm('add-to-study');
  assert.deepEqual([started(S), wishes().length], [[false], 1]);
});

for (const [what, taken] of [
  ['the card it made', []],
  ['the start it gave', [{ t: 'word', id: '図書館', ts: 5 }]],
]) {
  test(`an answer that lands before the write of Undo keeps ${what}; pressed again, Undo takes back the wish alone`, async () => {
    const { S, act, confirm, journal, queue } = await bridgeWith({ taken });
    const wish = await confirm('add-to-study');
    const kept = S.taken.map((row) => ({ ...row }));
    queue.meanwhile = () => {
      S.srs['word:図書館'] = ANSWERED;
    };
    const undo = () => act({ type: 'undo', targetCmdId: wish.cmdId });
    const drafts = () => Object.keys(journal.readProjection().drafts);
    await assert.rejects(undo(), /card-not-taken-back/u);
    assert.deepEqual([S.taken, S.srs, drafts().length], [kept, { 'word:図書館': ANSWERED }, 1]);
    await undo();
    assert.deepEqual([S.taken, S.srs, drafts().length], [kept, { 'word:図書館': ANSWERED }, 0]);
  });
}

for (const [what, change] of [
  ['started it first', { started: 12345 }],
  ['put a note on it', { note: 'other' }],
]) {
  test(`another window that ${what} loses nothing when the start of Add to study is undone`, async () => {
    const saved = { t: 'word', id: '図書館', ts: 5 };
    const { S, act, confirm, queue } = await bridgeWith({ taken: [saved] });
    queue.meanwhile = () => {
      S.taken = [{ ...S.taken[0], ...change }];
    };
    const wish = await confirm('add-to-study');
    assert.deepEqual(started(S), [true]);
    await act({ type: 'undo', targetCmdId: wish.cmdId });
    assert.deepEqual(S.taken, [{ ...saved, ...change }]);
  });
}

test('Undo of the wish takes back the card it made, and leaves one that was answered since', async () => {
  const first = await bridgeWith();
  const wish = await first.confirm('add-to-study');
  await first.act({ type: 'undo', targetCmdId: wish.cmdId });
  assert.deepEqual([first.S.taken, first.review()], [[], []]);

  const second = await bridgeWith();
  const answered = await second.confirm('add-to-study');
  second.S.srs['word:図書館'] = ANSWERED;
  await second.act({ type: 'undo', targetCmdId: answered.cmdId });
  assert.equal(second.S.taken.length, 1);
});

test('a second wish from a view that is out of date is refused, and the first one keeps its card and its Undo', async () => {
  for (const again of ['save', 'add-to-study', 'save-and-study-next', 'discard']) {
    const { confirm, undo, said, wishes, review } = await bridgeWith();
    const first = await confirm('save');
    const second = await confirm(again);
    if (second) await undo(second);
    assert.deepEqual(review(), ['word:図書館'], again);
    assert.deepEqual([second, wishes().length, said()?.cmdId], [null, 1, first.cmdId]);
    await undo(first);
    assert.deepEqual([review(), said()], [[], null]);
  }
});

test('two presses at once are one wish, and its Undo takes the card back', async () => {
  const { confirm, undo, wishes, review } = await bridgeWith();
  const pressed = await Promise.all([confirm('save'), confirm('add-to-study')]);
  assert.equal(wishes().length, 1);
  await undo(pressed.find(Boolean));
  assert.deepEqual(review(), []);
});

test('a Save pressed while Undo is still at work leaves no wish without its card', async () => {
  for (let wait = 0; wait < 20; wait += 1) {
    const { confirm, undo, said, review } = await bridgeWith();
    const first = await confirm('save');
    const undoing = undo(first);
    for (let i = 0; i < wait; i += 1) await null;
    await confirm('add-to-study');
    await undoing;
    assert.equal(!!said(), review().length > 0, `after ${wait} turns`);
    if (!said()) await confirm('save');
    assert.deepEqual(review(), ['word:図書館']);
  }
});

test('two wishes for one card, as an older window left them: the card goes only with the last of them', async () => {
  const { confirm, undo, review, journal } = await bridgeWith();
  const first = await confirm('save');
  const { draftId, contentHash } = first.data;
  const data = { draftId, disposition: 'add-to-study', taskKey: 'word:図書館', contentHash };
  const second = await journal.appendAsync('draft-confirm', data);
  await undo(second);
  assert.deepEqual(review(), ['word:図書館']);
  await undo(first);
  assert.deepEqual(review(), []);
});

for (const order of [
  [0, 1],
  [1, 0],
]) {
  test(`two cards to check for one word, undone ${order.join(' then ')}: the word goes only with the last wish`, async () => {
    for (const disposition of ['save', 'add-to-study', 'save-and-study-next']) {
      const { another, confirm, undo, review } = await bridgeWith();
      const other = await another();
      const wishes = [await confirm('save'), await confirm(disposition, other)];
      await undo(wishes[order[0]]);
      assert.deepEqual(review(), ['word:図書館'], disposition);
      await undo(wishes[order[1]]);
      assert.deepEqual(review(), [], disposition);
    }
  });
}

test('a discarded card to check for the same word holds nothing, and an answered word stays', async () => {
  const { S, another, confirm, undo, review } = await bridgeWith();
  const first = await confirm('save');
  await confirm('discard', await another());
  await undo(first);
  assert.deepEqual(review(), []);

  const next = await bridgeWith();
  const wishes = [await next.confirm('save'), await next.confirm('save', await next.another())];
  next.S.srs['word:図書館'] = ANSWERED;
  for (const wish of wishes) await next.undo(wish);
  assert.equal(next.S.taken.length, 1);
  assert.deepEqual(S.taken, []);
});

test('what a wish kept that was undone long ago takes no word that a later wish found there', async () => {
  const { S, another, confirm, undo, review } = await bridgeWith();
  const first = await confirm('save');
  // answered before the Undo, so the word stayed; then the answer itself was taken back
  S.srs['word:図書館'] = ANSWERED;
  await undo(first);
  delete S.srs['word:図書館'];
  assert.deepEqual(review(), ['word:図書館']);
  await undo(await confirm('save', await another()));
  assert.deepEqual(review(), ['word:図書館']);
});

test('presses on two cards for one word, one right after the other, both count', async () => {
  const { another, confirm, undo, review } = await bridgeWith();
  const other = await another();
  const wishes = await Promise.all([confirm('save'), confirm('add-to-study', other)]);
  assert.equal(wishes.filter(Boolean).length, 2);
  await Promise.all(wishes.map(undo));
  assert.deepEqual(review(), []);
});

test('a Save on a second card for the word while Undo of the first is at work leaves no wish without its card', async () => {
  for (let wait = 0; wait < 20; wait += 1) {
    const { another, confirm, undo, review, journal } = await bridgeWith();
    const other = await another();
    const undoing = undo(await confirm('save'));
    for (let i = 0; i < wait; i += 1) await null;
    await confirm('add-to-study', other);
    await undoing;
    const holds = Object.keys(journal.readProjection().drafts).length > 0;
    assert.equal(holds, review().length > 0, `after ${wait} turns`);
  }
});

const SAVED = [{ t: 'word', id: '図書館', ts: 5 }];
test('a full disk at Undo changes nothing; pressed again, here or in a new window, it takes back the wish and what it kept', async () => {
  for (const taken of [[], SAVED]) {
    for (const reload of [false, true]) {
      const here = await bridgeWith({ taken });
      const wish = await here.confirm('add-to-study');
      const kept = structuredClone(here.S.taken);
      here.disk.full = 1;
      await assert.rejects(here.undo(wish), /full/u);
      assert.deepEqual([here.S.taken, here.said()?.cmdId], [kept, wish.cmdId]);
      const next = reload ? await bridgeWith({ taken, after: here }) : here;
      assert.deepEqual([next.review(), next.said()?.cmdId], [['word:図書館'], wish.cmdId]);
      await next.undo(wish);
      assert.deepEqual([next.S.taken, next.said()], [taken, null]);
    }
  }
});

const settle = () => new Promise((done) => setTimeout(done, 5));
test('a window closed between any two writes of Undo never leaves a wish without its card, and Undo can be finished', async () => {
  for (const taken of [[], SAVED]) {
    for (let writes = 0; writes < 5; writes += 1) {
      const here = await bridgeWith({ taken });
      const wish = await here.confirm('add-to-study');
      here.disk.left = writes;
      void here.undo(wish);
      await settle();
      const reopen = () => bridgeWith({ taken, after: here });
      const seen = await reopen();
      if (seen.said()) assert.deepEqual(seen.review(), ['word:図書館'], `after ${writes} writes`);
      await seen.undo(wish);
      assert.deepEqual([seen.S.taken, seen.said()], [taken, null], `after ${writes} writes`);
      assert.equal(seen.journal.readEntries().filter((e) => e.type === 'undo').length, 1);
      // or by the buttons the card shows then: Save, and its Undo
      const pressed = await reopen();
      const shown = pressed.said() ?? (await pressed.confirm('add-to-study'));
      assert.deepEqual(pressed.review(), ['word:図書館']);
      await pressed.undo(shown);
      assert.deepEqual([pressed.S.taken, pressed.said()], [taken, null]);
    }
  }
});

test('Undo that is cut off before it reached the card leaves a card that is answered since', async () => {
  const here = await bridgeWith();
  const wish = await here.confirm('save');
  here.disk.left = 2;
  void here.undo(wish);
  await settle();
  const next = await bridgeWith({ after: here });
  next.S.srs['word:図書館'] = ANSWERED;
  await next.undo(wish);
  assert.deepEqual([next.S.taken.length, next.S.srs], [1, { 'word:図書館': ANSWERED }]);
});

test('a full disk at either write of Save keeps the word; pressed again it is one card and one wish, and Undo takes it back', async () => {
  for (const taken of [[], SAVED]) {
    for (const at of [1, 2]) {
      const { S, confirm, undo, said, wishes, review, disk } = await bridgeWith({ taken });
      disk.full = at;
      await assert.rejects(confirm('add-to-study'), /full/u);
      assert.deepEqual([review(), said()], [['word:図書館'], null], `write ${at}`);
      const wish = await confirm('add-to-study');
      assert.deepEqual([review(), S.taken.length, wishes().length], [['word:図書館'], 1, 1]);
      await undo(wish);
      assert.deepEqual([S.taken, said()], [taken, null], `write ${at}`);
    }
  }
});

test('a window closed between any two writes of Save loses no card: pressed again there is one card and one wish', async () => {
  for (let writes = 0; writes < 4; writes += 1) {
    const here = await bridgeWith();
    here.disk.left = writes;
    void here.confirm('save');
    await settle();
    const next = await bridgeWith({ after: here });
    if (next.said()) assert.deepEqual(next.review(), ['word:図書館']);
    await next.confirm('save');
    const { S, said, wishes, review } = next;
    assert.deepEqual([review(), S.taken.length, wishes().length], [['word:図書館'], 1, 1]);
    await next.undo(said());
    // closed before the journal knew whose card it was: Undo takes back the wish alone, and the card stays
    assert.deepEqual(
      [S.taken.length, said()],
      [writes === 1 ? 1 : 0, null],
      `after ${writes} writes`,
    );
  }
});

test('with shared study the card is still made in its record, and Review’s own keep is not asked', async () => {
  const made = [];
  const taskKey = JSON.stringify(['note', 'vocabulary.read.v1', 'passage']);
  const adapter = {
    backend: { createManualCard: async (fields) => (made.push(fields.word), { taskKey }) },
  };
  const { S, asked, confirm, wishes } = await bridgeWith({ word: RARE, adapter });
  await confirm('add-to-study');
  assert.deepEqual([made, asked, S.taken], [['博士号'], [], []]);
  assert.deepEqual(
    wishes().map((wish) => wish.taskKey),
    [taskKey],
  );
});

// The Undo of an ordinary Save goes through the same write (undoAddedCapture), whatever door the Save had.
const SAVES =
  corridorDeclarations('corridor.js', [
    'undoAddedCapture',
    'keepWord',
    'saveWord',
    'refreshSavedCounts',
    'toggleWordSave',
    'keepStudyRoomWord',
  ]) +
  '\n' +
  corridorDeclarations('modules/word-entry.mjs', ['captureAddition'], ['captureAddition']);

function savesWith({ srs = {} } = {}) {
  const S = { taken: [], srs, suspended: {}, deepWords: {}, stack: [] };
  const queue = recordQueue(S);
  const node = { t: 'word', id: '図書館' };
  const news = [];
  const state = () => (S.taken.length ? 'taken' : 'free');
  const commitCapture = (_node, label, _now, options) =>
    queue.commitStorePatch((latest) => {
      const patch = { taken: [...latest.taken, { ...node, label, ts: T, started: T }] };
      options.onCapture(latest, patch);
      return patch;
    });
  const around = {
    S,
    personalHost: null,
    recordEpoch: 1,
    recordWritable: () => true,
    recordReady: () => true,
    keepInFlight: new Map(),
    capturePending: new Set(),
    saveNewsQuiet: false,
    srsKey: (type, id) => `${type}:${id}`,
    canonicalRecordJson: JSON.stringify,
    tx: (_ja, en) => en,
    keptState: state,
    wordCaptureState: state,
    commitStorePatch: queue.commitStorePatch,
    commitCapture,
    toggleTaken: (n, label, options) => commitCapture(n, label, T, options),
    refreshWordSaveControls: () => {},
    render: () => {},
    nodeTitle: () => '図書館',
    dictionaryFormHeadword: async () => ({ head: '図書館', r: 'としょかん' }),
    dictionaryCardNode: () => node,
    showReaderToast: (...said) => news.push(said),
    saySaveNews: (...said) => news.push(said),
  };
  const doors = vm.compileFunction(
    `${SAVES}
    return { undoAddedCapture, saveWord, toggleWordSave, keepStudyRoomWord };`,
    Object.keys(around),
  )(...Object.values(around));
  const undoOfNews = () => news.at(-1)[1][1];
  return {
    S,
    queue,
    doors,
    // each door saves the word and returns that Save's own Undo
    save: {
      'Save in Review': async () => (await doors.saveWord(node, '図書館'), undoOfNews()),
      'the Save that toggles': async () => (
        await doors.toggleWordSave(node, '図書館'),
        undoOfNews()
      ),
      'the Study Room’s Make a card': async () =>
        (await doors.keepStudyRoomWord({ surface: '図書館', lemma: '図書館' })).undo,
    },
  };
}

for (const door of ['Save in Review', 'the Save that toggles', 'the Study Room’s Make a card']) {
  test(`Undo of ${door}: takes the card back, but keeps one whose answer lands before its write`, async () => {
    const plain = savesWith();
    await (
      await plain.save[door]()
    )();
    assert.deepEqual(plain.S.taken, []);

    const { S, queue, save } = savesWith();
    const undo = await save[door]();
    queue.meanwhile = () => {
      S.srs['word:図書館'] = ANSWERED;
    };
    await undo();
    assert.deepEqual([S.taken.length, S.srs], [1, { 'word:図書館': ANSWERED }]);
  });

  test(`Undo of ${door} still works on a word removed earlier and saved again: its old schedule stays`, async () => {
    const old = { state: 2, reps: 4, due: '2026-12-26T00:00:00.000Z' };
    const { S, save } = savesWith({ srs: { 'word:図書館': old } });
    await (
      await save[door]()
    )();
    assert.deepEqual([S.taken, S.srs], [[], { 'word:図書館': old }]);
  });
}

test('an addition noted before schedules were is taken back only while the card has none', async () => {
  for (const [srs, left] of [
    [{}, 0],
    [{ 'word:図書館': ANSWERED }, 1],
  ]) {
    const { S, doors } = savesWith({ srs });
    const item = { t: 'word', id: '図書館', ts: T, started: T };
    S.taken = [item];
    await doors.undoAddedCapture({ item, paused: false, answer: null });
    assert.equal(S.taken.length, left);
  }
});

test('a word that was rested and removed comes up again when it is added again; Undo puts the rest back', async () => {
  const key = 'word:図書館';
  const rested = { [key]: T - 5000, 'word:山': T - 9000 };
  const S = { taken: [], srs: {}, suspended: rested, deepWords: {} };
  const queue = recordQueue(S);
  const around = {
    S,
    NODE_KIND: { word: ['語', 'word'] },
    ownSentenceExample: () => null,
    wordCapturePlan: () => ({}),
    srsKey: (type, id) => `${type}:${id}`,
    owns: Object.hasOwn,
    canonicalRecordJson: JSON.stringify,
    copyRecordWith: (rows, id, value) => ({ ...rows, [id]: value }),
    commitStorePatch: queue.commitStorePatch,
  };
  const { captureStorePatch, captureAddition, undoAddedCapture } = vm.compileFunction(
    `${corridorDeclarations('corridor.js', ['captureStorePatch', 'undoAddedCapture'])}
    ${corridorDeclarations('modules/word-entry.mjs', ['captureAddition'], ['captureAddition'])}
    return { captureStorePatch, captureAddition, undoAddedCapture };`,
    Object.keys(around),
  )(...Object.values(around));
  const node = { t: 'word', id: '図書館' };
  const add = async (start) => {
    let addition;
    await queue.commitStorePatch((latest) => {
      const patch = captureStorePatch(latest, node, '図書館', T, null, { start });
      addition = captureAddition(latest, patch, node);
      return patch;
    });
    return addition;
  };
  const addition = await add(true);
  assert.deepEqual(S.suspended, { 'word:山': T - 9000 });
  assert.equal(S.taken[0].started, T);
  await undoAddedCapture(addition);
  assert.deepEqual([S.taken, S.suspended[key]], [[], T - 5000]);
  // a Save that starts nothing leaves the rest alone
  await add(false);
  assert.equal(S.suspended[key], T - 5000);
});

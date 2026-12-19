/* global process */
// Exercise the mounted child with synthetic projections and the real callbacks.
import assert from 'node:assert/strict';
import { renderWordsInboxTabs } from '../prototypes/corridor/modules/word-sheet.mjs';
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

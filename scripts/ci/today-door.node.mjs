/* global queueMicrotask, setImmediate */
// Supplemental red controls for the private candidate. No storage, scheduler or deck host.
// Derive declarations as scripts/ci/today-line-admission.node.mjs does.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import test from 'node:test';
const root = process.cwd();
const code = readFileSync(root + '/prototypes/corridor/modules/study-host.mjs', 'utf8');
const src = ['nextDeckSitting', 'todayDeckDoor']
  .map((name) => {
    const start = code.indexOf('function ' + name + '('),
      end = code.indexOf('\n}', start);
    assert.ok(start >= 0 && end > start);
    return code.slice(start, end + 2);
  })
  .join('\n');
const due = { due: 3, everyDue: 3, fresh: 0, total: 3, lastReviewedAt: 100, pendingAttemptAt: 0 };
const resumed = { ...due, pendingAttemptAt: 121 };
function stage(language) {
  let resolve;
  const waiting = new Promise((r) => {
      resolve = r;
    }),
    events = [],
    S = { view: 'tray' };
  const el = (tag, cls = '', text = '') => {
    const listeners = new Map();
    return {
      tag,
      cls,
      textContent: text,
      dataset: {},
      children: [],
      isConnected: true,
      focused: false,
      active: false,
      append(...nodes) {
        this.children.push(...nodes);
      },
      get lastChild() {
        return this.children.at(-1);
      },
      insertBefore(n, at) {
        this.children.splice(this.children.indexOf(at), 0, n);
      },
      addEventListener(k, f) {
        const xs = listeners.get(k) || [];
        xs.push(f);
        listeners.set(k, xs);
      },
      removeEventListener(k, f) {
        listeners.set(
          k,
          (listeners.get(k) || []).filter((x) => x !== f),
        );
      },
      matches(q) {
        return (q.includes(':active') && this.active) || (q.includes(':focus') && this.focused);
      },
      send(k, event = {}) {
        if (k === 'focus') this.focused = true;
        if (k === 'blur') this.focused = false;
        if (k === 'pointerdown') this.active = true;
        if (['pointerup', 'pointercancel'].includes(k)) this.active = false;
        for (const f of [...(listeners.get(k) || [])])
          f({
            type: k,
            target: this,
            currentTarget: this,
            isPrimary: true,
            pointerId: 1,
            ...event,
          });
      },
    };
  };
  const door = runInNewContext(src + '\ntodayDeckDoor', {
    S,
    window: {},
    el,
    localStorage: {},
    queueMicrotask,
    DOJO_DECKS: [{ id: 'shared-grammar', ja: '文法', en: 'Grammar' }],
    tx: (ja, en) => (language === 'ja' ? ja : en),
    sharedStudyActive: () => true,
    openDeck: (id, opt) => events.push([id, opt.autoStart]),
  });
  const button = door(
    async () => ({ summary: async () => waiting }),
    () => events.push('choose'),
    () => events.push('quiet'),
  );
  return {
    button,
    events,
    S,
    settle: async (row) => {
      resolve(row);
      await new Promise((r) => setImmediate(r));
    },
  };
}
for (const language of ['ja', 'bi']) {
  for (const [row, mode] of [
    [due, 'due'],
    [resumed, 'resume'],
  ])
    test(language + ' settled ' + mode, async () => {
      const { button, events, settle } = stage(language);
      await settle(row);
      button.send('click');
      assert.deepEqual(events, [['shared-grammar', mode]]);
    });
  test(language + ' a pending card wins over due and is named before activation', async () => {
    const { button, settle } = stage(language);
    await settle(resumed);
    const text = button.children
      .map((e) => [e.textContent, ...e.children.map((c) => c.textContent)].join(' '))
      .join(' ');
    assert.match(text, language === 'ja' ? /途中|再開/ : /unfinished|resume/i);
    assert.match(text, /3/);
  });
  for (const by of ['pointer', 'Space'])
    test(language + ' held Choose action survives a delayed resume via ' + by, async () => {
      const { button, events, settle } = stage(language);
      assert.equal(
        button.children[0].textContent,
        language === 'ja' ? 'デッキを選ぶ' : 'Choose a study deck',
      );
      button.send('focus');
      if (by === 'pointer') button.send('pointerdown');
      else button.send('keydown', { key: ' ' });
      await settle(resumed);
      if (by === 'pointer') button.send('pointerup');
      else button.send('keyup', { key: ' ' });
      button.send('click', { detail: by === 'pointer' ? 1 : 0 });
      assert.deepEqual(events, ['choose'], 'Pressing Choose must not open a different task');
    });
  test(language + ' a cancelled gesture does not lose a late resume', async () => {
    const { button, events, settle } = stage(language);
    button.send('pointerdown');
    await settle(resumed);
    assert.equal(button.dataset.stageDeck, undefined);
    button.send('pointercancel');
    button.send('blur');
    assert.equal(button.dataset.stageDeck, 'shared-grammar');
    button.send('pointerdown');
    button.send('pointerup');
    button.send('click', { detail: 1 });
    assert.deepEqual(events, [['shared-grammar', 'resume']]);
  });
  test(language + ' a delayed touch click keeps the initial action without focus', async () => {
    const { button, events, settle } = stage(language);
    button.send('pointerdown');
    button.send('pointerup');
    await settle(resumed);
    button.send('click', { detail: 1 });
    assert.deepEqual(events, ['choose']);
  });
  test(
    language + ' pending must be valid and a bad count must not authorize an empty-day invitation',
    async () => {
      for (const row of [
        { ...resumed, due: -1 },
        { ...resumed, pendingAttemptAt: '121' },
        { ...resumed, everyDue: NaN },
      ]) {
        const { button, events, settle } = stage(language);
        await settle(row);
        button.send('click');
        assert.deepEqual(events, ['choose']);
      }
    },
  );
  for (const cause of ['detached', 'different room'])
    test(language + ' retired ' + cause + ' door cannot navigate', async () => {
      const { button, events, S, settle } = stage(language);
      await settle(resumed);
      if (cause === 'detached') button.isConnected = false;
      else S.view = 'shelf';
      button.send('click');
      assert.deepEqual(events, []);
    });
}

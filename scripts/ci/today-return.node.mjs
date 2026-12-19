/* global AbortController, Event, EventTarget, queueMicrotask, setImmediate */
// Exercise the real invoker restoration and delayed Today summary together.
// No browser, local storage, scheduler, real tasks or replica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const read = (path) =>
  readFileSync(new URL('../../prototypes/corridor/' + path, import.meta.url), 'utf8');
const source = (path, names) => {
  const text = read(path);
  return names
    .map((name) => {
      const i = text.indexOf('function ' + name + '('),
        j = text.indexOf('\n}', i);
      assert.ok(i >= 0 && j > i, name);
      return text.slice(i, j + 2);
    })
    .join('\n');
};
const app =
  source('corridor.js', ['invokerKey', 'restoreDialogInvoker']) +
  '\n' +
  source('modules/study-host.mjs', ['focusProseWord', 'nextDeckSitting', 'todayDeckDoor']);
const turn = () => new Promise((resolve) => setImmediate(resolve));
const due = {
  authority: 'shared-v4',
  due: 10,
  everyDue: 10,
  total: 10,
  lastReviewedAt: 20,
  pendingAttemptAt: 0,
  fresh: 0,
};
function rig({ ja = false, readOnly = true } = {}) {
  const view = new EventTarget(),
    body = {},
    raf = [],
    focus = [],
    opens = [],
    log = [];
  const S = {
    view: 'tray',
    passageId: null,
    stack: [],
    navigationDepartures: 1,
    storeReadOnly: readOnly,
  };
  let current, finish, fail;
  const data = new Promise((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  const document = {
    activeElement: body,
    body,
    documentElement: {},
    defaultView: view,
    getElementById: (id) => (current?.id === id ? current : null),
  };
  const fire = (type) => view.dispatchEvent(new Event(type));
  const el = (tag, cls = '', textContent = '') => {
    const listeners = new Map();
    return {
      tag,
      cls,
      textContent,
      ownerDocument: document,
      dataset: {},
      children: [],
      isConnected: true,
      active: false,
      closest: () => null,
      matches(q) {
        return (
          (q.includes(':active') && this.active) ||
          (q.includes(':focus') && document.activeElement === this)
        );
      },
      append(...children) {
        this.children.push(...children);
      },
      insertBefore(node, other) {
        this.children.splice(this.children.indexOf(other), 0, node);
      },
      get lastChild() {
        return this.children.at(-1);
      },
      addEventListener(k, fn) {
        const list = listeners.get(k) || [];
        list.push(fn);
        listeners.set(k, list);
      },
      focus(options) {
        focus.push([
          this.dataset.stageDeck || 'choose',
          this.children[0]?.textContent,
          options?.preventScroll,
        ]);
        this.send('focus');
      },
      send(type, fields = {}) {
        if (type === 'focus') {
          document.activeElement = this;
          fire('focusin');
        }
        if (type === 'blur') document.activeElement = body;
        if (type === 'pointerdown') this.active = true;
        if (['pointerup', 'pointercancel'].includes(type)) this.active = false;
        fire(type);
        for (const fn of listeners.get(type) || [])
          fn({ type, isPrimary: true, detail: 0, ...fields });
      },
    };
  };
  const api = runInNewContext(
    app + '\n;({invokerKey,restoreDialogInvoker,todayDeckDoor,focusProseWord})',
    {
      window: view,
      document,
      S,
      queueMicrotask,
      AbortController,
      el,
      requestAnimationFrame: (fn) => raf.push(fn),
      sharedStudyActive: () => true,
      tx: (a, b) => (ja ? a : b),
      openDeck: (id, opt) => opens.push([id, opt.autoStart]),
      DOJO_DECKS: [
        { id: 'n2', ja: 'N2', en: 'N2' },
        { id: 'shared-grammar', ja: '文法', en: 'Grammar' },
      ],
    },
  );
  const original = el('button');
  original.id = 'today-study-deck';
  original.dataset.stageDeck = 'n2';
  S.dialogInvoker = api.invokerKey(original);
  original.isConnected = false;
  current = api.todayDeckDoor(
    async () => ({
      summary: async (id) => {
        const rows = await data;
        return (
          rows[id] ?? {
            authority: 'shared-v4',
            due: 0,
            everyDue: 0,
            total: 0,
            lastReviewedAt: 0,
            fresh: 0,
          }
        );
      },
    }),
    () => opens.push('chooser'),
    () => log.push('quiet'),
  );
  api.restoreDialogInvoker();
  assert.equal(raf.length, 1);
  return {
    S,
    document,
    fire,
    focus,
    opens,
    log,
    button: current,
    tick: () => raf.shift()(),
    summaries: async (rows = { n2: due }) => {
      finish(rows);
      await turn();
    },
    fail: async () => {
      fail(new Error('no summary'));
      await turn();
    },
    replace: () => {
      current = Object.assign(el('button'), { id: 'today-study-deck' });
    },
  };
}
for (const ja of [false, true])
  for (const readOnly of [false, true])
    for (const early of [false, true]) {
      test(
        'Back restores the live N2 door ' + JSON.stringify({ ja, readOnly, early }),
        async () => {
          const x = rig({ ja, readOnly });
          if (early) await x.summaries();
          x.tick();
          if (!early) {
            assert.deepEqual(x.focus, [], 'automatic focus must wait for the offered action');
            await x.summaries();
          }
          const b = x.button;
          assert.equal(x.document.activeElement, b);
          assert.deepEqual(x.focus, [['n2', ja ? 'デッキを続ける' : 'Continue studying', true]]);
          assert.equal(b.dataset.stageDeck, 'n2');
          assert.equal(b.children[1].children[0].textContent, ja ? '復習 10 枚' : '10 due');
          assert.deepEqual(x.opens, [], 'render and focus never open a player');
          b.send('pointerdown');
          b.send('pointerup');
          b.send('click', { detail: 1 });
          assert.deepEqual(x.opens, [['n2', 'due']]);
        },
      );
    }
test('a genuinely changed summary wins over an obsolete return label', async () => {
  const x = rig();
  x.tick();
  await x.summaries({ n2: due, 'shared-grammar': { ...due, due: 1, pendingAttemptAt: 101 } });
  assert.deepEqual(x.focus, [['shared-grammar', 'Resume the unfinished card', true]]);
  x.button.send('click');
  assert.deepEqual(x.opens, [['shared-grammar', 'resume']]);
});
for (const failure of ['rejected', 'invalid', 'no work']) {
  test('no eligible sitting restores the real chooser, ' + failure, async () => {
    const x = rig();
    x.tick();
    if (failure === 'rejected') await x.fail();
    else await x.summaries(failure === 'invalid' ? { n2: { ...due, due: -1 } } : {});
    assert.deepEqual(x.focus, [['choose', 'Choose a study deck', true]]);
    x.button.send('click');
    assert.deepEqual(x.opens, ['chooser']);
  });
}
for (const event of [
  'pointerdown',
  'touchstart',
  'keydown',
  'wheel',
  'focusin',
  'pagehide',
  'visibilitychange',
]) {
  test(event + ' retires deferred automatic focus while the door stays usable', async () => {
    const x = rig();
    x.tick();
    x.fire(event);
    await x.summaries();
    assert.deepEqual(x.focus, []);
    assert.equal(x.button.dataset.stageDeck, 'n2');
    assert.deepEqual(x.opens, []);
  });
}
for (const change of [
  'replacement',
  'detached',
  'another room',
  'new departure',
  'sheet',
  'different focus',
]) {
  test('deferred focus cannot cross ' + change, async () => {
    const x = rig();
    x.tick();
    if (change === 'replacement') x.replace();
    if (change === 'detached') x.button.isConnected = false;
    if (change === 'another room') x.S.view = 'dojo';
    if (change === 'new departure') x.S.navigationDepartures++;
    if (change === 'sheet') x.S.stack.push({});
    if (change === 'different focus') x.document.activeElement = {};
    const before = x.document.activeElement;
    await x.summaries();
    assert.deepEqual(x.focus, []);
    assert.equal(x.document.activeElement, before);
    assert.deepEqual(x.opens, []);
  });
}
for (const action of ['pointer', 'space', 'manual focus']) {
  test('manual ' + action + ' on the chooser keeps its original action', async () => {
    const x = rig(),
      b = x.button;
    x.tick();
    b.send('focus');
    if (action === 'pointer') b.send('pointerdown');
    if (action === 'space') b.send('keydown', { key: ' ' });
    await x.summaries();
    assert.equal(b.dataset.stageDeck, undefined);
    assert.deepEqual(x.focus, []);
    if (action === 'pointer') b.send('pointerup');
    if (action === 'space') b.send('keyup', { key: ' ' });
    b.send('click', { detail: action === 'pointer' ? 1 : 0 });
    assert.deepEqual(x.opens, ['chooser']);
    b.send('blur');
    assert.equal(b.dataset.stageDeck, 'n2', 'a live offered action was withheld until blur');
  });
}

for (const fast of [false, true]) {
  test('another active target before the return frame wins, fast=' + fast, async () => {
    const x = rig(),
      other = {};
    x.document.activeElement = other;
    if (fast) await x.summaries();
    x.tick();
    if (!fast) await x.summaries();
    assert.deepEqual(x.focus, []);
    assert.equal(x.document.activeElement, other);
  });
}
test('auto-focus cannot cross a hidden or inert parent', async () => {
  const x = rig();
  x.tick();
  x.button.closest = () => ({});
  await x.summaries();
  assert.deepEqual(x.focus, []);
  assert.equal(x.button.dataset.stageDeck, 'n2');
});

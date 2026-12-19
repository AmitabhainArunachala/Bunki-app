/* global setImmediate */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(
  new URL('../../prototypes/corridor/corridor.js', import.meta.url),
  'utf8',
);
const start = source.indexOf('function holdReadOnlyStudy(');
const end = source.indexOf('  if (deckPlayerError)', start);
assert.ok(start > 0 && end > start);
function windowFixture(kind, late = false) {
  const c = {
    kind,
    loaded: 0,
    active: 0,
    exits: 0,
    disposed: 0,
    departures: 0,
    owner: true,
    sharedDeckMountGen: 4,
    S: {
      view: 'deckplay',
      deckPlay: 'n1',
      storeReadOnly: kind === 'blocked',
      navigationReturns: [],
    },
    sharedDeckPendingMount: null,
    sharedDeckMountOwner: null,
    deckFrameObserver: null,
    deckOpenRequest: { id: 'n1', autoStart: true },
    sharedDeckMountError: false,
    deckSummaries: {},
    recordDeparted: false,
    staleTab: false,
    storeSealed: kind === 'busy',
    sharedStudyActive: () => c.owner,
    recordRoomState: () => ({ kind: c.kind }),
    tx: (_a, b) => b,
    back: () => c.exits++,
    bi: () => true,
    stopArticlePrefetch: () => false,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    console,
  };
  c.el = (tag, style, text) => ({
    tag,
    style,
    text,
    dataset: {},
    children: [],
    append(...n) {
      this.children.push(...n);
    },
    setAttribute(k, v) {
      this[k] = v;
    },
    addEventListener(k, f) {
      this[k] = f;
    },
    remove() {},
  });
  c.main = {
    isConnected: true,
    children: [],
    append(...n) {
      this.children.push(...n);
    },
    replaceChildren(...n) {
      this.children = n;
    },
    querySelector(q) {
      return this.children.find((node) =>
        q === '[data-shared-study]' ? node.dataset.sharedStudy : node.dataset.studyPaused,
      );
    },
  };
  const loader = {
    mount: {
      render(root, options) {
        c.active++;
        assert.ok(options.autoStart);
        const frame = c.el('section');
        frame.dataset.sharedStudy = 'ready';
        frame._bunkiSharedCleanup = () => {
          assert.equal(frame.inert, true);
          c.disposed++;
        };
        root.append(frame);
      },
    },
    content: { isSharedDeck: () => true },
  };
  c.sharedDeckMount = late ? null : loader;
  c.loadSharedDeckMount = () => {
    c.loaded++;
    return new Promise((ok) => (c.finish = () => ok(loader)));
  };
  vm.runInNewContext(source.slice(start, end) + '\n}', c);
  return c;
}
test('already protected windows have one way home and no new or resumed session', () => {
  for (const reason of ['blocked', 'busy']) {
    const c = windowFixture(reason);
    c.deckOpenRequest.pinnedStudy = {
      depart() {
        c.departures++;
      },
    };
    c.renderDeckPlay(c.main);
    assert.equal(c.loaded + c.active + c.departures, 0);
    assert.equal(c.deckOpenRequest, null);
    assert.equal(c.main.children.length, 1);
    const note = c.main.children[0];
    assert.equal(note.dataset.sharedStudy, 'blocked');
    assert.equal(note.children[0].role, 'status');
    note.children[1].click();
    assert.equal(c.exits, 1);
  }
});
test('a late module cannot open over a protected session', async () => {
  for (const notified of [true, false]) {
    const c = windowFixture('writable', true);
    c.renderDeckPlay(c.main);
    assert.equal(c.loaded, 1);
    c.kind = 'blocked';
    c.S.storeReadOnly = true;
    if (notified) c.protectOpenStudy();
    c.finish();
    await new Promise((ok) => setImmediate(ok));
    assert.equal(c.active, 0);
    assert.equal(c.main.children[0].dataset.studyPaused, 'blocked');
    assert.equal(c.sharedDeckPendingMount, null);
  }
});
test('one owner can study while another cannot, and a live frame retires once if its protection changes', () => {
  const one = windowFixture('writable'),
    two = windowFixture('blocked');
  one.renderDeckPlay(one.main);
  two.renderDeckPlay(two.main);
  assert.equal(one.active, 1);
  assert.equal(two.active, 0);
  assert.equal(one.disposed, 0);
  one.kind = 'blocked';
  one.staleTab = true;
  one.protectOpenStudy();
  one.protectOpenStudy();
  assert.equal(one.disposed, 1);
  assert.equal(one.sharedDeckMountOwner, null);
  assert.equal(one.main.children[0].dataset.studyPaused, 'blocked');
  assert.match(source, /function safelySyncStoreAlert\(\)\s*\{\s*reviewExitUi\(protectOpenStudy\)/);
});
test('untouched routes have no effect', () => {
  const c = windowFixture('blocked');
  c.S.view = 'tray';
  assert.equal(c.holdReadOnlyStudy(c.main), false);
  c.S.view = 'deckplay';
  c.owner = false;
  assert.equal(c.holdReadOnlyStudy(c.main), false);
  assert.equal(c.main.children.length, 0);
});

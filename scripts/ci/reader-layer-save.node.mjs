import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const src = readFileSync('prototypes/corridor/corridor.js', 'utf8');
const extract = (name) => {
  const i = src.indexOf('function ' + name + '('),
    end = src.indexOf('\n}', i + 1);
  assert(i > 0 && end > i);
  return src.slice(i, end + 2);
};
function setup() {
  const S = { view: 'reader', stack: [], strokes: null, ready: true };
  const chrome = {
    id: 'top',
    inert: false,
    getAttribute() {
      return null;
    },
    removeAttribute() {},
    setAttribute() {},
  };
  const root = {
    children: [chrome],
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
  };
  const noop = () => {};
  const button = () => ({
    inert: false,
    attr: new Set(),
    id: 'chrome-keep',
    dataset: { saveKey: 'word:豆腐:' },
    hasAttribute(n) {
      return this.attr.has(n);
    },
    toggleAttribute(n, v) {
      if (v) this.attr.add(n);
      else this.attr.delete(n);
    },
    getAttribute() {
      return null;
    },
    replaceWith(next) {
      context.save = next;
    },
  });
  const context = {
    S,
    root,
    save: button(),
    slip: null,
    writes: 0,
    rendered: 0,
    chromeKeepPressed: null,
    chromeKeepResync: false,
    render() {
      context.rendered++;
    },
    layerHidden: new WeakMap(),
    carryMountedWordGlyph: noop,
    radicalVisits: { sync: noop },
    reviewExitUi: noop,
    readerTicketSync: noop,
    syncSheetActionVisit: noop,
    closeSealStrip: noop,
    foldReaderLayers: noop,
    stopSentenceListening: noop,
    removeMini() {
      context.slip = null;
    },
    renderSheet: noop,
    adoptSaveMenuOwner: noop,
    paintRoomScaleThread: noop,
    fitChromeKeep: noop,
    paintWordSave: noop,
    syncWalkSentinel: noop,
    safelySyncStoreAlert: noop,
    standingSlip: () => context.slip,
    document: {
      getElementById(id) {
        return id === 'app' ? root : id === 'chrome-keep' ? context.save : null;
      },
    },
    chromeKeep() {
      const b = button();
      context.paintKeepAside(b);
      return b;
    },
    saveWord() {
      context.writes++;
    },
  };
  runInNewContext(
    ['paintKeepAside', 'syncChromeKeep', 'applyLayerLaw', 'renderLayer'].map(extract).join('\n'),
    context,
  );
  return { context, S, chrome };
}
for (const pressed of [false, true])
  test(
    'after a page or nested sheet, exactly one reachable save owner' +
      (pressed ? ' with a live pointer' : ''),
    () => {
      const { context: c, S, chrome } = setup();
      const b = c.save;
      if (pressed) c.chromeKeepPressed = b;
      S.stack = [{ t: 'sent' }, { t: 'word' }];
      c.slip = {};
      c.syncChromeKeep();
      assert.equal(c.save.inert, true);
      c.renderLayer();
      assert.ok(chrome.inert);
      S.stack.pop();
      c.renderLayer();
      assert.ok(chrome.inert);
      // A dismissal can clear the last ladder before dropping the old stack.
      c.syncChromeKeep();
      assert.equal(c.save.hasAttribute('data-aside'), true);
      S.stack = [];
      c.renderLayer({ preserveRoom: true });
      assert.equal(chrome.inert, false);
      assert.equal(c.save.inert, false);
      assert.equal(c.save.hasAttribute('data-aside'), false);
      assert.equal(c.save.dataset.saveKey, 'word:豆腐:');
      if (pressed) assert.equal(c.save, b);
      assert.equal(c.rendered, 0);
      assert.equal(c.writes, 0);
    },
  );
test('do not clear a disabled room or make a different room use the reader bar', () => {
  const { context: c, S, chrome } = setup();
  chrome.inert = true;
  S.stack = [{ t: 'word' }];
  c.renderLayer();
  S.stack = [];
  c.renderLayer();
  assert.equal(chrome.inert, true);
  S.view = 'search';
  c.chromeKeep = () => assert.fail('wrong room');
  S.stack = [{ t: 'kanji' }];
  c.renderLayer();
  S.stack = [];
  c.renderLayer();
});

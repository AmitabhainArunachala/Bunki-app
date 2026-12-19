// Exercise the shipped reader guide, including a real first demonstration,
// a new article header and a retired reader, with no learner record or DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const at = (f) => readFileSync(new URL('../../prototypes/corridor/' + f, import.meta.url), 'utf8');
const app = at('corridor.js'),
  styles = at('rooms/read.css');
const source = app.match(/^function demonstrateWordLadder\(reader, holder\) \{[^]*?^\}/m)[0];
function readerScene() {
  const token = {
    getBoundingClientRect: () => ({ top: 119, bottom: 143 }),
    focus(opts) {
      assert.equal(opts.preventScroll, true);
    },
  };
  const context = {
    S: { scaleVisit: null, passageId: 'original', stack: [] },
    wordLadderDemoSeen: false,
    readerGuideLine: null,
    recordEpoch: 4,
    readingVisits: 7,
    targetedReadingVisit: -1,
    learningSourceVisit: false,
    ladderVisit: null,
    WORD_LADDER_DEMO_KEY: 'synthetic',
    freshWordLadderRecord: () => true,
    tx: (x) => x,
    innerHeight: 640,
    starts: 0,
    readerTokenDoors: new Map([
      [
        token,
        {
          quickLook() {
            context.starts++;
          },
        },
      ],
    ]),
    localStorage: { getItem: () => null, setItem() {} },
    el: () => ({
      addEventListener(event, f) {
        assert.equal(event, 'click');
        this.tap = f;
      },
      remove() {
        this.removed = true;
      },
    }),
  };
  const invoke = vm.runInNewContext('(' + source + ')', context);
  const mount = () => {
    const header = {
      dataset: {},
      append(guide) {
        this.guide = guide;
      },
    };
    invoke(
      { isConnected: true, querySelector: () => token, querySelectorAll: () => [token] },
      header,
    );
    return header;
  };
  return { context, mount };
}
test('a returning page keeps its exact title layout without offering the first lookup again', () => {
  const { context: c, mount } = readerScene(),
    first = mount();
  assert.equal(first.dataset.guideLine, 'true');
  assert.equal(c.starts, 0);
  first.guide.tap();
  assert.equal(c.starts, 1);
  assert.ok(first.guide.removed);
  const back = mount();
  assert.equal(back.guide, undefined);
  assert.equal(back.dataset.guideLine, 'true');
  for (const [target, p] of [
    [c.S, 'passageId'],
    [c, 'recordEpoch'],
    [c, 'readingVisits'],
  ]) {
    const value = target[p];
    target[p] = 'different';
    const next = mount();
    assert.equal(next.dataset.guideLine, undefined);
    assert.equal(next.guide, undefined);
    target[p] = value;
  }
  assert.equal(c.starts, 1);
});
test('no guide or reserved line appears on a visit without a demonstration', () => {
  for (const override of [
    { learningSourceVisit: true },
    { targetedReadingVisit: 7 },
    { freshWordLadderRecord: () => false },
    { localStorage: { getItem: () => '1' } },
    { wordLadderDemoSeen: true },
  ]) {
    const { context: c, mount } = readerScene();
    Object.assign(c, override);
    const x = mount();
    assert.equal(x.guide, undefined);
    assert.equal(x.dataset.guideLine, undefined);
  }
});
test('the title layout belongs to the visit, shelf text can break inside the action', () => {
  assert.match(styles, /\.reader-head\[data-guide-line='true'\]\s*>\s*\.reader-meta/);
  assert.doesNotMatch(styles, /\.reader-head:has\(#reader-show-word\)/);
  const rule = styles.match(/\.shelf-tools-toggle-label\s*\{[^}]+\}/)[0];
  for (const re of [
    /min-inline-size:\s*0/,
    /minmax\(0,\s*1fr\)/,
    /white-space:\s*normal/,
    /overflow-wrap:\s*anywhere/,
  ])
    assert.match(rule, re);
});

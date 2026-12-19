/* global process */
import assert from 'node:assert/strict';
import { renderWordsInboxTabs } from '../prototypes/corridor/modules/word-sheet.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
function render(english, useFlow) {
  const calls = [],
    nodes = [];
  const doc = {
    createElement(tag) {
      const n = {
        tag,
        dataset: {},
        children: [],
        setAttribute(k, v) {
          this[k] = v;
        },
        append(...children) {
          this.children.push(...children);
        },
        addEventListener() {},
      };
      nodes.push(n);
      return n;
    },
  };
  const flowText = (node, text) => {
    calls.push([node, text]);
    node.textContent = text;
  };
  renderWordsInboxTabs(
    { ownerDocument: doc, append() {} },
    { activeTab: 'encounters' },
    { tx: (ja, en) => (english ? en : ja), ...(useFlow ? { flowText } : {}) },
  );
  const labels = nodes.filter((n) => n.className === 'ws-tab-label');
  return { labels, calls };
}
for (const [english, expected] of [
  [false, ['タップした語', '確認するカード']],
  [true, ['Words you tapped', 'Cards to check']],
]) {
  test('tab labels keep their exact text without the layout helper ' + english, () => {
    const { labels } = render(english, false);
    assert.deepEqual(
      labels.map((n) => n.textContent),
      expected,
    );
  });
  test('tab labels use the host word boundary renderer once each ' + english, () => {
    const { labels, calls } = render(english, true);
    assert.deepEqual(
      labels.map((n) => n.textContent),
      expected,
    );
    for (const [i, n] of labels.entries())
      assert.deepEqual(
        calls.filter(([node]) => node === n).map(([, text]) => text),
        [expected[i]],
      );
  });
}

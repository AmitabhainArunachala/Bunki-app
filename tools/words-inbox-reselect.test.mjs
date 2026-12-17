/* global process */
// Re-selecting the current tab must not trigger the host's full inbox replacement.
import assert from 'node:assert/strict';
import { renderWordsInboxTabs } from '../prototypes/corridor/modules/word-sheet.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

function openInbox(activeTab) {
  const records = [{ surface: '海', reading: 'うみ', contextSentence: '海が見える。' }];
  const picks = [],
    requests = [];
  let nodes;
  const doc = {
    createElement(tag) {
      const actions = {};
      const node = {
        tag,
        dataset: {},
        children: [],
        checked: false,
        disabled: false,
        setAttribute(key, value) {
          this[key] = value;
        },
        append(...children) {
          this.children.push(...children);
        },
        addEventListener(type, fn) {
          actions[type] = fn;
        },
        emit(type, event = {}) {
          actions[type]?.(event);
        },
        click() {
          if (!this.disabled) this.emit('click');
        },
        focus() {
          doc.activeElement = this;
        },
      };
      nodes.push(node);
      return node;
    },
  };
  function replace(id) {
    nodes = [];
    renderWordsInboxTabs(
      { ownerDocument: doc, append() {} },
      {
        activeTab: id,
        historicalPreview: { distinctSurfaces: 1, items: records },
      },
      {
        onSelectTab(next) {
          picks.push(next);
          replace(next);
        },
        onHistoricalRequest(rows) {
          requests.push(rows);
        },
      },
    );
  }
  replace(activeTab);
  return { picks, requests, records, find: (fn) => nodes.find(fn) };
}
for (const [id, key] of [
  ['drafts', 'End'],
  ['encounters', 'Home'],
]) {
  for (const action of [key, 'click']) {
    test(id + ' · ' + action + ' on the current tab preserves the mounted panel', () => {
      const { picks, requests, records, find } = openInbox(id);
      const tab = find((n) => n.dataset.wordsInboxTab === id);
      const check = find((n) => n.type === 'checkbox');
      if (id === 'drafts') {
        check.checked = true;
        check.emit('change');
      }
      tab.focus();
      if (action === 'click') tab.click();
      else {
        let prevented = false;
        tab.emit('keydown', {
          key,
          preventDefault() {
            prevented = true;
          },
        });
        assert.ok(prevented);
      }
      assert.deepEqual(picks, [], 'current tab activation must not remount the host');
      assert.equal(
        find((n) => n.dataset.wordsInboxTab === id),
        tab,
      );
      if (id === 'drafts') {
        assert.equal(find((n) => n.type === 'checkbox').checked, true);
        find((n) => n.dataset.historicalRequestSelected).click();
        assert.deepEqual(requests, [records]);
      }
      const other = id === 'drafts' ? 'encounters' : 'drafts';
      find((n) => n.dataset.wordsInboxTab === other).click();
      assert.deepEqual(picks, [other]);
      assert.ok(find((n) => n.dataset.wordsInboxPanel === other));
    });
  }
}

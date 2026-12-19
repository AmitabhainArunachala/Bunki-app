import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderWordsInboxTabs } from '../../prototypes/corridor/modules/word-sheet.mjs';
function render(english, encounters) {
  const nodes = [];
  const doc = {
    createElement(tag) {
      const n = {
        tag,
        dataset: {},
        className: '',
        children: [],
        setAttribute(k, v) {
          this[k] = v;
        },
        append(...els) {
          this.children.push(...els);
        },
        addEventListener() {},
        getAttribute(k) {
          return this[k];
        },
      };
      nodes.push(n);
      return n;
    },
  };
  renderWordsInboxTabs(
    { ownerDocument: doc, append() {} },
    { encounters },
    { tx: (j, e) => (english ? e : j) },
  );
  return {
    dates: nodes
      .filter((n) => n.className === 'ws-inbox-meta')
      .map((n) => n.textContent.split(' · ')[0]),
    all: nodes.map((n) => n.textContent || '').join(' '),
  };
}
const row = (timestamp, date) =>
  Object.freeze({
    id: 'q',
    status: 'can-request',
    signal: 'lookup',
    surface: '運営',
    timestamp,
    date,
  });
for (const [zone, utc, day] of [
  ['Asia/Tokyo', '2026-12-16T15:10:00Z', '2026-12-17'],
  ['Asia/Tokyo', '2026-12-31T23:30:00Z', '2027-01-01'],
  ['America/Los_Angeles', '2026-07-11T02:12:00Z', '2026-07-10'],
  ['Etc/UTC', '2026-01-11T15:00:00Z', '2026-01-11'],
])
  test(zone + ' displays the capture day on this device ' + day, () => {
    const old = process.env.TZ;
    try {
      process.env.TZ = zone;
      const r = row(Date.parse(utc), utc.slice(0, 10));
      for (const en of [true, false]) assert.deepEqual(render(en, [r]).dates, [day]);
    } finally {
      if (old === undefined) delete process.env.TZ;
      else process.env.TZ = old;
    }
  });
test('legacy and invalid timestamps keep the supplied display date', () => {
  for (const t of [0, null, undefined, Infinity, 9e15, NaN])
    assert.deepEqual(render(true, [row(t, '2026-09-07')]).dates, ['2026-09-07']);
});
test('empty state explains opening a word, not the first tap', () => {
  const en = render(true, []).all,
    ja = render(false, []).all;
  assert.match(en, /words? you open while reading/i);
  assert.doesNotMatch(en, /words you tap while reading/i);
  assert.match(ja, /読書中に開いた語/);
});

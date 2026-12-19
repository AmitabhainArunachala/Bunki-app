import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const src = readFileSync(
  new URL('../../prototypes/corridor/prototype-layer.mjs', import.meta.url),
  'utf8',
);
const zone = src.slice(src.indexOf('function fixedChrome('), src.indexOf('function schedule()'));
const box = (left, top, width, height) => ({
  left,
  right: left + width,
  top,
  bottom: top + height,
  width,
  height,
});
const hits = (a, b) => a.right > b.left && a.left < b.right && a.top < b.bottom && a.bottom > b.top;
// Real Today bar bounds on the private preview at 1x. Vary insets and obstacles as well.
const sizes = [
  [320, 46, 94, 138, 230],
  [390, 64, 129, 173, 298],
  [430, 64, 149, 193, 338],
  [1280, 108, 662, 618, 1144],
];
function fixture(
  [w, back, ear, gate, search],
  { room = 'tray', y = 0, modal = false, blocked = false } = {},
) {
  const h = w === 320 ? 568 : 844,
    all = [],
    props = {},
    rail = {
      style: {
        setProperty: (p, v) => {
          props[p] = parseFloat(v);
        },
      },
      dataset: {},
    };
  const body = { dataset: { view: 'tray' } };
  const make = (id, b, tag = 'button') => {
    const n = {
      id,
      tagName: tag.toUpperCase(),
      className: id,
      childNodes: [],
      getBoundingClientRect: () => b,
      closest: (q) =>
        q.includes('button') && tag === 'button' ? n : q.includes('.chrome') ? bar : null,
    };
    if (tag === 'button') all.push(n);
    return n;
  };
  const bar = make('chrome', box(0, y, w, 45), 'div');
  const beta = make('back', box(Math.max(0, back - 60), y, 60, y + 44 > 0 ? 44 : 0));
  if (w === 320) beta.getBoundingClientRect = () => box(2, y, 44, 44);
  make('ear-mark', box(ear, y, 44, 44));
  make('bar-gate', box(gate, y, 44, 44));
  make('chrome-search', box(search, y, 44, 44));
  make('language', box(search + 44, y, 44, 44));
  if (blocked) make('other', box(0, y, w, 44));
  const bug = make('report', box(w - 48, h - 52, 44, 44), 'div');
  bar.querySelectorAll = () => all;
  bar.children = all;
  function qs(q) {
    return q.includes('br-rail')
      ? bug
      : q.includes('dialog')
        ? modal
          ? {}
          : null
        : q === '.chrome' || q.endsWith(' .chrome')
          ? bar
          : (all.find((n) => q.includes(n.id)) ?? null);
  }
  const root = { contains: () => false, parentElement: modal ? {} : body };
  const document = {
    documentElement: { dataset: { room } },
    body,
    querySelector: qs,
    querySelectorAll: (q) => (q.includes('dialog') ? (modal ? [{}] : []) : all),
    getElementById: qs,
    elementsFromPoint: (x, y) => [
      ...all.filter((n) => hits(box(x, y, 0.1, 0.1), n.getBoundingClientRect())),
      body,
    ],
  };
  const context = {
    document,
    root,
    rail,
    innerWidth: w,
    innerHeight: h,
    hostDialogs: () => (modal ? [{}] : []),
    opener: make('opener', box(w - 48, h - 102, 44, 44), 'div'),
    getComputedStyle: () => ({ position: 'fixed' }),
  };
  vm.runInNewContext(zone + '\nplace();', context, { timeout: 250 });
  const top = rail.dataset.plAt === 'top';
  const b = box(
    w - props['--pl-right'] - 44,
    top ? props['--pl-top'] : h - props['--pl-bottom'] - 44,
    44,
    44,
  );
  assert.ok(b.left >= 0 && b.right <= w && b.top >= 0 && b.bottom <= h);
  assert.equal(
    all.some((n) => hits(b, n.getBoundingClientRect())),
    false,
    'control overlap',
  );
  assert.equal(hits(b, bug.getBoundingClientRect()), false, 'report overlap');
  return b;
}
for (const row of sizes)
  for (const y of [0, 21]) {
    test('Today seal in free 44px bar space at ' + row[0] + 'px and inset ' + y, () => {
      assert.equal(fixture(row, { y }).top, y);
    });
  }
test('never park across a control or an open dialog', () => {
  for (const opt of [{ modal: true }, { blocked: true }, { room: 'read' }])
    assert.ok(fixture(sizes[1], opt).top > 44);
});

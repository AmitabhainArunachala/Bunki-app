/* global URL, process */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildPosterData } from '../prototypes/corridor/poster/poster-data.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);
const src = readFileSync(
  new URL('../prototypes/corridor/poster/poster-canvas.mjs', import.meta.url),
  'utf8',
);
const between = (from, to) => {
  const a = src.indexOf(from),
    b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, from);
  return src.slice(a, b);
};

// The production relation map is the authority. The isolated records below are
// deliberately sparse. A shared neighbour is insufficient evidence of a link.
function vocabulary() {
  const row = (c, rad, parts, ...on) => ({ c, rad, m: c, st: 12, kr: 5, on, parts: [...parts] });
  const entries = [
    row('戠', 62, '', 'ショク', 'シキ', 'シ'),
    row('職', 128, '耳戠', 'ショク', 'ソク'),
    row('織', 120, '糸戠', 'ショク', 'シキ'),
    row('識', 149, '言戠', 'シキ'),
    row('組', 120, '糸且', 'ソ'),
    row('且', 1, '', 'ショ', 'ソ', 'ショウ'),
    row('祖', 113, '且', 'ソ'),
    row('租', 115, '禾且', 'ソ'),
    row('糸', 120, '', 'シ'),
    row('文', 67, '亠乂', 'ブン', 'モン'),
    row('亠', 8, ''),
    row('乂', 4, ''),
    row('蚊', 142, '虫文', 'ブン'),
    row('紋', 120, '糸文', 'モン'),
    row('作', 9, '亻乍', 'サク'),
  ];
  return buildPosterData({
    getAllKanji: () => Object.fromEntries(entries.map((r) => [r.c, r])),
    getWordsForKanji: (c) =>
      c === '文' ? [{ word: '作文', reading: 'さくぶん', meaning: 'essay' }] : [],
  });
}

function lift(char, lens, english = true, width = 320, height = 450) {
  const dataRef = vocabulary();
  const visibleTiles = [...dataRef.byChar.values()].map((item) => ({
    char: item.char,
    item,
    dim: false,
  }));
  const actions = [];
  const scope = {
    selectedChar: char,
    relationLens: lens,
    dataRef,
    visibleTiles,
    relationMap: new Map(),
    relationFocusChar: null,
    relationFocusLens: null,
    vividColor: () => '',
    clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
    vw: width,
    vh: height,
    elevCards: [],
    elevMaxScrollY: 0,
    elevScrollY: 0,
    elevProg: 1,
    elevatedMode: true,
    elevHoverChar: null,
    callbacks: { isEnglish: () => english, onSelect: (c) => actions.push(c) },
    actions,
    canvas: {},
    scheduleDraw() {},
    setElevated(on) {
      scope.elevatedMode = on;
    },
  };
  vm.runInNewContext(
    [
      between('  function recomputeRelations(', '  // Compute exact broadsheet layout'),
      between('  function layoutElevatedCards()', '  function setElevated('),
      between('  function hitTestElevated(', '  function hitTest('),
      'recomputeRelations(); layoutElevatedCards();',
    ].join('\n'),
    scope,
  );
  return scope;
}
const by = (e, c) => e.elevCards.slice(1).find((r) => r.char === c);

test('on-readings are exact per peer, including when a new character is selected', () => {
  const e = lift('織', 'sound');
  assert.equal(by(e, '職').title, 'しょく');
  assert.equal(by(e, '識').title, 'しき');
  assert.equal(by(e, '組'), undefined);
  const old = by(e, '識');
  e.chooseLift(by(e, '職'));
  assert.deepEqual(e.actions, ['職']);
  assert.equal(e.elevCards[0].char, '職');
  assert.equal(by(e, '織').title, 'しょく');
  assert.equal(by(e, '識'), undefined);
  e.chooseLift(old);
  assert.deepEqual(e.actions, ['職']);
  assert.ok(by(lift('組', 'radical'), '織'));
  assert.equal(by(lift('組', 'sound'), '織'), undefined);
});

test('part direction, reading and actual whole spelling survive both interface languages', () => {
  for (const en of [true, false]) {
    const e = lift('文', 'parts', en);
    assert.equal(by(e, '亠').title, en ? 'Inside 文' : '文 の中にある');
    assert.equal(by(e, '蚊').title, en ? 'Uses 文' : '文 を含む');
    const word = by(lift('文', 'words', en), '作');
    assert.equal(word.title, '作文');
    assert.equal(word.reading, 'さくぶん');
    assert.equal(word.gloss, en ? 'essay' : '');
  }
});

test('a long family remains available through its actual last row, including on a short stage', () => {
  for (const [w, h] of [
    [320, 240],
    [320, 450],
    [390, 688],
    [1280, 780],
  ]) {
    const e = lift('組', 'radical', true, w, h);
    // Geometry stress only. The actual radical predicate is exercised above.
    e.relationMap.clear();
    for (let i = 0; i < 101; i++) {
      const char = String.fromCodePoint(0x20000 + i);
      e.dataRef.byChar.set(char, { char });
      e.relationMap.set(char, { kind: 'radical', reading: '' });
    }
    e.layoutElevatedCards();
    const [a, first] = e.elevCards;
    const last = e.elevCards.at(-1);
    assert.equal(e.elevCards.length, 102);
    assert.ok(e.elevMaxScrollY > 0);
    assert.equal(e.hitTestElevated(first.x, first.y), first);
    e.elevScrollY = e.elevMaxScrollY;
    assert.equal(e.hitTestElevated(last.x, last.y - e.elevScrollY), last);
    assert.equal(e.hitTestElevated(first.x, a.y), a);
    e.elevProg = 0.999;
    assert.equal(e.hitTestElevated(last.x, last.y - e.elevScrollY), null);
    e.chooseLift(last);
    assert.equal(e.actions.length, 0);
  }
});

test('each flight uses the real tile centre, clips the scrolled family and gives way to native text', () => {
  const marks = [],
    visible = [];
  const e = lift('文', 'parts');
  Object.assign(e, {
    lift: { dataset: { dark: 'true' }, classList: { contains: () => false } },
    showLift: (on) => visible.push(on),
    MINCHO_STACK: 'serif',
    tileByChar: new Map([['文', { x: 321, y: 202, size: 33, a: 1, ta: 1 }]]),
    worldToScreen: (x, y) => ({ x: x - 250, y: y + 17 }),
    lerp: (a, b, t) => a + (b - a) * t,
  });
  vm.runInNewContext(between('  function drawElevatedConstellation(c)', '  function draw() {'), e);
  const c = { save() {}, restore() {}, fillRect() {}, fillText: (...args) => marks.push(args) };
  const [anchor, peer, ...rest] = e.elevCards;
  e.cam = { zoom: 2 };
  Object.assign(anchor, { inkX: 63, inkY: 103, size: 64 });
  Object.assign(peer, { inkX: 43, inkY: 300, size: 46 });
  for (const row of rest) Object.assign(row, { inkX: 43, inkY: 900, size: 46 });
  e.elevProg = 0.5;
  e.drawElevatedConstellation(c);
  assert.deepEqual(marks, [
    ['文', 67, 161],
    [peer.char, 43, 300],
  ]);
  marks.length = 0;
  e.elevatedMode = false;
  e.drawElevatedConstellation(c);
  assert.deepEqual(marks, [
    ['文', 67, 161],
    [peer.char, 43, 300],
  ]);
  marks.length = 0;
  e.elevProg = 1;
  e.elevatedMode = true;
  e.drawElevatedConstellation(c);
  assert.deepEqual(visible, [true]);
  assert.equal(marks.length, 0);
});

test('reduced motion settles both directions and clears an interrupted contact', () => {
  const e = lift('文', 'parts');
  Object.assign(e, {
    performance: { now: () => 100 },
    document: { activeElement: null },
    canvas: { classList: { remove() {} } },
    lift: { contains: () => false, hidden: true },
    showLift() {},
    isReducedMotionPreferred: () => true,
    ptrs: new Map([[1, [2, 3]]]),
    elevFrom: 0,
    elevStart: 0,
    elevProg: 0,
    elevatedMode: false,
    elevTarget: 0,
    drag: {},
    pinchDist: 4,
    hoverChar: '作',
  });
  vm.runInNewContext(between('  function setElevated(on)', '  function hitTestElevated('), e);
  e.setElevated(true);
  assert.equal(e.elevProg, 1);
  assert.equal(e.ptrs.size, 0);
  assert.equal(e.drag, null);
  e.setElevated(false);
  assert.equal(e.elevProg, 0);
  assert.equal(e.elevatedMode, false);
});

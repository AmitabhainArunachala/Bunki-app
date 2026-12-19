// Run from Bunki root. Lift the actual shell placement entry point + keyboard bridge.
// No app boot, DOM implementation, learner state, framework, network or player is used.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const load = (name) => readFileSync('prototypes/corridor/' + name, 'utf8');
const src = load('prototype-layer.mjs'),
  look = load('look-seal.js');
const placement = src.slice(
  src.indexOf('const practiceOnceOpen ='),
  src.indexOf('function schedule()'),
);
const ring = look.slice(look.indexOf('function ringOf('), look.indexOf('/* the character a stone'));
const box = (left, top, width = 44, height = 44) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
  width,
  height,
});
const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const blank = () => box(0, 0, 0, 0);
function el(id, bounds = blank) {
  const attr = new Set(),
    props = new Map();
  return {
    id,
    hidden: false,
    tabIndex: 0,
    dataset: {},
    childNodes: [],
    classList: { contains: () => false },
    getBoundingClientRect: bounds,
    getClientRects: () => [bounds()],
    closest: () => null,
    hasAttribute: (s) => attr.has(s),
    setAttribute: (s) => attr.add(s),
    toggleAttribute: (s, yes) => (yes ? attr.add(s) : attr.delete(s)),
    contains: () => false,
    style: {
      setProperty: (k, v) => props.set(k, v),
      getPropertyValue: (k) => props.get(k) || '',
      removeProperty: (k) => props.delete(k),
    },
  };
}
const px = (target, name) => parseFloat(target.style.getPropertyValue('--pl-' + name));
const frameBox = (target) => box(px(target, 'x'), px(target, 'y'));
function scene(
  width,
  kind,
  { top = 0, side = 0, jam = false, overflow = false, ito = false, tabsOff = false } = {},
) {
  const pageMode = kind === 'word' || kind === 'sentence' || kind === 'kanji';
  const reader = kind === 'reader',
    compact = width < 320;
  const height = 844,
    state = { practice: false, modal: false, gate: false, scans: 0, chooser: false };
  const body = el('body'),
    html = el('html'),
    app = el('app'),
    page = el('sheet');
  body.dataset.view = pageMode ? 'reader' : kind;
  html.clientWidth = width;
  html.dataset = { room: body.dataset.view, plIto: ito ? 'on' : '' };
  const trial = el('trial'),
    colour = el('colour'),
    report = el('report', () => box(width - 48, height - 52));
  const root = el('prototype'),
    modal = el('modal'),
    opener = el('prototype-open', () => box(0, 0));
  body.append = modal.append = function (n) {
    n.parentElement = this;
  };
  body.append(root);
  const fixed = (name, x, w = 44, y = top) => el(name, () => box(x, y, w));
  const gate = fixed('gate', width / 2 - 22);
  const ear = fixed('ear', width / 2 + (width <= 640 ? -66 : 22));
  const back = fixed('back', compact ? 0 : width < 390 ? 2 : 12, width < 390 ? 44 : 60);
  const row = [back, gate, ear];
  if (compact) {
    row.push(fixed('search', width - 88), fixed(pageMode ? 'close' : 'language', width - 44));
    if (reader || pageMode) row.push(fixed('save', 0, 80, top + 44));
  } else if (pageMode) {
    row.push(
      fixed('search', width < 390 ? 48 : 76),
      fixed('save', width - (kind === 'word' ? 74 : 126), 70),
    );
    if (kind !== 'word') row.push(fixed('close', width - 48));
  } else {
    const end = width - (reader ? (width === 390 ? 81 : 46) : 2);
    row.push(fixed('search', end - 88), fixed('language', end - 44));
    if (reader) row.push(fixed('save', end, width - end - 2));
  }
  if (jam) row.push(fixed('covering chooser', 0, width));
  const bar = el('bar', () =>
    box(0, 0, width, top + 45 + (bar.hasAttribute('data-pl-extra') ? 44 : 0)),
  );
  bar.clientWidth = width;
  bar.scrollWidth = width + (overflow ? 37 : 0);
  bar.querySelector = (q) => (q.includes('bar-gate') ? gate : q === '.ear-spot' ? ear : null);
  bar.querySelectorAll = () => row;
  const pathTop = () => bar.getBoundingClientRect().bottom;
  const path = el('path', () => (width >= 1520 ? box(10, 45, 56, 400) : box(0, pathTop(), width)));
  const hasPath = pageMode || reader || kind === 'shelf';
  const barHost = pageMode ? page : app;
  barHost.querySelector = (q) => (q.includes('scale-thread') ? (hasPath ? path : null) : bar);
  const tabs = el('tabs', () => box(0, height - 60, width, 60));
  const document = {
    body,
    documentElement: html,
    activeElement: null,
    getElementById: (id) => (id === 'app' ? app : null),
    querySelector(s) {
      if (s.includes('data-practice-once-modal')) return state.practice ? modal : null;
      if (s.includes('dialog[open]'))
        return state.modal || state.gate || (state.chooser && s.includes('.world-picker'))
          ? modal
          : null;
      if (s === '#sheet') return pageMode ? page : null;
      if (s === '#primary-tabs') return tabsOff ? null : tabs;
      if (s.includes('.br-rail')) return report;
      if (s.includes('bunki-look-seal')) return colour;
      return null;
    },
    elementsFromPoint() {
      state.scans++;
      return [body];
    },
  };
  const getComputedStyle = (n) => ({
    visibility: n.held ? 'hidden' : 'visible',
    position: 'sticky',
    top: (n === path ? pathTop() : 0) + 'px',
    paddingTop: top + 'px',
    paddingInlineStart: pageMode ? '12px' : '0px',
    columnGap: '2px',
    flexDirection: n === path && width >= 1520 ? 'column' : 'row',
    getPropertyValue: () => '0px',
  });
  const tick = runInNewContext(
    placement + '\nkeepReachable',
    {
      document,
      root,
      rail: trial,
      opener,
      intro: { hidden: true, offsetHeight: 0 },
      getComputedStyle,
      innerWidth: width + side,
      innerHeight: height,
      hostDialogs: () => (state.modal ? [modal] : []),
      sheet: { open: false },
      pointing: false,
      placeTimer: null,
      lang: () => 'en',
    },
    { timeout: 500 },
  );
  return {
    tick,
    state,
    body,
    root,
    modal,
    trial,
    colour,
    report,
    row,
    bar,
    path,
    width,
    top,
    pageMode,
    tabsOff,
  };
}

function verify(s) {
  const { tick, row, bar, path, trial, colour, report, width, top, pageMode, tabsOff, state } = s;
  const cells = [trial, colour, ...(pageMode || tabsOff ? [report] : [])];
  tick();
  const initial = cells.map(frameBox);
  tick();
  assert.deepEqual(cells.map(frameBox), initial, 'second layout moved a tool');
  assert.equal(state.scans, 0, 'sampled scrolling body text');
  for (const [i, n] of cells.entries()) {
    const a = frameBox(n);
    assert.ok(a.left >= 0 && a.right <= width && a.top >= top, n.id + ' out of viewport');
    if (n.dataset.plCell === 'path') {
      assert.equal(a.top, path.getBoundingClientRect().top);
      assert.ok(a.left >= width - px(path, 'edge'), 'covers a scrollable breadcrumb');
      const remaining = width - px(path, 'edge') - 88 - (pageMode ? 24 : 0) - 6;
      assert.ok(
        px(path, 'bead') >= 44 && px(path, 'bead') <= remaining,
        'missing space for both sticky controls + one current step',
      );
    } else assert.ok(a.bottom <= bar.getBoundingClientRect().bottom, 'unreserved auxiliary row');
    for (const b of initial.slice(i + 1)) assert.ok(!hit(a, b), 'two tools share a slot');
    for (const control of row)
      assert.ok(!hit(a, control.getBoundingClientRect()), n.id + ' overlaps ' + control.id);
  }
  if (!pageMode && !tabsOff)
    assert.equal(report.dataset.plCell, undefined, 'report must stay beside primary tabs');
  if (width < 320) assert.equal(bar.hasAttribute('data-pl-extra'), true);
  if (width >= 1520)
    assert.equal(path.hasAttribute('data-pl-edge'), false, 'desktop path turned horizontal');
  if (width === 320 && pageMode && !tabsOff) assert.equal(bar.hasAttribute('data-pl-extra'), false);
  return initial;
}
for (const width of [
  220, 240, 280, 319, 320, 360, 375, 390, 430, 599, 600, 640, 641, 960, 1280, 1519, 1520, 1728,
]) {
  test('all shared toolbars at ' + width + ' CSS px', () => {
    for (const kind of [
      'tray',
      'reader',
      'shelf',
      'learn',
      'search',
      'me',
      'word',
      'sentence',
      'kanji',
    ]) {
      const s = scene(width, kind, { top: width % 2 ? 33 : 0, side: width > 1000 ? 15 : 0 });
      const before = verify(s);
      if (kind === 'reader') {
        s.row.find((n) => n.id === 'save').held = true;
        assert.deepEqual(verify(s), before, 'the lookup displaced hidden Save');
      }
    }
  });
}
test('overfull rows fail into reserved space, including the optional vertical trial', () => {
  for (const opts of [
    { jam: true },
    { overflow: true },
    { jam: true, ito: true },
    { jam: true, tabsOff: true },
  ]) {
    const s = scene(320, 'reader', opts);
    verify(s);
    if (opts.ito) assert.equal(s.bar.hasAttribute('data-pl-extra'), true);
  }
  const crowded = scene(390, 'me', { jam: true, tabsOff: true });
  verify(crowded);
  assert.equal(crowded.bar.hasAttribute('data-pl-extra'), true);
});
test('one owner at a time, practice exclusion and modal focus scope survive transitions', () => {
  const s = scene(390, 'word');
  const regular = verify(s);
  for (const phase of ['practice', 'modal', 'gate', 'chooser']) {
    s.state[phase] = true;
    s.tick();
    assert.equal(s.trial.dataset.plCell, undefined);
    assert.equal(s.colour.dataset.plCell, undefined);
    assert.equal(s.report.dataset.plCell, undefined);
    assert.equal(s.trial.hidden, phase === 'practice');
    assert.equal(s.root.parentElement, phase === 'modal' ? s.modal : s.body);
    s.state[phase] = false;
    s.state.scans = 0;
    assert.deepEqual(verify(s), regular);
  }
});
test('study and drift do not borrow a hidden room bar', () => {
  for (const kind of ['deckplay', 'drift']) {
    const s = scene(390, kind);
    s.tick();
    assert.equal(s.trial.dataset.plCell, undefined);
  }
});
test('custom page Tab and Shift+Tab bridge, with modal and inert negatives', () => {
  const sheet = el('sheet'),
    items = ['Back', 'Gate', 'Ear', 'Search', 'Save', 'Close'].map((id) => el(id, () => box(0, 0)));
  const trial = el('trial'),
    report = el('report'),
    colour = el('colour');
  const doc = { activeElement: null, querySelector: () => null };
  for (const n of [...items, trial, report, colour])
    n.focus = () => {
      doc.activeElement = n;
    };
  sheet.querySelectorAll = () => items;
  const onTab = runInNewContext(
    ring + '\nonTab',
    {
      document: doc,
      board: () => false,
      sheetOpen: () => sheet,
      one: (q) => (q.includes('prototype') ? trial : q.includes('report') ? report : colour),
      getComputedStyle: () => ({ visibility: 'visible' }),
    },
    { timeout: 500 },
  );
  const step = (here, reverse = false) => {
    doc.activeElement = here;
    let captured = false;
    onTab({
      key: 'Tab',
      shiftKey: reverse,
      preventDefault() {
        captured = true;
      },
      stopPropagation() {},
    });
    return captured ? doc.activeElement : null;
  };
  assert.equal(step(items[2]), null, 'must not intercept normal Tab at Ear');
  const around = [items.at(-1), trial, report, colour, items[0]];
  for (let i = 1; i < around.length; i++) {
    assert.equal(step(around[i - 1]), around[i]);
    assert.equal(step(around[i], true), around[i - 1]);
  }
  report.disabled = true;
  assert.equal(step(trial), colour);
  sheet.closest = () => ({});
  assert.equal(step(items.at(-1)), null);
  sheet.closest = () => null;
  doc.querySelector = () => ({});
  assert.equal(step(items.at(-1)), null);
});

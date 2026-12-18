// Offline, synthetic controls only. Exercise the actual generated handlers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { createLearningLevel, LEVELS, levelCode, levelPicker, STOPS } from '../modules/learning-level.mjs';
import { projectSky, kanaBands, gradeOpenings } from '../sky/level-sky.mjs';
import { streetDiscovery, streetWords } from '../sky/level-kyoto.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const file = path => JSON.parse(read(path));
const layer = read('drift-layer.js');
function section(from, until) {
  const i = layer.indexOf(from), j = layer.indexOf(until, i + 1);
  assert.ok(i >= 0 && j > i);
  assert.equal(layer.lastIndexOf(from), i);
  return layer.slice(i, j);
}
const WBIG = JSON.parse(section('const WBIG=', ';\nconst LVLOF').slice('const WBIG='.length));
const noop = () => {};
function target() {
  const handlers = {}, attributes = {};
  return {
    style: {}, classList: { add: noop, remove: noop }, children: [], attributes,
    appendChild(node) { this.children.push(node); },
    append(node) { this.children.push(node); },
    setAttribute(name, value) { attributes[name] = value; },
    toggleAttribute(name, on) { if (on) attributes[name] = ''; else delete attributes[name]; },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    emit(type, fields = {}) {
      const event = { button: 0, pointerId: 7, stopPropagation: noop, preventDefault: noop, ...fields };
      for (const fn of handlers[type] || []) fn(event);
    },
  };
}
function fixture() {
  const data = new Map([['bunki-goal-v1', 'unrelated'], ['review', 'untouched']]);
  const writes = [];
  const storage = { getItem: k => data.get(k), setItem(k,v) { writes.push([k,v]); data.set(k,v); } };
  const control = createLearningLevel(storage);
  const el = target(), doc = target(), pending = new Set(), elements = {};
  el.getBoundingClientRect = () => ({ top: 80, height: 300 });
  el.setPointerCapture = id => { el.pointer = id; };
  doc.getElementById = id => id === 'lvl' ? el : elements[id] ||= target();
  doc.createElement = target;
  const win = target();
  const context = { document: doc, addEventListener: win.addEventListener, __layer: {},
    recordPending: pending, recordCueRun: null, uiT: (ja, en) => en, control,
    clearTimeout: noop, setTimeout: noop, MutationObserver: class { observe() {} },
    clamp: (n, lo, hi) => Math.min(hi, Math.max(lo, n)), WBIG, WALL: WBIG.map(([w,r,g,n]) => [w,r,g,'k','',n]),
    shuffle: rows => rows, decks: [], levelPicker, Set };
  const program = section('let level=0;', 'let deck=buildDeck();') +
    section('const lvlEl=document.getElementById("lvl")', 'function tideChange(){') +
    'function tideChange(){decks.push(buildDeck())}\n' +
    section('function lvlSet(ix,commit){', '// ---- hint ----') +
    'bindLearningLevel(control);';
  vm.runInNewContext(program, context);
  return { win, doc, el, elements, control, pending, context, writes, data, storage };
}

test('the rail previews immediately, snaps to all five real bands and saves only a deliberate release', () => {
  const { win, el, elements, control, writes, data, storage, context } = fixture();
  assert.equal(el.attributes.role, 'slider');
  assert.equal(el.attributes['aria-orientation'], 'vertical');
  assert.equal(elements.lvlLabels.children.length, STOPS.length);
  let previous = '';
  for (const code of LEVELS) {
    const clientY = 80 + 50 * STOPS.indexOf(code);
    el.emit('pointerdown', { clientY });
    assert.equal(el.pointer, 7);
    assert.equal(control.state.level, code);
    assert.equal(control.value, previous);
    const n = writes.length;
    win.emit('pointerup', { pointerId: 11, clientY: 80 });
    assert.equal(writes.length, n);
    assert.equal(control.state.level, code);
    win.emit('pointerup', { clientY });
    assert.equal(writes.length, n + 1);
    assert.deepEqual(writes.at(-1), ['bunki-discovery-level-v1', code]);
    assert.equal(createLearningLevel(storage).value, code);
    assert.equal(el.attributes['aria-valuetext'], code);
    const deck = context.decks.at(-1);
    assert.ok(deck.length && deck.every(row => levelCode(row[5]) === code));
    assert.ok(elements.lvlInfo.textContent.includes(deck.length.toLocaleString('en')));
    previous = code;
  }
  assert.equal(data.get('bunki-goal-v1'), 'unrelated');
  assert.equal(data.get('review'), 'untouched');
});

test('a cancelled, intercepted or hidden drag never commits a preview', () => {
  const { control, win, el, doc, writes, pending } = fixture();
  control.choose('N2');
  for (const type of ['pointercancel','lostpointercapture','blur','escape','hidden','pending']) {
    el.emit('pointerdown', { clientY: 180 });
    win.emit('pointermove', { clientY: 500 });
    assert.equal(control.state.stop, 'all');
    if (type === 'hidden') { doc.hidden = true; doc.emit('visibilitychange'); doc.hidden = false; }
    else if (type === 'escape') el.emit('keydown', { key: 'Escape' });
    else if (type === 'pending') { pending.add('grade'); win.emit('pointerup', { clientY: 500 }); pending.clear(); }
    else win.emit(type);
    win.emit('pointerup', { clientY: 130 });
    assert.equal(control.state.stop, 'N2');
    assert.equal(control.state.preview, false);
    assert.equal(el.attributes['aria-valuetext'], 'N2');
  }
  assert.equal(writes.length, 1);
});

test('keyboard, suggestion, All and another study surface share one reversible choice', () => {
  const { control, el, context, pending } = fixture();
  const key = key => el.emit('keydown', { key });
  control.suggest({ level: 'N2' }, { sampled: true, edge: 'N3' });
  assert.equal(control.state.stop, 'auto');
  assert.equal(control.value, 'N2');
  key('ArrowDown');
  assert.equal(control.value, 'N1');
  control.choose('N5');
  assert.equal(el.attributes['aria-valuetext'], 'N5');
  key('ArrowUp');
  assert.equal(control.value, 'N4');
  pending.add('grade'); key('End'); pending.clear();
  assert.equal(control.value, 'N4');
  key('End');
  assert.equal(control.mode, 'all');
  assert.equal(control.value, '');
  assert.equal(context.decks.at(-1).length, WBIG.length);
  control.suggest(null, { sampled: true, edge: 'N3' });
  assert.equal(control.value, '');
  key('Home');
  assert.equal(control.value, 'N3');
  control.suggest(null, { sampled: true, edge: 'N3', disagreement: true });
  assert.equal(control.value, '');
  assert.equal(control.choose('N0'), false);
});

test('invalid and inaccessible local storage do not block selection or turn an unmeasured user into N3', () => {
  for (const getItem of [() => 'undefined', () => 'N6', () => { throw Error('private'); }]) {
    const control = createLearningLevel({ getItem, setItem() { throw Error('full'); } });
    assert.equal(control.mode, 'auto');
    assert.equal(control.value, '');
    control.choose('N1');
    assert.equal(control.value, 'N1');
  }
});

test('the replacement select retains keyboard focus unless the new page already owns it', () => {
  const old = globalThis.document;
  try {
    const doc = globalThis.document = { body: {}, createElement: target, querySelectorAll: () => [select] };
    const control = createLearningLevel(null);
    let select, focused = 0;
    for (const move of [false, true]) {
      select = levelPicker((ja, en) => en, () => {
        doc.activeElement = move ? target() : doc.body;
        select = { closest: () => null, focus: () => focused++ };
      }, control);
      select.value = 'N4';
      doc.activeElement = select;
      select.emit('change');
      assert.equal(focused, 1);
    }
  } finally { globalThis.document = old; }
});

test('the actual sky and Drift decks agree by spelling, reading and grade, with one immutable address per cell', () => {
  const D = file('data/share_alike/sky.json');
  const J = file('sky/star6/sky-stars.json');
  const hid = new Set(J.hide);
  const words = J.wordsOf.map(row => [...new Set(row)].filter(i => !hid.has(i)));
  const levels = Uint8Array.from(D.words, row => row[3]);
  const homed = words.map(() => []);
  const seen = new Set();
  for (const [k, row] of words.entries()) for (const i of row) {
    if (!seen.has(i)) homed[k].push(i);
    seen.add(i);
  }
  const star = { words, homed, hid };
  const all = JSON.stringify(star);
  const bank = new Map(WBIG.map(w => [w[0], w]));
  for (const code of LEVELS) {
    const view = projectSky(star, levels, code);
    const at = D.words.flatMap((w, i) => w[3] === view.band && !hid.has(i) ? [i] : []);
    assert.equal(at.length, WBIG.filter(w => levelCode(w[3]) === code).length);
    for (const i of at) {
      const w = D.words[i], other = bank.get(w[0]);
      assert.deepEqual([other[0], other[1], other[3]], [w[0], w[1], w[3]]);
    }
    assert.equal(view.words.length, D.kanji.length);
    for (const [k, row] of words.entries()) {
      const expected = row.filter(i => levels[i] === view.band);
      assert.deepEqual(view.words[k], expected);
      assert.equal(view.eligible[k], Number(expected.length > 0));
      assert.deepEqual(view.homed[k], homed[k].filter(i => levels[i] === view.band));
    }
  }
  assert.equal(projectSky(star, levels, ''), null);
  assert.equal(JSON.stringify(star), all);
});

test('kana difficulty comes from a dictionary, independent of frequency and placement', () => {
  const dict = file('data/share_alike/dict.json').words;
  const rows = file('sky/star6/sky-kana.json').words;
  const bands = kanaBands(rows, w => dict[w]?.jlpt);
  assert.equal(bands.length, rows.length);
  assert.ok(bands.some(x => x > 0));
  assert.ok(bands.some(x => !x));
  assert.equal(bands[rows.findIndex(r => r[0] === 'あそこ')], 5);
  assert.ok(kanaBands(rows, null).every(x => !x));
});

test('opening families require real graded words, can share a small corpus, and keep clear of the moon', () => {
  const f = (i, angle) => ({ i, tier: 1, figN: 3, C: [Math.sin(angle), 12, Math.cos(angle)], members: [0,1,2] });
  const star = { u: 1, U: 1, cons: [f(0,0), f(1,1)], homed: [[0,1],[0,1],[0,1]],
    bx: [1,1,1], by: [12,12,12], mag: [1,1,1] };
  const homes = gradeOpenings(star, [2,5], 0);
  assert.equal(homes.get('N2'), 1);
  assert.equal(homes.get('N5'), 1);
  assert.equal(homes.has('N1'), false);
});

test('six Kyoto stops at five grades each lead to a unique non-hidden written and spoken identity', () => {
  const rows = file('data/share_alike/sky.json').words;
  const hidden = new Set(file('sky/star6/sky-stars.json').hide);
  const routes = streetWords(rows);
  const spots = ['street','lane','crossing','shrine','rooftops','sky'];
  for (const spot of spots) {
    const ids = new Set();
    for (const level of LEVELS) {
      const row = routes.get(spot + '/' + level);
      assert.equal(levelCode(row[3]), level);
      const i = rows.indexOf(row);
      assert.ok(i >= 0 && !hidden.has(i));
      assert.equal(rows.filter(r => r[0] === row[0] && r[1] === row[1]).length, 1);
      ids.add(i);
    }
    assert.equal(ids.size, LEVELS.length);
  }
  // Missing or ambiguous content never falls back to an unrelated grade.
  const ambiguous = routes.get('street/N1');
  assert.equal(streetWords([ambiguous, ambiguous]).size, 0);
});

test('the Kyoto word follows its place and the grade, with no activation on preview or after leaving', () => {
  const old = globalThis.MutationObserver;
  try {
    const rows = file('data/share_alike/sky.json').words;
    const control = createLearningLevel(null);
    const log = [];
    let change, active = true, button;
    globalThis.MutationObserver = class { constructor(cb) { change = cb; } observe() {} disconnect() {} };
    const spot = { dataset: { spot:'crossing' } };
    const nav = { ownerDocument: { createElement: target }, classList: { contains: () => false },
      prepend(b) { button = b; }, querySelector: () => spot, querySelectorAll: () => [spot] };
    const engine = { wrap: { querySelector: () => nav }, openWord: (word, reading) => log.push([word,reading]) };
    const room = streetDiscovery(engine, rows, control, () => 'en', () => active);
    const off = control.subscribe(room.update);
    assert.equal(button.hidden, true);
    control.choose('N5');
    const before = button.textContent;
    assert.ok(before.includes('交差点'));
    control.preview('N3');
    assert.notEqual(button.textContent, before);
    button.emit('click');
    control.cancel();
    assert.equal(button.textContent, before);
    button.emit('pointerdown');
    spot.dataset.spot = 'street'; change();
    button.emit('click', { detail: 1 });
    assert.equal(log.length, 0);
    button.emit('click');
    assert.deepEqual(log, [['買い物','かいもの']]);
    active = false; button.emit('click');
    active = true; room.destroy(); off(); button.emit('click');
    assert.equal(log.length, 1);
  } finally { globalThis.MutationObserver = old; }
});

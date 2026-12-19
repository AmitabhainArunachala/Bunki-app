import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { buildPosterData } from '../../prototypes/corridor/poster/poster-data.mjs';
import { liftOccurrence, liftShapePlan } from '../../prototypes/corridor/poster/poster-canvas.mjs';

const root = new URL('../../prototypes/corridor/', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const structure = createRequire(import.meta.url)('../../prototypes/corridor/kanji-structure.js');
const grouping = JSON.parse(read('data/share_alike/kanji-structure.json'));
const { strokes } = JSON.parse(read('data/share_alike/strokes.json'));
const src = read('poster/poster-canvas.mjs');
function between(start, end) {
  const i = src.indexOf(start),
    j = src.indexOf(end, i + start.length);
  assert.ok(i >= 0 && j > i, start);
  return src.slice(i, j);
}

// Synthetic memberships and dictionary entries. Only geometry comes from
// the bundled KanjiVG assets. There is no capture, enrollment or scheduling.
const rec = (c, rad, parts, ...on) => ({ c, rad, m: c, st: 12, kr: 5, on, parts: [...parts] });
const seed = [
  rec('戠', 62, '', 'ショク', 'シキ', 'シ'),
  rec('職', 128, '耳戠', 'ショク', 'ソク'),
  rec('織', 120, '糸戠', 'ショク', 'シキ'),
  rec('識', 149, '言戠', 'シキ'),
  rec('組', 120, '糸且', 'ソ'),
  rec('且', 1, '', 'ショ', 'ソ', 'ショウ'),
  rec('祖', 113, '且', 'ソ'),
  rec('租', 115, '禾且', 'ソ'),
  rec('森', 75, '木林'),
  rec('林', 75, '木'),
  rec('木', 75, ''),
  rec('晶', 72, '日'),
  rec('日', 72, ''),
  rec('品', 30, '口'),
  rec('口', 30, ''),
  rec('文', 67, '亠乂', 'ブン', 'モン'),
  rec('亠', 8, ''),
  rec('乂', 4, ''),
  rec('蚊', 142, '虫文', 'ブン'),
  rec('耳', 128, ''),
  rec('言', 149, ''),
  rec('糸', 120, ''),
];
const kanji = Object.fromEntries(seed.map((r) => [r.c, r]));
const data = buildPosterData({ getAllKanji: () => kanji, getWordsForKanji: () => [] });
const model = structure.createModel({ kanji, strokes, grouping });
const range = (begin, n) => Array.from({ length: n }, (_, k) => begin + k);
const plan = (cards) => liftShapePlan(data, cards, model);

// Use the same relation and lift functions as the real page. No DOM in this phase.
function cardsFor(char, lens, english = true) {
  const context = {
    selectedChar: char,
    relationLens: lens,
    dataRef: data,
    visibleTiles: [],
    relationMap: new Map(),
    relationFocusChar: null,
    relationFocusLens: null,
    vividColor: () => '',
    clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
    vw: 320,
    vh: 450,
    canvas: {},
    elevCards: [],
    elevMaxScrollY: 0,
    elevScrollY: 0,
    elevProg: 1,
    elevatedMode: true,
    elevHoverChar: null,
    callbacks: { isEnglish: () => english },
    scheduleDraw() {},
    setElevated() {},
  };
  runInNewContext(
    between('  function recomputeRelations(', '  // Compute exact broadsheet layout') +
      between('  function layoutElevatedCards()', '  function setElevated(') +
      '\nrecomputeRelations(); layoutElevatedCards();',
    context,
  );
  return [...context.elevCards];
}

test('geometry is the complete current host in order, with exactly its contextual strokes emphasized', () => {
  for (const [char, left, number] of [
    ['織', '糸', 6],
    ['識', '言', 7],
    ['職', '耳', 6],
  ]) {
    const shape = liftOccurrence(model, char, '戠');
    assert.equal(shape.host, char);
    assert.equal(shape.count, 1);
    assert.deepEqual(shape.paths, strokes[char]);
    assert.deepEqual(shape.indices, range(number, 12));
    assert.deepEqual(liftOccurrence(model, char, left).indices, range(0, number));
    assert.notDeepEqual(
      shape.indices.map((i) => shape.paths[i]),
      strokes['戠'],
    );
  }
  assert.equal(liftOccurrence(model, '戠', '戠'), null);
});

test('the sound lens preserves per-peer readings, standalone type and non-transitive pivots', () => {
  const before = cardsFor('織', 'sound');
  const titles = new Map(before.map((r) => [r.char, r.title]));
  assert.equal(titles.get('職'), 'しょく');
  assert.equal(titles.get('識'), 'しき');
  assert.ok(titles.has('戠'));
  const beforeShape = plan(before);
  assert.deepEqual(beforeShape.map((x) => x.ink.host).sort(), [...'織識職'].sort());
  assert.ok(beforeShape.every((x) => x.slot === 'glyph' && x.ink.indices.length === 12));
  assert.deepEqual(
    plan(cardsFor('職', 'sound'))
      .map((x) => x.ink.host)
      .sort(),
    [...'職織'].sort(),
  );
  assert.deepEqual(
    plan(cardsFor('識', 'sound'))
      .map((x) => x.ink.host)
      .sort(),
    [...'識織'].sort(),
  );
  const bad = before.map((r) => (r.char === '職' ? { ...r, rel: { ...r.rel, label: 'しき' } } : r));
  assert.ok(!plan(bad).some((x) => x.ink.host === '職'));
  assert.deepEqual(liftShapePlan({ readingFamily: () => null }, before, model), []);
  assert.deepEqual(plan(cardsFor('組', 'sound')), []);
  assert.deepEqual(plan(cardsFor('文', 'parts')), []);
  assert.deepEqual(plan([{ ...before[0], lens: 'radical' }, ...before.slice(1)]), []);
  assert.deepEqual(plan([{ ...before[0], lens: 'words' }, ...before.slice(1)]), []);
});

test('inside and contains paint the host, never the standalone destination', () => {
  for (const english of [true, false]) {
    const inside = plan(cardsFor('森', 'parts', english)).find((x) => x.row.char === '林');
    assert.equal(inside.slot, 'context');
    assert.equal(inside.ink.host, '森');
    assert.equal(inside.row.title, english ? 'Inside 森' : '森 の中にある');
    assert.deepEqual(inside.ink.indices, range(4, 8));
    const uses = plan(cardsFor('林', 'parts', english)).find((x) => x.row.char === '森');
    assert.equal(uses.slot, 'glyph');
    assert.equal(uses.ink.host, '森');
    assert.equal(uses.row.title, english ? 'Uses 林' : '林 を含む');
    assert.deepEqual(uses.ink.indices, inside.ink.indices);
  }
  for (const [host, part, n] of [
    ['森', '木', 4],
    ['品', '口', 3],
    ['晶', '日', 4],
  ]) {
    const mark = liftOccurrence(model, host, part);
    assert.equal(mark.count, 3);
    assert.deepEqual(mark.indices, range(0, n));
  }
});

test('missing, unlisted, aliased, split, inconsistent or borrowed evidence stays native', () => {
  for (const [host, part] of [
    ['職', '言'],
    ['職', '耳\uFE00'],
    ['職\uFE00', '戠'],
    ['職', ''],
    ['品', '品'],
    ['森', '林木'],
  ])
    assert.equal(liftOccurrence(model, host, part), null);
  assert.equal(liftOccurrence(structure.createModel({ kanji, strokes }), '森', '林'), null);
  assert.equal(
    liftOccurrence(structure.createModel({ kanji: {}, strokes, grouping }), '職', '戠'),
    null,
  );
  const split = structure.createModel({
    kanji: { 職: { parts: ['戈', '弋'] } },
    strokes,
    grouping,
  });
  assert.equal(liftOccurrence(split, '職', '戈'), null);
  assert.equal(liftOccurrence(split, '職', '弋'), null);
  const bad = (change) => ({
    ...model,
    project(host, id) {
      const p = model.project(host, id);
      return p?.pathIndices.length === 12 ? change(p) : p;
    },
  });
  for (const change of [
    (p) => ({ ...p, paths: p.paths.slice(1) }),
    (p) => ({ ...p, paths: [...p.paths].reverse() }),
    (p) => ({ ...p, reference: { type: 'kanji', id: '織' } }),
    (p) => ({ ...p, source: { sha256: '0'.repeat(64) } }),
    (p) => ({ ...p, pathIndices: [...p.pathIndices].reverse() }),
    (p) => ({ ...p, viewBox: '0 0 110 110' }),
    () => null,
    () => {
      throw Error('missing');
    },
  ])
    assert.equal(liftOccurrence(bad(change), '職', '戠'), null);
  const mismatch = { ...strokes, 職: strokes.職.slice().reverse() };
  assert.throws(
    () => structure.createModel({ kanji, strokes: mismatch, grouping }),
    /differs from runtime/,
  );
});

// Exercise the optional async paint separately from DOM layout. The real
// glyph and all its handlers already exist before this request completes.
function fixture(char = '織', lens = 'sound') {
  let resolve, reject;
  const task = new Promise((ok, bad) => {
    resolve = ok;
    reject = bad;
  });
  const tag = (name) => ({
    tag: name,
    isConnected: true,
    dataset: {},
    children: [],
    attrs: {},
    ownerDocument: doc,
    append(n) {
      this.children.push(n);
    },
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
  });
  const doc = { createElement: tag, createElementNS: (_, t) => tag(t) };
  const cards = cardsFor(char, lens);
  for (const [i, row] of cards.entries()) {
    row.glyph = Object.assign(tag('span'), { textContent: row.char });
    if (row.rel?.kind === 'part-in')
      row.context = Object.assign(tag('span'), { textContent: char });
    row.copy = tag('span');
    row.node = { offsetTop: (i - 1) * 94, offsetHeight: 94, querySelector: () => row.copy };
  }
  const ui = {
    liftShapePlan,
    dataRef: data,
    document: doc,
    elevCards: cards,
    paused: false,
    elevatedMode: true,
    selectedChar: char,
    relationLens: lens,
    liftStructure: null,
    requests: 0,
    callbacks: {
      loadKanjiStructure: () => {
        ui.requests++;
        return task;
      },
    },
    liftList: { scrollTop: 3 },
    lift: { isConnected: true, hidden: false },
    elevScrollY: 0,
    measures: 0,
    measureLift() {
      ui.measures++;
    },
    scheduleDraw() {},
  };
  runInNewContext(
    between('function paintLiftOccurrence(', 'export function createPosterCanvas(') +
      between('  async function illuminateLift(', '  function measureLift(') +
      '\nthis.done = illuminateLift(elevCards);',
    ui,
  );
  return { ui, cards, resolve, reject };
}

test('late completion leaves a replacement selection, lens, closed or paused wall alone', async () => {
  for (const change of [
    (ui) => {
      ui.elevCards = [...ui.elevCards];
    },
    (ui) => {
      ui.selectedChar = '識';
    },
    (ui) => {
      ui.relationLens = 'radical';
    },
    (ui) => {
      ui.paused = true;
    },
    (ui) => {
      ui.elevatedMode = false;
    },
    (ui) => {
      ui.lift.hidden = true;
    },
    (ui) => {
      ui.lift.isConnected = false;
    },
    (ui) => {
      ui.elevCards[0].glyph.isConnected = false;
    },
  ]) {
    const { ui, cards, resolve } = fixture();
    change(ui);
    resolve(model);
    await ui.done;
    assert.equal(cards[0].glyph.children.length, 0);
    assert.equal(cards[0].glyph.textContent, '織');
    assert.equal(ui.measures, 0);
  }
  for (const how of ['unavailable', 'throw']) {
    const { ui, cards, resolve, reject } = fixture();
    if (how === 'throw') reject(Error('offline'));
    else resolve(null);
    await ui.done;
    assert.equal(
      cards.some((r) => r.glyph.children.length),
      false,
    );
    await ui.illuminateLift(cards);
    assert.equal(ui.requests, 1);
  }
});

test('a real display uses only one SVG, original host paths and the existing native name', async () => {
  const { ui, cards, resolve } = fixture();
  const lead = cards[0].glyph;
  assert.equal(lead.children.length, 0);
  resolve(model);
  await ui.done;
  for (const row of cards) {
    const glyph = row.glyph;
    assert.equal(glyph.textContent, row.char);
    if (row.char === '戠') {
      assert.equal(glyph.children.length, 0);
      continue;
    }
    assert.equal(glyph.children.length, 1);
    const svg = glyph.children[0];
    assert.equal(svg.attrs['aria-hidden'], 'true');
    assert.equal(svg.attrs['focusable'], 'false');
    assert.equal(svg.attrs.viewBox, '0 0 109 109');
    assert.deepEqual(
      svg.children.map((n) => n.attrs.d),
      strokes[row.char],
    );
    const hot = svg.children.flatMap((p, i) => (p.attrs.class === 'kp-lift-shared' ? [i] : []));
    assert.deepEqual(hot, liftOccurrence(model, row.char, '戠').indices);
  }
  assert.equal(ui.measures, 0);
});

test('an explicit example marks one exact occurrence and preserves the existing destination', async () => {
  const { ui, cards, resolve } = fixture('森', 'parts');
  resolve(model);
  await ui.done;
  const row = cards.find((r) => r.char === '木');
  assert.equal(row.glyph.textContent, '木');
  assert.equal(row.glyph.children.length, 0);
  assert.equal(row.context.textContent, '森');
  assert.equal(row.context.children[0].children.length, 12);
  assert.equal(row.copy.children[0].textContent, '1 of 3 marked');
  assert.equal(ui.measures, 1);
  assert.equal(ui.elevScrollY, 3);
});

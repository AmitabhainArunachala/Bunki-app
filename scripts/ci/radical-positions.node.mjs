import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import {
  describeRadical,
  radicalStandsLeft,
} from '../../prototypes/corridor/modules/kanji-parts.mjs';
import { radicalDestination } from '../../prototypes/corridor/modules/radical-room.mjs';
const load = (path) =>
  readFileSync(new URL('../../prototypes/corridor/' + path, import.meta.url), 'utf8');
const source = (name) => load('modules/' + name + '.mjs');
const lib = source('library');
const sheetSrc = source('kanji-sheet');
const world = source('worlds');
const table = JSON.parse(load('data/share_alike/radicals214.json'));
const core = (await import('../../prototypes/corridor/reference-core.js')).default;
for (const [number, base, name, written] of [
  [32, 'つち', 'つちへん', '土偏'],
  [78, 'がつ', 'がつへん', '歹偏'],
  [127, 'らいすき', 'すきへん', '耒偏'],
]) {
  test('The plain name and the left-side name are distinct for ' + table[number].c, () => {
    const family = describeRadical(table[number]);
    assert.equal(family.base, base);
    assert.equal(family.name, name);
    assert.equal(family.written, written);
  });
}
function extract(src, start, end) {
  const a = src.indexOf(start);
  const b = src.indexOf(end, a + 1);
  assert(a !== -1 && b !== -1, start + ' -> ' + end);
  return src.slice(a, b);
}
const fn = (src, name) => extract(src, 'function ' + name + '(', '\n}') + '\n}\n';
const declarations = [
  ...['radicalAt', 'kanjiPartsDeep', 'radicalInKanji'].map((name) => fn(lib, name)),
  fn(world, 'renderKanjiClassifications'),
  extract(sheetSrc, 'const KS_RADICAL_AS_WRITTEN =', 'const KS_KKLD_TITLE'),
  extract(sheetSrc, 'const KS_INTERNAL_ID_RE =', ';\n') + ';',
  ...[
    'ksEl',
    'ksTx',
    'ksSanitizeComponentLiteral',
    'ksMarkJapanese',
    'ksAppendWithKanji',
    'ksTileSub',
  ].map((name) => fn(sheetSrc, name)),
  'function parts(k, radInfo, radicalClass, deps, node) {',
  'const inspection = null; const builtSec = doc.createElement("div");',
  extract(sheetSrc, '  const radForm = ', '  // Directed variant badges'),
  extract(sheetSrc, '  const uniqueParts = [];', '    builtSec.append(partsWrap);'),
  '    builtSec.append(partsWrap);',
  '  }',
  '  return builtSec;',
  '}',
  '({renderKanjiClassifications, parts})',
].join('\n');
function element(tag, className = '', content = '') {
  return {
    tag,
    className,
    content,
    dataset: {},
    children: [],
    attrs: {},
    listeners: {},
    get textContent() {
      return this.content + this.children.map((c) => c.textContent).join('');
    },
    set textContent(s) {
      this.content = s;
    },
    get childElementCount() {
      return this.children.length;
    },
    append(...items) {
      this.children.push(...items);
    },
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    addEventListener(k, callback) {
      this.listeners[k] = callback;
    },
    click() {
      this.listeners.click();
    },
  };
}
const doc = { createElement: element, createTextNode: (s) => element('text', '', s) };
function flatten(node) {
  return [node, ...node.children.flatMap(flatten)];
}
const fixtures = [
  // glyph, radical, visible parts, expected name, expected door glyph, position evidence
  ['堂', 32, '尚土', 'つち', '土', 'other'],
  ['基', 32, '其土', 'つち', '土', 'other'],
  ['地', 32, '土也', 'つちへん', '土', 'left'],
  ['場', 32, '土易', 'つちへん', '土', 'left'],
  ['土', 32, '', 'つち', '土', 'self'],
  ['火', 86, '', 'ひ', '火', 'self'],
  ['灯', 86, '火丁', 'ひへん', '火', 'left'],
  ['点', 86, '占灬', 'れっか', '灬', 'other'],
  ['水', 85, '', 'みず', '水', 'self'],
  ['海', 85, '氵毎', 'さんずい', '氵', 'left'],
  ['都', 163, '者阝', 'おおざと', '阝', 'other'],
  ['陸', 170, '阝坴', 'こざとへん', '阝', 'left'],
  ['塊', 32, '土鬼', 'つち', '土', 'unknown'],
  ['点', 86, '占灬', 'れっか', '灬', 'missingInspection'],
];
for (const [id, number, printed, name, form, where] of fixtures) {
  for (const lang of ['en', 'ja']) {
    test(`Radical name, label and route agree for ${id} (${where}, ${lang})`, () => {
      const row = table[number];
      const k = { c: id, rad: number, parts: [...printed] };
      const calls = [];
      const tx = (ja, en) => (lang === 'ja' ? ja : en);
      const go = (node, options) => calls.push([node, options.invoker]);
      const mainParts = (ch) => (ch === id ? k.parts : []);
      const partCount = describeRadical(row).strokes;
      const strokes = [...Array(partCount).fill('M10 10 L30 90'), 'M65 5 L90 90'];
      const D = {
        kanji: { [id]: k },
        radInfo: table,
        radicals: {},
        strokes: where === 'unknown' ? {} : { [id]: strokes },
      };
      const deps = { D, mainParts, go, tx, bi: () => lang === 'en' };
      const api = runInNewContext(declarations, {
        doc,
        D,
        mainParts,
        tx,
        go,
        el: element,
        describeRadical,
        radicalStandsLeft,
        radicalDestination,
        kanjiReferenceRows: () => ({ classical: new Map([[id, number]]) }),
        kanjiFacts: (ch) => (ch === id ? { radicalSchemes: { classical: number } } : null),
        classicalRadicalHits: () => [id],
        entryRow: (cls, open, ...items) => {
          const door = element('button', cls);
          door.append(...items);
          door.addEventListener('click', () => open(door));
          return door;
        },
        toSources() {},
      });
      const node = { from: 'entry', id };
      const facts = api.renderKanjiClassifications(null, id, node, { fact: true });
      assert.equal(api.renderKanjiClassifications(null, '無', node, { fact: true }), null);
      const shown = (form === id ? '' : form + ' ') + name;
      assert.equal(facts.door.textContent, tx('部首 ', 'Radical ') + shown);
      assert.equal(
        facts.door.attrs['aria-label'],
        tx('部首 ' + shown + ' の漢字をすべて見る', 'Radical ' + shown + ': see every kanji'),
      );
      assert(facts.notes[0].textContent.endsWith(name));
      facts.door.click();
      const [headTarget, invoker] = calls.shift();
      assert.equal(invoker, facts.door);
      assert.equal(headTarget.by, 'classical-radical');
      assert.equal(headTarget.value, number);
      assert.equal(headTarget.from, node.from);
      if (where !== 'self') assert.equal(headTarget.form, form);
      const other = element('div');
      api.renderKanjiClassifications(other, id, node);
      assert.equal(flatten(other).find((el) => el.className === 'rad-sub').textContent, name);
      other.children[0].click();
      assert.deepEqual(calls.shift()[0], headTarget);
      const inspection =
        where === 'missingInspection' ? null : { radical_form_used: row.c, radical_glyph: row.c };
      const parts = api.parts(k, inspection, facts, deps, node);
      const tiles = flatten(parts).filter((el) => el.dataset.component);
      const radicals = tiles.filter((el) => el.dataset.radical);
      assert.equal(radicals.length, where === 'self' ? 0 : 1);
      if (where === 'self') return;
      const [tile] = radicals;
      assert.equal(tile.dataset.component, form);
      assert.equal(flatten(tile).find((el) => el.className === 'kj-tile-title').textContent, name);
      tile.click();
      const [tileTarget, source] = calls.shift();
      assert.deepEqual(tileTarget, headTarget);
      assert.equal(source, tile);
      const normal = tiles.find((el) => !el.dataset.radical);
      normal.click();
      const [normalTarget] = calls.shift();
      assert.equal(normalTarget.t, 'kanji');
      assert.equal(normalTarget.id, normal.dataset.component);
    });
  }
}

for (const lang of ['en', 'ja']) {
  test('The radical page gives the whole count above the position groups in ' + lang, () => {
    const tx = (ja, en) => (lang === 'ja' ? ja : en);
    const sheet = element('div');
    sheet.classList = { add() {} };
    const chars = [...'土地場基堂塁'];
    const D = {
      kanji: Object.fromEntries(chars.map((c) => [c, { c }])),
      radInfo: table,
      kmeta: Object.fromEntries([...'地場基堂'].map((c) => [c, { jlpt: 'N3' }])),
      radicals: { 土: { kanji: ['地', '城', '圧', '別'] } },
    };
    D.kanji['別'] = { c: '別' };
    let complete = true;
    let includeSelf = true;
    for (const ch of chars) D.kanji[ch].rad = 32;
    const code = [
      fn(lib, 'radicalInKanji'),
      fn(lib, 'radicalPageGlyph'),
      fn(lib, 'renderRadicalPage'),
      fn(load('corridor.js'), 'livingParts'),
      '({render:renderRadicalPage, describe:radicalInKanji, parts:livingParts})',
    ].join('\n');
    const { render, describe, parts } = runInNewContext(code, {
      D,
      tx,
      bi: () => lang === 'en',
      el: element,
      describeRadical,
      // A classified shape with an unavailable family count must never claim zero.
      kanjiReferenceRows: () => ({ classical: new Map(chars.map((c) => [c, 32])) }),
      mainParts: () => ['土'],
      kanjiPartsDeep: () => new Set(['土']),
      withEn: (el, en) => {
        if (lang === 'en') el.textContent = en;
        return el;
      },
      kanjiFactsState: () => (complete ? 'complete' : 'loading'),
      kanjiFactsStatus() {},
      classicalRadicalHits: () => (complete ? (includeSelf ? chars : chars.slice(1)) : []),
      radicalAt: (c) => '地場'.includes(c),
      kanjiTile: (c) => element('button', 'cat-glyph', c),
    });
    render(sheet, { value: 32 });
    const nodes = flatten(sheet);
    const total = nodes.filter((e) => e.className.includes('radical-total'));
    assert.equal(total.length, 1);
    const checkDoors = (expected) => {
      for (const ch of ['地', '堂']) {
        const details = describe(ch);
        assert.equal(details.count, expected);
        const [part] = parts(ch);
        assert.equal(part.title, ch === '地' ? 'つちへん' : 'つち');
        if (expected)
          assert.match(
            part.sub,
            new RegExp(lang === 'en' ? expected + ' kanji$' : '全' + expected + '字$'),
          );
        else assert.doesNotMatch(part.sub, /\d/u);
        assert.doesNotMatch(part.sub, /\b0 kanji\b/u);
      }
    };
    checkDoors(6);
    assert(
      nodes.some(
        (n) =>
          n.className.includes('radical-place') &&
          n.textContent.includes('土') &&
          n.textContent.includes('つちへん') &&
          n.textContent.includes('つち）'),
      ),
    );
    assert.match(
      total[0].textContent,
      lang === 'ja' ? /全6字.*土.*ほか5字/u : /6 kanji.*土.*5 others/u,
    );
    const first = nodes.find((e) => e.dataset.sec === 'radical-everyday');
    assert(nodes.indexOf(total[0]) < nodes.indexOf(first));
    assert.match(first.textContent, /2/u);
    const grids = nodes.filter((e) => e.className.includes('radical-grid'));
    assert.deepEqual(
      grids.map((e) => e.children.length),
      [2, 2, 1, 1],
    );
    includeSelf = false;
    const noSelf = element('div');
    noSelf.classList = sheet.classList;
    render(noSelf, { value: 32 });
    const count = flatten(noSelf).find((e) => e.className.includes('radical-total'));
    assert.match(count.textContent, lang === 'ja' ? /全5字/u : /5 kanji/u);
    assert.doesNotMatch(count.textContent, /ほか|others/u);
    checkDoors(5);
    complete = false;
    const cold = element('div');
    cold.classList = sheet.classList;
    render(cold, { value: 32 });
    assert(!flatten(cold).some((e) => e.className.includes('radical-total')));
    checkDoors(0);
  });
}

test('The parts view, family and quiz use the Finder classification without rewriting lesson records', () => {
  const kanji = JSON.parse(load('data/share_alike/kanji.json')).kanji;
  const baseline = JSON.stringify(kanji);
  const extra = JSON.parse(load('data/share_alike/reference-extra.json'));
  const index = JSON.parse(load('data/share_alike/kanji-indexes.json')).entries;
  const app = load('corridor.js');
  const D = { kanji, radInfo: table };
  const mainParts = (c) => kanji[c]?.parts || [];
  const { api, wall, scale, reference } = runInNewContext(
    [
      'let kanjiReferenceIndexFor = null, kanjiReferenceIndex = null;',
      fn(app, 'kanjiReferenceRows'),
      fn(source('return'), 'scaleKanjiParts'),
      ...['radicalAt', 'kanjiPartsDeep', 'radicalInKanji'].map((name) => fn(lib, name)),
      fn(app, 'livingParts'),
      fn(app, 'livingWorldHost'),
      fn(app, 'posterHost'),
      '({api: livingWorldHost(),wall: posterHost(),scale: scaleKanjiParts,reference: kanjiReferenceRows})',
    ].join('\n'),
    {
      D,
      loadRadicalIndex: () => assert.fail('unexpected async load'),
      loadKanjiStructure: () => assert.fail('unexpected structure load'),
      learnerLevel: () => assert.fail('unexpected level request'),
      radicalVisits: { openRadical: () => assert.fail('unexpected navigation') },
      window: { BunkiReferenceCore: core },
      mainParts,
      describeRadical,
      radicalStandsLeft,
      partGloss: () => '',
      tx: (_, en) => en,
      classicalRadicalHits: () => [],
    },
  );
  assert.equal(api.describePart('酒'), null, 'no unverified classification while loading');
  assert.equal(api.getKanji('酒').rad, null);
  assert.deepEqual([...api.findRadicalSiblings('水', '酒')], []);
  assert.deepEqual([...api.findIndexContrasts('酒')], []);
  assert(!wall.getAllKanji()['酒'].rad, 'a cold Wall cannot give a wrong hint');
  D.referenceExtra = extra;
  const groups = reference().classical;
  assert.equal(groups.size, 10384);
  const displayed = wall.getAllKanji();
  const skip = JSON.parse(load('data/share_alike/skip.json')).entries;
  assert.equal(skip.length, groups.size);
  for (const row of skip) assert.equal(groups.get(row.literal), row.radical, row.literal);
  D.radicals = Object.fromEntries(Object.values(table).map((row) => [row.c, {}]));
  const search = scale({ t: 'kanji', id: '亀' });
  assert(search.includes('乙'), 'the path back to 亀 includes its classified radical');
  assert(!search.includes('龜') || mainParts('亀').includes('龜'));
  const different = [];
  for (const [ch, rec] of Object.entries(kanji)) {
    const n = index[ch]?.radicals.classical ?? null;
    const k = api.getKanji(ch);
    assert.equal(k.rad, n, ch);
    assert.equal(displayed[ch].rad || null, n, ch);
    assert.equal(k.radChar, table[n]?.c || '', ch);
    assert.equal(k.parts, rec.parts);
    const part = api.describePart(ch);
    if (!n || describeRadical(table[n]).glyph === ch) {
      assert.equal(part, null, ch);
      continue;
    }
    assert.equal(part.number, n, ch);
    if (n === rec.rad) continue;
    different.push(ch);
    const parts = api.findParts(ch).filter((p) => p.radical);
    assert.equal(parts.length, 1, ch);
    assert.equal(parts[0].number, n, ch);
    for (const item of api.findRadicalSiblings(k.radChar, ch)) {
      assert.equal(index[item.char].radicals.classical, n, ch + item.char);
    }
    for (const choice of api.findIndexContrasts(ch)) {
      assert.notEqual(index[choice].radicals.classical, n, ch + choice);
    }
  }
  assert.equal(different.length, 57);
  assert.equal(groups.get('酒'), 164);
  D.referenceExtra = null;
  assert.equal(api.describePart('酒'), null);
  assert.equal(reference(), null);
  D.referenceExtra = { ...extra, kanjiFacts: extra.kanjiFacts.slice(1) };
  assert.equal(api.getKanji('酒').rad, null, 'no cached fallback for an invalid new source');
  D.referenceExtra = { ...extra };
  assert.equal(api.getKanji('酒').rad, 164);
  assert.notEqual(reference().classical, groups);
  assert.equal(kanji['酒'].rad, 85);
  assert.equal(kanji['頼'].rad, 154);
  assert.equal(JSON.stringify(kanji), baseline);
});

test('Today checks visible shapes against the current dictionary, including the 57 historical disagreements', () => {
  const kanji = JSON.parse(load('data/share_alike/kanji.json')).kanji;
  const rows = JSON.parse(load('data/share_alike/reference-extra.json')).kanjiFacts;
  const index = JSON.parse(load('data/share_alike/kanji-indexes.json')).entries;
  const radByGlyph = {};
  for (const row of Object.values(table)) {
    radByGlyph[row.c] = row;
    if (row.var) radByGlyph[row.var] = row;
  }
  let available = null;
  const identifies = runInNewContext(fn(source('drift'), 'todayIsRadical') + 'todayIsRadical', {
    D: { kanji, radByGlyph, radInfo: table },
    PART_WRITTEN: {},
    kanjiReferenceRows: () => available,
  });
  assert(!identifies('水', '酒'));
  assert(!identifies('土', '地'));
  available = { classical: new Map(rows.map(([ch, , n]) => [ch, n])) };
  for (const [ch, rec] of Object.entries(kanji)) {
    const n = index[ch]?.radicals.classical;
    if (!n) continue;
    assert(identifies(table[n].c, ch), ch + table[n].c);
    if (table[n].var) assert(identifies(table[n].var, ch), ch + table[n].var);
    if (n !== rec.rad) assert(!identifies(table[rec.rad].c, ch), ch);
  }
  assert(identifies('氵', '海'));
  assert(!identifies('氵', '酒'));
  assert(identifies('酉', '酒'));
  assert(identifies('阝', '院'));
  assert(identifies('阝', '部'));
});

// Finder stays a small teaching set. Each dictionary family is a view of all indexed
// glyphs including entries for which there is no stroke drawing or lesson record.
test('Full radical lists cover the complete reference, without changing teaching membership', () => {
  const extra = JSON.parse(load('data/share_alike/reference-extra.json'));
  const index = JSON.parse(load('data/share_alike/kanji-indexes.json')).entries;
  const compact = JSON.parse(load('data/share_alike/kanji.json')).kanji;
  const snapshot = JSON.stringify(extra.kanjiFacts);
  let classical = null;
  const D = { referenceExtra: extra, kanji: compact };
  const family = runInNewContext(
    fn(lib, 'radicalDictionaryEntries') +
      '\n' +
      fn(lib, 'radicalEntryMatches') +
      '\n({list:radicalDictionaryEntries, matches:radicalEntryMatches})',
    {
      D,
      kanjiReferenceRows: () => ({ classical }),
    },
  );
  assert.equal(family.list(32).length, 0);
  classical = new Map(extra.kanjiFacts.map(([glyph, , number]) => [glyph, number]));
  const grouped = new Map();
  for (const [c, facts] of Object.entries(index)) {
    const n = facts.radicals.classical;
    if (!grouped.has(n)) grouped.set(n, []);
    grouped.get(n).push(c);
  }
  const all = [];
  for (let n = 1; n <= 214; ++n) {
    const rows = family.list(n);
    const glyphs = Array.from(rows, ([c]) => c);
    assert.deepEqual(glyphs.sort(), (grouped.get(n) || []).sort(), String(n));
    assert(rows.every(([, meanings]) => Array.isArray(meanings) && meanings.length));
    all.push(...glyphs);
  }
  assert.equal(all.length, 10384);
  assert.equal(new Set(all).size, all.length);
  assert.equal(family.list(85).length, 525);
  assert.equal(family.list(75).length, 531);
  const earth = family.list(32);
  assert.equal(earth.length, 220);
  assert.equal(earth.filter((row) => family.matches(row, '  ')).length, 220);
  const hits = (q) =>
    Array.from(
      earth.filter((row) => family.matches(row, q)),
      (row) => row[0],
    );
  assert.deepEqual(hits(' 圥 '), ['圥']);
  assert(hits('MuShRoOm').includes('圥'));
  assert(hits('level ground').includes('㙊'));
  assert(hits('坦').includes('坦'));
  assert.deepEqual(hits('酒'), []);
  assert.equal(family.list(0).length, 0);
  assert.equal(!!compact.圥, false);
  assert.equal(JSON.stringify(extra.kanjiFacts), snapshot);
});

// The reference index can arrive before its readings. A non-null record with
// only an index number must go through the same pending/retry path as a cold open.
test('The shared sheet waits for readings on index-only entries and settles on a real missing reading', () => {
  const decide = runInNewContext(fn(sheetSrc, 'needsKanjiLookup') + '\nneedsKanjiLookup');
  const deps = { kanjiDataLoaded: false, loadMissingKanjiData() {} };
  const partial = { c: '圥', wallUnlocked: true, m: '', on: [], kun: [] };
  assert.equal(decide(null, deps), true);
  assert.equal(decide(partial, deps), true);
  assert.equal(decide({ ...partial, on: ['ロク'] }, deps), false);
  assert.equal(decide({ ...partial, kun: ['きのこ'] }, deps), false);
  assert.equal(decide({ ...partial, c: '㙊', m: 'an area of level ground' }, deps), false);
  assert.equal(decide({ ...partial, wallUnlocked: false }, deps), false);
  assert.equal(decide(partial, { ...deps, kanjiDataLoaded: true }), false);
  assert.equal(decide(null, { ...deps, kanjiDataLoaded: true }), false);
  assert.equal(decide(partial, {}), false);
});

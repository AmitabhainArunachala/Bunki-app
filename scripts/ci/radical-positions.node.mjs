import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describeRadical, radicalStandsLeft } from '../../prototypes/corridor/modules/kanji-parts.mjs';
const load = path=>readFileSync(new URL('../../prototypes/corridor/'+path,import.meta.url),'utf8');
const source = name=>load('modules/'+name+'.mjs');
const lib = source('library');
const sheetSrc = source('kanji-sheet');
const world = source('worlds');
const table = JSON.parse(load('data/share_alike/radicals214.json'));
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
  ...['ksEl', 'ksTx', 'ksSanitizeComponentLiteral', 'ksMarkJapanese', 'ksAppendWithKanji', 'ksTileSub']
    .map((name) => fn(sheetSrc, name)),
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
    tag, className, content, dataset: {}, children: [], attrs: {}, listeners: {},
    get textContent() { return this.content + this.children.map((c) => c.textContent).join(''); },
    set textContent(s) { this.content = s; },
    get childElementCount() { return this.children.length; },
    append(...items) { this.children.push(...items); },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(k, callback) { this.listeners[k] = callback; },
    click() { this.listeners.click(); },
  };
}
const doc = { createElement: element, createTextNode: (s) => element('text', '', s) };
function flatten(node) { return [node, ...node.children.flatMap(flatten)]; }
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
      const tx = (ja, en) => lang === 'ja' ? ja : en;
      const go = (node, options) => calls.push([node, options.invoker]);
      const mainParts = (ch) => ch === id ? k.parts : [];
      const partCount = describeRadical(row).strokes;
      const strokes = [...Array(partCount).fill('M10 10 L30 90'), 'M65 5 L90 90'];
      const D = { kanji: { [id]: k }, radInfo: table, radicals: {},
        strokes: where === 'unknown' ? {} : { [id]: strokes } };
      const deps = { D, mainParts, go, tx, bi: () => lang === 'en' };
      const api = runInNewContext(declarations, {
        doc, D, mainParts, tx, go, el: element, describeRadical, radicalStandsLeft,
        kanjiFacts: (ch) => ch === id ? { radicalSchemes: { classical: number } } : null,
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
      assert.equal(facts.door.attrs['aria-label'], tx('部首 ' + shown + ' の漢字をすべて見る', 'Radical ' + shown + ': see every kanji'));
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
      const inspection = where === 'missingInspection' ? null :
        { radical_form_used: row.c, radical_glyph: row.c };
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

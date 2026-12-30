import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { radicalDestination } from '../../prototypes/corridor/modules/radical-room.mjs';
const dir = 'prototypes/corridor/';
const read = (p) => readFileSync(dir + p, 'utf8');
const src = read('modules/worlds.mjs');
function fn(n) {
  const at = src.indexOf('function ' + n + '(');
  assert.notEqual(at, -1);
  return src.slice(at, src.indexOf('\n}', at) + 2);
}
function el(tag, cls, text) {
  return {
    tag,
    cls,
    text,
    dataset: {},
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
    setAttribute(k, v) {
      this[k] = v;
    },
    addEventListener(k, fn) {
      this[k] = fn;
    },
  };
}
function host(complete = true) {
  const rows = [
    ['場', ['place'], 32, 33],
    ['土', ['soil'], 32, null],
    ['㙊', ['field'], 32, null],
    ['酒', ['sake'], 164, 85],
  ];
  const D = {
    kanji: { 場: { rad: 32 }, 酒: { rad: 85 } },
    radInfo: { 32: { c: '土', name: 'つちへん', base: 'つち' } },
    referenceExtra: { kanjiFacts: rows },
  };
  const data = {
    D,
    tx: (ja, en) => en,
    el,
    kanjiFactsState: () => (complete ? 'complete' : 'failed'),
    radicalDestination,
    radicalInKanji: (c) =>
      c === '場'
        ? { number: 32, glyph: '土', form: '土', name: 'つちへん', left: true, visible: true }
        : null,
    radicalIndexFor: () => ({
      complete: true,
      group: (n) => (n === 32 ? { complete: true, chars: ['土', '場', '㙊'] } : null),
      forKanji: (c) => ({ name: c === '場' ? 'つちへん' : 'つち', display: '土' }),
    }),
    kanjiFacts: (c) => {
      const r = rows.find((row) => row[0] === c);
      return r ? { radicalSchemes: { classical: r[2], nelson: r[3] } } : null;
    },
    kanjiFinderUniverse: () => Object.keys(D.kanji),
    go: (node, options) => {
      data.current = { node, options };
    },
  };
  const f = runInNewContext(
    [
      fn('classicalRadicalHits'),
      fn('renderKanjiClassifications'),
      '({classicalRadicalHits,renderKanjiClassifications})',
    ].join('\n'),
    data,
  );
  return { data, ...f };
}
test('use the dictionary beyond classroom kanji, with neither missing nor Nelson entries', () => {
  const f = host();
  assert.deepEqual([...f.classicalRadicalHits(32)], ['土', '場', '㙊']);
  assert.deepEqual([...f.classicalRadicalHits(85)], []);
  assert.deepEqual([...f.classicalRadicalHits(164)], ['酒']);
  assert.deepEqual([...host(false).classicalRadicalHits(32)], []);
});
test('two ways to the same set, with the name fitted to the letter', () => {
  for (const c of ['場', '土']) {
    const f = host(),
      from = { index: 63 };
    const head = f.renderKanjiClassifications({}, c, { from }, { fact: true });
    assert.equal(head.name, c === '場' ? 'つちへん' : 'つち');
    head.door.click();
    assert.deepEqual(
      { ...f.data.current.node },
      { ...radicalDestination(32, from, c), ...(c === '場' ? { form: '土' } : {}) },
    );
    assert.equal(f.data.current.options.invoker, head.door);
    const tile = el('button');
    head.open(tile);
    assert.equal(f.data.current.options.invoker, tile);
    assert.equal(f.data.current.node.radicalExample, c);
  }
});
test('the real component, full list and offline build have the same doors', () => {
  assert.match(read('modules/kanji-sheet.mjs'), /radicalClass\.open\(tile\)/);
  assert.match(read('modules/radical-room.mjs'), /export function presentGroup\(sheet, node/);
  assert.match(
    read('modules/library.mjs'),
    /if \(by === 'classical-radical'\) \{ renderRadicalPage\(sheet, node\);/,
  );
  for (const n of ['radical-room', 'radical-index']) {
    assert.ok(read('sw.js').includes("'modules/" + n + ".mjs'"));
    assert.ok(
      readFileSync('scripts/build-corridor-site.mjs', 'utf8').includes("'modules/" + n + ".mjs'"),
    );
  }
});

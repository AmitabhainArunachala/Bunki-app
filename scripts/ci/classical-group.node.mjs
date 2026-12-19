import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  radicalIndexFor,
  radicalDestination,
  presentGroup,
  byStroke,
} from '../../prototypes/corridor/modules/radical-room.mjs';
function el(tag, cls, textContent = '') {
  return {
    tag,
    cls,
    textContent,
    children: [],
    dataset: {},
    attrs: {},
    append(...x) {
      this.children.push(...x);
    },
    addEventListener(k, fn) {
      this[k] = fn;
    },
    setAttribute(k, v) {
      this.attrs[k] = v;
    },
    focus() {
      this.focused = true;
    },
    scrollIntoView() {
      this.shown = true;
    },
  };
}
const tx = (ja, en) => en;
test('a radical destination keeps the chosen character and its exact source', () => {
  const from = { passage: 'story', index: 98 };
  assert.deepEqual(radicalDestination(32, from, '場'), {
    t: 'catalog',
    id: 'classical-radical:32',
    by: 'classical-radical',
    value: 32,
    from,
    radicalExample: '場',
  });
  const chars = ['土', '地', '坊', '塚', '塚'];
  const data = Object.fromEntries(
    chars.map((c, i) => [c, { strokeCounts: [[3, 6, 7, 12, 13][i]] }]),
  );
  const groups = byStroke(chars, data);
  assert.deepEqual([...groups.keys()], [3, 6, 7, 12, 13]);
  assert.deepEqual([...groups.values()].flat(), chars);
});
test('do not label a partial or replaced index as a complete list', () => {
  const data = { radInfo: {} },
    a = radicalIndexFor(data);
  assert.strictEqual(radicalIndexFor(data), a);
  const host = el('section');
  assert.equal(presentGroup(host, { value: 32 }, { data }), false);
  data.referenceExtra = {};
  assert.notStrictEqual(radicalIndexFor(data), a);
  assert.equal(host.children.length, 0);
});
if (process.env.CHECK_WHOLE_INDEX === '1')
  test('all 214 lists, true names, rare glyph doors, stroke jumps and return settings', () => {
    const read = (stem) =>
      JSON.parse(readFileSync('prototypes/corridor/data/share_alike/' + stem + '.json', 'utf8'));
    const data = {
      kanjiIndexes: read('kanji-indexes'),
      radInfo: read('radicals214'),
      referenceExtra: read('reference-extra'),
    };
    const meaningMap = new Map(data.referenceExtra.kanjiFacts.map(([c, gloss]) => [c, gloss[0]]));
    const seen = new Set(),
      source = { passage: 'test', index: 66 };
    let opened;
    const deps = {
      data,
      el,
      tx,
      go: (entry, options) => {
        opened = [entry, options];
      },
      meaning: (c) => meaningMap.get(c),
      saved: (c) => c === '地',
    };
    const walk = (root) => [root, ...root.children.flatMap(walk)];
    for (let n = 1; n <= 214; n++) {
      const node = radicalDestination(n, source, n === 32 ? '場' : null),
        section = el('div');
      assert.ok(presentGroup(section, node, deps));
      const all = walk(section);
      const cells = all.filter((x) => x.dataset.radicalLetter);
      assert.equal(cells.length, radicalIndexFor(data).group(n).total);
      const jump = all.find((x) => x.tag === 'select');
      jump.value = jump.children.at(-1).value;
      jump.change();
      assert.equal(cells.filter((x) => x.focused && x.shown).length, 1);
      if (n === 32) {
        assert.ok(all.some((x) => x.textContent === 'つちへん'));
        assert.ok(all.some((x) => x.textContent === 'つち'));
        assert.ok(
          cells.some((x) => x.dataset.saved === 'true' && x.dataset.radicalLetter === '地'),
        );
        assert.ok(
          cells.some((x) => x.dataset.origin === 'true' && x.dataset.radicalLetter === '場'),
        );
        const key = all.find((x) => x.cls === 'radical-set-gloss');
        key.click();
        const again = el('div');
        assert.ok(presentGroup(again, node, deps));
        assert.equal(again.children[0].dataset.meanings, 'true');
      }
      for (const cell of cells) {
        const c = cell.dataset.radicalLetter;
        assert.ok(!seen.has(c));
        seen.add(c);
        cell.click();
        assert.deepEqual(opened[0], { t: 'kanji', id: c, from: source });
        assert.strictEqual(opened[1].invoker, cell);
        assert.equal(cell.id, 'radical-letter-' + c.codePointAt(0).toString(16));
      }
    }
    assert.equal(seen.size, 10384);
  });

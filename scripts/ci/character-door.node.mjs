import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
const source = readFileSync('prototypes/corridor/corridor.js', 'utf8');
const a = source.indexOf('function lensDoor(');
const actual = source.slice(a, source.indexOf('\n}', a) + 2);
function fixture() {
  const doors = new WeakMap(),
    calls = [];
  const D = { kanji: { 場: {}, 空: {}, 酒: {} }, strokes: { '𠮟': ['M1,1'] } };
  const door = runInNewContext(actual + '\nlensDoor', {
    D,
    tx: (j, e) => e,
    recordEpoch: 9,
    FLAGSHIP_LIVING: new Set(),
    window: {},
    livingWordDoors: doors,
    selectedLivingWord: (node, record) => {
      calls.push(node.id);
      return record;
    },
    el: (tag, cls, text) => ({
      tag,
      cls,
      text,
      dataset: {},
      setAttribute(name, value) {
        this[name] = value;
      },
      append(...v) {
        this.children = v;
      },
      classList: { add() {} },
    }),
  });
  return { door, doors, calls };
}
test('a bare character opens without a lexical choice, even when a homograph exists', () => {
  const { door, doors, calls } = fixture();
  for (const c of ['場', '空', '酒', '𠮟']) {
    const el = door(c);
    assert.equal(el.children[0]['aria-hidden'], 'true');
    assert.equal(el.dataset.livingWorld, c);
    assert.deepEqual({ ...doors.get(el) }, { kind: 'kanji', term: c, epoch: 9 });
    assert.ok(Object.isFrozen(doors.get(el)));
  }
  assert.deepEqual(calls, []);
  assert.match(
    source,
    /enterLiving\(\{text:\s*word\.term, word:\s*word\.kind === 'kanji' \? null : word, opener:\s*door\}\)/,
  );
});
test('the homographic word keeps its selected record and rejects incomplete requests', () => {
  const { door, doors, calls } = fixture(),
    rec = { r: 'から', m: 'empty' };
  assert.equal(doors.get(door('空', { t: 'word', id: '空' }, rec)), rec);
  assert.deepEqual(calls, ['空']);
  assert.equal(door('酒', { t: 'kanji', id: '場' }), null);
  assert.equal(door('空', { t: 'word' }), null);
  assert.equal(door('酒場'), null);
  assert.equal(door(' '), null);
});

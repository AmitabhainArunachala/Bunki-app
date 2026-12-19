import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const world = readFileSync(
  new URL('../../prototypes/corridor/sky/star7/sky-world.js', import.meta.url),
  'utf8',
);
const i = world.indexOf('W.hintStar ='),
  j = world.indexOf('if (window.BunkiSkyWeb)', i);
assert.ok(i > 0 && j > i);
function cue() {
  const S = { W: 320 },
    st = {
      guideK: 0,
      sel: -1,
      word: -1,
      hits: [0, 1],
      fly: { arrive: true },
      cs: [32, 29],
      sx: [110, 92],
      sy: [181, 85],
      dx: [4, 3],
      dy: [-2, 1],
      words: [[0], [1]],
    };
  const W = {
    star: st,
    D: {
      kanji: [['空'], ['語']],
      words: [
        ['空港', 0, 0, 0, [0]],
        ['英語', 0, 0, 0, [1]],
      ],
    },
    pick: (x, y, r) =>
      r === 0 && x === 114 && y === 179
        ? { t: 's', i: 0 }
        : r === 0 && x === 95 && y === 86
          ? { t: 's', i: 1 }
          : null,
  };
  runInNewContext(world.slice(i, j), { W, S });
  return { S, W, st };
}
test('A named cue follows the projected moving target and its true word index, including index zero', () => {
  const { W, st, S } = cue();
  assert.equal(W.hintStar('en', true), 'Tap 空');
  assert.equal(W.namedHint, true);
  assert.equal(W.hintStar('ja', true), '空をタップ');
  assert.equal(W.hintStar('ja', false), '空を選ぶ');
  st.guideK = 1;
  S.W = 460;
  assert.equal(W.hintStar('en', false), 'Click 語 for words');
  assert.equal(W.hintStar('ja', false), '語を選んで言葉を見る');
  st.hits = [];
  assert.equal(W.hintStar('en', true), '');
  assert.equal(W.namedHint, false);
});
test('Revoke the name if its center chooses a word, a different star or nothing, or when the data does not support it', () => {
  for (const perturb of [
    ({ W }) => (W.pick = () => ({ t: 'w', i: 0 })),
    ({ W }) => (W.pick = () => ({ t: 's', i: 1 })),
    ({ W }) => (W.pick = () => null),
    ({ st }) => (st.hits = [1]),
    ({ st }) => (st.cs[0] = 27.99),
    ({ st }) => (st.words[0] = []),
    ({ st }) => (st.words[0] = [1]),
    ({ st }) => (st.words[0] = [99]),
    ({ st }) => (st.fly = { arc: true }),
    ({ st }) => (st.wv = {}),
    ({ st }) => (st.wvOut = {}),
    ({ st }) => (st.guideK = -1),
    ({ W }) => (W.D.kanji[0][0] = '<空>'),
    ({ st }) => (st.dx[0] = 8),
  ]) {
    const e = cue();
    assert.equal(e.W.hintStar('en', true), 'Tap 空');
    perturb(e);
    assert.equal(e.W.hintStar('en', true), 'Tap a star');
    assert.equal(e.W.namedHint, false);
  }
});

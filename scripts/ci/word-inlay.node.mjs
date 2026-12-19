import test from 'node:test';
import assert from 'node:assert/strict';
import {
  wordBranches,
  inlayFrame,
  makeWordInlay,
} from '../../prototypes/corridor/sky/star7/word-inlay.mjs';

function sample() {
  const words = [
    ['英語', 'えいご', [0, 1]],
    ['英訳', 'えいやく', [0, 2]],
    ['語る', 'かたる', [1]],
    ['英英', 'えいえい', [0]],
    ['語学', 'ごがく', [1, 3]],
    ['語る', '', [1]],
    ['別', 'べつ', [0]],
    ['海', 'うみ', [5]],
  ].map(([text, reading, members], id) => ({ id, text, reading, members }));
  const kanji = ['英', '語', '訳', '学', '別', '海'].map((text, id) => ({
    id,
    text,
    words: [[0, 1, 3, 5, 7], [0, 2, 4, 5, 6], [1], [4], [6], [7]][id],
  }));
  const index = { word: (i) => words[i] || null, character: (i) => kanji[i] || null };
  const lay = {
    nar: true,
    capY: 204,
    W: 320,
    H: 688,
    text: '英語',
    wi: 0,
    groups: [
      {
        k: 0,
        ch: '英',
        rdT: 'えい',
        glT: 'english',
        rows: [{ wi: 1, text: '英訳' }, { wi: 0 }, { wi: 7 }],
      },
      { k: 1, ch: '語', rdT: 'ご', glT: 'word', rows: [{ wi: 4 }, { wi: 2 }, { wi: 5 }] },
    ],
    glyphs: [
      { ch: '英', k: 0 },
      { ch: '語', k: 1 },
    ],
  };
  const v = { wi: 0, cap: { w: 211, h: 101 }, a: 1, lay };
  const S = { W: 320, H: 688, foot: 60, look: 'night', px: 160 };
  const W = { star: { wv: v, ok: true, fzS: 0, con: [0, 0] }, lens: 'star', ready: true };
  return { index, lay, v, S, W, words, kanji };
}
test('under each glyph, its reciprocal neighbors in engine order followed by other real postings only', () => {
  const { index, v } = sample();
  const groups = wordBranches(index, v);
  assert.deepEqual(
    groups.map((g) => [g.k, g.ch, g.reading, g.rows.map((x) => x.id)]),
    [
      [0, '英', 'えい', [1, 3]],
      [1, '語', 'ご', [4, 2]],
    ],
  );
  assert.equal(groups[1].rows[1].reading, 'かたる');
  assert.deepEqual(groups[0].rows[1].marks, [0, 1]);
});
test('do not split whole readings, infer a gloss or repeat a glyph, expose every valid character after the third', () => {
  const { index, words, lay, v, kanji } = sample();
  lay.text = words[0].text = '英英訳語学';
  words[0].members = [0, 2, 1, 3];
  kanji[2].words.push(0);
  kanji[3].words.push(0);
  lay.groups = [{ k: 0, ch: '英', rdT: '' }];
  lay.glyphs = [0, 0, 2, 1, 3].map((k) => ({ k, ch: kanji[k].text }));
  const groups = wordBranches(index, v);
  assert.deepEqual(
    groups.map((g) => g.k),
    [0, 2, 1, 3],
  );
  assert.ok(groups.every((g) => g.reading === ''));
  assert.equal(groups[1].gloss, '');
});
test('omit unverified rows, decline to replace the fallback for the wrong view', () => {
  const { index, v, words, kanji } = sample();
  kanji[0].words.push(6, 1, 1);
  words[1].members = [2];
  assert.deepEqual(
    wordBranches(index, v)[0].rows.map((r) => r.id),
    [3],
  );
  v.lay.text = '英訳';
  assert.deepEqual(wordBranches(index, v), []);
  assert.deepEqual(wordBranches(index, null), []);
});
test('leave the trail, controls, caption, Kyoto and nav clear, round the geometry, decline stale or undersized frames', () => {
  const { S, v } = sample();
  let seen = 0;
  for (const [w, h] of [
    [320, 688],
    [375, 740],
    [390, 844],
    [430, 932],
    [768, 1024],
    [854, 580],
    [899, 450],
  ]) {
    Object.assign(S, { W: w, H: h });
    Object.assign(v.lay, { W: w, H: h });
    const f = inlayFrame(S, v);
    if (h >= 688) assert.ok(f);
    if (!f) continue;
    assert.ok(f.left >= 42 && f.left + f.width <= w - 72 && f.width >= 206);
    assert.ok(f.top >= 305 && f.top + f.height <= h - 60 - 110 && f.height >= 90);
    assert.ok([f.left, f.top, f.width, f.height].every(Number.isInteger));
    seen++;
  }
  assert.ok(seen >= 5);
  const a = sample();
  a.v.lay.W++;
  assert.equal(inlayFrame(a.S, a.v), null);
  const b = sample();
  b.v.cap = null;
  assert.equal(inlayFrame(b.S, b.v), null);
  const c = sample();
  c.v.lay.nar = false;
  assert.equal(inlayFrame(c.S, c.v), null);
  const d = sample();
  d.v.cap.h = 680;
  assert.equal(inlayFrame(d.S, d.v), null);
});
class El {
  constructor(tag, doc) {
    this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
    this.dataset = {};
    this.style = {
      setProperty(k, v) {
        this[k] = v;
      },
    };
    this.events = {};
    this.children = [];
    this.attrs = {};
    this.classList = {
      toggle() {},
      add() {},
      remove() {},
      contains() {
        return false;
      },
    };
  }
  setAttribute(k, v) {
    this.attrs[k] = String(v);
  }
  removeAttribute(k) {
    delete this.attrs[k];
  }
  append(...a) {
    for (const e of a) {
      this.children.push(e);
      if (typeof e === 'object') e.parentNode = this;
    }
  }
  replaceChildren(...a) {
    this.children = [];
    this.append(...a);
  }
  addEventListener(k, h) {
    (this.events[k] ??= []).push(h);
  }
  remove() {
    if (this.parentNode)
      this.parentNode.children = this.parentNode.children.filter((x) => x !== this);
  }
  getBoundingClientRect() {
    return { x: 0, y: 10, left: 0, top: 10, right: 70, bottom: 50, width: 70, height: 40 };
  }
  contains(t) {
    return t === this || this.children.some((c) => c.contains?.(t));
  }
  fire(k) {
    for (const h of this.events[k] || [])
      h({
        stopPropagation() {},
        target: this,
        currentTarget: this,
        preventDefault() {},
        detail: 1,
      });
  }
}
function scene() {
  const doc = { createElement: (t) => new El(t, doc), createTextNode: (t) => String(t) };
  const ui = new El('div', doc);
  const { index, S, W, v } = sample();
  const calls = [];
  W.starWordKanji = (k) => calls.push(['k', k]);
  W.starWordOpen = (i, o) => calls.push(['w', i, o]);
  const view = makeWordInlay({ S, W, ui, index, ja: false });
  return { view, S, W, v, ui, calls };
}
function buttons(el) {
  return el?.tagName === 'BUTTON' ? [el] : (el?.children || []).flatMap(buttons);
}
test('stable live buttons, native trail calls, drawn only for the live word, stale clicks inert, teardown', () => {
  const { view, ui, v, S, W, calls } = scene();
  assert.equal(view.sync(true), v);
  const bs = buttons(ui);
  assert.ok(bs.length >= 6);
  assert.equal(view.sync(true), v);
  assert.equal(buttons(ui)[0], bs[0]);
  const head = bs.find((x) => String(x.dataset.kanji) === '1');
  const row = bs.find((x) => String(x.dataset.word) === '2');
  assert.ok(view.contains(head));
  head.fire('click');
  row.fire('click');
  assert.deepEqual(
    calls.map((c) => c.slice(0, 2)),
    [
      ['k', 1],
      ['w', 2],
    ],
  );
  assert.ok(calls[1][2].from.size >= 18);
  W.star.wv = null;
  head.fire('click');
  assert.equal(calls.length, 2);
  assert.equal(view.sync(true), null);
  W.star.wv = v;
  assert.equal(view.sync(false), null);
  S.paused = true;
  assert.equal(view.sync(true), null);
  S.paused = false;
  v.a = 0.1;
  assert.equal(view.sync(true), null);
  v.a = 1;
  assert.equal(view.sync(true), v);
  view.destroy();
  assert.equal(ui.children.length, 0);
  assert.equal(view.sync(true), null);
});
test('room between the level control and the side tools reaches both branches', () => {
  const { S, v } = sample();
  for (let width = 320; width < 900; width++) {
    S.W = v.lay.W = width;
    const frame = inlayFrame(S, v);
    assert.ok(
      frame && frame.left >= 42 && frame.left + frame.width <= width - 72 && frame.width >= 206,
    );
  }
});

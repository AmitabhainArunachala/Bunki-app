// Exercise real public books, the shipped route and the same synthetic UI as the original checks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as turn } from 'node:timers/promises';
import { runInNewContext } from 'node:vm';
import { mountPaperQuest } from '../../prototypes/corridor/modules/paper-quest.mjs';
import { originalVisit, uniqueOriginal } from '../../prototypes/corridor/modules/encounter-library.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const ids = ['n4-bookshop', 'n3-river', 'n3-nakaima-diary'].map(name => 'bunki-graded-' + name);
const books = ids.map(id => JSON.parse(read('../../prototypes/corridor/data/articles/' + id + '.json')));
const fixture = read('./paper-quest.node.mjs');
const at = fixture.indexOf('class Element {'), end = fixture.indexOf("test('three independent books", at);
assert.ok(at > 0 && end > at);
const { mount, all } = new Function('documents', 'ids', 'assert', 'mountPaperQuest',
  fixture.slice(at, end) + '\nreturn {mount,all};')(books, ids, assert, mountPaperQuest);
const fits = [0, 1, 1], answers = ['端', '橋', '箸'];
const cases = [
  // Origin token, other book and token, exact target, word, reading, fitting response.
  [220, 1, 29, 'もう一つは川沿いの道で、遠回りになる。', '道', 'みち', 0],
  [2, 2, 580, '駅の売店で傘を買い、ぬれた靴を家で乾かした。', '駅', 'えき', 1],
  [592, 0, 171, '家に帰ってから調べると、同じ言葉が別の記事にも出てきました。', '家', 'いえ', 0],
  [161, 2, 522, '動画の読み方と本文の言葉をノートの左右に分けて書くと、境界が見やすくなった。', '言葉', 'ことば', 1],
  [131, 0, 104, '知らない人の記憶が、本の中に残っていたのです。', '中', 'なか', 0],
  [429, 0, 18, '入口は狭く、初めて見る人は通り過ぎてしまうかもしれません。', '人', 'ひと', 1],
  [161, 1, 141, '言葉というのは、意味を知っているだけでは自分のものにならないらしい。', '言葉', 'ことば', 0],
  [50, 0, 151, '説明を全部読むことはできませんでしたが、地名と季節の言葉は分かりました。', '季節', 'きせつ', 1],
  [652, 0, 31, '私は雨の日に、その店へ入りました。', '雨', 'あめ', 1],
];
const cells = (m, name) => all(m.root).filter(el => el.classList.contains(name));
const text = m => cells(m, 'pq-line')[0].textContent;
const safe = value => assert.doesNotMatch(JSON.stringify(value), /[ぁ-ん一-龯]|bunki|\.json|https?:/u);
async function start(options = {}, rows = books) {
  const requested = [];
  const m = mount({ ...options, getArticle: async id => {
    requested.push(id);
    return structuredClone(rows[ids.indexOf(id)]);
  } });
  await turn();
  assert.deepEqual(requested, ids);
  return { ...m, requested };
}
function finish(m, mask = 0, order = [0, 1, 2]) {
  for (const i of order) {
    m.click('tab-' + i);
    assert.ok(!m.ui().includes(answers[i]) && !m.by('source') && !m.by('trail'));
    if (mask & (1 << i)) {
      m.click('pick-' + (1 - fits[i]));
      assert.ok(cells(m, 'pq-hint').length && !m.ui().includes(answers[i]));
    }
    m.click('pick-' + fits[i]);
  }
}
function front(m, slot) {
  assert.equal(text(m), cases[slot][3]);
  assert.equal(cells(m, 'pq-line').length, 1);
  assert.ok(!m.by('source') && !m.by('origin') && !m.by('detail-0') && !m.by('trail'));
  assert.ok(!all(m.root).some(el => ['STRONG', 'RUBY', 'RT', 'CITE', 'MARK'].includes(el.tagName)));
  assert.equal(cells(m, 'pq-gloss').length + cells(m, 'pq-hint').length, 0);
  for (const book of books) assert.ok(!m.ui().replace(text(m), '').includes(book.title));
}

test('all 96 paths keep the investigation earned on each detour, independent of finishing order', async () => {
  for (const second of [false, true]) {
    const conclusions = new Set();
    for (let first = 0; first < 3; first++) for (const step of [1, 2]) for (let mask = 0; mask < 8; mask++) {
      const m = await start();
      if (second) { finish(m); m.click('again'); }
      finish(m, mask, [first, (first + step) % 3, (first + step * 2) % 3]);
      assert.equal(m.events.finished.length, second ? 2 : 1);
      const links = m.events.finished.at(-1);
      assert.deepEqual(links, ids.map((id, index) => ({ id, index: [66, 97, 400][index] })));
      assert.equal(!!m.by('trail'), mask !== 0);
      const available = new Set();
      const discoveries = ['little marks belong', 'time when a ferry', 'waiting for news about homework'];
      for (let page = 0; page < 3; page++) {
        m.click('tab-' + page);
        if (!second) assert.equal(m.ui().includes(discoveries[page]), !!(mask & (1 << page)));
        if (m.by('trail')) {
          m.click('trail');
          const slot = cases.findIndex(entry => entry[3] === text(m));
          assert.ok(slot >= 3 && slot < 6 && (mask & (1 << (slot - 3))));
          if (mask & (1 << page)) assert.equal(slot, 3 + page);
          available.add(slot);
          front(m, slot);
          m.click('return');
          assert.equal(m.root.ownerDocument.activeElement, m.button('trail'));
        }
        m.click('loose');
        front(m, (second ? 6 : 0) + page);
        m.click('return');
      }
      assert.equal([...available].reduce((acc, slot) => acc | (1 << (slot - 3)), 0), mask);
      conclusions.add([...available].sort().join(','));
      safe(m.game.snapshot());
      assert.deepEqual(m.requested, ids);
      m.game.destroy();
    }
    assert.equal(conclusions.size, 8);
  }
});

for (const [slot, [from, to, index, quote, word, reading, good]] of cases.entries())
  test('two verified passages, real retry and exact returns for ' + word + ' at ' + index, async () => {
    const page = slot % 3, detour = slot >= 3 && slot < 6;
    const m = await start();
    if (slot >= 6) { finish(m); m.click('again'); }
    finish(m, detour ? 1 << page : 0);
    m.click('tab-' + page);
    const key = detour ? 'trail' : 'loose';
    const obsolete = m.button(key);
    obsolete.click();
    front(m, slot);
    m.click('reread');
    const both = cells(m, 'pq-action').map(el => el.textContent);
    m.click('detail-' + (1 - good));
    assert.ok(!m.by('source') && !m.by('origin'));
    assert.deepEqual(cells(m, 'pq-action').map(el => el.textContent), both);
    assert.ok(cells(m, 'pq-hint').length);
    m.click('retry-detail');
    front(m, slot);
    assert.match(m.ui(), /もう一度、この一文|Read this line again/u);
    m.click('reread');
    m.click('detail-' + good);
    const revealed = m.ui();
    obsolete.click();
    assert.equal(m.ui(), revealed);
    assert.ok(m.ui().includes(books[page].title) && m.ui().includes(books[to].title));
    const origin = cells(m, 'pq-reveal')[0].textContent;
    for (const [side, doc, i, line] of [['source', to, index, quote], ['origin', page, from, origin]]) {
      const row = books[doc], t = row.tokens[i];
      assert.deepEqual([t.s, t.r, t.b, t.c], [word, reading, word, true]);
      const body = row.tokens.map(t => t.s).join('');
      assert.equal(body.split(line).length, 2);
      assert.equal(row.tokens.slice(0, i).map(t => t.s).join('').length, body.indexOf(line) + line.indexOf(word));
      m.click(side);
      assert.deepEqual(m.events.opened.at(-1), { id: ids[doc], index: i });
      const state = m.game.snapshot();
      safe(state);
      const back = await start({ state, focusSource: true });
      assert.equal(back.ui(), revealed);
      assert.equal(back.root.ownerDocument.activeElement, back.button(side));
      assert.equal(back.button(side).id, 'paper-quest-source');
      assert.equal(all(back.root).filter(el => el.id === 'paper-quest-source').length, 1);
      assert.deepEqual(back.events.finished, []);
      back.click('return');
      assert.equal(back.root.ownerDocument.activeElement, back.button(key));
      back.click(key);
      front(back, slot);
      assert.match(back.ui(), /もう一度、この一文|Read this line again/u);
      back.game.destroy();
    }
    assert.equal(m.events.finished.length, slot >= 6 ? 2 : 1);
    m.game.destroy();
  });

function host(view = 'shelf') {
  const script = read('./paper-quest-host.node.mjs');
  const a = script.indexOf('function fixture('), b = script.indexOf("test('three doors", a);
  const app = read('../../prototypes/corridor/corridor.js');
  const functionText = name => {
    const i = app.indexOf('function ' + name + '(');
    assert.ok(i >= 0, name);
    return app.slice(i, app.indexOf('\n}', i) + 2);
  };
  assert.ok(a > 0 && b > a);
  const fixture = new Function('stories', 'functionText', 'runInNewContext', 'mountPaperQuest',
    'originalVisit', 'uniqueOriginal', script.slice(a, b) + '\nreturn fixture;');
  const h = fixture(structuredClone(books), functionText, runInNewContext,
    mountPaperQuest, originalVisit, uniqueOriginal)(view);
  // The host stub stores only a node's own text. The platform's textContent also
  // contains descendants, as in the original paper-quest.node.mjs UI fixture.
  const make = h.doc.createElement;
  h.doc.createElement = tag => {
    const node = make(tag);
    let own = '';
    Object.defineProperty(node, 'textContent', {
      get() { return own + node.children.map(child => typeof child === 'string' ? child : child.textContent).join(''); },
      set(value) { own = String(value); node.replaceChildren(); },
    });
    return node;
  };
  h.click = key => { const node = h.find(key); assert.ok(node, key); node.click(); };
  h.visit = async (detour = false) => {
    h.open();
    await turn();
    assert.equal(h.S.view, 'paper-quest');
    if (detour) h.click('pick-1');
    for (let i = 0; i < 3; i++) { h.click('tab-' + i); h.click('pick-' + fits[i]); }
  };
  return h;
}
test('both source doors round-trip to the exact question, focus and scroll in all three rooms', async () => {
  for (const view of ['search', 'dojo', 'shelf']) {
    const h = host(view);
    await h.visit(true);
    h.click('trail');
    h.click('reread');
    h.click('detail-1');
    for (const [key, index] of [['source', 522], ['origin', 161]]) {
      h.window.scrollY = 305 + index;
      h.click(key);
      assert.equal(h.S.view, 'reader');
      assert.equal(h.hits.at(-1), index);
      assert.equal(h.api.resumeLearningSource(), true);
      await turn();
      assert.equal(h.S.view, 'paper-quest');
      assert.equal(h.doc.activeElement, h.find(key));
      assert.equal(h.window.scrollY, 305 + index);
      assert.ok(h.find(cases[3][3]));
    }
    h.click('close');
    assert.equal(h.S.view, view);
    assert.equal(h.S.navigationReturns.length, 0);
  }
});
test('the last deliberate source choice wins two deferred jumps', async () => {
  const h = host(), queued = [];
  await h.visit(true);
  h.click('trail'); h.click('reread'); h.click('detail-1');
  h.ctx.roomTransition = run => queued.push(run);
  h.click('source'); h.click('origin');
  assert.equal(queued.length, 2);
  queued[0]();
  assert.deepEqual(h.hits, []);
  queued[1]();
  assert.deepEqual(h.hits, [161]);
});
test('only this reader sees the earlier lead and a truthful reread after closing Quest', async () => {
  for (const change of ['same', 'epoch', 'paired', 'bridge']) {
    const h = host();
    h.ctx.bunkiSharedStudyHost = {};
    h.ctx.__BUNKI_SHARED_INTENT_BRIDGE__ = {};
    await h.visit(true);
    h.click('trail');
    assert.ok(h.find('Read the line on your own first.'));
    h.click('close');
    if (change === 'epoch') h.ctx.recordEpoch++;
    if (change === 'paired') h.ctx.bunkiSharedStudyHost = {};
    if (change === 'bridge') h.ctx.__BUNKI_SHARED_INTENT_BRIDGE__ = {};
    await h.visit();
    assert.equal(!!h.find('trail'), change === 'same', change);
    if (change === 'same') {
      h.click('trail');
      assert.ok(h.find('Read this line again.'));
      assert.ok(h.find(cases[3][3]));
    }
    h.click('close');
    assert.deepEqual(h.hits, []);
  }
});
test('a stale host cannot open a lead or record a new front', async () => {
  const h = host();
  await h.visit(true);
  const slip = h.S.navigationReturns.at(-1).paperQuest.slip;
  safe(slip);
  const before = JSON.stringify(slip);
  h.S.review = { pending: true };
  h.click('trail');
  assert.equal(JSON.stringify(slip), before);
  assert.ok(!h.find('reread') && !h.find('source'));
  assert.deepEqual(h.hits, []);
});

test('trying both choices anew hides the extra clue without losing the line of inquiry', async () => {
  for (const language of ['ja', 'en', 'bi']) for (const i of [0, 1, 2]) {
    const m = await start({ language });
    m.click('tab-' + i);
    const choices = cells(m, 'pq-action').map(el => el.textContent);
    const miss = 'pick-' + (1 - fits[i]);
    m.click(miss);
    const side = m.ui();
    m.click(miss);
    assert.notEqual(m.ui(), side);
    assert.ok(!m.ui().includes(answers[i]) && !m.by('origin') && !m.by('source'));
    const saved = m.game.snapshot();
    safe(saved);
    const back = await start({ state: saved, language });
    assert.equal(back.ui(), m.ui());
    back.click('retry-path');
    assert.deepEqual(cells(back, 'pq-action').map(el => el.textContent), choices);
    assert.equal(cells(back, 'pq-hint').length, 0);
    finish(back);
    back.click('trail');
    front(back, 3 + i);
    back.click('return');
    back.click('again');
    finish(back);
    back.click('trail');
    front(back, 3 + i);
    assert.match(back.ui(), /もう一度、この一文|Read this line again/u);
    m.game.destroy();
    back.game.destroy();
  }
});

test('a front inside an earlier comparison, a clue, or a different question really is a reread', async () => {
  const m = await start();
  finish(m);
  m.click('tab-2');
  m.click('loose'); m.click('reread'); m.click('detail-0');
  assert.ok(m.ui().includes(cases[1][3]));
  m.click('return'); m.click('tab-1'); m.click('loose');
  front(m, 1);
  assert.match(m.ui(), /Read this line again/u);
  m.click('return'); m.click('again');
  m.click('pick-1');
  assert.ok(m.ui().includes(cases[4][3]));
  m.click('retry-path');
  finish(m, 2);
  m.click('trail');
  front(m, 3); // At the third bookmark, an unshown detour comes first.
  assert.doesNotMatch(m.ui(), /Read this line again/u);
  m.click('return'); m.click('tab-1'); m.click('trail');
  front(m, 4); // The second bookmark still owns its deliberately revisited detour.
  assert.match(m.ui(), /Read this line again/u);
  m.click('return');
  for (let i = 0; i < 3; i++) {
    m.click('tab-' + i); m.click('loose');
    front(m, 6 + i);
    assert.doesNotMatch(m.ui(), /Read this line again/u);
    m.click('return');
  }
  const n = await start();
  finish(n); n.click('again'); finish(n);
  n.click('again'); finish(n);
  for (const i of [0, 2]) {
    n.click('tab-' + i); n.click('loose');
    front(n, i);
    assert.match(n.ui(), /Read this line again/u);
    n.click('return');
  }
});
test('mismatched or unopenable anchors retire only the affected routes', async () => {
  for (const [slot, [from, to, index, line]] of cases.entries()) {
    const page = slot % 3;
    for (const [article, token] of [[page, from], [to, index]]) {
      const broken = structuredClone(books);
      broken[article].tokens[token].c = false;
      const m = await start({}, broken);
      if (slot >= 6) { finish(m); m.click('again'); }
      finish(m, 1 << page);
      m.click('tab-' + page);
      if (slot < 3) assert.ok(!m.by('loose'));
      else if (slot < 6) assert.ok(!m.by('trail'));
      else {
        m.click('loose');
        assert.notEqual(text(m), line);
        front(m, page);
      }
      assert.deepEqual(m.events.opened, []);
      m.game.destroy();
    }
  }
  for (const [page, index] of [66, 97, 400].entries()) {
    for (const fault of [{ c: false }, { b: '別' }, { f: [{ t: '別', r: 'はし' }] }, { f: [{ t: answers[page], r: 'べつ' }] }]) {
      const broken = structuredClone(books);
      Object.assign(broken[page].tokens[index], fault);
      const m = await start({}, broken);
      assert.ok(m.by('retry') && m.by('close') && !m.by('source') && !m.by('pick-0'));
      assert.deepEqual(m.events.opened, []);
      m.game.destroy();
    }
  }
});
test('a missing trail, a doubled quote or an invalid continuation cannot silently open another book', async () => {
  const m = await start();
  finish(m, 1);
  m.click('trail'); m.click('reread'); m.click('detail-1'); m.click('origin');
  const state = m.game.snapshot();
  const rows = structuredClone(books);
  rows[2].tokens.push({ s: cases[3][3] });
  const back = await start({ state }, rows);
  assert.ok(!back.by('origin') && !back.by('trail') && back.by('again'));
  assert.deepEqual(back.events.opened, []);
  for (const change of [{ trails: 0 }, { slot: 4 }, { slot: 7 }, { slot: 55 }]) {
    const invalid = await start({ state: { ...state, ...change } });
    assert.ok(!invalid.by('origin') && !invalid.by('detail-1'));
    assert.deepEqual(invalid.events.opened, []);
    assert.equal(invalid.events.finished.length, 0);
    invalid.game.destroy();
  }
});
test('both links follow shifted tokens, even with a second matching word outside the exact line', async () => {
  for (const [slot, [from, to, index]] of cases.entries()) {
    const page = slot % 3, rows = structuredClone(books);
    for (const [doc, i] of [[page, from], [to, index]]) {
      rows[doc].tokens.unshift(structuredClone(rows[doc].tokens[i]), { s: '。' });
    }
    const m = await start({}, rows);
    if (slot >= 6) { finish(m); m.click('again'); }
    finish(m, 1 << page);
    m.click('tab-' + page);
    m.click(slot >= 3 && slot < 6 ? 'trail' : 'loose');
    front(m, slot);
    m.click('reread'); m.click('detail-' + cases[slot][6]);
    m.click('origin'); m.click('source');
    assert.deepEqual(m.events.opened, [{ id: ids[page], index: from + 2 }, { id: ids[to], index: index + 2 }]);
    m.game.destroy();
  }
});

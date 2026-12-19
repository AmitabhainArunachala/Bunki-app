// A second read must change what the reader can infer using the same three books.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const path = resolve('prototypes/corridor');
const { mountPaperQuest } = await import(pathToFileURL(resolve(path, 'modules/paper-quest.mjs')));
const ids = ['n4-bookshop', 'n3-river', 'n3-nakaima-diary'].map((s) => 'bunki-graded-' + s);
const originals = ids.map((id) =>
  JSON.parse(readFileSync(resolve(path, 'data/articles', id + '.json'), 'utf8')),
);
const old = readFileSync('scripts/ci/paper-quest.node.mjs', 'utf8');
const a = old.indexOf('class Element {'),
  b = old.indexOf("test('three independent books", a);
assert.ok(a > 0 && b > a);
const { mount, all } = new Function(
  'documents',
  'ids',
  'assert',
  'mountPaperQuest',
  old.slice(a, b) + '\nreturn {mount,all};',
)(originals, ids, assert, mountPaperQuest);
const fits = [0, 1, 1],
  answers = ['端', '橋', '箸'];
const loose = [
  ['もう一つは川沿いの道で、遠回りになる。', 1, '道', 0, 'みち'],
  ['駅の売店で傘を買い、ぬれた靴を家で乾かした。', 2, '駅', 1, 'えき'],
  ['家に帰ってから調べると、同じ言葉が別の記事にも出てきました。', 0, '家', 0, 'いえ'],
];
async function start(rows = originals, extra = {}) {
  const requested = [];
  const m = mount({
    ...extra,
    getArticle: async (id) => {
      requested.push(id);
      return structuredClone(rows[ids.indexOf(id)]);
    },
  });
  await setImmediate();
  assert.deepEqual(requested, ids);
  return { ...m, requested };
}
function finish(m) {
  for (let i = 0; i < 3; i++) {
    m.click('tab-' + i);
    m.click('pick-' + fits[i]);
  }
}
const cells = (m, cls) => all(m.root).filter((n) => n.classList.contains(cls));
for (const language of ['ja', 'en', 'bi'])
  test(
    language + ' original, detour, change accounts, ending and second investigation',
    async () => {
      const m = await start(originals, { language });
      const first = [];
      for (let i = 0; i < 3; i++) {
        m.click('tab-' + i);
        first.push(cells(m, 'pq-ask')[0].textContent);
        if (i === 1)
          assert.equal(
            cells(m, 'pq-context')[0].textContent,
            '昔ここに渡し船があったと書いてある。',
          );
        const miss = 'pick-' + (1 - fits[i]);
        m.click(miss);
        const side = m.ui(),
          oldChoice = m.button(miss);
        oldChoice.click();
        const explored = m.ui();
        assert.notEqual(explored, side);
        assert.ok(!explored.includes(answers[i]));
        assert.ok(!m.by('source'));
        oldChoice.click();
        assert.equal(m.ui(), explored);
        const state = m.game.snapshot();
        assert.doesNotMatch(JSON.stringify(state), /[ぁ-ん一-龯]|bunki|\.json|https?:/u);
        const restored = await start(originals, { state, language });
        assert.equal(restored.ui(), explored);
        restored.click(miss);
        assert.equal(restored.ui(), side);
        restored.game.destroy();
        m.click('pick-' + fits[i]);
      }
      assert.equal(m.events.finished.length, 1);
      const stale = m.button('loose');
      m.click('again');
      stale.click();
      assert.doesNotMatch(m.ui(), /[端橋箸]/u);
      for (let i = 0; i < 3; i++) {
        m.click('tab-' + i);
        assert.notEqual(cells(m, 'pq-ask')[0].textContent, first[i]);
        assert.deepEqual(
          cells(m, 'pq-action').map((el) => el.dataset.pq),
          ['pick-1', 'pick-0'],
        );
        assert.ok(!m.ui().includes(answers[i]));
        m.click('pick-' + fits[i]);
        assert.ok(m.ui().includes(answers[i]));
      }
      assert.equal(m.events.finished.length, 2);
      assert.deepEqual(m.events.finished[0], m.events.finished[1]);
      assert.deepEqual(m.requested, ids);
      m.game.destroy();
    },
  );
for (const [page, [quote, to, word, good, reading]] of loose.entries())
  test('ordinary reread ' + word + ' with exact source, no extra completion', async () => {
    const m = await start();
    finish(m);
    m.click('tab-' + page);
    const stale = m.button('source');
    m.click('loose');
    stale.click();
    assert.deepEqual(m.events.opened, []);
    assert.equal(cells(m, 'pq-line').length, 1);
    assert.equal(cells(m, 'pq-line')[0].textContent, quote);
    assert.ok(!m.by('source') && !m.by('detail-0') && !m.by('again') && !m.by('tab-0'));
    assert.ok(
      !all(m.root).some((n) => ['STRONG', 'RUBY', 'RT', 'CITE', 'MARK'].includes(n.tagName)),
    );
    // A book title can itself be part of the authored sentence. It may occur
    // only inside that exact line, once and unmarked, never as a cue elsewhere.
    const ui = m.ui();
    assert.equal(ui.split(quote).length, 2);
    const outside = ui.replace(quote, '');
    for (const doc of originals) assert.ok(!outside.includes(doc.title));
    assert.ok(
      !all(m.root).some(
        (n) =>
          n.getAttribute?.('title') ||
          (n.getAttribute?.('aria-label') &&
            originals.some((doc) => n.getAttribute('aria-label').includes(doc.title))),
      ),
    );
    m.click('reread');
    m.click('detail-' + (1 - good));
    assert.equal(cells(m, 'pq-hint').length, 1);
    assert.ok(!m.by('source'));
    m.click('detail-' + good);
    assert.ok(m.by('source'));
    m.click('source');
    const [{ id, index }] = m.events.opened;
    assert.equal(id, ids[to]);
    const doc = originals[to];
    assert.equal(doc.tokens[index].s, word);
    assert.equal(doc.tokens[index].r, reading);
    const text = doc.tokens.map((t) => t.s).join('');
    assert.equal(
      doc.tokens
        .slice(0, index)
        .map((t) => t.s)
        .join('').length,
      text.indexOf(quote) + quote.indexOf(word),
    );
    const state = m.game.snapshot();
    const back = await start(originals, { state, focusSource: true });
    assert.equal(back.root.ownerDocument.activeElement, back.button('source'));
    back.click('return');
    assert.equal(back.root.ownerDocument.activeElement, back.button('loose'));
    assert.ok(back.by('again'));
    assert.deepEqual(back.events.finished, []);
    assert.equal(m.events.finished.length, 1);
    const shifted = structuredClone(originals);
    shifted[to].tokens.unshift({ s: '先。' });
    const ret = await start(shifted, { state });
    ret.click('source');
    assert.equal(ret.events.opened[0].index, index + 1);
    const broken = structuredClone(originals);
    broken[to].tokens[index].r = 'ちがう';
    const absent = await start(broken, { state });
    assert.ok(!absent.by('loose'));
    assert.ok(absent.by('again'));
    assert.equal(absent.button('source').id, 'paper-quest-source');
    absent.click('source');
    assert.equal(absent.events.opened[0].id, ids[page]);
    assert.deepEqual(absent.events.finished, []);
  });
test('with thin optional evidence the original three scenes, links and replay remain intact', async () => {
  for (const change of [
    (docs) => {
      docs[1].tokens.push({ s: '私はたいてい川のほうを選ぶ。' });
    },
    (docs) => {
      docs[2].licence = 'Unknown';
    },
    (docs) => {
      docs[0].private = true;
    },
  ]) {
    const docs = structuredClone(originals);
    change(docs);
    const m = await start(docs);
    const first = cells(m, 'pq-ask')[0].textContent;
    finish(m);
    assert.equal(m.events.finished.length, 1);
    m.click('again');
    assert.equal(cells(m, 'pq-ask')[0].textContent, first);
    finish(m);
    assert.equal(m.events.finished.length, 2);
    assert.deepEqual(m.requested, ids);
  }
});

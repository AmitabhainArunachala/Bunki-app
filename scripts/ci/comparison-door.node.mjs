// The public dictionary may look for passages, never for an answer or a learner record.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as light from '../../prototypes/corridor/modules/reading-light.mjs';
import { normalizeReadingKey } from '../../prototypes/corridor/modules/lexical-relations.mjs';

const read = (name) =>
  readFileSync(new URL('../../prototypes/corridor/' + name, import.meta.url), 'utf8');
const app = read('corridor.js');
const code = (name) => {
  const start = app.indexOf('function ' + name + '(');
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf('\n}', start) + 2);
};
const index = JSON.parse(read('data/encounter-index.json'));
function fixture(word = '駅', reading = 'えき', from) {
  const node = { t: 'word', id: word, reading, from };
  const D = { passages: JSON.parse(read('data/articles/index.json')).articles };
  const S = { stack: [node], view: from ? 'reader' : 'search', navigationReturns: [] };
  const requests = [],
    actions = [];
  const ctx = {
    S,
    D,
    normalizeReadingKey,
    recordEpoch: 9,
    recordReady: (e) => e === ctx.recordEpoch,
    personalHost: false,
    learningSourceVisit: null,
    tx: (_, en) => en,
    el: () => ({
      addEventListener(name, handler) {
        this[name] = handler;
      },
    }),
    roomTransition: (fn) => actions.push(fn),
    keepNavigationReturn: () => {
      S.navigationReturns.push({});
    },
    render() {},
    window: { scrollTo() {} },
    fetch: async (url) => {
      requests.push(url);
      return { ok: true, json: async () => index };
    },
    ensureArticle: (row) =>
      row.tokens ? row : Object.assign(row, JSON.parse(read('data/articles/' + row.file))),
  };
  if (from) ctx.ensureArticle(D.passages.find((p) => p.id === from.passage));
  const names = ['pageLightSource', 'pageLightAccess', 'bindComparisonDoor', 'pageLightDoor'];
  vm.runInNewContext('const comparisonOffers = new WeakMap();\n' + names.map(code).join('\n'), ctx);
  function sheet(wait) {
    const source = ctx.pageLightSource(node, reading);
    if (!source) return null;
    const door = ctx.pageLightDoor(source, 'compare');
    const root = { contains: (el) => el === door, querySelector: () => null };
    ctx.bindComparisonDoor(root, door, node, source, reading, async () => {
      await wait;
      return light;
    });
    return {
      door,
      root,
      mount() {
        root.isConnected = door.isConnected = true;
        return root.offerComparison();
      },
      detach() {
        root.isConnected = door.isConnected = false;
      },
    };
  }
  return { ctx, node, S, D, requests, actions, sheet };
}

test('ordinary lookups retain each of the 17 real offers and suppress the 15 empty ones', async () => {
  const good =
    '参拝:さんぱい 町:まち 聞く:きく 駅:えき 橋:はし 節約:せつやく 雨:あめ 返す:かえす 名前:なまえ 約束:やくそく 仕事:しごと 見る:みる 水:みず 山:やま 場所:ばしょ 場合:ばあい 大切:たいせつ';
  const empty =
    '健康:けんこう 街:まち 市場:しじょう 市場:いちば 間に合う:まにあう 歩道:ほどう 延期:えんき 誤解:ごかい 運営:うんえい 保健:ほけん 健全:けんぜん 電話:でんわ 書く:かく 初詣:はつもうで 大丈夫:だいじょうぶ';
  for (const group of [good, empty]) {
    for (const pair of group.split(' ')) {
      const x = fixture(...pair.split(':')),
        a = x.sheet();
      assert.ok(a.door.disabled && a.door.hidden);
      await a.root.offerComparison();
      assert.equal(x.requests.length, 0, 'a prebuilt page loads nothing');
      await a.mount();
      assert.equal(a.door.available(), group === good, pair);
      assert.equal(a.door.hidden, group === empty, pair);
      assert.equal(a.door.disabled, group === empty, pair);
      assert.deepEqual(x.requests, ['data/encounter-index.json']);
    }
  }
});

test('a delayed result belongs to this exact source, reading, identity, epoch and top entry', async () => {
  for (const change of [
    (x) => x.S.stack.push({ ...x.node }),
    (x) => (x.node.reading = 'えぎ'),
    (x) => (x.node.seq = 15),
    (x) => (x.node.sense = { seq: 5, k: 2 }),
    (x) => (x.node.id = '健康'),
    (x) => x.ctx.recordEpoch++,
    (x) => (x.D.passages = [...x.D.passages]),
    (x) => (x.S.view = 'shelf'),
    (x) => (x.S.aiQuiz = {}),
    (x) => (x.S.review = { pending: true }),
    (x) => x.S.navigationReturns.push({ view: 'review' }),
  ]) {
    const x = fixture(),
      late = Promise.withResolvers(),
      a = x.sheet(late.promise);
    const pending = a.mount();
    change(x);
    late.resolve();
    await pending;
    assert.ok(a.door.hidden && a.door.disabled, String(change));
    a.door.click();
    assert.equal(x.actions.length, 0);
  }
});

test('redraw shares work, Back restores the action immediately, late transition still checks the pair', async () => {
  const x = fixture(),
    late = Promise.withResolvers(),
    a = x.sheet(late.promise);
  const pending = a.mount();
  a.detach();
  const b = x.sheet(),
    redraw = b.mount();
  late.resolve();
  await Promise.all([pending, redraw]);
  assert.equal(a.door.hidden, true);
  assert.equal(b.door.available(), true);
  b.detach();
  const c = x.sheet();
  const back = c.mount();
  assert.equal(c.door.hidden, false);
  await back;
  assert.equal(x.requests.length, 1);
  c.door.click();
  assert.equal(x.actions.length, 1);
  x.D.passages.find((row) => row.id === 'bunki-graded-n4-bookshop').tokens[0].r = 'あき';
  x.actions[0]();
  assert.equal(x.S.view, 'search');
  assert.equal(c.door.hidden, true);
});

test('the exact article occurrence works, a changed or hidden source cannot be used', async () => {
  const from = { passage: 'bunki-graded-n3-river', index: 97 };
  const x = fixture('橋', 'はし', from),
    a = x.sheet();
  await a.mount();
  assert.equal(a.door.available(), true);
  x.D.passages.find((p) => p.id === from.passage).hidden = true;
  a.door.click();
  assert.equal(x.actions.length, 0);
  for (const field of [
    'private',
    'personal',
    'userGenerated',
    'imported',
    'personalHost',
    'libraryCandidate',
  ]) {
    const y = fixture();
    y.node[field] = true;
    assert.equal(y.sheet(), null);
  }
  for (const fail of [
    async () => {
      throw Error('offline');
    },
    async () => ({ ok: false }),
  ]) {
    const y = fixture();
    y.ctx.fetch = fail;
    const b = y.sheet();
    await b.mount();
    assert.ok(b.door.hidden && b.door.disabled);
  }
});

test('the light keeps a printed verb ending or two contrasting particles with the original word', async () => {
  const see = async (word, reading) => {
    const { ctx, D } = fixture(word, reading);
    const access = ctx.pageLightAccess(() => true, {});
    const pairs = await light.prepareReadingLight({
      ...access,
      mode: 'explore',
      intent: 'compare',
      source: { word, reading },
    });
    for (const pair of pairs) {
      if (!pair.phrases) continue;
      for (const [i, a] of [pair.origin, pair.target].entries()) {
        const phrase = pair.phrases[i];
        if (!phrase) continue;
        const article = D.passages.find((p) => p.id === a.passage);
        assert.ok(a.quote.startsWith(phrase, a.offset));
        assert.equal(article.tokens[a.index].s, a.surface);
        assert.equal((await light.verifyLightAnchor(a, access)).index, a.index);
      }
    }
    return pairs;
  };
  const books = await see('本', 'ほん');
  assert.deepEqual(books[0].phrases, ['本を', '本の']);
  assert.equal(books[0].note, null);
  assert.equal(books[0].origin.reading, 'ほん');
  assert.equal((await see('山', 'やま'))[0].phrases, undefined);
  const readBook = await see('読む', 'よむ');
  const readForms = readBook.map((p) => p.phrases?.[1]);
  assert.ok(readForms.includes('読んでいます'));
  assert.ok(readForms.includes('読みました'));
  assert.ok(
    (await see('聞く', 'きく')).some(
      (p) => p.target.surface === '聞い' && p.phrases?.[1] === '聞いて',
    ),
  );
  const hand = await see('渡す', 'わたす');
  assert.equal(hand.find((p) => p.target.quote.includes('渡したでは')).phrases[1], '渡した');
  assert.ok(
    (await see('行く', 'いく')).some(
      (p) => p.target.surface === '行き' && p.phrases?.[1] === '行きたい',
    ),
  );
  assert.ok((await see('参拝', 'さんぱい')).some((p) => p.phrases?.includes('参拝客')));
});

function comparisonLine(x, height, scroll = 0, section = 'examples') {
  const page = x.sheet();
  page.root.scrollTop = scroll;
  page.root.clientHeight = 640;
  page.root.getBoundingClientRect = () => ({ top: 33 });
  const heading = {
    dataset: { sec: section },
    getBoundingClientRect: () => ({ top: 33 + height - page.root.scrollTop }),
  };
  page.door.parentElement = heading;
  return page;
}

test('the same heading keeps its line after the guide arrives, including the recording status', async () => {
  const x = fixture('聞く', 'きく');
  const first = comparisonLine(x, 1551.5, 1435);
  await first.mount();
  first.door.click();
  x.actions.shift()();
  assert.equal(x.S.view, 'page-light');
  first.detach();
  x.S.view = 'search';
  x.S.navigationReturns.pop();
  const back = comparisonLine(x, 2454.8);
  const calls = [];
  x.ctx.voiceLayer = {
    isStoredPreview: true,
    mount(sheet) {
      calls.push(sheet);
      back.door.parentElement.getBoundingClientRect = () => ({
        top: 33 + 2474.4 - sheet.scrollTop,
      });
    },
  };
  await back.mount();
  assert.deepEqual(calls, [back.root]);
  assert.equal(back.root.comparisonScroll, 2358);
  assert.equal(back.door.hidden, false);
  // If the learner reads earlier lines, an incoming glossary may not drag them back.
  back.root.scrollTop = back.root.comparisonScroll - 480;
  back.root.rememberComparison();
  back.detach();
  const moved = comparisonLine(x, 2650);
  await moved.mount();
  assert.equal(moved.root.comparisonScroll, undefined);
  assert.deepEqual(x.requests, ['data/encounter-index.json']);
});

test('a delayed redraw preserves only a visible heading on the same section and visit', async () => {
  for (const [top, section, replace, expected] of [
    [116, 'examples', false, 1404],
    [-500, 'examples', false, undefined],
    [680, 'examples', false, undefined],
    [116, 'use', false, undefined],
    [116, 'examples', true, undefined],
  ]) {
    const x = fixture('聞く', 'きく');
    x.ctx.voiceLayer = null;
    const first = comparisonLine(x, 1200 + top, 1200);
    await first.mount();
    first.root.rememberComparison();
    first.detach();
    if (replace) x.D.passages = [...x.D.passages];
    const later = comparisonLine(x, 1520, 0, section);
    await later.mount();
    assert.equal(later.root.comparisonScroll, expected);
    later.detach();
    const again = comparisonLine(x, 1850);
    await again.mount();
    assert.equal(again.root.comparisonScroll, undefined);
  }
});

test('a link opened under Usage stays there when reading supplies the first Examples', async () => {
  const x = fixture('聞く', 'きく');
  x.ctx.voiceLayer = null;
  const first = comparisonLine(x, 1644, 1528, 'use');
  await first.mount();
  first.door.click();
  x.actions.shift()();
  assert.equal(x.S.view, 'page-light');
  first.detach();
  x.S.view = 'search';
  x.S.navigationReturns.pop();
  const back = comparisonLine(x, 2509);
  const usage = {
    dataset: { sec: 'use' },
    getBoundingClientRect: () => ({ top: 33 + 1644 - back.root.scrollTop }),
    append(door) {
      assert.equal(door, back.door);
      door.parentElement = this;
    },
  };
  back.root.querySelector = (selector) => (selector === '[data-sec="use"]' ? usage : null);
  await back.mount();
  assert.equal(back.door.parentElement, usage);
  assert.equal(back.root.comparisonScroll, 1528);
  assert.equal(back.door.available(), true);
  back.detach();
  x.D.passages = [...x.D.passages];
  const again = comparisonLine(x, 2509);
  again.root.querySelector = back.root.querySelector;
  await again.mount();
  assert.equal(again.door.parentElement.dataset.sec, 'examples');
  assert.equal(again.root.comparisonScroll, undefined);
});

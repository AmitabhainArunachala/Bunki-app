// Words discovery, exercised without a browser, a learner record or storage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createPublicExamples } from '../modules/public-examples.mjs';
import { automaticExample, discoveryArticle } from '../modules/word-examples.mjs';
import { bindArticleBody } from '../modules/article-source.mjs';
import { atLevel, createLearningLevel, levelCode, levelPicker, STOPS, LEVELS } from '../modules/learning-level.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const app = read('corridor.js');
function declarations(source, names) {
  return names.map(name => {
    const start = source.indexOf('function ' + name + '(');
    const end = source.indexOf('\n}', start);
    assert.ok(start >= 0 && end > start, name);
    return source.slice(start, end + 2);
  }).join('\n');
}
const program = [
  '"use strict"; let wordsLevelObserver, navSearchRepaint;',
  app.slice(app.indexOf('const KANA_VOWEL_ROWS ='), app.indexOf('function kanaReadingKey(')),
  declarations(app, ['discoveryWordGrade', 'kanaReadingKey', 'kataToHira', 'wwTrail', 'renderWordWeb',
    'renderSearchPage', 'refreshWordsDiscovery', 'renderWordsDoors', 'wwPartMembers', 'openWordWeb', 'refreshLadderRoom', 'wwPlate', 'wwReadingDoor']),
  declarations(read('modules/drift.mjs'), ['matchesLearningWord']),
  declarations(read('modules/dictionary.mjs'), ['exampleIdentity', 'exampleOwnRows', 'exampleTokenIsWord', 'exampleHoldsWord', 'bankExamplesFor']),
  declarations(read('modules/worlds.mjs'), ['wwDefault', 'wwPush', 'wwSaveTrail', 'wwMine', 'wwKanjiOf',
    'wwDueToday', 'wwValid', 'wwModel', 'wwWord', 'wwRecentre', 'wwSlipNode',
    'GRAMMARS', 'wwGrammarFor', 'wwPassages', 'wwExcerpt', 'wwPassageIndex', 'wwSentences', 'wwKanjiPassage', 'storyLevel',
    'wwBindPassage', 'wwOpenPassage', 'sentenceSource']),
  levelPicker.toString(),
  'learningLevel.setWordLookup(discoveryWordGrade);',
  'const plate = wwPlate; wwPlate = (m,s) => Object.assign(plate(m,s), {model:m});',
  '({ renderSearchPage, renderWordsDoors, renderWordWeb, wwPush, wwTrail, discoveryWordGrade, GRAMMARS, wwGrammarFor, wwExcerpt,',
  'refreshWordsDiscovery, wwRecentre, wwPartMembers, openWordWeb, refreshLadderRoom, stage: anchor => {ladderVisit = anchor && {anchor};} })',
].join('\n');

function catalogue(dict, words, sem) {
  const kanji = {}, kanjiWords = {};
  for (const word of new Set([...Object.keys(words), ...Object.keys(dict)])) {
    for (const ch of new Set([...word].filter(c => /\p{Script=Han}/u.test(c)))) {
      kanji[ch] = {};
      (kanjiWords[ch] ||= []).push(word);
    }
  }
  return { dict, words, sem, kanji, kanjiWords };
}
function small() {
  const dict = {
    学校: { r: 'がっこう', jlpt: 5 }, 学生: { r: 'がくせい', jlpt: 5 },
    学説: { r: 'がくせつ', jlpt: 1 }, 学術: { r: 'がくじゅつ', jlpt: 1 },
    解説: { r: 'かいせつ', jlpt: 2 }, 解釈: { r: 'かいしゃく', jlpt: 2 },
    一昨年: { r: 'おととし', jlpt: 5 }, 学外: { r: 'がくがい' },
  };
  return catalogue(dict, { ...dict, 一昨年: { r: 'いっさくねん', jlpt: 1 } }, {
    学校: [{ w: '学術' }, { w: '一昨年' }], 学説: [{ w: '一昨年' }, { w: '学術' }],
  });
}
function fixture({ D = small(), saved = [], query = '', obslog = [], taken = [], srs = {}, animated = false } = {}) {
  const S = { view: 'search', stack: [], taken, srs, navQ: query, obslog };
  const timers = [];
  const level = createLearningLevel();
  level.suggest({ level: 'N5' });
  const writes = [], opened = [], document = { body: { contains: n => n.isConnected } };
  function el(tag, className = '', textContent = '') {
    const children = [], attributes = {}, events = {};
    const n = {
      tag, className, textContent, children, attributes, dataset: {}, value: '', isConnected: true, scrollWidth: 0, clientWidth: 0,
      get firstChild() { return children[0]; },
      style: { setProperty() {} },
      classList: { contains: key => (n.className || '').split(' ').includes(key), toggle() {},
        add(key) { n.className += ' ' + key; } },
      getBoundingClientRect: () => ({ height: 20, width: 20, left: 0, top: 90 }),
      animate() {}, click() { events.click({ detail: 0, stopPropagation() {} }); },
      setAttribute(k, v) { attributes[k] = v; }, addEventListener(k, fn) { events[k] = fn; },
      focus() { document.activeElement = n; }, change(v) { n.focus(); n.value = v; events.change(); },
      closest: () => null,
      contains(other) { return n === other || children.some(child => child.contains(other)); },
      all() { return [n, ...children.flatMap(child => child.all())]; },
      querySelectorAll(selector) {
        const nodes = selector.startsWith(':scope >') ? children : n.all().slice(1);
        return nodes.filter(c => selector.includes('.') ? c.classList.contains(selector.split('.').at(-1)) : c.tag === selector);
      },
      querySelector(selector) { return n.querySelectorAll(selector)[0]; },
      append(...xs) { for (const child of xs) if (child && typeof child === 'object') { child.parent = n; children.push(child); } },
      splice(count, ...xs) {
        const list = n.parent.children;
        for (const x of xs) x.parent = n.parent;
        list.splice(list.indexOf(n), count, ...xs);
        if (count) { for (const row of n.all()) row.isConnected = false; if (n.contains(document.activeElement)) document.activeElement = null; }
      },
      replaceWith(x) { n.splice(1, x); }, before(x) { n.splice(0, x); }, remove() { n.splice(1); },
    };
    return n;
  }
  const main = el('main'), book = () => main.querySelector('.words-book');
  const picker = () => book().querySelector('.learning-level');
  Object.assign(document, { createElement: el, querySelector: book, querySelectorAll: () => [picker()] });
  const empty = () => null;
  const api = runInNewContext(program, {
    D, S, STOPS, learningLevel: level, levelCode, KATA_TO_HIRA_OFFSET: 96, wordWeb: {}, WW_TRAIL_MAX: 7,
    WW_WALK_KEY: 'synthetic', sessionStorage: { getItem: () => JSON.stringify(saved), setItem: (_, v) => writes.push(v) },
    wwPartIndex: null, roomTransitionUpdating: true, render: empty,
    keepNavigationReturn: destination => opened.push(destination),
    openPassage: (id, anchor) => opened.push([id, anchor?.index]),
    document, el, window: { scrollTo: empty }, tx: (_, en) => en, withEn: node => node, placesLayout: () => true,
    recentLookups: () => [{ w: '学術' }], resultRow: () => el('button'), go: node => opened.push(node), personalHost: true,
    renderSavedShelf: () => book().append(el('section', 'saved-shelf')),
    foundationDoor() { const b = el('button'); b.append(el('span', 'l-ja')); return b; },
    requestAnimationFrame: fn => fn(), wireLensStrip: empty, guardResultPress: empty, ensureDictionaryIndex: async () => {},
    searchResults: q => [q], presentResults: ({ hits, results }) => results.append(el('div', 'hit', hits[0])),
    todayWordOfDay: () => level.value, renderTodayWord: pick => el('div', 'today-dayword', pick),
    wwReady: () => !!(D.dict && D.words && D.kanji && D.kanjiWords), wwLearn: el, wwWatchPassages: empty,
    WW_W: 360, WW_H: 404, wwSvg: tag => el(tag), wwInkLabel: key => el('span', 'ww-g', key),
    wireWordWebHold: empty, openSlip: empty, removeMini: empty, wwReadingChoices: () => el('div', 'ww-reading-choices'),
    motionMs: () => 200, motionEase: () => 'ease', wwReduced: () => !animated, setTimeout: fn => timers.push(fn),
    ladderVisit: null, ladderPointers: new Set(), biLabel: el,
    wwDetail: () => el('div'), wwTokenIndex: new WeakMap(), wwPassageVisits: new WeakMap(), learnerSourceLabel: p => p.title,
    READER_KANA: /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u, GRAMMAR: [], atLevel,
    wwKanjiCap: () => ({}), wwParts: () => [], wwP: () => [0, 0], WW_KANJI_ANGLES: {}, WW_CX: 180, WW_CY: 192,
    WW_REL: {}, WW_RING2_ORDER: [[], [0], [0,1], [0,1,2], [0,1,2,3], [0,1,2,3,4]],
    WW_RING2_SLOTS: Array(5).fill([0, 0]), kanjiFacts: empty, kanjiReferenceView: () => ({ meanings: [] }),
    encounterTrail: empty, srsKey: (t, id) => t + ':' + id, lookup: w => D.dict[w], wwShort: String, wordKanjiContext: empty, bi: () => true,
    kankenGradeLabel: String,
  });
  api.renderSearchPage(main);
  api.renderWordsDoors(main);
  const model = () => book().querySelector('.ww')?.querySelector('.ww-plate').model;
  const words = () => Array.from(model().nodes).filter(n => n.type === 'word').map(n => n.key);
  return { api, D, S, level, book: book(), model, words, picker, writes, opened, document, timers };
}

test('Words picker changes automatic examples and neighbours in place, including stale day roots', () => {
  const { model, words, picker, level, book, writes, document } = fixture({
    saved: [{ type: 'word', key: '学説', why: 'day' }],
  });
  assert.equal(picker().attributes['aria-label'], 'Learning level for word suggestions');
  assert.equal(model().centre.key, '学校');
  assert.deepEqual(words().sort(), ['学生', '一昨年'].sort());
  const initial = model();
  level.preview('N1');
  level.cancel();
  assert.equal(model(), initial);
  picker().change('N1');
  assert.equal(document.activeElement, picker());
  assert.equal(book.querySelector('.today-dayword').textContent, 'N1');
  assert.equal(model().centre.key, '学説');
  assert.deepEqual(words(), ['学術']);
  picker().change('N2');
  assert.ok(['解説', '解釈'].includes(model().centre.key));
  assert.deepEqual([model().centre.key, ...words()].sort(), ['解説', '解釈'].sort());
  picker().change('N4');
  assert.equal(model(), undefined);
  picker().change('all');
  assert.ok(words().includes('学外'));
  picker().change('auto');
  assert.equal(model().centre.key, '学校');
  level.suggest({ level: 'N1' });
  assert.equal(model().centre.key, '学説');
  assert.equal(picker().value, 'auto');
  assert.equal(picker().children[0].textContent, 'Auto · N1');
  assert.deepEqual(writes, [], 'changing an example cannot create history');
});

test('exact return, partial query, history, readings and kanji neighbours survive changes', () => {
  const { api, book, level, model, words, picker, writes, document } = fixture({
    query: '学説', saved: [{ type: 'word', key: '一昨年' }],
  });
  const page = book.querySelector('.search-page');
  const field = page.querySelector('.nav-search-input');
  const rows = page.querySelector('.search-page-results');
  const recent = book.querySelector('.words-recent'), shelf = book.querySelector('.saved-shelf');
  assert.equal(rows.firstChild.textContent, '学説');
  field.value = 'がくせ';
  field.focus();
  level.choose('N1');
  assert.equal(model().centre.key, '一昨年');
  assert.equal(model().marks.find(([name]) => name === 'JLPT')[1], 'N5');
  assert.equal(page.querySelector('.nav-search-input'), field);
  assert.equal(document.activeElement, field);
  assert.equal(field.value, 'がくせ');
  assert.equal(book.querySelector('.search-page'), page);
  assert.equal(page.querySelector('.search-page-results'), rows);
  assert.equal(book.querySelector('.words-recent'), recent);
  assert.equal(book.querySelector('.saved-shelf'), shelf);
  assert.deepEqual(writes, []);
  api.wwPush({ type: 'kanji', key: '学' });
  picker().change('N5');
  assert.equal(model().centre.key, '学');
  assert.deepEqual(words(), ['学校', '学生']);
  picker().change('N1');
  assert.deepEqual(words(), ['学説', '学術']);
  assert.equal(writes.length, 1);
  assert.deepEqual(Array.from(api.wwTrail(), n => n.key), ['一昨年', '学']);
});

test('choosing the suggested word or walking back to it makes it an explicit return', () => {
  for (const branch of [false, true]) {
    const { api, picker, model, words } = fixture();
    const example = api.wwTrail()[0];
    if (branch) api.wwPush({ type: 'kanji', key: '校' });
    api.wwPush(branch ? example : { type: 'word', key: example.key });
    picker().change('N1');
    assert.equal(model().centre.key, '学校');
    assert.deepEqual(words().sort(), ['学説', '学術'].sort());
    assert.equal(api.wwTrail().length, 1);
    assert.equal(api.renderWordWeb({ room: true }).dataset.wwCentre, 'word:学校');
  }
  // A lookup in a reading supplies history. Opening it in the web is a separate choice.
  const recent = fixture({ obslog: [[0, 'tap', 'word:学説', 2]] });
  assert.equal(recent.model().centre.key, '学校');
  recent.api.wwPush({ type: 'word', key: '学説' });
  recent.picker().change('N2');
  assert.equal(recent.model().centre.key, '学説');
  assert.equal(recent.writes.length, 1);
});

test('passive taps, saves and old singleton suggestions follow every stop without writing a walk', () => {
  const D = small();
  Object.assign(D, catalogue({ ...D.dict, 国民: { jlpt: 4 }, 国語: { jlpt: 4 },
    役割: { jlpt: 3 }, 役者: { jlpt: 3 } }, D.words, D.sem));
  for (const why of ['looked', 'saved']) {
    const obslog = why === 'looked' ? [[1, 'tap', 'word:学校', 2]] : [];
    const taken = why === 'saved' ? [{ t: 'word', id: '学校' }] : [];
    const srs = { 'word:学校': { due: '2999-01-01' } };
    const before = JSON.stringify({ obslog, taken, srs });
    const f = fixture({ D, obslog, taken, srs, saved: [{ type: 'word', key: '学説', why }] });
    assert.equal(f.model().centre.why, why);
    for (const stop of [...LEVELS, 'all', 'auto']) {
      f.picker().change(stop);
      assert.equal(f.document.activeElement, f.picker());
      if (f.level.value) {
        assert.ok(f.words().length);
        for (const key of [f.model().centre.key, ...f.words()]) assert.equal(f.api.discoveryWordGrade(key), f.level.value);
      }
    }
    assert.equal(f.model().centre.key, '学校');
    assert.equal(JSON.stringify({ obslog, taken, srs }), before);
    assert.deepEqual(f.writes, []);
  }
});

test('a suggestion becomes explicit only on a centre action or a real step and Back', () => {
  for (const action of ['ww-c-glyph', 'ww-c-r', 'walk']) {
    const f = fixture({ obslog: [[1, 'tap', 'word:学校', 2]] });
    const web = () => f.book.querySelector('.ww');
    assert.deepEqual(f.writes, []);
    if (action === 'walk') {
      f.api.wwRecentre({ type: 'kanji', key: '学' }, web(), null);
      f.picker().change('N1');
      assert.equal(f.model().centre.key, '学');
      const back = web().querySelector('.ww-crumb');
      back.focus(); back.click();
      assert.equal(f.document.activeElement, web().querySelector('.ww-centre'));
    } else {
      const button = web().querySelector('.' + action);
      button.focus(); button.click();
    }
    const saved = JSON.parse(f.writes.at(-1));
    assert.deepEqual(saved, [{ type: 'word', key: '学校', why: null }]);
    const reopened = fixture({ saved });
    reopened.picker().change('N2');
    assert.equal(reopened.model().centre.key, '学校');
    assert.deepEqual(reopened.words(), []);
    assert.deepEqual(reopened.writes, []);
  }
});

test('stale roots, zero matches and same-level catalogue replacement keep the search and keyboard live', () => {
  const D = small(), initial = D.kanjiWords;
  D.kanjiWords = null;
  const f = fixture({ D, query: '学', saved: [{ type: 'word', key: 'なくなった' }] });
  const input = f.book.querySelector('.nav-search-input'), rows = f.book.querySelector('.search-page-results');
  input.focus();
  assert.equal(f.model(), undefined);
  D.kanjiWords = initial;
  f.api.refreshWordsDiscovery(f.book);
  assert.equal(f.document.activeElement, input);
  assert.equal(f.model().centre.key, '学校');
  f.book.querySelector('.ww-c-glyph').focus();
  f.level.choose('N4');
  assert.equal(f.model(), undefined);
  assert.equal(f.api.wwTrail().length, 0);
  assert.equal(f.document.activeElement, f.picker());
  Object.assign(D, catalogue({ 国民: { jlpt: 4 }, 国語: { jlpt: 4 } }, {}, {}));
  f.level.setWordLookup((...args) => f.api.discoveryWordGrade(...args));
  assert.deepEqual([f.model().centre.key, ...f.words()].sort(), ['国民','国語']);
  assert.equal(f.book.querySelector('.search-page-results'), rows);
  assert.equal(f.book.querySelector('.nav-search-input'), input);
  assert.deepEqual(f.writes, []);
});

test('a live word stage retains its Back anchor', () => {
  const f = fixture({ animated: true, saved: [{ type: 'word', key: '学校' }] });
  const anchor = f.book.querySelector('.ww-c-glyph');
  anchor.focus();
  f.api.stage(anchor);
  f.level.choose('N1');
  assert.equal(anchor.isConnected, true);
  f.api.stage(null);
  f.api.refreshLadderRoom();
  assert.equal(f.document.activeElement, f.book.querySelector('.ww-c-glyph'));
  assert.deepEqual(f.words().sort(), ['学説', '学術'].sort());
});

test('an old animation cannot commit after departure', () => {
  const f = fixture({ animated: true, saved: [{ type: 'word', key: '学校' }] });
  const old = f.book.querySelector('.ww');
  f.api.wwRecentre({ type: 'word', key: '学生' }, old, old.querySelector('.ww-node'));
  assert.equal(f.timers.length, 1);
  old.remove();
  f.timers.shift()();
  assert.deepEqual(f.writes, []);
  assert.equal(f.api.wwTrail().at(-1).key, '学校');
});

test('a moving deliberate selection lands with the current level and never loses the picker', () => {
  const f = fixture({ animated: true });
  const prior = f.book.querySelector('.ww');
  f.api.wwRecentre({ type: 'kanji', key: '学' }, prior, prior.querySelector('.ww-node'));
  f.picker().change('N1');
  f.timers.shift()();
  assert.equal(f.model().centre.key, '学');
  assert.deepEqual(f.words().sort(), ['学説', '学術'].sort());
  assert.equal(f.document.activeElement, f.picker());
  assert.deepEqual(JSON.parse(f.writes[0]).map(n => n.key), ['学校', '学']);
  const active = fixture({ saved: JSON.parse(f.writes[0]) });
  active.picker().change('N2');
  assert.equal(active.model().centre.key, '学');
  assert.equal(active.api.wwTrail().length, 2);
  assert.deepEqual(active.writes, []);
});

test('an explicit detour skips an untouched suggestion and keeps real paths', () => {
  for (const explicit of [false, true]) {
    const f = fixture({ saved: explicit ? [{ type:'word', key:'学校' }] : [] });
    f.S.view = 'reader';
    assert.equal(f.api.openWordWeb('学術', { type:'word' }), true);
    assert.deepEqual(JSON.parse(f.writes.at(-1)).map(n => n.key), explicit ? ['学校','学術'] : ['学術']);
  }
});

test('corpus replacement refreshes part membership and can restore a missing explicit walk', () => {
  const f = fixture({ saved: [{ type: 'word', key: '学説' }, { type: 'kanji', key: '学' }] });
  const original = { ...f.D };
  f.D.kanji.学.parts = ['子'];
  assert.deepEqual([...f.api.wwPartMembers('子')], ['学']);
  Object.assign(f.D, catalogue({ 国民: { jlpt: 5 } }, {}, {}));
  f.api.refreshWordsDiscovery(f.book);
  assert.deepEqual([...f.api.wwPartMembers('子')], []);
  assert.equal(f.model().centre.key, '国民');
  Object.assign(f.D, original);
  f.api.refreshWordsDiscovery(f.book);
  assert.deepEqual(Array.from(f.api.wwTrail(), n => n.key), ['学説','学']);
  assert.deepEqual(f.writes, []);
});

test('prefer a connected same-level compound to an isolated curated example', () => {
  const D = small();
  D.sem = { 一昨年: [] };
  const f = fixture({ D });
  assert.ok(['学校', '学生'].includes(f.model().centre.key));
  assert.ok(f.words().length);
  const only = fixture({ D: catalogue({ 一昨年: D.dict.一昨年 }, {}, D.sem) });
  assert.equal(only.model().centre.key, '一昨年');
  assert.deepEqual(only.words(), []);
});

test('the Words grammar invitation follows the rail while explicit centres and direct lookups stay available', () => {
  const start = app.indexOf('const GRAMMAR = [');
  const end = app.indexOf('\n];', start);
  assert.ok(start >= 0 && end > start);
  const grammar = runInNewContext([
    app.slice(start, end + 3), declarations(read('modules/learner.mjs'), ['mergeGrammar']), 'mergeGrammar(extra)',
  ].join('\n'), { extra: JSON.parse(read('data/original/grammar-v11.json')).entries });
  const D = small();
  D.grammar = grammar;
  const f = fixture({ D, saved: [{ type: 'word', key: '学校' }] });
  const invitation = () => f.book.querySelector('.ww-n-grammar')?.dataset.wwKey;
  assert.equal(f.level.mode, 'auto');
  assert.equal(f.level.value, 'N5');
  assert.equal(invitation(), undefined);
  f.level.suggest({ level: 'N2' });
  assert.equal(invitation(), 'nitomonatte');
  for (const [code, word, id] of [
    ['N1', '素材', 'n1-ni-itaru-made'], ['N2', '文脈', 'n2-ue-de'], ['N3', '文脈', 'n3-koto-de'],
    ['N4', '会議', 'rareru'], ['N5', '会議', 'maeni'],
  ]) {
    f.picker().change(code);
    assert.equal(f.api.wwGrammarFor(word)?.id, id);
    assert.equal(f.api.wwGrammarFor(word)?.lv, code);
    assert.equal(f.model().centre.key, '学校');
  }
  assert.equal(invitation(), undefined);
  assert.equal(f.api.wwGrammarFor('晴れ'), null);
  assert.equal(f.api.GRAMMARS().find(g => g.id === 'nitomonatte').lv, 'N2');
  f.picker().change('all');
  assert.equal(invitation(), 'nitomonatte');
  f.picker().change('auto');
  f.level.suggest({ level: 'N1' });
  assert.equal(invitation(), 'yueni');
  f.level.suggest(null, null);
  assert.equal(invitation(), 'nitomonatte');
  const withoutSegments = runInNewContext(declarations(read('modules/worlds.mjs'), ['wwGrammarFor']) + '\nwwGrammarFor',
    { Intl: {}, atLevel, learningLevel: f.level, GRAMMARS: f.api.GRAMMARS });
  f.picker().change('N5');
  assert.equal(withoutSegments('会議'), null);
  assert.equal(withoutSegments('ている')?.id, 'teiru');
  assert.deepEqual(f.writes, []);
});

test('an unsupported grammar link yields the second example and never fabricates a pattern by joining slots', () => {
  const D = small();
  D.grammar = [
    { id: 'other', p: '〜学校', lv: 'N1' }, { id: 'unknown', p: '学校' },
    { id: 'slots', p: '〜学〜校', lv: 'N5' }, { id: 'part', p: '〜たい', lv: 'N5', ex: [{ ja: '小学校へ行きたい。' }] },
  ];
  D.exampleDesk = { find: word => [1, 2].map(start => ({ bank: true, start, targetOffset: 0, tokens: [{ s: word, b: word }] })) };
  const f = fixture({ D, saved: [{ type: 'word', key: '学校' }] });
  const sides = () => Array.from(f.model().nodes).filter(n => n.card).map(n => n.key);
  assert.deepEqual(sides(), ['bank:1', 'bank:2']);
  f.picker().change('N1');
  assert.deepEqual(sides(), ['bank:1', 'other']);
  f.picker().change('N5');
  assert.deepEqual(sides(), ['bank:1', 'bank:2']);
});

const passageCards = f => Array.from(f.model().nodes).filter(n => n.type === 'passage').map(n => n.ex);

test('warm articles follow the level at both word and character scale without disturbing an explicit walk', () => {
  const catalogueRows = JSON.parse(read('data/articles/index.json')).articles;
  const ids = ['bunki-essay-n1-ai', 'bunki-graded-n5-station'];
  const pages = ids.map(id => {
    const p = catalogueRows.find(row => row.id === id);
    return bindArticleBody(p, JSON.parse(read('data/articles/' + p.file)));
  });
  const D = catalogue({ 小さい: { r: 'ちいさい', jlpt: 5 } }, {}, {});
  Object.assign(D, { passages: pages, discoveryArticle, automaticExample });
  for (const centre of [{ type: 'word', key: '小さい' }, { type: 'kanji', key: '小' }]) {
    const f = fixture({ D, saved: [centre] });
    for (const [stop, expected] of [['N5', 1], ['N1', 0], ['N5', 1], ['all', 0]]) {
      f.picker().change(stop);
      assert.equal(f.model().centre.key, centre.key);
      assert.equal(passageCards(f)[0].passage, ids[expected]);
      assert.equal(passageCards(f)[0].start, expected === 1 ? 82 : 32);
    }
    f.picker().change('N3');
    assert.deepEqual(passageCards(f), []);
    D.libraryDiscoverable = row => row.id !== ids[1];
    f.picker().change('N5');
    assert.deepEqual(passageCards(f), []);
    D.libraryDiscoverable = () => true;
    assert.deepEqual(f.writes, []);
  }
});

test('a warm public desk projects verified rows before display limits and keeps ordinary search order', async () => {
  const D = small();
  const word = '学校', reading = 'がっこう';
  const tokens = () => [{ s: word, b: word, r: reading, c: true }, { s: 'へ歩いて行く' }, { s: '。' }];
  D.passages = ['N1', 'N3', '', 'N5+'].map((authorLevel, i) => ({
    id: 'p' + i, file: 'p' + i + '.json', authorLevel, tokens: tokens(),
  }));
  const item = { fit: 'exact', targetOffset: 0, start: 0, index: 0, reading };
  const exact = D.passages.map(p => ({ ...item, passage: p.id, tokens: p.tokens }));
  exact.push({ ...item, bank: true, sid: 1, tokens: tokens() });
  let calls = 0;
  D.exampleDesk = createPublicExamples({
    dictionary: () => ({ r: reading }), generation: () => 1, permitted: () => true,
    passage: id => D.passages.find(p => p.id === id), discoverable: () => true,
    openLibrary: async () => ({ createExampleLibrary: () => ({
      resolve: async () => { calls++; return { exact, alternate: [], complete: true }; },
    }) }),
  });
  await D.exampleDesk.ensure(word);
  const search = () => D.exampleDesk.find(word, 2).map(row => row.passage);
  assert.deepEqual(search(), ['p0', 'p1']);
  const f = fixture({ D, saved: [{ type: 'word', key: word }] });
  const visible = () => passageCards(f).map(row => row.passage || 'bank');
  assert.deepEqual(visible(), ['p3', 'bank']);
  for (const [stop, expected] of [['N4', ['bank']], ['N1', ['p0', 'bank']], ['all', search()], ['auto', ['p3', 'bank']]]) {
    f.picker().change(stop);
    assert.deepEqual(visible(), expected);
    assert.deepEqual(search(), ['p0', 'p1']);
  }
  assert.equal(calls, 1);
});

test('the late-arrival watcher uses the current level at repaint and leaves out-of-band rows alone', () => {
  const word = '学校', D = small(), level = createLearningLevel(null);
  D.passages = [{ id: 'p', authorLevel: 'N1', tokens: [{ s: word, b: word, c: true }, { s: '。' }] }];
  D.exampleBank = new Map([[word, []]]);
  for (const centre of [{ type: 'word', key: word }, { type: 'kanji', key: '校' }]) {
    const waiting = [];
    let redraws = 0;
    const watch = runInNewContext([
      declarations(app, ['wwWatchPassages']),
      declarations(read('modules/worlds.mjs'), ['wwPassages', 'wwKanjiPassage', 'wwPassageIndex', 'wwSentences', 'storyLevel',
        'wwBindPassage', 'sentenceSource']),
      'wwWatchPassages',
    ].join('\n'), {
      D, atLevel, learningLevel: level, wwTrail: () => [centre], wwTokenIndex: new WeakMap(), wwPassageVisits: new WeakMap(),
      sealStrip: null, sealPending: false, document: { getElementById: () => null },
      setTimeout: fn => waiting.push(fn), learnerSourceLabel: p => p.id, bankExamplesFor: () => [],
      renderWordWeb: () => { redraws++; return {}; },
    });
    const section = { isConnected: true, classList: { contains: () => false }, contains: () => false,
      dataset: { wwCentre: centre.type + ':' + centre.key }, replaceWith() {} };
    level.choose('N1');
    watch(section, 0);
    level.choose('N5');
    waiting.shift()();
    assert.equal(redraws, 0);
    level.choose('N1');
    waiting.shift()();
    assert.equal(redraws, 1);
    assert.equal(waiting.length, 0);
    if (centre.type === 'word') {
      D.exampleDesk = { ready: () => true, find: () => [{ bank: true, tokens: D.passages[0].tokens, targetOffset: 70 }] };
      watch(section, 0);
      for (let i = 0; i < 5; i++) waiting.shift()?.();
      assert.equal(waiting.length, 0);
      assert.equal(redraws, 1, 'an unusable anchor cannot start a repaint loop');
      D.exampleDesk = undefined;
    }
  }
});

async function repeatedWord(bank = false) {
  const word = '明日', reading = 'あした';
  const D = catalogue({ [word]: { r: reading, jlpt: 5 } }, {}, {});
  const tokens = [{ s: word, b: word, r: 'あす', c: true }, { s: 'も' },
    { s: word, b: word, r: reading, c: true }, { s: '。' }];
  const page = { id: 'twice', file: 'twice.json', authorLevel: 'N5', tokens: [{ s: '。' }, ...tokens] };
  D.passages = [page];
  let epoch = 1;
  const address = bank ? { bank: true, sid: 9, credit: { licence: 'test' } } : { start: 1, index: 3, passage: page.id };
  const exact = [{ ...address, targetOffset: 2, offset: 2, fit: 'exact', reading, tokens }];
  D.exampleDesk = createPublicExamples({
    dictionary: () => ({ r: reading }), generation: () => epoch, permitted: () => true,
    passage: id => D.passages.find(p => p.id === id), discoverable: () => true,
    openLibrary: async () => ({ createExampleLibrary: () => ({
      resolve: async () => ({ exact, alternate: [], complete: true }),
    }) }),
  });
  await D.exampleDesk.ensure(word);
  const f = fixture({ D, saved: [{ type: 'word', key: word }] });
  return { ...f, page, expire: () => epoch++, row: passageCards(f)[0], button: f.book.querySelector('.ww-n-passage') };
}

test('the excerpt, reading jump and bank credit keep the second 明日', async () => {
  const page = await repeatedWord();
  assert.equal(page.api.wwExcerpt(page.row, '明日').ti, 2);
  page.button.click();
  assert.deepEqual(page.opened, ['reader', ['twice', 3]]);
  const bank = await repeatedWord(true);
  bank.button.click();
  const [sent] = bank.opened;
  assert.deepEqual([sent.t, sent.target, sent.targetOffset, sent.sid, sent.bank, sent.credit.licence],
    ['sent', '明日', 2, 9, true, 'test']);
});

test('changed or invalid occurrence anchors never redirect to a first match, an article start or a loose sentence', async () => {
  for (const damage of [
    f => { f.row.targetOffset = 0; }, f => { f.row.targetOffset = -1; },
    f => { f.row.start = 0; }, f => { f.row.index = 1; }, f => { f.row.passage = null; },
    f => { f.page.tokens[3].r = 'あす'; }, f => { f.D.passages = [{ ...f.page }]; },
    f => { f.D.passages = []; }, f => { f.page.file = 'other.json'; }, f => { f.D.libraryDiscoverable = () => false; },
    f => { f.button.isConnected = false; }, f => f.expire(),
  ]) {
    const f = await repeatedWord();
    damage(f);
    f.button.click();
    assert.deepEqual(f.opened, [], String(damage));
  }
  const bank = await repeatedWord(true);
  bank.expire();
  bank.button.click();
  assert.deepEqual(bank.opened, []);
});

test('an older bank line can establish one printed occurrence, never an arbitrary duplicate', () => {
  const D = small(), word = '学校', first = { s: word, b: word, r: 'がっこう', c: true };
  const legacy = { bank: true, tokens: [{ s: 'この' }, first] };
  D.exampleBank = new Map([[word, [legacy]]]);
  const show = () => fixture({ D, saved: [{ type: 'word', key: word }] });
  const f = show();
  f.book.querySelector('.ww-n-passage').click();
  assert.equal(f.opened[0].targetOffset, 1);
  legacy.tokens.push({ ...first });
  assert.deepEqual(passageCards(show()), []);
});

test('bundled dictionary supplies a graded daily centre at every stop', () => {
  const D = catalogue(JSON.parse(read('data/share_alike/dict.json')).words,
    JSON.parse(read('data/share_alike/words.json')).words, JSON.parse(read('data/proprietary_safe/sem.json')).edges);
  D.kanji = JSON.parse(read('data/share_alike/kanji.json')).kanji;
  const { api, picker, model, words } = fixture({ D });
  for (const stop of LEVELS) {
    picker().change(stop);
    const c = model().centre;
    assert.equal(api.discoveryWordGrade(c.key, c.reading), stop);
    for (const word of words()) assert.equal(api.discoveryWordGrade(word), stop);
    assert.ok(words().length > 0, stop);
  }
  for (const word of ['駅', '卵']) {
    const f = fixture({ D, obslog: [[1, 'tap', 'word:' + word, 2]] });
    for (const stop of [...LEVELS, 'auto']) {
      f.picker().change(stop);
      assert.equal(f.api.discoveryWordGrade(f.model().centre.key), f.level.value);
      assert.ok(f.words().length > 0, word + ' at ' + stop);
    }
    assert.deepEqual(f.writes, []);
    // The personal web is an explicit look back at the recent word.
    assert.equal(f.api.renderWordWeb({ room: true }).dataset.wwCentre, 'word:' + word);
    f.api.wwPush({ type: 'word', key: word });
    f.picker().change('N2');
    assert.equal(f.model().centre.key, word);
  }
});

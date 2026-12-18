// The article route without a browser, network, personal record or storage.
// Use the real shelf renderer and its event handlers against a tiny catalogue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { atLevel, createLearningLevel, storiesForLevel } from '../modules/learning-level.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
function declarations(file, names) {
  const source = read(file);
  return names.map(name => {
    const start = source.indexOf('\nfunction ' + name + '(');
    const end = source.indexOf('\n}', start);
    assert.ok(start >= 0 && end > start, name);
    return source.slice(start, end + 2);
  }).join('\n');
}
const program = [
  'let shelfLevelObserver, shelfBodyRefreshing = false;',
  declarations('corridor.js', ['renderShelf', 'renderShelfBody', 'refreshShelfBody', 'renderScaleArticleReturn']),
  declarations('modules/library.mjs', ['shelfStories', 'shelfDailyOrder', 'shelfTallyText', 'shelfBodyToken']),
  declarations('modules/worlds.mjs', ['storyLevel']),
  declarations('modules/drift.mjs', ['todayReadPick']),
  'renderShelf',
].join('\n');

const tx = (ja, en) => en || ja;
const noop = () => {};
function fixture(readLevel = () => 'auto') {
  const writes = [], opened = [], scale = [];
  const level = createLearningLevel({ getItem: readLevel, setItem: (...pair) => writes.push(pair) });
  level.suggest({ level: 'N3' });
  const row = (id, authorLevel, topic = 'science', props = {}) => ({
    id, authorLevel, title: id, source: 'fixture', review: 'approved', topic, forms: [], ...props,
  });
  const original = row('original', 'N1'), rewrite = row('rewrite', 'N3+', 'culture', {
    readingFacets: { jlpt: 'N1' }, adaptation: { basedOn: original.id }, forms: ['山道'],
  });
  const D = {
    passages: [original, rewrite, row('one', 'N3'), row('two', 'N3'), row('three', 'N3'),
      row('intro', 'N5'), row('first', 'N5'), row('advanced', 'N1'), row('hidden', 'N3'),
      row('archived', 'N3', 'culture', { file: 'archive/a' })],
    libraryDiscoverable: p => p.id !== 'hidden',
  };
  const S = {
    view: 'shelf', stack: [], taken: [], aiReadings: [], passageId: original.id,
    readerPos: Object.freeze({ original: 987, rewrite: 452, hidden: 898, archived: 812, two: 532 }),
    readDone: Object.freeze({ two: true }), scaleVisit: Object.freeze({ passageId: original.id }),
  };
  let root;
  const document = { getElementById: id => root.querySelector('#' + id) };
  function el(name, className = '', textContent = '') {
    const children = [], attrs = {}, listeners = {};
    const n = {
      name, className, textContent, children, childNodes: children, dataset: {},
      get firstChild() { return children[0]; },
      focus() { document.activeElement = n; }, click() { n.fire('click'); },
      classList: { add(c) { n.className += ' ' + c; } },
      setAttribute(k, v) { attrs[k] = String(v); }, getAttribute(k) { return attrs[k]; },
      addEventListener(k, f) { listeners[k] = f; }, fire(k, fields = {}) { listeners[k]({ currentTarget: n, ...fields }); },
      append(...xs) { for (const x of xs) if (x && typeof x === 'object') { x.parent = n; children.push(x); } },
      prepend(...xs) { for (const x of xs.reverse()) { x.parent = n; children.unshift(x); } },
      splice(offset, count, x) {
        const list = n.parent.children;
        if (x) x.parent = n.parent;
        list.splice(list.indexOf(n) + offset, count, ...(x ? [x] : []));
      },
      before(x) { n.splice(0, 0, x); }, after(x) { n.splice(1, 0, x); },
      remove() { n.splice(0, 1); }, replaceWith(x) { n.splice(0, 1, x); },
      all: () => [n, ...children.flatMap(x => x.all())],
      contains: x => n.all().includes(x),
      querySelectorAll(q) {
        return n.all().filter(x => q[0] === '#' ? x.id === q.slice(1)
          : q[0] === '.' ? x.className?.split(' ').includes(q.slice(1)) : x.name === q);
      },
      querySelector(q) { return n.querySelectorAll(q)[0]; },
    };
    return n;
  }
  const render = runInNewContext(program, {
    S, D, document, window: { __CORRIDOR_STANDALONE__: true }, matchMedia: () => ({ matches: true }),
    el, tx, bi: () => true, biLabel: (name, cls, ja, en) => el(name, cls, en), withEn: n => n,
    uiIcon: (_, cls) => el('i', cls), ROOM_NAMES: { rooms: { shelf: ['本棚', 'Bookshelf'] } },
    learningLevel: level, atLevel, storiesForLevel, JLPT_LANES: ['N5', 'N4', 'N3', 'N2', 'N1'],
    scalePassage: () => original, scaleSource: () => true, scaleIn: x => scale.push(x.articleId),
    renderBeginnerGuide: () => el('section', 'shelf-beginner'), placesLayout: () => true,
    openPassage: id => opened.push([id, S.readerPos[id]]), owns: Object.hasOwn, readingTitle: p => p.title,
    readingModule: null, aiKey: () => false, readerMarksControl: () => el('button'), paperQuestDoor: () => el('button'),
    openAssessmentDoor: noop,
    shelfCurrentDay: () => '2026-12-18', shelfDateline: () => '', pageLightDoor: noop,
    articleVocabulary: p => ({ forms: p.forms }), setJaWords: (n, text) => Object.assign(n, { textContent: text }),
    todayLearning: el, leadingDropDays: () => [], byLeadingDrops: () => () => 0, gatherSeries: rows => rows,
    shelfCard: p => Object.assign(el('article'), { row: p }), renderReadingPlaces: () => el('section'),
    renderSentenceReadingSuggestions: noop, enhanceJapaneseProse: noop, queueMicrotask,
    allAssessmentEvidence: () => ({ priorities: { targets: [{ subject: { kind: 'word', form: '山道' } }] } }),
    aiTeachingSubject: x => x, dictionaryQueryToken: () => '', ensureDictionaryIndex: async () => {},
    dictionaryQueryOpening: () => false, dictionaryQueryError: () => null,
    renderSearchResults: (main, q) => main.append(el('span', 'answer', q)),
  });
  const mount = () => { root = el('main'); render(root); };
  mount();
  const find = q => root.querySelector(q);
  const change = (q, value) => { const node = find(q); node.value = value; node.focus(); node.fire('change'); };
  const cards = () => root.all().filter(n => n.row).map(n => n.row.id).sort();
  return { level, S, document, mount, find, change, cards, writes, opened, scale };
}

test('Auto scopes the whole shelf, keeps exact returns separate and never duplicates a catalogue row', () => {
  const { cards, find, opened, scale, writes, level, S } = fixture();
  assert.deepEqual(cards(), ['one', 'rewrite', 'three', 'two']);
  assert.equal(find('#shelf-content').firstChild, find('.shelf-levels'));
  assert.equal(find('#shelf-level-auto').getAttribute('aria-pressed'), 'true');
  assert.match(find('#shelf-level-auto').textContent, /N3/);
  assert.ok(find('#shelf-today').children.every(n => n.row.authorLevel.startsWith('N3')));
  assert.doesNotMatch(find('#shelf-today-head').textContent, /Six/);
  find('.shelf-encounters').querySelector('button').click();
  assert.deepEqual(opened.pop(), ['rewrite', 452]);
  const resume = () => find('.shelf-continue').querySelectorAll('button');
  assert.deepEqual(resume().map(n => n.dataset.resumePassage), ['original', 'rewrite']);
  resume()[0].click(); assert.deepEqual(opened.pop(), ['original', 987]);
  find('.scale-article-return').click(); assert.deepEqual(scale, ['original']);
  assert.equal(S.scaleVisit.passageId, 'original');
  assert.deepEqual(writes, []);
  find('#shelf-level-all').click();
  assert.equal(level.mode, 'all'); assert.ok(!cards().includes('rewrite'));
  resume()[1].click(); assert.deepEqual(opened.pop(), ['rewrite', 452]);
  assert.equal(level.mode, 'all');
});

test('clearing local filters preserves Auto, manual stops, sort and focus on the replacement level strip', () => {
  const { cards, level, document, change, find, writes, S } = fixture();
  for (const mode of ['auto', 'N3', 'N5']) {
    const chip = find('#shelf-level-' + mode);
    chip.focus(); chip.click();
    assert.equal(document.activeElement, find('#shelf-level-' + mode));
    const expected = cards(), before = writes.length;
    change('#shelf-filter-sort', 'title');
    change('#shelf-filter-topic', 'culture');
    assert.deepEqual(cards(), mode === 'N5' ? [] : ['rewrite']);
    find('.shelf-clear').focus(); find('.shelf-clear').click();
    assert.equal(document.activeElement, find('#shelf-filter-topic'));
    assert.equal(writes.length, before); assert.equal(level.mode, mode);
    assert.equal(S.shelfFilters.sort, 'title'); assert.deepEqual(cards(), expected);
    assert.equal(find('.shelf-clear'), undefined); assert.equal(find('.shelf-tools-count'), undefined);
    assert.ok(find('.shelf-continue'));
    if (mode !== 'N5') assert.ok(find('.shelf-encounters'));
  }
});

test('another tab and Auto may change the articles without detaching a live search', () => {
  let pref = 'auto';
  const { level, find, document, cards, S, writes } = fixture(() => pref);
  const query = find('#shelf-reading-search');
  query.focus();
  query.value = '京都の夜'; query.selectionStart = 1; query.selectionEnd = 4;
  const check = (mode, expected) => {
    assert.ok(find('#shelf-reading-search') === query);
    assert.ok(document.activeElement === query);
    assert.deepEqual([query.value, query.selectionStart, query.selectionEnd], ['京都の夜', 1, 4]);
    assert.equal(S.shelfFilters.text, '');
    assert.deepEqual(cards(), expected);
    assert.match(find('.shelf-results-count').textContent, new RegExp('^' + expected.length + ' articles'));
    const selected = find('#shelf-filter-jlpt').children.find(option => option.selected);
    assert.equal(selected.value, mode);
  };
  pref = 'N3'; assert.ok(level.refresh());
  check('N3', ['one', 'rewrite', 'three', 'two']);
  pref = 'N5'; assert.ok(level.refresh());
  check('N5', ['first', 'intro']);
  pref = 'N4'; assert.ok(level.refresh());
  check('N4', []);
  pref = 'auto'; assert.ok(level.refresh());
  level.suggest({ level: 'N1' });
  check('auto', ['advanced', 'original']);
  assert.deepEqual(writes, []);
});

test('confirming a Japanese conversion does not submit a partially written article search', () => {
  const { find, S, cards } = fixture();
  const query = find('#shelf-reading-search');
  query.focus(); query.value = 'きょう';
  query.fire('keydown', { key: 'Enter', isComposing: true });
  query.fire('keydown', { key: 'Enter', keyCode: 229 });
  assert.equal(S.shelfFilters.text, '');
  assert.ok(find('#shelf-reading-search') === query);
  query.value = 'rewrite';
  query.fire('keydown', { key: 'Enter' });
  assert.equal(S.shelfFilters.text, 'rewrite');
  assert.deepEqual(cards(), ['rewrite']);
});

test('visible committed changes replace suggestions without stealing the lookup input or redrawing a reader', () => {
  const { level, find, document, S, mount, cards } = fixture();
  const search = find('#search');
  level.preview('N1'); assert.equal(find('#shelf-body').dataset.level, 'N3');
  level.cancel(); level.suggest({ level: 'N1' });
  assert.deepEqual(cards(), ['advanced', 'original']);
  assert.equal(find('.shelf-encounters'), undefined);
  search.focus(); search.value = '街灯'; search.fire('input');
  level.choose('N5');
  assert.equal(find('#search'), search); assert.equal(document.activeElement, search);
  assert.equal(find('.answer').textContent, '街灯');
  search.value = ''; search.fire('input');
  assert.deepEqual(cards(), ['first', 'intro']);
  level.choose('N4');
  assert.deepEqual(cards(), []); assert.ok(find('.shelf-empty')); assert.ok(find('.shelf-continue'));
  assert.equal(find('#shelf-today-read'), undefined);
  const held = find('#shelf-content');
  S.stack.push('sheet'); level.choose('N1'); assert.equal(find('#shelf-content'), held);
  S.stack.length = 0; S.view = 'reader'; level.choose('N3'); assert.equal(find('#shelf-content'), held);
  S.view = 'shelf'; mount(); assert.deepEqual(cards(), ['one', 'rewrite', 'three', 'two']);
});

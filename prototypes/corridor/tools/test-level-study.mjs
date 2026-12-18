// Offline exercise of the actual selectors and event handlers. The narrow
// element port records content and actions only. It cannot verify layout.
import { strict as assert } from 'node:assert';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { atLevel, createLearningLevel, gradesFor, levelCode, levelPicker, storiesForLevel } from '../modules/learning-level.mjs';
import { articleVocabulary } from '../modules/article-vocabulary-host.mjs';
import { createAssessmentView } from '../assessment-view.mjs';
import { readingTitle } from '../modules/reader-english.mjs';
import { bindArticleBody } from '../modules/article-source.mjs';
import { discoveryArticle, automaticExample } from '../modules/word-examples.mjs';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const data = path => JSON.parse(read('data/' + path + '.json'));
const articles = data('articles/index').articles;
const catalog = data('assessment/catalog');
const D = {
  passages: articles, dict: data('share_alike/dict').words, words: data('share_alike/words').words,
  kanken: data('proprietary_safe/kanken').levels, kanji: data('share_alike/kanji').kanji, libraryDiscoverable: () => true,
};
const S = { taken: [], lessonsDone: {}, readDone: {}, readerPos: {}, aiReadings: [], obslog: [], revlog: [] };
const level = createLearningLevel(null);

const tx = (ja, en) => en || ja;
const noop = () => {};
let shelf, opened;
function tag(name, className = '', textContent = '') {
  const attrs = {}, listeners = {}, children = [];
  const node = {
    name, className, textContent, children, childNodes: children, dataset: {}, style: { setProperty: noop },
    get firstChild() { return children[0]; }, closest: () => null,
    focus() { documentPort.activeElement = node; }, click() { node.fire('click'); },
    classList: { add(...xs) { node.className += ' ' + xs.join(' '); }, toggle: noop, replace: noop,
      contains: cls => node.className?.split(' ').includes(cls) },
    replaceChildren(...xs) { children.length = 0; node.append(...xs); },
    setAttribute(k,v) { attrs[k] = String(v); }, getAttribute: k => attrs[k],
    addEventListener(k,fn) { listeners[k] = fn; }, fire: k => listeners[k]({ currentTarget: node, stopPropagation: noop }),
    append(...xs) { for (const x of xs) if (typeof x === 'object') { x.parent = node; children.push(x); } },
    prepend(...xs) { for (const x of xs.reverse()) { x.parent = node; children.unshift(x); } },
    splice(delta, n, x) {
      const list = node.parent.children;
      if (x) x.parent = node.parent;
      list.splice(list.indexOf(node) + delta, n, ...(x ? [x] : []));
    },
    after(x) { this.splice(1, 0, x); }, before(x) { this.splice(0, 0, x); },
    remove() { this.splice(0, 1); }, replaceWith(x) { this.splice(0, 1, x); },
    all: () => [node, ...children.flatMap(c => c.all())],
    querySelectorAll(selector) { return node.all().filter(n => selector[0] === '.' ? n.className?.split(' ').includes(selector.slice(1))
      : selector[0] === '#' ? n.id === selector.slice(1) : n.name === selector); },
    querySelector(selector) { return node.querySelectorAll(selector.replace(/^:scope > /u, ''))[0]; }, contains: n => node.all().includes(n),
  };
  return node;
}
const documentPort = { createElement: tag, createDocumentFragment: () => tag('fragment'), createTextNode: text => tag('text', '', text),
  getElementById: id => shelf?.querySelector('#' + id) };
const storage = new Map();
const scope = vm.createContext({
  D, S, learningLevel: level, atLevel, levelCode, gradesFor, storiesForLevel, levelPicker, tx,
  document: documentPort, window: { __CORRIDOR_STANDALONE__: true }, el: tag, uiIcon: (icon, cls) => tag('i', cls),
  bi: () => true, biLabel: (kind, cls, ja, en) => tag(kind, cls, en), withEn: el => el,
  ROOM_NAMES: { rooms: { shelf: ['本棚', 'Bookshelf'], grammar: ['文法', 'Grammar'], tests: ['試験', 'Tests'] } },
  localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  recordEpoch: 1, isLeech: () => false,
  srsKey: (t, id) => t + ':' + id, todayKnownWords: () => new Set(), savedAnswerFor: noop,
  wordStudied: () => false, lookup: key => D.dict[key], todaySkyDeckMisses: () => [],
  notYetMarks: () => [], todaySkyWhy: kind => kind, tokenReading: t => t.r, todayAwaitLook: noop,
  owns: Object.hasOwn, readingTitle: p => p?.title, articleVocabulary,
  leadingDropDays: () => [], byLeadingDrops: () => () => 0, gatherSeries: p => p,
  placesLayout: () => true, shelfCurrentDay: () => '2026-12-18', shelfDateline: () => '', dictionaryQueryToken: () => '',
  setJaWords: (node, text) => Object.assign(node, { textContent: text }), todayLearning: tag, pageLightDoor: noop,
  shelfCard: p => Object.assign(tag('article'), { row: p }), openPassage: id => { opened = id; },
  allAssessmentEvidence: () => ({ focus: [], priorities: { targets: [] } }), renderReadingPlaces: () => tag('section'),
  readerMarksControl: () => tag('button'), paperQuestDoor: () => tag('button'),
  readingModule: null, aiKey: () => false, renderSentenceReadingSuggestions: noop, enhanceJapaneseProse: noop,
  aiTeachingSubject: noop, render: noop, openAssessmentDoor: noop, kanjiCourse: null,
  speakAvailable: () => false, sharedStudyActive: () => false, todayDateline: () => '', roomName: () => ['復習', 'Review'],
  DOJO_DECKS: [], deckSummaries: {}, learnDeckSummary: () => null, keepScroll: noop,
  assessmentViewModule: null, mockHistoryBrowse: false, receivedPracticeSelection: null, mockNotice: null,
  assessmentModule: {}, practiceSelection: () => null, renderPracticeHistory: noop,
  latestPracticeBySet: () => new Map(), mockFailed: () => false, openBeginnerStudy: noop,
  assessmentCatalog: catalog, assessmentOpening: false, renderKanjiCourseMenu: noop, kankenGradeLabel: s => s,
  learnHead: () => tag('header'), lessonPreviousRuns: () => new Map(), queueMicrotask,
  passage: () => null, scalePassage: () => null, yomiReadingType: () => '音', startFocusTicker: noop,
});
// Read production declarations without mounting the application or loading a record.
function lift(path, requested) {
  const source = read(path);
  const names = new Set(requested.trim().split(/\s+/u));
  for (const node of parse(source, { ecmaVersion: 'latest', sourceType: 'module' }).body) {
    const d = node.type === 'ExportNamedDeclaration' ? node.declaration : node;
    const name = d?.id?.name || d?.declarations?.[0]?.id.name;
    if (names.delete(name)) vm.runInContext(source.slice(d.start, d.end), scope, { filename: path });
  }
  assert.deepEqual([...names], [], path);
}

lift('corridor.js', `
  sentenceReadingOptions beginnerReading renderBeginnerGuide beginnerGuideOpen renderMock nonEmptyString
  KAGAMI_LEVELS KAGAMI_MODEL_VERSION KAGAMI_MIN_SEEN KAGAMI_CLEAR KAGAMI_KEY_BAND KAGAMI_OOV kagamiBandFor
  kagamiLevel kagamiLevelOf guidedRoom guidedPracticeOffer studyHallDoors renderTests mockLengthsRow renderLevels focusKanjiItem FOCUS_BATCH
  buildYomiPool drawYomiBatch startProbe GRAMMAR GRAMMAR_PAGE renderGrammar renderShelfBody shelfBodyRefreshing
  refreshShelfBody scaleReading JLPT_LANES KANKEN_LANES LESSON_SIZE LANE_CACHE laneMembers renderLessons
  learnTestCounts KATA_TO_HIRA_OFFSET KANA_VOWEL_ROWS kataToHira kanaReadingKey discoveryWordGrade
  lastLevelEvidence refreshLearningLevel TODAY_JA_WORD TODAY_SKY_WORD TODAY_SKY_CAP TODAY_SKY_MISS_DAYS
  todayWordOfDay todaySkyPicks todayDeckAsk todayDeckNext todayDrawLateWord LEARN_STAGE_DECKS removeMini
  ISO_DAY shelfDay LEADING_DROP_DAYS LEMMA_ONBIN LEMMA_NIDAN GODAN_ROW READER_KANA
`);
lift('modules/library.mjs', 'shelfDailyOrder shelfStories shelfTallyText shelfBodyToken');
lift('modules/worlds.mjs', 'storyLevel GRAMMARS');
lift('modules/drift.mjs', `
  kagamiEdge kagamiBand kagamiNote todayReadPick matchesLearningWord todayStoryWords storyWordReading todayKanji
  todaySkyWord todayHash dayKey startOfDay byLeadingDrops leadingDropDays byNewest newestDropDay
  todayWordWhy todayWordInPlace todaySentenceAt
`);
lift('modules/dictionary.mjs', 'tokenReading lemmaReading lemmaTakesForm');
lift('modules/learner.mjs', 'mergeGrammar ME_GOAL_KEY ME_LEVELS meGoal meSetGoal');
level.setWordLookup(scope.discoveryWordGrade);
lift('modules/study-host.mjs', `
  learnerModel renderLearnStage focusPool deckSittingButton lessonLaneIds lessonPlan nextDeckSitting
  levelSitting nextLevelLesson
`);
D.grammar = scope.mergeGrammar(data('original/grammar-v11').entries);
D.mock = data('mock/index').sets;
S.mockDone = {};
const grade = row => scope.storyLevel(row).step;
const draw = fn => { const root = tag('main'); fn(root); return root; };
const by = (root, key) => root.all().filter(node => node.dataset[key] !== undefined);
const tests = createAssessmentView({
  initialLevel: () => 'N2', english: () => true, learningLevel: () => level.value,
  rememberLevel: stop => level.choose(stop), catalog: async () => catalog,
  olderSets: () => ({ state: 'ready', sets: [] }), selection: () => null, notice: () => null,
  render: noop, pending: () => false, library: () => ({ attempts: [], forms: [] }),
});
const previousDocument = globalThis.document;
globalThis.document = documentPort;
try {
  const initial = draw(tests.render);
  await Promise.resolve();
  assert.equal(by(initial, 'examLevel').length, 5);
  level.choose('N5');
  shelf = scope.renderShelfBody();
  for (const code of ['N5', 'N4', 'N3', 'N2', 'N1', 'N5']) {
    if (code !== level.value) {
      const button = shelf.querySelector('#shelf-level-' + code);
      button.focus();
      button.fire('click');
      assert.equal(documentPort.activeElement, shelf.querySelector('#shelf-level-' + code));
    }
    assert.equal(level.value, code);
    const eligible = articles.filter(p => grade(p) === code);
    const ids = new Set(eligible.map(p => p.id));
    const expected = eligible.filter(p => !ids.has(p.adaptation?.basedOn));
    const rows = shelf.all().filter(n => n.row).map(n => n.row);
    assert.deepEqual(rows.map(p => p.id).sort(), expected.map(p => p.id).sort());
    assert.equal(shelf.dataset.level, code);
    shelf.querySelector('#shelf-today-read').fire('click');
    assert.equal(grade(articles.find(p => p.id === opened)), code);
    opened = null;
    shelf.querySelector('#beginner-read').fire('click');
    assert.equal(grade(articles.find(p => p.id === opened)), code);
    assert.equal(grade(scope.scaleReading()), code);
    S.readingSettings = { startingLevel: 'N2', challenge: 'stretch' };
    scope.readingModule = { readingSettings: prefs => prefs };
    const suggestions = scope.sentenceReadingOptions(null);
    assert.equal(suggestions.startingLevel, code);
    assert.deepEqual([...suggestions.candidateIds].sort(), [...ids].sort());
    assert.equal(S.readingSettings.startingLevel, 'N2');
    scope.readingModule = null;
    const old = by(draw(scope.renderMock), 'mockSet').map(n => n.dataset.mockSet);
    assert.deepEqual(old, D.mock.filter(set => set.level === code).map(set => set.setId));
    assert.equal(levelCode(level.wordLookup(scope.todayWordOfDay().word)), code);
    assert.ok(scope.todayStoryWords(scope.todayReadPick().passage).every(w => scope.matchesLearningWord(w)));
    const patterns = by(draw(scope.renderGrammar), 'grammar');
    assert.ok(patterns.length && patterns.every(n => D.grammar.find(g => g.id === n.dataset.grammar)?.lv === code));
    // The dictionary alone has no N1 lesson tags. While the graded word
    // list is absent, retain the original lanes and written-test fallback.
    const laneNames = () => by(draw(scope.renderLessons), 'lessonSection').map(n => n.dataset.lessonSection);
    const graded = D.words;
    const wanted = gradesFor(code).map(g => 'kanji:' + g);
    if (code !== 'N1') wanted.unshift('word:' + code);
    try {
      D.words = undefined;
      const lanes = laneNames();
      assert.deepEqual(lanes, wanted);
      if (code === 'N1') {
        assert.equal(scope.lessonPlan('word', code).length, 0);
        assert.ok(draw(scope.renderLessons).querySelector('.lesson-test'));
      }
    } finally { D.words = graded; }
    // Arrival of the real catalogue must replace the earlier empty lane
    // without requiring a reload or changing the selected level.
    if (code === 'N1') wanted.unshift('word:' + code);
    const lanes = laneNames();
    assert.deepEqual(lanes, wanted);
    assert.equal(draw(scope.renderLessons).querySelector('.lesson-test'), undefined);
    const lesson = scope.nextLevelLesson(code);
    assert.equal(lesson.kind, 'word');
    assert.equal(lesson.lvl, code);
    assert.ok(wanted.includes(lesson.kind + ':' + lesson.lvl));
    const kanji = scope.focusPool('kanji');
    assert.ok(kanji.length && kanji.every(k => gradesFor(code).includes(D.kanken[k.id].kk)));
    const original = S.probe;
    scope.startProbe(5);
    assert.notEqual(S.probe, original);
    assert.ok(S.probe.queue.length && S.probe.pool.every(item => level.wordLookup(item.w, item.r) === code));
    const ready = catalog.entries.filter(e => e.level === code && e.availability.ready);
    const hall = draw(scope.renderTests);
    const door = id => by(hall, 'studyDoor').find(row => row.dataset.studyDoor === id);
    const minutes = ready.map(row => row.durationMinutes);
    const range = [...new Set([Math.min(...minutes), Math.max(...minutes)])].join('–');
    assert.ok(door('mock').firstChild.textContent.includes(code));
    assert.ok(door('mock').querySelector('.study-door-sub').textContent.includes(range + ' min'));
    assert.ok(door('lessons').querySelector('.study-door-sub').textContent.includes(lesson.words[0]));
    const stage = draw(root => scope.renderLearnStage(root, scope.studyHallDoors()));
    assert.equal(by(stage, 'stageLesson')[0].dataset.stageLesson, lesson.id);
    const exam = draw(tests.render);
    const entries = by(exam, 'examStart').map(n => n.dataset.examStart);
    assert.deepEqual(entries.sort(), ready.map(e => e.id).sort());
    const offered = ['short','medium','full'].filter(mode => catalog.entries.some(e => e.level === code && e.mode === mode));
    const choices = by(exam, 'examLength');
    assert.deepEqual(choices.map(c => c.dataset.examLength), offered.length > 1 ? offered : []);
    assert.equal(exam.querySelector('.exam-lengths').style.display, choices.length ? '' : 'none');
    for (const control of choices) {
      const mode = control.dataset.examLength;
      const pending = catalog.entries.filter(e => e.level === code && e.mode === mode && !e.availability.ready);
      if (!ready.some(e => e.mode === mode)) assert.equal(control.firstChild.textContent, 'In review');
      control.click();
      const switched = draw(tests.render);
      const shown = by(switched, 'examForm').map(row => row.dataset.examForm);
      const startable = by(switched, 'examStart').map(row => row.dataset.examStart);
      for (const e of pending) {
        assert.ok(shown.includes(e.id));
        assert.ok(!startable.includes(e.id));
      }
      assert.deepEqual(startable.sort(), ready.filter(e => e.mode === mode || ['written','section'].includes(e.mode)).map(e => e.id).sort());
    }
    assert.equal(scope.learnTestCounts().written, ready.filter(e => e.mode === 'written').length);
    console.log(code, { articles: rows.length, patterns: patterns.length, lessons: lanes, kanji: kanji.length, compounds: S.probe.pool.length, tests: entries.length });
  }
  // Reserve the entire lead vocabulary without changing any reading, card or review.
  // Both cold and hydrated evidence must lead to the same named, eligible source.
  {
    const old = { tx: scope.tx, todayKnownWords: scope.todayKnownWords, dayKey: scope.dayKey,
      readingTitle: scope.readingTitle, openPassage: scope.openPassage };
    Object.assign(scope, { readingTitle, dayKey: () => '2026-12-19', dictionaryRowsForForm: () => [],
      todayPhrases: noop, todayMark: noop });
    D.discoveryArticle = discoveryArticle;
    D.automaticExample = automaticExample;
    const prior = JSON.stringify([S.taken, S.readDone, S.revlog]);
    for (const code of ['N5','N4','N3','N2','N1']) {
      level.choose(code);
      const lead = scope.todayReadPick().passage;
      const known = new Set(articleVocabulary(lead).forms);
      scope.todayKnownWords = () => known;
      const pick = scope.todayWordOfDay();
      assert.equal(pick?.from, 'shelf', code);
      const source = pick.passage;
      assert.notEqual(source.id, lead.id);
      assert.equal(grade(source), code);
      assert.equal(scope.discoveryWordGrade(pick.word, pick.reading), code);
      assert.equal(known.has(pick.word), false);
      assert.equal(scope.todayReadPick().passage, lead);
      assert.equal(scope.todayWordWhy(pick), 'From “' + (readingTitle(source,true) || readingTitle(source)) + '”');
      scope.tx = ja => ja;
      assert.equal(scope.todayWordWhy(pick), '『' + readingTitle(source) + '』から');
      scope.tx = old.tx;
      const warm = bindArticleBody({ ...source }, JSON.parse(read('data/articles/' + source.file)));
      D.passages = articles.map(p => p === source ? warm : p);
      assert.equal(scope.todayWordInPlace(pick), null, 'a replaced article cannot supply the old sentence');
      const next = scope.todayWordOfDay();
      assert.equal(next.passage, warm);
      assert.equal(next.word, pick.word);
      assert.equal(next.reading, pick.reading);
      const line = scope.todayWordInPlace(next);
      const door = line.querySelector('.dw-there');
      assert.ok(door, code + ' exact article sentence');
      let opened;
      scope.openPassage = (id, options) => { opened = { id, ...options }; };
      door.click();
      assert.equal(opened.id, warm.id);
      assert.equal(warm.tokens[opened.index].b, pick.word);
      assert.equal(scope.tokenReading(warm.tokens[opened.index]), pick.reading);
      D.passages = articles;
      D.discoveryArticle = () => false;
      assert.equal(scope.todayWordOfDay(), null, 'no private or withheld fallback');
      D.discoveryArticle = discoveryArticle;
    }
    assert.equal(JSON.stringify([S.taken, S.readDone, S.revlog]), prior);
    delete D.discoveryArticle;
    delete D.automaticExample;
    Object.assign(scope, old);
    level.choose('N5');
  }
  // A single full-length test arriving late must be visible without a
  // redundant selector, even if the initial choice was Short.
  const one = { ...catalog.entries.find(e => e.mode === 'written'), level: 'N5', mode: 'full' };
  const oneLength = createAssessmentView({
    initialLevel: () => 'N5', english: () => true, learningLevel: () => level.value,
    catalog: async () => ({entries:[one]}), selection: () => null,
    notice: () => null, render: noop, pending: () => false, library: () => ({ attempts: [], forms: [] }),
  });
  const oneRoom = draw(oneLength.render);
  assert.equal(by(oneRoom,'examLength').length,0);
  await Promise.resolve();
  assert.deepEqual(by(oneRoom, 'examStart').map(n => n.dataset.examStart), [one.id]);
  assert.equal(by(oneRoom,'examLength').length,0);
  const changeShelf = value => {
    const input = shelf.querySelector('#shelf-filter-jlpt');
    input.focus();
    input.value = value;
    input.fire('change');
    assert.equal(documentPort.activeElement, shelf.querySelector('#shelf-filter-jlpt'));
  };
  changeShelf('');
  assert.equal(level.mode, 'all');
  const mixed = new Set(shelf.all().filter(n => n.row).map(n => grade(n.row)));
  assert.equal(mixed.size, 5);
  level.suggest({ level: 'N3' });
  changeShelf('auto');
  assert.equal(level.value, 'N3');
  assert.ok(shelf.all().filter(n => n.row).every(n => grade(n.row) === 'N3'));
  changeShelf('N5');
  const prior = articles.find(p => grade(p) === 'N1');
  scope.passage = () => prior;
  assert.equal(grade(scope.scaleReading()), 'N5');
  scope.scalePassage = () => prior;
  assert.equal(scope.scaleReading(), prior);
  scope.passage = scope.scalePassage = () => null;
  // Keep the separate course and real unfinished quests reachable even
  // where school grade grouping supplies no matching course units.
  {
    lift('corridor.js', 'renderKanjiCourseMenu kanjiQuestLessonRows kanjiQuestFor kanjiJourneyFor KANJI_QUEST_STRUCTURAL M4_COPY TRIAL_DOORS_STORE trialDoors');
    lift('modules/worlds.mjs', 'kanjiQuestStructural kanjiQuestQuote kanjiQuestLine');
    const api = await import('../m4-quest.mjs');
    const course = {};
    vm.runInNewContext(read('kanji-course.js'), course);
    scope.window.BunkiKanjiCourse = course.BunkiKanjiCourse;
    const goal = { id: 'open', status: 'unfinished', seed: api.questSeed({ quote: '職業は何ですか。' }) };
    const root = { goals: [goal, { id: 'old', status: 'finished', seed: api.questSeed({ quote: '別の文。' }) }] };
    const oldView = S.view, oldStack = S.stack;
    Object.assign(S, { view: 'lessons', stack: [], kanjiCourse: null });
    const journey = { epoch: scope.recordEpoch, lifecycle: { inspect: () => ({ root }) }, quest: { module: api } };
    scope.kanjiJourney = journey;
    scope.recordReady = epoch => epoch === scope.recordEpoch;
    const menu = () => draw(scope.renderLessons);
    const rows = view => view.all().filter(node => node.id?.startsWith('kanji-quest-lessons-'));
    const original = JSON.stringify(root);
    for (const code of ['N5','N4','N3','N2','N1','auto']) {
      level.choose(code);
      const page = menu();
      const door = page.querySelector('#kanji-course-toggle'), section = page.querySelector('#kanji-course-menu');
      assert.ok(door && section, code);
      section.isConnected = true;
      assert.equal(door.getAttribute('aria-controls'), section.id);
      assert.equal(door.getAttribute('aria-expanded'), 'false');
      assert.equal(section.hidden, true);
      assert.equal(rows(page).length, 1);
      assert.equal(rows(page)[0].id, 'kanji-quest-lessons-open');
      assert.ok(rows(page)[0].children.some(n => n.textContent === goal.seed.sourceOccurrence.quote));
      assert.equal(section.contains(rows(page)[0]), false);
      door.focus(); door.click();
      assert.equal(documentPort.activeElement, door);
      assert.equal(section.hidden, false);
      assert.equal(by(section, 'kanjiCourseUnit').length, 13);
      assert.equal(menu().querySelector('#kanji-course-menu').hidden, false);
      assert.equal(level.mode, code);
      door.click();
      assert.equal(section.hidden, true);
    }
    const page = menu();
    const section = page.querySelector('#kanji-course-menu');
    section.isConnected = true;
    page.querySelector('#kanji-course-toggle').click();
    const resume = rows(page)[0];
    const unit = by(section, 'kanjiCourseUnit')[0];
    storage.set('bunki-trial-doors', '0');
    assert.equal(rows(menu()).length, 0);
    assert.equal(menu().querySelector('#kanji-room-lessons'), undefined);
    resume.click();
    page.querySelector('#kanji-room-lessons').click();
    assert.equal(S.kanjiCourse, null);
    storage.delete('bunki-trial-doors');
    goal.status = 'finished';
    resume.click();
    assert.equal(S.kanjiCourse, null);
    goal.status = 'unfinished';
    const run = S.lessonRun = { phase: 'quiz' };
    unit.click(); resume.click();
    assert.equal(S.lessonRun, run);
    assert.equal(S.kanjiCourse, null);
    S.lessonRun = null;
    const paused = S.kanjiCourse = { pending: true, draft: 'しょく' };
    unit.click(); resume.click();
    assert.equal(S.kanjiCourse, paused);
    S.kanjiCourse = null;
    scope.recordEpoch++;
    unit.click(); resume.click();
    assert.equal(S.kanjiCourse, null);
    scope.recordEpoch--;
    resume.click();
    assert.equal(S.kanjiCourse.unitId, api.QUEST_UNIT);
    assert.equal(S.kanjiCourse.quest.goalId, goal.id);
    assert.equal(S.kanjiCourse.quest.seed, goal.seed);
    S.kanjiCourse = null;
    unit.click();
    assert.equal(S.kanjiCourse.unitId, unit.dataset.kanjiCourseUnit);
    S.kanjiCourse = null;
    level.choose('all');
    const all = menu();
    assert.equal(all.querySelector('#kanji-course-toggle'), undefined);
    assert.equal(by(all, 'kanjiCourseUnit').length, 13);
    assert.equal(rows(all).length, 1);
    assert.equal(JSON.stringify(root), original);
    Object.assign(S, { view: oldView, stack: oldStack });
    delete S.courseMenuExpanded;
    delete scope.window.BunkiKanjiCourse;
    scope.kanjiJourney = null;
    level.choose('N5');
  }
  scope.window.scrollTo = noop;
  const active = { phase: 'quiz', words: ['答え'] };
  S.lessonRun = active;
  const resumeLesson = draw(root => scope.renderLearnStage(root, scope.studyHallDoors()));
  assert.equal(resumeLesson.querySelector('.learn-go-t').textContent, 'Resume your lesson');
  assert.ok(!resumeLesson.all().some(n => n.textContent?.includes('答え')));
  resumeLesson.querySelector('.learn-go-lesson').click();
  assert.equal(S.lessonRun, active);
  assert.equal(S.view, 'lessons');
  S.lessonRun = null;
  S.readDone = Object.fromEntries(articles.filter(p => grade(p) === 'N5').map(p => [p.id, 1]));
  assert.equal(scope.todayReadPick(), null);
  S.readDone = {};

  // Keep reference entry identities independent of projected collections.
  vm.runInContext(read('reference-ui.js'), scope);
  vm.runInContext(read('reference-core.js'), scope);
  const mini = scope.BunkiReferenceCore.createCatalog({ dict: { 静か: D.dict.静か, 固有: D.dict.固有 }, kanken: { 有: D.kanken.有 } });
  scope.window.BunkiReferenceCore = { createCatalog: () => mini };
  Object.assign(scope, { referenceLibrary: null, pendingReferenceCollection: null, note: null, back: noop, openReferenceEntry: noop });
  S.navigationReturns = [];
  D.referenceExtra = {};
  scope.ROOM_NAMES.rooms.levels = ['参考書庫', 'References'];
  const collections = () => by(draw(scope.renderLevels), 'referenceCollection').map(n => n.dataset.referenceCollection);
  level.choose('N1');
  assert.deepEqual(collections(), ['jlpt:N1', 'kanken:準2級', 'kanken:2級']);
  assert.ok(scope.referenceLibrary.entry('word', '静か'));
  level.choose('N3');
  scope.referenceLibrary.state.jlptKind = 'kanji';
  assert.deepEqual(collections(), ['kanken:6級', 'kanken:5級']);
  assert.ok(draw(scope.renderLevels).all().some(n => n.textContent?.includes('no kanji marked N3')));
  level.choose('all');
  assert.ok(collections().includes('jlpt-kanji:N5'));
  level.choose('N5');

  // Reading-aware selectors use the word's own sound. Merely browsing
  // exposes no new lesson ID for the same kanji or spelling.
  assert.equal(level.wordLookup('一昨年', 'おととし'), 'N5');
  assert.equal(level.wordLookup('一昨年', 'イッサクネン'), 'N2');
  assert.equal(level.wordLookup('一昨年', 'きのう'), '');
  assert.equal(scope.storyWordReading({ exact: () => [{ r: 'イッサクネン' }] }, '一昨年'), 'いっさくねん');
  assert.equal(scope.storyWordReading({ exact: () => [] }, '一昨年'), null);
  assert.equal(level.wordLookup('上る', 'のぼる'), 'N3');
  assert.ok(scope.lessonLaneIds('word', 'N5').includes('上る'));

  // The real grade picker may replace itself. Preserve keyboard focus
  // while leaving an explicitly chosen dialog alone.
  let picker = levelPicker(tx, () => { picker = levelPicker(tx, noop, level); }, level);
  documentPort.querySelectorAll = selector => selector === 'select.learning-level' ? [picker] : [];
  picker.focus();
  picker.value = 'N3';
  picker.fire('change');
  assert.equal(level.value, 'N3');
  assert.equal(documentPort.activeElement, picker);
  const dialog = tag('dialog');
  picker = levelPicker(tx, () => { picker = levelPicker(tx, noop, level); dialog.focus(); }, level);
  picker.focus();
  picker.value = 'N4';
  picker.fire('change');
  assert.equal(documentPort.activeElement, dialog);
  const exam = draw(tests.render);
  const examLevel = by(exam, 'examLevel').find(n => n.dataset.examLevel === 'N2');
  let restored;
  documentPort.querySelector = selector => {
    restored = selector;
    return tag('button');
  };
  examLevel.focus();
  examLevel.fire('click');
  assert.equal(level.value, 'N2');
  assert.equal(restored, '[data-exam-level="N2"]');
  const form = by(draw(tests.render), 'examStart')[0];
  form.fire('click');
  const pinned = catalog.entries.find(e => e.id === form.dataset.examStart);
  const grammar = by(draw(scope.renderGrammar), 'glevel').find(g => g.dataset.glevel === 'N1');
  grammar.focus();
  grammar.fire('click');
  assert.equal(level.value, 'N1');
  assert.equal(restored, '[data-glevel="N1"]');
  assert.equal(draw(tests.render).querySelector('#exam-confirm-title').textContent, pinned.titleEn);

  // Visible offers track the preference without rewriting due work.
  const fresh = ['n2', 'N2', { fresh: 8, due: 0, total: 8 }];
  const due = ['n1', 'N1', { fresh: 0, due: 1, total: 1 }];
  const localMode = scope.sharedStudyActive;
  scope.sharedStudyActive = () => true;
  const pending = ['other', 'Older', { authority: 'shared-v4', pendingAttemptAt: 12, due: 0, everyDue: 0 }];
  assert.equal(scope.levelSitting([fresh, due], 'N2'), due);
  let resume;
  scope.openDeck = (id, options) => { resume = [id, options.autoStart]; };
  const continueCard = scope.deckSittingButton(pending);
  assert.equal(continueCard.firstChild.textContent, 'Resume the unfinished card');
  continueCard.fire('click');
  assert.deepEqual(resume, ['other', 'resume']);
  scope.DOJO_DECKS = [{ id: 'other', en: 'Other deck' }];
  scope.deckSummaries.other = { ...pending[2], lastReviewedAt: 0, total: 0 };
  const interrupted = draw(root => scope.renderLearnStage(root, scope.studyHallDoors()));
  assert.equal(by(interrupted, 'stageDeck')[0].dataset.stageDeck, 'other');
  resume = null;
  interrupted.querySelector('.learn-go-deck').click();
  assert.deepEqual(resume, ['other', 'resume']);
  assert.equal(scope.levelSitting([fresh, pending], 'N2'), pending);
  assert.equal(scope.levelSitting([fresh], 'N5'), undefined);
  assert.equal(scope.levelSitting([fresh], 'N2'), fresh);
  scope.sharedStudyActive = localMode;
  level.choose('N5');
  S.taken = [{ t: 'word', id: '固有', ts: 200 }, { t: 'word', id: '静か', ts: 100 }];
  const before = JSON.stringify(S.taken);
  assert.equal(scope.todayWordOfDay().word, '静か');
  level.choose('N1');
  assert.equal(scope.todayWordOfDay().word, '固有');
  D.kanji = { 固: {}, 有: {} };
  D.kanjiWords = { 有: ['有名', '有効', '有能', '有機', '有無', '有料', '国有'] };
  const sky = scope.todaySkyPicks('固有', { order: [S.taken[1]] }, scope.todayReadPick());
  assert.ok(sky.some(p => p.word === '国有' && p.kind === 'kin'));
  assert.ok(sky.some(p => p.word === '静か' && p.kind === 'due'));
  assert.equal(JSON.stringify(S.taken), before);

  // A same-day change makes one new request for the new grade.
  const requested = [];
  scope.window.__CORRIDOR_STANDALONE__ = false;
  scope.sharedStudyActive = () => false;
  scope.loadDeckPlayer = async () => ({ nextNewWord(ids) { requested.push([...ids]); return null; } });
  scope.todayDeckNext();
  scope.todayDeckNext();
  level.choose('N2');
  scope.todayDeckNext();
  await Promise.resolve();
  assert.deepEqual(requested, [['n1'], ['n2']]);
  scope.window.__CORRIDOR_STANDALONE__ = true;

  // Corrupt preference, unmeasured Auto, malformed learner rows,
  // measured Auto, explicit goal and a manual override.
  assert.equal(createLearningLevel({ getItem: () => 'N8' }).mode, 'auto');
  storage.set('bunki-goal-v1', '{bad');
  level.choose('auto');
  scope.refreshLearningLevel();
  assert.equal(level.value, '');
  S.obslog = { length: 1 };
  S.revlog = {};
  scope.refreshLearningLevel();
  assert.equal(level.value, '');
  assert.ok(scope.todaySkyPicks('固有', { order: [S.taken[1]] }, null).some(p => p.kind === 'due'));
  const validModel = scope.learnerModel;
  scope.learnerModel = () => { throw new Error('Unreadable evidence'); };
  S.obslog = [null];
  scope.refreshLearningLevel();
  assert.equal(level.value, '');
  scope.learnerModel = validModel;
  // The production learner model requires measured answers. Taps and
  // contradictory samples cannot silently assign a new learner a level.
  const sample = (grade, score) => scope.lessonLaneIds('word', grade).slice(0, 4)
    .map((id, i) => [i + 1, 'lesson', 'word:' + id, score]);
  S.obslog = sample('N4', 3).map(([at, , id]) => [at, 'tap', id, 2]);
  S.revlog = [];
  scope.refreshLearningLevel();
  assert.equal(level.value, '');
  S.obslog.push(...sample('N4', 3));
  scope.refreshLearningLevel();
  assert.equal(level.value, 'N4');
  S.obslog.push(...sample('N5', 1));
  scope.refreshLearningLevel();
  assert.equal(level.value, '');
  scope.meSetGoal({ level: 'N3', month: 6, year: 2027 });
  assert.equal(level.value, 'N3');
  level.choose('N1');
  scope.meSetGoal({ level: 'N2', month: 11, year: 2027 });
  assert.equal(level.value, 'N1');
  level.choose('auto');
  assert.equal(level.value, 'N2');
  assert.equal(scope.meGoal().level, 'N2');
  assert.equal(storage.size, 1);
  // Late deck delivery may only fill an absent suggestion in the current room.
  {
    const host = tag('div', 'words-book'), input = tag('input'), web = tag('section', 'ww');
    host.append(input, web);
    input.focus();
    const local = { document: scope.document, window: scope.window, loadDeckPlayer: scope.loadDeckPlayer };
    const requests = [];
    scope.document = { querySelector: () => host, getElementById: () => null };
    Object.assign(scope, { closeVocabularyListPopover: noop, miniAnchor: null, miniEntry: null, miniOnClose: null,
      ladderRefreshing: false, miniDiving: false, clearWordLadder: noop, requestAnimationFrame: fn => fn() });
    scope.window = {};
    scope.sharedStudyActive = () => false;
    scope.loadDeckPlayer = async () => ({ nextNewWord: ids => new Promise(resolve => requests.push({ ids, resolve })) });
    scope.renderTodayWord = pick => tag('div', 'today-dayword', pick.word);
    S.stack = []; S.view = 'search'; S.taken = [];
    D.passages = [];
    const ask = async code => {
      level.choose(code);
      host.dataset.wordsLevel = level.mode + ':' + level.value;
      assert.equal(scope.todayWordOfDay(), null);
      await new Promise(resolve => setImmediate(resolve));
      return requests.at(-1);
    };
    const settle = async (ask, term) => {
      ask.resolve({ term, deck: ask.ids[0] });
      await new Promise(resolve => setImmediate(resolve));
    };
    scope.recordEpoch++;
    const old = await ask('N2');
    const current = await ask('N1');
    await settle(old, '解説');
    assert.equal(host.children.length, 2);
    S.stack.push({ t: 'kanji', id: '学' });
    await settle(current, '学説');
    assert.equal(host.children.length, 2, 'the overlay keeps its exact anchor');
    S.stack.pop();
    scope.removeMini();
    assert.equal(host.children[1].textContent, '学説');
    assert.equal(host.children[2], web);
    assert.equal(documentPort.activeElement, input);
    scope.todayDrawLateWord();
    assert.equal(host.children.length, 3, 'no duplicate');
    host.children[1].remove();
    const departed = await ask('N2');
    scope.recordEpoch++;
    await settle(departed, '解説');
    assert.equal(host.children.length, 2, 'no prior record');
    const away = await ask('N1');
    S.view = 'shelf';
    await settle(away, '学説');
    assert.equal(host.children.length, 2, 'no prior room');
    Object.assign(scope, local);
  }
  // A fresh Reading check borrows a line at the chosen level. A later
  // preference must not retarget either face of a sitting in progress.
  {
    const { planSafeClozePrompt } = await import('../modules/cloze-annotation-guard.mjs');
    const { createPublicExamples } = await import('../modules/public-examples.mjs');
    lift('corridor.js', 'YOMI_RT_LABEL renderProbe');
    lift('modules/dictionary.mjs', 'exampleIdentity exampleOwnRows exampleKanji reviewTokenMatcher findExamples');
    lift('modules/worlds.mjs', 'sentenceDoor');
    let sent;
    Object.assign(scope, { planSafeClozePrompt, learnerSourceLabel: p => p.title, dictionaryRowsForForm: () => [],
      go: node => { sent = node; }, renderSentenceTokens: (line, tokens, options) => { line.request = options; } });
    D.dict = Object.fromEntries(['再会', '明日', '下手', '学校'].map(w => [w, D.dict[w]]));
    D.discoveryArticle = discoveryArticle;
    D.automaticExample = automaticExample;
    const begin = (stop, word) => {
      level.choose(stop);
      scope.startProbe(5);
      const it = S.probe.pool.find(it => it.w === word);
      assert.ok(it);
      S.probe.queue = [it]; // deterministic order within the actual eligible pool
    };
    const show = (revealed = false) => {
      S.probe.revealed = revealed;
      const line = draw(scope.renderProbe).querySelector('.probe-context');
      if (!line) return null;
      const { example, hideReadingAnnotations } = line.request;
      assert.equal(hideReadingAnnotations, !revealed);
      if (revealed) {
        sent = null;
        line.querySelector('.sent-door').click();
        assert.equal(sent.passage, example.passage ?? null);
        assert.equal(sent.start, example.start);
        assert.equal(sent.targetOffset, example.targetOffset);
      } else assert.equal(line.querySelector('.sent-door'), undefined);
      return example;
    };
    D.passages = ['bunki-graded-n5-morning', 'bunki-essay-n1-memory', 'bunki-graded-n5-neighbour'].map(id => {
      const p = articles.find(p => p.id === id);
      return bindArticleBody({ ...p }, JSON.parse(read('data/articles/' + p.file)));
    });
    begin('N1', '再会');
    level.choose('N5');
    for (const revealed of [false, true]) {
      const ex = show(revealed);
      assert.equal(ex.passage, 'bunki-essay-n1-memory');
      assert.equal(ex.start + ex.targetOffset, 143);
    }
    // The core entry here reads したて. The neighbour's sentence reads へた.
    begin('N5', '下手');
    assert.equal(S.probe.queue[0].r, 'したて');
    assert.equal(show(), null);
    assert.equal(show(true), null);
    const pair = [{ s: '明日', b: '明日', c: true, r: 'あす' }, { s: 'も' },
      { s: '明日', b: '明日', c: true, r: 'あした' }, { s: 'と読みます。' }];
    D.passages = [{ id: 'pair', authorLevel: 'N5', tokens: pair }];
    begin('N5', '明日');
    assert.equal(show().targetOffset, 2);
    assert.equal(show(true).targetOffset, 2);
    D.passages[0].authorLevel = 'N1';
    assert.equal(show(), null);
    assert.equal(show(true), null);

    // The first four hits are outside the band, the fifth ungraded.
    // Keep direct calls unscoped and trust a neutral bank only as fallback.
    const school = () => [{ s: '朝、' }, { s: '学校', b: '学校', r: 'がっこう', c: true }, { s: 'へ行く。' }];
    D.passages = ['N1','N1','N1','N1','','N5+'].map((authorLevel, i) =>
      ({ id: 'p' + i, file: i + '.json', authorLevel, tokens: school() }));
    const row = { fit: 'exact', reading: 'がっこう', targetOffset: 1, index: 1, start: 0 };
    const exact = D.passages.map(p => ({ ...row, passage: p.id, tokens: p.tokens }));
    exact.push({ ...row, bank: true, sid: 17, tokens: school() });
    let calls = 0;
    D.exampleDesk = createPublicExamples({
      dictionary: () => ({ r: 'がっこう' }), generation: () => 1, permitted: () => true,
      passage: id => D.passages.find(p => p.id === id), discoverable: () => true,
      openLibrary: async () => ({ createExampleLibrary: () => ({
        resolve: async query => { calls++; assert.equal(query.purpose, 'reading'); return { exact, alternate: [], complete: true }; },
      }) }),
    });
    const match = scope.reviewTokenMatcher('学校', { status: 'available', reading: 'がっこう', head: '学校', source: 'core' });
    begin('N5', '学校');
    assert.equal(show(), null);
    level.choose('N1');
    await D.exampleDesk.ensure('学校', null, match);
    assert.equal(show().passage, 'p5');
    assert.equal(show(true).passage, 'p5');
    assert.equal(scope.findExamples('学校', 1, null, match)[0].passage, 'p0');
    begin('all', '学校');
    assert.equal(show().passage, 'p0');
    scope.meSetGoal({ level: 'N5', month: 6, year: 2027 });
    begin('auto', '学校');
    assert.equal(show().passage, 'p5');
    D.passages[5].authorLevel = '';
    assert.equal(show(true).sid, 17);
    assert.equal(sent.sid, 17);
    assert.equal(calls, 1);
  }
  console.log('Checks passed for homographs, focus, test confirmation, due work and Auto.');
} finally {
  if (previousDocument === undefined) delete globalThis.document;
  else globalThis.document = previousDocument;
}

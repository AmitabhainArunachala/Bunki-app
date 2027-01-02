import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { Script } from 'node:vm';
import { test } from 'vitest';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import { fakeDocument } from './support/fake-dom.mjs';
import { orderNewCardQueue } from '../prototypes/corridor/vendor/shared-study-engine/client/player/intent-journal.mjs';
import {
  projectReadingEncounters,
  projectHistoricalCapturePreview,
} from '../prototypes/corridor/vendor/shared-study-engine/client/player/reading-encounters.mjs';
import {
  renderWordsInboxTabs,
  launchUngradedPracticeOnce,
} from '../prototypes/corridor/modules/word-sheet.mjs';
import * as guide from '../prototypes/corridor/modules/word-guide.mjs';
import { dom, rows } from '../prototypes/corridor/tools/lookup-fixture.mjs';
import { lessonWithdrawals } from '../prototypes/corridor/modules/learning-map.mjs';
import { studyDayKey } from '../prototypes/corridor/modules/study-day.mjs';

const source = (file) => readFileSync(new URL(file, CORRIDOR), 'utf8');
const data = (name) => JSON.parse(source('data/share_alike/' + name + '.json'));
const dict = data('dict').words;
const words = data('words').words;
const examples = [
  ['足; 脚', '足・脚'],
  ['初め; 始め', '初め・始め'],
  ['丸い; 円い', '丸い・円い'],
];
const corridor = source('corridor.js');
const declarations = (file, names) => corridorDeclarations(file, names.trim().split(/\s+/u));
const app = new Script(
  [
    declarations(
      'corridor.js',
      `
    plainRecord nonEmptyString nonBlankMeanings wordSelection NODE_KIND srsKey nodeTitle
    savedAnswerFor wordAnswerIdentity wordCardIdentity wordNodeIdentity wordStudied wordCapturePlan captureStorePatch
    searchIndex JLPT_RANK jlptRank GLOSS_MESSY GLOSS_LEAD KATA_TO_HIRA_OFFSET kataToHira
    buildSearchIndex searchResults renderSearchResults renderLevels recentLookups
    renderWordWeb wwPlate wwReadingDoor WW_W WW_H WW_CX WW_CY removeKept
    TODAY_JA_WORD TODAY_SKY_CAP TODAY_SKY_MISS_DAYS todaySkyPicks todaySky
    readAdapterCatalogEntries buildCorridorCatalog filterPairedWordsNextUpCandidates mountWordsInboxSection
    go enterWord recede back startReview wireWordWebHold
  `,
    ),
    declarations(
      'modules/dictionary.mjs',
      'lookup normalizeGloss hiraToKata dictionarySearchContext',
    ),
    declarations('modules/library.mjs', 'openReferenceEntry'),
    declarations('modules/worlds.mjs', 'wwSlipNode wwLearn wwInkLabel'),
    declarations(
      'modules/drift.mjs',
      'trayLine todayKanji todaySkyWhy todayLearning todayPlaceSky',
    ),
    declarations('modules/learner.mjs', 'meRevoked meCameHome'),
    declarations(
      'modules/word-entry.mjs',
      'keptWordProjection keptStarWhy listReading listGloss listToMarkdown wordPresentationKey roomContextSpread',
    ),
    declarations(
      'modules/study-host.mjs',
      'learningContextRef learningItemNode presentReviewAnswer',
    ),
    // Keep the boot wiring under test. Older builds have no caption binding.
    corridor.match(/^\s*D\.wordCaption\s*=.*$/mu)?.[0] ?? '',
    corridor.slice(
      corridor.indexOf('const PENDING_REVIEW_KEY'),
      corridor.indexOf('function startReview('),
    ),
  ].join('\n'),
);

const noop = () => {};
function session(taken, storage = new Map()) {
  const { doc: document, el } = fakeDocument();
  const S = { taken, srs: {}, stack: [], view: 'tray', navigationReturns: [], lang: 'ja' };
  const context = {
    ...guide,
    D: { dict, words, kanji: {}, sem: {} },
    S,
    document,
    el,
    studyDayKey,
    lessonWithdrawals,
    tx: (_, en) => en,
    owns: Object.hasOwn,
    render: noop,
    localStorage: {
      getItem: (k) => storage.get(k),
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k),
    },
    addEventListener: noop,
    srsCore: {},
    sharedStudyActive: () => false,
    todayQueue: () => ({ order: [...S.taken], ahead: [], held: 0 }),
    readerTicketAttach: noop,
    focusKanjiReadingReview: noop,
    // Let go, enterWord, back and recede own the page stack. Skip animation and focus.
    personalHost: null,
    readerTicket: null,
    pageEpoch: 0,
    ladderOpening: null,
    ladderReturning: null,
    ladderPages: new WeakMap(),
    heroSource: new WeakMap(),
    radicalVisits: { depart: noop },
    worldPickerEls: null,
    sealStrip: null,
    sealPending: null,
    roomTransitionUpdating: true,
    ...Object.fromEntries(
      `
      keyboardActivated readerTicketSheetCandidate rememberScaleEntry keepScroll rememberSheet invokerKey
      wordVoice finishPageTransition layerPathFor scaleNodeBelongs sampleWhere pageCutAllowed removeMini
      readerTicketCommitSheet sampleTransition kanjiCourseReferenceHelp foldWordLadder clearReaderSummons
      returnScroll restoreDialogInvoker readerTicketReturned syncWalkSentinel returnToLivingPlace returnFromNavigation
    `
        .trim()
        .split(/\s+/u)
        .map((name) => [name, noop]),
    ),
  };
  context.window = context;
  app.runInNewContext(context);
  return context;
}

test('the kept star forgets only the withdrawn miss from review or a drill', () => {
  const a = session(['学校', '電話'].map((id) => ({ t: 'word', id, label: id })));
  const key = 'word:学校';
  const other = 'word:電話';
  const t = Date.now() - 100;
  Object.assign(a, {
    TODAY_SKY_MISS_DAYS: 7,
    notYetMarks: () => [{ id: '学校' }],
    todaySkyWhy: (reason, detail) => [reason, detail?.at],
  });
  const why = (id = '学校') => a.keptWordProjection(a.S).find((row) => row.id === id).why;
  a.S.revlog = [
    [t, key, 1],
    [t + 1, other, 1],
  ];
  assert.deepEqual(why(), ['missed', t]);
  a.S.revlog.push([t + 2, key, 0, 0]);
  assert.deepEqual(why(), ['unknown', undefined]);
  assert.deepEqual(why('電話'), ['missed', t + 1]);
  a.S.obslog = [
    [t + 3, 'dojo', key, 1],
    [t + 4, 'dojo', key, 1],
    [t + 5, 'dojo', other, 1],
  ];
  assert.deepEqual(why(), ['missed', t + 4]);
  a.S.obslog.push([t + 6, 'dojo', key, 0]);
  assert.deepEqual(why(), ['missed', t + 3]);
  a.S.obslog.push([t + 7, 'dojo', key, 0]);
  assert.deepEqual(why(), ['unknown', undefined]);
  assert.deepEqual(why('電話'), ['missed', t + 5]);
});

test('lists, Me and sky keep the waiting word without a guessed reading', () => {
  const [id, caption] = examples[0];
  const member = { t: 'word', id, label: id };
  const card = { ...member, readerPending: { s: id, b: id, r: words[id].r } };
  const a = session([card]);
  Object.assign(a, {
    readerSaveEntry: () => null,
    finiteNumber: Number.isFinite,
    dayKey: () => '2026-12-21',
    notYetMarks: () => [],
    keptStarWhy: () => '',
  });
  assert.equal(a.D.wordCaption(card), null);
  assert.equal(a.D.wordCaption(member), null);
  assert.ok(a.listToMarkdown('N5', [member]).endsWith(`- ${id}\n`));
  const [star] = a.keptWordProjection(a.S);
  assert.equal(star.label, id);
  assert.equal(star.reading, '');
  assert.equal(star.status, 'unavailable');
  const key = 'word:' + id;
  a.S.srs[key] = { state: 2 };
  a.S.revlog = [
    [Date.UTC(2025, 5, 1), key, 1, 2],
    [Date.UTC(2025, 5, 3), key, 3, 2],
  ];
  const [home] = a.meCameHome([], [], a.D.wordCaption);
  assert.equal(home.surface, id);
  assert.equal(home.reading, '');
  assert.equal(home.caption, null);
  a.S.taken = [];
  assert.equal(a.D.wordCaption(member).word, caption);
});

test('Recent prints the graded spelling and leaves the choice of entry open', () => {
  const a = session([]);
  const { el, main, go, events } = dom();
  Object.assign(a, {
    setResultCaptions: rows.setResultCaptions,
    PARTICLES: [],
    GRAMMARS: () => [],
    ROMAJI: noop,
    dictionaryInflectionCandidates: () => [],
    requestDictionarySearch: noop,
  });
  const id = '～くらい; ぐらい';
  const [graded] = a.searchResults(id);
  const [school] = a.searchResults('学校');
  assert.equal(graded.id, id);
  const homographs = data('dict-v2/index')
    .entries.filter(([, head]) => head === '生物')
    .map(([seq, w, r, g]) => ({ t: 'word', id: w, w, r, g, seq, reading: r }));
  assert.deepEqual(new Set(homographs.map((hit) => hit.r)), new Set(['せいぶつ', 'なまもの']));
  const wiring = corridor.match(/^setResultCaptions\([\s\S]*?^\}\);/mu);
  assert.ok(wiring);
  new Script(wiring[0]).runInContext(a);
  try {
    function recent(key, hits) {
      a.S.obslog = [[1, 'tap', 'word:' + key, 2]];
      a.searchResults = () => hits;
      const [hit] = a.recentLookups();
      assert.equal(hit.w, key);
      const row = rows.resultRow(el, hit, 'recent', go);
      main.append(row);
      row.click();
      assert.deepEqual(events.pop().node, { t: 'word', id: key });
      return row;
    }
    // Simulate a second result arriving for the graded key, in either rank order.
    const other = { ...homographs[0], id, w: id };
    for (const hits of [[graded, other], [other, graded], homographs]) {
      const key = hits[0].id;
      const row = recent(key, hits);
      assert.equal(
        row.querySelector('.nsr-glyph').textContent,
        key === id ? '～くらい／～ぐらい' : '生物',
      );
      assert.equal(row.querySelector('.nsr-read'), null);
      assert.equal(row.querySelector('.nsr-gloss').textContent, 'Choose an entry');
    }
    assert.equal(
      recent(id, [graded]).querySelector('.nsr-glyph').textContent,
      '～くらい／～ぐらい',
    );
    const plain = recent('学校', [school]);
    assert.equal(plain.querySelector('.nsr-glyph').textContent, '学校');
    assert.equal(plain.querySelector('.nsr-read').textContent, school.r);
  } finally {
    rows.setResultCaptions(null);
  }
});

test('Today prints repeated lookups as words and opens their original entries', () => {
  const a = session([]);
  const opened = [];
  Object.assign(a, {
    todaySkyDeckMisses: () => [],
    notYetMarks: () => [],
    todayStoryWords: () => [],
    nearLevelFirst: (list) => list,
    wordLevelNumber: noop,
    todayDressWord: noop,
    bi: () => true,
    miniAnchor: null,
    openSlip: (node) => opened.push({ ...node }),
  });
  const keys = ['足; 脚', '～くらい; ぐらい', '学校'];
  const taps = (key, gap = 600000) => [
    [1, 'tap', key, 2, 'bank'],
    [1 + gap, 'tap', key, 2, 'bank'],
  ];
  a.S.obslog = [
    ...keys.flatMap((id) => taps('word:' + id)),
    ...taps('word:初め; 始め', 599999),
    ...taps('word:未収録; 語'),
    ...taps('kanji:川; 河'),
  ];
  const hero = a.el('div');
  a.document.body.append(hero);
  hero.append(a.todaySky('', null, null));
  a.todayPlaceSky(hero);
  const stars = hero.querySelectorAll('.today-star').filter((star) => !star.hidden);
  assert.deepEqual(
    stars.map((star) => star.textContent),
    ['足・脚', '～くらい・～ぐらい', '学校'],
  );
  for (const star of stars) {
    assert.equal(star.dataset.why, 'you looked it up twice');
    star.click();
  }
  assert.deepEqual(
    opened,
    keys.map((id) => ({ t: 'word', id })),
  );
  assert.deepEqual(
    stars.map((star) => JSON.parse(star.dataset.depthNode).id),
    keys,
  );
  // The tutor still gets only ordinary words, never a composite key.
  assert.deepEqual(
    Array.from(a.todaySkyPicks('', null, null), (pick) => pick.word),
    ['学校'],
  );
});

test('The word web and removal notice print spellings while their actions keep the keys', async () => {
  const a = session([]);
  const key = '高校; 高等学校';
  const previous = { type: 'word', key: '足; 脚' };
  const centre = { type: 'word', key, glyph: key, reading: dict[key].r };
  const { el } = a;
  let opened, returned, notice, undo, restored;
  Object.assign(a, {
    el: (tag, cls, text) => el(tag, cls ?? '', text),
    warmSealStripFaces: noop,
    wwReady: () => true,
    wwTrail: () => [previous, centre],
    wwDefault: () => centre,
    wwValid: () => true,
    wwMine: noop,
    wwModel: () => ({ centre, nodes: [{ ...previous, from: [], x: 80, y: 80 }] }),
    wwSvg: (tag) => a.el(tag),
    wwDetail: () => a.el('div'),
    wwWatchPassages: noop,
    wwRecentre: (n) => (returned = n),
    bi: () => true,
    wordWeb: {},
    openSlip: (node) => (opened = node),
    keptState: () => 'taken',
    recordEpoch: 1,
    recordWritable: () => true,
    unsaveEverywhere: async () => ({}),
    refreshWordSaveControls: noop,
    refreshSavedCounts: noop,
    saySaveNews: (message, action) => {
      notice = message;
      undo = action[1];
    },
    restoreKept: (_, label) => (restored = label),
  });
  const web = a.renderWordWeb();
  const crumb = web.querySelector('.ww-crumb');
  assert.equal(crumb.textContent, '足・脚');
  assert.equal(crumb.getAttribute('aria-label'), 'Back to 足・脚');
  crumb.click();
  assert.equal(returned, previous);
  assert.equal(web.querySelector('.ww-n-word').textContent, '足・脚');
  assert.equal(web.querySelector('.ww-c-r').textContent, 'こうこう・こうとうがっこう');
  const glyph = web.querySelector('.ww-c-glyph');
  assert.equal(glyph.textContent, '高校・高等学校');
  glyph.dispatch('click', { detail: 0 });
  assert.equal(opened.id, key);
  await a.removeKept(opened, key);
  assert.equal(notice, 'Removed 高校・高等学校');
  undo();
  assert.equal(restored, key);
});

test('Search, saved words and sky show familiar spellings and keep dictionary keys', () => {
  const a = session([]);
  const { S, D, el } = a;
  Object.assign(a, {
    PARTICLES: [],
    GRAMMARS: () => [],
    ROMAJI: noop,
    dictionaryInflectionCandidates: () => [],
    requestDictionarySearch: noop,
    dictionaryRowsForForm: () => [],
    recordViewSurface: noop,
    sameItem: noop,
    depthDot: () => el('i'),
    isLeech: noop,
    srsWhen: noop,
    dayKey: () => '2026-12-21',
    notYetMarks: () => [],
    keptStarWhy: noop,
    note: () => el('span'),
    requestAnimationFrame: noop,
    scrollTo: noop,
    scrollY: 0,
    warmSealStripFaces: noop,
    openAssessmentDoor: noop,
    referenceLibrary: null,
    pendingReferenceCollection: 'jlpt:N5',
  });
  D.referenceExtra = data('reference-extra');
  for (const file of ['reference-core.js', 'reference-ui.js'])
    new Script(source(file)).runInContext(a);
  a.renderLevels(el('main'));
  const library = a.referenceLibrary;

  for (const [id, caption] of examples) {
    const { r, g } = words[id];
    const query = caption.split('・')[1];
    const main = el('main');
    a.renderSearchResults(main, query);
    const hit = main
      .querySelectorAll('.entry-row')
      .find((row) => row.dataset.result === 'word:' + id);
    assert.ok(hit, id);
    assert.equal(hit.querySelector('.row-word').textContent, caption + r);
    hit.click();
    const node = S.stack.at(-1);
    assert.equal(node.t, 'word');
    assert.equal(node.id, id);
    assert.equal(a.nodeTitle(node), id);
    // Copying a single word uses the literal key. Copying a list prints its caption.
    const button = el('button');
    let door;
    a.sealWord = (_, actions) => {
      door = actions;
    };
    a.wireWordWebHold(button, () => node);
    button.dispatch('contextmenu');
    assert.equal(door.copyText, id);
    const patch = a.captureStorePatch(S, node, a.nodeTitle(node));
    assert.ok(Object.hasOwn(patch.deepWords, id));
    Object.assign(S, patch);
    const item = S.taken.at(-1);
    assert.equal(item.id, id);
    assert.equal(item.label, id);
    a.back();

    const before = JSON.stringify(patch);
    const line = a.trayLine(item, new Set(), null);
    assert.equal(line.dataset.keptKey, 'word:' + id);
    assert.equal(line.querySelector('.w').textContent, caption);
    line.click();
    assert.equal(S.stack.at(-1).id, id);
    a.back();
    assert.ok(a.listToMarkdown('N5', [item]).includes(`- ${caption}（${r}） — ${g}\n`));

    // Only a star backed by the bundled entry gets its caption. Private snapshots own their wording.
    const [star] = a.keptWordProjection({ taken: [item] });
    assert.equal(star.id, id);
    assert.equal(star.label, caption);
    assert.deepEqual(JSON.parse(star.key), [id, 'text', null, r, g]);

    library.state.query = query;
    S.navigationReturns = [{ destination: 'levels', stack: [node] }];
    const page = el('main');
    library.render(page);
    assert.equal(page.querySelector('#reference-back').textContent, '← ' + caption);
    S.navigationReturns = [];
    const entry = page
      .querySelectorAll('.reference-entry')
      .find((row) => row.dataset.entryId === id);
    assert.ok(entry, id);
    assert.equal(
      entry.querySelector('.reference-entry-headword').textContent,
      caption.replace('・', '／'),
    );
    assert.ok(entry.querySelector('.reference-entry-saved'));
    entry.click();
    assert.equal(S.stack.at(-1).id, id);
    assert.equal(S.stack.at(-1).reading, r);
    a.back();
    assert.equal(JSON.stringify({ taken: S.taken, deepWords: S.deepWords }), before);
  }
});

test('Back from a word keeps the review side only for the same card', () => {
  const [word, other] = examples.map(([id]) => ({ t: 'word', id, label: id }));
  for (const [revealed, due] of [
    [true, [word, other]],
    [true, [other, word]],
    [false, [other, word]],
    [true, [other]],
  ]) {
    const storage = new Map();
    const first = session([word, other], storage);
    first.startReview();
    const review = first.S.review;
    Object.assign(review, { revealed, promptItemKey: 'word:' + word.id, promptMode: 'word' });
    first.presentReviewAnswer(review);
    first.persistPendingReview();

    // Only the saved bytes survive reload. The due order may change while the word is open.
    const a = session([{ ...word }, { ...other }], storage);
    const { S } = a;
    assert.ok(a.restorePendingReviewOnBoot());
    function checkCard(expected, open) {
      assert.equal(S.view, 'review');
      assert.equal(S.stack.length, 0);
      assert.equal(S.review.queue[S.review.ix].id, expected.id);
      assert.equal(S.review.revealed, open);
      assert.equal(a.presentReviewAnswer(S.review)?.answer.head, open ? expected.id : undefined);
      if (expected === word) assert.equal(S.review.attemptId, review.attemptId);
    }
    checkCard(word, revealed);
    a.go(a.learningItemNode(S.review.queue[S.review.ix]));
    assert.equal(S.stack.at(-1).id, word.id);
    a.back();
    checkCard(word, revealed);
    a.back();
    assert.equal(S.view, 'tray');
    assert.equal(S.review, null);
    a.todayQueue = () => ({ order: due, ahead: [], held: 0 });
    a.startReview();
    if (due.includes(word)) checkCard(word, revealed);
    else checkCard(other, false);
  }
});

for (const [id, printed] of [
  ['～くらい; ぐらい', '～くらい・～ぐらい'],
  ['足; 脚', '足・脚'],
  ['学校', '学校'],
]) {
  test('Words keeps the same card and capture behind the spelling of ' + id, () => {
    const a = session(['電話', id].map((id) => ({ t: 'word', id, label: id })));
    const { document: doc, S } = a;
    const create = doc.createElement;
    doc.createElement = (tag) =>
      Object.defineProperty(create(tag), 'childElementCount', {
        get() {
          return this.children.length;
        },
      });
    doc.createDocumentFragment = () =>
      Object.defineProperty(create('fragment'), 'firstElementChild', {
        get() {
          return this.children[0];
        },
      });
    const taskKey = 'word:' + id;
    const actions = [];
    const bridge = {
      getCatalog: () => a.buildCorridorCatalog(),
      getFsrsProjection: () => null,
      getDraftsWithRecovery: () => [{ draftId: 'd', term: id, taskKey }],
      readCaptures: () => [{ id: 'tap', kind: 'unknown', surface: id, ts: 1 }],
      intentJournal: {
        readProjection: () => ({ pinnedTaskKeys: [taskKey] }),
        isHistoricalPreviewDismissed: () => false,
        readDismissedHistoricalKeys: () => [],
      },
      dispatchIntentAction: (action) => actions.push(action),
    };
    Object.assign(a, {
      studyEngine: { orderNewCardQueue, projectReadingEncounters, projectHistoricalCapturePreview },
      renderWordsInboxTabs,
      launchUngradedPracticeOnce,
      studySurfaceReady: () => true,
      getCorridorStudyBridge: () => bridge,
      dictionaryCardNode: noop,
      dictionaryRowsForForm: () => [],
      showReaderToast: noop,
      wordsPress: (fn) => fn,
      bi: noop,
      flowText: null,
      refreshWordsInboxSlot: () => true,
      go: (node) => actions.push(node),
    });
    const host = doc.body;
    assert.ok(a.mountWordsInboxSection(host));
    const chips = host.querySelectorAll('.ws-queue-chip');
    assert.deepEqual(
      chips.map((chip) => chip.dataset.queueTaskKey),
      [taskKey, 'word:電話'],
    );
    assert.equal(chips[0].dataset.queuePinned, 'true');
    const labels = {
      next: chips[0].textContent,
      met: host.querySelector('.ws-inbox-word').textContent,
    };
    host.querySelector('.ws-inbox-word-btn').click();
    assert.equal(actions.pop().id, id.normalize('NFKC'));
    host.querySelector('[data-inbox-action="practice-once"]').click();
    labels.prompt = host.querySelector('.ws-practice-once-sentence').textContent;
    host.querySelector('[data-practice-once-reveal]').click();
    labels.answer = host.querySelector('.ws-practice-once-word').textContent;
    host.querySelector('[data-practice-once-close]').click();

    // Historical requests are only offered before the word joins the catalog.
    host.replaceChildren();
    S.taken = [];
    S.wordsInboxTab = 'drafts';
    assert.ok(a.mountWordsInboxSection(host));
    labels.card = host.querySelector('.ws-inbox-word').textContent;
    labels.history = host.querySelector('.ws-historical-word').textContent;
    const box = host.querySelector('.ws-historical-check');
    box.checked = true;
    box.dispatch('change');
    host.querySelector('[data-historical-request-selected]').click();
    assert.equal(actions.pop().surface, id.normalize('NFKC'));
    host.querySelector('[data-draft-disposition="save"]').click();
    assert.equal(actions.pop().taskKey, taskKey);
    assert.deepEqual(labels, {
      next: printed,
      met: printed,
      prompt: printed,
      answer: printed,
      card: printed,
      history: printed,
    });
  });
}

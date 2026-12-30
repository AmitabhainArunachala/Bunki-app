/** The review room's card in Node: drawn, turned and touched by the app's own code on the small DOM of fake-dom.mjs.
 * The card, the lock on its sentence, its English, its notes, the look-up words and the fast answers are the authored
 * functions; the sentences come from the shipped example desk and the notes from decks/word-notes.json. What is left out
 * is a double: the schedule, the voice, the record, and the page a look-up word opens (`opened` names the word). */
import { readFileSync } from 'node:fs';
import { setImmediate as tick } from 'node:timers/promises';
import { URL } from 'node:url';
import vm from 'node:vm';
import { corridorDeclarations } from '../corridor-declarations.mjs';
import { quickAnswers } from '../../prototypes/corridor/decks/player/quick-answer.js';
import { planSafeClozePrompt } from '../../prototypes/corridor/modules/cloze-annotation-guard.mjs';
import { createPublicExamples } from '../../prototypes/corridor/modules/public-examples.mjs';
import { fakeDocument } from './fake-dom.mjs';

const CORRIDOR = new URL('../../prototypes/corridor/', import.meta.url);
const read = (path) => readFileSync(new URL(path, CORRIDOR), 'utf8');
const app = read('corridor.js');
const wiring = app.indexOf('quickAnswers(document, {');
const program = new vm.Script(
  [
    corridorDeclarations('corridor.js', [
      'renderReview',
      'cloneClozeSnapshot',
      'articleEnglish',
      'ensureArticleEnglish',
      'enhanceJapaneseProse',
      'reviewTurnedCard',
      'installProseWordRoving',
      'proseWordRovers',
      'jaGroupSegments',
      'jaMendSegments',
      'JA_KANA_WORDS',
      'JA_KANJI',
      'JA_KANA_RUN',
      'JA_COUNTER',
      'JA_OPENS_WORD',
      'JA_CLOSES',
      'READER_KANA',
      'KATA_TO_HIRA_OFFSET',
      'kataToHira',
      'annotationKana',
      'ANNOTATION_DIGITS',
      'PARTICLES',
      'PARTICLE_BY_SURFACE',
      'inflateExampleToken',
    ]),
    corridorDeclarations('modules/dictionary.mjs', [
      'appendJapaneseLookup',
      'japaneseLookupHelpId',
      'japaneseLookupAfter',
      'JAPANESE_LOOKUP_PARTICLES',
      'japaneseLookupParticles',
      'phoneticAnnotationCandidates',
      'phoneticAnnotationRanges',
      'annotationReadsAs',
      'annotationPieceReadings',
      'reviewTokenMatcher',
      'findExamples',
    ]),
    corridorDeclarations('modules/study-host.mjs', [
      'reviewAnswerAvailable',
      'reviewCardBack',
      'presentReviewAnswer',
      'reviewBack',
      'appendReviewEnglish',
      'deckWordNotes',
      'ensureDeckWordNotes',
      'noteLanguage',
      'appendReviewNotes',
      'appendSavedNotes',
    ]),
    corridorDeclarations('modules/word-entry.mjs', ['wordPresentationKey']),
    app.slice(wiring, app.indexOf('\n});', wiring) + 4),
    '({ renderReview, enhanceJapaneseProse, reviewTokenMatcher, inflateExampleToken })',
  ].join('\n'),
  { filename: 'review-card.js' },
);

/** `reps` odd asks the word inside a sentence; `saved` is the sentence the word was saved with; `focus` is the dojo;
 * `articleFile` answers for an article's English file. `kind` is what the card holds: with 'grammar' `word` is the id of a
 * point in `grammars`; with 'sentence' it is the id of a saved sentence, and `context` says where its article has it.
 * `english` is the language of the screen. `archive` reads the archive's list: it gets the page's data. */
export async function reviewCard({
  word,
  reading,
  meanings = ['meaning'],
  reps = 1,
  saved = null,
  passages = [],
  focus = null,
  articleFile = async () => ({ ok: false, status: 404 }),
  kind = 'word',
  grammars = [],
  context = null,
  english = true,
  archive = async () => {},
}) {
  const { doc, el } = fakeDocument();
  const heard = { capture: {}, bubble: {} };
  doc.addEventListener = (type, run, how) =>
    (heard[how === true ? 'capture' : 'bubble'][type] ??= []).push(run);
  doc.defaultView = { getSelection: () => ({ isCollapsed: true }) };
  const item = { t: kind, id: word, label: word };
  const S = {
    view: 'review',
    focus,
    stack: [],
    strokes: null,
    taken: [item],
    srs: { [`${kind}:${word}`]: { reps, state: 2 } },
    review: { queue: [item], ix: 0, revealed: false, history: [], done: {} },
  };
  const D = { passages, dict: {}, kanji: {}, annotationNameReadings: {} };
  const answer = { status: 'available', source: 'core', head: word, reading, seq: null, meanings };
  const answers = [];
  const opened = [];
  let notesArrive;
  const notesOnTheirWay = new Promise((resolve) => (notesArrive = resolve));
  let clock = 0;
  const nothing = () => {};
  const page = vm.createContext({
    S,
    D,
    document: doc,
    window: {},
    NodeFilter: { SHOW_TEXT: 4 },
    el,
    tx: (ja, en) => (english ? en : ja),
    bi: () => english,
    kanjiAnswerAvailable: () => true,
    GRAMMARS: () => grammars,
    ensureArticle: async (p) => p,
    ensureArchiveIndex: () => archive(D),
    sentencePracticeModule: { selectSentencePractice: () => ({ context }) },
    renderSentenceRecallFace: (face) => face.append(el('p', 'sentence-recall-cue', context.quote)),
    fetch: (path) => articleFile(path),
    biLabel: (tag, cls, _ja, en) => el(tag, cls, en),
    srsKey: (kind, id) => `${kind}:${id}`,
    srsCore: { isLearning: () => false, servable: () => true },
    scheduler: {
      repeat: (_card, now) =>
        [0, 1, 2, 3, 4].map(() => ({
          card: { due: new Date(now.getTime() + 864e5), scheduled_days: 1 },
        })),
    },
    fsrsApi: { Rating: { Again: 1, Hard: 2, Good: 3, Easy: 4 } },
    srsCardOf: () => ({}),
    srsSchedulerInstant: (_card, now) => now,
    srsPauseEvery: () => 0,
    reviewNextStep: () => ({ show: 0 }),
    reviewCounts: () => el('p', 'review-counts'),
    recordWritable: () => true,
    finiteNumber: Number.isFinite,
    sharedStudyActive: () => false,
    worldPickerEls: null,
    articleNarration: null,
    voiceLayer: null,
    savedAnswerFor: () => answer,
    exampleIdentity: (id) => ({ forms: new Set([id]) }),
    tokenReading: (token) => token.r,
    takenContext: () => saved,
    takenContextPending: () => false,
    exampleSearchSettled: () => true,
    ensureBankExamples: async () => [],
    planSafeClozePrompt,
    // the sentence's own words are the reader's renderer's; here they stand as it leaves them, the asked one blanked
    renderSentenceTokens: (line, tokens, { hideTarget, matches }) => {
      line.dataset.sentenceTokens = 'true';
      for (const token of tokens)
        line.append(el('span', 'tok', hideTarget && matches(token) ? '＿＿＿' : token.s));
    },
    fetchData: async (path) => {
      await notesOnTheirWay;
      return { ok: true, json: async () => JSON.parse(read(path)) };
    },
    openJapaneseLookup: async (_node, text) => opened.push(text),
    diveFromMini: () => false,
    assessmentReviewContext: () => null,
    reviewVoiceTarget: () => null,
    retireCardSpeech: nothing,
    renderReaderTicket: nothing,
    renderSentenceRecallControls: nothing,
    bindReviewExit: nothing,
    renderReviewUndo: nothing,
    persistPendingReview: nothing,
    appendReviewFrontVoice: nothing,
    appendReviewVoice: nothing,
    appendReviewSentence: nothing,
    renderLearningSource: nothing,
    wireReaderWordMenu: nothing,
    render: nothing,
    admitStandardGrade: async ({ key }) => answers.push(key),
    commitDrillGrade: async ({ key }) => answers.push(key),
    quickAnswers: (target, room) => quickAnswers(target, { ...room, now: () => clock }),
  });
  const run = program.runInContext(page);
  D.exampleDesk = createPublicExamples({
    dictionary: () => ({ r: reading }),
    generation: () => 1,
    permitted: () => true,
    passage: () => null,
    discoverable: () => false,
    hydrate: async () => null,
    openArchive: () => false,
    fetchFile: async (path) => ({ ok: true, text: async () => read(path) }),
    mark: nothing,
    label: () => '',
    creditLabel: () => '',
    inflate: run.inflateExampleToken,
  });
  const matches = run.reviewTokenMatcher(word, answer);
  await D.exampleDesk.ensure(word, null, matches);

  /** what the app's render() does with this room: the card, then the pass that makes its words tappable */
  const draw = () => {
    const main = el('main');
    doc.body.replaceChildren(main);
    run.renderReview(main);
    run.enhanceJapaneseProse(doc.body);
    main.querySelector('.review-face').getBoundingClientRect = () => ({ left: 0, width: 400 });
  };
  const fire = (type, target, x) => {
    let stopped = false;
    const event = {
      type,
      target,
      pointerId: 1,
      isPrimary: true,
      button: 0,
      detail: type === 'click' ? 1 : 0,
      clientX: x,
      clientY: 100,
      preventDefault() {
        this.defaultPrevented = true;
      },
      stopPropagation() {
        stopped = true;
      },
    };
    for (const listen of heard.capture[type] || []) listen(event);
    for (let at = target; at && !stopped; at = at.parentElement)
      for (const listen of at.listeners[type] || []) listen(event);
    if (!stopped) for (const listen of heard.bubble[type] || []) listen(event);
  };
  draw();
  return {
    S,
    answers,
    opened,
    examples: () => D.exampleDesk.find(word, 14, null, matches),
    find: (selector) => doc.querySelector(selector),
    all: (selector) => doc.querySelectorAll(selector),
    turn() {
      S.review.revealed = true;
      draw();
    },
    /** the notes' file answers, after the card is already drawn */
    async notes() {
      notesArrive();
      for (let i = 0; i < 20; i += 1) await tick();
    },
    /** one finger, down at `x` on a card 400 wide and up at `to` */
    touch(node, x, to = x) {
      clock += 5000;
      fire('pointerdown', node, x);
      if (to !== x) fire('pointermove', node, to);
      clock += 80;
      fire('pointerup', node, to);
      fire('click', node, to);
    },
  };
}

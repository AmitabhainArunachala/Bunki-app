/** M2, M3: a review card's front whose sentence has a hole is read whole by its own speaker, with a pause at the hole, and
 * the answer is never spoken. The cards here are the app's own: the real sentence renderer (corridor.js,
 * renderSentenceTokens and renderSentenceRecallFace) and the real cloze guard, over the sentences of bundled articles.
 * No browser and no sound. */
import { readFileSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { fakeDocument } from './support/fake-dom.mjs';
import { voicePage } from './support/voice-layer-page.mjs';
import {
  findNoteOwners,
  planSafeClozePrompt,
} from '../prototypes/corridor/modules/cloze-annotation-guard.mjs';
import { calendarExcerpt } from '../prototypes/corridor/modules/calendar-context.mjs';
import * as calendarDisplay from '../prototypes/corridor/modules/calendar-display.mjs';
import { createRecordings } from '../prototypes/corridor/modules/voice-client.mjs';
import { VOICE_GAIN_DB } from '../prototypes/corridor/modules/voice-level.mjs';
import {
  frontPassagePieces,
  japaneseSentences,
  questionSentences,
  reviewFrontSentences,
  withoutAnswer,
} from '../prototypes/corridor/modules/voice-layer.mjs';

const { doc, html, el } = fakeDocument();
const D = { passages: [], dict: {}, kanji: {}, annotationNameReadings: {}, exampleDesk: null };
const S = {
  view: 'review',
  dials: { furigana: 2, kanji: 0 },
  srs: {},
  taken: [],
  sentencePractice: { responses: [] },
};
let practice = null;
const card = vm.runInNewContext(
  [
    corridorDeclarations('corridor.js', [
      'KATA_TO_HIRA_OFFSET',
      'kataToHira',
      'annotationKana',
      'ANNOTATION_DIGITS',
      'READER_KANA',
      'GODAN_ROW',
      'LEMMA_ONBIN',
      'LEMMA_NIDAN',
      'calendarPlanForSentence',
      'renderSentenceTokens',
      'renderSentenceRecallFace',
    ]),
    corridorDeclarations('modules/dictionary.mjs', [
      'annotationPieceReadings',
      'annotationReadsAs',
      'phoneticAnnotationCandidates',
      'phoneticAnnotationRanges',
      'phoneticAnnotationIndices',
      'reviewTokenMatcher',
      'tokenReading',
      'lemmaTakesForm',
      'lemmaReading',
    ]),
    '({ renderSentenceTokens, renderSentenceRecallFace, reviewTokenMatcher, tokenReading })',
  ].join('\n'),
  {
    ...calendarDisplay,
    calendarExcerpt,
    D,
    S,
    Intl,
    document: doc,
    el,
    tx: (ja, en) => en,
    markTeFormAuxiliaries() {},
    markSenseContext() {},
    sentenceSource: () => null,
    dictionaryRowsForForm: () => [],
    exampleIdentity: (id) => ({ forms: [id] }),
    displayPairs: (token) => [{ t: token.s, r: token.r }],
    // the furigana dial at "always": every printed reading stands above its word, and none may be heard
    wordRow: (pairs) =>
      html('span', {}, ...pairs.map(({ t, r }) => html('ruby', {}, t, html('rt', {}, r || '')))),
    wireReaderWordMenu() {},
    installProseWordRoving() {},
    ensureArchiveIndex: async () => {},
    planSafeClozePrompt,
    findNoteOwners,
    srsKey: (kind, id) => `${kind}:${id}`,
    assessmentCardAssistance: () => null,
    sentencePracticeModule: { selectSentencePractice: () => practice },
  },
);

const ARTICLES = new URL('../prototypes/corridor/data/articles/', import.meta.url);
const HAN = /[\p{Script=Han}々〆ヶ]/u;
const letters = (text) => text.replace(/[^\p{L}\p{N}ー]/gu, '');
/** What the face prints, without the readings above its words, and with its holes gone. */
const printedOf = (node) => {
  if (node.nodeType === 3) return node.nodeValue;
  if (node.tagName === 'RT') return '';
  return node.childNodes.map(printedOf).join('');
};
function* sentences() {
  const files = readdirSync(ARTICLES).filter((name) => name.endsWith('.json'));
  for (const name of files.filter((_, at) => at % 7 === 0)) {
    const { tokens } = JSON.parse(readFileSync(new URL(name, ARTICLES), 'utf8'));
    let row = [];
    let taken = 0;
    for (const token of tokens || []) {
      row.push(token);
      if (!/[。！？]/u.test(token.s || '')) continue;
      if (row.length > 3 && row.length < 80 && taken < 12) {
        taken += 1;
        yield { name, tokens: row };
      }
      row = [];
    }
  }
}
/** The runs of the printed face a voice can say: one with only a number in it (9＿＿＿) has no Japanese to read. */
const voiced = (printed) =>
  printed
    .split(/＿+/u)
    .filter((run) => /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u.test(run))
    .join('');
const questionFace = (line) =>
  html('div', { class: 'review-face', 'data-card-face': 'question', 'data-voice-card': '7' }, line);

describe('a word asked inside its sentence', () => {
  it('over the bundled articles: the whole printed front is read, and never the word', () => {
    let cards = 0;
    let repeats = 0;
    for (const { name, tokens } of sentences()) {
      const words = new Map();
      for (const token of tokens)
        if (token.c && token.b && token.r && HAN.test(token.b)) words.set(token.b, token);
      for (const [word, token] of [...words].slice(0, 6)) {
        const reading = card.tokenReading(token);
        if (!reading) continue;
        const matches = card.reviewTokenMatcher(word, { status: 'available', head: word, reading });
        const line = el('p', 'review-cloze');
        card.renderSentenceTokens(line, tokens, {
          targetId: word,
          matches,
          hideTarget: true,
          answerReadings: [reading],
          contextId: 'bank',
        });
        questionFace(line);
        const said = reviewFrontSentences(line, word).map((one) => one.text);
        if (line.dataset.clozeWithheld === '1') {
          expect(said).toEqual([]);
          continue;
        }
        const where = `${name} · ${word}: ${said.join(' | ')}`;
        const printed = printedOf(line);
        expect(printed, where).toContain('＿＿＿');
        for (const one of said) expect(one.includes(word), where).toBe(false);
        // nothing joins the two sides of the hole into words the page does not print
        if (!/[A-Za-zＡ-Ｚａ-ｚ]/u.test(printed) && !line.querySelector('.phonetic-annotation'))
          for (const one of said)
            expect(printed.replace(/\s/gu, ''), where).toContain(one.replace(/\s/gu, ''));
        if (printed.includes(word)) repeats += 1;
        else if (
          !/[A-Za-zＡ-Ｚａ-ｚ]/u.test(printed) &&
          !line.querySelector('.phonetic-annotation')
        )
          expect(letters(said.join('')), where).toBe(letters(voiced(printed)));
        cards += 1;
      }
    }
    expect(cards).toBeGreaterThan(1000);
    expect(repeats).toBeGreaterThan(0);
  }, 60000);

  it('the word standing elsewhere in the sentence is a pause too, and so is a longer word that holds it', () => {
    expect(withoutAnswer('雨の日は大雨に注意する。', '雨').split('\uE000')).toEqual([
      '',
      'の日は',
      'に注意する。',
    ]);
    // one or two kana are part of too many other words to look for; a longer kana word is looked for
    expect(withoutAnswer('することにした。', 'する')).toBe('することにした。');
    expect(withoutAnswer('急になぞかけを始めた。', 'なぞかけ').split('\uE000')).toEqual([
      '急に',
      'を始めた。',
    ]);
  });
});

describe('a sentence card', () => {
  const face = (plan, revealed = false) => {
    practice = { plan };
    const node = html('div', { class: 'review-face', 'data-voice-card': '7' });
    card.renderSentenceRecallFace(node, { revealed, queue: [], ix: 0 }, { t: 'sentence', id: 'x' });
    if (!revealed) node.dataset.cardFace = 'question';
    return node.querySelector('p.sentence-recall-cue');
  };
  const says = (line, asked) => reviewFrontSentences(line, asked).map((one) => one.text);
  const text = '昨日は大雨だった。雨の音で目が覚めた。今日も雨だ。';

  it('a hidden phrase: a pause where it was, and wherever the sentence would say it again', () => {
    const start = text.indexOf('雨の音');
    const line = face({ kind: 'phrase', origin: { text, start, end: start + 1 } });
    expect(says(line, '雨')).toEqual([
      '昨日は',
      'だった。',
      'の音で目が覚めた。',
      '今日も',
      'だ。',
    ]);
  });

  it('its speaker stands there before the card is first seen', async () => {
    const page = await voicePage({ askedAnswer: () => '雨' });
    page.view = 'review';
    page.show(page.html('p', {}, 'Today'));
    const start = text.indexOf('雨の音');
    const line = page.html(
      'p',
      { class: 'review-cloze sentence-recall-cue' },
      text.slice(0, start),
    );
    line.append(page.html('span', { class: 'sentence-gap' }, '＿＿＿'), text.slice(start + 1));
    page.put(
      page.html(
        'div',
        { class: 'review-face', 'data-card-face': 'question', 'data-voice-card': '7' },
        line,
      ),
    );
    expect(page.marks()).toEqual(['review-front-passage']);
  });

  it('a printed word whose reading is asked is never said: not itself, not again, not inside another word', () => {
    const start = text.indexOf('雨の音');
    const line = face({
      kind: 'kanji-reading',
      origin: { text, start, end: start + 1 },
      readingCue: { token: { s: '雨', r: 'あめ' } },
    });
    expect(printedOf(line)).toContain('雨');
    // the app may not know what is asked (an old card): the printed word itself is enough
    for (const asked of ['雨', ''])
      expect(says(line, asked).join('')).toBe('昨日はだった。の音で目が覚めた。今日もだ。');
  });

  it('a word that shares a kanji with the asked reading is a pause as well', () => {
    const sentence = '図書館の近くに図書室がある。';
    const line = face({
      kind: 'kanji-reading',
      origin: { text: sentence, start: 0, end: 3 },
      readingCue: { token: { s: '図書館', r: 'としょかん' } },
    });
    expect(says(line, '図書館')).toEqual(['の近くに', 'がある。']);
  });

  it('once the answer is shown this speaker says nothing: the answer side has its own', () => {
    const line = face({ kind: 'phrase', origin: { text, start: 0, end: 2 } }, true);
    expect(says(line, '昨日')).toEqual([]);
  });
});

describe('the control on the face', () => {
  const cloze = () =>
    questionFace(
      html(
        'p',
        { class: 'review-cloze' },
        '昨日は',
        '＿＿＿',
        html('span', { class: 'phonetic-annotation' }, '（あめ）'),
        'が降った。',
        html('span', { class: 'tok' }, '家', html('span', { class: 'tok-en' }, 'house 家')),
        'にいた。',
      ),
    );

  it('one speaker, always there, reads the face with a pause at the hole; its key says nothing either', async () => {
    const page = await voicePage({ askedAnswer: () => '雨' });
    page.view = 'review';
    page.show(cloze());
    page.api.mount(page.doc);
    expect(page.marks()).toEqual(['review-front-passage']);
    expect(page.reads).toEqual([]);
    page.mark('review-front-passage').click();
    expect(page.reads).toHaveLength(1);
    expect(page.now().texts).toEqual(['昨日は', 'が降った。', '家にいた。']);
    expect(page.now().press).toBe(true);
    expect(page.now().gapMs).toBeGreaterThan(0);
    expect(page.now().voiceKey).not.toMatch(/雨|あめ/u);
    // a second press stops it
    page.mark('review-front-passage').click();
    expect(page.now()).toBe(null);
    // and a selection on the face gets no Listen button
    expect(page.selection().context().onQuestion(page.doc.querySelector('.review-cloze'))).toBe(
      true,
    );
  });

  it('no speaker on a withheld sentence, on a face with no hole, or on the answer side', async () => {
    const page = await voicePage({ askedAnswer: () => '雨' });
    const withheld = cloze();
    withheld.querySelector('p').dataset.clozeWithheld = '1';
    page.show(withheld);
    expect(page.marks()).toEqual([]);
    page.show(questionFace(html('p', { class: 'review-cloze' }, '昨日は家にいた。')));
    expect(page.marks()).toEqual([]);
    const answer = cloze();
    answer.dataset.cardFace = 'answer';
    page.show(answer);
    expect(page.marks()).toEqual([]);
  });

  it('a kanji with several readings: one speaker on both sides says every one of them', async () => {
    const page = await voicePage();
    const face = (side, says) => {
      const front = html('div', { class: 'review-front' }, '生');
      if (says) front.dataset.kanjiSay = says;
      const one = html('div', { class: 'review-face' }, front);
      one.dataset.cardFace = side;
      return one;
    };
    for (const side of ['question', 'answer']) {
      page.show(face(side, 'セイ・ショウ・い.きる・-う・い.きる'));
      expect(page.marks()).toEqual(['review-kanji']);
      page.mark('review-kanji').click();
      expect(page.now().texts).toEqual(['セイ', 'ショウ', 'いきる', 'う']);
      expect(page.now().voiceKey).toBe('word:生');
      expect(page.now().press).toBe(true);
      page.mark('review-kanji').click();
      expect(page.now()).toBe(null);
    }
    page.show(face('question', ''));
    expect(page.marks()).toEqual([]);
  });

  it('a kanji recorded in one breath: that recording first, then each other reading that can be heard here', async () => {
    // rows of the app's own list: 七 has its joined readings and なな by itself, 万 only バン、マン
    const rows =
      '\n七|なな|\n七|シチ、ななつ|シチ、七つ\n七|シチ、ななつ、なの|シチ、七つ、なの\n万|まん|\n万|バン、マン|=';
    const recordings = createRecordings(
      { schemaVersion: 1, rows, voices: Object.keys(VOICE_GAIN_DB), model: 'm' },
      'https://bunki.test/map.json',
    );
    for (const [kanji, says, makesNew, heard] of [
      ['七', 'シチ・なな・なな.つ・なの', false, ['シチ、ななつ、なの', 'なな']],
      ['七', 'シチ・なな・なな.つ・なの', true, ['シチ、ななつ、なの', 'なな']],
      ['万', 'マン・バン・よろず', false, ['バン、マン']],
      ['万', 'マン・バン・よろず', true, ['バン、マン', 'よろず']],
    ]) {
      const page = await voicePage({}, { recordings, makesNew });
      const front = html('div', { class: 'review-front', 'data-kanji-say': says }, kanji);
      page.show(html('div', { class: 'review-face', 'data-card-face': 'question' }, front));
      page.mark('review-kanji').click();
      expect(page.now().texts, `${kanji}, new clips: ${makesNew}`).toEqual(heard);
    }
  });

  it('the app names the hidden word only while it is hidden', () => {
    const ask = vm.runInNewContext(
      corridorDeclarations('corridor.js', ['reviewAskedAnswer']) + ';reviewAskedAnswer',
      {
        S,
        sentencePracticeModule: {
          selectSentencePractice: () => ({
            plan: { origin: { text: '雨の音', start: 0, end: 1 } },
          }),
        },
      },
    );
    for (const item of [
      { t: 'word', id: '1', label: '雨' },
      { t: 'sentence', id: 'x' },
    ]) {
      S.review = { queue: [item], ix: 0, revealed: false };
      expect(ask()).toBe('雨');
      S.review.revealed = true;
      expect(ask()).toBe('');
    }
    S.review = null;
    expect(ask()).toBe('');
  });
});

// The rule that reads a context card's question face (voice-layer.mjs, context-front) leaves the hidden word out, on every
// card of the deck. scripts/ci/voice-context.node.mjs presses the controls themselves.
describe('a context card’s question face', () => {
  it('all 323 cards: the paragraph in two runs, cut at the gap, without the word that sizes it', () => {
    const deck = JSON.parse(
      readFileSync(
        new URL('../prototypes/corridor/decks/context-dense/deck.json', import.meta.url),
        'utf8',
      ),
    );
    for (const one of deck.cards) {
      const text = one.sentences.join('');
      const at = text.indexOf(one.target);
      const front = html(
        'p',
        { class: 'cd-front' },
        text.slice(0, at),
        html(
          'span',
          { class: 'cd-gap' },
          html('span', { class: 'cd-sizer', 'aria-hidden': 'true' }, one.target),
          html('span', { class: 'cd-footnote' }, `${[...one.target].length}字`),
        ),
        text.slice(at + one.target.length),
      );
      html('div', { class: 'cd-sheet', 'data-card-face': 'question' }, front);
      const pieces = frontPassagePieces(front);
      expect(pieces).toEqual(
        [text.slice(0, at), text.slice(at + one.target.length)].filter((piece) => piece.trim()),
      );
      expect(pieces.join('\n')).not.toContain(one.target);
    }
    expect(deck.cards).toHaveLength(323);
  });
});

// A test question that comes back in Review, drawn by the app's own view (assessment-question-view.mjs) from the bundled
// tests: both sides speak, and the front never says what is asked.
describe('a test question that comes back as a card', () => {
  const FORMS = new URL('../prototypes/corridor/data/assessment/forms/', import.meta.url);
  const forms = readdirSync(FORMS).map((name) =>
    JSON.parse(readFileSync(new URL(name, FORMS), 'utf8')),
  );
  const questions = [
    ...new Map(forms.flatMap((form) => form.items.map((item) => [item.sha256, { form, item }]))),
  ].map(([, one]) => one);
  const of = (task) => questions.find((one) => one.item.task === task);
  const textsOf = ({ form, item }) =>
    item.passages.map((ref) => form.passages.find((one) => one.id === ref.id).text);
  const rightOf = ({ item }) =>
    item.response.options.find((one) => one.id === item.response.answerOptionId).text;
  const plain = (text) => letters(text.normalize('NFKC'));
  const said = (face) =>
    questionSentences(face.querySelector('.assessment-question-prompt')).map((one) => one.text);
  /** One side of the card as renderReview puts it on the page: `english` for the screen's words in English. The plan is
   * taken as it stands: its check needs the built record module (verify-assessment-question-view.mjs runs that). */
  const drawn = [
    corridorDeclarations('assessment-question-practice.mjs', ['questionReviewFace']),
    corridorDeclarations('assessment-question-view.mjs', [
      'element',
      'button',
      'createAssessmentQuestionView',
    ]),
    'createAssessmentQuestionView',
  ].join('\n');
  function side({ form, item }, { revealed = false, english = true, page = { doc, html } } = {}) {
    const create = vm.runInNewContext(drawn, {
      document: Object.assign(page.doc, { addEventListener() {} }),
      window: { addEventListener() {} },
      performance: { now: () => 0 },
      copy: (value) => JSON.parse(JSON.stringify(value)),
      parseAssessmentQuestionPlan: (plan) => plan,
    });
    const passages = item.passages.map((ref) => form.passages.find((one) => one.id === ref.id));
    const face = page.html('div', { class: 'review-face', 'data-voice-card': item.id });
    if (!revealed) face.dataset.cardFace = 'question';
    const surface = page.html('section', { class: 'assessment-question-surface' });
    face.append(surface);
    create({
      plan: { id: 'plan', title: form.title, item, passages, media: [], presentation: null },
      current: () => true,
      tx: (ja, en) => (english ? en : ja),
    }).mount(surface, { revealed, onSkip() {}, onSubmit() {} });
    return face;
  }

  it('the reading of a word is asked: the front says its sentence with a pause there, never the word', () => {
    expect(said(side(of('kanji-reading')))).toEqual([
      '規制が',
      'されたことで、新しい事業に参入する企業が増えた。',
    ]);
    const all = questions.filter((one) => one.item.task === 'kanji-reading');
    expect(all.length).toBeGreaterThan(100);
    for (const one of all) {
      const word = /【([^】\s]+)】/u.exec(one.item.prompt)[1];
      const heard = said(side(one)).join('\n');
      expect(heard, one.item.prompt).not.toBe('');
      for (const kanji of word.match(new RegExp(HAN, 'gu')) || [])
        expect(heard, one.item.prompt).not.toContain(kanji);
      expect(heard, one.item.prompt).not.toContain(rightOf(one));
    }
  });

  it('a word is missing: the gap stays a gap on the front, and nothing the front does not print is said', () => {
    expect(said(side(of('contextual-expression')))).toEqual([
      '新しい市長は、前任者の方針を大きく',
      '財政の立て直しを最優先にした。',
    ]);
    expect(said(side(of('sentence-composition')))).toEqual([
      'この町の祭りには、地元の住民',
      '多くの観光客が集まる。',
    ]);
    for (const one of questions) {
      const printed = [...textsOf(one), one.item.prompt].map(plain).join('');
      const heard = said(side(one));
      expect(heard.length, one.item.prompt).toBeGreaterThan(0);
      for (const line of heard) expect(printed, one.item.prompt).toContain(plain(line));
      if (one.item.task === 'text-grammar')
        expect(heard.slice(0, -1).join('')).not.toMatch(/（[0-9０-９]）/u);
    }
  });

  it('the back says the whole side: texts, question, the right answer in its place and the explanation', () => {
    expect(said(side(of('contextual-expression'), { revealed: true }))).toEqual([
      '新しい市長は、前任者の方針を大きく覆し、財政の立て直しを最優先にした。',
      '「方針を覆す」で、それまでの方針をすっかり変えるという意味になる。',
    ]);
    expect(said(side(of('sentence-composition'), { revealed: true })).slice(0, 3)).toEqual([
      'この町の祭りには、地元の住民',
      'から',
      '多くの観光客が集まる。',
    ]);
    expect(said(side(of('kanji-reading'), { revealed: true })).slice(0, 2)).toEqual([
      '規制が緩和されたことで、新しい事業に参入する企業が増えた。',
      'かんわ',
    ]);
    for (const one of questions) {
      const heard = plain(said(side(one, { revealed: true })).join(''));
      const gap =
        one.item.task === 'text-grammar' ? /（[0-9０-９\s\u3000]*）/u : /（[\s\u3000]*）|[＿★]+/u;
      const body = one.item.prompt.split('\n').at(-1);
      const whole = [
        ...textsOf(one).flatMap((text) => text.split('\n')),
        body,
        one.item.rationale.split('\n')[0],
      ];
      for (const piece of whole.flatMap((line) => line.split(gap)))
        expect(heard, one.item.prompt).toContain(plain(piece));
      expect(heard, one.item.prompt).toContain(plain(rightOf(one)));
    }
  });

  it('an answer too short to be said alone is said with the explanation', () => {
    const bare = questions.filter((one) => !japaneseSentences(rightOf(one)).length);
    expect(new Set(bare.map(rightOf))).toEqual(new Set(['ＡとＤ', '③', 'Ｃ']));
    for (const one of bare) {
      const first = one.item.rationale.split('\n')[0];
      expect(said(side(one, { revealed: true })).at(-1)).toBe(`${rightOf(one)}。${first}`);
      expect(said(side(one)).join('')).not.toContain(first);
    }
  });

  it.each([
    ['in English', true],
    ['in Japanese', false],
  ])('one speaker on each side, the screen %s; its key gives nothing away', async (_, english) => {
    const page = await voicePage();
    page.view = 'review';
    for (const task of new Set(questions.map((one) => one.item.task)))
      for (const revealed of [false, true]) {
        const one = of(task);
        const face = side(one, { revealed, english, page });
        page.show(face);
        page.api.mount(page.doc);
        expect(page.marks(), task).toEqual(['review-question']);
        page.mark('review-question').click();
        expect(page.now().texts, task).toEqual(said(side(one, { revealed })));
        expect(page.now().press).toBe(true);
        expect(page.now().voiceKey).toMatch(/^word:card\./u);
        page.mark('review-question').click();
        expect(page.now()).toBe(null);
      }
  });

  it.each([
    ['front', false],
    ['back', true],
  ])('the %s has its speaker before it is first seen', async (_, revealed) => {
    const page = await voicePage();
    page.view = 'review';
    page.show(page.html('p', {}, 'Today'));
    page.put(side(questions[0], { revealed, page }));
    expect(page.marks()).toEqual(['review-question']);
    const speaker = page.mark('review-question');
    page.settle();
    expect(page.marks()).toEqual(['review-question']);
    expect(page.mark('review-question')).toBe(speaker);
  });

  it('nothing of the right answer stands on the front, not even for the speaker', () => {
    const one = of('contextual-expression');
    const surface = side(one).querySelector('.assessment-question-surface');
    expect(surface.dataset).toEqual({
      questionPlan: 'plan',
      questionTask: 'contextual-expression',
    });
    expect(
      side(one, { revealed: true }).querySelector('.assessment-question-surface').dataset
        .questionAnswer,
    ).toBe('覆し');
  });

  it('a question whose test is gone has no speaker', async () => {
    const page = await voicePage();
    const face = page.html('div', { class: 'review-face', 'data-card-face': 'question' });
    const draw = vm.runInNewContext(
      corridorDeclarations('corridor.js', ['renderAssessmentQuestionRecall']) +
        ';renderAssessmentQuestionRecall',
      {
        S: { view: 'review' },
        recordEpoch: 1,
        assessmentQuestionModule: null,
        assessmentQuestionError: () => 'This question is not on this device.',
        el: page.el,
        tx: (ja, en) => en,
      },
    );
    draw(face, {}, { t: 'question', id: 'gone' });
    page.show(face);
    expect(face.textContent).toContain('not on this device');
    expect(page.marks()).toEqual([]);
  });
});

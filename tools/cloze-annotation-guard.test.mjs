import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { URL } from 'node:url';
import vm from 'node:vm';

import { corridorDeclarations } from './corridor-declarations.mjs';
import {
  buildSafeLearnParts,
  compareKana,
  findNoteOwners,
  planCloze,
  planSafeClozePrompt,
} from '../prototypes/corridor/modules/cloze-annotation-guard.mjs';
import { passageSentences } from '../prototypes/corridor/modules/voice-layer.mjs';
import { calendarExcerpt } from '../prototypes/corridor/modules/calendar-context.mjs';
import {
  calendarMember,
  calendarPress,
  calendarSlots,
  calendarView,
} from '../prototypes/corridor/modules/calendar-display.mjs';

// The joined sentence renderer plans the reader's calendar hints (calendarPlanForSentence, from the second encounter).
const calendar = { calendarExcerpt, calendarMember, calendarPress, calendarSlots, calendarView };

const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const renderCells = (cells) =>
  cells?.flatMap((cell) => cell.map((piece) => (piece === null ? '＿＿＿' : piece))).join('') ??
  null;

function createFakeDom() {
  class FakeNode {
    constructor(text = '', nodeType = 1, className = '') {
      this.text = text;
      this.nodeType = nodeType;
      this.children = [];
      this.dataset = {};
      this.className = className;
      this.tagName = nodeType === 1 ? 'SPAN' : '#text';
      this.hidden = false;
      this.classList = { contains: (name) => this.className.split(/\s+/u).includes(name) };
    }

    get childNodes() {
      return this.children;
    }

    get nodeValue() {
      return this.text;
    }

    getAttribute() {
      return null;
    }

    closest() {
      return null;
    }

    matches(selector) {
      return selector
        .split(',')
        .map((s) => s.trim())
        .some((s) => s.startsWith('.') && this.classList.contains(s.slice(1)));
    }

    append(...nodes) {
      for (const node of nodes) {
        this.children.push(typeof node === 'string' ? new FakeNode(node, 3) : node);
      }
    }

    addEventListener() {}

    replaceChild(next, previous) {
      const index = this.children.indexOf(previous);
      if (index >= 0) this.children[index] = next;
    }

    get lastChild() {
      return this.children.at(-1) || null;
    }

    get textContent() {
      return this.text + this.children.map((child) => child.textContent).join('');
    }
  }
  return FakeNode;
}

function loadWiredCorridor(tokens, extraDict = {}) {
  const FakeNode = createFakeDom();
  const source = [
    corridorDeclarations('corridor.js', [
      'KATA_TO_HIRA_OFFSET',
      'kataToHira',
      'annotationKana',
      'ANNOTATION_DIGITS',
      'READER_KANA',
      'savedAnswerFor',
      'wordSelection',
      'plainRecord',
      'nonEmptyString',
      'calendarPlanForSentence',
      'renderSentenceTokens',
      'learnStageFace',
    ]),
    corridorDeclarations('modules/dictionary.mjs', [
      'annotationPieceReadings',
      'annotationReadsAs',
      'phoneticAnnotationCandidates',
      'phoneticAnnotationRanges',
      'phoneticAnnotationIndices',
      'reviewTokenMatcher',
      'tokenReading',
    ]),
    corridorDeclarations('modules/word-entry.mjs', ['takenContext']),
    'const nonBlankMeanings = (list) => (Array.isArray(list) ? list.map((x) => String(x || "").trim()).filter(Boolean) : []);',
  ].join('\n');
  const D = {
    passages: [{ id: 'synthetic', tokens }],
    dict: extraDict,
    kanji: {},
    annotationNameReadings: {},
  };
  const S = { view: 'dojo', dials: { furigana: 0 }, taken: [], deepWords: {} };
  const context = {
    ...calendar,
    D,
    S,
    Intl,
    owns: Object.hasOwn,
    document: { createTextNode: (text) => new FakeNode(text, 3) },
    el: (_tag, className, text) => new FakeNode(text || '', 1, className || ''),
    markTeFormAuxiliaries: () => {},
    markSenseContext: () => {},
    sentenceSource: () => null,
    displayPairs: (token) => [{ t: token.s }],
    wordRow: (pairs) => new FakeNode(pairs.map((pair) => pair.t).join(''), 3),
    wireReaderWordMenu: () => {},
    installProseWordRoving: () => {},
    ensureArchiveIndex: async () => {},
    ensureArticle: async () => {},
    learnerSourceLabel: (passage) => passage.id,
    window: { __CORRIDOR_STANDALONE__: true },
    planSafeClozePrompt,
    buildSafeLearnParts,
    findNoteOwners,
    render: () => {},
  };
  vm.runInNewContext(source, context);
  return { context, FakeNode, S };
}

test('planCloze enforces strict WITHHOLD on crossing closing delimiters, bare delimiters, and split surrogates', () => {
  // Closing-delimiter crossing leaks must withhold.
  assert.equal(planCloze(['A', '(a', ')B'], [true, false, true], [[0, 1, 4]]), null);
  assert.equal(planCloze(['A', '(a', ')B'], [false, false, true], [[0, 1, 4]]), null);
  assert.equal(planCloze(['A', '(a)B'], [false, true], [[0, 1, 4]]), null);
  assert.equal(planCloze(['A(a)B'], [true], [[0, 1, 4]]), null);

  // Bare opening/closing delimiter masks must withhold (never produce zero-gap prompts).
  assert.equal(planCloze(['A', '(', 'a', ')'], [false, true, false, false], [[0, 1, 4]]), null);
  assert.equal(planCloze(['A', '(', 'a', ')'], [false, false, false, true], [[0, 1, 4]]), null);

  // Split Unicode surrogate pairs must withhold.
  assert.equal(planCloze(['\uD83D', '\uDE00'], [true, false], []), null);

  // Sparse arrays must withhold.
  const sparse = ['A', 'B'];
  delete sparse[1];
  assert.equal(planCloze(sparse, [true, false], []), null);
});

test('planCloze has zero crossing leaks and zero gapless prompts across exhaustive cut/mask/note matrix', () => {
  const cases = [
    ['A(a)', [[0, 1, 4]]],
    ['A(a)B', [[0, 1, 4]]],
    ['AB(ab)C', [[0, 2, 6]]],
    ['A（a）B', [[0, 1, 4]]],
    [
      'A(a)B(b)',
      [
        [0, 1, 4],
        [4, 5, 8],
      ],
    ],
    ['XAB(ab)Y', [[1, 3, 7]]],
    ['A(a(b))C', [[0, 1, 7]]],
    ['A(ab)B', [[0, 1, 5]]],
  ];
  let total = 0;
  for (const [text, rawNotes] of cases) {
    const n = text.length;
    for (let cutBits = 0; cutBits < 1 << (n - 1); cutBits++) {
      const surfaces = [];
      const starts = new Set([0]);
      let prev = 0;
      for (let i = 1; i < n; i++) {
        if (cutBits & (1 << (i - 1))) {
          surfaces.push(text.slice(prev, i));
          prev = i;
          starts.add(i);
        }
      }
      surfaces.push(text.slice(prev));
      const notes = rawNotes.filter(([st]) => starts.has(st));
      if (!notes.length) continue;
      const k = surfaces.length;
      for (let maskBits = 1; maskBits < 1 << k; maskBits++) {
        const masked = Array.from({ length: k }, (_, i) => Boolean(maskBits & (1 << i)));
        total++;
        const plan = planCloze(surfaces, masked, notes);
        if (plan === null) continue;
        assert.ok(plan.flat().includes(null), `Gapless plan for ${text}`);
        for (let i = 0; i < k; i++) {
          if (!masked[i]) continue;
          for (const piece of plan[i]) {
            assert.ok(
              piece === null || /^[()（）]$/u.test(piece),
              `Masked token ${i} leaked "${piece}" in ${text}`,
            );
          }
        }
      }
    }
  }
  assert.ok(total > 10000);
});

test('planSafeClozePrompt suppresses compound/split-stem notes while preserving M19 and non-reading asides', () => {
  // Compound owner (窒息死（ちっそくし）): hides target and suppresses full owned reading note.
  const compound = [
    { s: '窒息', b: '窒息', r: 'ちっそく', c: true },
    { s: '死', b: '死', r: 'し', c: true },
    { s: '（', b: '（', r: '', c: false },
    { s: 'ちっ', b: 'ちっ', r: '', c: false },
    { s: 'そくし', b: 'そくし', r: '', c: false },
    { s: '）', b: '）', r: '', c: false },
    { s: 'だった。', b: 'だった。', r: '', c: false },
  ];
  const compPlan = planSafeClozePrompt(
    compound,
    [true, false, false, false, false, false, false],
    ['ちっそく'],
  );
  assert.equal(compPlan.safe, true);
  assert.equal(renderCells(compPlan.cells), '＿＿＿死だった。');

  // Split stem (聞 / く / （きく）): suppresses note cleanly.
  const splitStem = [
    { s: '聞', b: '聞く', r: 'き', c: true },
    { s: 'く', b: '聞く', r: 'く', c: false },
    { s: '（', b: '（', r: '', c: false },
    { s: 'きく', b: 'きく', r: '', c: false },
    { s: '）', b: '）', r: '', c: false },
  ];
  const stemPlan = planSafeClozePrompt(splitStem, [true, false, false, false, false], ['き']);
  assert.equal(stemPlan.safe, true);
  assert.equal(renderCells(stemPlan.cells), '＿＿＿く');

  // Original M19 inside-annotation target preserved.
  const m19 = [
    { s: '学校', b: '学校', r: 'がっこう', c: true },
    { s: '（', b: '（', r: '', c: false },
    { s: 'がっこう', b: 'がっこう', r: 'がっこう', c: true },
    { s: '）', b: '）', r: '', c: false },
  ];
  const m19Plan = planSafeClozePrompt(m19, [false, false, true, false], ['がっこう']);
  assert.equal(m19Plan.safe, true);
  assert.equal(renderCells(m19Plan.cells), '学校（＿＿＿）');

  // Mixed round bracket owned by target (炬燵（こたつ、火燵、火踏子）): suppresses entire owned bracket cleanly.
  const mixedOwned = [
    { s: '冬に', b: '冬', r: 'ふゆ', c: true },
    { s: '炬燵', b: '炬燵', r: 'こたつ', c: true },
    { s: '（こたつ、火燵、火踏子）', b: '（', r: '', c: false },
    { s: 'を出す。', b: '出す', r: '', c: false },
  ];
  const mixedPlan = planSafeClozePrompt(mixedOwned, [false, true, false, false], ['こたつ']);
  assert.equal(mixedPlan.safe, true);
  assert.equal(renderCells(mixedPlan.cells), '冬に＿＿＿を出す。');

  // Legitimate non-reading aside stays visible.
  const aside = [
    { s: '会議', b: '会議', r: 'かいぎ', c: true },
    { s: '（', b: '（', r: '', c: false },
    { s: '東京', b: '東京', r: 'とうきょう', c: true },
    { s: '）', b: '）', r: '', c: false },
    { s: 'を開く。', b: '開く', r: '', c: false },
  ];
  const asidePlan = planSafeClozePrompt(aside, [true, false, false, false, false], ['かいぎ']);
  assert.equal(asidePlan.safe, true);
  assert.equal(renderCells(asidePlan.cells), '＿＿＿（東京）を開く。');
});

test('planSafeClozePrompt withholds all defensive leak patterns without mutating original strings', () => {
  const mustWithhold = [
    [
      'invisible ZWSP inside reading',
      [{ s: '新聞', r: 'しんぶん' }, { s: '（しん\u200bぶん）' }],
      ['しんぶん'],
    ],
    [
      'soft hyphen inside reading',
      [{ s: '新聞', r: 'しんぶん' }, { s: '（しん\u00adぶん）' }],
      ['しんぶん'],
    ],
    [
      'inner comma inside reading',
      [{ s: '新聞', r: 'しんぶん' }, { s: '（しん、ぶん）' }],
      ['しんぶん'],
    ],
    [
      'vertical bar inside reading',
      [{ s: '新聞', r: 'しんぶん' }, { s: '（しん｜ぶん）' }],
      ['しんぶん'],
    ],
    ['iteration mark ゞ inside reading', [{ s: '続', r: 'つづ' }, { s: '（つゞ）' }], ['つづ']],
    [
      'half-width corner brackets',
      [{ s: '東京', r: 'とうきょう' }, { s: '｢とうきょう｣' }],
      ['とうきょう'],
    ],
    [
      'half-width quote with kanji',
      [{ s: '東京', r: 'とうきょう' }, { s: '｢読みはとうきょうです｣' }],
      ['とうきょう'],
    ],
    [
      'lenticular bracket with equals 2-kana',
      [{ s: '海', r: 'うみ' }, { s: '【うみ=sea】' }],
      ['うみ'],
    ],
    ['lenticular bracket with equals 1-kana', [{ s: '木', r: 'き' }, { s: '【き=tree】' }], ['き']],
    [
      'combining dakuten in lenticular',
      [{ s: '新聞', r: 'しんぶん' }, { s: '【しんふ\u3099ん】' }],
      ['しんぶん'],
    ],
    [
      'reading after label inside lenticular (1-kana)',
      [{ s: '木', r: 'き' }, { s: '【読みはきです】' }, { s: 'を' }],
      ['き'],
    ],
    [
      'variation selector U+FE0F inside reading',
      [{ s: '新聞', r: 'しんぶん' }, { s: '（しん\uFE0Fぶん）' }, { s: 'を' }],
      ['しんぶん'],
    ],
    [
      'combining grapheme joiner U+034F inside reading',
      [{ s: '新聞', r: 'しんぶん' }, { s: '（しん\u034Fぶん）' }, { s: 'を' }],
      ['しんぶん'],
    ],
    [
      'digit compound reading bracket',
      [
        { s: '2026', r: '' },
        { s: '年', r: 'ねん' },
        { s: '大会', r: 'たいかい' },
        { s: '（2026ねんたいかい）', r: '' },
      ],
      ['ねん'],
    ],
    [
      'asymmetric long vowel ー leak',
      [{ s: '東京', r: 'とうきょう' }, { s: '【トーキョー】' }],
      ['とうきょう'],
    ],
    ['hidden unread kanji near kana note', [{ s: '難読', r: '' }, { s: '（なんどく）' }], []],
    [
      'unbracketed equals reading marker (2-kana)',
      [{ s: '新聞', r: 'しんぶん' }, { s: '＝読みはしんぶんです。' }],
      ['しんぶん'],
    ],
    [
      'unbracketed equals reading marker (1-kana)',
      [{ s: '木', r: 'き' }, { s: '＝読みはきです。' }],
      ['き'],
    ],
    [
      'unbracketed colon reading marker (1-kana)',
      [{ s: '木', r: 'き' }, { s: '：読みはきです。' }],
      ['き'],
    ],
    [
      'white lenticular bracket reading marker',
      [{ s: '木', r: 'き' }, { s: '〖読みはきです〗は太い。' }],
      ['き'],
    ],
    ['curly quote reading marker', [{ s: '木', r: 'き' }, { s: '“読みはきです”は太い。' }], ['き']],
    [
      'long quote (>16 chars) with explicit reading marker',
      [{ s: '木', r: 'き' }, { s: '「これは小学校で学ぶ漢字で読みはきです」だ。' }],
      ['き'],
    ],
    [
      'contiguous kana segments after label with comma',
      [{ s: '新聞', r: 'しんぶん' }, { s: '（音読み：しん、ぶん）を読む。' }],
      ['しんぶん'],
    ],
    [
      'contiguous kana segments after label with slash',
      [{ s: '新聞', r: 'しんぶん' }, { s: '【音読み：しん／ぶん】を読む。' }],
      ['しんぶん'],
    ],
    ['unbracketed equals bare kana + copula', [{ s: '木', r: 'き' }, { s: '＝きです。' }], ['き']],
    [
      'unbracketed equals reading marker + split kana',
      [{ s: '新聞', r: 'しんぶん' }, { s: '＝音読みはしん、ぶんです。' }],
      ['しんぶん'],
    ],
    [
      'trailing reading verb と読む in long quote',
      [{ s: '新聞', r: 'しんぶん' }, { s: '「この漢字は昔からしんぶんと読むのだ」' }],
      ['しんぶん'],
    ],
    [
      'word starting with は after 読みは (花/はな)',
      [{ s: '花', r: 'はな' }, { s: '：読みははなです。' }],
      ['はな'],
    ],
    [
      'ZWSP inside reading marker word',
      [{ s: '木', r: 'き' }, { s: '：読\u200Bみはきです。' }],
      ['き'],
    ],
  ];
  for (const [label, tokens, answers] of mustWithhold) {
    const mask = tokens.map((_t, i) => (label.includes('digit') ? i === 1 : i === 0));
    const snapshot = tokens.map((t) => t.s);
    const plan = planSafeClozePrompt(tokens, mask, answers);
    const probePlan = planSafeClozePrompt(tokens, mask, answers, { blankTarget: false });
    assert.equal(
      plan.withhold,
      true,
      `Expected WITHHOLD for ${label}, got ${renderCells(plan.cells)}`,
    );
    assert.equal(probePlan.withhold, true, `Expected reading-probe WITHHOLD for ${label}`);
    assert.equal(plan.cells, null);
    assert.deepEqual(
      tokens.map((t) => t.s),
      snapshot,
      `Original text must never mutate (${label})`,
    );
    assert.equal(
      buildSafeLearnParts(tokens, mask, answers),
      null,
      `Learn must also withhold (${label})`,
    );
  }

  // Ordinary prose controls: never blanket-match 1-kana readings inside unrelated prose or verb stems.
  const mustAllow = [
    [
      'ordinary verb stem 読み始めた',
      [{ s: '木', b: '木', r: 'き' }, { s: 'の下で本を読み始めた。' }],
      ['き'],
      '＿＿＿の下で本を読み始めた。',
    ],
    [
      'ordinary verb stem 読みきった',
      [{ s: '木', b: '木', r: 'き' }, { s: 'の下で手紙を読みきった。' }],
      ['き'],
      '＿＿＿の下で手紙を読みきった。',
    ],
    [
      'ordinary prose after colon',
      [{ s: '木', b: '木', r: 'き' }, { s: '：きれいな森だ。' }],
      ['き'],
      '＿＿＿：きれいな森だ。',
    ],
    [
      'ordinary parenthetical with kanji',
      [{ s: '木', b: '木', r: 'き' }, { s: 'に近づき（気がつけば）顔を上げた。' }],
      ['き'],
      '＿＿＿に近づき（気がつけば）顔を上げた。',
    ],
    [
      'long dialogue (>16 chars) without reading marker',
      [{ s: '木', b: '木', r: 'き' }, { s: '「きのう、森の奥で大きな声を聞いた。」と言った。' }],
      ['き'],
      '＿＿＿「きのう、森の奥で大きな声を聞いた。」と言った。',
    ],
    [
      'long quote (>16 chars) with 読み方 + きれい',
      [
        { s: '木', b: '木', r: 'き' },
        { s: 'の前で「あの人の読み方がとてもきれいだと思う」と言った。' },
      ],
      ['き'],
      '＿＿＿の前で「あの人の読み方がとてもきれいだと思う」と言った。',
    ],
  ];
  for (const [label, tokens, answers, expected] of mustAllow) {
    const plan = planSafeClozePrompt(tokens, [true, false], answers);
    const probePlan = planSafeClozePrompt(tokens, [true, false], answers, { blankTarget: false });
    assert.equal(plan.withhold, false, `Unexpected WITHHOLD for ${label}`);
    assert.equal(probePlan.withhold, false, `Unexpected reading-probe WITHHOLD for ${label}`);
    assert.equal(renderCells(plan.cells), expected);
  }
});

test('wired corridor.js Review, Learn, reading probe, and voice-layer guard all enforce Q10 consistently', () => {
  // 1. Compound owner context: both Review front and Learn suppress the owned reading; back stays byte-identical.
  const compoundTokens = [
    { s: '原因は', b: '原因', r: 'げんいん', c: true },
    { s: '窒息', b: '窒息', r: 'ちっそく', c: true },
    { s: '死', b: '死', r: 'し', c: true },
    { s: '（', b: '（', r: '', c: false },
    { s: 'ちっ', b: 'ちっ', r: '', c: false },
    { s: 'そくし', b: 'そくし', r: '', c: false },
    { s: '）', b: '）', r: '', c: false },
    { s: 'だった。', b: 'だ', r: '', c: false },
  ];
  const { context, FakeNode, S } = loadWiredCorridor(compoundTokens);
  const item = {
    t: 'word',
    id: '窒息',
    label: '窒息',
    ctx: { p: 'synthetic', i: 1, scope: 'sent' },
  };
  S.taken = [item];
  S.deepWords = { 窒息: { r: 'ちっそく', m: ['suffocation'] } };
  const answer = context.savedAnswerFor(item, S);
  const matches = context.reviewTokenMatcher('窒息', answer);
  const cloze = context.takenContext(item, matches);

  const front = new FakeNode('', 1, 'review-cloze');
  const back = new FakeNode('', 1, 'review-cloze reveal r-0');
  context.renderSentenceTokens(front, cloze.tokens, {
    targetId: '窒息',
    matches,
    hideTarget: true,
    answerReadings: [answer.reading],
    contextId: 'synthetic',
    start: cloze.start,
  });
  context.renderSentenceTokens(back, cloze.tokens, {
    targetId: '窒息',
    matches,
    hideTarget: false,
    answerReadings: [answer.reading],
    contextId: 'synthetic',
    start: cloze.start,
  });
  assert.equal(front.textContent, '原因は＿＿＿死だった。');
  assert.equal(compareKana(front.textContent).includes('ちっそく'), false);
  assert.equal(back.textContent, compoundTokens.map((t) => t.s).join(''));

  const learn = context.learnStageFace([item]);
  const learnText = learn.parts.map((p) => p.text + (p.at === -1 ? '' : '＿＿＿')).join('');
  assert.equal(learnText, '原因は＿＿＿死だった。');
  assert.equal(compareKana(learnText).includes('ちっそく'), false);

  // Reading probe (hideReadingAnnotations: true) keeps kanji visible but suppresses reading annotation.
  const probe = new FakeNode('', 1, 'probe-context');
  context.renderSentenceTokens(probe, cloze.tokens, {
    targetId: '窒息',
    matches,
    hideReadingAnnotations: true,
    answerReadings: [answer.reading],
    contextId: 'synthetic',
    start: cloze.start,
  });
  assert.equal(probe.textContent, '原因は窒息死だった。');

  // 2. Ambiguous leak context (digit-compound reading bracket): Review marks clozeWithheld=1 & appends no text; Learn falls back to bare word; voice-layer skips speech.
  const leakyTokens = [
    { s: '2026', b: '2026', r: '', c: false },
    { s: '年', b: '年', r: 'ねん', c: true },
    { s: '大会', b: '大会', r: 'たいかい', c: true },
    { s: '（2026ねんたいかい）', b: '（', r: '', c: false },
    { s: 'が開かれる。', b: '開く', r: '', c: false },
  ];
  const wired2 = loadWiredCorridor(leakyTokens);
  const item2 = { t: 'word', id: '年', label: '年', ctx: { p: 'synthetic', i: 1, scope: 'sent' } };
  wired2.S.taken = [item2];
  wired2.S.deepWords = { 年: { r: 'ねん', m: ['year'] } };
  const ans2 = wired2.context.savedAnswerFor(item2, wired2.S);
  const match2 = wired2.context.reviewTokenMatcher('年', ans2);
  const cloze2 = wired2.context.takenContext(item2, match2);

  const front2 = new wired2.FakeNode('', 1, 'review-cloze');
  wired2.context.renderSentenceTokens(front2, cloze2.tokens, {
    targetId: '年',
    matches: match2,
    hideTarget: true,
    answerReadings: [ans2.reading],
    contextId: 'synthetic',
    start: cloze2.start,
  });
  assert.equal(front2.dataset.clozeWithheld, '1');
  assert.equal(front2.textContent, '');
  assert.deepEqual(passageSentences(front2), []);

  const learn2 = wired2.context.learnStageFace([item2]);
  assert.equal(learn2.parts, undefined);
  assert.equal(learn2.label, '年');

  // 3. Reading probe printed in kana ({ s: 'がっこう', b: '学校', r: 'がっこう', c: true }) and lookup variant lacking exact b must withhold.
  const kanaProbeTokens = [
    { s: 'がっこう', b: '学校', r: 'がっこう', c: true },
    { s: 'へ行く。', b: '行く', r: 'いく', c: false },
  ];
  const kanaProbePlan = planSafeClozePrompt(kanaProbeTokens, [true, false], ['がっこう'], {
    blankTarget: false,
  });
  assert.equal(kanaProbePlan.withhold, true, 'reading probe printing target in kana must withhold');
  const kanaProbeNode = new FakeNode('', 1, 'probe-context');
  context.renderSentenceTokens(kanaProbeNode, kanaProbeTokens, {
    targetId: '学校',
    hideReadingAnnotations: true,
    answerReadings: ['がっこう'],
  });
  assert.equal(kanaProbeNode.dataset.clozeWithheld, '1');
  assert.equal(kanaProbeNode.textContent, '');

  // Lookup variant without exact b: matching via surface keeps safe kanji and suppresses owned reading, while unmatched/kana-only variant withholds.
  const noBaseSafe = [
    { s: '学校', r: 'がっこう', c: true },
    { s: '（がっこう）', r: '', c: false },
    { s: 'へ行く。', r: '', c: false },
  ];
  const noBaseProbeNode = new FakeNode('', 1, 'probe-context');
  context.renderSentenceTokens(noBaseProbeNode, noBaseSafe, {
    targetId: '学校',
    hideReadingAnnotations: true,
    answerReadings: ['がっこう'],
  });
  assert.equal(noBaseProbeNode.dataset.clozeWithheld, undefined);
  assert.equal(noBaseProbeNode.textContent, '学校へ行く。');

  const unmatchedVariant = [
    { s: '子ども', r: 'こども', c: true },
    { s: '（こども）', r: '', c: false },
    { s: 'が遊ぶ。', r: '', c: false },
  ];
  const unmatchedProbePlan = planSafeClozePrompt(
    unmatchedVariant,
    [false, false, false],
    ['こども'],
    { blankTarget: false },
  );
  assert.equal(
    unmatchedProbePlan.withhold,
    true,
    'zero matched targets in reading probe must withhold',
  );

  // 4. Odd repetition fallback in corridor.js: when takenContext is unsafe and findExamples provides a safe cloze,
  // clozeWithheld must reset to false so first draw and subsequent redraw both render the safe cloze consistently.
  const corridorSrc = readFileSync(
    new URL('../prototypes/corridor/corridor.js', import.meta.url),
    'utf8',
  );
  assert.match(
    corridorSrc,
    /if \(!cloze && inSentence\) \{\s*cloze = findExamples\(item\.id, 4, null, matches\)\.find\(safeCloze\) \|\| null;\s*if \(cloze\) clozeWithheld = false;\s*\}/u,
  );
  assert.match(
    corridorSrc,
    /if \(!rv\.revealed && !safeCloze\(cloze\)\) \{\s*clozeWithheld = true;\s*cloze = null;\s*\}/u,
  );
});

test('a one-word heading still shows its original sentence and English on the answer', async () => {
  const { reviewCard } = await import('./support/review-card.mjs');
  const word = { s: '助け', b: '助け', r: 'たすけ', c: true };
  const period = { s: '。', b: '。', r: '' };
  const tokens = [word, period];
  for (const reps of [1, 2]) {
    const card = await reviewCard({
      word: word.b,
      reading: word.r,
      reps,
      passages: [{ id: 'rain', file: 'rain.json', tokens, english: [[0, 2, 'Help.']] }],
      saved: { passage: 'rain', start: 0, tokens },
    });
    assert.equal(card.find('.review-front')?.textContent, word.s);
    assert.ok(!card.find('.review-cloze'));
    card.turn();
    assert.equal(card.find('.review-cloze')?.textContent, '助け。');
    assert.equal(card.find('.review-english')?.textContent, 'Help.');
  }
});

test('a clue must survive hiding repeated words and their reading notes', () => {
  const title = { s: '学校', b: '学校', r: 'がっこう', c: true };
  const plain = (s) => ({ s, c: false });
  const matches = (token) => token.b === title.b;
  for (const tokens of [
    [title],
    [title, plain('。')],
    [title, plain('、'), title],
    [title, plain('（がっこう）'), plain('！')],
  ]) {
    const plan = planSafeClozePrompt(tokens, matches, [title.r]);
    assert.equal(plan.withhold, true);
    assert.equal(plan.cells, null);
    assert.equal(plan.printWord, true);
    assert.equal(buildSafeLearnParts(tokens, matches, [title.r]), null);
  }
  for (const clue of ['へ', '駅', '３', 'A']) {
    const plan = planSafeClozePrompt([title, plain(clue)], matches, [title.r]);
    assert.equal(plan.withhold, false);
    assert.equal(renderCells(plan.cells), '＿＿＿' + clue);
  }
  const probe = planSafeClozePrompt([title], matches, [title.r], { blankTarget: false });
  assert.equal(probe.withhold, false);
  assert.equal(renderCells(probe.cells), title.s);
  const unsafe = planSafeClozePrompt([title, plain('（がっこう')], matches, [title.r]);
  assert.equal(unsafe.withhold, true);
  assert.notEqual(unsafe.printWord, true);
  // A selected question and its masked text have separate responsibilities.
  const mask = { requireClue: false };
  const name = [title, plain('（がっこう）'), plain('。')];
  assert.equal(renderCells(planSafeClozePrompt(name, matches, [title.r], mask).cells), '＿＿＿。');
  assert.equal(planSafeClozePrompt(name, matches, [title.r]).printWord, true);
  assert.equal(
    planSafeClozePrompt([title, plain('（がっこう')], matches, [title.r], mask).withhold,
    true,
  );
});

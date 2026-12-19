import assert from 'node:assert/strict';
import process from 'node:process';
import vm from 'node:vm';

import { corridorDeclarations } from './corridor-declarations.mjs';
import { planSafeClozePrompt } from '../prototypes/corridor/modules/cloze-annotation-guard.mjs';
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

function runCase({
  base = '学校',
  head = 'がっこう',
  target = 'がっこう',
  i = 2,
  reveal = false,
  trailing = '',
}) {
  class FakeNode {
    constructor(text = '', nodeType = 1) {
      this.text = text;
      this.nodeType = nodeType;
      this.children = [];
      this.dataset = {};
      this.className = '';
      this.classList = { contains: (name) => this.className.split(/\s+/u).includes(name) };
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

  const source = [
    corridorDeclarations('corridor.js', [
      'KATA_TO_HIRA_OFFSET',
      'kataToHira',
      'annotationKana',
      'ANNOTATION_DIGITS',
      'READER_KANA',
      'calendarPlanForSentence',
      'renderSentenceTokens',
    ]),
    corridorDeclarations('modules/dictionary.mjs', [
      'annotationPieceReadings',
      'annotationReadsAs',
      'phoneticAnnotationCandidates',
      'phoneticAnnotationRanges',
      'phoneticAnnotationIndices',
      'reviewTokenMatcher',
    ]),
    corridorDeclarations('modules/word-entry.mjs', ['takenContext']),
  ].join('\n');
  const tokens = [
    { s: base, b: base, r: 'がっこう', c: true },
    { s: '（', b: '（', r: '', c: false },
    { s: 'がっこう', b: 'がっこう', r: 'がっこう', c: true },
    { s: '）' + trailing, b: '）', r: '', c: false },
  ];
  const D = {
    passages: [{ id: 'synthetic', tokens }],
    dict: { 学校: { r: 'がっこう' } },
    kanji: {},
    annotationNameReadings: {},
  };
  const context = {
    ...calendar,
    D,
    Intl,
    document: { createTextNode: (text) => new FakeNode(text, 3) },
    S: { view: 'review', dials: { furigana: 0 } },
    el: (_tag, className, text) => {
      const node = new FakeNode(text || '');
      node.className = className || '';
      return node;
    },
    markTeFormAuxiliaries: () => {},
    markSenseContext: () => {},
    sentenceSource: () => null,
    displayPairs: (token) => [{ t: token.s }],
    wordRow: (pairs) => new FakeNode(pairs.map((pair) => pair.t).join(''), 3),
    wireReaderWordMenu: () => {},
    installProseWordRoving: () => {},
    tokenReading: (token) => token.r,
    ensureArchiveIndex: async () => {},
    ensureArticle: async () => {},
    learnerSourceLabel: (passage) => passage.id,
    window: { __CORRIDOR_STANDALONE__: true },
    planSafeClozePrompt,
    render: () => {},
  };
  vm.runInNewContext(source, context);

  assert.deepEqual([...context.phoneticAnnotationIndices(tokens)], [1, 2, 3]);
  const answer = {
    status: 'available',
    reading: 'がっこう',
    head,
    source: 'saved-legacy',
    seq: null,
  };
  const matches = context.reviewTokenMatcher(target, answer);
  const item = { t: 'word', id: target, ctx: { p: 'synthetic', i, scope: 'sent' } };
  const cloze = context.takenContext(item, matches);
  assert(cloze);
  const line = new FakeNode();
  line.className = reveal ? 'review-cloze reveal r-0' : 'review-cloze';
  context.renderSentenceTokens(line, cloze.tokens, {
    targetId: target,
    matches,
    hideTarget: !reveal,
    contextId: 'bank',
    start: cloze.start,
  });
  return line.textContent;
}
const hiddenBase = { target: '学校', head: '学校', i: 0 };
const both = { ...hiddenBase, head: 'がっこう' };
test('an annotation that is itself the hidden target is a single blank', () => {
  assert.equal(runCase({}), '学校（＿＿＿）');
});
test('a hidden base suppresses the reading, preserving punctuation after the parenthesis', () => {
  assert.equal(runCase({ ...hiddenBase, trailing: '。' }), '＿＿＿。');
});
test('base and reading both match, still exactly one blank with no leaked reading', () => {
  assert.equal(runCase({ ...both, trailing: '。' }), '＿＿＿。');
});
test('an explicitly revealed card may show its annotation and subsequent punctuation', () => {
  assert.equal(runCase({ ...hiddenBase, reveal: true, trailing: '。' }), '学校（がっこう）。');
});
test('a revealed annotation-target card retains the complete reading', () => {
  assert.equal(runCase({ reveal: true }), '学校（がっこう）');
});

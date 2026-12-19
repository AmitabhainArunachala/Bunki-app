import assert from 'node:assert/strict';
import process from 'node:process';
import vm from 'node:vm';

import { corridorDeclarations } from './corridor-declarations.mjs';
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

test(
  'an unrevealed cloze blanks its answer even inside a phonetic annotation',
  { timeout: 60_000 },
  () => {
    class FakeNode {
      constructor(text = '', nodeType = 1) {
        this.text = text;
        this.nodeType = nodeType;
        this.children = [];
        this.dataset = {};
        this.className = '';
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
      { s: '学校', b: '学校', r: 'がっこう', c: true },
      { s: '（', b: '（', r: '', c: false },
      { s: 'がっこう', b: 'がっこう', r: 'がっこう', c: true },
      { s: '）', b: '）', r: '', c: false },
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
      render: () => {},
    };
    vm.runInNewContext(source, context);

    assert.deepEqual([...context.phoneticAnnotationIndices(tokens)], [1, 2, 3]);
    const answer = {
      status: 'available',
      reading: 'がっこう',
      head: 'がっこう',
      source: 'saved-legacy',
      seq: null,
    };
    const matches = context.reviewTokenMatcher('がっこう', answer);
    const item = { t: 'word', id: 'がっこう', ctx: { p: 'synthetic', i: 2, scope: 'sent' } };
    const cloze = context.takenContext(item, matches);
    assert(cloze, 'The synthetic saved context must resolve');
    assert.deepEqual(
      Array.from(cloze.tokens, (token) => matches(token)),
      [false, false, true, false],
    );

    const line = new FakeNode();
    context.renderSentenceTokens(line, cloze.tokens, {
      targetId: item.id,
      matches,
      hideTarget: true,
      contextId: 'bank',
      start: cloze.start,
    });
    const blankCount = line.textContent.split('＿＿＿').length - 1;
    assert.equal(
      blankCount,
      1,
      `The learner must see a blank, not the raw answer: ${line.textContent}`,
    );
    assert.equal(line.textContent, '学校（＿＿＿）');
  },
);

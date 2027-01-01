import { setImmediate as tick } from 'node:timers/promises';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { test } from 'vitest';
import { corridorDeclarations, noReaderJoins, READER_CUT } from './corridor-declarations.mjs';
import {
  directKureRequest,
  entryFacts,
  guidePhrasePattern,
  guidePhraseTokens,
  rowMeansEntry,
  sentenceExpression,
  sentencePartNote,
  sentenceParticleUse,
  sharedWordRegister,
  wordSenseRef,
} from '../prototypes/corridor/modules/word-guide.mjs';
import { calendarExcerpt } from '../prototypes/corridor/modules/calendar-context.mjs';
import {
  calendarMember,
  calendarPress,
  calendarSlots,
  calendarView,
} from '../prototypes/corridor/modules/calendar-display.mjs';

// The joined sentence renderer plans the reader's calendar hints (calendarPlanForSentence, from the second encounter).
const calendar = { calendarExcerpt, calendarMember, calendarPress, calendarSlots, calendarView };

const render = READER_CUT + corridorDeclarations('modules/worlds.mjs', ['renderSentenceWords']);
const grammar = vm.runInNewContext(corridorDeclarations('corridor.js', ['GRAMMAR']) + ';GRAMMAR');

// A sentence is a detour, never an answer. Exercise real dialog keys, Back
// resolution and grade shortcuts across a complete replacement of the card.
const reviewReturnFns =
  corridorDeclarations('corridor.js', [
    'invokerKey',
    'restoreDialogInvoker',
    'reviewKeys',
    'appendReviewSentence',
  ]) +
  '\n' +
  corridorDeclarations('modules/worlds.mjs', ['sentenceDoor']);
function reviewWalk() {
  const body = {},
    frames = [],
    grades = [],
    visits = [],
    S = { view: 'review', stack: [], review: { ix: 0, revealed: true } };
  const document = {
    body,
    activeElement: body,
    querySelectorAll: () => document.lines,
    querySelector: (s) => (s.includes('grade-row') ? { click: () => grades.push(s) } : null),
  };
  const ctx = {
    document,
    S,
    worldPickerEls: null,
    tx: (ja, en) => en,
    go: (node, opts) => visits.push({ node, opts }),
    requestAnimationFrame: (f) => frames.push(f),
    focusProseWord: (b) => b?.focus(),
    el: () => ({
      className: 'sent-door',
      setAttribute() {},
      addEventListener(k, f) {
        if (k === 'click') this.click = () => f({ stopPropagation() {} });
      },
    }),
  };
  vm.runInNewContext(reviewReturnFns, ctx);
  function paint({
    extra = '約束を守る。',
    card = '守る',
    order = false,
    ix = 0,
    origin = 44,
  } = {}) {
    const lines = [];
    function build(text, role, start) {
      const parts = [],
        line = {
          role,
          parts,
          append(b) {
            parts.push(b);
          },
          querySelectorAll: (s) => parts.filter((b) => s.includes('.' + b.className)),
          querySelector: (s) => line.querySelectorAll(s)[0],
        };
      const ex = { tokens: [...text].map((s) => ({ s, b: s })), start, passage: 'test' };
      line.append({ className: 'sentence-tok' });
      line.append({ className: 'sentence-tok' });
      ctx.appendReviewSentence(line, ex, { t: 'word', id: card }, 1, ix);
      for (const part of parts)
        Object.assign(part, {
          focus() {
            document.activeElement = part;
          },
          matches: (s) => s.includes('.' + part.className),
          closest: (s) =>
            /review-(cloze|example)/.test(s) ? line : s.includes('button') ? part : null,
        });
      return line;
    }
    const main = build('約束は守る。', 'review-cloze', origin),
      first = build('体を守る。', 'review-example', 3),
      last = build(extra, 'review-example', 91);
    lines.push(main, ...(order ? [last, first] : [first, last]));
    document.lines = lines;
    return { main, first, last };
  }
  function back(old) {
    S.dialogInvoker = ctx.invokerKey(old);
    document.activeElement = body;
    ctx.restoreDialogInvoker();
    return () => {
      while (frames.length) frames.shift()();
      return document.activeElement;
    };
  }
  function key(k) {
    ctx.reviewKeys({ key: k, target: document.activeElement, preventDefault() {} });
  }
  return { body, document, grades, visits, S, paint, back, key };
}

test('Back from the revealed cloze cannot turn a second Enter into Good', () => {
  const a = reviewWalk(),
    old = a.paint().main.parts[2],
    next = a.paint().main.parts[2];
  assert(a.back(old)() === next);
  a.key('Enter');
  assert.equal(a.grades.length, 0);
});
test('Explicit click invoker even when native click leaves focus on body', () => {
  const a = reviewWalk(),
    door = a.paint().main.parts[2];
  door.click();
  assert.equal(a.visits[0].node.start, 44);
  assert.equal(a.visits[0].node.targetOffset, 1);
  assert(a.visits[0].opts?.invoker === door);
});
test('Return to the extra sentence by identity after reorder', () => {
  const a = reviewWalk(),
    old = a.paint().last.parts[2],
    newer = a.paint({ order: true }).last.parts[2];
  assert(a.back(old)() === newer);
  a.key(' ');
  assert.equal(a.grades.length, 0);
});
test('Return to the second token on that line', () => {
  const a = reviewWalk(),
    old = a.paint().first.parts[1],
    next = a.paint({ order: true }).first.parts[1];
  assert(a.back(old)() === next);
});
test('Ignore changed sentence, article offset, queue position or card', () => {
  for (const [part, change] of [
    ['last', { extra: '海を守る。' }],
    ['main', { origin: 45 }],
    ['main', { ix: 1 }],
    ['first', { card: '助ける' }],
  ]) {
    const a = reviewWalk(),
      old = a.paint()[part].parts[2];
    a.paint(change);
    assert(a.back(old)() === a.body);
  }
});
test('Do not steal deliberate focus or override a changed room', () => {
  const a = reviewWalk(),
    old = a.paint().main.parts[2],
    next = a.paint();
  const frame = a.back(old);
  next.first.parts[2].focus();
  assert(frame() === next.first.parts[2]);
  const again = a.back(old);
  a.S.view = 'search';
  assert(again() === a.body);
});
test('Keep the ordinary grade shortcut on the card body', () => {
  const a = reviewWalk();
  a.key('Enter');
  assert.equal(a.grades.length, 1);
  assert.match(a.grades[0], /g-good/);
});

test('Do not target a hidden answer, a nested sheet or an ambiguous duplicate', () => {
  for (const change of ['hidden', 'sheet', 'duplicate']) {
    const a = reviewWalk(),
      old = a.paint().last.parts[2],
      next = a.paint();
    if (change === 'hidden') a.S.review.revealed = false;
    if (change === 'sheet') a.S.stack.push({ t: 'sent' });
    if (change === 'duplicate') a.document.lines.push({ ...next.last });
    assert(a.back(old)() === a.body);
  }
});

const parents = new WeakMap();
function el(tag, className = '', text = '') {
  const children = [];
  return {
    tag,
    className,
    children,
    dataset: {},
    attributes: {},
    isConnected: true,
    get textContent() {
      return text + children.map((c) => c.textContent ?? c).join('');
    },
    set textContent(value) {
      text = value;
      children.length = 0;
    },
    append(...items) {
      for (const item of items) if (typeof item === 'object') parents.set(item, children);
      children.push(...items);
    },
    replaceChildren(...items) {
      children.length = 0;
      this.append(...items);
    },
    replaceWith(other) {
      const siblings = parents.get(this);
      assert(siblings?.includes(this));
      siblings[siblings.indexOf(this)] = other;
      this.isConnected = false;
      parents.set(other, siblings);
    },
    setAttribute(k, v) {
      this.attributes[k] = v;
    },
    addEventListener(type, handle) {
      this[type] = handle;
    },
  };
}

const all = (e) => [e, ...(e.children || []).flatMap(all)];
const withClass = (e, name) => all(e).filter((x) => x.className?.split(' ').includes(name));
const text = (e, name) => withClass(e, name)[0]?.textContent;
const surface = (row) => text(row, 'sent-word-ja');
const word = (s, b, r, p = '名詞', c = true) => ({ s, b, r, p, c });
const particle = (s) => word(s, s, s, '助詞', false);
const quote = word('。', '。', '', '補助記号', false);
const masu = word('ます', 'ます', 'ます', '助動詞', false);
const shimasu = [word('し', 'する', 'し', '動詞'), masu];
const noun = (s, r) => word(s, s, r);

function draw(
  tokens,
  {
    article = false,
    en = '',
    ja = false,
    dict = {},
    pending,
    lead,
    door,
    target,
    targetOffset,
    readerView,
    guidePhrase = false,
    waitForSense,
    warmSense,
    pattern,
    partDoors,
    entries = [],
  } = {},
) {
  const passage = { id: 'a', tokens };
  const root = el('div');
  const focus = el('h2', 'sent-focus');
  const known = {
    免許: { r: 'めんきょ', m: ['license'] },
    証: { r: 'あかし', m: ['proof'] },
    免許証: { r: 'めんきょしょう', m: ['license'] },
    搭乗: { r: 'とうじょう', m: ['boarding'] },
    券: { r: 'けん', m: ['ticket'] },
    拝見: { r: 'はいけん', m: ['seeing'] },
    する: { r: 'する', m: ['to do'] },
    できる: { r: 'できる', m: ['can'] },
    書く: { r: 'かく', m: ['to write'] },
    ...dict,
  };
  const clicked = [];
  const environment = {
    ...noReaderJoins,
    calendarExcerpt,
    phoneticAnnotationIndices: () => new Set(),
    el,
    withEn: (n) => n,
    directKureRequest,
    sentenceExpression,
    sentencePartNote,
    sentenceParticleUse,
    sharedWordRegister,
    wordSenseRef,
    tx: (a, b) => (ja ? a : b),
    bi: () => !ja,
    S: { lang: ja ? 'ja' : 'en' },
    sentenceSource: () => (article ? { passage: 'a', index: 12 } : null),
    readerEntryNode: (token, index, p) => ({
      t: 'word',
      id: token.b,
      from: { passage: p.id, index },
    }),
    D: { passages: [passage], dict: known, dictionaryByForm: new Map(entries) },
    GRAMMARS: () => grammar,
    PARTICLES: [
      { p: 'から', r: 'から', role: 'from · because', roleJa: '起点・理由', id: 'kara' },
      { p: 'と', r: 'と', role: 'with · and · quotation', roleJa: '共同・並列・引用', id: 'to' },
      {
        p: 'に',
        r: 'に',
        role: 'target · time · location-of-being',
        roleJa: '着点・時点・存在場所',
        id: 'ni',
      },
      { p: 'を', r: 'を', role: 'direct object', roleJa: '対格', id: 'wo' },
      { p: 'は', r: 'わ', role: 'topic', roleJa: '主題', id: 'wa' },
      {
        p: 'で',
        r: 'で',
        role: 'place-of-action · means',
        roleJa: '動作場所・手段',
        id: 'de',
      },
      { p: 'が', r: 'が', role: 'subject', roleJa: '主格', id: 'ga' },
      {
        p: 'の',
        r: 'の',
        role: 'of · belonging',
        roleJa: '連体・所有',
        id: 'no',
      },
      {
        p: 'か',
        r: 'か',
        role: 'question · or',
        roleJa: '疑問・選択',
        id: 'ka',
      },
    ],
    readingToken: (t) =>
      door?.(t) || (t.b !== t.s && known[t.b] ? { ...t, s: t.b, r: known[t.b].r } : t),
    tokenReading: (t) => t.r,
    readerTokenLead: (t) => lead?.(t) ?? known[t.b]?.m[0] ?? '',
    lookup: (b) => known[b] || null,
    ensureDictionaryRowsForForm: pending || (() => Promise.resolve([])),
    readyTokenReading: () => null,
    readingTokenEntry: (t) => t,
    senseChoice: (t) => (waitForSense?.(t) ? { need: {} } : null),
    ensureSense: warmSense,
    openSlip: (n, opts) => clicked.push({ n, opts, slip: true }),
    go: (n, opts) => clicked.push({ n, opts }),
  };
  vm.runInNewContext(render + '; renderSentenceWords', environment)(
    root,
    {
      tokens,
      passage: article ? 'a' : null,
      en,
      start: 12,
      target,
      targetOffset,
      readerView,
      guidePhrase,
    },
    focus,
    pattern,
    partDoors,
  );
  const rows = withClass(root, 'sent-words')[0]?.children || [];
  return { rows, clicked, root, focus };
}

test('tapping the line and the breakdown gives the same local meaning without turning notes into a card', () => {
  const lift =
    READER_CUT +
    corridorDeclarations('corridor.js', ['calendarPlanForSentence', 'renderSentenceTokens']);
  const token = word('読め', '読める', 'よめ', '動詞');
  const p = { id: 'market', tokens: [quote, token] };
  const note = { lead: 'can’t read', related: '読む' };
  for (const mode of ['reader', 'copied', 'different', 'generic', 'review']) {
    const surface = el('p', mode === 'review' ? 'review-cloze' : 'sent-reader');
    surface.classList = { contains: (s) => surface.className === s };
    let slip, opened, menu;
    const renderLine = vm.runInNewContext(lift + ';renderSentenceTokens', {
      ...calendar,
      ...noReaderJoins,
      el,
      S: { view: 'reader', passageId: mode === 'different' ? 'other' : p.id, dials: {} },
      D: { dict: {}, passages: [p] },
      passage: () => p,
      markTeFormAuxiliaries() {},
      markSenseContext() {},
      sentenceSource: () => ({ passage: p.id, index: 1 }),
      phoneticAnnotationIndices: () => new Set(),
      wordRow: () => el('span'),
      displayPairs: (t) => [{ t: t.s }],
      readingToken: (t) => t,
      tokenReading: (t) => t.r,
      wireReaderWordMenu: (span, door) => {
        menu = door;
      },
      installProseWordRoving() {},
      diveFromMini: () => false,
      swallowClickUntil: 0,
      activateWordLadder: (span, hooks) => hooks.openStage({}),
      obsLog() {},
      srsKey() {},
      slipHeadword() {},
      openReadingSlip: (span, t, show) => show(t),
      showMini: (span, t, open, options) => {
        slip = options;
        open();
      },
      readerEntryNode: (t, i, a) => ({
        t: 'word',
        id: t.b,
        readerChoice: { passage: a.id, index: i },
      }),
      readerWordNote: (a, t) => (a === p && t === token ? note : null),
      wordSaveFacts: (t, opts) => ({ t, opts }),
      go: (n) => {
        opened = n;
      },
    });
    const displayed = mode === 'copied' ? { ...token } : token;
    renderLine(surface, [displayed], {
      contextId: p.id,
      start: 1,
      targetLive: true,
      ...(mode === 'generic' ? {} : { readerGroups: new Map() }),
    });
    const span = withClass(surface, 'sentence-tok')[0];
    assert.equal(span.id, mode === 'review' ? undefined : 'sent-token-0');
    span.click({ detail: 0, stopPropagation() {} });
    assert.equal(!!slip.reader, mode === 'reader');
    assert.equal(slip.wordNote, mode === 'reader' ? note : undefined);
    assert.equal(slip.entryNode.readerChoice?.index, mode === 'reader' ? 1 : undefined);
    assert.equal(opened.readerChoice?.passage, mode === 'reader' ? p.id : undefined);
    assert.equal(opened.from?.index ?? opened.readerChoice?.index, 1);
    const saving = menu.save();
    assert.equal(saving.t, displayed);
    assert.equal(saving.t === token, mode !== 'copied');
    assert.equal(!!saving.opts.reader, mode === 'reader');
    assert.equal(saving.opts.from.index, 1);
    assert.ok(!JSON.stringify([opened, saving]).includes(note.lead));
  }
});

test('opening a guide prefix or numeral leaves the earlier reading behind', async () => {
  const source =
    READER_CUT +
    corridorDeclarations('corridor.js', [
      'calendarPlanForSentence',
      'renderSentenceTokens',
      'openJapaneseLookup',
    ]);
  for (const contextId of ['guide', 'article']) {
    for (const isKanji of [true, false]) {
      const line = el('p', 'use-ja');
      let opened, quickLook;
      const token = word(
        isKanji ? '五' : 'お',
        isKanji ? '五' : 'お',
        isKanji ? 'ご' : 'お',
        isKanji ? '名詞' : '接頭辞',
        false,
      );
      const record = isKanji ? null : { head: token.b, r: 'お', m: ['prefix'] };
      const passage = { passage: 'article', index: 27 };
      const renderer = vm.runInNewContext(source + ';renderSentenceTokens', {
        ...calendar,
        ...noReaderJoins,
        el: (...args) => Object.assign(el(...args), { classList: { contains: () => false } }),
        S: { dials: { furigana: 2 } },
        D: { dict: {}, kanji: { 五: { m: 'five' } }, passages: [] },
        document: { activeElement: null },
        markTeFormAuxiliaries() {},
        markSenseContext() {},
        sentenceSource: () => passage,
        phoneticAnnotationIndices: () => new Set(),
        wordRow: () => el('span'),
        displayPairs: (t) => [{ t: t.s }],
        wireReaderWordMenu: (span, menu) => {
          quickLook = menu.quickLook;
        },
        installProseWordRoving() {},
        ensureDictionaryRowsForForm: async () => [],
        ensureJapaneseLookupRows: async () => [],
        japaneseLookupRecord: () => record,
        boxLeadGloss: () => 'prefix',
        activateWordLadder: (_, options) => options.openStage(),
        showMini: (_, t, open, options) => {
          assert.equal(t.b, token.b);
          assert.equal(options.from?.passage, contextId === 'guide' ? undefined : 'article');
          open('keyboard');
        },
        slipHeadword: () => null,
        go: (node, options) => {
          opened = { node, options };
        },
      });
      renderer(line, [token], { contextId, ...(contextId === 'guide' ? { guideIndex: 2 } : {}) });
      await quickLook('keyboard');
      assert.equal(opened.node.t, isKanji ? 'kanji' : 'word');
      assert.equal(opened.node.id, token.b);
      assert.equal(opened.options.inheritSourceContext !== false, contextId !== 'guide');
      assert.equal(opened.options.instant, true);
      assert.equal(opened.options.invoker, line.children[0]);
    }
  }
});

// M12 · the prose door (John, 2026-12-20: "this type of things needs to aply APP WIDE"). Printed Japanese (a word page's
// examples, a kanji page, a test question, the radical line) has no token: its one resolver (japaneseLookupEntryRecord)
// answers it on the real dictionary, the core list and the full index.
let proseDoorLift = null;
const proseDoor = () => {
  if (proseDoorLift) return proseDoorLift;
  const data = (path) =>
    JSON.parse(
      readFileSync(
        new URL(`../prototypes/corridor/data/share_alike/${path}`, import.meta.url),
        'utf8',
      ),
    );
  const D = {
    dict: data('dict.json').words,
    words: data('words.json').words,
    kanji: {},
    dictionaryIndex: data('dict-v2/index.json'),
    dictionaryByForm: new Map(),
    dictionaryCompleteForms: new Set(),
    dictionaryBySeq: new Map(),
  };
  const added = [
    'japaneseLookupSpellingRecord',
    'japaneseLookupFormsRecord',
    'japaneseLookupInflections',
    'japaneseLookupAfter',
    'JAPANESE_LOOKUP_ENDINGS',
    'JAPANESE_LOOKUP_HELPERS',
    'JAPANESE_LOOKUP_CHAINS',
    'JAPANESE_LOOKUP_PARTICLES',
    'JAPANESE_LOOKUP_COPULA',
    'JAPANESE_LOOKUP_SURU_STEMS',
    'JAPANESE_LOOKUP_INFLECTING',
    'JAPANESE_LOOKUP_CUT',
    'japaneseLookupWhole',
    'japaneseLookupCutPiece',
    'japaneseLookupCutRecord',
    'japaneseLookupEndings',
    'japaneseLookupHelperVerbs',
    'japaneseLookupChains',
    'japaneseLookupParticles',
    'japaneseLookupKanaRecord',
    'japaneseLookupDictionaryForm',
    'dictionaryFormHeadword',
  ];
  const source =
    corridorDeclarations('corridor.js', [
      'KATA_TO_HIRA_OFFSET',
      'kataToHira',
      'dictionaryReadingSummaries',
      'dictionaryRowBySeq',
      'WRITTEN_GLOSS_INDEX',
      'writtenGlosses',
      'LOOKUP_HELPER_POS',
      'JLPT_RANK',
      'jlptRank',
      'GLOSS_MESSY',
      'GLOSS_LEAD',
      'PARTICLES',
      'PARTICLE_BY_SURFACE',
      'GODAN_ROW',
      'LEMMA_ONBIN',
      'LEMMA_NIDAN',
      'READER_KANA',
      'readerReadingFits',
      'readerSummaryFor',
      'nonEmptyString',
      'nonBlankMeanings',
      'plainRecord',
      'kanaReadingKey',
      'entryKanaIndex',
      'wordSelection',
      'explicitWordSnapshot',
      'dictionaryCardNode',
      'keepStudyRoomWord',
    ]) +
    '\n' +
    corridorDeclarations('modules/host.mjs', ['owns']) +
    '\n' +
    corridorDeclarations('modules/word-entry.mjs', ['wordSaveFacts', 'wordCaptureState']) +
    '\n' +
    corridorDeclarations(
      'modules/dictionary.mjs',
      [
        'lookup',
        'entryFactsFor',
        'dictionaryCoreMatch',
        'dictionaryGlossSummary',
        'dictionaryReadingSupportsForm',
        'dictionarySummaryFor',
        'dictionaryRowsForForm',
        'normalizeGloss',
        'INFLECTION_ROWS',
        'INFLECTION_RULES',
        'dictionaryInflectionCandidates',
        'japaneseLookupEntryRecord',
        'japaneseLookupRecord',
        'lemmaTakesForm',
        ...added,
      ],
      added,
    );
  let kept = null;
  const lifted = vm.runInNewContext(
    source +
      ';({ entry: japaneseLookupEntryRecord, after: typeof japaneseLookupAfter === "function" ? japaneseLookupAfter : () => "", form: typeof japaneseLookupDictionaryForm === "function" ? japaneseLookupDictionaryForm : async () => null, rows: dictionaryRowsForForm, keepRoomWord: keepStudyRoomWord })',
    // the rows the door reads are at hand here (the index above): nothing to fetch first
    {
      D,
      entryFacts,
      rowMeansEntry,
      S: { deepWords: {}, taken: [] },
      ensureJapaneseLookupRows: async () => {},
      // and kept by their number, as the app keeps the rows it fetched (cacheDictionaryRow)
      ensureDictionaryRowsForForm: async (form) => {
        const rows = proseDoorLift.rows(form);
        for (const row of rows) D.dictionaryBySeq.set(String(row[0]), row);
        return rows;
      },
      personalHost: null,
      sharedStudyActive: () => false,
      teFormRecord: (record) => record,
      senseRecord: (record) => record,
      wordStudied: () => false,
      sameWordIdentity: () => true,
      wordNodeIdentity: () => null,
      wordCardIdentity: () => null,
      nodeTitle: (node) => node.id,
      recordEpoch: 0,
      refreshWordSaveControls() {},
      keepWord: async (node) => {
        kept = node;
        return { status: 'already-kept' };
      },
    },
  );
  // the words of a printed line as the door splits them (Intl.Segmenter), each with the kana after it
  const tap = (line, text, context = {}) => {
    const words = [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(line)].map(
      (part) => part.segment,
    );
    const at = words.indexOf(text);
    assert.ok(at >= 0, `${line} has no word ${text}`);
    const record = lifted.entry(text, { ...context, after: lifted.after(words, at) });
    return record
      ? { head: record.head, seq: record.seq ? String(record.seq) : '', m: record.m?.[0] || '' }
      : null;
  };
  /** The word the Study Room's keep makes a card of, or null when it holds the request. */
  const keep = async (word) => {
    kept = null;
    await lifted.keepRoomWord(word);
    return kept;
  };
  return (proseDoorLift = { ...lifted, tap, keep });
};

test('the prose door opens a kana spelling at its word: たべる opens 食べる', () => {
  const { tap } = proseDoor();
  assert.deepEqual(tap('たべる', 'たべる'), { head: '食べる', seq: '1358280', m: 'to eat' });
  // the first look-up reads the real dictionary (dict.json and the 17 MB index): a slow runner needs the room
}, 60000);

test('the prose door opens the inflected word in front of the reader: 受けている opens 受ける, never the noun 受け', () => {
  const { tap } = proseDoor();
  assert.equal(tap('点検を受けている', '受け')?.head, '受ける');
  assert.equal(tap('受けて', '受け')?.head, '受ける');
  // the same stem with nothing after it is the noun, as before
  assert.equal(tap('受け', '受け')?.head, '受け');
  // the endings the search takes off are the stem's: 出しかねません is 出す, 食べさせられなかった is 食べる
  assert.equal(tap('出しかねません', '出し')?.head, '出す');
  assert.equal(tap('食べさせられなかった', '食')?.head, '食べる');
  assert.equal(tap('対して', '対')?.head, '対する');
  assert.equal(tap('行って', '行')?.head, '行く');
  // a kana piece the segmenter cut from its kanji is that kanji's word; する's stems after a noun are する
  const { entry } = proseDoor();
  assert.equal(entry('こ', { before: '聞', after: 'えない' })?.head, '聞こえる');
  assert.equal(entry('し', { before: '話', after: 'ます' })?.head, '話す');
  assert.equal(entry('し', { before: '勉強', after: 'て' })?.head, 'する');
}, 60000);

test('the prose door opens め on the radical line as the word 目, never "No dictionary entry"', () => {
  const { tap } = proseDoor();
  assert.deepEqual(tap('め', 'め'), { head: '目', seq: '1604890', m: 'eye' });
}, 60000);

test('the prose door leaves every word it already answered as it was', () => {
  const { entry, tap } = proseDoor();
  // the map's "same" rows (word page, kanji page, test question, sentence practice), and its particles
  for (const word of ['主題', '災害', '漢字', '記録', '私'])
    assert.equal(tap(word, word)?.head, word, word);
  assert.equal(tap('点検を受けている', 'を')?.head, 'を');
  // a particle never starts an inflected word (羽|の|ない is no 乗る), and a word stops before the particle after it
  assert.equal(tap('羽のない', 'の')?.head, 'の');
  assert.equal(tap('猫になっています', 'に')?.head, 'に');
  assert.equal(tap('気がつかないで', '気')?.head, '気');
  // an ending is never borrowed by another word (話し|ます is no 升 or 増す), with or without its part of speech
  assert.equal(tap('話します', 'ます'), null);
  assert.equal(entry('ます', { pos: '助動詞' }), null);
  // a reader word holds its own reading: the door looks it up as given
  assert.equal(entry('受け', { reading: 'うけ', after: 'て' })?.head, '受け');
}, 60000);

// M6 · the SRS Study Room's Make a card and Unknown hand over the form on the card, which may be no headword (聞い of
// 聞いて): Bunki keeps the word the prose door opens for it, read with the kana after it in the card's sentence, when the
// reading that came with it is one that word takes (japaneseLookupDictionaryForm). The sentence is the room's first card.
test('a Study Room form that is no headword finds the word the prose door opens: 聞い of 聞いて is 聞く', async () => {
  const { form } = proseDoor();
  const sentence =
    '読書会に博士号を持つ人が来ると聞いて、会う前から何を聞いても答えてくれそうだと期待したことがあるんだ。';
  // the room sends the form's own reading or its dictionary form's: both are 聞く's
  assert.equal((await form('聞い', { reading: 'きい', sentence }))?.head, '聞く');
  assert.equal((await form('聞い', { reading: 'きく', sentence }))?.head, '聞く');
  // the room's own data reads the phrase, 聞いて as きいて, and sends that with the form
  assert.equal((await form('聞い', { reading: 'きいて', sentence }))?.head, '聞く');
  assert.equal(await form('聞い', { reading: 'もんて', sentence }), null);
  assert.equal((await form('聞い', { sentence }))?.head, '聞く');
  // a reading the word it finds does not take is another word: none
  assert.equal(await form('聞い', { reading: 'もん', sentence }), null);
  // with no sentence to read the kana after it, 聞い has no dictionary form, and the room keeps it as it was (held)
  assert.equal(await form('聞い', { reading: 'きい' }), null);
}, 60000);

// M6 · the same Make a card on passages the room ships. Their data name the dictionary form of every word, so nothing is
// guessed: the frame finds the tapped word there (passageWord), the room's journal hands it on (roomCardJournal) and the
// keep takes its headword (keepStudyRoomWord). The dictionary is the room's own reader over the shipped files.
const studyRoomCards = async (texts) => {
  const { loadOfflineDictionary } =
    await import('../prototypes/corridor/vendor/shared-study-engine/client/app/dictionary-loader.mjs');
  const { prepareOfflineDictionary } =
    await import('../prototypes/corridor/vendor/shared-study-engine/client/player/dictionary.mjs');
  const { acceptIntentEntries } =
    await import('../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs');
  const files = new URL('../prototypes/corridor/data/shared-study/', import.meta.url);
  // the passages' phrases name grammar cards, so the catalog knows those too
  const { tasks } = JSON.parse(readFileSync(new URL('registry.json', files), 'utf8'));
  const catalog = [
    ...Object.entries(texts).map(([taskKey, ja]) => ({ taskKey, ja })),
    ...tasks
      .filter(({ contractId }) => contractId.startsWith('grammar.'))
      .map(({ taskKey, contractId }) => ({ taskKey, contractId })),
  ];
  const dictionary = await prepareOfflineDictionary(
    await loadOfflineDictionary({
      base: files.href,
      manifestPath: 'dictionary-v2/manifest.json',
      fetch: async (url) => new globalThis.Response(readFileSync(new URL(url))),
    }),
    catalog,
  );
  const door = proseDoor();
  const kept = [];
  const entries = [];
  const journal = {
    appendAsync: async (type, data) => {
      entries.push({ type, data, cmdId: String(entries.length + 1), durability: 'pending' });
      return entries.at(-1);
    },
    readEntries: () => entries,
    sync: async () => {},
  };
  const cards = {
    keep: async (word) => {
      const node = await door.keep(word);
      kept.push(node && { id: node.id, ...(node.seq ? { reading: node.reading } : {}) });
      return { status: node ? 'created' : 'held' };
    },
  };
  const { roomCardJournal, roomCardRequest } = vm.runInNewContext(
    corridorDeclarations('decks/player/shared-mount.mjs', [
      'CARD_KEPT',
      'roomCardJournal',
      'roomCardRequest',
    ]) + ';({ roomCardJournal, roomCardRequest })',
    {
      acceptIntentEntries,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    },
  );
  const frame = readFileSync(
    new URL('../prototypes/corridor/decks/player/shared-frame.mjs', import.meta.url),
    'utf8',
  );
  const at = frame.indexOf('  const roomCards=');
  const { intentJournal, requestCard } = vm.runInNewContext(
    corridorDeclarations('decks/player/shared-frame.mjs', ['passageWord'], ['passageWord']) +
      frame.slice(at, frame.indexOf('  const app=mountStudyApp(', at)) +
      ';roomCards',
    {
      room: true,
      port: {
        requestCard: roomCardRequest(cards),
        intentJournal: roomCardJournal(journal, 'learner', cards),
      },
      dictionary,
      catalog,
      // the block on keys under a layer stands in the same lines; no key is pressed here
      window: null,
      root: null,
      keepCardKeys: () => {},
    },
  );
  /** Tap a word of the passage: what the room shows for it. */
  const tapWord = async (taskKey, surface) => {
    const context = texts[taskKey];
    await dictionary.ensurePassageByText(context);
    const start = context.indexOf(surface);
    const span = { start, end: start + surface.length };
    return dictionary.resolve({ surface, span, source: { context } });
  };
  /** Make a card: the request the popover writes, with the reading it showed. */
  const make = async (taskKey, surface) => {
    const reading = (await tapWord(taskKey, surface))?.reading || '';
    const data = { surface, reading, contextTaskKey: taskKey, contextSentence: texts[taskKey] };
    const entry = await intentJournal.appendAsync('card-request', data);
    assert.deepEqual(entry.data, data, 'the journal keeps the request as the engine wrote it');
    return kept.at(-1);
  };
  /** Unknown: the request the engine sends (factoryRequest), with the word the popover showed and its card. */
  const unknown = async (taskKey, surface) => {
    const { lemma, reading } = await tapWord(taskKey, surface);
    await requestCard({ captureEventId: 'tap', surface, lemma, reading, contextTaskKey: taskKey });
    return kept.at(-1);
  };
  return { make, unknown };
};

test('the Study Room’s Make a card keeps the word its passage names: 読ん is 読む, 大きく is 大きい, なく is ない and never 鳴く', async () => {
  const READ = '["nsrs-v-1adadae98188","vocabulary.read.v1","nn-1adadae981-b52d53ed"]';
  const LARGE = '["nsrs-g-1a86971ceb18","grammar.meaning.v1","nsrs-g-1a86971ceb18:example:1"]';
  const NEW = '["nsrs-g-4979d2628d11","grammar.meaning.v1","nsrs-g-4979d2628d11:example:1"]';
  const NONE = '["nsrs-g-20e6cd5df508","grammar.cloze.v1","nsrs-g-20e6cd5df508:example:2"]';
  const ENTER = '["nsrs-g-1bf5640f9740","grammar.meaning.v1","nsrs-g-1bf5640f9740:example:1"]';
  const COUNT = '["nsrs-g-5f8490f471ca","grammar.cloze.v1","nsrs-g-5f8490f471ca:example:2"]';
  const { make, unknown } = await studyRoomCards({
    [READ]:
      'ビジネス文書では、結論を先に書くのが基本だとよく言われる。読み手の多くは忙しく、最後まで丁寧に読んでくれるとは限らないからだ。理由や経緯は、そのあとに必要な分だけ補えばよい。学校の作文で教わる起承転結の流れとは、ある意味で正反対の発想である。',
    [LARGE]: '新しい空港の建設をめぐって、住民の意見は大きく分かれている。',
    [NEW]: '散歩がてら、駅前に新しくできたパン屋をのぞいてみた。',
    [NONE]: 'その法案は、十分に議論されることなく国会で可決された。',
    [ENTER]: '朝から露天風呂に入って地酒を味わうなんて、贅沢の極みだ。',
    [COUNT]: '親の厳しい言葉には、今となっては感謝こそすれ、恨む理由など一つもない。',
  });
  // a form inside a longer phrase (読んで), which the room shows with the phrase's reading
  assert.deepEqual(await make(READ, '読ん'), { id: '読む' });
  assert.deepEqual(await make(LARGE, '大きく'), { id: '大きい' });
  assert.deepEqual(await make(LARGE, '新しい'), { id: '新しい' });
  assert.deepEqual(await make(NEW, '新しく'), { id: '新しい' });
  assert.deepEqual(await make(NONE, 'なく'), { id: 'ない' });
  // 入る is read はいる here; the core's own 入る is いる
  assert.deepEqual(await make(ENTER, '入っ'), { id: '入る', reading: 'はいる' });
  // つ of 一つ is no headword of the core: held, never another word
  assert.equal(await make(COUNT, 'つ'), null);
  // Unknown asks for the same words: in a longer phrase it names the phrase (読んで), which is no word of the core
  assert.deepEqual(await unknown(READ, '読ん'), { id: '読む' });
  assert.deepEqual(await unknown(NONE, 'なく'), { id: 'ない' });
  assert.deepEqual(await unknown(LARGE, '大きく'), { id: '大きい' });
}, 60000);

test('the prose door opens a lone kanji no word entry answers as its kanji page', async () => {
  const source = corridorDeclarations('corridor.js', ['openJapaneseLookup']);
  for (const [text, context, kanjiOnly] of [
    ['配', {}, true],
    // a reader word's own reading decides for it (R2): the kanji is not made its slip
    ['配', { reading: 'はい', pos: '名詞' }, false],
  ]) {
    let shown, opened;
    const anchor = { dataset: {}, isConnected: true, classList: { contains: () => false } };
    const open = vm.runInNewContext(source + ';openJapaneseLookup', {
      D: { kanji: { 配: { m: 'Distribute' } } },
      document: { activeElement: null },
      setLookupStop() {},
      ensureDictionaryRowsForForm: async () => [],
      ensureJapaneseLookupRows: async () => [],
      japaneseLookupRecord: () => null,
      dictionaryRowsForForm: () => [],
      boxLeadGloss: () => '',
      inlineWordGloss: () => null,
      SENSE_LATER: new Map(),
      activateWordLadder: (_, options) => options.openStage(),
      showMini: (_, token, go, options) => {
        shown = { token, options };
        go('keyboard');
        return null;
      },
      slipHeadword: () => null,
      go: (node) => {
        opened = node;
      },
    });
    await open(anchor, text, context);
    assert.equal(!!shown.token.kanjiOnly, kanjiOnly, JSON.stringify(context));
    assert.equal(shown.options.entryAvailable, true);
    assert.deepEqual({ ...opened }, { t: 'kanji', id: '配' });
  }
});

const navigationFixture = () => {
  const raw = { s: 'を', b: 'を', p: '助詞', c: false };
  const source = { id: 'book', tokens: [raw] };
  const sentence = { t: 'sent', start: 0, passage: 'book', targetOffset: 0, tokens: [raw] };
  const reader = { sentenceGroups: new Map() };
  const visit = { index: 0, sentence, word: null };
  const S = { stack: [sentence], scaleVisit: visit };
  const c = {
    S,
    scaleName: () => 'sentence',
    scaleNavigationAllowed: () => true,
    scaleNodeBelongs: () => true,
    scaleSource: () => ({ token: raw, p: source }),
    document: { activeElement: null },
    keyboardActivated: () => true,
    readerEntryNode: () => ({ t: 'word', id: raw.b, readerChoice: { state: 'pending' } }),
    retireScaleTransients() {},
  };
  const opened = [];
  c.go = (n) => opened.push(n);
  const f = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['projectReaderSentence', 'scaleIn']) +
      '\n' +
      corridorDeclarations('modules/return.mjs', ['scaleInTarget']) +
      ';({projectReaderSentence,scaleIn,scaleInTarget})',
    c,
  );
  return { raw, source, reader, sentence, visit, S, opened, ...f };
};

test('the sentence keeps the exact entry chosen from an ungraded reader word', () => {
  const f = navigationFixture();
  Object.assign(f.raw, { s: '家', b: '家', r: 'うち', p: '名詞' });
  const word = {
    t: 'word',
    id: '家',
    seq: '1191740',
    reading: 'うち',
    sense: { seq: '1191740', k: 0 },
    from: { passage: 'book', index: 0 },
  };
  f.projectReaderSentence(f.sentence, f.source, f.reader, word);
  assert.equal(f.sentence.target, word.id);
  assert.equal(f.sentence.readerView.entry, word);
  assert.equal(f.scaleInTarget(), 'word');
  assert(f.scaleIn());
  assert.equal(f.opened[0], word);
});

test('a particle or joined name offers no invented word on the sentence scale', () => {
  for (const name of [false, true]) {
    const f = navigationFixture();
    if (name) {
      Object.assign(f.raw, { s: 'モン', b: 'モン', p: '名詞' });
      f.source.tokens.push({ s: 'ブラン', b: 'ブラン', p: '名詞', c: false });
      f.sentence.tokens = f.source.tokens.slice();
      f.reader.sentenceGroups.set(0, {
        s: 'モンブラン',
        b: 'モンブラン',
        p: '名詞',
        c: false,
        readerSourceEnd: 1,
      });
    }
    f.projectReaderSentence(f.sentence, f.source, f.reader);
    assert.equal(f.sentence.readerView.entry, null);
    assert.equal(f.scaleInTarget(), null);
    assert.equal(f.scaleIn(), false);
    assert.equal(f.opened.length, 0);
    f.S.stack = [{ t: 'sent', passage: 'book' }];
    assert.equal(f.scaleInTarget(), null);
    assert.equal(f.scaleIn(), false);
    const later = (f.visit.word = { t: 'word', id: '別' });
    assert.equal(f.scaleInTarget(), 'word');
    assert(f.scaleIn());
    assert.equal(f.opened[0], later);
  }
});

test('a legacy sentence without a reader view keeps its original word route', () => {
  const f = navigationFixture();
  Object.assign(f.raw, { s: '市', b: '市', c: true, p: '名詞' });
  assert.equal(f.scaleInTarget(), 'word');
  assert(f.scaleIn());
  assert.equal(f.opened[0].id, '市');
});

const bindReaderSentence = vm.runInNewContext(
  corridorDeclarations('corridor.js', ['projectReaderSentence']) + '; projectReaderSentence',
  { readerEntryNode: (t, i, p) => ({ t: 'word', id: t.b, from: { passage: p.id, index: i } }) },
);

test('the reader keeps joined words together on the sentence page without moving later words', () => {
  const tokens = [
    noun('免許', 'めんきょ'),
    word('証', '証', 'しょう', '接尾辞', false),
    particle('を'),
    noun('拝見', 'はいけん'),
    ...shimasu,
    quote,
  ].map((t) => Object.freeze({ ...t }));
  const p = { id: 'a', tokens: [...Array(12), ...tokens, ...tokens] };
  const first = { ...noun('免許証', 'めんきょしょう'), readerSourceEnd: 13 };
  const reader = {
    sentenceGroups: new Map([
      [12, first],
      [19, { ...first, readerSourceEnd: 20 }],
    ]),
  };
  const before = JSON.stringify(p);
  for (const offset of [0, 1, 3]) {
    const node = {
      t: 'sent',
      passage: p.id,
      start: 12,
      tokens: tokens.slice(),
      targetOffset: offset,
    };
    bindReaderSentence(node, p, reader);
    assert.equal(node.readerView.groups.size, 1);
    assert.equal(node.readerView.groups.get(0), first);
    assert.equal(node.readerView.entry.from.index, offset === 3 ? 15 : 12);
    assert.equal(node.target, offset === 3 ? '拝見' : '免許証');
    assert.equal(Object.keys(node).includes('readerView'), false);
    assert.deepEqual(node.tokens, tokens);
    const { rows, clicked, focus } = draw(tokens, {
      article: true,
      readerView: node.readerView,
      target: node.target,
      targetOffset: node.targetOffset,
    });
    assert.deepEqual(rows.map(surface), ['免許証', 'を', '拝見', 'します']);
    assert.equal(text(rows[0], 'sent-word-read'), 'めんきょしょう');
    assert.equal(text(focus, 'sent-focus-word'), node.target);
    assert.equal(rows[2].id, 'sent-part-3');
    rows[0].click();
    rows[2].click();
    assert.deepEqual(
      clicked.map(({ n }) => [n.id, n.from.passage, n.from.index]),
      [
        ['免許証', 'a', 12],
        ['拝見', 'a', 15],
      ],
    );
  }
  const part = { start: 12, tokens: tokens.slice(0, 1), targetOffset: 0 };
  bindReaderSentence(part, p, reader);
  assert.equal(part.readerView.groups.size, 0);
  const particleOnly = { start: 12, tokens, targetOffset: 2 };
  bindReaderSentence(particleOnly, p, reader);
  assert.equal(particleOnly.readerView.entry, null);
  assert.equal(particleOnly.target, null);
  assert.equal(JSON.stringify(p), before);
  assert.deepEqual(draw(tokens, { article: true }).rows.map(surface).slice(0, 2), ['免許', '証']);
});

test('word by word uses only the visible, original reader selection, including when writes are held', () => {
  const anchor = { isConnected: true, dataset: { index: '1', indexEnd: '2' } },
    card = {};
  const pane = { hidden: false, closest: (q) => (q === '#mini' ? card : null) };
  const p = {
    id: 'text',
    file: 'source',
    tokens: [quote, noun('半', 'はん'), noun('導体', 'どうたい'), quote],
  };
  const node = { t: 'word', id: '半導体', from: { passage: p.id, index: 1 } };
  const sentence = { p, index: 1, start: 1, end: 4, quote: '半導体。' };
  const opened = [];
  let current = sentence;
  const S = { view: 'reader', stack: [], passageId: p.id };
  const scope = {
    el,
    tx: (ja, en) => en,
    S,
    miniAnchor: anchor,
    recordWritable: () => false,
    document: { getElementById: () => card },
    readerTokenAtIndex: () => anchor,
    passage: () => p,
    scaleNavigationAllowed: () => true,
    teacherSentence: () => current,
    captureScaleVisit: (index) => ({ sentence: { t: 'sent', id: p.id, index } }),
    retireScaleTransients: () => opened.push('retire'),
    go: (n, opts) => opened.push([n, opts]),
    keyboardActivated: () => true,
  };
  const mount = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['readerSentenceBreakdown']) + ';readerSentenceBreakdown',
    scope,
  );
  const button = mount(pane, sentence, node, 1, 2);
  assert.equal(button.id, 'reader-sentence-words');
  assert.equal(button.textContent, 'Word by word');
  const press = () => button.click({ stopPropagation() {} });
  pane.hidden = true;
  press();
  pane.hidden = false;
  scope.miniAnchor = null;
  press();
  scope.miniAnchor = anchor;
  const tokens = p.tokens;
  p.tokens = tokens.slice();
  press();
  p.tokens = tokens;
  p.file = 'replacement';
  press();
  p.file = 'source';
  S.passageId = 'another';
  press();
  S.passageId = p.id;
  S.stack.push(node);
  press();
  S.stack.pop();
  anchor.dataset.indexEnd = '1';
  press();
  anchor.dataset.indexEnd = '2';
  for (const wrong of [
    { index: 2 },
    { start: 0 },
    { end: 3 },
    { quote: '半。' },
    { p: { ...p } },
  ]) {
    current = { ...sentence, ...wrong };
    press();
  }
  current = sentence;
  assert.equal(opened.length, 0);
  press();
  assert.equal(opened[0], 'retire');
  assert.equal(opened[1][0].index, 1);
  assert.equal(opened[1][1].invoker, anchor);
  assert.equal(opened[1][1].inheritSourceContext, false);
  button.isConnected = false;
  press();
  assert.equal(opened.length, 2);
});

const phraseSource = corridorDeclarations('modules/worlds.mjs', [
  'sentenceEnding',
  'renderSentenceEnding',
]);
test('Word by word explains the printed guide phrase without changing ordinary sentence endings', () => {
  const cases = [
    ['免許証を拝見できますか', '拝見できますか', '', 'permission', '丁寧'],
    ['お写真を拝見しました', '拝見しました', '', 'humble', '謙譲語'],
    ['前もって調べておく', '調べておく', 'teoku', 'advance', '前'],
    ['ここに置いておく', '置いておく', 'teoku', 'leave', 'まま'],
    ['試しに使ってみる', '使ってみる', 'temiru', 'try', '試'],
    ['仕事に慣れてきた', '慣れてきた', '', 'getting used', '慣れ'],
    ['子どもに歌ってあげる', '歌ってあげる', 'age-kure-morau', 'for someone', '相手'],
    ['温かいうちに召し上がる', '温かいうちに', 'uchini', 'while', '間'],
    ['そのうちの一人', 'そのうちの一人', '', 'group', '中'],
    ['うっかり忘れてしまう', '忘れてしまう', 'teshimau', 'accident', 'つもり'],
    ['全部食べてしまう', '食べてしまう', 'teshimau', 'completely', '全部'],
    ['困ったことがある', '困ったことがある', '', 'problem', '問題'],
    ['どこかで会ったことがある', '会ったことがある', 'takotogaaru', 'before', '経験'],
    ['またお目に掛かりたい', 'お目に掛かりたい', 'tai', 'meet', '会う'],
    ['行ってきます', '行ってきます', '', 'back', '帰'],
    ['上司には言いにくい', '言いにくい', 'yasui-nikui', 'hard', '難'],
    ['いいと思う', 'と思う', '', 'think', '思'],
    ['にこにこしながら話す', 'にこにこしながら話す', 'nagara', 'while', '同時'],
    ['水にぬれると錆びやすい', '錆びやすい', 'yasui-nikui', 'likely', '起こり'],
    ['値段が高すぎる', '高すぎる', 'sugiru', 'too', 'すぎ'],
    ['雨が降るかもしれない', '雨が降るかもしれない', 'kamoshirenai', 'might', 'かもしれない'],
    ['暗くなる前に', '暗くなる前に', 'maeni', 'later', '辞書形'],
    ['ああなる前に', 'ああなる前に', 'maeni', 'later', '辞書形'],
    ['お大事になさってください', 'お大事になさってください', 'tekudasai', 'respectful', '尊敬語'],
    ['絵で食っていく', '絵で食っていく', '', 'living', '稼ぐ'],
    ['いくら待っても', 'いくら待っても', '', 'long', '時間'],
    ['張り切りすぎて疲れる', '張り切りすぎて', 'sugiru', 'because', '原因'],
    ['うちの者', 'うちの者', '', 'organization', '職場'],
    ['ちょっと待ってくれる？', '待ってくれる？', 'age-kure-morau', 'ask', '頼める'],
  ];
  const negatives = [
    '昔ながらの喫茶店',
    '箱ごと棚にしまった。',
    'うちに帰る',
    '全部でいくら',
    'はんこを持ってくる',
    'お帰りなさい',
    'お休みなさい',
  ];
  const original = '伯母さんが花を届けてくれた。';
  const wanted = new Set([...cases.map(([ja]) => ja), ...negatives, original]);
  const lines = new Map();
  for (let i = 0; i < 16; i++) {
    const shard = String(i).padStart(2, '0');
    const path = '../prototypes/corridor/data/proprietary_safe/word-guide/w-' + shard + '.json';
    for (const guides of Object.values(
      JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')).words,
    )) {
      for (const [, , phrases] of guides) {
        for (const row of phrases) {
          if (wanted.has(row[0]))
            lines.set(row[0], Object.freeze(guidePhraseTokens(row).map(Object.freeze)));
        }
      }
    }
  }
  assert.equal(lines.size, wanted.size);
  for (const lang of ['ja', 'en']) {
    const doors = [];
    let available = grammar;
    const show = vm.runInNewContext(phraseSource + ';renderSentenceEnding', {
      el,
      guidePhrasePattern,
      tx: (ja, en) => (lang === 'ja' ? ja : en),
      GRAMMARS: () => available,
      go: (node, flags) => doors.push({ node, flags }),
    });
    function strip(text, guide) {
      const sheet = el('div');
      show(sheet, lines.get(text), guide);
      assert.ok(sheet.children.length <= 1);
      return sheet.children[0];
    }
    for (const [text, phrase, lesson, en, ja] of cases) {
      assert.equal(strip(text, false), undefined, text);
      const result = strip(text, true);
      assert.ok(result, text);
      assert.equal(result.dataset.japaneseLookup, 'off');
      const [heading, explanation] = result.children;
      assert.equal(heading.textContent, phrase, text);
      assert.ok(text.includes(heading.textContent));
      assert.equal(heading.children[0].lang, 'ja');
      assert.equal(explanation.lang, lang);
      assert.ok(
        explanation.textContent.toLowerCase().includes(lang === 'ja' ? ja : en),
        explanation.textContent,
      );
      if (lang === 'ja') assert.doesNotMatch(explanation.textContent, /[a-z]/i);
      assert.equal(heading.tag, lesson ? 'button' : 'strong', text);
      if (!lesson) continue;
      assert.equal(heading.dataset.uiContentValue, phrase);
      heading.click();
      const { node, flags } = doors.pop();
      assert.equal(node.t, 'grammar');
      assert.equal(node.id, lesson, text);
      assert.equal(flags.invoker, heading);
    }
    for (const text of negatives) assert.equal(strip(text, true), undefined, text);
    const marked = lines.get('どこかで会ったことがある');
    const holder = el('div');
    show(holder, [{ ...marked[0], seq: 'held' }, ...marked.slice(1)], true);
    assert.equal(holder.children.length, 0);
    assert.equal(strip(original, true).textContent, strip(original, false).textContent);
    available = [];
    const [title, detail] = strip('前もって調べておく', true).children;
    assert.equal(title.tag, 'strong');
    assert.equal(title.textContent, '調べておく');
    assert.equal(detail.lang, lang);
  }
  const tokens = lines.get('前もって調べておく');
  for (const key of ['sense', 'seq', 'senseName']) {
    assert.equal(
      guidePhrasePattern([...tokens.slice(0, -1), { ...tokens.at(-1), [key]: 'held' }]),
      null,
    );
  }
});

const readEnding = vm.runInNewContext(phraseSource + ';sentenceEnding', { directKureRequest });
const inflateForEnding = vm.runInNewContext(
  corridorDeclarations('corridor.js', ['inflateExampleToken']) + ';inflateExampleToken',
);
test('a direct request explains the whole ending and still opens the auxiliary entry', () => {
  for (const [id, phrase, negative] of [
    [3435, '誤解しないでくれ', true],
    [11910, '聞かせてくれ', false],
    [14875, '落胆させないでくれ', true],
    [23647, '置き去りにしていかないでくれ', true],
  ]) {
    const tip = readEnding(bankLine(id));
    assert.equal(tip?.phrase, phrase);
    assert.match(tip.en, /direct|blunt/iu);
    assert.equal(/don['’]t/u.test(tip.en), negative);
    assert.match(tip.ja, negative ? /ないでください/u : /てください/u);
    assert.equal(readEnding(bankLine(id), false, false), null);
  }
  const tokens = bankLine(3435);
  const dict = { くれる: { r: 'くれる', m: ['to give'] } };
  const door = (t) =>
    t.b === 'くれる'
      ? { ...t, seq: '1269130', sense: { seq: '1269130', k: 2, why: ['phrase'] } }
      : null;
  for (const ja of [false, true]) {
    const { rows, clicked } = draw(tokens, { ja, dict, door });
    assert.deepEqual(
      Array.from(rows, (r) => text(r, 'sent-word-ja')),
      ['誤解', 'しない', 'で', 'くれ'],
    );
    assert.equal(text(rows[2], 'sent-word-en'), ja ? '否定をつなぐ' : 'links a negative verb');
    assert.match(text(rows[3], 'sent-word-en'), ja ? /頼み/ : /direct request/);
    assert.doesNotMatch(text(rows[3], 'sent-word-en'), /to give/);
    rows[3].click();
    assert.equal(clicked[0].n.id, 'くれる');
    assert.equal(clicked[0].n.sense.seq, '1269130');
    assert.equal(clicked[0].n.sense.k, 2);
    assert.equal(clicked[0].opts.invoker, rows[3]);
  }
  for (const id of [273, 319, 332, 380, 387]) {
    for (const ja of [true, false]) {
      const { focus, rows } = draw(bankLine(id), { ja, dict, door, target: 'くれる' });
      const meaning = withClass(focus, 'sent-focus-meaning')[0];
      assert.equal(meaning.textContent, ja ? '強い頼み方' : 'direct request');
      assert.equal(meaning.lang, ja ? 'ja' : 'en');
      assert.equal(withClass(rows.at(-1), 'sent-word-en')[0].lang, meaning.lang);
    }
  }
  const cold = draw(tokens, { dict }).rows.at(-1);
  assert.equal(cold.tag, 'div');
  assert.equal(text(cold, 'sent-word-en'), 'direct request');
  const literal = [noun('本', 'ほん'), particle('を'), ...tokens.slice(-2)];
  assert.equal(readEnding(literal), null);
  assert.match(text(draw(literal, { dict }).rows.at(-1), 'sent-word-en'), /to give/);
  for (const impostor of [
    { r: 'くれる' },
    { seq: '123' },
    { sense: { k: 0 } },
    { p: '名詞' },
    { c: false },
  ]) {
    const altered = tokens.map((t, i) => (i === 4 ? { ...t, ...impostor } : t));
    assert.equal(readEnding(altered), null);
  }
  assert.equal(draw(tokens, { article: true, dict, door }).rows.at(-1).dataset.word, 'くれる');
});

const phraseShards = new Map();
test('past passive on an event keeps its action and dictionary entry together', () => {
  for (const [id, phrase, english] of [
    [6194, '延期された', 'postponed'],
    [10127, '延期された', 'postponed'],
    [19551, '延期された', 'postponed'],
    [6030, '改正された', 'revised'],
    [10397, '実施された', 'carried out'],
    [10503, '変更された', 'changed'],
    [11222, '中断された', 'interrupted'],
    [15020, '発表された', 'announced'],
    [15337, '開催された', 'held'],
    [17570, '延期された', 'postponed'],
    [23168, '中止された', 'called off'],
  ]) {
    const tokens = bankLine(id);
    const tip = readEnding(tokens);
    assert.equal(tip?.phrase, phrase, String(id));
    assert.equal(tip.grammar, 'rareru');
    assert.equal(tokens[tip.passiveAt].s, 'さ');
    assert.match(tip.ja, /受け身/);
    assert.match(tip.en, /passive/i);
    assert.ok(tip.en.includes(english));
    assert.equal(readEnding(tokens, false, false), null);
    for (const ja of [false, true]) {
      const sheet = el('div');
      const go = [];
      const show = vm.runInNewContext(phraseSource + ';renderSentenceEnding', {
        el,
        tx: (a, b) => (ja ? a : b),
        GRAMMARS: () => [{ id: 'rareru' }],
        go: (page, opts) => go.push({ page, opts }),
      });
      const pattern = show(sheet, tokens);
      const [button, explanation] = sheet.children[0].children;
      assert.equal(button.dataset.uiContentValue, phrase);
      assert.equal(explanation.textContent, ja ? tip.ja : tip.en);
      button.click();
      assert.equal(go[0].page.id, 'rareru');
      assert.equal(go[0].opts.invoker, button);
      const { rows, focus, clicked } = draw(tokens, {
        pattern,
        ja,
        dict: { する: { r: 'する', m: ['to do'] } },
        target: 'する',
      });
      const row = rows.at(-1);
      const meaning = withClass(focus, 'sent-focus-meaning')[0];
      assert.equal(text(row, 'sent-word-ja'), 'された');
      assert.equal(meaning.textContent, ja ? '受け身の過去形' : 'past passive');
      assert.equal(meaning.lang, ja ? 'ja' : 'en');
      assert.equal(withClass(row, 'sent-word-en')[0].lang, meaning.lang);
      assert.equal(text(row, 'sent-word-lemma'), 'する');
      assert.ok(text(row, 'sent-word-en').startsWith(meaning.textContent));
      row.click();
      assert.equal(clicked[0].n.id, 'する');
      assert.equal(clicked[0].opts.invoker, row);
    }
  }
});

test('past passive needs an event, the right auxiliary chain, and an unmarked example', () => {
  const tokens = bankLine(6194);
  for (const [index, patch] of [
    [0, { s: '先生', b: '先生', r: 'せんせい' }],
    [1, { s: 'を', b: 'を' }],
    [2, { p: '形容詞' }],
    [2, { senseName: 'explicit' }],
    [2, { s: '研究', b: '研究' }],
    [3, { b: 'さす' }],
    [3, { c: false }],
    [3, { r: 'し' }],
    [3, { seq: '12' }],
    [4, { sense: { k: 1 } }],
    [4, { b: 'られる' }],
    [4, { c: true }],
    [5, { b: 'たい' }],
    [6, { s: '？' }],
  ]) {
    assert.equal(readEnding(tokens.map((t, i) => (i === index ? { ...t, ...patch } : t))), null);
  }
  assert.equal(readEnding(tokens.slice(0, -1)), null);
  assert.equal(readEnding(bankLine(45335)), null); // 皇后が式典に出席された。 (honorific)
  assert.equal(readEnding(bankLine(2783)), null); // 蚊に刺された。 (different verb)
  const { rows } = draw(tokens, {
    article: true,
    pattern: readEnding(tokens),
    dict: { する: { r: 'する', m: ['to do'] } },
  });
  assert.doesNotMatch(text(rows.at(-1), 'sent-word-en'), /passive/);
});

function bankLine(id) {
  const shard = String(Math.floor(id / 2000)).padStart(2, '0');
  if (!phraseShards.has(shard)) {
    const path = '../prototypes/corridor/data/proprietary_safe/examples/s-' + shard + '.json';
    phraseShards.set(shard, JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')));
  }
  return Object.freeze(
    phraseShards.get(shard)[id % 2000][0].map((row) => Object.freeze(inflateForEnding(row))),
  );
}

test('a bound part explains this reading without becoming the standalone word', () => {
  const dict = {
    '～者': { r: '～しゃ', m: ['person'] },
    混乱: { r: 'こんらん', m: ['disorder'] },
    三: { r: 'さん', p: 'numeric', m: ['three'] },
    東京: { r: 'とうきょう', p: 'noun', m: ['Tokyo'] },
    人: { r: 'じん', p: 'suffix', m: ['-ian'] },
    大: { r: 'おお', p: 'prefix', m: ['large'] },
  };
  const { rows, clicked } = draw(bankLine(6882), { dict, target: '混乱', targetOffset: 3 });
  assert.deepEqual(rows.map(surface), ['通り', 'は', '大', '混乱', 'だった']);
  assert.equal(text(rows[2], 'sent-word-read'), 'だい');
  assert.match(text(rows[2], 'sent-word-en'), /large|major/u);
  assert.equal(rows[2].click, undefined);
  rows[3].click();
  assert.equal(clicked[0].n.id, '混乱');
  assert.equal(clicked[0].n.reading, 'こんらん');
  const at = (id, part, ja = false) =>
    draw(bankLine(id), { dict, ja }).rows.find((row) => surface(row) === part);
  assert.match(text(at(11880, '大', true), 'sent-word-en'), /大き/u);
  assert.match(text(at(14545, '者'), 'sent-word-en'), /person/u);
  assert.match(text(at(17292, '者', true), 'sent-word-en'), /人/u);
  assert.equal(text(at(3368, '東京'), 'sent-word-en'), 'Tokyo');
  assert.match(text(at(15740, '三'), 'sent-word-en'), /three/u);
  assert.match(text(at(15740, '人'), 'sent-word-en'), /people/u);
  assert.equal(text(at(15740, '人'), 'sent-word-read'), 'にん');
  assert.equal(at(15740, '人').click, undefined);
  for (const change of [{ r: '' }, { r: 'もの' }, { b: '物' }, { seq: '7' }, { senseName: true }]) {
    const wrong = { ...word('者', '者', 'しゃ', '接尾辞', false), ...change };
    const last = draw([noun('支持', 'しじ'), wrong], { dict }).rows.at(-1);
    assert.doesNotMatch(last.textContent, /person/u);
    assert.equal(last.click, undefined);
  }
});

test('time, counters and names do not borrow a tempting but incompatible meaning', () => {
  const dict = { '～日': { r: '～か', m: ['counter for days'] } };
  const line = (id) =>
    draw(bankLine(id), { dict })
      .rows.map((row) => text(row, 'sent-word-en'))
      .join(' ');
  assert.match(line(10299), /during/u); // 午前中
  assert.match(line(13303), /number of days/u);
  for (const id of [958, 10190, 13381]) assert.doesNotMatch(line(id), /during/u); // 体中・家中・国中
  for (const id of [991, 35105]) assert.doesNotMatch(line(id), /number of days/u); // 二日酔い, 17日 read as か
  assert.doesNotMatch(line(30620), /counter for people/u); // 2人 read as にん
  assert.doesNotMatch(line(8693), /\bnew\b/u); // 新幹線
  const japan = word('日本', '日本', 'にっぽん', '名詞', false);
  assert.match(draw([japan, particle('に')]).rows[0].textContent, /Japan/u);
  assert.doesNotMatch(draw([japan, noun('通運', 'つううん')]).rows[0].textContent, /Japan/u);
  const person = word('人', '人', 'じん', '接尾辞', false);
  assert.match(draw([japan, person]).rows.at(-1).textContent, /person from/u);
  for (const r of ['ひのもと', '']) {
    assert.doesNotMatch(draw([{ ...japan, r }, person]).rows.at(-1).textContent, /person from/u);
  }
});

test('an expression keeps its printed form, reading and grammar door at the exact occurrence', () => {
  for (const [id, spelling, key] of [
    [6265, 'に対して', 'nitaishite'],
    [11085, 'に対し', 'nitaishite'],
    [14906, 'に関して', 'nikanshite'],
    [19540, 'にとって', 'nitotte'],
    [23069, 'によると', 'niyoruto'],
    [35465, 'によれば', 'niyoruto'],
    [11903, 'によって', 'ni-yotte'],
    [25118, 'によって', 'ni-yotte'],
    [14424, 'として', 'toshite'],
    [8699, 'について', 'nitsuite'],
    [3893, 'ために', 'tame'],
  ]) {
    const tokens = bankLine(id);
    const { rows, clicked } = draw(tokens);
    const row = rows.find((x) => surface(x) === spelling);
    assert.ok(row, spelling);
    if (id === 6265) {
      assert.equal(text(row, 'sent-word-read'), 'にたいして');
      assert.match(row.textContent, /toward/u);
      assert.match(draw(tokens, { ja: true }).rows[1].textContent, /対象/u);
    }
    assert.equal(row.dataset.grammar, key);
    row.click();
    assert.deepEqual({ ...clicked[0].n }, { t: 'grammar', id: key });
    assert.equal(clicked[0].opts.invoker, row);
  }
  const repeated = draw(bankLine(42496));
  const sources = repeated.rows.filter((row) => row.dataset.grammar === 'niyoruto');
  assert.deepEqual(
    sources.map((row) => row.id),
    ['sent-part-2', 'sent-part-11'],
  );
  sources[1].click();
  assert.equal(repeated.clicked[0].opts.invoker, sources[1]);
  const marked = draw(bankLine(42496), { target: 'よる', targetOffset: 3 });
  assert.deepEqual(
    marked.rows.filter((row) => row.dataset.grammar === 'niyoruto').map((row) => row.id),
    ['sent-part-11'],
  );
});

test('the printed particle in a joined phrase keeps its page, including the keyboard route', () => {
  const source = corridorDeclarations('corridor.js', [
    'calendarPlanForSentence',
    'renderSentenceTokens',
  ]);
  const line = el('p', 'sent-reader');
  line.classList = { contains: (name) => name === 'sent-reader' };
  const menus = new Map();
  const renderLine = vm.runInNewContext(source + ';renderSentenceTokens', {
    ...calendar,
    el,
    document: { createTextNode: (t) => el('text', '', t) },
    S: { dials: {} },
    markTeFormAuxiliaries() {},
    markSenseContext() {},
    sentenceSource: () => null,
    phoneticAnnotationIndices: () => new Set(),
    wordRow: () => el('span'),
    displayPairs: (t) => [{ t: t.s }],
    wireReaderWordMenu: (span, door) => menus.set(span.id, door),
    installProseWordRoving() {},
    diveFromMini: () => false,
    swallowClickUntil: 0,
    openJapaneseLookup: () => assert.fail('a grouped particle opened a standalone word'),
  });
  const tokens = bankLine(42496);
  const partDoors = new Map();
  renderLine(line, tokens, { partDoors, targetLive: true });
  const { clicked } = draw(tokens, { partDoors, target: 'よる', targetOffset: 3 });
  assert.equal(menus.get('sent-token-2').target.kind, 'word');
  assert.equal(menus.get('sent-token-12').target.kind, 'word');
  for (const [at, id] of [
    [11, 'ni'],
    [13, 'to'],
  ]) {
    const span = withClass(line, 'sentence-tok').find((e) => e.id === 'sent-token-' + at);
    const door = menus.get(span.id);
    span.click({ detail: 1, stopPropagation() {} });
    const hit = clicked.at(-1);
    assert.ok(hit.slip);
    assert.equal(hit.opts.anchor, span);
    assert.deepEqual({ ...hit.n }, { t: 'particle', id });
    assert.equal(door.save, null);
    assert.equal(door.entryAvailable, true);
    door.openEntry('keyboard');
    assert.deepEqual({ ...clicked.at(-1).n }, { t: 'particle', id });
    assert.equal(clicked.at(-1).opts.invoker, span);
    assert.equal(clicked.at(-1).opts.instant, true);
  }
});

test('an article example keeps the target and source index on both sides of the phrase', () => {
  const article = JSON.parse(
    readFileSync(
      new URL('../prototypes/corridor/data/articles/archive/wikinews-7727.json', import.meta.url),
      'utf8',
    ),
  );
  const tokens = article.tokens.slice(64, 97);
  const dict = {
    混乱: { r: 'こんらん', m: ['disorder'] },
    対する: { r: 'たいする', m: ['to face'] },
  };
  for (const at of [10, 27]) {
    const menu = {};
    const { rows, clicked } = draw(tokens, {
      dict,
      article: true,
      target: tokens[at].b,
      targetOffset: at,
      partDoors: new Map([[9, { span: {}, menu }]]),
    });
    const group = rows.find((r) => r.dataset.grammar === 'nitaishite');
    assert.equal(!!group, at === 27);
    assert.equal(menu.target?.id, at === 27 ? 'ni' : undefined);
    const row = rows.find((r) => r.id === 'sent-part-' + at);
    row.click();
    assert.equal(clicked[0].n.id, tokens[at].b);
    assert.equal(clicked[0].n.from.index, 12 + at);
  }
  const cause = JSON.parse(
    readFileSync(
      new URL('../prototypes/corridor/data/articles/archive/wikinews-21410.json', import.meta.url),
      'utf8',
    ),
  ).tokens.slice(653, 704);
  const phrase = draw(cause, {
    article: true,
    target: '混乱',
    targetOffset: 19,
    dict: { によって: { r: 'によって', p: 'expression', m: ['according to', 'due to'] } },
  });
  const row = phrase.rows.find((r) => surface(r) === 'によって');
  assert.ok(row);
  assert.equal(text(row, 'sent-word-en'), 'due to');
  row.click();
  assert.equal(phrase.clicked[0].n.id, 'によって');
});

test('a selected verb, another reading or an attached ending keeps its own lookup', () => {
  const tokens = bankLine(6265);
  const dict = {
    対する: { r: 'たいする', m: ['to face'] },
    見落とす: { r: 'みおとす', m: ['to overlook'] },
  };
  const { rows, clicked } = draw(tokens, { dict, target: '対する', targetOffset: 2 });
  assert.equal(surface(rows[2]), '対し');
  rows[2].click();
  assert.equal(clicked[0].n.id, '対する');
  for (const change of [
    { r: 'なおし' },
    { b: '返す' },
    { c: false },
    { p: '名詞' },
    { seq: '9' },
    { sense: { seq: '9', k: 0 } },
  ]) {
    const parts = tokens.map((t, i) => (i === 2 ? { ...t, ...change } : t));
    assert.ok(!draw(parts, { dict }).rows.some((row) => row.dataset.grammar === 'nitaishite'));
  }
  const verb = draw(bankLine(22035), { dict }).rows;
  assert.equal(verb[6].dataset.word, '見落とす');
  assert.equal(verb[7].dataset.grammar, 'teiru');
  for (const [id, key] of [
    [19278, 'toshite'],
    [10411, 'toshite'],
    [16043, 'nitsuite'],
    [3480, 'ni-yotte'],
    [4448, 'ni-yotte'],
    [46198, 'niyoruto'],
    [44373, 'niyoruto'],
  ]) {
    assert.ok(!draw(bankLine(id)).rows.some((row) => row.dataset.grammar === key), String(id));
  }
});

test('an attached request or continuing action keeps its grammar link', () => {
  const stem = [noun('相手', 'あいて'), particle('に'), verb('対し', '対する', 'たいし')];
  for (const [ending, key] of [
    [verb('ください', 'ください'), 'tekudasai'],
    [verb('下さい', '下さる', 'ください'), 'tekudasai'],
    [verb('ください', 'くださる'), 'tekudasai'],
    [verb('いる', 'いる'), 'teiru'],
  ]) {
    const { rows, clicked } = draw([...stem, particle('て'), ending, quote]);
    assert.equal(surface(rows[2]), '対し');
    assert.equal(surface(rows[3]), 'て' + ending.s);
    rows[3].click();
    assert.equal(clicked[0].n.id, key);
  }
});

test('formal である follows the copula, never the place particle', () => {
  const dict = { である: { r: 'である', p: 'cop · godan verb', m: ['be', 'is'] } };
  for (const [id, spelling] of [
    [1688, 'である'],
    [16679, 'であろう'],
  ]) {
    const { rows, clicked } = draw(bankLine(id), { dict });
    const row = rows.find((r) => surface(r) === spelling);
    assert.ok(row, spelling);
    row.click();
    assert.equal(clicked[0].n.id, 'である');
    assert.equal(clicked[0].n.reading, 'である');
    assert.match(row.textContent, id === 1688 ? /formal/u : /probably/u);
  }
  const separate = draw([noun('会場', 'かいじょう'), particle('で'), bankLine(1688).at(-2)], {
    dict,
  });
  assert.deepEqual(separate.rows.map(surface), ['会場', 'で', 'ある']);
  for (const id of [33156, 26294]) {
    assert.ok(!draw(bankLine(id), { dict }).rows.some((r) => /probably/u.test(r.textContent)));
  }
});

test('retry for a sentence inherits the reading surface on light and dark paper', () => {
  const css = readFileSync(
    new URL('../prototypes/corridor/rooms/read.css', import.meta.url),
    'utf8',
  );
  const rule = /:is\(#sheet, #mini\) \.reader-context-retry\s*\{([^{}]*)\}/u.exec(css)?.[1];
  assert.ok(rule);
  for (const declaration of [
    'min-height: 44px',
    'appearance: none',
    'border: 0',
    'padding: 0',
    'background: transparent',
    'box-shadow: none',
    'cursor: pointer',
    'text-align: start',
    'text-decoration: underline',
    'color: var(--color-ink)',
  ]) {
    assert.ok(rule.includes(declaration + ';'), declaration);
  }
  assert.match(
    css,
    /\.reader-context-retry:focus-visible\s*\{[^{}]*outline:\s*2px solid currentColor/u,
  );
});

const contextEnglishSource = corridorDeclarations('corridor.js', [
  'readerContextEnglish',
  'articleEnglish',
]);
test('article translations at a sentence edge require more than shared punctuation', () => {
  const read = vm.runInNewContext(contextEnglishSource + ';articleEnglish');
  const entry = (lead, tail) => ({
    tokens: ['前', '。', lead, '本', 'だ', tail, '次'].map((s) => ({ s })),
    english: [
      [0, 3, 'Earlier.'],
      [3, 5, 'Yours.'],
      [5, 7, 'Later.'],
    ],
  });
  for (const mark of ['…', '」', '〕', '―', '　']) {
    assert.equal(read(entry(mark, '。'), 2, 4), 'Yours.');
  }
  assert.equal(read(entry('×', '月'), 2, 4), 'Earlier. Yours. Later.');
  assert.equal(read(entry('木', '。'), 2, 4), 'Earlier. Yours.');
  assert.equal(read(entry('木', '。'), 0, 3), 'Earlier.');
});

function passageTranslationFixture({ loaded = false } = {}) {
  const tokens = ['前', '。', '耳', 'と', '耳', '。', '次', '。'].map((s) => ({ s }));
  const p = { id: 'read', file: 'story.json', tokens };
  const sentence = { p, start: 2, end: 6, index: 4, quote: '耳と耳。' };
  const rows = [
    [0, 2, 'Before.'],
    [2, 6, 'One ear and the other.'],
    [6, 8, 'After.'],
  ];
  if (loaded) p.english = rows;
  const D = { passages: [p] },
    S = { view: 'reader', passageId: p.id },
    document = { activeElement: null };
  const line = el('p', 'reader-context-en');
  line.hidden = true;
  line.focus = () => {
    document.activeElement = line;
  };
  const requests = [];
  let alive = true,
    paints = 0;
  function ensureArticleEnglish() {
    return new Promise((done) =>
      requests.push((status = 200) => {
        if (status === 200) p.english = rows;
        else {
          p.englishMissed = true;
          p.englishAbsent = status === 404 || status === 410;
        }
        done(p.english || []);
      }),
    );
  }
  const button = (...args) => {
    const b = el(...args);
    b.getAttribute = (name) => b.attributes[name];
    b.removeAttribute = (name) => {
      delete b.attributes[name];
    };
    Object.defineProperty(b, 'isConnected', { get: () => line.children.includes(b) });
    return b;
  };
  const context = {
    D,
    S,
    document,
    queueMicrotask: globalThis.queueMicrotask,
    ensureArticleEnglish,
    el: button,
    tx: (_ja, en) => en,
    window: {},
  };
  const display = vm.runInNewContext(contextEnglishSource + ';readerContextEnglish', context);
  return {
    p,
    sentence,
    requests,
    line,
    D,
    S,
    document,
    rows,
    run: () =>
      display(
        line,
        sentence,
        () => alive,
        () => paints++,
      ),
    close: () => {
      alive = false;
    },
    paints: () => paints,
  };
}

test('Back from Word by word returns to the same lookup-only span across a reader repaint', () => {
  const src = corridorDeclarations('corridor.js', ['invokerKey', 'restoreDialogInvoker']);
  const jobs = [];
  const S = { view: 'reader', passageId: 'market', stack: [] };
  const anchor = {
    dataset: { index: '12', para: '0' },
    matches: (selector) => selector === '#reader .tok[data-index]',
  };
  const focused = [];
  let current;
  const { invokerKey, restoreDialogInvoker } = vm.runInNewContext(
    src + ';({ invokerKey, restoreDialogInvoker })',
    {
      S,
      requestAnimationFrame: (fn) => jobs.push(fn),
      readerTokenAtIndex: (index) => (Number(index) === 12 ? current : null),
      document: { querySelector: () => null },
      focusProseWord: (node) => {
        if (node) focused.push(node);
      },
    },
  );
  function back(dataset, leave = false) {
    S.dialogInvoker = invokerKey(anchor);
    current = { dataset };
    restoreDialogInvoker();
    assert.equal(S.dialogInvoker, null);
    if (leave) S.passageId = 'next';
    jobs.shift()();
  }
  back({ ...anchor.dataset });
  const replacement = current;
  assert.equal(focused[0], replacement);
  back({ ...anchor.dataset, targetKind: 'word' });
  back({ ...anchor.dataset, targetKind: 'particle' });
  back({ index: '12' });
  back({ index: '11', indexEnd: '12', para: '0' });
  back({ ...anchor.dataset }, true);
  assert.deepEqual(focused, [replacement]);
  assert.deepEqual(anchor.dataset, { index: '12', para: '0' });
});

test('a reader sentence shows only its own English, and only when the aligned range covers the word', async () => {
  const f = passageTranslationFixture({ loaded: true });
  f.run();
  await tick();
  assert.equal(f.requests.length, 0);
  assert.equal(f.line.hidden, false);
  assert.equal(f.line.lang, 'en');
  assert.equal(f.line.textContent, 'One ear and the other.');
  for (const mutate of [
    (g) => {
      g.p.english = [
        [2, 4, 'Wrong ear.'],
        [6, 8, 'After.'],
      ];
    },
    (g) => {
      g.p.english = [[0, 99, 'Wrong span.']];
    },
    (g) => {
      g.p.english = [null, [2, 6, 'Wrong source.']];
    },
    (g) => {
      g.p.english = [
        [2, 4, 'Earlier.'],
        [3, 6, 'Ambiguous alignment.'],
      ];
    },
    (g) => {
      g.p.english = [
        [2, 5, 'Wrong type.'],
        [5, 6, {}],
      ];
    },
    (g) => {
      g.sentence.quote = '耳';
    },
    (g) => {
      g.sentence.index = 6;
    },
    (g) => {
      g.p.english = [];
    },
    (g) => {
      g.p.file = '';
    },
  ]) {
    const g = passageTranslationFixture({ loaded: true });
    mutate(g);
    g.run();
    await tick();
    assert.equal(g.line.textContent, '');
    assert.equal(g.line.hidden, true);
  }
});

test('a slow translation cannot follow the reader or paint into a replacement or closed card', async () => {
  for (const change of [
    (f) => f.close(),
    (f) => {
      f.S.view = 'shelf';
    },
    (f) => {
      f.S.passageId = 'other';
    },
    (f) => {
      f.p.file = 'different.json';
    },
    (f) => {
      f.p.tokens = [...f.p.tokens];
    },
    (f) => {
      f.p.tokens[4].s = '口';
    },
    (f) => {
      f.D.passages = [{ ...f.p }];
    },
    (f) => {
      f.line.isConnected = false;
    },
  ]) {
    const f = passageTranslationFixture();
    f.run();
    await tick();
    assert.equal(f.requests.length, 1);
    change(f);
    f.requests[0]();
    await tick();
    assert.equal(f.line.textContent, '');
    assert.equal(f.paints(), 0);
  }
});

test('returning to an article entry settles its own English once, including failed and retried requests', async () => {
  for (const retrying of [false, true]) {
    for (const status of [200, 503, 410]) {
      const f = passageTranslationFixture();
      const remount = f.run();
      await tick();
      if (retrying) {
        f.requests[0](503);
        await tick();
        f.line.children[0].click({ stopPropagation() {} });
      }
      const sent = retrying ? 2 : 1;
      assert.equal(f.requests.length, sent);
      const prior = f.line.textContent;
      f.line.isConnected = false;
      f.requests.at(-1)(status);
      await tick();
      assert.equal(f.line.textContent, prior);
      const paints = f.paints();
      remount();
      await tick();
      assert.equal(f.paints(), paints);
      f.line.isConnected = true;
      remount();
      remount();
      await tick();
      assert.equal(f.requests.length, sent);
      assert.equal(f.paints(), paints + 1);
      if (status === 200) assert.equal(f.line.textContent, 'One ear and the other.');
      else if (status === 503) {
        assert.equal(f.line.children.length, 1);
        const btn = f.line.children[0];
        assert.equal(btn.textContent, 'Retry English');
        assert.notEqual(btn.getAttribute('aria-disabled'), 'true');
        btn.click({ stopPropagation() {} });
        btn.click({ stopPropagation() {} });
        assert.equal(f.requests.length, sent + 1);
        f.requests.at(-1)(200);
        await tick();
        assert.equal(f.line.textContent, 'One ear and the other.');
      } else if (retrying) {
        assert.equal(f.line.textContent, 'No English is available for this sentence.');
      } else assert.equal(f.line.hidden, true);
      assert.equal(f.document.activeElement, null);
    }
  }
  const wait = passageTranslationFixture();
  wait.line.isConnected = false;
  const initial = wait.run();
  await tick();
  assert.equal(wait.requests.length, 0);
  wait.line.isConnected = true;
  initial();
  initial();
  await tick();
  assert.equal(wait.requests.length, 1);
  wait.requests[0]();
  await tick();
  initial();
  assert.equal(wait.paints(), 1);
  for (const change of [
    (f) => f.close(),
    (f) => {
      f.S.passageId = 'other';
    },
    (f) => {
      f.p.file = 'old';
    },
    (f) => {
      f.p.tokens[4].s = '口';
    },
  ]) {
    const g = passageTranslationFixture();
    const remount = g.run();
    await tick();
    g.line.isConnected = false;
    g.requests[0]();
    await tick();
    g.line.isConnected = true;
    change(g);
    remount();
    await tick();
    assert.equal(g.paints(), 0);
    assert(g.line.hidden);
  }
  assert.match(
    corridorDeclarations('corridor.js', ['renderLayer']),
    /prebuilt\.refreshReaderContext\?\.\(\)/u,
  );
});

test('a transient English miss has one retry, repeated taps do not multiply requests and focus returns to the text', async () => {
  const f = passageTranslationFixture();
  f.run();
  await tick();
  f.requests[0](503);
  await tick();
  const retry = f.line.children[0];
  assert.equal(retry.textContent, 'Retry English');
  f.document.activeElement = retry;
  const tap = () => retry.click({ stopPropagation() {} });
  tap();
  tap();
  await tick();
  assert.equal(f.requests.length, 2);
  assert.equal(retry.getAttribute('aria-disabled'), 'true');
  f.requests[1](503);
  await tick();
  assert.deepEqual(f.line.children, [retry]);
  assert.equal(retry.getAttribute('aria-disabled'), undefined);
  tap();
  f.requests[2]();
  await tick();
  assert.equal(f.line.textContent, 'One ear and the other.');
  assert.equal(f.document.activeElement, f.line);
  for (const status of [404, 410]) {
    const g = passageTranslationFixture();
    g.run();
    await tick();
    g.requests[0](status);
    await tick();
    assert.equal(g.line.textContent, '');
    assert.equal(g.line.hidden, true);
    assert.equal(g.line.children.length, 0);
    const h = passageTranslationFixture();
    h.run();
    await tick();
    h.requests[0](503);
    await tick();
    const press = h.line.children[0];
    h.document.activeElement = press;
    press.click({ stopPropagation() {} });
    h.requests[1](status);
    await tick();
    assert.equal(h.line.children.length, 0);
    assert.equal(h.line.textContent, 'No English is available for this sentence.');
    assert.equal(h.document.activeElement, h.line);
    assert.equal(h.line.hidden, false);
  }
});

test('reader entry capture copy stays truthful on the open full entry', () => {
  const text = vm.runInNewContext(
    corridorDeclarations('modules/capture.mjs', ['readerCaptureReason']) + ';readerCaptureReason',
    { el, tx: (_ja, en) => en },
  );
  const reason = text({ id: '産霊', readerChoice: { state: 'none' } });
  assert.equal(reason.id, 'reader-choice-capture');
  assert.match(reason.textContent, /can't be saved|can’t be saved/u);
  assert.doesNotMatch(reason.textContent, /Full entry looks it up/u);
});

test('the humble request on an opened example differs from a report of what the speaker saw', () => {
  for (const id of [9486, 12093]) {
    const note = readEnding(bankLine(id));
    assert.equal(note.phrase, '拝見できますか');
    assert.match(note.ja, /へりくだ.+見てもいい/u);
    assert.match(note.en, /humble.+permission/u);
  }
  for (const id of [34017, 45539, 45831]) {
    const note = readEnding(bankLine(id));
    assert.equal(note.phrase, '拝見しました');
    assert.match(note.en, /humble.+past/u);
    assert.doesNotMatch(note.en, /permission/u);
  }
  const text = bankLine(12093);
  assert.equal(readEnding(text.filter((t) => t.s !== 'でき')), null);
  assert.equal(
    readEnding(text.map((t) => (t.s === '拝見' ? { ...t, b: '拝む', p: '動詞' } : t))),
    null,
  );
  assert.equal(readEnding(text.slice(0, -1)), null);
  assert.equal(readEnding([...bankLine(9486), ...text]), null);
  assert.equal(readEnding([]), null);
});

test('requests and instructions require matching verb, particle and auxiliary tokens', () => {
  for (const id of [674, 800, 33375, 46189])
    assert.equal(readEnding(bankLine(id)), null, String(id));
  // A polite question can contain ください but must never open the imperative lesson.
  for (const id of [16635, 21580, 28152, 33614, 17072, 18358, 21809, 34183]) {
    const question = readEnding(bankLine(id));
    assert.match(question.phrase, /(?:ください|下さい)ま(?:す|せん)か$/u);
    assert.equal(question.grammar, undefined);
    assert.match(
      question.en,
      question.phrase.endsWith('ませんか') ? /Would you mind/ : /Could you/,
    );
  }
  const positive = readEnding(bankLine(18373));
  assert.equal(positive.phrase, 'つないでください');
  assert.equal(positive.grammar, 'tekudasai');
  assert.doesNotMatch(positive.en, /don’t/u);
  const negative = readEnding(bankLine(8461));
  assert.match(negative.en, /don’t/u);
  assert.equal(negative.grammar, undefined);
  for (const id of [16426, 8968, 17549]) {
    const tip = readEnding(bankLine(id));
    assert.match(tip.en, /have to/);
    assert.match(tip.ja, /必要/u);
  }
  assert.equal(readEnding(bankLine(3365)).grammar, 'tewaikenai');
  assert.equal(
    readEnding(bankLine(3365).map((t) => (t.s === 'て' ? { ...t, p: '名詞' } : t))),
    null,
  );
  assert.equal(readEnding(bankLine(11042)).grammar, 'temoii');
  assert.match(readEnding(bankLine(710)).en, /Shall we/);
  assert.match(readEnding(bankLine(4071)).en, /Could you/);
});

test('the learner sees the whole action without changing the matched ending or the sentence', () => {
  for (const [id, phrase] of [
    [1511, '黙っていなさい'],
    [8968, '前払いしなければならない'],
    [11042, '入浴してもいいですか'],
    [11403, '疲れ果ててしまった'],
    [12093, '拝見できますか'],
    [13633, 'ほっときなさい'],
    [13655, '持ってきてください'],
    [16426, 'お詫びしなければなりません'],
    [18177, '切りすぎないでください'],
    [20290, '冷え切ってしまった'],
    [23515, '冷え切ってしまいました'],
    [44031, '相まみえることになった'],
  ]) {
    const line = bankLine(id);
    const tip = readEnding(line);
    assert.equal(tip.phrase, phrase, String(id));
    assert.ok(
      line
        .map((t) => t.s)
        .join('')
        .endsWith(phrase + '。'),
    );
  }
  assert.equal(readEnding(bankLine(20290)).grammar, 'teshimau');
  assert.equal(readEnding(bankLine(1511)).grammar, 'nasai');
  assert.equal(readEnding(bankLine(44031)).grammar, 'kotoninaru');
});

test('compound actions keep only the noun group used with the verb', () => {
  for (const [id, action] of [
    [12462, '煮沸消毒'],
    [13605, 'ドレスアップ'],
    [17918, '署名押印'],
    [21465, '６等分'],
    [26960, 'モーニングコール'],
    [30556, '定期購読'],
    [30944, 'ウォーミングアップ'],
    [33642, '確定申告'],
  ]) {
    assert.ok(readEnding(bankLine(id)).phrase.startsWith(action + 'し'), String(id));
  }
  for (const [id, action] of [
    [13846, 'ジョギング'],
    [18586, '配達'],
    [24820, 'チェック'],
    [28198, 'プレイ'],
  ]) {
    assert.ok(readEnding(bankLine(id)).phrase.startsWith(action), String(id));
  }
});

test('questions about amounts and places use the sentence around the ending', () => {
  const amount = readEnding(bankLine(4244));
  assert.match(amount.en, /measurement/u);
  assert.match(amount.ja, /数値/u);
  const place = readEnding(bankLine(31625));
  assert.match(place.en, /where/u);
  assert.match(place.ja, /どこ/u);
  assert.doesNotMatch(place.en, /Could you/u);
  for (const id of [4071, 30766, 30950, 32132])
    assert.match(readEnding(bankLine(id)).en, /Could you/u);
});

test('the phrase remains legible without a lesson and only verified lessons become buttons in both languages', () => {
  const routes = [
    [97, 'nasai'],
    [124, 'mashou'],
    [689, 'tekudasai'],
    [45967, 'tekudasai'],
    [2140, 'tsumori'],
    [511, 'tai'],
    [13685, 'temiru'],
    [3365, 'tewaikenai'],
    [4282, 'teshimau'],
    [7443, 'tehoshii'],
    [7930, 'age-kure-morau'],
    [8968, 'nakerebanaranai'],
    [10614, 'hougaii'],
    [11042, 'temoii'],
    [13846, 'kotonisuru'],
    [13974, 'kotogadekiru'],
    [14075, 'kamoshirenai'],
    [19636, 'takotogaaru'],
    [38167, 'kotoninaru'],
  ];
  for (const lang of ['ja', 'en']) {
    const doors = [];
    let available = grammar;
    const show = vm.runInNewContext(phraseSource + ';renderSentenceEnding', {
      el,
      tx: (ja, en) => (lang === 'ja' ? ja : en),
      GRAMMARS: () => available,
      go: (node, flags) => doors.push({ node, flags }),
    });
    for (const [id, lesson] of routes) {
      const s = el('div');
      const tokens = bankLine(id);
      show(s, tokens);
      const [strip] = s.children;
      assert.equal(strip.dataset.japaneseLookup, 'off');
      const [button, detail] = strip.children;
      assert.equal(button.tag, 'button', String(id));
      assert.equal(button.type, 'button');
      assert.equal(button.dataset.uiContentValue, button.textContent);
      assert.ok(button.attributes['aria-label'].includes(button.textContent));
      assert.equal(button.children[0].lang, 'ja');
      assert.ok(
        tokens
          .map((t) => t.s)
          .join('')
          .slice(0, -1)
          .endsWith(button.textContent),
      );
      assert.equal(detail.lang, lang);
      assert.equal(detail.textContent, readEnding(tokens)[lang]);
      assert.ok(detail.textContent.length > 10);
      assert.doesNotMatch(detail.textContent, /undefined|null/);
      if (lang === 'ja') assert.doesNotMatch(detail.textContent, /[a-z]/i);
      button.click();
      const opened = doors.pop();
      assert.equal(opened.node.t, 'grammar');
      assert.equal(opened.node.id, lesson, String(id));
      assert.equal(opened.flags.invoker, button);
    }
    available = [];
    const host = el('div');
    show(host, bankLine(33375));
    assert.equal(host.children.length, 0);
    show(host, bankLine(689));
    show(host, bankLine(12093));
    assert.equal(host.children.length, 2);
    for (const strip of host.children) {
      assert.equal(strip.children[0].tag, 'strong');
      assert.equal(strip.children[0].click, undefined);
    }
    assert.equal(doors.length, 0);
  }
});

test('a part that explains itself says so on the line and in the breakdown, with nothing to save', () => {
  const drawSource =
    corridorDeclarations('corridor.js', ['calendarPlanForSentence', 'renderSentenceTokens']) +
    corridorDeclarations('modules/word-entry.mjs', ['guidePartMenu']);
  const phrase = [
    'ATMだけの店',
    'えーてぃーえむだけのみせ',
    'a shop with only a cash machine',
    [
      [3, 7, -16, ['現金を出し入れする機械', 'cash machine']],
      [2, 2, -10, 'だけ', ['それだけに限る', 'only']],
      [1, 1, -10],
      [1, 2, 1],
    ],
  ];
  for (const ja of [true, false]) {
    const said = (note) => note[ja ? 0 : 1];
    const tokens = guidePhraseTokens(phrase);
    const slips = [];
    const pages = [];
    const lineFor = (contextId) => {
      const menus = [];
      const line = el('p', 'use-ja');
      line.classList = { contains: () => false };
      vm.runInNewContext(drawSource + ';renderSentenceTokens', {
        ...calendar,
        el: (...args) => Object.assign(el(...args), { classList: { contains: () => false } }),
        S: { dials: { furigana: 0 } },
        D: { dict: {}, kanji: {}, passages: [] },
        PARTICLES: [{ id: 'dake', p: 'だけ', r: 'だけ' }],
        bi: () => !ja,
        tx: (a, b) => (ja ? a : b),
        document: { createTextNode: (value) => el('text', '', value) },
        markTeFormAuxiliaries() {},
        markSenseContext() {},
        sentenceSource: () => null,
        phoneticAnnotationIndices: () => new Set(),
        wordRow: () => el('span'),
        displayPairs: (t) => t.f,
        wireReaderWordMenu: (_, menu) => menus.push(menu),
        installProseWordRoving() {},
        openSlip: (page, options) => slips.push({ page, ...options }),
        go: (page) => pages.push(page),
      })(line, tokens, { contextId, guideIndex: 0 });
      return menus;
    };
    const [machine, only] = lineFor('guide');
    machine.quickLook('keyboard');
    only.quickLook('pointer');
    assert.deepEqual(
      slips.map(({ page, focus, key, look }) => [page?.id, focus, key, look.label, look.gloss]),
      [
        [undefined, true, '', 'ATM', said(tokens[0].guideNote)],
        ['dake', false, '', 'だけ', said(tokens[1].guideNote)],
      ],
    );
    assert.equal(slips[0].look.reading, 'えーてぃーえむ');
    assert.ok(slips.every(({ look }) => look.glossLang === (ja ? 'ja' : 'en')));
    assert.deepEqual(
      [machine.save, machine.entryAvailable, machine.target.kind],
      [null, false, 'phrase'],
    );
    assert.deepEqual([only.save, only.entryAvailable, only.target.kind], [null, true, 'particle']);
    only.openEntry('keyboard');
    assert.deepEqual({ ...pages[0] }, { t: 'particle', id: 'dake' });
    // outside its own line the same token is plain text and ordinary words
    assert.equal(lineFor('bank').length, 3);

    const { rows } = draw(tokens, { ja, guidePhrase: true });
    assert.deepEqual(rows.slice(0, 2).map(surface), ['ATM', 'だけ']);
    assert.deepEqual(
      rows.slice(0, 2).map((row) => text(row, 'sent-word-en')),
      tokens.slice(0, 2).map((t) => said(t.guideNote)),
    );
    assert.equal(rows[0].tag, 'div');
    assert.notEqual(text(draw(tokens, { ja }).rows[0], 'sent-word-en'), said(tokens[0].guideNote));
  }
});

test('a checked sense of a kanji word waits for its dictionary row, as a kana word does', async () => {
  const t = { ...noun('生地', 'きじ'), guideSense: { seq: '1379330', k: 1, lead: 1 } };
  let ready = false;
  const { rows } = draw([t], {
    guidePhrase: true,
    waitForSense: () => !ready,
    warmSense: async () => {
      ready = true;
    },
    lead: () => (ready ? 'batter' : 'cloth'),
    door: (token) => (ready ? { ...token, sense: token.guideSense } : token),
  });
  assert.notEqual(text(rows[0], 'sent-word-en'), 'cloth');
  await tick();
  assert.equal(text(rows[0], 'sent-word-en'), 'batter');
});

test('exact surfaces, polite form and particle retain their own dictionary doors', () => {
  const tokens = [
    noun('搭乗', 'とうじょう'),
    noun('券', 'けん'),
    particle('を'),
    noun('拝見', 'はいけん'),
    ...shimasu,
    quote,
  ];
  const before = JSON.stringify(tokens);
  const { rows, clicked } = draw(tokens);
  assert.deepEqual(rows.map(surface), ['搭乗', '券', 'を', '拝見', 'します']);
  assert.match(rows[2].textContent, /object/u);
  assert.equal(rows[2].tag, 'button');
  rows[2].click();
  assert.equal(clicked[0].n.t, 'particle');
  assert.equal(clicked[0].n.id, 'wo');
  assert.equal(clicked[0].opts.invoker, rows[2]);
  assert.match(rows[4].textContent, /する/u);
  assert.match(rows[4].textContent, /polite/iu);
  assert.equal(rows[4].dataset.word, 'する');
  rows[4].click();
  assert.equal(clicked[1].n.id, 'する');
  assert.equal(clicked[1].n.reading, 'する');
  assert.equal(JSON.stringify(tokens), before);
});

test('the license compound requires the combined reading and a real dictionary entry', () => {
  const tokens = [
    noun('免許', 'めんきょ'),
    word('証', '証', 'しょう', '接尾辞', false),
    particle('を'),
    noun('拝見', 'はいけん'),
    word('でき', 'できる', 'でき', '動詞'),
    masu,
    particle('か'),
    quote,
  ];
  const { rows, clicked } = draw(tokens);
  assert.deepEqual(rows.map(surface), ['免許証', 'を', '拝見', 'できます', 'か']);
  assert.equal(text(rows[0], 'sent-word-read'), 'めんきょしょう');
  assert.match(rows[0].textContent, /license/u);
  assert.equal(rows[0].dataset.word, '免許証');
  rows[0].click();
  assert.equal(clicked[0].n.id, '免許証');
  rows[3].click();
  assert.equal(clicked[1].n.id, 'できる');
  assert.equal(clicked[1].n.reading, 'できる');
  assert.equal(text(rows[3], 'sent-word-read') || '', '');
  const other = draw(tokens, {
    dict: { 免許証: { r: 'あかし', m: ['unrelated'] } },
  });
  assert.deepEqual(other.rows.slice(0, 2).map(surface), ['免許', '証']);
  assert.doesNotMatch(other.root.textContent, /unrelated|proof/u);
});

test('source occurrence offsets include punctuation and auxiliaries and repeated lemmas', () => {
  const writing = word('書き', '書く', 'かき', '動詞');
  const tokens = [writing, masu, quote, writing, masu, quote];
  const { rows, clicked } = draw(tokens, { article: true });
  assert.deepEqual(rows.map(surface), ['書きます', '書きます']);
  assert.equal(text(rows[0], 'sent-word-read'), 'かきます');
  assert.match(rows[0].textContent, /書く/u);
  rows[0].click();
  rows[1].click();
  assert.deepEqual(
    clicked.map((x) => x.n.from.index),
    [12, 15],
  );
  assert.deepEqual(
    clicked.map((x) => x.n.from.passage),
    ['a', 'a'],
  );
});

test('a name without a verified meaning stays legible and no false particle is linked', () => {
  const tokens = [
    word('泉', '泉', 'いずみ', '名詞', false),
    particle('は'),
    word('し', 'する', 'し', '動詞'),
    masu,
    quote,
  ];
  const { rows } = draw(tokens, { ja: true });
  assert.deepEqual(rows.map(surface), ['泉', 'は', 'します']);
  assert.equal(text(rows[0], 'sent-word-read'), 'いずみ');
  assert.equal(rows[0].click, undefined);
  assert.doesNotMatch(rows[0].textContent, /›/u);
  assert.match(rows[1].textContent, /主題/u);
  assert.equal(text(rows[1], 'sent-word-read'), 'わ');
  assert.match(rows[2].textContent, /丁寧/u);
  assert.doesNotMatch(rows[2].textContent, /polite/iu);
});

test('a guide noun waits for its sense instead of offering the homophone’s particle meaning', async () => {
  for (const mode of ['settled', 'refused', 'still pending', 'replaced', 'kept']) {
    const token = noun('もの', 'もの');
    let refined = false;
    const { rows, clicked } = draw([token, particle('が')], {
      guidePhrase: true,
      lead: () => (refined ? 'thing' : 'indicates reason or excuse'),
      door: (t) => (refined ? { ...t, seq: 'correct' } : t),
      waitForSense: () => !refined,
      warmSense: async (t) => {
        assert.equal(t, token);
        if (mode === 'refused') throw Error('offline');
        refined = mode !== 'still pending';
      },
    });
    const [initial, neighbour] = rows;
    assert.equal(initial.tag, 'div');
    assert.equal(text(initial, 'sent-word-en'), 'noun');
    assert.doesNotMatch(initial.textContent, /indicates reason/u);
    if (mode === 'kept') initial.isConnected = false;
    if (mode === 'replaced') initial.replaceWith(el('span', 'other', 'other'));
    await tick();
    assert.equal(rows[1], neighbour);
    if (mode === 'settled' || mode === 'kept') {
      assert.equal(text(rows[0], 'sent-word-en'), 'thing');
      rows[0].click();
      assert.equal(clicked[0].n.seq, 'correct');
      assert.equal(clicked[0].n.from, undefined);
    } else if (mode === 'replaced') assert.equal(rows[0].textContent, 'other');
    else assert.equal(rows[0], initial);
  }
});

test('after a late dictionary answer a bank link follows that exact reading and sequence', async () => {
  let resolved = false;
  const tokens = [noun('市場', 'いちば')];
  const { rows, clicked } = draw(tokens, {
    lead: () => (resolved ? 'market' : ''),
    door: (t) => (resolved ? { ...t, seq: 'correct' } : t),
    pending: async () => {
      resolved = true;
      return [];
    },
  });
  await tick();
  assert.match(rows[0].textContent, /market/u);
  rows[0].click();
  assert.equal(clicked[0].n.id, '市場');
  assert.equal(clicked[0].n.reading, 'いちば');
  assert.equal(clicked[0].n.seq, 'correct');
});

test('a failed lookup leaves text and reading, not a blank actionable row', async () => {
  const { rows } = draw([noun('拝読', 'はいどく'), quote], {
    pending: async () => {
      throw Error('offline');
    },
  });
  await tick();
  assert.equal(surface(rows[0]), '拝読');
  assert.equal(text(rows[0], 'sent-word-read'), 'はいどく');
  assert.equal(rows[0].click, undefined);
  assert.notEqual(rows[0].tag, 'button');
  assert.doesNotMatch(rows[0].textContent, /›/u);
});

test('a target keeps its own identity and no missing reading is reconstructed', () => {
  const pair = [noun('免許', 'めんきょ'), word('証', '証', 'しょう', '接尾辞', false)];
  assert.deepEqual(draw(pair, { target: '免許' }).rows.map(surface), ['免許', '証']);
  assert.deepEqual(draw(pair, { article: true }).rows.map(surface), ['免許', '証']);
  const { rows } = draw([word('書き', '書く', '', '動詞'), masu]);
  assert.equal(text(rows[0], 'sent-word-read') || '', '');
});

test('quantities and counters retain the printed number without a made-up pronunciation', () => {
  const { rows } = draw(
    [word('２', '２', '', '名詞', false), word('枚', '枚', 'まい', '接尾辞', false), quote],
    {
      dict: {
        枚: { r: 'まい', p: 'counter', m: ['counter for flat objects'] },
      },
    },
  );
  assert.deepEqual(rows.map(surface), ['２', '枚']);
  assert.equal(rows[0].click, undefined);
  assert.equal(text(rows[0], 'sent-word-read') || '', '');
  assert.equal(text(rows[1], 'sent-word-read'), 'まい');
  assert.match(rows[1].textContent, /counter/u);
});

test('a written adverb with its own attested reading does not inherit an adjective meaning', () => {
  const tokens = [
    word('ひどく', 'ひどい', 'ひどく', '形容詞'),
    word('辛い', '辛い', 'からい', '形容詞'),
  ];
  const { rows, clicked } = draw(tokens, {
    dict: {
      ひどい: { r: 'ひどい', p: 'i-adjective', m: ['cruel'] },
      ひどく: { r: 'ひどく', p: 'adverb', m: ['terribly'] },
      辛い: { r: 'からい', m: ['spicy'] },
    },
  });
  assert.match(rows[0].textContent, /terribly/u);
  assert.doesNotMatch(rows[0].textContent, /cruel/u);
  rows[0].click();
  assert.equal(clicked[0].n.id, 'ひどく');
  assert.equal(clicked[0].n.reading, 'ひどく');
});

test('only an actual final question marker is labeled as a question', () => {
  const { rows } = draw([noun('拝見', 'はいけん'), ...shimasu, particle('か'), quote]);
  assert.match(rows.at(-1).textContent, /question/iu);
  assert.doesNotMatch(rows.at(-1).textContent, /\bor\b/iu);
});

const aux = (s, b) => word(s, b, s, '助動詞', false);
const deshita = [aux('でし', 'です'), aux('た', 'た')];
const datta = [aux('だっ', 'だ'), aux('た', 'た')];

test('past copulas stay intact with a localized explanation and no manufactured door', () => {
  for (const [tokens, label, polite] of [
    [deshita, 'でした', true],
    [datta, 'だった', false],
  ]) {
    const { rows } = draw([noun('昨日', 'きのう'), ...tokens, quote]);
    assert.deepEqual(rows.map(surface), ['昨日', label]);
    assert.match(rows[1].textContent, /past/iu);
    assert.equal(/polite/iu.test(rows[1].textContent), polite);
    assert.equal(rows[1].click, undefined);
    const japanese = draw(tokens, { ja: true }).rows[0];
    assert.match(japanese.textContent, /過去/u);
    assert.equal(/丁寧/u.test(japanese.textContent), polite);
  }
});

test('a predicate with でいっぱい keeps its grammatical meaning separate from adverbial いっぱい', () => {
  const subject = noun('聴衆', 'ちょうしゅう');
  const { rows, clicked } = draw([
    subject,
    particle('で'),
    noun('いっぱい', 'いっぱい'),
    ...datta,
    quote,
  ]);
  assert.deepEqual(rows.map(surface), ['聴衆', 'で', 'いっぱい', 'だった']);
  assert.match(rows[1].textContent, /with/iu);
  rows[1].click();
  assert.equal(clicked[0].n.id, 'de');
  assert.match(rows[2].textContent, /full/iu);
  assert.equal(rows[2].click, undefined);
  assert.doesNotMatch(rows[2].textContent, /cup|glass/iu);
  const adverb = draw([
    noun('中', 'なか'),
    particle('で'),
    word('いっぱい', 'いっぱい', 'いっぱい', '副詞'),
    noun('虫', 'むし'),
  ]);
  assert.doesNotMatch(adverb.rows[2].textContent, /full/iu);
  const unrelated = draw([particle('で'), noun('いっぱい', 'いっぱい'), noun('虫', 'むし')]);
  assert.doesNotMatch(unrelated.rows[1].textContent, /full/iu);
});

test('clause-final が and nominalizing の avoid noun-only explanations', () => {
  const { rows } = draw([
    ...shimasu,
    particle('が'),
    noun('拝見', 'はいけん'),
    word('する', 'する', 'する', '動詞'),
    particle('の'),
    particle('が'),
  ]);
  assert.doesNotMatch(rows[1].textContent, /subject/iu);
  assert.match(rows[1].textContent, /clause/iu);
  assert.match(rows.at(-2).textContent, /noun/iu);
  assert.match(rows.at(-1).textContent, /subject/iu);
});

test('a number and a name get plain information even without a verified dictionary entry', () => {
  const { rows } = draw([
    word('２', '２', '', '名詞', false),
    word('泉', '泉', 'いずみ', '名詞', false),
  ]);
  assert.match(rows[0].textContent, /number/iu);
  assert.match(rows[1].textContent, /noun/iu);
  assert.equal(rows[1].click, undefined);
});

test('a highlighted occurrence stays at its position and opens with its reading and sense', () => {
  const one = noun('拝見', 'はいけん'),
    two = { ...one, seq: 20, sense: { seq: 20, k: 1 } };
  const { rows, clicked } = draw([one, particle('か'), two], {
    target: '拝見',
    targetOffset: 2,
  });
  const marked = rows.filter((r) => Object.hasOwn(r.children[0].dataset, 'sentenceTarget'));
  assert.deepEqual(marked, [rows[2]]);
  assert.match(rows[1].textContent, /\bor\b/u);
  marked[0].click();
  assert.equal(clicked[0].n.id, '拝見');
  assert.equal(clicked[0].n.reading, 'はいけん');
  assert.equal(clicked[0].n.seq, 20);
  assert.equal(clicked[0].n.sense.k, 1);
});

test('a name or mismatched reading cannot borrow a dictionary gloss or link', () => {
  for (const patch of [{ senseName: true }, { unfit: true }]) {
    const item = noun('拝見', 'はいけん');
    const { rows } = draw([item], { door: () => ({ ...item, ...patch }) });
    assert.equal(rows[0].click, undefined);
    assert.doesNotMatch(rows[0].textContent, /seeing/u);
  }
});

test('an attested written request keeps its own meaning and entry', () => {
  const req = word('ください', 'くださる', 'ください', '動詞');
  const entries = {
    ください: { r: 'ください', p: 'expression', m: ['please'] },
    くださる: { r: 'くださる', p: 'verb', m: ['to give'] },
  };
  const { rows, clicked } = draw([req], { dict: entries });
  assert.match(rows[0].textContent, /please/u);
  rows[0].click();
  assert.equal(clicked[0].n.id, 'ください');
  const selected = draw([req], { dict: entries, target: 'くださる' });
  assert.equal(selected.rows[0].dataset.word, 'くださる');
});

const indexed = (head, reading, tags, seq = '1') => {
  const row = [seq, head, reading];
  row[12] = tags.map((list, i) => [i, i + 1, list, [], []]);
  return row;
};

test('the heading shows the exact word, reading and attested register and opens the same entry', () => {
  const target = '拝見';
  const entries = [[target, [indexed(target, 'はいけん', [['hum', 'pol']])]]];
  const { rows, focus, clicked } = draw(
    [noun('搭乗', 'とうじょう'), particle('を'), noun(target, 'はいけん'), ...shimasu],
    { target, entries },
  );
  assert.equal(text(focus, 'sent-focus-word'), target);
  assert.equal(text(focus, 'sent-focus-reading'), 'はいけん');
  assert.match(focus.textContent, /seeing/u);
  assert.match(focus.textContent, /humble/iu);
  const heading = withClass(focus, 'sent-focus-entry')[0];
  assert.equal(heading.tag, 'button');
  heading.click();
  rows[2].click();
  assert.deepEqual(clicked[0].n, clicked[1].n);
  assert.equal(clicked[0].opts.invoker, heading);
  assert.match(
    draw([noun(target, 'はいけん')], { target, entries, ja: true }).focus.textContent,
    /謙譲/u,
  );
});

test('a contextual register never crosses a spelling, reading, sense boundary or ambiguous entry', () => {
  const target = '拝見';
  const correct = indexed(target, 'はいけん', [['hum']]);
  for (const list of [
    [indexed('別の語', 'はいけん', [['hum']])],
    [indexed(target, 'べつ', [['hum']])],
    [indexed(target, 'はいけん', [['hum'], []])],
    [indexed(target, 'はいけん', [['hon', 'pol', 'hum', 'uk'], ['hon']])],
    [indexed(target, 'はいけん', [['hum'], ['hum', 'hon']])],
    [correct, indexed(target, 'はいけん', [[]], '2')],
  ]) {
    const { focus } = draw([noun(target, 'はいけん')], {
      target,
      entries: [[target, list]],
    });
    assert.match(focus.textContent, /seeing/u);
    assert.doesNotMatch(focus.textContent, /humble|honorific/iu);
  }
});

test('the focused position leads in the exact inflected form, not the first matching lemma', () => {
  const { focus, clicked } = draw(
    [
      word('書く', '書く', 'かく', '動詞'),
      particle('か'),
      word('書き', '書く', 'かき', '動詞'),
      masu,
    ],
    { target: '書く', targetOffset: 2, article: true },
  );
  assert.equal(text(focus, 'sent-focus-word'), '書きます');
  assert.equal(text(focus, 'sent-focus-reading'), 'かきます');
  withClass(focus, 'sent-focus-entry')[0].click();
  assert.equal(clicked[0].n.from.index, 14);
  assert.equal(clicked[0].n.id, '書く');
});

test('a non-entry heading stays readable without presenting a dead button', () => {
  const { focus } = draw([word('泉', '泉', 'いずみ', '名詞', false)], {
    target: '泉',
  });
  assert.equal(text(focus, 'sent-focus-word'), '泉');
  assert.equal(text(focus, 'sent-focus-reading'), 'いずみ');
  assert.equal(all(focus).filter((x) => x.tag === 'button').length, 0);
  assert.doesNotMatch(focus.textContent, /›/u);
  assert.equal(draw([noun('拝見', 'はいけん')]).focus.textContent, '');
});

test('the breakdown has visible column headings in both interface languages', () => {
  const tokens = [noun('拝見', 'はいけん')];
  assert.match(text(draw(tokens).root, 'sent-columns') || '', /reading.*meaning/iu);
  assert.match(text(draw(tokens, { ja: true }).root, 'sent-columns') || '', /読み.*意味/u);
});

test('a mixed-role adverb needs support from this sentence and a matching pronunciation', () => {
  const dict = {
    早い: { r: 'はやい', p: 'i-adjective', m: ['fast'] },
    早く: { r: 'はやく', p: 'adverb · noun', m: ['early', 'fast'] },
    朝: { r: 'あさ', p: 'noun', m: ['morning'] },
  };
  const early = word('早く', '早い', 'はやく', '形容詞');
  const phrase = [noun('朝', 'あさ'), early, noun('神社', 'じんじゃ')];
  const en = 'I visited the shrine early in the morning.';
  for (const p of ['adverb · noun', 'adverb · expression']) {
    const { rows, clicked } = draw(phrase, { dict: { ...dict, 早く: { ...dict.早く, p } }, en });
    assert.match(rows[1].textContent, /early/u);
    assert.doesNotMatch(rows[1].textContent, /fast/u);
    rows[1].click();
    assert.equal(clicked[0].n.id, '早く');
    assert.equal(clicked[0].n.reading, 'はやく');
  }
  for (const options of [
    { target: '早い', targetOffset: 0 },
    { article: true },
    { dict: { ...dict, 早く: { ...dict.早く, r: 'ちがう' } } },
    { dict: { ...dict, 早く: { ...dict.早く, p: 'adverbial noun' } } },
    { en: '' },
    { en: 'My sister can swim very fast.' },
    { en: 'Nearly everyone can swim fast.' },
  ]) {
    const { rows } = draw([early, word('泳げる', '泳げる', 'およげる', '動詞')], {
      dict,
      en,
      ...options,
    });
    assert.doesNotMatch(rows[0].textContent, /early/u);
    assert.equal(rows[0].dataset.word, '早い');
  }
});

test('a noun sharing a spelling or an unfinished adjective never takes over the sentence row', () => {
  const dict = {
    多い: { r: 'おおい', m: ['many'] },
    多く: { r: 'おおく', p: 'noun · adverb', m: ['many'] },
    遠い: { r: 'とおい', m: ['far'] },
    遠く: { r: 'とおく', p: 'noun · adverb', m: ['far'] },
    近い: { r: 'ちかい', m: ['close'] },
    近く: { r: 'ちかく', p: 'noun · adverb', m: ['near'] },
    早い: { r: 'はやい', m: ['fast'] },
    早く: { r: 'はやく', p: 'adverb · noun', m: ['early'] },
  };
  const comma = word('、', '、', '', '補助記号', false);
  const nai = word('ない', 'ない', 'ない', '形容詞', false);
  for (const [lemma, after, en] of [
    ['多い', noun('人', 'ひと'), 'Many people'],
    ['多い', word('なっ', 'なる', 'なっ', '動詞'), 'There are many now.'],
    ['遠い', nai, 'Paris is not far.'],
    ['近い', comma, 'It is near, and…'],
    ...[comma, nai, particle('て'), particle('とも'), word('なっ', 'なる', 'なっ', '動詞')].map(
      (after) => ['早い', after, 'It was early.'],
    ),
  ]) {
    const first = lemma[0] + 'く';
    const { rows } = draw([word(first, lemma, dict[first].r, '形容詞'), after], { dict, en });
    assert.equal(rows[0].dataset.word, lemma, first + after.s);
  }
});

const verb = (s, b, r = s) => word(s, b, r, '動詞');
const past = aux('た', 'た');

test('the same で has two jobs in one sentence, with different destinations', () => {
  const tokens = [
    noun('大学', 'だいがく'),
    particle('で'),
    noun('病理', 'びょうり'),
    particle('を'),
    verb('学ん', '学ぶ', 'まなん'),
    particle('で'),
    verb('いる', 'いる'),
    quote,
  ];
  const dict = { 学ぶ: { r: 'まなぶ', m: ['to study'] }, いる: { r: 'いる', m: ['to be'] } };
  const before = JSON.stringify(tokens);
  for (const ja of [false, true]) {
    const { rows, clicked } = draw(tokens, { dict, ja });
    assert.deepEqual(rows.map(surface), ['大学', 'で', '病理', 'を', '学ん', 'でいる']);
    assert.equal(text(rows[1], 'sent-word-en'), ja ? '動作の場所' : 'at / in');
    assert.match(rows[5].textContent, ja ? /進行/ : /ongoing/);
    assert.doesNotMatch(rows[5].textContent, /場所|means|place|to be needed/);
    rows[1].click();
    rows[4].click();
    rows[5].click();
    assert.deepEqual(
      clicked.map((x) => x.n.t + '/' + x.n.id),
      ['particle/de', 'word/学ぶ', 'grammar/teiru'],
    );
    assert.equal(clicked[2].opts.invoker, rows[5]);
  }
  assert.equal(JSON.stringify(tokens), before);
});

test('the grammar link follows the exact form, unless a separate word or source needs its own door', () => {
  const target = verb('いる', 'いる');
  const dict = { いる: { r: 'いる', m: ['to be'] }, 書く: { r: 'かく', m: ['to write'] } };
  const base = [verb('書い', '書く', 'かい'), particle('て')];
  for (const opts of [
    { targetOffset: 2, target: 'いる' },
    { article: true },
    { tagged: { seq: '123' } },
    { tagged: { sense: { seq: '123', k: 0 } } },
  ]) {
    const { rows, clicked } = draw([...base, { ...target, ...opts.tagged }, quote], {
      dict,
      ...opts,
    });
    assert.deepEqual(rows.map(surface), ['書い', 'て', 'いる']);
    rows[2].click();
    assert.equal(clicked[0].n.id, 'いる');
    if (opts.article) assert.equal(clicked[0].n.from.index, 14);
    if (opts.tagged?.seq) assert.equal(clicked[0].n.seq, '123');
  }
  const { rows, clicked } = draw([...base, verb('い', 'いる'), aux('まし', 'ます'), past, quote], {
    dict,
  });
  assert.deepEqual(rows.map(surface), ['書い', 'ていました']);
  assert.match(rows[1].textContent, /polite past/);
  rows[1].click();
  assert.equal(clicked[0].n.id, 'teiru');
});

test('requests, negatives, and other te endings keep distinct readings', () => {
  const press = verb('押し', '押す', 'おし');
  const request = verb('ください', 'くださる');
  const dict = { 押す: { r: 'おす', m: ['to push'] } };
  const { rows, clicked } = draw(
    [noun('印鑑', 'いんかん'), particle('を'), press, particle('て'), request, quote],
    { dict },
  );
  assert.equal(surface(rows[3]), 'てください');
  assert.match(rows[3].textContent, /please/);
  rows[3].click();
  assert.equal(clicked[0].n.id, 'tekudasai');
  const negative = draw(
    [verb('押さ', '押す', 'おさ'), aux('ない', 'ない'), particle('で'), request, quote],
    { dict },
  );
  assert.match(negative.rows[0].textContent, /negative/);
  assert.doesNotMatch(negative.root.textContent, /place-of-action|means/);
  assert(!negative.rows.some((row) => row.dataset.grammar === 'tekudasai'));
  const other = draw([
    verb('読ん', '読む', 'よん'),
    particle('で'),
    verb('帰る', '帰る', 'かえる'),
  ]);
  assert.doesNotMatch(other.rows[1].textContent, /means|place/);
  assert.match(other.rows[1].textContent, /links|te-form/);
  assert.equal(other.rows[1].click, undefined);
  const independent = draw([noun('公園', 'こうえん'), particle('で'), verb('みる', 'みる')]);
  assert.equal(text(independent.rows[1], 'sent-word-en'), 'at / in');
  independent.rows[1].click();
  assert.equal(independent.clicked[0].n.id, 'de');
});

test('after a verb と distinguishes when from quotes, attribution, and company', () => {
  const a = verb('開ける', '開ける', 'あける');
  const to = particle('と');
  const result = [noun('中', 'なか'), particle('は'), noun('空', 'から'), ...datta, quote];
  const { rows, clicked } = draw([a, to, ...result]);
  assert.match(rows[1].textContent, /when/);
  assert.doesNotMatch(rows[1].textContent, /quotation|with/);
  rows[1].click();
  assert.equal(clicked[0].n.id, 'to');
  assert.match(draw([a, to, ...result], { ja: true }).rows[1].textContent, /条件|きっかけ/);
  const believe = verb('思う', '思う', 'おもう');
  assert.match(draw([a, to, believe, quote]).rows[1].textContent, /quotation|thought/);
  assert.doesNotMatch(draw([a, to, believe, quote]).rows[1].textContent, /when/);
  assert.match(
    draw([noun('友達', 'ともだち'), to, verb('話す', '話す', 'はなす')]).rows[1].textContent,
    /with/,
  );
  const report = draw([particle('に'), verb('よる', 'よる'), to, ...result]);
  assert.match(report.rows[2].textContent, /according to/);
  assert.match(
    draw([a, to, noun('父', 'ちち'), particle('は'), verb('言っ', '言う', 'いっ'), past, quote])
      .rows[1].textContent,
    /quotation|speech/,
  );
});

test('show only the forms the endings support without redirecting the original word', () => {
  const negative = [aux('ませ', 'ます'), aux('ん', 'ぬ')];
  for (const [base, tail, expected] of [
    ['書い', [past], /past/],
    ['書か', [aux('ない', 'ない')], /negative/],
    ['書か', [aux('なかっ', 'ない'), past], /negative past/],
    ['書き', [aux('まし', 'ます'), past], /polite past/],
    ['書き', negative, /polite negative/],
    ['書き', [...negative, ...deshita], /polite negative past/],
    ['書き', [aux('たい', 'たい')], /want to/],
  ]) {
    const { rows, clicked } = draw([verb(base, '書く', 'か' + base[1]), ...tail, quote]);
    assert.equal(rows.length, 1);
    assert.match(rows[0].textContent, expected);
    rows[0].click();
    assert.equal(clicked[0].n.id, '書く');
  }
  const passive = draw([verb('書か', '書く', 'かか'), aux('れる', 'れる'), quote]);
  assert.doesNotMatch(passive.root.textContent, /negative|past|can /);
});

test('conditions, comparisons and asides are different ways to link two clauses', () => {
  const outcome = [
    noun('地球', 'ちきゅう'),
    particle('は'),
    word('小さい', '小さい', 'ちいさい', '形容詞'),
    quote,
  ];
  for (const [previous, meaning] of [
    [[verb('比べる', '比べる', 'くらべる')], /compared with/],
    [[verb('言う', '言う', 'いう')], /links clauses/],
    [[word('ひょっと', 'ひょっと', 'ひょっと', '副詞'), verb('する', 'する')], /possibly/],
  ]) {
    const { rows } = draw([...previous, particle('と'), ...outcome]);
    assert.match(rows[previous.length].textContent, meaning);
    assert.doesNotMatch(rows[previous.length].textContent, /when/);
  }
  for (const bad of [verb('いる', 'いる', 'はいる'), verb('居る', '居る', 'いる')]) {
    const { rows } = draw([verb('書い', '書く', 'かい'), particle('て'), bad]);
    assert.equal(rows.length, 3);
    assert.equal(rows[1].dataset.grammar, undefined);
  }
});

test('honorific ください before ます is a verb, and であろう stays outside the ている form', () => {
  const hand = verb('振っ', '振る', 'ふっ');
  const dict = {
    くださる: { r: 'くださる', m: ['to kindly do for one'] },
    下さる: { r: 'くださる', m: ['to kindly do for one'] },
  };
  for (const [spelling, base, tail, ending] of [
    ['ください', 'くださる', [aux('まし', 'ます'), past], 'ました'],
    ['下さい', '下さる', [masu], 'ます'],
    ['ください', 'くださる', [aux('ませ', 'ます'), aux('ん', 'ぬ')], 'ません'],
  ]) {
    const { rows, clicked } = draw(
      [hand, particle('て'), verb(spelling, base, 'ください'), ...tail, quote],
      { dict },
    );
    assert.deepEqual(rows.map(surface), ['振っ', 'て', spelling + ending]);
    assert.equal(rows[1].dataset.grammar, undefined);
    assert.doesNotMatch(rows[2].textContent, /please do/);
    rows[2].click();
    assert.equal(clicked[0].n.id, base);
  }
  const maybe = draw([
    verb('行っ', '行う', 'おこなっ'),
    particle('て'),
    verb('いる', 'いる'),
    aux('で', 'だ'),
    verb('あろう', 'ある'),
    quote,
  ]);
  assert.deepEqual(maybe.rows.map(surface), ['行っ', 'ている', 'で', 'あろう']);
  assert.equal(maybe.rows[1].dataset.grammar, 'teiru');
});

test('という before a descriptive word is not automatically a quote', () => {
  const { rows } = draw([
    verb('する', 'する'),
    particle('と'),
    verb('いう', 'いう'),
    word('良い', '良い', 'よい', '形容詞'),
    noun('発想', 'はっそう'),
  ]);
  assert.doesNotMatch(rows[1].textContent, /quotation or thought/);
});

test('place labels need a place and a compatible predicate', () => {
  const house = noun('家', 'いえ'),
    station = noun('駅', 'えき'),
    ni = particle('に');
  for (const [before, pt, after, expected, expression] of [
    [house, ni, [verb('帰る', '帰る', 'かえる')], 'to'],
    [house, ni, [verb('住ん', '住む', 'すん')], 'at / in'],
    [
      word('家', '家', 'か', '接尾辞', false),
      ni,
      [particle('は'), noun('洞察力', 'どうさつりょく'), particle('が'), verb('ある', 'ある')],
      'target · time · location-of-being',
    ],
    [
      word('家', '家', 'か', '名詞'),
      ni,
      [verb('いる', 'いる')],
      'target · time · location-of-being',
    ],
    [
      station,
      ni,
      [
        word('近い', '近い', 'ちかい', '形容詞'),
        noun('住宅街', 'じゅうたくがい'),
        ni,
        verb('ある', 'ある'),
      ],
      'target · time · location-of-being',
    ],
    [
      noun('学校', 'がっこう'),
      ni,
      [verb('よっ', 'よる'), particle('て'), verb('違う', '違う', 'ちがう')],
      'target · time · location-of-being',
      'ni-yotte',
    ],
    [
      noun('学校', 'がっこう'),
      particle('で'),
      [particle('は'), word('ない', 'ない', 'ない', '形容詞')],
      'place-of-action · means',
    ],
    [
      noun('ハーバー', 'ハーバー'),
      ni,
      [particle('は'), noun('ヨット', 'ヨット'), particle('が'), verb('並ん', '並ぶ', 'ならん')],
      'at / in',
    ],
  ]) {
    const parts = [before, pt, ...after];
    // The whole phrase has a grammar page. Selecting に itself still has
    // to give the neutral particle reading, never a destination.
    const { rows } = draw(parts, expression ? { target: pt.s, targetOffset: 1 } : {});
    assert.equal(text(rows[1], 'sent-word-en'), expected, before.s + pt.s + after[0].s);
    if (expression) {
      const joined = draw(parts).rows[1];
      assert.equal(joined.dataset.grammar, expression);
      assert.equal(surface(joined), 'によって');
      assert.match(joined.textContent, /depending on/u);
    }
  }
});

test('motion and time distinguish the use of a particle and open that use first', () => {
  const particles = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['PARTICLES']) + ';PARTICLES',
  );
  const initial = JSON.stringify(particles);
  const ni = particle('に'),
    kara = particle('から'),
    te = particle('て');
  const eat = verb('食べ', '食べる', 'たべ'),
    go = verb('行く', '行く', 'いく');
  const cases = [
    [[eat, ni, go], 1, 'purpose', '目的', 'purpose'],
    [
      [verb('会い', '会う', 'あい'), ni, verb('来', '来る', 'き'), te],
      1,
      'purpose',
      '目的',
      'purpose',
    ],
    [[verb('寝る', '寝る', 'ねる'), noun('前', 'まえ'), ni], 2, 'before', '前に', 'before'],
    [[eat, te, kara], 2, 'after', '順序・起点', 'after / since'],
    [
      [verb('読ん', '読む', 'よん'), particle('で'), kara],
      2,
      'after',
      '順序・起点',
      'after / since',
    ],
    [
      [word('若い', '若い', 'わかい', '形容詞'), noun('うち', 'うち'), ni],
      2,
      'while',
      '間に',
      'while',
    ],
    [
      [noun('今日', 'きょう'), particle('の'), noun('うち', 'うち'), ni],
      3,
      'within',
      '期間内に',
      'within',
    ],
    [
      [word('近い', '近い', 'ちかい', '形容詞'), noun('うち', 'うち'), ni],
      2,
      'soon',
      'もうすぐ',
      'soon',
    ],
  ];
  for (const ja of [false, true]) {
    const show = vm.runInNewContext(
      corridorDeclarations('modules/worlds.mjs', ['renderParticleNode']) + ';renderParticleNode',
      {
        PARTICLES: particles,
        el,
        tx: (j, e) => (ja ? j : e),
        bi: () => !ja,
        withEn: (n) => n,
        comparisonDoors() {},
      },
    );
    for (const [tokens, at, use, labelJa, labelEn] of cases) {
      tokens.forEach(Object.freeze);
      Object.freeze(tokens);
      const { rows, clicked } = draw(tokens, { ja, guidePhrase: true });
      assert.equal(text(rows[at], 'sent-word-en'), ja ? labelJa : labelEn, use);
      rows[at].click();
      const [{ n, opts }] = clicked;
      assert.equal(n.t, 'particle');
      assert.equal(n.particleUse, use);
      assert.equal(opts.invoker, rows[at]);
      const pt = particles.find((p) => p.id === n.id);
      const example = pt.ex.find((e) => e.context === use);
      assert.ok(example, use);
      const page = el('div');
      show(page, n);
      const lines = withClass(page, 'example');
      assert.equal(lines.length, pt.ex.length);
      assert.equal(text(lines[0], 'example-ja'), example.ja);
      assert.equal(text(lines[0], 'example-hit'), pt.p);
      for (const particleUse of [undefined, 'not-a-meaning']) {
        const plain = el('div');
        show(plain, { t: 'particle', id: n.id, particleUse });
        assert.equal(text(withClass(plain, 'example')[0], 'example-ja'), pt.ex[0].ja);
      }
    }
    const opened = [];
    const make = vm.runInNewContext(phraseSource + ';renderSentenceEnding', {
      PARTICLES: particles,
      el,
      guidePhrasePattern,
      tx: (j, e) => (ja ? j : e),
      go: (node, opts) => opened.push({ node, opts }),
    });
    const panel = el('div');
    make(panel, [eat, ni, go], true);
    const [title, detail] = panel.children[0].children;
    assert.equal(title.dataset.uiContentValue, '食べに行く');
    assert.ok(detail.textContent.includes(ja ? '目的' : 'purpose'));
    title.click();
    assert.deepEqual({ ...opened[0].node }, { t: 'particle', id: 'ni', particleUse: 'purpose' });
    assert.equal(opened[0].opts.invoker, title);
    assert.equal(opened[0].opts.inheritSourceContext, false);
  }
  assert.equal(JSON.stringify(particles), initial);
  const asArticle = draw([eat, ni, go], { article: true });
  asArticle.rows[1].click();
  assert.equal(asArticle.clicked[0].n.particleUse, undefined);
});

test('time and purpose need the exact words, sounds and boundaries', () => {
  const ni = particle('に'),
    go = verb('行く', '行く', 'いく'),
    eat = verb('食べ', '食べる', 'たべ');
  for (const tokens of [
    [noun('学校', 'がっこう'), ni, go],
    [noun('食べ', 'たべ'), ni, go],
    [verb('食べる', '食べる', 'たべる'), ni, go],
    [eat, ni, verb('行う', '行う', 'おこなう')],
    [eat, ni, { ...go, r: 'おこなう' }],
    [{ ...eat, seq: '1' }, ni, go],
    [eat, { ...ni, senseName: 'chosen' }, go],
    [eat, ni, { ...go, sense: {} }],
    [noun('駅', 'えき'), noun('前', 'まえ'), ni],
    [noun('うち', 'うち'), ni, verb('帰る', '帰る', 'かえる')],
    [verb('しよっ', 'する'), particle('て'), particle('から'), ni],
    [noun('車', 'くるま'), particle('で'), particle('から')],
    [eat, particle('で'), particle('から')],
  ]) {
    for (let i = 0; i < tokens.length; i++) assert.equal(sentenceParticleUse(tokens, i), null);
  }
  for (const [id, expected] of [
    [45517, 'purpose'],
    [18542, null],
    [44346, 'after'],
    [32809, 'after'],
    [45453, 'before'],
    [12591, 'while'],
    [33935, null],
  ]) {
    const tokens = bankLine(id);
    const uses = tokens.map((t, i) => sentenceParticleUse(tokens, i)).filter(Boolean);
    assert.deepEqual(uses, expected ? [expected] : [], String(id));
  }
});

test('all eighteen particle pages explain the use in Japanese and English and mark the exact example', () => {
  const items = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['PARTICLES']) + ';PARTICLES',
  );
  assert.deepEqual(
    Array.from(items, (p) => p.id),
    'wa ga wo ni de to mo no e kara made yori ka ne yo ba ya shi'.split(' '),
  );
  assert.deepEqual(
    Array.from(items, (p) => p.p),
    'は が を に で と も の へ から まで より か ね よ ば や し'.split(' '),
  );
  const unique = new Set();
  for (const item of items) {
    assert.ok(
      item.expJa && /[ぁ-ん]/u.test(item.expJa) && !/[a-z]/i.test(item.expJa),
      item.p + ' Japanese',
    );
    assert.ok(
      item.exp && /[a-z]/iu.test(item.exp) && item.exp.includes(item.p),
      item.p + ' English',
    );
    assert.ok(item.ex.length >= 2);
    const uses = new Set();
    for (const row of item.ex) {
      assert.equal(row.use?.length, 2, row.ja);
      const [ja, en] = row.use;
      assert.match(ja, /[ぁ-んァ-ヶ一-龯]/u, row.ja);
      assert.match(en, /[a-z]/iu, row.ja);
      assert.match(row.en, /[a-z]/iu, row.ja);
      assert.ok(row.ja.endsWith('。') || row.ja.endsWith('？'), row.ja);
      assert.equal(row.ja.split(item.p).length, 2, row.ja);
      assert.ok(!unique.has(row.ja), row.ja);
      unique.add(row.ja);
      uses.add(en);
    }
    assert.equal(uses.size, item.ex.length, item.p);
  }
});
test('each particle keeps its cited form, translated example and existing grammar door in both languages', () => {
  const PARTICLES = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['PARTICLES']) + ';PARTICLES',
  );
  const render = corridorDeclarations('modules/worlds.mjs', ['renderParticleNode']);
  for (const ja of [false, true]) {
    const visited = [];
    const show = vm.runInNewContext(render + ';renderParticleNode', {
      PARTICLES,
      el,
      tx: (j, e) => (ja ? j : e),
      bi: () => !ja,
      withEn: (n) => n,
      GRAMMARS: () => [{ id: 'wa-ga', p: 'は・が', mJa: '話題と主語', mEn: 'topic and subject' }],
      go: (n) => visited.push(n.id),
      comparisonDoors() {},
    });
    for (const pt of PARTICLES) {
      const sheet = el('div');
      show(sheet, { t: 'particle', id: pt.id });
      assert.equal(text(sheet, 'gloss'), ja ? pt.expJa : pt.exp);
      const lines = withClass(sheet, 'example');
      assert.equal(lines.length, pt.ex.length);
      for (const [i, row] of lines.entries()) {
        const sample = pt.ex[i];
        assert.equal(text(row, 'sense-pos'), sample.use[ja ? 0 : 1]);
        assert.equal(text(row, 'example-ja'), sample.ja);
        assert.equal(text(row, 'example-en'), ja ? undefined : sample.en);
        const mark = withClass(row, 'example-hit');
        assert.equal(mark.length, 1);
        assert.equal(mark[0].tag, 'strong');
        assert.equal(mark[0].textContent, pt.p);
      }
      if (pt.id === 'wa' || pt.id === 'ga') withClass(sheet, 'entry-row')[0].click();
    }
    assert.deepEqual(visited, ['wa-ga', 'wa-ga']);
  }
});
test('で before できている carries a material reading only with evidence for the right use', () => {
  const target = verb('でき', 'できる');
  const door = (t) =>
    t === target ? { ...t, sense: { seq: '1340450', k: 3, why: ['phrase'] } } : t;
  const material = [noun('木', 'き'), particle('で'), target, particle('て'), verb('いる', 'いる')];
  for (const ja of [false, true]) {
    const { rows } = draw(material, { ja, door });
    assert.equal(text(rows[1], 'sent-word-en'), ja ? '材料' : 'of (material)');
    const { rows: place } = draw([noun('大学', 'だいがく'), ...material.slice(1)], { ja });
    assert.equal(text(place[1], 'sent-word-en'), ja ? '動作の場所' : 'at / in');
    const { rows: other } = draw(material, {
      ja,
      door: (t) => ({ ...t, sense: { seq: '1340450', k: 1, why: ['phrase'] } }),
    });
    assert.doesNotMatch(text(other[1], 'sent-word-en'), /材料|material/);
  }
});

test('a written は or へ and its spoken reading both find the particle among the first 24 search hits', () => {
  const list = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['PARTICLES']) + ';PARTICLES',
  );
  const pick = corridorDeclarations('corridor.js', [
    'WRITTEN_GLOSS_INDEX',
    'writtenGlosses',
    'dictionaryReadingSummaries',
    'searchSpellingHit',
    'searchResults',
  ]);
  for (const pt of list) {
    for (const q of new Set([pt.p, pt.r])) {
      const other = { t: 'word', core: true, w: q, r: q, rh: q, id: q },
        lesson = { t: 'particle', id: pt.id, r: '助詞', rh: pt.r, w: pt.p };
      const near = Array.from({ length: 31 }, (_, i) => ({
        t: 'word',
        core: true,
        id: q + i,
        w: q + i,
        rh: q + i,
      }));
      const searchIndex = [other, ...near, lesson];
      for (const warm of [false, true]) {
        const numbered = {
          t: 'word',
          w: q,
          r: q,
          id: q,
          seq: '72',
          reading: q,
          dictionaryRow: ['72', q, q, 'sample', [], [q], ['sample']],
        };
        const search = vm.runInNewContext(pick + ';searchResults', {
          D: {
            dictionarySearchCache: warm
              ? new Map([[q, { scored: [{ e: numbered, score: 100, tie: 0 }] }]])
              : null,
          },
          searchIndex,
          buildSearchIndex: () => {},
          dictionarySearchContext: () => ({ q, qh: q, hasKana: true }),
          requestDictionarySearch: () => {},
          searchRowShownByCore: () => false,
        });
        const found = search(q).slice(0, 24);
        assert.equal(found.filter((item) => item === lesson).length, 1, q + ' -> ' + pt.p);
        assert.ok(found.indexOf(lesson) < found.indexOf(near[0]));
        assert.ok(found.includes(other));
        if (warm) assert.ok(found.indexOf(numbered) < found.indexOf(lesson));
      }
    }
  }
});

test('a grammar or particle page opens its own comparison of two lines, and no other place offers it', async () => {
  const PAIRS = await import('../prototypes/corridor/modules/encounter-pairs.mjs');
  const { pagePair, prepareReadingLight } =
    await import('../prototypes/corridor/modules/reading-light.mjs');
  const corridor = (file) =>
    readFileSync(new URL('../prototypes/corridor/' + file, import.meta.url), 'utf8');
  const particles = vm.runInNewContext(
    corridorDeclarations('corridor.js', ['PARTICLES']) + ';PARTICLES',
  );
  const ids = [...particles, ...grammar].map((page) => page.id);
  const index = JSON.parse(corridor('data/articles/index.json')).articles;
  const catalog = index.map((row) => ({ ...row }));
  const rows = new Map(catalog.map((row) => [row.id, row]));
  const getArticle = (entry) => {
    const row = rows.get(typeof entry === 'string' ? entry : entry.id);
    return row && { ...JSON.parse(corridor('data/articles/' + row.file)), ...row };
  };
  const source = corridorDeclarations('modules/worlds.mjs', [
    'PAGE_PAIRS',
    'comparisonDoors',
    'secEyebrow',
  ]);
  const pages = vm.runInNewContext(source + ';PAGE_PAIRS');
  const offered = new Set();
  for (const [id, pairs] of Object.entries(pages)) {
    assert.ok(ids.includes(id), id);
    for (const ja of [true, false]) {
      const asked = [];
      const doors = vm.runInNewContext(source + ';comparisonDoors', {
        el,
        withEn: (n) => n,
        pageLightDoor: (from, intent) => {
          asked.push([from.pair, intent]);
          return el('button', 'grammar-link', ja ? '読み比べる' : 'Compare passages');
        },
      });
      const sheet = el('div');
      doors(sheet, id);
      assert.deepEqual(
        asked,
        Array.from(pairs, ([pair]) => [pair, 'compare']),
      );
      const rows = withClass(sheet, 'entry-row');
      assert.equal(sheet.children[0].dataset.sec, 'g-pair');
      assert.deepEqual(
        rows.map((row) => [text(row, 'row-word'), row.attributes['aria-label']]),
        Array.from(pairs, ([, left, right]) => [
          `${left} · ${right}`,
          `${ja ? '読み比べる' : 'Compare passages'}: ${left} · ${right}`,
        ]),
      );
    }
    for (const [key, left, right] of pairs) {
      offered.add(key);
      const chosen = pagePair(key);
      assert.ok(chosen, key);
      const [leaf, ...more] = await prepareReadingLight({
        mode: 'explore',
        intent: 'compare',
        source: chosen.source,
        catalog,
        getArticle,
        allowed: (passage) => rows.has(passage),
        current: () => true,
        resume: { ...chosen, intent: 'compare', revealed: false, personalized: false },
      });
      assert.ok(leaf, `${key}: both lines still stand in their articles`);
      assert.equal(more.length, 0);
      assert.ok(leaf.title.every(Boolean) && leaf.note.every(Boolean), key);
      const lines = [leaf.origin.quote, leaf.target.quote];
      assert.ok(lines[0].includes(left) && lines[1].includes(right), `${key}: ${left} · ${right}`);
      for (const origin of [leaf.origin, leaf.target])
        assert.ok(!PAIRS.partnerHints(origin, 'explore').some((hint) => hint.key === key), key);
    }
  }
  const written = corridor('modules/encounter-pairs.mjs');
  const kept = [
    ...written.matchAll(/"key": "([^"]+)",\n {4}"relation": "[^"]+",\n {4}"page": true/gu),
  ];
  assert.deepEqual(kept.map(([, key]) => key).sort(), [...offered].sort());
  assert.equal(PAIRS.readingStarts().length, 14);
  // refused by the room it stands in (a lesson, a test): no button at all
  const none = el('div');
  vm.runInNewContext(source + ';comparisonDoors', { el, pageLightDoor: () => null })(none, 'wo');
  assert.equal(none.children.length, 0);
});

/** The reader's bar on a page of 博士号 (the quick dictionary lacks it) and 高市 (no dictionary has it), with the full
 * dictionary's answer in the test's hand: answer() lets it in, answer(false) is a dictionary that could not be reached. */
function readerBar() {
  const tokens = [word('博士号', '博士号', 'はくしごう'), word('高市', '高市', 'たかいち')];
  const S = { view: 'reader', passageId: 'p', readerTake: null };
  const known = new Set();
  const asked = [];
  const waiting = [];
  const page = { bar: null, drawn: 0 };
  const show = (bar) => {
    page.bar = Object.assign(bar, { replaceWith: show });
    page.drawn += 1;
  };
  const document = { getElementById: () => page.bar, querySelectorAll: () => [] };
  const { setReaderTake, chromeKeep } = vm.runInNewContext(
    corridorDeclarations('corridor.js', [
      'chromeKeepTarget',
      'chromeKeep',
      'chromeKeepPressed',
      'chromeKeepResync',
      'syncChromeKeep',
      'setReaderTake',
    ]) +
      corridorDeclarations(
        'modules/capture.mjs',
        ['barSaveAsked', 'holdBarSave', 'readerTakeCurrent', 'syncReaderTakeSeal'],
        ['barSaveAsked', 'holdBarSave'],
      ) +
      ';({ setReaderTake, chromeKeep })',
    {
      S,
      D: { dict: {} },
      document,
      ladderVisit: null,
      passage: () => ({ id: 'p', tokens }),
      readerTokenAtIndex: () => null,
      updateReaderPlaceSave() {},
      paintKeepAside() {},
      paintWordSave() {},
      fitChromeKeep() {},
      wordCaptureState: () => 'take',
      tx: (ja, en) => en,
      readyTokenReading: (token) => {
        if (known.has(token.b)) return null;
        asked.push(token.b);
        return new Promise((done) => waiting.push(done));
      },
      readingToken: (token) =>
        token.b === '博士号' && known.has(token.b) ? { ...token, seq: '1474680' } : token,
      wordSaveFacts: (door, { from }) => ({
        held: !door.seq,
        identityHeld: false,
        node: { t: 'word', id: door.b, ...(door.seq ? { seq: door.seq } : {}), from },
      }),
      saveOne: (options) => {
        const names = new Set();
        const button = { dataset: {}, options, setAttribute() {}, getAttribute: () => null };
        button.classList = { add: (name) => names.add(name), contains: (name) => names.has(name) };
        return button;
      },
    },
  );
  show(chromeKeep());
  return {
    asked,
    page,
    touch: (index) => setReaderTake(tokens[index].b, index, 'p'),
    /** How it stands: the word it names, and whether it looks like a word that cannot be kept. */
    look: () => [page.bar.options.label, page.bar.classList.contains('reader-capture-held')],
    /** The word a press on it would keep now. */
    press: () => page.bar.options.node()?.id ?? null,
    // the touch itself asks too (the sense its box will show), so the answer is there whether or not the bar asked
    answer: async (reached = true) => {
      if (reached) for (const token of tokens) known.add(token.b);
      for (const done of waiting.splice(0)) done();
      await tick();
    },
  };
}

test('the reader bar’s Save stops looking switched off as soon as the full dictionary names the word', async () => {
  const bar = readerBar();
  bar.touch(0);
  assert.deepEqual(bar.look(), ['博士号', true]);
  assert.equal(bar.press(), null, 'nothing is kept before the answer');
  await bar.answer();
  assert.equal(bar.press(), '博士号', 'a press keeps it');
  assert.deepEqual(bar.look(), ['博士号', false], 'and it looks like it');
  assert.deepEqual(bar.asked, ['博士号']);
});

test('the reader bar’s Save keeps its held look for a word no dictionary has, and asks for it once', async () => {
  const bar = readerBar();
  bar.touch(1);
  await bar.answer();
  assert.deepEqual(bar.look(), ['高市', true]);
  assert.equal(bar.press(), null);
  assert.deepEqual(bar.asked, ['高市']);
});

test('an answer that comes after another word was touched changes nothing about that word’s Save', async () => {
  const bar = readerBar();
  bar.touch(0);
  bar.touch(1);
  await bar.answer();
  assert.deepEqual(bar.look(), ['高市', true]);
  bar.touch(0);
  assert.deepEqual(bar.look(), ['博士号', false]);
});

test('a dictionary that could not be reached leaves the Save held, and the next touch asks again', async () => {
  const bar = readerBar();
  bar.touch(0);
  await bar.answer(false);
  await bar.answer(false);
  assert.deepEqual(bar.look(), ['博士号', true]);
  assert.equal(bar.asked.length, 1, 'one touch, one question');
  bar.touch(0);
  assert.equal(bar.asked.length, 2);
  await bar.answer();
  assert.deepEqual(bar.look(), ['博士号', false]);
});

// Use the real Study journal. Only Bunki's final keep is simulated, with a
// distinct inverse for an addition and none for a word the learner already had.
async function roomRequestFixture(keep, disk = new Map(), wrap = (journal) => journal) {
  const { createStandaloneIntentJournal } =
    await import('../prototypes/corridor/study-engine-adapter.mjs');
  const { acceptIntentEntries } =
    await import('../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs');
  const { roomCardJournal } = vm.runInNewContext(
    corridorDeclarations('decks/player/shared-mount.mjs', ['CARD_KEPT', 'roomCardJournal']) +
      ';({ roomCardJournal })',
    {
      acceptIntentEntries,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
    },
  );
  const learner = 'room-request-test';
  const storage = {
    getItem: (key) => disk.get(key) ?? null,
    setItem: (key, value) => disk.set(key, value),
  };
  const journal = createStandaloneIntentJournal({
    learner,
    installId: 'test-device',
    storageKey: 'test-intents',
    storage,
  });
  const room = roomCardJournal(wrap(journal), learner, { keep });
  const save = (wordOf) =>
    room.appendAsync(
      'card-request',
      {
        surface: '期待',
        reading: 'きたい',
        contextTaskKey: 'passage',
        contextSentence: '期待した。',
      },
      wordOf,
    );
  const undo = (targetCmdId) => room.appendAsync('undo', { targetCmdId });
  return { journal, save, undo };
}

test('Undo of a request for an existing word leaves the word alone and the next request active', async () => {
  const saved = new Set(['期待']);
  const { journal, save, undo } = await roomRequestFixture(async ({ surface }) => {
    assert(saved.has(surface));
    return { status: 'already-kept' };
  });
  try {
    const first = await save();
    await undo(first.cmdId);
    assert(saved.has('期待'));
    const again = await save();
    const projection = journal.readProjection();
    const [request] = Object.values(projection.cardRequests);
    assert.equal(request.cmdId, again.cmdId);
    assert.equal(request.status, 'requested');
    assert.equal(projection.pendingCount, 0);
    assert.equal(projection.entryCount, 3);
  } finally {
    journal.dispose();
  }
});

test('two presses during one Study Room undo share one journal entry and one inverse', async () => {
  let calls = 0,
    release,
    entered;
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  const { journal, save, undo } = await roomRequestFixture(async () => ({
    status: 'created',
    undo: async () => {
      calls += 1;
      entered();
      await wait;
      return true;
    },
  }));
  try {
    const { cmdId } = await save();
    const first = undo(cmdId);
    await started;
    const second = undo(cmdId);
    release();
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a.cmdId, b.cmdId);
    assert.equal(calls, 1);
    const projection = journal.readProjection();
    assert.equal(projection.entryCount, 2);
    assert.equal(projection.pendingCount, 0);
    assert.equal(Object.values(projection.cardRequests)[0].status, 'cancelled');
  } finally {
    journal.dispose();
  }
});

test('a reopened room cannot cancel a durable card without its inverse', async () => {
  const disk = new Map();
  let calls = 0;
  const keep = async () => ({
    status: 'created',
    undo: async () => {
      calls += 1;
      return true;
    },
  });
  const first = await roomRequestFixture(keep, disk);
  const { cmdId } = await first.save();
  const original = first.journal.readEntries();
  assert.equal(original[0].durability, 'durable');
  first.journal.dispose();
  const again = await roomRequestFixture(keep, disk);
  try {
    await assert.rejects(again.undo(cmdId), /bunki-card-undo-owner-unavailable/);
    assert.deepEqual(again.journal.readEntries(), original);
    assert.equal(Object.values(again.journal.readProjection().cardRequests)[0].status, 'requested');
    assert.equal(calls, 0);
  } finally {
    again.journal.dispose();
  }
});

test('a reopened room may still cancel a waiting request', async () => {
  const disk = new Map();
  const keep = async () => ({ status: 'held' });
  const first = await roomRequestFixture(keep, disk);
  const { cmdId } = await first.save();
  assert.equal(first.journal.readEntries()[0].durability, 'pending');
  first.journal.dispose();
  const again = await roomRequestFixture(keep, disk);
  try {
    await again.undo(cmdId);
    const [request] = Object.values(again.journal.readProjection().cardRequests);
    assert.equal(request.status, 'cancelled');
    assert.equal(again.journal.readEntries().length, 2);
  } finally {
    again.journal.dispose();
  }
});

test('a Study undo refused before append leaves its saving receipt intact', async () => {
  for (const refusal of ['false', 'throws']) {
    let calls = 0;
    const { journal, save, undo } = await roomRequestFixture(async () => ({
      status: 'created',
      canUndo() {
        if (refusal === 'throws') throw Error('no longer available');
        return false;
      },
      undo: async () => {
        calls++;
        return true;
      },
    }));
    try {
      const first = await save();
      const original = journal.readEntries();
      await assert.rejects(undo(first.cmdId));
      assert.deepEqual(journal.readEntries(), original);
      assert.equal(journal.readProjection().pendingCount, 0);
      assert.equal(calls, 0);
    } finally {
      journal.dispose();
    }
  }
});

test('the Study undo checks its original card without writing before the journal', async () => {
  const source = corridorDeclarations('corridor.js', ['keepStudyRoomWord', 'undoAddedCapture']);
  for (const state of ['fresh', 'busy', 'epoch', 'graded', 'replaced']) {
    const item = { t: 'word', id: '期待', ts: 1 };
    const key = 'word:期待';
    const S = { taken: [item], srs: {}, suspended: {}, deepWords: {} };
    let writes = 0;
    const ctx = {
      S,
      recordEpoch: 1,
      recordWritable: (epoch) => epoch === ctx.recordEpoch,
      capturePending: new Set(),
      dictionaryCardNode: () => item,
      nodeTitle: () => item.id,
      keepWord: async () => ({ status: 'created', key, addition: { item } }),
      refreshWordSaveControls() {},
      srsKey: () => key,
      canonicalRecordJson: JSON.stringify,
      commitStorePatch: async (produce) => {
        writes++;
        Object.assign(S, produce(S));
        return true;
      },
    };
    const keep = vm.runInNewContext(source + ';keepStudyRoomWord', ctx);
    const { journal, save, undo } = await roomRequestFixture(keep);
    try {
      const { cmdId } = await save();
      const saved = journal.readEntries();
      if (state === 'busy') ctx.capturePending.add(key);
      if (state === 'epoch') ctx.recordEpoch++;
      if (state === 'graded') S.srs[key] = { reps: 1 };
      if (state === 'replaced') S.taken = [{ ...item, ts: 2 }];
      if (state === 'fresh') {
        const [a, b] = await Promise.all([undo(cmdId), undo(cmdId)]);
        assert.equal(a.cmdId, b.cmdId);
        assert.equal(S.taken.length, 0);
        assert.equal(writes, 1);
      } else {
        const before = JSON.stringify(S);
        await assert.rejects(undo(cmdId));
        assert.equal(JSON.stringify(S), before);
        assert.equal(writes, 0);
        assert.deepEqual(journal.readEntries(), saved);
        assert.equal(Object.values(journal.readProjection().cardRequests)[0].status, 'requested');
      }
      assert.equal(journal.readProjection().pendingCount, 0);
    } finally {
      journal.dispose();
    }
  }
});

test('Undo while the passage loads cancels only that request, even after another save', async () => {
  for (const replace of [false, true]) {
    const calls = [];
    const { journal, save, undo } = await roomRequestFixture(async ({ surface }) => {
      calls.push(surface);
      return { status: 'created', undo: async () => true };
    });
    let entered, release;
    const started = new Promise((resolve) => {
      entered = resolve;
    });
    const held = new Promise((resolve) => {
      release = resolve;
    });
    try {
      const original = save(() => {
        entered();
        return held;
      });
      await started;
      const [pending] = journal.readEntries();
      assert.equal(pending.durability, 'pending');
      await undo(pending.cmdId);
      const request = () => Object.values(journal.readProjection().cardRequests)[0];
      assert.equal(request().status, 'cancelled');
      const replacement = replace ? await save() : null;
      if (replacement) {
        assert.equal(request().cmdId, replacement.cmdId);
        assert.equal(request().durability, 'durable');
        assert.deepEqual(calls, ['期待']);
      }
      release({ lemma: '期待', reading: 'きたい' });
      await original;
      assert.deepEqual(calls, replace ? ['期待'] : []);
      assert.equal(request().cmdId, replacement?.cmdId ?? pending.cmdId);
      assert.equal(request().status, replace ? 'requested' : 'cancelled');
      assert.equal(journal.readEntries().length, replace ? 3 : 2);
    } finally {
      release();
      journal.dispose();
    }
  }
});

test('Undo waits for ownership of an in-flight Study keep before any cancellation', async () => {
  for (const prior of [false, true]) {
    let entered, release;
    const started = new Promise((resolve) => {
      entered = resolve;
    });
    const held = new Promise((resolve) => {
      release = resolve;
    });
    let saved = prior,
      calls = 0,
      removals = 0;
    const { journal, save, undo } = await roomRequestFixture(async () => {
      if (++calls === 1) {
        entered();
        await held;
      }
      if (saved) return { status: 'already-kept' };
      saved = true;
      return {
        status: 'created',
        undo: async () => {
          removals++;
          saved = false;
          return true;
        },
      };
    });
    try {
      const saving = save();
      await started;
      const [first] = journal.readEntries();
      const active = () => Object.values(journal.readProjection().cardRequests)[0];
      try {
        await assert.rejects(undo(first.cmdId), /bunki-card-undo-unavailable/);
        assert.equal(active().status, 'requested');
        assert.deepEqual(journal.readEntries(), [first]);
      } finally {
        release();
        await saving;
      }
      assert.equal(active().durability, 'durable');
      assert.equal(saved, true);
      await undo(first.cmdId);
      assert.equal(saved, prior);
      assert.equal(removals, prior ? 0 : 1);
      assert.equal(active().status, 'cancelled');
      const next = await save();
      assert.equal(active().status, 'requested');
      assert.equal(active().cmdId, next.cmdId);
      assert.equal(active().durability, 'durable');
      assert.equal(journal.readProjection().pendingCount, 0);
      assert.equal(saved, true);
      assert.equal(calls, 2);
    } finally {
      journal.dispose();
    }
  }
});

test('a pending Study undo wins the lookup race unless its write fails', async () => {
  for (const refused of [false, true]) {
    const reading = Promise.withResolvers();
    const word = Promise.withResolvers();
    const writing = Promise.withResolvers();
    const release = Promise.withResolvers();
    let keeps = 0;
    const { journal, save, undo } = await roomRequestFixture(
      async () => {
        keeps++;
        return { status: 'created' };
      },
      new Map(),
      (base) => ({
        ...base,
        async appendAsync(type, data) {
          if (type === 'undo') {
            writing.resolve();
            await release.promise;
            if (refused) throw Error('undo-write-refused');
          }
          return base.appendAsync(type, data);
        },
      }),
    );
    try {
      const saving = save(async () => {
        reading.resolve();
        return word.promise;
      });
      await reading.promise;
      const [first] = journal.readEntries();
      const cancelling = undo(first.cmdId);
      await writing.promise;
      word.resolve({ lemma: '期待' });
      await tick();
      const whileWriting = keeps;
      release.resolve();
      if (refused) await assert.rejects(cancelling, /undo-write-refused/);
      else await cancelling;
      await saving;
      assert.equal(whileWriting, 0);
      assert.equal(keeps, refused ? 1 : 0);
      const [request] = Object.values(journal.readProjection().cardRequests);
      assert.equal(request.status, refused ? 'requested' : 'cancelled');
      assert.equal(journal.readEntries().length, refused ? 1 : 2);
      if (refused) assert.equal(request.durability, 'durable');
    } finally {
      release.resolve();
      journal.dispose();
    }
  }
});

test('a detached sentence cannot choose 居る on spelling alone', async () => {
  const { rows } = draw([verb('いる', 'いる')], {
    lead: () => 'to be (of animate objects)',
    door: (t) => ({ ...t, unfit: true, seq: '1577980', sense: { entries: 6, why: [] } }),
  });
  await Promise.resolve();
  assert.equal(rows[0].tag, 'div');
  assert.ok(!rows[0].textContent.includes('to be (of animate objects)'));
});

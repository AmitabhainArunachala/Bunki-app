// @vitest-environment node
import { runInNewContext } from 'node:vm';
import { corridorDeclarations } from './corridor-declarations.mjs';
import { fakeDocument } from './support/fake-dom.mjs';
import { expect, test } from 'vitest';

import { readerPlaces } from './reader-places.mjs';

test('reader joins お金 when the reviewed meaning belongs to the whole word', () => {
  const reader = readerPlaces();
  for (const [id, at] of [
    ['bunki-graded-n3-gratitude-week', 340],
    ['bunki-read-n2-benzaiten', 13],
    ['bunki-read-n3-rule-of-72', 8],
  ]) {
    const row = reader.rowAt(id, at);
    expect(row.token, id).toMatchObject({ s: 'お金', r: 'おかね', readerSourceEnd: at + 1 });
    expect(reader.rowAt(id, at + 1)).toBe(row);
    expect(reader.door(id, at).b).toBe('お金');
    expect(reader.meaning(id, at)).toBe('money');
  }
  expect(reader.rowAt('aozora:046605', 702).token.s).toBe('お父さん');
  expect(reader.rowAt('bunki-read-n3-rule-of-72', 33).token.s).toBe('高校');
  expect(reader.rowAt('bunki-read-n3-rule-of-72', 34).token.s).toBe('生');
  expect(reader.rowAt('wikinews:1403', 18).token.s).toBe('世界');
  expect(reader.rowAt('wikinews:1403', 19).token.s).toBe('遺産');
});

test('the same 金 stays separate for another sense or an unavailable review', () => {
  const { D, article, reader } = readerPlaces();
  const id = 'bunki-read-n3-rule-of-72';
  const { passage } = article(id);
  const reviews = D.senseSidecar[id];
  const money = reviews[9];
  const protectedSpan = () => reader.glossaryCrossRefPlan(passage).protectedSpan(8, 9);
  try {
    reviews[9] = [money[0], 1, 'agree']; // metal
    expect(protectedSpan()).toBe(true);
    delete reviews[9];
    expect(protectedSpan()).toBe(true);
  } finally {
    reviews[9] = money;
  }
});

test('the reader keeps the reviewed cut while dictionary rows and details load', () => {
  const { D, article, reader } = readerPlaces();
  const { passage } = article('bunki-read-n3-rule-of-72');
  const { dictionaryDetails, dictionaryIndex } = D;
  const plan = reader.glossaryCrossRefPlan(passage);
  try {
    D.dictionaryDetails = new Map();
    for (const index of [dictionaryIndex, null]) {
      D.dictionaryIndex = index;
      expect(plan.protectedSpan(8, 9)).toBe(false); // お金
      expect(plan.protectedSpan(33, 34)).toBe(true); // 高校 | 生
    }
  } finally {
    Object.assign(D, { dictionaryDetails, dictionaryIndex });
  }
});

test('a reviewed katakana noun cannot disappear into a plain name even with the same gloss', () => {
  const { D, reader } = readerPlaces();
  const p = {
    id: 'bunki-read-n3-rule-of-72',
    tokens: Array.from({ length: 8 }, () => ({ s: '。' })),
  };
  p.tokens.push({ s: 'マネー', p: '名詞', c: false }, { s: 'クリップ', p: '名詞', c: true });
  // Keep the real reviewed "money" at offset 9, and give the whole run that exact gloss.
  const dict = D.dict;
  try {
    D.dict = { ...dict, マネークリップ: { m: ['money'] } };
    const rows = reader.readerRenderedTokens(p, reader.glossaryCrossRefPlan(p));
    expect(rows.slice(8).map((row) => row.token.s)).toEqual(['マネー', 'クリップ']);
  } finally {
    D.dict = dict;
  }
});

const host = corridorDeclarations('corridor.js', ['renderReader']);
const draw = host.slice(host.indexOf('const paraBreaks ='), host.indexOf('installReaderRoving('));
const source = [
  corridorDeclarations('corridor.js', [
    'senseSidecarPromise',
    'ensureSenseSidecar',
    'wireLookupToken',
    'wireTokenGestures',
    'activateWordLadder',
    'ladderGlossRung',
    'glossReaderToken',
    'markReaderReading',
    'openJapaneseLookup',
  ]),
  corridorDeclarations(
    'modules/library.mjs',
    ['restoreReaderSense', 'repaintReaderJoins'],
    ['repaintReaderJoins'],
  ),
  draw,
].join('\n');

// Exercise the actual drawing loop, door wiring and arrival callback, with no browser or clock.
async function firstOpen(check) {
  const { D, article, reader: api, opens } = readerPlaces();
  const id = 'bunki-read-n3-rule-of-72';
  const { passage: p } = article(id);
  const expected = opens(id, 8);
  const reviews = D.senseSidecar;
  const waiting = D.waitingReaderSenses;
  const { doc, html, el } = fakeDocument();
  const reader = html('div', { id: 'reader' });
  doc.body.append(reader);
  const at = (i) => reader.querySelector(`.tok[data-index="${i}"]`);
  const noop = () => {};
  const S = {
    view: 'reader',
    passageId: id,
    stack: [],
    taken: [],
    dials: { furigana: 2, spacing: 0, kanji: 0 },
  };
  const doors = new WeakMap(),
    painters = new Map();
  const ctx = {
    ...api,
    D,
    S,
    p,
    reader,
    document: doc,
    window: { scrollY: 0 },
    el,
    passage: () => p,
    fetchData: async () => ({
      ok: true,
      json: async () => ({ schemaVersion: 1, articles: reviews }),
    }),
    phoneticAnnotationIndices: () => new Set(),
    calendarPlan: noop,
    calendarSlots: noop,
    calendarView: () => ({ has: () => false, put: (_, node) => node, surface: noop }),
    PARTICLE_BY_SURFACE: {},
    displayPairs: (t) => [{ t: t.s }],
    wordRow: (cells) => el('span', 'tok-word', cells[0].t),
    tokenReading: (t) => t.r,
    nameReaderToken: noop,
    wireReaderWordMenu: noop,
    paintTok: noop,
    srsKey: noop,
    readerTokenPainters: painters,
    readerTokenDoors: doors,
    placeReaderNumber: noop,
    placeKinsoku: (root, node) => root.append(node),
    proseWordRovers: new WeakMap(),
    readerTokenAtIndex: at,
    ladderPages: new WeakMap(),
    heroSource: new WeakMap(),
    ladderVisit: null,
    miniAnchor: null,
    ladderCleanupGeneration: 0,
    voiceLayer: null,
    slipAllowed: () => true,
    calendarPress: noop,
    calendarMember: noop,
    standingSlip: () => doc.getElementById('mini'),
    removeMini: () => doc.getElementById('mini')?.remove(),
    clearWordLadder: noop,
    queueMicrotask: noop,
    syncWalkSentinel: noop,
    articleVocabulary: () => ({ allows: () => false }),
    SENSE_GAVE_UP: new WeakSet(),
    SENSE_LATER: new WeakMap(),
    SENSE_BY_ANCHOR: new WeakMap(),
    readerLookupAnswer: () => ({}),
    japaneseLookupEntryRecord: noop,
    senseWithin: noop,
    senseChoice: noop,
    kataToHira: (x) => x,
    setReaderTake: (word, index) => {
      S.readerTake = { id: word, index, p: id };
    },
    readerGlossLine: () => el('span', 'tok-en'),
    readerSentenceRow: noop,
    readerTakeNode: noop,
    readerWordNote: noop,
    refreshWordSheet: noop,
    openReadingSlip: (_, t, show) => show(api.readingToken(t)),
    showMini: (anchor, door, entry, options) => {
      if (ctx.miniAnchor !== anchor) ctx.removeMini();
      const slip = ctx.standingSlip() || html('div', { id: 'mini' });
      if (!slip.isConnected) doc.body.append(slip);
      ctx.miniAnchor = anchor;
      slip.entry = options.entryNode;
      return slip;
    },
    japaneseLookupMini: null,
    ensureDictionaryRowsForForm: async () => {},
    ensureJapaneseLookupRows: async () => {},
    japaneseLookupRecord: (text) => ({ head: text, m: ['prefix'] }),
    boxLeadGloss: (r) => r.m[0],
    inlineWordGloss: () => noop,
    syncChromeKeep: noop,
    aboveLearnerLevel: () => false,
    ladderPointers: new Set(),
  };
  try {
    D.senseSidecar = undefined;
    runInNewContext(source, ctx);
    await check({
      ctx,
      at,
      expected,
      tap: (i) => doors.get(at(i)).quickLook('pointer'),
      arrive: () => ctx.ensureSenseSidecar(),
    });
  } finally {
    D.senseSidecar = reviews;
    D.waitingReaderSenses = waiting;
  }
}

test('first open repaints only new joins, keeping the standing slip, marked word, voice and Back', () =>
  firstOpen(async ({ ctx, at, arrive }) => {
    const { reader, S, document, readerTokenDoors: doors } = ctx;
    const other = at(33);
    other.dataset.speaking = '';
    other.focus();
    await doors.get(other).reopen();
    const slip = ctx.standingSlip(),
      mark = S.readerTake,
      back = S.stack;
    const before = [...reader.querySelectorAll('.tok')];
    expect([at(8).textContent, at(9).textContent]).toEqual(['お', '金']);
    await arrive();
    expect(at(8).textContent).toBe('お金');
    expect(at(8).dataset.indexEnd).toBe('9');
    expect(at(9)).toBeNull();
    expect(at(63).textContent).toBe('お金');
    expect(before.filter((n) => !n.isConnected).map((n) => n.dataset.index)).toEqual([
      '8',
      '9',
      '63',
      '64',
    ]);
    expect(reader.sentenceGroups.get(8).b).toBe('お金');
    expect(ctx.standingSlip()).toBe(slip);
    expect(slip.isConnected).toBe(true);
    expect(ctx.miniAnchor).toBe(other);
    expect(document.activeElement).toBe(other);
    expect(other.dataset.speaking).toBe('');
    expect(S.readerTake).toBe(mark);
    expect(S.stack).toBe(back);
    expect(ctx.window.scrollY).toBe(0);
  }));

test('a lookup begun on お before the answer opens the same entry as a later tap', () =>
  firstOpen(async ({ ctx, tap, arrive, expected }) => {
    let release;
    ctx.ensureDictionaryRowsForForm = () =>
      new Promise((done) => {
        release = done;
      });
    const first = tap(8);
    await arrive();
    ctx.ensureDictionaryRowsForForm = async () => {};
    release();
    await first;
    await tap(8);
    expect(ctx.standingSlip()?.entry).toEqual(expected);
  }));

test('a miss and a response after leaving keep the original article alone', () =>
  firstOpen(async ({ ctx, at, arrive }) => {
    const prefix = at(8),
      fetch = ctx.fetchData;
    ctx.fetchData = async () => ({ ok: false });
    await arrive();
    expect(at(8)).toBe(prefix);
    ctx.fetchData = fetch;
    ctx.reader.remove();
    await arrive();
    expect(at(8)).toBe(prefix);
  }));

test('the default on-touch dial uses the same reading, meaning and slip as a warm open', () =>
  firstOpen(async ({ ctx, tap, arrive, expected }) => {
    ctx.S.dials.furigana = 1;
    await arrive();
    expect(await tap(8)).toBe('reading');
    expect(await tap(8)).toBe('gloss');
    await tap(8);
    expect(ctx.standingSlip().entry).toEqual(expected);
  }));

test.each([8, 9])('an open slip on piece %i stays mounted and follows the whole word', (atIndex) =>
  firstOpen(async ({ ctx, at, tap, arrive, expected }) => {
    await tap(atIndex);
    await tap(atIndex);
    const slip = ctx.standingSlip();
    expect(slip.entry.id).toBe(at(atIndex).textContent);
    await arrive();
    expect(ctx.standingSlip()).toBe(slip);
    expect(ctx.miniAnchor === at(8)).toBe(true);
    expect(slip.entry).toEqual(expected);
    expect(ctx.S.readerTake).toMatchObject({ index: 8, id: 'お金' });
  }),
);

test.each([8, 9])('the word page opened from piece %i is corrected in place', (atIndex) =>
  firstOpen(async ({ ctx, at, tap, arrive, expected }) => {
    await tap(atIndex);
    await tap(atIndex);
    const page = ctx.standingSlip().entry;
    const origin = ctx.ladderVisit;
    origin.rung = 'page';
    ctx.ladderPages.set(page, origin);
    ctx.heroSource.set(page, at(atIndex));
    ctx.S.dialogInvoker = {
      kind: atIndex === 8 ? 'reader-lookup' : 'reader-token',
      index: String(atIndex),
    };
    ctx.S.stack.push(page);
    ctx.ladderVisit = null;
    ctx.removeMini();
    await arrive();
    expect(ctx.S.stack).toEqual([expected]);
    expect(ctx.S.stack[0]).toBe(page);
    expect(ctx.standingSlip()).toBeNull();
    expect(origin.anchor.isConnected).toBe(true);
    expect(ctx.heroSource.get(page)).toBe(at(8));
    expect(ctx.S.dialogInvoker.kind).toBe('reader-token');
    // Back invokes the saved stage, without another learner tap.
    ctx.S.stack.pop();
    ctx.ladderVisit = origin;
    origin.rung = 'stage';
    await origin.openStage({ restore: true });
    expect(ctx.standingSlip().entry).toEqual(expected);
  }),
);

test('hold a selected word until selection moves, keep other joins and compensate reflow above the reading line', () =>
  firstOpen(async ({ ctx, at, arrive }) => {
    const selected = at(63);
    const selection = { isCollapsed: false, containsNode: (n) => n === selected };
    ctx.window.getSelection = () => selection;
    ctx.window.scrollY = 800;
    ctx.window.scrollBy = ({ top }) => {
      ctx.window.scrollY += top;
    };
    for (const node of ctx.reader.querySelectorAll('.tok')) {
      node.getBoundingClientRect = () => ({
        top: at(9) ? 5 : -17,
        bottom: Number(node.dataset.index) < 33 ? -1 : 19,
      });
    }
    await arrive();
    expect(at(8).textContent).toBe('お金');
    expect(at(63)).toBe(selected);
    expect(ctx.window.scrollY).toBe(778);
    selection.isCollapsed = true;
    ctx.window.scrollY = 0;
    ctx.document.listeners.selectionchange[0]();
    expect(at(63).textContent).toBe('お金');
  }));

test('a press begun on a piece gets its click before replacement', () =>
  firstOpen(async ({ ctx, at, arrive }) => {
    const prefix = at(8);
    let land;
    ctx.ladderPointers.add(1);
    ctx.afterPressLands = (callback) => {
      land = callback;
    };
    await arrive();
    expect(at(8)).toBe(prefix);
    ctx.ladderPointers.clear();
    expect(land).toBeTypeOf('function');
    land();
    expect(at(8).textContent).toBe('お金');
  }));

test('a lookup still waiting on the prefix cannot replace a newer slip', () =>
  firstOpen(async ({ ctx, at, tap, arrive }) => {
    let release;
    ctx.ensureDictionaryRowsForForm = () =>
      new Promise((done) => {
        release = done;
      });
    const first = tap(8);
    await ctx.readerTokenDoors.get(at(33)).reopen();
    const slip = ctx.standingSlip();
    await arrive();
    release();
    await first;
    expect(ctx.standingSlip() === slip).toBe(true);
    expect(ctx.miniAnchor === at(33)).toBe(true);
  }));

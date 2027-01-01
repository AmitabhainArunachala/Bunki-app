/* global URL */
// What a word's page says beside the meaning belongs to the entry whose meaning it shows. Found on the build of
// 2026-12-28: いる "to be (of animate objects)", opened from 済んでいます, stood as "Godan verb" and its table said
// いります, いらない. An entry opened by its number took its meaning from that entry, but its class, its forms and its
// level from the short list's row of the same spelling, and the short list's いる is 要る, "to be needed".
// The real dictionary files are read here, and the app's own functions run on them.
import { readFileSync } from 'node:fs';
import { setTimeout, clearTimeout } from 'node:timers';
import { setImmediate } from 'node:timers/promises';
import { createContext, runInContext, runInNewContext } from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import { fakeDocument } from './support/fake-dom.mjs';
import * as savePlaces from '../prototypes/corridor/modules/save-places.mjs';
import * as guide from '../prototypes/corridor/modules/word-guide.mjs';
import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import { readerPlaces } from './reader-places.mjs';

const read = (path) =>
  JSON.parse(readFileSync(new URL(`data/share_alike/${path}`, CORRIDOR), 'utf8'));
const dict = read('dict.json').words;
const words = read('words.json').words;
const index = read('dict-v2/index.json');
const details = new Map();
for (let shard = 0; shard < 16; shard += 1)
  for (const entry of read(`dict-v2/${shard.toString(16).padStart(2, '0')}.json`).entries)
    details.set(String(entry[0]), entry);
const byNumber = new Map(index.entries.map((row) => [String(row[0]), row]));
/** Every entry a spelling of the short list can open. */
const byForm = new Map();
for (const row of index.entries)
  for (const form of new Set([row[1], ...row[4], ...row[5]]))
    if (dict[form]) byForm.set(form, [...(byForm.get(form) || []), row]);

const code = [
  corridorDeclarations('modules/dictionary.mjs', ['entryFactsFor'], ['entryFactsFor']),
  corridorDeclarations('modules/dictionary.mjs', [
    'lookup',
    'dictionaryCoreMatch',
    'dictionaryGlossSummary',
    'dictionaryReadingSupportsForm',
    'dictionarySummaryFor',
    'dictionaryRowsForForm',
    'dictionaryRowsFor',
    'dictionaryDetailRowsFor',
    'dictionaryDetailsFor',
    'normalizeGloss',
    'conjugations',
    'renderConjugation',
  ]),
  corridorDeclarations('corridor.js', [
    'KATA_TO_HIRA_OFFSET',
    'kataToHira',
    'GLOSS_MESSY',
    'GLOSS_LEAD',
    'GODAN_ROW',
    'GODAN_TE',
    'WRITTEN_GLOSS_INDEX',
    'writtenGlosses',
    'dictionaryReadingSummaries',
    'dictionaryRowBySeq',
    'WORD_FACT_POS',
  ]),
  '({ lookup, conjugations, renderConjugation, dictionaryReadingSupportsForm, WORD_FACT_POS })',
].join('\n');

/** The app with its dictionary open. `complete`: the full dictionary has answered for these spellings. */
function app({ complete = [], loaded = true, ...lists } = {}) {
  const D = {
    dict,
    words,
    ...lists,
    dictionaryIndex: index,
    dictionaryMode: 'main',
    dictionaryState: 'ready',
    dictionaryDetails: loaded ? details : new Map(),
    dictionaryBySeq: byNumber,
    dictionaryByForm: new Map(complete.map((form) => [form, byForm.get(form) || []])),
    dictionaryCompleteForms: new Set(complete),
  };
  /** Just enough of a page to see which lines are written on it. */
  const el = (tag, className, text) => ({
    className,
    text: text || '',
    kids: [],
    dataset: {},
    setAttribute() {},
    addEventListener() {},
    append(...kids) {
      this.kids.push(...kids);
    },
  });
  return runInNewContext(code, {
    D,
    S: {},
    el,
    bi: () => false,
    withEn: (node) => node,
    entryFacts: guide.entryFacts,
    rowMeansEntry: guide.rowMeansEntry,
    document: { createTextNode: (text) => ({ text, kids: [] }) },
  });
}
const host = app();
const className = (rec) => host.WORD_FACT_POS[String(rec?.p || '').split(' · ')[0]]?.[1] || null;
function table(word, rec, from = host) {
  const sheet = {
    kids: [],
    querySelectorAll: () => [],
    append(...kids) {
      this.kids.push(...kids);
    },
  };
  from.renderConjugation(sheet, word, rec?.p);
  return sheet.kids.flatMap((kid) => kid.kids).map((row) => row.kids.at(-1).text);
}
/** The word page's three facts for a spelling opened by an entry's number, as from an article. */
function page(word, seq, from = host) {
  const rec = from.lookup(word, seq, byNumber.get(seq)?.[5][0]);
  return {
    mean: rec.m[0],
    class: className(rec),
    level: rec.jlpt || null,
    forms: table(word, rec, from),
  };
}

describe('a word opened by its entry', () => {
  const places = readerPlaces();
  /** The page a tap opens on the word that begins at `text` in an article (`skip` characters into it). */
  const tapped = (id, text, skip) => {
    const { tokens } = places.article(id).passage;
    const from =
      tokens
        .map((token) => token.s)
        .join('')
        .indexOf(text) + skip;
    let at = 0;
    for (let past = tokens[0].s.length; past <= from; past += tokens[at].s.length) at += 1;
    const door = places.door(id, at);
    return { opens: `${door.b} ${door.seq}`, ...page(door.b, String(door.seq)) };
  };
  const BE = [
    'います',
    'いて',
    'いた',
    'いない',
    'いられる',
    'いれば',
    'いよう',
    'いさせる',
    'いろ',
  ];
  const NEED = [
    'いります',
    'いって',
    'いった',
    'いらない',
    'いれる',
    'いれば',
    'いろう',
    'いられる',
    'いらせる',
    'いれ',
  ];

  const resolution = [
    corridorDeclarations('corridor.js', ['resolveReaderChoice']),
    corridorDeclarations('modules/library.mjs', [
      'readerChoicePassage',
      'readerChoiceToken',
      'readerChoiceRows',
      'readerChoiceNamed',
      'readerChoiceTokenHolds',
    ]),
    'resolveReaderChoice',
  ].join('\n');
  // The index can name 居る before the sentence has had its say. Open the very same page
  // while one answer is missing, then let the card and page share the answer.
  it.each(['index', 'senses', '09', '08', '0c', '06', '00', '07'])(
    'keeps the meaning of 注意がいる when %s arrives last',
    async (last) => {
      const id = 'bunki-graded-n3-feel-jingu-forest';
      const at = 545;
      const { D, reader, net } = places;
      const { token } = places.rowAt(id, at);
      const { dictionaryIndex, senseSidecar, dictionaryDetails } = D;
      const before = { ...net };
      const S = { view: 'reader', passageId: id, stack: [] };
      const paints = [];
      const resolve = runInNewContext(resolution, {
        ...reader,
        D,
        S,
        refreshWordSheet: (node) => paints.push(node.seq),
      });
      const { promise, resolve: release } = Promise.withResolvers();
      const rows = D.dictionaryByForm.get('いる');
      try {
        if (last === 'index') D.dictionaryIndex = null;
        else if (last === 'senses') D.senseSidecar = undefined;
        else {
          D.dictionaryDetails = new Map(
            rows
              .filter((row) => reader.dictionaryShardId(row[0]) !== last)
              .map(([seq]) => [String(seq), dictionaryDetails.get(String(seq))]),
          );
          expect(D.dictionaryDetails.size).toBe(rows.length - 1);
        }
        net.index = async () => {
          if (last === 'index') await promise;
          D.dictionaryIndex = dictionaryIndex;
        };
        net.senses = async () => {
          if (last === 'senses') await promise;
          D.senseSidecar = senseSidecar;
        };
        net.shard = async (shard) => {
          expect(shard).toBe(last);
          await promise;
          D.dictionaryDetails = dictionaryDetails;
        };
        const ahead = async () => {
          await reader.readyTokenReading(token);
          await reader.ensureSense(token, reader.readingTokenEntry(token));
        };
        const card = ahead();
        await setImmediate();
        const node = places.opens(id, at);
        S.stack.push(node);
        resolve(node);
        resolve(node);
        await setImmediate();
        const early = node.seq;
        release();
        await card;
        await setImmediate();
        expect(page(node.id, node.seq)).toEqual({
          mean: 'to be needed',
          class: 'Godan verb',
          level: 'N5',
          forms: NEED,
        });
        expect(early).toBeUndefined();
        expect(node.seq).toBe('1546640');
        expect(node.readerChoice).toBeUndefined();
        expect(paints).toEqual(['1546640']);
      } finally {
        release();
        Object.assign(D, { dictionaryIndex, senseSidecar, dictionaryDetails });
        for (const key of ['index', 'shard', 'senses']) delete net[key];
        Object.assign(net, before);
      }
    },
  );

  // Real article and reader code. Leave the response outstanding until after the page
  // has opened, as on a connection that comes back while the learner is reading.
  const retrySource = [
    corridorDeclarations('corridor.js', [
      'senseSidecarPromise',
      'ensureSenseSidecar',
      'SENSE_GAVE_UP',
      'wireTokenGestures',
      'keepWord',
      'saveWord',
      'undoAddedCapture',
      'removeKept',
      'restoreKept',
      'refreshSavedCounts',
      'canonicalRecordJson',
      'reviewVoiceTarget',
      'keepInFlight',
      'listRowFor',
      'writeListMembership',
      'bundledReaderListWord',
      'sameItem',
      'setOwnRecordValue',
      'commitCapture',
      'captureSourceContext',
      'captureStorePatch',
      'wordCapturePlan',
      'wordStudied',
      'wordCardIdentity',
      'wordNodeIdentity',
      'sameWordIdentity',
      'wordAnswerIdentity',
      'savedAnswerFor',
      'wordSelection',
      'nonBlankMeanings',
      'nonEmptyString',
      'explicitWordSnapshot',
      'dictionaryRowBySeq',
      'readerReadingFits',
      'entryKanaIndex',
      'readerSummaryFor',
      'KANA_VOWEL_ROWS',
      'kanaReadingKey',
      'kataToHira',
      'KATA_TO_HIRA_OFFSET',
      'dictionaryReadingSummaries',
      'writtenGlosses',
      'WRITTEN_GLOSS_INDEX',
    ]),
    ...['readerSaveToken', 'readerSaveEntry', 'prepareReaderSave', 'warmReaderCards'].map((name) =>
      corridorDeclarations('modules/library.mjs', [name], [name]),
    ),
    corridorDeclarations('modules/library.mjs', ['restoreReaderSense']),
    corridorDeclarations('modules/word-entry.mjs', [
      'roomContextSpread',
      'listsWithout',
      'unsaveEverywhere',
      'wordSaveFacts',
      'wordCaptureState',
      'entryCueReading',
      'captureAddition',
      'keptState',
    ]),
    corridorDeclarations('modules/capture.mjs', ['readerQuickRecord']),
    corridorDeclarations('modules/study-host.mjs', [
      'learningItemNode',
      'reviewCardBack',
      'reviewAnswerAvailable',
    ]),
    corridorDeclarations('modules/dictionary.mjs', ['senseRefine', 'ensureSense', 'teFormRecord']),
    '({keepWord, saveWord, removeKept, reviewVoiceTarget, writeListMembership, savedAnswerFor, reviewCardBack, reviewAnswerAvailable, learningItemNode, wordCaptureState, ensureSenseSidecar, ensureSense, wireTokenGestures, senseRefine, SENSE_GAVE_UP})',
  ].join('\n');
  const retryReader = (fetchData, extra = {}) => {
    const id = 'bunki-graded-n3-feel-jingu-forest';
    const at = 545;
    const { D, reader } = places;
    const passage = places.article(id).passage;
    const { token } = places.rowAt(id, at);
    const S = { view: 'reader', passageId: id, stack: [] };
    const paints = [];
    const none = () => {};
    Object.assign(S, { taken: [], srs: {}, deepWords: {}, revlog: [] });
    const writes = [];
    const events = { addEventListener: none, removeEventListener: none };
    const api = runInNewContext(retrySource, {
      ...reader,
      D,
      S,
      window: events,
      fetchData,
      refreshWordSheet: (node) => paints.push(node.seq),
      srsKey: (t, id) => t + ':' + id,
      recordEpoch: 1,
      recordWritable: () => true,
      personalHost: null,
      capturePending: new Set(),
      NODE_KIND: { word: ['語', 'word'] },
      owns: Object.hasOwn,
      recordFailure: (error) => {
        throw new Error(error);
      },
      plainRecord: (value) => !!value && typeof value === 'object',
      learningContextRef: none,
      ensureArticle: async (p) => p,
      saveMemoryWritable: () => false,
      refreshWordSaveControls: none,
      setTimeout,
      clearTimeout,
      commitStorePatch: async (change) => {
        const patch = change(S);
        writes.push(patch);
        Object.assign(S, patch);
        return true;
      },
      wireReaderWordMenu: none,
      setReaderTake: none,
      glossReaderToken: none,
      readerTokenPainters: new Map(),
      readerTokenDoors: new WeakMap(),
      displayPairs: (t) => [{ t: t.s }],
      activateWordLadder: (_, options) => options.gloss(),
      senseChoice: () => null,
      ...extra,
    });
    const { quickLook: touch, save: menu } = api.wireTokenGestures(events, token, at, passage);
    const open = () => {
      const node = places.opens(id, at);
      S.stack.push(node);
      return node;
    };
    return { ...api, S, token, touch, open, paints, events, menu, writes };
  };

  it('a dictionary card and its new list survive the first write together', async () => {
    const node = { t: 'word', id: 'いる', seq: '1546640', reading: 'いる' };
    const app = retryReader(nothing, {
      saveMemoryWritable: () => true,
      withListUsed: savePlaces.withListUsed,
    });
    expect(await app.writeListMembership(node, node.id, 'Forest', true)).toBe('ok');
    const [first] = app.writes;
    expect(first.taken).toHaveLength(1);
    expect(first.taken[0]).toMatchObject({ entrySeq: node.seq, started: expect.any(Number) });
    expect(first.lists?.Forest).toEqual([
      expect.objectContaining({ id: node.id, ts: first.taken[0].ts }),
    ]);
    expect(first.saveMemory).toBeDefined();
    expect(app.writes).toHaveLength(1);
    expect(await app.writeListMembership(node, node.id, 'Forest', true)).toBe('ok');
    expect(app.S.taken).toHaveLength(1);
    expect(app.S.lists.Forest).toHaveLength(1);
  });

  it('a refused list save leaves neither half behind', async () => {
    const node = { t: 'word', id: 'いる' };
    const app = retryReader(nothing, {
      commitStorePatch: async (change) => {
        const patch = change(app.S);
        if (patch.lists) return false;
        Object.assign(app.S, patch);
        return true;
      },
    });
    expect(await app.writeListMembership(node, node.id, 'Forest', true)).not.toBe('ok');
    expect(app.S.taken).toEqual([]);
    expect(app.S.lists).toBeUndefined();
    expect(app.S.roomStale).toBeFalsy();
  });

  it('a list keeps the source of a sentence in the same write', async () => {
    const context = { id: 'sentence' };
    const node = { t: 'word', id: 'いる', sourceContext: context };
    const app = retryReader(nothing, {
      contextFromTeacherNode: (word) => word.sourceContext,
      resolveTeacherSource: () => ({}),
      assertLearningSource: nothing,
      teacherContextModule: { selectTeacherContext: (_, entry) => ({ entries: [entry] }) },
    });
    expect(await app.writeListMembership(node, node.id, 'Forest', true)).toBe('ok');
    expect(app.writes).toHaveLength(1);
    expect(app.S.teacherContexts.entries).toEqual([context]);
    expect(app.S.taken[0].sourceContextRef).toBe(context.id);
    expect(app.S.lists.Forest[0].sourceContextRef).toBe(context.id);
  });

  it('a private dictionary list keeps the card unstarted', async () => {
    const node = { t: 'word', id: 'いる' };
    const app = retryReader(nothing, { personalHost: { captureAccess: () => () => true } });
    expect(await app.writeListMembership(node, node.id, 'Forest', true)).toBe('ok');
    expect(app.writes).toHaveLength(1);
    expect(app.S.taken[0].started).toBeUndefined();
    expect(app.S.lists.Forest[0].id).toBe(node.id);
  });

  it('the waiting reader slip keeps Save active without borrowing a meaning', () => {
    const id = 'bunki-graded-n3-feel-jingu-forest';
    const { D } = places;
    const articles = D.senseSidecar;
    let button;
    const at = openPage(
      { t: 'word', id: 'いる', seq: '1546640', reading: 'いる' },
      {
        articleVocabulary: () => ({ allows: () => true }),
        readerQuickRecord: () => ({ r: 'いる', m: ['to be'] }),
        reserveSenseRoom: nothing,
        saveOne: (options) => {
          button = options;
          return at.context.el('button', 'save-one');
        },
      },
    );
    try {
      D.senseSidecar = undefined;
      const door = places.door(id, 545);
      at.context.showMini(
        at.sheet().querySelector('.headword'),
        { ...door, sensePending: true },
        nothing,
        {
          reader: true,
          from: { passage: id, index: 545 },
          entryNode: places.opens(id, 545),
        },
      );
      expect(at.text('.mini-gloss')).toBe('…');
      expect(button.held).toBe(false);
      expect(button.node.seq).toBeUndefined();
      expect(button.node.from).toEqual({ passage: id, index: 545 });
    } finally {
      D.senseSidecar = articles;
    }
  });

  it.each(['menu', 'list'])(
    'a %s press reaches storage before close with the file still outstanding',
    async (via) => {
      const { D } = places;
      const articles = D.senseSidecar;
      const gate = Promise.withResolvers();
      let open = true;
      const app = retryReader(
        async () => {
          await gate.promise;
          return { ok: true, json: async () => ({ schemaVersion: 1, articles }) };
        },
        { recordWritable: () => open },
      );
      D.senseSidecar = undefined;
      const load = app.ensureSenseSidecar();
      try {
        const { node } = app.menu();
        const press =
          via === 'list'
            ? app.writeListMembership(node, 'いる', 'Forest', true)
            : app.keepWord(node, 'いる');
        // No timer or file completion between the press and handing it to the store.
        const stored = JSON.parse(JSON.stringify(app.S.taken));
        open = false;
        gate.resolve();
        await load;
        await press;
        expect(stored).toHaveLength(1);
        expect(stored[0]).toMatchObject({
          id: 'いる',
          ctx: { p: 'bunki-graded-n3-feel-jingu-forest', i: 545, scope: 'sent' },
          readerPending: { b: 'いる' },
        });
        expect(stored[0].entrySeq).toBeUndefined();
        if (via === 'list') expect(app.S.lists.Forest).toHaveLength(1);
        expect(app.writes).toHaveLength(1);
        expect(app.S.taken).toEqual(stored);
        expect(app.savedAnswerFor(stored[0], { taken: stored }).seq).toBe('1546640');
      } finally {
        gate.resolve();
        D.senseSidecar = articles;
      }
    },
  );

  it.each(['before', 'after'])(
    'Save says it once and Undo %s the answer leaves no card',
    async (when) => {
      const { D } = places;
      const articles = D.senseSidecar;
      const messages = [];
      const gate = Promise.withResolvers();
      const app = retryReader(
        async () => {
          await gate.promise;
          return { ok: true, json: async () => ({ schemaVersion: 1, articles }) };
        },
        {
          saveNewsQuiet: false,
          recordReady: () => true,
          tx: (_, en) => en,
          saySaveNews: (message, action) => messages.push({ message, action }),
        },
      );
      try {
        D.senseSidecar = null;
        const { node } = app.menu();
        const save = app.saveWord(node, 'いる');
        expect(app.writes).toHaveLength(1);
        expect(await save).toBe(true);
        expect(app.savedAnswerFor(app.S.taken[0]).status).toBe('unavailable');
        if (when === 'after') {
          gate.resolve();
          await app.ensureSenseSidecar();
          expect(app.savedAnswerFor(app.S.taken[0]).seq).toBe('1546640');
        }
        expect(messages.map((row) => row.message)).toEqual(['Saved in Review']);
        expect(await messages[0].action[1]()).toBe(true);
        gate.resolve();
        await app.ensureSenseSidecar();
        await setImmediate();
        expect(app.S.taken).toEqual([]);
        expect(app.S.deepWords).toEqual({});
        expect(app.writes).toHaveLength(2);
        expect(messages.map((row) => row.message)).toEqual(['Saved in Review', 'Undone']);
      } finally {
        gate.resolve();
        D.senseSidecar = articles;
      }
    },
  );

  it('a long press without a prior tap fetches missing details without delaying Save', async () => {
    const { D } = places;
    const all = D.dictionaryDetails;
    const gate = Promise.withResolvers();
    const requests = [];
    const app = retryReader(undefined, {
      senseChoice: () =>
        D.dictionaryDetails.has('1546640') ? null : { need: { forms: [], shards: ['09'] } },
      ensureDictionaryShard: async (shard) => {
        requests.push(shard);
        await gate.promise;
        D.dictionaryDetails = all;
      },
    });
    try {
      D.dictionaryDetails = new Map(all);
      D.dictionaryDetails.delete('1546640');
      const press = app.keepWord(app.menu().node, 'いる');
      expect(app.writes).toHaveLength(1);
      expect((await press).status).toBe('created');
      const card = app.S.taken[0];
      expect(app.savedAnswerFor(card).status).toBe('unavailable');
      expect(requests).toEqual(['09']);
      gate.resolve();
      await setImmediate();
      expect(app.savedAnswerFor(card).seq).toBe('1546640');
      expect(app.writes).toHaveLength(1);
    } finally {
      gate.resolve();
      D.dictionaryDetails = all;
    }
  });

  it('a menu opened while waiting saves the confirmed number if it arrived before the press', async () => {
    const { D } = places;
    const articles = D.senseSidecar;
    const app = retryReader(async () => ({
      ok: true,
      json: async () => ({ schemaVersion: 1, articles }),
    }));
    try {
      D.senseSidecar = null;
      const { node } = app.menu();
      expect(node.readerPending).toBeDefined();
      await setImmediate();
      expect(D.senseSidecar).toBe(articles);
      const press = app.keepWord(node, 'いる');
      expect(app.S.taken[0]?.entrySeq).toBe('1546640');
      expect((await press).status).toBe('created');
      expect(app.S.taken[0].readerPending).toBeUndefined();
      expect(app.S.deepWords['いる'].seq).toBe('1546640');
      expect(app.writes).toHaveLength(1);
    } finally {
      D.senseSidecar = articles;
    }
  });

  it('menu Save follows the pressed sentence even after leaving for another いる', async () => {
    const { D, net } = places;
    const articles = D.senseSidecar;
    const gate = Promise.withResolvers();
    const app = retryReader(async () => {
      await gate.promise;
      return { ok: true, json: async () => ({ schemaVersion: 1, articles }) };
    });
    try {
      D.senseSidecar = undefined;
      net.senses = app.ensureSenseSidecar;
      const loading = app.ensureSenseSidecar();
      const facts = app.menu();
      expect(facts.held).toBe(false);
      expect(facts.node.seq).toBeUndefined();
      facts.node.contextSentence = '注意がいる。';
      const pressed = app.keepWord(facts.node, 'いる');
      const again = app.keepWord(facts.node, 'いる');
      expect(app.writes).toHaveLength(1);
      app.S.passageId = 'wikinews:1403';
      app.S.stack = [places.opens(app.S.passageId, 350)];
      gate.resolve();
      await loading;
      expect((await pressed).status).toBe('created');
      expect((await again).status).toBe('already-kept');
      expect(app.writes).toHaveLength(1);
      expect(app.S.taken).toMatchObject([
        {
          id: 'いる',
          readerPending: { b: 'いる' },
          contextSentence: '注意がいる。',
          ctx: { p: 'bunki-graded-n3-feel-jingu-forest', i: 545, scope: 'sent' },
        },
      ]);
      expect(app.S.taken[0].entrySeq).toBeUndefined();
      expect(app.savedAnswerFor(app.S.taken[0]).seq).toBe('1546640');
      expect(app.savedAnswerFor(app.S.taken[0]).meanings[0]).toBe('to be needed');
      expect(places.opens(app.S.passageId, 350).seq).toBe('1577980');
      expect(app.open().seq).toBe('1546640');
    } finally {
      gate.resolve();
      D.senseSidecar = articles;
      delete net.senses;
    }
  });

  it.each(['503', 'delayed response'])(
    'a page Save after %s keeps the sentence and resolves without a second write',
    async (failure) => {
      const { D, net } = places;
      const articles = D.senseSidecar;
      const gate = Promise.withResolvers();
      let offline = true;
      const app = retryReader(async () => {
        if (failure === 'delayed response') await gate.promise;
        if (offline) return { ok: false, status: 503 };
        return { ok: true, json: async () => ({ schemaVersion: 1, articles }) };
      });
      try {
        D.senseSidecar = undefined;
        net.senses = app.ensureSenseSidecar;
        const load = app.ensureSenseSidecar();
        if (failure === '503') await load;
        const node = app.open();
        if (failure === '503') {
          net.index = nothing;
          const resolve = runInNewContext(resolution, {
            ...places.reader,
            D,
            S: app.S,
            refreshWordSheet: nothing,
          });
          resolve(node);
          await setImmediate();
          expect(node.readerChoice?.state).toBe('waiting');
        }
        expect(node.seq).toBeUndefined();
        expect(app.wordCaptureState(node)).toBe('take');
        node.contextSentence = '注意がいる。';
        const save = app.keepWord(node, 'いる');
        expect(app.writes).toHaveLength(1);
        if (failure === 'delayed response') {
          app.S.stack = [];
          app.S.view = 'tray';
        }
        expect((await save).status).toBe('created');
        const card = app.S.taken[0];
        expect(app.learningItemNode(card)).toMatchObject({
          contextSentence: '注意がいる。',
          keptAnswer: { status: 'unavailable' },
        });
        expect(card.from).toMatchObject({
          passage: 'bunki-graded-n3-feel-jingu-forest',
          index: 545,
        });
        expect(card.ctx).toMatchObject({ p: card.from.passage, i: 545, scope: 'sent' });
        expect(card.entrySeq).toBeUndefined();
        expect(app.savedAnswerFor(card).status).toBe('unavailable');
        expect(app.reviewAnswerAvailable(card)).toBe(false);
        expect(app.reviewCardBack(card)).toBeNull();
        const originalCaption = D.wordCaption;
        try {
          D.wordCaption = () => ({ first: '居る', speech: 'ちがう' });
          expect(app.reviewVoiceTarget(card)).toBeNull();
        } finally {
          D.wordCaption = originalCaption;
        }
        const before = JSON.stringify(app.S.taken);
        offline = false;
        gate.resolve();
        await load;
        await app.ensureSenseSidecar();
        await setImmediate();
        expect(app.savedAnswerFor(card)).toMatchObject({ seq: '1546640', status: 'available' });
        expect(app.learningItemNode(card)).toMatchObject({
          seq: '1546640',
          reading: 'いる',
          contextSentence: '注意がいる。',
        });
        expect(app.reviewAnswerAvailable(card)).toBe(true);
        const back = app.reviewCardBack(card);
        expect(back.senses[0]).toBe('to be needed');
        expect(app.reviewVoiceTarget(card, back).entrySeq).toBe('1546640');
        try {
          D.wordCaption = () => ({ first: 'いる', speech: 'ちがう' });
          expect(app.reviewVoiceTarget(card, back)).toMatchObject({
            text: 'いる',
            entrySeq: '1546640',
          });
          expect(app.reviewVoiceTarget({ t: 'word', id: '別' }).text).toBe('ちがう');
        } finally {
          D.wordCaption = originalCaption;
        }
        if (failure === '503') expect(node.seq).toBe('1546640');
        else expect(app.paints).toEqual([]);
        expect(app.wordCaptureState(app.open())).toBe('taken');
        const restored = { ...app.S, taken: JSON.parse(before) };
        expect(app.savedAnswerFor(card, restored).seq).toBe('1546640');
        restored.taken[0].readerPending.s = 'いた';
        expect(app.savedAnswerFor(card, restored).status).toBe('unavailable');
        expect(JSON.stringify(app.S.taken)).toBe(before);
        expect(app.S.revlog).toEqual([]);
        expect(app.S.srs).toEqual({});
        expect(app.writes).toHaveLength(1);
      } finally {
        offline = false;
        gate.resolve();
        D.senseSidecar = articles;
        delete net.index;
        delete net.senses;
      }
    },
  );

  it('Undo restores the waiting card and its list even if the sentence answered meanwhile', async () => {
    const { D } = places;
    const articles = D.senseSidecar;
    let undo;
    const app = retryReader(
      async () => {
        throw new Error('offline');
      },
      {
        tx: (_, en) => en,
        saySaveNews: (_, action) => {
          if (action) undo = action[1];
        },
      },
    );
    try {
      D.senseSidecar = null;
      const { node } = app.menu();
      expect(await app.writeListMembership(node, 'いる', 'Forest', true)).toBe('ok');
      const member = app.S.lists.Forest[0];
      expect(app.savedAnswerFor(member).status).toBe('unavailable');
      expect(app.S.taken).toHaveLength(1);
      expect(app.writes).toHaveLength(1);
      const before = JSON.stringify(app.S.taken);
      expect(await app.removeKept(node, 'いる')).toBe(true);
      expect(app.S.taken).toHaveLength(0);
      expect(app.S.lists.Forest).toHaveLength(0);
      D.senseSidecar = articles;
      expect(await undo()).toBe(true);
      expect(JSON.stringify(app.S.taken)).toBe(before);
      expect(app.S.lists.Forest).toEqual([member]);
      expect(app.savedAnswerFor(member).seq).toBe('1546640');
      expect(app.writes).toHaveLength(3);
    } finally {
      D.senseSidecar = articles;
    }
  });

  it('three offline touches retry once each and leave an older numbered card alone', async () => {
    const { D } = places;
    const articles = D.senseSidecar;
    let calls = 0;
    const app = retryReader(async () => {
      calls++;
      return { ok: false, status: 503 };
    });
    const row = {
      t: 'word',
      id: 'いる',
      entrySeq: '1577980',
      ts: 1,
      started: 2,
      from: { passage: 'bunki-graded-n3-feel-jingu-forest', index: 545 },
    };
    app.S.taken.push(row);
    app.S.deepWords['いる'] = { seq: row.entrySeq, r: 'いる', m: ['to be'] };
    app.S.srs['word:いる'] = { due: 7 };
    const before = JSON.stringify(app.S);
    try {
      D.senseSidecar = null;
      for (let i = 0; i < 3; i++) {
        app.touch();
        await setImmediate();
      }
      expect(calls).toBe(3);
      expect(app.menu().node.seq).toBeUndefined();
      await setImmediate();
      expect(calls).toBe(4);
      D.senseSidecar = articles;
      expect(app.savedAnswerFor(row).seq).toBe('1577980');
      expect((await app.keepWord(app.menu().node, 'いる')).status).toBe('held');
      expect(JSON.stringify(app.S)).toBe(before);
      expect(app.writes).toEqual([]);
    } finally {
      D.senseSidecar = articles;
    }
  });

  it.each(['503', 'rejection', 'invalid'])(
    'retries a missed article sense on touch after %s and corrects the open page in place',
    async (failure) => {
      const { D } = places;
      const articles = D.senseSidecar;
      const { promise, resolve: release } = Promise.withResolvers();
      let calls = 0;
      const app = retryReader(async (path) => {
        expect(path).toBe('data/articles/senses.json');
        if (++calls === 1) {
          if (failure === 'rejection') throw new Error('offline');
          if (failure === 'invalid') return { ok: true, json: async () => ({ schemaVersion: 1 }) };
          return { ok: false, status: 503 };
        }
        await promise;
        return { ok: true, json: async () => ({ schemaVersion: 1, articles }) };
      });
      try {
        D.senseSidecar = undefined;
        await app.ensureSenseSidecar();
        await setImmediate();
        expect(calls).toBe(1);
        app.touch();
        await setImmediate();
        const node = app.open();
        node.sheetScroll = 88;
        expect(node.seq).toBeUndefined();
        release();
        await setImmediate();
        expect(page(node.id, node.seq)).toMatchObject({
          mean: 'to be needed',
          class: 'Godan verb',
          forms: NEED,
        });
        expect(app.S.stack.at(-1)).toBe(node);
        expect(node.sheetScroll).toBe(88);
        expect(app.paints).toEqual(['1546640']);
        await app.ensureSenseSidecar();
        expect(calls).toBe(2);
      } finally {
        release();
        D.senseSidecar = articles;
      }
    },
  );

  it('stays quiet offline and never replaces a page opened since the retry', async () => {
    const { D } = places;
    const articles = D.senseSidecar;
    let calls = 0;
    const app = retryReader(async () => {
      if (++calls < 3) throw new Error('offline');
      return { ok: true, json: async () => ({ schemaVersion: 1, articles }) };
    });
    try {
      D.senseSidecar = undefined;
      await app.ensureSenseSidecar();
      app.touch();
      await setImmediate();
      const node = app.open();
      // A repaint and the same page built ahead both ask for the sense again.
      const door = places.reader.readingTokenEntry(app.token);
      await Promise.all([app.ensureSense(app.token, door), app.ensureSense(app.token, door)]);
      await setImmediate();
      expect(calls).toBe(2);
      expect(D.senseSidecar).toBeFalsy();
      expect(node.seq).toBeUndefined();
      // An explicit homograph choice inherits the very same sentence address.
      const next = { t: 'word', id: 'いる', seq: '1577980', from: node.from };
      app.S.stack.push(next);
      await Promise.all([app.ensureSenseSidecar(), app.ensureSenseSidecar()]);
      await setImmediate();
      expect(calls).toBe(3);
      expect(app.paints).toEqual([]);
      expect(next.seq).toBe('1577980');
      expect(node.seq).toBeUndefined();
    } finally {
      D.senseSidecar = articles;
    }
  });

  it('tries the missing shard on a new touch after four unanswered rounds', async () => {
    const { D } = places;
    const all = D.dictionaryDetails;
    let requests = 0;
    const app = retryReader(undefined, {
      senseChoice: () =>
        D.dictionaryDetails.has('1546640') ? null : { need: { forms: [], shards: ['09'] } },
      ensureDictionaryShard: async () => {
        if (++requests === 5) D.dictionaryDetails = all;
      },
    });
    try {
      D.dictionaryDetails = new Map(all);
      D.dictionaryDetails.delete('1546640');
      const slip = { ...app.events, dataset: {}, isConnected: false };
      app.senseRefine(app.token, places.reader.readingTokenEntry(app.token), slip, () => {});
      await setImmediate();
      expect(requests).toBe(4);
      app.touch();
      await setImmediate();
      expect(requests).toBe(5);
      expect(app.SENSE_GAVE_UP.has(app.token)).toBe(false);
      expect(app.open().seq).toBe('1546640');
    } finally {
      D.dictionaryDetails = all;
    }
  });

  it('いる in 済んでいます is "to be": an ichidan verb, います and いない', () => {
    expect(tapped('bunki-read-n2-forgetting-curve', '済んでいます', 3)).toMatchObject({
      opens: 'いる 1577980',
      mean: 'to be (of animate objects)',
      class: 'Ichidan verb',
      forms: BE,
    });
  });

  it('いる in 注意がいる is "to be needed": a godan verb, いります and いらない', () => {
    expect(tapped('bunki-essay-n1-ise-time', '注意がいる', 3)).toMatchObject({
      opens: 'いる 1546640',
      mean: 'to be needed',
      class: 'Godan verb',
      forms: NEED,
    });
  });

  // the short list has 居る and 要る without a class: a page may be silent about it, and never say the other's
  const kanji = (forms, sign) => forms.map((form) => sign + form.slice(1));
  const opened = (word, seq) => {
    const from = app({ complete: [word] }),
      rec = from.lookup(word);
    return [page(word, seq, from), { class: className(rec), forms: table(word, rec, from) }];
  };
  it('居る and 要る by their kanji never show each other’s class or forms', () => {
    for (const [word, seq, name, forms] of [
      ['居る', '1577980', 'Ichidan verb', BE],
      ['要る', '1546640', 'Godan verb', NEED],
    ])
      for (const shown of opened(word, seq)) {
        expect([null, name]).toContain(shown.class);
        expect([[], kanji(forms, word[0])]).toContainEqual(shown.forms);
      }
  });

  it('居る and 要る by their kanji have their class and their forms', () => {
    for (const shown of opened('居る', '1577980'))
      expect(shown).toMatchObject({ class: 'Ichidan verb', forms: kanji(BE, '居') });
    for (const shown of opened('要る', '1546640'))
      expect(shown).toMatchObject({ class: 'Godan verb', forms: kanji(NEED, '要') });
  });

  it('a level comes from the row that is this entry: いる has N5 twice, from 居る and from 要る', () => {
    expect(page('いる', '1577980').level).toBe('N5');
    expect(page('いる', '1546640').level).toBe('N5');
  });

  it('かける is 掛ける, 駆ける or 翔る, each with its own class, forms and level', () => {
    expect(page('かける', '1207610')).toMatchObject({ class: 'Ichidan verb', level: 'N5' });
    const run = [...byForm.get('かける')].find((row) => row[1] === '駆ける');
    expect(page('かける', run[0])).toMatchObject({
      mean: 'to run',
      class: 'Ichidan verb',
      level: 'N3',
    });
    const soar = [...byForm.get('かける')].find((row) => row[3] === 'to soar');
    expect(page('かける', soar[0])).toMatchObject({ class: 'Godan verb', level: null });
    expect(page('かける', soar[0]).forms).toEqual(
      expect.arrayContaining(['かけります', 'かけらない']),
    );
  });

  it('a noun has no forms and no borrowed name: 臭い "smell", そこ "bottom"', () => {
    const smell = byForm.get('臭い').find((row) => row[3] === 'smell');
    expect(page('臭い', smell[0])).toMatchObject({ class: 'Noun', forms: [] });
    const bottom = byForm.get('そこ').find((row) => row[3] === 'bottom');
    expect(page('そこ', bottom[0])).toMatchObject({ class: 'Noun', level: 'N3' });
  });

  it('食べる changes nothing, opened plainly or by its number', () => {
    const eat = byForm.get('食べる')[0][0];
    expect(page('食べる', eat)).toMatchObject({ class: 'Ichidan verb', level: 'N5' });
    expect(host.lookup('食べる')).toMatchObject({ p: dict.食べる.p, jlpt: 'N5' });
    expect(page('食べる', eat).forms).toEqual(table('食べる', host.lookup('食べる')));
  });

  it('says nothing of a class it does not know yet, and never the other entry’s', () => {
    // before the entry's own file has arrived
    const cold = app({ loaded: false });
    expect(page('いる', '1577980', cold)).toMatchObject({ class: null, level: 'N5', forms: [] });
    expect(page('いる', '1546640', cold)).toMatchObject({ class: 'Godan verb', level: 'N5' });
  });
});

/** The rows of a level list for a spelling (a base may lack it, and is then red below, not silent). */
const listRows = (list, form) => guide.listRows?.(list, form) || [];

describe('over the whole short list', () => {
  const NAMES = {
    n: 'Noun',
    pn: 'Pronoun',
    exp: 'Expression',
    adv: 'Adverb',
    'adv-to': 'Adverb',
    'adj-i': 'I-adjective',
    'adj-na': 'Na-adjective',
    'adj-no': 'No-adjective',
    'adj-t': 'Taru-adjective',
    'adj-pn': 'Pre-noun adjectival',
    int: 'Interjection',
    conj: 'Conjunction',
    prt: 'Particle',
    ctr: 'Counter',
    pref: 'Prefix',
    suf: 'Suffix',
    num: 'Number',
    'aux-v': 'Auxiliary verb',
    vk: 'Kuru verb',
    vs: 'Suru verb',
    'vs-i': 'Suru verb',
  };
  const nameOf = (tag) =>
    NAMES[tag] || (/^v5/u.test(tag) ? 'Godan verb' : /^v1/u.test(tag) ? 'Ichidan verb' : null);

  it('no page names a class that the entry it shows does not have', () => {
    const wrong = [];
    let pages = 0;
    for (const [word, rows] of byForm)
      for (const row of rows) {
        pages += 1;
        const said = className(host.lookup(word, row[0]));
        if (
          said &&
          !details
            .get(String(row[0]))[3]
            .some((sense) => sense[0].some((tag) => nameOf(tag) === said))
        )
          wrong.push(`${word} ${row[3]}: ${said}`);
      }
    expect(pages).toBeGreaterThan(24_000);
    expect(wrong).toEqual([]);
  });

  it('two entries of one spelling and reading never lend each other a level', () => {
    // a level stands only where one of the two level lists has a row of this entry's own spelling and reading
    // (read here apart from the app: "なん; なに" is two readings, ～ねん is ねん)
    const parts = (text) => text.split(/[;、]/u).map((part) => part.replace(/[～\s]/gu, ''));
    const rowsOf = new Map();
    for (const list of [dict, words])
      for (const [key, item] of Object.entries(list))
        if (item.r)
          for (const form of parts(key)) rowsOf.set(form, [...(rowsOf.get(form) || []), item]);
    const wrong = [];
    for (const [word, rows] of byForm)
      for (const row of rows) {
        const level = host.lookup(word, row[0]).jlpt;
        if (!level) continue;
        const own = [row[1], ...row[4], ...row[5]].some((form) =>
          (rowsOf.get(form) || []).some(
            (item) =>
              `N${String(item.jlpt).replace(/^N/u, '')}` === level &&
              parts(item.r).some((r) => row[5].includes(r)),
          ),
        );
        if (!own) wrong.push(`${word} ${row[3]}: ${level}`);
      }
    expect(wrong).toEqual([]);
    for (const [word, mean] of [
      ['そう', 'monk'],
      ['パス', 'calipers'],
      ['あの', 'say'],
      ['と', 'ten'],
    ]) {
      const row = byForm.get(word).find((entry) => entry[3].startsWith(mean));
      expect([word, mean, host.lookup(word, row[0]).jlpt]).not.toEqual([
        word,
        mean,
        dict[word].jlpt,
      ]);
    }
  });

  /** The entries of every spelling that a row of the two lists names. */
  const everyForm = new Map();
  beforeAll(() => {
    for (const row of index.entries)
      for (const form of new Set([row[1], ...row[4], ...row[5]]))
        if (listRows(dict, form).length || listRows(words, form).length)
          everyForm.set(form, [...(everyForm.get(form) || []), row]);
  });
  /** What a row of a list may lend to: the entries of its own spelling and reading whose meaning it has. */
  const standsFor = ({ form, readings, item }) =>
    (everyForm.get(form) || []).filter(
      (row) =>
        readings.some((r) => host.dictionaryReadingSupportsForm(row, r, form)) &&
        guide.rowMeansEntry(item, row),
    );
  const named = ({ form }, rows) => `${form}: ${rows.map((row) => row[3]).join(' / ')}`;

  it('no row of the short list stands for two entries of its spelling and reading', () => {
    /** The rows that do, by name. */
    const double = (list) =>
      [...everyForm.keys()]
        .flatMap((form) => listRows(list, form))
        .flatMap((item) => {
          const rows = standsFor(item);
          return rows.length > 1 ? [named(item, rows)] : [];
        });
    // one row does: そう "yes; appears" is two words in one, and its level stands on "in that way" alone (see below)
    expect(double(dict)).toEqual(['そう: appearing that / in that way']);
    // a row that stands for two is seen: 駆ける "to run" and 翔る "to soar" are both かける
    expect(double({ かける: { r: 'かける', m: ['to run', 'to soar'] } })).toEqual([
      'かける: to run / to soar',
    ]);
  });

  it('no row of either list lends its level to two entries', () => {
    // The older list has rows that mean two words (解ける "to be solved; to melt"). Such a row may fit two entries, but
    // its level stands on one of them: the short list has decided, or the other has a row under a spelling of its own.
    /** The rows whose level would stand on two entries, by name. */
    const lent = (short, older) =>
      [...everyForm.keys()].flatMap((form) => {
        const twice = [...listRows(short, form), ...listRows(older, form)].flatMap((item) => {
          if (!item.item.jlpt) return [];
          const rows = standsFor(item).filter((row) => {
            const { jlpt, graded } = guide.entryFacts(form, row[1], row, {
              detail: details.get(String(row[0])),
              dict: short,
              words: older,
              named: true,
              reads: host.dictionaryReadingSupportsForm,
            });
            const ofItsOwn = row[4].some(
              (other) =>
                other !== form &&
                guide
                  .listRows(short, other)
                  .some((its) => its.item.jlpt && standsFor(its).includes(row)),
            );
            return (
              (jlpt || (graded && `N${graded}`)) ===
                `N${String(item.item.jlpt).replace(/^N/u, '')}` && !ofItsOwn
            );
          });
          return rows.length > 1 ? [named(item, rows)] : [];
        });
        return [...new Set(twice)];
      });
    // 何 is one word in two entries of the dictionary
    expect(lent(dict, words)).toEqual(['何: what / what']);
    // a planted row that would lend to two is named
    expect(lent({}, { かける: { r: 'かける', g: 'to run; to soar', jlpt: 3 } })).toEqual([
      'かける: to run / to soar',
    ]);
  });

  it('an older row whose own words do not fit is the same word all the same, each read and named', () => {
    // The older list says 参照 "referring to (a book)", the dictionary "reference; consultation". Where the short list's row
    // of that spelling and reading is the entry, the older row's level counts without its words being asked. These are all
    // such rows, read one by one: the same word every time. (位 "rank" is a use of its own, but its page shows the short
    // list's own level.) A new name here is to be read first.
    const READ = `
      喫茶店 一つ 支度 承知 覚ます 製造 写る 罹る 位 公平 友好 操作 勤め 独特 突然
      減らす 強まる 弱まる 拡充 対策 地質 縮れる 転々 引き止める 真っ先 酔っ払い 購買
      混同 採算 参照 強いて 結成 共稼ぎ 打ち切る 縁側 海運 獲得 確立 還元 気兼ね 転換
      甘える 神聖 是正 題する 代用 単調 中和 薄弱 実業家 充実 複合 紛失 弁償 本格
      埋蔵 待ち合わせ 物足りない 優勢 優美 領地 両立 冷酷`
      .trim()
      .split(/\s+/u);
    /** The older rows that count for an entry which their own words do not fit, by spelling. */
    const unasked = (short, older) =>
      Object.entries(older).flatMap(([form, item]) => {
        const row = item.jlpt && short[form] && listRows(older, form).find((given) => given.plain);
        const same =
          row &&
          listRows(short, form).find(
            (given) => given.plain && given.readings.some((r) => row.readings.includes(r)),
          );
        const fits = same ? standsFor(row) : [];
        return same && standsFor(same).some((entry) => !fits.includes(entry)) ? [form] : [];
      });
    expect(unasked(dict, words).sort()).toEqual([...READ].sort());
    // a planted row with the same spelling and reading and another meaning is named
    const planted = { ...words, 影響: { r: 'えいきょう', g: 'bicycle', jlpt: 1 } };
    expect(unasked(dict, planted).filter((form) => !READ.includes(form))).toEqual(['影響']);
  });

  it('a word opened plainly keeps its class and its level', () => {
    for (const [word, row] of Object.entries(dict)) {
      const rec = host.lookup(word);
      if (row.p) expect([word, rec.p]).toEqual([word, row.p]);
      expect([word, rec.jlpt]).toEqual([word, row.jlpt]);
    }
  });
});

describe('a level under a reading of its own', () => {
  const level = (word, seq) => {
    const { jlpt, graded } = host.lookup(word, seq);
    return jlpt || (graded && `N${graded}`) || null;
  };
  /** The entry of a spelling with a reading, by its first meaning. */
  const seqOf = (word, reading, meaning) => {
    const rows = index.entries.filter(
      (row) =>
        [row[1], ...row[4], ...row[5]].includes(word) &&
        row[5].includes(reading) &&
        meaning.test(row[3]),
    );
    expect([word, reading, rows.length]).toEqual([word, reading, 1]);
    return String(rows[0][0]);
  };

  it('a row that names two readings holds for each: 何 "なん; なに", 行く "いく; ゆく"', () => {
    expect(level('何', seqOf('何', 'なん', /what/u))).toBe('N5');
    const plain = app({ words: { 何: words.何 }, dict: { 何: { r: 'なん', m: ['what'] } } }).lookup(
      '何',
    );
    expect([plain.jlpt, plain.graded]).toEqual([undefined, 5]);
    // every such row of the older list, with each reading it names
    for (const [word, item] of Object.entries(words).filter(
      ([word, row]) => /[;、]/u.test(row.r) && !/[;、]/u.test(word),
    ))
      for (const reading of item.r.split(/[;、]\s*/u)) {
        const own = app({ dict: { [word]: { r: reading, m: [item.g] } } }).lookup(word);
        expect([word, reading, own.graded]).toEqual([word, reading, item.jlpt]);
      }
  });

  it('a counter or an ending has the level of its own row: ～年 ねん N5, beside 年 とし N5', () => {
    const rows = [
      ['年', 'ねん', /year/u, 'N5'],
      ['年', 'とし', /year/u, 'N5'],
      ['月', 'がつ', /month/u, 'N5'],
      ['日', 'にち', /day/u, 'N5'],
      ['度', 'ど', /time|degree/u, 'N5'],
      ['度', 'たび', /time/u, 'N3'],
      ['間', 'かん', /interval|period|between/u, 'N2'],
      ['風', 'ふう', /style|manner|way/u, 'N2'],
      ['内', 'ない', /within|inside/u, 'N2'],
    ];
    expect(
      rows.map(([word, reading, meaning]) => [
        word,
        reading,
        level(word, seqOf(word, reading, meaning)),
      ]),
    ).toEqual(rows.map(([word, reading, , right]) => [word, reading, right]));
  });

  it('a row under another spelling of the entry counts: 居る おる stands under おる, 詰る under 詰まる', () => {
    expect(level('居る', seqOf('居る', 'おる', /to be/u))).toBe('N4');
    expect(level('詰る', seqOf('詰る', 'つまる', /packed/u))).toBe('N2');
    expect(level('女', seqOf('女', 'じょ', /woman/u))).toBe('N2');
  });

  it('a reading that no row names has none: 私 わたくし, 方 ほう, 間 ま, 後 ご', () => {
    const rows = [
      ['私', 'わたくし', /^I$|^I;/u],
      ['方', 'ほう', /direction|side/u],
      ['間', 'ま', /time|space|room/u],
      ['後', 'ご', /after/u],
    ];
    expect(
      rows.map(([word, reading, meaning]) => [
        word,
        reading,
        level(word, seqOf(word, reading, meaning)),
      ]),
    ).toEqual(rows.map(([word, reading]) => [word, reading, null]));
  });
});

describe('a word opened by its spelling', () => {
  it('takes the older list’s level with its own reading only: 我 "I" is not 我 が "ego"', () => {
    for (const [word, level] of [
      ['我', undefined],
      ['主', undefined],
      ['罰', undefined],
      ['参照', 1],
      ['獲得', 1],
    ])
      expect([word, host.lookup(word).graded]).toEqual([word, level]);
    // and the page asks for it there
    const source = readFileSync(new URL('corridor.js', CORRIDOR), 'utf8');
    expect(source).toContain('const jlpt = own?.jlpt || (!unresolved && own?.graded);');
  });
});

describe('the table of forms', () => {
  const plain = (word) => table(word, app({ complete: [word] }).lookup(word));
  it('stays away where a verb has forms of its own', () => {
    for (const word of [
      'ある',
      '有る',
      'くれる',
      'なさる',
      'くださる',
      'おっしゃる',
      'する',
      '来る',
    ])
      expect([word, plain(word)]).toEqual([word, []]);
    const give = byForm.get('くれる').find((row) => row[3].startsWith('to give'));
    expect(page('くれる', give[0])).toMatchObject({ level: 'N4', forms: [] });
    const dark = byForm.get('くれる').find((row) => row[1] === '暮れる');
    expect(page('くれる', dark[0])).toMatchObject({ class: 'Ichidan verb' });
    expect(page('くれる', dark[0]).forms).toEqual(expect.arrayContaining(['くれます', 'くれない']));
  });

  // ゆく has no table: its て form is いって (ゆって is 言う), and a table of ゆ forms would have to say so
  it('stays away for ゆく and ついてゆく, and ゆって is never taken for a form of ゆく', () => {
    const go = 'godan verb · v5k-s · intransitive verb';
    for (const word of ['ゆく', 'ついてゆく', '連れてゆく']) {
      expect([word, table(word, { p: go })]).toEqual([word, []]);
      const forms = host.conjugations(word, go).map((row) => row[2]);
      expect(forms.filter((form) => /ゆっ[てた]$/u.test(form))).toEqual([]);
      expect(forms).toContain(word.replace(/ゆく$/u, 'いって'));
    }
    const wrong = Object.entries(dict).filter(
      ([word, row]) =>
        /(?:ゆく|いく|行く)$/u.test(word) &&
        (host.conjugations(word, row.p) || []).some((form) =>
          /(?:ゆっ|ゆい|いい|行い)[てた]$/u.test(form[2]),
        ),
    );
    expect(wrong).toEqual([]);
  });

  it('is right for 行く in kana and for 問う', () => {
    expect(plain('ついていく')).toEqual(
      expect.arrayContaining(['ついていって', 'ついていった', 'ついていかない']),
    );
    expect(plain('行く')).toEqual(expect.arrayContaining(['行って', '行った']));
    expect(plain('問う')).toEqual(expect.arrayContaining(['問うて', '問うた', '問わない']));
    expect(plain('歩く')).toEqual(expect.arrayContaining(['歩いて', '歩いた']));
  });

  it('comes to a listed word without a class once its entry is open: 超える', () => {
    expect(plain('超える')).toEqual(expect.arrayContaining(['超えます', '超えない']));
    expect(table('超える', host.lookup('超える'))).toEqual([]);
  });
});

/** The app's own doors around a printed form: the quick look, the way a touch climbs, a page opening and Back, and what a
 * look-up counts. Only the screen itself stands in: a small DOM, and a page that is a headword and its table. */
const DOORS = [
  corridorDeclarations(
    'modules/dictionary.mjs',
    ['openPrintedForm', 'dictionaryAnsweredForm'],
    ['openPrintedForm'],
  ),
  corridorDeclarations('modules/word-entry.mjs', [
    'openSlip',
    'slipAllowed',
    'standingSlip',
    'slipHeadword',
    'sheetDoorKey',
    'findSheetDoor',
    'rememberSheet',
    'wordSaveFacts',
    'noteSlipDepth',
    'miniKanjiWeb',
  ]),
  corridorDeclarations('modules/capture.mjs', ['encounterIdentity', 'encounterPatch']),
  corridorDeclarations('modules/drift.mjs', ['localDayOrdinal']),
  corridorDeclarations('corridor.js', [
    'ladderVisit',
    'ladderCleanupGeneration',
    'ladderOpening',
    'ladderReturning',
    'ladderRefreshing',
    'ladderPages',
    'ladderPointers',
    'readingSlipSerial',
    'readerSlipDive',
    'miniAnchor',
    'miniEntry',
    'miniOnClose',
    'miniDiving',
    'miniDiveOnAnchor',
    'slipSummons',
    'SLIP_NODE',
    'SLIP_OWN_MEANING',
    'SENSE_BY_ANCHOR',
    'SENSE_LATER',
    'NODE_KIND',
    'readerTicket',
    'personalHost',
    'deferredWordSheetRefreshNode',
    'heroSource',
    'keptPages',
    'pageTransition',
    'pageEpoch',
    'encounterPending',
    'encounterKey',
    'metReadable',
    'saveMemoryWritable',
    'nonEmptyString',
    'plainRecord',
    'copyRecordWith',
    'setOwnRecordValue',
    'KANA_VOWEL_ROWS',
    'kanaReadingKey',
    'entryKanaIndex',
    'noteEncounter',
    'noteBoxOpened',
    'activateWordLadder',
    'ladderGlossRung',
    'clearWordLadder',
    'foldWordLadder',
    'diveFromSlip',
    'slipDive',
    'removeMini',
    'slipWordDisplay',
    'showMini',
    'wordKanjiContext',
    'go',
    'enterWord',
    'recede',
    'wordPlaceKey',
    'wordViewItems',
    'indexWordPlaces',
  ]),
].join('\n');
const nothing = () => {};

/** An open word page of the app. `page` is the entry on it; `compose` draws it, as the app does for every mount. */
function openPage(page, { lang = 'en', furigana = 1, tables = 1, doors = DOORS, ...own } = {}) {
  const { doc, el: element } = fakeDocument();
  const el = (tag, name, text) => element(tag, name || '', text ?? '');
  const tx = (ja, en) => (lang === 'ja' ? ja : en);
  const record = {
    taken: [],
    lists: {},
    srs: {},
    revlog: [],
    obslog: [],
    stats: {},
    deepWords: {},
  };
  const S = { ...record, stack: [page], view: 'shelf', lang, dials: { furigana } };
  const seen = { writes: [], lookups: [], copied: [] };
  const app = el('main');
  app.id = 'app';
  doc.body.append(app);
  const context = createContext({
    ...guide,
    ...savePlaces,
    S,
    D: {
      dict,
      words,
      kanji: { 登: { m: 'climb' }, 録: { m: 'record' }, 問: { m: 'question' }, 行: { m: 'going' } },
      dictionaryIndex: index,
      dictionaryMode: 'main',
      dictionaryState: 'ready',
      dictionaryDetails: details,
      dictionaryBySeq: byNumber,
      dictionaryByForm: new Map(),
      dictionaryCompleteForms: new Set(),
    },
    document: doc,
    window: doc,
    CSS: { escape: (text) => text },
    $: (selector) => doc.querySelector(selector),
    el,
    tx,
    bi: () => lang !== 'ja',
    withEn: (node) => node,
    queueMicrotask: nothing,
    setTimeout: nothing,
    getComputedStyle: () => ({ visibility: 'visible', display: 'block', opacity: '1' }),
    // the record: what a press writes, and the look-up the study engine hears of
    recordWritable: () => true,
    commitStorePatch: async (change) => {
      const patch = change(S);
      seen.writes.push(Object.keys(patch));
      Object.assign(S, patch);
      return true;
    },
    whenStudyEngineSettled: (use) => use(),
    getCorridorStudyBridge: () => ({ addCapture: (row) => seen.lookups.push(row) }),
    copyReaderText: (text) => seen.copied.push(text),
    // the one page under the slip, mounted as the page layer mounts it: its height, then the door it was left by
    renderLayer: ({ prebuilt }) => {
      doc.getElementById('sheet')?.remove();
      context.removeMini();
      const top = S.stack.at(-1);
      if (top) mount(prebuilt || compose(top), top);
    },
    layerPathFor: () => true,
    readingVisible: null,
    calendarPress: () => null,
    calendarMember: () => false,
    dressStage: () => null,
    inlineWordReading: (anchor) => {
      anchor.dataset.read = '1';
      return () => delete anchor.dataset.read;
    },
    wordCaptureState: () => 'new',
    readyTokenReading: nothing,
    mainParts: () => [],
    wwSlipNode: () => null,
    saveOne: ({ label }) => Object.assign(el('button', 'save-one'), { saves: label }),
    paintMiniPath: nothing,
    miniKanjiReadings: nothing,
    resolveKanjiContext: () => null,
    closeSealStrip: () => true,
    focusProseWord: (word) => word.focus(),
    wordVoice: () => 'off',
    keyboardActivated: () => false,
    pageCutAllowed: () => false,
    scaleNodeBelongs: () => false,
    takePrebuiltPage: () => null,
    readerTicketSheetCandidate: () => null,
    kanjiCourseReferenceHelp: () => null,
    owns: Object.hasOwn,
    radicalVisits: { depart: () => null },
    heroOf: () => null,
    glyphBox: () => null,
    referenceLibrary: null,
    voiceLayer: null,
    sealStrip: null,
    sealPending: null,
    recordEpoch: 0,
    ...Object.fromEntries(
      `closeVocabularyListPopover retireStage finishPageTransition syncChromeKeep refreshLadderRoom syncWalkSentinel
       keepFloatingBeside schedulePagePrebuild sampleTransition sampleWhere rememberScaleEntry keepScroll invokerKey
       readerTicketCommitSheet readerTicketReturned clearReaderSummons clearReaderReadings returnScroll
       restoreDialogInvoker flushDeferredWordSheetRefresh ownSentenceExample checkReaderGlide flyWord`
        .split(/\s+/u)
        .map((name) => [name, nothing]),
    ),
    ...own,
  });
  runInContext(code, context);
  runInContext(doors, context);
  const live = (name) => runInContext(name, context);
  const compose = (node) => {
    const sheet = el('div', 'sheet');
    sheet.id = 'sheet';
    sheet.append(Object.assign(el('button', '', '‹'), { id: 'sheet-back' }));
    sheet.append(el('h2', 'headword', node.id));
    if (node.t === 'word')
      for (let n = 0; n < tables; n += 1)
        context.renderConjugation(
          sheet,
          node.id,
          context.lookup(node.id, node.seq, node.reading).p,
        );
    return sheet;
  };
  const mount = (sheet, node) => {
    app.append(sheet);
    sheet.scrollTop = node.sheetScroll || 0;
    (
      context.findSheetDoor(sheet, S.sheetReturnFocus) || sheet.querySelector('#sheet-back')
    ).focus();
  };
  mount(compose(page), page);
  const forms = (sheet = doc.getElementById('sheet')) => sheet.querySelectorAll('.conj-form');
  const slip = () => doc.getElementById('mini');
  const text = (selector) => slip()?.querySelector(selector)?.textContent ?? null;
  return {
    S,
    doc,
    record,
    seen,
    context,
    compose,
    mount,
    live,
    forms,
    slip,
    text,
    sheet: () => doc.getElementById('sheet'),
    form: (printed) => forms().find((button) => button.textContent === printed),
    /** A finger (1) or the keyboard (0) on it. */
    press: (button, detail = 1) => {
      button.focus();
      button.dispatch('click', { detail });
    },
    /** What the slip says: its word, its reading, its meaning. */
    says: () => slip() && ['.mini-word', '.mini-reading', '.mini-gloss'].map(text),
    /** Back, as the app asks it: the slip folds first, then the page goes. True when something on the screen changed. */
    back: () => {
      const before = [!!slip(), S.stack.length].join();
      if (!context.foldWordLadder()) context.recede();
      return [!!slip(), S.stack.length].join() !== before;
    },
  };
}

describe('a form in the table can be touched', () => {
  const BE = { t: 'word', id: 'いる', seq: '1577980', reading: 'いる' };
  const NEED = { t: 'word', id: 'いる', seq: '1546640', reading: 'いる' };
  const REGISTER = { t: 'word', id: '登録', reading: 'とうろく' };
  const seqOf = (word, reading) =>
    String(byForm.get(word).find((row) => row[5].includes(reading))[0]);
  const ENDS = ['します', 'して', 'した', 'しない', 'できる', 'すれば', 'しよう', 'される'];

  it('all eight forms of 登録 are buttons, and the table reads as it did, in both languages', () => {
    for (const [lang, labels] of [
      ['ja', 'ます形 て形 た形 ない形 可能 ば形 意向形 受身'],
      [
        'en',
        'ます形polite て形te-form た形past ない形negative 可能potential ば形conditional 意向形volitional 受身passive',
      ],
    ]) {
      const { sheet, forms } = openPage({ ...REGISTER }, { lang });
      const rows = sheet().querySelectorAll('.conj-table > .conj-row');
      expect(rows.map((row) => row.children.map((cell) => cell.textContent))).toEqual(
        labels.split(' ').map((label, at) => [label, `登録${ENDS[at]}`]),
      );
      expect(forms().map(({ tagName, type }) => `${tagName} ${type}`)).toEqual(
        ENDS.map(() => 'BUTTON button'),
      );
    }
  });

  it('one press says the form as printed, its own reading, its word’s meaning and which form it is', () => {
    const wanted = [
      [REGISTER, ENDS.map((end) => [`登録${end}`, `とうろく${end}`]), 'registration'],
      [
        { t: 'word', id: '問う' },
        [
          ['問うて', 'とうて'],
          ['問わない', 'とわない'],
        ],
        'to ask',
      ],
      [
        { t: 'word', id: '行く' },
        [
          ['行って', 'いって'],
          ['行かない', 'いかない'],
        ],
        'to go',
      ],
      // the same spelling read ゆく: the て form is いって all the same, the others follow ゆ
      [
        { t: 'word', id: '行く', seq: seqOf('行く', 'ゆく'), reading: 'ゆく' },
        [
          ['行って', 'いって'],
          ['行った', 'いった'],
          ['行かない', 'ゆかない'],
        ],
        'to go',
      ],
      // a word in kana does not say itself twice
      [
        BE,
        [
          ['いて', null],
          ['いない', null],
        ],
        'to be (of animate objects)',
      ],
    ];
    for (const [page, forms, meaning] of wanted)
      for (const [form, reading] of forms)
        for (const furigana of [0, 1, 2])
          for (const detail of [1, 0]) {
            const at = openPage({ ...page }, { furigana });
            const button = at.form(form);
            at.press(button, detail);
            expect([form, at.says()]).toEqual([
              form,
              [form, reading, expect.stringContaining(meaning)],
            ]);
            const [label, name] = button.parentElement.children[0].childNodes.map(
              (n) => n.textContent,
            );
            expect(at.text('.mini-note')).toBe(`${page.id} · ${label} · ${name}`);
            at.slip().querySelector('.mini-copy').click();
            expect(at.seen.copied).toEqual([form]);
            // the keyboard goes into the slip, a finger leaves it on the form
            expect(at.doc.activeElement).toBe(detail ? button : at.slip());
            expect(button.dataset.read).toBe(undefined);
          }
    const ja = openPage({ ...REGISTER }, { lang: 'ja' });
    ja.press(ja.form('登録して'));
    expect(ja.text('.mini-note')).toBe('登録のて形');
  });

  it('says the meaning that stands on the page: the sense its sentence uses, or the one a search found', () => {
    const ask = { t: 'word', id: '問う', seq: seqOf('問う', 'とう'), reading: 'とう' };
    for (const [found, meaning] of [
      [{}, 'to ask'],
      [{ sense: { seq: ask.seq, k: 1 } }, 'to blame (someone) for'],
      [{ matchedGloss: 'to doubt' }, 'to doubt'],
    ]) {
      const at = openPage({ ...ask, ...found });
      at.press(at.form('問うて'));
      expect(at.says()).toEqual(['問うて', 'とうて', meaning]);
    }
  });

  /** The page of a saved word whose own copy answers, as it does before the full dictionary is at hand. */
  const savedPage = (id, r, p, m, options) => {
    const page = { t: 'word', id };
    const at = openPage(page, options);
    at.context.D.dictionaryIndex = null;
    at.S.deepWords = { [id]: { r, p, m: [m] } };
    at.sheet().remove();
    at.mount(at.compose(page), page);
    return at;
  };

  it('て and た are いって and いった for every word read ゆく, however it is written, and 言う read ゆう keeps ゆって', () => {
    const iku = 'godan verb · v5k-s · intransitive verb';
    for (const [id, reading, p, m, forms] of [
      ['往く', 'ゆく', iku, 'to go', { 往って: 'いって', 往った: 'いった', 往かない: 'ゆかない' }],
      [
        '付いていく',
        'ついてゆく',
        iku,
        'to accompany',
        {
          付いていって: 'ついていって',
          付いていった: 'ついていった',
          付いていきます: 'ついてゆきます',
        },
      ],
      ['言う', 'ゆう', 'godan verb', 'to say', { 言って: 'ゆって', 言った: 'ゆった' }],
    ]) {
      const said = {};
      const wanted = {};
      for (const [form, sound] of Object.entries(forms)) {
        const at = dict[id]
          ? openPage({ t: 'word', id, seq: seqOf(id, reading), reading })
          : savedPage(id, reading, p, m);
        at.press(at.form(form));
        said[form] = at.says();
        wanted[form] = [form, sound, m];
      }
      expect(said).toEqual(wanted);
    }
  });

  it('a form that the word’s reading cannot be given says no reading, and everything else as ever', () => {
    const open = (id, reading) => (options) =>
      openPage({ t: 'word', id, seq: seqOf(id, reading), reading }, options);
    const saved = (id, reading, m) => (options) =>
      savedPage(id, reading, 'i-adjective', m, options);
    for (const [id, drawled, plain] of [
      ['高い', open('高い', 'たっけー'), open('高い', 'たかい')],
      ['早い', open('早い', 'はえー'), open('早い', 'はやい')],
      ['遅い', open('遅い', 'おっせえ'), open('遅い', 'おそい')],
      [
        '詰らない',
        saved('詰らない', 'つまらねー', 'dull'),
        saved('詰らない', 'つまらない', 'dull'),
      ],
      [
        '下らない',
        saved('下らない', 'くっだらねー', 'trivial'),
        saved('下らない', 'くだらない', 'trivial'),
      ],
      // a saved word that was kept without a reading
      ['下らない', saved('下らない', '', 'trivial'), saved('下らない', 'くだらない', 'trivial')],
    ])
      for (const [ja, en, end] of [
        ['く形', 'adverbial', 'く'],
        ['て形', 'te-form', 'くて'],
        ['た形', 'past', 'かった'],
        ['ない形', 'negative', 'くない'],
        ['ば形', 'conditional', 'ければ'],
      ])
        for (const furigana of [0, 1, 2]) {
          const form = `${id.slice(0, -1)}${end}`;
          const as = plain({ furigana });
          as.press(as.form(form));
          const [, reading, meaning] = as.says();
          expect(reading).toMatch(new RegExp(`^[ぁ-ん]+${end}$`, 'u'));
          const at = drawled({ furigana });
          at.press(at.form(form));
          // the form and its meaning: no third line that is empty or says what nobody says
          const said = at.slip().querySelector('.mini-head-text').children;
          expect(said.map((line) => line.textContent)).toEqual([form, meaning]);
          expect(at.text('.mini-note')).toBe(`${id} · ${ja} · ${en}`);
          expect(at.slip().textContent).not.toMatch(/undefined|null/u);
        }
  });

  it('いる "to be" and いる "to be needed" never say each other’s meaning, a form left over from the page before says nothing', () => {
    for (const [page, other, meaning, forms] of [
      [BE, NEED, 'to be (of animate objects)', ['いて', 'いれば', 'いられる']],
      [NEED, BE, 'to be needed', ['いって', 'いれば', 'いられる']],
    ])
      for (const form of forms) {
        const at = openPage({ ...page });
        const button = at.form(form);
        at.press(button);
        expect(at.says()).toEqual([form, null, meaning]);
        at.press(button);
        // the other entry's page is on top and this table is still drawn
        at.S.stack = [{ ...other }];
        at.press(button);
        expect([form, at.says()]).toEqual([form, null]);
        // and its own page has come: the old button is off the screen
        at.sheet().remove();
        at.mount(at.compose(at.S.stack[0]), at.S.stack[0]);
        at.press(button);
        expect([form, at.says()]).toEqual([form, null]);
        // a page of another word, or of no word, neither
        for (const top of [{ t: 'word', id: '別' }, { t: 'kanji', id: '録' }, undefined]) {
          const on = openPage({ ...page });
          const old = on.form(form);
          on.S.stack = top ? [top] : [];
          on.press(old);
          expect(on.says()).toBe(null);
        }
        expect(at.seen.writes.length).toBe(2);
      }
  });

  it('the word is open already: a second press, Back and Escape all end on its one page, at the same height', () => {
    for (const close of ['press', 'keyboard', 'back', 'escape', 'headword']) {
      const at = openPage({ ...REGISTER });
      const [page] = at.S.stack;
      const sheet = at.sheet();
      sheet.scrollTop = 1312;
      const button = at.form('登録できる');
      at.press(button, close === 'keyboard' ? 0 : 1);
      expect(at.says()?.[0]).toBe('登録できる');
      if (close === 'press') at.press(button);
      else if (close === 'keyboard') at.press(button, 0);
      else if (close === 'back') expect(at.back()).toBe(true);
      else if (close === 'escape') at.slip().dispatch('keydown', { key: 'Escape' });
      else {
        // the slip's own word is no way to a second copy of this page
        at.slip().querySelector('.mini-word').click();
        if (at.slip()) at.back();
      }
      expect([close, at.says(), at.S.stack.length]).toEqual([close, null, 1]);
      expect(at.S.stack[0]).toBe(page);
      expect(at.sheet()).toBe(sheet);
      expect(sheet.scrollTop).toBe(1312);
      expect(at.doc.activeElement).toBe(button);
      // nothing is left to fold: the next Back is the page's own
      expect(button.dataset.ladderRung).toBe(undefined);
      expect([close, at.back(), at.S.stack.length]).toEqual([close, true, 0]);
    }
  });

  it('on to a kanji from the slip and Back: the same form, at the same height, on a kept page and on one drawn again', () => {
    for (const redrawn of [false, true]) {
      const from = { from: { passage: 'example', index: 509 }, contextSurface: '登録' };
      const at = openPage({ ...REGISTER, ...from, sourceContext: { id: 'shelf' } });
      const [page] = at.S.stack;
      at.sheet().scrollTop = 1312;
      at.press(at.form('登録しよう'));
      expect(at.says()?.[0]).toBe('登録しよう');
      // the sentence the word was opened in stays the page's, and goes along to the kanji
      expect(page).toEqual({ ...REGISTER, ...from, sourceContext: { id: 'shelf' } });
      at.slip().querySelector('.mini-kanji-row').click();
      expect(at.S.stack.map((node) => node.id)).toEqual(['登録', '登']);
      expect(at.S.stack[1].sourceContext).toEqual({ id: 'shelf' });
      expect(at.says()).toBe(null);
      if (redrawn) runInContext('pageEpoch += 1', at.context);
      expect(at.back()).toBe(true);
      expect(at.S.stack).toEqual([page]);
      expect(at.sheet().scrollTop).toBe(1312);
      expect(at.doc.activeElement).toBe(at.form('登録しよう'));
      // and it can be touched again
      at.press(at.doc.activeElement);
      expect(at.says()?.[0]).toBe('登録しよう');
    }
  });

  it('two tables at once: no name stands twice, and each form is found again as itself', () => {
    const at = openPage({ ...REGISTER }, { tables: 2 });
    const ids = (root) => root.querySelectorAll('*').flatMap((node) => node.id || []);
    const second = () => at.forms().filter((button) => button.textContent === '登録して')[1];
    expect(ids(at.doc.body)).toEqual([...new Set(ids(at.doc.body))]);
    at.press(second());
    expect(at.says()?.[0]).toBe('登録して');
    at.slip().querySelector('.mini-kanji-row').click();
    runInContext('pageEpoch += 1', at.context);
    at.back();
    expect(at.doc.activeElement).toBe(second());
    // an answer that arrives draws the page again under the finger: every form has its one twin
    const fresh = at.compose(at.S.stack[0]);
    const [before, after] = [at.sheet(), fresh].map((root) => at.context.indexWordPlaces(root));
    expect(at.forms().map((button) => after.byKey.get(before.byElement.get(button)))).toEqual(
      at.forms(fresh),
    );
    // a second page of the word beside it
    at.doc.body.append(Object.assign(fresh, { id: 'beside' }));
    fresh.querySelector('#sheet-back').remove();
    expect(ids(at.doc.body)).toEqual([...new Set(ids(at.doc.body))]);
  });

  it('a press counts as a look at the word, as any other quick look does, and keeps, grades and dates nothing', () => {
    const at = openPage({ ...REGISTER });
    at.press(at.form('登録して'));
    const other = openPage({ ...REGISTER });
    const beside = other.sheet().querySelector('.headword');
    other.context.openSlip({ ...REGISTER }, { anchor: beside, readingVisible: () => true });
    // the box he opened, and the day he met the word: 登録, never 登録して
    expect(at.seen.writes).toEqual([['saveMemory'], ['met']]);
    expect(at.seen.writes).toEqual(other.seen.writes);
    expect(at.S.saveMemory).toEqual(other.S.saveMemory);
    expect(at.S.saveMemory.opened).toEqual({ 'word:登録': 1 });
    expect(at.S.met).toEqual(other.S.met);
    expect(Object.keys(at.S.met.entries)).toHaveLength(1);
    // the look-up the study engine hears of names the form that was touched, and the word it belongs to
    const heard = ({ ts, ...row }) => (expect(ts).toBeGreaterThan(0), row);
    expect(at.seen.lookups.map(heard)).toEqual(
      other.seen.lookups.map((row) => ({ ...heard(row), surface: '登録して' })),
    );
    expect(at.seen.lookups[0].lemma).toBe('登録');
    for (const [name, was] of Object.entries(at.record))
      expect([name, at.S[name]]).toEqual([name, was]);
    // the slip has no Save: it would file the card of 登録 under the name 登録して. The page's own bar saves the word.
    expect(at.slip().querySelector('.save-one')).toBe(null);
    // closing it and touching it again is another box and no other day
    at.press(at.form('登録して'));
    at.press(at.form('登録して'));
    expect(at.seen.writes).toEqual([['saveMemory'], ['met'], ['saveMemory']]);
  });

  // in six parts, so that no part needs a quiet machine: together they are every word, and each has thousands of forms
  it.each([1, 2, 3, 4, 5, 6])(
    'every form of every word in the short list is said with the ending it is printed with, part %i of 6',
    (part) => {
      const said = [];
      const at = openPage(
        { ...REGISTER },
        {
          openSlip: nothing,
          doors: `${DOORS}\nopenSlip = (node, options) => heard(node, options);`,
          heard: (node, { look }) => said.push([node, look]),
        },
      );
      const hira = at.context.kataToHira;
      const wrong = [];
      let count = 0;
      for (const [word, rows] of [...byForm].filter((_, place) => place % 6 === part - 1))
        for (const row of rows) {
          const page = { t: 'word', id: word, seq: String(row[0]) };
          // where the page was left is the page's own: the slip stands for the word alone
          at.S.stack = [{ ...page, sheetScroll: 1312, returnFocus: { id: 'sheet-back' } }];
          const sheet = at.compose(page);
          for (const button of at.forms(sheet)) {
            count += 1;
            const form = button.textContent;
            button.click();
            const [node, look] = said.pop() || [];
            const kana = /[ぁ-ヺー]*$/u.exec(form)[0];
            const right =
              Object.keys(node || {}).join() === 't,id,reading,seq' &&
              node.seq === page.seq &&
              look.label === form &&
              hira(look.reading).endsWith(hira(kana)) &&
              (kana === form || look.reading.startsWith(node.reading[0])) &&
              (kana === form ? look.reading === form : /^[ぁ-ヺー]+$/u.test(look.reading));
            if (!right) wrong.push(`${form}: ${look?.reading}`);
          }
        }
      expect(count).toBeGreaterThan(7_000);
      expect(wrong).toEqual([]);
    },
  );
});

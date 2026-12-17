/**
 * 集中道場 deck player: the host lexicon adapter (prototypes/corridor/decks/player/host.js).
 *
 * The corridor builds it from closures over its own lexicon and 覚える store; here the
 * closures are fakes, so the adapter's own rules are pinned: which token kinds resolve to
 * which entry, that a particle resolves to nothing, that take() is the corridor's one-tap save
 * into 覚えるの札 (no chooser, no list argument, never a second write for a saved row), that
 * addToList() hands a saved item to the corridor's list popover, and that open() hands the
 * corridor its own node.
 */
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

import { CORRIDOR, corridorDeclarations } from './corridor-declarations.mjs';
import { cardTokens } from '../prototypes/corridor/decks/player/engine.js';
import { createHost } from '../prototypes/corridor/decks/player/host.js';

function fakeCorridor() {
  const store = { taken: [], captures: 0, popovers: [] };
  const opened = [];
  const dict = {
    減る: { head: '減る', r: 'へる', m: ['to decrease'], jlpt: 3 },
    人口: { head: '人口', r: 'じんこう', m: ['population'] },
  };
  const grammar = [{ id: 'teiru', p: '〜ている', lv: 'N5', mEn: 'ongoing', mJa: '継続' }];
  const norm = (p) => p.replace(/[〜～\s]/g, '');
  const deps = {
    word: (id) => dict[id] || null,
    kanji: (g) => ({ 館: { on: ['カン'], kun: ['やかた'], m: 'Building' } })[g] || null,
    grammar: (id, p) =>
      grammar.find((g) => g.id === id) || grammar.find((g) => p && norm(g.p) === norm(p)) || null,
    open: (node) => opened.push(node),
    taken: () => store.taken,
    async capture(node, label) {
      store.captures += 1;
      store.taken = [...store.taken, { t: node.t, id: node.id, label }];
      return true;
    },
    addToList(node, label, invoker) {
      store.popovers.push({ t: node.t, id: node.id, label, invoker });
    },
  };
  return { host: createHost(deps), store, opened };
}

const tok = (s, b, r, k, ref, p) => ({
  s,
  b: b || s,
  r: r || '',
  k,
  ref: ref || null,
  at: 0,
  ...(p ? { p } : {}),
});

describe('host adapter', () => {
  it('lookup: 語 by ref then lemma, 字 from the kanji table, 文法 by id or pattern; other is null', () => {
    const { host } = fakeCorridor();
    const word = host.lookup(tok('減り', '減る', 'へり', '語', '減る'));
    expect(word).toMatchObject({
      t: 'word',
      id: '減る',
      label: '減る',
      reading: 'へる',
      gloss: 'to decrease',
      level: 'N3',
    });
    expect(host.lookup(tok('減っ', '減る', 'へっ', '語', null))).toMatchObject({
      t: 'word',
      id: '減る',
    });
    expect(host.lookup(tok('館', '', 'かん', '字', '館'))).toMatchObject({
      t: 'kanji',
      id: '館',
      reading: 'かん',
      gloss: 'building',
    });
    expect(host.lookup(tok('いる', '', '', '文法', 'n5-teiru', '〜ている'))).toMatchObject({
      t: 'grammar',
      id: 'teiru',
      label: '〜ている',
    });
    // what the deck player's entry sheet shows: the Japanese the corridor holds, English apart
    expect(host.lookup(tok('人口', '', 'じんこう', '語', '人口'))).toMatchObject({
      ja: '',
      en: 'population',
    });
    expect(host.lookup(tok('館', '', 'かん', '字', '館'))).toMatchObject({
      ja: '音 カン　訓 やかた',
      en: 'building',
    });
    expect(host.lookup(tok('いる', '', '', '文法', 'teiru'))).toMatchObject({
      ja: '継続',
      en: 'ongoing',
    });
    expect(host.lookup(tok('が', '', '', 'other'))).toBeNull();
    expect(host.lookup(tok('無い語', '', 'ないご', '語', null))).toBeNull();
    expect(host.lookup(null)).toBeNull();
  });

  it('take: one tap through the corridor save into 覚えるの札; isTaken follows; a saved row is not written again', async () => {
    const { host, store } = fakeCorridor();
    const word = host.lookup(tok('人口', '', 'じんこう', '語', '人口'));
    expect(host.lists).toBeUndefined();
    expect(host.isTaken(word)).toBe(false);
    host.addToList(word, 'invoker');
    expect(store.popovers).toEqual([]);
    await expect(host.take(word)).resolves.toBe(true);
    expect(host.isTaken(word)).toBe(true);
    await expect(host.take(word)).resolves.toBe(true);
    expect(store.captures).toBe(1);
    expect(store.taken).toEqual([{ t: 'word', id: '人口', label: '人口' }]);
    host.addToList(word, 'invoker');
    expect(store.popovers).toEqual([{ t: 'word', id: '人口', label: '人口', invoker: 'invoker' }]);
    await expect(host.take(null)).resolves.toBe(false);
  });

  it('open: hands the corridor its own node — the word with its reading, the grammar point under the corridor id', () => {
    const { host, opened } = fakeCorridor();
    host.open(host.lookup(tok('減り', '減る', 'へり', '語', '減る')));
    host.open({ t: 'grammar', id: 'n5-teiru', label: '〜ている' });
    host.open(null);
    expect(opened).toEqual([
      { t: 'word', id: '減る', reading: 'へる' },
      { t: 'grammar', id: 'teiru' },
    ]);
  });
});

// Exercise the real deck → dictionary adapter, including the word a deck can claim
// before the host sees the tap. Use the shipped data for both sides of each choice.
describe('the reading in a deck passage', () => {
  const read = (file) => JSON.parse(readFileSync(new URL(file, CORRIDOR), 'utf8'));
  const forms = ['入る', '入り', '市場', '来る'];
  const dict = read('data/share_alike/dict.json').words;
  const rows = read('data/share_alike/dict-v2/index.json').entries.filter((row) =>
    forms.some((form) => row[4].includes(form)),
  );
  const source = [
    corridorDeclarations('corridor.js', [
      'deckHost',
      'kataToHira',
      'KATA_TO_HIRA_OFFSET',
      'READER_KANA',
      'GODAN_ROW',
      'LEMMA_ONBIN',
      'LEMMA_NIDAN',
      'readerReadingFits',
      'dictionaryReadingSummaries',
      'dictionaryRowBySeq',
      'TE_FORM_AUXILIARY',
      'SOUND_PLAIN',
      'SOUND_VOICED',
    ]),
    corridorDeclarations('modules/dictionary.mjs', [
      'lookup',
      'dictionaryRowsForForm',
      'dictionaryReadingSupportsForm',
      'dictionarySummaryFor',
      'readingAsksIndex',
      'readyTokenReading',
      'readingForm',
      'kanaIru',
      'teFormAnswer',
      'dictionaryAnsweredForm',
      'readingTokenEntry',
      'tokenReading',
      'lemmaReading',
      'lemmaTakesForm',
      'dictionaryRowsReadAs',
      'narrowLemmaEntries',
      'kanjiReadingsOf',
      'soundChangeReadings',
      'soundChangeDoor',
      'alternateLemmaDoor',
    ]),
    corridorDeclarations('decks/player/mount.js', [
      'termMaps',
      'deckWordOf',
      'frameOf',
      'lemmaSense',
      'deckIds',
      'idSets',
      'safely',
    ]),
  ].join('\n');
  const fixture = (deck, loaded = true, defs = {}) => {
    const opened = [];
    const captures = [];
    const D = {
      dict,
      dictionaryMode: 'worker',
      dictionaryIndex: {},
      dictionaryBySeq: new Map(rows.map((row) => [String(row[0]), row])),
      dictionaryByForm: new Map(
        forms.map((form) => [form, rows.filter((row) => row[4].includes(form))]),
      ),
      dictionaryCompleteForms: new Set(loaded ? forms : []),
    };
    const ctx = { deck, tokenFile: { defs } };
    const context = vm.createContext({
      ctx,
      D,
      S: { taken: [] },
      deckHostModule: { createHost },
      deckHostAdapter: null,
      go: (entry) => opened.push(entry),
      ensureDictionaryRowsForForm: async (form) => {
        D.dictionaryCompleteForms.add(form);
        return D.dictionaryByForm.get(form) || [];
      },
      wordCaptureState: () => 'take',
      saveWord: (entry) => {
        captures.push(entry);
        return true;
      },
      ENTRY_KIND: { word: '語' },
    });
    vm.runInContext(source, context);
    ctx.host = context.deckHost();
    const frame = (token) => context.frameOf({ tok: token, word: context.deckWordOf(token) });
    return { host: ctx.host, opened, captures, frame };
  };

  it('opens 入り (はいり) as 入る (はいる) in all five packs, including N1 with the noun 入り', async () => {
    const counts = {};
    for (const name of ['n1', 'n2', 'senmon', 'kotoba-mine', 'kotoba-mcd']) {
      const deck = read('decks/' + name + '/deck.json');
      const file = read('decks/' + name + '/tokens.json');
      const f = fixture(deck);
      const cards = deck.words
        .flatMap((word) => word.cards)
        .filter((card) =>
          file.passages[file.cards[card.id]]?.some(
            ([s, b, r]) => s === '入り' && b === '入る' && r === 'はいり',
          ),
        );
      counts[name] = cards.length;
      for (const card of cards) {
        const token = cardTokens(card, file).find(
          (t) => t.s === '入り' && t.b === '入る' && t.r === 'はいり',
        );
        const { entry, label, reading } = f.frame(token);
        expect([label, reading], name + ' ' + card.id).toEqual(['入る', 'はいる']);
        expect(String(entry.seq)).toBe('1465590');
        if (card.id === 'nn-664518dc5b-6d6f0b2b') {
          f.host.open(entry);
          expect(await f.host.take(entry)).toBe(true);
          expect(f.captures).toEqual(f.opened);
          expect(f.captures[0]).toMatchObject({ id: '入る', reading: 'はいる', seq: entry.seq });
        }
      }
      if (name === 'senmon') expect(f.captures).toHaveLength(1);
    }
    expect(counts).toEqual({ n1: 20, n2: 17, senmon: 15, 'kotoba-mine': 1, 'kotoba-mcd': 12 });
  });

  it('never supplies a different reading or its gloss before worker results arrive', async () => {
    const f = fixture({ words: [] }, false);
    const t = tok('入り', '入る', 'はいり', '語', '入る');
    const first = f.host.lookup(t);
    expect(first?.reading).not.toBe('いる');
    expect(first?.seq).toBeUndefined();
    expect(first?.en || '').toBe('');
    await f.host.prepareLookup(t);
    const next = f.host.lookup(t);
    expect(next.reading).toBe('はいる');
    expect(String(next.seq)).toBe('1465590');
  });

  it('keeps authored definitions but never borrows an alternate reading’s definition', () => {
    const f = fixture({ words: [] }, true, {
      入る: [['unrelated boot gloss']],
      入り: [['unrelated noun']],
      欠かせる: [['なくてはならない。']],
    });
    const entered = f.frame(tok('入り', '入る', 'はいり', '語', '入る'));
    expect(entered.ja).toBe('');
    expect(entered.en).toContain('to enter');
    const absent = f.frame(tok('欠かせ', '欠かせる', 'かかせ', '語'));
    expect(absent).toMatchObject({
      ja: 'なくてはならない。',
      label: '欠かせる',
      reading: 'かかせる',
    });
    expect(absent.entry).toBeUndefined();
  });

  it('does not claim, capture or list another market when the competing reading is saved', async () => {
    let writes = 0;
    const host = createHost({
      word: () => ({ head: '市場', r: 'しじょう', seq: '1308305' }),
      taken: () => [{ id: '市場', t: 'word', cueReading: 'いちば' }],
      captureState: (node) => (node.reading === 'いちば' ? 'taken' : 'conflict'),
      capture: () => {
        writes += 1;
        return true;
      },
      addToList: () => {
        writes += 1;
      },
    });
    const entry = host.lookup(tok('市場', '市場', 'しじょう', '語', '市場'));
    expect(host.isTaken(entry)).toBe(false);
    expect(await host.take(entry)).toBe(false);
    host.addToList(entry, {});
    expect(writes).toBe(0);
  });

  it('matches the annotated reading before claiming an in-deck word, including 来 and 市場', () => {
    const f = fixture(read('decks/n1/deck.json'));
    for (const r of ['こ', 'き']) {
      const frame = f.frame(tok('来', '来る', r, '語', '来る'));
      expect([frame.label, frame.reading]).toEqual(['来る', 'くる']);
    }
    const market = (r) => f.frame(tok('市場', '市場', r, '語', '市場'));
    expect(market('いちば').entry).toMatchObject({ id: '市場', reading: 'いちば' });
    expect(market('しじょう').word).toMatchObject({ term: '市場', reading: 'しじょう' });
    expect(f.frame(tok('入り', '入り', 'いり', '語', '入り')).word).toMatchObject({
      term: '入り',
      reading: 'いり',
    });
    expect(
      String(fixture({ words: [] }).frame(tok('市場', '市場', 'しじょう', '語', '市場')).entry.seq),
    ).toBe('1308305');
  });
});

describe('delayed deck dictionary replies', () => {
  const actions = corridorDeclarations(
    'decks/player/mount.js',
    ['lookupTurn', 'prepareDeckLookup', 'tapped', 'held', 'safely'],
    ['lookupTurn', 'prepareDeckLookup'],
  );
  function play() {
    const events = [];
    let ready;
    const wait = new Promise((resolve) => {
      ready = resolve;
    });
    const host = {
      prepareLookup: (token) => (token.s === '入り' ? wait : null),
      openSlip: (frame) => {
        events.push(frame.entry.id);
        return 'opened';
      },
      take: async () => {
        events.push('capture');
        return true;
      },
      isTaken: () => false,
      addToList: () => events.push('list'),
    };
    const ui = { screen: 'study', queue: ['first', 'second'], pos: 0, revealed: true };
    const ctx = { host, root: { contains: (node) => node.isConnected }, prefs: {} };
    const node = { isConnected: true, querySelector: () => null };
    const context = vm.createContext({
      ui,
      ctx,
      currentCard: () => ({ id: ui.queue[ui.pos] }),
      frameOf: (unit) => ({ entry: { id: unit.tok.s } }),
      logTap: () => {},
    });
    vm.runInContext(actions, context);
    const word = (s) => ({ tok: { s, k: '語' } });
    const tap = (s) => context.tapped(word(s), node, { card: { id: 'first' } });
    const hold = () => context.held(word('入り'), node);
    return { ui, node, events, ready, tap, hold };
  }

  it('a warm tap supersedes the older lookup immediately and a disconnected word stays closed', async () => {
    const f = play();
    const earlier = f.tap('入り');
    f.tap('市場');
    expect(f.events).toEqual(['市場']);
    f.ready();
    await earlier;
    expect(f.events).toEqual(['市場']);

    const detached = play();
    const pending = detached.tap('入り');
    detached.node.isConnected = false;
    detached.ready();
    await pending;
    expect(detached.events).toEqual([]);
  });

  it('a hold can save only on the same revealed card', async () => {
    for (const action of ['advance', 'seal', 'stay']) {
      const f = play();
      const pending = f.hold();
      expect(f.events).toEqual([]);
      if (action === 'advance') f.ui.pos += 1;
      if (action === 'seal') f.ui.revealed = false;
      f.ready();
      await pending;
      expect(f.events).toEqual(action === 'stay' ? ['capture', 'list'] : []);
    }
  });
});

/* global URL, Response, setTimeout */
/** The context deck's own ledger (decks/context-dense) is never lost: a wrong file offered for import changes nothing
 * and the page says so, a stored ledger this build cannot read is set aside before anything is saved, and a right file
 * replaces a record only by a second press, with a copy of the old one kept and offered back, however many imports
 * follow. An answer also shows the word's explanation. The page is the real mount.js, run on a small stand-in for the
 * DOM: no browser, and no claim about layout. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest';
import * as engine from '../prototypes/corridor/decks/context-dense/engine.js';

const CORRIDOR = new URL('../prototypes/corridor/', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, CORRIDOR), 'utf8'));
const deck = json('decks/context-dense/deck.json');
const KEY = `bunki-srs-deck:${deck.id}`;
const deckNote = (word) => json('decks/word-notes.json').rows.find((row) => row[0] === word)[3];
const ledger = JSON.parse(
  readFileSync(new URL('./fixtures/ledgers-v1.2.3.json', import.meta.url), 'utf8'),
).contextDeck.ledger;
const text = JSON.stringify(ledger);
/** a file that is a record of these cards, but not the learner's own: one card of the five */
const oneCard = (n) => {
  const [id, record] = Object.entries(ledger.cards)[n];
  return JSON.stringify({ ...ledger, cards: { [id]: record } });
};
const wrongFiles = {
  'not JSON': '{broken',
  'another JSON file': '{"hello":"world"}',
  'a list': '[]',
  null: 'null',
  'the main record’s backup': '{"format":"kairo-backup","record":{"taken":[]}}',
  'another deck’s ledger': JSON.stringify({ ...ledger, deckId: 'another-deck' }),
  'a later version': JSON.stringify({ ...ledger, version: 2 }),
  'an empty ledger': JSON.stringify({ ...ledger, cards: {} }),
  'a damaged ledger': JSON.stringify({
    ...ledger,
    cards: { ...ledger.cards, broken: { due: 'x' } },
  }),
};

class MemoryStorage {
  constructor(entries = {}) {
    this.map = new Map(Object.entries(entries));
    this.refuse = () => false;
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    if (this.refuse(key)) throw new Error('full');
    this.map.set(key, String(value));
  }
}

describe('the ledger, in the engine', () => {
  for (const [name, file] of Object.entries(wrongFiles))
    test(`import refuses ${name} and leaves every stored byte`, () => {
      const storage = new MemoryStorage({ [KEY]: text });
      const seen = engine.importLedger(storage, KEY, deck, file);
      assert.equal(seen.ok, false);
      assert.ok(seen.reason);
      assert.deepEqual([...storage.map], [[KEY, text]]);
    });

  test('an import with no room leaves the ledger as it was', () => {
    for (const full of [KEY, engine.beforeImportKey(KEY)]) {
      const storage = new MemoryStorage({ [KEY]: text });
      storage.refuse = (key) => key === full;
      const { [Object.keys(ledger.cards)[0]]: one } = ledger.cards;
      const file = JSON.stringify({ ...ledger, cards: { [deck.cards[0].id]: one } });
      assert.equal(engine.importLedger(storage, KEY, deck, file).reason, 'no-room');
      assert.equal(storage.getItem(KEY), text);
    }
  });

  test('every record an import replaces is kept, however many imports follow', () => {
    for (const files of [
      [oneCard(0), oneCard(1)],
      [oneCard(0), oneCard(0)],
      [oneCard(0), oneCard(1), oneCard(0)],
    ]) {
      const storage = new MemoryStorage({ [KEY]: text });
      for (const file of files)
        assert.equal(engine.importLedger(storage, KEY, deck, file).ok, true);
      assert.equal(storage.getItem(KEY), files.at(-1));
      const held = [...storage.map.values()];
      for (const record of [text, ...files]) assert.ok(held.includes(record));
    }
  });

  test('with no room to keep the record it would replace, a second import changes nothing', () => {
    const storage = new MemoryStorage({ [KEY]: text });
    engine.importLedger(storage, KEY, deck, oneCard(0));
    const before = [...storage.map];
    storage.refuse = (key) => !storage.map.has(key);
    assert.equal(engine.importLedger(storage, KEY, deck, oneCard(1)).reason, 'no-room');
    assert.deepEqual([...storage.map], before);
  });

  test('a replaced record is offered back while it holds an answer the one in place does not', () => {
    const offered = (storage) => {
      const { state } = engine.readLedger(storage, KEY, deck);
      return engine.replacedLedgers(storage, KEY, deck, state);
    };
    const storage = new MemoryStorage({ [KEY]: text });
    assert.deepEqual(offered(storage), []);
    engine.importLedger(storage, KEY, deck, oneCard(1));
    const last = Date.parse('2026-11-18T00:33:00.000Z');
    assert.deepEqual(offered(storage), [{ text, cards: 5, last }]);
    engine.importLedger(storage, KEY, deck, oneCard(2));
    // the latest answer first
    assert.deepEqual(
      offered(storage).map((was) => was.text),
      [text, oneCard(1)],
    );

    // the record in place goes on from the one it replaced: going back would only take answers away
    const [id, record] = Object.entries(ledger.cards)[0];
    const further = { ...record, reps: record.reps + 1, last_review: '2026-12-20T09:00:00.000Z' };
    const goesOn = new MemoryStorage({ [KEY]: text });
    const file = JSON.stringify({ ...ledger, cards: { ...ledger.cards, [id]: further } });
    assert.equal(engine.importLedger(goesOn, KEY, deck, file).ok, true);
    assert.deepEqual(offered(goesOn), []);
    // another learner's answers to the same cards are not that, however late they are
    const others = Object.fromEntries(
      Object.entries(ledger.cards).map(([card, was]) => [
        card,
        { ...was, introducedAt: '2026-12-01T09:00:00.000Z', last_review: further.last_review },
      ]),
    );
    const strange = new MemoryStorage({ [KEY]: text });
    engine.importLedger(strange, KEY, deck, JSON.stringify({ ...ledger, cards: others }));
    assert.equal(offered(strange)[0].text, text);
  });

  test('a replaced record goes back byte for byte, and the one it replaces is kept in its turn', () => {
    // a record this deck reads although an import of it would be refused: the learner lived with it before
    const [id, record] = Object.entries(ledger.cards)[0];
    const own = JSON.stringify({
      ...ledger,
      cards: { ...ledger.cards, [id]: { ...record, stability: null, last_review: null } },
    });
    const storage = new MemoryStorage({ [KEY]: own });
    engine.importLedger(storage, KEY, deck, oneCard(1));
    const [was] = engine.replacedLedgers(storage, KEY, deck, JSON.parse(oneCard(1)));
    assert.equal(engine.putBackLedger(storage, KEY, was.text), true);
    assert.equal(storage.getItem(KEY), own);
    assert.ok([...storage.map.values()].includes(oneCard(1)));
    assert.deepEqual(engine.replacedLedgers(storage, KEY, deck, JSON.parse(own)), []);

    // no room to keep the present one: nothing is put back over it
    const full = new MemoryStorage({ [KEY]: text });
    engine.importLedger(full, KEY, deck, oneCard(1));
    full.refuse = (key) => !full.map.has(key);
    assert.equal(engine.putBackLedger(full, KEY, text), false);
    assert.equal(full.getItem(KEY), oneCard(1));
  });

  test('a ledger of another format or version is set aside before the first save over it', () => {
    for (const stored of [
      JSON.stringify({ ...ledger, version: 2 }),
      JSON.stringify({ ...ledger, format: 'renamed' }),
      '{broken',
    ]) {
      const storage = new MemoryStorage({ [KEY]: stored });
      const read = engine.readLedger(storage, KEY, deck);
      assert.equal(read.setAside, true);
      assert.deepEqual(read.state.cards, {});
      assert.equal(engine.writeLedger(storage, KEY, deck, ledger), true);
      assert.equal(storage.getItem(KEY), text);
      assert.equal(storage.getItem(engine.quarantineKey(KEY)), stored);
    }
  });

  test('a second ledger set aside never writes over the first', () => {
    const storage = new MemoryStorage({ [KEY]: 'first' });
    engine.readLedger(storage, KEY, deck);
    storage.setItem(KEY, 'second');
    engine.readLedger(storage, KEY, deck);
    engine.readLedger(storage, KEY, deck);
    const kept = [...storage.map].filter(([key]) => key.includes('quarantine'));
    assert.deepEqual(
      kept.map(([, value]) => value),
      ['first', 'second'],
    );
  });

  test('when it cannot be set aside, nothing is saved over it', () => {
    const storage = new MemoryStorage({ [KEY]: '{broken' });
    storage.refuse = (key) => key !== KEY;
    assert.equal(engine.readLedger(storage, KEY, deck).blocked, true);
    assert.equal(engine.writeLedger(storage, KEY, deck, ledger), false);
    assert.equal(storage.getItem(KEY), '{broken');
  });

  test('one damaged record costs no other: the rest is read, and the whole text is kept', () => {
    const stored = JSON.stringify({ ...ledger, cards: { ...ledger.cards, gone: { due: 'x' } } });
    const storage = new MemoryStorage({ [KEY]: stored });
    const read = engine.readLedger(storage, KEY, deck);
    assert.deepEqual(read.state.cards, ledger.cards);
    assert.equal(storage.getItem(engine.quarantineKey(KEY)), stored);
  });
});

/* ---- the page itself ---- */
class Node {
  constructor(tag) {
    Object.assign(this, { tag, children: [], dataset: {}, attrs: {}, events: {}, own: '', id: '' });
    this.style = { setProperty() {} };
    this.className = '';
    this.isConnected = true;
    this.classList = {
      add: (name) => (this.className += ` ${name}`),
      contains: (name) => this.className.split(' ').includes(name),
    };
  }
  get nodeType() {
    return this.tag === '#text' ? 3 : 1;
  }
  get childNodes() {
    return this.children;
  }
  replaceWith(...nodes) {
    const row = this.parent.children;
    row.splice(row.indexOf(this), 1, ...nodes);
    for (const node of nodes) node.parent = this.parent;
  }
  get textContent() {
    return this.own + this.children.map((child) => child.textContent).join('');
  }
  set textContent(value) {
    this.own = String(value);
    this.children = [];
  }
  append(...nodes) {
    this.children.push(...nodes);
    for (const node of nodes) node.parent = this;
  }
  replaceChildren(...nodes) {
    this.children = nodes;
    for (const node of nodes) node.parent = this;
  }
  setAttribute(name, value) {
    this.attrs[name] = String(value);
  }
  addEventListener(type, handler) {
    this.events[type] = handler;
  }
  fire(type) {
    return this.events[type]?.({ target: this });
  }
  find(id) {
    if (this.id === id) return this;
    for (const child of this.children) {
      const hit = child.find?.(id);
      if (hit) return hit;
    }
    return null;
  }
}

describe('the import, on the page', () => {
  const saved = {};
  let render;
  beforeAll(async () => {
    for (const name of ['document', 'window', 'fetch']) saved[name] = globalThis[name];
    globalThis.document = {
      documentElement: new Node('html'),
      head: new Node('head'),
      createElement: (tag) => new Node(tag),
      createTextNode: (value) => Object.assign(new Node('#text'), { own: value }),
      createDocumentFragment: () => new Node('#fragment'),
      querySelector: () => null,
    };
    globalThis.window = { innerWidth: 1280, scrollTo() {} };
    globalThis.fetch = async (url) => new Response(readFileSync(fileURLToPath(url)));
    ({ render } = await import('../prototypes/corridor/decks/context-dense/mount.js'));
  });
  afterAll(() => {
    for (const [name, value] of Object.entries(saved)) globalThis[name] = value;
  });

  let host;
  beforeEach(() => (host = new Node('main')));
  const offer = async (file) => {
    const input = host.find('cd-import');
    input.files = [{ text: async () => file }];
    await input.fire('change');
  };
  const said = () => host.find('cd-import-said')?.textContent;

  for (const [bilingual, untouched] of [
    [true, 'Your record was not changed.'],
    [false, 'いまの記録はそのままです。'],
  ])
    test(`a wrong file changes nothing and the page says so (${bilingual ? 'English' : '日本語'})`, async () => {
      const storage = new MemoryStorage({ [KEY]: text });
      render(host, { storage, bilingual });
      for (const [name, file] of Object.entries(wrongFiles)) {
        await offer(file);
        assert.ok(said().includes(untouched), `${name}: ${said()}`);
        assert.equal(host.find('cd-import-said').attrs.role, 'status');
        assert.equal(host.find('cd-import-replace'), null);
        assert.equal(storage.getItem(KEY), text, name);
      }
    });

  test('a right file replaces a record only by the second press, and the old record is kept', async () => {
    const storage = new MemoryStorage({ [KEY]: text });
    render(host, { storage, bilingual: true });
    const [id] = Object.keys(ledger.cards);
    const file = JSON.stringify({ ...ledger, cards: { [id]: ledger.cards[id] } });
    await offer(file);
    assert.match(said(), /This file: 1 card \/ Your record now: 5 cards\. The file has fewer\./u);
    assert.equal(storage.getItem(KEY), text);
    host.find('cd-import-replace').fire('click');
    assert.equal(storage.getItem(KEY), file);
    assert.equal(storage.getItem(engine.beforeImportKey(KEY)), text);
    assert.equal(said(), 'Imported (1 card).');
  });

  for (const [bilingual, words] of [
    [
      true,
      {
        row: /^Put back an earlier record5 cards, last reviewed 1[78] Nov 2026$/u,
        ask: 'The earlier record: 5 cards / Your record now: 1 card.',
        done: 'The earlier record is back (5 cards).',
      },
    ],
    [
      false,
      {
        row: /^前の記録に戻す5枚・最後の復習 2026\/11\/1[78]$/u,
        ask: '前の記録：5枚／いまの記録：1枚',
        done: '前の記録に戻しました（5枚）。',
      },
    ],
  ])
    test(`after two wrong files the learner’s own record is still offered, and goes back by a second press (${bilingual ? 'English' : '日本語'})`, async () => {
      const storage = new MemoryStorage({ [KEY]: text });
      render(host, { storage, bilingual });
      assert.equal(host.find('cd-put-back-1'), null);
      for (const n of [1, 2]) {
        await offer(oneCard(n));
        host.find('cd-import-replace').fire('click');
      }
      assert.equal(storage.getItem(KEY), oneCard(2));
      const row = host.find('cd-put-back-1');
      assert.match(row.textContent, words.row);
      row.fire('click');
      assert.equal(said(), words.ask);
      assert.equal(storage.getItem(KEY), oneCard(2));
      host.find('cd-import-replace').fire('click');
      assert.equal(storage.getItem(KEY), text);
      assert.equal(said(), words.done);
      assert.equal(host.find('cd-put-back-1'), null);
    });

  test('a record without a date is offered by its cards alone', async () => {
    const [id, record] = Object.entries(ledger.cards)[0];
    const undated = { ...ledger, cards: { [id]: { ...record, last_review: null } } };
    const storage = new MemoryStorage({ [KEY]: JSON.stringify(undated) });
    render(host, { storage, bilingual: true });
    await offer(oneCard(1));
    host.find('cd-import-replace').fire('click');
    const row = host.find('cd-put-back-1').textContent;
    assert.equal(row, 'Put back an earlier record1 card');
  });

  test('with no room to keep the present record, going back changes nothing and the page says so', async () => {
    const storage = new MemoryStorage({ [KEY]: text });
    render(host, { storage, bilingual: true });
    await offer(oneCard(1));
    host.find('cd-import-replace').fire('click');
    storage.refuse = (key) => !storage.map.has(key);
    host.find('cd-put-back-1').fire('click');
    host.find('cd-import-replace').fire('click');
    assert.equal(said(), 'Storage is full, so nothing was put back. Your record was not changed.');
    assert.equal(storage.getItem(KEY), oneCard(1));
    assert.ok(host.find('cd-put-back-1'));
  });

  test('a record that could not be read is announced on the deck’s page', () => {
    const storage = new MemoryStorage({ [KEY]: JSON.stringify({ ...ledger, version: 2 }) });
    render(host, { storage, bilingual: true });
    assert.match(host.find('cd-notice').textContent, /a copy was kept separately/u);
  });

  const all = (node, test) => [
    ...(test(node) ? [node] : []),
    ...node.children.flatMap((child) => (child.children ? all(child, test) : [])),
  ];
  const press = (says) =>
    all(host, (node) => node.events.click && node.textContent.includes(says))[0].fire('click');
  const card = (word) => deck.cards.find((one) => one.target === word);
  /** open one card's answer from the contents, look at it, and go back to the first page */
  const openAnswer = async (word, look, options = {}) => {
    const { bilingual = true } = options;
    render(host, { storage: new MemoryStorage(), bilingual, ...options });
    press(bilingual ? 'Contents' : '目次');
    all(host, (node) => node.className.startsWith('cd-toc-row'))[
      deck.cards.indexOf(card(word))
    ].fire('click');
    await new Promise((settled) => setTimeout(settled, 60));
    look();
    press(bilingual ? 'To contents' : '目次へ');
    press(bilingual ? 'Back' : '戻る');
  };

  test('an answer shows the word’s explanation: one in English goes with the English lines, one in Japanese stays', async () => {
    const shown = () =>
      all(host, (node) => node.className === 'cd-note' && !node.hidden).map((node) => [
        node.lang,
        node.textContent,
      ]);
    for (const [word, bilingual, want] of [
      ['語呂合わせ', true, [['en', deckNote('語呂合わせ')]]],
      ['語呂合わせ', false, []],
      ['栞', true, [['ja', card('栞').note]]],
      ['栞', false, [['ja', card('栞').note]]],
    ]) {
      const enhanced = [];
      const look = () => assert.deepEqual(shown(), want, `${word} ${bilingual}`);
      await openAnswer(word, look, { bilingual, onAnswer: (root) => enhanced.push(root) });
      assert.ok(enhanced.length > 0, 'the words of the answer open');
    }
  });

  /** the answer's paragraph as it is read: [text, reading] for a part with a reading, [text] for the others */
  const read = () => {
    const rows = [];
    const visit = (node) => {
      if (node.tag === 'ruby')
        return rows.push([node.children[0].textContent, node.children[1].textContent]);
      if (node.tag === '#text') return rows.push([node.textContent]);
      return node.children.forEach(visit);
    };
    visit(all(host, (node) => node.className.startsWith('cd-backline'))[0]);
    return rows;
  };
  const kanji = /\p{Script=Han}/u;

  test('an answer carries a reading over every kanji, and a word keeps its own reading where a shorter card word is part of it', async () => {
    for (const [word, whole, never] of [
      ['滑稽', ['滑稽', 'こっけい'], ['稽', 'ケイ']], // 稽 is a card of its own
      ['施工', ['基礎', 'きそ'], ['礎', 'いしずえ']],
      ['なんくるない', ['風向', 'かざむ'], ['風', 'かぜ']],
    ])
      await openAnswer(word, () => {
        const rows = read();
        assert.equal(rows.map(([part]) => part).join(''), card(word).sentences.join(''));
        assert.deepEqual(
          rows.filter(([part, reading]) => kanji.test(part) && !reading),
          [],
          word,
        );
        const has = (want) => rows.some((row) => row.join('|') === want.join('|'));
        assert.ok(has(whole), `${word}: ${whole.join(' ')}`);
        assert.ok(!has(never), `${word}: not ${never.join(' ')}`);
      });
  });

  test('words the app has made pressable keep their readings, also where it cuts a word in two', async () => {
    const words = new Intl.Segmenter('ja', { granularity: 'word' });
    const cut = (room) => {
      for (const text of all(room, (node) => node.tag === '#text'))
        text.replaceWith(
          ...[...words.segment(text.textContent)]
            .flatMap(({ segment }) => (segment === '板書' ? ['板', '書'] : [segment]))
            .map((word) => {
              const pressable = new Node('span');
              pressable.append(globalThis.document.createTextNode(word));
              return pressable;
            }),
        );
    };
    await openAnswer(
      '失読症',
      () => {
        const rows = read();
        assert.equal(rows.map(([part]) => part).join(''), card('失読症').sentences.join(''));
        assert.deepEqual(
          rows.filter(([part, reading]) => kanji.test(part) && !reading),
          [],
        );
        const at = rows.findIndex(([part]) => part === '板');
        assert.deepEqual(rows.slice(at, at + 2), [
          ['板', 'ばん'],
          ['書', 'しょ'],
        ]);
      },
      { onAnswer: cut },
    );
  });
});

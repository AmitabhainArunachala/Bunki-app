/* global URL, Response */
/** The context deck's own ledger (decks/context-dense) is never lost: a wrong file offered for import changes nothing
 * and the page says so, a stored ledger this build cannot read is set aside before anything is saved, and a right file
 * replaces a record only by a second press, with a copy of the old one kept. The page is the real mount.js, run on a
 * small stand-in for the DOM: no browser, and no claim about layout. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, test } from 'vitest';
import * as engine from '../prototypes/corridor/decks/context-dense/engine.js';

const CORRIDOR = new URL('../prototypes/corridor/', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, CORRIDOR), 'utf8'));
const deck = json('decks/context-dense/deck.json');
const KEY = `bunki-srs-deck:${deck.id}`;
const ledger = JSON.parse(
  readFileSync(new URL('./fixtures/ledgers-v1.2.3.json', import.meta.url), 'utf8'),
).contextDeck.ledger;
const text = JSON.stringify(ledger);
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
    this.classList = { add: (name) => (this.className += ` ${name}`) };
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
  }
  replaceChildren(...nodes) {
    this.children = nodes;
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

  test('a record that could not be read is announced on the deck’s page', () => {
    const storage = new MemoryStorage({ [KEY]: JSON.stringify({ ...ledger, version: 2 }) });
    render(host, { storage, bilingual: true });
    assert.match(host.find('cd-notice').textContent, /a copy was kept separately/u);
  });
});

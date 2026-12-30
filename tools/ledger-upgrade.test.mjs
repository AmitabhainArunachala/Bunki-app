/* global Buffer, URL */
/** No update loses study progress (the owner's must): every kind of study record the released app writes is opened by
 * this build's own load, takes one new grade, is saved, and comes back with every other card, due date and review row
 * unchanged. The records in tools/fixtures/ledgers-v1.2.3.json are synthetic and were written by the engines of the
 * released v1.2.3 (their digests are in the file), never by this build. Node only: storage is a Map and the record
 * store is the real one on in-memory SQLite. IndexedDB itself is proven by the browser suites. */
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'esbuild';
import { describe, test } from 'vitest';
import * as contextEngine from '../prototypes/corridor/decks/context-dense/engine.js';
import * as player from '../prototypes/corridor/decks/player/engine.js';
import { createEngine } from '../prototypes/corridor/decks/personal/engine.mjs';
import { validSaveMemory } from '../prototypes/corridor/modules/save-places.mjs';
import { fixture as personalFixture } from '../prototypes/corridor/tools/personal-fixture.mjs';
import * as fsrs from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
import * as srsCore from '../prototypes/corridor/vendor/shared-study-engine/client/vendor/srs-core.mjs';
import { corridorDeclarations } from './corridor-declarations.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const json = (path) => JSON.parse(read(path));
const previous = json('tools/fixtures/ledgers-v1.2.3.json');
const pin = json('prototypes/corridor/data/fsrs-pin.json');
const copy = (value) => JSON.parse(JSON.stringify(value));
const NOW = new Date('2027-01-10T01:00:00.000Z');

class MemoryStorage {
  constructor(entries = {}) {
    this.map = new Map(Object.entries(entries));
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
}
const without = (cards, id) => Object.fromEntries(Object.entries(cards).filter(([k]) => k !== id));

describe('a study record written by the released app, opened and saved once by this build', () => {
  test('the context deck: every card and due date stays, and the graded card alone changes', () => {
    const { key, ledger } = previous.contextDeck;
    const deck = json('prototypes/corridor/decks/context-dense/deck.json');
    const storage = new MemoryStorage({ [key]: JSON.stringify(ledger) });
    const opened = contextEngine.readLedger(storage, key, deck);
    assert.deepEqual(opened, { state: ledger, setAside: false, blocked: false });
    const [id] = Object.keys(ledger.cards);
    const scheduler = contextEngine.createScheduler(fsrs, pin);
    const next = contextEngine.grade(fsrs, scheduler, opened.state, id, 3, NOW);
    assert.equal(contextEngine.writeLedger(storage, key, deck, next), true);
    const saved = JSON.parse(storage.getItem(key));
    assert.deepEqual(without(saved.cards, id), without(ledger.cards, id));
    assert.equal(saved.cards[id].reps, ledger.cards[id].reps + 1);
    assert.equal(saved.cards[id].introducedAt, ledger.cards[id].introducedAt);
    assert.deepEqual([...storage.map.keys()], [key], 'nothing was set aside');
  });

  test('the context deck: a card that left the deck keeps its history through a save', () => {
    const { key, ledger } = previous.contextDeck;
    const whole = json('prototypes/corridor/decks/context-dense/deck.json');
    const [gone, kept] = Object.keys(ledger.cards);
    const deck = { ...whole, cards: whole.cards.filter((card) => card.id !== gone) };
    const storage = new MemoryStorage({ [key]: JSON.stringify(ledger) });
    const opened = contextEngine.readLedger(storage, key, deck);
    const scheduler = contextEngine.createScheduler(fsrs, pin);
    const next = contextEngine.grade(fsrs, scheduler, opened.state, kept, 3, NOW);
    assert.equal(contextEngine.writeLedger(storage, key, deck, next), true);
    assert.deepEqual(JSON.parse(storage.getItem(key)).cards[gone], ledger.cards[gone]);
    // …and it is in no queue or count while it is away
    const queue = contextEngine.studyQueue(deck, next, NOW).queue.map((card) => card.id);
    assert.equal(queue.includes(gone), false);
  });

  test('the deck player: every card, answer row, pause, repair and lookup stays', () => {
    const { key, ledger, deck: deckId } = previous.playerDeck;
    const deck = json(`prototypes/corridor/decks/${deckId}/deck.json`);
    const storage = new MemoryStorage({ [key]: JSON.stringify(ledger) });
    const box = vm.createContext({
      ...player,
      ui: {},
      isSharedStudyMode: () => false,
      ctx: null,
    });
    // the player's own load and its one write path, as mount.js holds them
    vm.runInContext(
      corridorDeclarations('decks/player/mount.js', [
        'stateKey',
        'quarantineKey',
        'writeRaw',
        'copyKey',
        'setAside',
        'QUARANTINED',
        'SAVE_FAILED',
        'loadState',
        'readLedger',
        'save',
        'writeLedger',
      ]) + '\n;globalThis.api = { loadState, writeLedger };',
      box,
    );
    const opened = box.api.loadState(storage, deck);
    assert.equal(opened.notice, '');
    assert.deepEqual(copy(opened.state), { ...player.emptyState(deck.id), ...ledger });
    box.ctx = { storage, deck, state: opened.state, ledgerText: opened.text };
    const id = Object.keys(ledger.cards).find((card) => !ledger.suspended?.[card]);
    const scheduler = player.createScheduler(fsrs, pin);
    const wrote = box.api.writeLedger((fresh) => player.grade(fsrs, scheduler, fresh, id, 3, NOW));
    assert.ok(wrote.state);
    const saved = JSON.parse(storage.getItem(key));
    assert.deepEqual(without(saved.cards, id), without(ledger.cards, id));
    assert.deepEqual(saved.log.slice(0, ledger.log.length), ledger.log);
    assert.equal(saved.log.length, ledger.log.length + 1);
    for (const name of ['suspended', 'repairs', 'repairLog', 'lookups', 'groupsOff'])
      assert.deepEqual(saved[name], ledger[name] ?? player.emptyState(deck.id)[name], name);
    assert.deepEqual([...storage.map.keys()], [key], 'nothing was set aside');
  });

  test('the deck player: a restore keeps every record it replaces, and offers back what would be lost', () => {
    const { key, ledger, deck: deckId } = previous.playerDeck;
    const deck = json(`prototypes/corridor/decks/${deckId}/deck.json`);
    const box = vm.createContext({ ...player, SAVE_FAILED: 'no' });
    vm.runInContext(
      corridorDeclarations('decks/player/mount.js', [
        'stateKey',
        'beforeRestoreKey',
        'quarantineKey',
        'writeRaw',
        'copyKey',
        'setAside',
        'answeredAt',
        'replacedLedgers',
        'QUARANTINED',
        'loadState',
      ]) + '\n;globalThis.api = { setAside, replacedLedgers, beforeRestoreKey, loadState };',
      box,
    );
    const { setAside, replacedLedgers, beforeRestoreKey, loadState } = box.api;
    const [first, second] = Object.keys(ledger.cards);
    const only = (id) => ({ ...copy(ledger), cards: { [id]: copy(ledger.cards[id]) } });
    const storage = new MemoryStorage({ [key]: JSON.stringify(ledger) });
    const base = beforeRestoreKey(deck.id);
    const offered = (state) => [...replacedLedgers(storage, deck, state)].map((was) => was.text);

    // the wrong file, and then a second wrong file: the learner's own record is still there
    assert.equal(setAside(storage, base, JSON.stringify(ledger)), true);
    assert.equal(setAside(storage, base, JSON.stringify(only(first))), true);
    assert.equal(setAside(storage, base, JSON.stringify(only(first))), true);
    assert.deepEqual([...storage.map.keys()], [key, base, `${base}:2`]);
    assert.equal(storage.getItem(base), JSON.stringify(ledger));
    assert.deepEqual(
      new Set(offered(only(second))),
      new Set([JSON.stringify(ledger), JSON.stringify(only(first))]),
    );
    // with the whole record in place again, nothing set aside holds more
    assert.deepEqual(offered(ledger), []);
    // the same card answered on two devices: the record in place has the later date and not the other's answer
    const apart = copy(only(first));
    apart.log = [[first, 3, '2031-01-01T09:00:00.000Z']];
    apart.cards[first].last_review = apart.log[0][2];
    assert.ok(offered(apart).includes(JSON.stringify(only(first))));

    // two records this player cannot read are two texts, not one
    for (const broken of ['{"broken":1', '{"broken":2']) {
      storage.setItem(key, broken);
      loadState(storage, deck);
    }
    assert.equal(storage.getItem(`${key}:quarantine`), '{"broken":1');
    assert.equal(storage.getItem(`${key}:quarantine:2`), '{"broken":2');

    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    assert.equal(setAside(full, base, 'x'), false);
  });

  test('your own texts: every past answer replays to the same due dates, and a new one is added after them', async () => {
    const { ledger, dues } = previous.personalDeck;
    const engine = createEngine(await personalFixture(), fsrs, pin);
    const opened = engine.validate(copy(ledger), NOW.getTime());
    assert.deepEqual(opened, ledger);
    const derived = engine.derive(opened).states;
    assert.deepEqual(
      Object.fromEntries([...derived].map(([id, card]) => [id, card.due.toISOString()])),
      dues,
    );
    const { next } = engine.queue(opened, NOW.getTime());
    const saved = engine.grade(opened, next.id, 3, 'after-update', 0, NOW.getTime());
    assert.deepEqual(saved.events.slice(0, -1), ledger.events);
    assert.equal(saved.events.length, ledger.events.length + 1);
  });

  test('the main record: the load accepts it and gives back every card, row and count', () => {
    const { key, record } = previous.mainRecord;
    const source = read('prototypes/corridor/corridor.js');
    const from = source.indexOf("const STORE_KEY = 'kairo-corridor-v1';");
    const to = source.indexOf('// Only acknowledged changed roots', from);
    assert.ok(from >= 0 && to > from);
    const S = {
      storeReadOnly: false,
      storeError: null,
      srsPrefs: {},
      dials: {},
      ...copy({
        taken: [],
        lists: {},
        srs: {},
        revlog: [],
        obslog: [],
        deepWords: {},
        aiReading: null,
      }),
    };
    const storage = new MemoryStorage({ [key]: JSON.stringify(record) });
    const problems = [];
    const box = vm.createContext({
      S,
      localStorage: storage,
      validSaveMemory,
      owns: (value, name) => Object.prototype.hasOwnProperty.call(value, name),
      tx: (_ja, en) => (problems.push(en), en),
      window: {},
      crypto: webcrypto,
      document: { getElementById: () => null },
      assessmentRoom: null,
    });
    vm.runInContext(
      source.slice(from, to) +
        corridorDeclarations('corridor.js', ['storeEnvelope']) +
        '\n;globalThis.api = { loadStore, storeEnvelope };',
      box,
    );
    box.api.loadStore();
    assert.equal(S.storeReadOnly, false, problems.join(' '));
    const saved = copy(box.api.storeEnvelope(S));
    for (const name of ['taken', 'lists', 'srs', 'revlog', 'obslog', 'deepWords', 'suspended'])
      assert.deepEqual(saved[name], record[name], name);
    for (const name of ['stats', 'srsPrefs', 'readDone', 'readerPos', 'lessonsDone', 'dials'])
      assert.deepEqual(saved[name], record[name], name);
    assert.deepEqual(
      Object.keys(record).filter((name) => !Object.hasOwn(saved, name)),
      [],
      'no part of the record is dropped',
    );
    assert.equal(storage.getItem(key), JSON.stringify(record), 'loading writes nothing');
  });

  test('the main record: one grade committed to the real record store leaves every other card and row as they were', async () => {
    const cores = {
      reading: 'packages/reading/src/index.ts',
      feed: 'packages/feed/src/index.ts',
      assessment: 'packages/assessment/src/index.ts',
      record: 'scripts/corridor-record-entry.ts',
      learning: 'scripts/corridor-learning-entry.ts',
    };
    const filter = /modules\/([a-z]+)-core\.mjs$/;
    const bundle = await build({
      stdin: {
        contents: `
          export { SYNC_MERGE_POLICY, SYNC_SCHEMA_EPOCH } from './packages/sync/src/operations.ts';
          export { SqliteReplicationStore } from './packages/persistence/src/replication/sqlite.ts';
          export { openNodeSqliteDriver } from './packages/persistence/src/sqlite/node-driver.ts';
          export { createRecordApp } from './prototypes/corridor/record-app.mjs';
        `,
        resolveDir: root,
      },
      plugins: [
        {
          name: 'generated-cores',
          setup(builder) {
            // this checkout's own packages, also where node_modules is shared with another checkout
            builder.onResolve({ filter: /^@bunki\// }, ({ path }) => {
              const [, name, ...parts] = path.split('/');
              const entry = json(`packages/${name}/package.json`).exports[
                parts.length ? `./${parts.join('/')}` : '.'
              ];
              return { path: resolve(root, 'packages', name, entry) };
            });
            builder.onResolve({ filter }, ({ path }) => {
              const entry = cores[path.match(filter)[1]];
              return entry ? { path: resolve(root, entry) } : null;
            });
          },
        },
      ],
      bundle: true,
      write: false,
      format: 'esm',
      platform: 'node',
      target: 'node22',
    });
    const code = Buffer.from(bundle.outputFiles[0].text).toString('base64');
    const runtime = await import(/* @vite-ignore */ `data:text/javascript;base64,${code}`);
    const { record } = previous.mainRecord;
    const binding = {
      accountId: 'account:upgrade',
      learnerId: 'learner:upgrade',
      sessionId: 'session:upgrade',
    };
    const store = runtime.SqliteReplicationStore.open(
      runtime.openNodeSqliteDriver({ location: ':memory:' }),
      {
        policy: {
          binding,
          schemaEpoch: runtime.SYNC_SCHEMA_EPOCH,
          deletionEpoch: 0,
          mergePolicy: runtime.SYNC_MERGE_POLICY,
        },
        actor: { deviceId: 'device:upgrade', incarnationId: 'install:upgrade' },
      },
    );
    const token = { ownerId: 'owner:upgrade', epoch: 1, sessionId: binding.sessionId };
    let app;
    try {
      await store.commitLocal({
        changeId: 'seed:upgrade',
        binding,
        expectedRevision: 0,
        occurredAt: NOW.toISOString(),
        mutations: [
          { kind: 'put', collection: 'learner-record', id: 'current', value: record },
          {
            kind: 'put',
            collection: 'learner-archive',
            id: 'current',
            value: { version: 1, turns: [] },
          },
        ],
        operations: [],
      });
      app = await runtime.createRecordApp({
        binding,
        writer: {
          capture: () => ({ ...token }),
          assert: (value) => Object.keys(token).every((name) => value[name] === token[name]),
        },
        controller: {
          snapshot: async () => ({ status: 'active', snapshot: await store.snapshot() }),
          commitLocal: async (request) => ({
            status: 'active',
            receipt: await store.commitLocal(request),
          }),
        },
        validateRecord: (value) => value.v === 1 && Array.isArray(value.taken),
        validateArchive: Array.isArray,
      });
      // the corridor's own row and record builders, with the app's one scheduler
      const scheduler = srsCore.createScheduler(fsrs, pin);
      const box = vm.createContext({ scheduler });
      vm.runInContext(
        corridorDeclarations('corridor.js', ['srsStoredRecord', 'srsReviewLogRow']),
        box,
      );
      const skey = 'word:海';
      const result = await app.write((latest) => {
        assert.deepEqual(copy(latest.srs), record.srs);
        assert.deepEqual(copy(latest.revlog), record.revlog);
        const stored = latest.srs[skey];
        const card = {
          ...stored,
          due: new Date(stored.due),
          last_review: new Date(stored.last_review),
        };
        const next = scheduler.repeat(card, NOW)[3].card;
        return {
          patch: copy({
            srs: { ...latest.srs, [skey]: box.srsStoredRecord(next) },
            revlog: [...latest.revlog, box.srsReviewLogRow(skey, card, next, 3, NOW)],
          }),
        };
      });
      assert.equal(result.status, 'active', result.reason);
      const back = await app.snapshot();
      const saved = copy(back.snapshot.record);
      assert.deepEqual(without(saved.srs, skey), without(record.srs, skey));
      assert.equal(saved.srs[skey].reps, record.srs[skey].reps + 1);
      assert.deepEqual(saved.revlog.slice(0, -1), record.revlog);
      assert.equal(saved.revlog.length, record.revlog.length + 1);
      for (const name of Object.keys(record))
        if (!['srs', 'revlog'].includes(name)) assert.deepEqual(saved[name], record[name], name);
    } finally {
      await app?.close();
      await store.close();
    }
  }, 60_000);
});

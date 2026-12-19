// @vitest-environment node
/* global Event, EventTarget, Response, URL */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSharedStudyBinding } from '../scripts/shared-study-binding.mjs';
import {
  createBunkiStudyAdapter,
  createStandaloneIntentJournal,
} from '../prototypes/corridor/study-engine-adapter.mjs';
import { sharedStudyRuntime } from '../prototypes/corridor/shared-study-runtime.mjs';
import {
  acceptIntentEntries,
  createIntentEntry,
  createLocalIntentJournal,
  createMemoryAdapter,
  dayBounds,
  orderNewCardQueue,
  payloadHash,
  projectIntentJournal,
} from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';

const root = new URL('../', import.meta.url);
const corridor = new URL('prototypes/corridor/', root);
const fixture = JSON.parse(
  readFileSync(new URL('fixtures/shared-study-content-source.json', import.meta.url)),
).input;
const pinPath = 'vendor/shared-study-engine/client/vendor/fsrs-pin.json';
const pin = JSON.parse(readFileSync(new URL(pinPath, corridor)));
const content = { registry: fixture.registry, catalog: fixture.catalog, pin };
const now = () => Date.UTC(2026, 10, 8, 12);
const alice = 'test-alice';
const bob = 'test-bob';
const environment = 'test-independent';
const base = '4d93469f6';
const catalogWord = fixture.catalog.find((row) => row.module === 'n2');
const newWord = {
  word: '試験語',
  reading: 'しけんご',
  meaning: 'test word',
  example: '試験語を読む。',
  note: 'from a reader',
};
const cleanups = [];

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, raw) => {
      values.set(key, String(raw));
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

// Serve the repository's six-task fixture to the unmodified content loader entirely in memory.
function offlineAssets() {
  const binding = buildSharedStudyBinding(fixture);
  const assets = new Map([[pinPath, JSON.stringify(pin)]]);
  for (const [id, { deck }] of Object.entries(fixture.packs)) {
    const bytes = JSON.stringify(deck);
    binding.packs[id].sha256 = createHash('sha256').update(bytes).digest('hex');
    assets.set('decks/' + id + '/deck.json', bytes);
  }
  assets.set('data/shared-study-content.json', JSON.stringify(binding));
  return async (url) => {
    const path = new URL(url).pathname.split('/prototypes/corridor/').pop();
    if (!assets.has(path)) throw Error('Unknown offline fixture ' + path);
    return new Response(assets.get(path));
  };
}

function hostBinding(learner = alice, installation = 'bunki') {
  return {
    identity: { learner, installation, environment, mode: 'fresh' },
    storage: createMemoryAdapter(),
    intentStorage: memoryStorage(),
    now,
  };
}

function trackAdapter(adapter) {
  cleanups.push(() => {
    adapter.intentJournal.dispose();
    adapter.backend.dispose();
  });
  return adapter;
}

function journalKey(kind, learner = alice) {
  return kind === 'adapter'
    ? `bunki-shared-study:intent-journal:v1:${environment}:${learner}`
    : 'standalone:' + learner;
}

async function openJournal(kind, storage, learner = alice) {
  if (kind === 'adapter') {
    const adapter = await createBunkiStudyAdapter({
      ...hostBinding(learner),
      content,
      intentStorage: storage,
    });
    return trackAdapter(adapter).intentJournal;
  }
  const journal = createStandaloneIntentJournal({
    storage,
    storageKey: journalKey(kind, learner),
    learner,
    installId: 'bunki',
    now,
  });
  cleanups.push(() => journal.dispose());
  return journal;
}

function entry(learner, id, type = 'queue-pin', data = { taskKey: id }) {
  return createIntentEntry({
    learner,
    installId: 'writer',
    cmdId: id,
    type,
    data,
    createdAt: now(),
  });
}

const foreignShapes = [
  [
    'top-level learner',
    () => ({ learner: bob, entries: [], drafts: [{ draftId: 'private-bob' }] }),
  ],
  [
    'entry-scoped envelope',
    () => ({
      entries: [entry(alice, 'bait'), entry(bob, 'private')],
      drafts: [{ draftId: 'private-bob' }],
    }),
  ],
  ['legacy array', () => [entry(alice, 'bait'), entry(bob, 'private')]],
];

function eventBus(local, locks) {
  const target = new EventTarget();
  const add = vi.fn(target.addEventListener.bind(target));
  vi.stubGlobal('addEventListener', add);
  vi.stubGlobal('removeEventListener', target.removeEventListener.bind(target));
  vi.stubGlobal('navigator', { locks });
  vi.stubGlobal('localStorage', local);
  return {
    add,
    send(key, newValue, storageArea = local) {
      target.dispatchEvent(Object.assign(new Event('storage'), { key, newValue, storageArea }));
    },
  };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
});

afterEach(() => {
  while (cleanups.length) cleanups.pop()();
  vi.unstubAllGlobals();
});

describe.each(['adapter', 'standalone'])('%s journal', (kind) => {
  it.each(foreignShapes)('rejects the whole foreign %s on open', async (_label, shape) => {
    const storage = memoryStorage();
    const key = journalKey(kind);
    const raw = JSON.stringify(shape());
    storage.setItem(key, raw);
    const journal = await openJournal(kind, storage);
    expect(journal.readEntries()).toEqual([]);
    expect(journal.readDrafts()).toEqual([]);
    expect(journal.isReadOnly()).toBe(true);
    await expect(journal.appendAsync('queue-pin', { taskKey: 'mine' })).rejects.toThrow();
    expect(storage.getItem(key)).toBe(raw);
  });

  it.each([['truncated', '{"entries":[']])(
    'preserves %s storage at startup and when it appears beneath a live journal',
    async (_label, raw) => {
      const observed = [];
      for (const phase of ['cold', 'live']) {
        const storage = memoryStorage();
        const key = journalKey(kind);
        if (phase === 'cold') storage.setItem(key, raw);
        const journal = await openJournal(kind, storage);
        if (phase === 'live') storage.setItem(key, raw);
        const [write] = await Promise.allSettled([
          journal.appendAsync('queue-pin', { taskKey: 'mine' }),
        ]);
        observed.push({
          phase,
          preservedBytes: storage.getItem(key) === raw,
          write: write.status,
          entryCount: journal.readEntries().length,
          ...(phase === 'cold' ? { readOnly: journal.isReadOnly() } : {}),
        });
      }
      expect(observed).toEqual([
        { phase: 'cold', preservedBytes: true, write: 'rejected', entryCount: 0, readOnly: true },
        { phase: 'live', preservedBytes: true, write: 'rejected', entryCount: 0 },
      ]);
    },
  );

  it('treats whitespace-only storage as empty at startup and when it appears beneath a live journal', async () => {
    const raw = '  \n\t';
    for (const phase of ['cold', 'live']) {
      const storage = memoryStorage();
      const key = journalKey(kind);
      if (phase === 'cold') storage.setItem(key, raw);
      const journal = await openJournal(kind, storage);
      if (phase === 'live') storage.setItem(key, raw);
      expect(journal.isReadOnly(), phase).toBe(false);
      expect(journal.readEntries(), phase).toEqual([]);
      expect(journal.readDrafts(), phase).toEqual([]);

      const pin = await journal.appendAsync('queue-pin', { taskKey: 'mine' });
      expect(pin, phase).toMatchObject({ type: 'queue-pin', data: { taskKey: 'mine' } });
      expect(journal.isReadOnly(), phase).toBe(false);
      expect(journal.readEntries(), phase).toStrictEqual([pin]);
      expect(JSON.parse(storage.getItem(key)).entries, phase).toStrictEqual([pin]);
    }
  });

  it('separates Alice and Bob and ignores window events for a custom store', async () => {
    const local = memoryStorage();
    const custom = memoryStorage();
    const bus = eventBus(local);
    const a = await openJournal(kind, custom);
    const b = await openJournal(kind, custom, bob);
    expect(a.storageKey).not.toBe(b.storageKey);
    const mine = await a.appendAsync('queue-pin', { taskKey: 'A' });
    const theirs = await b.appendAsync('queue-pin', { taskKey: 'B' });
    const before = custom.getItem(a.storageKey);
    const notify = vi.fn();
    a.subscribe(notify);
    const incoming = JSON.stringify({ learner: alice, entries: [entry(alice, 'window-only')] });
    bus.send(a.storageKey, incoming);
    bus.send(a.storageKey, incoming, custom);
    await a.flush();
    expect(bus.add.mock.calls.filter(([type]) => type === 'storage')).toHaveLength(0);
    expect(notify).not.toHaveBeenCalled();
    expect(custom.getItem(a.storageKey)).toBe(before);
    expect(a.readEntries()).toEqual([mine]);
    expect(b.readEntries()).toEqual([theirs]);
  });

  it.each(foreignShapes)(
    'rejects a delayed foreign %s even when current disk belongs to Alice',
    async (_label, shape) => {
      const storage = memoryStorage();
      const bus = eventBus(storage);
      const journal = await openJournal(kind, storage);
      const key = journal.storageKey;
      const local = await journal.appendAsync('queue-pin', { taskKey: 'own' });
      const before = storage.getItem(key);
      const notify = vi.fn();
      journal.subscribe(notify);
      const good = JSON.stringify({ learner: alice, entries: [entry(alice, 'valid-peer')] });
      const foreign = JSON.stringify(shape());
      bus.send(key, foreign);
      bus.send(key + ':other', good);
      bus.send(key, good, memoryStorage());
      await journal.flush();
      expect(notify).not.toHaveBeenCalled();
      expect(journal.readEntries()).toEqual([local]);
      expect(journal.readDrafts()).toEqual([]);
      expect(storage.getItem(key)).toBe(before);
      // Positive control: the same listener accepts a valid event on the correct area and key.
      bus.send(key, good);
      await journal.flush();
      expect(journal.readProjection().pinnedTaskKeys).toContain('valid-peer');
      expect(notify).toHaveBeenCalled();

      // Reverse the race: an Alice event arrives after a foreign envelope takes over her key.
      const previousEntries = journal.readEntries();
      const late = JSON.stringify({ learner: alice, entries: [entry(alice, 'late-peer')] });
      notify.mockClear();
      storage.setItem(key, foreign);
      bus.send(key, late);
      expect(notify).not.toHaveBeenCalled();
      expect(journal.readEntries()).toEqual(previousEntries);
      await expect(journal.appendAsync('queue-pin', { taskKey: 'late-write' })).rejects.toThrow();
      expect(storage.getItem(key)).toBe(foreign);
    },
  );

  it('rechecks disk ownership while a same-learner event waits for its Web Lock', async () => {
    const storage = memoryStorage();
    // Serialize requests as the Web Locks API does, with a manually held predecessor.
    let tail = Promise.resolve();
    const request = vi.fn((_name, callback) => (tail = tail.then(callback)));
    const bus = eventBus(storage, { request });
    const journal = await openJournal(kind, storage);
    const local = await journal.appendAsync('queue-pin', { taskKey: 'own' });
    const key = journal.storageKey;
    const hold = Promise.withResolvers();
    tail = hold.promise;
    request.mockClear();
    const notify = vi.fn();
    journal.subscribe(notify);
    bus.send(key, JSON.stringify({ learner: alice, entries: [entry(alice, 'delayed')] }));
    const requestedLocks = request.mock.calls.map(([name]) => name);
    const replacement = JSON.stringify({ learner: bob, entries: [entry(bob, 'keep')] });
    storage.setItem(key, replacement);
    hold.resolve();
    await tail;
    await journal.flush();
    expect(requestedLocks).toContain('nsrs-intent-journal:' + key);
    expect(journal.readEntries()).toEqual([local]);
    expect(notify).not.toHaveBeenCalled();
    expect(storage.getItem(key)).toBe(replacement);
  });
});

describe('shared runtime', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', offlineAssets());
  });

  it('shares one in-flight open and one ready adapter per host', async () => {
    const opened = Promise.withResolvers();
    const release = Promise.withResolvers();
    const firstHost = {
      ...hostBinding(),
      onReady: vi.fn(async (adapter) => {
        trackAdapter(adapter);
        opened.resolve();
        await release.promise;
      }),
    };
    vi.stubGlobal('bunkiSharedStudyHost', firstHost);
    const first = sharedStudyRuntime();
    const concurrent = sharedStudyRuntime();
    await opened.promise;
    release.resolve();
    const adapter = await first;
    expect(await concurrent).toBe(adapter);
    expect(await sharedStudyRuntime()).toBe(adapter);
    expect(firstHost.onReady).toHaveBeenCalledTimes(1);

    const secondHost = { ...hostBinding(bob), onReady: vi.fn(trackAdapter) };
    vi.stubGlobal('bunkiSharedStudyHost', secondHost);
    const second = await sharedStudyRuntime();
    expect(second).not.toBe(adapter);
    expect(second.identity.learner).toBe(bob);
    expect(await sharedStudyRuntime()).toBe(second);
    expect(secondHost.onReady).toHaveBeenCalledTimes(1);
  });

  it('clears a failed fresh flight and opens the same persisted installation on retry', async () => {
    const binding = hostBinding();
    const onReady = vi.fn(trackAdapter).mockImplementationOnce((adapter) => {
      trackAdapter(adapter);
      throw Error('failure after fresh store creation');
    });
    const host = { ...binding, onReady };
    vi.stubGlobal('bunkiSharedStudyHost', host);
    const failures = await Promise.allSettled([sharedStudyRuntime(), sharedStudyRuntime()]);
    expect(failures.map((x) => x.reason?.message)).toEqual(
      Array(2).fill('failure after fresh store creation'),
    );
    binding.identity.mode = 'open';
    const adapter = await sharedStudyRuntime();
    expect(adapter.identity.mode).toBe('open');
    expect(await sharedStudyRuntime()).toBe(adapter);
    expect(onReady).toHaveBeenCalledTimes(2);
  });

  it.each(['replacement', 'closed()', 'status().ended'])(
    'rejects every waiting caller after %s during onReady',
    async (mode) => {
      let ended = false;
      const entered = Promise.withResolvers();
      const release = Promise.withResolvers();
      const host = {
        ...hostBinding(),
        closed: () => mode === 'closed()' && ended,
        status: () => ({ ended: mode === 'status().ended' && ended }),
        async onReady(adapter) {
          trackAdapter(adapter);
          entered.resolve();
          await release.promise;
        },
      };
      vi.stubGlobal('bunkiSharedStudyHost', host);
      const flights = [sharedStudyRuntime(), sharedStudyRuntime()];
      await entered.promise;
      ended = true;
      if (mode === 'replacement')
        vi.stubGlobal('bunkiSharedStudyHost', { ...hostBinding(bob), onReady: trackAdapter });
      const results = Promise.allSettled(flights);
      release.resolve();
      expect((await results).map((x) => x.reason?.message)).toEqual(
        Array(2).fill('shared-host-superseded'),
      );
      if (mode === 'replacement') expect((await sharedStudyRuntime()).identity.learner).toBe(bob);
      else await expect(sharedStudyRuntime()).rejects.toThrow('shared-host-superseded');
    },
  );

  it('rejects a closed host even after its adapter was cached', async () => {
    let closed = false;
    vi.stubGlobal('bunkiSharedStudyHost', {
      ...hostBinding(),
      closed: () => closed,
      onReady: trackAdapter,
    });
    await sharedStudyRuntime();
    closed = true;
    await expect(sharedStudyRuntime()).rejects.toThrow('shared-host-superseded');
  });
});

async function permit({ store }) {
  const { installation, learner } = store.scope;
  const event = {
    v: 4,
    id: '@server:1',
    learner,
    install: '@server',
    dseq: 1,
    base: 0,
    ts: now(),
    epoch: 0,
    policy: 'nsrs-policy-v1',
    type: 'permit-grant',
    data: {
      install: installation,
      permitIds: ['fixture-permit'],
      ...dayBounds(now(), 'Asia/Tokyo'),
    },
  };
  await store.reconcile({
    head: 1,
    events: [{ event, seq: 1, rt: now(), authority: 'server', bodyHash: payloadHash(event) }],
  });
}

const taskKeys = (rows) => rows.map((row) => row.taskKey);
const confirm = (bridge, draftId, disposition) =>
  bridge.dispatchIntentAction({ type: 'draft-confirm', draftId, disposition });
const undo = (bridge, targetCmdId) => bridge.dispatchIntentAction({ type: 'undo', targetCmdId });

describe('public Corridor bridge', () => {
  const shell = {
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  beforeEach(async () => {
    vi.stubGlobal('window', shell);
    vi.stubGlobal('addEventListener', shell.addEventListener.bind(shell));
    vi.stubGlobal('removeEventListener', shell.removeEventListener.bind(shell));
    vi.stubGlobal('location', new URL('https://bunki.invalid/'));
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('fetch', offlineAssets());
    // Keep the document before DOMContentLoaded. Only the published bridge is exercised.
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), {
        readyState: 'loading',
        querySelector: () => null,
        getElementById: () => null,
      }),
    );
    shell.__CORRIDOR_BUNDLE__ = {}; // Suppress unrelated dynamic UI imports during module evaluation.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await import('../prototypes/corridor/corridor.js');
    } finally {
      vi.useRealTimers();
      delete shell.__CORRIDOR_BUNDLE__;
    }
  });

  async function openBridge() {
    const storage = memoryStorage();
    const binding = { ...hostBinding(), intentStorage: storage, initialize: permit };
    // The paired-host facade preserves the real backend, journal, catalog and store.
    const host = {
      requestCardDraft: vi.fn(async () => ({ ...newWord })),
      async withAdapter(prepare) {
        const adapter = trackAdapter(await prepare(binding));
        return {
          ...adapter,
          backend: {
            ...adapter.backend,
            createManualCard: vi.fn(adapter.backend.createManualCard),
            mutate: vi.fn(adapter.backend.mutate),
          },
        };
      },
    };
    vi.stubGlobal('bunkiSharedStudyHost', host);
    const api = shell.__BUNKI_STUDY_BRIDGE__;
    await api.loadAdapter();
    const bridge = api.getBridge();
    return {
      bridge,
      journal: bridge.intentJournal,
      backend: api.getAdapter().backend,
      host,
      storage,
    };
  }

  it.each(['save', 'discard'])(
    '%s excludes a catalog card and undo respects its disposition without backend writes',
    async (disposition) => {
      const { bridge, journal, backend } = await openBridge();
      const baseline = backend.readProjection();
      const pool = taskKeys(backend.queue());
      const { taskKey, term: word, reading, meaning, ja: example } = catalogWord;
      expect(pool).toContain(taskKey);
      const draftId = 'draft:catalog';
      const fields = { word, reading, meaning, example, note: 'catalog draft' };
      await journal.updateDraftAsync(draftId, fields);
      const saved = await confirm(bridge, draftId, disposition);
      const data = {
        draftId,
        disposition,
        taskKey,
        contentHash: payloadHash({ ...fields, term: word }),
      };
      expect(saved.data).toStrictEqual(data);
      expect(journal.readEntries().map((row) => row.data)).toStrictEqual([data]);
      const projection = journal.readProjection();
      const tiers = orderNewCardQueue(pool, projection, baseline);
      expect(tiers.excluded).toEqual([taskKey]);
      expect(taskKeys(backend.queue())).toEqual(tiers.ordered);

      const undone = await undo(bridge, saved.cmdId);
      expect(undone.data).toStrictEqual({ targetCmdId: saved.cmdId });
      const after = journal.readProjection();
      if (disposition === 'discard') {
        expect(after.drafts[draftId]).toEqual(projection.drafts[draftId]);
        expect(after.undoneCmdIds).not.toContain(saved.cmdId);
        expect(await confirm(bridge, draftId, 'add-to-study')).toBeNull();
        expect(taskKeys(backend.queue())).toEqual(tiers.ordered);
      } else {
        expect(after.drafts[draftId]).toBeUndefined();
        expect(after.undoneCmdIds).toContain(saved.cmdId);
        expect(taskKeys(backend.queue())).toEqual(pool);
      }
      expect(journal.readEntries().map((row) => row.type)).toEqual(['draft-confirm', 'undo']);
      expect(backend.mutate).not.toHaveBeenCalled();
      expect(backend.createManualCard).not.toHaveBeenCalled();
      expect(backend.readProjection()).toStrictEqual(baseline);
    },
  );

  it.each(['add-to-study', 'save-and-study-next'])(
    '%s creates once on confirm, survives a failed append, and uses vendor queue order',
    async (disposition) => {
      const { bridge, journal, backend, host, storage } = await openBridge();
      const before = backend.readProjection();
      const request = await bridge.dispatchIntentAction({
        type: 'card-request',
        surface: newWord.word,
        reading: newWord.reading,
      });
      await bridge.whenDraftJobsIdle();
      const draftId = 'draft:' + request.cmdId;
      expect(host.requestCardDraft).toHaveBeenCalledTimes(1);
      expect(journal.readDrafts()).toContainEqual(
        expect.objectContaining({ draftId, status: 'ready' }),
      );
      expect(backend.createManualCard).not.toHaveBeenCalled();
      expect(backend.catalogEntries().filter((row) => row.manual)).toHaveLength(0);

      const setItem = storage.setItem;
      let failOnce = true;
      storage.setItem = (key, raw) => {
        if (failOnce && JSON.parse(raw).entries.some((row) => row.type === 'draft-confirm')) {
          failOnce = false;
          throw Error('injected journal append failure');
        }
        setItem(key, raw);
      };
      await expect(confirm(bridge, draftId, disposition)).rejects.toThrow(
        'injected journal append failure',
      );
      const manual = backend.catalogEntries().filter((row) => row.manual);
      expect(manual).toHaveLength(1);
      const taskKey = manual[0].taskKey;
      expect(backend.createManualCard).toHaveBeenCalledTimes(1);
      expect(backend.createManualCard).toHaveBeenCalledWith(newWord);
      expect(journal.readEntries().map((row) => row.type)).toEqual(['card-request']);
      expect(
        JSON.parse(storage.getItem(journal.storageKey)).entries.map((row) => row.type),
      ).toEqual(['card-request']);
      const pool = taskKeys(backend.queue());
      expect(pool).toContain(taskKey);
      expect(pool[0]).not.toBe(taskKey); // A pin must observably promote this card.
      const retried = await confirm(bridge, draftId, disposition);
      const data = {
        draftId,
        disposition,
        taskKey,
        contentHash: payloadHash({ ...newWord, term: newWord.word }),
      };
      expect(retried.data).toStrictEqual(data);
      expect(
        journal
          .readEntries()
          .filter((row) => row.type === 'draft-confirm')
          .map((row) => row.data),
      ).toStrictEqual([data]);
      expect(backend.createManualCard).toHaveBeenCalledTimes(1);
      expect(backend.catalogEntries().filter((row) => row.manual)).toEqual(manual);
      const tiers = orderNewCardQueue(pool, journal.readProjection(), backend.readProjection());
      expect(tiers.tier1).toEqual(disposition === 'save-and-study-next' ? [taskKey] : []);
      expect(tiers.tier2.includes(taskKey)).toBe(disposition === 'add-to-study');
      expect(taskKeys(backend.queue())).toEqual(tiers.ordered);
      await undo(bridge, retried.cmdId);
      expect(journal.readProjection().drafts[draftId]).toBeUndefined();
      expect(taskKeys(backend.queue())).toEqual(pool);
      expect(backend.createManualCard).toHaveBeenCalledTimes(1);
      expect(backend.mutate).not.toHaveBeenCalled();
      expect(backend.readProjection().introductions).toEqual(before.introductions);
      expect(backend.readProjection().reviews).toEqual(before.reviews);
    },
  );

  it('saves an unmapped paired draft with a null task key even if its stored tuple is stale', async () => {
    const { bridge, journal, backend } = await openBridge();
    const stale = JSON.stringify(['missing-note', 'vocabulary.read.v1', 'missing-passage']);
    const draftId = 'draft:old-import';
    expect(taskKeys(backend.catalogEntries())).not.toContain(stale);
    await journal.updateDraftAsync(draftId, { ...newWord, taskKey: stale });
    const saved = await confirm(bridge, draftId, 'save');
    expect(saved.data).toStrictEqual({
      draftId,
      disposition: 'save',
      taskKey: null,
      contentHash: payloadHash({ ...newWord, term: newWord.word }),
    });
    expect(backend.createManualCard).not.toHaveBeenCalled();
    expect(backend.mutate).not.toHaveBeenCalled();
  });

  it('hashes a passage-backed draft using the frozen vendor field precedence', async () => {
    const { bridge, journal } = await openBridge();
    const draftId = 'draft:passage';
    const { example, ...fields } = newWord;
    // The frozen app hashes example ?? passage.ja. A separate context sentence
    // should not change the identity of the reviewed passage on just one client.
    await journal.updateDraftAsync(draftId, {
      ...fields,
      passage: { ja: example },
      sentenceJa: '別の文。',
    });
    const saved = await confirm(bridge, draftId, 'save');
    expect(saved.data).toStrictEqual({
      draftId,
      disposition: 'save',
      taskKey: null,
      contentHash: payloadHash({ ...newWord, term: newWord.word }),
    });
  });
});

describe('source contracts', () => {
  const git = (args) =>
    execFileSync('git', args, { cwd: fileURLToPath(root), maxBuffer: 8 * 1024 * 1024 });
  it('contains no retired section 4 symbols in the specified shell and module files', () => {
    const retired = [
      'withAtomicJournalTransaction',
      'backendObligations',
      'reconcilePendingWithdrawals',
      'delegateWrites',
      'registerIntentJournalBacking',
      'absorbHandle',
      'verifyWithdrawBackendEligibility',
      'performGuardedWalUnsuspendInTx',
      'bunki-draft-confirm',
      'retractPublishedAdapter',
      '__BUNKI_JOURNAL_BACKING_META__',
      '__BUNKI_CANONICAL_JOURNAL_METHODS__',
    ];
    const hits = [];
    for (const [dir, pattern] of [
      ['./', /\.m?js$/],
      ['modules/', /\.mjs$/],
    ]) {
      for (const file of readdirSync(new URL(dir, corridor), { withFileTypes: true })) {
        if (!file.isFile() || !pattern.test(file.name)) continue;
        const path = dir + file.name;
        const source = readFileSync(new URL(path, corridor), 'utf8');
        for (const name of retired) if (source.includes(name)) hits.push({ path, name });
      }
    }
    expect(hits).toEqual([]);
  });

  it('imports the local journal factory in exactly one host file', () => {
    const files = git([
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
      '--',
      'prototypes/corridor',
    ])
      .toString()
      .split('\0')
      .filter(
        (path) =>
          /\.m?js$/.test(path) &&
          !path.startsWith('prototypes/corridor/vendor/shared-study-engine/'),
      );
    const importers = files.filter((path) => {
      const source = readFileSync(new URL(path, root), 'utf8');
      if (!source.includes('createLocalIntentJournal')) return false;
      const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
      return ast.statements.some((statement) => {
        if (!ts.isImportDeclaration(statement)) return false;
        const bindings = statement.importClause?.namedBindings;
        if (!bindings || !ts.isNamedImports(bindings)) return false;
        return bindings.elements.some(
          (spec) => (spec.propertyName ?? spec.name).text === 'createLocalIntentJournal',
        );
      });
    });
    expect(importers).toEqual(['prototypes/corridor/study-engine-adapter.mjs']);
  });

  it.each(['boot', 'pairing', 'paired-host'])('restores shared-study-%s byte for byte', (part) => {
    const path = 'prototypes/corridor/shared-study-' + part + '.mjs';
    const original = git(['show', base + ':' + path]);
    const historical = git(['show', '7ab20f51ee1fa29f4f02da397b3ef39df187d5ee:' + path]);
    expect(historical.equals(original)).toBe(true);
    const current = readFileSync(new URL(path, root));
    if (part === 'boot') {
      expect(current.equals(original)).toBe(true);
      return;
    }
    // Independent byte locks for the device-read change and manual Sync now. The pairing block
    // also says whether its credential store answered (67fd99897), as the active approval records.
    const accepted = {
      pairing: '10ce828619bb80a2ffc795736917db6f5c0fa7441979cb3868666f9c0004fed8',
      'paired-host': '9fc548d6bcf4f8a5abb82b136a8857fe061de00ee66831fc8e45aec26fd901dd',
    };
    expect(createHash('sha256').update(current).digest('hex')).toBe(accepted[part]);
  });
});

it('replays different Mac, iPhone and Bunki arrival orders into the same golden projection and queue', async () => {
  const [saved, added, next, discarded, temporary, plain] = taskKeys(fixture.catalog);
  const candidates = [plain, discarded, added, temporary, saved, next];
  const devices = ['Mac', 'iPhone', 'Bunki'];
  const trace = [];
  function emit(type, data) {
    const seq = trace.length + 1;
    const installId = devices[(seq - 1) % devices.length];
    const row = createIntentEntry({
      learner: alice,
      installId,
      cmdId: installId + '-' + seq,
      type,
      data,
      createdAt: now(),
    });
    trace.push(row);
    return row.cmdId;
  }
  const requestId = emit('card-request', { surface: newWord.word, reading: newWord.reading });
  function disposition(taskKey, value, draftId) {
    return emit('draft-confirm', {
      draftId,
      disposition: value,
      taskKey,
      contentHash: payloadHash(draftId),
    });
  }
  disposition(saved, 'save', 'draft:' + requestId);
  disposition(added, 'add-to-study', 'draft-added');
  disposition(next, 'save-and-study-next', 'draft-next');
  const discardId = disposition(discarded, 'discard', 'draft-discard');
  const tempId = disposition(temporary, 'save-and-study-next', 'draft-temporary');
  emit('undo', { targetCmdId: tempId });
  emit('undo', { targetCmdId: discardId });

  const { accepted } = acceptIntentEntries([], trace, { learner: alice });
  expect(accepted).toHaveLength(trace.length);
  const orders = [
    accepted,
    [...accepted].reverse(),
    [...accepted.filter((_, i) => i % 2), ...accepted.filter((_, i) => !(i % 2))],
  ];
  const states = [];
  for (const [i, device] of devices.entries()) {
    const storage = memoryStorage();
    const key = journalKey('adapter');
    storage.setItem(key, JSON.stringify({ learner: alice, entries: orders[i] }));
    const options = {
      ...hostBinding(alice, device),
      content,
      initialize: permit,
      intentStorage: storage,
    };
    if (device !== 'Bunki') {
      options.intentJournal = createLocalIntentJournal({
        learner: alice,
        installId: device,
        storageKey: key,
        storage,
        now,
      });
    }
    const adapter = trackAdapter(await createBunkiStudyAdapter(options));
    const journal = adapter.intentJournal;
    const fsrs = adapter.backend.readProjection();
    const projection = projectIntentJournal(journal.readEntries(), fsrs);
    expect(projection).toStrictEqual(journal.readProjection());
    expect(projection).toMatchObject({
      entryCount: trace.length,
      headServerSeq: trace.length,
      pendingCount: 0,
      pinnedTaskKeys: [next],
      undoneCmdIds: [tempId],
    });
    expect(Object.values(projection.cardRequests).map((row) => row.cmdId)).toEqual([requestId]);
    expect(projection.drafts['draft:' + requestId].disposition).toBe('save');
    expect(projection.drafts['draft-added'].disposition).toBe('add-to-study');
    expect(projection.drafts['draft-next'].disposition).toBe('save-and-study-next');
    expect(projection.drafts['draft-discard'].disposition).toBe('discard');
    expect(projection.drafts['draft-temporary']).toBeUndefined();
    const tiers = orderNewCardQueue(candidates, projection, fsrs);
    expect(tiers).toEqual({
      tier1: [next],
      tier2: [plain, added, temporary],
      excluded: [discarded, saved],
      ordered: [next, plain, added, temporary],
    });
    expect(adapter.engine.metadata.reducerSha256).toBe(
      '642ca6b6759de4cb137b3041670dab5457ad7d600603c58136bd923d14008686',
    );
    states.push({ projection, tiers, actualQueue: taskKeys(adapter.backend.queue()) });
  }
  expect(states[1]).toStrictEqual(states[0]);
  expect(states[2]).toStrictEqual(states[0]);
  expect(states[0].actualQueue).toEqual([next, added, temporary, plain]);
});

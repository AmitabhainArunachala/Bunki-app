// @vitest-environment node
/* global EventTarget, Response, URL */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { buildSharedStudyBinding } from '../scripts/shared-study-binding.mjs';
import {
  createIntentEntry,
  createMemoryAdapter,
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
const now = () => Date.UTC(2026, 10, 8, 12);
const learner = 'test-pr7-review';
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

afterEach(() => {
  while (cleanups.length) cleanups.pop()();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('paired Save supersedes an earlier pin with the journal-recorded key even when the catalog no longer has that card', async () => {
  const shell = {
    addEventListener() {},
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  vi.stubGlobal('window', shell);
  vi.stubGlobal('addEventListener', shell.addEventListener.bind(shell));
  vi.stubGlobal('removeEventListener', shell.removeEventListener.bind(shell));
  vi.stubGlobal('location', new URL('https://bunki.invalid/'));
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('fetch', offlineAssets());
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), {
      readyState: 'loading',
      querySelector: () => null,
      getElementById: () => null,
    }),
  );
  shell.__CORRIDOR_BUNDLE__ = {};
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  try {
    await import('../prototypes/corridor/corridor.js');
  } finally {
    vi.useRealTimers();
    delete shell.__CORRIDOR_BUNDLE__;
  }

  const host = {
    identity: {
      learner,
      installation: 'bunki-review',
      environment: 'test-pr7-review',
      mode: 'fresh',
    },
    storage: createMemoryAdapter(),
    intentStorage: memoryStorage(),
    now,
  };
  vi.stubGlobal('bunkiSharedStudyHost', host);
  const api = shell.__BUNKI_STUDY_BRIDGE__;
  const adapter = await api.loadAdapter();
  cleanups.push(() => {
    adapter.intentJournal.dispose();
    adapter.backend.dispose();
  });
  const bridge = api.getBridge();
  const journal = bridge.intentJournal;

  // This key was real when the earlier Study-next command was recorded. A later
  // content sync can remove it from this device's catalog before the learner chooses Save.
  const taskKey = JSON.stringify(['missing-note', 'vocabulary.read.v1', 'missing-passage']);
  expect(adapter.backend.catalogEntries().some((row) => row.taskKey === taskKey)).toBe(false);
  const draftId = 'draft:previously-pinned';
  const fields = {
    word: '試験語',
    reading: 'しけんご',
    meaning: 'test word',
    example: '試験語を読む。',
    note: 'from a reader',
    taskKey,
  };
  const contentHash = payloadHash({
    term: fields.word,
    word: fields.word,
    reading: fields.reading,
    meaning: fields.meaning,
    example: fields.example,
    note: fields.note,
  });
  await journal.updateDraftAsync(draftId, fields);
  const pinned = await journal.appendAsync('draft-confirm', {
    draftId,
    disposition: 'save-and-study-next',
    taskKey,
    contentHash,
  });
  expect(journal.readProjection().pinnedTaskKeys).toEqual([taskKey]);

  // Frozen app.mjs:3263 submits the draft's taskKey on Save without a live-catalog
  // filter. Run the frozen reducer alone to establish the required resulting state.
  const vendorSave = createIntentEntry({
    cmdId: 'mac-vendor-save',
    installId: 'mac',
    learner,
    type: 'draft-confirm',
    createdAt: pinned.createdAt + 1,
    data: { draftId, disposition: 'save', taskKey, contentHash },
  });
  const vendorProjection = projectIntentJournal([pinned, vendorSave], bridge.getFsrsProjection());
  expect(vendorProjection.pinnedTaskKeys).toEqual([]);
  expect(vendorProjection.excludedTaskKeys).toEqual([taskKey]);
  expect(vendorProjection.taskStates[taskKey].state).toBe('draft-saved');

  const saved = await bridge.dispatchIntentAction({
    type: 'draft-confirm',
    draftId,
    disposition: 'save',
  });
  expect(saved.data).toStrictEqual({ draftId, disposition: 'save', taskKey, contentHash });
  expect(journal.readProjection().pinnedTaskKeys).toEqual([]);
  expect(journal.readProjection().excludedTaskKeys).toEqual([taskKey]);
  expect(journal.readProjection().taskStates[taskKey].state).toBe('draft-saved');
});

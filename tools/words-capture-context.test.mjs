// @vitest-environment node
/* global process, URL */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectReadingEncounters } from '../prototypes/corridor/vendor/shared-study-engine/client/player/reading-encounters.mjs';
const { test } = await import(
  process.env.VITEST === 'true' && !process.env.NODE_TEST_CONTEXT ? 'vitest' : 'node:test'
);

const corridorSrc = readFileSync(
  new URL('../prototypes/corridor/corridor.js', import.meta.url),
  'utf8',
);

function extractFn(source, name) {
  const start = source.indexOf(`\nfunction ${name}(`);
  if (start < 0) throw new Error(`missing function ${name}`);
  const end = source.indexOf('\n}\n', start);
  if (end < 0) throw new Error(`unterminated function ${name}`);
  return source.slice(start + 1, end + 2);
}

function makeBridge({ storageHandle = null, adapter = null } = {}) {
  const fnSrc = extractFn(corridorSrc, 'createBridgeForScope');
  let seq = 0;
  const factory = new Function(
    'CORRIDOR_ENCOUNTERS_STORAGE_PREFIX',
    'getBridgeStorageHandle',
    'assertSharedHostActive',
    'refreshBridgeUiSurfaces',
    'buildCorridorFsrsProjection',
    'buildCorridorCatalog',
    'projectDraftsWithRecovery',
    'resolveTargetTaskKeyFor',
    'buildReplicaCapturePayload',
    'corridorCaptureSeq',
    `${fnSrc}; return createBridgeForScope;`,
  )(
    'bunki.reading-encounters.v1:',
    () => storageHandle,
    () => {},
    () => {},
    () => null,
    () => [],
    () => [],
    () => null,
    () => null,
    seq,
  );
  const intentJournal = {
    subscribe: () => () => {},
    readProjection: () => ({ pinnedTaskKeys: [], skippedTaskKeys: [], pendingCount: 0 }),
    readDrafts: () => [],
  };
  return factory({ scopeKey: 'standalone:test', adapter, intentJournal });
}

test('W-A (M36): standalone addCapture -> readCaptures fills source.context so projectReadingEncounters keeps the article sentence (localStorage & memory)', () => {
  const sentence = '資金は日本が出し、同社は技術と運営を担う。';

  // 1. Persisted localStorage path (including pre-existing capture saved only with contextSentence)
  const store = new Map();
  const storageHandle = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  const bridge = makeBridge({ storageHandle });
  bridge.addCapture({
    surface: '運営',
    lemma: '運営',
    reading: 'うんえい',
    contextSentence: sentence,
    ts: Date.UTC(2026, 11, 16, 15, 27, 0),
  });
  const storedRaw = JSON.parse(store.get('bunki.reading-encounters.v1:standalone:test'));
  assert.equal(storedRaw.length, 1);
  assert.equal(storedRaw[0].contextSentence, sentence);

  // Without normalization, raw capture loses its sentence in projectReadingEncounters:
  const rawProjected = projectReadingEncounters({ captures: storedRaw });
  assert.equal(rawProjected[0].contextSentence, '');

  // Through readCaptures(), source.context is populated and projectReadingEncounters preserves the sentence:
  const fromStorage = bridge.readCaptures();
  assert.equal(fromStorage.length, 1);
  assert.equal(fromStorage[0].source?.context, sentence);
  const projectedStorage = projectReadingEncounters({ captures: fromStorage });
  assert.equal(projectedStorage.length, 1);
  assert.equal(projectedStorage[0].contextSentence, sentence);

  // 2. In-memory fallback path (no storageHandle)
  const memBridge = makeBridge({ storageHandle: null });
  memBridge.addCapture({
    surface: '運営',
    lemma: '運営',
    reading: 'うんえい',
    contextSentence: sentence,
    ts: Date.UTC(2026, 11, 16, 15, 28, 0),
  });
  const fromMem = memBridge.readCaptures();
  assert.equal(fromMem.length, 1);
  assert.equal(fromMem[0].source?.context, sentence);
  const projectedMem = projectReadingEncounters({ captures: fromMem });
  assert.equal(projectedMem.length, 1);
  assert.equal(projectedMem[0].contextSentence, sentence);

  // 3. Backend path preserves both source.context and contextSentence
  const backendBridge = makeBridge({
    adapter: {
      backend: {
        capture: () => ({ ok: true }),
        readProjection: () => ({
          captures: [
            {
              id: 'cap-backend-1',
              ts: Date.UTC(2026, 11, 16, 15, 29, 0),
              surface: '運営',
              reading: 'うんえい',
              contextSentence: sentence,
            },
          ],
        }),
      },
    },
  });
  const fromBackend = backendBridge.readCaptures();
  assert.equal(fromBackend[0].source?.context, sentence);
  assert.equal(projectReadingEncounters({ captures: fromBackend })[0].contextSentence, sentence);
});

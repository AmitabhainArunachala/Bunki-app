/* global structuredClone */
import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import process from 'node:process';
import { URL, URLSearchParams } from 'node:url';
import { describe, it, expect, vi } from 'vitest';
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  readdirSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import vm from 'node:vm';
import ts from 'typescript';
import {
  decodeSharedContent,
  loadSharedContent,
  SHARED_DECKS,
  moduleForSharedDeck,
} from '../prototypes/corridor/shared-study-content.mjs';
import { contentReady } from '../prototypes/corridor/vendor/shared-study-engine/client/player/content-ready.mjs';
import { vocabularyOccurrence } from '../prototypes/corridor/vendor/shared-study-engine/client/player/passage-reading-evidence.mjs';
import { createContentHistory } from '../prototypes/corridor/shared-study-content-history.mjs';
import {
  createBunkiStudyAdapter,
  createBunkiAttempt,
} from '../prototypes/corridor/study-engine-adapter.mjs';
import { attachSharedStudyAudioPreparation } from '../prototypes/corridor/shared-study-audio-preparation.mjs';
import { createSharedStudyStorage } from '../prototypes/corridor/shared-study-storage.mjs';
import { createContentHistory } from '../prototypes/corridor/shared-study-content-history.mjs';
import { emptyState, normalizeState } from '../prototypes/corridor/decks/player/engine.js';
import {
  createStudyEngine,
  createMemoryAdapter,
  dayBounds,
  payloadHash,
  canonicalStringify,
} from '../prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
import {
  PREVIEW_SCOPE,
  grantOnOpening,
  grantPreviewDay,
  ownInstallation,
} from '../prototypes/corridor/shared-study-preview-day.mjs';
import { buildSharedStudyBinding } from '../scripts/shared-study-binding.mjs';
const root = new URL('../prototypes/corridor/', import.meta.url),
  read = (p) => JSON.parse(readFileSync(new URL(p, root)));
const binding = read('data/shared-study-content.json'),
  pin = read('vendor/shared-study-engine/client/vendor/fsrs-pin.json');
const decks = Object.fromEntries(SHARED_DECKS.map((id) => [id, read(`decks/${id}/deck.json`)]));
const content = decodeSharedContent(binding, decks, pin),
  NOW = Date.parse('2026-11-01T10:00:00Z');
const selected = [
  ...content.catalog.filter((e) => e.module === 'n2').slice(0, 2),
  ...content.catalog.filter((e) => e.module === 'n1').slice(0, 1),
  ...content.catalog.filter((e) => e.module === 'grammar').slice(0, 1),
];
const keys = new Set(selected.map((e) => e.taskKey)),
  guids = new Set(selected.map((e) => e.noteGuid)),
  passages = new Set(selected.map((e) => e.passageId));
const small = {
  pin,
  catalog: selected,
  registry: {
    tasks: content.registry.tasks.filter((e) => keys.has(e.taskKey)),
    notes: content.registry.notes.filter((e) => guids.has(e.noteGuid)),
    passages: content.registry.passages.filter((e) => passages.has(e.passageId)),
  },
};
function assertBrowserScriptWiring(scripts, name) {
  const temporary = mkdtempSync(join(tmpdir(), 'bunki-browser-wiring-')),
    bin = join(temporary, 'node_modules', '.bin'),
    trace = join(temporary, 'commands.jsonl'),
    browser = 'scripts/verify-shared-study-browser.mjs',
    verifier = 'scripts/verify-shared-study.mjs',
    release = 'scripts/verify-shared-study-release.mjs',
    expected =
      name === 'test'
        ? [
            ['node', verifier],
            ['node', release],
            ['node', browser, '--if-ci'],
            ['vitest', 'run'],
          ]
        : [['node', browser]];
  try {
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(temporary, 'package.json'), JSON.stringify({ private: true, scripts }));
    for (const command of ['node', 'vitest']) {
      writeFileSync(
        join(bin, command),
        `#!${process.execPath}
const { appendFileSync } = require('node:fs');
const args = process.argv.slice(2);
appendFileSync(process.env.BUNKI_WIRING_TRACE, JSON.stringify([${JSON.stringify(command)}, ...args]) + '\\n');
process.exit(args[0] === process.env.BUNKI_WIRING_FAIL ? 23 : 0);
`,
        { mode: 0o755 },
      );
    }
    for (const failure of ['', browser, ...(name === 'test' ? [verifier, release] : [])]) {
      rmSync(trace, { force: true });
      const result = spawnSync('npm', ['run', '--silent', name], {
        cwd: temporary,
        encoding: 'utf8',
        timeout: 10000,
        env: {
          ...process.env,
          npm_config_cache: join(temporary, 'npm-cache'),
          npm_config_update_notifier: 'false',
          npm_config_ignore_scripts: 'false',
          npm_config_script_shell: '/bin/sh',
          BUNKI_WIRING_TRACE: trace,
          BUNKI_WIRING_FAIL: failure,
        },
      });
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      assert.equal(result.status, failure ? 23 : 0, result.stderr);
      const calls = existsSync(trace)
        ? readFileSync(trace, 'utf8')
            .trim()
            .split('\n')
            .map((line) => JSON.parse(line))
        : [];
      assert.deepEqual(
        calls,
        failure
          ? expected.slice(0, expected.findIndex((call) => call[1] === failure) + 1)
          : expected,
        'npm browser wiring must execute the required commands in order',
      );
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
function memory() {
  let writes = 0,
    failAfter = false;
  const adapter = createMemoryAdapter({
    afterCommit: () => {
      writes++;
      if (failAfter) {
        failAfter = false;
        throw Error('lost-ack');
      }
    },
  });
  return {
    ...adapter,
    get writes() {
      return writes;
    },
    loseAck() {
      failAfter = true;
    },
  };
}
function grant(installation, n = 2, seq = 1) {
  const event = {
    v: 4,
    id: `@server:${seq}`,
    learner: 'test-shared',
    install: '@server',
    dseq: seq,
    base: seq - 1,
    ts: NOW,
    epoch: 0,
    policy: 'nsrs-policy-v1',
    type: 'permit-grant',
    data: {
      install: installation,
      permitIds: Array.from({ length: n }, (_, i) => `permit-${seq}-${i}`),
      ...dayBounds(NOW, 'Asia/Tokyo'),
    },
  };
  return { seq, rt: NOW, authority: 'server', event, bodyHash: payloadHash(event) };
}
async function fixture(
  installation = 'test-bunki',
  storage = memory(),
  events = [grant(installation)],
) {
  let n = 0;
  const adapter = await createBunkiStudyAdapter({
    content: small,
    storage,
    identity: { learner: 'test-shared', environment: 'test-shared', installation, mode: 'fresh' },
    now: () => NOW,
    uuid: () => `${installation}-intent-${++n}`,
    initialize: async ({ store }) => store.reconcile({ events, head: events.length }),
  });
  return { adapter, storage };
}
// Execute the product's actual function bodies with synthetic host dependencies.
// AST extraction avoids a second implementation of routing/authority decisions.
const parsedSources = new Map();
// G3 (2026-11-06): corridor.js keeps its product functions in eleven seam modules under modules/ (pure moves,
// verify-seams.mjs); a function asked of corridor.js is read from the seam that now declares it. Same bodies, same
// assertions — only the lookup follows the move. Judge files (verify-*) are not product code.
const seamSources = () =>
  readdirSync(new URL('modules/', root))
    .filter((f) => f.endsWith('.mjs') && !f.startsWith('verify-'))
    .sort()
    .map((f) => `modules/${f}`);
function productFunction(path, name) {
  for (const file of [path, ...(path === 'corridor.js' ? seamSources() : [])]) {
    if (!parsedSources.has(file))
      parsedSources.set(
        file,
        ts.createSourceFile(
          file,
          readFileSync(new URL(file, root), 'utf8'),
          ts.ScriptTarget.Latest,
          true,
          ts.ScriptKind.JS,
        ),
      );
    const declaration = parsedSources
      .get(file)
      .statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
    if (declaration) return declaration.getText().replace(/^export\s+/, '');
  }
  throw Error(`Missing product function ${path}:${name}`);
}
function productContext(path, names, dependencies) {
  const context = vm.createContext({ ...dependencies, URLSearchParams });
  vm.runInContext(names.map((name) => productFunction(path, name)).join('\n'), context);
  return context;
}
// Keep module initialization and the singleton in the actual runtime's own scope.
function productModule(path, imports, dependencies) {
  const compiled = ts.transpileModule(readFileSync(new URL(path, root), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new vm.Script(compiled.outputText, { filename: path }).runInNewContext({
    ...dependencies,
    URLSearchParams,
    structuredClone,
    exports,
    require: (specifier) => {
      if (!Object.hasOwn(imports, specifier))
        throw Error(`Unexpected product import: ${specifier}`);
      return imports[specifier];
    },
  });
  return exports;
}

describe('Bunki canonical shared study consumer', () => {
  it('maps each shared host door to the canonical initial-module API', () => {
    expect([...SHARED_DECKS, 'shared-grammar'].map(moduleForSharedDeck)).toEqual([
      'n2',
      'n1',
      'senmon',
      'kotoba',
      'grammar',
    ]);
    for (const id of ['kotoba-mine', 'kotoba-mcd', 'context', null, 'all'])
      expect(() => moduleForSharedDeck(id)).toThrow('unmapped-shared-contract');
  });
  it('forwards explicit presentation without pairing, permit authority, or ledger changes', async () => {
    for (const presentation of [undefined, 'desktop', 'phone']) {
      let calls = 0;
      const storage = memory();
      const adapter = await createBunkiStudyAdapter({
        content: small,
        storage,
        identity: {
          learner: 'test-shared',
          environment: 'test-shared',
          installation: 'test-bunki',
          mode: 'fresh',
        },
        now: () => NOW,
        presentation,
        transport: {
          reserveNewPermits: async () => {
            calls++;
          },
        },
      });
      const before = canonicalStringify(await adapter.store.readState()),
        writes = storage.writes;
      expect(adapter.platform.presentation).toBe(presentation);
      expect(Object.hasOwn(adapter.platform, 'presentation')).toBe(presentation !== undefined);
      expect(adapter.platform.storageKind).toBe('bunki-shared');
      expect(adapter.platform.isPaired()).toBe(false);
      expect(adapter.platform.canRequestNewCards()).toBe(false);
      await expect(adapter.platform.requestNewCards()).rejects.toThrow(
        'shared-permit-authority-unavailable',
      );
      expect(calls).toBe(0);
      expect(storage.writes).toBe(writes);
      expect(canonicalStringify(await adapter.store.readState())).toBe(before);
      expect(Object.keys(adapter.backend.readProjection().permits)).toHaveLength(0);
      adapter.backend.dispose();
    }
  });
  it('chooses phone presentation only for the preview shell and preserves an explicit bound host', async () => {
    async function mount({ host, phone = false }) {
      const queries = [],
        created = [],
        values = new Map(),
        store = Object.freeze({}),
        backend = Object.freeze({});
      const loadCanonical = vi.fn(() => {
        throw Error('unexpected-canonical-audio-start');
      });
      const openDatabase = vi.fn(() => {
        throw Error('unexpected-profile-storage-open');
      });
      const attach = vi.fn((options) =>
        attachSharedStudyAudioPreparation({ ...options, eventTarget: {}, loadCanonical }),
      );
      let loaded;
      const imports = {
        './shared-study-content.mjs': {
          loadSharedContent: async () => {
            loaded = await loadSharedContent({
              fetcher: async (url) => ({
                ok: true,
                arrayBuffer: async () => Uint8Array.from(readFileSync(url)).buffer,
              }),
            });
            return loaded;
          },
        },
        './shared-study-storage.mjs': {
          createSharedStudyStorage: (options) =>
            createSharedStudyStorage({ ...options, indexedDB: { open: openDatabase } }),
        },
        './study-engine-adapter.mjs': {
          createBunkiStudyAdapter: async (options) => {
            const adapter = {
              ...options,
              store,
              backend,
              catalog: options.content.catalog,
              platform: {},
            };
            created.push(adapter);
            return adapter;
          },
        },
        './shared-study-audio-preparation.mjs': { attachSharedStudyAudioPreparation: attach },
        './shared-study-content-history.mjs': { createContentHistory },
        './shared-study-preview-day.mjs': {
          PREVIEW_SCOPE,
          grantOnOpening,
          grantPreviewDay,
          ownInstallation,
        },
      };
      const context = productModule('shared-study-runtime.mjs', imports, {
        bunkiSharedStudyHost: host,
        location: { search: '?sharedStudy=preview' },
        matchMedia: (query) => {
          queries.push(query);
          return { matches: phone };
        },
        navigator: { locks: { request: async (_key, fn) => fn() } },
        crypto: { randomUUID: () => 'fixture' },
        localStorage: {
          getItem: (key) => values.get(key) || null,
          setItem: (key, value) => values.set(key, value),
          removeItem: (key) => values.delete(key),
        },
      });
      const result = await context.sharedStudyRuntime();
      expect(await context.sharedStudyRuntime()).toBe(result);
      expect(created).toHaveLength(1);
      expect(attach).toHaveBeenCalledTimes(1);
      expect(attach.mock.calls[0][0].adapter).toBe(created[0]);
      const { source, grammarAssets, dictionary, counts } = loaded.binding;
      const pins = { source, grammarAssets, dictionary, counts };
      expect(attach.mock.calls[0][0].binding).toEqual(pins);
      const framePins = context.sharedPresentationBinding(result);
      expect(framePins).toEqual(pins);
      framePins.counts.tasks = 0;
      expect(context.sharedPresentationBinding(result).counts.tasks).toBe(counts.tasks);
      expect(() => context.sharedPresentationBinding({})).toThrow(
        'shared-host-frame-binding-required',
      );
      expect(result).not.toBe(created[0]);
      expect(result.store).toBe(store);
      expect(result.backend).toBe(backend);
      expect(result.catalog).toBe(loaded.content.catalog);
      expect(result.platform.getAudioPreparationState()).toEqual({ state: 'pending' });
      expect(result.ensureAudioPreparation).toBeTypeOf('function');
      await expect(result.exportCurrentAudioSource()).rejects.toThrow(
        'shared-audio-export-not-ready',
      );
      expect(result.platform.getAudioPreparationState()).toEqual({ state: 'pending' });
      expect(loadCanonical).not.toHaveBeenCalled();
      expect(openDatabase).not.toHaveBeenCalled();
      return { result, queries };
    }
    for (const phone of [false, true]) {
      const { result, queries } = await mount({ phone });
      expect(result.presentation).toBe(phone ? 'phone' : 'desktop');
      expect(queries).toEqual(['(max-width: 600px)']);
      expect(result.identity.learner).toBe('test-bunki-shared-preview');
      // the trial's own cards for each study day (tools/shared-study-preview-days.test.mjs), and no other authority
      expect(Object.keys(result.transport)).toEqual(['reserveNewPermits']);
      expect(result.canRequestNewCards).toBe(true);
      expect(result.isPaired).toBeUndefined();
    }
    for (const presentation of [undefined, 'phone', 'desktop']) {
      const host = { identity: { learner: 'test-bound' }, presentation },
        bound = await mount({ host, phone: presentation !== 'phone' });
      expect(bound.result.presentation).toBe(presentation);
      expect(bound.result.identity).toBe(host.identity);
      expect(bound.result.transport).toBeUndefined();
      expect(bound.queries).toEqual([]);
    }
    // The paired host returns a distinct frozen facade around the adapter
    // created in its callback. The frame receives that facade.
    let guarded;
    const paired = await mount({
      host: {
        async withAdapter(open) {
          const prepared = await open({
            identity: { learner: 'test-bound' },
            presentation: 'phone',
          });
          guarded = Object.freeze({ ...prepared });
          return guarded;
        },
      },
    });
    expect(paired.result).toBe(guarded);
    for (const replacement of [{ store: {} }, { catalog: [] }]) {
      await expect(
        mount({
          host: {
            async withAdapter(open) {
              return { ...(await open({ identity: { learner: 'test-bound' } })), ...replacement };
            },
          },
        }),
      ).rejects.toThrow('shared-host-frame-binding-required');
    }
  }, 60_000);
  it('offers only held permits without an explicitly enabled bound reserve authority', async () => {
    const { adapter } = await fixture();
    expect(adapter.platform.canRequestNewCards()).toBe(false);
    expect(adapter.platform.requestNewCards).toBeUndefined();
    expect(adapter.platform.isPaired()).toBe(false);
    expect(adapter.platform.activitySince).toBe(1);
    expect((await adapter.summary('n2')).fresh).toBe(2);
    expect(adapter.now()).toBe(NOW);
    let calls = 0;
    const bound = await createBunkiStudyAdapter({
      content: small,
      storage: memory(),
      identity: {
        learner: 'test-shared',
        environment: 'test-shared',
        installation: 'test-bunki',
        mode: 'fresh',
      },
      now: () => NOW,
      transport: {
        reserveNewPermits: async () => {
          calls++;
        },
      },
    });
    expect(bound.platform.canRequestNewCards()).toBe(false);
    await expect(bound.platform.requestNewCards()).rejects.toThrow(
      'shared-permit-authority-unavailable',
    );
    expect(calls).toBe(0);
    expect((await bound.summary('n2')).fresh).toBe(0);
  });
  it('forwards actual host sync observations and trusted labels without inventing pairing or permit authority', async () => {
    let online = false,
      paired = true,
      state = 'idle',
      error = null,
      listener = null;
    const storage = memory();
    const adapter = await createBunkiStudyAdapter({
      content: small,
      storage,
      identity: {
        learner: 'test-shared',
        environment: 'test-shared',
        installation: 'test-bunki',
        mode: 'fresh',
      },
      now: () => NOW,
      isOnline: () => online,
      isPaired: () => paired,
      activitySince: 0,
      getSyncState: () => state,
      getSyncError: () => error,
      labelForInstallation: (id) => (id === 'test-phone' ? 'iPhone' : null),
      subscribeSyncState: (fn) => {
        listener = fn;
        return () => {
          listener = null;
        };
      },
      initialize: async ({ store }) => store.reconcile({ events: [grant('test-bunki')], head: 1 }),
    });
    expect(adapter.platform.startedOffline).toBe(true);
    expect(adapter.platform.activitySince).toBe(0);
    expect(adapter.platform.isPaired()).toBe(true);
    expect(adapter.platform.canRequestNewCards()).toBe(false);
    expect(adapter.platform.requestNewCards).toBeUndefined();
    expect(adapter.platform.labelForInstallation('test-phone')).toBe('iPhone');
    expect(adapter.platform.labelForInstallation('unknown')).toBe(null);
    const observed = [],
      stop = adapter.platform.subscribeSyncState(() =>
        observed.push(adapter.platform.getSyncState()),
      );
    const writes = storage.writes;
    online = true;
    state = 'syncing';
    listener();
    state = 'error';
    error = 'update-required';
    listener();
    expect(observed).toEqual(['syncing', 'error']);
    expect(adapter.platform.getSyncError()).toBe('update-required');
    expect(adapter.platform.isOnline()).toBe(true);
    expect(adapter.platform.startedOffline).toBe(true);
    expect(storage.writes).toBe(writes);
    paired = false;
    expect(adapter.platform.isPaired()).toBe(false);
    stop();
    expect(listener).toBe(null);
    adapter.backend.dispose();
  });
  it('rejects malformed presentation bindings before creating a learner store', async () => {
    for (const options of [
      { presentation: 'mobile' },
      { presentation: null },
      { presentation: () => 'phone' },
      { isPaired: 'yes' },
      { startedOffline: 1 },
      { activitySince: -1 },
      { activitySince: 0.5 },
      { getSyncState: 'synced' },
      { subscribeSyncState: true },
      { labelForInstallation: {} },
    ]) {
      const storage = memory();
      await expect(
        createBunkiStudyAdapter({
          content: small,
          storage,
          identity: {
            learner: 'test-shared',
            environment: 'test-shared',
            installation: 'test-bunki',
            mode: 'fresh',
          },
          ...options,
        }),
      ).rejects.toThrow('shared-presentation-adapter');
      expect(storage.writes).toBe(0);
    }
  });
  it('awaits the actual enabled host reserve and refuses disabled or offline requests without a grant', async () => {
    let enabled = false,
      online = true,
      calls = 0,
      release;
    const waiting = new Promise((resolve) => {
      release = resolve;
    });
    const adapter = await createBunkiStudyAdapter({
      content: small,
      storage: memory(),
      identity: {
        learner: 'test-shared',
        environment: 'test-shared',
        installation: 'test-bunki',
        mode: 'fresh',
      },
      now: () => NOW,
      canRequestNewCards: () => enabled,
      isOnline: () => online,
      transport: {
        reserveNewPermits: async ({ store }) => {
          calls++;
          await waiting;
          await store.reconcile({ events: [grant('test-bunki', 1)], head: 1 });
          return { kind: 'reserved' };
        },
      },
    });
    expect(adapter.platform.canRequestNewCards()).toBe(false);
    await expect(adapter.platform.requestNewCards()).rejects.toThrow(
      'shared-permit-authority-unavailable',
    );
    enabled = true;
    online = false;
    expect(adapter.platform.isOnline()).toBe(false);
    await expect(adapter.platform.requestNewCards()).rejects.toThrow('shared-permit-offline');
    expect(calls).toBe(0);
    online = true;
    expect(adapter.platform.canRequestNewCards()).toBe(true);
    const pending = adapter.platform.requestNewCards();
    expect(calls).toBe(1);
    expect((await adapter.summary('n2')).fresh).toBe(0);
    release();
    expect(await pending).toEqual({ kind: 'reserved' });
    expect((await adapter.summary('n2')).fresh).toBe(1);
    enabled = false;
    await expect(adapter.platform.requestNewCards()).rejects.toThrow(
      'shared-permit-authority-unavailable',
    );
    expect(calls).toBe(1);
  });
  it('requires the existing artifact in CI and refuses tampered bytes before launching a browser', () => {
    const script = new URL('../scripts/verify-shared-study-browser.mjs', import.meta.url).pathname;
    const env = { ...process.env, CI: 'true' };
    delete env.KAIRO_SITE_DIR;
    delete env.KAIRO_EVIDENCE_DIR;
    delete env.KAIRO_ARTIFACT_SHA256;
    const missing = spawnSync(process.execPath, [script, '--if-ci'], { encoding: 'utf8', env });
    expect(missing.status).not.toBe(0);
    expect(missing.stderr).toContain(
      'Explicit built site and external evidence directory required',
    );
    const local = spawnSync(process.execPath, [script, '--if-ci'], {
      encoding: 'utf8',
      env: { ...env, CI: '' },
    });
    expect(local.status).toBe(0);
    expect(local.stdout).toContain('not requested locally');
    const direct = spawnSync(process.execPath, [script], {
      encoding: 'utf8',
      env: { ...env, CI: '' },
    });
    expect(direct.status).not.toBe(0);
    const temporary = mkdtempSync(join(tmpdir(), 'bunki-browser-artifact-')),
      site = join(temporary, 'site');
    try {
      mkdirSync(site);
      const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
      const assets = {
        'index.html': '<!doctype html>',
        'corridor.js': 'original',
        'manifest.webmanifest': '{}',
        'sw.js': `self.KAIRO_ASSET_VERSION = "${'a'.repeat(64)}";\n`,
      };
      const files = Object.entries(assets)
        .sort()
        .map(([path, bytes]) => {
          writeFileSync(join(site, path), bytes);
          return { path, bytes: Buffer.byteLength(bytes), sha256: hash(bytes) };
        });
      const artifactSha256 = hash(JSON.stringify(files));
      writeFileSync(
        join(site, 'build-identity.json'),
        JSON.stringify({
          schemaVersion: 1,
          product: 'KAIRO',
          gitSha: 'b'.repeat(40),
          sourceDirty: false,
          sourceAssetSha256: 'a'.repeat(64),
          artifactSha256,
          files,
        }),
      );
      writeFileSync(join(site, 'corridor.js'), 'tampered');
      const changed = spawnSync(process.execPath, [script, '--if-ci'], {
        encoding: 'utf8',
        env: {
          ...env,
          RUNNER_TEMP: temporary,
          KAIRO_SITE_DIR: site,
          KAIRO_EVIDENCE_DIR: join(temporary, 'evidence'),
          KAIRO_ARTIFACT_SHA256: artifactSha256,
        },
      });
      expect(changed.status).not.toBe(0);
      expect(changed.stderr).toContain('Asset digest mismatch: corridor.js');
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  }, 60_000);
  it.each(['test', 'verify:shared-study:browser'])(
    'executes the browser gate through npm run %s and propagates failures',
    (name) => {
      const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).scripts;
      assertBrowserScriptWiring(scripts, name);
    },
  );
  it.each([
    [
      'test',
      'echo-only',
      "node scripts/verify-shared-study.mjs && node scripts/verify-shared-study-release.mjs && echo 'node scripts/verify-shared-study-browser.mjs --if-ci' && vitest run",
    ],
    [
      'test',
      'comment-only',
      'node scripts/verify-shared-study.mjs && node scripts/verify-shared-study-release.mjs && vitest run # node scripts/verify-shared-study-browser.mjs --if-ci',
    ],
    [
      'verify:shared-study:browser',
      'echo-only',
      "echo 'node scripts/verify-shared-study-browser.mjs'",
    ],
    [
      'verify:shared-study:browser',
      'comment-only',
      '# node scripts/verify-shared-study-browser.mjs',
    ],
  ])('rejects npm run %s with an %s browser invocation', (name, _kind, command) => {
    const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).scripts;
    expect(() => assertBrowserScriptWiring({ ...scripts, [name]: command }, name)).toThrow(
      'npm browser wiring must execute the required commands in order',
    );
  });
  it.each([
    [
      'no release check',
      'node scripts/verify-shared-study.mjs && node scripts/verify-shared-study-browser.mjs --if-ci && vitest run',
    ],
    [
      'an echo-only release check',
      "node scripts/verify-shared-study.mjs && echo 'node scripts/verify-shared-study-release.mjs' && node scripts/verify-shared-study-browser.mjs --if-ci && vitest run",
    ],
    [
      'a comment-only release check',
      'node scripts/verify-shared-study.mjs && node scripts/verify-shared-study-browser.mjs --if-ci && vitest run # node scripts/verify-shared-study-release.mjs',
    ],
    [
      'the release check after the browser check',
      'node scripts/verify-shared-study.mjs && node scripts/verify-shared-study-browser.mjs --if-ci && node scripts/verify-shared-study-release.mjs && vitest run',
    ],
  ])('rejects npm run test with %s', (_kind, command) => {
    const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).scripts;
    expect(() => assertBrowserScriptWiring({ ...scripts, test: command }, 'test')).toThrow(
      'npm browser wiring must execute the required commands in order',
    );
  });
  it('rejects npm run test when a failing release check cannot stop the run', () => {
    const scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).scripts;
    let refused = null;
    try {
      assertBrowserScriptWiring(
        {
          ...scripts,
          test: 'node scripts/verify-shared-study.mjs && (node scripts/verify-shared-study-release.mjs || true) && node scripts/verify-shared-study-browser.mjs --if-ci && vitest run',
        },
        'test',
      );
    } catch (error) {
      refused = error;
    }
    // Every command ran in order, but the run ended 0 where the failing check must end it 23.
    expect(refused).toMatchObject({ code: 'ERR_ASSERTION', actual: 0, expected: 23 });
  });
  it('ignores the grammar-only query unless preview or a bound host owns study, and recovers after a failed deck', () => {
    const state = { view: 'dojo', deckPlay: 'n1' };
    const c = productContext('corridor.js', ['sharedStudyActive', 'queryDeckRoute', 'openDeck'], {
      window: { scrollTo() {} },
      location: { search: '', hash: '' },
      S: state,
      roomTransitionUpdating: true,
      keepScroll() {},
      render() {},
      deckPlayerError: true,
    });
    const params = (deck) => new URLSearchParams({ deck });
    expect(c.queryDeckRoute(params('shared-grammar'))).toBe(null);
    c.openDeck('shared-grammar');
    expect(state).toEqual({ view: 'dojo', deckPlay: 'n1' });
    for (const deck of SHARED_DECKS) expect(c.queryDeckRoute(params(deck))).toBe(deck);
    expect(c.queryDeckRoute(params('mcd'))).toBe('kotoba-mcd');
    expect(c.queryDeckRoute(params('kotoba'))).toBe('kotoba-mine');
    c.openDeck('n2');
    expect(state).toEqual({ view: 'deckplay', deckPlay: 'n2' });
    expect(c.deckPlayerError).toBe(false);
    for (const mode of ['preview', 'host']) {
      c.location.search = mode === 'preview' ? '?sharedStudy=preview' : '';
      c.window.bunkiSharedStudyHost = mode === 'host' ? {} : null;
      expect(c.queryDeckRoute(params('shared-grammar'))).toBe('shared-grammar');
    }
  });
  it('retains normal legacy counts and missed terms while selecting shared authority only in shared mode', async () => {
    let shared = false,
      sharedCalls = 0;
    const at = new Date(NOW).toISOString();
    const record = {
      due: at,
      last_review: at,
      stability: 1,
      difficulty: 5,
      reps: 1,
      lapses: 0,
      state: 1,
    };
    const state = {
      ...emptyState('n2'),
      cards: {
        'word-a-card': record,
        'retired-card': { ...record, last_review: new Date(NOW + 1000).toISOString() },
      },
      log: [['word-a-card', 1, at]],
    };
    const storage = { getItem: (key) => (key === 'bunki-cloze:n2' ? JSON.stringify(state) : null) };
    const deck = { id: 'n2', words: [{}, {}], titleJa: '語', titleEn: 'Words' };
    const p = productContext('decks/player/mount.js', ['summary', 'missedTerms', 'readJson'], {
      normalizeState,
      stateKey: (id) => `bunki-cloze:${id}`,
      isSharedStudyMode: () => shared,
      isSharedDeck: (id) => SHARED_DECKS.includes(id),
      window: { localStorage: storage },
      loadDeck: async () => ({
        deck,
        index: { cards: new Map([['word-a-card', { word: { term: '語', reading: 'ご' } }]]) },
      }),
      loadState: () => ({ state }),
      prefsFor: () => ({ newPerDay: 5 }),
      buildQueue: () => ({ due: [1], fresh: [2, 3], queue: [1, 2, 3] }),
      skipFor: () => null,
      buriedToday: () => [],
      RATINGS: { again: 1 },
      sharedPlayer: async () => ({
        summary: async () => {
          sharedCalls++;
          return { authority: 'shared' };
        },
        missedTerms: async () => {
          sharedCalls++;
          return [{ term: 'shared' }];
        },
      }),
    });
    expect(await p.summary('n2')).toMatchObject({
      lastReviewedAt: NOW,
      due: 1,
      fresh: 2,
      total: 3,
      words: 2,
    });
    expect(await p.missedTerms('n2', storage, NOW)).toEqual([
      { term: '語', reading: 'ご', at: NOW, deck: 'n2' },
    ]);
    expect(sharedCalls).toBe(0);
    shared = true;
    expect(await p.summary('n2')).toEqual({ authority: 'shared' });
    expect(await p.missedTerms('n2')).toEqual([{ term: 'shared' }]);
    expect(sharedCalls).toBe(2);
    expect(await p.summary('kotoba-mine')).toMatchObject({ total: 0, authority: 'unmapped' });
    expect(await p.missedTerms('kotoba-mine')).toEqual([]);
  });
  it('preserves normal legacy save and begun counts but fences those paths when shared mode is bound', () => {
    let shared = false;
    const writes = [],
      ctx = { deck: { id: 'n2' }, storage: {} };
    const p = productContext('decks/player/mount.js', ['save'], {
      ctx,
      isSharedStudyMode: () => shared,
      stateKey: (id) => `bunki-cloze:${id}`,
      writeRaw: (...args) => {
        writes.push(args);
        return true;
      },
    });
    expect(p.save({ cards: { one: {} } })).toBe(true);
    expect(writes).toHaveLength(1);
    expect(writes[0][1]).toBe('bunki-cloze:n2');
    shared = true;
    expect(p.save({ cards: { two: {} } })).toBe(false);
    expect(writes).toHaveLength(1);
    const c = productContext('corridor.js', ['deckWordsBegun'], {
      sharedStudyActive: () => shared,
      deckSummaries: { n2: { begun: 99 } },
      localStorage: {
        getItem: () => JSON.stringify({ cards: { 'first-a': {}, 'first-b': {}, 'second-a': {} } }),
      },
    });
    shared = false;
    expect(c.deckWordsBegun('n2')).toBe(2);
    shared = true;
    expect(c.deckWordsBegun('n2')).toBe(99);
  });
  it('enters the real legacy render path normally and dynamically selects the shared mount only when bound', async () => {
    let shared = false;
    const calls = [],
      p = productContext('decks/player/mount.js', ['render'], {
        window: { localStorage: {} },
        isSharedStudyMode: () => shared,
        isSharedDeck: (id) => SHARED_DECKS.includes(id),
        mountRequest: 0,
        ctx: null,
        pendingStart: null,
        ensureCss() {
          throw Error('legacy-render-entered');
        },
        sharedPlayer: async () => ({
          render: () => calls.push('shared'),
          renderSharedFence: () => calls.push('fenced'),
        }),
      });
    await expect(p.render({}, { deckId: 'n2' })).rejects.toThrow('legacy-render-entered');
    expect(calls).toEqual([]);
    shared = true;
    await p.render({}, { deckId: 'n2' });
    await p.render({}, { deckId: 'kotoba-mine' });
    expect(calls).toEqual(['shared', 'fenced']);
  });
  it('runs the independently pinned distribution/content verifier in the unit test lane', () => {
    const result = spawnSync(
      process.execPath,
      [new URL('../scripts/verify-shared-study.mjs', import.meta.url).pathname],
      { encoding: 'utf8' },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout).tasks).toEqual({
      tasks: 8512,
      vocabulary: 7934,
      grammar: 578,
    });
  });
  it('authenticates the bundled verifier before a substituted successful no-op can execute', () => {
    const fixture = mkdtempSync(join(tmpdir(), 'bunki-verifier-mutation-')),
      scripts = join(fixture, 'scripts'),
      vendor = join(fixture, 'prototypes/corridor/vendor/shared-study-engine');
    try {
      mkdirSync(scripts, { recursive: true });
      mkdirSync(join(vendor, 'tools'), { recursive: true });
      writeFileSync(
        join(scripts, 'verify-shared-study.mjs'),
        readFileSync(new URL('../scripts/verify-shared-study.mjs', import.meta.url)),
      );
      writeFileSync(
        join(scripts, 'shared-study-pin.json'),
        readFileSync(new URL('../scripts/shared-study-pin.json', import.meta.url)),
      );
      writeFileSync(
        join(vendor, 'engine-manifest.json'),
        readFileSync(new URL('vendor/shared-study-engine/engine-manifest.json', root)),
      );
      writeFileSync(
        join(vendor, 'tools/verify_engine.mjs'),
        "console.log('UNTRUSTED_VERIFIER_EXECUTED'); export function verifyEngineDistribution(){return {verified:true};}\n",
      );
      const result = spawnSync(process.execPath, [join(scripts, 'verify-shared-study.mjs')], {
        encoding: 'utf8',
      });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('Canonical verifier differs from reviewed Bunki pin');
      expect(result.stdout).not.toContain('UNTRUSTED_VERIFIER_EXECUTED');
    } finally {
      rmSync(fixture, { recursive: true, force: true });
    }
  });
  it('maps all 8,512 tasks (the 8,508 frozen and 4 generated) with exact pack IDs and canonical projection identity', () => {
    expect(content.catalog).toHaveLength(8512);
    expect(content.catalog.filter((e) => e.player)).toHaveLength(7934);
    // The release's frozen inventory is unchanged; the 4 added cards are the factory's.
    expect(content.catalog.filter((e) => e.player?.deckId === 'kotoba-generated')).toHaveLength(4);
    const canonical = read('data/shared-study/registry.json');
    const a = createStudyEngine({ content, learner: 'test-full' }).replay([]);
    const b = createStudyEngine({
      content: { ...content, registry: canonical },
      learner: 'test-full',
    }).replay([]);
    expect(canonicalStringify(a)).toBe(canonicalStringify(b));
    for (const [id, row] of Object.entries(binding.packs))
      expect(
        createHash('sha256')
          .update(readFileSync(new URL(`decks/${id}/deck.json`, root)))
          .digest('hex'),
      ).toBe(row.sha256);
  }, 60_000);
  it('admits all four reviewed targets from the installed catalog without rewriting the learner record', async () => {
    const storage = memory();
    const now = () => NOW;
    const identity = {
      learner: 'test-shared',
      environment: 'test-shared',
      installation: 'test-bunki',
      mode: 'open',
    };
    const { learner, environment, installation } = identity;
    const source = content.catalog.filter((entry) => entry.factoryGenerated);
    const original = structuredClone(source);
    const installed = await createStudyEngine({ content, learner }).createFreshStore({
      adapter: storage,
      environment,
      newInstallationId: () => installation,
      now,
    });
    await installed.reconcile({ events: [grant(installation, 4)], head: 1 });
    const before = storage.writes;
    const adapter = await createBunkiStudyAdapter({ content, storage, identity, now });
    try {
      expect(storage.writes).toBe(before);
      expect(adapter.catalog.filter(contentReady)).toHaveLength(8512);
      const queue = adapter.backend.queue({ module: 'kotoba' });
      expect(queue).toHaveLength(305);
      const target = { 装置: 17, 摂氏: 7, 周囲: 69, 冊子: 20 };
      expect(source.map((entry) => entry.term).sort()).toEqual(Object.keys(target).sort());
      for (const raw of source) {
        const entry = queue.find((candidate) => candidate.taskKey === raw.taskKey);
        expect(entry).toBeDefined();
        const start = target[raw.term];
        expect(vocabularyOccurrence(entry).span).toEqual({
          start,
          end: start + raw.term.length,
          unit: 'utf16-code-unit',
        });
        expect(adapter.entry(raw.taskKey).rubySegments).toEqual(entry.rubySegments);
        expect({ ...entry, rubySegments: raw.rubySegments }).toEqual(raw);
      }
      expect(source).toEqual(original);
    } finally {
      adapter.backend.dispose();
    }
  }, 60_000);
  it('keeps the occurrence review scoped to its exact source and respects an explicit delivery mark', async () => {
    const catalog = structuredClone(content.catalog.filter((entry) => entry.factoryGenerated));
    const byTerm = Object.fromEntries(catalog.map((entry) => [entry.term, entry]));
    byTerm.装置.ja += '別の文。';
    byTerm.摂氏.player.wordId += '-changed';
    byTerm.冊子.rubySegments[0][1] = 'changed';
    // The publisher can later supply a different primary. Do not silently move it.
    byTerm.周囲.rubySegments.find(([text]) => text === '周囲').push(1);
    const registry = {
      tasks: content.registry.tasks.filter((row) => catalog.some((e) => e.taskKey === row.taskKey)),
      notes: content.registry.notes.filter((row) =>
        catalog.some((e) => e.noteGuid === row.noteGuid),
      ),
      passages: content.registry.passages.filter((row) =>
        catalog.some((e) => e.passageId === row.passageId),
      ),
    };
    const original = structuredClone(catalog);
    const adapter = await createBunkiStudyAdapter({
      content: { catalog, registry, pin },
      storage: memory(),
      identity: {
        learner: 'test-shared',
        environment: 'test-shared',
        installation: 'test-bunki',
        mode: 'fresh',
      },
      now: () => NOW,
      initialize: ({ store }) => store.reconcile({ events: [grant('test-bunki')], head: 1 }),
    });
    try {
      expect(adapter.catalog).toBe(catalog);
      expect(adapter.catalog).toEqual(original);
      const queued = adapter.backend.queue({ module: 'kotoba' });
      expect(queued.map((entry) => entry.term)).toEqual(['周囲']);
      expect(vocabularyOccurrence(queued[0]).span.start).toBe(17);
    } finally {
      adapter.backend.dispose();
    }
  });
  it('refuses changed frozen card identity before opening a learner store', () => {
    const broken = structuredClone(binding);
    broken.rows[0][8] = 'renamed-card';
    expect(() => decodeSharedContent(broken, decks, pin)).toThrow('shared-card-identity');
  });
  it('refuses a changed frozen word identity even when its existing card ID still matches', () => {
    const broken = structuredClone(binding);
    broken.rows[0][7] = 'different-word';
    expect(() => decodeSharedContent(broken, decks, pin)).toThrow('shared-card-identity');
  });
  it('rebuilds a compact reviewed source excerpt with the same production generator', () => {
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/shared-study-content-source.json', import.meta.url)),
    );
    const rebuilt = buildSharedStudyBinding(fixture.input);
    expect(
      createHash('sha256')
        .update(JSON.stringify(rebuilt) + '\n')
        .digest('hex'),
    ).toBe(fixture.expectedBindingSha256);
    expect(rebuilt.counts).toEqual({ tasks: 6, vocabulary: 4, grammar: 2 });
    for (const change of [
      (input) => {
        input.catalog[0].ja += '違う';
      },
      (input) => {
        input.catalog[0].en += 'changed';
      },
      (input) => {
        input.catalog[0].rubySegments = [];
      },
      (input) => {
        input.catalog.at(-1).form = 'wrong';
      },
    ]) {
      const changed = structuredClone(fixture.input);
      change(changed);
      expect(() => buildSharedStudyBinding(changed)).toThrow();
    }
    const incomplete = structuredClone(fixture.input);
    delete incomplete.expected;
    expect(() => buildSharedStudyBinding(incomplete)).toThrow('Incomplete frozen inventory');
  });
  it('refuses fixture initialization outside both test scopes before any storage write or callback', async () => {
    for (const [learner, environment] of [
      ['real-learner', 'test-shared'],
      ['test-shared', 'production'],
      ['real-learner', 'production'],
    ]) {
      const storage = memory();
      let initialized = 0;
      await expect(
        createBunkiStudyAdapter({
          content: small,
          storage,
          identity: { learner, environment, installation: 'test-bunki', mode: 'fresh' },
          initialize: () => {
            initialized++;
          },
        }),
      ).rejects.toThrow('shared-fixture-scope-required');
      expect(initialized).toBe(0);
      expect(storage.writes).toBe(0);
    }
  });
  it('same actual backend command has byte-identical events and projection in both consumers', async () => {
    const { adapter: a } = await fixture();
    const engine = createStudyEngine({ content: small, learner: 'test-shared' }),
      store = await engine.createFreshStore({
        adapter: memory(),
        environment: 'test-shared',
        newInstallationId: () => 'test-bunki',
        now: () => NOW,
      });
    await store.reconcile({ events: [grant('test-bunki')], head: 1 });
    const b = await engine.connect({ store, now: () => NOW });
    const attempt = a.begin(selected[0].taskKey),
      intent = a.preview(attempt, 1000).intents[3];
    expect((await a.submit(intent)).kind).toBe('durable');
    expect((await b.submitCommand(intent)).kind).toBe('durable');
    expect(canonicalStringify(await a.store.readState())).toBe(
      canonicalStringify(await store.readState()),
    );
  });
  it('frozen intent retry after lost acknowledgement appends exactly one event', async () => {
    const { adapter, storage } = await fixture(),
      attempt = createBunkiAttempt(adapter, selected[0].taskKey);
    attempt.reveal(1000);
    const before = storage.writes;
    storage.loseAck();
    const [a, b] = await Promise.all([attempt.grade(3), attempt.grade(3)]);
    expect(a.kind).toBe('durable');
    expect(b.eventId).toBe(a.eventId);
    expect(storage.writes - before).toBe(1);
    expect((await adapter.store.status()).locallyDurable).toBe(1);
    await expect(attempt.grade(1)).rejects.toThrow('retry-original-rating');
  });
  it('retries a lost caller reply through canonical recovery with the same frozen intent and no duplicate review', async () => {
    const { adapter, storage } = await fixture(),
      submitted = [],
      resumed = [];
    const attempt = createBunkiAttempt(
      {
        ...adapter,
        submit: async (intent) => {
          submitted.push(intent);
          await adapter.submit(intent);
          throw Error('lost-caller-reply');
        },
        resume: (intent) => {
          resumed.push(intent);
          return adapter.resume(intent);
        },
      },
      selected[0].taskKey,
    );
    const shown = attempt.reveal(1000),
      before = storage.writes;
    await expect(attempt.grade(3)).rejects.toThrow('lost-caller-reply');
    const first = attempt.grade(3),
      second = attempt.grade(3);
    expect(first).toBe(second);
    const recovered = await first;
    expect(recovered).toMatchObject({
      kind: 'durable',
      persisted: true,
      resolution: { status: 'applied', canonical: false, terminal: false },
    });
    expect(recovered.resolution.eventId).toBe(recovered.eventId);
    expect(recovered.resolution.outcome.status).toBe('applied');
    expect(submitted).toHaveLength(1);
    expect(resumed).toHaveLength(1);
    expect(submitted[0]).toBe(shown.intents[3]);
    expect(resumed[0]).toBe(submitted[0]);
    expect(Object.isFrozen(submitted[0])).toBe(true);
    expect(Object.isFrozen(submitted[0].data)).toBe(true);
    expect(storage.writes - before).toBe(1);
    expect((await adapter.store.outbox()).map((row) => row.event.id)).toEqual([recovered.eventId]);
    expect(adapter.backend.readProjection().reviews).toHaveLength(1);
    await expect(attempt.grade(4)).rejects.toThrow('retry-original-rating');
    adapter.backend.dispose();
  });
  it('refreshes saved-but-blocked proof after actual post-commit storage failure without appending again', async () => {
    let armed = false,
      blocked = false,
      writes = 0;
    const base = createMemoryAdapter({
      afterCommit: () => {
        writes++;
        if (armed) {
          armed = false;
          blocked = true;
        }
      },
    });
    const storage = {
      ...base,
      read: (scope) => {
        if (blocked) throw Error('injected-read-failure');
        return base.read(scope);
      },
    };
    const { adapter } = await fixture('test-bunki', storage),
      attempt = createBunkiAttempt(adapter, selected[0].taskKey);
    attempt.reveal(1000);
    const before = writes;
    armed = true;
    const saved = await attempt.grade(3);
    expect(saved.kind).toBe('persisted-blocked');
    expect(saved.persisted).toBe(true);
    expect(writes - before).toBe(1);
    const waiting = await attempt.grade(3);
    expect(waiting.resolution.status).toBe('pending');
    expect(waiting.eventId).toBe(saved.eventId);
    blocked = false;
    const recovered = await attempt.grade(3);
    const { resolution, ...originalProof } = recovered;
    expect(originalProof).toEqual(saved);
    expect(recovered.kind).toBe('persisted-blocked');
    expect(resolution).toMatchObject({
      status: 'applied',
      eventId: saved.eventId,
      outcome: { status: 'applied' },
    });
    expect(writes - before).toBe(1);
    expect((await adapter.store.outbox()).map((row) => row.event.id)).toEqual([saved.eventId]);
    expect(adapter.backend.readProjection().reviews).toHaveLength(1);
    expect((await adapter.store.status()).locallyDurable).toBe(1);
    adapter.backend.dispose();
  });
  it('returns a fresh canonical refusal for an earlier provisional grade instead of caching its old durable outcome', async () => {
    const events = [grant('test-bunki', 1, 1), grant('test-phone', 1, 2)];
    const { adapter: a } = await fixture('test-bunki', memory(), events),
      { adapter: b } = await fixture('test-phone', memory(), events);
    const local = createBunkiAttempt(a, selected[0].taskKey),
      foreign = createBunkiAttempt(b, selected[0].taskKey);
    local.reveal(1000);
    foreign.reveal(1000);
    const saved = await local.grade(3);
    expect(saved.kind).toBe('durable');
    await foreign.grade(3);
    const [aRow] = await a.store.outbox(),
      [bRow] = await b.store.outbox();
    await a.store.reconcile({
      events: [
        { ...bRow, seq: 3, rt: NOW, authority: 'device' },
        { ...aRow, seq: 4, rt: NOW, authority: 'device' },
      ],
      head: 4,
    });
    const recovered = await local.grade(3),
      { resolution, ...originalProof } = recovered;
    expect(originalProof).toEqual(saved);
    expect(recovered.kind).toBe('durable');
    expect(resolution).toMatchObject({
      status: 'observation',
      reason: 'stale-parent',
      eventId: saved.eventId,
      canonical: true,
      terminal: true,
    });
    expect((await a.store.status()).locallyDurable).toBe(1);
    expect(await a.store.outbox()).toEqual([]);
    expect(a.backend.readProjection().reviews.map((row) => row.id)).toEqual([bRow.event.id]);
    a.backend.dispose();
    b.backend.dispose();
  });
  it('shares permits across decks and leaves practice schedules unchanged', async () => {
    const { adapter } = await fixture();
    const first = createBunkiAttempt(adapter, selected[0].taskKey);
    first.reveal(1000);
    await first.grade(3);
    const second = createBunkiAttempt(adapter, selected[2].taskKey);
    second.reveal(1000);
    await second.grade(3);
    expect(
      Object.values(adapter.backend.readProjection().permits).filter((p) => !p.usedBy),
    ).toHaveLength(0);
    expect(adapter.backend.queue().some((e) => e.taskKey === selected[1].taskKey)).toBe(false);
    const before = canonicalStringify(adapter.backend.readProjection().tasks),
      attempt = adapter.begin(selected[1].taskKey, { practice: true });
    expect((await adapter.backend.practice(attempt, 3, 1000)).kind).toBe('observation-only');
    expect(canonicalStringify(adapter.backend.readProjection().tasks)).toBe(before);
  });
  it('bounds deck summaries by owned permits and preserves begun/due after an undone introduction', async () => {
    const { adapter } = await fixture('test-bunki', memory(), [grant('test-bunki', 1)]);
    expect(adapter.backend.queue({ module: 'n2' })).toHaveLength(2);
    expect(await adapter.summary('n2')).toMatchObject({ due: 0, fresh: 1, total: 1, begun: 0 });
    const attempt = createBunkiAttempt(adapter, selected[0].taskKey);
    attempt.reveal(1000);
    const grade = await attempt.grade(3);
    const task = adapter.backend.readProjection().tasks[selected[0].taskKey];
    expect(
      (
        await adapter.submit(
          adapter.backend.command('undo', {
            taskKey: task.taskKey,
            parent: task.head,
            target: grade.eventId,
          }),
        )
      ).kind,
    ).toBe('durable');
    expect(adapter.backend.readProjection().tasks[task.taskKey].card).toBe(null);
    expect(await adapter.summary('n2')).toMatchObject({ due: 1, fresh: 0, total: 1, begun: 1 });
  });
  it('counts every due review once, the same from each deck, whatever another deck answers', async () => {
    const { adapter } = await fixture();
    const sums = async (...ids) => Promise.all(ids.map((id) => adapter.summary(id)));
    const undone = async (entry) => {
      const attempt = createBunkiAttempt(adapter, entry.taskKey);
      attempt.reveal(1000);
      const { eventId } = await attempt.grade(3);
      const task = adapter.backend.readProjection().tasks[entry.taskKey];
      await adapter.submit(
        adapter.backend.command('undo', {
          taskKey: task.taskKey,
          parent: task.head,
          target: eventId,
        }),
      );
    };
    await undone(selected[3]);
    expect(await sums('shared-grammar', 'n1')).toMatchObject([
      { due: 1, everyDue: 1 },
      { due: 0, everyDue: 1 },
    ]);
    await undone(selected[2]);
    expect(await sums('shared-grammar', 'n1', 'n2')).toMatchObject([
      { due: 1, everyDue: 2 },
      { due: 1, everyDue: 2 },
      { due: 0, everyDue: 2 },
    ]);
  });
  it('the door on Today opens one deck and names the count of the whole queue, never a guessed one', async () => {
    const day = (due, everyDue, lastReviewedAt = 1) => ({
      due,
      everyDue,
      fresh: 0,
      total: due,
      lastReviewedAt,
    });
    const door = async (sums, list = ['n2', 'n1', 'shared-grammar', 'kotoba-mine']) => {
      const opened = [];
      const el = (tag, cls, text) => {
        const node = { tag, cls, text: text ?? '', kids: [], dataset: {}, isConnected: true };
        node.append = (...k) => node.kids.push(...k);
        node.insertBefore = (k) => node.kids.push(k);
        node.addEventListener = (_, fn) => (node.press = fn);
        return node;
      };
      const asked = [];
      const { todayDeckDoor } = productContext(
        'corridor.js',
        ['nextDeckSitting', 'todayDeckDoor'],
        {
          el,
          tx: (ja, en) => en,
          window: {},
          DOJO_DECKS: list.map((id) => ({ id, en: id })),
          sharedStudyActive: () => true,
          openDeck: (...args) => opened.push(args),
        },
      );
      const button = todayDeckDoor(
        async () => ({
          summary: async (id) => {
            asked.push(id);
            if (!sums[id]) throw Error('not now');
            return sums[id];
          },
        }),
        () => opened.push('choose'),
      );
      for (let turn = 0; turn < 20; turn += 1) await null;
      button.press();
      expect(asked.toSorted()).toEqual(['kotoba-mine', 'n1', 'n2', 'shared-grammar']);
      const name = button.kids.find((k) => k.cls === 'today-deck-title');
      return [name?.kids[0]?.text, JSON.parse(JSON.stringify(opened[0]))];
    };
    const none = day(0, 1, 0);
    expect(
      await door({ n2: none, n1: none, 'shared-grammar': day(1, 1), 'kotoba-mine': none }),
    ).toEqual(['1 due', ['shared-grammar', { autoStart: 'due' }]]);
    expect(
      await door({
        n2: none,
        n1: day(2, 3, 9),
        'shared-grammar': day(1, 3),
        'kotoba-mine': none,
      }),
    ).toEqual(['2 due · 3 in all decks', ['n1', { autoStart: 'due' }]]);
    // two decks give no answer: the count is still the engine's, not the sum of those that did
    expect(await door({ n1: day(2, 3, 9) })).toEqual([
      '2 due · 3 in all decks',
      ['n1', { autoStart: 'due' }],
    ]);
    expect(await door({})).toEqual([undefined, 'choose']);
    // a host bound after the page built its deck list
    expect(await door({ 'shared-grammar': day(1, 1) }, ['n2', 'n1', 'kotoba-mine'])).toEqual([
      '1 due',
      ['shared-grammar', { autoStart: 'due' }],
    ]);
  });
  it('a front left without a trace is worth nothing: the same card opens again from the same place', async () => {
    const { adapter } = await fixture();
    const [left, asked] = [selected[0], selected[2]];
    const before = canonicalStringify(adapter.backend.readProjection());
    const front = adapter.begin(left.taskKey);
    expect(canonicalStringify(adapter.backend.readProjection())).toBe(before);
    const other = createBunkiAttempt(adapter, asked.taskKey);
    other.reveal(1000);
    await other.grade(3);
    expect(adapter.backend.queue().some((e) => e.taskKey === left.taskKey)).toBe(true);
    const again = adapter.begin(left.taskKey);
    expect([again.parent, again.contentRevision]).toEqual([front.parent, front.contentRevision]);
    expect(again.id).not.toBe(front.id);
    expect(adapter.backend.readProjection().captures).toEqual([]);
  });
  it('never includes another installation permits in a deck new-card count', async () => {
    const { adapter } = await fixture('test-bunki', memory(), [
      grant('test-bunki', 1, 1),
      grant('test-phone', 8, 2),
    ]);
    expect(adapter.backend.queue({ module: 'n2' })).toHaveLength(2);
    expect(await adapter.summary('n2')).toMatchObject({ due: 0, fresh: 1, total: 1 });
  });
  it('keeps the grammar deck limited to the exact canonical grammar task IDs', async () => {
    const { adapter } = await fixture();
    expect(adapter.entries('shared-grammar').map((entry) => entry.taskKey)).toEqual([
      selected[3].taskKey,
    ]);
    expect(await adapter.summary('shared-grammar')).toMatchObject({
      due: 0,
      fresh: 1,
      total: 1,
      words: 1,
    });
    expect(adapter.sitting('shared-grammar').entry.taskKey).toBe(selected[3].taskKey);
  });
  it('missed terms exclude passing grades, other decks, old cutoffs and undone Again reviews', async () => {
    const { adapter } = await fixture();
    const again = createBunkiAttempt(adapter, selected[0].taskKey);
    again.reveal(1000);
    const grade = await again.grade(1);
    expect(await adapter.missedTerms('n2')).toEqual([
      { term: selected[0].term, reading: selected[0].reading, at: NOW, deck: 'n2' },
    ]);
    expect(await adapter.missedTerms('n1')).toEqual([]);
    expect(await adapter.missedTerms('n2', NOW + 1)).toEqual([]);
    const task = adapter.backend.readProjection().tasks[selected[0].taskKey];
    await adapter.submit(
      adapter.backend.command('undo', {
        taskKey: task.taskKey,
        parent: task.head,
        target: grade.eventId,
      }),
    );
    expect(await adapter.missedTerms('n2')).toEqual([]);
    const good = createBunkiAttempt(adapter, selected[0].taskKey);
    good.reveal(1000);
    await good.grade(3);
    expect(await adapter.missedTerms('n2')).toEqual([]);
  });
  it('refuses stale shown attempts and unbound legacy contract names', async () => {
    const { adapter } = await fixture(),
      attempt = adapter.begin(selected[0].taskKey);
    await adapter.backend.mutate('suspend', attempt.taskKey, { on: true });
    expect(() => adapter.preview(attempt, 1000)).toThrow('stale-attempt');
    expect(() => adapter.sitting('context-dense')).toThrow('unmapped-shared-contract');
    expect(() => adapter.begin('word:木')).toThrow('unmapped-shared-task');
  });
  it('two offline installations converge on one admitted review and one shared history', async () => {
    const events = [grant('test-bunki', 2, 1), grant('test-standalone', 2, 2)];
    const { adapter: a } = await fixture('test-bunki', memory(), events),
      { adapter: b } = await fixture('test-standalone', memory(), events);
    for (const adapter of [a, b]) {
      const attempt = createBunkiAttempt(adapter, selected[0].taskKey);
      attempt.reveal(1000);
      expect((await attempt.grade(3)).kind).toBe('durable');
    }
    const localA = Object.values((await a.store.readState()).local)[0],
      localB = Object.values((await b.store.readState()).local)[0];
    const canonical = [
      ...events,
      { event: localA.event, bodyHash: localA.bodyHash, seq: 3, rt: NOW, authority: 'device' },
      { event: localB.event, bodyHash: localB.bodyHash, seq: 4, rt: NOW, authority: 'device' },
    ];
    for (const adapter of [a, b]) {
      await adapter.store.reconcile({ events: canonical, head: 4 });
      await adapter.backend.refresh();
    }
    expect(canonicalStringify(a.backend.readProjection())).toBe(
      canonicalStringify(b.backend.readProjection()),
    );
    expect(a.backend.readProjection().reviews).toHaveLength(1);
    expect(a.backend.readProjection().outcomes[localB.event.id].status).toBe('observation');
  });
  it('reopens pending history without inventing new identity or granting new permits', async () => {
    const { adapter, storage } = await fixture(),
      attempt = createBunkiAttempt(adapter, selected[0].taskKey);
    attempt.reveal(1000);
    await attempt.grade(3);
    const reopened = await createBunkiStudyAdapter({
      content: small,
      storage,
      identity: {
        learner: 'test-shared',
        environment: 'test-shared',
        installation: 'test-bunki',
        mode: 'open',
      },
      now: () => NOW,
    });
    expect(canonicalStringify(reopened.backend.readProjection())).toBe(
      canonicalStringify(adapter.backend.readProjection()),
    );
    expect((await reopened.store.status()).pendingUpload).toBe(1);
  });
  it('fences corpus growth until exact host source history passes the canonical additive gate', async () => {
    const { adapter, storage } = await fixture(),
      attempt = createBunkiAttempt(adapter, selected[0].taskKey);
    attempt.reveal(1000);
    await attempt.grade(3);
    const before = await adapter.store.readState(),
      expanded = structuredClone(small),
      noteGuid = 'test-factory-note',
      passageId = 'test-factory-passage',
      lexemeId = 'test-factory-lexeme';
    const task = {
      ...expanded.registry.tasks[0],
      noteGuid,
      passageId,
      lexemeId,
      player: { deckId: 'kotoba-generated', wordId: 'test-factory-word', cardId: passageId },
      taskKey: JSON.stringify([noteGuid, 'vocabulary.read.v1', passageId]),
    };
    expanded.registry.tasks.push(task);
    expanded.registry.notes.push({ noteGuid, module: 'kotoba' });
    expanded.registry.passages.push({ passageId, sourceJaSha256: 'f'.repeat(64) });
    expanded.catalog.push({
      ...expanded.catalog[0],
      ...task,
      module: 'kotoba',
      contentRevision: 'f'.repeat(64),
      factoryGenerated: true,
    });
    const options = {
        content: expanded,
        storage,
        identity: { ...adapter.identity, mode: 'open' },
        now: () => NOW,
      },
      writes = storage.writes;
    await expect(createBunkiStudyAdapter(options)).rejects.toThrow(
      'Exact previous registry snapshot required',
    );
    const altered = structuredClone(small.registry);
    altered.tasks[0].inventedHistoricalField = true;
    await expect(
      createBunkiStudyAdapter({ ...options, readPreviousRegistry: async () => altered }),
    ).rejects.toThrow('Frozen identity row changed');
    const unsupported = structuredClone(expanded);
    unsupported.catalog.at(-1).factoryGenerated = false;
    await expect(
      createBunkiStudyAdapter({
        ...options,
        content: unsupported,
        readPreviousRegistry: async () => small.registry,
      }),
    ).rejects.toThrow('Unknown added task identity');
    expect(storage.writes).toBe(writes);
    const reopened = await createBunkiStudyAdapter({
        ...options,
        readPreviousRegistry: async () => small.registry,
      }),
      after = await reopened.store.readState();
    for (const field of [
      'scope',
      'epoch',
      'nextDseq',
      'locallyDurable',
      'acknowledged',
      'appliedSeq',
      'head',
      'local',
      'canonical',
    ])
      expect(canonicalStringify(after[field])).toBe(canonicalStringify(before[field]));
    for (const [key, task] of Object.entries(before.projection.tasks))
      expect(after.projection.tasks[key]).toEqual(task);
    expect(after.projection.tasks[task.taskKey].card).toBe(null);
    expect((await reopened.store.status()).pendingUpload).toBe(1);
  });
  it('admits a later factory delivery when the content history is lost, blocked, unreadable or ahead of the record', async () => {
    const grow = (base, n) => {
      const next = structuredClone(base),
        noteGuid = `test-factory-note-${n}`,
        passageId = `test-factory-passage-${n}`,
        task = {
          ...next.registry.tasks[0],
          noteGuid,
          passageId,
          lexemeId: `test-factory-lexeme-${n}`,
          player: {
            deckId: 'kotoba-generated',
            wordId: `test-factory-word-${n}`,
            cardId: passageId,
          },
          taskKey: JSON.stringify([noteGuid, 'vocabulary.read.v1', passageId]),
        };
      next.registry.tasks.push(task);
      next.registry.notes.push({ noteGuid, module: 'kotoba' });
      next.registry.passages.push({ passageId, sourceJaSha256: 'f'.repeat(64) });
      next.catalog.push({
        ...next.catalog[0],
        ...task,
        module: 'kotoba',
        contentRevision: 'f'.repeat(64),
        factoryGenerated: true,
      });
      return next;
    };
    const one = grow(small, 1),
      two = grow(one, 2),
      who = { learner: 'test-shared', environment: 'test-shared', installation: 'test-bunki' },
      notes = () => {
        const kept = new Map();
        return {
          kept,
          getItem: (key) => kept.get(key) ?? null,
          setItem: (key, value) => kept.set(key, value),
          removeItem: (key) => kept.delete(key),
        };
      },
      open = async (storage, content, note) => {
        const history = createContentHistory({ content, identity: who, storage: note }),
          adapter = await createBunkiStudyAdapter({
            content,
            storage,
            identity: { ...who, mode: 'open' },
            now: () => NOW,
            readPreviousRegistry: history.readPreviousRegistry,
          });
        history.record();
        return Object.keys((await adapter.store.readState()).projection.tasks).sort();
      },
      held = (content) => content.registry.tasks.map((task) => task.taskKey).sort();
    // lost: the first delivery was noted, then the note was cleared before the second
    const lost = notes(),
      a = (await fixture()).storage;
    expect(await open(a, one, lost)).toEqual(held(one));
    expect(lost.kept.size).toBe(1);
    lost.kept.clear();
    expect(await open(a, two, lost)).toEqual(held(two));
    // blocked: no storage for notes at all, across two deliveries
    const b = (await fixture()).storage;
    expect(await open(b, one, null)).toEqual(held(one));
    expect(await open(b, two, null)).toEqual(held(two));
    // unreadable: a note in another format
    const c = (await fixture()).storage;
    expect(await open(c, one, null)).toEqual(held(one));
    expect(
      await open(c, two, { getItem: () => '{"format":"other"}', setItem() {}, removeItem() {} }),
    ).toEqual(held(two));
    // ahead: the note names a card this record does not hold (another record noted it under the same key)
    const ahead = notes();
    await open((await fixture()).storage, one, ahead);
    expect(await open((await fixture()).storage, two, ahead)).toEqual(held(two));
  });
});

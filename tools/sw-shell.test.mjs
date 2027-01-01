/**
 * 回廊's service worker shell (review findings F49, F51; standard amendment A22).
 *
 * The deck player imports vendor/ts-fsrs.mjs and fetches data/fsrs-pin.json at
 * load, so both must be in the install-time SHELL: a first visit followed by
 * going offline (a home-screen install) must still open a deck. Since the
 * consolidation fold (A51) the cache is one generation per release stamp,
 * scoped to the worker's own scope (`kairo:<scope>:<version>`); activation
 * deletes only this installation's older generations, never another app's
 * cache or another installation's on the same origin. Every SHELL path must
 * exist and be a required release asset (scripts/corridor-assets.mjs), or a
 * stamped install rejects and the worker never installs.
 *
 * Bundled fonts are not part of the install (owner ruling R5-19): each is
 * cached on first request, and a background fill after activation reuses
 * digest-matching entries from the previous generation before the network.
 * Activation keeps an older generation's fonts until the fill has copied or
 * rejected each one, and a stopped worker resumes the fill on its next fetch
 * (owner ruling R5-32).
 */
/* global Buffer, Headers, Response, TextDecoder, TextEncoder, setTimeout */
import { createHash, webcrypto } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import vm from 'node:vm';

import { describe, expect, it } from 'vitest';

import {
  CORRIDOR_REQUIRED_ROOTS,
  CORRIDOR_SOURCE_ONLY_ASSETS,
  corridorAssetFiles,
} from '../scripts/corridor-assets.mjs';
import { eagerBootClosure } from '../prototypes/corridor/tools/offline-boot-closure.mjs';

const CORRIDOR = resolve(dirname(fileURLToPath(import.meta.url)), '../prototypes/corridor');
const SW = readFileSync(resolve(CORRIDOR, 'sw.js'), 'utf8');
const SCOPE = 'https://example.test/app/';

/** the SHELL array as written in sw.js */
function shellPaths(text) {
  const body = text.match(/const SHELL = \[([\s\S]*?)\];/);
  if (!body) throw new Error('sw.js: no SHELL array');
  return [...body[1].matchAll(/^\s*'([^']+)',/gm)].map((m) => m[1]);
}

/** a path array as written in sw.js */
function listPaths(text, name) {
  const body = text.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
  if (!body) throw new Error(`sw.js: no ${name} array`);
  return [...body[1].matchAll(/^\s*'([^']+)',/gm)].map((m) => m[1]);
}

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const FONT_A = 'fonts/a.woff2';
const FONT_B = 'fonts/b.woff2';
const SHARED_FONT = 'vendor/shared-study-engine/client/app/fonts/test.woff2';
const SHARED_DATA = 'data/shared-study/grammar.json';
const SHARED_MODULE = 'vendor/shared-study-engine/client/app/app.mjs';

/** a stamped release sw.js accepts: its boot core plus two fonts, with synthetic bodies */
function buildRelease(extra = []) {
  const paths = new Set([
    ...shellPaths(SW).filter((path) => path !== '.'),
    ...listPaths(SW, 'BOOT_DATA'),
    ...listPaths(SW, 'GUIDED_ROOM'),
    ...listPaths(SW, 'SPEAK_ROOM'),
    FONT_A,
    FONT_B,
    SHARED_FONT,
    SHARED_DATA,
    SHARED_MODULE,
    ...extra,
  ]);
  const bodies = new Map([...paths].map((path) => [path, Buffer.from(`body of ${path}`)]));
  const inputs = [...paths, 'sw.js']
    .map((path) => ({ path, sha256: path === 'sw.js' ? sha(SW) : sha(bodies.get(path)) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const version = sha(JSON.stringify(inputs));
  const source = `self.KAIRO_ASSET_VERSION = "${version}";\n${SW}`;
  bodies.set('404.html', bodies.get('index.html'));
  bodies.set('sw.js', Buffer.from(source));
  const files = [...bodies].map(([path, bytes]) => ({
    path,
    bytes: bytes.byteLength,
    sha256: sha(bytes),
  }));
  bodies.set(
    'build-identity.json',
    Buffer.from(
      JSON.stringify({
        schemaVersion: 1,
        product: 'KAIRO',
        sourceAssetSha256: version,
        artifactSha256: sha(JSON.stringify(files)),
        files,
      }),
    ),
  );
  return { source, bodies, cacheName: `kairo:${SCOPE}:kairo-${version}` };
}

async function until(check) {
  for (let turn = 0; turn < 400; turn += 1) {
    if (await check()) return;
    await new Promise((done) => setTimeout(done, 5));
  }
  throw new Error('condition never held');
}

/** run sw.js with fake caches and a fake network; return its handlers and what it cached,
 *  fetched and deleted. `existing` names caches already present, or maps them to entries.
 *  `stores` hands a second worker instance the first one's CacheStorage; `beforePut` may
 *  return a promise a cache write waits on. */
function loadWorker(
  existing,
  { source = SW, network, stores: shared, beforePut, afterKeys, scope = SCOPE, windows } = {},
) {
  const handlers = {};
  const record = {
    added: null,
    deleted: [],
    fetched: [],
    fetchDetails: [],
    puts: [],
    worker: [],
  };
  const stores =
    shared ??
    new Map(
      (Array.isArray(existing) ? existing.map((name) => [name, {}]) : Object.entries(existing)).map(
        ([name, entries]) => [
          name,
          new Map(
            Object.entries(entries).map(([path, body]) => [scope + path, new Response(body)]),
          ),
        ],
      ),
    );
  const handle = (name, store) => ({
    addAll: async (requests) => {
      record.added = requests.map((request) => request.url);
    },
    match: async (key) => store.get(key.url ?? key)?.clone(),
    put: async (key, response) => {
      const path = (key.url ?? key).slice(scope.length);
      await beforePut?.(name, path);
      record.puts.push(`${name} ${path}`);
      store.set(key.url ?? key, response);
    },
    keys: async () => [...store.keys()].map((url) => ({ url })),
    delete: async (key) => store.delete(key.url ?? key),
  });
  vm.runInNewContext(source, {
    self: {
      addEventListener: (name, fn) => {
        handlers[name] = fn;
      },
      skipWaiting: async () => {
        record.worker.push('skipWaiting');
      },
      clients: {
        claim: async () => {
          record.worker.push('claim');
        },
        // Only a test that names its windows gets a window list; the others keep none.
        ...(windows && {
          matchAll: async () =>
            windows.map((url) => ({
              url,
              navigate: async (to) => {
                record.worker.push(`navigate ${to}`);
              },
            })),
        }),
      },
      location: { origin: new URL(scope).origin },
      registration: {
        scope: scope,
        unregister: async () => {
          record.worker.push('unregister');
          return true;
        },
      },
    },
    URL,
    Response,
    Headers,
    TextEncoder,
    TextDecoder,
    Uint8Array,
    crypto: webcrypto,
    fetch: async (request, init) => {
      const url = typeof request === 'string' ? request : request.url;
      const path = decodeURIComponent(url.slice(scope.length));
      const cache = init?.cache ?? request?.cache ?? 'default';
      const headers = new Headers(init?.headers ?? request?.headers ?? undefined);
      record.fetched.push(path);
      record.fetchDetails.push({ path, url, cache, headers });
      if (!network) throw new TypeError('network unavailable');
      return network(path, { request, init, cache, headers, url });
    },
    Request: class {
      constructor(url, init = {}) {
        this.url = typeof url === 'string' ? url : url.url;
        this.headers = new Headers(
          init.headers ?? (typeof url === 'string' ? undefined : url.headers),
        );
        this.cache = init.cache ?? (typeof url === 'string' ? 'default' : (url.cache ?? 'default'));
      }
    },
    caches: {
      match: async (key, { cacheName } = {}) => {
        if (cacheName !== undefined)
          return stores
            .get(cacheName)
            ?.get(key.url ?? key)
            ?.clone();
        for (const store of stores.values()) {
          const response = store.get(key.url ?? key);
          if (response) return response.clone();
        }
      },
      open: async (name) => {
        if (!stores.has(name)) stores.set(name, new Map());
        return handle(name, stores.get(name));
      },
      keys: async () => {
        const names = [...stores.keys()];
        afterKeys?.(stores);
        return names;
      },
      delete: async (key) => {
        record.deleted.push(key);
        return stores.delete(key);
      },
    },
  });
  const run = async (name) => {
    let pending;
    handlers[name]({ waitUntil: (p) => (pending = p) });
    await pending;
  };
  const dispatch = (path, headers) => {
    let answered;
    const holds = [];
    const req = { method: 'GET', url: scope + path, mode: 'no-cors' };
    if (headers && typeof headers === 'object') req.headers = new Headers(headers);
    handlers.fetch({
      request: req,
      respondWith: (p) => (answered = p),
      waitUntil: (p) => holds.push(p),
    });
    return { answered, held: Promise.all(holds) };
  };
  const request = async (path, headers) => {
    const { answered, held } = dispatch(path, headers);
    const response = await answered;
    await held;
    return response;
  };
  const stored = async (cacheName, path) => {
    const hit = stores.get(cacheName)?.get(scope + path);
    return hit ? Buffer.from(await hit.clone().arrayBuffer()).toString() : undefined;
  };
  return { run, dispatch, request, stored, record, stores, handlers };
}

describe('sw.js shell', () => {
  const shell = shellPaths(SW);

  it('precaches the deck player with its scheduler and its pin', () => {
    for (const path of [
      'decks/player/mount.js',
      'decks/player/engine.js',
      'decks/player/quick-answer.js',
      'vendor/shared-study-engine/client/vendor/ts-fsrs.mjs',
      'vendor/shared-study-engine/client/vendor/srs-core.mjs',
      'modules/srs-days.mjs',
      'modules/study-day.mjs',
      'modules/app-update.mjs',
      'modules/srs-ui-copy.mjs',
      'data/fsrs-pin.json',
    ]) {
      expect(shell, path).toContain(path);
    }
  });

  it('installs the six room stylesheets, each a required release asset', async () => {
    const rooms = ['today', 'read', 'learn', 'words', 'me', 'cards'].map(
      (room) => `rooms/${room}.css`,
    );
    const { run, record } = loadWorker([]);
    await run('install');
    for (const room of rooms) expect(record.added, room).toContain(new URL(room, SCOPE).href);
    for (const room of rooms) expect(CORRIDOR_REQUIRED_ROOTS).toContain(room);
  });

  it('lists only files that exist under prototypes/corridor/', () => {
    const missing = shell.filter((path) => path !== '.' && !existsSync(resolve(CORRIDOR, path)));
    expect(missing).toEqual([]);
  });

  it('every SHELL path ships in the release (a stamped install verifies each against the manifest)', () => {
    const outside = shell.filter(
      (path) =>
        path !== '.' &&
        !CORRIDOR_REQUIRED_ROOTS.some((root) => path === root || path.startsWith(`${root}/`)),
    );
    expect(outside).toEqual([]);
  });

  it('precaches the full static eager boot closure of index.html scripts (cold offline launch)', async () => {
    const html = readFileSync(resolve(CORRIDOR, 'index.html'), 'utf8');
    const scriptRoots = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gu)].map((match) =>
      match[1].replace(/^\.\//u, ''),
    );
    expect(scriptRoots).toContain('corridor.js');
    // The app imports the art entry on every boot. Its individual pictures stay lazy.
    const closure = await eagerBootClosure(CORRIDOR, [...scriptRoots, 'modules/art-entry.mjs']);
    const precached = new Set([...shell, ...listPaths(SW, 'BOOT_DATA')]);
    const missing = closure.filter((path) => !precached.has(path));
    expect(missing).toEqual([]);
  });

  it('precaches the deck player’s host adapter but not the decks’ tokens files (A52)', () => {
    expect(shell).toContain('decks/player/host.js');
    for (const path of ['decks/kotoba-mine/tokens.json', 'decks/kotoba-mcd/tokens.json']) {
      expect(shell, path).not.toContain(path);
    }
  });

  it('one version scheme: the release stamp, with a single development fallback', () => {
    expect(SW.match(/const DEVELOPMENT_VERSION = '([^']+)'/)?.[1]).toMatch(/^kairo-/);
    expect(SW).toContain('const VERSION = assetVersion === undefined ? DEVELOPMENT_VERSION');
    expect(SW.match(/const VERSION = '/g)).toBeNull();
  });

  it('unstamped install caches SHELL without any font, with the network down; activate deletes only this scope’s older generations', async () => {
    const version = SW.match(/const DEVELOPMENT_VERSION = '([^']+)'/)?.[1];
    const prefix = `kairo:${SCOPE}:`;
    const older = `${prefix}kairo-v8-dev`;
    const elsewhere = 'kairo:https://example.test/other/:kairo-v8-dev';
    const { run, record } = loadWorker([
      older,
      `${prefix}${version}`,
      elsewhere,
      'kairo-v17-merge-main',
      'other-app-v1',
    ]);
    await run('install');
    for (const path of shell) expect(record.added, path).toContain(new URL(path, SCOPE).href);
    expect(record.added.filter((url) => url.startsWith(`${SCOPE}fonts/`))).toEqual([]);
    expect(record.fetched).toEqual([]);
    await run('activate');
    expect(record.deleted).toEqual([older]);
  });

  it('installs the N2, N1, specialist and own-words decks, leaving tokens for first use (A52)', async () => {
    const { run, record } = loadWorker([]);
    await run('install');
    for (const id of ['n2', 'n1', 'senmon', 'kotoba-master']) {
      expect(record.added).toContain(new URL(`decks/${id}/deck.json`, SCOPE).href);
      expect(record.added).not.toContain(new URL(`decks/${id}/tokens.json`, SCOPE).href);
    }
    expect(record.added).not.toContain(new URL('decks/n2n1-sample/deck.json', SCOPE).href);
  });
});

/**
 * Source kept in the tree that the release leaves out (scripts/corridor-assets.mjs). Two halves, held together:
 * the files stay in source, and neither the assembled release nor the worker's lists name them. The six lens
 * plates are the only tracked copies of that art, so they are held byte for byte.
 */
describe('source kept out of the release', () => {
  const LENS_ART = {
    'lens/art/r5-avenue.depth.png':
      '3fb82b95b29a89c399137b9f8376b69f1751e7f2799f6f115d243712a5706f8a',
    'lens/art/r5-avenue.jpg': '8163e091d0f26a1d99f87653d80537d2276a3cd94a38e49b6b4ad0c9e6c47644',
    'lens/art/r5-towers.depth.png':
      '5dfbfc286c6b8f2b1cbcce6b84ab819cf1444719c7d5949d3b504d4722623e2b',
    'lens/art/r5-towers.jpg': '8d9b733cdf92ce431fe27ffcd5c110a41196de8d70e8c425b81c49309f075662',
    'lens/art/r5-unravel.depth.png':
      '85394abc10c6e0ab21ecb2e59a4fb93ac46d47720cf3d97fd13eda7ab850f972',
    'lens/art/r5-unravel.jpg': '4a6a582fac3ec1f8bc04c57642eef485ec583a6930b188b0f892290dc1975925',
  };
  const LENS_CODE = ['lens/lens.css', 'lens/lens.mjs', 'lens/plate.mjs'];
  const listed = corridorAssetFiles(CORRIDOR).map((file) =>
    relative(CORRIDOR, file).split(sep).join('/'),
  );
  const assembled = new Set(listed);
  const workerPaths = new Set([...SW.matchAll(/^\s*'([^']+)',/gm)].map((m) => m[1]));

  it('the lens stays in source, its six plates byte for byte, and is not assembled or cached', () => {
    for (const [path, digest] of Object.entries(LENS_ART)) {
      expect(sha(readFileSync(resolve(CORRIDOR, path))), path).toBe(digest);
    }
    for (const path of LENS_CODE) expect(existsSync(resolve(CORRIDOR, path)), path).toBe(true);
    expect(CORRIDOR_REQUIRED_ROOTS).not.toContain('lens');
    expect([...assembled].filter((path) => path.startsWith('lens/'))).toEqual([]);
    expect([...workerPaths].filter((path) => path.startsWith('lens/'))).toEqual([]);
  });

  it('the module-graph checker and its ratchet stay in source and are not assembled or cached', () => {
    expect([...CORRIDOR_SOURCE_ONLY_ASSETS]).toEqual([
      'modules/seams-cycle-ratchet.json',
      'modules/verify-seams.mjs',
    ]);
    for (const path of CORRIDOR_SOURCE_ONLY_ASSETS) {
      expect(existsSync(resolve(CORRIDOR, path)), path).toBe(true);
      expect(assembled.has(path), path).toBe(false);
      expect(workerPaths.has(path), path).toBe(false);
    }
    // the rest of modules/ still ships: the exclusion names two files, not the folder
    expect(assembled.has('modules/srs-ui-copy.mjs')).toBe(true);
  });

  it('every file of the release is listed once: a folder brings its own files (scripts/build-corridor-site.mjs refuses a second)', () => {
    expect(listed.filter((path, at) => listed.indexOf(path) !== at)).toEqual([]);
    // and what the worker keeps of a room is in the release, its styles too
    const ofRooms = [...workerPaths].filter((path) => path.startsWith('modules/rooms/'));
    expect(ofRooms).toContain('modules/rooms/films/films.css');
    expect(ofRooms.filter((path) => !assembled.has(path))).toEqual([]);
  });

  it('"Step inside" still has its page: the Living World it opens is assembled', () => {
    expect(CORRIDOR_REQUIRED_ROOTS).toContain('living-world');
    expect(assembled.has('living-world/lw-modal.mjs')).toBe(true);
    expect(readFileSync(resolve(CORRIDOR, 'corridor.js'), 'utf8')).toContain(
      "import('./living-world/lw-modal.mjs')",
    );
  });
});

describe('sw.js bundled fonts (R5-19)', () => {
  const release = buildRelease();
  const { source, bodies, cacheName } = release;
  const serve =
    (down = () => false) =>
    (path) => {
      if (down(path)) throw new TypeError('font request failed');
      return bodies.has(path) ? new Response(bodies.get(path)) : new Response('', { status: 404 });
    };
  const isFont = (path) => path.startsWith('fonts/');

  it('shared study content and fonts are lazy verified assets, never an install or background prerequisite', async () => {
    const shared = [SHARED_FONT, SHARED_DATA, SHARED_MODULE];
    let unavailable = true;
    const { run, request, stored, record } = loadWorker([], {
      source,
      network: serve((path) => unavailable && shared.includes(path)),
    });
    await run('install');
    await run('activate');
    await until(() => [FONT_A, FONT_B].every((path) => record.fetched.includes(path)));
    expect(record.fetched.filter((path) => shared.includes(path))).toEqual([]);
    for (const path of shared) expect(await stored(cacheName, path)).toBeUndefined();
    unavailable = false;
    for (const path of shared) {
      expect((await request(path)).status).toBe(200);
      expect(await stored(cacheName, path)).toBe(bodies.get(path).toString());
    }
    unavailable = true;
    for (const path of shared) expect((await request(path)).status).toBe(200);
  });

  it('stamped install succeeds and caches the boot core when every font request fails', async () => {
    const { run, stored, record, stores } = loadWorker([], { source, network: serve(isFont) });
    await run('install');
    const core = [
      ...shellPaths(SW).filter((path) => path !== '.'),
      ...listPaths(SW, 'BOOT_DATA'),
      ...listPaths(SW, 'GUIDED_ROOM'),
      ...listPaths(SW, 'SPEAK_ROOM'),
      'build-identity.json',
      'sw.js',
    ];
    for (const path of core)
      expect(await stored(cacheName, path), path).toBe(bodies.get(path).toString());
    expect([...stores.get(cacheName).keys()].filter((url) => url.includes('/fonts/'))).toEqual([]);
    expect(record.fetched.filter(isFont)).toEqual([]);
  });

  it('a font the background fill could not get is cached on its first request', async () => {
    let down = true;
    const { run, request, stored, record } = loadWorker([], {
      source,
      network: serve((path) => down && isFont(path)),
    });
    await run('install');
    await run('activate');
    await until(() => [FONT_A, FONT_B].every((path) => record.fetched.includes(path)));
    expect(await stored(cacheName, FONT_A)).toBeUndefined();
    down = false;
    const before = record.fetched.filter((path) => path === FONT_A).length;
    const answered = await request(FONT_A);
    expect(answered.status).toBe(200);
    expect(Buffer.from(await answered.arrayBuffer()).toString()).toBe(
      bodies.get(FONT_A).toString(),
    );
    expect(await stored(cacheName, FONT_A)).toBe(bodies.get(FONT_A).toString());
    expect((await request(FONT_A)).status).toBe(200);
    expect(record.fetched.filter((path) => path === FONT_A).length).toBe(before + 1);
    expect(await stored(cacheName, FONT_B)).toBeUndefined();
  });

  it('activation resolves while a font fails in the background fill, and the others are still filled', async () => {
    const { run, stored, record } = loadWorker([], {
      source,
      network: serve((path) => path === FONT_A),
    });
    await run('install');
    await expect(run('activate')).resolves.toBeUndefined();
    await until(async () => (await stored(cacheName, FONT_B)) !== undefined);
    await until(() => record.fetched.includes(FONT_A));
    expect(await stored(cacheName, FONT_B)).toBe(bodies.get(FONT_B).toString());
    expect(await stored(cacheName, FONT_A)).toBeUndefined();
  });

  it('reuses a digest-matching font from the previous generation without the network, and refetches a mismatching one', async () => {
    const previous = `kairo:${SCOPE}:kairo-previous`;
    const { run, stored, record } = loadWorker(
      { [previous]: { [FONT_A]: bodies.get(FONT_A), [FONT_B]: Buffer.from('another release') } },
      { source, network: serve() },
    );
    await run('install');
    await run('activate');
    await until(async () => (await stored(cacheName, FONT_B)) !== undefined);
    expect(record.deleted).toEqual([previous]);
    expect(await stored(cacheName, FONT_A)).toBe(bodies.get(FONT_A).toString());
    expect(await stored(cacheName, FONT_B)).toBe(bodies.get(FONT_B).toString());
    expect(record.fetched).not.toContain(FONT_A);
    expect(record.fetched.filter((path) => path === FONT_B).length).toBe(1);
  });

  const previous = `kairo:${SCOPE}:kairo-previous`;
  const never = new Promise(() => {});
  const text = (path) => bodies.get(path).toString();

  it('activation drops an older generation’s boot assets and keeps its fonts until each is copied (R5-32)', async () => {
    let open;
    const copying = new Promise((done) => (open = done));
    const bootOnly = `kairo:${SCOPE}:kairo-boot-only`;
    const { run, stored, record, stores } = loadWorker(
      {
        [previous]: {
          'index.html': 'stale shell',
          'data/manifest.json': 'stale data',
          [FONT_A]: bodies.get(FONT_A),
          [FONT_B]: bodies.get(FONT_B),
        },
        [bootOnly]: { 'index.html': 'stale shell' },
      },
      {
        source,
        network: serve(),
        beforePut: (name, path) => (name === cacheName && isFont(path) ? copying : undefined),
      },
    );
    await run('install');
    await run('activate');
    expect([...stores.get(previous).keys()]).toEqual([SCOPE + FONT_A, SCOPE + FONT_B]);
    expect(record.deleted).toEqual([bootOnly]);
    expect(await stored(cacheName, FONT_A)).toBeUndefined();
    open();
    await until(() => !stores.has(previous));
    expect(await stored(cacheName, FONT_A)).toBe(text(FONT_A));
    expect(await stored(cacheName, FONT_B)).toBe(text(FONT_B));
    expect(record.fetched.filter(isFont)).toEqual([]);
  });

  it('a fill cut short by a worker stop resumes on the next fetch and copies the rest without the network (R5-32)', async () => {
    const first = loadWorker(
      { [previous]: { [FONT_A]: bodies.get(FONT_A), [FONT_B]: bodies.get(FONT_B) } },
      {
        source,
        network: serve(),
        beforePut: (name, path) => (name === cacheName && path === FONT_B ? never : undefined),
      },
    );
    await first.run('install');
    await first.run('activate');
    await until(() => !first.stores.get(previous).has(SCOPE + FONT_A));
    expect(await first.stored(cacheName, FONT_A)).toBe(text(FONT_A));
    expect(await first.stored(cacheName, FONT_B)).toBeUndefined();
    expect([...first.stores.get(previous).keys()]).toEqual([SCOPE + FONT_B]);
    const second = loadWorker([], { source, stores: first.stores });
    expect((await second.request('index.html')).status).toBe(200);
    expect(await second.stored(cacheName, FONT_B)).toBe(text(FONT_B));
    expect(second.stores.has(previous)).toBe(false);
    expect(second.record.fetched).toEqual([]);
  });

  it('a font that mismatches in the older cache and fails on the network rejects neither activation nor a response, and the rest is filled (R5-32)', async () => {
    const { run, request, stored, record, stores } = loadWorker(
      { [previous]: { [FONT_A]: Buffer.from('another release'), [FONT_B]: bodies.get(FONT_B) } },
      { source, network: serve((path) => path === FONT_A) },
    );
    await run('install');
    await expect(run('activate')).resolves.toBeUndefined();
    expect((await request('index.html')).status).toBe(200);
    expect(await stored(cacheName, FONT_B)).toBe(text(FONT_B));
    expect(await stored(cacheName, FONT_A)).toBeUndefined();
    expect(stores.has(previous)).toBe(false);
    expect(record.fetched.filter(isFont)).toEqual([FONT_A]);
    expect((await request(FONT_A)).status).toBe(503);
  });

  it('triggers arriving during a fill join it: each font is fetched and stored once, and no response waits for the fill (R5-32)', async () => {
    let open;
    const gate = new Promise((done) => (open = done));
    const up = serve();
    const { run, dispatch, record } = loadWorker([], {
      source,
      network: async (path) => {
        if (isFont(path)) await gate;
        return up(path);
      },
    });
    await run('install');
    await run('activate');
    const triggers = ['index.html', 'corridor.css', 'index.html'].map(dispatch);
    for (const { answered } of triggers) expect((await answered).status).toBe(200);
    open();
    await Promise.all(triggers.map(({ held }) => held));
    for (const font of [FONT_A, FONT_B]) {
      expect(record.fetched.filter((path) => path === font).length, font).toBe(1);
      expect(record.puts.filter((put) => put === `${cacheName} ${font}`).length, font).toBe(1);
    }
  });

  it('a requested font is served from a preserved older cache before any network request (R5-32)', async () => {
    const first = loadWorker(
      { [previous]: { [FONT_A]: bodies.get(FONT_A) } },
      {
        source,
        network: serve(),
        beforePut: (name, path) => (name === cacheName && isFont(path) ? never : undefined),
      },
    );
    await first.run('install');
    await first.run('activate');
    const second = loadWorker([], { source, network: serve(), stores: first.stores });
    const { answered, held } = second.dispatch(FONT_A);
    const response = await answered;
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer()).toString()).toBe(text(FONT_A));
    expect(second.record.fetched).toEqual([]);
    await held;
    expect(await second.stored(cacheName, FONT_A)).toBe(text(FONT_A));
    expect(second.record.fetched).not.toContain(FONT_A);

    // A fill can finish draining the previous generation between keys() and
    // the lookup. Never revive the name or use a neighboring scope's copy.
    const neighbor = 'neighbor-reader-v1';
    const fonts = { [FONT_A]: bodies.get(FONT_A) };
    let retire = false;
    const racing = loadWorker(
      { [previous]: fonts, [neighbor]: fonts },
      {
        source,
        network: serve(),
        afterKeys(stores) {
          if (!retire) return;
          retire = false;
          stores.delete(previous);
        },
      },
    );
    await racing.run('install');
    retire = true;
    expect(await (await racing.request(FONT_A)).text()).toBe(text(FONT_A));
    expect(racing.stores.has(previous)).toBe(false);
    expect(await racing.stored(neighbor, FONT_A)).toBe(text(FONT_A));
    expect(racing.record.fetched.filter((path) => path === FONT_A)).toEqual([FONT_A]);
  });
});

describe('sw.js sharded v2 dictionary offline-ready staging (PR-5.5)', () => {
  it('derives inventory solely from authenticated manifest, rejects caller inventory/conflicts, survives SW restart across PRUNE & client-scoped fetch, and withdraws on unrequested shard eviction', async () => {
    const core = Buffer.from('core-gz-bytes');
    const shard0 = Buffer.from('shard-0-gz-bytes');
    const shard1 = Buffer.from('shard-1-gz-bytes');
    const coreChunks = [
      {
        id: 'c-00',
        kind: 'kanji',
        path: 'core/c-00.json.gz',
        gzipBytes: core.length,
        gzipSha256: sha(core),
        jsonBytes: 64,
        jsonSha256: 'a'.repeat(64),
        count: 1,
        reviewedCount: 0,
      },
    ];
    const shards = [
      {
        id: 'p-000',
        path: 'shards/p-000.json.gz',
        gzipBytes: shard0.length,
        gzipSha256: sha(shard0),
        jsonBytes: 128,
        jsonSha256: 'b'.repeat(64),
        passageCount: 1,
        firstKey: 'a',
        lastKey: 'b',
      },
      {
        id: 'p-001',
        path: 'shards/p-001.json.gz',
        gzipBytes: shard1.length,
        gzipSha256: sha(shard1),
        jsonBytes: 128,
        jsonSha256: 'c'.repeat(64),
        passageCount: 1,
        firstKey: 'c',
        lastKey: 'd',
      },
    ];
    const contentHash = sha(
      Buffer.from(
        JSON.stringify({
          format: 'nsrs-offline-dictionary/v2-sharded',
          version: 2,
          core: { chunks: coreChunks },
          shards,
        }),
      ),
    );
    const manifestObj = {
      format: 'nsrs-offline-dictionary/v2-sharded',
      version: 2,
      maxShardJsonBytes: 1500000,
      contentHash,
      core: { chunks: coreChunks },
      shards,
    };
    const manifestBytes = Buffer.from(JSON.stringify(manifestObj));
    const files = new Map([
      ['data/shared-study/dictionary-v2/manifest.json', manifestBytes],
      ['data/shared-study/dictionary-v2/core/c-00.json.gz', core],
      ['data/shared-study/dictionary-v2/shards/p-000.json.gz', shard0],
      ['data/shared-study/dictionary-v2/shards/p-001.json.gz', shard1],
    ]);
    let online = true;
    let failShard1Once = true;
    const broadcasts = [];
    const liveClients = [
      { id: 'client-tab-a', postMessage: (m) => broadcasts.push(m) },
      { id: 'client-tab-b', postMessage: (m) => broadcasts.push(m) },
    ];
    const bootWorker = (sharedStores) => {
      const w = loadWorker([], {
        stores: sharedStores,
        network: (path) => {
          if (!online) throw new TypeError('offline');
          if (path.endsWith('p-001.json.gz') && failShard1Once) {
            failShard1Once = false;
            throw new TypeError('interrupted');
          }
          return files.has(path)
            ? new Response(files.get(path))
            : new Response('', { status: 404 });
        },
      });
      // Wire client list for PRUNE and withdrawal broadcast checks
      const origHandlers = w.handlers;
      const send = (data, clientId = 'client-tab-a') =>
        new Promise((resolveMsg) => {
          origHandlers.message({
            data,
            source: { id: clientId },
            ports: [{ postMessage: resolveMsg }],
            waitUntil: () => {},
          });
        });
      const fetchAs = async (path, clientId = 'client-tab-a') => {
        let answered;
        const holds = [];
        origHandlers.fetch({
          clientId,
          request: { method: 'GET', url: SCOPE + path, mode: 'no-cors' },
          respondWith: (p) => (answered = p),
          waitUntil: (p) => holds.push(p),
        });
        const resp = await answered;
        await Promise.all(holds);
        return resp;
      };
      return { ...w, send, fetchAs };
    };

    // Custom boot with clients.matchAll so restart durability + PRUNE + broadcast are tested cleanly
    const makeManagedWorker = (
      sharedStores,
      {
        failControlWrite = () => false,
        onControlPut = null,
        onFetch = null,
        clientsOverride = null,
      } = {},
    ) => {
      const handlers = {};
      const stores = sharedStores ?? new Map();
      const handle = (name, store) => ({
        addAll: async () => {},
        match: async (key) => store.get(key.url ?? key)?.clone(),
        put: async (key, response) => {
          if (name.startsWith('kairo-dict-control-v2:')) {
            if (onControlPut) await onControlPut(key, response);
            if (failControlWrite()) throw new Error('quota-exceeded');
          }
          store.set(key.url ?? key, response.clone());
        },
        keys: async () => [...store.keys()].map((url) => ({ url })),
        delete: async (key) => store.delete(key.url ?? key),
      });
      vm.runInNewContext(SW, {
        self: {
          addEventListener: (name, fn) => (handlers[name] = fn),
          skipWaiting: async () => {},
          clients: {
            claim: async () => {},
            matchAll: async () => clientsOverride ?? liveClients,
          },
          location: { origin: 'https://example.test' },
          registration: { scope: SCOPE },
        },
        URL,
        Response,
        Headers,
        TextEncoder,
        TextDecoder,
        Uint8Array,
        structuredClone: globalThis.structuredClone,
        crypto: webcrypto,
        fetch: async (request) => {
          const path = decodeURIComponent((request.url ?? request).slice(SCOPE.length));
          if (onFetch) await onFetch(path);
          if (!online) throw new TypeError('offline');
          if (path.endsWith('p-001.json.gz') && failShard1Once) {
            failShard1Once = false;
            throw new TypeError('interrupted');
          }
          return files.has(path)
            ? new Response(files.get(path))
            : new Response('', { status: 404 });
        },
        Request: class {
          constructor(url) {
            this.url = url;
          }
        },
        caches: {
          open: async (name) => {
            if (!stores.has(name)) stores.set(name, new Map());
            return handle(name, stores.get(name));
          },
          keys: async () => [...stores.keys()],
          delete: async (name) => stores.delete(name),
        },
      });
      const send = (data, clientId = 'client-tab-a') =>
        new Promise((resolveMsg) => {
          handlers.message({
            data,
            source: { id: clientId },
            ports: [{ postMessage: resolveMsg }],
            waitUntil: () => {},
          });
        });
      const fetchAs = async (path, clientId = 'client-tab-a') => {
        let answered;
        const holds = [];
        handlers.fetch({
          clientId,
          request: { method: 'GET', url: SCOPE + path, mode: 'no-cors' },
          respondWith: (p) => (answered = p),
          waitUntil: (p) => holds.push(p),
        });
        const resp = await answered;
        await Promise.all(holds);
        return resp;
      };
      return { stores, send, fetchAs };
    };
    void bootWorker;

    let worker = makeManagedWorker();

    // 1. Caller-supplied manifest/shards inventory MUST be rejected
    const badInventory = await worker.send({
      type: 'nsrs-offline-dict/v2',
      action: 'STAGE',
      buildId: 'build-v2-alpha',
      base: 'data/shared-study/dictionary-v2/',
      manifestPath: 'manifest.json',
      manifestSha256: sha(manifestBytes),
      manifestBytes: manifestBytes.length,
      manifest: manifestObj,
    });
    expect(badInventory.ok).toBe(false);
    expect(badInventory.error).toMatch(/caller-inventory-forbidden/);

    // 2. Authenticated STAGE (zero caller inventory) interrupted on shard 1, then resumed
    const stagePayload = {
      type: 'nsrs-offline-dict/v2',
      action: 'STAGE',
      buildId: 'build-v2-alpha',
      base: 'data/shared-study/dictionary-v2/',
      manifestPath: 'manifest.json',
      manifestSha256: sha(manifestBytes),
      manifestBytes: manifestBytes.length,
    };
    const first = await worker.send(stagePayload);
    expect(first.offlineReady).toBe(false);
    expect(first.verifiedCount).toBe(3);
    expect([...first.missing]).toEqual(['shards/p-001.json.gz']);

    const broadcastsBeforeResume = broadcasts.length;
    const resumed = await worker.send(stagePayload);
    expect(resumed.offlineReady).toBe(true);
    expect(resumed.reusedCount).toBe(3);
    expect(resumed.fetchedCount).toBe(1);
    // Item 6: completing STAGE with offlineReady=true broadcasts OFFLINE_READY so slow clients reconcile live
    expect(
      broadcasts
        .slice(broadcastsBeforeResume)
        .some(
          (m) =>
            m.event === 'OFFLINE_READY' &&
            m.buildId === 'build-v2-alpha' &&
            m.offlineReady === true,
        ),
    ).toBe(true);

    // 3. Conflicting manifestSha256 for the same buildId MUST fail closed
    const conflict = await worker.send({ ...stagePayload, manifestSha256: 'f'.repeat(64) });
    expect(conflict.ok).toBe(false);
    expect(conflict.error).toMatch(/build-id-conflict/);

    // 3b. Item 4 (R3) + Item 3 (R4): Fresh frame opening newer build V2 online MUST receive V2 manifest from network,
    // NOT stale V1 manifest, and unstamped SW MUST NEVER cache dictionary-v2/* in generic shell cache or fall back to it offline!
    const v2ManifestBytes = Buffer.from(JSON.stringify({ ...manifestObj, releaseTag: 'v2-fresh' }));
    files.set('data/shared-study/dictionary-v2/manifest.json', v2ManifestBytes);
    await worker.send(
      { type: 'nsrs-offline-dict/v2', action: 'PIN_TAB', buildId: 'build-v2-newer' },
      'client-tab-b',
    );
    const freshV2Resp = await worker.fetchAs(
      'data/shared-study/dictionary-v2/manifest.json',
      'client-tab-b',
    );
    expect(freshV2Resp.status).toBe(200);
    expect(Buffer.from(await freshV2Resp.arrayBuffer()).equals(v2ManifestBytes)).toBe(true);
    // Also unpinned fresh tab online must hit network (NOT stale V1)!
    const unpinnedResp = await worker.fetchAs(
      'data/shared-study/dictionary-v2/manifest.json',
      'client-tab-unpinned',
    );
    expect(unpinnedResp.status).toBe(200);
    expect(Buffer.from(await unpinnedResp.arrayBuffer()).equals(v2ManifestBytes)).toBe(true);
    // Verify generic unstamped shell cache did NOT store dictionary-v2/manifest.json, AND even if poisoned with V1 manifest,
    // offline fetch for client-tab-b (pinned to unstaged build-v2-newer) MUST return 503 (never 200 V1 manifest!).
    const shellCacheName =
      [...worker.stores.keys()].find((k) => k.startsWith('kairo-v')) || 'kairo-v4';
    if (!worker.stores.has(shellCacheName)) worker.stores.set(shellCacheName, new Map());
    expect(
      worker.stores
        .get(shellCacheName)
        .has(`${SCOPE}data/shared-study/dictionary-v2/manifest.json`),
    ).toBe(false);
    worker.stores
      .get(shellCacheName)
      .set(
        `${SCOPE}data/shared-study/dictionary-v2/manifest.json`,
        new Response(manifestBytes, { status: 200 }),
      );
    online = false;
    const offlinePoisonedV2 = await worker.fetchAs(
      'data/shared-study/dictionary-v2/manifest.json',
      'client-tab-b',
    );
    expect(offlinePoisonedV2.status).toBe(503);
    worker.stores
      .get(shellCacheName)
      .delete(`${SCOPE}data/shared-study/dictionary-v2/manifest.json`);
    online = true;
    // Restore V1 manifest bytes on server for remaining checks
    files.set('data/shared-study/dictionary-v2/manifest.json', manifestBytes);

    // 3c. Item 7 (R3): Eviction during restage + repair failure MUST preserve wasReady and broadcast OFFLINE_READY_WITHDRAWN
    const cacheName = `kairo-dict-v2:${SCOPE}:build-v2-alpha`;
    const broadcastsBeforeRestage = broadcasts.length;
    worker.stores
      .get(cacheName)
      .delete(`${SCOPE}data/shared-study/dictionary-v2/shards/p-001.json.gz`);
    online = false;
    const failedRestage = await worker.send(stagePayload);
    expect(failedRestage.offlineReady).toBe(false);
    expect(
      broadcasts
        .slice(broadcastsBeforeRestage)
        .some(
          (m) =>
            m.event === 'OFFLINE_READY_WITHDRAWN' &&
            m.buildId === 'build-v2-alpha' &&
            m.missing.includes('shards/p-001.json.gz'),
        ),
    ).toBe(true);
    // Repair back to offlineReady=true online
    online = true;
    const repaired = await worker.send(stagePayload);
    expect(repaired.offlineReady).toBe(true);

    // 3c-2. Item 5 (R4): Manifest eviction + offline restage MUST withdraw offlineReady, persist false, and emit OFFLINE_READY_WITHDRAWN
    const broadcastsBeforeManifestEvict = broadcasts.length;
    worker.stores.get(cacheName).delete(`${SCOPE}data/shared-study/dictionary-v2/manifest.json`);
    online = false;
    const failedManifestRestage = await worker.send(stagePayload);
    expect(failedManifestRestage.ok).toBe(false);
    expect(failedManifestRestage.offlineReady).toBe(false);
    expect(
      broadcasts
        .slice(broadcastsBeforeManifestEvict)
        .some(
          (m) =>
            m.event === 'OFFLINE_READY_WITHDRAWN' &&
            m.buildId === 'build-v2-alpha' &&
            m.missing.includes('manifest.json'),
        ),
    ).toBe(true);
    // Confirm withdrawal persisted across SW restart
    const restartedAfterManifestEvict = makeManagedWorker(worker.stores);
    const statusAfterManifestEvict = await restartedAfterManifestEvict.send({
      type: 'nsrs-offline-dict/v2',
      action: 'STATUS',
      buildId: 'build-v2-alpha',
    });
    expect(statusAfterManifestEvict.offlineReady).toBe(false);
    // Repair back to offlineReady=true online
    online = true;
    worker = makeManagedWorker(worker.stores);
    const repairedAfterManifest = await worker.send(stagePayload);
    expect(repairedAfterManifest.offlineReady).toBe(true);

    // 3d. Item 6 (R3) + Item 4 (R4): Control-cache write failure on PIN_TAB fails closed & overlapping concurrent PIN_TAB
    // writes MUST NEVER serialize or persist a rejected second pin!
    let ctrlPutSeq = 0;
    let releaseFirstPut = null;
    const firstPutStarted = new Promise((res) => {
      releaseFirstPut = res;
    });
    let unblockFirstPut = null;
    const firstPutGate = new Promise((res) => {
      unblockFirstPut = res;
    });
    const concurrentPinWorker = makeManagedWorker(worker.stores, {
      onControlPut: async () => {
        ctrlPutSeq += 1;
        if (ctrlPutSeq === 1) {
          releaseFirstPut();
          await firstPutGate;
        } else if (ctrlPutSeq === 2) {
          throw new Error('quota-exceeded-second-write');
        }
      },
    });
    const pin1Promise = concurrentPinWorker.send(
      { type: 'nsrs-offline-dict/v2', action: 'PIN_TAB', buildId: 'build-v2-concurrent-ok' },
      'client-pin-1',
    );
    await firstPutStarted;
    // Fire overlapping second PIN_TAB while Write 1 is still in flight; Write 2 will fail!
    const pin2Promise = concurrentPinWorker.send(
      { type: 'nsrs-offline-dict/v2', action: 'PIN_TAB', buildId: 'build-v2-concurrent-bad' },
      'client-pin-2',
    );
    unblockFirstPut();
    const [pin1Res, pin2Res] = await Promise.all([pin1Promise, pin2Promise]);
    expect(pin1Res.ok).toBe(true);
    expect(pin1Res.pinned).toBe(true);
    expect(pin2Res.ok).toBe(false);
    expect(pin2Res.pinned).toBe(false);
    expect(pin2Res.error).toBe('control-cache-write-failed');
    // Restart SW from CacheStorage and verify ONLY pin1 survived; rejected pin2 was NEVER persisted!
    const afterConcurrentRestart = makeManagedWorker(worker.stores);
    const controlCacheKey = `kairo-dict-control-v2:${SCOPE}`;
    const persistedCtrl = JSON.parse(
      await worker.stores
        .get(controlCacheKey)
        .get(`${SCOPE}__kairo_dict_v2_control__.json`)
        .clone()
        .text(),
    );
    expect(persistedCtrl.pins['client-pin-1']).toBe('build-v2-concurrent-ok');
    expect(persistedCtrl.pins['client-pin-2']).toBeUndefined();
    const pruneAfterFailPin = await afterConcurrentRestart.send({
      type: 'nsrs-offline-dict/v2',
      action: 'PRUNE',
    });
    expect([...pruneAfterFailPin.pinned]).not.toContain('build-v2-concurrent-bad');
    worker = makeManagedWorker(worker.stores);

    // Pin client-tab-b to a different buildId
    await worker.send(
      { type: 'nsrs-offline-dict/v2', action: 'PIN_TAB', buildId: 'build-v2-other' },
      'client-tab-b',
    );

    // 4. SIMULATE COMPLETE SW RESTART while OFFLINE (brand new VM, only CacheStorage survives!)
    online = false;
    worker = makeManagedWorker(worker.stores);

    // PRUNE after SW restart keeps build-v2-alpha because client-tab-a's pin survived in durable control cache!
    const prunedAfterRestart = await worker.send({ type: 'nsrs-offline-dict/v2', action: 'PRUNE' });
    expect([...prunedAfterRestart.pinned]).toContain('build-v2-alpha');
    expect([...prunedAfterRestart.deleted]).toEqual([]);

    // Offline fetch by pinned client-tab-a succeeds after SW restart
    const offlineResp = await worker.fetchAs(
      'data/shared-study/dictionary-v2/shards/p-001.json.gz',
      'client-tab-a',
    );
    expect(offlineResp.status).toBe(200);
    expect(Buffer.from(await offlineResp.arrayBuffer()).equals(shard1)).toBe(true);

    // Client-scoped fetch: client-tab-b (pinned to build-v2-other) does NOT receive build-v2-alpha's shard
    const wrongTabResp = await worker.fetchAs(
      'data/shared-study/dictionary-v2/shards/p-001.json.gz',
      'client-tab-b',
    );
    expect(wrongTabResp.status).toBe(503);

    // 5. Evict UNREQUESTED shard p-001, then fetch shard p-000 -> offlineReady withdraws immediately!
    const broadcastsBeforeEvict = broadcasts.length;
    worker.stores
      .get(cacheName)
      .delete(`${SCOPE}data/shared-study/dictionary-v2/shards/p-001.json.gz`);
    const shard0Resp = await worker.fetchAs(
      'data/shared-study/dictionary-v2/shards/p-000.json.gz',
      'client-tab-a',
    );
    expect(shard0Resp.status).toBe(200);
    expect(
      broadcasts
        .slice(broadcastsBeforeEvict)
        .some(
          (m) =>
            m.event === 'OFFLINE_READY_WITHDRAWN' &&
            m.buildId === 'build-v2-alpha' &&
            m.missing.includes('shards/p-001.json.gz'),
        ),
    ).toBe(true);

    // Unpin client-tab-a and verify PRUNE now reclaims build-v2-alpha
    await worker.send({ type: 'nsrs-offline-dict/v2', action: 'UNPIN_TAB' }, 'client-tab-a');
    const prunedAfterUnpin = await worker.send({
      type: 'nsrs-offline-dict/v2',
      action: 'PRUNE',
      keepBuildId: 'build-v2-beta',
    });
    expect([...prunedAfterUnpin.deleted]).toEqual(['build-v2-alpha']);

    // 6. Round 5 Item 1: Unstamped SW MUST still serve app's precached data/manifest.json offline with HTTP 200
    // (isDictV2Asset must strictly match data/shared-study/dictionary-v2/*, NEVER data/manifest.json!)
    const appManifestBytes = Buffer.from('{"appManifest":true}');
    const appShellCache =
      [...worker.stores.keys()].find((k) => k.startsWith(`kairo:${SCOPE}:`)) ||
      `kairo:${SCOPE}:kairo-v17-dev`;
    if (!worker.stores.has(appShellCache)) worker.stores.set(appShellCache, new Map());
    worker.stores
      .get(appShellCache)
      .set(`${SCOPE}data/manifest.json`, new Response(appManifestBytes, { status: 200 }));
    online = false;
    const offlineAppManifest = await worker.fetchAs('data/manifest.json', 'client-tab-b');
    expect(offlineAppManifest.status).toBe(200);
    expect(Buffer.from(await offlineAppManifest.arrayBuffer()).equals(appManifestBytes)).toBe(true);
    online = true;

    // 7. Round 5 Item 2: Overlapping PIN_TAB + PRUNE MUST serialize so PRUNE never deletes a build while PIN_TAB is persisting!
    const raceStores = new Map();
    let racePinArmed = false;
    let racePutCount = 0;
    let markRacePinStarted = null;
    const racePinStarted = new Promise((r) => {
      markRacePinStarted = r;
    });
    let releaseRacePin = null;
    const racePinGate = new Promise((r) => {
      releaseRacePin = r;
    });
    const raceWorker = makeManagedWorker(raceStores, {
      onControlPut: async () => {
        if (!racePinArmed) return;
        racePutCount += 1;
        if (racePutCount === 1) {
          markRacePinStarted();
          await racePinGate;
        }
      },
    });
    const raceStage = await raceWorker.send(
      { ...stagePayload, buildId: 'build-v2-race' },
      'client-dead-tab',
    );
    expect(raceStage.offlineReady).toBe(true);
    // Fire PIN_TAB (for live client-tab-a) and overlapping PRUNE concurrently (client-dead-tab is not in liveClients!)
    racePinArmed = true;
    const racePinP = raceWorker.send(
      { type: 'nsrs-offline-dict/v2', action: 'PIN_TAB', buildId: 'build-v2-race' },
      'client-tab-a',
    );
    await racePinStarted;
    const racePruneP = raceWorker.send(
      { type: 'nsrs-offline-dict/v2', action: 'PRUNE' },
      'client-tab-a',
    );
    releaseRacePin();
    const [racePinRes, racePruneRes] = await Promise.all([racePinP, racePruneP]);
    expect(racePinRes.ok).toBe(true);
    expect(racePinRes.pinned).toBe(true);
    expect([...racePruneRes.deleted]).toEqual([]);
    expect([...racePruneRes.pinned]).toContain('build-v2-race');
    // Offline fetch by client-tab-a MUST succeed with 200 (cache was NOT deleted by concurrent PRUNE!)
    online = false;
    const raceOfflineResp = await raceWorker.fetchAs(
      'data/shared-study/dictionary-v2/shards/p-001.json.gz',
      'client-tab-a',
    );
    expect(raceOfflineResp.status).toBe(200);
    expect(Buffer.from(await raceOfflineResp.arrayBuffer()).equals(shard1)).toBe(true);
    online = true;

    // 8. Round 5 Item 3: Control-cache write failure during readiness commit MUST return ok:false, offlineReady:false
    // and NEVER broadcast OFFLINE_READY!
    const failReadyStores = new Map();
    let failReadyPutCount = 0;
    const failReadyWorker = makeManagedWorker(failReadyStores, {
      onControlPut: async () => {
        failReadyPutCount += 1;
        // 1st put persists initial manifest state (offlineReady:false); 2nd put commits offlineReady:true -> fail it!
        if (failReadyPutCount === 2) throw new Error('quota-exceeded-on-readiness-commit');
      },
    });
    const broadcastsBeforeFailReady = broadcasts.length;
    const failReadyStage = await failReadyWorker.send(
      { ...stagePayload, buildId: 'build-v2-fail-ready' },
      'client-tab-a',
    );
    expect(failReadyStage.ok).toBe(false);
    expect(failReadyStage.offlineReady).toBe(false);
    expect(failReadyStage.error).toBe('control-cache-write-failed');
    expect(
      broadcasts
        .slice(broadcastsBeforeFailReady)
        .some((m) => m.event === 'OFFLINE_READY' && m.buildId === 'build-v2-fail-ready'),
    ).toBe(false);

    // 9. Round 6 Item 1a: PRUNE concurrent with in-flight STAGE must protect the staging build (even with zero live tabs)!
    const midStageStores = new Map();
    let midStageShardPaused = false;
    let markMidStageShard = null;
    const midStageShardStarted = new Promise((r) => {
      markMidStageShard = r;
    });
    let releaseMidStageShard = null;
    const midStageShardGate = new Promise((r) => {
      releaseMidStageShard = r;
    });
    const midStageWorker = makeManagedWorker(midStageStores, {
      clientsOverride: [],
      onFetch: async (path) => {
        if (!midStageShardPaused && path.endsWith('p-001.json.gz')) {
          midStageShardPaused = true;
          markMidStageShard();
          await midStageShardGate;
        }
      },
    });
    const midStageP = midStageWorker.send(
      { ...stagePayload, buildId: 'build-v2-mid-stage' },
      'client-ephemeral',
    );
    await midStageShardStarted;
    const midStagePruneRes = await midStageWorker.send({
      type: 'nsrs-offline-dict/v2',
      action: 'PRUNE',
    });
    expect([...midStagePruneRes.deleted]).toEqual([]);
    expect([...midStagePruneRes.pinned]).toContain('build-v2-mid-stage');
    releaseMidStageShard();
    const midStageRes = await midStageP;
    expect(midStageRes.ok).toBe(true);
    expect(midStageRes.offlineReady).toBe(true);

    // 9b. Round 7 Item 1: STAGE starting while PRUNE's control-cache write is paused MUST NOT have its cache deleted!
    const pruneStageStores = new Map();
    let pausePrunePutArmed = false;
    let markPrunePutPaused = null;
    const prunePutPaused = new Promise((r) => {
      markPrunePutPaused = r;
    });
    let releasePrunePut = null;
    const prunePutGate = new Promise((r) => {
      releasePrunePut = r;
    });
    const pruneStageWorker = makeManagedWorker(pruneStageStores, {
      onControlPut: async () => {
        if (pausePrunePutArmed) {
          pausePrunePutArmed = false;
          markPrunePutPaused();
          await prunePutGate;
        }
      },
    });
    const psInit = await pruneStageWorker.send(
      { ...stagePayload, buildId: 'build-v2-ps-race' },
      'client-ps-dead',
    );
    expect(psInit.offlineReady).toBe(true);
    pausePrunePutArmed = true;
    const psPruneP = pruneStageWorker.send(
      { type: 'nsrs-offline-dict/v2', action: 'PRUNE' },
      'client-tab-a',
    );
    await prunePutPaused;
    // Start STAGE for build-v2-ps-race WHILE PRUNE is paused inside its controlCache.put()!
    const psStageP = pruneStageWorker.send(
      { ...stagePayload, buildId: 'build-v2-ps-race' },
      'client-tab-a',
    );
    releasePrunePut();
    const [psPruneRes, psStageRes] = await Promise.all([psPruneP, psStageP]);
    expect([...psPruneRes.deleted]).toEqual([]);
    expect(psStageRes.ok).toBe(true);
    expect(psStageRes.offlineReady).toBe(true);
    online = false;
    const psOfflineResp = await pruneStageWorker.fetchAs(
      'data/shared-study/dictionary-v2/shards/p-001.json.gz',
      'client-tab-a',
    );
    expect(psOfflineResp.status).toBe(200);
    expect(Buffer.from(await psOfflineResp.arrayBuffer()).equals(shard1)).toBe(true);
    online = true;

    // 10. Round 6 Item 1b + Round 7 Polish 6: Overlap PIN_TAB *during* STATUS verification (PIN_TAB commits fresh clone
    // while STATUS holds old `state` ref, then STATUS withdrawal fails) -> later UNPIN_TAB MUST persist offlineReady === false!
    const staleWithdrawStores = new Map();
    let swPhase = 'init';
    let markSwPinPaused = null;
    const swPinPaused = new Promise((r) => {
      markSwPinPaused = r;
    });
    let releaseSwPin = null;
    const swPinGate = new Promise((r) => {
      releaseSwPin = r;
    });
    const staleWithdrawWorker = makeManagedWorker(staleWithdrawStores, {
      onControlPut: async () => {
        if (swPhase === 'pause-pin') {
          swPhase = 'fail-withdraw';
          markSwPinPaused();
          await swPinGate;
        } else if (swPhase === 'fail-withdraw') {
          swPhase = 'done';
          throw new Error('transient-withdrawal-write-failed');
        }
      },
    });
    const swStageOk = await staleWithdrawWorker.send(
      { ...stagePayload, buildId: 'build-v2-stale-wd' },
      'client-tab-a',
    );
    expect(swStageOk.offlineReady).toBe(true);
    const swCacheName = `kairo-dict-v2:${SCOPE}:build-v2-stale-wd`;
    staleWithdrawStores
      .get(swCacheName)
      .delete(`${SCOPE}data/shared-study/dictionary-v2/shards/p-001.json.gz`);
    // Pause PIN_TAB inside its control-cache put; while paused, start STATUS so STATUS captures the OLD `state` ref
    // BEFORE PIN_TAB commits its fresh clone (still offlineReady: true!) into dictV2Builds!
    swPhase = 'pause-pin';
    const overlapPinP = staleWithdrawWorker.send(
      { type: 'nsrs-offline-dict/v2', action: 'PIN_TAB', buildId: 'build-v2-stale-wd' },
      'client-tab-b',
    );
    await swPinPaused;
    const overlapStatusP = staleWithdrawWorker.send(
      { type: 'nsrs-offline-dict/v2', action: 'STATUS', buildId: 'build-v2-stale-wd' },
      'client-tab-a',
    );
    await new Promise((r) => setTimeout(r, 15));
    releaseSwPin();
    const [overlapPinRes, statusAfterEvict] = await Promise.all([overlapPinP, overlapStatusP]);
    expect(overlapPinRes.ok).toBe(true);
    expect(statusAfterEvict.ok).toBe(true);
    expect(statusAfterEvict.offlineReady).toBe(false);
    // Later UNPIN_TAB persists control state -> persisted offlineReady MUST stay false (never resurrect true!)
    const unpinAfterFailedWd = await staleWithdrawWorker.send(
      { type: 'nsrs-offline-dict/v2', action: 'UNPIN_TAB' },
      'client-tab-b',
    );
    expect(unpinAfterFailedWd.ok).toBe(true);
    const swPersistedCtrl = JSON.parse(
      await staleWithdrawStores
        .get(`kairo-dict-control-v2:${SCOPE}`)
        .get(`${SCOPE}__kairo_dict_v2_control__.json`)
        .clone()
        .text(),
    );
    expect(swPersistedCtrl.builds['build-v2-stale-wd'].offlineReady).toBe(false);
  });
});

describe('sw.js library candidates and audio byte ranges', () => {
  const CANDIDATE_INDEX = 'data/articles/library-candidates/index.json';
  const CANDIDATE_BODY = 'data/articles/library-candidates/aozora-000092.json';
  const AUDIO_CLIP = 'audio/narration/sakura/test-000.m4a';

  it('verifies library-candidates online without caching them, and fails closed offline in stamped and unstamped modes', async () => {
    const release = buildRelease([CANDIDATE_INDEX, CANDIDATE_BODY]);
    let online = true;
    const serve = (path) => {
      if (!online) throw new TypeError('offline');
      return release.bodies.has(path)
        ? new Response(release.bodies.get(path))
        : new Response('', { status: 404 });
    };
    const stamped = loadWorker([], { source: release.source, network: serve });
    await stamped.run('install');
    await stamped.run('activate');
    for (const path of [CANDIDATE_INDEX, CANDIDATE_BODY]) {
      const res = await stamped.request(path);
      expect(res.status, path).toBe(200);
      expect(Buffer.from(await res.arrayBuffer()).toString(), path).toBe(
        release.bodies.get(path).toString(),
      );
      expect(await stamped.stored(release.cacheName, path), path).toBeUndefined();
    }
    // Even if an entry were injected into CacheStorage, offline library-candidates must not serve from cache.
    stamped.stores
      .get(release.cacheName)
      .set(SCOPE + CANDIDATE_INDEX, new Response('{"poison":true}'));
    online = false;
    for (const path of [CANDIDATE_INDEX, CANDIDATE_BODY]) {
      expect((await stamped.request(path)).status, path).toBe(503);
    }

    // Stamped online library-candidates must reject digest mismatches (same-length tampered bytes) without caching.
    online = true;
    const realIndex = release.bodies.get(CANDIDATE_INDEX);
    const tamperedIndex = Buffer.from(realIndex);
    tamperedIndex[0] = tamperedIndex[0] ^ 0xff;
    const tampered = loadWorker([], {
      source: release.source,
      network: (path) => {
        if (path === CANDIDATE_INDEX) return new Response(tamperedIndex);
        return serve(path);
      },
    });
    await tampered.run('install');
    await tampered.run('activate');
    const tamperedRes = await tampered.request(CANDIDATE_INDEX);
    expect(tamperedRes.status).toBe(503);
    expect(tamperedRes.headers.get('x-kairo-update-needed')).toBe('1');
    expect(await tampered.stored(release.cacheName, CANDIDATE_INDEX)).toBeUndefined();

    // Unstamped development mode bypasses browser HTTP cache (cache: 'no-store') and ignores prepopulated CacheStorage.
    online = true;
    const devVersion = SW.match(/const DEVELOPMENT_VERSION = '([^']+)'/)?.[1];
    const devCache = `kairo:${SCOPE}:${devVersion}`;
    const unstamped = loadWorker(
      { [devCache]: { [CANDIDATE_INDEX]: '{"poison":"prepopulated"}' } },
      { network: serve },
    );
    await unstamped.run('install');
    const devRes = await unstamped.request(CANDIDATE_INDEX);
    expect(devRes.status).toBe(200);
    expect(Buffer.from(await devRes.arrayBuffer()).toString()).toBe(realIndex.toString());
    const candidateFetch = unstamped.record.fetchDetails.find(
      (entry) => entry.path === CANDIDATE_INDEX,
    );
    expect(candidateFetch?.cache).toBe('no-store');
    expect(unstamped.record.puts.filter((put) => put.includes(CANDIDATE_INDEX))).toEqual([]);
    online = false;
    const offlinePoisoned = await unstamped.request(CANDIDATE_INDEX);
    expect(offlinePoisoned.status).toBe(503);
    const offlineCandidateFetches = unstamped.record.fetchDetails.filter(
      (entry) => entry.path === CANDIDATE_INDEX,
    );
    expect(offlineCandidateFetches.at(-1)?.cache).toBe('no-store');
  });

  it('slices verified and cached audio into 206 Partial Content (and 416 out of range) without altering non-audio responses', async () => {
    const release = buildRelease([AUDIO_CLIP]);
    const fullAudio = release.bodies.get(AUDIO_CLIP);
    const strongEtag = '"audio-v1"';
    const lastModified = 'Wed, 21 Oct 2015 07:28:00 GMT';
    let online = true;
    const serve = (path) => {
      if (!online) throw new TypeError('offline');
      if (path === AUDIO_CLIP) {
        return new Response(fullAudio, {
          headers: {
            'content-type': 'audio/mp4',
            etag: strongEtag,
            'last-modified': lastModified,
          },
        });
      }
      return release.bodies.has(path)
        ? new Response(release.bodies.get(path))
        : new Response('', { status: 404 });
    };
    const stamped = loadWorker([], { source: release.source, network: serve });
    await stamped.run('install');
    await stamped.run('activate');

    // Online probe (WebKit bytes=0-1): returns 206 while caching the full verified 200 clip.
    const probe = await stamped.request(AUDIO_CLIP, { range: 'bytes=0-1' });
    expect(probe.status).toBe(206);
    expect(probe.headers.get('accept-ranges')).toBe('bytes');
    expect(probe.headers.get('content-range')).toBe(`bytes 0-1/${fullAudio.byteLength}`);
    expect(probe.headers.get('content-length')).toBe('2');
    expect(probe.headers.get('content-type')).toBe('audio/mp4');
    expect(Buffer.from(await probe.arrayBuffer()).equals(fullAudio.subarray(0, 2))).toBe(true);
    expect(await stamped.stored(release.cacheName, AUDIO_CLIP)).toBe(fullAudio.toString());

    // Offline byte ranges (explicit, case-insensitive unit, open-ended, suffix, clamped end, out-of-range, invalid).
    online = false;
    const upperUnit = await stamped.request(AUDIO_CLIP, { range: 'Bytes=0-1' });
    expect(upperUnit.status).toBe(206);
    expect(upperUnit.headers.get('content-range')).toBe(`bytes 0-1/${fullAudio.byteLength}`);
    expect(upperUnit.headers.get('content-length')).toBe('2');
    expect(Buffer.from(await upperUnit.arrayBuffer()).equals(fullAudio.subarray(0, 2))).toBe(true);

    const mid = await stamped.request(AUDIO_CLIP, { range: 'bytes=2-5' });
    expect(mid.status).toBe(206);
    expect(mid.headers.get('content-range')).toBe(`bytes 2-5/${fullAudio.byteLength}`);
    expect(mid.headers.get('content-length')).toBe('4');
    expect(Buffer.from(await mid.arrayBuffer()).equals(fullAudio.subarray(2, 6))).toBe(true);

    const tail = await stamped.request(AUDIO_CLIP, { range: 'bytes=10-' });
    expect(tail.status).toBe(206);
    expect(tail.headers.get('content-range')).toBe(
      `bytes 10-${fullAudio.byteLength - 1}/${fullAudio.byteLength}`,
    );
    expect(Buffer.from(await tail.arrayBuffer()).equals(fullAudio.subarray(10))).toBe(true);

    const suffix = await stamped.request(AUDIO_CLIP, { range: 'bytes=-4' });
    expect(suffix.status).toBe(206);
    expect(suffix.headers.get('content-range')).toBe(
      `bytes ${fullAudio.byteLength - 4}-${fullAudio.byteLength - 1}/${fullAudio.byteLength}`,
    );
    expect(
      Buffer.from(await suffix.arrayBuffer()).equals(fullAudio.subarray(fullAudio.byteLength - 4)),
    ).toBe(true);

    const clamped = await stamped.request(AUDIO_CLIP, { range: 'bytes=8-9999' });
    expect(clamped.status).toBe(206);
    expect(clamped.headers.get('content-range')).toBe(
      `bytes 8-${fullAudio.byteLength - 1}/${fullAudio.byteLength}`,
    );

    for (const bad of ['bytes=9999-10000', 'bytes=8-4', 'bytes=-0']) {
      const oob = await stamped.request(AUDIO_CLIP, { range: bad });
      expect(oob.status, bad).toBe(416);
      expect(oob.headers.get('content-range'), bad).toBe(`bytes */${fullAudio.byteLength}`);
      expect(oob.headers.get('accept-ranges'), bad).toBe('bytes');
      expect(oob.headers.get('content-length'), bad).toBe('0');
    }

    const multi = await stamped.request(AUDIO_CLIP, { range: 'bytes=0-1, 4-5' });
    expect(multi.status).toBe(200);
    expect(Buffer.from(await multi.arrayBuffer()).equals(fullAudio)).toBe(true);

    // RFC 9110 §13.1.5 If-Range on stamped cache hits: strong ETag & exact Last-Modified match -> 206;
    // mismatched or weak W/ validators -> untouched 200 (even with an out-of-range Range).
    const matchEtag = await stamped.request(AUDIO_CLIP, {
      range: 'bytes=0-1',
      'if-range': strongEtag,
    });
    expect(matchEtag.status).toBe(206);
    expect(Buffer.from(await matchEtag.arrayBuffer()).equals(fullAudio.subarray(0, 2))).toBe(true);

    const matchDate = await stamped.request(AUDIO_CLIP, {
      range: 'bytes=2-5',
      'if-range': lastModified,
    });
    expect(matchDate.status).toBe(206);
    expect(Buffer.from(await matchDate.arrayBuffer()).equals(fullAudio.subarray(2, 6))).toBe(true);

    for (const [label, headers] of [
      ['mismatched ETag', { range: 'bytes=0-1', 'if-range': '"stale-etag"' }],
      ['mismatched ETag with OOB range', { range: 'bytes=9999-10000', 'if-range': '"stale-etag"' }],
      ['weak ETag', { range: 'bytes=0-1', 'if-range': `W/${strongEtag}` }],
      [
        'mismatched Last-Modified',
        { range: 'bytes=0-1', 'if-range': 'Thu, 22 Oct 2015 07:28:00 GMT' },
      ],
      ['empty If-Range', { range: 'bytes=0-1', 'if-range': '' }],
    ]) {
      const full = await stamped.request(AUDIO_CLIP, headers);
      expect(full.status, label).toBe(200);
      expect(full.headers.get('content-range'), label).toBeNull();
      expect(Buffer.from(await full.arrayBuffer()).equals(fullAudio), label).toBe(true);
    }

    // Stamped cache miss with stale If-Range also returns untouched 200 while caching the verified full body.
    online = true;
    const stampedMiss = loadWorker([], { source: release.source, network: serve });
    await stampedMiss.run('install');
    await stampedMiss.run('activate');
    const missStale = await stampedMiss.request(AUDIO_CLIP, {
      range: 'bytes=0-1',
      'if-range': '"stale-miss"',
    });
    expect(missStale.status).toBe(200);
    expect(missStale.headers.get('content-range')).toBeNull();
    expect(Buffer.from(await missStale.arrayBuffer()).equals(fullAudio)).toBe(true);
    expect(await stampedMiss.stored(release.cacheName, AUDIO_CLIP)).toBe(fullAudio.toString());

    // Non-audio requests with Range headers stay untouched (full 200).
    online = false;
    const manifest = await stamped.request('data/manifest.json', { range: 'bytes=0-5' });
    expect(manifest.status).toBe(200);
    expect(Buffer.from(await manifest.arrayBuffer()).toString()).toBe(
      release.bodies.get('data/manifest.json').toString(),
    );

    // Unstamped development mode caches full audio, honors If-Range on misses/hits, handles zero-length
    // audio as untouched 200, and preserves query strings without colliding across ?v=1 vs ?v=2.
    online = true;
    const devVersion = SW.match(/const DEVELOPMENT_VERSION = '([^']+)'/)?.[1];
    const devCache = `kairo:${SCOPE}:${devVersion}`;
    const v1Body = Buffer.from('audio-version-1-payload');
    const v2Body = Buffer.from('audio-version-2-different-payload');
    const v1Path = `${AUDIO_CLIP}?v=1`;
    const v2Path = `${AUDIO_CLIP}?v=2`;
    const weakPath = 'audio/narration/sakura/weak-000.m4a';
    const emptyPath = 'audio/narration/sakura/empty-000.m4a';
    const unstamped = loadWorker([], {
      network: (path) => {
        if (!online) throw new TypeError('offline');
        if (path === v1Path) {
          return new Response(v1Body, {
            headers: {
              'content-type': 'audio/mp4',
              etag: '"clip-v1"',
              'last-modified': lastModified,
            },
          });
        }
        if (path === v2Path) {
          return new Response(v2Body, {
            headers: {
              'content-type': 'audio/mp4',
              etag: '"clip-v2"',
            },
          });
        }
        if (path === weakPath) {
          return new Response(v1Body, {
            headers: { 'content-type': 'audio/mp4', etag: 'W/"weak-clip"' },
          });
        }
        if (path === emptyPath) {
          return new Response('', { headers: { 'content-type': 'audio/mp4' } });
        }
        return serve(path);
      },
    });
    await unstamped.run('install');

    // Online miss on ?v=1 with Range + matching If-Range + extra header: fetches ?v=1 without Range/If-Range.
    const devProbeV1 = await unstamped.request(v1Path, {
      range: 'Bytes=0-4',
      'if-range': '"clip-v1"',
      accept: 'audio/mp4',
    });
    expect(devProbeV1.status).toBe(206);
    expect(devProbeV1.headers.get('content-range')).toBe(`bytes 0-4/${v1Body.byteLength}`);
    expect(Buffer.from(await devProbeV1.arrayBuffer()).equals(v1Body.subarray(0, 5))).toBe(true);
    const v1Fetch = unstamped.record.fetchDetails.find((entry) => entry.path === v1Path);
    expect(v1Fetch?.headers.get('range')).toBeNull();
    expect(v1Fetch?.headers.get('if-range')).toBeNull();
    expect(v1Fetch?.headers.get('accept')).toBe('audio/mp4');
    expect(await unstamped.stored(devCache, v1Path)).toBe(v1Body.toString());

    // Online miss on ?v=2 with mismatched If-Range: fetches ?v=2 separately, caches ?v=2, returns untouched 200.
    const devMissV2 = await unstamped.request(v2Path, {
      range: 'bytes=0-4',
      'if-range': '"clip-v1"',
    });
    expect(devMissV2.status).toBe(200);
    expect(devMissV2.headers.get('content-range')).toBeNull();
    expect(Buffer.from(await devMissV2.arrayBuffer()).equals(v2Body)).toBe(true);
    expect(await unstamped.stored(devCache, v2Path)).toBe(v2Body.toString());

    // Response with weak ETag must never satisfy strong If-Range comparison.
    const weakResp = await unstamped.request(weakPath, {
      range: 'bytes=0-1',
      'if-range': '"weak-clip"',
    });
    expect(weakResp.status).toBe(200);
    expect(Buffer.from(await weakResp.arrayBuffer()).equals(v1Body)).toBe(true);

    // Zero-length representation ignores Range (including non-zero suffix) and returns 200.
    for (const range of ['bytes=-4', 'bytes=0-1']) {
      const emptyRes = await unstamped.request(emptyPath, { range });
      expect(emptyRes.status, range).toBe(200);
      expect(emptyRes.headers.get('content-range'), range).toBeNull();
      expect((await emptyRes.arrayBuffer()).byteLength, range).toBe(0);
    }

    // Offline hits on ?v=1 and ?v=2 stay completely distinct and honor If-Range.
    online = false;
    const offV1 = await unstamped.request(v1Path, {
      range: 'bytes=6-12',
      'if-range': lastModified,
    });
    expect(offV1.status).toBe(206);
    expect(Buffer.from(await offV1.arrayBuffer()).equals(v1Body.subarray(6, 13))).toBe(true);

    const offV2 = await unstamped.request(v2Path, {
      range: 'bytes=6-12',
      'if-range': '"clip-v2"',
    });
    expect(offV2.status).toBe(206);
    expect(Buffer.from(await offV2.arrayBuffer()).equals(v2Body.subarray(6, 13))).toBe(true);

    const offV2Weak = await unstamped.request(v2Path, {
      range: 'bytes=0-4',
      'if-range': 'W/"clip-v2"',
    });
    expect(offV2Weak.status).toBe(200);
    expect(Buffer.from(await offV2Weak.arrayBuffer()).equals(v2Body)).toBe(true);

    // Uncached query variant ?v=3 fails closed offline (no collision with ?v=1 or ?v=2).
    expect((await unstamped.request(`${AUDIO_CLIP}?v=3`, { range: 'bytes=0-1' })).status).toBe(503);
  });
});

describe('sw.js returning-tab update handoff, offline carry-forward, voice broker bypass, and lazy Kyoto (Z6)', () => {
  function buildCustomRelease(extra = [], overrides = {}) {
    const paths = new Set([
      ...shellPaths(SW).filter((path) => path !== '.'),
      ...listPaths(SW, 'BOOT_DATA'),
      ...listPaths(SW, 'GUIDED_ROOM'),
      ...listPaths(SW, 'SPEAK_ROOM'),
      FONT_A,
      FONT_B,
      SHARED_FONT,
      SHARED_DATA,
      SHARED_MODULE,
      ...extra,
    ]);
    const bodies = new Map(
      [...paths].map((path) => [
        path,
        overrides[path] !== undefined
          ? Buffer.isBuffer(overrides[path])
            ? overrides[path]
            : Buffer.from(overrides[path])
          : Buffer.from(`body of ${path}`),
      ]),
    );
    const inputs = [...paths, 'sw.js']
      .map((path) => ({ path, sha256: path === 'sw.js' ? sha(SW) : sha(bodies.get(path)) }))
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    const version = sha(JSON.stringify(inputs));
    const source = `self.KAIRO_ASSET_VERSION = "${version}";\n${SW}`;
    bodies.set('404.html', bodies.get('index.html'));
    bodies.set('sw.js', Buffer.from(source));
    const files = [...bodies].map(([path, bytes]) => ({
      path,
      bytes: bytes.byteLength,
      sha256: sha(bytes),
    }));
    bodies.set(
      'build-identity.json',
      Buffer.from(
        JSON.stringify({
          schemaVersion: 1,
          product: 'KAIRO',
          sourceAssetSha256: version,
          artifactSha256: sha(JSON.stringify(files)),
          files,
        }),
      ),
    );
    return { version, source, bodies, cacheName: `kairo:${SCOPE}:kairo-${version}` };
  }

  function loadHandoffWorker({
    source = SW,
    network,
    stores: sharedStores,
    getClients,
    beforeMatch,
  }) {
    const handlers = {};
    const stores = sharedStores ?? new Map();
    const record = { skipWaitingCalls: 0, claimCalls: 0, fetched: [] };
    const handle = (store) => ({
      addAll: async () => {},
      match: async (key) => {
        const url = key.url ?? key;
        beforeMatch?.(url);
        return store.get(url)?.clone();
      },
      put: async (key, response) => {
        store.set(key.url ?? key, response.clone());
      },
      keys: async () => [...store.keys()].map((url) => ({ url })),
      delete: async (key) => store.delete(key.url ?? key),
    });
    vm.runInNewContext(source, {
      self: {
        addEventListener: (name, fn) => {
          handlers[name] = fn;
        },
        skipWaiting: async () => {
          record.skipWaitingCalls += 1;
        },
        clients: {
          claim: async () => {
            record.claimCalls += 1;
          },
          matchAll: async () => (getClients ? getClients() : []),
        },
        location: { origin: 'https://example.test' },
        registration: { scope: SCOPE },
      },
      URL,
      Response,
      Headers,
      TextEncoder,
      TextDecoder,
      Uint8Array,
      crypto: webcrypto,
      fetch: async (request) => {
        const url = typeof request === 'string' ? request : request.url;
        const path = decodeURIComponent(url.slice(SCOPE.length));
        record.fetched.push(path);
        if (!network) throw new TypeError('offline');
        return network(path);
      },
      Request: class {
        constructor(url, init = {}) {
          this.url = typeof url === 'string' ? url : url.url;
          this.headers = new Headers(
            init.headers ?? (typeof url === 'string' ? undefined : url.headers),
          );
          this.cache =
            init.cache ?? (typeof url === 'string' ? 'default' : (url.cache ?? 'default'));
        }
      },
      caches: {
        open: async (name) => {
          if (!stores.has(name)) stores.set(name, new Map());
          return handle(stores.get(name));
        },
        keys: async () => [...stores.keys()],
        delete: async (name) => stores.delete(name),
      },
    });
    const run = async (name) => {
      let pending;
      handlers[name]({ waitUntil: (p) => (pending = p) });
      await pending;
    };
    const send = (data, sourceClient) =>
      new Promise((resolveMsg) => {
        let held;
        handlers.message({
          data,
          source: sourceClient,
          ports: [{ postMessage: resolveMsg }],
          waitUntil: (p) => (held = p),
        });
        void held;
      });
    const fetchPath = async (path, headers, mode = 'no-cors') => {
      let answered;
      const holds = [];
      const req = { method: 'GET', url: SCOPE + path, mode };
      if (headers) req.headers = new Headers(headers);
      handlers.fetch({
        request: req,
        respondWith: (p) => (answered = p),
        waitUntil: (p) => holds.push(p),
      });
      if (!answered) return undefined;
      const res = await answered;
      await Promise.all(holds);
      return res;
    };
    const openPage = (path) => fetchPath(path, undefined, 'navigate');
    return { run, send, fetchPath, openPage, stores, record };
  }

  it('keeps open returning tabs coherent during install and completes verified controlled update handoff without multi-tab corruption', async () => {
    const genA = buildCustomRelease([], {
      'index.html': '<!doctype html><meta name="gen" content="A">',
      'corridor.js': 'export const GEN = "A";',
    });
    const genB = buildCustomRelease([], {
      'index.html': '<!doctype html><meta name="gen" content="B">',
      'corridor.js': 'export const GEN = "B";',
    });
    let activeRelease = genA;
    let online = true;
    const serve = (path) => {
      if (!online) throw new TypeError('offline');
      return activeRelease.bodies.has(path)
        ? new Response(activeRelease.bodies.get(path))
        : new Response('', { status: 404 });
    };

    const tab1Events = [];
    const tab2Events = [];
    const foreignEvents = [];
    const tab1 = {
      id: 'tab-1',
      url: `${SCOPE}?entry=shelf`,
      postMessage: (m) => tab1Events.push(m),
    };
    const tab2 = {
      id: 'tab-2',
      url: `${SCOPE}?kanji=%E5%82%BE`,
      postMessage: (m) => tab2Events.push(m),
    };
    const foreignTab = {
      id: 'tab-other',
      url: 'https://example.test/other/index.html',
      postMessage: (m) => foreignEvents.push(m),
    };
    let liveClients = [tab1, foreignTab];
    const sharedStores = new Map();

    // 1. Install and activate Gen A while tab-1 is open.
    const workerA = loadHandoffWorker({
      source: genA.source,
      network: serve,
      stores: sharedStores,
      getClients: () => liveClients,
    });
    await workerA.run('install');
    await workerA.run('activate');
    expect(workerA.record.skipWaitingCalls).toBe(0);
    expect(workerA.record.claimCalls).toBe(1);

    // 2. Deploy Gen B while tab-1 stays open -> Gen B installs, NEVER force-activates, and emits passive UPDATE_WAITING only to in-scope clients.
    activeRelease = genB;
    const workerB = loadHandoffWorker({
      source: genB.source,
      network: serve,
      stores: sharedStores,
      getClients: () => liveClients,
    });
    await workerB.run('install');
    expect(workerB.record.skipWaitingCalls).toBe(0);
    expect(
      tab1Events.some(
        (m) =>
          m.type === 'kairo-sw/update/v1' &&
          m.event === 'UPDATE_WAITING' &&
          m.assetVersion === genB.version,
      ),
    ).toBe(true);
    expect(foreignEvents).toEqual([]);

    // Active worker A continues serving Gen A coherently while Gen B waits.
    const idWhileWaiting = JSON.parse(
      await (await workerA.fetchPath('build-identity.json')).text(),
    );
    expect(idWhileWaiting.sourceAssetSha256).toBe(genA.version);
    expect(await (await workerA.fetchPath('corridor.js')).text()).toBe('export const GEN = "A";');

    // 3. Cross-scope client is rejected on STATUS and ACTIVATE_UPDATE.
    const foreignStatus = await workerB.send(
      { type: 'kairo-sw/update/v1', action: 'STATUS' },
      foreignTab,
    );
    expect(foreignStatus.ok).toBe(false);
    expect(foreignStatus.error).toBe('unauthorized-client');
    const foreignActivate = await workerB.send(
      { type: 'kairo-sw/update/v1', action: 'ACTIVATE_UPDATE', force: true },
      foreignTab,
    );
    expect(foreignActivate.ok).toBe(false);
    expect(foreignActivate.reason).toBe('unauthorized-client');
    expect(workerB.record.skipWaitingCalls).toBe(0);

    // 4. In-scope returning tab queries STATUS and confirms on-disk boot core is ready.
    const statusOk = await workerB.send({ type: 'kairo-sw/update/v1', action: 'STATUS' }, tab1);
    expect(statusOk.ok).toBe(true);
    expect(statusOk.cacheReady).toBe(true);
    expect(statusOk.assetVersion).toBe(genB.version);
    expect(statusOk.scopeClientCount).toBe(1);

    // 5. Wrong expectedAssetVersion fails closed without calling skipWaiting.
    const wrongVer = await workerB.send(
      {
        type: 'kairo-sw/update/v1',
        action: 'ACTIVATE_UPDATE',
        expectedAssetVersion: genA.version,
      },
      tab1,
    );
    expect(wrongVer.ok).toBe(false);
    expect(wrongVer.reason).toBe('version-mismatch');
    expect(workerB.record.skipWaitingCalls).toBe(0);

    // 6. Multi-tab safety: when tab-2 is also open in scope, non-forced ACTIVATE_UPDATE refuses so tab-2 is never mixed-version corrupted.
    liveClients = [tab1, tab2, foreignTab];
    const blockedMulti = await workerB.send(
      {
        type: 'kairo-sw/update/v1',
        action: 'ACTIVATE_UPDATE',
        expectedAssetVersion: genB.version,
      },
      tab1,
    );
    expect(blockedMulti.ok).toBe(false);
    expect(blockedMulti.activated).toBe(false);
    expect(blockedMulti.reason).toBe('other-clients-open');
    expect(blockedMulti.otherClientCount).toBe(1);
    expect(workerB.record.skipWaitingCalls).toBe(0);

    // 7. Once tab-2 closes, sole returning tab-1 safely completes the handoff (and concurrent calls deduplicate skipWaiting).
    liveClients = [tab1, foreignTab];
    const [handoff1, handoff2] = await Promise.all([
      workerB.send(
        {
          type: 'kairo-sw/update/v1',
          action: 'ACTIVATE_UPDATE',
          expectedAssetVersion: genB.version,
        },
        tab1,
      ),
      workerB.send(
        {
          type: 'kairo-sw/update/v1',
          action: 'SKIP_WAITING',
          expectedAssetVersion: genB.version,
        },
        tab1,
      ),
    ]);
    expect(handoff1.ok).toBe(true);
    expect(handoff1.activated).toBe(true);
    expect(handoff2.ok).toBe(true);
    expect(workerB.record.skipWaitingCalls).toBe(1);

    // 8. Activation claims clients, broadcasts UPDATE_ACTIVATED, and serves Gen B offline cleanly.
    await workerB.run('activate');
    expect(workerB.record.claimCalls).toBe(1);
    expect(
      tab1Events.some(
        (m) =>
          m.type === 'kairo-sw/update/v1' &&
          m.event === 'UPDATE_ACTIVATED' &&
          m.assetVersion === genB.version,
      ),
    ).toBe(true);
    online = false;
    const idAfterHandoff = JSON.parse(
      await (await workerB.fetchPath('build-identity.json')).text(),
    );
    expect(idAfterHandoff.sourceAssetSha256).toBe(genB.version);
    expect(await (await workerB.fetchPath('corridor.js')).text()).toBe('export const GEN = "B";');
  });

  it('refuses a handoff when another tab arrives while cached bytes are checked', async () => {
    const gen = buildCustomRelease();
    const tab = { id: 'first', url: SCOPE, postMessage() {} };
    const clients = [tab];
    const worker = loadHandoffWorker({
      source: gen.source,
      network: (path) => new Response(gen.bodies.get(path)),
      getClients: () => [...clients],
      beforeMatch(url) {
        if (url === SCOPE + 'corridor.js' && clients.length === 1)
          clients.push({ ...tab, id: 'late' });
      },
    });
    await worker.run('install');
    const result = await worker.send(
      { type: 'kairo-sw/update/v1', action: 'ACTIVATE_UPDATE' },
      tab,
    );
    expect(result).toMatchObject({ activated: false, reason: 'other-clients-open' });
    expect(worker.record.skipWaitingCalls).toBe(0);
  });

  it.each(['STATUS', 'ACTIVATE_UPDATE'])(
    'detects an early boot eviction while %s reads a later file',
    async (action) => {
      const gen = buildCustomRelease();
      const tab = { id: 'tab', url: SCOPE, postMessage() {} };
      let sawIndex = false;
      const worker = loadHandoffWorker({
        source: gen.source,
        network: (path) => new Response(gen.bodies.get(path)),
        getClients: () => [tab],
        beforeMatch(url) {
          if (url === SCOPE + 'index.html') sawIndex = true;
          if (sawIndex && url === SCOPE + 'rooms/speak.css') {
            worker.stores.get(gen.cacheName).delete(SCOPE + 'index.html');
          }
        },
      });
      await worker.run('install');
      const result = await worker.send({ type: 'kairo-sw/update/v1', action }, tab);
      expect(result.missing).toContain('index.html');
      if (action === 'STATUS') expect(result.cacheReady).toBe(false);
      else expect(result).toMatchObject({ activated: false, reason: 'cache-incomplete' });
      expect(worker.record.skipWaitingCalls).toBe(0);
    },
  );

  it('keeps the prior boot cache when a damaged waiting worker reaches activation without a tab', async () => {
    const a = buildCustomRelease([], { 'index.html': 'index A' });
    const b = buildCustomRelease([], { 'index.html': 'index B' });
    let moduleReads = 0;
    const prior = loadHandoffWorker({
      source: a.source,
      network: (path) => new Response(a.bodies.get(path)),
      beforeMatch(url) {
        if (url === SCOPE + 'corridor.js') moduleReads++;
      },
    });
    await prior.run('install');
    await prior.run('activate');
    expect(moduleReads).toBe(0);
    let online = true;
    const next = loadHandoffWorker({
      source: b.source,
      stores: prior.stores,
      network(path) {
        if (!online) throw new TypeError('offline');
        return new Response(b.bodies.get(path));
      },
    });
    await next.run('install');
    next.stores.get(b.cacheName).delete(SCOPE + 'index.html');
    online = false;
    await next.run('activate');
    expect(next.record.claimCalls).toBe(0);
    expect(
      await prior.stores
        .get(a.cacheName)
        .get(SCOPE + 'index.html')
        .clone()
        .text(),
    ).toBe('index A');
    expect((await next.openPage('')).status).toBe(503);
    online = true;
    expect(await (await next.openPage('')).text()).toBe('index B');
    online = false;
    expect(await (await next.openPage('')).text()).toBe('index B');
  });

  it('rejects a wrong boot hit offline and restores the exact module when the network returns', async () => {
    const gen = buildCustomRelease([], { 'corridor.js': 'GEN B' });
    const tab = { id: 'tab', url: SCOPE, postMessage() {} };
    let online = true;
    const worker = loadHandoffWorker({
      source: gen.source,
      network(path) {
        if (!online) throw new TypeError('offline');
        return new Response(gen.bodies.get(path));
      },
    });
    const status = () => worker.send({ type: 'kairo-sw/update/v1', action: 'STATUS' }, tab);
    await worker.run('install');
    await worker.run('activate');
    worker.stores.get(gen.cacheName).set(SCOPE + 'corridor.js', new Response('GEN A'));
    online = false;
    expect((await status()).cacheReady).toBe(false);
    expect((await worker.fetchPath('corridor.js')).status).toBe(503);
    online = true;
    expect(await (await worker.fetchPath('corridor.js')).text()).toBe('GEN B');
    online = false;
    expect((await status()).cacheReady).toBe(true);
    expect(await (await worker.fetchPath('corridor.js')).text()).toBe('GEN B');
  });

  it('rejects a wrong generation of a cached boot module even when every URL is present', async () => {
    const gen = buildCustomRelease([], { 'corridor.js': 'export const GEN = "B";' });
    const tab = { id: 'tab', url: SCOPE, postMessage: () => {} };
    const worker = loadHandoffWorker({
      source: gen.source,
      network: (path) => new Response(gen.bodies.get(path)),
      getClients: () => [tab],
    });
    await worker.run('install');
    const status = () => worker.send({ type: 'kairo-sw/update/v1', action: 'STATUS' }, tab);
    expect((await status()).cacheReady).toBe(true);
    const cache = worker.stores.get(gen.cacheName);
    const url = `${SCOPE}corridor.js`;
    cache.set(url, new Response('export const GEN = "A";'));
    expect(await status()).toMatchObject({ cacheReady: false, missing: ['corridor.js'] });
    const attempt = await worker.send(
      { type: 'kairo-sw/update/v1', action: 'ACTIVATE_UPDATE', force: true },
      tab,
    );
    expect(attempt).toMatchObject({ activated: false, reason: 'cache-incomplete' });
    expect(worker.record.skipWaitingCalls).toBe(0);
    cache.set(url, new Response(gen.bodies.get('corridor.js')));
    expect((await status()).cacheReady).toBe(true);
  });

  it('requires the installed narration index for status and handoff even with a warm worker', async () => {
    const path = 'audio/article-narration.json';
    const bytes = readFileSync(resolve(CORRIDOR, path));
    const gen = buildCustomRelease([], { [path]: bytes });
    const tab = { id: 'tab', url: SCOPE, postMessage() {} };
    const worker = loadHandoffWorker({
      source: gen.source,
      network: (file) => new Response(gen.bodies.get(file)),
      getClients: () => [tab],
    });
    const ask = (action) => worker.send({ type: 'kairo-sw/update/v1', action }, tab);
    await worker.run('install');
    const cache = worker.stores.get(gen.cacheName);
    expect((await ask('STATUS')).cacheReady).toBe(true);
    const wrong = Buffer.from(bytes);
    wrong[0] ^= 1;
    for (const body of [null, wrong]) {
      if (body) cache.set(SCOPE + path, new Response(body));
      else cache.delete(SCOPE + path);
      expect(await ask('STATUS')).toMatchObject({ cacheReady: false, missing: [path] });
      expect(await ask('ACTIVATE_UPDATE')).toMatchObject({
        activated: false,
        reason: 'cache-incomplete',
        missing: [path],
      });
      expect(worker.record.skipWaitingCalls).toBe(0);
      cache.set(SCOPE + path, new Response(bytes));
      expect((await ask('STATUS')).cacheReady).toBe(true);
    }
  });

  it('refuses returning-tab handoff when the waiting cache was evicted or tampered while idle in memory', async () => {
    const genB = buildCustomRelease([], {
      'index.html': '<!doctype html><meta name="gen" content="B">',
    });
    const tab1 = { id: 'tab-1', url: `${SCOPE}`, postMessage: () => {} };
    const workerB = loadHandoffWorker({
      source: genB.source,
      network: (path) =>
        genB.bodies.has(path)
          ? new Response(genB.bodies.get(path))
          : new Response('', { status: 404 }),
      getClients: () => [tab1],
    });
    await workerB.run('install');

    // Evict index.html from the waiting cache while installedRelease is still warm in memory.
    workerB.stores.get(genB.cacheName).delete(`${SCOPE}index.html`);
    const evictedStatus = await workerB.send(
      { type: 'kairo-sw/update/v1', action: 'STATUS' },
      tab1,
    );
    expect(evictedStatus.ok).toBe(true);
    expect(evictedStatus.cacheReady).toBe(false);
    expect(evictedStatus.missing).toContain('index.html');

    const refusedEvicted = await workerB.send(
      { type: 'kairo-sw/update/v1', action: 'ACTIVATE_UPDATE', force: true },
      tab1,
    );
    expect(refusedEvicted.ok).toBe(false);
    expect(refusedEvicted.activated).toBe(false);
    expect(refusedEvicted.reason).toBe('cache-incomplete');
    expect(workerB.record.skipWaitingCalls).toBe(0);

    // Replace index.html with same-length tampered bytes -> still refuses activation.
    const realIndex = Buffer.from(genB.bodies.get('index.html'));
    const badIndex = Buffer.from(realIndex);
    badIndex[0] = badIndex[0] ^ 0xff;
    workerB.stores.get(genB.cacheName).set(`${SCOPE}index.html`, new Response(badIndex));
    const refusedTampered = await workerB.send(
      { type: 'kairo-sw/update/v1', action: 'ACTIVATE_UPDATE', force: true },
      tab1,
    );
    expect(refusedTampered.ok).toBe(false);
    expect(refusedTampered.reason).toBe('cache-incomplete');
    expect(workerB.record.skipWaitingCalls).toBe(0);
  });

  it('carries forward digest-matching cached articles and audio clips (with RFC 9110 206/If-Range) across SW updates while dropping changed or candidate assets', async () => {
    const SAME_ARTICLE = 'data/articles/bunki-read-n2-japan-us-chip-fab.json';
    const CHANGED_ARTICLE = 'data/articles/wikinews-1403.json';
    const CANDIDATE_ARTICLE = 'data/articles/library-candidates/aozora-000092.json';
    const SAME_AUDIO = 'audio/narration/sakura/clip-001.m4a';
    const CHANGED_AUDIO = 'audio/narration/sakura/clip-002.m4a';
    const sameArticleBytes = Buffer.from('{"id":"chip-fab","tokens":[1,2,3]}');
    const sameAudioBytes = Buffer.from('0123456789abcdef-saved-clip');
    const extras = [SAME_ARTICLE, CHANGED_ARTICLE, CANDIDATE_ARTICLE, SAME_AUDIO, CHANGED_AUDIO];

    const genA = buildCustomRelease(extras, {
      'corridor.js': 'export const GEN = "A";',
      [SAME_ARTICLE]: sameArticleBytes,
      [CHANGED_ARTICLE]: '{"version":"A"}',
      [CANDIDATE_ARTICLE]: '{"candidate":"A"}',
      [SAME_AUDIO]: sameAudioBytes,
      [CHANGED_AUDIO]: 'audio-gen-A-bytes',
    });
    const genB = buildCustomRelease(extras, {
      'corridor.js': 'export const GEN = "B";',
      [SAME_ARTICLE]: sameArticleBytes,
      [CHANGED_ARTICLE]: '{"version":"B-updated"}',
      [CANDIDATE_ARTICLE]: '{"candidate":"A"}',
      [SAME_AUDIO]: sameAudioBytes,
      [CHANGED_AUDIO]: 'audio-gen-B-updated-bytes',
    });

    let current = genA;
    let online = true;
    const serve = (path) => {
      if (!online) throw new TypeError('offline');
      if (!current.bodies.has(path)) return new Response('', { status: 404 });
      if (path === SAME_AUDIO) {
        return new Response(current.bodies.get(path), {
          headers: { 'content-type': 'audio/mp4', etag: '"clip-v1"' },
        });
      }
      return new Response(current.bodies.get(path));
    };

    const sharedStores = new Map();
    const workerA = loadHandoffWorker({
      source: genA.source,
      network: serve,
      stores: sharedStores,
    });
    await workerA.run('install');
    await workerA.run('activate');
    await until(() =>
      [FONT_A, FONT_B].every((f) => workerA.stores.get(genA.cacheName).has(SCOPE + f)),
    );

    // Cache articles + audio online under Gen A, and also inject a poisoned library-candidate into Gen A cache.
    expect((await workerA.fetchPath(SAME_ARTICLE)).status).toBe(200);
    expect((await workerA.fetchPath(CHANGED_ARTICLE)).status).toBe(200);
    expect((await workerA.fetchPath(SAME_AUDIO, { range: 'bytes=0-3' })).status).toBe(206);
    expect((await workerA.fetchPath(CHANGED_AUDIO)).status).toBe(200);
    sharedStores
      .get(genA.cacheName)
      .set(SCOPE + CANDIDATE_ARTICLE, new Response(genA.bodies.get(CANDIDATE_ARTICLE)));

    // Upgrade to Gen B and activate.
    current = genB;
    const workerB = loadHandoffWorker({
      source: genB.source,
      network: serve,
      stores: sharedStores,
    });
    await workerB.run('install');
    await workerB.run('activate');
    await until(() => !sharedStores.has(genA.cacheName));

    // Go completely offline: unchanged article + unchanged audio survive update (with 206/If-Range intact!).
    online = false;
    const fetchedBeforeOffline = workerB.record.fetched.length;
    const offArticle = await workerB.fetchPath(SAME_ARTICLE);
    expect(offArticle.status).toBe(200);
    expect(Buffer.from(await offArticle.arrayBuffer()).equals(sameArticleBytes)).toBe(true);

    const offAudio206 = await workerB.fetchPath(SAME_AUDIO, {
      range: 'bytes=0-3',
      'if-range': '"clip-v1"',
    });
    expect(offAudio206.status).toBe(206);
    expect(offAudio206.headers.get('content-range')).toBe(`bytes 0-3/${sameAudioBytes.byteLength}`);
    expect(Buffer.from(await offAudio206.arrayBuffer()).equals(sameAudioBytes.subarray(0, 4))).toBe(
      true,
    );

    const offAudioStaleIfRange = await workerB.fetchPath(SAME_AUDIO, {
      range: 'bytes=0-3',
      'if-range': '"stale-etag"',
    });
    expect(offAudioStaleIfRange.status).toBe(200);
    expect(Buffer.from(await offAudioStaleIfRange.arrayBuffer()).equals(sameAudioBytes)).toBe(true);
    expect(workerB.record.fetched.length).toBe(fetchedBeforeOffline);

    // Changed article, changed audio, and library-candidate MUST NOT carry forward (fail closed offline).
    expect((await workerB.fetchPath(CHANGED_ARTICLE)).status).toBe(503);
    expect((await workerB.fetchPath(CHANGED_AUDIO)).status).toBe(503);
    expect((await workerB.fetchPath(CANDIDATE_ARTICLE)).status).toBe(503);
    expect(sharedStores.get(genB.cacheName).has(SCOPE + CANDIDATE_ARTICLE)).toBe(false);
  });

  it('excludes sky/kyoto/** from install precache & background fill (lazy fallback to Star Sky) and bypasses live v1/audio/* broker requests', async () => {
    const KYOTO_JS = 'sky/kyoto/kyoto.js';
    const KYOTO_TEX = 'sky/kyoto/assets/lantern.jpg';
    for (const listName of ['SHELL', 'BOOT_DATA', 'GUIDED_ROOM', 'SPEAK_ROOM']) {
      const entries = listName === 'SHELL' ? shellPaths(SW) : listPaths(SW, listName);
      expect(
        entries.filter((p) => p.startsWith('sky/kyoto/')),
        `${listName} must never precache sky/kyoto/**`,
      ).toEqual([]);
    }

    const release = buildCustomRelease([KYOTO_JS, KYOTO_TEX]);
    let kyotoOnline = false;
    const worker = loadHandoffWorker({
      source: release.source,
      network: (path) => {
        if (path.startsWith('sky/kyoto/') && !kyotoOnline) throw new TypeError('offline');
        return release.bodies.has(path)
          ? new Response(release.bodies.get(path))
          : new Response('', { status: 404 });
      },
    });
    await worker.run('install');
    await worker.run('activate');
    await until(() =>
      [FONT_A, FONT_B].every((f) => worker.stores.get(release.cacheName).has(SCOPE + f)),
    );

    // Neither install nor background fill may fetch or precache sky/kyoto/**.
    expect(worker.record.fetched.filter((p) => p.startsWith('sky/kyoto/'))).toEqual([]);
    expect(worker.stores.get(release.cacheName).has(SCOPE + KYOTO_JS)).toBe(false);
    // Offline before first use returns 503 so sky/mount.mjs cleanly falls back to Star Sky.
    expect((await worker.fetchPath(KYOTO_JS)).status).toBe(503);

    // Online first visit verifies and caches sky/kyoto/* lazily; subsequent offline request succeeds.
    kyotoOnline = true;
    const firstKyoto = await worker.fetchPath(KYOTO_JS);
    expect(firstKyoto.status).toBe(200);
    expect(await firstKyoto.text()).toBe(release.bodies.get(KYOTO_JS).toString());
    kyotoOnline = false;
    expect((await worker.fetchPath(KYOTO_JS)).status).toBe(200);

    // Same-origin live API & voice broker endpoints bypass SW interception completely (never 503 updateNeeded).
    expect(await worker.fetchPath('v1/audio/budget')).toBeUndefined();
    expect(await worker.fetchPath('v1/audio/speak')).toBeUndefined();
    expect(await worker.fetchPath('api/report')).toBeUndefined();
  });

  it('gives the journal its own page, and the app’s page where a release carries no journal', async () => {
    const pages = {
      'index.html': '<title>app</title>',
      'journal/index.html': '<title>日記</title>',
    };
    const serving = async (extra, rest = {}) => {
      const release = buildCustomRelease(
        extra,
        extra.length ? pages : { 'index.html': pages['index.html'] },
      );
      let online = true;
      const worker = loadHandoffWorker({
        source: release.source,
        network: (path) => {
          if (!online) throw new TypeError('server stopped');
          return release.bodies.has(path)
            ? new Response(release.bodies.get(path))
            : new Response('', { status: 404 });
        },
        ...rest,
      });
      await worker.run('install');
      await worker.run('activate');
      return { worker, stop: () => (online = false) };
    };
    const text = async (answer) => (await answer).text();

    const { worker, stop } = await serving(['journal/index.html']);
    for (const path of ['journal/index.html', 'journal/', 'journal/index.html?from=learn'])
      expect(await text(worker.openPage(path)), path).toBe(pages['journal/index.html']);
    for (const path of ['', 'index.html?room=dojo', 'journal-notes', 'anything/else'])
      expect(await text(worker.openPage(path)), path).toBe(pages['index.html']);
    stop();
    expect(await text(worker.openPage('journal/index.html'))).toBe(pages['journal/index.html']);
    // what the page asks of its helper is live and never the worker's
    expect(await worker.fetchPath('api/journal/book')).toBeUndefined();

    const without = await serving([]);
    expect(await text(without.worker.openPage('journal/index.html'))).toBe(pages['index.html']);
  });

  it('precaches the parent shared-mount.mjs closure on install so server-stopped reload never 503s shared-mount.mjs while iframe app.mjs & shared data remain lazy (M28)', async () => {
    const shell = new Set(shellPaths(SW));
    const requiredInShell = [
      'decks/player/shared-mount.mjs',
      'decks/player/shared-frame.html',
      'decks/player/shared-frame.mjs',
      'shared-study-runtime.mjs',
      'shared-study-preview-day.mjs',
      'shared-study-sync.mjs',
      'modules/live-voice-bridge.mjs',
      'modules/voice-client.mjs',
    ];
    for (const path of requiredInShell) {
      expect(shell.has(path), `${path} must be precached in SHELL`).toBe(true);
    }
    expect(shell.has(SHARED_MODULE)).toBe(false);
    expect(shell.has(SHARED_DATA)).toBe(false);
    expect(shell.has(SHARED_FONT)).toBe(false);

    const release = buildCustomRelease([]);
    let online = true;
    const worker = loadHandoffWorker({
      source: release.source,
      network: (path) => {
        if (!online) throw new TypeError('server stopped');
        return release.bodies.has(path)
          ? new Response(release.bodies.get(path))
          : new Response('', { status: 404 });
      },
    });
    await worker.run('install');
    await worker.run('activate');

    // Immediately stop server with zero prior lazy fetches through the SW.
    online = false;
    for (const path of requiredInShell) {
      const res = await worker.fetchPath(path);
      expect(res.status, `${path} offline after install`).toBe(200);
      expect(await res.text()).toBe(release.bodies.get(path).toString());
    }
    // Lazy shared-study iframe bundle & data remain uncached until online visit.
    expect((await worker.fetchPath(SHARED_MODULE)).status).toBe(503);
    expect((await worker.fetchPath(SHARED_DATA)).status).toBe(503);
  });

  it('warms lazy shared-study frame runtime & top-level JSONs including data/shared-study-content.json ONLY after actual shared-frame entry (PIN_TAB) while keeping install & fonts lazy (M34/M35)', async () => {
    const SHARED_CONTENT_BINDING = 'data/shared-study-content.json';
    const extraShared = [
      SHARED_CONTENT_BINDING,
      'vendor/shared-study-engine/client/app/app.css',
      'vendor/shared-study-engine/client/app/fonts.css',
      'vendor/shared-study-engine/client/grammar/grammar.css',
      'vendor/shared-study-engine/themes/tokens.json',
      'data/shared-study/BUILD.json',
      'data/shared-study/registry.json',
      'data/shared-study/grammar-reviews.json',
    ];
    const release = buildCustomRelease(extraShared);
    let online = true;
    const worker = loadHandoffWorker({
      source: release.source,
      network: (path) => {
        if (!online) throw new TypeError('server stopped');
        return release.bodies.has(path)
          ? new Response(release.bodies.get(path))
          : new Response('', { status: 404 });
      },
    });
    await worker.run('install');
    await worker.run('activate');
    await until(() =>
      [FONT_A, FONT_B].every((f) => worker.stores.get(release.cacheName).has(SCOPE + f)),
    );

    // Before shared-frame entry, lazy shared-study runtime and data (including 9.2MB data/shared-study-content.json) are never fetched or cached.
    expect(worker.stores.get(release.cacheName).has(SCOPE + SHARED_CONTENT_BINDING)).toBe(false);
    expect(worker.stores.get(release.cacheName).has(SCOPE + SHARED_MODULE)).toBe(false);
    expect(worker.stores.get(release.cacheName).has(SCOPE + SHARED_DATA)).toBe(false);
    expect(worker.stores.get(release.cacheName).has(SCOPE + SHARED_FONT)).toBe(false);

    // Simulate actual shared-frame.mjs entry (including first-visit controllerchange PIN_TAB).
    const pin = await worker.send(
      {
        type: 'nsrs-offline-dict/v2',
        action: 'PIN_TAB',
        buildId: 'shared-study-build-001',
        tabId: 'shared-frame-tab-1',
      },
      { id: 'client-shared-frame-1', url: `${SCOPE}decks/player/shared-frame.html` },
    );
    expect(pin.ok).toBe(true);
    expect(pin.pinned).toBe(true);

    // Wait for waitUntil warmSharedStudyRuntime() to finish populating CACHE_NAME.
    const warmedPaths = [SHARED_MODULE, SHARED_DATA, ...extraShared];
    await until(() =>
      warmedPaths.every((p) => worker.stores.get(release.cacheName).has(SCOPE + p)),
    );

    // Server stops completely: every parent mount + shared-study-content.json + shared-frame runtime asset serves 200 offline!
    online = false;
    for (const path of [
      'decks/player/shared-mount.mjs',
      'decks/player/shared-frame.html',
      'decks/player/shared-frame.mjs',
      'vendor/shared-study-engine/client/vendor/fsrs-pin.json',
      'decks/n2/deck.json',
      'decks/n1/deck.json',
      'decks/senmon/deck.json',
      'decks/kotoba-master/deck.json',
      'prototype-layer.mjs',
      'print/washi-soft.webp',
      'print/konshi.webp',
      'print/bokashi-block.webp',
      'print/bokashi-ai.webp',
      'print/bokashi-sumi.webp',
      ...warmedPaths,
    ]) {
      const res = await worker.fetchPath(path);
      expect(res.status, `${path} offline after shared-frame entry`).toBe(200);
      expect(await res.text()).toBe(release.bodies.get(path).toString());
    }
    // Shared study fonts remain lazy (never pre-fetched by PIN_TAB).
    expect(worker.stores.get(release.cacheName).has(SCOPE + SHARED_FONT)).toBe(false);
    expect((await worker.fetchPath(SHARED_FONT)).status).toBe(503);
  });
});

describe('sw.js on a candidate preview', () => {
  const PREVIEW = 'https://pub-0123456789abcdef0123456789abcdef.r2.dev/';

  it('keeps no copy, frees a phone that saved an earlier build and reloads its window', async () => {
    const earlier = `kairo:${PREVIEW}:kairo-${'a'.repeat(64)}`;
    const dictionary = `kairo-dict-control-v2:${PREVIEW}`;
    const elsewhere = `kairo:${SCOPE}:kairo-v8-dev`;
    const { run, dispatch, record, stores } = loadWorker([earlier, dictionary, elsewhere], {
      scope: PREVIEW,
      windows: [PREVIEW + 'index.html'],
      network: () => {
        throw new Error('a preview install fetches nothing');
      },
    });
    await run('install');
    expect(record.fetched).toEqual([]);
    expect(record.worker).toEqual(['skipWaiting']);
    await run('activate');
    expect([...record.deleted].sort()).toEqual([dictionary, earlier].sort());
    expect(stores.has(elsewhere)).toBe(true);
    expect(record.worker).toEqual([
      'skipWaiting',
      'claim',
      'unregister',
      `navigate ${PREVIEW}index.html`,
    ]);
    expect(dispatch('index.html').answered).toBeUndefined();
  });

  it('a first visit with nothing saved lets go without reloading', async () => {
    const { run, record } = loadWorker([], { scope: PREVIEW, windows: [PREVIEW + 'index.html'] });
    await run('install');
    await run('activate');
    expect(record.worker).toEqual(['skipWaiting', 'claim', 'unregister']);
  });
});

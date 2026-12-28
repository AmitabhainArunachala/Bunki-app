/* global Headers, Request, Response, TextDecoder, TextEncoder */
// Node 22, synthetic bytes, no network. The real SW fetch callback runs with a
// tiny already-validated release and a settled background fill in a disposable VM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync(process.argv[2] || 'prototypes/corridor/sw.js', 'utf8');
const scope = 'https://loopback.invalid/next/';
const asset = 'a'.repeat(64),
  prefix = 'kairo:' + scope + ':',
  current = prefix + 'kairo-' + asset;
const engine = 'vendor/shared-study-engine/client/app/',
  font = 'fonts/noto-serif-jp-0123456789abcdef.woff2',
  asked = engine + font;
const expected = 'abcde';
const sha = (value) => createHash('sha256').update(value).digest('hex');
const entry = (path, text = expected) => ({
  path,
  bytes: Buffer.byteLength(text),
  sha256: sha(text),
});
const fontResponse = (text, status = 200) =>
  new Response(text, { status, headers: { 'content-type': 'font/woff2' } });
async function fixture(opts = {}) {
  const {
    where = font,
    requested = asked,
    alias = entry(font),
    hit = expected,
    old = [],
    online = false,
    extra = [],
    status = 200,
    settled = true,
  } = opts;
  const requests = [],
    puts = [],
    reads = [],
    listeners = {};
  const entries = new Map([
    [scope + requested, entry(requested)],
    ...extra.map((e) => [scope + e.path, e]),
  ]);
  if (alias) entries.set(scope + alias.path, alias);
  const stores = new Map([
    [current, new Map(hit == null ? [] : [[scope + where, { bytes: hit, status }]])],
  ]);
  for (const [name, path, bytes] of old)
    stores.set(name, new Map([[scope + path, { bytes, status: 200 }]]));
  const caches = {
    async match(key, { cacheName }) {
      return stores.has(cacheName) ? (await this.open(cacheName)).match(key) : undefined;
    },
    async keys() {
      return [...stores.keys()];
    },
    async open(name) {
      const store = stores.get(name);
      assert.ok(store, 'unknown scope');
      return {
        async match(key) {
          reads.push([name, key]);
          if (opts.rejectAlias && key === scope + font) throw Error('evicted');
          const row = store.get(key);
          return row && fontResponse(row.bytes, row.status);
        },
        async put(key, value) {
          puts.push(key);
          store.set(key, { bytes: await value.text(), status: value.status });
        },
        async keys() {
          return [...store.keys()].map((url) => ({ url }));
        },
      };
    },
  };
  const self = {
    KAIRO_ASSET_VERSION: asset,
    registration: { scope },
    location: new URL(scope + 'sw.js'),
    addEventListener(type, fn) {
      listeners[type] = fn;
    },
  };
  const context = {
    self,
    caches,
    crypto: webcrypto,
    URL,
    TextEncoder,
    TextDecoder,
    Request,
    Response,
    Headers,
    entries,
    async fetch(req) {
      requests.push(req.url);
      if (!online) throw Error('no network');
      return fontResponse(opts.networkBytes ?? expected);
    },
  };
  vm.runInNewContext(
    source +
      '\ninstalledRelease=Promise.resolve({entries});' +
      (settled ? 'fontFill=Promise.resolve();' : ''),
    context,
    { timeout: 2000 },
  );
  const request = async (path = requested) => {
    const held = [];
    let promise;
    listeners.fetch({
      request: new Request(scope + path),
      respondWith(p) {
        promise = p;
      },
      waitUntil(p) {
        held.push(p);
      },
    });
    const reply = await promise;
    await Promise.all(held);
    return reply;
  };
  const response = await request(requested + (opts.query || ''));
  return { response, requests, puts, reads, request };
}
const good = async (r) => {
  assert.equal(r.response.status, 200, 'cache twin unavailable');
  assert.equal(r.response.headers.get('content-type'), 'font/woff2');
  assert.equal(await r.response.text(), expected);
  assert.deepEqual(r.requests, [], 'cache hit must avoid all network traffic');
};
test('Study reuses only digest-verified font twins and refills the canonical path', async () => {
  for (const args of [{}, { query: '?cache=123' }, { settled: false }]) {
    const r = await fixture(args);
    await good(r);
    assert.deepEqual(r.puts, [], 'a verified alias must not double stored bytes');
  }
  const stale = prefix + 'old';
  await good(await fixture({ hit: null, old: [[stale, font, expected]] }));
  await good(await fixture({ hit: 'wrong', old: [[stale, font, expected]] }));
  await good(await fixture({ hit: null, old: [[stale, asked, expected]] }));
  await good(await fixture({ where: asked, alias: null }));
  const hostile = [
    { hit: 'wrong' },
    { hit: 'shorter than expected' },
    { hit: 'abc' },
    { status: 206 },
    { rejectAlias: true },
    { hit: null },
    { hit: null, old: [['kairo:https://loopback.invalid/unrelated/:old', font, expected]] },
    { hit: null, old: [[stale, font, 'wrong']] },
    { alias: null },
    { alias: { ...entry(font), bytes: 4 } },
    { alias: entry(font, 'wrong') },
    { requested: 'modules/' + font },
    { requested: engine + 'nested/' + font },
    { requested: engine + 'fonts/sub/noto-serif-jp-0123456789abcdef.woff2' },
    { requested: engine + 'fonts/noto-serif-jp-0123456789abcdef.woff2.extra' },
  ];
  for (const args of hostile) {
    const r = await fixture(args);
    assert.equal(r.response.status, 503, 'untrusted or absent twin accepted');
    assert.equal(r.response.headers.get('x-kairo-update-needed'), '1');
    assert.deepEqual(r.requests, [scope + (args.requested || asked)], 'no alias download');
    assert.deepEqual(r.puts, []);
  }
  const fresh = await fixture({ hit: 'wrong', online: true });
  assert.equal(fresh.response.status, 200);
  assert.equal(await fresh.response.text(), expected);
  assert.deepEqual(fresh.requests, [scope + asked]);
  assert.deepEqual(fresh.puts, [scope + asked]);
  assert.equal((await fresh.request()).status, 200);
  assert.equal(fresh.requests.length, 1);
  assert.equal(
    (await fixture({ hit: 'wrong', online: true, networkBytes: 'wrong' })).response.status,
    503,
  );
});

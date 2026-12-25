import test from 'node:test';
import assert from 'node:assert/strict';
import { URL } from 'node:url';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const entry = readFileSync('prototypes/corridor/index.html', 'utf8');
const entries = [...entry.matchAll(/<script>([\s\S]*?)<\/script>/g)].filter((m) =>
  m[1].includes('serviceWorker.register'),
);
assert.equal(entries.length, 1);
function execute(url, { secure = true, available = true } = {}) {
  const location = new URL(url),
    hits = [],
    events = [];
  const register = async (p, opts) =>
    hits.push([new URL(p, location).href, new URL(opts?.scope || '.', location).href]);
  const navigator = available ? { serviceWorker: { register } } : {};
  runInNewContext(entries[0][1], {
    location,
    isSecureContext: secure,
    navigator,
    addEventListener: (e, f) => {
      assert.equal(e, 'load');
      events.push(f);
    },
  });
  assert.equal(hits.length, 0);
  for (const fire of events) fire();
  return hits;
}
test('HTTPS keeps the original subdirectory and waits for load', () => {
  for (const path of ['/Bunki-app/', '/Bunki-app/index.html', '/Bunki-app/?entry=shelf', '/']) {
    const url = 'https://example.invalid' + path;
    assert.deepEqual(execute(url), [[new URL('sw.js', url).href, new URL('.', url).href]]);
    assert.deepEqual(execute(url, { available: false }), []);
  }
});
test('ordinary verifier and non-loopback HTTP pages stay worker free', () => {
  const loop = 'http://127.0.0.1:50112';
  for (const path of [
    '/',
    '/index.html',
    '/?entry=shelf',
    '/next',
    '/nextish/',
    '/next/a/',
    '/next/child.html',
    '/other/',
    '/next/other/index.html',
    '/Next/',
    '/next%2F',
  ])
    assert.deepEqual(execute(loop + path), [], path);
  for (const h of [
    'localhost',
    '[::1]',
    '127.0.0.2',
    'example.invalid',
    '127.0.0.1.example.invalid',
  ])
    assert.deepEqual(execute('http://' + h + ':50112/next/'), [], h);
  for (const path of ['/next/', '/next/index.html']) {
    assert.deepEqual(execute(loop + path, { secure: false }), []);
    assert.deepEqual(execute(loop + path, { available: false }), []);
  }
  assert.deepEqual(execute('file:///next/'), []);
});
test('candidate previews on r2.dev keep no worker, so each open shows the latest push', () => {
  for (const path of ['/', '/index.html', '/?entry=shelf'])
    assert.deepEqual(
      execute('https://pub-0123456789abcdef0123456789abcdef.r2.dev' + path),
      [],
      path,
    );
  assert.deepEqual(execute('https://r2.dev.example.invalid/'), [
    ['https://r2.dev.example.invalid/sw.js', 'https://r2.dev.example.invalid/'],
  ]);
});
test('the isolated secure Mac preview installs only its own offline shelf', () => {
  for (const port of [11999, 25558])
    for (const path of [
      '/next/',
      '/next/index.html',
      '/next/?entry=shelf&ui=bi',
      '/next/index.html#me',
    ]) {
      const loop = 'http://127.0.0.1:' + port;
      assert.deepEqual(execute(loop + path), [[loop + '/next/sw.js', loop + '/next/']], path);
    }
});

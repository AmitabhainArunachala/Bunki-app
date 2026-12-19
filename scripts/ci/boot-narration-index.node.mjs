import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const root = 'prototypes/corridor/';
const sw = readFileSync(root + 'sw.js', 'utf8');
const file = 'audio/article-narration.json';
const startup = readFileSync(root + 'corridor.js', 'utf8');
const roster = JSON.parse(readFileSync(root + file, 'utf8'));

function boot() {
  const take = (start, end) => {
    const a = sw.indexOf(start),
      b = sw.indexOf(end, a);
    assert.ok(a >= 0 && b > a, start);
    return sw.slice(a, b);
  };
  const pre = take('const PRECACHE_URLS =', 'const IDENTITY_URL');
  const lists = ['SHELL', 'BOOT_DATA', 'GUIDED_ROOM', 'SPEAK_ROOM']
    .map((n) => take('const ' + n + ' = [', '];') + '];')
    .join('\n');
  return vm.runInNewContext(
    [
      lists,
      pre,
      take('function requiredBootUrls(', 'function isScopeClient('),
      '({local:[...PRECACHE_URLS],bound:requiredBootUrls({entries:new Map([[1,{path:"audio/narration/example.m4a"}]])})})',
    ].join('\n'),
    { URL, SCOPE: 'https://example.test/app/', guidedAsset: () => false },
  );
}

test('the same article index used on a first paint is verified at install before either offline handoff', () => {
  assert.equal(roster.v, 2);
  assert.ok(Object.keys(roster.articles).length > 0);
  assert.match(startup, /fetch\('audio\/article-narration\.json'\)/);
  for (const paths of Object.values(boot())) {
    const audio = Array.from(paths, (s) => new URL(s).pathname.slice(5)).filter((s) =>
      s.startsWith('audio/'),
    );
    assert.deepEqual(audio, [file], 'the clip bytes and unbound legacy roster must stay lazy');
  }
});
test('bound install and activation both require the authenticated boot set', () => {
  assert.ok(
    sw.includes('await verifiedResponse(await networkAsset(url), release.entries.get(url))'),
  );
  assert.ok(
    sw.includes('const required = [...requiredBootUrls(release), IDENTITY_URL, WORKER_URL]'),
  );
  assert.match(sw, /\.\.\.BOOT_DATA[^\n]*\]\) \{\s*if \(!entries\.has\(assetUrl\(path\)\)\) throw/);
});

// scripts/whole-check.mjs on made-up builds: a good one passes, and each kind of fault is named.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import { buildWhole } from '../build-whole.mjs';
import { checkWhole } from '../whole-check.mjs';

const ours = (path) =>
  readFileSync(new URL(`../../prototypes/corridor/${path}`, import.meta.url), 'utf8');
const sha = (body) => createHash('sha256').update(body).digest('hex');
const worker = ours('sw.js');
/** Every file that the app's own offline worker keeps for a visit without a network. */
const kept = (() => {
  const context = vm.createContext({
    self: { registration: { scope: 'https://x.test/' }, addEventListener() {} },
    URL,
  });
  vm.runInContext(`self.KAIRO_ASSET_VERSION = "${'c'.repeat(64)}";\n${worker}`, context);
  return vm.runInContext(
    "[...SHELL.filter((p) => p !== '.'), ...BOOT_DATA, ...GUIDED_ROOM, ...SPEAK_ROOM]",
    context,
  );
})();
const HOME = ['', 'Users', 'someone', 'notes.txt'].join('/');
const KEY = `ghp_${'a1B2'.repeat(9)}`;

/** A made-up build. `more`: files to add or change, by their place under site/ or sky/ (null: left out). */
async function world(more = {}) {
  const root = mkdtempSync(join(tmpdir(), 'whole-check-'));
  const lay = (path, body = 'x') => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  };
  const place = /^ *<!-- first moment of the new sky.*$/mu.exec(ours('index.html'))[0];
  const page = `<!doctype html>\n${place}\n<body>`;
  const files = {
    ...Object.fromEntries(kept.map((path) => [`site/${path}`, 'x'])),
    'site/build-identity.json': JSON.stringify({
      schemaVersion: 1,
      product: 'KAIRO',
      gitSha: 'a'.repeat(40),
      buildId: 'b1',
    }),
    'site/sw.js': `self.KAIRO_ASSET_VERSION = "${'c'.repeat(64)}";\n${worker}`,
    'site/index.html': page,
    'site/404.html': page,
    'site/sky/mount.mjs': 'export {}',
    'site/sky/night-door.mjs': ours('sky/night-door.mjs'),
    'sky/owners/bridge/bridge.mjs': 'export {}',
    'sky/owners/bridge/bridge.css': '',
    'sky/owners/bridge/first-light.css': '',
    'sky/owners/bridge/first-light.mjs': '',
    'sky/owners/voice/say.mjs': '',
    'sky/recordings/map.json': '{}',
    [`sky/recordings/${'ab'.repeat(32)}.mp3`]: 'sound',
    'sky/voice-route.json': '{}',
    ...more,
  };
  for (const [path, body] of Object.entries(files)) if (body !== null) lay(path, body);
  const out = join(root, 'out');
  await buildWhole({ site: join(root, 'site'), sky: join(root, 'sky'), out });
  const said = [];
  const check = (options) =>
    checkWhole(out, {
      walk: false,
      repository: join(root, 'public'),
      say: (line) => said.push(line),
      ...options,
    });
  return { root, out, lay, said, check, end: () => rmSync(root, { recursive: true, force: true }) };
}

test('a good build passes; what the public repository carries already is only counted', async () => {
  const w = await world({ 'site/data/old.json': JSON.stringify({ from: HOME }) });
  try {
    w.lay('public/data/old.json', JSON.stringify({ from: HOME }));
    assert.deepEqual(await w.check(), [], w.said.join('\n'));
    assert.equal(w.said.filter((line) => line.startsWith('ok  ')).length, 5);
    assert.match(w.said.join('\n'), /nothing new; to know: a home folder path in 1 files/u);
    assert.match(w.said.at(-1), /^GOOD, but nobody has walked it: /u);
  } finally {
    w.end();
  }
});

test('each fault is named', async () => {
  const first = async (w, change) => {
    // the page and the list that names it, changed together: only what the page asks for is wrong then
    const list = JSON.parse(readFileSync(join(w.out, 'whole-identity.json'), 'utf8'));
    const page = change(readFileSync(join(w.out, 'index.html'), 'utf8'));
    writeFileSync(join(w.out, 'index.html'), page);
    const row = list.files.find((f) => f.path === 'index.html');
    Object.assign(row, { bytes: Buffer.byteLength(page), sha256: sha(page) });
    writeFileSync(join(w.out, 'whole-identity.json'), JSON.stringify(list));
  };
  for (const [what, line, more, spoil] of [
    [
      'files',
      /corridor\.js is not the file that was built/u,
      {},
      (w) => writeFileSync(join(w.out, 'corridor.js'), 'y'),
    ],
    ['files', /left\.txt is in no list/u, {}, (w) => writeFileSync(join(w.out, 'left.txt'), '')],
    ['files', /corridor\.js is missing/u, {}, (w) => rmSync(join(w.out, 'corridor.js'))],
    [
      'size',
      /data\/heavy\.json \(26\.0 MiB\)/u,
      { 'site/data/heavy.json': Buffer.alloc(26 * 2 ** 20, 32) },
    ],
    [
      'private',
      /a home folder path in _night\/voice\/say\.mjs/u,
      { 'sky/owners/voice/say.mjs': `// ${HOME}` },
    ],
    ['private', /a key in extra\.js/u, { 'site/extra.js': `const key = '${KEY}';` }],
    ['offline', /the worker refuses: .*corridor\.css/u, { 'site/corridor.css': null }],
    [
      'opening',
      /\/gone\.mjs/u,
      {},
      (w) => first(w, (page) => `${page}\nwindow.__bunkiFirstWave = {"modules":["/gone.mjs"]};`),
    ],
    [
      'opening',
      /the mark of the new sky in index\.html/u,
      {},
      (w) =>
        first(
          w,
          (page) =>
            `${page.replace(/<html[^>]*>/u, '')}<html lang="en"><script>'newSky' in document.documentElement.dataset</script>`,
        ),
    ],
  ]) {
    const w = await world(more);
    try {
      await spoil?.(w);
      const bad = await w.check();
      assert.ok(bad.includes(what), `${what}: ${w.said.join('\n')}`);
      assert.match(
        w.said.find((said) => said.startsWith(`NO  ${what}`)),
        line,
      );
      assert.match(w.said.at(-1), /^NOT GOOD /u);
    } finally {
      w.end();
    }
  }
});

test('the walk runs four times on the served folder, behind the command it is given', async () => {
  const w = await world();
  try {
    // a stand-in for the queue: it looks at the served folder and writes down what it was asked for
    w.lay(
      'queue.mjs',
      `import { appendFileSync } from 'node:fs';
const given = Object.fromEntries(process.argv.slice(2).filter((a) => /^[A-Z]+=/.test(a)).map((a) => a.split(/=(.*)/s)));
const page = await fetch(given.URL);
const part = await fetch(given.URL + 'corridor.js', { headers: { range: 'bytes=0-0' } });
const none = await fetch(given.URL + 'nothing.js');
appendFileSync(process.env.SEEN, [given.SIZE, given.ENGINE, page.status, page.headers.get('content-type'), part.status, part.headers.get('content-range'), none.status, process.argv.at(-1).split('/').pop()].join(' ') + '\\n');
process.exit(given.ENGINE === 'webkit' && given.SIZE === '393x659' ? 1 : 0);
`,
    );
    process.env.SEEN = join(w.root, 'seen.txt');
    const bad = await w.check({ walk: true, via: [process.execPath, join(w.root, 'queue.mjs')] });
    assert.deepEqual(bad, ['walk']);
    const row = (size, engine) =>
      `${size} ${engine} 200 text/html; charset=utf-8 206 bytes 0-0/1 404 whole-walk.mjs`;
    assert.deepEqual(readFileSync(process.env.SEEN, 'utf8').trim().split('\n'), [
      row('393x659', 'webkit'),
      row('393x659', 'chromium'),
      row('1716x930', 'webkit'),
      row('1716x930', 'chromium'),
    ]);
    assert.match(w.said.at(-2), /1 of 4 did not end well/u);
  } finally {
    delete process.env.SEEN;
    w.end();
  }
});

// scripts/build-whole.mjs on made-up folders: one static folder, the switch on, hashes kept, refusals leave nothing.
/* global Headers, Request, Response, TextDecoder, TextEncoder */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, webcrypto } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { buildWhole, dress } from '../build-whole.mjs';
import { entryDisagrees } from '../word-entries-agree.mjs';

const door = readFileSync(
  new URL('../../prototypes/corridor/sky/night-door.mjs', import.meta.url),
  'utf8',
);
const clip = `${'ab'.repeat(32)}.mp3`;
const plainWorker = readFileSync(
  new URL('../../prototypes/corridor/sw.js', import.meta.url),
  'utf8',
);
const oldStamp = `self.KAIRO_ASSET_VERSION = "${'c'.repeat(64)}";\n`;
const sha = (body) => createHash('sha256').update(body).digest('hex');
/** the app's own offline worker, running outside a browser: its functions, with no network and no store */
function workerOf(text) {
  const context = vm.createContext({
    self: { registration: { scope: 'https://example.test/' }, addEventListener() {} },
    crypto: webcrypto,
    Headers,
    Request,
    Response,
    TextDecoder,
    TextEncoder,
    URL,
  });
  vm.runInContext(text, context);
  return context;
}
const boot = vm.runInContext(
  "[...SHELL.filter((p) => p !== '.'), ...BOOT_DATA, ...GUIDED_ROOM, ...SPEAK_ROOM]",
  workerOf(plainWorker),
);
function world() {
  const root = mkdtempSync(join(tmpdir(), 'whole-'));
  const lay = (path, body = 'x') => (
    mkdirSync(dirname(join(root, path)), { recursive: true }),
    writeFileSync(join(root, path), body)
  );
  lay(
    'site/build-identity.json',
    JSON.stringify({
      schemaVersion: 1,
      product: 'KAIRO',
      gitSha: 'a'.repeat(40),
      buildId: 'b1',
      sourceDirty: false,
    }),
  );
  for (const path of boot) lay(`site/${path}`);
  lay('site/sw.js', oldStamp + plainWorker);
  const place = readFileSync(
    new URL('../../prototypes/corridor/index.html', import.meta.url),
    'utf8',
  ).match(/^ *<!-- first moment of the new sky.*$/mu)[0];
  for (const page of ['index.html', '404.html'])
    lay(`site/${page}`, `<!doctype html>\n${place}\n<body>`);
  lay('site/sky/mount.mjs', 'export {}');
  lay('site/sky/night-door.mjs', door);
  for (const f of [
    'bridge/bridge.mjs',
    'bridge/bridge.css',
    'bridge/first-light.css',
    'voice/say.mjs',
    'air/yama.webp',
    'words/00.json',
    'bridge/notes.md',
  ])
    lay(`sky/owners/${f}`);
  lay('sky/owners/bridge/first-light.mjs', "document.title = '$&';\n");
  lay('sky/recordings/map.json', '{}');
  lay(`sky/recordings/${clip}`, 'sound');
  lay('sky/recordings/stray.txt');
  lay('sky/voice-route.json', '{"voice":false,"recordings":"/api/recordings/map.json"}');
  lay('site/sky/kyoto/kyoto.mjs', 'the app’s own street');
  lay('site/api/voice-route.json', '{"voice":false}');
  lay('site/sky/kyoto/assets/own.webp');
  for (const f of ['kyoto.mjs', 'kyoto.css', 'assets/new.webp']) lay(`street/${f}`, 'new street');
  return {
    root,
    lay,
    site: join(root, 'site'),
    sky: join(root, 'sky'),
    street: join(root, 'street'),
    out: join(root, 'out'),
  };
}

const wave = {
  app: ['/corridor.js', '/gone.mjs'],
  sky: ['bridge/bridge.mjs'],
  boot: ['/journey-lifecycle.mjs'],
  data: ['/data/manifest.json', '/data/gone.json'],
  pictures: ['air/yama.webp'],
};
const listOf = (page) =>
  JSON.parse(/window\.__bunkiFirstWave = (\{.*\});/u.exec(readFileSync(page, 'utf8'))[1]);

test('the page asks at once for what the sky’s list names and for what those files import, nearest first', async () => {
  const w = world();
  try {
    w.lay('site/corridor.js', "import a from './modules/near.mjs';\nconst b = 1;");
    w.lay('site/modules/near.mjs', "import{far}from'./far.mjs';export*from'../corridor.js'");
    w.lay('site/modules/far.mjs', "const later = () => import('./not-now.mjs');");
    w.lay('site/modules/not-now.mjs');
    w.lay(
      'sky/owners/bridge/bridge.mjs',
      "import '/modules/far.mjs'\nimport { say } from '../voice/say.mjs'",
    );
    w.lay('sky/owners/bridge/wave.json', JSON.stringify(wave));
    const id = await buildWhole({ site: w.site, sky: w.sky, out: w.out });
    for (const page of ['index.html', '404.html'])
      assert.deepEqual(listOf(join(w.out, page)), {
        modules: [
          '/corridor.js',
          '/modules/near.mjs',
          '/modules/far.mjs',
          '/journey-lifecycle.mjs',
          '/_night/bridge/bridge.mjs',
          '/_night/voice/say.mjs',
        ],
        styles: ['/_night/bridge/bridge.css'],
        data: ['/data/manifest.json'],
        pictures: ['/_night/air/yama.webp'],
      });
    const text = readFileSync(join(w.out, 'index.html'), 'utf8');
    assert.ok(text.indexOf('__bunkiFirstWave') < text.indexOf("document.title = '$&'"));
    assert.deepEqual(id.first, { files: 9, missing: ['/gone.mjs', '/data/gone.json'] });
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('a list that names a file the sky no longer has stops the build; without a list nothing is asked for early', async () => {
  const w = world();
  try {
    const plain = await buildWhole({ site: w.site, sky: w.sky, out: w.out });
    assert.equal(plain.first, null);
    assert.ok(!readFileSync(join(w.out, 'index.html'), 'utf8').includes('__bunkiFirstWave'));
    w.lay('sky/owners/bridge/wave.json', JSON.stringify({ ...wave, pictures: ['air/old.webp'] }));
    await assert.rejects(
      buildWhole({ site: w.site, sky: w.sky, out: `${w.out}-2` }),
      /names what is not there: air\/old\.webp/u,
    );
    w.lay('sky/owners/bridge/wave.json', JSON.stringify({ ...wave, boot: undefined }));
    await assert.rejects(
      buildWhole({ site: w.site, sky: w.sky, out: `${w.out}-2` }),
      /has no list for: boot/u,
    );
    assert.ok(!existsSync(`${w.out}-2`));
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('one folder: site, sky, clips and street, with the switch on and every hash true', async () => {
  const w = world();
  try {
    const id = await buildWhole({ site: w.site, sky: w.sky, street: w.street, out: w.out });
    const paths = id.files.map((f) => f.path);
    for (const p of [
      'index.html',
      '_night/bridge/bridge.mjs',
      '_night/words/00.json',
      `api/recordings/${clip}`,
      'api/recordings/map.json',
      'api/voice-route.json',
      'sky/kyoto/kyoto.mjs',
      'sky/kyoto/assets/new.webp',
      'sky/night-door.mjs',
    ])
      assert.ok(paths.includes(p), p);
    assert.ok(
      !paths.includes('_night/bridge/notes.md') && !paths.includes('api/recordings/stray.txt'),
      'only served kinds',
    );
    assert.equal(readFileSync(join(w.out, 'sky/kyoto/kyoto.mjs'), 'utf8'), 'new street');
    assert.ok(!paths.includes('sky/kyoto/assets/own.webp'), 'nothing of the old street is left');
    assert.match(
      readFileSync(join(w.out, 'api/voice-route.json'), 'utf8'),
      /recordings/u,
      'the answer that names the recordings, not the site’s own',
    );
    for (const f of id.files)
      assert.equal(
        createHash('sha256')
          .update(readFileSync(join(w.out, f.path)))
          .digest('hex'),
        f.sha256,
        f.path,
      );
    for (const page of ['index.html', '404.html'])
      assert.equal(
        readFileSync(join(w.out, page), 'utf8'),
        "<!doctype html>\n    <style>\nx    </style>\n    <script>\ndocument.title = '$&';\n    </script>\n<body>",
        'the first moment stands in its place, letter for letter',
      );
    assert.match(
      readFileSync(join(w.site, 'index.html'), 'utf8'),
      /empty here/u,
      'the site keeps its own page',
    );
    assert.equal(id.site.gitSha, 'a'.repeat(40));
    assert.deepEqual(id.recordings, { clips: 1, mapSha256: sha('{}') });
    assert.equal(id.voiceRouteSha256, sha(readFileSync(join(w.sky, 'voice-route.json'))));
    assert.deepEqual(
      JSON.parse(readFileSync(join(w.out, 'whole-identity.json'), 'utf8')).door,
      id.door,
    );
    const opened = await import(pathToFileURL(join(w.out, 'sky/night-door.mjs')).href);
    assert.deepEqual(opened.nightPlan(), {
      bridge: '/_night/bridge/bridge.mjs',
      styles: ['/_night/bridge/bridge.css'],
      modules: ['/_night/voice/say.mjs'],
      pictures: ['/_night/air/yama.webp'],
    });
    const offline = JSON.parse(readFileSync(join(w.out, 'whole-offline.json'), 'utf8'));
    assert.ok(
      offline.shell.some(([p]) => p === '_night/bridge/bridge.mjs') &&
        !offline.shell.some(([p]) => p.endsWith('.mp3')),
    );
    assert.equal(offline.recordings.files, 2);
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('the app’s own offline worker accepts the whole folder and names the new sky, the street and the open door', async () => {
  const w = world();
  try {
    const before = ['sw.js', 'build-identity.json'].map((f) => readFileSync(join(w.site, f)));
    await buildWhole({ site: w.site, sky: w.sky, street: w.street, out: w.out, link: true });
    const read = (f) => readFileSync(join(w.out, f));
    const release = (identity) => {
      const worker = workerOf(read('sw.js').toString());
      return worker.validateRelease(new Response(identity), new Response(read('sw.js')));
    };
    const { entries } = await release(read('build-identity.json'));
    for (const f of ['sky/night-door.mjs', '_night/bridge/bridge.mjs', 'sky/kyoto/kyoto.mjs'])
      assert.equal(entries.get(`https://example.test/${f}`)?.sha256, sha(read(f)), f);
    assert.ok(
      ![...entries.keys()].some((url) => url.includes('/api/')),
      'clips are not in the list',
    );
    // the list the site came with is refused, which is what a second visit over https met before
    await assert.rejects(release(before[1]));
    assert.deepEqual(
      ['sw.js', 'build-identity.json'].map((f) => readFileSync(join(w.site, f))),
      before,
      'the site build itself is untouched, though its files are linked',
    );
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('only the named parts are linked, and the street’s commit is that of the folder it was built from', async () => {
  const w = world();
  const git = (...a) =>
    execFileSync(
      'git',
      [
        '-C',
        join(w.root, 'source'),
        '-c',
        'user.name=t',
        '-c',
        'user.email=test@example.com',
        ...a,
      ],
      {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, HOME: w.root },
      },
    ).trim();
  try {
    w.lay('source/street.js');
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'street');
    const id = await buildWhole({
      ...w,
      streetSource: join(w.root, 'source'),
      link: ['site', 'street'],
    });
    const links = (path) => statSync(join(w.out, path)).nlink;
    assert.deepEqual(
      [
        'sky/mount.mjs',
        'sky/kyoto/kyoto.mjs',
        '_night/bridge/bridge.mjs',
        'api/recordings/map.json',
      ].map(links),
      [2, 2, 1, 1],
    );
    assert.deepEqual(id.street, { commit: git('rev-parse', 'HEAD'), dirty: false });
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

/** One finished word entry in a folder of its own, for a site that has the place for it. */
function entriesOf(w, more = {}) {
  w.lay('site/word-entries/index.json', '{"v":1,"entries":[]}');
  const files = {
    'README.md': 'a note for the people who make them',
    'index.json': JSON.stringify({
      v: 1,
      entries: [{ seq: '9', word: '試す', reading: 'ためす', slug: 'tamesu' }],
    }),
    'shared/mount.mjs': 'export const mount = 1;',
    'shared/entry.css': '',
    'shared/fonts.css': '',
    'works/print.webp': '',
    'tamesu/entry.json': JSON.stringify({
      html: forms(TAMESU),
      voice: { 試す: 'c1', ためす: 'c1' },
    }),
    'tamesu/voice/c1.mp3': 'sound',
    'tamesu/art/one.webp': '',
    ...more,
  };
  for (const [path, body] of Object.entries(files))
    if (body !== null) w.lay(`entries/${path}`, body);
  return join(w.root, 'entries');
}

test('finished word entries take the place of the site’s empty list, and no visit without a network keeps them', async () => {
  const w = world();
  try {
    const entries = entriesOf(w);
    const id = await buildWhole({ site: w.site, sky: w.sky, entries, out: w.out });
    const laid = id.files.filter((f) => f.path.startsWith('word-entries/'));
    assert.deepEqual(
      laid.map((f) => f.path.slice('word-entries/'.length)),
      [
        'index.json',
        'shared/entry.css',
        'shared/fonts.css',
        'shared/mount.mjs',
        'tamesu/art/one.webp',
        'tamesu/entry.json',
        'tamesu/voice/c1.mp3',
        'works/print.webp',
      ],
    );
    assert.ok(laid.every((f) => f.part === 'entries'));
    const read = (path) => readFileSync(join(w.out, path));
    assert.deepEqual(id.entries, {
      words: ['試す'],
      listSha256: sha(readFileSync(join(entries, 'index.json'))),
    });
    // the offline worker serves only what its list names; the list for a visit without a network counts them
    const { entries: known } = await workerOf(read('sw.js').toString()).validateRelease(
      new Response(read('build-identity.json')),
      new Response(read('sw.js')),
    );
    assert.equal(
      known.get('https://example.test/word-entries/tamesu/entry.json')?.sha256,
      sha(read('word-entries/tamesu/entry.json')),
    );
    const offline = JSON.parse(read('whole-offline.json'));
    assert.deepEqual(offline.entries, { folder: 'word-entries/', files: 8 });
    assert.ok(!offline.shell.some(([path]) => path.startsWith('word-entries/')));

    // without the folder the site's own list stands, and stays in the offline list
    const plain = join(w.root, 'plain');
    assert.equal((await buildWhole({ site: w.site, sky: w.sky, out: plain })).entries, null);
    const left = JSON.parse(readFileSync(join(plain, 'whole-offline.json'), 'utf8'));
    assert.ok(left.shell.some(([path]) => path === 'word-entries/index.json') && !left.entries);
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('word entries that would open an empty page are refused', async () => {
  const index = (rows) => ({ 'index.json': JSON.stringify({ v: 1, entries: rows }) });
  const row = { seq: '9', word: '試す', reading: 'ためす', slug: 'tamesu' };
  for (const [what, more, spoil] of [
    ['the word entries’ list', { 'index.json': null }],
    ['names no word', index([])],
    ['without its word, reading, number or folder', index([{ ...row, reading: '' }])],
    ['without its word, reading, number or folder', index([{ ...row, slug: '../sky' }])],
    ['the entry of 試す', { 'tamesu/entry.json': null }],
    ['a recording of 試す', { 'tamesu/voice/c1.mp3': null }],
    ['shared/mount.mjs', { 'shared/mount.mjs': null }],
    [
      'word pages and the app disagree, 1 times: 試す is read こころみる',
      index([{ ...row, reading: 'こころみる' }]),
    ],
    ['older than its place', {}, (w) => rmSync(join(w.site, 'word-entries/index.json'))],
  ]) {
    const w = world();
    try {
      const entries = entriesOf(w, more);
      spoil?.(w);
      await assert.rejects(
        buildWhole({ site: w.site, sky: w.sky, entries, out: w.out }),
        (e) => e.message.includes(what),
        what,
      );
      assert.ok(!readdirSync(w.root).some((name) => name.startsWith('out')), what);
    } finally {
      rmSync(w.root, { recursive: true, force: true });
    }
  }
});

/** The journal's page in a folder of its own, for a site that has the shut door to it. */
function journalOf(w, more = {}) {
  w.lay('site/journal/door.json', '{"v":1,"open":false}');
  const files = {
    'door.json': '{ "v": 1, "open": true }',
    'index.html': '<!doctype html><title>journal</title>',
    'page.js': 'export const page = 1;',
    'page.css': '',
    'img/kyoto.webp': 'a print',
    'img/.DS_Store': '',
    ...more,
  };
  for (const [path, body] of Object.entries(files))
    if (body !== null) w.lay(`journal/${path}`, body);
  return join(w.root, 'journal');
}

test('the journal’s page takes the place of the shut door, and the offline worker knows it', async () => {
  const w = world();
  try {
    const journal = journalOf(w);
    const id = await buildWhole({ site: w.site, sky: w.sky, journal, out: w.out });
    const laid = id.files.filter((f) => f.path.startsWith('journal/'));
    assert.deepEqual(
      laid.map((f) => [f.path, f.part]),
      ['door.json', 'img/kyoto.webp', 'index.html', 'page.css', 'page.js'].map((name) => [
        `journal/${name}`,
        'journal',
      ]),
    );
    const read = (path) => readFileSync(join(w.out, path));
    assert.equal(JSON.parse(read('journal/door.json')).open, true);
    assert.deepEqual(id.journal, { files: 5, pageSha256: sha(read('journal/page.js')) });
    // the worker answers the journal's address with the journal only when its list names the page
    const { entries: known } = await workerOf(read('sw.js').toString()).validateRelease(
      new Response(read('build-identity.json')),
      new Response(read('sw.js')),
    );
    for (const { path } of laid)
      assert.equal(known.get(`https://example.test/${path}`)?.sha256, sha(read(path)), path);
    const offline = JSON.parse(read('whole-offline.json'));
    assert.ok(offline.shell.some(([path]) => path === 'journal/index.html'));

    // without the folder the door stays shut
    const plain = join(w.root, 'plain');
    assert.equal((await buildWhole({ site: w.site, sky: w.sky, out: plain })).journal, null);
    assert.equal(JSON.parse(readFileSync(join(plain, 'journal/door.json'), 'utf8')).open, false);
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('a journal that is not its page alone, or that nothing would open, is refused', async () => {
  for (const [what, more, spoil] of [
    ['holds more than its page: book.json', { 'book.json': '{"v":1,"pages":[]}' }],
    ['holds more than its page: img/me.jpg', { 'img/me.jpg': '' }],
    ['holds more than its page: old/book.json', { 'old/book.json': '' }],
    ['the journal’s page.js', { 'page.js': null }],
    ['the journal’s door.json', { 'door.json': null }],
    ['does not open its door', { 'door.json': '{"v":1,"open":false}' }],
    ['older than its door', {}, (w) => rmSync(join(w.site, 'journal/door.json'))],
  ]) {
    const w = world();
    try {
      const journal = journalOf(w, more);
      spoil?.(w);
      await assert.rejects(
        buildWhole({ site: w.site, sky: w.sky, journal, out: w.out }),
        (e) => e.message.includes(what),
        what,
      );
      assert.ok(!readdirSync(w.root).some((name) => name.startsWith('out')), what);
    } finally {
      rmSync(w.root, { recursive: true, force: true });
    }
  }
});

test('clips in a voice the app no longer agrees to stay out; the site keeps them', async () => {
  const w = world();
  try {
    const lock = { voices: { old: {} }, narration: { voices: { new: {} } } };
    w.lay('site/audio/voice-lock.json', JSON.stringify(lock));
    const clips = ['w/old/a.m4a', 's/old/b.m4a', 'w/new/a.m4a', 'narration/old/c.m4a'];
    for (const name of clips) w.lay(`site/audio/${name}`);
    const id = await buildWhole({ site: w.site, sky: w.sky, out: w.out });
    assert.deepEqual(
      clips.filter((name) => existsSync(join(w.out, 'audio', name))),
      ['w/new/a.m4a', 'narration/old/c.m4a'],
    );
    assert.equal(id.site.clipsLeftOut, 2);
    const named = readFileSync(join(w.out, 'build-identity.json'), 'utf8');
    assert.ok(named.includes('audio/w/new/a.m4a') && !named.includes('audio/w/old/a.m4a'));
    assert.ok(existsSync(join(w.site, 'audio/w/old/a.m4a')));
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('refused with nothing left behind when a part is missing', async () => {
  for (const [what, spoil] of [
    ['the recordings’ map', (w) => rmSync(join(w.sky, 'recordings/map.json'))],
    ['the recordings', (w) => rmSync(join(w.sky, `recordings/${clip}`))],
    ['bridge/bridge.mjs', (w) => rmSync(join(w.sky, 'owners/bridge/bridge.mjs'))],
    ['the door', (w) => rmSync(join(w.site, 'sky/night-door.mjs'))],
    ['not the shut door', (w) => w.lay('site/sky/night-door.mjs', 'export const NIGHT = {};\n')],
    ['no stamp', (w) => w.lay('site/sw.js', plainWorker)],
    ['no place for the sky’s first moment', (w) => w.lay('site/404.html', '<!doctype html>')],
    ['first-light.css', (w) => rmSync(join(w.sky, 'owners/bridge/first-light.css'))],
    ['its own place', (w) => w.lay('sky/owners/bridge/first-light.mjs', "'</script>'")],
    ['the street’s kyoto.css', (w) => rmSync(join(w.street, 'kyoto.css'))],
    ['no content type', (w) => w.lay('site/tool.exe')],
    ['already stands', (w) => mkdirSync(w.out)],
    ['the limit', (w) => (w.limit = 1e-9)],
    ['inside a repository', (w) => execFileSync('git', ['init', '-q', w.root])],
  ]) {
    const w = world();
    try {
      spoil(w);
      const before = readdirSync(w.root).sort();
      await assert.rejects(
        () =>
          buildWhole({
            site: w.site,
            sky: w.sky,
            street: w.street,
            out: w.out,
            limitGiB: w.limit ?? 6,
          }),
        (e) => e.message.includes(what),
        what,
      );
      assert.deepEqual(readdirSync(w.root).sort(), before, what);
      assert.ok(what === 'already stands' || !existsSync(w.out));
    } finally {
      rmSync(w.root, { recursive: true, force: true });
    }
  }
});

const plainPage = (place = '') =>
  `<!doctype html>\n<html lang="ja" data-live-depth="1">\n  <head>\n    <title>KAIRO</title>\n${place}\n  </head>\n  <body>\n    <div id="app"></div>\n  </body>\n</html>\n`;
const roomsList = {
  title: 'Night rooms',
  weave: ['rooms', 'pages'],
  styles: ['frame.css', 'art/more.css'],
  modules: ['rooms.mjs'],
};

test('the page wears the rooms’ design the sky carries, by address alone, and only once', () => {
  const w = world();
  try {
    const page = plainPage();
    assert.equal(dress(page), page, 'no sky: the page as it came');
    assert.equal(dress(page, { sky: w.sky }), page, 'a sky without the list: the page as it came');
    w.lay('sky/owners/rooms/rooms.json', JSON.stringify(roomsList));
    for (const f of ['frame.css', 'art/more.css', 'rooms.mjs']) w.lay(`sky/owners/rooms/${f}`);
    const worn = dress(page, { sky: w.sky });
    assert.match(worn, /<html data-weave="rooms pages" lang="ja" data-live-depth="1">/u);
    assert.match(worn, /<title>Night rooms<\/title>/u);
    assert.ok(
      worn.includes(
        '    <link rel="stylesheet" href="/_night/rooms/frame.css" />\n    <link rel="stylesheet" href="/_night/rooms/art/more.css" />\n  </head>',
      ),
      'the style sheets close the head, in the list’s order',
    );
    assert.ok(
      worn.includes('    <script type="module" src="/_night/rooms/rooms.mjs"></script>\n  </body>'),
      'the modules close the body',
    );
    assert.equal(dress(worn, { sky: w.sky }), worn, 'a page that wears it is not dressed twice');
    assert.equal(dress(page, { sky: w.sky }), worn, 'the same page and folder give the same page');
    // nothing of the design itself is in the page: addresses only
    assert.equal(/<style|_weave/u.test(worn.replace(page, '')), false);

    w.lay('sky/owners/rooms/rooms.json', JSON.stringify({ ...roomsList, modules: ['gone.mjs'] }));
    assert.throws(() => dress(page, { sky: w.sky }), /names what is not there: gone\.mjs/u);
    w.lay(
      'sky/owners/rooms/rooms.json',
      JSON.stringify({ ...roomsList, styles: ['../bridge/bridge.css'] }),
    );
    assert.throws(() => dress(page, { sky: w.sky }), /names what is not there/u);
    w.lay('sky/owners/rooms/rooms.json', JSON.stringify({ ...roomsList, styles: ['rooms.mjs'] }));
    assert.throws(() => dress(page, { sky: w.sky }), /mixes style sheets and modules/u);
    w.lay('sky/owners/rooms/rooms.json', JSON.stringify({ ...roomsList, weave: ['a b"'] }));
    assert.throws(() => dress(page, { sky: w.sky }), /no plain words/u);
    w.lay('sky/owners/rooms/rooms.json', JSON.stringify(roomsList));
    assert.throws(() => dress('<!doctype html>\n<body>', { sky: w.sky }), /no single place/u);
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('the whole build lays the rooms’ design beside the sky and both pages wear it', async () => {
  const w = world();
  try {
    const place = readFileSync(
      new URL('../../prototypes/corridor/index.html', import.meta.url),
      'utf8',
    ).match(/^ *<!-- first moment of the new sky.*$/mu)[0];
    for (const page of ['index.html', '404.html']) w.lay(`site/${page}`, plainPage(place));
    w.lay('sky/owners/rooms/rooms.json', JSON.stringify(roomsList));
    for (const f of ['frame.css', 'art/more.css', 'rooms.mjs', 'art/desk.webp'])
      w.lay(`sky/owners/rooms/${f}`);
    const id = await buildWhole({ site: w.site, sky: w.sky, out: w.out });
    assert.equal(id.rooms, '/_night/rooms/rooms.json');
    for (const page of ['index.html', '404.html']) {
      const text = readFileSync(join(w.out, page), 'utf8');
      assert.match(text, /<html data-new-sky data-weave="rooms pages" /u, page);
      assert.match(text, /href="\/_night\/rooms\/frame\.css"/u, page);
      assert.match(text, /src="\/_night\/rooms\/rooms\.mjs"/u, page);
      assert.match(text, /first-light|document\.title/u, `${page} keeps the sky’s first moment`);
    }
    // what the pages ask for is in the folder, and the offline worker's list names it with the page that asks
    const named = new Map(
      JSON.parse(readFileSync(join(w.out, 'build-identity.json'), 'utf8')).files.map((f) => [
        f.path,
        f.sha256,
      ]),
    );
    for (const f of ['frame.css', 'art/more.css', 'rooms.mjs', 'art/desk.webp', 'rooms.json'])
      assert.equal(
        named.get(`_night/rooms/${f}`),
        sha(readFileSync(join(w.out, '_night/rooms', f))),
        f,
      );
    assert.equal(named.get('index.html'), sha(readFileSync(join(w.out, 'index.html'))));

    // a list that names a missing file stops the build and leaves nothing
    const again = join(w.root, 'again');
    w.lay('sky/owners/rooms/rooms.json', JSON.stringify({ ...roomsList, styles: ['gone.css'] }));
    await assert.rejects(
      buildWhole({ site: w.site, sky: w.sky, out: again }),
      /names what is not there: gone\.css/u,
    );
    assert.deepEqual(
      readdirSync(w.root).filter((n) => n.startsWith('again')),
      [],
    );
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

/* scripts/word-entries-agree.mjs: a finished word page says the same forms and readings as the app's own rooms. */
const EN = { ます形: 'polite', て形: 'te-form', 可能: 'potential' };
const line = (row) => {
  const [label, form] = row.split(' ');
  return `<div><b lang="ja"><s>${form[0]}</s>${form.slice(1)}</b><span><em>${EN[label] ?? 'form'}</em> <span class="jp" lang="ja">${label}</span></span></div>`;
};
const forms = (rows) =>
  `<section class="band" id="e-forms"><div class="forms">${rows.map(line).join('')}</div><div id="e-pitch">${line('受身 かな')}</div></section>`;
const kanji = (glyph, lines) =>
  `<section class="band" id="e-kanji"><b lang="ja" data-c="kanji.${glyph}">${glyph}</b><p>${lines
    .map(([what, sound]) => `<em>${what}</em> <span class="jp" lang="ja">${sound}</span><br>`)
    .join('')}</p></section>`;
const rows = (text) => text.split('、');
const TODOKU = rows(
  'ます形 届きます、て形 届いて、た形 届いた、ない形 届かない、ば形 届けば、意向形 届こう、使役 届かせる、命令形 届け',
);
const TAMESU = rows(
  'ます形 試します、て形 試して、た形 試した、ない形 試さない、可能 試せる、ば形 試せば、意向形 試そう、受身 試される、使役 試させる、命令形 試せ',
);
const todoku = (table) => entryDisagrees({ word: '届く', reading: 'とどく', html: forms(table) });

test('a page with the forms of the app’s own table agrees', () => {
  assert.deepEqual(todoku(TODOKU), []);
  const agrees = (word, reading, html) =>
    assert.deepEqual(entryDisagrees({ word, reading, html }), [], word);
  const IKU =
    'ます形 行きます、て形 行って、た形 行った、ない形 行かない、可能 行ける、ば形 行けば、意向形 行こう、受身 行かれる、使役 行かせる、命令形 行け';
  agrees('行く', 'いく', forms(rows(IKU)));
  agrees(
    '寒い',
    'さむい',
    forms(rows('く形 寒く、て形 寒くて、た形 寒かった、ない形 寒くない、ば形 寒ければ')),
  );
  // verbs with forms of their own, a noun, a word nobody makes a verb of, a word the lists do not have
  agrees('くれる', 'くれる', forms(rows('ます形 くれます、命令形 くれ')));
  agrees('手紙', 'てがみ', '<p>');
  agrees('交通', 'こうつう', '<p>');
  agrees('〇〇', 'まるまる', '<p>');
  // the lists say とける, the full dictionary ほどける as well
  const HODOKERU =
    'ます形 解けます、て形 解けて、た形 解けた、ない形 解けない、ば形 解ければ、意向形 解けよう';
  const said = entryDisagrees({ word: '解ける', reading: 'ほどける', html: forms(rows(HODOKERU)) });
  assert.ok(!said.some((text) => text.includes('is read')), said.join());
});

test('a form nobody says does not come back on a page, and a form somebody says does not go', () => {
  for (const [table, what] of [
    [
      [...TODOKU.slice(0, 7), '受身 届かれる', ...TODOKU.slice(7)],
      'only on the page 受身 届かれる',
    ],
    [TODOKU.toSpliced(4, 0, '可能 届ける'), 'only on the page 可能 届ける'],
    [TODOKU.toSpliced(4, 1), 'only in the dictionary ば形 届けば'],
    // without 使役 and 命令形 it looks like the table of a noun with する
    [TODOKU.slice(0, 6), 'only in the dictionary 使役 届かせる, 命令形 届け'],
    [[], 'only in the dictionary ます形 届きます'],
    // the right label over another form
    [
      TODOKU.with(2, 'た形 届かれる'),
      'only on the page た形 届かれる; only in the dictionary た形 届いた',
    ],
    [[TODOKU[1], TODOKU[0], ...TODOKU.slice(2)], 'another order'],
  ]) {
    const [said, ...more] = todoku(table);
    assert.match(said, /^届く has other forms on its page than in the dictionary/u, what);
    assert.ok(said.includes(what) && !more.length, said);
  }
  // nobody says 交通する, and 手紙 is a noun: any table on such a page is one too many
  for (const [word, reading] of [
    ['交通', 'こうつう'],
    ['手紙', 'てがみ'],
  ]) {
    const html = forms([`ます形 ${word}します`]);
    assert.equal(entryDisagrees({ word, reading, html }).length, 1, word);
  }
});

test('the reading of the word and of its kanji is the one the app knows', () => {
  assert.equal(entryDisagrees({ word: '届く', reading: 'とどける', html: '' }).length, 1);
  const page = (lines) =>
    entryDisagrees({ word: '手紙', reading: 'てがみ', html: kanji('紙', lines) });
  assert.deepEqual(
    page([
      ['here', 'がみ'],
      ['kun', 'かみ'],
      ['on', 'シ'],
    ]),
    [],
  );
  assert.deepEqual(page([['on', 'ジ']]), [
    '手紙: 紙 has the reading ジ on the page and not in its room',
  ]);
});

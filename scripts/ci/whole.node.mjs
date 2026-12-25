// scripts/whole.mjs on made-up repositories: three commits, one folder, one log, and nothing left when it is refused.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { makeWhole } from '../whole.mjs';

const ours = (path) => new URL(`../../${path}`, import.meta.url);
/** Builders that take what is prepared for them, and say so. */
const SITE_BUILDER = `import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const here = new URL('..', import.meta.url).pathname, out = process.argv[3];
cpSync(here + 'prepared', out, { recursive: true });
const gitSha = execFileSync('git', ['-C', here, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
writeFileSync(out + '/build-identity.json', JSON.stringify({ gitSha, sourceDirty: false }));
console.log('the site builder was here');
`;
const STREET_BUILDER = `import { mkdirSync, writeFileSync } from 'node:fs';
import 'vite'; import 'postcss'; import 'three';
const out = process.argv[3];
mkdirSync(out, { recursive: true });
for (const name of ['kyoto.mjs', 'kyoto.css']) writeFileSync(out + '/' + name, 'the new street');
console.log('the street builder was here');
`;

function world() {
  const root = mkdtempSync(join(tmpdir(), 'one-command-'));
  const lay = (path, body = 'x') => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  };
  const git = (folder, ...args) =>
    execFileSync(
      'git',
      ['-C', join(root, folder), '-c', 'user.name=t', '-c', 'user.email=test@example.com', ...args],
      {
        encoding: 'utf8',
        env: { PATH: process.env.PATH, HOME: root },
        stdio: 'pipe',
      },
    ).trim();
  const commit = (folder) => {
    git(folder, 'add', '.');
    git(folder, 'commit', '-qm', 'now');
    return git(folder, 'rev-parse', 'HEAD');
  };
  lay('app/scripts/build-corridor-site.mjs', SITE_BUILDER);
  copyFileSync(ours('scripts/build-whole.mjs'), join(root, 'app/scripts/build-whole.mjs'));
  const place = /^ *<!-- first moment of the new sky.*$/mu.exec(
    readFileSync(ours('prototypes/corridor/index.html'), 'utf8'),
  )[0];
  for (const page of ['index.html', '404.html'])
    lay(`app/prepared/${page}`, `<!doctype html>\n${place}\n<body>`);
  lay('app/prepared/sw.js', `self.KAIRO_ASSET_VERSION = "${'c'.repeat(64)}";\n`);
  lay('app/prepared/sky/mount.mjs');
  mkdirSync(join(root, 'app/prepared/sky'), { recursive: true });
  copyFileSync(
    ours('prototypes/corridor/sky/night-door.mjs'),
    join(root, 'app/prepared/sky/night-door.mjs'),
  );
  for (const name of [
    'bridge/bridge.mjs',
    'bridge/bridge.css',
    'bridge/first-light.css',
    'bridge/first-light.mjs',
    'voice/say.mjs',
  ])
    lay(`sky/owners/${name}`);
  lay('sky/recordings/map.json', '{}');
  lay(`sky/recordings/${'ab'.repeat(32)}.mp3`);
  lay('sky/voice-route.json', '{}');
  lay('sky/.gitignore', 'recordings/\nvoice-route.json\nstreet/node_modules\n');
  lay('sky/street/build-app.mjs', STREET_BUILDER);
  for (const name of ['vite', 'postcss', 'three']) {
    const at = `sky/street/node_modules/${name}`;
    lay(`${at}/package.json`, JSON.stringify({ name, type: 'module', exports: './index.js' }));
    lay(`${at}/index.js`, 'export {};');
  }
  for (const folder of ['app', 'sky']) git(folder, 'init', '-q');
  return {
    root,
    lay,
    commit,
    at: { app: commit('app'), sky: commit('sky') },
    options: {
      app: join(root, 'app'),
      sky: join(root, 'sky'),
      out: join(root, 'out'),
    },
  };
}

test('one command: three commits, the recordings counted, one log, one line, and only the result stands', async () => {
  const w = world();
  try {
    w.lay('sky/notes/beside.txt', 'the build does not take this, so it need not be committed');
    const before = readdirSync(w.root);
    const made = await makeWhole(w.options);
    assert.deepEqual(readdirSync(w.root).sort(), [...before, 'out', 'out.log'].sort());
    assert.equal(made.site.gitSha, w.at.app);
    assert.deepEqual([made.sky.commit, made.street.commit], [w.at.sky, w.at.sky]);
    const short = (hash) => hash.slice(0, 12);
    assert.ok(
      made.line.includes(
        `app ${short(w.at.app)}, sky ${short(w.at.sky)}, street ${short(w.at.sky)}, ${made.files.length} files`,
      ),
      made.line,
    );
    assert.match(
      made.line,
      new RegExp(
        `1 recordings \\(map ${short(made.recordings.mapSha256)}.* root ${made.rootSha256}$`,
        'u',
      ),
    );
    const log = readFileSync(made.log, 'utf8');
    assert.match(
      log,
      /the street builder was here[\s\S]*the site builder was here[\s\S]*\nwhole build /u,
    );
    assert.equal(
      readFileSync(join(w.options.out, 'sky/kyoto/kyoto.mjs'), 'utf8'),
      'the new street',
    );
  } finally {
    rmSync(w.root, { recursive: true, force: true });
  }
});

test('refused, with nothing built: changes not committed, packages missing, a builder that fails, a commit that moves', async () => {
  for (const [what, spoil] of [
    ['the app has changes that are not committed', (w) => w.lay('app/prepared/extra.js')],
    [
      'the sky has changes that are not committed',
      (w) => w.lay('sky/owners/bridge/bridge.mjs', 'new'),
    ],
    [
      'the sky has changes that are not committed',
      (w) => w.lay('sky/owners/words/words.mjs', 'a file nobody has added'),
    ],
    [
      'the street has changes that are not committed',
      (w) => w.lay('sky/street/build-app.mjs', `${STREET_BUILDER}// new`),
    ],
    ['the output folder already stands', (w) => mkdirSync(w.options.out)],
    [
      'packages are not installed (vite, postcss, three',
      (w) => (w.options.street = join(w.root, 'sky/owners')),
    ],
    [
      'the site could not be built (1):\nno room',
      (w) => (
        w.lay('app/scripts/build-corridor-site.mjs', "console.error('no room'); process.exit(1);"),
        w.commit('app')
      ),
    ],
    [
      'the sky moved from',
      (w) => {
        const sky = join(w.root, 'sky');
        const args = [
          '-C',
          sky,
          '-c',
          'user.name=t',
          '-c',
          'user.email=test@example.com',
          'commit',
          '--allow-empty',
          '-qm',
          'later',
        ];
        const step = `execFileSync('git', ${JSON.stringify(args)});\n`;
        w.lay('app/scripts/build-corridor-site.mjs', SITE_BUILDER + step);
        w.commit('app');
      },
    ],
  ]) {
    const w = world();
    try {
      spoil(w);
      const before = readdirSync(w.root).sort();
      await assert.rejects(makeWhole(w.options), (e) => e.message.includes(what), what);
      assert.deepEqual(
        readdirSync(w.root)
          .filter((name) => name !== 'out.log')
          .sort(),
        before,
        what,
      );
    } finally {
      rmSync(w.root, { recursive: true, force: true });
    }
  }
});

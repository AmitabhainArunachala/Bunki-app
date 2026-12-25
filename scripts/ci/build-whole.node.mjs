// scripts/build-whole.mjs on made-up folders: one static folder, the switch on, hashes kept, refusals leave nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildWhole } from '../build-whole.mjs';

const door = readFileSync(
  new URL('../../prototypes/corridor/sky/night-door.mjs', import.meta.url),
  'utf8',
);
const clip = `${'ab'.repeat(32)}.mp3`;
function world() {
  const root = mkdtempSync(join(tmpdir(), 'whole-'));
  const lay = (path, body = 'x') => (
    mkdirSync(dirname(join(root, path)), { recursive: true }),
    writeFileSync(join(root, path), body)
  );
  lay(
    'site/build-identity.json',
    JSON.stringify({ gitSha: 'a'.repeat(40), buildId: 'b1', sourceDirty: false }),
  );
  lay('site/index.html', '<!doctype html>');
  lay('site/sky/mount.mjs', 'export {}');
  lay('site/sky/night-door.mjs', door);
  for (const f of [
    'bridge/bridge.mjs',
    'bridge/bridge.css',
    'voice/say.mjs',
    'air/tsuki.webp',
    'words/00.json',
    'bridge/notes.md',
  ])
    lay(`sky/owners/${f}`);
  lay('sky/recordings/map.json', '{}');
  lay(`sky/recordings/${clip}`, 'sound');
  lay('sky/recordings/stray.txt');
  lay('sky/voice-route.json', '{}');
  lay('street/street.mjs', 'export {}');
  return {
    root,
    lay,
    site: join(root, 'site'),
    sky: join(root, 'sky'),
    street: join(root, 'street'),
    out: join(root, 'out'),
  };
}

test('one folder: site, sky, clips and street, with the switch on and every hash true', async () => {
  const w = world();
  try {
    const id = buildWhole({ site: w.site, sky: w.sky, street: w.street, out: w.out });
    const paths = id.files.map((f) => f.path);
    for (const p of [
      'index.html',
      '_night/bridge/bridge.mjs',
      '_night/words/00.json',
      `api/recordings/${clip}`,
      'api/recordings/map.json',
      'api/voice-route.json',
      '_street/street.mjs',
      'sky/night-door.mjs',
    ])
      assert.ok(paths.includes(p), p);
    assert.ok(
      !paths.includes('_night/bridge/notes.md') && !paths.includes('api/recordings/stray.txt'),
      'only served kinds',
    );
    for (const f of id.files)
      assert.equal(
        createHash('sha256')
          .update(readFileSync(join(w.out, f.path)))
          .digest('hex'),
        f.sha256,
        f.path,
      );
    assert.equal(id.site.gitSha, 'a'.repeat(40));
    assert.deepEqual(
      JSON.parse(readFileSync(join(w.out, 'whole-identity.json'), 'utf8')).door,
      id.door,
    );
    const opened = await import(pathToFileURL(join(w.out, 'sky/night-door.mjs')).href);
    assert.deepEqual(opened.nightPlan(), {
      bridge: '/_night/bridge/bridge.mjs',
      styles: ['/_night/bridge/bridge.css'],
      modules: ['/_night/voice/say.mjs'],
      pictures: ['/_night/air/tsuki.webp'],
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

test('refused with nothing left behind when a part is missing', () => {
  for (const [what, spoil] of [
    ['the recordings’ map', (w) => rmSync(join(w.sky, 'recordings/map.json'))],
    ['the recordings', (w) => rmSync(join(w.sky, `recordings/${clip}`))],
    ['bridge/bridge.mjs', (w) => rmSync(join(w.sky, 'owners/bridge/bridge.mjs'))],
    ['the door', (w) => rmSync(join(w.site, 'sky/night-door.mjs'))],
    ['not the shut door', (w) => w.lay('site/sky/night-door.mjs', 'export const NIGHT = {};\n')],
    ['the street’s files', (w) => rmSync(join(w.street, 'street.mjs'))],
    ['no content type', (w) => w.lay('site/tool.exe')],
    ['already stands', (w) => mkdirSync(w.out)],
    ['the limit', (w) => (w.limit = 1e-9)],
  ]) {
    const w = world();
    try {
      spoil(w);
      const before = readdirSync(w.root).sort();
      assert.throws(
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

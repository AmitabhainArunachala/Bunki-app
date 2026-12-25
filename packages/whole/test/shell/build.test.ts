import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterAll, describe, expect, it, vi } from 'vitest';

import * as front from '../../src/index';
import { standInDocument } from '../checks/page';

const script = '../../scripts/build-whole-app.mjs';
const { buildWholeApp, lookFrom, strangers, PLATE } = await import(/* @vite-ignore */ script);
const made: string[] = [];
const folder = async () => {
  const at = await mkdtemp(join(tmpdir(), 'bunki-whole-'));
  made.push(at);
  return at;
};
afterAll(() => Promise.all(made.map((at) => rm(at, { recursive: true, force: true }))));

describe('the small build', () => {
  it('writes one folder that is under the plate, with the look cut from the app’s own tokens', async () => {
    const out = await folder();
    const report = await buildWholeApp({ out });
    expect((await readdir(out)).sort()).toEqual([
      'app.js',
      'engine.js',
      'index.html',
      'look.css',
      'plate.json',
      'shell.css',
      'sw.js',
    ]);
    expect(PLATE.firstLineKB).toBe(160);
    expect(report.firstLineKB).toBeLessThan(PLATE.aimKB);
    expect(await readFile(join(out, 'look.css'), 'utf8')).toContain('--ground:');
    expect(await readFile(join(out, 'sw.js'), 'utf8')).toContain(`bunki-whole-${report.build}`);
  });

  it('takes everything through the front door, which holds that and nothing more', async () => {
    const boot = await readFile(new URL('../../src/shell/boot.ts', import.meta.url), 'utf8');
    const [names = '', from] = /import \{([^}]+)\} from '([^']+)'/.exec(boot)?.slice(1) ?? [];
    expect(boot.match(/\bimport\b[^.(]/g)).toHaveLength(1);
    expect(from).toBe('../index');
    expect(Object.keys(front).sort()).toEqual(
      names
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
        .sort(),
    );
  });

  it('carries the shared study engine as its own file, and it opens from there', async () => {
    const out = await folder();
    await buildWholeApp({ out });
    const engine = await front.sharedEngine(pathToFileURL(join(out, 'engine.js')).href);
    expect(engine.api).toBe('nihongo-study-engine/v1');
    expect(engine.dayBounds(Date.UTC(2026, 11, 24, 3), 'Asia/Tokyo').day).toBe('2026-12-24');
  }, 30_000);

  it('the built page starts from its own two files, at its address, with a card from the study engine', async () => {
    const out = await folder();
    await buildWholeApp({ out });
    const page = standInDocument();
    const browser = {
      document: page.document,
      location: { hash: '#/study' },
      history: { replaceState: () => {} },
      localStorage: { getItem: () => null, setItem: () => {} },
      indexedDB: {},
      navigator: { onLine: true },
      addEventListener: () => {},
    };
    for (const [name, value] of Object.entries(browser)) vi.stubGlobal(name, value);
    try {
      await import(/* @vite-ignore */ pathToFileURL(join(out, 'app.js')).href);
      await vi.waitFor(
        () => expect(page.body.find('data-question')?.textContent).toBe('橋'),
        20_000,
      );
    } finally {
      vi.unstubAllGlobals();
    }
    expect(page.body.find('data-shell', 'learner')?.textContent).toContain('·');
  }, 60_000);

  it('broken on purpose: over the plate the build stops and writes nothing', async () => {
    const out = await folder();
    await expect(buildWholeApp({ out, plateKB: 0.5 })).rejects.toThrow(/over the plate/);
    expect(await readdir(out)).toEqual([]);
  });

  it('broken on purpose: a colour of its own is a second look', () => {
    const look = lookFrom(':root {\n  --ink: #000;\n}\n.x {\n  --mine: red;\n}\n');
    expect(look).not.toContain('--mine');
    expect(strangers('a { color: var(--ink); background: var(--mine); }', look)).toEqual([
      '--mine',
    ]);
  });

  it.todo('step 0.2: the plate is counted on a phone at 1 Mbit/s, not only in packed bytes');
  it.todo('step 0.3: fonts and the first sound are counted to the first line');
  it.todo('step 3: 7 MB for an evening, 22 MB once for the dictionary, 192 MB of memory');
  it.todo('step 3: every room is its own piece and is loaded when it is entered');
});

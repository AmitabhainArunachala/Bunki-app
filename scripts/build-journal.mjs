#!/usr/bin/env node
// The journal as a folder of the whole app: its page, and door.json, by which the app shows the door to it.
//
//   node scripts/build-journal.mjs --pictures <folder> --out <new folder>
//
// --pictures  the prints of the road as <name>.webp (PICTURES below); they are in no repository
// --out       a folder that isn't there yet; it's laid at /journal/ in place of the site's own, which says "no journal"
//
// The page asks its helper under /api/journal/ (GET and POST book, POST ask). Nothing in this folder answers there: the
// server of the app hands that address on to the helper where one runs. Without one the page still lets its reader write.
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import process from 'node:process';
import { build } from 'esbuild';

const PAGE = fileURLToPath(new URL('../packages/journal/src/page/', import.meta.url));
/** The stations of the road (packages/journal/src/page/stations.ts), and the paper. */
export const PICTURES = [
  ...['nihonbashi', 'fujisawa', 'hiratsuka', 'hakone', 'kanbara', 'mariko', 'nissaka', 'yoshida'],
  ...['narumi', 'kuwana', 'yokkaichi', 'shono', 'kameyama', 'kyoto', 'washi-soft'],
];

export async function buildJournal({ pictures, out }) {
  for (const [name, path] of Object.entries({ pictures, out }))
    if (typeof path !== 'string' || !isAbsolute(path))
      throw new Error(`--${name} wants an absolute folder`);
  if (await stat(out).catch(() => null)) throw new Error('the output folder already stands');
  const stage = `${out}.making-${process.pid}`;
  try {
    await mkdir(join(stage, 'img'), { recursive: true });
    for (const name of PICTURES)
      await copyFile(join(pictures, `${name}.webp`), join(stage, 'img', `${name}.webp`));
    await build({
      entryPoints: [join(PAGE, 'main.ts')],
      outfile: join(stage, 'page.js'),
      bundle: true,
      format: 'esm',
      platform: 'browser',
      target: ['safari17', 'chrome120'],
      charset: 'utf8',
      minify: true,
      logLevel: 'warning',
    });
    await copyFile(join(PAGE, 'page.css'), join(stage, 'page.css'));
    const html = await readFile(join(PAGE, 'index.html'), 'utf8');
    const plain = '<html lang="ja">';
    if (html.split(plain).length !== 2)
      throw new Error('the page has no single place for its addresses');
    const inApp = '<html lang="ja" data-helper="../api/journal/" data-app="../index.html">';
    await writeFile(join(stage, 'index.html'), html.replace(plain, inApp));
    await writeFile(join(stage, 'door.json'), '{ "v": 1, "open": true }\n');
    await rename(stage, out);
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const given = (name) => {
    const i = process.argv.indexOf(`--${name}`);
    return i < 0 ? undefined : process.argv[i + 1];
  };
  try {
    await buildJournal({ pictures: given('pictures'), out: given('out') });
    process.stdout.write(`${given('out')}\n`);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}

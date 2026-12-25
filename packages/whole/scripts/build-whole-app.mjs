#!/usr/bin/env node
// Writes the whole app's first folder, and stops when it is over the plate.
//   node packages/whole/scripts/build-whole-app.mjs [--out <folder>]
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const whole = resolve(here, '..');
const repo = resolve(whole, '../..');

/** The plate, like a lift's: 160 KB packed to the first line. We aim at 48. */
export const PLATE = { firstLineKB: 160, aimKB: 48 };
/** what a first visit loads before its first line */
export const FIRST_LINE = ['index.html', 'look.css', 'shell.css', 'app.js'];
/** the shared study engine, taken over as it is; its own file, so that no first line waits for it */
export const ENGINE = 'prototypes/corridor/vendor/shared-study-engine/client/engine.mjs';
/** the running app's sheet: its first `:root` block is the one look */
export const TOKENS = 'prototypes/corridor/corridor.css';

export function lookFrom(css) {
  const start = css.indexOf(':root {');
  const end = css.indexOf('\n}', start);
  if (start < 0 || end < 0) throw new Error("the app's own tokens were not found");
  return `${css.slice(start, end + 2)}\n`;
}

/** every token the shell's sheet uses has to stand in the app's own block */
export function strangers(sheet, look) {
  const used = new Set([...sheet.matchAll(/var\((--[a-z0-9-]+)/g)].map((hit) => hit[1]));
  return [...used].filter((name) => !look.includes(`${name}:`));
}

export async function buildWholeApp({
  out = join(whole, 'dist'),
  plateKB = PLATE.firstLineKB,
  entry = join(whole, 'src/shell/boot.ts'),
} = {}) {
  const bundle = await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    write: false,
    legalComments: 'none',
    logLevel: 'silent',
  });
  const engine = await build({
    entryPoints: [join(repo, ENGINE)],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    write: false,
    // the licences of what the engine itself carries stay in the file
    legalComments: 'eof',
    logLevel: 'silent',
  });
  const look = lookFrom(await readFile(join(repo, TOKENS), 'utf8'));
  const sheet = await readFile(join(whole, 'web/shell.css'), 'utf8');
  const unknown = strangers(sheet, look);
  if (unknown.length > 0) {
    throw new Error(`a second look: ${unknown.join(', ')} is not one of the app's own tokens`);
  }
  const files = {
    'index.html': await readFile(join(whole, 'web/index.html'), 'utf8'),
    'look.css': look,
    'shell.css': sheet,
    'app.js': bundle.outputFiles[0].text,
    'engine.js': engine.outputFiles[0].text,
  };
  const stamp = createHash('sha256')
    .update(Object.values(files).join('\0'))
    .digest('hex')
    .slice(0, 12);
  files['sw.js'] = (await readFile(join(whole, 'web/sw.js'), 'utf8')).replace('__BUILD__', stamp);

  const packed = Object.fromEntries(FIRST_LINE.map((name) => [name, gzipSync(files[name]).length]));
  const bytes = Object.values(packed).reduce((sum, size) => sum + size, 0);
  const firstLineKB = Math.round((bytes / 1024) * 100) / 100;
  if (bytes > plateKB * 1024) {
    throw new Error(
      `over the plate: the first line needs ${firstLineKB} KB packed and the plate holds ${plateKB} KB. Nothing was written. A bigger number is asked for.`,
    );
  }
  const report = {
    build: stamp,
    plateKB,
    aimKB: PLATE.aimKB,
    firstLineKB,
    overAim: firstLineKB > PLATE.aimKB,
    packed,
    /** loaded after the first line */
    laterKB: Math.round((gzipSync(files['engine.js']).length / 1024) * 100) / 100,
  };
  await mkdir(out, { recursive: true });
  for (const [name, text] of Object.entries(files)) await writeFile(join(out, name), text);
  await writeFile(join(out, 'plate.json'), `${JSON.stringify(report, null, 2)}\n`);
  return { out, ...report };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--out');
  buildWholeApp(at > 0 && process.argv[at + 1] ? { out: resolve(process.argv[at + 1]) } : {}).then(
    (report) => {
      process.stdout.write(
        `${report.out}: ${report.firstLineKB} KB packed to the first line, plate ${report.plateKB} KB` +
          '\n',
      );
    },
    (error) => {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    },
  );
}

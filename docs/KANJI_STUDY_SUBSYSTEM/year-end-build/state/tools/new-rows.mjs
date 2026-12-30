// The What's-new rows a change adds, as `go:<id>` with commas between: what the preview gate is asked to press.
//   node new-rows.mjs <checkout> [<base>]
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const [root, base = 'origin/next'] = [resolve(process.argv[2]), process.argv[3]];
const file = 'prototypes/corridor/whats-new.mjs';
const { ROWS } = await import(pathToFileURL(`${root}/${file}`).href);
const from = execFileSync('git', ['merge-base', base, 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const old = execFileSync('git', ['show', `${from}:${file}`], { cwd: root, encoding: 'utf8' });
console.log(
  ROWS.filter(({ id }) => !old.includes(`id: '${id}'`))
    .map(({ id }) => `go:${id}`)
    .join(','),
);

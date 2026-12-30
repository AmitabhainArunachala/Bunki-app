// tools/saved-answer-source.test.mjs pins the list of files that corridor.js reads, and takes 15 minutes. This says in a second
// whether that list still fits: node module-list.mjs <checkout>
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const root = resolve(process.argv[2]);
const { readAuthoredCorridor } = await import(
  pathToFileURL(join(root, 'prototypes/corridor/tools/authored-corridor-source.mjs')).href
);
const text = readFileSync(join(root, 'tools/saved-answer-source.test.mjs'), 'utf8');
const { files } = readAuthoredCorridor(join(root, 'prototypes/corridor'));
const missing = files.map(({ path }) => path).filter((path) => !text.includes(`'${path}'`));
const listed = [...text.matchAll(/^ {6}'((?:modules|data)\/[^']+\.mjs)',$/gmu)].map(([, path]) => path);
const gone = listed.filter((path) => !files.some((file) => file.path === path));
console.log(missing.length || gone.length ? `not in the pinned list: ${missing.join(', ') || 'none'}; in the list and not read: ${gone.join(', ') || 'none'}` : `the pinned list fits (${files.length} files)`);
process.exitCode = missing.length || gone.length ? 1 : 0;

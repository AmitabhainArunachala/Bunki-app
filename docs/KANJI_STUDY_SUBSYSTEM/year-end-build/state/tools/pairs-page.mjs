/** The one page with before and after pictures for the owner: state/pictures/README.md.
 *
 *   node pairs-page.mjs <folder that holds one folder of pictures for each slice>
 *
 * The slices, their words and their order stand in state/pictures/slices.json. A picture `<name>-before.jpg` or
 * `<name>-after.jpg` that pair.mjs made is copied beside the page. A slice without pictures yet is left out. */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const pictures = resolve(dirname(fileURLToPath(import.meta.url)), '../pictures');
const from = resolve(process.argv[2]);
const slices = JSON.parse(readFileSync(join(pictures, 'slices.json'), 'utf8'));
mkdirSync(join(pictures, 'pairs'), { recursive: true });

const out = [
  '# Before and after',
  '',
  'What a learner sees differently after this run, on a phone of 390 by 844. Left: `next` as it was on 30 December 2026. Right: with',
  'the change. Whether a change has landed in `next` stands beside its title.',
];
for (const { folder, title, says, state, shots } of slices) {
  const rows = [];
  for (const { name, says: words } of shots) {
    const cell = (side) => {
      const file = `${name}-${side}.jpg`;
      const made = join(from, folder, file);
      const kept = join(pictures, 'pairs', file);
      if (existsSync(made)) cpSync(made, kept);
      return existsSync(kept)
        ? `<img src="pairs/${file}" width="300" alt="${words}, ${side}">`
        : '(there was no such screen)';
    };
    const [before, after] = [cell('before'), cell('after')];
    if (after.startsWith('<img')) rows.push(`| ${before} | ${after} |`, `| ${words} | |`);
  }
  if (!rows.length) continue;
  out.push(
    '',
    `## ${title} (${state})`,
    '',
    says,
    '',
    '| Before | After |',
    '| --- | --- |',
    ...rows,
  );
}
writeFileSync(join(pictures, 'README.md'), `${out.join('\n')}\n`);
console.log(`${out.filter((line) => line.startsWith('## ')).length} slices on the page`);

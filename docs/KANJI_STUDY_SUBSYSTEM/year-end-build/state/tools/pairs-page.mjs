/** The one page with before and after pictures for the owner: state/pictures/README.md, and with a second folder the same
 * page as a small website (index.html and its pictures) that reads well on a phone.
 *
 *   node pairs-page.mjs <folder that holds one folder of pictures for each slice> [<folder for the website> "<score>"]
 *
 * The slices, their words and their order stand in state/pictures/slices.json. A picture `<name>-before.jpg` or
 * `<name>-after.jpg` that pair.mjs made is copied beside the page. A slice without pictures yet is left out. Where there
 * was nothing to photograph before, the entry says why in `none`. */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const pictures = resolve(dirname(fileURLToPath(import.meta.url)), '../pictures');
const from = resolve(process.argv[2]);
const site = process.argv[3] && resolve(process.argv[3]);
const score = process.argv[4] ?? '';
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
  for (const { name, says: words, none } of shots) {
    const cell = (side) => {
      const file = `${name}-${side}.jpg`;
      const made = join(from, folder, file);
      const kept = join(pictures, 'pairs', file);
      if (existsSync(made)) cpSync(made, kept);
      return existsSync(kept)
        ? `<img src="pairs/${file}" width="300" alt="${words}, ${side}">`
        : `(${none ?? 'There is no picture.'})`;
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

if (site) {
  mkdirSync(site, { recursive: true });
  const text = (words) =>
    words.replace(
      /[&<>"]/gu,
      (one) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[one],
    );
  const kept = (name, side) => existsSync(join(pictures, 'pairs', `${name}-${side}.jpg`));
  const shown = slices
    .map((slice) => ({ ...slice, shots: slice.shots.filter(({ name }) => kept(name, 'after')) }))
    .filter(({ shots }) => shots.length);
  const landed = shown.filter(({ state }) => /^landed/u.test(state));
  const picture = (name, side, words, none = 'There is no picture.') => {
    if (!kept(name, side))
      return `<figure class="none"><figcaption>Before</figcaption><p>${text(none)}</p></figure>`;
    cpSync(join(pictures, 'pairs', `${name}-${side}.jpg`), join(site, `${name}-${side}.jpg`));
    return `<figure class="${side}"><figcaption>${side === 'before' ? 'Before' : 'After'}</figcaption><img src="${name}-${side}.jpg" width="780" height="1688" loading="lazy" alt="${text(words)}, ${side}"></figure>`;
  };
  const section = ({ folder, title, state, says, shots }) => `<section id="${folder.toLowerCase()}">
<h2>${text(title)}</h2>
<p class="state ${/^landed/u.test(state) ? 'in' : ''}">${text(state[0].toUpperCase() + state.slice(1))}</p>
<p>${text(says)}</p>
${shots.map(({ name, says: words, none }) => `<h3>${text(words)}</h3>\n<div class="pair">${picture(name, 'before', words, none)}${picture(name, 'after', words)}</div>`).join('\n')}
</section>`;
  writeFileSync(
    join(site, 'index.html'),
    `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Kanji before and after</title>
<meta name="claude:search" content="Before and after pictures of a phone app for learning Japanese, one section for each change to its kanji screens. Each section says what changed and whether the change has landed. White page, black type, vermilion marks; also a visual changelog or screenshot comparison.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Zen+Kaku+Gothic+New:wght@400;700&family=Shippori+Mincho:wght@700&display=swap">
<style>
:root{color-scheme:light dark;--bg:light-dark(#ffffff,#121212);--ink:light-dark(#141414,#f2f2f0);--soft:light-dark(#565656,#b4b4b0);--red:light-dark(#c62d1a,#ff7a63);--line:light-dark(#d9d9d6,#3a3a38);--band:light-dark(#c62d1a,#8f1f10)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
html{scroll-padding-top:16px}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 'Zen Kaku Gothic New','Hiragino Sans',sans-serif;overflow-x:clip}
header{background:var(--band);color:#fff;padding:28px max(5vw,16px) 24px;display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 22px;align-items:center}
header b{font:700 clamp(92px,24vw,190px)/1 'Shippori Mincho','Hiragino Mincho ProN',serif;grid-row:span 2}
h1{font:700 clamp(30px,6vw,50px)/1.08 'Zen Kaku Gothic New','Hiragino Sans',sans-serif;margin:0;align-self:end}
header p{margin:6px 0 0;max-width:46ch;align-self:start}
nav{display:flex;gap:8px;overflow-x:auto;padding:14px max(5vw,16px);border-bottom:1px solid var(--line)}
nav a{flex:none;min-height:44px;display:flex;align-items:center;padding:0 14px;border:1px solid var(--line);border-radius:6px;color:inherit;text-decoration:none}
nav a.in{border-color:var(--red);color:var(--red)}
a:focus-visible{outline:3px solid var(--red);outline-offset:2px}
section{padding:34px max(5vw,16px) 40px;border-bottom:1px solid var(--line)}
h2{font:700 clamp(23px,4vw,32px)/1.2 'Zen Kaku Gothic New','Hiragino Sans',sans-serif;margin:0 0 6px}
section>p{max-width:62ch;margin:6px 0 0}
.state{color:var(--soft)}.state.in{color:var(--red);font-weight:700}
h3{font-size:16px;margin:26px 0 8px}
.pair{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x proximity;margin-inline:calc(-1*max(5vw,16px));padding:0 max(5vw,16px) 10px}
figure{flex:0 0 min(340px,78vw);margin:0;scroll-snap-align:center}
figcaption{font-weight:700;margin-bottom:6px;color:var(--soft)}.after figcaption{color:var(--red)}
img{display:block;width:100%;height:auto;border:1px solid var(--line);border-radius:10px}
.none p{border:1px dashed var(--line);border-radius:10px;padding:40px 16px;margin:0;color:var(--soft)}
footer{padding:24px max(5vw,16px) 48px;color:var(--soft);max-width:70ch}
</style>
</head>
<body>
<header><b lang="ja">字</b><h1>Kanji before and after</h1><p>${text(score)} ${['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][landed.length] ?? landed.length} of the ${shown.length} changes shown here ${landed.length === 1 ? 'has' : 'have'} landed in the working version.</p></header>
<nav aria-label="Changes">${shown.map(({ folder, short, title, state }) => `<a href="#${folder.toLowerCase()}"${/^landed/u.test(state) ? ' class="in"' : ''}>${text(short ?? title)}</a>`).join('')}</nav>
${shown.map(section).join('\n')}
<footer>Each picture is a phone screen of 390 by 844, taken by a program on an invented learner. Before is the working version of the morning of 30 December 2026, after is the same place with the change.</footer>
</body>
</html>
`,
  );
  console.log(`${shown.length} slices in ${join(site, 'index.html')}`);
}

/* global process, console */
// Is anything the old entry shows missing from the new page? Every line of <facts>/<word>.txt has to be found in it.
//   node design/studio/entry/check.mjs --facts <folder> --site <folder> 上がる 傾く
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (name) => args.splice(args.indexOf(name), 2)[1];
const facts = flag('--facts');
const site = flag('--site');
const plain = (html) => html.replace(/<rt>[\s\S]*?<\/rt>/gu, '').replace(/<(script|style)[\s\S]*?<\/\1>/gu, ' ').replace(/<wbr>/gu, '').replace(/<[^>]+>/gu, ' ').replace(/&amp;/gu, '&').replace(/&lt;/gu, '<').replace(/&quot;/gu, '"');
const squeeze = (s) => s.normalize('NFKC').toLowerCase().replace(/[\s·・,.;:、。()"'’“”／/|]/gu, '');
// words the app puts around the facts, and headings the page says in its own way
const FRAME = /^(›|»|\d+|meaning|parts and practice|full dictionary entry|other ways to write this reading|study progress|sources|word by word|more examples.*|forms|usage|examples|compare|related words|opposites|hide|show.*|also .*|\d+ readings or entries share this form|kanji in this word|conjugation|how .* is used|easily confused.*|longer words.*|hear.*|listen.*|play.*)$/iu;

let missing = 0;
for (const word of args) {
  const html = readFileSync(join(site, word, 'index.html'), 'utf8');
  const have = squeeze(plain(html));
  const kana = squeeze(html.replace(/<(script|style)[\s\S]*?<\/\1>/gu, ' ').replace(/<ruby>[^<]*<rt>([^<]*)<\/rt><\/ruby>/gu, '$1').replace(/<wbr>|<\/?(b|i|span)[^>]*>/gu, ''));
  const said = squeeze([...html.matchAll(/data-(?:say|r|m)="([^"]*)"/gu)].map((m) => m[1]).join(' '));
  // the old entry runs a label and its translation together: ます形polite is two facts
  const lines = readFileSync(join(facts, `${word}.txt`), 'utf8').split('\n').map((l) => l.replace(/^[›\s]+|[›\s]+$/gu, '')).flatMap((l) => (/^[^ -~]+[a-z-]+$/u.test(l) ? l.match(/^[^ -~]+|[a-z-]+$/gu) : [l])).filter(Boolean);
  const lost = lines.filter((l) => {
    const want = squeeze(l);
    return want && !FRAME.test(l) && ![have, kana, said].some((t) => t.includes(want)) && !l.split(/\s*[·・／;]\s*/u).every((p) => [have, kana, said].some((t) => t.includes(squeeze(p))));
  });
  // "also X" is a fact with a frame around it
  const also = lines.filter((l) => /^also /u.test(l) && !have.includes(squeeze(l.slice(5))));
  missing += lost.length + also.length;
  console.log(`${word}: ${lines.length} lines in the old entry, ${lost.length + also.length} not found`);
  for (const l of [...lost, ...also]) console.log(`   missing: ${l}`);
}
process.exitCode = missing ? 1 : 0;

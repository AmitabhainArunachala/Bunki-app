/* A finished word page and the rest of the app say the same about a word. The page is made outside this repository, so it
 * could print 届かれる under 届く while the dictionary's own table, rightly, does not, or the other way round. Checked
 * before a whole build (scripts/build-whole.mjs): the forms, the reading, and the readings of its kanji, each against the
 * one place the app itself reads them from. */
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { saidForms } from '../prototypes/corridor/modules/word-guide.mjs';

/** The labels of a whole table: a godan verb, an ichidan verb, a noun with する, an adjective (modules/dictionary.mjs). */
const WHOLE_TABLES = [
  'ます形 て形 た形 ない形 可能 ば形 意向形 受身 使役 命令形',
  'ます形 て形 た形 ない形 可能・受身 ば形 意向形 使役 命令形',
  'ます形 て形 た形 ない形 可能 ば形 意向形 受身',
  'く形 て形 た形 ない形 ば形',
].map((labels) => labels.split(' ').map((label) => [label]));

/** Which of them the dictionary prints, by the class its lists give the word; -1 where they give none. */
const KINDS = [
  (word, pos) => /godan verb/u.test(pos),
  (word, pos) => /ichidan verb/u.test(pos),
  (word, pos) => /suru verb/u.test(pos) && !word.endsWith('する'),
  (word, pos) => /i-adjective/u.test(pos) && !word.endsWith('いい'),
];
const OWN_FORMS = /v1-s|v5aru|v5r-i|v5uru|vs-i/u; // くれる, なさる, ある: the dictionary prints no table, a page may
const kindOf = (word, pos = '') =>
  OWN_FORMS.test(pos) || /(?:ある|有る|在る|ゆく)$/u.test(word)
    ? -1
    : KINDS.findIndex((kind) => kind(word, pos));
/** The labels the dictionary prints under a listed word, for the test that holds this file to the app's own table. */
export const tableOf = (word, pos) => {
  const rows = WHOLE_TABLES[kindOf(word, pos)];
  return rows ? labelsOf(saidForms(word, rows)) : null;
};

const part = (html, id) =>
  new RegExp(`<section[^>]*\\bid="${id}"[\\s\\S]*?</section>`, 'u').exec(html)?.[0] ?? '';
const labelsOf = (rows) => (rows ?? []).map(([label]) => label).join(' ');
const hiragana = (text) =>
  text.replace(/[ァ-ヶ]/gu, (c) => String.fromCodePoint(c.codePointAt(0) - 0x60));
/** ひと.つ, ひと- and ひと（つ） are one reading. */
const bare = (reading) => hiragana(reading).replace(/[.\-・（）]/gu, '');

let lists;
/** What the app itself knows: the readings of every listed word, and those of every kanji in its room. */
function appLists() {
  if (lists) return lists;
  const read = (name) =>
    JSON.parse(
      readFileSync(
        new URL(`../prototypes/corridor/data/share_alike/${name}`, import.meta.url),
        'utf8',
      ),
    );
  const words = new Map();
  const classes = new Map();
  const kanji = new Map();
  const add = (map, key, readings) => {
    if (!map.has(key)) map.set(key, new Set());
    for (const reading of readings) if (reading) map.get(key).add(bare(reading));
  };
  for (const file of ['words.json', 'dict.json'])
    for (const [word, row] of Object.entries(read(file).words)) {
      add(
        words,
        word,
        String(row.r ?? '')
          .replace(/ ?\((?:する|な)\)/gu, '')
          .split('; '),
      );
      if (row.p) classes.set(word, row.p);
    }
  for (const [glyph, row] of Object.entries(read('kanji.json').kanji))
    add(kanji, glyph, [...(row.on ?? []), ...(row.kun ?? [])]);
  const extra = read('reference-extra.json');
  for (const list of [
    'kanjiReadings',
    'dictionaryReadings',
    'joyoKun',
    'joyoOn',
    'officialReadings',
  ])
    for (const [glyph, ...readings] of extra[list]) add(kanji, glyph, readings.flat());
  return (lists = { words, classes, kanji });
}

/** What a page says otherwise than the app, in words for the person who builds; nothing when they agree. */
export function entryDisagrees({ word, reading, html }) {
  const wrong = [];
  const { words, classes, kanji } = appLists();
  const known = words.get(word);
  if (known?.size && !known.has(bare(reading)))
    wrong.push(
      `${word} is read ${reading} on its page and ${[...known].join(', ')} in the word list`,
    );
  const table = part(html, 'e-forms').split(/<[^>]*\bid="e-pitch"/u)[0];
  const printed = [
    ...table.matchAll(/<em>[^<]*<\/em> <span class="jp" lang="ja">([ぁ-んァ-ヶ一-龠・]+)/gu),
  ].map((m) => m[1]);
  const kind = kindOf(word, classes.get(word));
  const agrees = (kind < 0 ? WHOLE_TABLES : [WHOLE_TABLES[kind]]).some(
    (rows) => labelsOf(saidForms(word, rows)) === printed.join(' '),
  );
  if (printed.length && !agrees)
    wrong.push(`${word} has other forms on its page than in the dictionary: ${printed.join(' ')}`);
  for (const block of part(html, 'e-kanji')
    .split(/(?=<b [^>]*data-c="kanji\.)/u)
    .slice(1)) {
    const glyph = /data-c="kanji\.(.)/u.exec(block)[1];
    // (the reading named "here" may have changed its sound inside the word: 手紙 がみ)
    for (const [, line] of block.matchAll(/<em>(?:kun|on)<\/em>([\s\S]*?)(?=<br>|<em>|$)/gu))
      for (const [, sound] of line.matchAll(/<span class="jp" lang="ja">([^<]+)<\/span>/gu))
        if (!kanji.get(glyph)?.has(bare(sound)))
          wrong.push(`${word}: ${glyph} has the reading ${sound} on the page and not in its room`);
  }
  return wrong;
}

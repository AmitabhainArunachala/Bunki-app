/* A finished word page and the rest of the app say the same about a word. The page is made outside this repository, so it
 * could print 届かれる under 届く while the dictionary's own table, rightly, does not, or the other way round. Checked
 * before a whole build (scripts/build-whole.mjs): the forms, the reading, and the readings of its kanji, each against the
 * one place the app itself reads them from. */
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { saidForms } from '../prototypes/corridor/modules/word-guide.mjs';

const source = (name) =>
  readFileSync(new URL(`../prototypes/corridor/${name}`, import.meta.url), 'utf8');
/** One declaration out of the app's own source: the dictionary runs in a browser only, this script without one. */
function lift(name, start, end) {
  const text = source(name);
  const from = text.indexOf(start);
  const to = text.indexOf(end, from);
  if (from < 0 || to < 0)
    throw new Error(
      `${name} has no “${start}” any more; scripts/word-entries-agree.mjs has to follow`,
    );
  return text.slice(from, to + end.length);
}
let conjugations;
const tableBy = (word, pos) => {
  conjugations ??= runInNewContext(
    [
      lift('corridor.js', '\nconst GODAN_ROW = {', '};'),
      lift('corridor.js', '\nconst GODAN_TE = {', '};'),
      lift('modules/dictionary.mjs', '\nfunction conjugations(', '\n}\n'),
      'conjugations',
    ].join('\n'),
  );
  return (saidForms(word, conjugations(word, pos)) ?? []).map((row) => `${row[0]} ${row[2]}`);
};
/** くれる, なさる, ある, 対する, 生ずる, 来る: verbs with forms of their own. The dictionary prints no table, a page may. */
const OWN_FORMS = /v1-s|v5aru|v5r-i|v5uru|vs-[is]|vz|v2a-s|kuru verb/u;
/** The table the dictionary prints under a listed word of this class, line by line; empty where it prints none. */
export const dictionaryTable = (word, pos) =>
  !pos || OWN_FORMS.test(pos) || /(?:ある|有る|在る|ゆく)$/u.test(word) ? [] : tableBy(word, pos);

const part = (html, id) =>
  new RegExp(`<section[^>]*\\bid="${id}"[\\s\\S]*?</section>`, 'u').exec(html)?.[0] ?? '';
const hiragana = (text) =>
  text.replace(/[ァ-ヶ]/gu, (c) => String.fromCodePoint(c.codePointAt(0) - 0x60));
/** ひと.つ, ひと- and ひと（つ） are one reading. */
const bare = (reading) => hiragana(reading).replace(/[.\-・（）]/gu, '');

let lists;
/** What the app itself knows: the readings and the class of every word, and the readings of every kanji in its room. */
function appLists() {
  if (lists) return lists;
  const read = (name) => JSON.parse(source(`data/share_alike/${name}`));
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
  // the full dictionary: 解ける is とける in the lists and ほどける as well
  for (const [, form, reading, , forms, readings] of read('dict-v2/index.json').entries)
    for (const word of new Set([form, ...forms])) add(words, word, [reading, ...readings]);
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

/** The table on a page, line by line: label and form. */
const pageTable = (html) =>
  [
    ...part(html, 'e-forms')
      .split(/<[^>]*\bid="e-pitch"/u)[0]
      .matchAll(
        /<b lang="ja">((?:(?!<\/b>)[\s\S])*)<\/b><span><em>[^<]*<\/em> <span class="jp" lang="ja">([^<]+)<\/span>/gu,
      ),
  ].map(([, form, label]) => `${label} ${form.replace(/<[^>]*>/gu, '')}`);

/** What a page says otherwise than the app, in words for the person who builds; nothing when they agree. */
export function entryDisagrees({ word, reading, html }) {
  const wrong = [];
  const { words, classes, kanji } = appLists();
  const known = words.get(word);
  if (known?.size && !known.has(bare(reading)))
    wrong.push(
      `${word} is read ${reading} on its page and ${[...known].join(', ')} in the dictionary`,
    );
  const pos = classes.get(word);
  if (html && !OWN_FORMS.test(pos ?? '')) {
    const page = pageTable(html);
    // a word whose class the short list doesn't name (超える) shows its table once the full dictionary has answered
    const own = pos
      ? [dictionaryTable(word, pos)]
      : [
          [],
          ...['godan verb', 'ichidan verb', 'suru verb', 'i-adjective'].map((p) =>
            tableBy(word, p),
          ),
        ];
    if (!own.some((rows) => rows.join('\n') === page.join('\n'))) {
      const more = page.filter((row) => !own[0].includes(row));
      const less = own[0].filter((row) => !page.includes(row));
      wrong.push(
        `${word} has other forms on its page than in the dictionary: ${[
          more.length && `only on the page ${more.join(', ')}`,
          less.length && pos && `only in the dictionary ${less.join(', ')}`,
          !more.length && !less.length && 'another order',
        ]
          .filter(Boolean)
          .join('; ')}`,
      );
    }
  }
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

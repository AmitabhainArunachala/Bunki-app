/* A finished word page and the rest of the app say the same about a word. The page is made outside this repository, so it
 * could print 届かれる under 届く while the dictionary's own table, rightly, does not, or the other way round. Checked
 * before a whole build (scripts/build-whole.mjs): the forms, the reading, and the readings of its kanji, each against the
 * one place the app itself reads them from. */
import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { entryFacts, saidForms } from '../prototypes/corridor/modules/word-guide.mjs';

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
  return (saidForms(word, conjugations(word, pos)) ?? []).map((row) => row.join(' '));
};
/** くれる, なさる, ある, 対する, 生ずる, 来る: verbs with forms of their own. The dictionary prints no table, a page may. */
const OWN_FORMS = /v1-s|v5aru|v5r-i|v5uru|vs-[is]|vz|v2a-s|kuru verb/u;
/** The table the dictionary prints under a listed word of this class, line by line; empty where it prints none. */
export const dictionaryTable = (word, pos) =>
  !pos || OWN_FORMS.test(pos) || /(?:ある|有る|在る|ゆく)$/u.test(word) ? [] : tableBy(word, pos);

/** What such a page may give as て form and as command. */
const ownForms = (word, pos) => {
  const [one, two] = [word.slice(0, -1), word.slice(0, -2)];
  if (/v1-s/u.test(pos)) return { te: [`${one}て`], order: [one] };
  if (/v5aru/u.test(pos)) return { te: [`${one}って`], order: [`${one}い`] };
  if (/v5r-i/u.test(pos)) return { te: [`${one}って`], order: [`${one}れ`] };
  if (/kuru verb/u.test(pos))
    return word.endsWith('くる')
      ? { te: [`${two}きて`], order: [`${two}こい`] }
      : { te: [`${one}て`], order: [`${one}い`] };
  if (/vz/u.test(pos)) return { te: [`${two}じて`], order: [`${two}じろ`, `${two}ぜよ`] };
  if (/vs-[is]/u.test(pos)) return { te: [`${two}して`], order: [`${two}しろ`, `${two}せよ`] };
  return {};
};
let english;
/** The English name of a form, as the dictionary's own tables give it. */
const englishOf = (label) => {
  english ??= new Map(
    [
      ['行く', 'godan verb'],
      ['見る', 'ichidan verb'],
      ['混雑', 'suru verb'],
      ['寒い', 'i-adjective'],
    ]
      .flatMap(([word, pos]) => tableBy(word, pos))
      .map((row) => [row.split(' ')[0], row.slice(row.indexOf(' ') + 1, row.lastIndexOf(' '))]),
  );
  return english.get(label);
};

const part = (html, id) =>
  new RegExp(`<section[^>]*\\bid="${id}"[\\s\\S]*?</section>`, 'u').exec(html)?.[0] ?? '';
const hiragana = (text) =>
  text.replace(/[ァ-ヶ]/gu, (c) => String.fromCodePoint(c.codePointAt(0) - 0x60));
/** ひと.つ, ひと- and ひと（つ） are one reading. */
const bare = (reading) => hiragana(reading).replace(/[.\-・（）]/gu, '');

let lists;
/** What the app itself knows: every entry of the full dictionary by its number, the short list, and the readings of every
 * kanji in its room. */
function appLists() {
  if (lists) return lists;
  const read = (name) => JSON.parse(source(`data/share_alike/${name}`));
  const entries = new Map();
  const rows = new Map(read('dict-v2/index.json').entries.map((row) => [String(row[0]), row]));
  for (let shard = 0; shard < 16; shard += 1)
    for (const detail of read(`dict-v2/${shard.toString(16).padStart(2, '0')}.json`).entries) {
      const [seq, spellings, readings, senses] = detail;
      entries.set(String(seq), {
        detail,
        row: rows.get(String(seq)),
        spellings: spellings.map(([spelling]) => spelling),
        // もす is a reading of 燃す and not of 燃やす, though both stand in one entry
        readings: readings.map(([kana, , , of]) => ({ kana, of })),
        tags: [...new Set(senses.flatMap(([pos]) => pos))],
      });
    }
  const dict = read('dict.json').words;
  const kanji = new Map();
  const add = (glyph, readings) => {
    if (!kanji.has(glyph)) kanji.set(glyph, new Set());
    for (const reading of readings) if (reading) kanji.get(glyph).add(bare(reading));
  };
  for (const [glyph, row] of Object.entries(read('kanji.json').kanji))
    add(glyph, [...(row.on ?? []), ...(row.kun ?? [])]);
  const extra = read('reference-extra.json');
  for (const list of [
    'kanjiReadings',
    'dictionaryReadings',
    'joyoKun',
    'joyoOn',
    'officialReadings',
  ])
    for (const [glyph, ...readings] of extra[list]) add(glyph, readings.flat());
  return (lists = { entries, dict, kanji });
}
/** How this entry reads this spelling; nothing when it is another word's entry. */
const readingsOf = (entry, word) =>
  (entry?.readings ?? [])
    .filter(({ kana, of }) =>
      entry.spellings.includes(word) ? of.includes('*') || of.includes(word) : kana === word,
    )
    .map(({ kana }) => kana);
/** The class of a word the short list doesn't have, by the dictionary's own tags, in the words of the short list. */
const classOf = (tags) => {
  const own = tags.find((t) => /^(?:v1-s|v5aru|v5r-i|v5uru|vs-[is]|vz|v2a-s|vk)$/u.test(t));
  if (own) return own === 'vk' ? 'kuru verb' : own;
  return [
    [/^v5/u, 'godan verb'],
    [/^v1$/u, 'ichidan verb'],
    [/^vs$/u, 'suru verb'],
    [/^adj-i$/u, 'i-adjective'],
  ].find(([tag]) => tags.some((t) => tag.test(t)))?.[1];
};

/** The class of the word with this number, by the rule of the word page itself: いる "to be" is not the short list's いる, 要る. */
const classOfEntry = (entry, word, dict) =>
  entry?.row &&
  entryFacts(word, word, entry.row, {
    detail: entry.detail,
    dict,
    named: true,
    reads: (row, reading, form) =>
      readingsOf(lists.entries.get(String(row[0])), form).some(
        (kana) => hiragana(kana) === hiragana(reading),
      ),
  }).p;

/** The table on a page, line by line: the form's Japanese name, its English one, and the form. */
const pageTable = (html) =>
  [
    ...part(html, 'e-forms')
      .split(/<[^>]*\bid="e-pitch"/u)[0]
      .matchAll(
        /<b lang="ja">((?:(?!<\/b>)[\s\S])*)<\/b>\s*<span>\s*<em>([^<]*)<\/em>\s*<span class="jp" lang="ja">([^<]+)<\/span>/gu,
      ),
  ].map(([, form, english, label]) => `${label} ${english} ${form.replace(/<[^>]*>/gu, '')}`);

/** What a page says otherwise than the app, in words for the person who builds; nothing when they agree. */
export function entryDisagrees({ word, reading, seq, html }) {
  const wrong = [];
  const { entries, dict, kanji } = appLists();
  const entry = entries.get(String(seq));
  const known = readingsOf(entry, word);
  if (!known.length) wrong.push(`${word} is not the word of entry ${seq} in the dictionary`);
  else if (!known.includes(reading))
    wrong.push(`${word} is read ${reading} on its page and ${known.join(', ')} in the dictionary`);
  // the heading's own speaker
  const said = /<h1\b[^>]*\bdata-say="([^"]+)"/u.exec(html)?.[1];
  if (said && hiragana(said) !== hiragana(reading))
    wrong.push(`${word} is read ${said} in the heading of its page and ${reading} in the list`);
  const pos = classOfEntry(entry, word, dict) ?? classOf(entry?.tags ?? []);
  const page = pageTable(html);
  if (OWN_FORMS.test(pos ?? '')) {
    // the dictionary prints no table here; the て form, the past made from it, the command and the English names still hold
    const { te, order } = ownForms(word, pos);
    const past = te?.map((form) => form.replace(/て$/u, 'た'));
    for (const row of page) {
      const [label, form] = [row.split(' ')[0], row.slice(row.lastIndexOf(' ') + 1)];
      const may = { て形: te, た形: past, 命令形: order }[label];
      if (may && !may.includes(form))
        wrong.push(`${word} has ${label} ${form} on its page and not ${may.join(' or ')}`);
      const name = row.slice(label.length + 1, -form.length - 1);
      if (englishOf(label) && name !== englishOf(label))
        wrong.push(`${word} calls its ${label} ${name} and the dictionary ${englishOf(label)}`);
    }
  } else {
    const own = dictionaryTable(word, pos);
    if (own.join('\n') !== page.join('\n')) {
      const more = page.filter((row) => !own.includes(row));
      const less = own.filter((row) => !page.includes(row));
      wrong.push(
        `${word} has other forms on its page than in the dictionary: ${[
          more.length && `only on the page ${more.join(', ')}`,
          less.length && `only in the dictionary ${less.join(', ')}`,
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

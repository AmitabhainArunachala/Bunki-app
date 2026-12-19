/**
 * Rebuilds the compact kanji example-word leaf from pinned offline data.
 *
 *   node tools/build-kanji-example-words.mjs            regenerate
 *   node tools/build-kanji-example-words.mjs --check    byte check, no writes
 *
 * Sources: prototypes/corridor/data/share_alike/{dict,kanji,dict-v2/index}.json for the
 * dictionary and readings, and prototypes/corridor/data/proprietary_safe/
 * examples/ (manifest + shards) for bilingual example witnesses. Flagged rows,
 * missing sources and ja.wikinews rows are never practice evidence.
 *
 * Importing this module has no side effects; only the command line runs.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import console from 'node:console';
import process from 'node:process';
import { URL, fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { corridorDeclarations } from './corridor-declarations.mjs';

const CORRIDOR = new URL('../prototypes/corridor/', import.meta.url);
const OUTPUT = fileURLToPath(new URL('modules/kanji-example-words.mjs', CORRIDOR));
const KEY = /^[ぁ-ゖ一-鿿々ー]{2,4}$/u;
const KANA = /^[ぁ-ゖー]+$/u;
const ENGLISH = /[a-z]{2}/iu;
const JAPANESE_IN_ENGLISH = /[ぁ-ゖ一-鿿<>]/u;
const SENTENCE_END = /[。！？]$/u;
const KATAKANA = /[\u30a1-\u30f6]/gu;
const JLPT_RANK = Object.freeze({ N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 });

const readJson = (file) =>
  JSON.parse(readFileSync(new URL('data/' + file + '.json', CORRIDOR), 'utf8'));

function readBank() {
  const { words: dict } = readJson('share_alike/dict');
  const { kanji } = readJson('share_alike/kanji');
  const folder = 'proprietary_safe/examples/';
  const { sharding, sources } = readJson(folder + 'manifest');
  const shard = (prefix, i) => readJson(folder + prefix + '-' + String(i).padStart(2, '0'));
  const index = Object.assign(
    {},
    ...Array.from({ length: sharding.indexShards }, (_, i) => shard('ex', i)),
  );
  const sentences = Array.from({ length: sharding.sentenceShards }, (_, i) => shard('s', i)).flat();
  const { entries } = readJson('share_alike/dict-v2/index');
  return { dict, kanji, index, sentences, sources, entries };
}

function isListedWord(word, record) {
  if (!record || typeof record !== 'object') return false;
  const meaning = Array.isArray(record.m) ? record.m[0] : record.m;
  return (
    KEY.test(word) &&
    KANA.test(record.r || '') &&
    typeof meaning === 'string' &&
    meaning.trim() !== '' &&
    Array.isArray(record.k) &&
    record.k.length > 0
  );
}

/** Length of the Japanese sentence when the row is usable evidence, else 0. */
function witnessLength(row, word, reading, sources) {
  if (!Array.isArray(row)) return 0;
  const [tokens, english, source, flag] = row;
  if (flag || !Array.isArray(tokens) || !tokens.every(Array.isArray)) return 0;
  const name = sources?.[source]?.name;
  if (!name || name.startsWith('ja.wikinews')) return 0;
  if (typeof english !== 'string' || !ENGLISH.test(english) || JAPANESE_IN_ENGLISH.test(english)) {
    return 0;
  }
  const japanese = tokens.map(([surface]) => surface).join('');
  if (
    !SENTENCE_END.test(japanese) ||
    japanese.length < 5 ||
    japanese.length > 46 ||
    japanese.split(word).length !== 2
  ) {
    return 0;
  }
  const exact = tokens.some(
    ([surface, base, read, content]) =>
      content && surface === word && base === word && read === reading,
  );
  return exact ? japanese.length : 0;
}

function hiragana(text) {
  return String(text || '').replace(KATAKANA, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0x60),
  );
}

function readingStems(record) {
  const stems = new Set();
  for (const list of [record?.on, record?.kun]) {
    if (!Array.isArray(list)) continue;
    for (const reading of list) {
      const stem = hiragana(reading).split('.')[0];
      if (stem) stems.add(stem);
    }
  }
  return [...stems];
}

function readingIndex(kanji) {
  const index = new Map();
  for (const [char, record] of Object.entries(kanji || {})) {
    index.set(char, readingStems(record));
  }
  return index;
}

/** A rank hint only: how many of the word's kanji have an on/kun anchor. */
function readingClarity(word, reading, readings) {
  const chars = Array.from(word).filter((char) => readings.has(char));
  let clear = 0;
  for (const char of chars) {
    const anchored = readings
      .get(char)
      .some((stem) => (stem.length > 1 || chars.length === 1) && reading.includes(stem));
    if (anchored) clear++;
  }
  return clear;
}

// Lifting parses all of corridor.js, so it is read once per process, not once per call.
let contractSource;

/** The corridor's own practice contract, lifted once for a whole build. */
function productionContract(dict, kanji, exampleBank) {
  const D = { dict, kanji, exampleBank };
  contractSource ??=
    corridorDeclarations('modules/dictionary.mjs', ['kanjiReadingsInWord']) +
    '\n' +
    corridorDeclarations('corridor.js', ['practiceExampleRows', 'inflateExampleToken']) +
    ';({ readings: kanjiReadingsInWord, rows: practiceExampleRows, inflate: inflateExampleToken })';
  return vm.runInNewContext(contractSource, { D });
}

function inflateBankToken(token, inflate) {
  if (typeof token === 'string') return inflate([token]);
  if (token && typeof token === 'object' && !Array.isArray(token)) {
    if (typeof token.s !== 'string') return null;
    return {
      s: token.s,
      b: token.b,
      r: token.r,
      c: !!token.c,
      p: token.p,
      f: Array.isArray(token.f) ? token.f : [],
    };
  }
  if (!Array.isArray(token) || typeof token[0] !== 'string') return null;
  const features = token[5];
  if (
    features != null &&
    (!Array.isArray(features) ||
      !features.every((pair) => Array.isArray(pair) && typeof pair[0] === 'string'))
  ) {
    return null;
  }
  return inflate(token);
}

/** Raw shard rows, with ids and malformed rows rejected before the real inflater sees them. */
function fillExampleBank(bank, words, index, sentences, sources, inflate) {
  const rows = Array.isArray(sentences) ? sentences : [];
  for (const word of words) {
    const ids = index?.[word];
    if (!Array.isArray(ids)) continue;
    const entries = [];
    for (const id of ids) {
      if (!Number.isSafeInteger(id) || id < 0 || id >= rows.length) continue;
      const row = rows[id];
      if (!Array.isArray(row)) continue;
      const [tokens, english, source, flag] = row;
      if (!Array.isArray(tokens) || tokens.length === 0) continue;
      const pieces = [];
      let malformed = false;
      for (const token of tokens) {
        const piece = inflateBankToken(token, inflate);
        if (!piece) {
          malformed = true;
          break;
        }
        pieces.push(piece);
      }
      if (malformed) continue;
      const name = sources?.[source]?.name;
      entries.push({
        bank: true,
        late: flag || !name || name.startsWith('ja.wikinews') ? 1 : 0,
        tokens: pieces,
        en: english,
      });
    }
    bank.set(word, entries);
  }
}

// An easy word is not necessarily an easy way to learn its written parts.
// Prefer an ordinary written compound to a secondary spelling that learners
// usually meet in kana. Keep single-kanji words with their own kana endings,
// ambiguous spellings and the only usable witness for a character.
function kanaFirstCompounds(entries, dict) {
  const choices = new Map();
  for (const row of entries) {
    const [, head, , , forms, readings, , , , , , scopes, senses] = row;
    for (const [at, spelling] of forms.entries()) {
      if (!/[一-鿿].*[一-鿿]/u.test(spelling)) continue;
      const sound = dict[spelling]?.r;
      if (
        !sound ||
        !readings.some((reading, i) => {
          const scope = scopes[i];
          return (
            hiragana(reading) === sound &&
            (scope === 0 || (Array.isArray(scope) && scope.includes(at)))
          );
        })
      )
        continue;
      const secondary =
        head !== spelling &&
        senses?.length > 0 &&
        senses.every((s) => Array.isArray(s[2]) && s[2].includes('uk'));
      choices.set(spelling, secondary && choices.get(spelling) !== false);
    }
  }
  return choices;
}

function candidateFor(word, record, lengths, readings, production, kanaFirst) {
  const useful = lengths.filter((length) => length >= 9 && length <= 26);
  const chars = Array.from(word).filter((char) => readings.has(char));
  const sounds = production.readings(chars, record.r, word);
  const usable = production.rows(word, record.r).length > 0;
  return {
    word,
    secondary: kanaFirst.get(word) ? 1 : 0,
    multihead: record.alt ? 1 : 0,
    difficulty: JLPT_RANK[String(record.jlpt || '').toUpperCase()] ?? 5,
    useful: useful.length,
    total: lengths.length,
    shortest: useful.reduce((shortest, length) => Math.min(shortest, length), 47),
    clarity: readingClarity(word, record.r, readings),
    glyphs: Array.from(word).length,
    usable,
    chars,
    sounds,
    allSounds: sounds.every(Boolean),
  };
}

function byCodePoint(a, b) {
  const left = Array.from(a);
  const right = Array.from(b);
  for (let i = 0; i < left.length && i < right.length; i++) {
    const difference = left[i].codePointAt(0) - right[i].codePointAt(0);
    if (difference) return difference;
  }
  return left.length - right.length;
}

const compareCandidates = (a, b) =>
  a.secondary - b.secondary ||
  a.multihead - b.multihead ||
  a.difficulty - b.difficulty ||
  (a.useful ? 0 : 1) - (b.useful ? 0 : 1) ||
  b.useful - a.useful ||
  b.total - a.total ||
  a.shortest - b.shortest ||
  b.clarity - a.clarity ||
  a.glyphs - b.glyphs ||
  byCodePoint(a.word, b.word);

const compareForCharacter = (char) => (a, b) => {
  const left = a.chars.indexOf(char);
  const right = b.chars.indexOf(char);
  return (
    (a.usable ? 0 : 1) - (b.usable ? 0 : 1) ||
    (left >= 0 && a.sounds[left] ? 0 : 1) - (right >= 0 && b.sounds[right] ? 0 : 1) ||
    (a.allSounds ? 0 : 1) - (b.allSounds ? 0 : 1) ||
    compareCandidates(a, b)
  );
};

/**
 * One practice word for every eligible kanji, in stable character order.
 * Only rows with real English and an exact surface/base/reading token count.
 */
export function chooseExampleWords({
  dict = {},
  kanji = {},
  index = {},
  sentences = [],
  sources = [],
  entries = [],
} = {}) {
  const readings = readingIndex(kanji);
  const bank = new Map();
  const production = productionContract(dict, kanji, bank);
  const rows = Array.isArray(sentences) ? sentences : [];
  const pending = [];
  for (const [word, record] of Object.entries(dict)) {
    if (!isListedWord(word, record) || !Array.isArray(index?.[word])) continue;
    const lengths = [];
    for (const id of index[word]) {
      if (!Number.isSafeInteger(id) || id < 0) continue;
      const length = witnessLength(rows[id], word, record.r, sources);
      if (length) lengths.push(length);
    }
    if (lengths.length) pending.push({ word, record, lengths });
  }

  fillExampleBank(
    bank,
    pending.map(({ word }) => word),
    index,
    sentences,
    sources,
    production.inflate,
  );
  const kanaFirst = kanaFirstCompounds(entries, dict);
  const candidates = pending.map(({ word, record, lengths }) =>
    candidateFor(word, record, lengths, readings, production, kanaFirst),
  );

  const byChar = new Map();
  for (const candidate of candidates) {
    const record = dict[candidate.word];
    for (const char of new Set(record.k)) {
      if (!kanji[char] || !candidate.word.includes(char)) continue;
      if (!byChar.has(char)) byChar.set(char, []);
      byChar.get(char).push(candidate);
    }
  }

  return Object.fromEntries(
    [...byChar.entries()]
      .sort(([a], [b]) => byCodePoint(a, b))
      .map(([char, choices]) => [char, [...choices].sort(compareForCharacter(char))[0].word]),
  );
}

function generatedSource() {
  const words = chooseExampleWords(readBank());
  return [
    '// Generated by tools/build-kanji-example-words.mjs; do not edit.',
    '// Dictionary and readings: prototypes/corridor/data/share_alike/.',
    '// Examples: prototypes/corridor/data/proprietary_safe/examples/ —',
    '// SNOW T15・T23 (CC BY 4.0) and Tanaka Corpus / Tatoeba (CC BY 2.0 FR).',
    '// Flagged rows, missing sources and ja.wikinews rows are never used.',
    `const words = ${JSON.stringify(words)};`,
    'export function kanjiExampleWord(char) {',
    "  return typeof char === 'string' && Object.hasOwn(words, char) ? words[char] : '';",
    '}',
    '',
  ].join('\n');
}

function main(args) {
  if (args.length && !(args.length === 1 && args[0] === '--check')) {
    console.error('Usage: node tools/build-kanji-example-words.mjs [--check]');
    return 2;
  }
  const expected = generatedSource();
  if (!args.length) {
    writeFileSync(OUTPUT, expected);
    return 0;
  }

  let actual = null;
  try {
    actual = readFileSync(OUTPUT, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (actual !== expected) {
    console.error(
      'prototypes/corridor/modules/kanji-example-words.mjs is stale or missing; ' +
        'run node tools/build-kanji-example-words.mjs',
    );
    return 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}

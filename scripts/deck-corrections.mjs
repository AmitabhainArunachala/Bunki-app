#!/usr/bin/env node
/**
 * The faults mended in the shipped study cards (decks/corrections.json), laid over the frozen packs.
 *
 * The packs n2, n1, senmon and kotoba-master are the bytes a private producer made, and the Study content is bound to
 * them by digest. A mended card therefore changes four files together: the pack, the Study content (its own copy of the
 * meaning, the note and the kanji, and the pack's digest), the reviewed pin, and the words' notes. This script changes
 * them all or none.
 *
 * Ids are never touched. A word's id was made from its first spelling and stays, and with it every card id, task key
 * and review. scripts/ci/canonical-decks.mjs lays the same rows over the producer's output before it compares, and
 * scripts/sync-shared-study-content.mjs over a new Study catalog, so a later import keeps them.
 *
 * Usage: node scripts/deck-corrections.mjs            mend the committed files
 *        node scripts/deck-corrections.mjs --check    fail if a correction is not in them
 */
/* global structuredClone */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CORRECTIONS = 'decks/corrections.json';
/** what a row may mend: on a word (the note only in the Study content), or on one card of it */
const WORD_FIELDS = ['term', 'reading', 'meaning', 'defJa', 'kanji', 'note'];
const CARD_FIELDS = ['en', 'enTarget', 'ruby'];

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const spelled = (ruby) => ruby.map(([text]) => text).join('');

/** The rows of a checkout, checked for shape. A tree without the file has none. */
export function readCorrections(root) {
  const path = join(root, CORRECTIONS);
  if (!existsSync(path)) return [];
  const file = JSON.parse(readFileSync(path, 'utf8'));
  if (file.format !== 'bunki-deck-corrections' || !Array.isArray(file.rows))
    throw new Error(`${CORRECTIONS}: unknown format`);
  const seen = new Set();
  for (const row of file.rows) {
    const at = `${row.deck} ${row.card ?? row.word} ${row.field}`;
    if (!(row.card ? CARD_FIELDS : WORD_FIELDS).includes(row.field))
      throw new Error(`${at}: not a field a correction may change`);
    if (!row.word || !row.why || same(row.was, row.now)) throw new Error(`${at}: incomplete row`);
    if (row.card && !row.card.startsWith(`${row.word}-`))
      throw new Error(`${at}: the card is not the word's`);
    if (row.field === 'ruby' && spelled(row.was) !== spelled(row.now))
      throw new Error(`${at}: a reading may not change the text`);
    const key = at + (row.field === 'ruby' ? JSON.stringify(row.was) : '');
    if (seen.has(key)) throw new Error(`${at}: named twice`);
    seen.add(key);
  }
  return file.rows;
}

/** `ruby` with the run `was` replaced by `now`; a run that stands there twice, or not at all, is refused. */
function mendRuby(ruby, { was, now }, at) {
  const found = (run) =>
    ruby.flatMap((_, i) => (same(ruby.slice(i, i + run.length), run) ? [i] : []));
  const old = found(was);
  if (old.length === 1)
    return [...ruby.slice(0, old[0]), ...now, ...ruby.slice(old[0] + was.length)];
  if (!old.length && found(now).length === 1) return ruby;
  throw new Error(`${at}: the reading to mend was not found once`);
}

function mendField(target, row, at) {
  const value = target[row.field];
  if (row.field === 'ruby') target.ruby = mendRuby(value, row, at);
  else if (same(value, row.was)) target[row.field] = structuredClone(row.now);
  else if (!same(value, row.now)) throw new Error(`${at}: ${row.field} is neither value`);
}

/** A pack with its corrections. Rows for the Study content alone (notes) are passed over. */
export function correctDeck(id, deck, rows) {
  const mine = rows.filter((row) => row.deck === id && row.field !== 'note');
  if (!mine.length) return deck;
  const mended = structuredClone(deck);
  for (const row of mine) {
    const at = `${id} ${row.card ?? row.word}`;
    const word = mended.words.find((entry) => entry.id === row.word);
    const target = row.card ? word?.cards.find((card) => card.id === row.card) : word;
    if (!target) throw new Error(`${at}: no such card`);
    mendField(target, row, at);
  }
  return mended;
}

/** Nihongo Study's catalog with the same corrections, for the next import (it names every field itself). */
export function correctCatalog(catalog, rows) {
  const byWord = Map.groupBy(rows, (row) => JSON.stringify([row.deck, row.word]));
  return catalog.map((entry) => {
    const mine =
      entry.player && byWord.get(JSON.stringify([entry.player.deckId, entry.player.wordId]));
    if (!mine) return entry;
    const mended = structuredClone(entry);
    for (const row of mine) {
      if (row.card && row.card !== entry.player.cardId) continue;
      const at = `catalog ${entry.taskKey}`;
      if (row.field === 'ruby') mended.rubySegments = mendRuby(mended.rubySegments, row, at);
      else mendField(mended, row, at);
    }
    return mended;
  });
}

/** The Study content with its own copy of the mended fields, and the digests of the mended packs. */
export function correctContent(content, rows, digests) {
  const mended = structuredClone(content);
  const at = new Map(
    mended.rows
      .filter((row) => row[1] === 'vocabulary.read.v1')
      .map((row, i) => [JSON.stringify([row[6], row[7]]), mended.presentation[i]]),
  );
  for (const row of rows) {
    if (!['meaning', 'defJa', 'kanji', 'note'].includes(row.field)) continue;
    const shown = at.get(JSON.stringify([row.deck, row.word]));
    if (!shown) throw new Error(`${row.deck} ${row.word}: the Study content has no such word`);
    mendField(shown, row, `Study content ${row.word}`);
  }
  for (const [id, sha256] of Object.entries(digests)) mended.packs[id].sha256 = sha256;
  return mended;
}

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

/** Every committed file a correction reaches, as it should read: path → text. */
export function correctedFiles(root) {
  const rows = readCorrections(root);
  const text = (path) => readFileSync(join(root, path), 'utf8');
  const files = new Map();
  const digests = {};
  for (const id of new Set(rows.map((row) => row.deck))) {
    const path = `prototypes/corridor/decks/${id}/deck.json`;
    const before = text(path);
    const deck = JSON.parse(before);
    if (JSON.stringify(deck) !== before) throw new Error(`${path}: not in the producer's form`);
    const after = JSON.stringify(correctDeck(id, deck, rows));
    files.set(path, after);
    digests[id] = sha256(after);
  }
  const contentPath = 'prototypes/corridor/data/shared-study-content.json';
  const content = correctContent(JSON.parse(text(contentPath)), rows, digests);
  files.set(contentPath, `${JSON.stringify(content, null, 2)}\n`);
  const pinPath = 'scripts/shared-study-pin.json';
  const pin = JSON.parse(text(pinPath));
  pin.contentBindingSha256 = sha256(files.get(contentPath));
  files.set(pinPath, `${JSON.stringify(pin, null, 2)}\n`);
  return files;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const stale = [...correctedFiles(root)].filter(
    ([path, text]) => readFileSync(join(root, path), 'utf8') !== text,
  );
  if (!process.argv.includes('--check'))
    for (const [path, text] of stale) writeFileSync(join(root, path), text);
  else if (stale.length) {
    console.error(`Not mended: ${stale.map(([path]) => path).join(', ')}`);
    process.exit(1);
  }
  console.log(JSON.stringify({ rows: readCorrections(root).length, changed: stale.length }));
}

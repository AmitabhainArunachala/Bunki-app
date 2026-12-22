#!/usr/bin/env node
/**
 * decks/word-notes.json: one Japanese definition and one explanation for every deck word, read from the Study Room's
 * own content (data/shared-study-content.json) and joined to the decks' words by the note id both carry.
 *
 * Must M11 (the owner): "Every card back carries a full English translation of the whole front, furigana, an
 * explanation, and English and Japanese definitions." The decks shipped without an explanation on about half their
 * cards while the Study Room already had one for the same word. This file closes that gap for the deck cards, and
 * gives a saved word's card its Japanese definition when a deck defines the word.
 *
 * scripts/word-notes-authored.json holds the few explanations no source had.
 *
 * A row is [word, reading, Japanese definition, explanation]. A word that two decks define keeps its first row.
 *
 * Usage: node scripts/build-word-notes.mjs            write the file
 *        node scripts/build-word-notes.mjs --check    fail if the committed file differs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { URL, fileURLToPath } from 'node:url';

const CORRIDOR = resolve(dirname(fileURLToPath(import.meta.url)), '../prototypes/corridor');
const DECKS = ['n1', 'n2', 'senmon', 'kotoba-master'];
const OUT = join(CORRIDOR, 'decks/word-notes.json');
const json = (path) => JSON.parse(readFileSync(join(CORRIDOR, path), 'utf8'));

export function buildWordNotes() {
  const content = json('data/shared-study-content.json');
  const vocabulary = content.rows.filter((row) => row[1] === 'vocabulary.read.v1');
  if (vocabulary.length !== content.presentation.length)
    throw new Error('the Study content no longer lists one presentation per vocabulary task');
  const byNote = new Map(vocabulary.map((row, i) => [row[7], content.presentation[i]]));
  const authored = new Map(
    JSON.parse(
      readFileSync(new URL('./word-notes-authored.json', import.meta.url), 'utf8'),
    ).rows.map(([word, reading, note]) => [`${word}|${reading}`, note]),
  );
  const rows = [];
  const seen = new Set();
  for (const deck of DECKS) {
    for (const word of json(`decks/${deck}/deck.json`).words) {
      const shown = byNote.get(word.id);
      if (!shown) continue;
      // the join is only as good as the two sides agreeing on the word
      if (shown.defJa !== word.defJa || shown.meaning !== word.meaning)
        throw new Error(`${deck} ${word.id} ${word.term}: the deck and the Study content differ`);
      const key = `${word.term}|${word.reading}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push([word.term, word.reading, word.defJa || '', shown.note || authored.get(key) || '']);
    }
  }
  return { format: 'bunki-word-notes', version: 1, source: 'data/shared-study-content.json', rows };
}

export const wordNotesText = () => {
  const { rows, ...head } = buildWordNotes();
  return `${JSON.stringify(head).slice(0, -1)},"rows":[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]}\n`;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = wordNotesText();
  if (process.argv.includes('--check')) {
    if (readFileSync(OUT, 'utf8') !== text) {
      console.error('decks/word-notes.json is stale: run node scripts/build-word-notes.mjs');
      process.exit(1);
    }
  } else writeFileSync(OUT, text);
}

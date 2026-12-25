#!/usr/bin/env node
/**
 * Reads every shipped study deck and names what is wrong with a card, by one fixed list of faults: raw code, an empty
 * meaning, a reading that does not belong to the spelling, a doubled card, English that is cut off, a sentence without
 * its word, and a kanji without its reading. It judges form, never sense: whether a meaning is the right one needs a
 * reader (docs/srs/DECK_FAULTS.md).
 *
 * Usage: node scripts/sweep-decks.mjs            the counts, and every card behind them
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SWEPT = ['n2', 'n1', 'senmon', 'kotoba-master', 'kotoba-mcd', 'kotoba-mine'];
export const FAULTS = [
  'raw-code',
  'empty-meaning',
  'okurigana',
  'doubled-word',
  'doubled-card',
  'cut-english',
  'word-not-in-sentence',
  'kanji-without-reading',
  'reading-misaligned',
];

const KANJI = /[\u3400-\u9fff\uf900-\ufaff々〆]/u;
const hira = (text) =>
  text.replace(/[ァ-ヶ]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));

/** Can `reading` be the reading of `spelling`? Its kana must stand in the reading, in order; the rest is free.
 * Marks (～, a bracketed な), and signs read by name (×, ヵ, figures) are free too. */
export function fits(spelling, reading) {
  const plain = (text) => hira(text.replace(/[（(].*?[)）]|[～〜・、]/gu, ''));
  const pattern = [...spelling.replace(/[（(].*?[)）]|[～〜・、]/gu, '')]
    .map((ch) => (/[ぁ-ゖァ-ヴー]/u.test(ch) ? hira(ch) : '.+?'))
    .join('');
  return new RegExp(`^${pattern}$`, 'u').test(plain(reading));
}

const strings = (value) =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : [];

const RAW =
  /&(?:#x?[0-9a-f]+|[a-z]+);|<\/?[a-z][^>]*>|\{\{|\}\}|\\[nu]|\ufffd|undefined|\[object/iu;

/** The notes on the backs of the cards. They stand in the Study content alone, so no deck file shows their faults. */
export function sweepNotes(content) {
  return content.rows
    .filter((row) => row[1] === 'vocabulary.read.v1')
    .map((row, i) => ['raw-code', row[7], content.presentation[i].note ?? ''])
    .filter(([, , note]) => RAW.test(note));
}

/** [fault, word id or card id, what stands there] for one deck */
export function sweepDeck(deck) {
  const found = [];
  const words = new Map();
  const texts = new Map();
  for (const word of deck.words) {
    const { cards, ...entry } = word;
    const add = (fault, id, what) => found.push([fault, id, what]);
    const code = (id, value) => {
      for (const text of strings(value)) if (RAW.test(text)) add('raw-code', id, text.slice(0, 80));
    };
    code(word.id, entry);
    if (!word.meaning?.trim() || !word.defJa?.trim()) add('empty-meaning', word.id, word.term);
    // a dictionary-style headword lists its readings (フウ／かぜ); each must fit
    if (!word.reading.split('／').every((reading) => fits(word.term, reading)))
      add('okurigana', word.id, `${word.term} [${word.reading}]`);
    const key = `${word.term}|${word.reading}`;
    if (words.has(key)) add('doubled-word', word.id, `${key} = ${words.get(key)}`);
    words.set(key, word.id);
    const meaning = word.meaning?.trim() ?? '';
    if (
      (meaning.match(/\(/gu) ?? []).length !== (meaning.match(/\)/gu) ?? []).length ||
      /[,;:(/]$|^[,;:)/]|(?:^|\s)(?:a|an|the)$/u.test(meaning)
    )
      add('cut-english', word.id, meaning);
    for (const card of cards) {
      code(card.id, card);
      const text = `${card.type ?? ''}|${card.form}|${card.ja}|${card.type === 'kanji' ? card.id : ''}`;
      if (texts.has(text)) add('doubled-card', card.id, `= ${texts.get(text)}`);
      texts.set(text, card.id);
      if (!card.en?.trim()) add('empty-meaning', card.id, card.ja.slice(0, 30));
      else if (!/[.!?"”’')\]…]$/u.test(card.en.trim()))
        add('cut-english', card.id, card.en.slice(-60));
      const marked = card.ruby.filter((part) => part.length > 2);
      if (
        !card.ja.includes(card.form) ||
        !marked.length ||
        card.ruby.map(([part]) => part).join('') !== card.ja
      )
        add('word-not-in-sentence', card.id, `${word.term}: ${card.form}`);
      for (const [part, reading] of card.ruby) {
        if (KANJI.test(part) && !reading) add('kanji-without-reading', card.id, part);
        else if (KANJI.test(part) && (KANJI.test(reading) || !fits(part, reading)))
          add('reading-misaligned', card.id, `${part} [${reading}]`);
      }
    }
  }
  return found;
}

export function countFaults(found) {
  return Object.fromEntries(
    FAULTS.map((name) => [name, found.filter(([fault]) => fault === name).length]),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const all = [];
  for (const id of SWEPT) {
    const deck = JSON.parse(
      readFileSync(join(root, 'prototypes/corridor/decks', id, 'deck.json'), 'utf8'),
    );
    for (const row of sweepDeck(deck)) all.push([id, ...row]);
  }
  const content = 'prototypes/corridor/data/shared-study-content.json';
  for (const row of sweepNotes(JSON.parse(readFileSync(join(root, content), 'utf8'))))
    all.push(['notes', ...row]);
  for (const row of all) console.log(row.join('\t'));
  console.log(JSON.stringify(countFaults(all.map(([, ...row]) => row))));
}

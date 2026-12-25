/** The shipped study cards, swept for faults of form, before and after decks/corrections.json, and proof that no
 * correction moves an id: a learner's schedule hangs on the card ids and on the Study task keys. */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  correctCatalog,
  correctContent,
  correctDeck,
  correctedFiles,
  readCorrections,
} from '../scripts/deck-corrections.mjs';
import { SWEPT, countFaults, fits, sweepDeck, sweepNotes } from '../scripts/sweep-decks.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(REPO, path), 'utf8');
const rows = readCorrections(REPO);
const undo = rows.map((row) => ({ ...row, was: row.now, now: row.was }));
const decks = new Map(
  SWEPT.map((id) => [id, JSON.parse(read(`prototypes/corridor/decks/${id}/deck.json`))]),
);
const before = new Map([...decks].map(([id, deck]) => [id, correctDeck(id, deck, undo)]));
const sweep = (all) => [...all].flatMap(([, deck]) => sweepDeck(deck));
const NONE = {
  'raw-code': 0,
  'empty-meaning': 0,
  okurigana: 0,
  'doubled-word': 0,
  'doubled-card': 0,
  'cut-english': 0,
  'word-not-in-sentence': 0,
  'kanji-without-reading': 0,
  'reading-misaligned': 0,
};

describe('the study cards', () => {
  it('counts the faults before the corrections and after them', () => {
    expect(countFaults(sweep(before))).toEqual({
      ...NONE,
      'raw-code': 2,
      'kanji-without-reading': 5,
      okurigana: 2,
      'reading-misaligned': 1,
    });
    expect(countFaults(sweep(decks))).toEqual({ ...NONE, okurigana: 2, 'reading-misaligned': 1 });
  }, 60_000);

  it('thirteen notes on the backs showed raw code, and none does now', () => {
    const content = JSON.parse(read('prototypes/corridor/data/shared-study-content.json'));
    expect(sweepNotes(correctContent(content, undo, {}))).toHaveLength(13);
    expect(sweepNotes(content)).toEqual([]);
    expect(read('prototypes/corridor/decks/word-notes.json')).not.toMatch(/&#x?[0-9a-f]+;/iu);
  }, 60_000);

  it('every fault that is left is on the list for a person', () => {
    const list = read('docs/srs/DECK_FAULTS.md');
    expect(sweep(decks).filter(([, id]) => !list.includes(`\`${id}\``))).toEqual([]);
  }, 60_000);

  it('the committed decks, Study content and pin hold every correction', () => {
    const stale = [...correctedFiles(REPO)].filter(([path, text]) => read(path) !== text);
    expect(stale.map(([path]) => path)).toEqual([]);
    const word = (deck, id) => decks.get(deck).words.find((entry) => entry.id === id);
    expect(word('n2', 'nn-7eba21bf9c').meaning).toMatch(/^to separate/u);
    expect(word('n1', 'nn-8f362355ae')).toMatchObject({ term: '摩る', reading: 'さする' });
    expect(word('n1', 'nn-29cc6605a6')).toMatchObject({ term: '取り分け', reading: 'とりわけ' });
    expect(word('n1', 'nn-59c17c72e4')).toMatchObject({ term: '兆し', reading: 'きざし' });
    expect(word('kotoba-master', 'nn-c2401fc55e').meaning).toBe("it'll all work out");
  }, 60_000);

  it('no id, sentence or task key moves: the frozen registry still names every card', () => {
    const ids = (all) =>
      [...all].flatMap(([id, deck]) =>
        deck.words.flatMap((word) => word.cards.map((card) => [id, word.id, card.id, card.ja])),
      );
    expect(ids(decks)).toEqual(ids(before));
    const registry = JSON.parse(read('prototypes/corridor/data/shared-study/registry.json'));
    const content = JSON.parse(read('prototypes/corridor/data/shared-study-content.json'));
    const keys = content.rows.map(([note, contract, passage]) =>
      JSON.stringify([note, contract, passage]),
    );
    expect(new Set(keys)).toEqual(new Set(registry.tasks.map((task) => task.taskKey)));
    const shipped = new Set(ids(decks).map(([deck, word, card]) => `${deck} ${word} ${card}`));
    const missing = registry.tasks
      .filter((task) => task.player && task.player.deckId !== 'kotoba-generated')
      .filter(({ player: p }) => !shipped.has(`${p.deckId} ${p.wordId} ${p.cardId}`));
    expect(missing).toEqual([]);
  }, 60_000);

  it('a correction that does not find its value is refused, and a new Study catalog gets the same rows', () => {
    const [row] = rows;
    const deck = before.get(row.deck);
    expect(() => correctDeck(row.deck, deck, [{ ...row, was: 'another value' }])).toThrow(
      /neither value/u,
    );
    expect(() => correctDeck(row.deck, deck, [{ ...row, word: 'nn-0000000000' }])).toThrow(
      /no such card/u,
    );
    const entry = {
      taskKey: 'k',
      meaning: row.was,
      player: { deckId: row.deck, wordId: row.word, cardId: `${row.word}-20bd6908` },
    };
    expect(correctCatalog([entry], [row])[0].meaning).toBe(row.now);
    expect(entry.meaning).toBe(row.was);
  }, 60_000);

  it('a reading fits only a spelling whose kana it holds', () => {
    expect(fits('兆し', 'きざし')).toBe(true);
    expect(fits('取り分け', 'とりわけ')).toBe(true);
    expect(fits('競い', 'きそ')).toBe(false);
    expect(fits('競い', 'きそい')).toBe(true);
    expect(fits('下品(な)', 'げひん')).toBe(true);
  });
});

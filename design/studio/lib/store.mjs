/* global process */
// Reads the library. Plain files are the source of truth; every index is made here, on the spot, and never saved.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOME = join(dirname(fileURLToPath(import.meta.url)), '..');
export const REPO = join(HOME, '..', '..');
/** Where the cards, their records and the plan live. Only the tests change it, to an empty folder of their own. */
export const WORK = process.env.CARD_STUDIO_WORK ?? HOME;
export const KINDS = ['people', 'works', 'texts', 'moves', 'lessons'];
/** Pairs the owner was shown. A choice outranks every lesson. */
export const picks = () => readLines(join(HOME, 'library/picks.jsonl'));
export const chosen = () => picks().filter((p) => p.kept === 'a' || p.kept === 'b');

export function readLines(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .map((line, index) => ({ line: line.trim(), index: index + 1 }))
    .filter(({ line }) => line)
    .map(({ line, index }) => {
      try {
        return { ...JSON.parse(line), _at: `${relative(REPO, path)}:${index}` };
      } catch (error) {
        throw new Error(
          `${relative(REPO, path)} line ${index} is not one JSON object: ${error.message}`,
          { cause: error },
        );
      }
    });
}

/** Everything known, joined: the shared library plus what each card folder adds. */
export function library() {
  const lib = Object.fromEntries(
    KINDS.map((kind) => [kind, readLines(join(HOME, 'library', `${kind}.jsonl`))]),
  );
  lib.hands = readLines(join(HOME, 'library/hands.jsonl'));
  lib.cards = readdirSync(join(WORK, 'cards'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(WORK, 'cards', entry.name, 'card.json')))
    .map((entry) => {
      const dir = join(WORK, 'cards', entry.name);
      let card;
      try {
        card = JSON.parse(readFileSync(join(dir, 'card.json'), 'utf8'));
      } catch (error) {
        throw new Error(`cards/${entry.name}/card.json is not valid JSON: ${error.message}`, {
          cause: error,
        });
      }
      return {
        ...card,
        id: entry.name.normalize('NFC'),
        dir,
        verdicts: readLines(join(dir, 'verdicts.jsonl')),
        learned: readLines(join(dir, 'learned.jsonl')),
      };
    });
  // A maker writes new works, people, texts and moves in its own card folder, so two makers never edit one file.
  for (const card of lib.cards)
    for (const kind of ['people', 'works', 'texts', 'moves'])
      for (const row of card.adds?.[kind] ?? [])
        lib[kind].push({ ...row, from_card: card.id, _at: `cards/${card.id}/card.json` });
  lib.by = {};
  for (const kind of KINDS) lib.by[kind] = new Map(lib[kind].map((row) => [row.id, row]));
  return lib;
}

export const cardDir = (id) => join(WORK, 'cards', id.normalize('NFC'));
export const kanjiOf = (text) => [...new Set([...text].filter((c) => /\p{Script=Han}/u.test(c) && c !== '々'))];

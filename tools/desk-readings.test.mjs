import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  RULES,
  checkLine,
  openDictionary,
  readExamples,
  readLine,
  shownOver,
} from '../scripts/desk/readings.mjs';

const REPO = process.env.DESK_REPO ?? resolve(dirname(fileURLToPath(import.meta.url)), '..');
const examples = readExamples();
/** The twenty, what the first run found beyond them, and whatever has been mended since. */
const known = [...examples.planted, ...examples.found, ...examples.mended];
const dictionary = openDictionary(join(REPO, 'prototypes/corridor'), {
  also: examples.also,
});

const found = (line, from = dictionary) => checkLine(line, from).found;
const meets = (a, b) => a.from < b.to && b.from < a.to;

/** A fault is found when it is named with its right answer, or held with that answer among the choices. */
function namesTheFault(places, fault, mended) {
  return places.some((p) => {
    if (!meets(p, fault)) return false;
    if (p.right) return p.right === shownOver(mended, p.from, p.to);
    return fault.right.every((r) => p.options.includes(r));
  });
}

describe('the reading check', () => {
  it('has its twelve rules, twenty planted faults and a hundred good lines', () => {
    expect(RULES).toHaveLength(12);
    expect(examples.planted).toHaveLength(20);
    expect(examples.good).toHaveLength(100);
  });

  it.each(known)('finds the fault in $line', (example) => {
    const { shown, mended, faults } = readLine(example);
    expect(faults.length).toBeGreaterThan(0);
    const places = found(shown);
    for (const fault of faults) expect(namesTheFault(places, fault, mended)).toBe(true);
    expect(places.filter((p) => !faults.some((f) => meets(p, f)))).toEqual([]);
  });

  it.each(known)('passes $line once it is mended', (example) => {
    expect(found(readLine(example).mended)).toEqual([]);
  });

  it('holds back at most one good line in a hundred', () => {
    const held = examples.good.filter((example) => found(readLine(example).shown).length);
    expect(held.map((example) => example.line).slice(1)).toEqual([]);
  });

  it('needs the dictionary for まさよし and the rules for the other nineteen', () => {
    const missed = examples.planted.filter(
      (example) => !found(readLine(example).shown, null).length,
    );
    expect(missed.map((example) => example.line)).toEqual([
      expect.stringContaining('[正義|まさよし→せいぎ]'),
    ]);
  });

  it('asks a person once about a name, and keeps to the answer', () => {
    const { shown } = readLine({
      line: '[飛鳥|あすか]の[寺|てら]。',
      words: '飛鳥 の 寺 。',
    });
    expect(found(shown)).toMatchObject([{ written: '飛鳥', verdict: 'ask' }]);
    const answered = (reading) =>
      checkLine(shown, dictionary, { decided: [{ written: '飛鳥', reading }] }).found;
    expect(answered('あすか')).toEqual([]);
    expect(answered('ひちょう')).toMatchObject([{ verdict: 'wrong', right: 'ひちょう' }]);
  });

  it('holds a text in old Japanese until somebody has read it', () => {
    const line =
      '[広|ひろ]ク[会議|かいぎ]ヲ[興|おこ]シ、[旧来|きゅうらい]ノ[陋習|ろうしゅう]ヲ[破|は]リ、[智識|ちしき]ヲ[求|もと]ムベシ。';
    const { shown } = readLine({ line });
    expect(checkLine(shown).found).toMatchObject([{ rule: 'old Japanese', verdict: 'ask' }]);
    expect(checkLine(shown, null, { decided: [{ old: true }] }).found).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import type { Proposal } from '../../src/core/types';
import { oneLineToMend, type OwnLine } from '../../src/rooms/talk/mend';

const signed = (sure: number) => ({ who: 'judge:stand-in', version: '0', sure });
const own: OwnLine[] = [
  { id: 'said:1@1', text: 'きのう映画に見ました' },
  { id: 'said:2@1', text: 'とてもおもしろいでした' },
];
const slip = (line: string, quote: string, better: string, sure: number): Proposal => ({
  kind: 'slip',
  line,
  quotes: [quote],
  better,
  signed: signed(sure),
});

describe('one line to mend', () => {
  it('gives one line, the surest, and keeps the rest for one page', () => {
    const found = oneLineToMend(own, [
      slip('said:1@1', '映画に見ました', '映画を見ました', 0.7),
      slip('said:2@1', 'おもしろいでした', 'おもしろかったです', 0.9),
    ]);
    expect(found.mend?.line.id).toBe('said:2@1');
    expect(found.rest.length).toBe(1);
    expect(found.struck).toBe(0);
  });

  it('strikes out a quotation that is not the learner’s own, letter for letter', () => {
    const found = oneLineToMend(own, [
      slip('said:1@1', '映画を見ました', '映画を見ました', 0.99),
      slip('said:9@1', '映画に見ました', '映画を見ました', 0.99),
      slip('said:1@1', '', '映画を見ました', 0.99),
    ]);
    expect(found).toEqual({ mend: null, rest: [], struck: 3 });
  });

  it('a card or a door is never the line to mend', () => {
    const found = oneLineToMend(own, [
      { kind: 'card', door: 'add_card', input: {}, quotes: ['映画'], signed: signed(1) },
    ]);
    expect(found.mend).toBeNull();
    expect(found.rest.length).toBe(1);
  });

  it.todo('step 4: a slip counts only when mended, agreed to, or made twice on different days');
  it.todo('step 4: the reading of a better line agrees with the entry it names');
});

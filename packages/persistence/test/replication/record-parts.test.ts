import { describe, expect, it } from 'vitest';

import { encodeLocalJson } from '../../src/replication/json.ts';
import {
  cardParts,
  cardSlot,
  describeParts,
  historyParts,
  undoLastReview,
  verifyParts,
  type CardEntry,
  type HistoryPage,
} from '../../src/replication/record-parts.ts';

const card = (key: string, place: number): CardEntry => ({
  key,
  place,
  taken: { id: key.slice(5), t: 'word' },
  schedule: { due: 12, reps: 5 },
});
function reviews(n: number) {
  return Array.from({ length: n }, (_, i) => [i, 'word:庭', 3]);
}

describe('record parts, outside the live record path', () => {
  it.each([128, 256] as const)('creates only occupied parts with %i fixed slots', (slots) => {
    const a = card('word:庭', 9),
      b = card('word:駅', 1);
    expect(cardSlot(a.key, slots)).toBe(242 % slots);
    expect(cardSlot(b.key, slots)).toBe(38);
    expect(cardParts([], slots)).toEqual([]);
    const parts = cardParts([a, b], slots);
    expect(parts).toHaveLength(2);
    expect(parts).toEqual(cardParts([b, a], slots));
    expect(parts.flatMap((p) => p.rows).sort((x, y) => x.place - y.place)).toEqual([b, a]);
    expect(parts.find((p) => p.index === cardSlot(a.key, slots))?.rows[0]).toEqual(a);
    expect(() => cardParts([a, { ...a, place: 3 }], slots)).toThrow();
    expect(() => cardParts([b, { ...a, place: 1 }], slots)).toThrow();
  });

  it('preserves ordering independently of arrival and hash collisions', () => {
    const cards = Array.from({ length: 700 }, (_, i) => card('word:語' + i, i));
    const parts = cardParts(cards, 128);
    expect(parts).toEqual(cardParts([...cards].reverse(), 128));
    expect(parts.flatMap((p) => p.rows).sort((a, b) => a.place - b.place)).toEqual(cards);
    expect(() => cardSlot('word:庭', 64 as 128)).toThrow();
  });

  it('takes a copy at each yield even when an iterator reuses its row', () => {
    function* stream() {
      const row = [1, 'word:庭', 3];
      yield row;
      row[0] = 2;
      yield row;
    }
    expect(historyParts('reviews', stream())[0]!.rows).toEqual([
      [1, 'word:庭', 3],
      [2, 'word:庭', 3],
    ]);
  });

  it.each([1999, 2000, 2001, 4000])(
    'undo after %i reviews preserves every sealed byte',
    (count) => {
      const pages = historyParts('reviews', reviews(count));
      const bytes = pages.map((p) => encodeLocalJson(p).text);
      const before = { due: 3, reps: 4 };
      const current = card('word:庭', 14);
      const result = undoLastReview(pages.at(-1)!, current, before);
      expect(result.card).toEqual({ ...current, schedule: before });
      expect(current.schedule).toEqual({ due: 12, reps: 5 });
      expect(pages.map((p) => encodeLocalJson(p).text)).toEqual(bytes);
      expect(result.page.index).toBe(Math.floor(count / 2000));
      expect(result.page.rows.at(-1)).toEqual({ undo: count - 1, key: current.key });
      expect(result.page.rows).toHaveLength((count % 2000) + 1);
      const next = [...pages.slice(0, result.page.index), result.page];
      const parts = [...next, ...cardParts([result.card], 128)];
      verifyParts(describeParts(parts, 128), parts);
      expect(() => undoLastReview(result.page, current, before)).toThrow();
      expect(() => undoLastReview(pages.at(-1)!, card('word:駅', 2), before)).toThrow();
    },
  );

  it('validates a flat ordered list and refuses missing, changed or displaced data', () => {
    const data = reviews(2001);
    const [a, b] = historyParts('reviews', data) as [HistoryPage, HistoryPage];
    const taps = historyParts('taps', [[0, 'tap', 'word:庭']]);
    const cards = cardParts([card('word:庭', 0)], 128);
    const parts = [a, b, ...taps, ...cards];
    const root = describeParts(parts, 128);
    expect(root.parts).toHaveLength(4);
    expect(root.parts.map((p) => p.count)).toEqual([2000, 1, 1, 1]);
    data[0]![0] = 999;
    expect(a.rows[0]).toEqual([0, 'word:庭', 3]);
    expect(Object.isFrozen(a.rows[0])).toBe(true);
    verifyParts(root, parts);
    expect(() => verifyParts(root, parts.slice(0, -1))).toThrow();
    expect(() =>
      verifyParts(root, [a, { ...b, rows: [[2000, 'word:庭', 4]] }, ...taps, ...cards]),
    ).toThrow();
    expect(() => verifyParts({ ...root, slots: 256 }, parts)).toThrow();
    expect(() => describeParts([b, a], 128)).toThrow();
    expect(() => describeParts([a, a], 128)).toThrow();
    expect(() => describeParts([{ ...a, rows: a.rows.slice(1) }, b], 128)).toThrow();
    expect(() => describeParts([{ ...cards[0]!, index: 0 }], 128)).toThrow();
    expect(() =>
      describeParts([a, { ...b, rows: [{ undo: 2000, key: 'word:庭' }] }], 128),
    ).toThrow();
    expect(() =>
      describeParts([a, { ...b, rows: [{ undo: 1999, key: 'word:駅' }] }], 128),
    ).toThrow();
  });
});

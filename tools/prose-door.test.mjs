// @vitest-environment node
import { expect, test } from 'vitest';

import { readerPlaces } from './reader-places.mjs';

test('reader joins お金 when the reviewed meaning belongs to the whole word', () => {
  const reader = readerPlaces();
  for (const [id, at] of [
    ['bunki-graded-n3-gratitude-week', 340],
    ['bunki-read-n2-benzaiten', 13],
    ['bunki-read-n3-rule-of-72', 8],
  ]) {
    const row = reader.rowAt(id, at);
    expect(row.token, id).toMatchObject({ s: 'お金', r: 'おかね', readerSourceEnd: at + 1 });
    expect(reader.rowAt(id, at + 1)).toBe(row);
    expect(reader.door(id, at).b).toBe('お金');
    expect(reader.meaning(id, at)).toBe('money');
  }
  expect(reader.rowAt('aozora:046605', 702).token.s).toBe('お父さん');
  expect(reader.rowAt('bunki-read-n3-rule-of-72', 33).token.s).toBe('高校');
  expect(reader.rowAt('bunki-read-n3-rule-of-72', 34).token.s).toBe('生');
  expect(reader.rowAt('wikinews:1403', 18).token.s).toBe('世界');
  expect(reader.rowAt('wikinews:1403', 19).token.s).toBe('遺産');
});

test('the same 金 stays separate for another sense or an unavailable review', () => {
  const { D, article, reader } = readerPlaces();
  const id = 'bunki-read-n3-rule-of-72';
  const { passage } = article(id);
  const reviews = D.senseSidecar[id];
  const money = reviews[9];
  const protectedSpan = () => reader.glossaryCrossRefPlan(passage).protectedSpan(8, 9);
  try {
    reviews[9] = [money[0], 1, 'agree']; // metal
    expect(protectedSpan()).toBe(true);
    delete reviews[9];
    expect(protectedSpan()).toBe(true);
  } finally {
    reviews[9] = money;
  }
});

test('the reader keeps the reviewed cut while dictionary rows and details load', () => {
  const { D, article, reader } = readerPlaces();
  const { passage } = article('bunki-read-n3-rule-of-72');
  const { dictionaryDetails, dictionaryIndex } = D;
  const plan = reader.glossaryCrossRefPlan(passage);
  try {
    D.dictionaryDetails = new Map();
    for (const index of [dictionaryIndex, null]) {
      D.dictionaryIndex = index;
      expect(plan.protectedSpan(8, 9)).toBe(false); // お金
      expect(plan.protectedSpan(33, 34)).toBe(true); // 高校 | 生
    }
  } finally {
    Object.assign(D, { dictionaryDetails, dictionaryIndex });
  }
});

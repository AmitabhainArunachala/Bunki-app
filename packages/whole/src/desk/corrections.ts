/** Three kinds of correction and what each does to a card (contracts, section 6). The desk says what should happen;
 *  the record and the study engine carry it out. Nothing here moves a date. */
import type { Card, Words } from '../core/types';
import { DeskError } from './checkers';
import type { CardAfter, Correction, CorrectionKind } from './types';

export const CORRECTION_WORDS: Record<CorrectionKind, Words> = {
  clearer: {
    en: 'We made this explanation clearer. Your card is as it was.',
    ja: '説明をわかりやすくしました。カードはそのままです。',
  },
  invalid: {
    en: 'This question was wrong and has been withdrawn. Its date rests until your old answers have been looked at.',
    ja: 'この問題には誤りがあったため取り下げました。これまでの答えを確認するまで、日付は止まります。',
  },
  another: {
    en: 'This now asks something else, so it starts as a new card. The old one can still be read.',
    ja: '問う内容が変わったため、新しいカードとして始まります。前のカードは引き続き読めます。',
  },
};

export function correct(card: Card, c: Correction): CardAfter {
  if (card.item !== c.item)
    throw new DeskError('wrong-card', `${card.key} is not a card of ${c.item}`);
  if (card.revision !== c.from)
    throw new DeskError('wrong-version', `${card.key} stands at ${card.revision}, not ${c.from}`);
  if (c.from === c.to)
    throw new DeskError(
      'no-new-version',
      'a correction is a new version with a pointer from the old one',
    );
  const base = { pointer: { from: c.from, to: c.to }, says: CORRECTION_WORDS[c.kind] };
  if (c.kind === 'clearer') {
    return {
      ...base,
      old: { ...card, revision: c.to },
      fresh: null,
      question: 'same',
      date: 'stays',
      frozen: false,
      oldCanBeRead: true,
    };
  }
  if (c.kind === 'invalid') {
    return {
      ...base,
      old: { ...card },
      fresh: null,
      question: 'withdrawn',
      date: 'frozen',
      frozen: true,
      oldCanBeRead: true,
    };
  }
  if (!c.newItem || c.newItem === c.item)
    throw new DeskError('no-new-item', 'another question is a new item');
  const fresh: Card = {
    key: `${c.newItem}|${c.to}`,
    item: c.newItem,
    revision: c.to,
    head: null,
    state: 0,
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    suspended: false,
    known: false,
    due: null,
  };
  return {
    ...base,
    old: { ...card },
    fresh,
    question: 'new',
    date: 'fresh',
    frozen: false,
    oldCanBeRead: true,
  };
}

import { describe, expect, it } from 'vitest';
import { contrast } from '../../src/core/index';
import type { NoteId, Target } from '../../src/core/types';
import { fitsItsPage, restsOn, writeCard, type CardFrom } from '../../src/mind/card';
import { checkLine, fillFromCard, fillGaps, hasBareNumber } from '../../src/mind/gaps';
import { mayOffer, SPEAK_UP, type OfferState } from '../../src/mind/speak-up';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOW = 400 * DAY;

const urge: Target = { kind: 'word', id: 'entry:1000#s1' };
const wait: Target = { kind: 'word', id: 'entry:2000#s1' };
const hold: Target = { kind: 'word', id: 'entry:3000#s1' };
const pair = contrast(wait, hold, 'form');
const n = (i: number): NoteId => `a:${i}`;

/** An invented learner. */
const from: CardFrom = {
  at: NOW,
  level: { set: 'N3', reads: 'N3', hears: 'N4', says: 'N5' },
  seen: [
    { note: n(1), on: urge, why: 'looked up', at: 1 },
    { note: n(2), on: urge, why: 'looked up', at: 2 },
    { note: n(3), on: urge, why: 'looked up', at: 3 },
    { note: n(4), on: wait, why: 'failed', at: 4 },
    { note: n(5), on: pair, why: 'slipped', at: 5 },
    { note: n(6), on: pair, why: 'slipped', at: 6 },
  ],
  read: [
    { note: n(7), on: hold, at: 7, said: false },
    { note: n(8), on: hold, at: 8, said: false },
    { note: n(9), on: wait, at: 9, said: true },
  ],
  due: [{ is: wait, card: 'k1' }],
  hand: [],
  wishes: [],
  days: { usually: 'evening', minutes: 20 },
};

describe('the learner’s card, written by code', () => {
  const card = writeCard(from);

  it('puts what came up most often first and names the last note', () => {
    expect(card.hot[0]).toEqual({ on: urge, why: 'looked up', times: 3, last: n(3) });
    expect(card.pairs).toEqual([{ on: pair, times: 2, last: n(6) }]);
    expect(card.avoids).toEqual([{ on: hold, read: 2, last: n(8) }]);
    expect(card.due.today).toBe(1);
  });

  it('keeps ten hot words, however many there are', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({
      note: n(100 + i),
      on: { kind: 'word', id: `entry:${i}#s1` } as Target,
      why: 'failed' as const,
      at: i,
    }));
    const big = writeCard({ ...from, seen: many });
    expect(big.hot).toHaveLength(10);
    expect(fitsItsPage(big)).toBe(true);
  });

  it('rests every line on a note', () => {
    expect(restsOn(card)).toEqual([n(3), n(4), n(6), n(8)]);
  });

  it.todo('step 3: the card is written each night and after each sitting, from the record itself');
  it.todo('step 3: while a card is still being asked, its answer stands in neither sheet');
  it.todo('step 3: the provider’s own token count replaces the rough one');
});

describe('numbers are gaps', () => {
  const fill = fillFromCard(writeCard(from));

  it('fills a gap from the card', () => {
    expect(fillGaps('{times:entry:1000#s1} times', fill)).toBe('3 times');
  });

  it('does not show a sentence whose gap can’t be filled', () => {
    expect(fillGaps('{times:entry:9999#s1} times', fill)).toBeNull();
    expect(fillGaps('{grade:today}', fill)).toBeNull();
  });

  it('catches a mind that writes its own number (broken on purpose)', () => {
    const broken = {
      id: 'line:x',
      en: 'You missed it 7 times.',
      ja: '７回まちがえました。',
      rests: [n(3)],
    };
    expect(hasBareNumber(broken.en)).toBe(true);
    expect(hasBareNumber(broken.ja)).toBe(true);
    expect(checkLine(broken, fill)).toBeNull();
  });

  it('marks a guess in both languages', () => {
    const line = checkLine(
      { id: 'line:x', en: 'It looks like 待つ.', ja: '待つに見えます。', rests: [], guess: true },
      fill,
    );
    expect(line?.ja.startsWith('たぶん')).toBe(true);
    expect(line?.en).toContain('have this checked');
  });

  it('never says the one sentence nobody says', () => {
    const praise = { id: 'line:x', en: 'Well done.', ja: '日本語上手ですね。', rests: [] };
    expect(checkLine(praise, fill)).toBeNull();
  });

  it.todo('step 3: a number written in kanji outside a gap is caught too');
  it.todo('step 3: letters the mind quotes really stand in what the learner said');
});

describe('when it may speak up by itself', () => {
  const ok: OfferState = {
    kind: 'a word that keeps slipping',
    reason: n(3),
    justFinished: true,
    somethingOpen: false,
    lastAt: NOW - 11 * MIN,
    today: 2,
    refused: [],
    help: { ready: true, checked: true, takes: 90_000 },
  };

  it('may, when all five hold', () => {
    expect(mayOffer(ok, NOW)).toEqual({ may: true, notNow: [] });
  });

  it('names each of the five when it fails', () => {
    const { reason: _none, ...noReason } = ok;
    expect(mayOffer(noReason, NOW).notNow).toEqual(['no reason in the record']);
    expect(mayOffer({ ...ok, somethingOpen: true }, NOW).notNow).toEqual([
      'in the middle of something',
    ]);
    expect(mayOffer({ ...ok, lastAt: NOW - 9 * MIN }, NOW).notNow).toEqual([
      'spoke up too recently',
    ]);
    expect(mayOffer({ ...ok, today: SPEAK_UP.aDay }, NOW).notNow).toEqual([
      'spoke up too recently',
    ]);
    expect(mayOffer({ ...ok, help: { ...ok.help, takes: 2 * MIN } }, NOW).notNow).toEqual([
      'the help is not ready',
    ]);
  });

  it('stays quiet seven days after one refusal, thirty after two, and for good after three', () => {
    const quiet = (refused: number[], at = NOW) => !mayOffer({ ...ok, refused }, at).may;
    expect(quiet([NOW - 6 * DAY])).toBe(true);
    expect(quiet([NOW - 8 * DAY])).toBe(false);
    expect(quiet([NOW - 40 * DAY, NOW - 29 * DAY])).toBe(true);
    expect(quiet([NOW - 40 * DAY, NOW - 31 * DAY])).toBe(false);
    expect(quiet([NOW - 300 * DAY, NOW - 200 * DAY, NOW - 100 * DAY])).toBe(true);
  });

  it('speaks again once the learner has switched the kind back on', () => {
    const refused = [NOW - 300 * DAY, NOW - 200 * DAY, NOW - 100 * DAY];
    expect(mayOffer({ ...ok, refused, switchedOnAt: NOW - DAY }, NOW).may).toBe(true);
  });

  it.todo('step 3: the line is silent and goes away at the next touch');
  it.todo('step 3: not answering counts as "not now", never as a refusal');
  it.todo('step 3: a long pause gets no words');
});

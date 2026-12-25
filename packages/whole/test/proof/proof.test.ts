/**
 * The plan's proofs as one list: the path of a touch first, then every step of the road.
 * A proof is a real test where the part stands, reached only through that part's index.
 * Everything else is a todo that says what has to be shown before the step may end.
 */
import { describe, expect, it } from 'vitest';
import type { Place, Return } from '../../src/core/types';
import { checkReturn, editionOf, stillThere } from '../../src/core/index';
import { FIVE, createWayBack, fiveAndNoMore, sameSpot } from '../../src/host/index';

// 𠮷 takes two units, so the gates stand at 2 to 3 and at 6 to 7
const LINE = editionOf('text:gates@1', '𠮷門の前の門');
const gate = (start: number, end: number): Place => ({
  source: LINE.source,
  sha256: LINE.sha256,
  range: [start, end],
  surface: '門',
});
const back = (place: Place): Return => ({
  room: 'reader',
  place,
  scroll: 120,
  phase: 'reading',
});

describe('the path of a touch', () => {
  it.todo('stage 1: whatever is under the finger answers in the next frame');

  it('stage 2: the place is exactly these letters, and a second 門 is another place', () => {
    const first = gate(2, 3);
    const second = gate(6, 7);
    expect(stillThere(LINE, first).ok).toBe(true);
    expect(stillThere(LINE, second).ok).toBe(true);
    expect(sameSpot(back(first), back(second))).toBe(false);
    // one letter too wide is の門, and that is not the gate
    expect(stillThere(LINE, gate(5, 7)).ok).toBe(false);
  });

  it.todo(
    'stage 3: the entry comes from the device without a network within a tenth of a second, and when the word is unsure there is a choice',
  );
  it.todo(
    'stage 4: one line goes into the record with everything that follows from it, and only then the app says saved',
  );
  it.todo(
    'stage 5: the study engine looks whether a date moves, and after a look-up none ever does',
  );
  it.todo('stage 6: the line travels later: on the button, every fifteen minutes, on closing');
});

describe('step 0.1: The study app, upgraded', () => {
  it.todo('step 0.1: phone and computer show the same number of cards');
  it.todo('step 0.1: a card marked tomorrow is there next morning from four');
  it.todo('step 0.1: one copy of the record in its new form was made, opened and compared');
});

describe("step 0.2: A copy that isn't on this Mac", () => {
  it.todo('step 0.2: three things drawn by lot come back on another machine byte for byte');
  it.todo('step 0.2: a file left out on purpose is noticed');
});

describe('step 0.3: One address, and somebody answers', () => {
  it.todo(
    'step 0.3: the walk is green at phone size and at desk size, in English and in Japanese, also with the date set four days ahead',
  );
  it.todo(
    'step 0.3: the walk has no route of its own: dice draw each touch, ten layers in and ten back, and the number of the throw plays it again',
  );
  it.todo(
    'step 0.3: the walk counts sounds nobody asked for, dead ends, and ways back that end on another letter',
  );
  it.todo(
    'step 0.3: from every screen an answer within two seconds in nine of ten tries, on a device that was never paired',
  );
  it.todo('step 0.3: every speaker is counted and played to its end');
  it.todo(
    'step 0.3: the 22 musts are counted on this build, and none is lost that was kept at the last count',
  );
});

describe('step 1: Two gates, and somebody beside you', () => {
  it('step 1: a room is handed five calls and not one more', () => {
    expect([...FIVE]).toEqual(['open', 'ask', 'play', 'note', 'leave']);
    const five = Object.fromEntries(FIVE.map((call) => [call, () => undefined]));
    expect(fiveAndNoMore(five)).toEqual([]);
    expect(fiveAndNoMore({ ...five, record: () => undefined })).toEqual(['one more: record']);
    const { note: _note, ...four } = five;
    expect(fiveAndNoMore(four)).toEqual(['missing: note']);
  });

  it('step 1: test 6 in the small: the way back ends on the gate that was touched', () => {
    const way = createWayBack();
    const left = back(gate(6, 7));
    way.push(left);
    expect(way.depth()).toBe(1);
    const found = way.pop();
    expect(found).toBeDefined();
    expect(sameSpot(found as Return, left)).toBe(true);
    expect(sameSpot(found as Return, back(gate(2, 3)))).toBe(false);
  });

  it('step 1: a way back without a fingerprint of its text is refused', () => {
    const way = createWayBack();
    way.push(back(gate(6, 7)));
    expect(checkReturn(back({ ...gate(6, 7), sha256: '' }))).toMatchObject({
      ok: false,
      faults: [{ at: 'return.place.sha256', code: 'not-a-fingerprint' }],
    });
    expect(() => way.push(back({ ...gate(6, 7), sha256: '' }))).toThrow(/fingerprint/u);
    expect(way.depth()).toBe(1);
  });

  it.todo(
    'step 1: test 6: it knows which word and where it was met: 200 words, the same in every room, and back to the exact spot',
  );
  it.todo(
    'step 1: test 15: it knows the app and takes you there: of a hundred wishes in everyday words, half in Japanese, 95 end where they should with one question back at most, and none changes what nobody asked for',
  );
  it.todo(
    'step 1: test 15: a teacher reads forty of the answers about radicals, kanji, stroke order, ways to learn and memory, and finds nothing wrong',
  );
  it.todo('step 1: a save sent twice is one save');
});

describe('step 2: Nothing gets lost, and it knows you', () => {
  it.todo(
    'step 2: test 1: nothing answered is lost: 250,000 answers, the app killed 1,000 times, each answer there exactly once',
  );
  it.todo(
    'step 2: test 2: a new device, and everything is back: every answer and date on an empty device, and what is missing is named',
  );
  it.todo(
    'step 2: test 3: after three years as fast as on the first evening: the slowest of 300 next cards is there after a tenth of a second, filmed on a four-year-old phone',
  );
  it.todo(
    'step 2: test 4: two devices, one memory: in every order of arrival the date that one device alone would have given, with the same reason, and both answers visible',
  );
  it.todo(
    'step 2: test 5: what is mine stays mine: a second account finds nothing of the first, and an old copy does not bring back what was erased',
  );
  it.todo(
    'step 2: test 8: tomorrow brings the right cards: a card that said days is never back the same evening, and one that said minutes comes after those minutes, or sooner only when nothing else waits',
  );
  it.todo(
    'step 2: test 16: it knows the learner and says so when it does not: a hundred questions about the learner’s own weeks, every number one from the record, and for the twenty about things that never happened it says it does not know',
  );
  it.todo('step 2: tests 1 to 5, 8 and 16 hold with three years behind the learner');
});

describe('step 3: One whole word, then ten, also out loud', () => {
  it.todo('step 3: test 6: from 200 words in every room, the same word and back to the exact spot');
  it.todo(
    'step 3: test 7: a touched word opens the right full entry without a network: every word we teach, and of 3,000 fresh touches at least 90 in 100 clear ones by themselves, none wrongly',
  );
  it.todo(
    'step 3: test 14 begins: it teaches: words still usable after 90 days in sentences never seen, per hour, more than with plain cards',
  );
  it.todo(
    'step 3: test 17: no two days alike and always at the edge: thirty days of one invented learner, and no round, talk or set comes twice',
  );
  it.todo('step 3: seven days of rounds with one word, and no two alike');
});

describe('step 4: The talk', () => {
  it.todo(
    'step 4: test 5: erased is erased, for what was spoken too: a second account finds nothing, an old copy brings nothing back',
  );
  it.todo(
    'step 4: test 10: the tutor leaves the learner’s words alone: fewer than 2 good lines in 100 disturbed, and at least half the real mistakes mended',
  );
  it.todo(
    'step 4: test 11: the ear first, the voice only where the judge is proven: for each pair by itself it agrees with teachers who judged blind',
  );
  it.todo(
    'step 4: test 17: a teacher who sees only the record calls eight of ten things brought back at the edge, and a second learner’s thirty days share less than a tenth',
  );
  it.todo(
    'step 4: test 18: the strongest other app is the floor: each of its documented points met or better on the same phone, then nine of ten people use more of ours unasked',
  );
  it.todo(
    'step 4: the pair さけ: next morning 7 in 10 with voices never heard, and ahead of the others by 2 in 10',
  );
});

describe('step 5: One press', () => {
  it.todo(
    'step 5: test 9: one press keeps the line just heard: the sound runs on, the card is there within five seconds, and the clip begins and ends with a sentence',
  );
  it.todo('step 5: test 9: of fifty presses 43 catch the right line and 26 the right word');
  it.todo('step 5: a card from a video plays its stretch again there');
  it.todo('step 5: on foreign pages at most two marks in a hundred are wrong');
  it.todo('step 5: on locked films the plug is off');
});

describe('step 6: The stream', () => {
  it.todo(
    'step 6: test 19: the stream brings what fits: in 18 of 20 sets every reason holds when a person looks it up in the record',
  );
  it.todo('step 6: test 19: a teacher who sees only the record finds six of seven fitting');
  it.todo(
    'step 6: test 19: after a week more of their words are known by ear than of as many left out',
  );
});

describe('step 7: One finished place', () => {
  it.todo('step 7: the scenes have a folder of their own: one finished place, the gate');
  it.todo(
    'step 7: both poles, the old print and the far future, are one scene in two styles, and today lies in between',
  );
  it.todo('step 7: nine of ten strangers can say after ten seconds what it is');
  it.todo(
    'step 7: next morning ahead of plain cards by ten answers of 96, on plain signs without any scenery',
  );
});

describe('step 8: The hand, the exams', () => {
  it.todo(
    'step 8: test 12: the hand: better than the strongest other app on both kinds of error, with new writers, and on empty paper',
  );
  it.todo(
    'step 8: test 13: an exam that cannot be won without Japanese: somebody who sees everything but the Japanese does no better than chance',
  );
});

describe('step 9: The wide world', () => {
  it.todo('step 9: the library has a room of its own, from the short stories to the novel');
  it.todo('step 9: each room passes its own test');
  it.todo('step 9: somebody comes back to each room unasked');
});

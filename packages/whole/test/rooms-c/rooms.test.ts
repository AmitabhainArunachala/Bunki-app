import { describe, expect, it } from 'vitest';
import { createGames, standInCuts } from '../../src/rooms/games';
import { createHand, NO_STROKES } from '../../src/rooms/hand';
import { createPapers, paperFaults, standInPaper } from '../../src/rooms/papers';
import { createTea } from '../../src/rooms/tea';
import { standInHost } from '../checks/host';
import { sheet } from '../checks/page';

describe('broken on purpose, and caught', () => {
  it('a paper whose longest answer is always the right one is refused', () => {
    const long = standInPaper.questions.map((q) => ({
      ...q,
      choices: q.choices.map((c) =>
        c.ref === q.right ? { ...c, text: `${c.text}のほうが正しいです` } : c,
      ),
    }));
    expect(paperFaults({ ...standInPaper, questions: long })).toEqual([
      'the longest answer is right 3 times in 3',
    ]);
    expect(() => createPapers({ ...standInPaper, questions: long })).toThrow('is refused');
    expect(paperFaults(standInPaper)).toEqual([]);
  });
});

describe('one smallest round through the host each', () => {
  it('the tea stand: one question, one note, a reply in both languages', async () => {
    const watched = standInHost();
    const room = createTea();
    await room.enter(watched.host, sheet().at);
    const after = await room.serve();
    expect(watched.calls).toEqual(['ask', 'note']);
    expect(after.reply).toEqual({
      en: 'Good. Then take your time.',
      ja: 'よかった。では、ごゆっくり。',
    });
    // which attempt it was goes along; which try that is, the one writer counts
    expect(watched.noted[0]).toMatchObject({
      gave: 'keys',
      outcome: 'answer',
      attempt: 'attempt-1',
    });
    expect(watched.noted[0]).not.toHaveProperty('tryNo');
  });

  it('the games: a miss is noted like everything else and stands in the view', async () => {
    const watched = standInHost();
    watched.answers.push({ response: standInCuts[0]!.choices[1]!.ref });
    const room = createGames();
    await room.enter(watched.host, sheet().at);
    expect((await room.play()).missed).toEqual([standInCuts[0]!.on]);
    expect((await room.play()).missed).toHaveLength(1);
    expect((await room.play()).over).toBe(true);
    expect(watched.noted).toHaveLength(2);
  });

  it('the hand: an empty sheet first, the strokes after; a plain word where the app has none', async () => {
    const watched = standInHost();
    const room = createHand();
    await room.enter(watched.host, sheet().at);
    const one = await room.write();
    expect(watched.asked[0]).toMatchObject({
      ability: 'write',
      on: { kind: 'kanji', id: 'kanji:一' },
    });
    expect(watched.asked[0]?.choices).toBeUndefined();
    expect(one.strokes).toHaveLength(1);
    expect((await room.write()).strokes).toHaveLength(2);
    const none = await room.write();
    expect(none.plain).toEqual(NO_STROKES);
    expect(watched.asked).toHaveLength(2);
  });

  it('the papers: every question once, the misses kept, and silence is noted as silence', async () => {
    const watched = standInHost();
    watched.answers.push({}, { outcome: 'no-answer', response: undefined as never });
    const room = createPapers();
    await room.enter(watched.host, sheet().at);
    await room.answer();
    await room.answer();
    const end = await room.answer();
    expect(end).toMatchObject({ answered: 3, finished: true });
    expect(end.missed).toEqual([standInPaper.questions[1]!.on]);
    expect(watched.noted[1]).toMatchObject({ gave: 'nothing', outcome: 'no-answer' });
    expect((await room.answer()).answered).toBe(3);
  });

  it.todo(
    'step 0.3: the tea stand takes its moments from the loose page (ticket 0.3-12), not from standInMoments',
  );
  it.todo(
    'step 4: at the tea stand a line can be said, with ability "say", through the same host.ask',
  );
  it.todo('step 8: the hand wraps prototypes/corridor/modules/stroke-player.mjs behind Strokes');
  it.todo(
    'step 8: the hand is judged (a stroke missing, order, another sign) by the judge socket, never by the room',
  );
  it.todo(
    'step 8: three papers from the desk replace standInPaper; test 13 measures chance with a blind reader',
  );
  it.todo('step 8: a half-finished paper comes back with its attempt in Return.attempt');
  it.todo(
    'step 9: 切 gets its lines from the desk; the other eight games wait until it is opened again unasked',
  );
});

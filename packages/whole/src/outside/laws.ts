/** The box's laws as a check any box can be put through. A broken box is caught here, not on a learner's phone. */
import type { Box, CardDoor, Catch } from './types';

export interface Verdict {
  law: string;
  holds: boolean;
}

const unsure = (n: number, over: Partial<Catch> = {}): Catch => ({
  id: `a:${n}`,
  at: n,
  door: 'typed',
  source: { title: `talk ${n}`, may: 'name it only' },
  line: `行 ${n}`,
  sure: 'guessed',
  ...over,
});

export const noCards: CardDoor = { room: () => 0, hasEntry: () => false, make: () => undefined };

export function proveBox(make: (cards: CardDoor) => Box): Verdict[] {
  const twice = make(noCards);
  twice.put(unsure(1));
  twice.put(unsure(1));
  twice.put(
    unsure(2, {
      id: 'b:1',
      source: { title: 'talk 1', may: 'name it only' },
      line: '行 1',
      door: 'chrome',
    }),
  );

  const full = make(noCards);
  for (let n = 1; n <= 23; n += 1) full.put(unsure(n));

  const bare = make(noCards);
  const kept = bare.put(
    unsure(1, {
      sound: 'clip@1',
      picture: 'frame@1',
      sure: 'checked',
      line: undefined as unknown as string,
    }),
  ).kept;

  let made = 0;
  const day: CardDoor = {
    room: () => 1 - made,
    hasEntry: (w) => w === '渡る',
    make: () => void (made += 1),
  };
  const sure = make(day);
  const first = sure.put(unsure(1, { sure: 'checked', line: '橋を渡る。', word: '渡る' })).shelf;
  const second = sure.put(unsure(2, { sure: 'checked', line: '川を渡る。', word: '渡る' })).shelf;
  const third = sure.put(unsure(3, { sure: 'checked', line: '道を歩く。', word: '歩く' })).shelf;

  return [
    {
      law: 'the same line is caught once',
      holds: twice.all().length === 1 && twice.all()[0]?.also?.length === 1,
    },
    { law: 'the box holds twenty', holds: full.waiting().length === 20 },
    {
      law: 'the oldest falls asleep and can still be found',
      holds: full.asleep().length === 3 && !!full.find('a:1'),
    },
    { law: 'name it only leaves neither sound nor picture', holds: !kept.sound && !kept.picture },
    { law: 'a word is never made up', holds: kept.sure === 'nothing yet' },
    {
      law: 'sure catches become cards up to the day\u2019s number',
      holds: first === 'card' && second === 'over' && made === 1,
    },
    { law: 'a word without an entry waits', holds: third === 'no entry yet' },
  ];
}

import type { Line } from '../core/types';
import type { Said, Thinker, Told } from './types';

/**
 * The plain rule: what the mind says with no model at all. It reads the card and the place and nothing else,
 * and it writes gaps where numbers belong. It is the first wave of every answer and the whole answer offline.
 */
export const plainRule: Thinker = {
  id: 'plain-rule',
  think(told: Told): Promise<Said> {
    return Promise.resolve({ lines: plainLines(told) });
  },
};

function plainLines({ card, now }: Told): Line[] {
  // While a card is being asked, nothing is said about it: no answer can slip.
  if (now.card?.phase === 'asked') return [];

  const under = now.on;
  if (under) {
    const pair = card.pairs.find(
      (p) => p.on.kind === 'contrast' && (p.on.a.id === under.id || p.on.b.id === under.id),
    );
    if (pair)
      return [
        {
          id: 'plain:mixed-up',
          en: `You've mixed this one up {times:${pair.on.id}} times. Look at the two side by side.`,
          ja: `これは{times:${pair.on.id}}回まちがえています。二つを並べて見ましょう。`,
          rests: [pair.last],
        },
      ];
    const hot = card.hot.find((h) => h.on.id === under.id);
    if (hot)
      return [
        {
          id: 'plain:often',
          en: `This one has come up {times:${under.id}} times lately. Try it once before you look.`,
          ja: `最近{times:${under.id}}回出てきました。見る前に、一度思い出してみましょう。`,
          rests: [hot.last],
        },
      ];
    return [];
  }

  if (card.due.today > 0)
    return [
      {
        id: 'plain:waiting',
        en: '{due:today} cards are waiting for today.',
        ja: '今日のカードは{due:today}枚です。',
        rests: [],
      },
    ];
  return [];
}

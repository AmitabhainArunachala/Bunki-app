import type { DoorCall, LearnerCard, Line, Ms, Now } from '../core/types';
import type { Turn } from '../host/talk';
import type { FaceId } from '../host/types';
import type { Past, Told } from './types';
import type { Wave } from './waves';

export interface TurnTools {
  face: FaceId;
  answer(told: Told, show: (wave: Wave) => void): Promise<unknown>;
  now(): Ms;
}

/** A talk asks the same mind as every other room: what was heard goes in, and the lines of each wave come out as they arrive. */
export function beginTurn(tools: TurnTools, card: LearnerCard, now: Now): Turn {
  const talk: Past[] = [];
  const spoken = new Map<Line['id'], Past>();
  let heard = '';
  return {
    add(piece) {
      // letters only: a mind that listens to the sound itself is tried in step 4
      if (Array.isArray(piece)) heard = piece.map((one) => one.letters).join('');
    },
    async *answer(): AsyncGenerator<Line | DoorCall> {
      const asked = heard;
      heard = '';
      if (asked) talk.push({ by: 'learner', text: asked, at: tools.now() });
      const ready: Line[] = [];
      let through = false;
      let wake = (): void => {};
      const told: Told = { face: tools.face, card, talk: [...talk], now, asked };
      const all = tools
        .answer(told, (wave) => {
          ready.push(...wave.lines);
          wake();
        })
        .finally(() => {
          through = true;
          wake();
        });
      for (;;) {
        const line = ready.shift();
        if (line) {
          const said: Past = { by: tools.face, text: line.ja, at: tools.now() };
          talk.push(said);
          spoken.set(line.id, said);
          yield line;
        } else if (through) {
          break;
        } else {
          await new Promise<void>((next) => (wake = next));
        }
      }
      await all;
    },
    cut(line, words) {
      const said = spoken.get(line);
      if (said) said.cut = words;
    },
  };
}

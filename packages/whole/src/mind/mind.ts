import type { Ms } from '../core/types';
import type { Mind } from '../host/talk';
import type { FaceId } from '../host/types';
import { whoAnswers, type Face, type FaceSwitch } from './faces';
import { fillFromCard } from './gaps';
import { plainRule } from './plain';
import { mayOffer, type NotNow, type OfferState } from './speak-up';
import { beginTurn } from './turn';
import type { Providers, Told } from './types';
import { answer, realClock, type Clock, type Missed, type Wave } from './waves';

/** The one mind behind everybody who answers. `begin` is its socket for a talk (contracts, section 20). */
export interface MindPart extends Mind {
  /** one answer in up to three waves; without providers it is the plain rule alone */
  answer(told: Told, show: (wave: Wave) => void): Promise<{ shown: Wave[]; missed: Missed[] }>;
  mayOffer(state: OfferState): { may: boolean; notNow: NotNow[] };
  who(told: Told): { face: Face; aloud: boolean };
  /** exchanges one provider; nothing else changes */
  swap<K extends keyof Providers>(part: K, with_: Providers[K]): void;
  switch(to: Partial<FaceSwitch>): void;
}

export function createMind(
  providers: Providers = {},
  tools: { clock?: Clock; now?: () => Ms; face?: FaceId } = {},
): MindPart {
  const clock = tools.clock ?? realClock;
  const parts: Providers = { ...providers };
  let sw: FaceSwitch = { faces: true, voices: true };
  const three: MindPart['answer'] = (told, show) => {
    const by = {
      own: plainRule,
      ...(parts.quick ? { quick: parts.quick } : {}),
      ...(parts.deep ? { deep: parts.deep } : {}),
    };
    return answer(told, by, show, { clock, fill: fillFromCard(told.card) });
  };
  return {
    answer: three,
    begin: (card, now) =>
      beginTurn({ face: tools.face ?? 'asahi', answer: three, now: clock.now }, card, now),
    mayOffer: (state) => mayOffer(state, (tools.now ?? clock.now)()),
    who: (told) => whoAnswers(told.face, sw),
    swap: (part, with_) => {
      if (with_ === undefined) delete parts[part];
      else parts[part] = with_;
    },
    switch: (to) => {
      sw = { ...sw, ...to };
    },
  };
}

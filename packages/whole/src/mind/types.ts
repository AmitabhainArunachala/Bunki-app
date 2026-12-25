import type { DoorCall, Id, LearnerCard, Line, Ms, Now } from '../core/types';
import type { Ear, Judge, Voice } from '../host/talk';
import type { FaceId } from '../host/types';

/** One line of the talk so far, as it was said. */
export interface Past {
  by: 'learner' | FaceId;
  text: string;
  at: Ms;
  /** the learner cut in after this many words of it */
  cut?: number;
}

/** What the mind is told, in the contract's order: card, talk, now, then what was asked. The rules are the provider's own. */
export interface Told {
  face: FaceId;
  card: LearnerCard;
  talk: Past[];
  now: Now;
  asked?: string;
}

export interface Said {
  lines: Line[];
  doors?: DoorCall[];
}

/** Whoever thinks for the mind. It stands behind this interface, so a provider is exchanged in one place. */
export interface Thinker {
  id: Id;
  think(told: Told, stop?: AbortSignal): Promise<Said>;
}

/** The mind's exchangeable parts. Ear, judge and voice are the sockets of a spoken turn (src/host/talk.ts). */
export interface Providers {
  /** the small fast one, second wave */
  quick?: Thinker;
  /** the large one, third wave */
  deep?: Thinker;
  ear?: Ear;
  judge?: Judge;
  voice?: Voice;
}

/** About how much each part of what it's told may weigh, in tokens. */
export const TOLD_TOKENS = { rules: 8000, card: 1500, talk: 1500, now: 300 } as const;

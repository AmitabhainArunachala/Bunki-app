/** The sockets of a spoken turn (contracts, section 20). Each part sits behind its own, so any one can be changed alone.
 *  Only the talk and the mind know this file. */
import type { DoorCall, LearnerCard, Line, LineId, Ms, Now, Proposal, Ref } from '../core/types';
import type { Sound, VoiceId } from './types';

/** What the ear made of the learner's sound: letters, seconds, how sure. */
export interface Heard {
  letters: string;
  from: Ms;
  to: Ms;
  sure: number;
}

export interface Ear {
  hear(sound: AsyncIterable<Sound>): AsyncIterable<{ words: Heard[]; final: boolean }>;
}
export interface Timing {
  at(sound: Sound, heard: Heard[], usual: Ms): 'go on' | 'nod' | 'your turn';
}
export interface Mind {
  begin(card: LearnerCard, now: Now): Turn;
}
export interface Turn {
  /** while the learner speaks, so that it can think along */
  add(piece: Heard[] | Sound): void;
  answer(): AsyncIterable<Line | DoorCall>;
  /** the learner cut in, and this many words had been heard */
  cut(line: LineId, words: number): void;
}
/** reading, level, doors, quotations; null means nobody sees the line */
export interface Check {
  pass(line: Line): Line | null;
}
export interface Voice {
  say(line: Line, who: VoiceId): AsyncIterable<{ sound: Sound; words: { n: number; at: Ms }[] }>;
}
/** beside the talk; nobody waits for it */
export interface Judge {
  look(said: Ref): Promise<Proposal[]>;
}

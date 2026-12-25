import type {
  Ability,
  Encounter,
  Help,
  Id,
  ItemId,
  Ms,
  Place,
  Receipt,
  Ref,
  Return,
  Target,
  Words,
} from '../core/types';

/** What a room asks the learner through the host. */
export interface Question {
  id: Id;
  item?: ItemId;
  on: Target;
  ability: Ability;
  prompt: Ref;
  choices?: Ref[];
  place?: Place;
}

/** What came back. No date stands in it, on purpose. */
export interface Given {
  attempt: Id;
  outcome: Encounter['outcome'];
  response?: Ref;
  help: Help[];
  took?: Ms;
}

/** What a room hands over when something stood in front of the learner. Which try it was, the one writer counts. */
export interface Met extends Omit<Encounter, 'tryNo'> {
  /** the answer this belongs to, as `ask` gave it back. The same attempt handed over again is the same note */
  attempt?: Id;
  /** the learner's own words, letter for letter. They're kept apart, and the note only points at them */
  said?: string;
}

/** The four agreed voices and no fifth. The other three faces only write. */
export type VoiceId = 'sakura' | 'asahi' | 'aki' | 'takumi';
export type FaceId = VoiceId | 'sumi' | 'yohaku' | 'buchi';

export interface Sound {
  ref: Ref;
  cue?: [Ms, Ms];
  /** left out for a recording: a talk, a film, a file of the learner's own */
  voice?: VoiceId;
  text?: Place;
}

export interface Playing {
  id: Id;
  pause(): void;
  resume(): void;
  stop(): void;
  done: Promise<'ended' | 'stopped' | 'failed'>;
}

/** Five calls and not one more. */
export interface Host {
  open(what: Place | Target): Promise<void>;
  ask(question: Question): Promise<Given>;
  play(sound: Sound): Playing;
  note(met: Met): Promise<Receipt>;
  leave(back: Return): void;
}

export interface RoomManifest {
  id: Id;
  name: Words;
  /** the step of the plan that finishes it */
  step: string;
  /** what of today's app goes when this room stands */
  replaces: string[];
  plate: { firstLineKB: number; memoryMB: number };
  needs: readonly ('network' | 'microphone' | 'pen' | 'sound')[];
}

export interface Room {
  manifest: RoomManifest;
  enter(host: Host, at: HTMLElement, back?: Return): Promise<void>;
  exit(): Return;
}

/** The second seam: what a room reads. Each room declares its own and only the shell fills it. It answers; a room acts
 *  and writes through the Host alone. */
export type MakeRoom<Reads> = (reads: Reads) => Room;

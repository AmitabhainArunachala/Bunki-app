/** What the talk reads: the parts of a spoken turn, each behind its own socket (contracts, section 20), and where it
 *  stands. The shell fills it. */
import type { DoorCall, Line, Ms, Now, Place, Ref } from '../../core/types';
import type { Check, Ear, Judge, Timing, Turn, Voice } from '../../host/talk';
import type { VoiceId } from '../../host/types';
import type { Device } from './turn';

export interface TalkParts {
  ear: Ear;
  timing: Timing;
  check: Check;
  voice: Voice;
  judge: Judge;
  /** a new turn of the one mind. What it knows of the learner it knows itself; the talk never sees it */
  begin(now: Now): Turn;
}

export interface TalkReads extends TalkParts {
  device: Device;
  /** the learner's own usual pause */
  usual: Ms;
  who: VoiceId;
  /** the pointer under which the lines of this talk are kept, for the judge */
  talk: Ref;
  /** the place of a line of ours: that's where the learner stood when answering */
  ours(line: Line): Place;
  /** a stopwatch: how long it has run. It tells no hour and no date */
  passed(): Ms;
  /** opens and shuts the real microphone; a stand-in until the device part exists */
  mic?(open: boolean): void;
}

export function isLine(piece: Line | DoorCall): piece is Line {
  return 'ja' in piece;
}

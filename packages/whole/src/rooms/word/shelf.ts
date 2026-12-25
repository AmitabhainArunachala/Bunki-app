import type { Place, Standing, Target } from '../../core/types';
import type { Sound } from '../../host/types';

export interface Linked {
  on: Target;
  label: string;
}

/** The first five of the six questions, as the desk's shelf answers them. An empty answer is left out. */
export interface WordEntry {
  on: Target;
  am: { head: string; reading?: string; en: string; ja: string };
  madeOf?: readonly Linked[];
  inside?: readonly Linked[];
  like?: readonly Linked[];
  livesIn?: readonly { line: string; place: Place }[];
  sound?: Sound;
}

/** What the page reads. The shell hands it over; it answers at once, from what is on the device. */
export interface WordReads {
  entry(on: Target): WordEntry | undefined;
  standing(on: Target): { eye: Standing; ear: Standing };
}

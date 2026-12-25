import type { CardKey, Ms, Place, Target } from '../core/types';
import { lookupCapture, sentenceRound } from '../words/index';
import type { Capture } from '../words/index';
import type { Library } from './library';

/** What a touch needs to know of the word it landed on. */
export interface Touched {
  on: Target;
  reading: string;
  /** the study engine's card for it, null when it has none */
  card: CardKey | null;
}

/** The look-up a touch on a text makes for the study engine: the exact letters, and the sentence they stand in. */
export function lookUpAt(place: Place, word: Touched, library: Library, at: Ms): Capture {
  const text = library.look(place.source)?.text ?? '';
  return lookupCapture(
    {
      lemma: place.surface,
      surface: place.surface,
      entryReading: word.reading,
      targetTaskKey: word.card,
      contextTaskKey: null,
      contextSentence: sentenceRound(text, place.range[0]),
      article: place.source,
      place,
    },
    at,
  ).capture;
}

/** The look-up as one pure function (ticket 1-01): what was resolved goes in, both payloads come out.
 *  No storage, no screen, no clock of its own; the time comes in from outside. The caller keeps the waiting,
 *  the writing and the messages. Wraps the working-out inside `noteEncounter` (prototypes/corridor/corridor.js). */
import type { Ms, Place } from '../core/types';

/** what the caller has worked out before a look-up is noted */
export interface Resolved {
  lemma: string;
  surface?: string;
  /** the reading the text gives, and the dictionary's when the text gives none */
  reading?: string;
  entryReading?: string;
  /** the study engine's key for this word, asked for outside; null when it has none */
  targetTaskKey: string | null;
  contextTaskKey: string | null;
  contextSentence: string;
  article: string | null;
  place?: Place;
}

/** the look-up for the study engine: the fields and their order are those of today's `bridge.addCapture` call */
export interface Capture {
  kind: 'lookup';
  surface: string;
  lemma: string;
  reading: string;
  targetTaskKey: string | null;
  contextTaskKey: string | null;
  contextSentence: string;
  ts: Ms;
  span?: { unit: 'utf16'; start: number; end: number };
  contentRevision?: string;
  source?: string;
}
/** the line for the app's own evidence: a stand-in until `encounterPatch` is recorded and matched */
export interface EvidenceLine {
  word: string;
  reading: string;
  article: string | null;
  at: Ms;
}
export interface LookupOut {
  capture: Capture;
  evidence: EvidenceLine;
}

const filled = (text: string | undefined): text is string =>
  typeof text === 'string' && text !== '';

export function lookupCapture(resolved: Resolved, at: Ms): LookupOut {
  const reading = filled(resolved.reading) ? resolved.reading : (resolved.entryReading ?? '');
  const capture: Capture = {
    kind: 'lookup',
    surface: filled(resolved.surface) ? resolved.surface : resolved.lemma,
    lemma: resolved.lemma,
    reading,
    targetTaskKey: resolved.targetTaskKey,
    contextTaskKey: resolved.contextTaskKey,
    contextSentence: resolved.contextSentence,
    ts: at,
  };
  const place = resolved.place;
  if (place) {
    capture.span = { unit: 'utf16', start: place.range[0], end: place.range[1] };
    capture.contentRevision = place.sha256;
    capture.source = place.source;
  }
  return {
    capture,
    evidence: { word: resolved.lemma, reading, article: resolved.article, at },
  };
}

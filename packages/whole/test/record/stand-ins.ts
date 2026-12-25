import { createHash } from 'node:crypto';

import type { Encounter, NoteId, Ref } from '../../src/core/types';
import type { Draft, OwnTexts, Texts } from '../../src/record';

export const STORY: Ref = 'story-tea@1';
export const STORY_TEXT = 'お茶を一杯ください。';
export const DIARY: Ref = 'diary-hana@1';
export const DIARY_TEXT = 'きょうは雨でした。';
export const sha = (text: string): string => createHash('sha256').update(text).digest('hex');

export const HANA = 'learner-hana';

/** an invented learner, a story of ours and a diary page of her own */
export function texts(own: OwnTexts): Texts {
  return {
    look: (source) =>
      source === STORY
        ? { text: STORY_TEXT, sha256: sha(STORY_TEXT), own: false }
        : source === DIARY
          ? { text: DIARY_TEXT, sha256: sha(DIARY_TEXT), own: true }
          : null,
    own: (ref) => own.has(ref),
  };
}

export function encounter(
  attempt: string,
  at: number,
  over: Partial<Encounter> = {},
  seen: NoteId[] = [],
): Draft<Encounter> {
  return {
    form: 1,
    learner: HANA,
    epoch: 0,
    base: 0,
    seen,
    at,
    zone: 'Asia/Tokyo',
    rules: 'day-turns-at-four',
    kind: 'encounter',
    attempt: { device: 'A', id: attempt },
    body: {
      place: { source: STORY, sha256: sha(STORY_TEXT), range: [0, 2], surface: 'お茶' },
      by: 'eye',
      gave: 'head',
      outcome: 'answer',
      help: [],
      tryNo: 1,
      ...over,
    },
  };
}

/** a note from an app that doesn't exist yet: odd spacing, a kind and fields nobody knows */
export const FROM_A_NEWER_APP =
  '{ "id": {"device": "B", "n": 7},  "form": 9, "kind": "tea-choice", "at": 5,\n "seen": [], "later": {"cup": "湯のみ"} }';

/** written by device B with the form of today */
export const known = (n: number, seen: NoteId[]): string =>
  JSON.stringify({
    id: { device: 'B', n },
    form: 1,
    kind: 'control',
    at: 6 + n,
    seen,
    body: { set: 'study-next' },
  });

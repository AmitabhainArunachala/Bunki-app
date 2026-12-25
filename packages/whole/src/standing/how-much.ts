import type { Sense, Standing, Target } from '../core/types';
import type { Cut, HowMuch } from './types';

/** A stand-in until the learner's own pace is measured. */
export const CHARS_PER_MINUTE = 300;

/** Counts the running words that carry meaning. Reads, and changes nothing. */
export function howMuchOf(
  cut: Cut | null,
  by: Sense,
  read: (on: Target[]) => Standing,
  charsPerMinute: number = CHARS_PER_MINUTE,
): HowMuch | 'no text' {
  if (!cut || cut.words.length === 0) return 'no text';
  let of = 0;
  let known = 0;
  const lists = {
    due: new Map<string, Target>(),
    learning: new Map<string, Target>(),
    fresh: new Map<string, Target>(),
  };
  for (const word of cut.words) {
    if (!word.carries) continue;
    of += 1;
    const head = word.on[0];
    if (!head) continue;
    const s = read(word.on);
    if (s.well === 'known') known += 1;
    if (s.today) lists.due.set(head.id, head);
    if (s.well === 'learning') lists.learning.set(head.id, head);
    if (s.well === 'new') lists.fresh.set(head.id, head);
  }
  if (of === 0) return 'no text';
  const heard = by === 'ear' && cut.length !== undefined;
  const minutes = Math.max(
    1,
    Math.ceil(heard ? (cut.length ?? 0) / 60_000 : cut.chars / charsPerMinute),
  );
  return {
    of,
    known,
    due: [...lists.due.values()],
    learning: [...lists.learning.values()],
    fresh: [...lists.fresh.values()],
    minutes,
    cut: cut.by,
  };
}

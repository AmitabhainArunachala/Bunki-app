/** Which notes a reader of today may count. It keeps every note; it only stops counting what it can't understand. */
import { REASONS, noted } from '../core/decision';
import type { Reason } from '../core/decision';
import type { Decision, NoteId } from '../core/types';
import { outside } from './number';
import type { Outside, RowStore } from './types';

export const KNOWN_FORMS: readonly number[] = [1];
export const KNOWN_MUSTS: readonly string[] = [];

const says = (note: NoteId, reason: Reason): Decision => ({
  note,
  effect: REASONS[reason].effect,
  reason,
});

export interface Reading {
  decisions: Decision[];
  /** one line for the learner when something was kept without being counted, else null */
  line: string | null;
}

export async function readNotes(
  rows: RowStore,
  opts: { pageSize?: number } = {},
): Promise<Reading> {
  const all = new Map<NoteId, Outside>();
  let after = 0;
  for (;;) {
    const page = await rows.page({ after, limit: opts.pageSize ?? 500 });
    for (const row of page.rows) {
      const out = outside(row.bytes);
      if (out) all.set(row.key, out);
    }
    if (page.next === null) break;
    after = page.next;
  }

  const done = new Map<NoteId, Decision>();
  const open = new Set<NoteId>();
  const decide = (key: NoteId): Decision => {
    const known = done.get(key);
    if (known) return known;
    const note = all.get(key);
    let decision: Decision;
    if (!note) {
      decision = says(key, 'not-here-yet');
    } else if (
      !KNOWN_FORMS.includes(note.form) ||
      note.must.some((m) => !KNOWN_MUSTS.includes(m))
    ) {
      decision = says(key, 'newer-app');
    } else if (open.has(key)) {
      decision = says(key, 'leans-on-unknown');
    } else {
      open.add(key);
      const rests = note.seen.map(decide);
      open.delete(key);
      if (rests.some((d) => d.effect === 'held' || d.effect === 'left-out')) {
        decision = says(key, 'leans-on-unknown');
      } else if (rests.some((d) => d.effect === 'waiting')) {
        decision = says(key, 'not-here-yet');
      } else {
        decision = noted(key);
      }
    }
    done.set(key, decision);
    return decision;
  };

  const decisions = [...all.keys()].map(decide);
  const held = decisions.filter((d) => d.effect === 'held').length;
  const left = decisions.filter((d) => d.effect === 'left-out').length;
  const line =
    held + left === 0
      ? null
      : `${held} kept for a newer app, ${left} not counted because they rest on those / ` +
        `新しいアプリのメモ ${held} 件を保管、それに基づく ${left} 件は数えていません`;
  return { decisions, line };
}

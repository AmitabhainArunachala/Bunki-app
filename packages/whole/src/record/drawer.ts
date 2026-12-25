/** The list beside the study engine. The engine never sees it, so nothing in it can move a date. */
import { noteId } from '../core/keys';
import type { Id } from '../core/types';
import { draftFaults } from './check';
import { noteNumber, outside, seal } from './number';
import type { Drawer, Kept, Row, RowStore, Texts } from './types';

/** what the learner did, without the time it was written down */
function deed(bytes: string): string {
  const { kind, body } = JSON.parse(bytes) as { kind: unknown; body: unknown };
  return seal([kind, body]);
}

export function createDrawer(
  rows: RowStore,
  opts: { device: Id; learner: Id; texts: Texts },
): Drawer {
  const { device, learner, texts } = opts;

  async function keep(row: Row): Promise<Kept> {
    const before = await rows.get(row.key);
    // only the inside is compared: the carrier's letter on the outside may differ
    if (before && before.bytes !== row.bytes)
      return { ok: false, reason: ['same-number-other-words'] };
    const after = await rows.add(row);
    if (after.bytes !== row.bytes) return { ok: false, reason: ['store-rewrote-a-row'] };
    return { ok: true, row: after, fresh: !before };
  }

  return {
    device,
    learner,
    async write(draft, cause = '') {
      if (draft.learner !== learner) return { ok: false, reason: ['other-learner'] };
      if (!draft.attempt && !cause) return { ok: false, reason: ['no-attempt-no-cause'] };
      const faults = draftFaults(draft, texts);
      if (faults.length > 0) return { ok: false, reason: faults };
      const id = { device, n: noteNumber(device, draft.attempt ?? { device, id: '' }, cause) };
      const key = noteId(id);
      const bytes = seal({ ...draft, id });
      // the same note again takes the row that's there, with its number and its time, and writes no new one
      const there = await rows.get(key);
      if (there)
        return deed(there.bytes) === deed(bytes)
          ? { ok: true, row: there, fresh: false }
          : { ok: false, reason: ['same-number-other-words'] };
      return keep({ key, kind: draft.kind, at: draft.at, bytes, carrier: device });
    },
    async take(bytes) {
      const out = outside(bytes);
      if (!out) return { ok: false, reason: ['not-a-note'] };
      // a note that names nobody is kept as it came
      if (out.learner !== null && out.learner !== learner)
        return { ok: false, reason: ['other-learner'] };
      return keep({ key: out.key, kind: out.kind, at: out.at, bytes, carrier: device });
    },
    get: (key) => rows.get(key),
    page: (ask) => rows.page(ask),
    count: (kind) => rows.count(kind),
  };
}

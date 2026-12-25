/** A complete copy of the list, in pages, with its own count, and the way back onto an empty device. */
import { fingerprint } from '../core/fingerprint';
import type { Id, NoteId } from '../core/types';
import type { Drawer, Refusal, Row, RowStore } from './types';

export const COPY_FORMAT = 'bunki-notes-copy/0';

export interface CopyPage {
  format: typeof COPY_FORMAT;
  page: number;
  rows: Row[];
  /** only the last page carries these: whose notes they are, how many, their print, and what isn't among them */
  end?: { learner: Id; count: number; print: string; left: string[] };
}

export interface Returned {
  fresh: number;
  there: number;
  refused: { key: NoteId; reason: Refusal[] }[];
  /** false when a note was refused, when the copy is another learner's, when the count or the print doesn't fit what
   *  the copy says of itself, or when its end is missing */
  complete: boolean;
  /** what the copy says it left out */
  left: string[];
}

/** `left` names every store this copy doesn't hold. The list only grows, so paging to the end is waiting until nothing changes. */
export async function* exportNotes(
  rows: RowStore,
  opts: { learner: Id; pageSize?: number; left?: string[] },
): AsyncGenerator<CopyPage> {
  let after = 0;
  let count = 0;
  let print = '';
  for (let page = 0; ; page += 1) {
    const got = await rows.page({ after, limit: opts.pageSize ?? 500 });
    for (const row of got.rows) print = fingerprint(`${print}\n${row.bytes}`);
    count += got.rows.length;
    if (got.next === null) {
      yield {
        format: COPY_FORMAT,
        page,
        rows: got.rows,
        end: { learner: opts.learner, count, print, left: opts.left ?? [] },
      };
      return;
    }
    yield { format: COPY_FORMAT, page, rows: got.rows };
    after = got.next;
  }
}

export async function returnNotes(
  pages: AsyncIterable<CopyPage> | Iterable<CopyPage>,
  into: Drawer,
): Promise<Returned> {
  const out: Returned = { fresh: 0, there: 0, refused: [], complete: false, left: [] };
  let count = 0;
  let print = '';
  for await (const page of pages) {
    if (page.format !== COPY_FORMAT) continue;
    for (const row of page.rows) {
      count += 1;
      print = fingerprint(`${print}\n${row.bytes}`);
      const kept = await into.take(row.bytes);
      if (!kept.ok) out.refused.push({ key: row.key, reason: kept.reason });
      else if (kept.fresh) out.fresh += 1;
      else out.there += 1;
    }
    if (page.end) {
      out.complete =
        page.end.learner === into.learner &&
        page.end.count === count &&
        page.end.print === print &&
        out.refused.length === 0;
      out.left = page.end.left;
    }
  }
  return out;
}

/** The list in memory: for tests, for the desk, and as the stand-in until the browser's database is wired. */
import type { NoteId } from '../core/types';
import type { Page, PageAsk, Row, RowStore } from './types';

/** the first index whose position lies behind `after` */
function firstBehind(positions: number[], after: number): number {
  let low = 0;
  let high = positions.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if ((positions[mid] ?? 0) > after) high = mid;
    else low = mid + 1;
  }
  return low;
}

export function memoryRows(): RowStore {
  const rows: Row[] = [];
  const byKey = new Map<NoteId, Row>();
  const byKind = new Map<string, number[]>();

  return {
    async get(key) {
      return byKey.get(key) ?? null;
    },
    async add(row) {
      const there = byKey.get(row.key);
      if (there) return there;
      const kept: Row = Object.freeze({ ...row });
      const position = rows.push(kept);
      byKey.set(kept.key, kept);
      const ofKind = byKind.get(kept.kind) ?? [];
      ofKind.push(position);
      byKind.set(kept.kind, ofKind);
      return kept;
    },
    async page(ask: PageAsk): Promise<Page> {
      const after = ask.after ?? 0;
      let positions: number[];
      if (ask.kind === undefined) {
        positions = [];
        for (let p = after + 1; p <= rows.length && positions.length < ask.limit; p += 1)
          positions.push(p);
      } else {
        const ofKind = byKind.get(ask.kind) ?? [];
        const start = firstBehind(ofKind, after);
        positions = ofKind.slice(start, start + ask.limit);
      }
      const out = positions.map((p) => rows[p - 1]).filter((r): r is Row => r !== undefined);
      const last = positions[positions.length - 1];
      return { rows: out, next: out.length === ask.limit && last !== undefined ? last : null };
    },
    async count(kind) {
      return kind === undefined ? rows.length : (byKind.get(kind)?.length ?? 0);
    },
  };
}

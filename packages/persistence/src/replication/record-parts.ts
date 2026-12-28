/**
 * Pure part layout experiment. No backend, migration, change of active root, or backup writer.
 * Domain validation of individual rows and the schedule to restore belongs to the caller.
 */
import { sha256Hex } from '../hash.ts';

import {
  assertCounter,
  copyLocalJson,
  encodeLocalJson,
  sameLocalJson,
  type LocalJson,
} from './json.ts';

const ROWS = 2000;
type Slots = 128 | 256;
type Stream = 'reviews' | 'taps';
type Row = readonly LocalJson[];
type Undo = Readonly<{ undo: number; key: string }>;
export type CardEntry = Readonly<{
  key: string;
  place: number;
  taken: LocalJson;
  schedule: LocalJson;
}>;
export type HistoryPage = Readonly<{ kind: Stream; index: number; rows: readonly (Row | Undo)[] }>;
type Cards = Readonly<{ kind: 'cards'; index: number; rows: readonly CardEntry[] }>;
type Part = HistoryPage | Cards;
type Reference = Readonly<{ kind: Part['kind']; index: number; count: number; sha256: string }>;
type Directory = Readonly<{ slots: Slots; parts: readonly Reference[]; sha256: string }>;

function requirePart(ok: unknown): asserts ok {
  if (!ok) throw new Error('invalid-record-part');
}
function checkSlots(slots: Slots) {
  requirePart(slots === 128 || slots === 256);
}

/** First four bytes of SHA-256 of the UTF-8 key, in big-endian order. Fixed for a generation. */
export function cardSlot(key: string, slots: Slots): number {
  checkSlots(slots);
  requirePart(typeof key === 'string' && key.length > 0);
  return Number.parseInt(sha256Hex(key).slice(0, 8), 16) % slots;
}

export function cardParts(cards: Iterable<CardEntry>, slots: Slots): Cards[] {
  checkSlots(slots);
  const buckets = new Map<number, CardEntry[]>();
  const places = new Set<number>();
  const keys = new Set<string>();
  for (const raw of cards) {
    const card = copyLocalJson(raw) as CardEntry;
    const index = cardSlot(card.key, slots);
    assertCounter(card.place);
    requirePart(!keys.has(card.key) && !places.has(card.place));
    keys.add(card.key);
    places.add(card.place);
    const bucket = buckets.get(index) ?? [];
    bucket.push(card);
    buckets.set(index, bucket);
  }
  return Array.from(
    buckets,
    ([index, rows]) =>
      copyLocalJson({
        kind: 'cards',
        index,
        rows: rows.sort((a, b) => a.place - b.place),
      }) as Cards,
  ).sort((a, b) => a.index - b.index);
}

/** Each chunk must pass the actual store limits independently, even with 2,000 large rows. */
export function historyParts(kind: Stream, input: Iterable<Row>): HistoryPage[] {
  const pages: HistoryPage[] = [];
  let rows: Row[] = [];
  const flush = () => {
    pages.push(copyLocalJson({ kind, index: pages.length, rows }) as HistoryPage);
    rows = [];
  };
  for (const row of input) {
    requirePart(Array.isArray(row));
    rows.push(copyLocalJson(row) as Row);
    if (rows.length === ROWS) flush();
  }
  if (rows.length) flush();
  return pages;
}

/** The caller supplies a verified tail and the before-image from the command being undone.
 * A full page remains sealed. The new event points at the absolute, zero-based review row.
 */
export function undoLastReview(tail: HistoryPage, current: CardEntry, before: LocalJson) {
  requirePart(tail.kind === 'reviews' && tail.rows.length > 0 && tail.rows.length <= ROWS);
  assertCounter(tail.index);
  const last = tail.rows.at(-1);
  requirePart(Array.isArray(last) && last[1] === current.key);
  const undo = tail.index * ROWS + tail.rows.length - 1;
  assertCounter(undo);
  const sealed = tail.rows.length === ROWS;
  const page = copyLocalJson({
    kind: tail.kind,
    index: tail.index + (sealed ? 1 : 0),
    rows: [...(sealed ? [] : tail.rows), { undo, key: current.key }],
  }) as HistoryPage;
  const card = copyLocalJson({ ...current, schedule: before }) as CardEntry;
  return { page, card };
}

/** Full verification path only. No index levels or cached totals. */
export function describeParts(input: Iterable<Part>, slots: Slots): Directory {
  checkSlots(slots);
  const parts: Reference[] = [];
  const keys = new Set<string>();
  const places = new Set<number>();
  const kinds = ['reviews', 'taps', 'cards'];
  let previous: Reference | undefined;
  let lastReview: Row | undefined;
  for (const raw of input) {
    const encoded = encodeLocalJson(raw);
    const part = encoded.value as Part;
    const { kind, index, rows } = part;
    assertCounter(index);
    requirePart(kinds.includes(kind) && Array.isArray(rows) && rows.length);
    requirePart(!previous || kinds.indexOf(kind) >= kinds.indexOf(previous.kind));
    const prior = previous?.kind === kind ? previous : undefined;
    if (kind === 'cards') {
      requirePart(!prior || index > prior.index);
      let position = -1;
      for (const card of part.rows) {
        assertCounter(card.place);
        requirePart(card.place > position && cardSlot(card.key, slots) === index);
        requirePart(Object.hasOwn(card, 'taken') && Object.hasOwn(card, 'schedule'));
        requirePart(!keys.has(card.key) && !places.has(card.place));
        keys.add(card.key);
        places.add(card.place);
        position = card.place;
      }
    } else {
      requirePart(rows.length <= ROWS);
      requirePart(prior ? index === prior.index + 1 && prior.count === ROWS : index === 0);
      for (const [offset, row] of part.rows.entries()) {
        if (isArrayRow(row)) {
          if (kind === 'reviews') lastReview = row;
          continue;
        }
        requirePart(kind === 'reviews' && lastReview && typeof row.key === 'string');
        requirePart(row.undo === index * ROWS + offset - 1 && row.key === lastReview[1]);
        lastReview = undefined;
      }
    }
    previous = { kind, index, count: rows.length, sha256: encoded.sha256 };
    parts.push(previous);
  }
  const sha256 = encodeLocalJson({ slots, parts }).sha256;
  return copyLocalJson({ slots, parts, sha256 }) as Directory;
}

function isArrayRow(row: Row | Undo): row is Row {
  return Array.isArray(row);
}

export function verifyParts(root: Directory, parts: Iterable<Part>): void {
  requirePart(sameLocalJson(root, describeParts(parts, root.slots)));
}

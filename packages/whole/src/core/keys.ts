import type { NoteId, Ref, Target } from './types';

/** `id@version`: no spaces, something on both sides of the last @. */
export function isRef(v: unknown): v is Ref {
  return typeof v === 'string' && /^\S+@[^\s@]+$/u.test(v);
}

const DEVICE = /^[A-Za-z0-9_-]+$/;
const NUMBER = /^(0|[1-9]\d*)$/;

/** Device letter : running number. One spelling for each note, so the same note is never written two ways. */
export function noteId(id: { device: string; n: number }): NoteId {
  if (!DEVICE.test(id.device)) throw new RangeError('a note needs the letter of its device');
  if (!Number.isSafeInteger(id.n) || id.n < 0)
    throw new RangeError('a note needs a whole running number');
  return `${id.device}:${id.n}`;
}

export function parseNoteId(v: unknown): { device: string; n: number } | null {
  if (typeof v !== 'string') return null;
  const cut = v.lastIndexOf(':');
  const device = v.slice(0, cut);
  const number = v.slice(cut + 1);
  if (cut < 1 || !DEVICE.test(device) || !NUMBER.test(number)) return null;
  const n = Number(number);
  return Number.isSafeInteger(n) ? { device, n } : null;
}

export function isNoteId(v: unknown): v is NoteId {
  return parseNoteId(v) !== null;
}

/** The names of the four plain kinds. The word's form is SenseId of packages/domain/src/identity. */
export const TARGET_NAME = {
  word: /^entry:.+#s(0|[1-9]\d*)$/u,
  kanji: /^kanji:.+$/u,
  part: /^part:.+$/u,
  pattern: /^pattern:.+$/u,
} as const;

type Contrast = Extract<Target, { kind: 'contrast' }>;
export const BY: readonly Contrast['by'][] = ['sound', 'form', 'use'];

/** The two sides of a contrast stand in the order of their names, compared unit by unit: the same on every device. */
export function inOrder(a: { id: string }, b: { id: string }): boolean {
  return a.id < b.id;
}

/** What tells the two apart stands beside the name, not in it (ticket 1-08). */
export function contrastId(a: { id: string }, b: { id: string }): Contrast['id'] {
  return `contrast:${a.id}~${b.id}`;
}

/** Builds a contrast from two sides given in any order. 酒 and 鮭 is the same contrast as 鮭 and 酒. */
export function contrast(x: Target, y: Target, by: Contrast['by']): Contrast {
  if (x.kind === 'contrast' || y.kind === 'contrast')
    throw new TypeError('a side of a contrast is never a contrast');
  if (x.id === y.id) throw new RangeError('a contrast needs two different sides');
  const [a, b] = inOrder(x, y) ? [x, y] : [y, x];
  return { kind: 'contrast', id: contrastId(a, b), a, b, by };
}

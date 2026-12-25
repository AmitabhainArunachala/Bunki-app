import type { Id } from '../core/types';

/** The way between rooms, without a screen: which key or address means which move. */
export type Move = { to: Id } | { back: true };

export interface Pressed {
  key: string;
  code?: string;
  altKey?: boolean;
  /** the learner is writing in a field: keys belong to the field */
  typing?: boolean;
}

/** Escape goes back a layer. Alt and a number goes to that room, in the order of the bar. */
export function moveForKey(pressed: Pressed, rooms: readonly Id[]): Move | null {
  if (pressed.typing) return null;
  if (pressed.key === 'Escape') return { back: true };
  const digit = /^Digit([1-9])$/.exec(pressed.code ?? '');
  if (pressed.altKey && digit) {
    const to = rooms[Number(digit[1]) - 1];
    return to === undefined ? null : { to };
  }
  return null;
}

export function addressOf(room: Id): string {
  return `#/${encodeURIComponent(room)}`;
}

export function roomOfAddress(hash: string, rooms: readonly Id[]): Id | null {
  if (!hash.startsWith('#/')) return null;
  let room: string;
  try {
    room = decodeURIComponent(hash.slice(2));
  } catch {
    return null;
  }
  return rooms.includes(room) ? room : null;
}

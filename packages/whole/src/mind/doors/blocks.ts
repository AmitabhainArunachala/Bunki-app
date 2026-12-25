import type { Id } from '../../core/types';
import { BLOCK_KINDS } from './types';
import type { BlockKind } from './types';

/** What the mind may put on a page. It names our own ids; code draws them. A text block is letters and nothing else. */
export type Block =
  | { kind: 'word' | 'strokes' | 'parts' | 'clip' | 'family' | 'sound'; id: Id }
  | { kind: 'lines' | 'drill'; ids: Id[] }
  | { kind: 'compare'; a: Id; b: Id }
  | { kind: 'text'; text: string };

const KEYS: Record<BlockKind, readonly string[]> = {
  word: ['id'],
  strokes: ['id'],
  parts: ['id'],
  clip: ['id'],
  family: ['id'],
  sound: ['id'],
  lines: ['ids'],
  drill: ['ids'],
  compare: ['a', 'b'],
  text: ['text'],
};
const MOST: Partial<Record<BlockKind, number>> = { lines: 3, drill: 8 };
export const MOST_BLOCKS = 12;
export const MOST_LETTERS = 400;

export type Page = { ok: true; blocks: Block[] } | { ok: false; at: number; why: string };

const isId = (v: unknown): v is Id => typeof v === 'string' && v.length > 0 && v.length <= 120;

/** Checks a page the mind proposes. An id we don't know is refused, and so is every key we didn't name. */
export function checkPage(raw: unknown, knows: (id: Id) => boolean): Page {
  if (!Array.isArray(raw)) return { ok: false, at: -1, why: 'not a list of blocks' };
  if (raw.length > MOST_BLOCKS)
    return { ok: false, at: -1, why: `more than ${MOST_BLOCKS} blocks` };
  const blocks: Block[] = [];
  for (let at = 0; at < raw.length; at += 1) {
    const no = (why: string): Page => ({ ok: false, at, why });
    const b: unknown = raw[at];
    if (typeof b !== 'object' || b === null || Array.isArray(b)) return no('not a block');
    const given = b as Record<string, unknown>;
    const kind = given['kind'];
    if (typeof kind !== 'string' || !(BLOCK_KINDS as readonly string[]).includes(kind))
      return no('not one of our blocks');
    const k = kind as BlockKind;
    const keys = KEYS[k];
    for (const key of Object.keys(given)) {
      if (key !== 'kind' && !keys.includes(key)) return no(`"${key}" is no key of a ${k} block`);
    }
    if (k === 'text') {
      const t = given['text'];
      if (typeof t !== 'string' || t.length === 0) return no('no text');
      if (t.length > MOST_LETTERS) return no(`longer than ${MOST_LETTERS} letters`);
      blocks.push({ kind: 'text', text: t });
      continue;
    }
    const ids: unknown[] =
      keys[0] === 'ids'
        ? Array.isArray(given['ids'])
          ? given['ids']
          : [null]
        : keys.map((x) => given[x]);
    if (ids.length === 0) return no('empty');
    const most = MOST[k];
    if (most !== undefined && ids.length > most) return no(`more than ${most}`);
    for (const one of ids) {
      if (!isId(one)) return no('an id is missing');
      if (!knows(one)) return no(`we have no "${one}"`);
    }
    const [first, second] = ids as Id[];
    if (k === 'compare') blocks.push({ kind: k, a: first as Id, b: second as Id });
    else if (k === 'lines' || k === 'drill') blocks.push({ kind: k, ids: ids as Id[] });
    else blocks.push({ kind: k, id: first as Id });
  }
  return { ok: true, blocks };
}

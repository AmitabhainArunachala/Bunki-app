/** A note's number, its key and its bytes. Pure: the same input gives the same output on every device. */
import { isObj, isText } from '../core/gate';
import { isNoteId } from '../core/keys';
import type { Id, NoteId } from '../core/types';
import type { Outside } from './types';

function fnv(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** Made from the device and the attempt, so that a second try after a crash lands on the same row. 53 bits. */
export function noteNumber(device: Id, attempt: { device: Id; id: Id }, cause = ''): number {
  const text = [device, attempt.device, attempt.id, cause].join('\u0000');
  return (fnv(text, 0x811c9dc5) & 0x1fffff) * 0x100000000 + fnv(text, 0x9747b28c);
}

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== 'object') return value;
  const from = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const name of Object.keys(from).sort()) out[name] = sorted(from[name]);
  return out;
}

/** The bytes of a note we write ourselves: keys in order, no spaces. Notes from elsewhere are never sealed again. */
export function seal(note: unknown): string {
  return JSON.stringify(sorted(note));
}

const texts = (v: unknown): string[] | null =>
  v === undefined
    ? []
    : Array.isArray(v) && v.every((x) => typeof x === 'string')
      ? (v as string[])
      : null;

/** Reads the outside of a note and nothing else. `null`: this is no note. */
export function outside(bytes: string): Outside | null {
  let raw: unknown;
  try {
    raw = JSON.parse(bytes);
  } catch {
    return null;
  }
  if (!isObj(raw) || !isObj(raw['id'])) return null;
  const note = raw;
  const id = raw['id'];
  const learner = isText(note['learner']) ? note['learner'] : null;
  const device = id['device'];
  const n = id['n'];
  const must = texts(note['must']);
  const seen = texts(note['seen']);
  if (!isText(device) || typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) return null;
  if (!isText(note['kind']) || typeof note['form'] !== 'number' || typeof note['at'] !== 'number')
    return null;
  if (!must || !seen) return null;
  const key = `${device}:${n}`;
  if (!isNoteId(key)) return null;
  return {
    key,
    device,
    learner,
    n,
    kind: note['kind'],
    form: note['form'],
    must,
    seen: seen as NoteId[],
    at: note['at'],
  };
}

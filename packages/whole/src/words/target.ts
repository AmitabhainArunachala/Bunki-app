/** Five kinds of thing to learn, each with one name (ticket 1-08). Pure: no storage, no screen, no clock. */
import type { Target, Words } from '../core/types';

export { contrast } from '../core/keys';

export type Kind = Target['kind'];
export type Of<K extends Kind> = Extract<Target, { kind: K }>;
export const KINDS: readonly Kind[] = ['word', 'kanji', 'part', 'pattern', 'contrast'];

const WORD = /^entry:[^:|#]+:[^|#]+\|[^|#]+#s[1-9]\d*$/u;

function need(ok: boolean, why: string): asserts ok {
  if (!ok) throw new TypeError(why);
}
const filled = (text: unknown): text is string => typeof text === 'string' && text.trim() !== '';
const one = (text: string): boolean => filled(text) && [...text].length === 1;

export function word(id: string): Of<'word'> {
  need(WORD.test(id), `word: not one meaning of one entry: ${id}`);
  return { kind: 'word', id: id as Of<'word'>['id'] };
}
export function kanji(sign: string): Of<'kanji'> {
  need(one(sign), 'kanji: exactly one sign is required');
  return { kind: 'kanji', id: `kanji:${sign}` };
}
export function part(sign: string): Of<'part'> {
  need(one(sign), 'part: exactly one sign is required');
  return { kind: 'part', id: `part:${sign}` };
}
/** `name` is the grammar point's own short name; once given it never changes */
export function pattern(name: string): Of<'pattern'> {
  need(filled(name) && !/[\s~]/u.test(name), 'pattern: a short name without spaces is required');
  return { kind: 'pattern', id: `pattern:${name}` };
}
/** every grammar point of the app becomes a pattern, and back */
export function patterns(points: readonly { id: string }[]): Of<'pattern'>[] {
  return points.map((point) => pattern(point.id));
}
export function pointOf(target: Of<'pattern'>): string {
  return target.id.slice('pattern:'.length);
}

/** the names somebody knows; a name given twice is refused when the list is made */
export type Names = ReadonlyMap<string, Target>;
export function names(list: readonly Target[]): Names {
  const known = new Map<string, Target>();
  for (const target of list) {
    need(!known.has(target.id), `names: given twice: ${target.id}`);
    known.set(target.id, target);
  }
  return known;
}

export type Admitted = { ok: true; target: Target } | { ok: false; kept: string; why: Words };

/** The door. A name nobody knows is refused, and kept as it came so that its note isn't lost. */
export function admit(name: string, known: Names): Admitted {
  const target = known.get(name);
  if (target) return { ok: true, target };
  return {
    ok: false,
    kept: name,
    why: { en: 'Nobody here knows that name.', ja: 'その名前はまだ登録されていません。' },
  };
}

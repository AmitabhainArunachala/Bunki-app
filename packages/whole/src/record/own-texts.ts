/** The learner's own texts in memory: the stand-in for the store that keeps them apart from the notes. */
import type { Ref } from '../core/types';
import type { OwnTexts } from './types';

export function memoryOwnTexts(shelf = 'own'): OwnTexts {
  const texts = new Map<Ref, string>();
  const gone = new Set<Ref>();
  let cover = false;

  return {
    async keep(text, name) {
      const ref: Ref = `${shelf}-${name}@1`;
      const there = texts.get(ref);
      // a note somewhere may point to this name: it never comes to stand for other words
      if (gone.has(ref) || (there !== undefined && there !== text))
        throw new RangeError(
          `${ref} has stood for other words; a new text needs a name of its own`,
        );
      texts.set(ref, text);
      return ref;
    },
    async read(ref) {
      return cover || gone.has(ref) ? null : (texts.get(ref) ?? null);
    },
    has: (ref) => texts.has(ref) && !gone.has(ref),
    async erase(ref) {
      texts.delete(ref);
      gone.add(ref);
    },
    async erased() {
      return [...gone];
    },
    async putBack(back, erasedNow) {
      // an older copy can't know what was erased after it was made
      cover = erasedNow === null;
      for (const ref of erasedNow ?? []) {
        gone.add(ref);
        texts.delete(ref);
      }
      for (const [ref, text] of back) if (!gone.has(ref)) texts.set(ref, text);
    },
    covered: () => cover,
  };
}

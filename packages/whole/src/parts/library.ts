import { fingerprint } from '../core/fingerprint';
import { editionOf, placeIn } from '../core/place';
import type { Edition, Line, Place, Ref } from '../core/types';
import type { OwnTexts, Texts } from '../record/index';

/** Every text of ours on this device, by its pointer and with its fingerprint. What the learner wrote lies elsewhere. */
export interface Library extends Texts {
  /** the same pointer with other letters is refused: a changed text is another edition */
  add(source: Ref, text: string): Edition;
  /** a line of the mind: its version is its own fingerprint, so that a changed line is another text */
  line(line: Pick<Line, 'id' | 'ja'>): Place;
}

export function createLibrary(own: Pick<OwnTexts, 'has'>): Library {
  const editions = new Map<Ref, Edition>();
  const library: Library = {
    look(source) {
      const edition = editions.get(source);
      return edition ? { text: edition.text, sha256: edition.sha256, own: false } : null;
    },
    own: (ref) => own.has(ref),
    add(source, text) {
      const there = editions.get(source);
      if (there && there.text !== text)
        throw new RangeError(`${source} holds other letters; a changed text needs a new version`);
      const edition = there ?? editionOf(source, text);
      editions.set(source, edition);
      return edition;
    },
    line({ id, ja }) {
      const { source } = library.add(`${id}@${fingerprint(ja).slice(0, 12)}`, ja);
      return placeIn(source, ja);
    },
  };
  return library;
}

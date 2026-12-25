import { exactPlace, stillThere, wordAt } from '../../core/place';
import type { Edition, Place, Return, Words } from '../../core/types';
import type { Host, Room } from '../../host/types';
import { manifest } from './manifest';

export { manifest } from './manifest';

/** A text as the reader gets it: the letters, their fingerprint, and one cut into words. */
export interface ReaderText extends Edition {
  /** UTF-16 units, start included, end not (contracts, section 1) */
  words: readonly (readonly [number, number])[];
}

/** One text, every word touchable. A touch opens the full entry at its exact letters; back brings you to them. */
export function createReader(text: ReaderText): Room {
  let root: HTMLElement | null = null;
  let spans: HTMLElement[] = [];
  let touched: Place | undefined;
  let focus: number | undefined;

  const mark = (word: number) => {
    if (focus !== undefined) spans[focus]?.removeAttribute('aria-current');
    focus = word;
    spans[word]?.setAttribute('aria-current', 'true');
  };

  const exit = (): Return => ({
    room: manifest.id,
    scroll: root?.scrollTop ?? 0,
    phase: 'reading',
    ...(touched ? { place: touched } : {}),
    ...(focus === undefined ? {} : { focus: `w${focus}` }),
  });

  return {
    manifest,
    exit,
    async enter(host: Host, at: HTMLElement, back?: Return) {
      const doc = at.ownerDocument;
      root = at;
      spans = [];
      touched = undefined;
      focus = undefined;

      const page = doc.createElement('article');
      page.setAttribute('lang', 'ja');
      let pos = 0;
      text.words.forEach(([start, end], i) => {
        if (start > pos) page.append(text.text.slice(pos, start));
        const span = doc.createElement('span');
        span.setAttribute('data-w', String(i));
        span.setAttribute('tabindex', '0');
        span.textContent = text.text.slice(start, end);
        spans.push(span);
        page.append(span);
        pos = end;
      });
      if (pos < text.text.length) page.append(text.text.slice(pos));

      // the entry is asked for in the same turn as the touch: nothing is awaited before it
      page.addEventListener('click', (event) => {
        const word = Number((event.target as HTMLElement | null)?.getAttribute('data-w') ?? NaN);
        const cut = text.words[word];
        if (!cut) return;
        const found = exactPlace(text, cut);
        if (!found.ok) return say(found.say);
        touched = found.place;
        mark(word);
        void host.open(found.place);
      });

      const home = doc.createElement('button');
      home.setAttribute('type', 'button');
      home.setAttribute('data-act', 'back');
      home.textContent = 'Back · 戻る';
      home.addEventListener('click', () => host.leave(exit()));

      const lost = doc.createElement('p');
      lost.setAttribute('data-say', 'lost');
      lost.hidden = true;
      const say = (words: Words): void => {
        lost.textContent = `${words.en} · ${words.ja}`;
        lost.hidden = false;
      };

      at.replaceChildren(home, lost, page);

      if (back?.place) {
        const found = stillThere(text, back.place);
        if (!found.ok) {
          say(found.say);
        } else {
          touched = back.place;
          const word = wordAt(text.words, found.place.range);
          if (word >= 0) {
            mark(word);
            spans[word]?.focus();
          }
        }
      }
      if (back) at.scrollTop = back.scroll;
    },
  };
}

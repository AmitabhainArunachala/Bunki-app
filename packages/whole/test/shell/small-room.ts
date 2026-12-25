import { placeIn } from '../../src/core/place';
import type { Host, Id, Ref, Return, Room } from '../../src/index';
import { createParts, standIns } from '../../src/parts/index';
import type { Parts, Ports } from '../../src/parts/index';

export const GATE: { source: Ref; text: string } = { source: 'text:gate@1', text: '門をくぐる。' };

/** the parts behind the shell, with the one line the small rooms show */
export function smallParts(ports: Ports = standIns()): Parts {
  const parts = createParts({ ports });
  parts.library.add(GATE.source, GATE.text);
  return parts;
}

/** One line with one word to touch: the smallest room there is, for the tests of the shell alone. */
export function smallRoom(id: Id = 'room:first-touch'): Room {
  let sheet: HTMLElement | null = null;
  return {
    manifest: {
      id,
      name: { en: 'First touch', ja: 'はじめの一歩' },
      step: '0.3',
      replaces: [],
      plate: { firstLineKB: 4, memoryMB: 1 },
      needs: [],
    },
    async enter(host: Host, at: HTMLElement, back?: Return): Promise<void> {
      sheet = at;
      const doc = at.ownerDocument;
      const ask = doc.createElement('p');
      ask.textContent = 'Touch the word. · 言葉に触れてください。';
      const line = doc.createElement('p');
      line.setAttribute('lang', 'ja');
      const word = doc.createElement('button');
      word.setAttribute('data-word', '門');
      word.textContent = '門';
      const rest = doc.createElement('span');
      rest.textContent = 'をくぐる。';
      line.append(word, rest);
      at.append(ask, line);
      at.scrollTop = back?.scroll ?? 0;
      word.addEventListener('click', () => {
        host
          .note({
            place: placeIn(GATE.source, GATE.text, '門'),
            on: { kind: 'kanji', id: 'kanji:門' },
            by: 'eye',
            gave: 'nothing',
            outcome: 'no-answer',
            help: [],
          })
          .catch(() => {});
      });
    },
    exit(): Return {
      return { room: id, scroll: sheet?.scrollTop ?? 0, phase: 'reading' };
    },
  };
}

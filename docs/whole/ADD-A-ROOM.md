# Add a room in ten steps

A room draws, reacts and asks. It gets the host, one element, and what it reads. Nothing else.

1. **Pick an id.** Make the folder `packages/whole/src/rooms/<id>/`. The folder has the name of the id.
2. **Write `manifest.ts`.** Export a `RoomManifest`: id, name in English and Japanese, the step of the plan that finishes it, what of today's app it replaces, its plate, what it needs. The list of rooms refuses a room without both names. The board reads the step from here.
3. **Write `index.ts`.** Export a function that gives back a `Room`. If the room has to read something (today's words, an entry, the next card), declare that as a type of its own and take it as the one argument, `reads`. It answers; it does nothing.
4. **Import from two places outside your folder:** the core (`../../core/…`) and the host's words (`../../host/types`). Never another room.
5. **Write `enter(host, at, back)`.** Draw into `at`. Take the document from `at.ownerDocument`. Touch neither `window` nor a clock.
6. **Say what happened with `host.note(...)`.** One `Met` per touch, with its exact `Place` from `placeIn(source, line, letters)`. If it belongs to an answer, hand over the `attempt` that `ask` gave you. The learner's own words go in `said`. Which try it was, you don't say: it's counted.
7. **Use the other calls for the rest:** `host.open` for a word's full entry, `host.ask` for a question, `host.play` for a sound. Do not store, fetch or play by yourself.
8. **Write `exit()`.** Give back a `Return`: your id, the scroll, the phase, and the place or the focus if there is one.
9. **Come back.** When `enter` gets a `back`, stand where the `Return` says, also in a new app that never saw you before.
10. **Give it to the shell:** one more line in the list in `src/shell/rooms.ts`, where its `reads` is filled too. Every `Ref` your room shows, asks or notes needs its words there, through `library.add(source, text)`; the record refuses a place whose text nobody has.

From then on the room is under the law without your writing anything: `test/checks/rooms.test.ts` takes the shell's own list, enters every room, touches everything on it, closes the app and comes back, and looks for a date it shouldn't have seen. `test/checks/rings.test.ts` holds what it may import. Run both, then `node packages/whole/board/make.mjs docs/master-plan`.

A new room is not under a study card's rules: whatever it asks, it moves no date. Only the question the study engine handed out does.

## The smallest working example

This is `test/shell/small-room.ts`, shortened by nothing that matters. It is one line with one word to touch. `test/checks/rooms.test.ts` holds it against the same law.

```ts
import { placeIn } from '../../core/place';
import type { Id, Ref, Return } from '../../core/types';
import type { Host, Room } from '../../host/types';

const GATE: { source: Ref; text: string } = { source: 'text:gate@1', text: '門をくぐる。' };

export function smallRoom(id: Id = 'first-touch'): Room {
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
      const word = doc.createElement('button');
      word.lang = 'ja';
      word.textContent = '門';
      at.append(ask, word);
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
```

## What is not true yet

- Nothing weighs a room against its plate; the build weighs the whole start.
- A room's code comes with the start. In step 3 it comes when the room is entered.
- A line under the shell says when a note wasn't saved. A room that wants to say it itself handles the refused promise.

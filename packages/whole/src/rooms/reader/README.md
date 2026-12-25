# The reader

One text, every word touchable. A touch opens the word's full entry at the exact letters that were
touched, and the way back ends on those letters.

## Calls

- `createReader(text: ReaderText): Room` — the room. `enter(host, at, back?)` prints the text and puts
  back a place it is handed; `exit()` gives the `Return` (place, scroll, focus).
- `manifest`.

The exact place is the core's (`src/core/place.ts`): the touched letters, the honest no when a text has
changed or a cut goes through a letter, and the word of the present cut that holds a place.

## May import

The core, and the host's types. No other room, no storage, nothing of the shell.
It uses two of the host's five calls: `open` on a touch, `leave` on back.

## What of today's app it wraps or replaces

- `prototypes/corridor/reading-position.mjs` — today's answer to a touch (it gives 13–15 for the last
  gate of 「𠮷門の前の門」 cut as の門; the test here holds the four gates at 2, 6, 10, 14).
- `prototypes/corridor/contracts/return/return.mjs` — the return contract; `Return` here is its heir.
- `prototypes/corridor/corridor.js`: `enterWord`, `recede`, `keepNavigationReturn`, `returnFromNavigation`.

## Stand-ins

`ReaderText.words` is a cut handed in by whoever builds the room. The test uses a table; the app's
own cutter comes in step 1.

## What comes when

- Step 1: the cut from `modules/exact-place.mjs`; the host writes the look-up on `open(place)`; the
  way back keeps the second of a running voice and a half-written answer, also after the app closed.
- Step 2: the marks of _where a word stands_ as browser highlights over the unchanged text.
- Open pieces are the `it.todo` lines in `test/rooms-b/reader.test.ts`.

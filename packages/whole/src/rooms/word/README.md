# The word page

One page for a word, a kanji, a part, a pattern or a pair. It answers the same six questions on one
screen: what am I, what am I made of, what's inside me, who's like me, where do I live, have you met
me? A question without an answer in the data is left out. Whatever stands there can be pressed.

## Calls

- `createWordPage(reads: WordReads, on: Target): Room` — `enter(host, at, back?)` draws the page;
  `exit()` gives the `Return` (scroll, and the neighbour last pressed as `focus`).
- `WordReads` — `entry(on)` for the first five answers, `standing(on)` for the sixth. Both answer at
  once, from what is on the device.
- `SIX` (the six headings) and `WELL` (the five standings), each in English and Japanese; `manifest`.

## May import

`../../core/types` and `../../host/types`. No other room, no storage. Host calls used: `open` for a
neighbour or a line, `play` only when the key is pressed, `leave` on back.

## What of today's app it wraps or replaces

- `prototypes/corridor/modules/word-sheet.mjs` — today's word page.
- The twenty-two functions in `prototypes/corridor/corridor.js` that each open one kind of page.
- It will read, not rebuild: `modules/lexical-relations.mjs`, `kanji-parts.mjs`, `stroke-player.mjs`.

## Stand-ins

`WordReads` is declared here (`shelf.ts`). The shell fills it: invented entries, and the real standing table
behind `standing`. One room of the shell (`word-room.ts`) turns all its pages, so that back finds the page before.

## What comes when

- Step 3: the desk's shelf behind `entry`, pairs that get mixed up, the page painted in 0.1 s, and the old opening functions taken out.
- Step 7: parts and strokes.
- Open pieces are the `it.todo` lines in `test/rooms-b/word.test.ts`.

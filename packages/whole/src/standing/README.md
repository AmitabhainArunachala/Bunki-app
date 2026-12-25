# standing: where every word stands

For every word, kanji, part, pattern and contrast: new, met, learning, known or resting, and whether one
of its cards is asked today. Once for the eye and once for the ear. It is worked out from the record and
never kept: it writes nothing, is no part of the record and stands in no copy (contracts 16).

## Calls

`createStanding({ sources, shelf, cuts, answers })` gives:

- `standing(on)`: `{ eye, ear }`, each `{ well, today }`, read from the table.
- `because(on)`: the card or the note that put it there, for the line under a touched word.
- `standingOfAny(on[])`: several entries left for one word; the best known of them counts.
- `howMuch(text, by)`: `{ of, known, due, learning, fresh, minutes, cut }` or `'no text'`.
- `whatStays(kind, days, now)`: the share still right after 7, 30 or 90 days, or `'not enough yet'` under 50.
- `tonight(offers, by)`: three texts at most; today's words first, then what can be followed, then taste.
- `changed(on)` after an answer, a look-up or a setting aside; `newDay()` at four; `bytes()`; `remake()`.

The table holds one byte for each running number of the shelf: the low four bits for the eye, the high four
for the ear, three for how well and one for today. `known` never depends on the day, so the number over a
title does not fall because a day went by.

## What it may import

The core and nothing else. It knows no screen, no storage, no host and no room. Everything it reads comes in
through four interfaces in `types.ts`: `Sources` (cards, marks, the day), `Shelf`, `Cuts`, `Answers`.

## What it wraps or replaces

Nothing in the app answers this today. The ticket names a new `prototypes/corridor/modules/standing.mjs`;
this folder is that file's place. The day that turns at four is not built again: the shell hands in the study
engine's own day through `Sources.day()`.

## Steps

- Step 2: real sources from the study engine's cards and the list beside the engine; the desk's running
  numbers; thirty thousand targets under a second; say and write cards; whether resting counts as known.
- Step 3: the four lines as the browser's own highlights, the switch, the learner's own reading pace.
  Step 5: the browser's cut on foreign pages. Step 6: the ear's standing beside a film.

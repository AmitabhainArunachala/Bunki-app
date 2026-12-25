# core

The innermost ring: the shared words of the whole app and the checks every record passes. It knows nothing of screens,
storage, sound or a network. It imports its own files and the app's own fingerprint; every other ring may import it.

## Calls

- `types.ts`: the records of the contracts and every word two parts share. A type two parts need goes here, once.
- `checks.ts`: one `check…` for each record (`checkNote`, `checkEncounter`, `checkPlace`, `checkReturn` and so on), all of
  them as `CHECKS`. Each gives `{ ok: true, value }` or `{ ok: false, faults }`, every fault with its position, a short
  code and a sentence. A field nobody knows is refused, and so is a text of the learner's where only a pointer may stand.
- `letters.ts`: `letters`, `cutsALetter`, `checkRange(text, [start, end], surface?)`, counted in UTF-16 units.
- `place.ts`: the exact place. `editionOf(source, text)`, `exactPlace(edition, range)` and `stillThere(edition, place)` give the
  place or say why not, in both languages; `placeIn(source, line, letters)` is the short way for a line of ours; `wordAt`,
  `pieceRange` and `pieceAt` go from a touched piece to its letters and back. Nobody else builds a place.
- `fingerprint.ts`: `fingerprint(text)`, the one way a text or a note gets its SHA-256. It answers at once.
- `keys.ts`: `noteId`, `parseNoteId`, `isNoteId`, `isRef`, `TARGET_NAME`, and `contrast(x, y, by)`, named
  `contrast:<a>~<b>` with its sides in order, so that nobody writes one twice. A contrast is no side of another.
- `writers.ts`: the table "one writer for each" as `WRITERS`, with `mayWrite` and `mayRead`, which refuse.
- `dates.ts`: the closed list "what may move a date" as `DATE_MOVERS`; `mayMoveDate(claim)` refuses all else and says why.
- `decision.ts`: `REASONS` (every reason in English and Japanese), `decide`, `noted`, and
  `decisionWords(decision)`, the words a learner reads. The record keeps the short name.

## What it wraps

- `packages/domain/src/identity/index.ts`: the form of a word's name (`SenseId`) is checked here by
  pattern only. Step 1 builds it with `entryId` and `senseId` from there, no second builder.
- `packages/persistence/src/hash.ts`: `fingerprint` is its `sha256Hex`; there is no second one.
- `prototypes/corridor/reading-position.mjs`: `exactPlace` stands beside it (a touch on the last gate is 14 to 15).
- `prototypes/corridor/contracts/return/return.mjs`: `checkReturn` is the check of the return with
  a start and an end; it replaces the one offset of the anchor in step 1.
- The engine's own event (`client/schema/event.mjs` of the study app) stays what it is. This folder
  checks only what the engine does not look at: the place of a look-up, and every note beside it.

## Steps

1. The place of a look-up passes `checkPlace` with the text; word keys come from `packages/domain`.
2. The storage calls `mayWrite` (nobody does yet; the study door asks `mayMoveDate` already).
3. `decisionWords` names the day of a new date. 6. A correction says which of three kinds it is.

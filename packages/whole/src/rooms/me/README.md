# Me

What you know, what you still knew after a week, a month and three months, your record to take away,
and a few settings. Counts only: where nothing was asked, the line says so and shows no percentage.

## Calls

- `createMe(reads: MeReads): Room` — `enter(host, at, back?)` draws the page; `exit()` gives the
  `Return` (scroll).
- `MeReads` — `known()`, `kept()`, `settings()`, `choose(id, value)`, `exportAll()`.
- `keptLine(after, kept?)` — one line in English and Japanese; `SPANS`, `MAX_SETTINGS` (5), `manifest`.

## May import

`../../core/types` and `../../host/types`. No other room, no storage. Host call used: `leave`.
The room keeps nothing: a changed setting and the export go through `MeReads`, which the shell fills.

## What of today's app it wraps or replaces

- The settings pages and the export of the record in `prototypes/corridor/corridor.js`.
- `exportAll` will be `packages/export`, not a second export.

## Stand-ins

`MeReads` is declared here (`record.ts`). The shell fills it: `known` from the standing table, `exportAll` with
every note of the record; `kept` is empty and `choose` changes nothing yet. `choose` and
`exportAll` are acts, not reads: the one exception to the two seams, and an open decision (`docs/whole/DECISIONS.md`, 11).

## What comes when

- Step 2: the complete export; `known` and `kept` worked out from the record; a number that never
  falls because a day has gone by.
- Step 3: which half of the words got offers from the mind.
- Step 9: the room itself, with the keys of the Chrome plug to take back.
- Open pieces are the `it.todo` lines in `test/rooms-b/me.test.ts`.

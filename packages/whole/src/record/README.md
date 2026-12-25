# record: the list beside the study engine

Every note that is no answer to the engine's own question: a choice at the tea stand, a line heard. The engine never
sees this list, so nothing in it can move a date (contracts, section 5).

## Calls

- `createDrawer(rows, { device, learner, texts })` gives a `Drawer`, one learner's list on one device:
  - `write(draft, cause?)`: our own note. Checked, numbered from device and attempt, written once.
    Handed over again, it takes the row that's there, byte for byte, with its number and its time. Another deed under the
    same number is refused with `same-number-other-words`, never called kept.
  - `take(bytes)`: a note from another device or a copy, kept as it came. The same number with other words is refused, and
    so is another learner's note (`other-learner`). The holding device's letter goes on the outside (`carrier`).
  - `get`, `page({ kind?, after?, limit })`, `count(kind?)`.
- `memoryRows()`, `idbRows(indexedDB)`: two stores behind one `RowStore`. `noteNumber`, `seal`, `outside`: a note's parts.
- Before a write the core's checks run on the note (`core/checks.ts`). The record adds what only it can see: the place's
  text is here with the same fingerprint, and the learner's own words are a pointer. Else it's a `Refusal`.
- `readNotes(rows)`: a `Decision` for every note: _noted, no date moved_ for all it can read. An unknown `form` or `must`
  is `held`, what leans on it (`seen`) is `left-out`, what leans on a note not yet here is `waiting`, in both languages.
- `memoryOwnTexts()`: the learner's own texts, apart and erasable. `keep(text, name)`: a name once given never stands for
  other words, also after a return. Covered then until the erased list has come.
- `exportNotes(rows, { learner, pageSize, left })` and `returnNotes(pages, drawer)`: a copy in pages with its learner, count
  and fingerprint, and the way back. A copy with a note missing isn't complete.

## May import

The core and nothing else. `Texts` is handed in by `parts`.

## Wraps

`prototypes/corridor/vendor/shared-study-engine/client/player/intent-journal.mjs`: today's second list, one string
in the browser's small store, sent through `/v1/intents`. It stays; this folder gives its entries a row each.
`corridor.js:26789–26812` runs on until step 2. The copy stands beside `prototypes/corridor/record-host.mjs:601–608`.

## Steps

- 0.3: this scaffold; no page of the running app calls it. 1 (ticket 1-04): `idbRows` run in a browser with 65,700 notes; the old string moves over once; notes travel through the
  intent journal's sync client; today's kinds go into both lists.
- 2: the copy compares itself with the list of every store; the server's own copy holds the list; the erased list is
  fetched first. No room writes into a real record before that.

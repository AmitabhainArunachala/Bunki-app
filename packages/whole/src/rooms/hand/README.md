# The hand (room, step 8)

Writing on an empty sheet, with the strokes the app has shown afterwards.

**Calls:** `createHand(strokes?, signs?)` gives a `Room` with `write()`: the sheet through the host, one note,
then the strokes to compare with. Where the app has no strokes for a sign it says so in a plain word
(`NO_STROKES`) and asks nothing. `Strokes` is the seam; `standInStrokes` holds straight lines drawn for this scaffold.
`standInTexts` holds the words behind every pointer; whoever hands in the signs hands them in.

**Through the host:** `ask` with `ability: 'write'` and no choices, then `note` with `gave: 'hand'`.

**May import:** `../../core/types`, `../../host/types`, its own folder. No other room, no clock, no package.

**Wraps:** `prototypes/corridor/modules/stroke-player.mjs` (`getStrokePaths`, `MISSING_KANJIVG_MESSAGE`),
behind `Strokes`, handed in by the shell. Today's stroke page stays one touch away (`replaces: []`).

**Comes in step 8:** the real strokes behind `Strokes`; the judge's word on the hand (a stroke missing, order,
another sign), which is the judge's and never the room's.

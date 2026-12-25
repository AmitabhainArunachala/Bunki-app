# 1 · 02 · The exact place

**What it's for.** Two gates in one line, and the app knows which one you meant.

**Fails first.** 「𠮷門の前の門」 printed twice, with a break between, and the second line cut the way a different program cuts it: 𠮷 · 門 · の · 前 · の門. Today's `A/prototypes/corridor/reading-position.mjs:201–217` answers the touch on the last gate, letters 14 to 15, with 13 to 15: の門. (Cut into single words it gets it right, so the test needs this cut.)

**Do.** `modules/exact-place.mjs` beside it: letters in, exactly these letters out, or an honest *that isn't here any more*. Then the look-up sends what it has always known: `span` in UTF-16 units, `contentRevision` (the text's fingerprint) and `source`. Both engines take these fields, and a card with a date doesn't move. Because the engine doesn't check a span that comes from an article, our own check stands in front of it.

The place gets lost in four spots:

| Where | What it does today |
|---|---|
| `A/prototypes/corridor/corridor.js:26450–26498` | the paired road lets span and fingerprint through only from a study card |
| `A/prototypes/corridor/corridor.js:27094–27104` | the road without pairing keeps neither span nor fingerprint nor source |
| `A/prototypes/corridor/modules/encounter-evidence.mjs:48–64` | skips a look-up that has a field it doesn't know |
| `A/prototypes/corridor/vendor/shared-study-engine/client/player/reading-encounters.mjs:224–250` | the study engine's list of look-ups folds four gates in one line into one entry; it keeps the numbers of all four (`captureIds`) |

The first three are mended here. The fourth lies in the study project, outside the engine's fingerprint. It's mended there on a branch and goes out with step 2, on the day of the second change of engine.

Bunki's own list of words is made from the same function (`corridor.js:46327`), so it shows one entry too, with one button, and that opens the word and not the place (`A/prototypes/corridor/modules/word-sheet.mjs:1796–1819`). It needn't wait for step 2: under an entry with several numbers it shows one line for each, and each line opens its own letters.

**Passes when** four touches in the reader, with the words cut singly, come back as 2, 6, 10 and 14. Then the text is cut the other way, and each of the four is found again at its own letters. (A touch on の門 as one word is honestly 13 to 15: the app knows the word you touched, and no single letter.) Each of the four opens *by itself* from the list of words, matched by its own number. The same after a restart and after a sync, while a card that had a date still has it. (The return from a copy is played in 1 · 05.) A changed text is recognised and the old one kept for this note. Everything written before stays readable.

**Broken twin.** A version that looks for the letters 門 in the text and takes the first. It has to fail.

**Way back.** The fields are left empty again. Notes that have them stay valid.

**Needs.** 1 · 01.

**Files.** `A/prototypes/corridor/modules/exact-place.mjs`, `modules/lookup-capture.mjs`, the first three places in the table, `A/prototypes/corridor/corridor.js:46327` and `modules/word-sheet.mjs` for the list, the module's name in `A/prototypes/corridor/sw.js`, tests. Three tests cut `createBridgeForScope` out of the big file and run it alone, so they have to learn what's new: `words-capture-context`, `small-fault-2-study-next-refusal` and `small-fault-3-familiarity-feedback` in `A/tools/`. On a branch of the study project: the fourth.

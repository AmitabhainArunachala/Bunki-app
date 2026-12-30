# The local loop on review-card

Branch `claude/kanji-review-card`, commit `607ec8b4f14740ca6f340682bfb9ff49544b9aac`. It stands on `next` `684f85a6a`, on the door of the
Wall and on waiting. The base given to the loop was `origin/next`, so the browser tests are those of all three slices. Run on 30 December
2026, Chromium only.

**Result.** One step is red, for eleven cases that are red on untouched `next` too. No case is red only with the slice. All eight rows are
true, and case KT1 of the older check passes.

An earlier head, `8565ce767` on `next` `bb937c78e`, had no case red only with the slice either. That report is in the history of this file.

## The summary as it was printed

```
ok build (16 s)
ok whats-new (0 s)
ok modules (2 s)
ok walls (13 s)
ok lint (38 s)
ok format (55 s)
ok types (59 s)
ok unit-plain (166 s)
ok contracts (405 s)
RED unit-browser (1103 s)
ok rungs (91 s)
ok go (32 s)
ok layer (281 s)
ok walk (188 s)
```

`unit-plain`: 301 files, 6533 passed, 4 skipped, 9 todo. `unit-browser`: 33 files, 363 passed, 3 failed, 81 skipped. `contracts`: one
FAIL line, the known `scripts/ci/battery.test.mjs:767`. `go`: `wall-menu`, `kanji-waiting` and `kanji-card-tidy`, 6 of 6 checks passed.
`layer`: 48 of 48 rows of "New in this build" pass on the desktop.

## The rows

All eight lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`. To have their lines, the scoreboard was run
once more for them, on the same site:

```
true      D01   wall-door-lasting · the menu has the Wall on all 5 tabs and on Review, it opens, and closing it returns to the same place (13.6 s)
true      V01   kanji-waiting-row · the Review home says "Kanji · 4 waiting" for 4 waiting kanji, 22 where the day's limit holds, and nothing for none (13.6 s)
true      V02   row-starts-the-existing-sitting · the row starts the sitting of Learn: the same 7 kanji, the same 4 graded answers in the record, one scheduler (9.3 s)
true      V03   kanji-sitting-ends-with-a-summary · after 21 cards with 20 kanji the screen names 20 kanji, and "Back to Today" leads back and ends the sitting (17.6 s)
true      R12a  review-face-reading-once · the review cards of 日 人 方 生 name each of their readings once (2.9 s)
true      R12b  review-face-no-empty-line · the review cards of 駅 央 畑 込 show only the kind of reading they have (3.3 s)
true      R12c  undo-chip-clear-of-the-card · the undo button lies over no word of the card, its count or its clock on 12 sides (10.2 s)
true      R16   writing-room-back-in-one-step · one step leaves the writing room for good and returns to where it was opened from (6 ways tried) (49.4 s)
```

## Case KT1 of the older check

`prototypes/corridor/tools/verify-hfix2c.mjs` with `HFIX2C_CASE=KT1`, Chromium, on the site the loop had built. Exit code 0:

```
PASS KT1 生/390/complete: actual merged canonical readings
PASS KT1 生/390/complete: canonical-contract fixture
PASS KT1 中/390/complete: canonical-contract fixture
PASS KT1 生/320/complete: canonical-contract fixture
PASS KT1 生/390/pending: canonical-contract fixture
PASS KT1 生/390/failed: canonical-contract fixture
PASS KT1 生/390/pending-to-complete: real reference bytes repaint the same review without writes
{"pass":true,"groups":{"KT1":{"rows":7,"red":0}},"errors":0}
```

The engine this check takes by itself is WebKit. That run is not possible on this machine.

## The red cases

All eleven are red alone and on untouched `next` too, with the same messages.

- Ten need WebKit: `browserType.launch: Executable doesn't exist at /opt/pw-browsers/webkit-2359/pw_run.sh`.
  - `tools/art-entry.test.mjs`, "a word’s art entry in the app, webkit"
  - `tools/bars-floats-clear.test.mjs`, "no floating button takes another button’s tap · webkit"
  - `tools/bars-menu-sign-upright.test.mjs`, "the Menu sign with its list open, webkit"
  - `tools/bars-menu-sign-upright.test.mjs`, "the path under a word’s head when its first door turns, webkit"
  - `tools/bars-notes-in-head.test.mjs`, "Notes in the head, webkit"
  - `tools/deck-band-names.test.mjs`, "the names under Notes and Look on a deck’s card, webkit"
  - `tools/own-sentence.test.mjs`, "a word saved from an article, webkit"
  - `tools/save-places.test.mjs`, "webkit keeps the box still on a quick save"
  - `tools/shared-study-paired-browser.test.mjs`, "Study Room recognises its own backup and refuses damaged or foreign files in webkit"
  - `tools/verify-seam-leaves.test.mjs`, "6. Real Playwright-WebKit ESM, pre-boot DOJO_DECKS & production standalone file:// verification"
- `tools/prototype-button-clear-of-count.test.mjs:169`, "On phones the kanji and radical controls leave the right edge of every row free":
  `expected 173.125 to be less than or equal to 172.5`, the known half pixel without the usual fonts.

Alone and on `next` only the red cases of these files were run (`-t`); their other cases had passed in the loop.

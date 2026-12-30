# The local loop on review-card

Branch `claude/kanji-review-card`, commit `8565ce767b0abeaa6c0fabe2f363cf91760b4d83`, base `origin/claude/kanji-waiting`
(`8b2f3e083`), `origin/next` at `bb937c78eea04e4517513139e226033486b7a294`. Run on 30 December 2026, Chromium only.

**Result.** One step is red, for seven cases that are red on untouched `next` too. No case is red only with the slice. Case KT1 of the
older check passes.

## The summary as it was printed

```
ok build (16 s)
ok whats-new (0 s)
ok modules (1 s)
ok walls (13 s)
ok lint (36 s)
ok format (52 s)
ok types (57 s)
ok unit-plain (180 s)
RED unit-browser (593 s)
ok contracts (414 s)
ok rungs (87 s)
ok go (13 s)
ok walk (168 s)
```

`unit-plain`: 301 files, 6532 passed, 4 skipped, 9 todo. `unit-browser`: 15 files, 183 passed, 3 failed, 41 skipped. `contracts`: one
FAIL line, the known `scripts/ci/battery.test.mjs:767`. `go`: `go:kanji-card-tidy`, 2 of 2 checks passed.

## The rows

R12a, R12b and R12c lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`. To have their lines, the
scoreboard was run once more for the three, on the same site:

```
true      R12a  review-face-reading-once · the review cards of 日 人 方 生 name each of their readings once (3.0 s)
true      R12b  review-face-no-empty-line · the review cards of 駅 央 畑 込 show only the kind of reading they have (3.0 s)
true      R12c  undo-chip-clear-of-the-card · the undo button lies over no word of the card, its count or its clock on 12 sides (7.6 s)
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

| Case | Alone | On untouched `next` | Group |
| --- | --- | --- | --- |
| `tools/art-entry.test.mjs`, "a word’s art entry in the app, webkit" | red | red | red on `next` too |
| `tools/bars-floats-clear.test.mjs`, "no floating button takes another button’s tap · webkit" | red | red | red on `next` too |
| `tools/own-sentence.test.mjs`, "a word saved from an article, webkit" | red | red | red on `next` too |
| `tools/save-places.test.mjs`, "webkit keeps the box still on a quick save" | red | red | red on `next` too |
| `tools/shared-study-paired-browser.test.mjs`, "Study Room recognises its own backup and refuses damaged or foreign files in webkit" | red | red | red on `next` too |
| `tools/verify-seam-leaves.test.mjs`, "6. Real Playwright-WebKit ESM, pre-boot DOJO_DECKS & production standalone file:// verification" | red | red | red on `next` too |
| `tools/prototype-button-clear-of-count.test.mjs:169`, "On phones the kanji and radical controls leave the right edge of every row free" | red | red, same number | red on `next` too |

The first six: `browserType.launch: Executable doesn't exist at /opt/pw-browsers/webkit-2359/pw_run.sh`. The last:
`expected 173.125 to be less than or equal to 172.5`, the known half pixel without the usual fonts. Alone and on `next` only the red
cases of these files were run (`-t`); their other cases had passed in the loop.

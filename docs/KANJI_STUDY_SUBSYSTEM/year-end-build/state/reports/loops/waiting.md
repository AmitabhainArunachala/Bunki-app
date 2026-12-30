# The local loop on waiting

Branch `claude/kanji-waiting`, commit `ebacc651220b5f99f2d968c9e8fcd437d5911c02`. It stands on today's `next`, `e28a34cac`. The base
given to the loop was the repaired door of the Wall, `a384048bd`. Run on 30 December 2026, Chromium only.

**Result.** One step is red, for five cases that need WebKit and are red on untouched `next` too. No case is red only with the slice.

An earlier head, `8b2f3e083` on `next` `bb937c78e`, had the same result: the same five cases, the three rows true. That report is in the
history of this file.

## The summary as it was printed

```
ok build (13 s)
ok whats-new (0 s)
ok modules (2 s)
ok walls (13 s)
ok lint (35 s)
ok format (52 s)
ok types (58 s)
ok unit-plain (186 s)
ok contracts (431 s)
RED unit-browser (826 s)
ok rungs (78 s)
ok go (14 s)
ok layer (258 s)
ok walk (171 s)
```

`unit-plain`: 301 files, 6531 passed, 4 skipped, 9 todo. `unit-browser`: 17 files, 230 passed, 1 failed, 42 skipped. `contracts`: one
FAIL line, the known `scripts/ci/battery.test.mjs:767`. `go`: `go:kanji-waiting`, 2 of 2 checks passed. `layer`: 47 of 47 rows of "New
in this build" pass on the desktop.

## The rows

V01, V02 and V03 lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`. To have their lines, the
scoreboard was run once more for the three, on the same site:

```
true      V01   kanji-waiting-row · the Review home says "Kanji · 4 waiting" for 4 waiting kanji, 22 where the day's limit holds, and nothing for none (12.3 s)
true      V02   row-starts-the-existing-sitting · the row starts the sitting of Learn: the same 7 kanji, the same 4 graded answers in the record, one scheduler (9.5 s)
true      V03   kanji-sitting-ends-with-a-summary · after 21 cards with 20 kanji the screen names 20 kanji, and "Back to Today" leads back and ends the sitting (15.6 s)
```

## The red cases

| Case | Alone | On untouched `next` | Group |
| --- | --- | --- | --- |
| `tools/art-entry.test.mjs`, "a word’s art entry in the app, webkit" | red | red | red on `next` too |
| `tools/bars-floats-clear.test.mjs`, "no floating button takes another button’s tap · webkit" | red | red | red on `next` too |
| `tools/own-sentence.test.mjs`, "a word saved from an article, webkit" | red | red | red on `next` too |
| `tools/save-places.test.mjs`, "webkit keeps the box still on a quick save" | red | red | red on `next` too |
| `tools/verify-seam-leaves.test.mjs`, "6. Real Playwright-WebKit ESM, pre-boot DOJO_DECKS & production standalone file:// verification" | red | red | red on `next` too |

All five say the same everywhere: `browserType.launch: Executable doesn't exist at /opt/pw-browsers/webkit-2359/pw_run.sh`. Alone and on
`next` only the WebKit cases of these files were run (`-t`); their other cases had passed in the loop.

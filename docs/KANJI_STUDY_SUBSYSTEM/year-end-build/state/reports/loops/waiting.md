# The local loop on waiting

Branch `claude/kanji-waiting`, commit `8b2f3e083aab64cfa8599b38d1efe8fd575cfe7b`, base `origin/claude/kanji-wall-door`
(`43a1ee348`), `origin/next` at `bb937c78eea04e4517513139e226033486b7a294`. Run on 30 December 2026, Chromium only.

**Result.** One step is red, for five cases that need WebKit and are red on untouched `next` too. No case is red only with the slice.

## The summary as it was printed

```
ok build (14 s)
ok whats-new (0 s)
ok modules (1 s)
ok walls (10 s)
ok lint (29 s)
ok format (42 s)
ok types (47 s)
ok unit-plain (164 s)
ok contracts (425 s)
RED unit-browser (791 s)
ok rungs (77 s)
ok go (14 s)
ok walk (179 s)
```

`unit-plain`: 301 files, 6530 passed, 4 skipped, 9 todo. `unit-browser`: 17 files, 227 passed, 1 failed, 42 skipped. `contracts`: one
FAIL line, the known `scripts/ci/battery.test.mjs:767`. `go`: `go:kanji-waiting`, 2 of 2 checks passed.

## The rows

V01, V02 and V03 lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`. To have their lines, the
scoreboard was run once more for the three, on the same site:

```
true      V01   kanji-waiting-row · the Review home says "Kanji · 4 waiting" for 4 waiting kanji, 22 where the day's limit holds, and nothing for none (14.3 s)
true      V02   row-starts-the-existing-sitting · the row starts the sitting of Learn: the same 7 kanji, the same 4 graded answers in the record, one scheduler (11.3 s)
true      V03   kanji-sitting-ends-with-a-summary · after 21 cards with 20 kanji the screen names 20 kanji, and "Back to Today" leads back and ends the sitting (16.2 s)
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

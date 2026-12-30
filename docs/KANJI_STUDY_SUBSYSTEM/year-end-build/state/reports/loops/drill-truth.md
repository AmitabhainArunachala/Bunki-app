# The local loop on drill-truth

Branch `claude/kanji-drill-truth`, commit `077654824eaef0f5175de3c329287956add83612`. It stands on today's `next`, `e28a34cac`. The base
given to the loop was `origin/next`, which now carries the scoreboard. Run on 30 December 2026, Chromium only.

**Result.** Green: every step is ok.

## The summary as it was printed

```
ok build (15 s)
ok whats-new (0 s)
ok modules (1 s)
ok walls (11 s)
ok lint (35 s)
ok format (51 s)
ok types (58 s)
ok unit-browser (35 s)
ok unit-plain (153 s)
ok contracts (402 s)
ok rungs (17 s)
ok go (18 s)
ok walk (190 s)
```

`unit-plain`: 301 files, 6531 passed, 4 skipped, 9 todo. `unit-browser`: 2 files, 39 passed. `contracts`: one FAIL line, the known
`scripts/ci/battery.test.mjs:767`. `go`: `go:drill-honest`, 2 of 2 checks passed.

The step of the prototype layer (`check-prototype-layer.mjs --engine chromium --only go`) was run after the loop on the same site: 46 of
46 rows of "New in this build" pass on the desktop, `drill-honest` among them.

## The rows

R05a and R05b lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`. To have their lines, the scoreboard was
run once more for the two, on the same site:

```
true      R05a  drill-prompt-hides-the-answer · none of the questions for 5766 kanji, in English and in Japanese, holds its answer (6.2 s)
true      R05b  drill-miss-stays-a-miss · 3 missed answers of 6 are kept as missed, the others as right, and the 8 review cards are as they were (11.5 s)
```

## The red cases

None.

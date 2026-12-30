# The local loop on true-numbers

Branch `claude/kanji-true-numbers`, commit `004617d7409a71d20f73f6e84d36deedef38860e`, base `origin/claude/kanji-scoreboard`,
`origin/next` at `41ec1c123d7ae42ad46f730732444d908f84fab1`. Run on 30 December 2026, Chromium only.

**Result.** One step is red, for the missing WebKit of this machine. No case is red only with the slice.

## The summary as it was printed

```
ok build (13 s)
ok whats-new (0 s)
ok modules (1 s)
ok walls (12 s)
ok lint (38 s)
ok format (55 s)
ok types (62 s)
RED unit-browser (147 s)
ok unit-plain (200 s)
ok rungs (26 s)
ok go (16 s)
ok walk (203 s)
```

`unit-plain`: 301 files, 6528 passed, 4 skipped, 9 todo. `unit-browser`: 4 files, 33 passed, 19 skipped. `go`: `go:honest-counts`,
2 of 2 checks passed.

## The rows

The loop had no step `rows`: R07 and R11 lie in the folder `held` of the slice, so the loop leaves them to the step `rungs`, which is
green. To have their lines, the scoreboard was run once more for the two, on the same site:

```
true      R07   level-lists-are-honest · all 20 lists of kanji have something in them and show as many kanji as they promise (7.2 s)
true      R11   living-world-counts-its-questions · the practice asks as many questions as it announces (清 2, 晴 2, 海 1, 森 1) (17.0 s)
```

## The red cases

| Case | Alone | On untouched `next` | Group |
| --- | --- | --- | --- |
| `tools/journal-door.test.mjs`, "the door to the journal, webkit" | red | red, same message | red on `next` too |

`browserType.launch: Executable doesn't exist at /opt/pw-browsers/webkit-2359/pw_run.sh`. The 19 WebKit cases of that file did not run,
here or on `next`; its 19 Chromium cases pass in both.
